import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        parchment: {
          DEFAULT: '#F3EFE6',
          deep: '#EAE4D7',
          active: '#E2DCCD',
          card: '#FAF7F0',
          border: '#DDD5C5',
        },
        ink: {
          DEFAULT: '#2B2620',
          muted: '#7A7469',
          subtle: '#9B9488',
        },
        olive: {
          DEFAULT: '#6B6A42',
          soft: '#ECECE0',
          dark: '#4F4E2F',
        },
        gold: {
          DEFAULT: '#A68338',
          soft: '#F4EDDA',
        },
      },
      fontFamily: {
        sans: ['var(--font-tajawal)', 'Tajawal', 'system-ui', 'sans-serif'],
        quran: ['var(--font-amiri-quran)', 'Amiri Quran', 'Amiri', 'serif'],
        serif: ['var(--font-amiri)', 'Amiri', 'serif'],
      },
      boxShadow: {
        paper: '0 1px 2px rgba(43, 38, 32, 0.05), 0 4px 12px rgba(43, 38, 32, 0.04)',
        elevated: '0 8px 30px rgba(43, 38, 32, 0.10)',
      },
    },
  },
  plugins: [],
};

export default config;
