// Arabic + Arabizi search normalization for Lebanese chocolate shoppers

const ARABIZI_ALIASES: Array<[string, string[]]> = [
  ['malban', ['ملبن', 'malban', 'malban', 'raha', 'راحة']],
  ['mlabbas', ['ملبس', 'ملبّس', 'mlabbas', 'dragee', 'dragees', 'معمودية', 'زفاف']],
  ['kunafa', ['كنافة', 'كنافه', 'kunafa', 'knafeh', 'knefe', 'knefeh']],
  ['maamoul', ['معمول', 'maamoul', 'mamoul']],
  ['ashta', ['قشطة', 'قشطه', 'ashta', 'kashta', 'qishta']],
  ['mafrooke', ['مفروكة', 'مفروكه', 'mafrooke', 'mafroukeh']],
  ['meghli', ['مغلي', 'meghli', 'mighli']],
  ['rocher', ['روشيه', 'rocher', 'ferrero']],
  ['pistachio', ['فستق', 'حلبي', 'pistachio', 'verdi', 'فيردي']],
  ['hazelnut', ['بندق', 'hazelnut', 'gianduja', 'جياندوجا', 'نوتيلا', 'nutella']],
  ['almond', ['لوز', 'almond', 'مرصبان', 'marzipan']],
  ['dates', ['تمر', 'تمور', 'dates', 'tamr']],
  ['lotus', ['لوتس', 'lotus', 'biscoff']],
  ['oreo', ['أوريو', 'اوريو', 'oreo']],
  ['belgian', ['بلجيكي', 'بلجيكية', 'belgian', 'couverture']],
  ['dark', ['داكن', 'دارك', 'مر', 'dark', 'noir']],
  ['milk', ['حليب', 'milk', 'lait']],
  ['white', ['أبيض', 'ابيض', 'white', 'blanc']],
  ['sugar', ['سكر', 'دايت', 'sugar free', 'sugar-free', 'diet', 'بدون سكر']],
];

export function normalizeArabicText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    // Strip Arabic diacritics (tashkeel) and tatweel
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    // Unify Alef variants
    .replace(/[أإآٱ]/g, 'ا')
    // Unify Teh Marbuta -> Heh
    .replace(/ة/g, 'ه')
    // Unify Alef Maksura -> Yeh
    .replace(/ى/g, 'ي')
    .trim();
}

export function buildSearchTerms(query: string): string[] {
  const norm = normalizeArabicText(query);
  if (!norm) return [];
  const expanded = new Set<string>([norm]);
  for (const [, aliases] of ARABIZI_ALIASES) {
    const normAliases = aliases.map(normalizeArabicText);
    if (normAliases.some((a) => norm.includes(a) || a.includes(norm))) {
      for (const a of normAliases) expanded.add(a);
    }
  }
  return Array.from(expanded);
}

export function matchesBilingualSearch(
  query: string,
  fields: Array<string | undefined | null>,
): boolean {
  const normQuery = normalizeArabicText(query);
  if (!normQuery) return true;
  const haystack = normalizeArabicText(fields.filter(Boolean).join(' '));
  if (haystack.includes(normQuery)) return true;
  const expanded = buildSearchTerms(normQuery);
  return expanded.some((term) => term.length >= 2 && haystack.includes(term));
}
