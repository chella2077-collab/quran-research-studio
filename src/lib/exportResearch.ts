import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  TextRun,
} from 'docx';
import { treeToOutlineLines, type TashjeerData } from '@/lib/tashjeerLayout';
import {
  resolveSectionAccent,
  type SectionColor,
} from '@/lib/researchSections';

function exportNodeToMarkdown(node: ChildNode, lines: string[]): void {
  if (node.nodeType !== Node.ELEMENT_NODE) {
    const txt = node.textContent?.trim();
    if (txt) lines.push(txt, '');
    return;
  }

  const el = node as HTMLElement;

  if (el.getAttribute('data-research-section') === 'true') {
    const secTitle = el.getAttribute('data-section-title')?.trim() || 'قسم';
    const rawLevel = Number(el.getAttribute('data-section-level') ?? 0);
    const prefix = rawLevel === 2 ? '####' : rawLevel === 1 ? '###' : '##';
    lines.push(`${prefix} ${secTitle}`, '');
    el.childNodes.forEach((child) => exportNodeToMarkdown(child, lines));
    return;
  }

  const tashjeerRaw = el.getAttribute('data-tashjeer');
  if (tashjeerRaw) {
    try {
      const parsed = JSON.parse(tashjeerRaw) as TashjeerData;
      lines.push(`### ${parsed.title || 'تشجير علمي'}`);
      if (parsed.root) {
        lines.push(...treeToOutlineLines(parsed.root));
      }
      lines.push('');
    } catch {
      // ignore invalid tashjeer json
    }
    return;
  }

  const citationKind = el.getAttribute('data-citation-kind');

  if (citationKind === 'quran') {
    const text = el.getAttribute('data-text') ?? '';
    const surah = el.getAttribute('data-surah-name') ?? '';
    const range = el.getAttribute('data-ayah-range') ?? '';
    lines.push(`> ﴿ ${text} ﴾ [${surah}: ${range}]`, '');
    return;
  }

  if (citationKind === 'hadith') {
    const text = el.getAttribute('data-text') ?? '';
    const rawi = el.getAttribute('data-rawi') ?? '';
    const source = el.getAttribute('data-source') ?? '';
    const grade = el.getAttribute('data-grade') ?? '';
    lines.push(`> «${text}»`);
    lines.push(`> — الراوي: ${rawi} | المصدر: ${source} | الدرجة: ${grade}`, '');
    return;
  }

  const tag = el.tagName.toLowerCase();
  const content = el.textContent?.trim() ?? '';
  if (!content) return;

  if (tag === 'h1') lines.push(`# ${content}`, '');
  else if (tag === 'h2') lines.push(`## ${content}`, '');
  else if (tag === 'h3') lines.push(`### ${content}`, '');
  else if (tag === 'blockquote') lines.push(`> ${content}`, '');
  else if (tag === 'ul') {
    el.querySelectorAll('li').forEach((li) => {
      lines.push(`- ${li.textContent?.trim() ?? ''}`);
    });
    lines.push('');
  } else if (tag === 'ol') {
    el.querySelectorAll('li').forEach((li, idx) => {
      lines.push(`${idx + 1}. ${li.textContent?.trim() ?? ''}`);
    });
    lines.push('');
  } else {
    lines.push(content, '');
  }
}

export function exportAsMarkdown(title: string, html: string): void {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const lines: string[] = [`# ${title}`, ''];

  doc.body.childNodes.forEach((node) => {
    exportNodeToMarkdown(node, lines);
  });

  const blob = new Blob([lines.join('\n')], {
    type: 'text/markdown;charset=utf-8',
  });
  triggerDownload(blob, `${sanitizeFilename(title)}.md`);
}

function cssColorToHex(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  const hexMatch = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
  if (hexMatch) return hexMatch[1].toUpperCase();
  const shortHex = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split('');
    return `${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgbMatch = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(trimmed);
  if (rgbMatch) {
    const toHex = (n: string) =>
      Math.max(0, Math.min(255, Number(n)))
        .toString(16)
        .padStart(2, '0')
        .toUpperCase();
    return `${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
  }
  return undefined;
}

function extractCleanFontName(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const parts = raw
    .split(',')
    .map((p) => p.replace(/["']/g, '').trim())
    .filter((p) => p && !p.startsWith('var(') && p !== 'sans-serif' && p !== 'serif');
  return parts[0] || undefined;
}

interface InlineRunStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  font?: string;
  color?: string;
  highlightFill?: string;
}

function collectTextRuns(
  node: ChildNode,
  inherited: InlineRunStyle,
  size: number
): TextRun[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const txt = node.textContent ?? '';
    if (!txt) return [];
    return [
      new TextRun({
        text: txt,
        rightToLeft: true,
        size,
        bold: inherited.bold,
        italics: inherited.italics,
        underline: inherited.underline ? {} : undefined,
        font: inherited.font,
        color: inherited.color,
        shading: inherited.highlightFill
          ? { type: ShadingType.CLEAR, fill: inherited.highlightFill, color: 'auto' }
          : undefined,
      }),
    ];
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    return [new TextRun({ break: 1 })];
  }

  const nextStyle: InlineRunStyle = { ...inherited };
  if (tag === 'strong' || tag === 'b') nextStyle.bold = true;
  if (tag === 'em' || tag === 'i') nextStyle.italics = true;
  if (tag === 'u') nextStyle.underline = true;

  if (tag === 'mark') {
    const bgHex =
      cssColorToHex(el.style?.backgroundColor) ||
      cssColorToHex(el.getAttribute('data-color')) ||
      'FEF08A';
    nextStyle.highlightFill = bgHex;
  }

  const font = extractCleanFontName(el.style?.fontFamily);
  if (font) nextStyle.font = font;

  const colorHex = cssColorToHex(el.style?.color);
  if (colorHex) nextStyle.color = colorHex;

  const runs: TextRun[] = [];
  el.childNodes.forEach((child) => {
    runs.push(...collectTextRuns(child, nextStyle, size));
  });
  return runs;
}

function exportNodeToDocxParagraphs(
  node: ChildNode,
  children: Paragraph[],
  indentTwips = 0
): void {
  if (node.nodeType !== Node.ELEMENT_NODE) {
    const txt = node.textContent?.trim();
    if (txt) {
      children.push(
        new Paragraph({
          bidirectional: true,
          alignment: AlignmentType.RIGHT,
          indent: indentTwips > 0 ? { start: indentTwips } : undefined,
          children: [new TextRun({ text: txt, rightToLeft: true, size: 24 })],
          spacing: { after: 160 },
        })
      );
    }
    return;
  }

  const el = node as HTMLElement;

  if (el.getAttribute('data-research-section') === 'true') {
    const secTitle = el.getAttribute('data-section-title')?.trim() || 'قسم';
    const rawLevel = Number(el.getAttribute('data-section-level') ?? 0);
    const colorKey = (el.getAttribute('data-section-color') || 'default') as SectionColor;
    const customColor = el.getAttribute('data-section-custom-color') || undefined;
    const accentHex =
      resolveSectionAccent(colorKey, customColor)?.replace('#', '').toUpperCase() ||
      '6B6A42';
    const nextIndent = rawLevel === 2 ? 720 : rawLevel === 1 ? 360 : 0;

    children.push(
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        heading:
          rawLevel === 0
            ? HeadingLevel.HEADING_2
            : HeadingLevel.HEADING_3,
        indent: nextIndent > 0 ? { start: nextIndent } : undefined,
        shading: { type: ShadingType.CLEAR, fill: 'F3EFE6', color: 'auto' },
        border: {
          right: { style: BorderStyle.SINGLE, size: 16, color: accentHex },
        },
        spacing: { before: 240, after: 120 },
        children: [
          new TextRun({
            text: secTitle,
            bold: true,
            rightToLeft: true,
            font: 'Tajawal',
            size: rawLevel === 0 ? 28 : 24,
            color: accentHex,
          }),
        ],
      })
    );

    el.childNodes.forEach((child) =>
      exportNodeToDocxParagraphs(child, children, nextIndent)
    );
    return;
  }

  const tashjeerRaw = el.getAttribute('data-tashjeer');
  if (tashjeerRaw) {
    try {
      const parsedTree = JSON.parse(tashjeerRaw) as TashjeerData;
      children.push(
        new Paragraph({
          bidirectional: true,
          alignment: AlignmentType.RIGHT,
          indent: indentTwips > 0 ? { start: indentTwips } : undefined,
          shading: { type: ShadingType.CLEAR, fill: 'F3EFE6', color: 'auto' },
          border: {
            right: { style: BorderStyle.SINGLE, size: 16, color: '6B6A42' },
          },
          spacing: { before: 180, after: 80 },
          children: [
            new TextRun({
              text: parsedTree.title || 'تشجير علمي',
              bold: true,
              rightToLeft: true,
              font: 'Tajawal',
              size: 26,
              color: '2B2620',
            }),
          ],
        })
      );

      if (parsedTree.root) {
        const outline = treeToOutlineLines(parsedTree.root);
        outline.forEach((line, idx) => {
          children.push(
            new Paragraph({
              bidirectional: true,
              alignment: AlignmentType.RIGHT,
              indent: indentTwips > 0 ? { start: indentTwips } : undefined,
              shading: {
                type: ShadingType.CLEAR,
                fill: 'FAF7F0',
                color: 'auto',
              },
              spacing: {
                after: idx === outline.length - 1 ? 180 : 60,
              },
              children: [
                new TextRun({
                  text: line,
                  rightToLeft: true,
                  font: 'Tajawal',
                  size: 22,
                  color: '2B2620',
                }),
              ],
            })
          );
        });
      }
    } catch {
      // ignore malformed tashjeer json
    }
    return;
  }

  const citationKind = el.getAttribute('data-citation-kind');

  if (citationKind === 'quran') {
    const text = el.getAttribute('data-text') ?? '';
    const surah = el.getAttribute('data-surah-name') ?? '';
    const range = el.getAttribute('data-ayah-range') ?? '';
    const style = el.getAttribute('data-style') ?? 'uthmani';

    children.push(
      new Paragraph({
        bidirectional: true,
        alignment: style === 'academic' ? AlignmentType.RIGHT : AlignmentType.CENTER,
        indent: indentTwips > 0 ? { start: indentTwips } : undefined,
        shading:
          style === 'academic'
            ? undefined
            : { type: ShadingType.CLEAR, fill: 'FAF7F0', color: 'auto' },
        border:
          style === 'academic'
            ? undefined
            : {
                right: { style: BorderStyle.SINGLE, size: 12, color: 'A68338' },
                left: { style: BorderStyle.SINGLE, size: 6, color: 'DDD5C5' },
                top: { style: BorderStyle.SINGLE, size: 6, color: 'DDD5C5' },
                bottom: { style: BorderStyle.SINGLE, size: 6, color: 'DDD5C5' },
              },
        spacing: { before: 180, after: 180 },
        children: [
          new TextRun({
            text: `﴿ ${text} ﴾`,
            rightToLeft: true,
            font: 'Amiri',
            size: 28,
            color: '2B2620',
          }),
          new TextRun({
            text: `  [${surah}: ${range}]`,
            rightToLeft: true,
            font: 'Tajawal',
            size: 22,
            color: '7A7469',
          }),
        ],
      })
    );
    return;
  }

  if (citationKind === 'hadith') {
    const text = el.getAttribute('data-text') ?? '';
    const rawi = el.getAttribute('data-rawi') ?? '';
    const source = el.getAttribute('data-source') ?? '';
    const grade = el.getAttribute('data-grade') ?? '';
    const style = el.getAttribute('data-style') ?? 'hadith';

    children.push(
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        indent: indentTwips > 0 ? { start: indentTwips } : undefined,
        shading:
          style === 'academic'
            ? undefined
            : { type: ShadingType.CLEAR, fill: 'F3EFE6', color: 'auto' },
        border:
          style === 'academic'
            ? undefined
            : {
                right: { style: BorderStyle.SINGLE, size: 18, color: '6B6A42' },
              },
        spacing: { before: 180, after: 80 },
        children: [
          new TextRun({
            text: `«${text}»`,
            rightToLeft: true,
            font: 'Amiri',
            size: 26,
            color: '2B2620',
          }),
        ],
      }),
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        indent: indentTwips > 0 ? { start: indentTwips } : undefined,
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: `الراوي: ${rawi}  |  المصدر: ${source}  |  الدرجة: ${grade}`,
            rightToLeft: true,
            font: 'Tajawal',
            size: 20,
            color: '7A7469',
          }),
        ],
      })
    );
    return;
  }

  const tag = el.tagName.toLowerCase();
  const content = el.textContent?.trim() ?? '';
  if (!content) return;

  if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
    const runs = collectTextRuns(
      el,
      { bold: true },
      tag === 'h1' ? 32 : tag === 'h2' ? 28 : 24
    );
    children.push(
      new Paragraph({
        heading:
          tag === 'h1'
            ? HeadingLevel.HEADING_1
            : tag === 'h2'
            ? HeadingLevel.HEADING_2
            : HeadingLevel.HEADING_3,
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        indent: indentTwips > 0 ? { start: indentTwips } : undefined,
        spacing: { before: 220, after: 120 },
        children: runs,
      })
    );
  } else if (tag === 'ul' || tag === 'ol') {
    el.querySelectorAll('li').forEach((li, idx) => {
      const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
      const liRuns = collectTextRuns(li, {}, 24);
      children.push(
        new Paragraph({
          bidirectional: true,
          alignment: AlignmentType.RIGHT,
          indent: indentTwips > 0 ? { start: indentTwips } : undefined,
          spacing: { after: 90 },
          children: [
            new TextRun({ text: prefix, rightToLeft: true, size: 24 }),
            ...liRuns,
          ],
        })
      );
    });
  } else {
    const runs = collectTextRuns(el, {}, 24);
    children.push(
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        indent: indentTwips > 0 ? { start: indentTwips } : undefined,
        spacing: { after: 160 },
        children: runs,
      })
    );
  }
}

export async function exportAsDocx(title: string, html: string): Promise<void> {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const children: Paragraph[] = [
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      spacing: { after: 280 },
    }),
  ];

  parsed.body.childNodes.forEach((node) => {
    exportNodeToDocxParagraphs(node, children, 0);
  });

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${sanitizeFilename(title)}.docx`);
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[\\/:*?"<>|]/g, '-')
      .slice(0, 80) || 'بحث-قرآني'
  );
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
