import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { CitationNodeView } from '@/components/editor/CitationNodeView';
import type { CitationStyle } from '@/types';

export interface CitationAttributes {
  kind: 'quran' | 'hadith';
  style: CitationStyle;
  text: string;
  surahName: string;
  ayahRange: string;
  rawi: string;
  source: string;
  grade: string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    citationBlock: {
      insertCitation: (attrs: CitationAttributes) => ReturnType;
    };
  }
}

export const CitationNode = Node.create({
  name: 'citationBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      kind: {
        default: 'quran',
        parseHTML: (el) => el.getAttribute('data-citation-kind') || 'quran',
        renderHTML: (attrs) => ({ 'data-citation-kind': attrs.kind }),
      },
      style: {
        default: 'uthmani',
        parseHTML: (el) => el.getAttribute('data-style') || 'uthmani',
        renderHTML: (attrs) => ({ 'data-style': attrs.style }),
      },
      text: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-text') || '',
        renderHTML: (attrs) => ({ 'data-text': attrs.text }),
      },
      surahName: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-surah-name') || '',
        renderHTML: (attrs) => ({ 'data-surah-name': attrs.surahName }),
      },
      ayahRange: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-ayah-range') || '',
        renderHTML: (attrs) => ({ 'data-ayah-range': attrs.ayahRange }),
      },
      rawi: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-rawi') || '',
        renderHTML: (attrs) => ({ 'data-rawi': attrs.rawi }),
      },
      source: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-source') || '',
        renderHTML: (attrs) => ({ 'data-source': attrs.source }),
      },
      grade: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-grade') || '',
        renderHTML: (attrs) => ({ 'data-grade': attrs.grade }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-citation-kind]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)];
  },

  addCommands() {
    return {
      insertCitation:
        (attrs) =>
        ({ commands }) => {
          return commands.insertContent([
            { type: this.name, attrs },
            { type: 'paragraph' },
          ]);
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CitationNodeView);
  },
});
