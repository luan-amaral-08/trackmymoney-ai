import { describe, expect, it } from 'vitest';
import { CATEGORY_COLORS, categoryFormSchema, defaultCategoryValues, hasCategoryChanges, toCreateCategoryBody, toUpdateCategoryBody } from './category-form';
import type { components } from '@/lib/api/schema';

type Category = components['schemas']['CategoryResponseDto'];

const original: Category = {
  id: 'category-id', userId: 'user-id', name: 'Food', type: 'EXPENSE', color: '#EF4444',
  icon: null, archivedAt: null, createdAt: '2026-01-01T00:00:00Z',
};

describe('category form model', () => {
  it('validates trimmed names, types and colors', () => {
    expect(categoryFormSchema.parse({ name: '  Food  ', type: 'EXPENSE', color: '#abcdef' }).name).toBe('Food');
    expect(categoryFormSchema.safeParse({ name: ' ', type: 'EXPENSE', color: '' }).success).toBe(false);
    expect(categoryFormSchema.safeParse({ name: 'Food', type: 'BAD', color: '' }).success).toBe(false);
    expect(categoryFormSchema.safeParse({ name: 'Food', type: 'EXPENSE', color: 'red' }).success).toBe(false);
  });

  it('selects an unused palette color for the type and falls back when full', () => {
    const categories = CATEGORY_COLORS.map((item, index) => ({
      ...original, id: `cat-${index}`, color: item.hex.toLowerCase(),
    }));
    expect(defaultCategoryValues('EXPENSE', categories).color).toBe(CATEGORY_COLORS[0].hex);
    expect(defaultCategoryValues('INCOME', categories).color).toBe(CATEGORY_COLORS[0].hex);
    expect(defaultCategoryValues('EXPENSE', categories.slice(0, 1)).color).toBe(CATEGORY_COLORS[1].hex);
  });

  it('builds create and update bodies with only mutable changed fields', () => {
    expect(toCreateCategoryBody({ name: '  Food ', type: 'EXPENSE', color: '' })).toEqual({
      name: 'Food', type: 'EXPENSE',
    });
    expect(toUpdateCategoryBody(original, { name: ' Food ', type: 'INCOME', color: '#ef4444' })).toEqual({});
    expect(toUpdateCategoryBody(original, { name: 'Dining', type: 'INCOME', color: '#00AA00' })).toEqual({
      name: 'Dining', color: '#00AA00',
    });
    expect(toUpdateCategoryBody(original, { name: 'Food', type: 'EXPENSE', color: '' })).toEqual({ color: '' });
    expect(hasCategoryChanges(original, { name: 'Food ', type: 'INCOME', color: '#ef4444' })).toBe(false);
    expect(hasCategoryChanges(original, { name: 'Dining', type: 'EXPENSE', color: '#EF4444' })).toBe(true);
  });
});
