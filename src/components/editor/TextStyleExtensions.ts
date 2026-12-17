import { Mark, mergeAttributes } from '@tiptap/core';

export interface EditorFontOption {
  id: string;
  label: string;
  value: string;
}

export const EDITOR_FONTS: EditorFontOption[] = [
  {
    id: 'tajawal',
    label: 'Tajawal (تجوال)',
    value: 'var(--font-tajawal), Tajawal, sans-serif',
  },
  {
    id: 'amiri',
    label: 'Amiri (أميري)',
    value: 'var(--font-amiri), Amiri, serif',
  },
  {
    id: 'cairo',
    label: 'Cairo (كايرو)',
    value: 'var(--font-cairo), Cairo, sans-serif',
  },
  {
    id: 'arial',
    label: 'Arial (أريال)',
    value: 'Arial, Helvetica, sans-serif',
  },
  {
    id: 'noto-naskh',
    label: 'Noto Naskh Arabic (نسخ نوتو)',
    value: 'var(--font-noto-naskh), "Noto Naskh Arabic", serif',
  },
  {
    id: 'scheherazade',
    label: 'Scheherazade New (شهرزاد)',
    value: 'var(--font-scheherazade), "Scheherazade New", serif',
  },
  {
    id: 'ibm-plex',
    label: 'IBM Plex Sans Arabic (آي بي إم عربي)',
    value: 'var(--font-ibm-plex), "IBM Plex Sans Arabic", sans-serif',
  },
  {
    id: 'reem-kufi',
    label: 'Reem Kufi (ريم كوفي)',
    value: 'var(--font-reem-kufi), "Reem Kufi", sans-serif',
  },
  {
    id: 'tahoma',
    label: 'Tahoma (تاهوما)',
    value: 'Tahoma, Geneva, sans-serif',
  },
  {
    id: 'times',
    label: 'Times New Roman (تايمز)',
    value: '"Times New Roman", Times, serif',
  },
];

export const EDITOR_TEXT_COLORS: { label: string; value: string }[] = [
  { label: 'حبر داكن', value: '#2B2620' },
  { label: 'أسود', value: '#111827' },
  { label: 'بني تراثي', value: '#6B4423' },
  { label: 'ذهبي داكن', value: '#A68338' },
  { label: 'زيتوني', value: '#4F4E2F' },
  { label: 'أخضر زمردي', value: '#166534' },
  { label: 'أخضر زاهي', value: '#15803D' },
  { label: 'أزرق بحري', value: '#1E3A8A' },
  { label: 'أزرق سماوي', value: '#0284C7' },
  { label: 'فيروزي', value: '#0F766E' },
  { label: 'عنابي', value: '#881337' },
  { label: 'أحمر', value: '#DC2626' },
  { label: 'برتقالي', value: '#C2410C' },
  { label: 'بنفسجي', value: '#6D28D9' },
  { label: 'رمادي', value: '#64748B' },
  { label: 'أبيض (للوضع الليلي)', value: '#F8FAFC' },
];

export const EDITOR_HIGHLIGHT_COLORS: { label: string; value: string }[] = [
  { label: 'أصفر باستيل', value: '#FEF08A' },
  { label: 'برتقالي خوخي', value: '#FED7AA' },
  { label: 'ذهبي ناعم', value: '#FDE68A' },
  { label: 'وردي باستيل', value: '#FBCFE8' },
  { label: 'مرجاني ناعم', value: '#FECACA' },
  { label: 'أخضر نعناعي', value: '#A7F3D0' },
  { label: 'أخضر ليموني', value: '#D9F99D' },
  { label: 'أزرق سماوي', value: '#BAE6FD' },
  { label: 'فيروزي ناعم', value: '#99F6E4' },
  { label: 'بنفسجي باستيل', value: '#E9D5FF' },
  { label: 'ليلكي ناعم', value: '#C7D2FE' },
  { label: 'رملي تراثي', value: '#F4EDDA' },
];

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    textStyle: {
      setFontFamily: (fontFamily: string) => ReturnType;
      unsetFontFamily: () => ReturnType;
      setColor: (color: string) => ReturnType;
      unsetColor: () => ReturnType;
      removeEmptyTextStyle: () => ReturnType;
    };
  }
}

export const TextStyleMark = Mark.create({
  name: 'textStyle',

  addAttributes() {
    return {
      fontFamily: {
        default: null,
        parseHTML: (element) =>
          (element as HTMLElement).style.fontFamily || null,
        renderHTML: (attributes) => {
          if (!attributes.fontFamily) return {};
          return { style: `font-family: ${attributes.fontFamily}` };
        },
      },
      color: {
        default: null,
        parseHTML: (element) => (element as HTMLElement).style.color || null,
        renderHTML: (attributes) => {
          if (!attributes.color) return {};
          return { style: `color: ${attributes.color}` };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span',
        getAttrs: (element) => {
          const el = element as HTMLElement;
          if (!el.style.fontFamily && !el.style.color) return false;
          return {};
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setFontFamily:
        (fontFamily) =>
        ({ chain }) =>
          chain().setMark(this.name, { fontFamily }).run(),

      unsetFontFamily:
        () =>
        ({ chain }) =>
          chain()
            .setMark(this.name, { fontFamily: null })
            .removeEmptyTextStyle()
            .run(),

      setColor:
        (color) =>
        ({ chain }) =>
          chain().setMark(this.name, { color }).run(),

      unsetColor:
        () =>
        ({ chain }) =>
          chain()
            .setMark(this.name, { color: null })
            .removeEmptyTextStyle()
            .run(),

      removeEmptyTextStyle:
        () =>
        ({ state, commands }) => {
          const attrs = state.selection.$from
            .marks()
            .find((m) => m.type.name === this.name)?.attrs;
          if (!attrs || (!attrs.fontFamily && !attrs.color)) {
            return commands.unsetMark(this.name);
          }
          return true;
        },
    };
  },
});
