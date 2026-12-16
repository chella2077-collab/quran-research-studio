import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { TashjeerNodeView } from '@/components/editor/TashjeerNodeView';
import {
  createDefaultTashjeerData,
  createTreeId,
  type TashjeerData,
} from '@/lib/tashjeerLayout';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    tashjeerBlock: {
      insertTashjeer: (initial?: Partial<TashjeerData>) => ReturnType;
    };
  }
}

export const TashjeerNode = Node.create({
  name: 'tashjeerBlock',
  group: 'block',
  atom: true,
  draggable: false,
  selectable: true,

  addAttributes() {
    return {
      data: {
        default: createDefaultTashjeerData(),
        parseHTML: (el) => {
          const raw = el.getAttribute('data-tashjeer');
          if (!raw) return createDefaultTashjeerData();
          try {
            const parsed = JSON.parse(raw) as Partial<TashjeerData>;
            return {
              ...createDefaultTashjeerData(),
              ...parsed,
              id: parsed.id || createTreeId(),
            };
          } catch {
            return createDefaultTashjeerData();
          }
        },
        renderHTML: (attrs) => ({
          'data-tashjeer': JSON.stringify(
            attrs.data ?? createDefaultTashjeerData()
          ),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-tashjeer]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)];
  },

  addCommands() {
    return {
      insertTashjeer:
        (initial) =>
        ({ commands }) => {
          const data: TashjeerData = {
            ...createDefaultTashjeerData(),
            ...initial,
            id: initial?.id || createTreeId(),
          };
          return commands.insertContent([
            { type: this.name, attrs: { data } },
            { type: 'paragraph' },
          ]);
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(TashjeerNodeView, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        return Boolean(target?.closest('[data-tashjeer-interactive]'));
      },
    });
  },
});
