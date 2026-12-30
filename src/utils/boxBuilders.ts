import type { BoxBuilderConfig, Product, StoreSettings, Subcategory } from '../types';

export const DEFAULT_BOX_BUILDERS: BoxBuilderConfig[] = [
  {
    id: 'builder-chocolate',
    slug: 'chocolate',
    name: { en: 'Chocolate Box', ar: 'علبة الشوكولا' },
    shortName: { en: 'Chocolate Box', ar: 'علبة الشوكولا' },
    description: {
      en: 'Belgian, Peyrano & Yummy handcrafted pralines — choose box size, chocolate type & flavors.',
      ar: 'شوكولا بلجيكية وبيرانو ويامي الفاخرة — اختر الحجم ونوع الشوكولا ونكهاتك المفضلة.',
    },
    imageUrl: '/media/ChatGPT_Image_Jan_22_2026_05_26_05_AM_1776b6.webp',
    usesChocolateTypeTier: true,
    sortOrder: 1,
    active: true,
  },
  {
    id: 'builder-heritage',
    slug: 'heritage',
    name: { en: 'Malban, Nouga & Dates Box', ar: 'علبة الملبن والنوغا والتمور' },
    shortName: { en: 'Malban & Dates', ar: 'ملبن وتمور' },
    description: {
      en: 'Traditional Lebanese malban, pistachio nougat, stuffed dates, marzipan, lawzeye & mlabbas.',
      ar: 'ملبن ونوغا لبنانية، تمور محشوة، مرصبان اللوز، لوزية، قرموش وملبّس فاخر.',
    },
    imageUrl: '/media/malban_c12b5d.webp',
    usesChocolateTypeTier: false,
    sortOrder: 2,
    active: true,
  },
  {
    id: 'builder-verdi',
    slug: 'verdi',
    name: { en: 'Verdi & Ashta Specialty Box', ar: 'علبة بيرانو فيردي والقشطة' },
    shortName: { en: 'Verdi & Ashta', ar: 'فيردي وقشطة' },
    description: {
      en: 'Emerald pistachio Verdi chocolate cups & Lebanese Ashta white-chocolate creations.',
      ar: 'تشكيلة بيرانو فيردي بالفستق الحلبي وشوكولا القشطة اللبنانية الفاخرة.',
    },
    imageUrl: '/media/verde_43c149.webp',
    usesChocolateTypeTier: false,
    sortOrder: 3,
    active: true,
  },
  {
    id: 'builder-crunch',
    slug: 'crunch',
    name: { en: 'Tarts, Cookies & Crunch Box', ar: 'علبة التارت والكوكيز والمقرمشات' },
    shortName: { en: 'Tarts & Crunch', ar: 'تارت ومقرمشات' },
    description: {
      en: 'Artisan tarts, dipped Lotus, Oreo, Adicto, cornflakes clusters, truffle balls & event cookies.',
      ar: 'تارت الشوكولا، لوتس وأوريو وأديكتو مغطسة، كورن فليكس، كرات البسكويت وكوكيز المناسبات.',
    },
    imageUrl: '/media/dsd_6f90dd.webp',
    usesChocolateTypeTier: false,
    sortOrder: 4,
    active: true,
  },
];

export const DEFAULT_SUBCATEGORY_BUILDER_MAP: Record<string, string> = {
  // 1. Classic Chocolate Box (Belgian / Peyrano / Yummy tiered)
  'sub-belgian': 'builder-chocolate',
  'sub-peyrano': 'builder-chocolate',
  'sub-special': 'builder-chocolate',
  'sub-transparent': 'builder-chocolate',
  'sub-sorina': 'builder-chocolate',
  'sub-special-a4': 'builder-chocolate',
  'sub-baby': 'builder-chocolate',

  // 2. Malban, Nouga, Dates & Lebanese Heritage Sweets Box
  'sub-malban': 'builder-heritage',
  'sub-dates': 'builder-heritage',
  'sub-marzipan': 'builder-heritage',
  'sub-sweeties': 'builder-heritage',
  'sub-candies': 'builder-heritage',

  // 3. Pistachio Verdi & Chocolate Ashta Specialty Box
  'sub-verdi': 'builder-verdi',
  'sub-ashta': 'builder-verdi',

  // 4. Tarts, Cookies & Crunch Box
  'sub-tart': 'builder-crunch',
  'sub-lotus': 'builder-crunch',
  'sub-oreo': 'builder-crunch',
  'sub-adicto': 'builder-crunch',
  'sub-cornflakes': 'builder-crunch',
  'sub-balls': 'builder-crunch',
  'sub-cookies': 'builder-crunch',
};

export function getBoxBuilders(
  settings?: Pick<StoreSettings, 'boxBuilders'>,
): BoxBuilderConfig[] {
  const configured = settings?.boxBuilders;
  const list =
    Array.isArray(configured) && configured.length > 0 ? configured : DEFAULT_BOX_BUILDERS;
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function resolveSubcategoryBoxBuilderId(
  sub: Pick<Subcategory, 'id' | 'defaultSellingMode' | 'boxBuilderId'>,
  builders: BoxBuilderConfig[],
): string | undefined {
  if (sub.defaultSellingMode !== 'box_filling') return undefined;
  if (sub.boxBuilderId && builders.some((b) => b.id === sub.boxBuilderId)) {
    return sub.boxBuilderId;
  }
  const defaultId = DEFAULT_SUBCATEGORY_BUILDER_MAP[sub.id];
  if (defaultId && builders.some((b) => b.id === defaultId)) {
    return defaultId;
  }
  return builders[0]?.id || 'builder-chocolate';
}

export function getDefaultBoxBuilderIdForSubcategory(subId: string): string | undefined {
  return DEFAULT_SUBCATEGORY_BUILDER_MAP[subId];
}

/**
 * Computes the USD box price for a non-chocolate-tiered (specialty) Box Builder in Simplified Mode:
 * - If the builder has a configured flat `fixedPricePerKg > 0`, uses `(targetWeightGrams / 1000) * fixedPricePerKg`.
 * - Otherwise, averages the selected flavors' `pricePerKg` (each flavor occupies an equal share of the box).
 */
export function computeSpecialtySimplifiedBoxPriceUsd(
  targetWeightGrams: number,
  selectedProducts: Array<Pick<Product, 'pricePerKg'>>,
  builder: Pick<BoxBuilderConfig, 'fixedPricePerKg'>,
  fallbackCatalogProducts?: Array<Pick<Product, 'pricePerKg'>>,
): number {
  const kg = targetWeightGrams / 1000;
  if (builder.fixedPricePerKg && Number(builder.fixedPricePerKg) > 0) {
    return Math.round(kg * Number(builder.fixedPricePerKg) * 100) / 100;
  }
  const pool = selectedProducts.length > 0 ? selectedProducts : fallbackCatalogProducts || [];
  const validRates = pool
    .map((p) => Number(p.pricePerKg || 0))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (validRates.length === 0) return 0;
  const avgKgRate = validRates.reduce((s, r) => s + r, 0) / validRates.length;
  return Math.round(kg * avgKgRate * 100) / 100;
}

export function getBuilderMinPricePerKg(
  builder: Pick<BoxBuilderConfig, 'fixedPricePerKg'>,
  builderProducts: Array<Pick<Product, 'pricePerKg'>>,
): number {
  if (builder.fixedPricePerKg && Number(builder.fixedPricePerKg) > 0) {
    return Number(builder.fixedPricePerKg);
  }
  const rates = builderProducts
    .map((p) => Number(p.pricePerKg || 0))
    .filter((n) => Number.isFinite(n) && n > 0);
  return rates.length > 0 ? Math.min(...rates) : 0;
}
