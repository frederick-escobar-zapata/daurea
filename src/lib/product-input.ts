import { PRODUCT_GENDERS, type ProductGender } from '@/lib/product-types';

export interface ProductInput {
  name: string;
  description: string | null;
  price: number;
  stock: number;
  gender: ProductGender;
  categoryId: string;
  materialId: string;
  imageUrl: string;
}

type ProductInputResult =
  | { success: true; data: ProductInput }
  | { success: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProductGender(value: unknown): value is ProductGender {
  return PRODUCT_GENDERS.some((option) => option.value === value);
}

function parseNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function parseProductInput(value: unknown): ProductInputResult {
  if (!isRecord(value)) {
    return { success: false, error: 'El cuerpo de la solicitud no es válido.' };
  }

  const name = typeof value.name === 'string' ? value.name.trim() : '';
  const description =
    typeof value.description === 'string' ? value.description.trim() : '';
  const price = parseNumber(value.price);
  const stock = parseNumber(value.stock);
  const gender = value.gender === undefined ? 'UNISEX' : value.gender;
  const categoryId =
    typeof value.categoryId === 'string' ? value.categoryId.trim() : '';
  const materialId =
    typeof value.materialId === 'string' ? value.materialId.trim() : '';
  const imageUrl =
    typeof value.imageUrl === 'string' ? value.imageUrl.trim() : '';

  if (!name) return { success: false, error: 'El nombre es obligatorio.' };
  if (price === null || price < 0) {
    return { success: false, error: 'El precio debe ser un número no negativo.' };
  }
  if (stock === null || !Number.isInteger(stock) || stock < 0) {
    return { success: false, error: 'El stock debe ser un entero no negativo.' };
  }
  if (!isProductGender(gender)) {
    return { success: false, error: 'El género seleccionado no es válido.' };
  }
  if (!categoryId) {
    return { success: false, error: 'Debes seleccionar una categoría.' };
  }
  if (!materialId) {
    return { success: false, error: 'Debes seleccionar un material.' };
  }
  if (value.description !== undefined && typeof value.description !== 'string') {
    return { success: false, error: 'La descripción no es válida.' };
  }
  if (value.imageUrl !== undefined && typeof value.imageUrl !== 'string') {
    return { success: false, error: 'La URL de imagen no es válida.' };
  }

  return {
    success: true,
    data: {
      name,
      description: description || null,
      price,
      stock,
      gender,
      categoryId,
      materialId,
      imageUrl,
    },
  };
}
