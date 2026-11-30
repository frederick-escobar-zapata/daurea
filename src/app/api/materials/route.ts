import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { authorizeAdminRequest } from '@/lib/admin-auth';
import { parseCatalogName } from '@/lib/catalog-input';

export async function GET(request: Request) {
  const authError = authorizeAdminRequest(request);
  if (authError) return authError;

  try {
    const materials = await prisma.material.findMany({
      orderBy: { name: 'asc' },
    });

    return NextResponse.json(materials, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('Error al obtener los materiales:', error);
    return NextResponse.json(
      { error: 'Error al obtener los materiales' },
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

    const material = await prisma.material.create({ data: { name } });
    return NextResponse.json(material, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Ya existe un material con ese nombre.' }, { status: 409 });
    }
    console.error('Error al crear material:', error);
    return NextResponse.json({ error: 'No se pudo crear el material.' }, { status: 500 });
  }
}
