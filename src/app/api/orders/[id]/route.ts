import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { authorizeAdminRequest, getAdminSessionEmail } from '@/lib/admin-auth';
import { getAllowedOrderTransitions, isOrderStatus } from '@/lib/order-types';

interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
}

class OrderUpdateError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
    const { id } = await Promise.resolve(context.params);
    const body = await request.json() as {
      status?: unknown;
      cancellationReason?: unknown;
      refundStatus?: unknown;
    };
    const actor = getAdminSessionEmail(request);

    if (body.refundStatus !== undefined) {
      if (body.refundStatus !== 'REFUNDED' || body.status !== undefined) {
        return NextResponse.json({ error: 'El estado del reembolso no es válido.' }, { status: 400 });
      }

      const order = await prisma.$transaction(async (transaction) => {
        const current = await transaction.order.findUnique({ where: { id } });
        if (!current) throw new OrderUpdateError('Pedido no encontrado.', 404);
        if (current.status !== 'CANCELLED' || current.refundStatus !== 'PENDING') {
          throw new OrderUpdateError('Este pedido no tiene un reembolso pendiente.', 409);
        }

        return transaction.order.update({
          where: { id },
          data: {
            refundStatus: 'REFUNDED',
            refundCompletedAt: new Date(),
            refundCompletedBy: actor,
          },
          include: {
            items: { include: { product: { select: { id: true, name: true } } } },
          },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return NextResponse.json(order, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    if (!isOrderStatus(body.status)) {
      return NextResponse.json({ error: 'El estado del pedido no es válido.' }, { status: 400 });
    }
    const nextStatus = body.status;
    let cancellationReason: string | undefined;
    if (nextStatus === 'CANCELLED') {
      if (typeof body.cancellationReason !== 'string') {
        return NextResponse.json({ error: 'Indica el motivo de la cancelación.' }, { status: 400 });
      }
      cancellationReason = body.cancellationReason.trim();
      if (cancellationReason.length < 3 || cancellationReason.length > 200) {
        return NextResponse.json({ error: 'El motivo debe tener entre 3 y 200 caracteres.' }, { status: 400 });
      }
    } else if (body.cancellationReason !== undefined) {
      return NextResponse.json({ error: 'El motivo solo se envía al cancelar un pedido.' }, { status: 400 });
    }

    const order = await prisma.$transaction(async (transaction) => {
      const current = await transaction.order.findUnique({
        where: { id },
        include: { items: true },
      });
      if (!current) throw new OrderUpdateError('Pedido no encontrado.', 404);
      if (!getAllowedOrderTransitions(current.status).includes(nextStatus)) {
        throw new OrderUpdateError('La transición de estado solicitada no está permitida.', 409);
      }

      if (nextStatus === 'PAID') {
        for (const item of current.items) {
          const updated = await transaction.product.updateMany({
            where: { id: item.productId, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (updated.count !== 1) {
            throw new OrderUpdateError(
              'No hay stock suficiente para confirmar este pedido. Revisa las existencias.',
              409
            );
          }

          const product = await transaction.product.findUniqueOrThrow({
            where: { id: item.productId },
            select: { name: true, stock: true },
          });
          await transaction.inventoryMovement.create({
            data: {
              productId: item.productId,
              productName: product.name,
              orderId: current.id,
              type: 'SALE',
              quantity: item.quantity,
              stockBefore: product.stock + item.quantity,
              stockAfter: product.stock,
              reason: `Pedido ${current.id}`,
              createdBy: actor,
            },
          });
        }
      }

      if (nextStatus === 'CANCELLED' && current.status === 'PAID') {
        for (const item of current.items) {
          const updated = await transaction.product.updateMany({
            where: { id: item.productId, stock: { lte: 2_147_483_647 - item.quantity } },
            data: { stock: { increment: item.quantity } },
          });
          if (updated.count !== 1) {
            throw new OrderUpdateError('No se pudo reponer el stock de uno o más productos.', 409);
          }

          const product = await transaction.product.findUniqueOrThrow({
            where: { id: item.productId },
            select: { name: true, stock: true },
          });
          await transaction.inventoryMovement.create({
            data: {
              productId: item.productId,
              productName: product.name,
              orderId: current.id,
              type: 'RETURN',
              quantity: item.quantity,
              stockBefore: product.stock - item.quantity,
              stockAfter: product.stock,
              reason: `Cancelación del pedido ${current.id}: ${cancellationReason}`,
              createdBy: actor,
            },
          });
        }
      }

      return transaction.order.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(nextStatus === 'CANCELLED'
            ? {
                cancellationReason,
                cancelledAt: new Date(),
                cancelledBy: actor,
                refundStatus: current.status === 'PAID' ? 'PENDING' : 'NOT_REQUIRED',
              }
            : {}),
        },
        include: {
          items: {
            include: { product: { select: { id: true, name: true } } },
          },
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json(order, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    if (error instanceof OrderUpdateError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return NextResponse.json({ error: 'El pedido cambió durante la operación. Actualiza e inténtalo nuevamente.' }, { status: 409 });
    }
    console.error('Error al actualizar pedido:', error);
    return NextResponse.json({ error: 'No se pudo actualizar el pedido.' }, { status: 500 });
  }
}
