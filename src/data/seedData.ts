import type {
  Category,
  DeliveryZone,
  PackagingOption,
  Product,
  StoreData,
  StoreSettings,
  Subcategory,
} from '../types';
import { DEFAULT_BOX_BUILDERS } from '../utils/boxBuilders';
import { DEFAULT_CHOCOLATE_TYPE_PRICES } from '../utils/chocolateTypes';
import { RAW_PEYRANO_PRODUCTS } from './rawPeyranoProducts';


export const DEFAULT_BRAND_MEDIA = {
  logoUrl: '',
  heroBannerUrl: '/media/ChatGPT_Image_Mar_10_2026_02_23_09_AM_ab8b2074-7_1d5f8e.webp',
  heroSecondaryUrl: '/media/peyrano_cover_a8c50d.webp',
  heritagePhotoUrl: '/media/R6II4999_137564.webp',
  wholesalePhotoUrl: '/media/R6II4633_d30f16.webp',
};

export const INITIAL_CATEGORIES: Category[] = [
  {
    id: 'cat-chocolates',
    name: { en: 'Artisan & Luxury Chocolates', ar: 'الشوكولا الفاخرة والمميزة' },
    description: {
      en: 'Belgian pralines, signature Peyrano assortments, exposed jewels & pistachio Verdi',
      ar: 'شوكولا بلجيكية، تشكيلة بيرانو الكلاسيكية، الشوكولا المكشوفة وفيردي بالفستق',
    },
    imageUrl: '/media/ChatGPT_Image_Apr_25_2026_06_43_23_AM_8d1b9e.webp',
    sortOrder: 1,
  },
  {
    id: 'cat-crunch',
    name: { en: 'Tarts, Crunch & Bites', ar: 'تارت وقطع مقرمشة وكوكيز' },
    description: {
      en: 'Chocolate-dipped Lotus, Oreo, Adicto, artisan tarts, truffle balls & baby cookies',
      ar: 'لوتس وأوريو وأديكتو مغطسة، تارت الشوكولا، كرات البسكويت وكوكيز المناسبات',
    },
    imageUrl: '/media/dsd_6f90dd.webp',
    sortOrder: 2,
  },
  {
    id: 'cat-heritage',
    name: { en: 'Lebanese Heritage, Dates & Sweets', ar: 'تمور وملبن ومرصبان وحلويات' },
    description: {
      en: 'Stuffed & chocolate-dipped dates, traditional Lebanese malban, sculpted marzipan & dragees',
      ar: 'تمور محشوة ومغطسة بالشوكولا، ملبن وراحة لبنانية، مرصبان اللوز والملبّس',
    },
    imageUrl: '/media/R6II2846_cbc2fa.webp',
    sortOrder: 3,
  },
  {
    id: 'cat-bars-plates',
    name: { en: 'Bars & Event Plates', ar: 'ألواح الشوكولا وصواني المناسبات' },
    description: {
      en: 'Ready-to-gift Kunafa & atelier chocolate bars plus bespoke Beirut event platters',
      ar: 'ألواح الكنافة والشوكولا الحرفية وصواني الضيافة المنسقة للمناسبات',
    },
    imageUrl: '/media/plates_8fcacb.webp',
    sortOrder: 4,
  },
];

export const INITIAL_SUBCATEGORIES: Subcategory[] = [
  {
    id: 'sub-belgian',
    categoryId: 'cat-chocolates',
    name: { en: 'Belgian Chocolate', ar: 'الشوكولا البلجيكية' },
    description: { en: 'Finest couverture pralines with whole roasted nuts & crisp wafer', ar: 'أفخر الشوكولا البلجيكية بالمكسرات المحمصة والويفر' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/ChatGPT_Image_Apr_25_2026_06_43_23_AM_8d1b9e.webp',
    sortOrder: 1,
  },
  {
    id: 'sub-peyrano',
    categoryId: 'cat-chocolates',
    name: { en: 'Peyrano Signature', ar: 'تشكيلة بيرانو الكلاسيكية' },
    description: { en: '18 beloved Beirut house classics from Mafrooke & Kunafa to Nutella Snail', ar: '18 نكهة أيقونية من دار بيرانو بين المفروكة والكنافة والنيوتيلا' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/Untitled-1_19a6a9.webp',
    sortOrder: 2,
  },
  {
    id: 'sub-special',
    categoryId: 'cat-chocolates',
    name: { en: 'Yummy Selection', ar: 'تشكيلة يامي (Yummy)' },
    description: { en: '28 beloved pralines, feuilletine cones, Meghli spoons & hazelnut rochers', ar: '28 صنفاً مميزاً من الفيوتين وملاعق المغلي وروشيه البندق' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/R6II2609_71c4c9.webp',
    sortOrder: 3,
  },
  {
    id: 'sub-transparent',
    categoryId: 'cat-chocolates',
    name: { en: 'Special Transparent', ar: 'الشوكولا المكشوفة الفاخرة' },
    description: { en: 'Open-faced handcrafted chocolate jewels topped with nuts, fruits & flowers', ar: 'قطع شوكولا مكشوفة مزينة بالمكسرات والورد المجفف والفواكه' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/ch_aef72a.webp',
    sortOrder: 4,
  },
  {
    id: 'sub-verdi',
    categoryId: 'cat-chocolates',
    name: { en: 'Peyrano Verdi', ar: 'بيرانو فيردي (شوكولا الفستق)' },
    description: { en: 'Velvety emerald pistachio chocolate tarts, cups & wafers', ar: 'شوكولا الفستق الحلبي الزمردية بتصاميم التارت والويفر' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/verde_43c149.webp',
    sortOrder: 5,
  },
  {
    id: 'sub-ashta',
    categoryId: 'cat-chocolates',
    name: { en: 'Chocolate Ashta', ar: 'شوكولا بالقشطة' },
    description: { en: 'White chocolate creations inspired by Lebanese Ashta, Kunafa, Rose & Pomegranate', ar: 'شوكولا بيضاء مستوحاة من القشطة اللبنانية والكنافة والورد والرمان' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/R6II2937_8e90d3.webp',
    sortOrder: 6,
  },
  {
    id: 'sub-sorina',
    categoryId: 'cat-chocolates',
    name: { en: 'Sorina Collection', ar: 'تشكيلة سورينا' },
    description: { en: '12 smooth crocan, caramel, hazelnut & dark chocolate bites', ar: '12 نكهة سلسة من الكروكان والكراميل والبندق والشوكولا الداكنة' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/ss_3c63cc.webp',
    sortOrder: 7,
  },
  {
    id: 'sub-special-a4',
    categoryId: 'cat-chocolates',
    name: { en: 'Special Chocolate A4', ar: 'شوكولا سبسيال مغلفة A4' },
    description: { en: 'Color-coordinated foil-wrapped wafer squares for weddings & events', ar: 'مربعات ويفر مغلفة بألوان متناسقة للأعراس والمواليد والمناسبات' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/ChatGPT_Image_Apr_25_2026_07_08_59_AM_6ede08.webp',
    sortOrder: 8,
  },
  {
    id: 'sub-baby',
    categoryId: 'cat-chocolates',
    name: { en: 'Baby Chocolate', ar: 'شوكولا المواليد' },
    description: { en: 'Pastel boy & girl wrapped tablets filled with caramel, nuts & praline', ar: 'شوكولا مغلفة لضيافة المواليد الذكور والإناث بحشوات فاخرة' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/baby_ef8ab3.webp',
    sortOrder: 9,
  },
  {
    id: 'sub-dates',
    categoryId: 'cat-heritage',
    name: { en: 'Stuffed & Dipped Dates', ar: 'التمور المحشوة والمغطسة' },
    description: { en: 'Premium dates stuffed with pistachio, cashew & almond or dipped in chocolate', ar: 'تمور فاخرة محشوة بالفستق والكاجو واللوز أو مغطسة بالشوكولا' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/R6II2846_cbc2fa.webp',
    sortOrder: 10,
  },
  {
    id: 'sub-malban',
    categoryId: 'cat-heritage',
    name: { en: 'Traditional Lebanese Malban', ar: 'ملبن وراحة ونوغا لبنانية' },
    description: { en: '22 authentic Lebanese malban, pistachio nougat, halawa & rosewater raha', ar: '22 صنفاً أصيلاً من الملبن والنوغا بالفستق وراحة الورد والمستكة' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/malban_c12b5d.webp',
    sortOrder: 11,
  },
  {
    id: 'sub-marzipan',
    categoryId: 'cat-heritage',
    name: { en: 'Artisan Marzipan', ar: 'مرصبان اللوز والفستق' },
    description: { en: 'Hand-sculpted pure almond paste roses, rolls & pistachio medallions', ar: 'ورود مرصبان منحوتة يدوياً من عجينة اللوز والفستق الحلبي' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/csd_fedfef.webp',
    sortOrder: 12,
  },
  {
    id: 'sub-tart',
    categoryId: 'cat-crunch',
    name: { en: 'Artisan Tarts', ar: 'تارت الشوكولا' },
    description: { en: 'Crisp pastry shells filled with Hazelnut, Lotus & Cheesecake creams', ar: 'تارت مقرمش بحشوات كريمة البندق واللوتس والتشيزكيك' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/dsd_6f90dd.webp',
    sortOrder: 13,
  },
  {
    id: 'sub-lotus',
    categoryId: 'cat-crunch',
    name: { en: 'Lotus Collection', ar: 'تشكيلة اللوتس' },
    description: { en: 'Biscoff Lotus biscuits dipped in dark, milk & red-velvet white chocolate', ar: 'بسكويت لوتس مغطس بالشوكولا الداكنة والحليب والريد فيلفيت' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/Lout_f42161.webp',
    sortOrder: 14,
  },
  {
    id: 'sub-oreo',
    categoryId: 'cat-crunch',
    name: { en: 'Oreo Collection', ar: 'تشكيلة الأوريو' },
    description: { en: 'Whole crunchy Oreos enrobed in white, dark & milk Peyrano chocolate', ar: 'بسكويت أوريو كامل مغلف بالشوكولا البيضاء والداكنة والحليب' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/Oreo_6f710b.webp',
    sortOrder: 15,
  },
  {
    id: 'sub-adicto',
    categoryId: 'cat-crunch',
    name: { en: 'Adicto Collection', ar: 'تشكيلة أديكتو' },
    description: { en: 'Intense cocoa biscuits dipped in dark, milk & white red-velvet coatings', ar: 'بسكويت أديكتو المقرمش مغطس بأنواع الشوكولا الثلاثة' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/ChatGPT_Image_Apr_25_2026_06_50_58_AM_50dd0f.webp',
    sortOrder: 16,
  },
  {
    id: 'sub-cornflakes',
    categoryId: 'cat-crunch',
    name: { en: 'CornFlakes Clusters', ar: 'كورن فليكس بالشوكولا' },
    description: { en: 'Light crunchy toasted clusters in dark, milk & white chocolate', ar: 'كورن فليكس مقرمش وخفيف بالشوكولا الداكنة والحليب والبيضاء' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/cornflix_ed4d9c.webp',
    sortOrder: 17,
  },
  {
    id: 'sub-balls',
    categoryId: 'cat-crunch',
    name: { en: 'Truffle & Coconut Balls', ar: 'كرات البسكويت وجوز الهند' },
    description: { en: 'Oreo, Lotus, Pistachio roll & pastel coconut celebration spheres', ar: 'كرات الأوريو واللوتس ورول الفستق وكرات جوز الهند للمناسبات' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/cc_1dce74.webp',
    sortOrder: 18,
  },
  {
    id: 'sub-cookies',
    categoryId: 'cat-crunch',
    name: { en: 'Artisan Event Cookies', ar: 'كوكيز المواليد والمناسبات' },
    description: { en: 'Hand-decorated baby shower, teddy bear & celebration butter cookies', ar: 'كوكيز زبدة مزين يدوياً لحفلات المواليد والمناسبات السعيدة' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/image_c69da515-98c7-4a58-9df6-dab49da42a4a_6a197a.webp',
    sortOrder: 19,
  },
  {
    id: 'sub-sweeties',
    categoryId: 'cat-heritage',
    name: { en: 'Lawzeye & Sweeties', ar: 'لوزية وقرموش' },
    description: { en: 'Traditional Lebanese Armouch pistachio discs & pure almond Lawzeye', ar: 'قرموش الفستق الحلبي واللوزية اللبنانية الأصيلة' },
    defaultSellingMode: 'box_filling',
    imageUrl: '/media/NN_edd44e.webp',
    sortOrder: 20,
  },
  {
    id: 'sub-mlabbas',
    categoryId: 'cat-heritage',
    name: { en: 'Mlabbas & Dragees', ar: 'ملبّس الأعراس واللوز' },
    description: {
      en: 'Traditional Lebanese wedding coated almonds & crisp chocolate dragees',
      ar: 'لوز ملبّس كلاسيكي أبيض وباستيل وكرات شوكولا ملبّسة للمناسبات',
    },
    defaultSellingMode: 'box_filling',
    boxBuilderId: 'builder-mlabbas',
    imageUrl: '/media/ChatGPT_Image_Apr_25_2026_01_07_23_AM_856294.webp',
    sortOrder: 21,
  },
  {
    id: 'sub-candies',
    categoryId: 'cat-heritage',
    name: { en: 'Bonbons & Candies', ar: 'بونبون وسكاكر وجيلي' },
    description: {
      en: 'Wrapped milk bonbons, chocolate eclairs, creamy toffees, fruit jellies & fresh mints',
      ar: 'بونبون الحليب المغلف، إكلير الشوكولا، التوفي الكريمي، جيلي الفواكه وسكاكر النعناع',
    },
    defaultSellingMode: 'box_filling',
    boxBuilderId: 'builder-bonbons',
    imageUrl: '/media/CC19_858b9e.webp',
    sortOrder: 22,
  },
  {
    id: 'sub-bars',
    categoryId: 'cat-bars-plates',
    name: { en: 'Artisan Chocolate Bars', ar: 'ألواح الشوكولا الحرفية' },
    description: { en: 'Dubai Kunafa Pistachio bar & signature 100g–300g handcrafted bars', ar: 'لوح كنافة الفستق وألواح بيرانو الحرفية بأوزان متعددة' },
    defaultSellingMode: 'unit_bar',
    imageUrl: '/media/bar_edd4df.webp',
    sortOrder: 22,
  },
  {
    id: 'sub-plates',
    categoryId: 'cat-bars-plates',
    name: { en: 'Luxury Chocolate Plates', ar: 'صواني وصحون الشوكولا الفاخرة' },
    description: { en: '31 ready-to-gift arranged Beirut presentation platters for events & hosting', ar: '31 تصميماً من صواني الضيافة الفاخرة المنسقة للمناسبات والاستقبالات' },
    defaultSellingMode: 'unit_bar',
    imageUrl: '/media/plates_8fcacb.webp',
    sortOrder: 23,
  },
];

const SUBCAT_TO_CAT: Record<string, { categoryId: string; mode: 'box_filling' | 'unit_bar' }> = {};
for (const sub of INITIAL_SUBCATEGORIES) {
  SUBCAT_TO_CAT[sub.id] = { categoryId: sub.categoryId, mode: sub.defaultSellingMode };
}

export const DEFAULT_PIECE_WEIGHT_BY_SUBCATEGORY: Record<string, number> = {
  'sub-belgian': 18,
  'sub-peyrano': 16,
  'sub-special': 17,
  'sub-transparent': 22,
  'sub-verdi': 19,
  'sub-ashta': 24,
  'sub-sorina': 15,
  'sub-special-a4': 14,
  'sub-baby': 13,
  'sub-lotus': 28,
  'sub-oreo': 28,
  'sub-adicto': 26,
  'sub-tarts': 32,
  'sub-biscuit-balls': 22,
  'sub-cookies': 26,
  'sub-dates': 24,
  'sub-malban': 35,
  'sub-marzipan': 28,
  'sub-dragge': 8,
  'sub-mlabbas': 8,
  'sub-candies': 12,
  'sub-mixed-nuts': 11,
};

export function inferDefaultPieceWeightGrams(subcategoryId: string, enName = ''): number {
  const base = DEFAULT_PIECE_WEIGHT_BY_SUBCATEGORY[subcategoryId] ?? 18;
  const lower = enName.toLowerCase();
  if (lower.includes('spoon') || lower.includes('cone') || lower.includes('cup')) {
    return Math.min(40, base + 4);
  }
  if (lower.includes('thick') || lower.includes('rocher') || lower.includes('truffle')) {
    return Math.min(40, base + 3);
  }
  if (lower.includes('mini') || lower.includes('small')) {
    return Math.max(8, base - 3);
  }
  return base;
}

export const INITIAL_PRODUCTS: Product[] = RAW_PEYRANO_PRODUCTS.map(
  ([id, subcategoryId, enName, arName, enDesc, arDesc, price, imgFiles, unitWeightGrams, variants]) => {
    const meta = SUBCAT_TO_CAT[subcategoryId] || { categoryId: 'cat-chocolates', mode: 'box_filling' };
    const fullImages = imgFiles;
    const skuMatch = enName.match(/\b([A-Z]{1,3}\d{2,4})\b/);
    if (meta.mode === 'unit_bar') {
      return {
        id,
        categoryId: meta.categoryId,
        subcategoryId,
        name: { en: enName, ar: arName },
        description: { en: enDesc, ar: arDesc },
        sellingMode: 'unit_bar',
        pricePerUnit: price,
        unitWeightGrams: unitWeightGrams ?? 250,
        inStock: true,
        status: 'active',
        imageUrl: fullImages[0],
        gallery: fullImages,
        variants,
        skuCode: skuMatch?.[1],
      };
    }
    return {
      id,
      categoryId: meta.categoryId,
      subcategoryId,
      name: { en: enName, ar: arName },
      description: { en: enDesc, ar: arDesc },
      sellingMode: 'box_filling',
      pricePerKg: price,
      pieceWeightGrams: inferDefaultPieceWeightGrams(subcategoryId, enName),
      inStock: true,
      status: 'active',
      imageUrl: fullImages[0],
      gallery: fullImages,
      variants,
      skuCode: skuMatch?.[1],
    };
  },
);

export const INITIAL_PACKAGING_OPTIONS: PackagingOption[] = [
  {
    id: 'pkg-standard',
    name: { en: 'Signature Peyrano Box', ar: 'علبة بيرانو الكلاسيكية' },
    description: {
      en: 'Complimentary matte cream atelier box embossed with our bronze emblem',
      ar: 'علبة بيرانو الكلاسيكية المجانية باللون الكريمي وشعارنا البرونزي',
    },
    surchargeUsd: 0,
    imageUrl: '/media/R6II4633_d30f16.webp',
  },
  {
    id: 'pkg-luxury-gift',
    name: { en: 'Luxury Ribbon Gift Box', ar: 'علبة هدايا فاخرة بالشريط' },
    description: {
      en: 'Rigid keepsake presentation box finished with satin ribbon & tissue liner',
      ar: 'علبة هدايا صلبة فاخرة مزينة بشريط ساتان وتغليف داخلي أنيق',
    },
    surchargeUsd: 6,
    imageUrl: '/media/R6II4649_9cedd4.webp',
  },
  {
    id: 'pkg-elegance',
    name: { en: 'Velvet Elegance Keepsake', ar: 'صندوق الأناقة المخملي' },
    description: {
      en: 'Executive velvet-touch presentation box crafted for VIP gifting',
      ar: 'صندوق هدايا مخملي فاخر مصمم للهدايا المميزة وكبار الشخصيات',
    },
    surchargeUsd: 14,
    imageUrl: '/media/R6II4665_8849c8.webp',
  },
  {
    id: 'pkg-event-tray',
    name: { en: 'Beirut Reception Event Tray', ar: 'صينية استقبال ومناسبات' },
    description: {
      en: 'Open decorative hospitality platter professionally arranged for immediate serving',
      ar: 'صينية ضيافة مفتوحة ومنسقة باحتراف جاهزة للتقديم الفوري في المناسبات',
    },
    surchargeUsd: 22,
    imageUrl: '/media/plates_8fcacb.webp',
  },
];

export const INITIAL_DELIVERY_ZONES: DeliveryZone[] = [
  {
    id: 'zone-1',
    name: { en: 'Zone 1: Greater Beirut', ar: 'المنطقة 1: بيروت الكبرى' },
    areas: {
      en: 'Achrafieh, Hamra, Verdun, Hazmieh, Sin El Fil, Tayyouneh, Badaro, Mar Mikhael',
      ar: 'الأشرفية، الحمرا، فردان، الحازمية، سن الفيل، الطيونة، بدارو، مار مخايل',
    },
    feeUsd: 4,
  },
  {
    id: 'zone-2',
    name: { en: 'Zone 2: Extended Beirut & Metn/Keserwan', ar: 'المنطقة 2: ضواحي بيروت والمتن وكسروان' },
    areas: {
      en: 'Jounieh, Antelias, Dbayeh, Bchamoun, Aramoun, Khalde, Baabda, Mansourieh',
      ar: 'جونيه، أنطلياس، ضبيه، بشامون، عرمون، خلدة، بعبدا، المنصورية',
    },
    feeUsd: 7,
  },
  {
    id: 'zone-3',
    name: { en: 'Zone 3: Further Lebanese Regions', ar: 'المنطقة 3: باقي المناطق اللبنانية' },
    areas: {
      en: 'Tripoli, Byblos (Jbeil), Saida, Sour (Tyre), Zahle, Chtaura, Batroun',
      ar: 'طرابلس، جبيل، صيدا، صور، زحلة، شتورا، البترون',
    },
    feeUsd: 12,
  },
];

export const INITIAL_SETTINGS: StoreSettings = {
  showPrices: true,
  catalogOnlyMode: false,
  boxBuilderMode: 'simplified_flavors',
  boxBuilders: DEFAULT_BOX_BUILDERS.map((b) => ({ ...b })),
  chocolateTypePrices: { ...DEFAULT_CHOCOLATE_TYPE_PRICES },
  deliveryWeightThresholdKg: 15,
  bulkDepositThresholdKg: 10,
  activeTheme: 'classic',
  customFestiveBanner: { en: '', ar: '' },
  siteMedia: { ...DEFAULT_BRAND_MEDIA },
  whatsappNumber: '+96171455565',
  adminEmail: 'info@peyranochocolate.com',
  landlines: ['+961 1 550 163', '+961 1 552 674'],
  instagramHandle: '@peyranochocolatefactory',
  whishEnabled: true,
  whishNumber: '+961 71 455 565',
  whishAccountName: {
    en: 'Peyrano Chocolate Factory (Challouf Est.)',
    ar: 'مصنع بيرانو للشوكولا (مؤسسة شلوف)',
  },
  lbpRate: 89500,
  showLbpApprox: false,
  notificationEmail: 'peyrano.orders@gmail.com',
  staffWhatsappNumbers: ['+961 71 455 565'],
  whatsappSummaryEnabled: true,
  whatsappSummaryIntervalHours: 4,
  eodSummaryEnabled: true,
  eodSummaryHourBeirut: 21,
};

export const INITIAL_STORE_DATA: StoreData = {
  categories: INITIAL_CATEGORIES,
  subcategories: INITIAL_SUBCATEGORIES,
  products: INITIAL_PRODUCTS,
  packagingOptions: INITIAL_PACKAGING_OPTIONS,
  deliveryZones: INITIAL_DELIVERY_ZONES,
  settings: INITIAL_SETTINGS,
  orders: [],
};
