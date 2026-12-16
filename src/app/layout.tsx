import type { Metadata } from 'next';
import {
  Amiri,
  Amiri_Quran,
  Cairo,
  IBM_Plex_Sans_Arabic,
  Noto_Naskh_Arabic,
  Reem_Kufi,
  Scheherazade_New,
  Tajawal,
} from 'next/font/google';
import './globals.css';

const tajawal = Tajawal({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '700'],
  variable: '--font-tajawal',
  display: 'swap',
});

const amiriQuran = Amiri_Quran({
  subsets: ['arabic'],
  weight: ['400'],
  variable: '--font-amiri-quran',
  display: 'swap',
});

const amiri = Amiri({
  subsets: ['arabic'],
  weight: ['400', '700'],
  variable: '--font-amiri',
  display: 'swap',
});

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '600', '700'],
  variable: '--font-cairo',
  display: 'swap',
});

const notoNaskh = Noto_Naskh_Arabic({
  subsets: ['arabic'],
  weight: ['400', '600', '700'],
  variable: '--font-noto-naskh',
  display: 'swap',
});

const ibmPlex = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '700'],
  variable: '--font-ibm-plex',
  display: 'swap',
});

const scheherazade = Scheherazade_New({
  subsets: ['arabic'],
  weight: ['400', '700'],
  variable: '--font-scheherazade',
  display: 'swap',
});

const reemKufi = Reem_Kufi({
  subsets: ['arabic'],
  weight: ['400', '700'],
  variable: '--font-reem-kufi',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'استوديو الباحث القرآني والحديثي | القرآن والتفاسير والحديث ومحرر الأبحاث',
  description:
    'منصة عربية إسلامية متكاملة للبحث القرآني والحديثي الفوري، تصفح التفاسير المصنفة، وكتابة الأبحاث العلمية بإدراج الآيات والأحاديث الموثقة.',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('qrs-site-theme');var valid=['parchment','white','cool-blue','cool-green','night'];document.documentElement.dataset.theme=valid.indexOf(t)!==-1?t:'parchment';}catch(e){document.documentElement.dataset.theme='parchment';}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${tajawal.variable} ${amiriQuran.variable} ${amiri.variable} ${cairo.variable} ${notoNaskh.variable} ${ibmPlex.variable} ${scheherazade.variable} ${reemKufi.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-parchment font-sans text-ink antialiased selection:bg-gold-soft selection:text-ink">
        {children}
      </body>
    </html>
  );
}
