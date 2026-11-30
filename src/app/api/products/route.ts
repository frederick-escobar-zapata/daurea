// src/app/api/products/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorizeAdminRequest, getAdminSessionEmail } from '@/lib/admin-auth';
import { parseProductInput } from '@/lib/product-input';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1605100804763-247f67b3557e?q=80&w=800&auto=format&fit=crop';

// GET: Obtener todos los productos desde la Base de Datos de forma segura
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const adminOnly = searchParams.get('admin') === 'true';
  if (adminOnly) {
    const authError = authorizeAdminRequest(request);
    if (authError) return authError;
  }

  const paginationRequested = searchParams.has('page') || searchParams.has('limit');
  const pageValue = searchParams.get('page');
  const limitValue = searchParams.get('limit');
  const page = pageValue === null ? 1 : Number(pageValue);
  const limit = limitValue === null ? 10 : Number(limitValue);

  if (
    (pageValue !== null && (!/^[1-9]\d*$/.test(pageValue) || !Number.isSafeInteger(page))) ||
    (limitValue !== null && (!/^[1-9]\d*$/.test(limitValue) || !Number.isSafeInteger(limit))) ||
    limit > 50 ||
    !Number.isSafeInteger((page - 1) * limit)
  ) {
    return NextResponse.json(
      { error: 'Los parámetros de paginación deben ser enteros positivos; el límite máximo es 50.' },
      { status: 400 }
    );
  }

  try {
    const featuredOnly = searchParams.get('featured') === 'true';
    const includeArchived = adminOnly && searchParams.get('includeArchived') === 'true';
    const where = {
      ...(!includeArchived ? { isActive: true } : {}),
      ...(featuredOnly ? { isFeatured: true } : {}),
    };
    const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

    if (paginationRequested) {
      const [total, paginatedProducts] = await prisma.$transaction([
        prisma.product.count({ where }),
        prisma.product.findMany({
          where,
          include: {
            category: true,
            material: true,
          },
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      const formattedProducts = paginatedProducts.map((product) => ({
        ...product,
        images: product.images.length > 0 ? product.images : [FALLBACK_IMAGE],
      }));

      return NextResponse.json({
        products: formattedProducts,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      }, adminOnly ? { headers: { 'Cache-Control': 'private, no-store' } } : undefined);
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        category: true,
        material: true,
      },
      orderBy,
    });

    const formattedProducts = products.map((product) => ({
      ...product,
      images: product.images.length > 0 ? product.images : [FALLBACK_IMAGE],
    }));

    return NextResponse.json(formattedProducts, adminOnly
      ? { headers: { 'Cache-Control': 'private, no-store' } }
      : undefined);
  } catch (error) {
    console.error('Error al obtener productos de la BD:', error);
    return NextResponse.json(
      { error: 'Error al obtener los productos' },
      { status: 500 }
    );
  }
}

// POST: Crear un nuevo producto desde el Panel Administrativo
export async function POST(request: Request) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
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

    const newProduct = await prisma.$transaction(async (transaction) => {
      const product = await transaction.product.create({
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
        include: {
          category: true,
          material: true,
        },
      });

      if (stock > 0) {
        await transaction.inventoryMovement.create({
          data: {
            productId: product.id,
            productName: product.name,
            type: 'INITIAL',
            quantity: stock,
            stockBefore: 0,
            stockAfter: stock,
            reason: 'Stock inicial al crear producto',
            createdBy: getAdminSessionEmail(request),
          },
        });
      }

      return product;
    });

    return NextResponse.json(
      {
        ...newProduct,
        images: newProduct.images.length > 0 ? newProduct.images : [FALLBACK_IMAGE],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error al crear el producto en la BD:', error);
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    return NextResponse.json(
      { error: 'Error al crear el producto' },
      { status: 500 }
    );
  }
}