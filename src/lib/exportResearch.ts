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

export function exportAsMarkdown(title: string, html: string): void {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const lines: string[] = [`# ${title}`, ''];

  doc.body.childNodes.forEach((node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      const txt = node.textContent?.trim();
      if (txt) lines.push(txt, '');
      return;
    }

    const el = node as HTMLElement;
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
  });

  const blob = new Blob([lines.join('\n')], {
    type: 'text/markdown;charset=utf-8',
  });
  triggerDownload(blob, `${sanitizeFilename(title)}.md`);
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
    if (node.nodeType !== Node.ELEMENT_NODE) {
      const txt = node.textContent?.trim();
      if (txt) {
        children.push(
          new Paragraph({
            bidirectional: true,
            alignment: AlignmentType.RIGHT,
            children: [new TextRun({ text: txt, rightToLeft: true, size: 24 })],
            spacing: { after: 160 },
          })
        );
      }
      return;
    }

    const el = node as HTMLElement;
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
      children.push(
        new Paragraph({
          text: content,
          heading:
            tag === 'h1'
              ? HeadingLevel.HEADING_1
              : tag === 'h2'
              ? HeadingLevel.HEADING_2
              : HeadingLevel.HEADING_3,
          bidirectional: true,
          alignment: AlignmentType.RIGHT,
          spacing: { before: 220, after: 120 },
        })
      );
    } else if (tag === 'ul' || tag === 'ol') {
      el.querySelectorAll('li').forEach((li, idx) => {
        const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
        children.push(
          new Paragraph({
            bidirectional: true,
            alignment: AlignmentType.RIGHT,
            spacing: { after: 90 },
            children: [
              new TextRun({
                text: `${prefix}${li.textContent?.trim() ?? ''}`,
                rightToLeft: true,
                size: 24,
              }),
            ],
          })
        );
      });
    } else {
      children.push(
        new Paragraph({
          bidirectional: true,
          alignment: AlignmentType.RIGHT,
          spacing: { after: 160 },
          children: [
            new TextRun({
              text: content,
              rightToLeft: true,
              size: 24,
            }),
          ],
        })
      );
    }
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
