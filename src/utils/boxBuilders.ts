import type {
  BoxBuilderConfig,
  BoxQualityTier,
  Product,
  StoreSettings,
  Subcategory,
} from '../types';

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
    slug: 'malban-nouga',
    name: { en: 'Malban, Nouga & Man & Salwa Box', ar: 'علبة الملبن والنوغا والمنّ والسلوى' },
    shortName: { en: 'Malban, Nouga & Salwa', ar: 'ملبن ونوغا ومنّ وسلوى' },
    description: {
      en: 'Traditional Lebanese malban, pistachio nougat & Man & Salwa — choose Premium or Normal quality.',
      ar: 'ملبن ونوغا ومنّ وسلوى ومرصبان وملبّس لبناني أصيل — اختر الجودة الفاخرة أو العادية.',
    },
    imageUrl: '/media/malban_c12b5d.webp',
    usesChocolateTypeTier: false,
    qualityTiers: [
      {
        id: 'premium',
        name: { en: 'Premium Quality', ar: 'جودة فاخرة (بريميوم)' },
        description: {
          en: 'Extra whole green pistachios, luxury roasted nuts & super-grade cuts',
          ar: 'فستق حلبي ومكسرات فاخرة إضافية بجودة سوبر وإكسترا',
        },
        badge: { en: 'Extra Nuts', ar: 'إكسترا مكسرات' },
        pricePerKg: 26,
      },
      {
        id: 'normal',
        name: { en: 'Normal Quality', ar: 'جودة عادية (كلاسيك)' },
        description: {
          en: 'Classic everyday Lebanese malban, nouga & man & salwa assortment',
          ar: 'تشكيلة الملبن والنوغا والمنّ والسلوى الكلاسيكية اليومية',
        },
        pricePerKg: 18,
      },
    ],
    sortOrder: 2,
    active: true,
  },
  {
    id: 'builder-dates',
    slug: 'dates',
    name: { en: 'Stuffed & Chocolate Dates Box', ar: 'علبة التمور المحشوة والمغطّسة' },
    shortName: { en: 'Stuffed Dates', ar: 'علبة التمور' },
    description: {
      en: 'Plump Medjool-style dates stuffed with pistachio, cashew or almond & dipped in fine chocolate.',
      ar: 'تمور فاخرة محشوة بالفستق والكاجو واللوز ومغطّسة بالشوكولا والسمسم والرمان.',
    },
    imageUrl: '/media/ChatGPT_Image_Apr_24_2026_11_37_50_PM_38cdc8.webp',
    usesChocolateTypeTier: false,
    sortOrder: 3,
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
    fixedPricePerKg: 15,
    sortOrder: 4,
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
    fixedPricePerKg: 12,
    sortOrder: 5,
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

  // 2. Malban, Nouga & Man & Salwa Box (Premium vs Normal quality)
  'sub-malban': 'builder-heritage',
  'sub-marzipan': 'builder-heritage',
  'sub-sweeties': 'builder-heritage',
  'sub-candies': 'builder-heritage',

  // 3. Dedicated Stuffed & Chocolate Dates Box
  'sub-dates': 'builder-dates',

  // 4. Pistachio Verdi & Chocolate Ashta Specialty Box
  'sub-verdi': 'builder-verdi',
  'sub-ashta': 'builder-verdi',

  // 5. Tarts, Cookies & Crunch Box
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

export function getBuilderQualityTiers(
  builder?: Pick<BoxBuilderConfig, 'usesChocolateTypeTier' | 'qualityTiers'>,
): BoxQualityTier[] {
  if (!builder || builder.usesChocolateTypeTier) return [];
  if (!Array.isArray(builder.qualityTiers)) return [];
  return builder.qualityTiers.filter(
    (t) => Boolean(t?.id) && Number.isFinite(Number(t.pricePerKg)) && Number(t.pricePerKg) > 0,
  );
}

export function resolveBoxQualityTier(
  builder: Pick<BoxBuilderConfig, 'usesChocolateTypeTier' | 'qualityTiers'> | undefined,
  tierId?: string,
): BoxQualityTier | undefined {
  const tiers = getBuilderQualityTiers(builder);
  if (tiers.length === 0) return undefined;
  return (tierId ? tiers.find((t) => t.id === tierId) : undefined) || tiers[0];
}

/**
 * Computes the USD box price for a non-chocolate-tiered (specialty) Box Builder in Simplified Mode:
 * 1. If the builder defines `qualityTiers` (e.g. Premium vs Normal), uses `(targetWeightGrams / 1000) * selectedTier.pricePerKg`.
 * 2. Else if the builder has a configured flat `fixedPricePerKg > 0`, uses `(targetWeightGrams / 1000) * fixedPricePerKg`.
 * 3. Otherwise, averages the selected flavors' `pricePerKg` (each flavor occupies an equal share of the box).
 */
export function computeSpecialtySimplifiedBoxPriceUsd(
  targetWeightGrams: number,
  selectedProducts: Array<Pick<Product, 'pricePerKg'>>,
  builder: Pick<BoxBuilderConfig, 'usesChocolateTypeTier' | 'qualityTiers' | 'fixedPricePerKg'>,
  fallbackCatalogProducts?: Array<Pick<Product, 'pricePerKg'>>,
  selectedQualityTierId?: string,
): number {
  const kg = targetWeightGrams / 1000;
  const tier = resolveBoxQualityTier(builder, selectedQualityTierId);
  if (tier) {
    return Math.round(kg * Number(tier.pricePerKg) * 100) / 100;
  }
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
  builder: Pick<BoxBuilderConfig, 'usesChocolateTypeTier' | 'qualityTiers' | 'fixedPricePerKg'>,
  builderProducts: Array<Pick<Product, 'pricePerKg'>>,
): number {
  const tiers = getBuilderQualityTiers(builder);
  if (tiers.length > 0) {
    return Math.min(...tiers.map((t) => Number(t.pricePerKg)));
  }
  if (builder.fixedPricePerKg && Number(builder.fixedPricePerKg) > 0) {
    return Number(builder.fixedPricePerKg);
  }
  const rates = builderProducts
    .map((p) => Number(p.pricePerKg || 0))
    .filter((n) => Number.isFinite(n) && n > 0);
  return rates.length > 0 ? Math.min(...rates) : 0;
}
