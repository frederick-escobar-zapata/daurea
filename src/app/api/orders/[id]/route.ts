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
    const body = await request.json() as { status?: unknown };
    if (!isOrderStatus(body.status)) {
      return NextResponse.json({ error: 'El estado del pedido no es válido.' }, { status: 400 });
    }
    const nextStatus = body.status;
    const actor = getAdminSessionEmail(request);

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

      return transaction.order.update({
        where: { id },
        data: { status: nextStatus },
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
