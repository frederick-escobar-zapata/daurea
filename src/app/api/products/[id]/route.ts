// src/app/api/products/[id]/route.ts
import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { authorizeAdminRequest, getAdminSessionEmail } from '@/lib/admin-auth';
import { parseProductInput } from '@/lib/product-input';

interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
}

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1605100804763-247f67b3557e?q=80&w=800&auto=format&fit=crop';

export async function GET(request: Request, context: RouteContext) {
  try {
    const params = await Promise.resolve(context.params);
    const idParam = params.id;

    const product = await prisma.product.findUnique({
      where: { id: idParam, isActive: true },
      include: {
        category: true,
        material: true,
      }
    });

    if (!product) {
      return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    }

    const formattedProduct = {
      ...product,
      images: product.images.length > 0
        ? product.images 
        : [FALLBACK_IMAGE]
    };

    return NextResponse.json(formattedProduct, { status: 200 });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
    console.error('Error al obtener el producto:', error);
    return NextResponse.json({ error: 'Error interno', details: errorMessage }, { status: 500 });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
    const params = await Promise.resolve(context.params);
    const idParam = params.id;
    const parsed = parseProductInput(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { name, description, price, stock, gender, categoryId, materialId, imageUrl } =
      parsed.data;
    const [category, material] = await Promise.all([
      prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
      prisma.material.findUnique({ where: { id: materialId }, select: { id: true } }),
    ]);

    if (!category) {
      return NextResponse.json({ error: 'La categoría seleccionada no existe.' }, { status: 400 });
    }
    if (!material) {
      return NextResponse.json({ error: 'El material seleccionado no existe.' }, { status: 400 });
    }

    const updatedProduct = await prisma.$transaction(async (transaction) => {
      const current = await transaction.product.findUnique({
        where: { id: idParam },
        select: { stock: true, name: true },
      });
      if (!current) throw new Error('PRODUCT_NOT_FOUND');

      const product = await transaction.product.update({
        where: { id: idParam },
        data: {
          name,
          description,
          price,
          stock,
          gender,
          images: imageUrl ? [imageUrl] : [],
          category: { connect: { id: categoryId } },
          material: { connect: { id: materialId } },
        },
        include: { category: true, material: true },
      });

      if (current.stock !== stock) {
        await transaction.inventoryMovement.create({
          data: {
            productId: idParam,
            productName: product.name,
            type: 'ADJUSTMENT',
            quantity: Math.abs(stock - current.stock),
            stockBefore: current.stock,
            stockAfter: stock,
            reason: 'Ajuste de stock al editar producto',
            createdBy: getAdminSessionEmail(request),
          },
        });
      }

      return product;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      ...updatedProduct,
      images: updatedProduct.images.length > 0 ? updatedProduct.images : [FALLBACK_IMAGE],
    });
  } catch (error: unknown) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Producto no encontrado.' }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'PRODUCT_NOT_FOUND') {
      return NextResponse.json({ error: 'Producto no encontrado.' }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return NextResponse.json({ error: 'El inventario cambió durante la operación. Actualiza e inténtalo nuevamente.' }, { status: 409 });
    }
    console.error('Error al actualizar el producto:', error);
    return NextResponse.json({ error: 'Error al actualizar el producto.' }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
    const params = await Promise.resolve(context.params);
    const idParam = params.id;
    const product = await prisma.product.update({
      where: { id: idParam },
      data: { isActive: false },
      select: { id: true, isActive: true },
    });
    return NextResponse.json(product);
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Producto no encontrado.' }, { status: 404 });
    }
    console.error('Error al archivar el producto:', error);
    return NextResponse.json({ error: 'Error al archivar el producto.' }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
    const body = await request.json() as { isActive?: unknown };
    if (typeof body.isActive !== 'boolean') {
      return NextResponse.json({ error: 'El estado del producto no es válido.' }, { status: 400 });
    }

    const { id } = await Promise.resolve(context.params);
    const product = await prisma.product.update({
      where: { id },
      data: { isActive: body.isActive },
      select: { id: true, isActive: true },
    });
    return NextResponse.json(product);
  } catch (error: unknown) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Producto no encontrado.' }, { status: 404 });
    }
    console.error('Error al actualizar el estado del producto:', error);
    return NextResponse.json({ error: 'No se pudo actualizar el estado del producto.' }, { status: 500 });
  }
}