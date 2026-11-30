import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorizeAdminRequest, hasTrustedOrigin } from '@/lib/admin-auth';

const MAX_PAGE_SIZE = 50;

export async function GET(request: Request) {
  const authError = authorizeAdminRequest(request);
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const pageValue = searchParams.get('page');
  const limitValue = searchParams.get('limit');
  const page = pageValue === null ? 1 : Number(pageValue);
  const limit = limitValue === null ? 20 : Number(limitValue);

  if (
    (pageValue !== null && (!/^[1-9]\d*$/.test(pageValue) || !Number.isSafeInteger(page))) ||
    (limitValue !== null && (!/^[1-9]\d*$/.test(limitValue) || !Number.isSafeInteger(limit))) ||
    limit > MAX_PAGE_SIZE ||
    !Number.isSafeInteger((page - 1) * limit)
  ) {
    return NextResponse.json({ error: 'La paginación no es válida.' }, { status: 400 });
  }

  try {
    const [total, orders] = await prisma.$transaction([
      prisma.order.count(),
      prisma.order.findMany({
        include: {
          items: {
            include: {
              product: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      orders,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Error al obtener pedidos:', error);
    return NextResponse.json({ error: 'No se pudieron cargar los pedidos.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: 'Origen de solicitud no permitido.' }, { status: 403 });
  }

  try {
    const body = await request.json() as {
      customerName?: unknown;
      customerPhone?: unknown;
      shippingAddress?: unknown;
      items?: unknown;
    };
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const shippingAddress = typeof body.shippingAddress === 'string' ? body.shippingAddress.trim() : '';
    const phoneDigits = customerPhone.replace(/\D/g, '');

    if (customerName.length < 2 || customerName.length > 100) {
      return NextResponse.json({ error: 'Ingresa un nombre válido (2 a 100 caracteres).' }, { status: 400 });
    }
    if (phoneDigits.length < 7 || phoneDigits.length > 15 || !/^[+0-9()\-\s]+$/.test(customerPhone)) {
      return NextResponse.json({ error: 'Ingresa un teléfono de contacto válido.' }, { status: 400 });
    }
    if (shippingAddress.length < 5 || shippingAddress.length > 300) {
      return NextResponse.json({ error: 'Ingresa una dirección válida (5 a 300 caracteres).' }, { status: 400 });
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) {
      return NextResponse.json({ error: 'El pedido debe incluir entre 1 y 50 productos.' }, { status: 400 });
    }

    const items: { productId: string; quantity: number }[] = [];
    const seenProductIds = new Set<string>();
    for (const item of body.items) {
      if (
        typeof item !== 'object' ||
        item === null ||
        !('productId' in item) ||
        !('quantity' in item) ||
        typeof item.productId !== 'string' ||
        item.productId.length > 100 ||
        typeof item.quantity !== 'number' ||
        !Number.isSafeInteger(item.quantity) ||
        Number(item.quantity) < 1 ||
        Number(item.quantity) > 100
      ) {
        return NextResponse.json({ error: 'Uno o más productos tienen una cantidad inválida.' }, { status: 400 });
      }

      if (seenProductIds.has(item.productId)) {
        return NextResponse.json({ error: 'El pedido contiene productos duplicados.' }, { status: 400 });
      }
      seenProductIds.add(item.productId);
      items.push({ productId: item.productId, quantity: Number(item.quantity) });
    }

    const order = await prisma.$transaction(async (transaction) => {
      const products = await transaction.product.findMany({
        where: { id: { in: items.map((item) => item.productId) }, isActive: true },
        select: { id: true, price: true, stock: true },
      });
      if (products.length !== items.length) {
        throw new Error('PRODUCT_NOT_FOUND');
      }

      const productById = new Map(products.map((product) => [product.id, product]));
      let total = 0;
      const orderItems = items.map((item) => {
        const product = productById.get(item.productId);
        if (!product) throw new Error('PRODUCT_NOT_FOUND');
        if (product.stock < item.quantity) throw new Error('INSUFFICIENT_STOCK');
        total += product.price * item.quantity;
        return { productId: product.id, quantity: item.quantity, price: product.price };
      });

      return transaction.order.create({
        data: {
          customerName,
          customerPhone,
          shippingAddress,
          total,
          status: 'PENDING',
          items: { create: orderItems },
        },
        select: {
          id: true,
          total: true,
          status: true,
          items: {
            select: {
              quantity: true,
              price: true,
              product: {
                select: {
                  name: true,
                  material: { select: { name: true } },
                },
              },
            },
          },
        },
      });
    });

    return NextResponse.json(order, {
      status: 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    if (error instanceof Error && error.message === 'PRODUCT_NOT_FOUND') {
      return NextResponse.json({ error: 'Uno o más productos ya no están disponibles.' }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'INSUFFICIENT_STOCK') {
      return NextResponse.json({ error: 'El stock de uno o más productos cambió. Actualiza el carrito antes de continuar.' }, { status: 409 });
    }
    console.error('Error al registrar pedido:', error);
    return NextResponse.json({ error: 'No se pudo registrar el pedido.' }, { status: 500 });
  }
}
