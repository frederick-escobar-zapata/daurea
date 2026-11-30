import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { authorizeAdminRequest, getAdminSessionEmail } from '@/lib/admin-auth';

const MOVEMENT_TYPES = ['IN', 'OUT', 'ADJUSTMENT'] as const;
const MAX_PAGE_SIZE = 100;

export async function GET(request: Request) {
  const authError = authorizeAdminRequest(request);
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const pageValue = searchParams.get('page');
  const limitValue = searchParams.get('limit');
  const page = pageValue === null ? 1 : Number(pageValue);
  const limit = limitValue === null ? 30 : Number(limitValue);

  if (
    (pageValue !== null && (!/^[1-9]\d*$/.test(pageValue) || !Number.isSafeInteger(page))) ||
    (limitValue !== null && (!/^[1-9]\d*$/.test(limitValue) || !Number.isSafeInteger(limit))) ||
    limit > MAX_PAGE_SIZE ||
    !Number.isSafeInteger((page - 1) * limit)
  ) {
    return NextResponse.json({ error: 'La paginación no es válida.' }, { status: 400 });
  }

  try {
    const [total, movements] = await prisma.$transaction([
      prisma.inventoryMovement.count(),
      prisma.inventoryMovement.findMany({
        include: {
          product: { select: { id: true, name: true } },
          order: { select: { id: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      movements,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Error al obtener movimientos de inventario:', error);
    return NextResponse.json({ error: 'No se pudieron cargar los movimientos.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
    const body = await request.json() as {
      productId?: unknown;
      type?: unknown;
      quantity?: unknown;
      reason?: unknown;
    };
    if (
      typeof body.productId !== 'string' ||
      body.productId.length > 100 ||
      typeof body.type !== 'string' ||
      !MOVEMENT_TYPES.includes(body.type as (typeof MOVEMENT_TYPES)[number]) ||
      typeof body.quantity !== 'number' ||
      !Number.isSafeInteger(body.quantity) ||
      body.quantity < 0 ||
      body.quantity > 1_000_000
    ) {
      return NextResponse.json({ error: 'Los datos del movimiento no son válidos.' }, { status: 400 });
    }

    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 3 || reason.length > 200) {
      return NextResponse.json({ error: 'El motivo debe tener entre 3 y 200 caracteres.' }, { status: 400 });
    }
    if (body.type !== 'ADJUSTMENT' && body.quantity < 1) {
      return NextResponse.json({ error: 'La cantidad debe ser mayor que cero.' }, { status: 400 });
    }

    const actor = getAdminSessionEmail(request);
    const requestedProductId = body.productId;
    const movementType = body.type;
    const requestedQuantity = body.quantity;
    const movement = await prisma.$transaction(async (transaction) => {
      const product = await transaction.product.findUnique({
        where: { id: requestedProductId },
        select: { id: true, name: true, stock: true },
      });
      if (!product) throw new Error('PRODUCT_NOT_FOUND');

      const nextStock =
        movementType === 'IN'
          ? product.stock + requestedQuantity
          : movementType === 'OUT'
            ? product.stock - requestedQuantity
            : requestedQuantity;
      if (nextStock < 0) throw new Error('INSUFFICIENT_STOCK');
      if (!Number.isSafeInteger(nextStock) || nextStock > 1_000_000) {
        throw new Error('INVALID_STOCK');
      }

      const difference = Math.abs(nextStock - product.stock);
      if (difference === 0) throw new Error('NO_STOCK_CHANGE');

      const updated = await transaction.product.updateMany({
        where: { id: product.id, stock: product.stock },
        data: { stock: nextStock },
      });
      if (updated.count !== 1) throw new Error('CONCURRENT_STOCK_CHANGE');

      return transaction.inventoryMovement.create({
        data: {
          productId: product.id,
          productName: product.name,
          type: movementType,
          quantity: difference,
          stockBefore: product.stock,
          stockAfter: nextStock,
          reason,
          createdBy: actor,
        },
        include: { product: { select: { id: true, name: true } } },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json(movement, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    if (error instanceof Error) {
      if (error.message === 'PRODUCT_NOT_FOUND') {
        return NextResponse.json({ error: 'El producto seleccionado no existe.' }, { status: 404 });
      }
      if (error.message === 'INSUFFICIENT_STOCK') {
        return NextResponse.json({ error: 'No hay stock suficiente para registrar esa salida.' }, { status: 409 });
      }
      if (error.message === 'INVALID_STOCK') {
        return NextResponse.json({ error: 'El stock resultante supera el máximo permitido.' }, { status: 400 });
      }
      if (error.message === 'NO_STOCK_CHANGE') {
        return NextResponse.json({ error: 'El ajuste no cambia el stock actual.' }, { status: 400 });
      }
      if (error.message === 'CONCURRENT_STOCK_CHANGE') {
        return NextResponse.json({ error: 'El stock cambió durante la operación. Actualiza e inténtalo nuevamente.' }, { status: 409 });
      }
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return NextResponse.json({ error: 'El stock cambió durante la operación. Actualiza e inténtalo nuevamente.' }, { status: 409 });
    }
    console.error('Error al registrar movimiento de inventario:', error);
    return NextResponse.json({ error: 'No se pudo registrar el movimiento.' }, { status: 500 });
  }
}
