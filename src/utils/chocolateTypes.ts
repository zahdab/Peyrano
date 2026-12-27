import type { ChocolateTypeId, LocalizedText, Product } from '../types';

export interface ChocolateTypeOption {
  id: ChocolateTypeId;
  name: LocalizedText;
  shortName: LocalizedText;
  swatch: string;
  isSpecial?: boolean;
}

export const PEYRANO_CHOCOLATE_TYPES: ChocolateTypeOption[] = [
  {
    id: 'peyrano_milk',
    name: { en: 'Peyrano Milk Chocolate', ar: 'شوكولا بيرانو بالحليب' },
    shortName: { en: 'Peyrano Milk', ar: 'بيرانو حليب' },
    swatch: '#7B4B2A',
  },
  {
    id: 'peyrano_dark',
    name: { en: 'Peyrano Dark Chocolate', ar: 'شوكولا بيرانو داكنة' },
    shortName: { en: 'Peyrano Dark', ar: 'بيرانو داكن' },
    swatch: '#2D1810',
  },
  {
    id: 'peyrano_white',
    name: { en: 'Peyrano White Chocolate', ar: 'شوكولا بيرانو بيضاء' },
    shortName: { en: 'Peyrano White', ar: 'بيرانو أبيض' },
    swatch: '#EFE2C6',
  },
  {
    id: 'special_milk',
    name: { en: 'Special Milk Chocolate', ar: 'شوكولا سبسيال بالحليب' },
    shortName: { en: 'Special Milk', ar: 'سبسيال حليب' },
    swatch: '#9B6334',
    isSpecial: true,
  },
  {
    id: 'special_dark',
    name: { en: 'Special Dark Chocolate', ar: 'شوكولا سبسيال داكنة' },
    shortName: { en: 'Special Dark', ar: 'سبسيال داكن' },
    swatch: '#1A0C06',
    isSpecial: true,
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

export function supportsChocolateTypeSelection(
  product: Pick<Product, 'sellingMode' | 'subcategoryId' | 'allowChocolateTypeChoice'>,
): boolean {
  if (product.sellingMode !== 'box_filling') return false;
  if (typeof product.allowChocolateTypeChoice === 'boolean') {
    return product.allowChocolateTypeChoice;
  }
  return CUSTOMIZABLE_SUBCATEGORY_IDS.has(product.subcategoryId);
}

export function getDefaultChocolateType(
  product: Pick<Product, 'name' | 'subcategoryId'>,
): ChocolateTypeId {
  const enLower = (product.name?.en || '').toLowerCase();
  const isSpecialSub = product.subcategoryId === 'sub-special' || product.subcategoryId === 'sub-special-a4';
  if (enLower.includes('white')) return 'peyrano_white';
  if (enLower.includes('dark') || enLower.includes('noir')) {
    return isSpecialSub ? 'special_dark' : 'peyrano_dark';
  }
  return isSpecialSub ? 'special_milk' : 'peyrano_milk';
}
