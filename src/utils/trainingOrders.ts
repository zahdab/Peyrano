import type { Order } from '../types';

const PRACTICE_CUSTOMERS = [
  {
    name: 'مايا فرحات (تدريب)',
    phone: '+961 71 000 101',
    email: 'training.maya@peyrano.local',
    area: 'الحمرا، بيروت',
    building: 'بناية الأرز',
    floor: 'الطابق السادس',
    landmark: 'قرب شارع بلس',
    notes: 'تم تحويل المبلغ عبر ويش موني، يرجى تأكيد الاستلام.',
  },
  {
    name: 'ندين خوري (تدريب)',
    phone: '+961 70 000 202',
    email: 'training.nadine@peyrano.local',
    area: 'الأشرفية',
    building: 'سرسق ريزيدنس',
    floor: 'الطابق الرابع',
    landmark: 'قرب مدخل ABC الأشرفية',
    notes: 'الرجاء الاتصال قبل 15 دقيقة من الوصول.',
  },
  {
    name: 'جورج سماحة (تدريب)',
    phone: '+961 3 000 303',
    email: 'training.georges@peyrano.local',
    area: 'ضبيه',
    building: 'سنتر مارينا',
    floor: 'الطابق الثاني',
    landmark: 'مقابل لو مول ضبيه',
    notes: 'الدفع نقداً عند الاستلام بالدولار.',
  },
  {
    name: 'كريم حداد — تنظيم حفلات (تدريب)',
    phone: '+961 3 000 404',
    email: 'training.events@peyrano.local',
    notes: 'طلبية استقبال — بانتظار السعر النهائي وتأكيد العربون عبر واتساب.',
  },
  {
    name: 'سارة منصور (تدريب)',
    phone: '+961 76 000 505',
    email: 'training.sara@peyrano.local',
    area: 'الحازمية',
    building: 'بناية الياسمين',
    floor: 'الطابق الثالث',
    landmark: 'قرب سيتي سنتر',
    notes: 'هدية عيد ميلاد — يرجى إخفاء الأسعار عن الفاتورة.',
  },
];

let trainingSeq = 1;

function nextTrainingId(): string {
  const num = 100 + trainingSeq++;
  return `TRN-${new Date().getFullYear()}-${num}`;
}

function randomWhishRef(): string {
  return `WH-TRN-${Math.floor(100000 + Math.random() * 899999)}`;
}

/**
 * Generates realistic Lebanese Peyrano orders across 4 core shop-floor scenarios:
 * 0: Whish Money pending verification (with receipt photo & real piece-weight custom box)
 * 1: Pay on Delivery (Cash) with Event Plate + Chocolate Bars
 * 2: Whish Money already paid (gift box ready to prepare)
 * 3: Bulk 15kg+ In-Store Pickup order placed with Prices Hidden (requires WhatsApp quote)
 */
export function createTrainingOrder(scenarioIndex?: number): Order {
  const idx = scenarioIndex !== undefined ? scenarioIndex % 4 : (trainingSeq - 1) % 4;
  const now = new Date().toISOString();
  const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);

  if (idx === 0) {
    const cust = PRACTICE_CUSTOMERS[0];
    return {
      id: nextTrainingId(),
      createdAt: now,
      status: 'new',
      placedWithPricesHidden: false,
      fulfillmentMethod: 'delivery',
      paymentMethod: 'whish',
      paymentStatus: 'whish_pending_verification',
      whishReference: randomWhishRef(),
      whishReceiptUrl: '/media/R6II4649_9cedd4.webp',
      totalWeightGrams: 1518,
      deliveryZoneId: 'zone-1',
      deliveryFeeUsd: 4,
      internalEstimateTotalUsd: 62.9,
      items: [
        {
          type: 'custom_box',
          boxId: `trn-box-${Date.now().toString(36)}`,
          targetWeightGrams: 1500,
          actualWeightGrams: 1518,
          flavors: [
            {
              productId: 'bel-y073',
              nameSnapshot: { en: 'Belgian Milk Rocher Y073', ar: 'روشيه بلجيكي بالحليب Y073' },
              chocolateType: 'special_dark',
              chocolateTypeLabel: { en: 'Special Dark Chocolate', ar: 'شوكولا سبسيال داكنة' },
              defaultChocolateType: 'belgian',
              isChocolateCustomized: true,
              pieces: 28,
              pieceWeightGrams: 21,
              grams: 588,
              unitPricePer100g: 1.5,
            },
            {
              productId: 'ash-k0130',
              nameSnapshot: { en: 'Kunafa Kashta K0130', ar: 'قشطة عثمانلية بالفستق K0130' },
              pieces: 21,
              pieceWeightGrams: 24,
              grams: 504,
              unitPricePer100g: 3.2,
            },
            {
              productId: 'pey-p018',
              nameSnapshot: { en: 'Mafrooke P018', ar: 'شوكولا المفروكة P018' },
              chocolateType: 'peyrano_milk',
              chocolateTypeLabel: { en: 'Peyrano Milk Chocolate', ar: 'شوكولا بيرانو بالحليب' },
              defaultChocolateType: 'peyrano_milk',
              isChocolateCustomized: false,
              pieces: 27,
              pieceWeightGrams: 16,
              grams: 432,
              unitPricePer100g: 2.5,
            },
          ],
          packagingId: 'pkg-luxury-gift',
          packagingNameSnapshot: { en: 'Luxury Ribbon Gift Box', ar: 'علبة هدايا فاخرة بالشريط' },
          packagingSurchargeUsd: 6,
          isGift: true,
          giftMessage: 'ألف مبروك للغاليين — مايا وطارق',
          computedSubtotalUsd: 58.9,
        },
      ],
      customer: { ...cust, preferredDate: tomorrow },
    };
  }

  if (idx === 1) {
    const cust = PRACTICE_CUSTOMERS[2];
    return {
      id: nextTrainingId(),
      createdAt: now,
      status: 'new',
      placedWithPricesHidden: false,
      fulfillmentMethod: 'delivery',
      paymentMethod: 'cod',
      paymentStatus: 'unpaid',
      totalWeightGrams: 2100,
      deliveryZoneId: 'zone-2',
      deliveryFeeUsd: 7,
      internalEstimateTotalUsd: 91,
      items: [
        {
          type: 'unit_bar',
          productId: 'plt-01',
          nameSnapshot: { en: 'Royal Heritage Plate — Edition 01', ar: 'صحن ضيافة بيرانو الفاخر — إصدار 01' },
          quantity: 1,
          unitWeightGrams: 1500,
          unitPriceUsd: 65,
          computedSubtotalUsd: 65,
        },
        {
          type: 'unit_bar',
          productId: 'bar-br0211',
          nameSnapshot: { en: 'Grand Atelier Chocolate Bar BR0211 (300g)', ar: 'لوح شوكولا بيرانو الكبير 300غ BR0211' },
          variant: 'Dark Chocolate',
          quantity: 2,
          unitWeightGrams: 300,
          unitPriceUsd: 9.5,
          computedSubtotalUsd: 19,
        },
      ],
      customer: { ...cust, preferredDate: tomorrow },
    };
  }

  if (idx === 2) {
    const cust = PRACTICE_CUSTOMERS[4];
    return {
      id: nextTrainingId(),
      createdAt: now,
      status: 'confirmed',
      placedWithPricesHidden: false,
      fulfillmentMethod: 'delivery',
      paymentMethod: 'whish',
      paymentStatus: 'whish_paid',
      whishReference: randomWhishRef(),
      totalWeightGrams: 1250,
      deliveryZoneId: 'zone-1',
      deliveryFeeUsd: 4,
      internalEstimateTotalUsd: 52,
      items: [
        {
          type: 'custom_box',
          boxId: `trn-box-${Date.now().toString(36)}`,
          builderMode: 'simplified_flavors',
          boxChocolateType: 'belgian_milk',
          boxChocolateTypeLabel: {
            en: 'Belgian Milk Chocolate',
            ar: 'شوكولا بلجيكية بالحليب',
          },
          maxFlavorCount: 12,
          targetWeightGrams: 1000,
          actualWeightGrams: 1000,
          flavors: [
            {
              productId: 'bel-b071',
              nameSnapshot: { en: 'Scratched Pistachio B071', ar: 'قداحة بلجيكية بالفستق الحلبي B071' },
              chocolateType: 'belgian_milk',
              chocolateTypeLabel: { en: 'Belgian Milk Chocolate', ar: 'شوكولا بلجيكية بالحليب' },
              pieces: 0,
              grams: 0,
              unitPricePer100g: 0,
            },
            {
              productId: 'pey-p06',
              nameSnapshot: { en: 'Thick Square Kunafa P06', ar: 'مربع كنافة بالفستق الحلبي P06' },
              chocolateType: 'belgian_milk',
              chocolateTypeLabel: { en: 'Belgian Milk Chocolate', ar: 'شوكولا بلجيكية بالحليب' },
              pieces: 0,
              grams: 0,
              unitPricePer100g: 0,
            },
            {
              productId: 'pey-p018',
              nameSnapshot: { en: 'Mafrooke P018', ar: 'شوكولا المفروكة P018' },
              chocolateType: 'belgian_milk',
              chocolateTypeLabel: { en: 'Belgian Milk Chocolate', ar: 'شوكولا بلجيكية بالحليب' },
              pieces: 0,
              grams: 0,
              unitPricePer100g: 0,
            },
            {
              productId: 'ash-k0130',
              nameSnapshot: { en: 'Kunafa Kashta K0130', ar: 'قشطة عثمانلية بالفستق K0130' },
              chocolateType: 'belgian_milk',
              chocolateTypeLabel: { en: 'Belgian Milk Chocolate', ar: 'شوكولا بلجيكية بالحليب' },
              pieces: 0,
              grams: 0,
              unitPricePer100g: 0,
            },
            {
              productId: 'bel-y073',
              nameSnapshot: { en: 'Belgian Milk Rocher Y073', ar: 'روشيه بلجيكي بالحليب Y073' },
              chocolateType: 'belgian_milk',
              chocolateTypeLabel: { en: 'Belgian Milk Chocolate', ar: 'شوكولا بلجيكية بالحليب' },
              pieces: 0,
              grams: 0,
              unitPricePer100g: 0,
            },
            {
              productId: 'dat-d0158',
              nameSnapshot: { en: 'Pistachio Stuffed Dates D0158', ar: 'تمر محشو بفستق حلبي D0158' },
              chocolateType: 'belgian_milk',
              chocolateTypeLabel: { en: 'Belgian Milk Chocolate', ar: 'شوكولا بلجيكية بالحليب' },
              pieces: 0,
              grams: 0,
              unitPricePer100g: 0,
            },
          ],
          packagingId: 'pkg-luxury-gift',
          packagingNameSnapshot: { en: 'Luxury Ribbon Gift Box', ar: 'علبة هدايا فاخرة بالشريط' },
          packagingSurchargeUsd: 6,
          isGift: true,
          giftMessage: 'Happy Birthday! — Sara',
          computedSubtotalUsd: 36,
        },
        {
          type: 'unit_bar',
          productId: 'bar-br0214',
          nameSnapshot: { en: 'Dubai Kunafa Pistachio Bar BR0214', ar: 'لوح كنافة بالفستق الحلبي BR0214' },
          quantity: 1,
          unitWeightGrams: 250,
          unitPriceUsd: 12,
          computedSubtotalUsd: 12,
        },
      ],
      customer: { ...cust, preferredDate: tomorrow },
    };
  }

  // Scenario 3: Bulk >15kg Pickup order with Prices Hidden
  const cust = PRACTICE_CUSTOMERS[3];
  return {
    id: nextTrainingId(),
    createdAt: now,
    status: 'new',
    placedWithPricesHidden: true,
    fulfillmentMethod: 'pickup',
    paymentMethod: 'cod',
    paymentStatus: 'unpaid',
    totalWeightGrams: 18012,
    deliveryFeeUsd: 0,
    internalEstimateTotalUsd: 546.3,
    items: [
      {
        type: 'custom_box',
        boxId: `trn-box-${Date.now().toString(36)}`,
        targetWeightGrams: 18000,
        actualWeightGrams: 18012,
        flavors: [
          {
            productId: 'spc-y049',
            nameSnapshot: { en: 'Twist Feuilletine Y049', ar: 'تويست فيوتين بالحليب Y049' },
            pieces: 588,
            pieceWeightGrams: 17,
            grams: 9996,
            unitPricePer100g: 3.0,
          },
          {
            productId: 'a4-gold',
            nameSnapshot: { en: 'Glossy Gold Wrapped A02', ar: 'شوكولا ويفر بتغليف ذهبي لامع A02' },
            pieces: 573,
            pieceWeightGrams: 14,
            grams: 8022,
            unitPricePer100g: 2.8,
          },
        ],
        packagingId: 'pkg-event-tray',
        packagingNameSnapshot: { en: 'Beirut Reception Event Tray', ar: 'صينية استقبال ومناسبات' },
        packagingSurchargeUsd: 22,
        isGift: false,
        computedSubtotalUsd: 546.3,
      },
    ],
    customer: { ...cust, preferredDate: tomorrow },
  };
}

export function createInitialTrainingDeck(): Order[] {
  return [createTrainingOrder(0), createTrainingOrder(1), createTrainingOrder(3)];
}

/** Gentle subtle bell chime when a new practice order pops in during Training Mode. */
export function playTrainingChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio errors if browser blocks autoplay
  }
}
