import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';

import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'AgusSolve · CRM de Ventas',
  description: 'Pipeline comercial de oportunidades captadas desde la landing de AgusSolve.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={jakarta.variable}>
      <body className="bg-background font-sans text-body-md text-on-surface antialiased">
        {children}
      </body>
    </html>
  );
}
