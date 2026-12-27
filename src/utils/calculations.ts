import type { CartItem, CustomBoxFlavorSelection, Language, LocalizedText, Product } from '../types';

export function tLoc(text: LocalizedText | undefined, lang: Language): string {
  if (!text) return '';
  return text[lang] || text.en || text.ar || '';
}

export function getPieceWeightGrams(product: Pick<Product, 'pieceWeightGrams'>): number {
  const w = Number(product.pieceWeightGrams);
  return Number.isFinite(w) && w >= 1 ? Math.round(w * 10) / 10 : 18;
}

/**
 * Always resolves the exact whole number of chocolate pieces the packer needs to place
 * in the box — whether the customer ordered via ~100g increments, individual pieces,
 * or a legacy order where only grams were stored.
 */
export function resolveFlavorPieces(
  flavor: CustomBoxFlavorSelection,
  products?: Product[],
): { pieces: number; pieceWeightGrams: number } {
  const matched = products?.find((p) => p.id === flavor.productId);
  const unitWeight =
    flavor.pieceWeightGrams && flavor.pieceWeightGrams > 0
      ? flavor.pieceWeightGrams
      : matched
        ? getPieceWeightGrams(matched)
        : 18;
  const pieces =
    flavor.pieces && flavor.pieces > 0
      ? Math.round(flavor.pieces)
      : Math.max(1, Math.round(flavor.grams / unitWeight));
  return { pieces, pieceWeightGrams: unitWeight };
}

export function computeBoxTotalPieces(
  flavors: CustomBoxFlavorSelection[],
  products?: Product[],
): number {
  return flavors.reduce((sum, f) => sum + resolveFlavorPieces(f, products).pieces, 0);
}

/** Number of whole chocolate pieces whose total weight is closest to 100g. */
export function getApprox100gPieces(pieceWeightGrams: number): number {
  const w = Math.max(1, pieceWeightGrams);
  return Math.max(1, Math.round(100 / w));
}

/**
 * Pieces to add on one "+" click:
 * - Normally adds the closest whole-piece count to 100g.
 * - When close to filling the box, caps at the exact pieces needed to reach
 *   or slightly exceed the target weight without overshooting wildly.
 */
export function getAddPiecesForStep(pieceWeightGrams: number, remainingGrams: number): number {
  if (remainingGrams <= 0) return 0;
  const w = Math.max(1, pieceWeightGrams);
  const approx100 = getApprox100gPieces(w);
  const neededToFinish = Math.max(1, Math.ceil(remainingGrams / w));
  return Math.min(approx100, neededToFinish);
}

export function computeBoxContentsCost(flavors: CustomBoxFlavorSelection[]): number {
  const raw = flavors.reduce((sum, f) => {
    const unitsOf100g = f.grams / 100;
    return sum + f.unitPricePer100g * unitsOf100g;
  }, 0);
  return Math.round(raw * 100) / 100;
}

export function computeCartWeightGrams(items: CartItem[]): number {
  return items.reduce((sum, item) => {
    if (item.type === 'custom_box') {
      return sum + (item.actualWeightGrams ?? item.targetWeightGrams);
    }
    return sum + item.unitWeightGrams * item.quantity;
  }, 0);
}

export function computeCartSubtotalUsd(items: CartItem[]): number {
  const raw = items.reduce((sum, item) => sum + item.computedSubtotalUsd, 0);
  return Math.round(raw * 100) / 100;
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function formatWeight(grams: number, lang: Language): string {
  if (grams >= 1000) {
    const kg = grams / 1000;
    const formatted = Number.isInteger(kg) ? kg.toString() : kg.toFixed(2).replace(/\.?0+$/, '');
    return lang === 'ar' ? `${formatted} كغ` : `${formatted} kg`;
  }
  return lang === 'ar' ? `${grams} غ` : `${grams}g`;
}

export function compressImageFile(file: File, maxDim = 800, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function buildWhatsappUrl(phoneNumber: string, text: string): string {
  const digits = phoneNumber.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
