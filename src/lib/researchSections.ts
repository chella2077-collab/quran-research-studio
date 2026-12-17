export type SectionLevel = 0 | 1 | 2;

export type SectionColor =
  | 'default'
  | 'olive'
  | 'gold'
  | 'blue'
  | 'emerald'
  | 'purple'
  | 'crimson'
  | 'custom';

export interface ResearchSection {
  id: string;
  title: string;
  level: SectionLevel;
  color: SectionColor;
  customColor?: string;
  contentHtml: string;
}

export const SECTION_COLOR_PRESETS: {
  id: Exclude<SectionColor, 'default' | 'custom'>;
  label: string;
  accent: string;
}[] = [
  { id: 'olive', label: 'زيتوني', accent: '#6B6A42' },
  { id: 'gold', label: 'ذهبي', accent: '#A68338' },
  { id: 'blue', label: 'أزرق', accent: '#2563EB' },
  { id: 'emerald', label: 'زمردي', accent: '#059669' },
  { id: 'purple', label: 'بنفسجي', accent: '#7C3AED' },
  { id: 'crimson', label: 'عنابي', accent: '#BE123C' },
];

export function resolveSectionAccent(
  color: SectionColor,
  customColor?: string
): string | null {
  if (color === 'default') return null;
  if (color === 'custom') {
    return customColor && /^#[0-9a-fA-F]{6}$/.test(customColor)
      ? customColor
      : '#2563EB';
  }
  return SECTION_COLOR_PRESETS.find((c) => c.id === color)?.accent ?? null;
}

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `rgba(107, 106, 66, ${alpha})`;
  }
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function createSectionId(): string {
  return `sec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createResearchSection(
  level: SectionLevel = 0
): ResearchSection {
  return {
    id: createSectionId(),
    title:
      level === 0
        ? 'قسم رئيسي جديد'
        : level === 1
        ? 'فرع من القسم السابق'
        : 'فرع دقيق',
    level,
    color: level === 0 ? 'olive' : level === 1 ? 'gold' : 'blue',
    contentHtml: '<p></p>',
  };
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function splitDocumentContent(fullHtml: string): {
  mainHtml: string;
  sections: ResearchSection[];
} {
  if (!fullHtml) {
    return { mainHtml: '<p></p>', sections: [] };
  }
  if (typeof DOMParser === 'undefined') {
    return { mainHtml: fullHtml, sections: [] };
  }

  const doc = new DOMParser().parseFromString(fullHtml, 'text/html');
  const mainParts: string[] = [];
  const sections: ResearchSection[] = [];

  doc.body.childNodes.forEach((node) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.getAttribute('data-research-section') === 'true') {
        const rawLevel = Number(el.getAttribute('data-section-level') ?? 0);
        const level: SectionLevel =
          rawLevel === 2 ? 2 : rawLevel === 1 ? 1 : 0;
        const rawColor = (el.getAttribute('data-section-color') || 'default') as SectionColor;
        sections.push({
          id: el.getAttribute('data-section-id') || createSectionId(),
          title: el.getAttribute('data-section-title') || '',
          level,
          color: rawColor,
          customColor: el.getAttribute('data-section-custom-color') || undefined,
          contentHtml: el.innerHTML || '<p></p>',
        });
        return;
      }
      mainParts.push(el.outerHTML);
    } else if (node.textContent?.trim()) {
      mainParts.push(`<p>${node.textContent}</p>`);
    }
  });

  const mainHtml = mainParts.join('').trim() || '<p></p>';
  return { mainHtml, sections };
}

export function combineDocumentContent(
  mainHtml: string,
  sections: ResearchSection[]
): string {
  const base = mainHtml || '<p></p>';
  if (sections.length === 0) return base;

  const serializedSections = sections
    .map((sec) => {
      const customAttr = sec.customColor
        ? ` data-section-custom-color="${escapeAttr(sec.customColor)}"`
        : '';
      return `<section data-research-section="true" data-section-id="${escapeAttr(
        sec.id
      )}" data-section-title="${escapeAttr(
        sec.title
      )}" data-section-level="${sec.level}" data-section-color="${escapeAttr(
        sec.color
      )}"${customAttr}>${sec.contentHtml || '<p></p>'}</section>`;
    })
    .join('');

  return `${base}${serializedSections}`;
}
