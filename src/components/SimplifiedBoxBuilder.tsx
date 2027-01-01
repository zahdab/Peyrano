import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Gift,
  LayoutGrid,
  MessageCircle,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import type { BoxBuilderConfig, ChocolateTypeId, CustomBoxFlavorSelection, Product } from '../types';
import { matchesBilingualSearch } from '../utils/arabicSearch';
import { buildWhatsappUrl, formatUsd, formatWeight, tLoc } from '../utils/calculations';
import {
  computeSpecialtySimplifiedBoxPriceUsd,
  getBoxBuilders,
  getBuilderMinPricePerKg,
  getBuilderQualityTiers,
  resolveBoxQualityTier,
  resolveSubcategoryBoxBuilderId,
} from '../utils/boxBuilders';
import {
  computeSimplifiedBoxPriceUsd,
  getChocolateTypeOption,
  getChocolateTypePrices,
  getMaxFlavorsForBoxGrams,
  isValidChocolateTypeId,
  SIMPLIFIED_CHOCOLATE_TYPE_IDS,
} from '../utils/chocolateTypes';
import { CardSkeleton } from './Reveal';
import { SmartImage } from './SmartImage';

interface SimplifiedBoxBuilderProps {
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

const BOX_SIZE_CARDS: Array<{
  kg: (typeof ALLOWED_BOX_WEIGHTS)[number];
  grams: number;
  maxFlavors: number;
  labelEn: string;
  labelAr: string;
  imageUrl: string;
}> = [
  {
    kg: 0.5,
    grams: 500,
    maxFlavors: 7,
    labelEn: 'Half Kilo Box',
    labelAr: 'علبة نصف كيلو',
    imageUrl: '/media/ChatGPT_Image_Jan_22_2026_05_26_05_AM_1776b6.webp',
  },
  {
    kg: 1,
    grams: 1000,
    maxFlavors: 12,
    labelEn: 'Classic 1 kg Box',
    labelAr: 'علبة كيلو كلاسيكية',
    imageUrl: '/media/ChatGPT_Image_Apr_25_2026_06_43_23_AM_8d1b9e.webp',
  },
  {
    kg: 1.5,
    grams: 1500,
    maxFlavors: 15,
    labelEn: 'Sharing 1.5 kg Box',
    labelAr: 'علبة كيلو ونصف',
    imageUrl: '/media/ch_aef72a.webp',
  },
  {
    kg: 2,
    grams: 2000,
    maxFlavors: 18,
    labelEn: 'Grand 2 kg Box',
    labelAr: 'علبة كيلوين فاخرة',
    imageUrl: '/media/R6II4649_9cedd4.webp',
  },
];

const FLAVOR_BATCH_SIZE = 16;
const SIMPLIFIED_DRAFT_PREFIX = 'peyrano_simplified_box_draft_v2_';

function getSimplifiedDraftKey(builderId: string): string {
  return `${SIMPLIFIED_DRAFT_PREFIX}${builderId}`;
}

/** 18 distinct high-contrast artisan colors so every flavor slot (#1..#18) has its own visual color code. */
const FLAVOR_SEGMENT_COLORS = [
  '#C88A2E', // Warm Gold
  '#2E8B6E', // Pistachio Emerald
  '#B84256', // Raspberry Rose
  '#3B6FA8', // Mediterranean Blue
  '#D96B27', // Caramel Apricot
  '#7C4DFF', // Plum Amethyst
  '#1F8A8C', // Deep Teal
  '#C25792', // Berry Magenta
  '#6E8B3D', // Olive Matcha
  '#9E472A', // Spiced Terracotta
  '#4B5CC4', // Royal Indigo
  '#B8860B', // Saffron Honey
  '#2D7D46', // Forest Mint
  '#A6366B', // Hibiscus
  '#2471A3', // Cobalt
  '#C46D4E', // Hazelnut Copper
  '#6D4C41', // Espresso Mocha
  '#00897B', // Jade
] as const;

function getFlavorColor(index: number): string {
  return FLAVOR_SEGMENT_COLORS[index % FLAVOR_SEGMENT_COLORS.length];
}

interface SimplifiedDraftState {
  targetKg: number;
  chocolateType: ChocolateTypeId;
  qualityTierId?: string;
  selectedFlavorIds: string[];
  packagingId: string;
  isGift: boolean;
  giftMessage: string;
  updatedAt?: number;
}

interface PendingResumeDraft {
  builderId: string;
  builder: BoxBuilderConfig;
  draft: Partial<SimplifiedDraftState>;
  validFlavorIds: string[];
  previewProducts: Product[];
  updatedAt: number;
}

function readSimplifiedDraft(builderId: string): Partial<SimplifiedDraftState> {
  try {
    const raw =
      localStorage.getItem(getSimplifiedDraftKey(builderId)) ||
      (builderId === 'builder-chocolate'
        ? localStorage.getItem('peyrano_simplified_box_draft_v1')
        : null);
    return raw ? (JSON.parse(raw) as Partial<SimplifiedDraftState>) : {};
  } catch {
    return {};
  }
}

function removeSimplifiedDraft(builderId: string): void {
  try {
    localStorage.removeItem(getSimplifiedDraftKey(builderId));
    if (builderId === 'builder-chocolate') {
      localStorage.removeItem('peyrano_simplified_box_draft_v1');
    }
  } catch {
    // ignore storage errors
  }
}

function findBestUnfinishedDraft(
  builders: BoxBuilderConfig[],
  validProductsMap: Map<string, Product>,
  preferredBuilderId?: string,
): PendingResumeDraft | null {
  let best: PendingResumeDraft | null = null;
  for (const builder of builders) {
    const draft = readSimplifiedDraft(builder.id);
    const rawIds = Array.isArray(draft.selectedFlavorIds) ? draft.selectedFlavorIds : [];
    if (rawIds.length === 0) continue;
    const validIds = rawIds.filter((id) => {
      const p = validProductsMap.get(id);
      return Boolean(p && p.inStock && p.status !== 'out_of_stock');
    });
    if (validIds.length === 0) continue;
    const updatedAt = typeof draft.updatedAt === 'number' ? draft.updatedAt : 0;
    const candidate: PendingResumeDraft = {
      builderId: builder.id,
      builder,
      draft,
      validFlavorIds: validIds,
      previewProducts: validIds
        .slice(0, 4)
        .map((id) => validProductsMap.get(id))
        .filter((p): p is Product => Boolean(p)),
      updatedAt,
    };
    if (!best) {
      best = candidate;
    } else if (candidate.updatedAt > best.updatedAt) {
      best = candidate;
    } else if (
      candidate.updatedAt === best.updatedAt &&
      preferredBuilderId &&
      candidate.builderId === preferredBuilderId
    ) {
      best = candidate;
    }
  }
  return best;
}

function normalizeAllowedKg(val?: number): (typeof ALLOWED_BOX_WEIGHTS)[number] {
  if (!val || !Number.isFinite(val)) return 1;
  let closest: (typeof ALLOWED_BOX_WEIGHTS)[number] = 1;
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

export const SimplifiedBoxBuilder: React.FC<SimplifiedBoxBuilderProps> = ({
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
  const isAr = lang === 'ar';
  const NextIcon = isAr ? ArrowLeft : ArrowRight;
  const PrevIcon = isAr ? ArrowRight : ArrowLeft;
  const showPrices = data.settings.showPrices;
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);

  const allBoxFillProducts = useMemo(
    () => data.products.filter((p) => p.sellingMode === 'box_filling' && p.status !== 'inactive'),
    [data.products],
  );
  const configuredBuilders = useMemo(() => getBoxBuilders(data.settings), [data.settings]);
  const builderItemCounts = useMemo(() => {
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
    return counts;
  }, [configuredBuilders, data.subcategories, allBoxFillProducts]);

  const visibleBuilders = useMemo(() => {
    const filtered = configuredBuilders.filter(
      (b) => b.active !== false && (builderItemCounts.get(b.id) || 0) > 0,
    );
    return filtered.length > 0 ? filtered : configuredBuilders;
  }, [configuredBuilders, builderItemCounts]);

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
  const usesChocolateTypeTier = Boolean(activeBuilder?.usesChocolateTypeTier);
  const qualityTiers = useMemo(() => getBuilderQualityTiers(activeBuilder), [activeBuilder]);
  const hasQualityTiers = !usesChocolateTypeTier && qualityTiers.length > 0;
  const hasStep2 = usesChocolateTypeTier || hasQualityTiers;
  const totalMobileSteps = hasStep2 ? 3 : 2;
  const [mobileStep, setMobileStep] = useState<number>(1);
  const step1Ref = useRef<HTMLElement>(null);
  const step2Ref = useRef<HTMLElement>(null);
  const step3Ref = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const skipResetForBuilderRef = useRef<string | null>(null);

  const goToMobileStep = (stepNum: number, autoScroll = true) => {
    const clamped = Math.max(1, Math.min(totalMobileSteps, stepNum));
    setMobileStep(clamped);
    if (autoScroll) {
      window.setTimeout(() => {
        const targetEl =
          clamped === 1
            ? step1Ref.current
            : clamped === 2 && hasStep2
              ? step2Ref.current
              : step3Ref.current;
        targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  useEffect(() => {
    if (skipResetForBuilderRef.current === activeBuilder.id) {
      skipResetForBuilderRef.current = null;
      return;
    }
    setMobileStep(1);
  }, [activeBuilder.id]);

  const allBoxFillProductsMap = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of allBoxFillProducts) m.set(p.id, p);
    return m;
  }, [allBoxFillProducts]);

  // Start clean visually on mount; offer an explicit Resume vs. Start Fresh prompt if an unfinished draft exists.
  const [pendingResumeDraft, setPendingResumeDraft] = useState<PendingResumeDraft | null>(() =>
    findBestUnfinishedDraft(visibleBuilders, allBoxFillProductsMap, activeBuilderId),
  );
  const [targetKg, setTargetKg] = useState<(typeof ALLOWED_BOX_WEIGHTS)[number]>(() =>
    normalizeAllowedKg(initialWeightKg ?? 1),
  );
  const [chocolateType, setChocolateType] = useState<ChocolateTypeId>('belgian_milk');
  const [qualityTierId, setQualityTierId] = useState<string>(
    () => qualityTiers[0]?.id || 'premium',
  );
  const activeQualityTier = useMemo(
    () => (hasQualityTiers ? resolveBoxQualityTier(activeBuilder, qualityTierId) : undefined),
    [hasQualityTiers, activeBuilder, qualityTierId],
  );
  const [selectedFlavorIds, setSelectedFlavorIds] = useState<string[]>([]);
  const [desktopCustomizeOpen, setDesktopCustomizeOpen] = useState<boolean>(false);
  const [selectedSub, setSelectedSub] = useState<string>(initialSubcategoryId || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState<number>(FLAVOR_BATCH_SIZE);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [previewPinned, setPreviewPinned] = useState(false);
  const [previewHovering, setPreviewHovering] = useState(false);
  const [activeFlavorId, setActiveFlavorId] = useState<string | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const [packagingId, setPackagingId] = useState<string>(
    () => data.packagingOptions[0]?.id || 'pkg-standard',
  );
  const [isGift, setIsGift] = useState<boolean>(false);
  const [giftMessage, setGiftMessage] = useState<string>('');
  const [packagingSheetMode, setPackagingSheetMode] = useState<null | 'checkout' | 'another'>(null);
  const [justAddedToast, setJustAddedToast] = useState(false);
  const [trimNotice, setTrimNotice] = useState('');

  const targetGrams = Math.round(targetKg * 1000);
  const maxFlavors = getMaxFlavorsForBoxGrams(targetGrams);
  const chocPrices = useMemo(() => getChocolateTypePrices(data.settings), [data.settings]);
  const activeChocOpt = getChocolateTypeOption(chocolateType) || getChocolateTypeOption('belgian_milk')!;

  const resetBuilderStateForSwitch = (builderId: string) => {
    const targetB = visibleBuilders.find((b) => b.id === builderId) || configuredBuilders[0];
    const targetTiers = getBuilderQualityTiers(targetB);
    setTargetKg(normalizeAllowedKg(initialWeightKg ?? 1));
    setChocolateType('belgian_milk');
    setQualityTierId(targetTiers[0]?.id || 'premium');
    setSelectedFlavorIds([]);
    setDesktopCustomizeOpen(false);
    setPackagingId(data.packagingOptions[0]?.id || 'pkg-standard');
    setIsGift(false);
    setGiftMessage('');
    setPreviewPinned(false);
    setPreviewHovering(false);
    setActiveFlavorId(null);
    // If the newly switched builder itself has a saved draft, surface the Resume prompt for it
    const builderDraft = findBestUnfinishedDraft(
      targetB ? [targetB] : [],
      allBoxFillProductsMap,
      builderId,
    );
    setPendingResumeDraft(builderDraft);
  };

  const handleResumeDraft = () => {
    if (!pendingResumeDraft) return;
    const { builderId: draftBuilderId, builder: draftBuilder, draft, validFlavorIds } =
      pendingResumeDraft;
    const draftHasStep2 =
      Boolean(draftBuilder.usesChocolateTypeTier) ||
      getBuilderQualityTiers(draftBuilder).length > 0;
    const draftTotalSteps = draftHasStep2 ? 3 : 2;
    const draftTiers = getBuilderQualityTiers(draftBuilder);

    if (draftBuilderId !== activeBuilderId) {
      skipResetForBuilderRef.current = draftBuilderId;
      setActiveBuilderId(draftBuilderId);
      onBuilderChange?.(draftBuilderId);
    }

    const restoredKg = normalizeAllowedKg(draft.targetKg ?? 1);
    const restoredMax = getMaxFlavorsForBoxGrams(Math.round(restoredKg * 1000));
    setTargetKg(restoredKg);
    if (
      draft.chocolateType &&
      SIMPLIFIED_CHOCOLATE_TYPE_IDS.includes(draft.chocolateType) &&
      isValidChocolateTypeId(draft.chocolateType)
    ) {
      setChocolateType(draft.chocolateType);
    }
    setQualityTierId(
      draft.qualityTierId && draftTiers.some((t) => t.id === draft.qualityTierId)
        ? draft.qualityTierId
        : draftTiers[0]?.id || 'premium',
    );
    setSelectedFlavorIds(validFlavorIds.slice(0, restoredMax));
    if (draft.packagingId) setPackagingId(draft.packagingId);
    setIsGift(Boolean(draft.isGift));
    setGiftMessage(draft.giftMessage || '');
    setDesktopCustomizeOpen(true);
    setMobileStep(draftTotalSteps);
    setPendingResumeDraft(null);
    window.setTimeout(() => {
      step3Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 180);
  };

  const handleDiscardDraftAndStartFresh = () => {
    if (pendingResumeDraft) {
      removeSimplifiedDraft(pendingResumeDraft.builderId);
    }
    setPendingResumeDraft(null);
  };

  useEffect(() => {
    const resolved = resolveInitialBuilderId();
    if (resolved !== activeBuilderId && (initialBuilderId || initialSubcategoryId)) {
      setActiveBuilderId(resolved);
      if (skipResetForBuilderRef.current !== resolved) {
        resetBuilderStateForSwitch(resolved);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBuilderId, initialSubcategoryId]);

  useEffect(() => {
    setSelectedSub(initialSubcategoryId || 'all');
  }, [initialSubcategoryId]);

  useEffect(() => {
    if (initialWeightKg) {
      setTargetKg(normalizeAllowedKg(initialWeightKg));
    }
  }, [initialWeightKg]);

  // Only persist non-empty drafts so an idle mount / pending Resume prompt never overwrites a saved draft
  useEffect(() => {
    if (selectedFlavorIds.length === 0) return;
    try {
      const draft: SimplifiedDraftState = {
        targetKg,
        chocolateType,
        qualityTierId,
        selectedFlavorIds,
        packagingId,
        isGift,
        giftMessage,
        updatedAt: Date.now(),
      };
      localStorage.setItem(getSimplifiedDraftKey(activeBuilder.id), JSON.stringify(draft));
    } catch {
      // ignore storage quota errors
    }
  }, [activeBuilder.id, targetKg, chocolateType, qualityTierId, selectedFlavorIds, packagingId, isGift, giftMessage]);

  useEffect(() => {
    if (!justAddedToast) return;
    const t = window.setTimeout(() => setJustAddedToast(false), 5500);
    return () => window.clearTimeout(t);
  }, [justAddedToast]);

  useEffect(() => {
    if (!trimNotice) return;
    const t = window.setTimeout(() => setTrimNotice(''), 4500);
    return () => window.clearTimeout(t);
  }, [trimNotice]);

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

  const builderSubIdSet = useMemo(
    () => new Set(boxSubcategories.map((s) => s.id)),
    [boxSubcategories],
  );

  const allBuilderProducts = useMemo(
    () => allBoxFillProducts.filter((p) => builderSubIdSet.has(p.subcategoryId)),
    [allBoxFillProducts, builderSubIdSet],
  );

  // If the active quality/type tier restricts allowedProductIds (e.g. Stuffed vs Dipped Dates),
  // filter Step 3 cleanly while keeping any custom admin-added items not claimed by another tier.
  const allBoxProducts = useMemo(() => {
    if (!activeQualityTier?.allowedProductIds?.length) return allBuilderProducts;
    const allowedSet = new Set(activeQualityTier.allowedProductIds);
    const allClaimedByAnyTier = new Set(
      qualityTiers.flatMap((t) => t.allowedProductIds || []),
    );
    const filtered = allBuilderProducts.filter(
      (p) => allowedSet.has(p.id) || !allClaimedByAnyTier.has(p.id),
    );
    return filtered.length > 0 ? filtered : allBuilderProducts;
  }, [allBuilderProducts, activeQualityTier, qualityTiers]);

  const handleSwitchBuilder = (builderId: string) => {
    if (builderId === activeBuilder.id) return;
    setActiveBuilderId(builderId);
    setSelectedSub('all');
    setSearchQuery('');
    resetBuilderStateForSwitch(builderId);
    onBuilderChange?.(builderId);
  };

  const prodById = useMemo(
    () => new Map(allBoxProducts.map((p) => [p.id, p])),
    [allBoxProducts],
  );

  // Clean out any stale/inactive/out-of-stock IDs from saved draft
  const validSelectedIds = useMemo(
    () =>
      selectedFlavorIds
        .filter((id) => {
          const p = prodById.get(id);
          return Boolean(p && p.inStock && p.status !== 'out_of_stock');
        })
        .slice(0, maxFlavors),
    [selectedFlavorIds, prodById, maxFlavors],
  );

  const selectedSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);
  const selectedProducts = useMemo(
    () => validSelectedIds.map((id) => prodById.get(id)).filter((p): p is Product => Boolean(p)),
    [validSelectedIds, prodById],
  );

  const filteredProducts = useMemo(() => {
    return allBoxProducts.filter((p) => {
      if (selectedSub !== 'all' && p.subcategoryId !== selectedSub) return false;
      return matchesBilingualSearch(searchQuery, [
        p.name.en,
        p.name.ar,
        p.description.en,
        p.description.ar,
        p.skuCode,
      ]);
    });
  }, [allBoxProducts, selectedSub, searchQuery]);

  useEffect(() => {
    setVisibleCount(FLAVOR_BATCH_SIZE);
  }, [selectedSub, searchQuery]);

  const hasMore = visibleCount < filteredProducts.length;
  const displayedProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount],
  );

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingBatch) {
          setLoadingBatch(true);
          window.setTimeout(() => {
            setVisibleCount((prev) => Math.min(prev + FLAVOR_BATCH_SIZE, filteredProducts.length));
            setLoadingBatch(false);
          }, 180);
        }
      },
      { rootMargin: '240px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadingBatch, filteredProducts.length]);

  const handleSelectBoxSize = (kg: (typeof ALLOWED_BOX_WEIGHTS)[number]) => {
    setTargetKg(kg);
    const nextMax = getMaxFlavorsForBoxGrams(kg * 1000);
    if (selectedFlavorIds.length > nextMax) {
      setSelectedFlavorIds((prev) => prev.slice(0, nextMax));
      setTrimNotice(
        isAr
          ? `تم ضبط النكهات المختارة إلى ${nextMax} نكهات لتناسب علبة ${kg} كغ.`
          : `Trimmed your selection to ${nextMax} flavors to fit the ${kg} kg box.`,
      );
    }
  };

  const handleToggleFlavor = (productId: string) => {
    setPendingResumeDraft(null);
    setSelectedFlavorIds((prev) => {
      if (prev.includes(productId)) {
        const next = prev.filter((id) => id !== productId);
        if (next.length === 0) removeSimplifiedDraft(activeBuilder.id);
        return next;
      }
      if (prev.length >= maxFlavors) return prev;
      return [...prev, productId];
    });
  };

  const curatedMshakkalProducts = useMemo(() => {
    const inStock = allBoxProducts.filter((p) => p.inStock && p.status !== 'out_of_stock');
    if (inStock.length === 0) return [];
    const preferredOrder = [
      'sub-belgian',
      'sub-peyrano',
      'sub-special',
      'sub-transparent',
      'sub-sorina',
      'sub-malban',
      'sub-dates',
      'sub-candies',
      'sub-verdi',
      'sub-ashta',
      'sub-tart',
      'sub-oreo',
      'sub-lotus',
      'sub-adicto',
      'sub-cornflakes',
      'sub-balls',
    ];
    const picked: Product[] = [];
    const seen = new Set<string>();
    const addProd = (p: Product) => {
      if (picked.length >= maxFlavors || seen.has(p.id)) return;
      seen.add(p.id);
      picked.push(p);
    };
    // Spread round-robin across available collections so Mshakkal is a genuine house assortment
    const grouped = new Map<string, Product[]>();
    for (const p of inStock) {
      const arr = grouped.get(p.subcategoryId) || [];
      arr.push(p);
      grouped.set(p.subcategoryId, arr);
    }
    const orderedSubIds = [
      ...preferredOrder.filter((id) => grouped.has(id)),
      ...Array.from(grouped.keys()).filter((id) => !preferredOrder.includes(id)),
    ];
    let round = 0;
    while (picked.length < maxFlavors) {
      let addedThisRound = false;
      for (const subId of orderedSubIds) {
        const list = grouped.get(subId) || [];
        if (round < list.length) {
          addProd(list[round]);
          addedThisRound = true;
        }
        if (picked.length >= maxFlavors) break;
      }
      if (!addedThisRound) break;
      round += 1;
    }
    return picked.slice(0, maxFlavors);
  }, [allBoxProducts, maxFlavors]);

  const handleApplyChefsMix = () => {
    setPendingResumeDraft(null);
    setSelectedFlavorIds(curatedMshakkalProducts.map((p) => p.id));
  };

  const handleSelectSub = (subId: string) => {
    setSelectedSub(subId);
    onSubcategoryChange?.(subId);
  };

  const selectedPackaging =
    data.packagingOptions.find((p) => p.id === packagingId) || data.packagingOptions[0];
  const boxContentsPriceUsd = usesChocolateTypeTier
    ? computeSimplifiedBoxPriceUsd(targetGrams, chocolateType, data.settings)
    : computeSpecialtySimplifiedBoxPriceUsd(
        targetGrams,
        selectedProducts,
        activeBuilder,
        allBoxProducts,
        activeQualityTier?.id,
      );
  const packagingSurchargeUsd = selectedPackaging?.surchargeUsd ?? 0;
  const totalBoxUsd = Math.round((boxContentsPriceUsd + packagingSurchargeUsd) * 100) / 100;
  const minKgRate = useMemo(() => {
    if (usesChocolateTypeTier) {
      return Math.min(
        chocPrices.special_milk,
        chocPrices.special_dark,
        chocPrices.special_white,
        chocPrices.peyrano_milk,
        chocPrices.belgian_milk,
      );
    }
    return getBuilderMinPricePerKg(activeBuilder, allBoxProducts);
  }, [usesChocolateTypeTier, chocPrices, activeBuilder, allBoxProducts]);
  const maxKgRate = useMemo(() => {
    if (usesChocolateTypeTier) {
      return Math.max(
        chocPrices.special_milk,
        chocPrices.special_dark,
        chocPrices.special_white,
        chocPrices.peyrano_milk,
        chocPrices.belgian_milk,
      );
    }
    if (qualityTiers.length > 0) {
      return Math.max(...qualityTiers.map((t) => Number(t.pricePerKg)));
    }
    if (activeBuilder.fixedPricePerKg && activeBuilder.fixedPricePerKg > 0) {
      return activeBuilder.fixedPricePerKg;
    }
    const rates = allBoxProducts
      .map((p) => Number(p.pricePerKg || 0))
      .filter((n) => Number.isFinite(n) && n > 0);
    return rates.length > 0 ? Math.max(...rates) : minKgRate;
  }, [usesChocolateTypeTier, chocPrices, qualityTiers, activeBuilder, allBoxProducts, minKgRate]);
  const perKgRateLabel =
    minKgRate > 0
      ? minKgRate === maxKgRate
        ? `$${minKgRate}/kg`
        : `$${minKgRate}–$${maxKgRate}/kg`
      : '';
  const minBoxStartPrice = (grams: number) => Math.round((grams / 1000) * minKgRate * 100) / 100;

  const canCheckout = validSelectedIds.length > 0;
  const isAtLimit = validSelectedIds.length >= maxFlavors;
  const previewVisible = selectedProducts.length > 0 && (previewPinned || previewHovering);
  const sharePct =
    selectedProducts.length > 0
      ? Math.round((100 / selectedProducts.length) * 10) / 10
      : 0;
  const approxGramsPerFlavor =
    selectedProducts.length > 0 ? Math.round(targetGrams / selectedProducts.length) : 0;
  const focusedFlavorIdx = activeFlavorId
    ? selectedProducts.findIndex((p) => p.id === activeFlavorId)
    : -1;
  const focusedProduct =
    focusedFlavorIdx >= 0 ? selectedProducts[focusedFlavorIdx] : selectedProducts[0] || null;
  const focusedColor = focusedFlavorIdx >= 0 ? getFlavorColor(focusedFlavorIdx) : getFlavorColor(0);

  const openHoverPreview = (flavorId?: string) => {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (flavorId) setActiveFlavorId(flavorId);
    setPreviewHovering(true);
  };

  const scheduleHoverClose = () => {
    if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setPreviewHovering(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    };
  }, []);

  // Dismiss Box Preview Popover on outside click/tap or Escape key
  useEffect(() => {
    if (!previewVisible) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (
        previewContainerRef.current &&
        !previewContainerRef.current.contains(e.target as Node)
      ) {
        setPreviewPinned(false);
        setPreviewHovering(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewPinned(false);
        setPreviewHovering(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [previewVisible]);

  const defaultStandardPackaging = data.packagingOptions[0];
  const mshakkalContentsUsd = usesChocolateTypeTier
    ? computeSimplifiedBoxPriceUsd(targetGrams, chocolateType, data.settings)
    : computeSpecialtySimplifiedBoxPriceUsd(
        targetGrams,
        curatedMshakkalProducts,
        activeBuilder,
        allBoxProducts,
        activeQualityTier?.id,
      );
  const mshakkalTotalUsd =
    Math.round((mshakkalContentsUsd + (defaultStandardPackaging?.surchargeUsd ?? 0)) * 100) / 100;

  const handleQuickAddMshakkal = () => {
    if (catalogOnly || curatedMshakkalProducts.length === 0) return;
    const flavors: CustomBoxFlavorSelection[] = curatedMshakkalProducts.map((prod) => ({
      productId: prod.id,
      nameSnapshot: prod.name,
      chocolateType: usesChocolateTypeTier ? activeChocOpt.id : undefined,
      chocolateTypeLabel: usesChocolateTypeTier ? activeChocOpt.name : undefined,
      defaultChocolateType: usesChocolateTypeTier ? activeChocOpt.id : undefined,
      isChocolateCustomized: false,
      pieces: 0,
      pieceWeightGrams: prod.pieceWeightGrams ?? 18,
      grams: 0,
      unitPricePer100g: usesChocolateTypeTier ? 0 : Math.round(((prod.pricePerKg ?? 0) / 10) * 100) / 100,
      imageUrl: prod.imageUrl,
    }));

    addCustomBoxToCart({
      type: 'custom_box',
      boxId: `box-${Date.now().toString(36)}`,
      boxBuilderId: activeBuilder.id,
      boxBuilderName: activeBuilder.name,
      builderMode: 'simplified_flavors',
      isMshakkal: true,
      boxChocolateType: usesChocolateTypeTier ? activeChocOpt.id : undefined,
      boxChocolateTypeLabel: usesChocolateTypeTier ? activeChocOpt.name : undefined,
      boxQualityTierId: activeQualityTier?.id,
      boxQualityTierLabel: activeQualityTier?.name,
      maxFlavorCount: maxFlavors,
      targetWeightGrams: targetGrams,
      actualWeightGrams: targetGrams,
      flavors,
      packagingId: defaultStandardPackaging?.id || 'pkg-standard',
      packagingNameSnapshot: defaultStandardPackaging?.name,
      packagingSurchargeUsd: defaultStandardPackaging?.surchargeUsd ?? 0,
      isGift: false,
      computedSubtotalUsd: mshakkalTotalUsd,
    });
    onBoxAdded();
  };

  const buildOrderItem = () => {
    const flavors: CustomBoxFlavorSelection[] = selectedProducts.map((prod) => ({
      productId: prod.id,
      nameSnapshot: prod.name,
      chocolateType: usesChocolateTypeTier ? activeChocOpt.id : undefined,
      chocolateTypeLabel: usesChocolateTypeTier ? activeChocOpt.name : undefined,
      defaultChocolateType: usesChocolateTypeTier ? activeChocOpt.id : undefined,
      isChocolateCustomized: false,
      pieces: 0,
      pieceWeightGrams: prod.pieceWeightGrams ?? 18,
      grams: 0,
      unitPricePer100g: usesChocolateTypeTier ? 0 : Math.round(((prod.pricePerKg ?? 0) / 10) * 100) / 100,
      imageUrl: prod.imageUrl,
    }));

    return {
      type: 'custom_box' as const,
      boxId: `box-${Date.now().toString(36)}`,
      boxBuilderId: activeBuilder.id,
      boxBuilderName: activeBuilder.name,
      builderMode: 'simplified_flavors' as const,
      boxChocolateType: usesChocolateTypeTier ? activeChocOpt.id : undefined,
      boxChocolateTypeLabel: usesChocolateTypeTier ? activeChocOpt.name : undefined,
      boxQualityTierId: activeQualityTier?.id,
      boxQualityTierLabel: activeQualityTier?.name,
      maxFlavorCount: maxFlavors,
      targetWeightGrams: targetGrams,
      actualWeightGrams: targetGrams,
      flavors,
      packagingId: selectedPackaging?.id || 'pkg-standard',
      packagingNameSnapshot: selectedPackaging?.name,
      packagingSurchargeUsd,
      isGift,
      giftMessage: isGift ? giftMessage.trim() : undefined,
      computedSubtotalUsd: totalBoxUsd,
    };
  };

  const handleConfirmBox = (mode: 'checkout' | 'another') => {
    if (!canCheckout) return;
    addCustomBoxToCart(buildOrderItem());
    setSelectedFlavorIds([]);
    setIsGift(false);
    setGiftMessage('');
    setPackagingSheetMode(null);
    setPreviewPinned(false);
    setPreviewHovering(false);
    setActiveFlavorId(null);
    setPendingResumeDraft(null);
    removeSimplifiedDraft(activeBuilder.id);
    if (mode === 'another') {
      setJustAddedToast(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      onBoxAdded();
    }
  };

  // Tier definitions for Step 2 (exact owner-requested 7 types)
  const tierGroups: Array<{
    id: 'belgian' | 'peyrano' | 'yummy';
    titleEn: string;
    titleAr: string;
    descEn: string;
    descAr: string;
    optionIds: ChocolateTypeId[];
    badgeEn?: string;
    badgeAr?: string;
  }> = [
    {
      id: 'belgian',
      titleEn: 'Belgian Chocolate',
      titleAr: 'شوكولا بلجيكية',
      descEn: 'Finest imported Belgian couverture',
      descAr: 'أفخر شوكولا بلجيكية أصلية',
      badgeEn: 'Signature',
      badgeAr: 'فاخرة',
      optionIds: ['belgian_milk', 'belgian_dark'],
    },
    {
      id: 'peyrano',
      titleEn: 'Peyrano Chocolate',
      titleAr: 'شوكولا بيرانو',
      descEn: 'Our Beirut atelier classic recipe',
      descAr: 'وصفة مصنع بيرانو الكلاسيكية',
      optionIds: ['peyrano_milk', 'peyrano_dark'],
    },
    {
      id: 'yummy',
      titleEn: 'Yummy Chocolate',
      titleAr: 'شوكولا يامي (Yummy)',
      descEn: 'Everyday smooth family favorites',
      descAr: 'تشكيلة يومية لذيذة للعائلة',
      optionIds: ['special_milk', 'special_dark', 'special_white'],
    },
  ];

  const step2HeadingText = usesChocolateTypeTier
    ? isAr
      ? 'اختر نوع الشوكولا'
      : 'Choose Chocolate Type'
    : activeBuilder.tierStepTitle
      ? tLoc(activeBuilder.tierStepTitle, lang)
      : isAr
        ? 'اختر النوع أو الجودة'
        : 'Choose Quality / Type';

  const activeTierSummaryLabel = usesChocolateTypeTier
    ? tLoc(activeChocOpt.shortName, lang)
    : activeQualityTier
      ? tLoc(activeQualityTier.name, lang)
      : tLoc(activeBuilder.shortName || activeBuilder.name, lang);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-6 space-y-4 sm:space-y-6 pb-24 md:pb-12">
      {/* ================================================================= */}
      {/* MOBILE PROGRESSIVE STEPPER HEADER (Compact & Non-Locking)          */}
      {/* ================================================================= */}
      <div className="md:hidden rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-sm overflow-hidden">
        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          {onRequestChangeType ? (
            <button
              type="button"
              onClick={onRequestChangeType}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-soft)] text-xs font-extrabold text-[var(--ink-primary)] shrink-0 cursor-pointer"
            >
              <PrevIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{isAr ? 'الأقسام' : 'All'}</span>
            </button>
          ) : (
            <span className="w-12 shrink-0" />
          )}

          <div className="min-w-0 flex-1 text-center px-1">
            <p className="text-xs font-extrabold text-[var(--ink-primary)] leading-snug">
              {tLoc(activeBuilder.shortName || activeBuilder.name, lang)}
            </p>
            <p className="text-[10px] font-bold text-[var(--accent)]">
              {isAr
                ? `الخطوة ${mobileStep} من ${totalMobileSteps} · اضغط على أي خطوة للتعديل`
                : `Step ${mobileStep} of ${totalMobileSteps} · Tap any step to edit`}
            </p>
          </div>

          {onRequestChangeType ? (
            <button
              type="button"
              onClick={onRequestChangeType}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--accent-soft)] text-[11px] font-extrabold text-[var(--ink-primary)] shrink-0 cursor-pointer"
            >
              <LayoutGrid className="w-3 h-3 text-[var(--accent)]" />
              <span>{isAr ? 'تغيير' : 'Type'}</span>
            </button>
          ) : (
            <span className="w-12 shrink-0" />
          )}
        </div>
        {/* Step Progress Track */}
        <div className="h-1 w-full bg-[var(--bg-soft)]">
          <div
            className="h-full bg-gradient-to-r from-[#C89B4F] to-[#E5C282] transition-all duration-300"
            style={{ width: `${Math.round((mobileStep / totalMobileSteps) * 100)}%` }}
          />
        </div>
      </div>

      {/* Desktop Header */}
      <div className="hidden md:flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {hasStep2
                ? isAr
                  ? 'تصميم سهل بـ 3 خطوات'
                  : 'Easy 3-Step Box Builder'
                : isAr
                  ? 'تصميم سهل بخطوتين'
                  : 'Easy 2-Step Specialty Box Builder'}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[var(--ink-primary)] tracking-tight">
            {isAr
              ? `صمّم ${tLoc(activeBuilder.name, 'ar')}`
              : `Build Your ${tLoc(activeBuilder.name, 'en')}`}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
            {tLoc(activeBuilder.description, lang)}
          </p>
        </div>

        {boxesInCartCount > 0 && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-xs font-bold text-[var(--ink-primary)] self-start sm:self-auto">
            <ShoppingBag className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              {isAr
                ? `${boxesInCartCount} علبة في السلة · تصمم العلبة #${boxesInCartCount + 1}`
                : `${boxesInCartCount} Box${boxesInCartCount > 1 ? 'es' : ''} in Cart · Building #${boxesInCartCount + 1}`}
            </span>
          </div>
        )}
      </div>

      {/* RESUME PREVIOUS UNFINISHED BOX VS. START FRESH PROMPT */}
      {!catalogOnly && pendingResumeDraft && (
        <div
          role="region"
          aria-label={isAr ? 'استكمال العلبة السابقة' : 'Resume unfinished box'}
          className="animate-card-in rounded-2xl sm:rounded-3xl bg-[var(--bg-elevated)] border-2 border-[#C89B4F] ring-1 ring-inset ring-[#C89B4F]/25 shadow-lg p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            {/* Overlapping thumbnails of previously selected flavors */}
            <div className="flex -space-x-2 rtl:space-x-reverse shrink-0 pt-0.5 sm:pt-0">
              {pendingResumeDraft.previewProducts.slice(0, 3).map((p) => (
                <div
                  key={p.id}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden border-2 border-[var(--bg-elevated)] bg-white shadow-xs ring-1 ring-[#C89B4F]/40"
                >
                  <SmartImage
                    src={p.imageUrl}
                    alt={tLoc(p.name, lang)}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAr ? 'علبة غير مكتملة محفوظة' : 'Unfinished Box Saved'}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] leading-snug">
                {pendingResumeDraft.builderId === activeBuilder.id
                  ? isAr
                    ? `لديك ${pendingResumeDraft.validFlavorIds.length} نكهات مختارة سابقاً في ${tLoc(pendingResumeDraft.builder.shortName || pendingResumeDraft.builder.name, 'ar')} (${formatWeight(Math.round(normalizeAllowedKg(pendingResumeDraft.draft.targetKg ?? 1) * 1000), 'ar')}).`
                    : `You previously picked ${pendingResumeDraft.validFlavorIds.length} flavor${pendingResumeDraft.validFlavorIds.length > 1 ? 's' : ''} in ${tLoc(pendingResumeDraft.builder.shortName || pendingResumeDraft.builder.name, 'en')} (${formatWeight(Math.round(normalizeAllowedKg(pendingResumeDraft.draft.targetKg ?? 1) * 1000), 'en')}).`
                  : isAr
                    ? `لديك ${tLoc(pendingResumeDraft.builder.shortName || pendingResumeDraft.builder.name, 'ar')} غير مكتملة (${pendingResumeDraft.validFlavorIds.length} نكهات) — هل تودّ استكمالها أم البدء بتصميم ${tLoc(activeBuilder.shortName || activeBuilder.name, 'ar')} جديدة؟`
                    : `You have an unfinished ${tLoc(pendingResumeDraft.builder.shortName || pendingResumeDraft.builder.name, 'en')} (${pendingResumeDraft.validFlavorIds.length} flavor${pendingResumeDraft.validFlavorIds.length > 1 ? 's' : ''}) — resume it or start a new ${tLoc(activeBuilder.shortName || activeBuilder.name, 'en')}?`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResumeDraft}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] text-xs sm:text-sm font-extrabold shadow-sm hover:brightness-105 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? `استكمال العلبة (${pendingResumeDraft.validFlavorIds.length})`
                  : `Resume Previous (${pendingResumeDraft.validFlavorIds.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDiscardDraftAndStartFresh}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>
                {pendingResumeDraft.builderId === activeBuilder.id
                  ? isAr
                    ? 'بدء علبة جديدة'
                    : 'Start Fresh'
                  : isAr
                    ? `بدء ${tLoc(activeBuilder.shortName || activeBuilder.name, 'ar')}`
                    : `Start ${tLoc(activeBuilder.shortName || activeBuilder.name, 'en')}`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* BOX BUILDER SWITCHER STRIP */}
      {!hideSwitcher && visibleBuilders.length > 1 && (
        <section
          aria-label={isAr ? 'اختر نوع العلبة' : 'Choose Box Builder'}
          className="space-y-2"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--ink-muted)]">
            {isAr ? 'اختر قسم العلبة التي تريد تصميمها:' : 'Choose which type of box you want to build:'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {visibleBuilders.map((builder) => {
              const isSelectedBuilder = builder.id === activeBuilder.id;
              const itemCount = builderItemCounts.get(builder.id) || 0;
              return (
                <button
                  key={builder.id}
                  type="button"
                  onClick={() => handleSwitchBuilder(builder.id)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-2xl border-2 text-start transition cursor-pointer ${
                    isSelectedBuilder
                      ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-md ring-1 ring-[#D9AA5C]/60'
                      : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl overflow-hidden bg-white shrink-0 border border-black/15">
                    <SmartImage
                      src={builder.imageUrl}
                      alt={tLoc(builder.name, lang)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-extrabold leading-tight truncate">
                      {tLoc(builder.shortName || builder.name, lang)}
                    </p>
                    <p
                      className={`text-[10px] font-semibold mt-0.5 truncate ${
                        isSelectedBuilder ? 'text-[#E5C282]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {isAr ? `${itemCount} صنف متاح` : `${itemCount} varieties`}
                    </p>
                  </div>
                  {isSelectedBuilder && (
                    <Check className="w-4 h-4 text-[#E5C282] shrink-0 stroke-[3]" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Catalogue-Only Banner */}
      {catalogOnly && (
        <div className="p-4 rounded-2xl bg-[#180E09] text-[#FAF4EC] border border-[#D9AA5C]/45 flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm">
            <BookOpen className="w-5 h-5 text-[#E5C282] shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">
                {isAr ? 'وضع الكتالوج مفعّل — الطلب عبر الإنترنت متوقف مؤقتاً' : 'Catalogue Mode Active — Online Ordering Paused'}
              </p>
              <p className="text-xs text-[#EEDEC8]/80">
                {isAr
                  ? 'يمكنك استعراض الأحجام والنكهات والتواصل معنا مباشرة عبر واتساب.'
                  : 'Browse sizes and flavors freely and message us directly on WhatsApp to order.'}
              </p>
            </div>
          </div>
          <a
            href={buildWhatsappUrl(
              data.settings.whatsappNumber,
              isAr
                ? 'مرحباً بيرانو، أود طلب علبة شوكولا.'
                : 'Hello Peyrano, I would like to order a custom chocolate box.',
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#25D366] text-[#0D2917] text-xs font-extrabold"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{isAr ? 'واتساب' : 'WhatsApp'}</span>
          </a>
        </div>
      )}

      {/* Multi-box toast */}
      {justAddedToast && (
        <div className="p-3.5 rounded-2xl bg-emerald-600 text-white text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-2 shadow-lg animate-card-in">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            {isAr
              ? 'تمت إضافة العلبة إلى السلة! يمكنك الآن اختيار علبة إضافية.'
              : 'Box added to cart! You can now build another box.'}
          </span>
          <button
            type="button"
            onClick={onBoxAdded}
            className="px-3.5 py-1.5 rounded-full bg-white text-emerald-900 text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'عرض السلة ←' : 'View Cart →'}
          </button>
        </div>
      )}

      {trimNotice && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold">
          {trimNotice}
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 1: CHOOSE BOX SIZE (Progressive Accordion on Mobile)          */}
      {/* ================================================================= */}
      <section
        ref={step1Ref}
        className="scroll-mt-20 atelier-card rounded-3xl overflow-hidden"
      >
        {/* Mobile Collapsed Summary Row (Tap to Backtrack & Edit Size Instantly) */}
        {mobileStep !== 1 && (
          <button
            type="button"
            onClick={() => goToMobileStep(1)}
            className="md:hidden w-full px-4 py-3 flex items-center justify-between gap-2 text-start bg-[var(--bg-elevated)] hover:bg-[var(--bg-soft)]/60 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] leading-none">
                  {isAr ? '1 · حجم العلبة' : '1 · Box Size'}
                </span>
                <span className="block text-xs font-extrabold text-[var(--ink-primary)] truncate mt-0.5">
                  {formatWeight(targetGrams, lang)} ·{' '}
                  {isAr ? `حتى ${maxFlavors} نكهات` : `Up to ${maxFlavors} flavors`}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[11px] font-extrabold text-[var(--ink-primary)] shrink-0">
              <span>{isAr ? 'تعديل' : 'Edit'}</span>
              <ChevronDown className="w-3 h-3 text-[var(--accent)]" />
            </span>
          </button>
        )}

        <div
          className={`${
            mobileStep === 1 ? 'block' : 'hidden md:block'
          } p-4 sm:p-6 space-y-4`}
        >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-xs font-black flex items-center justify-center shrink-0">
              1
            </span>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--ink-primary)]">
                {isAr ? 'اختر حجم العلبة' : 'Choose Box Size'}
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--ink-muted)]">
                {isAr
                  ? 'كل حجم يتيح لك اختيار عدد أكبر من النكهات المتنوعة'
                  : 'Larger boxes unlock more distinct flavor varieties'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {showPrices && perKgRateLabel && (
              <span
                className="px-3 py-1 rounded-full bg-[#180E09] text-[#E5C282] text-xs font-extrabold"
                dir="ltr"
              >
                {perKgRateLabel}
              </span>
            )}
            <span className="px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--ink-primary)] text-xs font-extrabold">
              {formatWeight(targetGrams, lang)} ·{' '}
              {isAr ? `حتى ${maxFlavors} نكهات` : `Up to ${maxFlavors} flavors`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {BOX_SIZE_CARDS.map((box) => {
            const active = targetKg === box.kg;
            return (
              <button
                key={box.kg}
                type="button"
                onClick={() => {
                  handleSelectBoxSize(box.kg);
                  if (hasStep2 && window.innerWidth < 768) {
                    goToMobileStep(2);
                  }
                }}
                className={`group relative rounded-2xl overflow-hidden text-start border-2 transition cursor-pointer flex flex-col ${
                  active
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/35 bg-[var(--bg-elevated)] shadow-md'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="relative h-20 sm:h-24 w-full overflow-hidden bg-[#1D120D]">
                  <SmartImage
                    src={box.imageUrl}
                    alt={isAr ? box.labelAr : box.labelEn}
                    loading="eager"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#160C07]/85 via-[#160C07]/20 to-transparent" />
                  <span className="absolute bottom-2 start-2.5 font-display text-lg sm:text-xl font-bold text-white drop-shadow">
                    {formatWeight(box.grams, lang)}
                  </span>
                  {active && (
                    <span className="absolute top-2 end-2 w-6 h-6 rounded-full bg-[var(--accent)] text-[#170D08] flex items-center justify-center shadow">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="p-2.5 sm:p-3 space-y-1 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-[var(--ink-primary)] leading-tight">
                      {isAr ? box.labelAr : box.labelEn}
                    </p>
                    <p className="text-[11px] font-extrabold text-[var(--accent)] mt-0.5">
                      {isAr ? `حتى ${box.maxFlavors} نكهات` : `Up to ${box.maxFlavors} flavors`}
                    </p>
                  </div>
                  {showPrices && (
                    <p className="text-[11px] text-[var(--ink-muted)] font-semibold pt-0.5" dir="ltr">
                      {!hasStep2 && activeBuilder.fixedPricePerKg
                        ? `${formatUsd(minBoxStartPrice(box.grams))} · $${activeBuilder.fixedPricePerKg}/kg`
                        : isAr
                          ? `ابتداءً من ${formatUsd(minBoxStartPrice(box.grams))}`
                          : `From ${formatUsd(minBoxStartPrice(box.grams))}`}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Mobile Wizard Step 1 Continue / Mshakkal Choice */}
        <div className="md:hidden pt-1 space-y-2">
          {hasStep2 ? (
            <button
              type="button"
              onClick={() => goToMobileStep(2)}
              className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] text-sm font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              <span>
                {isAr ? `التالي: ${step2HeadingText}` : `Next: ${step2HeadingText}`}
              </span>
              <NextIcon className="w-4 h-4 shrink-0" />
            </button>
          ) : (
            <>
              {!catalogOnly && curatedMshakkalProducts.length > 0 && (
                <button
                  type="button"
                  onClick={handleQuickAddMshakkal}
                  className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] shadow-md flex items-center justify-between gap-2.5 cursor-pointer active:scale-[0.98]"
                >
                  <div className="flex items-center gap-2.5 min-w-0 text-start">
                    <div className="flex -space-x-2 rtl:space-x-reverse shrink-0">
                      {curatedMshakkalProducts.slice(0, 3).map((p) => (
                        <span
                          key={p.id}
                          className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#170D08]/70 bg-white block"
                        >
                          <SmartImage
                            src={p.imageUrl}
                            alt={tLoc(p.name, lang)}
                            className="w-full h-full object-cover"
                          />
                        </span>
                      ))}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black leading-tight">
                        {isAr ? 'اطلب مشكّل (تشكيلة بيرانو)' : 'Order Mshakkal (House Mix)'}
                      </p>
                      <p className="text-[11px] font-bold opacity-80 leading-tight mt-0.5">
                        {isAr
                          ? `إضافة فورية للسلة · ${curatedMshakkalProducts.length} نكهات مختارة`
                          : `Instant add to cart · ${curatedMshakkalProducts.length} curated tastes`}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-[#170D08] text-[#E5C282] text-xs font-black shrink-0" dir="ltr">
                    {showPrices ? formatUsd(mshakkalTotalUsd) : isAr ? '+ أضف' : '+ Add'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => goToMobileStep(2)}
                className="w-full py-3 px-4 rounded-2xl bg-[var(--bg-elevated)] border-2 border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <span>
                  {isAr
                    ? `أو اختر النكهات بنفسي (حتى ${maxFlavors})`
                    : `Or Pick My Own Flavors (Up to ${maxFlavors})`}
                </span>
                <NextIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
              </button>
            </>
          )}
        </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* STEP 2: CHOOSE CHOCOLATE TYPE (Progressive Accordion on Mobile)    */}
      {/* ================================================================= */}
      {usesChocolateTypeTier && (
      <section
        ref={step2Ref}
        className="scroll-mt-[136px] atelier-card rounded-3xl overflow-hidden"
      >
        {/* Mobile Collapsed Summary Row */}
        {mobileStep !== 2 && (
          <button
            type="button"
            onClick={() => goToMobileStep(2)}
            className="md:hidden w-full px-4 py-3 flex items-center justify-between gap-2 text-start bg-[var(--bg-elevated)] hover:bg-[var(--bg-soft)]/60 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                  mobileStep > 2
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[var(--bg-soft)] text-[var(--ink-muted)]'
                }`}
              >
                {mobileStep > 2 ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : '2'}
              </span>
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] leading-none">
                  {isAr ? '2 · نوع الشوكولا' : '2 · Chocolate Type'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--ink-primary)] truncate mt-0.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full ring-1 ring-black/25 shrink-0"
                    style={{ backgroundColor: activeChocOpt.swatch }}
                  />
                  <span>{tLoc(activeChocOpt.name, lang)}</span>
                  {showPrices && (
                    <span className="text-[var(--accent)]" dir="ltr">
                      · {formatUsd(boxContentsPriceUsd)}
                    </span>
                  )}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[11px] font-extrabold text-[var(--ink-primary)] shrink-0">
              <span>{mobileStep > 2 ? (isAr ? 'تعديل' : 'Edit') : isAr ? 'فتح' : 'Open'}</span>
              <ChevronDown className="w-3 h-3 text-[var(--accent)]" />
            </span>
          </button>
        )}

        <div
          className={`${
            mobileStep === 2 ? 'block' : 'hidden md:block'
          } p-4 sm:p-6 space-y-4`}
        >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-xs font-black flex items-center justify-center shrink-0">
              2
            </span>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--ink-primary)]">
                {isAr ? 'اختر نوع الشوكولا للعلبة' : 'Choose Your Chocolate Type'}
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--ink-muted)]">
                {isAr
                  ? `السعر المعروض محسوب لعلبة ${formatWeight(targetGrams, lang)}`
                  : `Box prices shown below are for your ${formatWeight(targetGrams, lang)} box`}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-soft)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)]">
            <span
              className="w-3 h-3 rounded-full ring-1 ring-black/25 shrink-0"
              style={{ backgroundColor: activeChocOpt.swatch }}
            />
            <span>{tLoc(activeChocOpt.name, lang)}</span>
            {showPrices && (
              <span className="text-[var(--accent)] font-extrabold" dir="ltr">
                · {formatUsd(boxContentsPriceUsd)}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {tierGroups.map((tier) => {
            const tierOptions = tier.optionIds
              .map((id) => getChocolateTypeOption(id))
              .filter((o): o is NonNullable<typeof o> => Boolean(o));
            const tierSelected = tier.optionIds.includes(chocolateType);
            const samplePriceUsd = computeSimplifiedBoxPriceUsd(
              targetGrams,
              tier.optionIds[0],
              data.settings,
            );
            const perKgRate = chocPrices[tier.optionIds[0]];
            const distinctTierPrices = new Set(
              tier.optionIds.map((id) => computeSimplifiedBoxPriceUsd(targetGrams, id, data.settings)),
            );

            return (
              <div
                key={tier.id}
                className={`rounded-2xl p-3.5 sm:p-4 border-2 transition flex flex-col justify-between gap-3 ${
                  tierSelected
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)] shadow-md ring-1 ring-[var(--accent)]/30'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display text-base sm:text-lg font-bold text-[var(--ink-primary)]">
                        {isAr ? tier.titleAr : tier.titleEn}
                      </h3>
                      {tier.badgeEn && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08]">
                          {isAr ? tier.badgeAr : tier.badgeEn}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      {isAr ? tier.descAr : tier.descEn}
                    </p>
                  </div>

                  {showPrices && distinctTierPrices.size === 1 && (
                    <div className="text-end shrink-0">
                      <span className="block text-base sm:text-lg font-extrabold text-[var(--accent)] leading-none" dir="ltr">
                        {formatUsd(samplePriceUsd)}
                      </span>
                      <span className="block text-[10px] text-[var(--ink-muted)] mt-0.5" dir="ltr">
                        ${perKgRate}/kg
                      </span>
                    </div>
                  )}
                </div>

                <div
                  className={`grid gap-2 ${
                    tierOptions.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  {tierOptions.map((opt) => {
                    const isActive = chocolateType === opt.id;
                    const optBoxUsd = computeSimplifiedBoxPriceUsd(targetGrams, opt.id, data.settings);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChocolateType(opt.id)}
                        className={`flex flex-col items-center justify-center gap-1 px-2.5 py-2.5 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                          isActive
                            ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-sm ring-1 ring-[#D9AA5C]'
                            : 'bg-[var(--bg-soft)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                              isActive ? 'ring-2 ring-[#E5C282]' : 'ring-1 ring-black/25'
                            }`}
                            style={{ backgroundColor: opt.swatch }}
                          />
                          <span>{tLoc(opt.variantLabel, lang)}</span>
                          {isActive && <Check className="w-3.5 h-3.5 text-[#E5C282] stroke-[3]" />}
                        </div>
                        {showPrices && distinctTierPrices.size > 1 && (
                          <span
                            className={`text-[10px] font-bold ${
                              isActive ? 'text-[#E5C282]' : 'text-[var(--accent)]'
                            }`}
                            dir="ltr"
                          >
                            {formatUsd(optBoxUsd)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {/* Mobile Wizard Step 2: Mshakkal (Instant Add) vs Pick My Own Flavors */}
        <div className="md:hidden pt-1 space-y-2">
          {!catalogOnly && curatedMshakkalProducts.length > 0 && (
            <button
              type="button"
              onClick={handleQuickAddMshakkal}
              className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] shadow-md flex items-center justify-between gap-2.5 cursor-pointer active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0 text-start">
                <div className="flex -space-x-2 rtl:space-x-reverse shrink-0">
                  {curatedMshakkalProducts.slice(0, 3).map((p) => (
                    <span
                      key={p.id}
                      className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#170D08]/70 bg-white block"
                    >
                      <SmartImage
                        src={p.imageUrl}
                        alt={tLoc(p.name, lang)}
                        className="w-full h-full object-cover"
                      />
                    </span>
                  ))}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-black leading-tight">
                    {isAr ? 'اطلب مشكّل (تشكيلة بيرانو)' : 'Order Mshakkal (House Mix)'}
                  </p>
                  <p className="text-[11px] font-bold opacity-80 leading-tight mt-0.5">
                    {isAr
                      ? `إضافة فورية للسلة · ${curatedMshakkalProducts.length} نكهات مختارة`
                      : `Instant add to cart · ${curatedMshakkalProducts.length} curated tastes`}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-[#170D08] text-[#E5C282] text-xs font-black shrink-0" dir="ltr">
                {showPrices ? formatUsd(mshakkalTotalUsd) : isAr ? '+ أضف' : '+ Add'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => goToMobileStep(3)}
            className="w-full py-3 px-4 rounded-2xl bg-[var(--bg-elevated)] border-2 border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            <span>
              {isAr
                ? `أو اختر النكهات بنفسي (حتى ${maxFlavors})`
                : `Or Pick My Own Flavors (Up to ${maxFlavors})`}
            </span>
            <ChevronDown className="w-4 h-4 text-[var(--accent)] shrink-0" />
          </button>
        </div>
        </div>
      </section>
      )}

      {/* ================================================================= */}
      {/* STEP 2 (ALT): CHOOSE QUALITY / TYPE TIER (Progressive Accordion)   */}
      {/* ================================================================= */}
      {hasQualityTiers && activeQualityTier && (
      <section
        ref={step2Ref}
        className="scroll-mt-[136px] atelier-card rounded-3xl overflow-hidden"
      >
        {/* Mobile Collapsed Summary Row */}
        {mobileStep !== 2 && (
          <button
            type="button"
            onClick={() => goToMobileStep(2)}
            className="md:hidden w-full px-4 py-3 flex items-center justify-between gap-2 text-start bg-[var(--bg-elevated)] hover:bg-[var(--bg-soft)]/60 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                  mobileStep > 2
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[var(--bg-soft)] text-[var(--ink-muted)]'
                }`}
              >
                {mobileStep > 2 ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : '2'}
              </span>
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] leading-none">
                  2 · {step2HeadingText}
                </span>
                <span className="block text-xs font-extrabold text-[var(--ink-primary)] truncate mt-0.5">
                  {tLoc(activeQualityTier.name, lang)}
                  {showPrices ? ` · ${formatUsd(boxContentsPriceUsd)}` : ''}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[11px] font-extrabold text-[var(--ink-primary)] shrink-0">
              <span>{mobileStep > 2 ? (isAr ? 'تعديل' : 'Edit') : isAr ? 'فتح' : 'Open'}</span>
              <ChevronDown className="w-3 h-3 text-[var(--accent)]" />
            </span>
          </button>
        )}

        <div
          className={`${
            mobileStep === 2 ? 'block' : 'hidden md:block'
          } p-4 sm:p-6 space-y-4`}
        >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-xs font-black flex items-center justify-center shrink-0">
              2
            </span>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--ink-primary)]">
                {step2HeadingText}
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--ink-muted)]">
                {isAr
                  ? `السعر المعروض محسوب لعلبة ${formatWeight(targetGrams, lang)}`
                  : `Box prices shown below are for your ${formatWeight(targetGrams, lang)} box`}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#180E09] text-[#E5C282] text-xs font-extrabold">
            <span>{tLoc(activeQualityTier.name, lang)}</span>
            {showPrices && (
              <span dir="ltr">· {formatUsd(boxContentsPriceUsd)}</span>
            )}
          </div>
        </div>

        <div
          className={`grid grid-cols-1 gap-3 ${
            qualityTiers.length === 3 ? 'md:grid-cols-3' : 'sm:grid-cols-2'
          }`}
        >
          {qualityTiers.map((tier) => {
            const isSelectedTier = activeQualityTier.id === tier.id;
            const tierBoxUsd = Math.round((targetGrams / 1000) * tier.pricePerKg * 100) / 100;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => {
                  setQualityTierId(tier.id);
                  if (tier.allowedProductIds?.length) {
                    const allowed = new Set(tier.allowedProductIds);
                    setSelectedFlavorIds((prev) => prev.filter((id) => allowed.has(id)));
                  }
                }}
                className={`rounded-2xl p-4 border-2 text-start transition cursor-pointer flex items-center justify-between gap-3 ${
                  isSelectedTier
                    ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-md ring-1 ring-[#D9AA5C]/60'
                    : 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-display text-base sm:text-lg font-bold">
                      {tLoc(tier.name, lang)}
                    </span>
                    {tier.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08]">
                        {tLoc(tier.badge, lang)}
                      </span>
                    )}
                    {isSelectedTier && (
                      <Check className="w-4 h-4 text-[#E5C282] stroke-[3] shrink-0" />
                    )}
                  </div>
                  {tier.description && (
                    <p
                      className={`text-xs leading-snug ${
                        isSelectedTier ? 'text-[#EEDEC8]/80' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {tLoc(tier.description, lang)}
                    </p>
                  )}
                </div>

                {showPrices && (
                  <div className="text-end shrink-0">
                    <span
                      className={`block text-lg sm:text-xl font-extrabold leading-none ${
                        isSelectedTier ? 'text-[#E5C282]' : 'text-[var(--accent)]'
                      }`}
                      dir="ltr"
                    >
                      {formatUsd(tierBoxUsd)}
                    </span>
                    <span
                      className={`block text-[11px] font-semibold mt-1 ${
                        isSelectedTier ? 'text-[#EEDEC8]/75' : 'text-[var(--ink-muted)]'
                      }`}
                      dir="ltr"
                    >
                      ${tier.pricePerKg}/kg
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Mobile Wizard Step 2: Mshakkal (Instant Add) vs Pick My Own Flavors */}
        <div className="md:hidden pt-1 space-y-2">
          {!catalogOnly && curatedMshakkalProducts.length > 0 && (
            <button
              type="button"
              onClick={handleQuickAddMshakkal}
              className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] shadow-md flex items-center justify-between gap-2.5 cursor-pointer active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0 text-start">
                <div className="flex -space-x-2 rtl:space-x-reverse shrink-0">
                  {curatedMshakkalProducts.slice(0, 3).map((p) => (
                    <span
                      key={p.id}
                      className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#170D08]/70 bg-white block"
                    >
                      <SmartImage
                        src={p.imageUrl}
                        alt={tLoc(p.name, lang)}
                        className="w-full h-full object-cover"
                      />
                    </span>
                  ))}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-black leading-tight">
                    {isAr ? 'اطلب مشكّل (تشكيلة بيرانو)' : 'Order Mshakkal (House Mix)'}
                  </p>
                  <p className="text-[11px] font-bold opacity-80 leading-tight mt-0.5">
                    {isAr
                      ? `إضافة فورية للسلة · ${curatedMshakkalProducts.length} نكهات مختارة`
                      : `Instant add to cart · ${curatedMshakkalProducts.length} curated tastes`}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-[#170D08] text-[#E5C282] text-xs font-black shrink-0" dir="ltr">
                {showPrices ? formatUsd(mshakkalTotalUsd) : isAr ? '+ أضف' : '+ Add'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => goToMobileStep(3)}
            className="w-full py-3 px-4 rounded-2xl bg-[var(--bg-elevated)] border-2 border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            <span>
              {isAr
                ? `أو اختر النكهات بنفسي (حتى ${maxFlavors})`
                : `Or Pick My Own Flavors (Up to ${maxFlavors})`}
            </span>
            <ChevronDown className="w-4 h-4 text-[var(--accent)] shrink-0" />
          </button>
        </div>
        </div>
      </section>
      )}

      {/* ================================================================= */}
      {/* DESKTOP: EQUAL 50/50 CHOICE — MSHAKKAL VS CUSTOMIZE YOUR OWN BOX  */}
      {/* ================================================================= */}
      {!catalogOnly && curatedMshakkalProducts.length > 0 && (
        <section className="hidden md:grid grid-cols-2 gap-4 items-stretch">
          {/* Option A: Instant 1-Click Curated Mshakkal */}
          <div className="rounded-3xl p-5 bg-[#180E09] text-[#FAF4EC] border-2 border-[#D9AA5C]/75 shadow-lg flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex -space-x-2.5 rtl:space-x-reverse shrink-0 pt-0.5">
                {curatedMshakkalProducts.slice(0, 4).map((p) => (
                  <span
                    key={p.id}
                    className="w-11 h-11 rounded-full overflow-hidden border-2 border-[#D9AA5C] bg-white shadow block"
                  >
                    <SmartImage
                      src={p.imageUrl}
                      alt={tLoc(p.name, lang)}
                      className="w-full h-full object-cover"
                    />
                  </span>
                ))}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#E5C282] shrink-0" />
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#E5C282]">
                    {isAr ? 'الخيار الأسرع · مشكّل جاهز' : 'Fastest Choice · Curated Mshakkal'}
                  </span>
                </div>
                <h3 className="font-display text-xl font-semibold leading-tight">
                  {isAr
                    ? `اطلب علبة ${formatWeight(targetGrams, 'ar')} مشكّل (${activeTierSummaryLabel})`
                    : `Order ${formatWeight(targetGrams, 'en')} Mshakkal (${activeTierSummaryLabel})`}
                </h3>
                <p className="text-xs text-[#EEDEC8]/80 leading-relaxed">
                  {isAr
                    ? `ننسّق لك تشكيلة بيرانو المتوازنة من ${curatedMshakkalProducts.length} نكهة فاخرة — إضافة مباشرة للسلة.`
                    : `Skip picking — we pack our bestselling balanced mix of ${curatedMshakkalProducts.length} flavors straight to your cart.`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleQuickAddMshakkal}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-[#C89B4F] to-[#E5C282] hover:brightness-105 text-[#170D08] text-sm font-black shadow-md cursor-pointer transition active:scale-[0.985]"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>
                {isAr ? 'أضف مشكّل للسلة فوراً' : 'Add Mshakkal to Cart'}
                {showPrices ? ` · ${formatUsd(mshakkalTotalUsd)}` : ''}
              </span>
            </button>
          </div>

          {/* Option B: Equal-Weight Prominent Customize Every Flavor Choice */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setDesktopCustomizeOpen(true);
              window.setTimeout(() => {
                step3Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 60);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setDesktopCustomizeOpen(true);
                window.setTimeout(() => {
                  step3Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }
            }}
            className={`rounded-3xl p-5 border-2 shadow-lg flex flex-col justify-between gap-4 transition cursor-pointer ${
              desktopCustomizeOpen
                ? 'bg-[var(--bg-elevated)] border-[#C89B4F] ring-2 ring-[#C89B4F]/35'
                : 'bg-[var(--bg-elevated)] border-[#241610]/75 dark:border-[#D9AA5C]/55 hover:border-[#C89B4F]'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#180E09] text-[#E5C282] border border-[#D9AA5C]/60 flex items-center justify-center shrink-0 shadow-sm">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="inline-flex items-center gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[var(--accent)]">
                    {isAr ? 'تصميم مخصّص بالكامل' : 'Full Custom Assortment'}
                  </span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[var(--ink-primary)] leading-tight">
                  {isAr
                    ? `صمّم علبتك واختَر نكهاتك (حتى ${maxFlavors})`
                    : `Customize Your Box (Up to ${maxFlavors} Flavors)`}
                </h3>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                  {isAr
                    ? `تصفّح جميع أصناف ${tLoc(activeBuilder.shortName || activeBuilder.name, 'ar')} واختر النكهات التي تحبها قطعة بقطعة مع معاينة العلبة بالألوان.`
                    : `Browse all ${allBoxProducts.length} varieties and hand-pick your exact favorites with our live color-coded box preview.`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const nextOpen = !desktopCustomizeOpen;
                  setDesktopCustomizeOpen(nextOpen);
                  if (nextOpen) {
                    window.setTimeout(() => {
                      step3Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 60);
                  }
                }}
                className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-black shadow-md cursor-pointer transition active:scale-[0.985] ${
                  desktopCustomizeOpen
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    : 'bg-[#180E09] hover:bg-[#2C1A12] text-[#FAF4EC] border border-[#D9AA5C]/45'
                }`}
              >
                {desktopCustomizeOpen ? (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>
                      {isAr
                        ? `قائمة النكهات مفتوحة أدناه (${validSelectedIds.length}/${maxFlavors})`
                        : `Customizing Flavors Below (${validSelectedIds.length}/${maxFlavors})`}
                    </span>
                  </>
                ) : (
                  <>
                    <SlidersHorizontal className="w-4 h-4 text-[#E5C282]" />
                    <span>
                      {isAr
                        ? `اختر النكهات بنفسي (حتى ${maxFlavors})`
                        : `Customize My Flavors (Up to ${maxFlavors})`}
                    </span>
                    <ChevronDown className="w-4 h-4 text-[#E5C282]" />
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* FINAL STEP WRAPPER (Mobile Collapsed Preview -> Expands & Scrolls) */}
      {/* ================================================================= */}
      <div ref={step3Ref} className="scroll-mt-20 space-y-4">
        {mobileStep !== totalMobileSteps && (
          <button
            type="button"
            onClick={() => goToMobileStep(totalMobileSteps)}
            className="md:hidden w-full atelier-card rounded-3xl px-4 py-3 flex items-center justify-between gap-2 text-start hover:border-[var(--accent)] transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-full bg-[var(--bg-soft)] text-[var(--ink-muted)] text-xs font-black flex items-center justify-center shrink-0">
                {totalMobileSteps}
              </span>
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] leading-none">
                  {isAr ? `${totalMobileSteps} · اختيار النكهات` : `${totalMobileSteps} · Pick Flavors`}
                </span>
                <span className="block text-xs font-extrabold text-[var(--ink-primary)] truncate mt-0.5">
                  {validSelectedIds.length > 0
                    ? isAr
                      ? `${validSelectedIds.length} / ${maxFlavors} نكهة مختارة`
                      : `${validSelectedIds.length} / ${maxFlavors} flavors picked`
                    : isAr
                      ? `اختر حتى ${maxFlavors} نكهة بنفسك`
                      : `Hand-pick up to ${maxFlavors} flavors`}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[11px] font-extrabold text-[var(--ink-primary)] shrink-0">
              <span>{isAr ? 'فتح' : 'Open'}</span>
              <ChevronDown className="w-3 h-3 text-[var(--accent)]" />
            </span>
          </button>
        )}

      {/* ================================================================= */}
      {/* STICKY VISUAL BOX COMPOSITION BAR (100% FILLED & COLOR-CODED)     */}
      {/* ================================================================= */}
      <div
        ref={previewContainerRef}
        onMouseLeave={scheduleHoverClose}
        className={`${
          mobileStep === totalMobileSteps ? 'block' : 'hidden'
        } ${
          desktopCustomizeOpen || catalogOnly ? 'md:block' : 'md:hidden'
        } animate-card-in sticky top-[56px] sm:top-[64px] z-30 rounded-2xl bg-[var(--bg-elevated)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-lg px-3.5 sm:px-5 py-2.5 sm:py-3 space-y-2`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Flavor Count + Box Config + Preview Toggle */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (selectedProducts.length === 0) return;
                if (previewVisible) {
                  setPreviewPinned(false);
                  setPreviewHovering(false);
                } else {
                  setPreviewPinned(true);
                }
              }}
              className="inline-flex items-center gap-2 text-start cursor-pointer"
            >
              <span className="text-sm sm:text-base font-extrabold text-[var(--ink-primary)] whitespace-nowrap">
                {validSelectedIds.length}{' '}
                <span className="text-[var(--ink-muted)] font-semibold">/ {maxFlavors}</span>{' '}
                <span className="text-xs sm:text-sm font-bold text-[var(--accent)]">
                  {isAr ? 'نكهات' : 'Flavors'}
                </span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-soft)] text-[11px] font-bold text-[var(--ink-primary)]">
                {usesChocolateTypeTier && (
                  <span
                    className="w-2.5 h-2.5 rounded-full ring-1 ring-black/20"
                    style={{ backgroundColor: activeChocOpt.swatch }}
                  />
                )}
                {formatWeight(targetGrams, lang)} ·{' '}
                {usesChocolateTypeTier
                  ? tLoc(activeChocOpt.shortName, lang)
                  : activeQualityTier
                    ? tLoc(activeQualityTier.name, lang)
                    : tLoc(activeBuilder.shortName || activeBuilder.name, lang)}
              </span>
              {selectedProducts.length > 0 && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold transition ${
                    previewVisible
                      ? 'bg-[#180E09] text-[#FAF4EC] shadow-xs'
                      : 'bg-[var(--accent-soft)] text-[var(--ink-primary)]'
                  }`}
                >
                  {previewVisible ? (
                    <X className="w-3 h-3 text-[#E5C282]" />
                  ) : (
                    <Eye className="w-3 h-3 text-[var(--accent)]" />
                  )}
                  <span>
                    {previewVisible
                      ? isAr
                        ? 'إغلاق'
                        : 'Close'
                      : isAr
                        ? 'معاينة العلبة'
                        : 'Box Preview'}
                  </span>
                  {previewVisible ? (
                    <ChevronUp className="w-3 h-3 text-[#E5C282]" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </span>
              )}
            </button>
          </div>

          {/* Right: Price + Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {showPrices && (
              <div className="text-end me-1">
                <span className="block text-[9px] uppercase tracking-wider text-[var(--ink-muted)] leading-none">
                  {isAr ? 'سعر العلبة' : 'Box Price'}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-[var(--ink-primary)]" dir="ltr">
                  {formatUsd(totalBoxUsd)}
                </span>
              </div>
            )}

            {!catalogOnly && (
              <>
                <button
                  type="button"
                  onClick={handleApplyChefsMix}
                  title={isAr ? 'اختيار تشكيلة الشيف تلقائياً' : "Auto-pick Chef's Favorite Mix"}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)] cursor-pointer transition"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{isAr ? 'تشكيلة الشيف' : "Chef's Mix"}</span>
                </button>

                <button
                  type="button"
                  disabled={!canCheckout}
                  onClick={() => setPackagingSheetMode('checkout')}
                  className={`inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition ${
                    canCheckout
                      ? 'bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] shadow-md hover:brightness-105 cursor-pointer active:scale-[0.98]'
                      : 'bg-[var(--bg-soft)] text-[var(--ink-muted)] opacity-60 cursor-not-allowed'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{isAr ? 'إضافة العلبة' : 'Add Box'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 100%-FILLED COLOR-CODED SPLIT VISUALIZATION BAR */}
        <div className="relative space-y-1">
          {selectedProducts.length === 0 ? (
            <div className="h-6 sm:h-7 w-full rounded-full border border-dashed border-[var(--accent)]/55 bg-[var(--bg-soft)]/70 flex items-center justify-center px-3">
              <span className="text-[10px] sm:text-[11px] font-bold text-[var(--ink-muted)] truncate">
                {isAr
                  ? `اختر من 1 إلى ${maxFlavors} نكهة لترى تقسيمة علبة ${formatWeight(targetGrams, 'ar')} بالألوان`
                  : `Select 1 to ${maxFlavors} flavors below to visualize your ${formatWeight(targetGrams, 'en')} box split`}
              </span>
            </div>
          ) : (
            <>
              <div
                onMouseEnter={() => openHoverPreview()}
                className="h-6 sm:h-7 w-full rounded-full overflow-hidden flex bg-[#180E09] ring-1 ring-black/20 shadow-inner cursor-pointer"
                role="group"
                aria-label={
                  isAr
                    ? `تقسيمة العلبة الكاملة بين ${selectedProducts.length} نكهات`
                    : `Full box split evenly across ${selectedProducts.length} flavors`
                }
              >
                {selectedProducts.map((prod, idx) => {
                  const color = getFlavorColor(idx);
                  const isFocused = previewVisible && focusedProduct?.id === prod.id;
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      onMouseEnter={() => openHoverPreview(prod.id)}
                      onFocus={() => openHoverPreview(prod.id)}
                      onClick={() => {
                        setActiveFlavorId(prod.id);
                        setPreviewPinned(true);
                      }}
                      title={`#${idx + 1} ${tLoc(prod.name, lang)} (~${sharePct}%)`}
                      style={{
                        width: `${100 / selectedProducts.length}%`,
                        backgroundColor: color,
                      }}
                      className={`relative h-full flex items-center justify-center transition-all duration-300 border-e border-white/60 last:border-e-0 cursor-pointer select-none ${
                        isFocused ? 'brightness-115 ring-2 ring-inset ring-white/90 z-10' : 'hover:brightness-110'
                      }`}
                    >
                      {selectedProducts.length <= 12 && (
                        <span className="text-[10px] sm:text-[11px] font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] leading-none px-0.5 truncate">
                          {selectedProducts.length <= 4
                            ? `#${idx + 1} ${tLoc(prod.name, lang).split(' ').slice(0, 2).join(' ')}`
                            : `#${idx + 1}`}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-[var(--ink-muted)] px-0.5">
                <span className="font-semibold">
                  {isAr
                    ? `العلبة ممتلئة 100% (${formatWeight(targetGrams, 'ar')}) · ~${sharePct}% (~${approxGramsPerFlavor}غ) لكل نكهة`
                    : `100% full ${formatWeight(targetGrams, 'en')} box · ~${sharePct}% (~${approxGramsPerFlavor}g) per flavor`}
                </span>
                <span className="font-bold text-[var(--accent)] hidden sm:inline">
                  {isAr ? 'مرّر على أي لون لمعاينة الصور' : 'Hover any color to preview photos'}
                </span>
                <span className="font-bold text-[var(--accent)] sm:hidden">
                  {isAr ? 'اضغط للمعاينة' : 'Tap to preview'}
                </span>
              </div>
            </>
          )}

          {/* INTERACTIVE HOVER / TAP BOX VISUALIZER POPOVER WITH PHOTOS & COLOR LEGEND */}
          {previewVisible && focusedProduct && (
            <div
              onMouseEnter={() => openHoverPreview()}
              className="mt-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent)]/45 shadow-2xl p-3.5 sm:p-4 space-y-3 animate-card-in"
            >
              {/* Popover Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2 min-w-0">
                  <Package className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span className="text-xs font-extrabold text-[var(--ink-primary)] truncate">
                    {isAr
                      ? `معاينة محتوى علبة ${formatWeight(targetGrams, 'ar')} (${usesChocolateTypeTier ? tLoc(activeChocOpt.shortName, 'ar') : activeQualityTier ? tLoc(activeQualityTier.name, 'ar') : tLoc(activeBuilder.shortName || activeBuilder.name, 'ar')})`
                      : `Inside Your ${formatWeight(targetGrams, 'en')} Box (${usesChocolateTypeTier ? tLoc(activeChocOpt.shortName, 'en') : activeQualityTier ? tLoc(activeQualityTier.name, 'en') : tLoc(activeBuilder.shortName || activeBuilder.name, 'en')})`}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlavorIds([]);
                      setPreviewPinned(false);
                      setPreviewHovering(false);
                      setActiveFlavorId(null);
                      removeSimplifiedDraft(activeBuilder.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-[11px] text-rose-600 font-bold transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isAr ? 'مسح الكل' : 'Clear All'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewPinned(false);
                      setPreviewHovering(false);
                    }}
                    aria-label={isAr ? 'إغلاق المعاينة' : 'Close preview'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#180E09] hover:bg-[#2C1A11] text-[#FAF4EC] text-xs font-extrabold shadow-xs active:scale-95 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 text-[#E5C282]" />
                    <span>{isAr ? 'إغلاق' : 'Close'}</span>
                  </button>
                </div>
              </div>

              {/* Focused Flavor Spotlight (Big Photo + Color Code + Share) */}
              <div
                className="flex items-center gap-3 p-2.5 rounded-2xl bg-[var(--bg-elevated)] border-2 transition-colors"
                style={{ borderColor: focusedColor }}
              >
                <div
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white shrink-0 shadow-sm ring-2"
                  style={{ ['--tw-ring-color' as string]: focusedColor }}
                >
                  <SmartImage
                    src={focusedProduct.imageUrl}
                    alt={tLoc(focusedProduct.name, lang)}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-black text-white shadow-2xs"
                      style={{ backgroundColor: focusedColor }}
                    >
                      #{Math.max(1, focusedFlavorIdx + 1)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[var(--bg-soft)] text-[var(--ink-primary)]">
                      ~{sharePct}% · ~{formatWeight(approxGramsPerFlavor, lang)}
                    </span>
                    {usesChocolateTypeTier ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#180E09] text-[#E5C282]">
                        <span
                          className="w-2 h-2 rounded-full ring-1 ring-[#E5C282]"
                          style={{ backgroundColor: activeChocOpt.swatch }}
                        />
                        {tLoc(activeChocOpt.shortName, lang)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#180E09] text-[#E5C282]">
                        {activeQualityTier
                          ? tLoc(activeQualityTier.name, lang)
                          : tLoc(activeBuilder.shortName || activeBuilder.name, lang)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] leading-snug truncate">
                    {tLoc(focusedProduct.name, lang)}
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] line-clamp-1">
                    {tLoc(focusedProduct.description, lang)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFlavor(focusedProduct.id)}
                  title={isAr ? 'إزالة من العلبة' : 'Remove from box'}
                  className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white transition shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Complete Visual Box Photo Mosaic & Color Key */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-48 overflow-y-auto pe-0.5">
                {selectedProducts.map((p, i) => {
                  const segColor = getFlavorColor(i);
                  const isActive = focusedProduct.id === p.id;
                  return (
                    <div
                      key={p.id}
                      onMouseEnter={() => setActiveFlavorId(p.id)}
                      onClick={() => setActiveFlavorId(p.id)}
                      className={`group flex items-center gap-2 p-1.5 rounded-xl border transition cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-elevated)] shadow-xs'
                          : 'bg-[var(--bg-soft)]/55 border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]'
                      }`}
                      style={isActive ? { borderColor: segColor } : undefined}
                    >
                      <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-white shrink-0 border border-black/10">
                        <SmartImage
                          src={p.imageUrl}
                          alt={tLoc(p.name, lang)}
                          className="w-full h-full object-cover"
                        />
                        <span
                          className="absolute bottom-0.5 start-0.5 px-1 py-0.2 rounded text-[9px] font-black text-white leading-tight shadow"
                          style={{ backgroundColor: segColor }}
                        >
                          #{i + 1}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-bold text-[var(--ink-primary)] truncate leading-tight">
                          {tLoc(p.name, lang)}
                        </p>
                        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--ink-muted)] font-semibold">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: segColor }}
                          />
                          ~{sharePct}%
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleFlavor(p.id);
                        }}
                        aria-label="Remove flavor"
                        className="p-1 rounded-full text-[var(--ink-muted)] hover:bg-rose-500/15 hover:text-rose-600 shrink-0 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Touch-Friendly Bottom Close Bar (Mobile & Tablet) */}
              <div className="pt-1 border-t border-[var(--border-subtle)] lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewPinned(false);
                    setPreviewHovering(false);
                  }}
                  className="w-full py-2 rounded-xl bg-[#180E09] hover:bg-[#2C1A11] text-[#FAF4EC] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.99] transition cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4 text-[#E5C282]" />
                  <span>{isAr ? 'إغلاق المعاينة' : 'Close Preview'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* STEP 3: PICK YOUR FLAVORS (Tap to Select / Deselect)               */}
      {/* ================================================================= */}
      <section
        className={`${
          mobileStep === totalMobileSteps ? 'block' : 'hidden'
        } ${
          desktopCustomizeOpen || catalogOnly ? 'md:block' : 'md:hidden'
        } animate-card-in space-y-3.5`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-xs font-black flex items-center justify-center shrink-0">
              {hasStep2 ? 3 : 2}
            </span>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--ink-primary)]">
                {isAr
                  ? `اختر نكهاتك المفضلة (حتى ${maxFlavors})`
                  : `Pick Your Flavors (Up to ${maxFlavors})`}
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--ink-muted)]">
                {isAr
                  ? 'اضغط على أي صنف لإضافته أو إزالته — بدون حساب غرامات أو قطع'
                  : 'Tap any item to include it in your box — no counting grams or pieces'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {!catalogOnly && (
              <button
                type="button"
                onClick={handleApplyChefsMix}
                className="sm:hidden inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[var(--accent-soft)] text-[var(--ink-primary)] text-xs font-bold shrink-0 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>{isAr ? 'تشكيلة الشيف' : "Chef's Mix"}</span>
              </button>
            )}
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'ابحث عن نكهة (كنافة، فستق، لوتس...)' : 'Search flavors (kunafa, lotus, pistachio...)'}
                className="w-full ps-9 pe-3.5 py-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>
        </div>

        {/* Horizontal Collection Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => handleSelectSub('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
              selectedSub === 'all'
                ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] border-[var(--ink-primary)]'
                : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
            }`}
          >
            {isAr ? `الكل (${allBoxProducts.length})` : `All Flavors (${allBoxProducts.length})`}
          </button>
          {boxSubcategories.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => handleSelectSub(sub.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                selectedSub === sub.id
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] border-[var(--ink-primary)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
              }`}
            >
              {tLoc(sub.name, lang)}
            </button>
          ))}
        </div>

        {/* Limit Reached Hint */}
        {isAtLimit && !catalogOnly && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
            <span>
              {isAr
                ? `اكتملت اختياراتك (${maxFlavors} / ${maxFlavors}) لعلبة ${formatWeight(targetGrams, lang)}! يمكنك إضافة العلبة للسلة أو اختيار حجم أكبر.`
                : `You've picked all ${maxFlavors} flavors for your ${formatWeight(targetGrams, lang)} box! Ready to add to cart or upgrade box size.`}
            </span>
            <button
              type="button"
              onClick={() => setPackagingSheetMode('checkout')}
              className="px-3.5 py-1.5 rounded-full bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'متابعة للتغليف ←' : 'Continue to Packaging →'}
            </button>
          </div>
        )}

        {/* Flavor Cards Grid */}
        {filteredProducts.length === 0 ? (
          <div className="atelier-card rounded-2xl p-10 text-center text-sm text-[var(--ink-muted)]">
            {isAr ? 'لا توجد نكهات مطابقة لبحثك.' : 'No flavors matched your search.'}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {displayedProducts.map((prod, idx) => {
                const isOutOfStock = !prod.inStock || prod.status === 'out_of_stock';
                const isSelected = selectedSet.has(prod.id);
                const pickIndex = isSelected ? validSelectedIds.indexOf(prod.id) : -1;
                const pickOrder = pickIndex + 1;
                const pickColor = pickIndex >= 0 ? getFlavorColor(pickIndex) : undefined;
                const disabledByLimit = !isSelected && isAtLimit;

                return (
                  <div
                    key={`${selectedSub}-${prod.id}`}
                    style={{
                      animationDelay: `${(idx % FLAVOR_BATCH_SIZE) * 28}ms`,
                      ...(isSelected && pickColor ? { borderColor: pickColor } : {}),
                    }}
                    onClick={() => {
                      if (!catalogOnly && !isOutOfStock && !disabledByLimit) {
                        handleToggleFlavor(prod.id);
                      }
                    }}
                    className={`atelier-card animate-card-in rounded-2xl overflow-hidden flex flex-col transition ${
                      isOutOfStock
                        ? 'opacity-65'
                        : isSelected
                          ? 'border-2 shadow-md cursor-pointer'
                          : disabledByLimit
                            ? 'opacity-65 cursor-not-allowed'
                            : catalogOnly
                              ? ''
                              : 'hover:border-[var(--accent)] cursor-pointer active:scale-[0.985]'
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-white overflow-hidden">
                      <SmartImage
                        src={prod.imageUrl}
                        alt={tLoc(prod.name, lang)}
                        className={`w-full h-full object-cover ${isOutOfStock ? 'grayscale-[45%]' : ''}`}
                      />
                      {isOutOfStock ? (
                        <span className="absolute top-2 end-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white shadow">
                          {isAr ? 'نفد' : 'Out of Stock'}
                        </span>
                      ) : isSelected && pickColor ? (
                        <span
                          style={{ backgroundColor: pickColor }}
                          className="absolute top-2 end-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black text-white shadow-md ring-1 ring-white/70"
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                          <span>#{pickOrder}</span>
                        </span>
                      ) : null}
                      {prod.skuCode && (
                        <span className="absolute bottom-2 start-2 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-black/60 text-white/95 backdrop-blur-xs">
                          {prod.skuCode}
                        </span>
                      )}
                      {!usesChocolateTypeTier && !hasQualityTiers && showPrices && !activeBuilder.fixedPricePerKg && Boolean(prod.pricePerKg) && (
                        <span
                          className="absolute bottom-2 end-2 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#180E09]/85 text-[#E5C282] backdrop-blur-xs"
                          dir="ltr"
                        >
                          {formatUsd(prod.pricePerKg ?? 0)}/kg
                        </span>
                      )}
                    </div>

                    <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2">
                      <div className="space-y-0.5">
                        <h3 className="font-semibold text-xs sm:text-sm text-[var(--ink-primary)] leading-snug line-clamp-2">
                          {tLoc(prod.name, lang)}
                        </h3>
                        <p className="text-[11px] text-[var(--ink-muted)] line-clamp-2 leading-relaxed hidden sm:block">
                          {tLoc(prod.description, lang)}
                        </p>
                      </div>

                      {!catalogOnly && !isOutOfStock && (
                        <button
                          type="button"
                          disabled={disabledByLimit}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!disabledByLimit) handleToggleFlavor(prod.id);
                          }}
                          className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                            isSelected
                              ? 'bg-[#180E09] text-[#E5C282] border border-[#D9AA5C]/60 cursor-pointer'
                              : disabledByLimit
                                ? 'bg-[var(--bg-soft)] text-[var(--ink-muted)] cursor-not-allowed'
                                : 'bg-[var(--bg-soft)] hover:bg-[var(--accent)] text-[var(--ink-primary)] hover:text-[#170D08] cursor-pointer'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              {pickColor && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full ring-1 ring-white/80 shrink-0"
                                  style={{ backgroundColor: pickColor }}
                                />
                              )}
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                              <span>{isAr ? 'تم الاختيار' : 'Selected'}</span>
                            </>
                          ) : disabledByLimit ? (
                            <span>{isAr ? `الحد الأقصى (${maxFlavors})` : `Limit (${maxFlavors})`}</span>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              <span>{isAr ? 'اختر النكهة' : 'Select Flavor'}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {loadingBatch &&
                Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={`sk-${i}`} />)}
            </div>

            {hasMore && (
              <div ref={sentinelRef} className="pt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => Math.min(prev + FLAVOR_BATCH_SIZE, filteredProducts.length))
                  }
                  className="px-6 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {isAr
                    ? `عرض المزيد (${filteredProducts.length - visibleCount} متبقي)`
                    : `Load More (${filteredProducts.length - visibleCount} remaining)`}
                </button>
              </div>
            )}
          </>
        )}
      </section>
      </div>

      {/* Bottom Helpful Shortcut to Ready Plates & Bars */}
      <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
        {catalogOnly ? (
          <Link
            to="/catalog"
            className="text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--accent)] underline"
          >
            {isAr ? 'تصفح الكتالوج الكامل ←' : 'Browse Full Catalog →'}
          </Link>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onBuilderChange?.('plates');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--accent)] underline cursor-pointer"
            >
              {isAr ? 'تصفح واطلب صواني الضيافة ←' : 'Shop Ready Gift Plates →'}
            </button>
            <span className="text-[var(--border-subtle)]">·</span>
            <button
              type="button"
              onClick={() => {
                onBuilderChange?.('bars');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--accent)] underline cursor-pointer"
            >
              {isAr ? 'تصفح واطلب ألواح الشوكولا ←' : 'Shop Artisan Chocolate Bars →'}
            </button>
          </>
        )}
      </div>

      {/* ================================================================= */}
      {/* STEP 4: PACKAGING & GIFT SHEET MODAL                               */}
      {/* ================================================================= */}
      {packagingSheetMode && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPackagingSheetMode(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden animate-card-in"
          >
            {/* Header */}
            <div className="px-5 py-4 bg-[#180E09] text-[#FAF4EC] flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E5C282]">
                  {isAr ? 'الخطوة الأخيرة · التغليف والإهداء' : 'Final Step · Box & Gift Note'}
                </p>
                <h3 className="font-display text-lg sm:text-xl font-semibold">
                  {formatWeight(targetGrams, lang)} ·{' '}
                  {usesChocolateTypeTier
                    ? tLoc(activeChocOpt.name, lang)
                    : activeQualityTier
                      ? `${tLoc(activeBuilder.shortName || activeBuilder.name, lang)} · ${tLoc(activeQualityTier.name, lang)}`
                      : tLoc(activeBuilder.name, lang)}
                </h3>
                <p className="text-xs text-[#EEDEC8]/80">
                  {isAr
                    ? `${validSelectedIds.length} نكهة مختارة بتشكيلة متوازنة`
                    : `${validSelectedIds.length} flavors selected · balanced assortment`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPackagingSheetMode(null)}
                aria-label="Close"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Packaging Options */}
              <div className="space-y-2.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{isAr ? 'اختر علبة التقديم' : 'Presentation Packaging'}</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {data.packagingOptions.map((pkg) => {
                    const selected = pkg.id === packagingId;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setPackagingId(pkg.id)}
                        className={`flex items-center gap-3 p-2.5 rounded-2xl border-2 text-start transition cursor-pointer ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]/50'
                        }`}
                      >
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-white shrink-0 border border-black/10">
                          <SmartImage
                            src={pkg.imageUrl}
                            alt={tLoc(pkg.name, lang)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[var(--ink-primary)] truncate">
                            {tLoc(pkg.name, lang)}
                          </p>
                          <p className="text-[11px] font-extrabold text-[var(--accent)]" dir="ltr">
                            {pkg.surchargeUsd > 0
                              ? showPrices
                                ? `+${formatUsd(pkg.surchargeUsd)}`
                                : isAr
                                  ? 'إضافي'
                                  : 'Upgrade'
                              : isAr
                                ? 'مجاني'
                                : 'Complimentary'}
                          </p>
                        </div>
                        {selected && <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Gift Option */}
              <div className="rounded-2xl p-3.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--ink-primary)]">
                    <Gift className="w-4 h-4 text-[var(--accent)]" />
                    <span>
                      {isAr
                        ? 'هذه العلبة هدية (بطاقة مجانية بدون فاتورة أسعار)'
                        : 'This is a gift (complimentary card, no price receipt)'}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isGift}
                    onChange={(e) => setIsGift(e.target.checked)}
                    className="w-4 h-4 accent-[#C89B4F]"
                  />
                </label>

                {isGift && (
                  <textarea
                    rows={2}
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                    placeholder={
                      isAr
                        ? 'اكتب رسالتك على بطاقة الهدية...'
                        : 'Write your gift card message...'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs sm:text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-4 bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] space-y-2.5">
              {showPrices && (
                <div className="flex items-center justify-between text-sm font-extrabold">
                  <span className="text-[var(--ink-muted)]">
                    {isAr ? 'إجمالي العلبة' : 'Box Total'}
                  </span>
                  <span className="text-lg text-[var(--ink-primary)]" dir="ltr">
                    {formatUsd(totalBoxUsd)}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmBox('another')}
                  className="py-3 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-xs sm:text-sm font-bold text-[var(--ink-primary)] cursor-pointer transition"
                >
                  {isAr ? '+ أضف واملأ علبة أخرى' : '+ Add & Build Another Box'}
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmBox('checkout')}
                  className="py-3 px-4 rounded-xl bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] text-xs sm:text-sm font-extrabold shadow-md hover:brightness-105 cursor-pointer transition"
                >
                  {isAr ? 'أضف إلى السلة ←' : 'Add to Cart →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
