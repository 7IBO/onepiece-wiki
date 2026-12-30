import { keepAlive } from '@onepiece-wiki/console-errors';
import type { Metadata, Viewport } from 'next';
import type { ReactElement, ReactNode } from 'react';
import { preload } from 'react-dom';
import { ClientErrors } from '../components/site/ClientErrors';
import { SiteChrome } from '../components/site/SiteChrome';
import { t } from '../lib/chrome';
import { buildNav, positionLabel } from '../lib/nav';
import { readReader } from '../lib/reader';
import { homeDescription, SITE_ORIGIN } from '../lib/seo';
import './globals.css';
import './lists.css';
import './images.css';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readReader();
  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: { default: t(locale, 'siteName'), template: `%s · ${t(locale, 'siteName')}` },
    description: homeDescription(locale),
  };
}

export const viewport: Viewport = {
  themeColor: '#ffffff',
  colorScheme: 'light',
};

export default async function RootLayout(
  { children }: { readonly children: ReactNode; },
): Promise<ReactElement> {
  keepAlive();
  // The two Latin faces are on every page; the Latin Extended ones load
  // only where a rōmaji macron needs them.
  for (const face of ['Gabarito', 'Figtree']) {
    preload(`/fonts/${face}-latin.woff2`, {
      as: 'font',
      type: 'font/woff2',
      crossOrigin: 'anonymous',
    });
  }
  const reader = await readReader();
  const [nav, position] = await Promise.all([buildNav(reader), positionLabel(reader)]);
  return (
    <html lang={reader.locale}>
      <body>
        <SiteChrome
          locale={reader.locale}
          nav={nav}
          position={position}
          cursor={reader.cursor}
          extent={reader.extent}
        >
          {children}
        </SiteChrome>
        <ClientErrors />
      </body>
    </html>
  );
}
