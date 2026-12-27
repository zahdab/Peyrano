import type {
  ChocolateTypeId,
  ChocolateTypePricing,
  CustomBoxFlavorSelection,
  LocalizedText,
  Product,
  StoreSettings,
} from '../types';

export interface ChocolateTypeOption {
  id: ChocolateTypeId;
  name: LocalizedText;
  shortName: LocalizedText;
  swatch: string;
  tier: 'belgian' | 'peyrano' | 'special';
  defaultPricePerKg: number;
  isSpecial?: boolean;
}

export const DEFAULT_CHOCOLATE_TYPE_PRICES: ChocolateTypePricing = {
  belgian: 30,
  peyrano_milk: 25,
  peyrano_dark: 25,
  peyrano_white: 25,
  special_milk: 15,
  special_dark: 15,
};

export const PEYRANO_CHOCOLATE_TYPES: ChocolateTypeOption[] = [
  {
    id: 'belgian',
    name: { en: 'Belgian Chocolate', ar: 'شوكولا بلجيكية' },
    shortName: { en: 'Belgian', ar: 'بلجيكي' },
    swatch: '#4A2715',
    tier: 'belgian',
    defaultPricePerKg: 30,
    isSpecial: true,
  },
  {
    id: 'peyrano_milk',
    name: { en: 'Peyrano Milk Chocolate', ar: 'شوكولا بيرانو بالحليب' },
    shortName: { en: 'Peyrano Milk', ar: 'بيرانو حليب' },
    swatch: '#7B4B2A',
    tier: 'peyrano',
    defaultPricePerKg: 25,
  },
  {
    id: 'peyrano_dark',
    name: { en: 'Peyrano Dark Chocolate', ar: 'شوكولا بيرانو داكنة' },
    shortName: { en: 'Peyrano Dark', ar: 'بيرانو داكن' },
    swatch: '#2D1810',
    tier: 'peyrano',
    defaultPricePerKg: 25,
  },
  {
    id: 'peyrano_white',
    name: { en: 'Peyrano White Chocolate', ar: 'شوكولا بيرانو بيضاء' },
    shortName: { en: 'Peyrano White', ar: 'بيرانو أبيض' },
    swatch: '#EFE2C6',
    tier: 'peyrano',
    defaultPricePerKg: 25,
  },
  {
    id: 'special_milk',
    name: { en: 'Special Milk Chocolate', ar: 'شوكولا سبسيال بالحليب' },
    shortName: { en: 'Special Milk', ar: 'سبسيال حليب' },
    swatch: '#9B6334',
    tier: 'special',
    defaultPricePerKg: 15,
  },
  {
    id: 'special_dark',
    name: { en: 'Special Dark Chocolate', ar: 'شوكولا سبسيال داكنة' },
    shortName: { en: 'Special Dark', ar: 'سبسيال داكن' },
    swatch: '#1A0C06',
    tier: 'special',
    defaultPricePerKg: 15,
  },
];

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
  return {
    belgian:
      custom?.belgian != null && Number.isFinite(Number(custom.belgian))
        ? Number(custom.belgian)
        : DEFAULT_CHOCOLATE_TYPE_PRICES.belgian,
    peyrano_milk:
      custom?.peyrano_milk != null && Number.isFinite(Number(custom.peyrano_milk))
        ? Number(custom.peyrano_milk)
        : DEFAULT_CHOCOLATE_TYPE_PRICES.peyrano_milk,
    peyrano_dark:
      custom?.peyrano_dark != null && Number.isFinite(Number(custom.peyrano_dark))
        ? Number(custom.peyrano_dark)
        : DEFAULT_CHOCOLATE_TYPE_PRICES.peyrano_dark,
    peyrano_white:
      custom?.peyrano_white != null && Number.isFinite(Number(custom.peyrano_white))
        ? Number(custom.peyrano_white)
        : DEFAULT_CHOCOLATE_TYPE_PRICES.peyrano_white,
    special_milk:
      custom?.special_milk != null && Number.isFinite(Number(custom.special_milk))
        ? Number(custom.special_milk)
        : DEFAULT_CHOCOLATE_TYPE_PRICES.special_milk,
    special_dark:
      custom?.special_dark != null && Number.isFinite(Number(custom.special_dark))
        ? Number(custom.special_dark)
        : DEFAULT_CHOCOLATE_TYPE_PRICES.special_dark,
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
    return product.defaultChocolateType;
  }
  if (product.subcategoryId === 'sub-belgian') {
    return 'belgian';
  }
  const enLower = (product.name?.en || '').toLowerCase();
  const isSpecialSub =
    product.subcategoryId === 'sub-special' || product.subcategoryId === 'sub-special-a4';
  if (isSpecialSub) {
    return enLower.includes('dark') || enLower.includes('noir') ? 'special_dark' : 'special_milk';
  }
  if (enLower.includes('white')) return 'peyrano_white';
  if (enLower.includes('dark') || enLower.includes('noir')) return 'peyrano_dark';
  return 'peyrano_milk';
}

/**
 * Resolves the live price per kg for any box-filling product:
 * - For chocolate-type pieces, pricing ALWAYS derives from the selected (or default)
 *   chocolate type's $/kg rate in StoreSettings (Belgian $30, Peyrano $25, Special $15 by default).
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
