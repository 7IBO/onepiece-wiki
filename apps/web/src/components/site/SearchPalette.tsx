'use client';
/**
 * The search palette (⌘K): as-you-type results from the same search as
 * the search page, gated at the reader's position on the server, so
 * nothing past it is ever sent. Arrows move, Enter opens, Escape
 * closes; « Tous les résultats » opens the search page.
 */
import { Dialog } from '@base-ui/react/dialog';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  type KeyboardEvent,
  type ReactElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type Locale, t } from '../../lib/chrome';
import { highlightRuns } from '../../lib/highlight';
import { groupHits, type PaletteAnswer } from '../../lib/palette';
import { CloseIcon, SearchIcon } from './icons';
import { startLoading } from './LoadingLine';
import { LoadLine } from './LoadLine';

type Props = {
  readonly locale: Locale;
  /** Whether the reader has given a position: the hints say « up to your position » only then. */
  readonly positioned: boolean;
  readonly open: boolean;
  readonly initialQuery: string;
  readonly onOpenChange: (open: boolean) => void;
};

function Highlighted(
  { text, query }: { readonly text: string; readonly query: string; },
): ReactElement {
  return (
    <>
      {highlightRuns(text, query).map((run) =>
        run.match
          ? <mark key={run.start}>{run.text}</mark>
          : <span key={run.start}>{run.text}</span>
      )}
    </>
  );
}

export function SearchPalette(
  { locale, positioned, open, initialQuery, onOpenChange }: Props,
): ReactElement {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [answer, setAnswer] = useState<PaletteAnswer | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (open) setQuery(initialQuery);
  }, [open, initialQuery]);

  useEffect(() => {
    const q = query.trim();
    if (!open || q === '') {
      setAnswer(null);
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setFailed(false);
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`search answered ${response.status}`);
          return await response.json() as PaletteAnswer;
        })
        .then((next) => {
          setAnswer(next);
          setSelected(0);
          setLoading(false);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setFailed(true);
          setLoading(false);
        });
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const hits = answer?.hits ?? [];
  const groups = useMemo(() => groupHits(hits), [hits]);
  const flat = useMemo(() => groups.flatMap((group) => group.hits), [groups]);
  const allHref = `/search?q=${encodeURIComponent(query.trim())}`;

  const go = (href: string): void => {
    onOpenChange(false);
    startLoading(href);
    router.push(href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((index) => (flat.length === 0 ? 0 : (index + 1) % flat.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((index) => (flat.length === 0 ? 0 : (index - 1 + flat.length) % flat.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const hit = flat[selected];
      if (hit !== undefined) go(hit.href);
      else if (query.trim() !== '') go(allHref);
    }
  };

  useEffect(() => {
    document.getElementById(`${listId}-${selected}`)?.scrollIntoView({ block: 'nearest' });
  }, [selected, listId]);

  const q = query.trim();
  let index = -1;
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className='scrim' />
        <Dialog.Popup className='palette' initialFocus={inputRef}>
          <Dialog.Title className='sr'>{t(locale, 'searchTitle')}</Dialog.Title>
          <div className='q'>
            <SearchIcon size={18} />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t(locale, 'searchPlaceholder')}
              role='combobox'
              aria-expanded={flat.length > 0}
              aria-controls={listId}
              aria-activedescendant={flat.length > 0 ? `${listId}-${selected}` : undefined}
              aria-autocomplete='list'
              autoComplete='off'
              spellCheck={false}
              enterKeyHint='search'
            />
            <Dialog.Close className='ibtn mob' aria-label={t(locale, 'close')}>
              <CloseIcon />
            </Dialog.Close>
          </div>
          <LoadLine on={loading} />
          <div className='res' id={listId} role='listbox' aria-label={t(locale, 'searchResults')}>
            {q === ''
              ? <p className='hint'>{t(locale, positioned ? 'searchHint' : 'searchHintAll')}</p>
              : null}
            {q !== '' && failed ? <p className='hint'>{t(locale, 'errorTitle')}</p> : null}
            {q !== '' && !failed && answer !== null && flat.length === 0
              ? (
                <p className='hint'>
                  {t(locale, positioned ? 'searchNoResult' : 'searchNoResultAll')}
                </p>
              )
              : null}
            {groups.map((group) => (
              <div key={group.label} role='group' aria-label={group.label}>
                <p className='grp' aria-hidden='true'>{group.label}</p>
                {group.hits.map((hit) => {
                  index += 1;
                  const mine = index;
                  return (
                    <Link
                      key={hit.id}
                      id={`${listId}-${mine}`}
                      href={hit.href}
                      className='opt'
                      role='option'
                      aria-selected={mine === selected}
                      data-sel={mine === selected ? '' : undefined}
                      onMouseMove={() => setSelected(mine)}
                      onClick={() => onOpenChange(false)}
                    >
                      <span className='n'>
                        <Highlighted text={hit.name} query={q} />
                      </span>
                      {hit.matched !== null || hit.secondary !== null
                        ? <span className='d'>{hit.matched ?? hit.secondary}</span>
                        : null}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
          <div className='foot'>
            {q === ''
              ? <span />
              : (
                <Link href={allHref} onClick={() => onOpenChange(false)}>
                  {t(locale, 'searchAll')}
                </Link>
              )}
            <span className='desk'>{t(locale, 'paletteKeys')}</span>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
