'use client';
/**
 * The frame of every page: the header (name, search, position), the
 * rail of sections, and the three sheets they open (search, position,
 * menu). The sheets live here once; a page's own buttons reach them
 * through `useChrome`.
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
import type { NavGroup, PositionLabel } from '../../lib/nav';
import { type Axis, type Position, writeLocale } from '../../lib/position';
import { type ChromeApi, ChromeContext, useChrome } from './chrome-context';
import { ChevronDownIcon, CloseIcon, MenuIcon, SearchIcon } from './icons';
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

/** The rail's item that a path belongs to: the longest prefix wins, and `/` only matches itself. */
export function currentHref(path: string, hrefs: readonly string[]): string | null {
  let best: string | null = null;
  for (const href of hrefs) {
    const match = href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
    if (match && (best === null || href.length > best.length)) best = href;
  }
  return best;
}

export function Rail(
  { locale, nav, path, onNavigate }: {
    readonly locale: Locale;
    readonly nav: readonly NavGroup[];
    readonly path: string;
    readonly onNavigate?: () => void;
  },
): ReactElement {
  const hrefs = ['/', ...nav.flatMap((group) => group.items.map((item) => item.href))];
  const current = currentHref(path, hrefs);
  const item = (href: string, label: string): ReactElement => (
    <Link
      key={href}
      className='ri'
      href={href}
      aria-current={href === current ? (href === path ? 'page' : 'true') : undefined}
      onClick={onNavigate}
    >
      {label}
    </Link>
  );
  return (
    <>
      <div className='rnav'>
        {item('/', t(locale, 'home'))}
        {nav.map((group) => (
          <div key={group.label}>
            <p className='sg'>{group.label}</p>
            {group.items.map((entry) => item(entry.href, entry.label))}
          </div>
        ))}
      </div>
      <LanguageSwitch locale={locale} />
    </>
  );
}

/** The language of the interface, kept in a cookie; the data keep the names they have. */
function LanguageSwitch({ locale }: { readonly locale: Locale; }): ReactElement {
  const { refresh } = useChrome();
  const choose = (next: Locale): void => {
    if (next === locale) return;
    writeLocale(next);
    refresh();
  };
  return (
    <div className='lang'>
      <div className='seg' role='group' aria-label={t(locale, 'language')}>
        <button type='button' aria-pressed={locale === 'fr'} onClick={() => choose('fr')} lang='fr'>
          Français
        </button>
        <button type='button' aria-pressed={locale === 'en'} onClick={() => choose('en')} lang='en'>
          English
        </button>
      </div>
    </div>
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
        <button className='hsearch desk' type='button' onClick={() => openSearch()}>
          <SearchIcon />
          <span>{t(locale, 'searchPlaceholder')}</span>
          <kbd className='kbd'>{mac ? '⌘' : 'Ctrl'}</kbd>
          <kbd className='kbd'>K</kbd>
        </button>
        <span className='grow' />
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
            : (
              <>
                <span className='dot' />
                <span className='tab'>{position.short}</span>
                {position.arc === null ? null : <span className='f3 desk'>{position.arc}</span>}
              </>
            )}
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
      <div className='shell'>
        <nav className='side' aria-label={t(locale, 'railLabel')}>
          <Rail locale={locale} nav={nav} path={path} />
        </nav>
        <main id='main' className='main'>{children}</main>
      </div>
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
