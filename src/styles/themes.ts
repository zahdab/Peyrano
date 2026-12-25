import type { FestiveThemeId, LocalizedText } from '../types';

export interface FestiveThemeConfig {
  id: FestiveThemeId;
  name: LocalizedText;
  ribbonText: LocalizedText;
  swatch: string;
  vars: {
    '--bg-surface': string;
    '--bg-elevated': string;
    '--bg-soft': string;
    '--ink-primary': string;
    '--ink-secondary': string;
    '--ink-muted': string;
    '--accent': string;
    '--accent-hover': string;
    '--accent-soft': string;
    '--banner-bg': string;
    '--banner-ink': string;
    '--border-subtle': string;
  };
}

export const FESTIVE_THEMES: Record<FestiveThemeId, FestiveThemeConfig> = {
  classic: {
    id: 'classic',
    name: { en: 'Classic Atelier (Off)', ar: 'الكلاسيكي الأصلي' },
    ribbonText: { en: '', ar: '' },
    swatch: '#967D59',
    vars: {
      '--bg-surface': '#FAF6F0',
      '--bg-elevated': '#FFFFFF',
      '--bg-soft': '#F2EAE0',
      '--ink-primary': '#241610',
      '--ink-secondary': '#4A3225',
      '--ink-muted': '#7B675A',
      '--accent': '#967D59',
      '--accent-hover': '#7F6847',
      '--accent-soft': '#EFE6D8',
      '--banner-bg': '#241610',
      '--banner-ink': '#FAF6F0',
      '--border-subtle': 'rgba(43, 28, 20, 0.10)',
    },
  },
  christmas: {
    id: 'christmas',
    name: { en: 'Christmas', ar: 'عيد الميلاد المجيد' },
    ribbonText: {
      en: 'Christmas Atelier Collection — Curated Festive Gift Boxes & Holiday Trays',
      ar: 'تشكيلة عيد الميلاد الفاخرة — علب هدايا وصواني أعياد مميزة',
    },
    swatch: '#1E4635',
    vars: {
      '--bg-surface': '#FBF8F3',
      '--bg-elevated': '#FFFFFF',
      '--bg-soft': '#F1ECE2',
      '--ink-primary': '#1E251F',
      '--ink-secondary': '#2B3E33',
      '--ink-muted': '#636D65',
      '--accent': '#8E292E',
      '--accent-hover': '#731F23',
      '--accent-soft': '#F6E6E6',
      '--banner-bg': '#193B2D',
      '--banner-ink': '#F8EFE0',
      '--border-subtle': 'rgba(25, 59, 45, 0.12)',
    },
  },
  ramadan: {
    id: 'ramadan',
    name: { en: 'Ramadan', ar: 'رمضان كريم' },
    ribbonText: {
      en: 'Ramadan Kareem — Stuffed Artisan Dates, Malban & Evening Hospitality Boxes',
      ar: 'رمضان كريم — تمور فاخرة محشوة وملبن وعلب ضيافة رمضانية',
    },
    swatch: '#1F2C4C',
    vars: {
      '--bg-surface': '#FAF7F0',
      '--bg-elevated': '#FFFFFF',
      '--bg-soft': '#EFEAE0',
      '--ink-primary': '#1B2234',
      '--ink-secondary': '#343D56',
      '--ink-muted': '#6B6E7A',
      '--accent': '#B3893E',
      '--accent-hover': '#96702D',
      '--accent-soft': '#F5ECD8',
      '--banner-bg': '#17233E',
      '--banner-ink': '#F5DFAF',
      '--border-subtle': 'rgba(23, 35, 62, 0.11)',
    },
  },
  easter: {
    id: 'easter',
    name: { en: 'Easter', ar: 'عيد الفصح المجيد' },
    ribbonText: {
      en: 'Happy Easter — Handcrafted Pralines, Spring Assortments & Gift Boxes',
      ar: 'فصح مجيد — شوكولا فاخرة وتشكيلات ربيعية وهدايا العيد',
    },
    swatch: '#5E8068',
    vars: {
      '--bg-surface': '#FBF9F4',
      '--bg-elevated': '#FFFFFF',
      '--bg-soft': '#F0EFE7',
      '--ink-primary': '#26241E',
      '--ink-secondary': '#4B483D',
      '--ink-muted': '#787467',
      '--accent': '#5D8066',
      '--accent-hover': '#4A6952',
      '--accent-soft': '#E7F0E9',
      '--banner-bg': '#3E5B48',
      '--banner-ink': '#FAF7EE',
      '--border-subtle': 'rgba(62, 91, 72, 0.12)',
    },
  },
  eid_fitr: {
    id: 'eid_fitr',
    name: { en: 'Eid Al-Fitr', ar: 'عيد الفطر المبارك' },
    ribbonText: {
      en: 'Eid Mubarak — Celebrate with Luxury Belgian, Malban & Marzipan Gift Trays',
      ar: 'عيد فطر مبارك — احتفلوا بأفخر الشوكولا البلجيكية والملبن والمرصبان',
    },
    swatch: '#1B5E4B',
    vars: {
      '--bg-surface': '#FAF8F2',
      '--bg-elevated': '#FFFFFF',
      '--bg-soft': '#EEECE3',
      '--ink-primary': '#1A2B25',
      '--ink-secondary': '#2E473E',
      '--ink-muted': '#64756E',
      '--accent': '#A6833F',
      '--accent-hover': '#8C6C30',
      '--accent-soft': '#F3EBDC',
      '--banner-bg': '#15473A',
      '--banner-ink': '#F7E7C4',
      '--border-subtle': 'rgba(21, 71, 58, 0.12)',
    },
  },
  eid_adha: {
    id: 'eid_adha',
    name: { en: 'Eid Al-Adha', ar: 'عيد الأضحى المبارك' },
    ribbonText: {
      en: 'Eid Al-Adha Mubarak — Grand Family Boxes & Hospitality Plates from Beirut',
      ar: 'أضحى مبارك — علب عائلية فاخرة وصواني ضيافة مميزة من بيروت',
    },
    swatch: '#8B5A2B',
    vars: {
      '--bg-surface': '#FBF7F0',
      '--bg-elevated': '#FFFFFF',
      '--bg-soft': '#F1E8DC',
      '--ink-primary': '#281B12',
      '--ink-secondary': '#4D3626',
      '--ink-muted': '#7D6859',
      '--accent': '#9E6A32',
      '--accent-hover': '#825524',
      '--accent-soft': '#F4E7D7',
      '--banner-bg': '#3E2718',
      '--banner-ink': '#F5DFC0',
      '--border-subtle': 'rgba(62, 39, 24, 0.12)',
    },
  },
  valentine: {
    id: 'valentine',
    name: { en: "Valentine's Day", ar: 'عيد الحب' },
    ribbonText: {
      en: "Valentine's Atelier — Romantic Velvet Gift Boxes & Handcrafted Pralines",
      ar: 'تشكيلة عيد الحب — علب هدايا مخملية فاخرة وتشكيلات مختارة بحب',
    },
    swatch: '#8E2842',
    vars: {
      '--bg-surface': '#FDF8F7',
      '--bg-elevated': '#FFFFFF',
      '--bg-soft': '#F6EAE8',
      '--ink-primary': '#2C141A',
      '--ink-secondary': '#572834',
      '--ink-muted': '#855E67',
      '--accent': '#9B2D49',
      '--accent-hover': '#7F223A',
      '--accent-soft': '#F7E1E6',
      '--banner-bg': '#681A2E',
      '--banner-ink': '#FDECEF',
      '--border-subtle': 'rgba(104, 26, 46, 0.12)',
    },
  },
  mothers_day: {
    id: 'mothers_day',
    name: { en: "Mother's Day", ar: 'عيد الأم' },
    ribbonText: {
      en: "Mother's Day Tribute — Rose Marzipan, Chocolate Ashta & Bespoke Gift Cards",
      ar: 'عيد أم سعيد — مرصبان بالورد وشوكولا بالقشطة مع بطاقة إهداء خاصة',
    },
    swatch: '#B06A78',
    vars: {
      '--bg-surface': '#FCF8F6',
      '--bg-elevated': '#FFFFFF',
      '--bg-soft': '#F5EAE6',
      '--ink-primary': '#2B1B1F',
      '--ink-secondary': '#593A42',
      '--ink-muted': '#856B71',
      '--accent': '#A65D6D',
      '--accent-hover': '#8B4A59',
      '--accent-soft': '#F6E4E8',
      '--banner-bg': '#6F3B47',
      '--banner-ink': '#FDF2F4',
      '--border-subtle': 'rgba(111, 59, 71, 0.12)',
    },
  },
};
