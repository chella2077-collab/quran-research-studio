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
          DEFAULT: 'rgb(var(--bg-base) / <alpha-value>)',
          deep: 'rgb(var(--bg-deep) / <alpha-value>)',
          active: 'rgb(var(--bg-active) / <alpha-value>)',
          card: 'rgb(var(--bg-card) / <alpha-value>)',
          border: 'rgb(var(--bg-border) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--fg-main) / <alpha-value>)',
          muted: 'rgb(var(--fg-muted) / <alpha-value>)',
          subtle: 'rgb(var(--fg-subtle) / <alpha-value>)',
        },
        olive: {
          DEFAULT: 'rgb(var(--accent-primary) / <alpha-value>)',
          soft: 'rgb(var(--accent-primary-soft) / <alpha-value>)',
          dark: 'rgb(var(--accent-primary-dark) / <alpha-value>)',
        },
        gold: {
          DEFAULT: 'rgb(var(--accent-gold) / <alpha-value>)',
          soft: 'rgb(var(--accent-gold-soft) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['var(--font-tajawal)', 'Tajawal', 'system-ui', 'sans-serif'],
        quran: ['var(--font-amiri-quran)', 'Amiri Quran', 'Amiri', 'serif'],
        serif: ['var(--font-amiri)', 'Amiri', 'serif'],
        cairo: ['var(--font-cairo)', 'Cairo', 'sans-serif'],
        notoNaskh: ['var(--font-noto-naskh)', 'Noto Naskh Arabic', 'serif'],
        ibmPlex: ['var(--font-ibm-plex)', 'IBM Plex Sans Arabic', 'sans-serif'],
        scheherazade: ['var(--font-scheherazade)', 'Scheherazade New', 'serif'],
        reemKufi: ['var(--font-reem-kufi)', 'Reem Kufi', 'sans-serif'],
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
