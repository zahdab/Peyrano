import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Gift,
  LayoutGrid,
  MessageCircle,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Scale,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import type { ChocolateTypeId, CustomBoxFlavorSelection, Product } from '../types';
import { matchesBilingualSearch } from '../utils/arabicSearch';
import {
  buildWhatsappUrl,
  computeBoxContentsCost,
  formatUsd,
  formatWeight,
  getAddPiecesForStep,
  getApprox100gPieces,
  getPieceWeightGrams,
  tLoc,
} from '../utils/calculations';
import {
  getBoxBuilders,
  getBuilderQualityTiers,
  resolveBoxQualityTier,
  resolveSubcategoryBoxBuilderId,
} from '../utils/boxBuilders';
import {
  ACTIVE_CHOCOLATE_TYPES,
  getChocolateTypeOption,
  getChocolateTypePrices,
  getDefaultChocolateType,
  getEffectivePricePerKg,
  PEYRANO_CHOCOLATE_TYPES,
  supportsChocolateTypeSelection,
} from '../utils/chocolateTypes';
import { CardSkeleton, Reveal } from './Reveal';
import { OrderHubSwitcher, type UnitOrderTab } from './OrderHubSwitcher';
import { SimplifiedBoxBuilder } from './SimplifiedBoxBuilder';
import { SmartImage } from './SmartImage';
import { UnitItemsOrderView } from './UnitItemsOrderView';

interface BoxBuilderProps {
  initialBuilderId?: string;
  initialSubcategoryId?: string;
  initialWeightKg?: number;
  onBuilderChange?: (builderId: string) => void;
  onSubcategoryChange?: (subId: string) => void;
  onBoxAdded: () => void;
  hideSwitcher?: boolean;
  onRequestChangeType?: () => void;
}

const ALLOWED_BOX_WEIGHTS = [0.5, 1, 1.5, 2] as const;

const WEIGHT_PRESETS: Array<{ kg: number; hintEn: string; hintAr: string }> = [
  { kg: 0.5, hintEn: 'Half Kilo · 500g', hintAr: 'نصف كيلو · 500غ' },
  { kg: 1, hintEn: 'Classic · 1000g', hintAr: 'كيلو · 1000غ' },
  { kg: 1.5, hintEn: 'Sharing · 1500g', hintAr: 'كيلو ونصف · 1500غ' },
  { kg: 2, hintEn: 'Grand Box · 2000g', hintAr: 'كيلوين · 2000غ' },
];

const FLAVOR_BATCH_SIZE = 16;
const BOX_DRAFT_KEY = 'peyrano_box_draft_v1';

interface BoxDraftState {
  targetKg: number;
  allocations: Record<string, number>;
  packagingId: string;
  isGift: boolean;
  giftMessage: string;
}

function readBoxDraft(): Partial<BoxDraftState> {
  try {
    const raw = localStorage.getItem(BOX_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Partial<BoxDraftState>) : {};
  } catch {
    return {};
  }
}

function makeAllocKey(productId: string, chocType?: ChocolateTypeId): string {
  return chocType ? `${productId}::${chocType}` : productId;
}

function parseAllocKey(key: string): { productId: string; chocolateType?: ChocolateTypeId } {
  const sepIdx = key.indexOf('::');
  if (sepIdx === -1) return { productId: key };
  return {
    productId: key.slice(0, sepIdx),
    chocolateType: key.slice(sepIdx + 2) as ChocolateTypeId,
  };
}

function normalizeAllowedKg(val?: number): number {
  if (!val || !Number.isFinite(val)) return 1;
  let closest: number = 1;
  let minDiff = Infinity;
  for (const w of ALLOWED_BOX_WEIGHTS) {
    const d = Math.abs(w - val);
    if (d < minDiff) {
      minDiff = d;
      closest = w;
    }
  }
  return closest;
}

function getUnitTabKey(subId: string): string {
  if (subId === 'sub-plates') return 'plates';
  if (subId === 'sub-bars') return 'bars';
  return subId;
}

export const BoxBuilder: React.FC<BoxBuilderProps> = (props) => {
  const { data, lang } = useStore();
  const mode = data.settings.boxBuilderMode ?? 'simplified_flavors';
  const configuredBuilders = useMemo(() => getBoxBuilders(data.settings), [data.settings]);

  const activeBoxFillProducts = useMemo(
    () => data.products.filter((p) => p.sellingMode === 'box_filling' && p.status !== 'inactive'),
    [data.products],
  );
  const activeUnitProducts = useMemo(
    () => data.products.filter((p) => p.sellingMode === 'unit_bar' && p.status !== 'inactive'),
    [data.products],
  );

  const builderItemCounts = useMemo(() => {
    const prodCountBySub = new Map<string, number>();
    for (const p of activeBoxFillProducts) {
      prodCountBySub.set(p.subcategoryId, (prodCountBySub.get(p.subcategoryId) || 0) + 1);
    }
    const counts = new Map<string, number>();
    for (const s of data.subcategories) {
      const bId = resolveSubcategoryBoxBuilderId(s, configuredBuilders);
      if (bId && (prodCountBySub.get(s.id) || 0) > 0) {
        counts.set(bId, (counts.get(bId) || 0) + (prodCountBySub.get(s.id) || 0));
      }
    }
    return counts;
  }, [configuredBuilders, data.subcategories, activeBoxFillProducts]);

  const visibleBuilders = useMemo(() => {
    const filtered = configuredBuilders.filter(
      (b) => b.active !== false && (builderItemCounts.get(b.id) || 0) > 0,
    );
    return filtered.length > 0 ? filtered : configuredBuilders;
  }, [configuredBuilders, builderItemCounts]);

  const unitTabs: UnitOrderTab[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of activeUnitProducts) {
      counts.set(p.subcategoryId, (counts.get(p.subcategoryId) || 0) + 1);
    }
    return data.subcategories
      .filter((s) => s.defaultSellingMode === 'unit_bar' && (counts.get(s.id) || 0) > 0)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({
        key: getUnitTabKey(s.id),
        subcategory: s,
        itemCount: counts.get(s.id) || 0,
      }));
  }, [data.subcategories, activeUnitProducts]);

  const resolveKeyFromProps = (): string => {
    if (props.initialBuilderId) {
      const unitMatch = unitTabs.find(
        (u) => u.key === props.initialBuilderId || u.subcategory.id === props.initialBuilderId,
      );
      if (unitMatch) return unitMatch.key;
      const builderMatch = visibleBuilders.find(
        (b) => b.id === props.initialBuilderId || b.slug === props.initialBuilderId,
      );
      if (builderMatch) return builderMatch.id;
    }
    if (props.initialSubcategoryId) {
      const unitMatch = unitTabs.find((u) => u.subcategory.id === props.initialSubcategoryId);
      if (unitMatch) return unitMatch.key;
      const sub = data.subcategories.find((s) => s.id === props.initialSubcategoryId);
      if (sub) {
        const bId = resolveSubcategoryBoxBuilderId(sub, configuredBuilders);
        if (bId && visibleBuilders.some((b) => b.id === bId)) return bId;
      }
    }
    return visibleBuilders[0]?.id || 'builder-chocolate';
  };

  const [activeKey, setActiveKey] = useState<string>(() => resolveKeyFromProps());
  const [mobileShowPicker, setMobileShowPicker] = useState<boolean>(
    () => !props.initialBuilderId && !props.initialSubcategoryId,
  );
  const contentSectionRef = useRef<HTMLDivElement>(null);
  const lastAutoScrolledParamRef = useRef<string | null>(null);

  const scrollToBuilderContent = (behavior: ScrollBehavior = 'smooth') => {
    if (window.innerWidth >= 768 && contentSectionRef.current) {
      const top =
        contentSectionRef.current.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top: Math.max(0, top), behavior });
    } else {
      window.scrollTo({ top: 0, behavior });
    }
  };

  useEffect(() => {
    if (props.initialBuilderId || props.initialSubcategoryId) {
      const nextKey = resolveKeyFromProps();
      if (nextKey !== activeKey) setActiveKey(nextKey);
      setMobileShowPicker(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.initialBuilderId, props.initialSubcategoryId]);

  // When arriving from Homepage with a pre-selected category (?builder= or ?collection=),
  // scroll directly down to the active builder/plates/bars section so desktop users skip the top 8-card switcher.
  useEffect(() => {
    const paramKey = props.initialBuilderId || props.initialSubcategoryId || null;
    if (!paramKey) return;
    if (lastAutoScrolledParamRef.current === paramKey) return;
    const t = window.setTimeout(() => {
      lastAutoScrolledParamRef.current = paramKey;
      scrollToBuilderContent('smooth');
    }, 120);
    return () => window.clearTimeout(t);
  }, [props.initialBuilderId, props.initialSubcategoryId]);

  const activeUnitTab = unitTabs.find((u) => u.key === activeKey || u.subcategory.id === activeKey);
  const activeUnitTabProducts = useMemo(() => {
    if (!activeUnitTab) return [];
    return activeUnitProducts.filter((p) => p.subcategoryId === activeUnitTab.subcategory.id);
  }, [activeUnitTab, activeUnitProducts]);

  const handleSelectKey = (nextKey: string) => {
    setActiveKey(nextKey);
    setMobileShowPicker(false);
    props.onBuilderChange?.(nextKey);
    window.setTimeout(() => scrollToBuilderContent('smooth'), 60);
  };

  const handleOpenMobilePicker = () => {
    setMobileShowPicker(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div>
      {/* Desktop: Always-visible Clean Top Order Hub Switcher (ZERO text truncation) */}
      <div className="hidden md:block border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-5">
          <OrderHubSwitcher
            lang={lang}
            builders={visibleBuilders}
            builderItemCounts={builderItemCounts}
            unitTabs={unitTabs}
            activeKey={activeKey}
            onSelect={handleSelectKey}
            variant="desktop_bar"
          />
        </div>
      </div>

      {/* Mobile Screen 0: Full-Screen Readable Category Chooser (only when browsing/changing type) */}
      {mobileShowPicker && (
        <div className="md:hidden max-w-7xl mx-auto px-4 pt-4 pb-8">
          <OrderHubSwitcher
            lang={lang}
            builders={visibleBuilders}
            builderItemCounts={builderItemCounts}
            unitTabs={unitTabs}
            activeKey={activeKey}
            onSelect={handleSelectKey}
            variant="mobile_screen"
          />
        </div>
      )}

      {/* Active Order View (Always visible on md+; visible on mobile once user selects a type) */}
      <div
        ref={contentSectionRef}
        className={`scroll-mt-16 sm:scroll-mt-20 ${mobileShowPicker ? 'hidden md:block' : 'block'}`}
      >
        {activeUnitTab ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-7 pb-24 md:pb-14 space-y-3">
            {/* Mobile Compact Back-to-Categories Bar for Plates / Bars */}
            <div className="md:hidden flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xs">
              <button
                type="button"
                onClick={handleOpenMobilePicker}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--ink-primary)] cursor-pointer"
              >
                <BackIcon className="w-4 h-4 text-[var(--accent)]" />
                <span>{lang === 'ar' ? 'جميع الأقسام' : 'All Categories'}</span>
              </button>
              <span className="text-xs font-bold text-[var(--accent)] truncate">
                {tLoc(activeUnitTab.subcategory.name, lang)}
              </span>
            </div>

            <UnitItemsOrderView
              subcategory={activeUnitTab.subcategory}
              products={activeUnitTabProducts}
              onOpenCart={props.onBoxAdded}
            />
          </div>
        ) : mode === 'simplified_flavors' ? (
          <SimplifiedBoxBuilder
            {...props}
            initialBuilderId={activeKey}
            onBuilderChange={handleSelectKey}
            onRequestChangeType={handleOpenMobilePicker}
            hideSwitcher
          />
        ) : (
          <PieceWeightBoxBuilder
            {...props}
            initialBuilderId={activeKey}
            onBuilderChange={handleSelectKey}
            onRequestChangeType={handleOpenMobilePicker}
            hideSwitcher
          />
        )}
      </div>
    </div>
  );
};

const PieceWeightBoxBuilder: React.FC<BoxBuilderProps> = ({
  initialBuilderId,
  initialSubcategoryId,
  initialWeightKg,
  onBuilderChange,
  onSubcategoryChange,
  onBoxAdded,
  hideSwitcher,
  onRequestChangeType,
}) => {
  const { data, lang, cart, addCustomBoxToCart } = useStore();
  const showPrices = data.settings.showPrices;
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);

  const allBoxFillProducts = useMemo(
    () => data.products.filter((p) => p.sellingMode === 'box_filling' && p.status !== 'inactive'),
    [data.products],
  );
  const configuredBuilders = useMemo(() => getBoxBuilders(data.settings), [data.settings]);
  const visibleBuilders = useMemo(() => {
    const prodCountBySub = new Map<string, number>();
    for (const p of allBoxFillProducts) {
      prodCountBySub.set(p.subcategoryId, (prodCountBySub.get(p.subcategoryId) || 0) + 1);
    }
    const counts = new Map<string, number>();
    for (const s of data.subcategories) {
      const bId = resolveSubcategoryBoxBuilderId(s, configuredBuilders);
      if (bId && (prodCountBySub.get(s.id) || 0) > 0) {
        counts.set(bId, (counts.get(bId) || 0) + (prodCountBySub.get(s.id) || 0));
      }
    }
    const filtered = configuredBuilders.filter(
      (b) => b.active !== false && (counts.get(b.id) || 0) > 0,
    );
    return filtered.length > 0 ? filtered : configuredBuilders;
  }, [configuredBuilders, data.subcategories, allBoxFillProducts]);

  const resolveInitialBuilderId = (): string => {
    if (initialBuilderId) {
      const match = visibleBuilders.find(
        (b) => b.id === initialBuilderId || b.slug === initialBuilderId,
      );
      if (match) return match.id;
    }
    if (initialSubcategoryId) {
      const sub = data.subcategories.find((s) => s.id === initialSubcategoryId);
      if (sub) {
        const bId = resolveSubcategoryBoxBuilderId(sub, configuredBuilders);
        if (bId && visibleBuilders.some((b) => b.id === bId)) return bId;
      }
    }
    return visibleBuilders[0]?.id || 'builder-chocolate';
  };

  const [activeBuilderId, setActiveBuilderId] = useState<string>(() => resolveInitialBuilderId());
  const activeBuilder = useMemo(
    () =>
      visibleBuilders.find((b) => b.id === activeBuilderId) ||
      visibleBuilders[0] ||
      configuredBuilders[0],
    [visibleBuilders, configuredBuilders, activeBuilderId],
  );
  const qualityTiers = useMemo(() => getBuilderQualityTiers(activeBuilder), [activeBuilder]);
  const [qualityTierId, setQualityTierId] = useState<string>(() => qualityTiers[0]?.id || 'premium');
  const activeQualityTier = useMemo(
    () => resolveBoxQualityTier(activeBuilder, qualityTierId),
    [activeBuilder, qualityTierId],
  );

  useEffect(() => {
    const resolved = resolveInitialBuilderId();
    if (resolved !== activeBuilderId && (initialBuilderId || initialSubcategoryId)) {
      setActiveBuilderId(resolved);
    }
  }, [initialBuilderId, initialSubcategoryId]);

  const initialDraft = useMemo(() => readBoxDraft(), []);
  const [targetKg, setTargetKg] = useState<number>(() =>
    normalizeAllowedKg(initialWeightKg ?? initialDraft.targetKg),
  );
  const [selectedSub, setSelectedSub] = useState<string>(initialSubcategoryId || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState<number>(FLAVOR_BATCH_SIZE);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [allocations, setAllocations] = useState<Record<string, number>>(
    () => initialDraft.allocations || {},
  );
  const [selectedChocTypes, setSelectedChocTypes] = useState<Record<string, ChocolateTypeId>>({});
  const [expandedChocCards, setExpandedChocCards] = useState<Record<string, boolean>>({});
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [packagingId, setPackagingId] = useState<string>(
    () => initialDraft.packagingId || data.packagingOptions[0]?.id || 'pkg-standard',
  );
  const [isGift, setIsGift] = useState<boolean>(() => Boolean(initialDraft.isGift));
  const [giftMessage, setGiftMessage] = useState<string>(() => initialDraft.giftMessage || '');
  const [justAddedToast, setJustAddedToast] = useState(false);
  const [packagingSheetMode, setPackagingSheetMode] = useState<null | 'checkout' | 'another'>(null);

  // Persist in-progress box in localStorage so page refreshes never lose a customer's selection
  useEffect(() => {
    try {
      const draft: BoxDraftState = {
        targetKg,
        allocations,
        packagingId,
        isGift,
        giftMessage,
      };
      localStorage.setItem(BOX_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota errors
    }
  }, [targetKg, allocations, packagingId, isGift, giftMessage]);

  // Auto-dismiss success toast after 6 seconds
  useEffect(() => {
    if (!justAddedToast) return;
    const t = window.setTimeout(() => setJustAddedToast(false), 6000);
    return () => window.clearTimeout(t);
  }, [justAddedToast]);

  // Escape closes packaging & gift sheet
  useEffect(() => {
    if (!packagingSheetMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPackagingSheetMode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [packagingSheetMode]);

  const boxesInCartCount = useMemo(
    () => cart.filter((item) => item.type === 'custom_box').length,
    [cart],
  );

  useEffect(() => {
    setSelectedSub(initialSubcategoryId || 'all');
  }, [initialSubcategoryId]);

  useEffect(() => {
    if (initialWeightKg) {
      setTargetKg(normalizeAllowedKg(initialWeightKg));
    }
  }, [initialWeightKg]);

  const handleSelectSub = (subId: string) => {
    setSelectedSub(subId);
    onSubcategoryChange?.(subId);
  };

  const boxSubcategories = useMemo(() => {
    const activeSubIds = new Set(allBoxFillProducts.map((p) => p.subcategoryId));
    return data.subcategories
      .filter(
        (s) =>
          s.defaultSellingMode === 'box_filling' &&
          activeSubIds.has(s.id) &&
          resolveSubcategoryBoxBuilderId(s, configuredBuilders) === activeBuilder.id,
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [data.subcategories, allBoxFillProducts, configuredBuilders, activeBuilder.id]);

  const allowedSubIdSet = useMemo(
    () => new Set(boxSubcategories.map((s) => s.id)),
    [boxSubcategories],
  );

  const eligibleProducts = useMemo(
    () => allBoxFillProducts.filter((p) => allowedSubIdSet.has(p.subcategoryId)),
    [allBoxFillProducts, allowedSubIdSet],
  );

  const filteredProducts = useMemo(() => {
    return eligibleProducts.filter((p) => {
      if (selectedSub !== 'all' && p.subcategoryId !== selectedSub) return false;
      return matchesBilingualSearch(searchQuery, [
        p.name.en,
        p.name.ar,
        p.description.en,
        p.description.ar,
        p.skuCode,
      ]);
    });
  }, [eligibleProducts, selectedSub, searchQuery]);

  useEffect(() => {
    setVisibleCount(FLAVOR_BATCH_SIZE);
  }, [selectedSub, searchQuery]);

  const hasMoreFlavors = visibleCount < filteredProducts.length;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMoreFlavors) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLoadingBatch(true);
          setTimeout(() => {
            setVisibleCount((prev) => Math.min(prev + FLAVOR_BATCH_SIZE, filteredProducts.length));
            setLoadingBatch(false);
          }, 220);
        }
      },
      { rootMargin: '260px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMoreFlavors, filteredProducts.length]);

  const displayedProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount],
  );

  const targetGrams = Math.round(targetKg * 1000);

  // `allocations` stores whole piece counts per composite key (`productId` or `productId::chocolateType`)
  const selectedFlavors: CustomBoxFlavorSelection[] = useMemo(() => {
    const list: CustomBoxFlavorSelection[] = [];
    for (const [allocKey, pieces] of Object.entries(allocations)) {
      if (pieces <= 0) continue;
      const { productId, chocolateType } = parseAllocKey(allocKey);
      const prod = data.products.find((p) => p.id === productId);
      if (!prod) continue;
      const pieceW = getPieceWeightGrams(prod);
      const grams = Math.round(pieces * pieceW);
      const chocOpt = getChocolateTypeOption(chocolateType);
      const defaultChocId = supportsChocolateTypeSelection(prod)
        ? getDefaultChocolateType(prod)
        : undefined;
      const effectiveKgPrice = activeQualityTier
        ? activeQualityTier.pricePerKg
        : getEffectivePricePerKg(prod, data.settings, chocOpt?.id);
      list.push({
        productId,
        nameSnapshot: prod.name,
        chocolateType: chocOpt?.id,
        chocolateTypeLabel: chocOpt?.name,
        defaultChocolateType: defaultChocId,
        isChocolateCustomized: Boolean(
          chocOpt?.id && defaultChocId && chocOpt.id !== defaultChocId,
        ),
        pieces,
        pieceWeightGrams: pieceW,
        grams,
        unitPricePer100g: effectiveKgPrice / 10,
        imageUrl: prod.imageUrl,
      });
    }
    return list;
  }, [allocations, data.products, data.settings, activeQualityTier]);

  const filledGrams = useMemo(
    () => selectedFlavors.reduce((sum, f) => sum + f.grams, 0),
    [selectedFlavors],
  );

  const totalPieces = useMemo(
    () => selectedFlavors.reduce((sum, f) => sum + (f.pieces ?? 0), 0),
    [selectedFlavors],
  );

  const maxSelectedPieceWeight = useMemo(
    () =>
      selectedFlavors.reduce((maxW, f) => Math.max(maxW, f.pieceWeightGrams ?? 18), 18),
    [selectedFlavors],
  );

  // Valid adding stops once filledGrams >= targetGrams (overshooting by at most < 1 piece).
  // Excessive overfill only happens if the user shrinks the target box weight after filling.
  const maxAllowedOverfill = Math.max(60, Math.ceil(maxSelectedPieceWeight * 1.5));
  const remainingGrams = Math.max(0, targetGrams - filledGrams);
  const slightExcessGrams = Math.max(0, filledGrams - targetGrams);
  const isExcessivelyOverfilled = filledGrams > targetGrams + maxAllowedOverfill;
  const isBoxReady = filledGrams >= targetGrams && !isExcessivelyOverfilled && targetGrams >= 500;
  const canAddMore = filledGrams < targetGrams;
  const fillPercent = Math.min(100, Math.round((filledGrams / Math.max(targetGrams, 1)) * 100));

  const selectedPackaging =
    data.packagingOptions.find((p) => p.id === packagingId) || data.packagingOptions[0];

  const contentsCost = computeBoxContentsCost(selectedFlavors);
  const packagingSurcharge = selectedPackaging?.surchargeUsd ?? 0;
  const totalBoxCost = Math.round((contentsCost + packagingSurcharge) * 100) / 100;

  const handleWeightPreset = (kg: number) => {
    setTargetKg(normalizeAllowedKg(kg));
  };

  const getActiveChocType = (product: Product): ChocolateTypeId | undefined => {
    if (!supportsChocolateTypeSelection(product)) return undefined;
    return selectedChocTypes[product.id] || getDefaultChocolateType(product);
  };

  const addSinglePiece = (product: Product) => {
    if (!canAddMore || !product.inStock || product.status === 'out_of_stock') return;
    const key = makeAllocKey(product.id, getActiveChocType(product));
    setAllocations((prev) => ({
      ...prev,
      [key]: (prev[key] || 0) + 1,
    }));
  };

  const removeSinglePiece = (product: Product) => {
    const key = makeAllocKey(product.id, getActiveChocType(product));
    setAllocations((prev) => {
      const current = prev[key] || 0;
      if (current <= 0) return prev;
      const copy = { ...prev };
      if (current <= 1) delete copy[key];
      else copy[key] = current - 1;
      return copy;
    });
  };

  const addFlavorStep = (product: Product) => {
    if (!canAddMore || !product.inStock || product.status === 'out_of_stock') return;
    const pieceW = getPieceWeightGrams(product);
    const stepPieces = getAddPiecesForStep(pieceW, remainingGrams);
    if (stepPieces <= 0) return;
    const key = makeAllocKey(product.id, getActiveChocType(product));

    setAllocations((prev) => ({
      ...prev,
      [key]: (prev[key] || 0) + stepPieces,
    }));
  };

  const removeFlavorStep = (product: Product) => {
    const pieceW = getPieceWeightGrams(product);
    const approxStep = getApprox100gPieces(pieceW);
    const key = makeAllocKey(product.id, getActiveChocType(product));
    setAllocations((prev) => {
      const current = prev[key] || 0;
      if (current <= 0) return prev;
      const next = Math.max(0, current - approxStep);
      const copy = { ...prev };
      if (next === 0) delete copy[key];
      else copy[key] = next;
      return copy;
    });
  };

  const fillRestWith = (product: Product) => {
    if (!canAddMore || !product.inStock || product.status === 'out_of_stock') return;
    const pieceW = getPieceWeightGrams(product);
    const piecesNeeded = Math.max(1, Math.ceil(remainingGrams / pieceW));
    const key = makeAllocKey(product.id, getActiveChocType(product));
    setAllocations((prev) => ({
      ...prev,
      [key]: (prev[key] || 0) + piecesNeeded,
    }));
  };

  const handleTrimOverfill = () => {
    let currentTotal = filledGrams;
    if (currentTotal <= targetGrams + maxAllowedOverfill) return;
    const next = { ...allocations };
    const keys = Object.keys(next).reverse();
    for (const k of keys) {
      if (currentTotal <= targetGrams + maxSelectedPieceWeight) break;
      const { productId } = parseAllocKey(k);
      const prod = data.products.find((p) => p.id === productId);
      const pieceW = prod ? getPieceWeightGrams(prod) : 18;
      let pcs = next[k] || 0;
      while (pcs > 0 && currentTotal - pieceW >= targetGrams) {
        pcs -= 1;
        currentTotal -= pieceW;
      }
      if (pcs <= 0) delete next[k];
      else next[k] = pcs;
    }
    setAllocations(next);
  };

  const handleAddBoxToCart = (openCartAfter = true) => {
    if (!isBoxReady || !selectedPackaging) return;
    addCustomBoxToCart({
      type: 'custom_box',
      boxId: `box-${Date.now().toString(36)}`,
      boxBuilderId: activeBuilder.id,
      boxBuilderName: activeBuilder.name,
      boxQualityTierId: activeQualityTier?.id,
      boxQualityTierLabel: activeQualityTier?.name,
      targetWeightGrams: targetGrams,
      actualWeightGrams: filledGrams,
      flavors: selectedFlavors,
      packagingId: selectedPackaging.id,
      packagingNameSnapshot: selectedPackaging.name,
      packagingSurchargeUsd: selectedPackaging.surchargeUsd,
      isGift,
      giftMessage: isGift ? giftMessage.trim() : undefined,
      computedSubtotalUsd: totalBoxCost,
    });
    setAllocations({});
    setIsGift(false);
    setGiftMessage('');
    setPackagingSheetMode(null);
    setJustAddedToast(true);
    try {
      localStorage.removeItem(BOX_DRAFT_KEY);
    } catch {
      // ignore
    }
    if (openCartAfter) {
      onBoxAdded();
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // 1-Tap Chef's Mix / Surprise Me auto-fill across Peyrano's signature collections
  const handleChefsMixAutoFill = () => {
    const inStockPool = eligibleProducts.filter((p) => p.inStock && p.status !== 'out_of_stock');
    if (inStockPool.length === 0) return;

    const preferredSubs = ['sub-belgian', 'sub-peyrano', 'sub-special', 'sub-verdi', 'sub-transparent'];
    const picks: Product[] = [];
    for (const subId of preferredSubs) {
      const subItems = inStockPool.filter((p) => p.subcategoryId === subId);
      if (subItems[0]) picks.push(subItems[0]);
      if (subItems[1]) picks.push(subItems[1]);
    }
    if (picks.length < 4) {
      for (const p of inStockPool) {
        if (!picks.some((x) => x.id === p.id)) picks.push(p);
        if (picks.length >= 6) break;
      }
    }

    const desiredCount = targetKg <= 0.5 ? 4 : targetKg <= 1 ? 6 : 8;
    const chosen = picks.slice(0, desiredCount);
    const nextAlloc: Record<string, number> = {};
    let runningGrams = 0;
    const perFlavorTarget = Math.ceil(targetGrams / chosen.length);

    for (let i = 0; i < chosen.length; i++) {
      if (runningGrams >= targetGrams) break;
      const prod = chosen[i];
      const pieceW = getPieceWeightGrams(prod);
      const remaining = targetGrams - runningGrams;
      const sliceTarget = i === chosen.length - 1 ? remaining : Math.min(remaining, perFlavorTarget);
      const pcs = Math.max(1, Math.ceil(sliceTarget / pieceW));
      const key = makeAllocKey(prod.id, getActiveChocType(prod));
      nextAlloc[key] = (nextAlloc[key] || 0) + pcs;
      runningGrams += Math.round(pcs * pieceW);
    }
    setAllocations(nextAlloc);
  };

  const handleClearBoxConfirmed = () => {
    if (filledGrams <= 0) return;
    const ok = window.confirm(
      lang === 'ar'
        ? 'هل تريد إفراغ جميع النكهات المختارة في هذه العلبة؟'
        : 'Clear all selected flavors from this box?',
    );
    if (!ok) return;
    setAllocations({});
  };

  const scrollToStep = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (catalogOnly) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 pb-28 text-center">
        <div className="atelier-card rounded-3xl p-8 sm:p-10 space-y-5 animate-card-in">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
            <BookOpen className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--accent)]">
              {lang === 'ar' ? 'وضع الكتالوج للعرض فقط' : 'Showroom Catalogue Mode'}
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)]">
              {lang === 'ar'
                ? 'الطلب الإلكتروني وتصميم العلب متوقف حالياً'
                : 'Online Box Ordering Is Currently Paused'}
            </h1>
            <p className="text-sm text-[var(--ink-muted)] max-w-xl mx-auto leading-relaxed">
              {lang === 'ar'
                ? 'يعمل الموقع حالياً ككتالوج للعرض فقط. يمكنك تصفح جميع أصناف بيرانو الـ 215، أو التواصل معنا عبر واتساب وزيارة صالة العرض في الطيونة، بيروت.'
                : 'The website is currently in Catalogue-Only Mode. Browse all 215+ Peyrano creations online, or message our Beirut showroom directly on WhatsApp.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/catalog"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-sm font-bold transition shadow-sm"
            >
              <BookOpen className="w-4 h-4" />
              <span>{lang === 'ar' ? 'تصفح الكتالوج الكامل' : 'Browse Complete Catalogue'}</span>
            </Link>
            <a
              href={buildWhatsappUrl(
                data.settings.whatsappNumber,
                'Hello Peyrano Chocolate Factory, I would like to inquire about ordering a chocolate box.',
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] text-sm font-bold transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{lang === 'ar' ? 'تواصل عبر واتساب' : 'Message on WhatsApp'}</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-40 md:pb-16 space-y-5 sm:space-y-6">
      {/* Mobile Compact Switch-Type Bar (Piece-Weight Mode) */}
      {onRequestChangeType && (
        <div className="md:hidden flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xs">
          <span className="text-xs font-extrabold text-[var(--ink-primary)] leading-snug">
            {tLoc(activeBuilder.name, lang)}
          </span>
          <button
            type="button"
            onClick={onRequestChangeType}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--ink-primary)] text-[11px] font-bold shrink-0 cursor-pointer"
          >
            <LayoutGrid className="w-3 h-3 text-[var(--accent)]" />
            <span>{lang === 'ar' ? 'تغيير النوع' : 'Change'}</span>
          </button>
        </div>
      )}

      {/* Box Builder Switcher */}
      {!hideSwitcher && visibleBuilders.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {visibleBuilders.map((b) => {
            const active = b.id === activeBuilder.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setActiveBuilderId(b.id);
                  setSelectedSub('all');
                  onBuilderChange?.(b.id);
                }}
                className={`shrink-0 inline-flex items-center gap-2 ps-1.5 pe-3.5 py-1.5 rounded-full border-2 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-md'
                    : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                }`}
              >
                <span className="w-7 h-7 rounded-full overflow-hidden bg-white shrink-0 border border-black/15">
                  <SmartImage src={b.imageUrl} alt={tLoc(b.name, lang)} className="w-full h-full object-cover" />
                </span>
                <span>{tLoc(b.shortName || b.name, lang)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Page Header + Visual 3-Step Roadmap */}
      <div className="space-y-4 animate-card-in">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'ar' ? 'مصمم العلب بوزن القطعة الفعلي' : 'Real Piece-Weight Custom Box Builder'}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)] tracking-tight">
              {lang === 'ar'
                ? `صمّم ${tLoc(activeBuilder.name, 'ar')}`
                : `Compose Your ${tLoc(activeBuilder.name, 'en')}`}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink-muted)] max-w-2xl">
              {tLoc(activeBuilder.description, lang)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            {boxesInCartCount > 0 && (
              <button
                type="button"
                onClick={onBoxAdded}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition cursor-pointer shadow-xs"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar'
                    ? `${boxesInCartCount} علبة في السلة · جاري تصميم العلبة #${boxesInCartCount + 1}`
                    : `${boxesInCartCount} Box${boxesInCartCount > 1 ? 'es' : ''} in Cart · Building Box #${boxesInCartCount + 1}`}
                </span>
              </button>
            )}
            {filledGrams > 0 && (
              <button
                type="button"
                onClick={() => setAllocations({})}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-red-700 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {lang === 'ar' ? 'إفراغ النكهات' : 'Clear Flavors'}
              </button>
            )}
          </div>
        </div>

        {/* Visual 3-Step Guide Strip */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => scrollToStep('builder-step-1')}
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--accent)]/45 text-start hover:border-[var(--accent)] transition cursor-pointer"
          >
            <span className="w-7 h-7 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-xs font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <div className="min-w-0">
              <span className="block text-[11px] font-bold text-[var(--ink-primary)] truncate">
                {lang === 'ar' ? 'اختر وزن العلبة' : 'Choose Weight'}
              </span>
              <span className="block text-[11px] font-semibold text-[var(--accent)] truncate">
                {formatWeight(targetGrams, lang)}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => scrollToStep('builder-step-2')}
            className={`flex items-center gap-2.5 p-3 rounded-2xl border text-start transition cursor-pointer ${
              isBoxReady
                ? 'bg-emerald-500/10 border-emerald-500/45'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                isBoxReady
                  ? 'bg-emerald-600 text-white'
                  : filledGrams > 0
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)]'
              }`}
            >
              {isBoxReady ? <Check className="w-4 h-4" /> : '2'}
            </span>
            <div className="min-w-0">
              <span className="block text-[11px] font-bold text-[var(--ink-primary)] truncate">
                {lang === 'ar' ? 'املأ النكهات' : 'Fill Flavors'}
              </span>
              <span className="block text-[11px] text-[var(--ink-muted)] truncate">
                {formatWeight(filledGrams, lang)} / {formatWeight(targetGrams, lang)}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => scrollToStep('builder-step-3')}
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-start hover:border-[var(--accent)] transition cursor-pointer"
          >
            <span className="w-7 h-7 rounded-full bg-[var(--bg-soft)] text-[var(--ink-secondary)] text-xs font-bold flex items-center justify-center shrink-0">
              3
            </span>
            <div className="min-w-0">
              <span className="block text-[11px] font-bold text-[var(--ink-primary)] truncate">
                {lang === 'ar' ? 'العلبة والهدية' : 'Box & Gift'}
              </span>
              <span className="block text-[11px] text-[var(--ink-muted)] truncate">
                {tLoc(selectedPackaging?.name, lang)}
              </span>
            </div>
          </button>
        </div>
      </div>

      {justAddedToast && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs sm:text-sm font-medium flex flex-wrap items-center justify-between gap-3 animate-card-in">
          <div className="flex items-center gap-2">
            <Check className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              {lang === 'ar'
                ? `تمت إضافة العلبة إلى السلة (${boxesInCartCount} علبة جاهزة)! ابدأ الآن بتعبئة العلبة التالية أو أتمم طلبك.`
                : `Box added to your cart (${boxesInCartCount} ready)! You can start filling your next box right below or proceed to checkout.`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setJustAddedToast(false)}
              className="px-3.5 py-1.5 rounded-full bg-white border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100 transition cursor-pointer"
            >
              {lang === 'ar' ? '+ تعبئة علبة إضافية' : '+ Fill Another Box'}
            </button>
            <button
              type="button"
              onClick={onBoxAdded}
              className="px-3.5 py-1.5 rounded-full bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition cursor-pointer"
            >
              {lang === 'ar' ? 'عرض السلة والدفع' : 'Checkout Now'}
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* OPTIONAL QUALITY / TYPE TIER PICKER (MALBAN, DATES, MLABBAS)          */}
      {/* ===================================================================== */}
      {qualityTiers.length > 0 && activeQualityTier && (
        <section className="atelier-card rounded-2xl p-4 sm:p-5 border border-[var(--accent)]/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
                {activeBuilder.tierStepTitle
                  ? tLoc(activeBuilder.tierStepTitle, lang)
                  : lang === 'ar'
                    ? 'اختر النوع أو الجودة'
                    : 'Choose Quality / Type'}
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                {lang === 'ar'
                  ? 'اختر الفئة المناسبة لتسعير وتحضير العلبة'
                  : 'Select your preferred tier for pricing & preparation'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#180E09] text-[#E5C282] text-xs font-extrabold">
              {tLoc(activeQualityTier.name, lang)}
              {showPrices ? ` · $${activeQualityTier.pricePerKg}/kg` : ''}
            </span>
          </div>
          <div
            className={`grid grid-cols-1 gap-2.5 ${
              qualityTiers.length === 3 ? 'md:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            {qualityTiers.map((tier) => {
              const selected = tier.id === activeQualityTier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setQualityTierId(tier.id)}
                  className={`p-3.5 rounded-xl border-2 text-start flex items-center justify-between gap-3 transition cursor-pointer ${
                    selected
                      ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-sm'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold flex items-center gap-1.5">
                      <span>{tLoc(tier.name, lang)}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#E5C282] stroke-[3]" />}
                    </p>
                    {tier.description && (
                      <p className={`text-[11px] mt-0.5 ${selected ? 'text-[#EEDEC8]/80' : 'text-[var(--ink-muted)]'}`}>
                        {tLoc(tier.description, lang)}
                      </p>
                    )}
                  </div>
                  {showPrices && (
                    <span className={`text-sm font-extrabold shrink-0 ${selected ? 'text-[#E5C282]' : 'text-[var(--accent)]'}`} dir="ltr">
                      ${tier.pricePerKg}/kg
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* STEP 1: SELECT BOX WEIGHT (FIRST & PROMINENT)                         */}
      {/* ===================================================================== */}
      <section
        id="builder-step-1"
        className="scroll-mt-20 atelier-card rounded-2xl p-5 sm:p-6 border-2 border-[var(--accent)]/35 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-sm font-bold flex items-center justify-center shrink-0 shadow-xs">
              1
            </span>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
                {lang === 'ar' ? 'الخطوة الأولى · اختر حجم العلبة' : 'Step 1 of 3 · Box Size'}
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ink-primary)] leading-tight">
                {lang === 'ar' ? 'كم وزن العلبة التي ترغب بتصميمها؟' : 'Select Your Box Weight'}
              </h2>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent-soft)] text-[var(--ink-primary)] text-xs font-bold border border-[var(--accent)]/30">
            <Scale className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              {lang === 'ar'
                ? `الوزن المختار: ${formatWeight(targetGrams, lang)}`
                : `Selected: ${formatWeight(targetGrams, lang)}`}
            </span>
          </span>
        </div>

        {/* 4 Official Peyrano Box Sizes (0.5 kg, 1 kg, 1.5 kg, 2 kg) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {WEIGHT_PRESETS.map((preset) => {
            const active = targetKg === preset.kg;
            return (
              <button
                key={preset.kg}
                type="button"
                onClick={() => handleWeightPreset(preset.kg)}
                className={`p-3.5 sm:p-4 rounded-xl text-start border transition cursor-pointer ${
                  active
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] border-[var(--ink-primary)] shadow-md ring-2 ring-[var(--accent)]/40'
                    : 'bg-[var(--bg-soft)]/70 text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-base sm:text-lg font-bold">
                    {lang === 'ar' ? `${preset.kg} كغ` : `${preset.kg} kg`}
                  </span>
                  {active && <Check className="w-4 h-4 text-[var(--accent)]" />}
                </div>
                <span className={`block text-xs mt-0.5 ${active ? 'opacity-80' : 'text-[var(--ink-muted)]'}`}>
                  {lang === 'ar' ? preset.hintAr : preset.hintEn}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--ink-muted)]">
            {lang === 'ar'
              ? 'تحتاج أكثر من 2 كغ؟ املأ العلبة الأولى واضغط «أضف واملأ علبة أخرى» لتجهيز عدة علب في نفس الطلب.'
              : 'Need more than 2 kg? Fill your first box and tap “Add & Fill Another Box” to add as many boxes as you need in one order.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleChefsMixAutoFill}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--ink-primary)] hover:text-[#170D08] border border-[var(--accent)]/40 text-xs font-bold transition cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>
                {lang === 'ar' ? 'تشكيلة الشيف التلقائية ✨' : "Auto-Fill Chef's Mix ✨"}
              </span>
            </button>
            {filledGrams > 0 && (
              <button
                type="button"
                onClick={handleClearBoxConfirmed}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[var(--bg-soft)] hover:bg-rose-50 text-[var(--ink-muted)] hover:text-rose-700 text-xs font-semibold transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'إفراغ العلبة' : 'Clear Box'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* STEP 2: STICKY FILL PROGRESS BAR (NOW LOGICAL: AFTER WEIGHT!)         */}
      {/* ===================================================================== */}
      <section id="builder-step-2" className="scroll-mt-20 space-y-5">
        {/* Step 2 Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={`w-9 h-9 rounded-full text-sm font-bold flex items-center justify-center shrink-0 shadow-xs ${
                isBoxReady
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
              }`}
            >
              {isBoxReady ? <Check className="w-4 h-4" /> : '2'}
            </span>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
                {lang === 'ar' ? 'الخطوة الثانية · بوزن القطعة الفعلي (~100غ)' : 'Step 2 of 3 · Real Piece Weight (~100g Steps)'}
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ink-primary)] leading-tight">
                {lang === 'ar'
                  ? `املأ علبتك (${formatWeight(targetGrams, lang)}) بالقطع الفعلية`
                  : `Fill Your ${formatWeight(targetGrams, lang)} Box by Real Piece Weight`}
              </h2>
            </div>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'ابحث عن نكهة أو رمز (مثل B071)...'
                  : 'Search flavor or code (e.g. Kunafa, B071)...'
              }
              className="w-full ps-10 pe-4 py-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs sm:text-sm focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* BOX FILL PROGRESS BAR — sticky on desktop only; on mobile it scrolls naturally while the compact bottom thumb dock stays anchored */}
        <div className="md:sticky md:top-[56px] z-30 rounded-2xl bg-[var(--bg-elevated)]/96 backdrop-blur-md border border-[var(--border-subtle)] shadow-md shadow-[#241610]/8 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm sm:text-base font-bold text-[var(--ink-primary)]">
                {formatWeight(filledGrams, lang)}{' '}
                <span className="text-[var(--ink-muted)] font-normal">
                  / {formatWeight(targetGrams, lang)}
                </span>
              </span>

              {isExcessivelyOverfilled ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {lang === 'ar'
                    ? `زيادة ${formatWeight(slightExcessGrams, lang)}`
                    : `Overfilled by ${formatWeight(slightExcessGrams, lang)}`}
                </span>
              ) : isBoxReady ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                  <Check className="w-3.5 h-3.5" />
                  {slightExcessGrams > 0
                    ? lang === 'ar'
                      ? `العلبة مكتملة (+${slightExcessGrams}غ · ${totalPieces} قطعة)`
                      : `Box Full (+${slightExcessGrams}g · ${totalPieces} pcs)`
                    : lang === 'ar'
                      ? `العلبة مكتملة (${totalPieces} قطعة)`
                      : `Box Full (${totalPieces} pcs)`}
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent-soft)] text-[var(--ink-secondary)]">
                  {lang === 'ar'
                    ? `متبقي ~${formatWeight(remainingGrams, lang)}${totalPieces > 0 ? ` · ${totalPieces} قطعة` : ''}`
                    : `~${formatWeight(remainingGrams, lang)} remaining${totalPieces > 0 ? ` · ${totalPieces} pcs` : ''}`}
                </span>
              )}

              <button
                type="button"
                onClick={() => scrollToStep('builder-step-1')}
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                {lang === 'ar' ? 'تغيير الوزن' : 'Change Weight'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-end">
                {showPrices ? (
                  <>
                    <span className="block text-[10px] text-[var(--ink-muted)] leading-none">
                      {lang === 'ar' ? 'السعر الفعلي للعلبة' : 'Actual Box Total'}
                    </span>
                    <span className="text-sm sm:text-base font-bold text-[var(--ink-primary)]">
                      {formatUsd(totalBoxCost)}
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-semibold text-[var(--accent)]">
                    {lang === 'ar' ? 'التسعير عند التأكيد عبر واتساب' : 'Custom Quote via WhatsApp'}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={!isBoxReady}
                onClick={() => setPackagingSheetMode('another')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition ${
                  isBoxReady
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)] hover:bg-[var(--accent)] hover:text-[#170D08] cursor-pointer'
                    : 'bg-[var(--bg-soft)] border-transparent text-[var(--ink-muted)] cursor-not-allowed'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'أضف واملأ علبة أخرى' : 'Add & Fill Another'}</span>
              </button>

              <button
                type="button"
                disabled={!isBoxReady}
                onClick={() => setPackagingSheetMode('checkout')}
                className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition ${
                  isBoxReady
                    ? 'bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] shadow-lg shadow-[#A6722E]/30 ring-1 ring-[#F4DBA4]/60 cursor-pointer'
                    : 'bg-[var(--bg-soft)] text-[var(--ink-muted)] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{lang === 'ar' ? 'اختر العلبة وأضف للسلة' : 'Packaging & Add to Cart'}</span>
              </button>
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--bg-soft)] overflow-hidden">
            <div
              style={{ width: `${fillPercent}%` }}
              className={`h-full rounded-full transition-all duration-300 ${
                isExcessivelyOverfilled ? 'bg-red-600' : isBoxReady ? 'bg-emerald-600' : 'bg-[var(--accent)]'
              }`}
            />
          </div>

          {isExcessivelyOverfilled && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'الوزن المختار من النكهات يتجاوز سعة العلبة. قلّل النكهات أو ارفع حجم العلبة.'
                    : 'Selected flavors exceed your box weight. Reduce flavors or increase box size.'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleTrimOverfill}
                  className="px-2.5 py-1 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 cursor-pointer"
                >
                  {lang === 'ar' ? 'ضبط تلقائي' : 'Auto-Trim'}
                </button>
                <button
                  type="button"
                  onClick={() => handleWeightPreset(Math.ceil(filledGrams / 100) / 10)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-red-300 text-red-800 font-semibold hover:bg-red-100 cursor-pointer"
                >
                  {lang === 'ar' ? 'رفع حجم العلبة' : 'Match Weight'}
                </button>
              </div>
            </div>
          )}

          {selectedFlavors.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {selectedFlavors.map((f) => {
                const chocOpt = getChocolateTypeOption(f.chocolateType);
                return (
                  <span
                    key={`${f.productId}-${f.chocolateType || 'std'}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-soft)] text-[11px] font-medium text-[var(--ink-primary)]"
                  >
                    {chocOpt && (
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                        style={{ backgroundColor: chocOpt.swatch }}
                        title={tLoc(chocOpt.name, lang)}
                      />
                    )}
                    <span className="font-bold text-[var(--accent)]">
                      {f.pieces} {lang === 'ar' ? 'قطعة' : 'pcs'} · {formatWeight(f.grams, lang)}
                    </span>
                    <span className="truncate max-w-[140px]">{tLoc(f.nameSnapshot, lang)}</span>
                    {chocOpt && (
                      <span className="text-[10px] font-bold text-[var(--ink-muted)]">
                        ({tLoc(chocOpt.shortName, lang)})
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Collection Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar">
          <button
            type="button"
            onClick={() => handleSelectSub('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              selectedSub === 'all'
                ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)]'
            }`}
          >
            {lang === 'ar'
              ? `الكل — امزج بحرية (${eligibleProducts.length})`
              : `All Collections — Mix & Match (${eligibleProducts.length})`}
          </button>
          {boxSubcategories.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => handleSelectSub(sub.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                selectedSub === sub.id
                  ? 'bg-[var(--accent)] text-white shadow-xs'
                  : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)]'
              }`}
            >
              {tLoc(sub.name, lang)}
            </button>
          ))}
        </div>

        <p className="text-xs text-[var(--ink-muted)]">
          {lang === 'ar'
            ? `عرض ${displayedProducts.length} من أصل ${filteredProducts.length} نكهة`
            : `Showing ${displayedProducts.length} of ${filteredProducts.length} flavors`}
        </p>

        {/* Flavor Cards Grid */}
        {filteredProducts.length === 0 ? (
          <div className="atelier-card rounded-2xl p-10 text-center text-sm text-[var(--ink-muted)]">
            {lang === 'ar' ? 'لا توجد نكهات مطابقة لبحثك.' : 'No flavors matched your filter.'}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {displayedProducts.map((prod, idx) => {
                const isOutOfStock = !prod.inStock || prod.status === 'out_of_stock';
                const canCustomizeChoc = supportsChocolateTypeSelection(prod);
                const activeChocType = getActiveChocType(prod);
                const activeKey = makeAllocKey(prod.id, activeChocType);
                const pieces = allocations[activeKey] || 0;
                const totalProdPieces = canCustomizeChoc
                  ? PEYRANO_CHOCOLATE_TYPES.reduce(
                      (sum, ct) => sum + (allocations[makeAllocKey(prod.id, ct.id)] || 0),
                      0,
                    )
                  : pieces;
                const pieceW = getPieceWeightGrams(prod);
                const grams = Math.round(pieces * pieceW);
                const totalProdGrams = Math.round(totalProdPieces * pieceW);
                const approxStepPcs = getApprox100gPieces(pieceW);
                const nextAddPcs = getAddPiecesForStep(pieceW, remainingGrams);
                const nextAddGrams = Math.round(nextAddPcs * pieceW);
                const fillRestPcs = canAddMore ? Math.max(1, Math.ceil(remainingGrams / pieceW)) : 0;
                const fillRestGrams = Math.round(fillRestPcs * pieceW);
                const activeKgPrice = getEffectivePricePerKg(prod, data.settings, activeChocType);
                const per100g = activeKgPrice / 10;
                const chocTypePrices = getChocolateTypePrices(data.settings);
                return (
                  <div
                    key={`${selectedSub}-${prod.id}`}
                    style={{ animationDelay: `${(idx % FLAVOR_BATCH_SIZE) * 35}ms` }}
                    className={`atelier-card animate-card-in rounded-2xl overflow-hidden flex flex-col ${
                      isOutOfStock
                        ? 'opacity-70'
                        : totalProdPieces > 0
                          ? 'ring-2 ring-[var(--accent)] border-[var(--accent)]'
                          : ''
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-white overflow-hidden">
                      <SmartImage
                        src={prod.imageUrl}
                        alt={tLoc(prod.name, lang)}
                        className={`w-full h-full object-cover ${isOutOfStock ? 'grayscale-[45%]' : ''}`}
                      />
                      <span className="absolute top-2.5 start-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#170D08]/80 text-[#FAF4EC] backdrop-blur-xs">
                        {lang === 'ar' ? `${pieceW}غ / قطعة` : `${pieceW}g / pc`}
                      </span>
                      {isOutOfStock ? (
                        <span className="absolute top-2.5 end-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-600 text-white shadow">
                          {lang === 'ar' ? 'نفد من المخزون' : 'Out of Stock'}
                        </span>
                      ) : (
                        totalProdPieces > 0 && (
                          <span className="absolute top-2.5 end-2.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--accent)] text-white shadow">
                            {totalProdPieces} {lang === 'ar' ? 'قطعة' : 'pcs'} · {formatWeight(totalProdGrams, lang)}
                          </span>
                        )
                      )}
                      {prod.skuCode && (
                        <span className="absolute bottom-2.5 start-2.5 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-black/60 text-white/95 backdrop-blur-sm">
                          {prod.skuCode}
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="space-y-1">
                        <h3 className="font-semibold text-sm text-[var(--ink-primary)] leading-snug">
                          {tLoc(prod.name, lang)}
                        </h3>
                        <p className="text-xs text-[var(--ink-muted)] line-clamp-2 leading-relaxed">
                          {tLoc(prod.description, lang)}
                        </p>
                        <div className="pt-0.5 flex flex-wrap items-center justify-between gap-1">
                          {showPrices ? (
                            <span className="text-xs font-bold text-[var(--accent)]">
                              {formatUsd(per100g)} / 100g{' '}
                              <span className="font-normal text-[var(--ink-muted)]">
                                ({formatUsd(activeKgPrice)}/kg)
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-[var(--accent)]">
                              {lang === 'ar' ? 'التسعير عند التأكيد' : 'Custom Quote'}
                            </span>
                          )}
                          <span className="text-[10px] font-medium text-[var(--ink-muted)]">
                            ~100g ≈ {approxStepPcs} {lang === 'ar' ? 'قطع' : 'pcs'} ({Math.round(approxStepPcs * pieceW)}g)
                          </span>
                        </div>
                      </div>

                      {canCustomizeChoc && !isOutOfStock && (() => {
                        const belgianOpts = ACTIVE_CHOCOLATE_TYPES.filter((ct) => ct.tier === 'belgian');
                        const peyranoOpts = ACTIVE_CHOCOLATE_TYPES.filter((ct) => ct.tier === 'peyrano');
                        const yummyOpts = ACTIVE_CHOCOLATE_TYPES.filter((ct) => ct.tier === 'special');
                        const defaultChocId = getDefaultChocolateType(prod);
                        const activeOpt =
                          getChocolateTypeOption(activeChocType) ||
                          getChocolateTypeOption(defaultChocId) ||
                          belgianOpts[0];
                        const isModified = Boolean(activeChocType && activeChocType !== defaultChocId);
                        const isExpanded = Boolean(expandedChocCards[prod.id]);
                        const addedTypesForProd = PEYRANO_CHOCOLATE_TYPES.filter(
                          (ct) => (allocations[makeAllocKey(prod.id, ct.id)] || 0) > 0,
                        );

                        const renderOptionBtn = (
                          ct: (typeof PEYRANO_CHOCOLATE_TYPES)[number],
                          label: string,
                          opts?: { fullWidth?: boolean; trailingPrice?: string },
                        ) => {
                          const isSelected = activeChocType === ct.id;
                          const ctPieces = allocations[makeAllocKey(prod.id, ct.id)] || 0;
                          const isDarkSwatch =
                            ct.id.endsWith('_dark') || ct.id === 'belgian';
                          return (
                            <button
                              key={ct.id}
                              type="button"
                              onClick={() =>
                                setSelectedChocTypes((prev) => ({
                                  ...prev,
                                  [prod.id]: ct.id,
                                }))
                              }
                              title={
                                showPrices
                                  ? `${tLoc(ct.name, lang)} — ${formatUsd(chocTypePrices[ct.id])}/kg`
                                  : tLoc(ct.name, lang)
                              }
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                opts?.fullWidth ? 'w-full justify-between' : 'justify-center'
                              } ${
                                isSelected
                                  ? 'bg-[var(--ink-primary)] !text-[var(--bg-surface)] border-[var(--ink-primary)] shadow-xs'
                                  : 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                    ct.isSpecial
                                      ? 'ring-[1.5px] ring-[#D9AA5C]'
                                      : isDarkSwatch
                                        ? 'ring-1 ring-[#D9AA5C]/70'
                                        : 'ring-1 ring-black/25'
                                  }`}
                                  style={{ backgroundColor: ct.swatch }}
                                />
                                <span className="truncate">{label}</span>
                              </span>

                              <span className="inline-flex items-center gap-1 shrink-0">
                                {opts?.trailingPrice && (
                                  <span
                                    className={`text-[10px] font-extrabold ${
                                      isSelected ? 'opacity-85' : 'text-[var(--accent)]'
                                    }`}
                                    dir="ltr"
                                  >
                                    {opts.trailingPrice}
                                  </span>
                                )}
                                {ctPieces > 0 && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-black leading-none ${
                                      isSelected
                                        ? 'bg-[var(--accent)] text-[#170D08]'
                                        : 'bg-[var(--accent-soft)] text-[var(--ink-primary)]'
                                    }`}
                                  >
                                    {ctPieces}
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        };

                        const belgianRates = new Set(belgianOpts.map((o) => chocTypePrices[o.id]));
                        const peyranoRates = new Set(peyranoOpts.map((o) => chocTypePrices[o.id]));
                        const yummyRates = new Set(yummyOpts.map((o) => chocTypePrices[o.id]));
                        const variantWord = (id: ChocolateTypeId) => {
                          if (id.endsWith('_milk')) return lang === 'ar' ? 'حليب' : 'Milk';
                          if (id.endsWith('_dark')) return lang === 'ar' ? 'داكن' : 'Dark';
                          return lang === 'ar' ? 'أبيض' : 'White';
                        };
                        const activeIsDark =
                          activeOpt.id.endsWith('_dark') || activeOpt.id === 'belgian';

                        return (
                          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                            {/* Compact Default Row + Modify Toggle Button */}
                            <div
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border ${
                                isModified
                                  ? 'bg-red-500/10 border-red-400/50'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`w-3 h-3 rounded-full shrink-0 ${
                                    activeOpt.isSpecial
                                      ? 'ring-[1.5px] ring-[#D9AA5C]'
                                      : activeIsDark
                                        ? 'ring-1 ring-[#D9AA5C]/70'
                                        : 'ring-1 ring-black/25'
                                  }`}
                                  style={{ backgroundColor: activeOpt.swatch }}
                                />
                                <span className="text-[11px] font-bold text-[var(--ink-primary)] truncate">
                                  {tLoc(activeOpt.name, lang)}
                                </span>
                                {isModified && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black shrink-0">
                                    {lang === 'ar' ? 'معدّل' : 'Modified'}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedChocCards((prev) => ({
                                    ...prev,
                                    [prod.id]: !prev[prod.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] text-[10px] font-extrabold shrink-0 cursor-pointer"
                              >
                                <SlidersHorizontal className="w-3 h-3 text-[var(--accent)]" />
                                <span>
                                  {isExpanded
                                    ? lang === 'ar'
                                      ? 'إغلاق'
                                      : 'Done'
                                    : lang === 'ar'
                                      ? 'تعديل'
                                      : 'Modify'}
                                </span>
                              </button>
                            </div>

                            {/* Compact summary if multiple chocolate types were added on this piece */}
                            {!isExpanded && addedTypesForProd.length > 1 && (
                              <div className="flex flex-wrap gap-1">
                                {addedTypesForProd.map((ct) => (
                                  <button
                                    key={ct.id}
                                    type="button"
                                    onClick={() =>
                                      setSelectedChocTypes((prev) => ({ ...prev, [prod.id]: ct.id }))
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-soft)] text-[var(--ink-primary)] cursor-pointer"
                                  >
                                    <span>{allocations[makeAllocKey(prod.id, ct.id)]}</span>
                                    <span>{tLoc(ct.shortName, lang)}</span>
                                  </button>
                                ))}
                              </div>
                            )}

                            {/* Expanded 3-Tier Chocolate Type Customizer */}
                            {isExpanded && (
                              <div className="space-y-2 pt-0.5 animate-card-in">
                                {/* Tier 1: Belgian (Milk · Dark) */}
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[10px] font-bold text-[var(--ink-muted)] px-0.5">
                                    <span>{lang === 'ar' ? 'شوكولا بلجيكية' : 'Belgian Chocolate'}</span>
                                    {showPrices && belgianRates.size === 1 && (
                                      <span className="text-[var(--accent)]" dir="ltr">
                                        ${chocTypePrices.belgian_milk}/kg
                                      </span>
                                    )}
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {belgianOpts.map((ct) =>
                                      renderOptionBtn(ct, variantWord(ct.id), {
                                        trailingPrice:
                                          showPrices && belgianRates.size > 1
                                            ? `$${chocTypePrices[ct.id]}`
                                            : undefined,
                                      }),
                                    )}
                                  </div>
                                </div>

                                {/* Tier 2: Peyrano (Milk · Dark) */}
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[10px] font-bold text-[var(--ink-muted)] px-0.5">
                                    <span>{lang === 'ar' ? 'شوكولا بيرانو' : 'Peyrano Chocolate'}</span>
                                    {showPrices && peyranoRates.size === 1 && (
                                      <span className="text-[var(--accent)]" dir="ltr">
                                        ${chocTypePrices.peyrano_milk}/kg
                                      </span>
                                    )}
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {peyranoOpts.map((ct) =>
                                      renderOptionBtn(ct, variantWord(ct.id), {
                                        trailingPrice:
                                          showPrices && peyranoRates.size > 1
                                            ? `$${chocTypePrices[ct.id]}`
                                            : undefined,
                                      }),
                                    )}
                                  </div>
                                </div>

                                {/* Tier 3: Yummy (Milk · Dark · White) */}
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[10px] font-bold text-[var(--ink-muted)] px-0.5">
                                    <span>{lang === 'ar' ? 'شوكولا يامي (Yummy)' : 'Yummy Chocolate'}</span>
                                    {showPrices && yummyRates.size === 1 && (
                                      <span className="text-[var(--accent)]" dir="ltr">
                                        ${chocTypePrices.special_milk}/kg
                                      </span>
                                    )}
                                  </div>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    {yummyOpts.map((ct) =>
                                      renderOptionBtn(ct, variantWord(ct.id), {
                                        trailingPrice:
                                          showPrices && yummyRates.size > 1
                                            ? `$${chocTypePrices[ct.id]}`
                                            : undefined,
                                      }),
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {isOutOfStock ? (
                        <div className="pt-2 border-t border-[var(--border-subtle)] text-center">
                          <span className="inline-block w-full py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                            {lang === 'ar' ? 'غير متوفر حالياً' : 'Currently Out of Stock'}
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                          {/* Row 1: Piece-by-Piece Control (-1 pc / +1 pc) */}
                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              disabled={pieces === 0}
                              onClick={() => removeSinglePiece(prod)}
                              className="inline-flex items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--bg-soft)] text-[var(--ink-primary)] hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)] disabled:opacity-35 transition cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                              <span>1 {lang === 'ar' ? 'قطعة' : 'pc'}</span>
                            </button>

                            <div className="text-center min-w-[66px]">
                              <span className="block text-xs font-bold text-[var(--ink-primary)] leading-tight">
                                {grams > 0 ? formatWeight(grams, lang) : '0g'}
                              </span>
                              <span className="block text-[10px] text-[var(--ink-muted)] leading-tight">
                                {pieces} {lang === 'ar' ? 'قطعة' : pieces === 1 ? 'pc' : 'pcs'}
                              </span>
                            </div>

                            <button
                              type="button"
                              disabled={!canAddMore}
                              onClick={() => addSinglePiece(prod)}
                              className="inline-flex items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent-soft)] text-[var(--ink-primary)] border border-[var(--accent)]/40 hover:bg-[var(--accent)] hover:text-[#170D08] disabled:opacity-35 transition cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{canAddMore ? `1 ${lang === 'ar' ? 'قطعة' : 'pc'}` : lang === 'ar' ? 'مكتمل' : 'Full'}</span>
                            </button>
                          </div>

                          {/* Row 2: ~100g Step Controls & Fill Rest */}
                          <div className="flex items-center gap-1.5">
                            {pieces > 0 && (
                              <button
                                type="button"
                                onClick={() => removeFlavorStep(prod)}
                                className="py-1.5 px-2 rounded-lg text-[11px] font-semibold bg-[var(--bg-soft)] text-[var(--ink-secondary)] hover:bg-rose-600 hover:text-white transition cursor-pointer"
                                title={lang === 'ar' ? 'إنقاص ~100غ' : 'Remove ~100g'}
                              >
                                -~100g
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!canAddMore}
                              onClick={() => addFlavorStep(prod)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:bg-[var(--accent)] hover:text-[#170D08] disabled:opacity-35 transition cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>
                                {canAddMore
                                  ? `~100g (${nextAddGrams}g)`
                                  : lang === 'ar'
                                    ? 'اكتملت العلبة'
                                    : 'Box Full'}
                              </span>
                            </button>
                            {canAddMore && (
                              <button
                                type="button"
                                onClick={() => fillRestWith(prod)}
                                title={
                                  lang === 'ar'
                                    ? `املأ الباقي (${fillRestPcs} قطعة · ${formatWeight(fillRestGrams, lang)})`
                                    : `Fill Rest (${fillRestPcs} pcs · ${formatWeight(fillRestGrams, lang)})`
                                }
                                className="py-1.5 px-2 rounded-lg text-[11px] font-semibold border border-[var(--accent)]/45 text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition cursor-pointer whitespace-nowrap"
                              >
                                {lang === 'ar' ? 'الباقي' : 'Fill Rest'}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {loadingBatch &&
                Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={`sk-flv-${i}`} />)}
            </div>

            {hasMoreFlavors && (
              <div ref={sentinelRef} className="pt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => Math.min(prev + FLAVOR_BATCH_SIZE, filteredProducts.length))
                  }
                  className="px-5 py-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--ink-primary)] transition cursor-pointer"
                >
                  {lang === 'ar'
                    ? `تحميل المزيد من النكهات (${filteredProducts.length - displayedProducts.length} متبقي)`
                    : `Load More Flavors (${filteredProducts.length - displayedProducts.length} remaining)`}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* ===================================================================== */}
      {/* STEP 3: PRESENTATION / PACKAGING & GIFT OPTIONS                       */}
      {/* ===================================================================== */}
      <Reveal>
        <section
          id="builder-step-3"
          className="scroll-mt-20 atelier-card rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-sm font-bold flex items-center justify-center shrink-0 shadow-xs">
              3
            </span>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
                {lang === 'ar' ? 'الخطوة الثالثة · اللمسة النهائية' : 'Step 3 of 3 · Finishing Touch'}
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ink-primary)] flex items-center gap-2 leading-tight">
                <Package className="w-5 h-5 text-[var(--accent)]" />
                <span>{lang === 'ar' ? 'التغليف وخيارات الإهداء' : 'Presentation Packaging & Gifting'}</span>
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.packagingOptions.map((pkg) => {
              const active = pkg.id === packagingId;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setPackagingId(pkg.id)}
                  className={`rounded-2xl overflow-hidden text-start border transition flex flex-col cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]/35'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]/60'
                  }`}
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--bg-soft)]">
                    <SmartImage
                      src={pkg.imageUrl}
                      alt={tLoc(pkg.name, lang)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-sm text-[var(--ink-primary)]">
                        {tLoc(pkg.name, lang)}
                      </h3>
                      <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                        {tLoc(pkg.description, lang)}
                      </p>
                    </div>
                    <div className="pt-2 flex items-center justify-between">
                      {showPrices ? (
                        <span className="text-xs font-bold text-[var(--accent)]">
                          {pkg.surchargeUsd === 0
                            ? lang === 'ar'
                              ? 'مشمول مجاناً'
                              : 'Complimentary'
                            : `+${formatUsd(pkg.surchargeUsd)}`}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--ink-muted)]">
                          {lang === 'ar' ? 'التسعير عند التأكيد' : 'Quoted on WhatsApp'}
                        </span>
                      )}
                      {active && <Check className="w-4 h-4 text-[var(--accent)]" />}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-4 rounded-2xl bg-[var(--bg-soft)]/75 border border-[var(--border-subtle)] space-y-3.5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isGift}
                onChange={(e) => setIsGift(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[var(--accent)]"
              />
              <div className="space-y-0.5">
                <span className="font-semibold text-sm text-[var(--ink-primary)] flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-[var(--accent)]" />
                  {lang === 'ar' ? 'هل هذه العلبة هدية؟' : 'Is this a gift?'}
                </span>
                <span className="block text-xs text-[var(--ink-muted)]">
                  {lang === 'ar'
                    ? 'سنضيف بطاقة إهداء أنيقة ونخفي الأسعار من إيصال التوصيل تلقائياً.'
                    : 'We will include a complimentary Peyrano gift card and omit prices from the delivery receipt.'}
                </span>
              </div>
            </label>

            {isGift && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  {lang === 'ar' ? 'رسالة بطاقة الإهداء' : 'Gift Message Card'}
                </label>
                <textarea
                  rows={3}
                  value={giftMessage}
                  onChange={(e) => setGiftMessage(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'اكتب رسالتك هنا لتُطبع على بطاقة بيرانو...'
                      : 'Write your message to be printed on our signature Peyrano card...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--border-subtle)]">
            <div className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              {isBoxReady ? (
                <span className="font-semibold text-emerald-600">
                  {lang === 'ar'
                    ? `العلبة جاهزة (${formatWeight(filledGrams, lang)} فعلي · ${totalPieces} قطعة · ${selectedFlavors.length} نكهات)`
                    : `Ready to add (${formatWeight(filledGrams, lang)} actual · ${totalPieces} pcs · ${selectedFlavors.length} flavors)`}
                </span>
              ) : (
                <span>
                  {lang === 'ar'
                    ? `أكمل تعبئة ~${formatWeight(Math.max(0, remainingGrams), lang)} لتفعيل زر الإضافة للسلة.`
                    : `Fill remaining ~${formatWeight(Math.max(0, remainingGrams), lang)} to unlock Add to Cart.`}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                disabled={!isBoxReady}
                onClick={() => handleAddBoxToCart(false)}
                className={`inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full text-xs sm:text-sm font-bold border transition ${
                  isBoxReady
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)] hover:bg-[var(--accent)] hover:text-[#170D08] cursor-pointer'
                    : 'bg-[var(--bg-soft)] border-transparent text-[var(--ink-muted)] cursor-not-allowed'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'ar' ? 'أضف واملأ علبة ثانية' : 'Add & Fill Another Box'}</span>
              </button>

              <button
                type="button"
                disabled={!isBoxReady}
                onClick={() => handleAddBoxToCart(true)}
                className={`inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full text-sm font-extrabold transition ${
                  isBoxReady
                    ? 'bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] shadow-lg shadow-[#A6722E]/30 ring-1 ring-[#F4DBA4]/60 cursor-pointer'
                    : 'bg-[var(--bg-soft)] text-[var(--ink-muted)] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {lang === 'ar'
                    ? showPrices
                      ? `أضف للسلة والدفع · ${formatUsd(totalBoxCost)}`
                      : 'أضف العلبة للسلة'
                    : showPrices
                      ? `Add Box & Go to Checkout · ${formatUsd(totalBoxCost)}`
                      : 'Add Box & Go to Checkout'}
                </span>
              </button>
            </div>
          </div>
        </section>
      </Reveal>

      {/* SLIM THUMB-ZONE MOBILE BOX DOCK (Sits cleanly above the slim 4-tab mobile bottom nav) */}
      {(filledGrams > 0 || boxesInCartCount > 0) && (
      <div className="md:hidden fixed bottom-[50px] inset-x-0 z-40 bg-[#180E09]/96 backdrop-blur-md text-[#FAF4EC] border-t border-[#D9AA5C]/45 shadow-[0_-6px_20px_rgba(23,13,8,0.35)] px-3 py-2">
        {/* Expandable Selected Flavors Sheet inside Mobile Dock */}
        {mobileSummaryOpen && selectedFlavors.length > 0 && (
          <div className="mb-2.5 max-h-36 overflow-y-auto space-y-1.5 pb-2 border-b border-white/15">
            {selectedFlavors.map((f) => {
              const chocOpt = getChocolateTypeOption(f.chocolateType);
              return (
                <div
                  key={`${f.productId}-${f.chocolateType || 'std'}`}
                  className="flex items-center justify-between gap-2 text-[11px] bg-white/8 rounded-lg px-2.5 py-1.5"
                >
                  <span className="truncate font-semibold">
                    {tLoc(f.nameSnapshot, lang)}
                    {chocOpt && (
                      <span className="text-[#E5C282] ms-1">({tLoc(chocOpt.shortName, lang)})</span>
                    )}
                  </span>
                  <span className="font-bold text-[#E5C282] shrink-0">
                    {f.pieces} {lang === 'ar' ? 'قطعة' : 'pcs'} · {formatWeight(f.grams, lang)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {isBoxReady ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs px-0.5">
              <button
                type="button"
                onClick={() => setMobileSummaryOpen((v) => !v)}
                className="font-bold text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar'
                    ? `جاهزة (${formatWeight(filledGrams, lang)} · ${totalPieces} قطعة)`
                    : `Ready (${formatWeight(filledGrams, lang)} · ${totalPieces} pcs)`}
                </span>
                {mobileSummaryOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-white/70" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-white/70" />
                )}
              </button>
              {showPrices && (
                <span className="font-extrabold text-[#E5C282]" dir="ltr">
                  {formatUsd(totalBoxCost)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-12 gap-2">
              <button
                type="button"
                onClick={() => setPackagingSheetMode('another')}
                className="col-span-5 py-2.5 px-2 rounded-xl bg-white/12 border border-white/20 text-[#FAF4EC] text-xs font-bold inline-flex items-center justify-center gap-1 active:scale-[0.98] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{lang === 'ar' ? 'علبة أخرى' : 'Another Box'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPackagingSheetMode('checkout')}
                className="col-span-7 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-md active:scale-[0.98] cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'التغليف والإضافة للسلة' : 'Packaging & Add'}</span>
              </button>
            </div>
          </div>
        ) : filledGrams > 0 ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setMobileSummaryOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 font-bold text-[#FAF4EC] cursor-pointer min-w-0"
              >
                <span className="truncate">
                  {formatWeight(filledGrams, lang)} / {formatWeight(targetGrams, lang)}
                </span>
                <span className="text-[11px] text-[#E5C282] font-semibold shrink-0">
                  ({lang === 'ar' ? `متبقي ~${formatWeight(remainingGrams, lang)}` : `~${formatWeight(remainingGrams, lang)} left`})
                </span>
                {mobileSummaryOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-white/70 shrink-0" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-white/70 shrink-0" />
                )}
              </button>
              {showPrices && (
                <span className="font-extrabold text-[#E5C282] shrink-0" dir="ltr">
                  {formatUsd(totalBoxCost)}
                </span>
              )}
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                style={{ width: `${fillPercent}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#C89B4F] to-[#E5C282] transition-all duration-300"
              />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onBoxAdded}
            className="w-full px-4 py-2 rounded-xl bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] font-black text-xs shadow-md flex items-center justify-between cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" />
              <span>
                {lang === 'ar'
                  ? `${boxesInCartCount} علبة جاهزة في السلة`
                  : `${boxesInCartCount} Box${boxesInCartCount > 1 ? 'es' : ''} Ready in Cart`}
              </span>
            </span>
            <span>{lang === 'ar' ? 'الذهاب للدفع ←' : 'Go to Checkout →'}</span>
          </button>
        )}
      </div>
      )}
      {/* STEP 3 INTERACTIVE PACKAGING & GIFT SHEET MODAL (Guaranteed Reachable from Any Scroll Position!) */}
      {packagingSheetMode && isBoxReady && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'اختيار التغليف وبطاقة الإهداء' : 'Choose Packaging & Gift Card'}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPackagingSheetMode(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden animate-card-in"
          >
            <div className="px-5 py-4 bg-[#180E09] text-[#FAF4EC] flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-bold text-[#E5C282]">
                  {lang === 'ar' ? 'الخطوة 3 من 3 · اللمسة الأخيرة' : 'Step 3 of 3 · Finishing Touch'}
                </span>
                <h3 className="font-display text-lg sm:text-xl font-semibold">
                  {lang === 'ar' ? 'اختر العلبة وخيار الهدية' : 'Choose Presentation Box & Gift Card'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPackagingSheetMode(null)}
                aria-label="Close packaging options"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.packagingOptions.map((pkg) => {
                  const active = packagingId === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setPackagingId(pkg.id)}
                      className={`p-3 rounded-2xl border text-start flex items-center gap-3 transition cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-elevated)] border-[var(--accent)] ring-2 ring-[var(--accent)]/40 shadow-sm'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <div className="w-16 h-16 rounded-xl overflow-hidden bg-white shrink-0 border border-[var(--border-subtle)]">
                        <SmartImage
                          src={pkg.imageUrl}
                          alt={tLoc(pkg.name, lang)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <p className="text-sm font-bold text-[var(--ink-primary)] truncate">
                          {tLoc(pkg.name, lang)}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)] line-clamp-2">
                          {tLoc(pkg.description, lang)}
                        </p>
                        {showPrices && (
                          <p className="text-xs font-extrabold text-[var(--accent)]">
                            {pkg.surchargeUsd === 0
                              ? lang === 'ar'
                                ? 'مشمول مجاناً'
                                : 'Complimentary'
                              : `+${formatUsd(pkg.surchargeUsd)}`}
                          </p>
                        )}
                      </div>
                      {active && <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded-2xl bg-[var(--bg-soft)]/75 border border-[var(--border-subtle)] space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isGift}
                    onChange={(e) => setIsGift(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[var(--accent)]"
                  />
                  <div className="space-y-0.5">
                    <span className="font-bold text-sm text-[var(--ink-primary)] flex items-center gap-1.5">
                      <Gift className="w-4 h-4 text-[var(--accent)]" />
                      {lang === 'ar' ? 'هل هذه العلبة هدية؟' : 'Is this box a gift?'}
                    </span>
                    <span className="block text-xs text-[var(--ink-muted)]">
                      {lang === 'ar'
                        ? 'نرفق بطاقة إهداء أنيقة ونخفي الأسعار عن الإيصال تلقائياً.'
                        : 'Includes a complimentary Peyrano gift card and omits prices from the receipt.'}
                    </span>
                  </div>
                </label>

                {isGift && (
                  <textarea
                    rows={2}
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? 'اكتب رسالة بطاقة الإهداء هنا...'
                        : 'Write your gift card message here...'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                )}
              </div>
            </div>

            <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="text-xs">
                <span className="block text-[var(--ink-muted)]">
                  {formatWeight(filledGrams, lang)} · {totalPieces} {lang === 'ar' ? 'قطعة' : 'pcs'}
                </span>
                {showPrices && (
                  <span className="text-base font-extrabold text-[var(--ink-primary)]" dir="ltr">
                    {formatUsd(totalBoxCost)}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleAddBoxToCart(packagingSheetMode === 'checkout')}
                className="py-3.5 px-6 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] text-sm font-extrabold shadow-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {packagingSheetMode === 'another'
                    ? lang === 'ar'
                      ? 'تأكيد العلبة والبدء بعلبة جديدة'
                      : 'Confirm Box & Fill Another'
                    : lang === 'ar'
                      ? 'تأكيد وإضافة إلى السلة ←'
                      : 'Confirm & Add to Cart →'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
