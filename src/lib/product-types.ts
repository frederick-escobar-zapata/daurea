export const PRODUCT_GENDERS = [
  { value: 'HOMBRE', label: 'Hombre' },
  { value: 'MUJER', label: 'Mujer' },
  { value: 'UNISEX', label: 'Unisex' },
] as const;

export type ProductGender = (typeof PRODUCT_GENDERS)[number]['value'];

export interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

export interface MaterialOption {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  images: string[];
  isFeatured: boolean;
  isActive: boolean;
  gender: ProductGender;
  category: CategoryOption;
  material: MaterialOption;
}

export function getProductGenderLabel(gender: ProductGender): string {
  return PRODUCT_GENDERS.find((option) => option.value === gender)?.label ?? 'Unisex';
}

export function getProductAvailabilityLabel(stock: number): string {
  if (stock <= 0) return 'Agotado';
  return stock === 1 ? '1 unidad disponible' : `${stock} unidades disponibles`;
}
