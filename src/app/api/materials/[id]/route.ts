import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { authorizeAdminRequest } from '@/lib/admin-auth';
import { parseCatalogName } from '@/lib/catalog-input';

interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
}

export async function PUT(request: Request, context: RouteContext) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
    const { id } = await Promise.resolve(context.params);
    const body = await request.json() as { name?: unknown };
    const name = parseCatalogName(body.name);
    if (!name) {
      return NextResponse.json({ error: 'El nombre debe tener entre 2 y 80 caracteres.' }, { status: 400 });
    }

    const material = await prisma.material.update({ where: { id }, data: { name } });
    return NextResponse.json(material);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Ya existe un material con ese nombre.' }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Material no encontrado.' }, { status: 404 });
    }
    console.error('Error al actualizar material:', error);
    return NextResponse.json({ error: 'No se pudo actualizar el material.' }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const authError = authorizeAdminRequest(request, true);
  if (authError) return authError;

  try {
    const { id } = await Promise.resolve(context.params);
    await prisma.material.delete({ where: { id } });
    return NextResponse.json({ message: 'Material eliminado.' });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Material no encontrado.' }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      return NextResponse.json({ error: 'No se puede eliminar un material asociado a productos.' }, { status: 409 });
    }
    console.error('Error al eliminar material:', error);
    return NextResponse.json({ error: 'No se pudo eliminar el material.' }, { status: 500 });
  }
}
