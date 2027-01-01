export type Language = 'en' | 'ar';
export type LocalizedText = { en: string; ar: string };
export type SellingMode = 'box_filling' | 'unit_bar';
export type ProductStatus = 'active' | 'out_of_stock' | 'inactive';
export type BoxBuilderMode = 'simplified_flavors' | 'piece_weight';
export type ChocolateTypeId =
  | 'belgian_milk'
  | 'belgian_dark'
  | 'belgian'
  | 'peyrano_milk'
  | 'peyrano_dark'
  | 'peyrano_white'
  | 'special_milk'
  | 'special_dark'
  | 'special_white';

export type ChocolateTypePricing = Record<ChocolateTypeId, number>;

export type FestiveThemeId =
  | 'classic'
  | 'christmas'
  | 'ramadan'
  | 'easter'
  | 'eid_fitr'
  | 'eid_adha'
  | 'valentine'
  | 'mothers_day';

export type PaymentMethod = 'whish' | 'cod';
export type PaymentStatus = 'unpaid' | 'whish_pending_verification' | 'whish_paid' | 'cod_paid';

export interface Category {
  id: string;
  name: LocalizedText;
  description?: LocalizedText;
  imageUrl: string;
  sortOrder: number;
}

export interface BoxSizeImages {
  '0.5'?: string;
  '1'?: string;
  '1.5'?: string;
  '2'?: string;
}

export interface BoxQualityTier {
  id: string;
  name: LocalizedText;
  description?: LocalizedText;
  pricePerKg: number;
  badge?: LocalizedText;
  /** Optional list of product IDs belonging specifically to this tier (e.g. Stuffed vs Chocolate-Dipped Dates). */
  allowedProductIds?: string[];
}

export interface BoxBuilderConfig {
  id: string;
  slug: string;
  name: LocalizedText;
  shortName?: LocalizedText;
  description: LocalizedText;
  imageUrl: string;
  /** When true, customers choose a chocolate coating tier (Belgian / Peyrano / Yummy). When false, pricing comes from qualityTiers, fixedPricePerKg, or selected items' $/kg. */
  usesChocolateTypeTier: boolean;
  /** Optional custom heading for Step 2 when qualityTiers are present (e.g. "Choose Dates Type", "Choose Mlabbas Type"). */
  tierStepTitle?: LocalizedText;
  /** Optional quality/type tiers (e.g. Premium vs Normal, Stuffed vs Dipped Dates, Chocolate vs Almond Mlabbas) with their own $/kg rates. */
  qualityTiers?: BoxQualityTier[];
  /** Optional flat $/kg override for specialty builders without quality tiers. If omitted/0, averages selected flavors' $/kg. */
  fixedPricePerKg?: number;
  /** Optional custom 0.5 / 1 / 1.5 / 2 kg box size photos specific to this category (falls back to StoreSettings.boxSizeImages). */
  boxSizeImages?: BoxSizeImages;
  sortOrder: number;
  active: boolean;
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  defaultSellingMode: SellingMode;
  boxBuilderId?: string;
  imageUrl: string;
  sortOrder: number;
}

export interface Product {
  id: string;
  categoryId: string;
  subcategoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  sellingMode: SellingMode;
  pricePerKg?: number;
  pieceWeightGrams?: number;
  pricePerUnit?: number;
  unitWeightGrams?: number;
  inStock: boolean;
  status?: ProductStatus;
  allowChocolateTypeChoice?: boolean;
  defaultChocolateType?: ChocolateTypeId;
  imageUrl: string;
  gallery?: string[];
  variants?: string[];
  skuCode?: string;
}

export interface PackagingOption {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  surchargeUsd: number;
  imageUrl: string;
}

export interface DeliveryZone {
  id: string;
  name: LocalizedText;
  areas: LocalizedText;
  feeUsd: number;
}

export interface StoreSettings {
  showPrices: boolean;
  catalogOnlyMode?: boolean;
  boxBuilderMode?: BoxBuilderMode;
  boxBuilders?: BoxBuilderConfig[];
  /** Default photos shown for the 0.5 kg, 1 kg, 1.5 kg, and 2 kg box sizes in Step 1 of the Box Builder. */
  boxSizeImages?: BoxSizeImages;
  chocolateTypePrices?: ChocolateTypePricing;
  deliveryWeightThresholdKg: number;
  bulkDepositThresholdKg: number;
  activeTheme: FestiveThemeId;
  customFestiveBanner?: LocalizedText;
  siteMedia: {
    logoUrl?: string;
    heroBannerUrl: string;
    heroSecondaryUrl?: string;
    heritagePhotoUrl: string;
    wholesalePhotoUrl: string;
  };
  whatsappNumber: string;
  adminEmail: string;
  landlines: string[];
  instagramHandle: string;
  // Whish Money integration settings
  whishEnabled: boolean;
  whishNumber: string;
  whishAccountName: LocalizedText;
  // Optional Lebanese Pound (LBP) approximate display
  lbpRate?: number;
  showLbpApprox?: boolean;
  // Automated staff summaries & order email notifications
  notificationEmail?: string;
  staffWhatsappNumbers?: string[];
  whatsappSummaryEnabled?: boolean;
  whatsappSummaryIntervalHours?: number;
  eodSummaryEnabled?: boolean;
  eodSummaryHourBeirut?: number;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  phone?: string;
  avatarUrl?: string;
  provider: 'email' | 'google';
  createdAt: string;
}

export interface NotificationLogRecord {
  id: string;
  channel: 'whatsapp' | 'email';
  kind: 'periodic_summary' | 'eod_summary' | 'order_alert' | 'packing_completed';
  recipient: string;
  summary: string;
  status: 'sent' | 'logged' | 'locked' | 'failed';
  createdAt: string;
}

export interface OrderPackingProgress {
  checkedKeys: string[];
  modificationsConfirmed?: boolean;
  packedBy?: string;
  packedAt?: string;
  packingNotes?: string;
}

export interface CustomBoxFlavorSelection {
  productId: string;
  nameSnapshot: LocalizedText;
  chocolateType?: ChocolateTypeId;
  chocolateTypeLabel?: LocalizedText;
  defaultChocolateType?: ChocolateTypeId;
  isChocolateCustomized?: boolean;
  pieces?: number;
  pieceWeightGrams?: number;
  grams: number;
  unitPricePer100g: number;
  imageUrl?: string;
}

export interface CustomBoxOrderItem {
  type: 'custom_box';
  boxId: string;
  boxBuilderId?: string;
  boxBuilderName?: LocalizedText;
  builderMode?: BoxBuilderMode;
  isMshakkal?: boolean;
  boxChocolateType?: ChocolateTypeId;
  boxChocolateTypeLabel?: LocalizedText;
  boxQualityTierId?: string;
  boxQualityTierLabel?: LocalizedText;
  maxFlavorCount?: number;
  targetWeightGrams: number;
  actualWeightGrams?: number;
  flavors: CustomBoxFlavorSelection[];
  packagingId: string;
  packagingNameSnapshot?: LocalizedText;
  packagingSurchargeUsd: number;
  isGift: boolean;
  giftMessage?: string;
  computedSubtotalUsd: number;
}

export interface UnitBarOrderItem {
  type: 'unit_bar';
  productId: string;
  nameSnapshot: LocalizedText;
  variant?: string;
  quantity: number;
  unitWeightGrams: number;
  unitPriceUsd: number;
  computedSubtotalUsd: number;
  imageUrl?: string;
}

export type CartItem = CustomBoxOrderItem | UnitBarOrderItem;

export type OrderStatus =
  | 'new'
  | 'confirmed'
  | 'preparing'
  | 'ready_or_delivering'
  | 'completed'
  | 'cancelled';

export interface Order {
  id: string;
  userId?: string;
  createdAt: string;
  status: OrderStatus;
  placedWithPricesHidden: boolean;
  fulfillmentMethod: 'delivery' | 'pickup';
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  whishExternalId?: string;
  whishReference?: string;
  whishReceiptUrl?: string;
  packingToken?: string;
  packing?: OrderPackingProgress;
  totalWeightGrams: number;
  items: CartItem[];
  deliveryZoneId?: string;
  deliveryFeeUsd: number;
  internalEstimateTotalUsd: number;
  customer: {
    name: string;
    phone: string;
    email?: string;
    area?: string;
    building?: string;
    floor?: string;
    landmark?: string;
    mapsLink?: string;
    preferredDate?: string;
    deliveryTimeSlot?: string;
    isGiftRecipient?: boolean;
    recipientName?: string;
    recipientPhone?: string;
    surpriseNoCall?: boolean;
    notes?: string;
  };
}

export interface StoreData {
  categories: Category[];
  subcategories: Subcategory[];
  products: Product[];
  packagingOptions: PackagingOption[];
  deliveryZones: DeliveryZone[];
  settings: StoreSettings;
  orders: Order[];
}
