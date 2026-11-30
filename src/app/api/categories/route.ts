// src/app/api/categories/route.ts
import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { authorizeAdminRequest } from '@/lib/admin-auth';
import { createCategorySlug, parseCatalogName } from '@/lib/catalog-input';

export async function GET(request: Request) {
  const adminOnly = new URL(request.url).searchParams.get('admin') === 'true';
  if (adminOnly) {
    const authError = authorizeAdminRequest(request);
    if (authError) return authError;
  }

  try {
    const categories = await prisma.category.findMany({
      orderBy: { name: 'asc' },
    });

    return NextResponse.json(categories, adminOnly
      ? { headers: { 'Cache-Control': 'private, no-store' } }
      : undefined);
  } catch (error) {
    console.error('Error al obtener las categorías:', error);
    return NextResponse.json(
      { error: 'Error al obtener las categorías' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
    const body = await request.json() as { name?: unknown };
    const name = parseCatalogName(body.name);
    if (!name) {
      return NextResponse.json({ error: 'El nombre debe tener entre 2 y 80 caracteres.' }, { status: 400 });
    }
    const slug = createCategorySlug(name);
    if (!slug) {
      return NextResponse.json({ error: 'El nombre debe incluir letras o números.' }, { status: 400 });
    }

    const category = await prisma.category.create({
      data: { name, slug },
    });
    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Ya existe una categoría con ese nombre o slug.' }, { status: 409 });
    }
    console.error('Error al crear categoría:', error);
    return NextResponse.json({ error: 'No se pudo crear la categoría.' }, { status: 500 });
  }
}