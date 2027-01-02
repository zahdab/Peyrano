import type {
  BoxBuilderConfig,
  BoxQualityTier,
  BoxSizeImages,
  Product,
  StoreSettings,
  Subcategory,
} from '../types';

export const BOX_SIZE_SLOTS = [
  {
    key: '0.5' as const,
    kg: 0.5 as const,
    grams: 500,
    maxFlavors: 7,
    labelEn: 'Half Kilo Box',
    labelAr: 'علبة نصف كيلو',
    defaultImageUrl: '/media/ChatGPT_Image_Jan_22_2026_05_26_05_AM_1776b6.webp',
  },
  {
    key: '1' as const,
    kg: 1 as const,
    grams: 1000,
    maxFlavors: 12,
    labelEn: 'Classic 1 kg Box',
    labelAr: 'علبة كيلو كلاسيكية',
    defaultImageUrl: '/media/ChatGPT_Image_Apr_25_2026_06_43_23_AM_8d1b9e.webp',
  },
  {
    key: '1.5' as const,
    kg: 1.5 as const,
    grams: 1500,
    maxFlavors: 15,
    labelEn: 'Sharing 1.5 kg Box',
    labelAr: 'علبة كيلو ونصف',
    defaultImageUrl: '/media/ch_aef72a.webp',
  },
  {
    key: '2' as const,
    kg: 2 as const,
    grams: 2000,
    maxFlavors: 18,
    labelEn: 'Grand 2 kg Box',
    labelAr: 'علبة كيلوين فاخرة',
    defaultImageUrl: '/media/R6II4649_9cedd4.webp',
  },
] as const;

export function getBoxSizeImageUrl(
  kg: 0.5 | 1 | 1.5 | 2,
  settings?: Pick<StoreSettings, 'boxSizeImages'>,
  builder?: Pick<BoxBuilderConfig, 'boxSizeImages'>,
): string {
  const key = String(kg) as keyof BoxSizeImages;
  const builderOverride = builder?.boxSizeImages?.[key]?.trim();
  if (builderOverride) return builderOverride;
  const globalOverride = settings?.boxSizeImages?.[key]?.trim();
  if (globalOverride) return globalOverride;
  return BOX_SIZE_SLOTS.find((s) => s.kg === kg)?.defaultImageUrl || '';
}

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
      en: 'Traditional Lebanese malban, pistachio nougat & Man & Salwa — choose Speciale or Regular.',
      ar: 'ملبن ونوغا ومنّ وسلوى ومرصبان لبناني أصيل — اختر سبيسيال أو عادي.',
    },
    imageUrl: '/media/malban_c12b5d.webp',
    usesChocolateTypeTier: false,
    tierStepTitle: { en: 'Choose Speciale or Regular', ar: 'اختر سبيسيال أو عادي' },
    qualityTiers: [
      {
        id: 'premium',
        name: { en: 'Speciale', ar: 'سبيسيال' },
        description: {
          en: 'Extra whole green pistachios, luxury roasted nuts & super-grade cuts',
          ar: 'فستق حلبي ومكسرات فاخرة إضافية بجودة سوبر وإكسترا',
        },
        badge: { en: 'Extra Nuts', ar: 'إكسترا مكسرات' },
        pricePerKg: 26,
      },
      {
        id: 'normal',
        name: { en: 'Regular', ar: 'عادي' },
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
    shortName: { en: 'Stuffed & Dipped Dates', ar: 'علبة التمور' },
    description: {
      en: 'Choose Stuffed Dates ($20/kg) or Chocolate-Dipped Dates ($15/kg) — packed fresh to order.',
      ar: 'اختر التمر المحشو بالمكسرات ($20/كغ) أو التمر المغطّس بالشوكولا ($15/كغ).',
    },
    imageUrl: '/media/ChatGPT_Image_Apr_24_2026_11_37_50_PM_38cdc8.webp',
    usesChocolateTypeTier: false,
    tierStepTitle: { en: 'Choose Dates Type', ar: 'اختر نوع التمور' },
    qualityTiers: [
      {
        id: 'stuffed',
        name: { en: 'Stuffed Dates', ar: 'تمر محشو بالمكسرات' },
        description: {
          en: 'Plump dates filled with whole pistachios, roasted cashews or almonds',
          ar: 'تمور فاخرة محشوة بالفستق الحلبي أو الكاجو أو اللوز المحمص',
        },
        badge: { en: 'Whole Nuts', ar: 'مكسرات كاملة' },
        pricePerKg: 20,
        allowedProductIds: ['dat-d0158', 'dat-d0157', 'dat-d0156'],
      },
      {
        id: 'dipped',
        name: { en: 'Chocolate-Dipped Dates', ar: 'تمر مغطّس بالشوكولا' },
        description: {
          en: 'Almond-filled dates dipped in milk, dark or white chocolate with sesame, pomegranate & crispy rice',
          ar: 'تمور محشوة باللوز ومغطّسة بالشوكولا بالحليب أو الداكنة أو البيضاء مع السمسم والرمان والأرز المقرمش',
        },
        pricePerKg: 15,
        allowedProductIds: [
          'dat-d0154',
          'dat-d0150',
          'dat-d0151',
          'dat-d0152',
          'dat-d0153',
          'dat-d0155',
        ],
      },
    ],
    sortOrder: 3,
    active: true,
  },
  {
    id: 'builder-mlabbas',
    slug: 'mlabbas',
    name: { en: 'Mlabbas & Dragees Box', ar: 'علبة الملبّس' },
    shortName: { en: 'Mlabbas & Dragees', ar: 'علبة الملبّس' },
    description: {
      en: 'Traditional Lebanese wedding mlabbas & coated dragees — choose Only Chocolate, Only Almond, or Chocolate & Almond.',
      ar: 'ملبّس الأعراس والمناسبات اللبناني الفاخر — اختر شوكولا فقط أو لوز فقط أو شوكولا ولوز.',
    },
    imageUrl: '/media/ChatGPT_Image_Apr_25_2026_01_07_23_AM_856294.webp',
    usesChocolateTypeTier: false,
    tierStepTitle: { en: 'Choose Mlabbas Type', ar: 'اختر نوع الملبّس' },
    qualityTiers: [
      {
        id: 'chocolate_only',
        name: { en: 'Only Chocolate', ar: 'شوكولا فقط' },
        description: {
          en: 'Candy-coated chocolate dragees & Smarties chocolate balls',
          ar: 'ملبّس وكرات شوكولا ملونة بطبقة سكر مقرمشة',
        },
        pricePerKg: 16,
      },
      {
        id: 'almond_only',
        name: { en: 'Only Almond', ar: 'لوز فقط' },
        description: {
          en: 'Classic crisp sugar-coated roasted wedding almonds (ivory & pastel)',
          ar: 'لوز محمص ملبّس تقليدي للأعراس والضيافة (أبيض وباستيل)',
        },
        badge: { en: 'Classic', ar: 'كلاسيك' },
        pricePerKg: 18,
      },
      {
        id: 'chocolate_almond',
        name: { en: 'Chocolate & Almond', ar: 'شوكولا ولوز' },
        description: {
          en: 'Roasted almonds layered in fine chocolate & crisp dragee sugar shell',
          ar: 'لوز محمص مغلف بالشوكولا وقشرة الملبّس المقرمشة',
        },
        badge: { en: 'Signature', ar: 'مميز' },
        pricePerKg: 18,
      },
    ],
    sortOrder: 4,
    active: true,
  },
  {
    id: 'builder-bonbons',
    slug: 'bonbons',
    name: { en: 'Bonbons & Candies Box', ar: 'علبة البونبون والسكاكر' },
    shortName: { en: 'Bonbons & Candies', ar: 'بونبون وسكاكر' },
    description: {
      en: 'Wrapped milk bonbons, creamy toffees, chocolate eclairs, fruit jellies, Toffix chews & fresh mints.',
      ar: 'بونبون الحليب المغلّف، توفي كريمي، إكلير بالشوكولا، جيلي الفواكه، توفيكس وسكاكر النعناع.',
    },
    imageUrl: '/media/CC19_858b9e.webp',
    usesChocolateTypeTier: false,
    fixedPricePerKg: 15,
    sortOrder: 5,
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
    sortOrder: 6,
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
    sortOrder: 7,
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

  // 3. Dedicated Stuffed & Chocolate Dates Box (Stuffed $20/kg vs Dipped $15/kg)
  'sub-dates': 'builder-dates',

  // 4. Dedicated Mlabbas & Dragees Box (Only Chocolate / Only Almond / Chocolate & Almond)
  'sub-mlabbas': 'builder-mlabbas',

  // 5. Dedicated Bonbons & Candies Box (Wrapped bonbons, toffees, fruit jellies & chews)
  'sub-candies': 'builder-bonbons',

  // 6. Pistachio Verdi & Chocolate Ashta Specialty Box ($15/kg)
  'sub-verdi': 'builder-verdi',
  'sub-ashta': 'builder-verdi',

  // 7. Tarts, Cookies & Crunch Box ($12/kg)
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
