import type { HadithSearchResult } from '@/types';

export interface HadithCollectionOption {
  slug: string;
  name: string;
  shortName: string;
  defaultGrade: string;
  tier: 'core' | 'extended';
}

export const HADITH_COLLECTIONS: HadithCollectionOption[] = [
  {
    slug: 'ara-nawawi1',
    name: 'الأربعون النووية',
    shortName: 'الأربعون النووية',
    defaultGrade: 'صحيح',
    tier: 'core',
  },
  {
    slug: 'ara-qudsi1',
    name: 'الأحاديث القدسية',
    shortName: 'الأحاديث القدسية',
    defaultGrade: 'من الأحاديث القدسية المشهورة',
    tier: 'core',
  },
  {
    slug: 'ara-bukhari1',
    name: 'صحيح البخاري',
    shortName: 'البخاري',
    defaultGrade: 'صحيح — أخرجه البخاري',
    tier: 'core',
  },
  {
    slug: 'ara-muslim1',
    name: 'صحيح مسلم',
    shortName: 'مسلم',
    defaultGrade: 'صحيح — أخرجه مسلم',
    tier: 'core',
  },
  {
    slug: 'ara-tirmidhi1',
    name: 'سنن الترمذي',
    shortName: 'الترمذي',
    defaultGrade: 'مخرج في سنن الترمذي',
    tier: 'extended',
  },
  {
    slug: 'ara-abudawud1',
    name: 'سنن أبي داود',
    shortName: 'أبو داود',
    defaultGrade: 'مخرج في سنن أبي داود',
    tier: 'extended',
  },
  {
    slug: 'ara-nasai1',
    name: 'سنن النسائي',
    shortName: 'النسائي',
    defaultGrade: 'مخرج في سنن النسائي',
    tier: 'extended',
  },
  {
    slug: 'ara-ibnmajah1',
    name: 'سنن ابن ماجه',
    shortName: 'ابن ماجه',
    defaultGrade: 'مخرج في سنن ابن ماجه',
    tier: 'extended',
  },
  {
    slug: 'ara-malik1',
    name: 'موطأ مالك',
    shortName: 'موطأ مالك',
    defaultGrade: 'مخرج في موطأ مالك',
    tier: 'extended',
  },
];

export type HadithGradeKind = 'authentic' | 'weak' | 'neutral';

const WEAK_PATTERNS = [
  'ضعيف',
  'موضوع',
  'منكر',
  'باطل',
  'لا أصل له',
  'لا يصح',
  'لا يثبت',
  'كذب',
  'مكذوب',
  'واه',
  'واهي',
  'متروك',
  'ساقط',
  'معلول',
  'شاذ',
  'تالف',
  'ليس بشيء',
  'ليس بصحيح',
  'لم يصح',
  'لم يثبت',
  'ضعفه',
  'في إسناده ضعف',
  'إسناده ضعيف',
  'مضطرب',
  'مجهول',
  'منقطع',
  'معضل',
  'daif',
  'mawdu',
];

const AUTHENTIC_PATTERNS = [
  'صحيح',
  'متفق عليه',
  'حسن',
  'جيد',
  'ثابت',
  'محفوظ',
  'قوي',
  'على شرط',
  'أخرجه البخاري',
  'أخرجه مسلم',
  'رجاله ثقات',
  'رجاله رجال الصحيح',
  'لا بأس بإسناده',
  'لا بأس به',
  'sahih',
  'hasan',
];

export function classifyHadithGrade(grade?: string): HadithGradeKind {
  if (!grade) return 'neutral';
  const normalized = grade
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .toLowerCase()
    .trim();

  for (const pat of WEAK_PATTERNS) {
    if (normalized.includes(pat)) {
      if (
        (normalized.startsWith('صحيح') ||
          normalized.startsWith('حسن') ||
          normalized.startsWith('sahih') ||
          normalized.startsWith('hasan')) &&
        !normalized.includes('ضعيف جدا') &&
        !normalized.includes('daif jiddan')
      ) {
        return 'authentic';
      }
      return 'weak';
    }
  }

  for (const pat of AUTHENTIC_PATTERNS) {
    if (normalized.includes(pat)) {
      return 'authentic';
    }
  }

  return 'neutral';
}

export function formatHadithCopy(
  item: HadithSearchResult,
  mode: 'full' | 'plain' = 'full'
): string {
  if (mode === 'plain') {
    return item.text;
  }
  const lines: string[] = [
    `«${item.text}»`,
    `• الراوي: ${item.rawi}`,
    `• المصدر: ${item.source} (${item.numberOrRef})`,
    `• الحكم: ${item.grade}`,
  ];
  return lines.join('\n');
}
