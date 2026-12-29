import type {
  ChocolateTypeId,
  ChocolateTypePricing,
  CustomBoxFlavorSelection,
  CustomBoxOrderItem,
  LocalizedText,
  Product,
  StoreSettings,
} from '../types';

export interface ChocolateTypeOption {
  id: ChocolateTypeId;
  name: LocalizedText;
  shortName: LocalizedText;
  variantLabel: LocalizedText;
  swatch: string;
  tier: 'belgian' | 'peyrano' | 'special';
  defaultPricePerKg: number;
  isSpecial?: boolean;
  legacyOnly?: boolean;
}

export const DEFAULT_CHOCOLATE_TYPE_PRICES: ChocolateTypePricing = {
  belgian_milk: 30,
  belgian_dark: 30,
  belgian: 30,
  peyrano_milk: 25,
  peyrano_dark: 25,
  peyrano_white: 25,
  special_milk: 15,
  special_dark: 15,
  special_white: 15,
};

/**
 * All supported chocolate types across both Simplified Box Mode and Detailed Piece Mode.
 * "Yummy" replaces the former "Special" label while keeping `special_*` IDs for 100% D1 backwards compatibility.
 */
export const PEYRANO_CHOCOLATE_TYPES: ChocolateTypeOption[] = [
  {
    id: 'belgian_milk',
    name: { en: 'Belgian Milk Chocolate', ar: 'شوكولا بلجيكية بالحليب' },
    shortName: { en: 'Belgian Milk', ar: 'بلجيكي حليب' },
    variantLabel: { en: 'Milk', ar: 'حليب' },
    swatch: '#5C331D',
    tier: 'belgian',
    defaultPricePerKg: 30,
    isSpecial: true,
  },
  {
    id: 'belgian_dark',
    name: { en: 'Belgian Dark Chocolate', ar: 'شوكولا بلجيكية داكنة' },
    shortName: { en: 'Belgian Dark', ar: 'بلجيكي داكن' },
    variantLabel: { en: 'Dark', ar: 'داكن' },
    swatch: '#26120B',
    tier: 'belgian',
    defaultPricePerKg: 30,
    isSpecial: true,
  },
  {
    id: 'belgian',
    name: { en: 'Belgian Chocolate', ar: 'شوكولا بلجيكية' },
    shortName: { en: 'Belgian', ar: 'بلجيكي' },
    variantLabel: { en: 'Classic', ar: 'كلاسيك' },
    swatch: '#4A2715',
    tier: 'belgian',
    defaultPricePerKg: 30,
    isSpecial: true,
    legacyOnly: true,
  },
  {
    id: 'peyrano_milk',
    name: { en: 'Peyrano Milk Chocolate', ar: 'شوكولا بيرانو بالحليب' },
    shortName: { en: 'Peyrano Milk', ar: 'بيرانو حليب' },
    variantLabel: { en: 'Milk', ar: 'حليب' },
    swatch: '#7B4B2A',
    tier: 'peyrano',
    defaultPricePerKg: 25,
  },
  {
    id: 'peyrano_dark',
    name: { en: 'Peyrano Dark Chocolate', ar: 'شوكولا بيرانو داكنة' },
    shortName: { en: 'Peyrano Dark', ar: 'بيرانو داكن' },
    variantLabel: { en: 'Dark', ar: 'داكن' },
    swatch: '#2D1810',
    tier: 'peyrano',
    defaultPricePerKg: 25,
  },
  {
    id: 'peyrano_white',
    name: { en: 'Peyrano White Chocolate', ar: 'شوكولا بيرانو بيضاء' },
    shortName: { en: 'Peyrano White', ar: 'بيرانو أبيض' },
    variantLabel: { en: 'White', ar: 'أبيض' },
    swatch: '#EFE2C6',
    tier: 'peyrano',
    defaultPricePerKg: 25,
    legacyOnly: true,
  },
  {
    id: 'special_milk',
    name: { en: 'Yummy Milk Chocolate', ar: 'شوكولا يامي بالحليب' },
    shortName: { en: 'Yummy Milk', ar: 'يامي حليب' },
    variantLabel: { en: 'Milk', ar: 'حليب' },
    swatch: '#9B6334',
    tier: 'special',
    defaultPricePerKg: 15,
  },
  {
    id: 'special_dark',
    name: { en: 'Yummy Dark Chocolate', ar: 'شوكولا يامي داكنة' },
    shortName: { en: 'Yummy Dark', ar: 'يامي داكن' },
    variantLabel: { en: 'Dark', ar: 'داكن' },
    swatch: '#1A0C06',
    tier: 'special',
    defaultPricePerKg: 15,
  },
  {
    id: 'special_white',
    name: { en: 'Yummy White Chocolate', ar: 'شوكولا يامي بيضاء' },
    shortName: { en: 'Yummy White', ar: 'يامي أبيض' },
    variantLabel: { en: 'White', ar: 'أبيض' },
    swatch: '#F4E9D2',
    tier: 'special',
    defaultPricePerKg: 15,
  },
];

/** Exact 7 chocolate types offered in Simplified Box Mode (and primary selector in Detailed Mode). */
export const SIMPLIFIED_CHOCOLATE_TYPE_IDS: ChocolateTypeId[] = [
  'belgian_milk',
  'belgian_dark',
  'peyrano_milk',
  'peyrano_dark',
  'special_milk',
  'special_dark',
  'special_white',
];

export const ACTIVE_CHOCOLATE_TYPES: ChocolateTypeOption[] = PEYRANO_CHOCOLATE_TYPES.filter(
  (opt) => !opt.legacyOnly,
);

/** Maximum number of distinct flavor types allowed per box size in Simplified Assortment Mode. */
export const SIMPLIFIED_BOX_MAX_FLAVORS_BY_GRAMS: Record<number, number> = {
  500: 7,
  1000: 12,
  1500: 15,
  2000: 18,
};

export function getMaxFlavorsForBoxGrams(targetGrams: number): number {
  const rounded = Math.round(targetGrams);
  if (SIMPLIFIED_BOX_MAX_FLAVORS_BY_GRAMS[rounded]) {
    return SIMPLIFIED_BOX_MAX_FLAVORS_BY_GRAMS[rounded];
  }
  if (rounded <= 500) return 7;
  if (rounded <= 1000) return 12;
  if (rounded <= 1500) return 15;
  return 18;
}

export function isSimplifiedBoxItem(
  item: Pick<CustomBoxOrderItem, 'builderMode' | 'boxChocolateType'>,
): boolean {
  return item.builderMode === 'simplified_flavors';
}

export function computeSimplifiedBoxPriceUsd(
  targetWeightGrams: number,
  chocolateType: ChocolateTypeId,
  settings?: Pick<StoreSettings, 'chocolateTypePrices'>,
): number {
  const prices = getChocolateTypePrices(settings);
  const perKg = prices[chocolateType] ?? DEFAULT_CHOCOLATE_TYPE_PRICES[chocolateType] ?? 25;
  return Math.round((targetWeightGrams / 1000) * perKg * 100) / 100;
}

const CUSTOMIZABLE_SUBCATEGORY_IDS = new Set([
  'sub-belgian',
  'sub-peyrano',
  'sub-special',
  'sub-transparent',
  'sub-sorina',
  'sub-special-a4',
  'sub-baby',
]);

export function getChocolateTypeOption(id?: string): ChocolateTypeOption | undefined {
  if (!id) return undefined;
  return PEYRANO_CHOCOLATE_TYPES.find((opt) => opt.id === id);
}

export function isValidChocolateTypeId(id?: string): id is ChocolateTypeId {
  return Boolean(id && PEYRANO_CHOCOLATE_TYPES.some((opt) => opt.id === id));
}

export function getChocolateTypePrices(
  settings?: Pick<StoreSettings, 'chocolateTypePrices'>,
): ChocolateTypePricing {
  const custom = settings?.chocolateTypePrices;
  const parseNum = (val: unknown, fallback: number) =>
    val != null && Number.isFinite(Number(val)) ? Number(val) : fallback;

  const belgianLegacy = parseNum(custom?.belgian, DEFAULT_CHOCOLATE_TYPE_PRICES.belgian);
  const belgianMilk = parseNum(custom?.belgian_milk, belgianLegacy);
  const belgianDark = parseNum(custom?.belgian_dark, belgianLegacy);
  const peyranoMilk = parseNum(custom?.peyrano_milk, DEFAULT_CHOCOLATE_TYPE_PRICES.peyrano_milk);
  const peyranoDark = parseNum(custom?.peyrano_dark, peyranoMilk);
  const peyranoWhite = parseNum(custom?.peyrano_white, peyranoMilk);
  const yummyMilk = parseNum(custom?.special_milk, DEFAULT_CHOCOLATE_TYPE_PRICES.special_milk);
  const yummyDark = parseNum(custom?.special_dark, yummyMilk);
  const yummyWhite = parseNum(custom?.special_white, yummyMilk);

  return {
    belgian_milk: belgianMilk,
    belgian_dark: belgianDark,
    belgian: belgianMilk,
    peyrano_milk: peyranoMilk,
    peyrano_dark: peyranoDark,
    peyrano_white: peyranoWhite,
    special_milk: yummyMilk,
    special_dark: yummyDark,
    special_white: yummyWhite,
  };
}

export function supportsChocolateTypeSelection(
  product: Pick<Product, 'sellingMode' | 'subcategoryId' | 'allowChocolateTypeChoice' | 'defaultChocolateType'>,
): boolean {
  if (product.sellingMode !== 'box_filling') return false;
  if (typeof product.allowChocolateTypeChoice === 'boolean') {
    return product.allowChocolateTypeChoice;
  }
  if (isValidChocolateTypeId(product.defaultChocolateType)) {
    return true;
  }
  return CUSTOMIZABLE_SUBCATEGORY_IDS.has(product.subcategoryId);
}

export function getDefaultChocolateType(
  product: Pick<Product, 'name' | 'subcategoryId' | 'defaultChocolateType'>,
): ChocolateTypeId {
  if (isValidChocolateTypeId(product.defaultChocolateType)) {
    if (product.defaultChocolateType === 'belgian') {
      const enLower = (product.name?.en || '').toLowerCase();
      return enLower.includes('dark') || enLower.includes('noir') ? 'belgian_dark' : 'belgian_milk';
    }
    return product.defaultChocolateType;
  }
  const enLower = (product.name?.en || '').toLowerCase();
  if (product.subcategoryId === 'sub-belgian') {
    return enLower.includes('dark') || enLower.includes('noir') ? 'belgian_dark' : 'belgian_milk';
  }
  const isSpecialSub =
    product.subcategoryId === 'sub-special' || product.subcategoryId === 'sub-special-a4';
  if (isSpecialSub) {
    if (enLower.includes('white')) return 'special_white';
    return enLower.includes('dark') || enLower.includes('noir') ? 'special_dark' : 'special_milk';
  }
  if (enLower.includes('dark') || enLower.includes('noir')) return 'peyrano_dark';
  return 'peyrano_milk';
}

/**
 * Resolves the live price per kg for any box-filling product:
 * - For chocolate-type pieces, pricing ALWAYS derives from the selected (or default)
 *   chocolate type's $/kg rate in StoreSettings (Belgian $30, Peyrano $25, Yummy $15 by default).
 * - For non-chocolate items (Malban, Marzipan, Dates, Cookies, etc.), uses product.pricePerKg.
 */
export function getEffectivePricePerKg(
  product: Pick<
    Product,
    'sellingMode' | 'subcategoryId' | 'name' | 'pricePerKg' | 'allowChocolateTypeChoice' | 'defaultChocolateType'
  >,
  settings?: Pick<StoreSettings, 'chocolateTypePrices'>,
  selectedChocType?: ChocolateTypeId,
): number {
  if (supportsChocolateTypeSelection(product)) {
    const prices = getChocolateTypePrices(settings);
    const resolvedType =
      selectedChocType && isValidChocolateTypeId(selectedChocType)
        ? selectedChocType
        : getDefaultChocolateType(product);
    return prices[resolvedType];
  }
  return product.pricePerKg ?? 0;
}

export interface ResolvedFlavorChocolateMeta {
  hasChocolateType: boolean;
  selectedOption?: ChocolateTypeOption;
  selectedLabelEn: string;
  selectedLabelAr: string;
  defaultOption?: ChocolateTypeOption;
  isCustomized: boolean;
}

/**
 * Resolves the selected chocolate type vs. the product's default chocolate type for
 * Admin Order Details & Printable Packing Slips:
 * - `isCustomized === false` -> show GREEN "Default" / "لا تعديل"
 * - `isCustomized === true`  -> show RED "Modified" / "معدّل" + updated chocolate type
 */
export function resolveFlavorChocolateMeta(
  flavor: CustomBoxFlavorSelection,
  products?: Product[],
): ResolvedFlavorChocolateMeta {
  const matched = products?.find((p) => p.id === flavor.productId);
  const supports = matched ? supportsChocolateTypeSelection(matched) : Boolean(flavor.chocolateType);
  if (!supports && !flavor.chocolateType) {
    return {
      hasChocolateType: false,
      selectedLabelEn: '',
      selectedLabelAr: '',
      isCustomized: false,
    };
  }

  const defaultId: ChocolateTypeId | undefined =
    flavor.defaultChocolateType && isValidChocolateTypeId(flavor.defaultChocolateType)
      ? flavor.defaultChocolateType
      : matched
        ? getDefaultChocolateType(matched)
        : undefined;

  const selectedId: ChocolateTypeId | undefined =
    flavor.chocolateType && isValidChocolateTypeId(flavor.chocolateType)
      ? flavor.chocolateType
      : defaultId;

  const selectedOption = getChocolateTypeOption(selectedId);
  const defaultOption = getChocolateTypeOption(defaultId);

  const isCustomized =
    typeof flavor.isChocolateCustomized === 'boolean'
      ? flavor.isChocolateCustomized
      : Boolean(selectedId && defaultId && selectedId !== defaultId);

  return {
    hasChocolateType: Boolean(selectedOption || flavor.chocolateTypeLabel),
    selectedOption,
    selectedLabelEn: flavor.chocolateTypeLabel?.en || selectedOption?.name.en || '',
    selectedLabelAr: flavor.chocolateTypeLabel?.ar || selectedOption?.name.ar || '',
    defaultOption,
    isCustomized,
  };
}
