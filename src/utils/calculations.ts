import type { CartItem, CustomBoxFlavorSelection, Language, LocalizedText } from '../types';

export function tLoc(text: LocalizedText | undefined, lang: Language): string {
  if (!text) return '';
  return text[lang] || text.en || text.ar || '';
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
      return sum + item.targetWeightGrams;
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
