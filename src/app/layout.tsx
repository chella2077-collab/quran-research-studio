import type { Metadata } from 'next';
import { Amiri, Amiri_Quran, Tajawal } from 'next/font/google';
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

export const metadata: Metadata = {
  title: 'استوديو البحث القرآني والحديثي | القرآن والتفاسير والحديث ومحرر الأبحاث',
  description:
    'منصة عربية إسلامية متكاملة للبحث القرآني والحديثي الفوري، تصفح التفاسير المصنفة، وكتابة الأبحاث العلمية بإدراج الآيات والأحاديث الموثقة.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${tajawal.variable} ${amiriQuran.variable} ${amiri.variable}`}
    >
      <body className="min-h-screen bg-parchment font-sans text-ink antialiased selection:bg-gold-soft selection:text-ink">
        {children}
      </body>
    </html>
  );
}
