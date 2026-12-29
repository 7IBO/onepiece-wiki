'use client';
/**
 * The frame of every page: the header (name, main sections, search,
 * position), the foot with every section, and the three sheets they open
 * (search, position, menu). The sheets live here once; a page's own
 * buttons reach them through `useChrome`.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from 'react';
import { type Locale, t, tf } from '../../lib/chrome';
import { headerSections } from '../../lib/featured';
import type { NavGroup, PositionLabel } from '../../lib/nav';
import type { Axis, Position } from '../../lib/position';
import { type ChromeApi, ChromeContext } from './chrome-context';
import { ChevronDownIcon, CloseIcon, MenuIcon, SearchIcon } from './icons';
import { LanguageSwitch } from './LanguageSwitch';
import { LoadingLine } from './LoadingLine';
import { MenuSheet } from './MenuSheet';
import { PositionSheet } from './PositionSheet';
import { SearchPalette } from './SearchPalette';

type Props = {
  readonly locale: Locale;
  readonly nav: readonly NavGroup[];
  readonly position: PositionLabel | null;
  readonly cursor: Position;
  readonly extent: Position;
  readonly children: ReactNode;
};

/** The section that a path belongs to: the longest prefix wins, and `/` only matches itself. */
export function currentHref(path: string, hrefs: readonly string[]): string | null {
  let best: string | null = null;
  for (const href of hrefs) {
    const match = href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
    if (match && (best === null || href.length > best.length)) best = href;
  }
  return best;
}

function Footer(
  { locale, nav }: { readonly locale: Locale; readonly nav: readonly NavGroup[]; },
): ReactElement {
  return (
    <footer className='foot'>
      <nav aria-label={t(locale, 'footerLabel')}>
        {nav.map((group) => (
          <div key={group.id}>
            <p>{group.label}</p>
            <ul>
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} prefetch={false}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <LanguageSwitch locale={locale} />
      </nav>
      <p className='note'>{t(locale, 'footerNote')} {t(locale, 'sourcesLine')}</p>
    </footer>
  );
}

export function SiteChrome(
  { locale, nav, position, cursor, extent, children }: Props,
): ReactElement {
  const path = usePathname();
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [search, setSearch] = useState<{ open: boolean; query: string; }>({
    open: false,
    query: '',
  });
  const [sheet, setSheet] = useState<{ open: boolean; axis: Axis | null; }>({
    open: false,
    axis: null,
  });
  const [menu, setMenu] = useState(false);

  const openSearch = useCallback((query = '') => {
    setMenu(false);
    setSearch({ open: true, query });
  }, []);
  const openPosition = useCallback((axis?: Axis) => {
    setMenu(false);
    setSheet({ open: true, axis: axis ?? null });
  }, []);
  const refresh = useCallback(() => startRefresh(() => router.refresh()), [router]);
  const api = useMemo<ChromeApi>(
    () => ({ openSearch, openPosition, refresh }),
    [openSearch, openPosition, refresh],
  );

  // ⌘K or Ctrl+K anywhere, and « / » outside a field, open the search.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const typing = target !== null
        && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openSearch();
      } else if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openSearch]);

  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);

  const sections = headerSections(nav);
  const current = currentHref(path, sections.map((section) => section.href));

  const positionAria = position === null
    ? t(locale, 'positionNone')
    : tf(locale, 'positionAria', {
      where: position.arc === null ? position.short : `${position.short}, ${position.arc}`,
    });

  return (
    <ChromeContext.Provider value={api}>
      <LoadingLine refreshing={refreshing} />
      <a className='skip' href='#main'>{t(locale, 'skip')}</a>
      <header className='hdr'>
        <Link className='brand' href='/'>{t(locale, 'siteName')}</Link>
        <nav className='tops' aria-label={t(locale, 'railLabel')}>
          {sections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              aria-current={section.href === current
                ? (section.href === path ? 'page' : 'true')
                : undefined}
            >
              {section.label}
            </Link>
          ))}
        </nav>
        <button className='hsearch desk' type='button' onClick={() => openSearch()}>
          <SearchIcon />
          <span>{t(locale, 'searchPlaceholder')}</span>
          <kbd className='kbd'>{mac ? '⌘' : 'Ctrl'}</kbd>
          <kbd className='kbd'>K</kbd>
        </button>
        <span className='grow mob' />
        <button
          className='pos'
          type='button'
          aria-label={positionAria}
          onClick={() => openPosition()}
        >
          {position === null
            ? (
              <>
                <span className='desk'>{t(locale, 'positionNone')}</span>
                <span className='mob'>{t(locale, 'positionNoneShort')}</span>
              </>
            )
            : <span className='tab'>{position.short}</span>}
          <ChevronDownIcon />
        </button>
        <button
          className='ibtn mob'
          type='button'
          aria-label={t(locale, 'search')}
          onClick={() => openSearch()}
        >
          <SearchIcon size={18} />
        </button>
        <button
          className='ibtn railbtn'
          type='button'
          aria-label={menu ? t(locale, 'menuClose') : t(locale, 'menuOpen')}
          aria-expanded={menu}
          onClick={() => setMenu((open) => !open)}
        >
          {menu ? <CloseIcon /> : <MenuIcon />}
        </button>
      </header>
      <main id='main' className='main'>{children}</main>
      <Footer locale={locale} nav={nav} />
      <SearchPalette
        locale={locale}
        positioned={position !== null}
        open={search.open}
        initialQuery={search.query}
        onOpenChange={(open) => setSearch((state) => ({ ...state, open }))}
      />
      <PositionSheet
        locale={locale}
        open={sheet.open}
        axis={sheet.axis}
        cursor={cursor}
        extent={extent}
        onOpenChange={(open) => setSheet((state) => ({ ...state, open }))}
      />
      <MenuSheet
        locale={locale}
        nav={nav}
        path={path}
        open={menu}
        onOpenChange={setMenu}
        onSearch={() => openSearch()}
      />
    </ChromeContext.Provider>
  );
}
