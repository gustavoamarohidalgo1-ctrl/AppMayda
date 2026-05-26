import { categories as defaultCategories } from '../data/catalog';
import type { Category } from '../types/shop';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const CATEGORY_STORAGE_KEY = '@appmayda/categories';

type SupabaseCategory = {
  accent: string;
  id: string;
  name: string;
};

const fromSupabaseCategory = (category: SupabaseCategory): Category => ({
  accent: category.accent,
  id: category.id,
  name: category.name,
});

const toSupabaseCategory = (category: Category) => ({
  accent: category.accent,
  id: category.id,
  name: category.name,
});

export const loadCategories = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseCategory[]>('categories?select=*&order=name.asc');
      return rows.map(fromSupabaseCategory);
    } catch {
      // Local categories keep the apps usable while Supabase policies are being configured.
    }
  }

  return readJsonStorage<Category[]>(CATEGORY_STORAGE_KEY, defaultCategories);
};

export const saveCategories = async (nextCategories: Category[]) => {
  await writeJsonStorage(CATEGORY_STORAGE_KEY, nextCategories);

  if (!isSupabaseConfigured()) {
    return;
  }

  await supabaseFetch<SupabaseCategory[]>('categories?on_conflict=id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: nextCategories.map(toSupabaseCategory),
  }).catch(() => undefined);
};

export const createCategoryId = (name: string) => {
  const slug = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  return slug ? `cat-${slug}` : `cat-${Date.now()}`;
};
