import { z } from 'zod';
import type { components } from '@/lib/api/schema';

type Category = components['schemas']['CategoryResponseDto'];
export type CategoryType = components['schemas']['TransactionType'];

export const CATEGORY_COLORS = [
  { name: 'Slate', hex: '#64748B' },
  { name: 'Red', hex: '#EF4444' },
  { name: 'Orange', hex: '#F97316' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Green', hex: '#22C55E' },
  { name: 'Teal', hex: '#14B8A6' },
  { name: 'Blue', hex: '#3B82F6' },
  { name: 'Indigo', hex: '#6366F1' },
  { name: 'Violet', hex: '#8B5CF6' },
  { name: 'Pink', hex: '#EC4899' },
] as const;

export const categoryFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a category name.').max(40, 'Name must be at most 40 characters.'),
  type: z.enum(['EXPENSE', 'INCOME'], { error: 'Select a type.' }),
  color: z.string().refine((value) => value === '' || /^#[0-9A-Fa-f]{6}$/.test(value), 'Select a valid color.'),
});

export type CategoryFormValues = z.infer<typeof categoryFormSchema>;
export type CreateCategoryBody = components['schemas']['CreateCategoryDto'];
export type UpdateCategoryBody = components['schemas']['UpdateCategoryDto'];

export function defaultCategoryValues(
  type: CategoryType,
  existingCategories: Category[],
): CategoryFormValues {
  const usedColors = new Set(
    existingCategories
      .filter((category) => category.type === type && category.color)
      .map((category) => category.color?.toUpperCase()),
  );
  const color = CATEGORY_COLORS.find((item) => !usedColors.has(item.hex))?.hex ?? CATEGORY_COLORS[0].hex;
  return { name: '', type, color };
}

export function toCreateCategoryBody(values: CategoryFormValues): CreateCategoryBody {
  const name = values.name.trim();
  return {
    name,
    type: values.type,
    ...(values.color ? { color: values.color } : {}),
  };
}

export function toUpdateCategoryBody(
  original: Category,
  values: CategoryFormValues,
): UpdateCategoryBody {
  const body: UpdateCategoryBody = {};
  const name = values.name.trim();
  if (name !== original.name.trim()) body.name = name;
  if ((values.color || '').toUpperCase() !== (original.color || '').toUpperCase()) {
    body.color = values.color;
  }
  return body;
}

export function hasCategoryChanges(original: Category, values: CategoryFormValues): boolean {
  return Object.keys(toUpdateCategoryBody(original, values)).length > 0;
}
