'use client';
/**
 * The sections where the header has no room for them: a sheet under the
 * header, the main ones as tiles, every other one as a row of 44 px. The
 * header's button toggles it (it turns into a cross), so it stays a plain
 * region rather than a modal that would hide that button behind its
 * backdrop.
 */
import Link from 'next/link';
import { type ReactElement, useEffect } from 'react';
import { type Locale, t } from '../../lib/chrome';
import { featuredSections } from '../../lib/featured';
import type { NavGroup } from '../../lib/nav';
import { SectionTiles } from '../wiki/SectionTiles';
import { SearchIcon } from './icons';
import { LanguageSwitch } from './LanguageSwitch';

type Props = {
  readonly locale: Locale;
  readonly nav: readonly NavGroup[];
  readonly path: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSearch: () => void;
};

export function MenuSheet(
  { locale, nav, path, open, onOpenChange, onSearch }: Props,
): ReactElement | null {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  // A wide window has the sections in its header: the sheet closes if the window grows past it.
  useEffect(() => {
    if (!open) return undefined;
    const wide = window.matchMedia('(min-width: 1100px)');
    const onChange = (): void => {
      if (wide.matches) onOpenChange(false);
    };
    wide.addEventListener('change', onChange);
    return () => wide.removeEventListener('change', onChange);
  }, [open, onOpenChange]);

  if (!open) return null;
  const main = featuredSections(nav);
  const shown = new Set(main.map((section) => section.href));
  const others = nav.flatMap((group) => group.items).filter((item) => !shown.has(item.href));
  const close = (): void => onOpenChange(false);
  return (
    <nav className='msheet' aria-label={t(locale, 'railLabel')}>
      <button className='hsearch' type='button' onClick={onSearch}>
        <SearchIcon />
        <span>{t(locale, 'searchPlaceholder')}</span>
      </button>
      <SectionTiles sections={main} path={path} onNavigate={close} />
      <ul className='mrows'>
        {others.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.href === path ? 'page' : undefined}
              onClick={close}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <LanguageSwitch locale={locale} />
    </nav>
  );
}
