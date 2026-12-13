const ARABIC_DIACRITICS_REGEX =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g;

export function stripArabicDiacritics(text: string): string {
  return text.replace(ARABIC_DIACRITICS_REGEX, '');
}

export function normalizeArabic(text: string): string {
  return stripArabicDiacritics(text)
    .replace(/[\u0622\u0623\u0625\u0671]/g, 'ا') // آ أ إ ٱ -> ا
    .replace(/\u0649/g, 'ي') // ى -> ي
    .replace(/\u0629/g, 'ه') // ة -> ه
    .replace(/\u0624/g, 'و') // ؤ -> و
    .replace(/\u0626/g, 'ي') // ئ -> ي
    .replace(/\u0640/g, '') // tatweel
    .replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(num: number | string): string {
  return String(num).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

/**
 * Splits display text (e.g. cleanText or uthmaniText) into segments highlighting matches
 * for the user's normalized search tokens.
 */
export interface HighlightSegment {
  text: string;
  match: boolean;
}

export function highlightArabicQuery(
  text: string,
  query: string
): HighlightSegment[] {
  const tokens = normalizeArabic(query)
    .split(' ')
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return [{ text, match: false }];

  const words = text.split(/(\s+)/);
  return words.map((part) => {
    if (/^\s+$/.test(part)) {
      return { text: part, match: false };
    }
    const normWord = normalizeArabic(part);
    const isMatch = tokens.some((tok) => normWord.includes(tok));
    return { text: part, match: isMatch };
  });
}

export function formatDecoratedQuran(
  uthmaniText: string,
  surahName: string,
  ayahLabel: string
): string {
  return `﴿ ${uthmaniText} ﴾ [${surahName}: ${ayahLabel}]`;
}

export function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
