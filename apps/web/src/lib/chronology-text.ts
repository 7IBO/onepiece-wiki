import { type Locale, tf } from './chrome';

export type SpanAxis = 'manga' | 'anime';
export type SpanParts = { readonly from: number; readonly to: number | null; };

function closed(span: SpanParts, axis: SpanAxis, locale: Locale): string {
  if (span.to === null || span.to === span.from) {
    return tf(locale, axis === 'manga' ? 'chapterShort' : 'episodeShort', { n: span.from });
  }
  return tf(locale, axis === 'manga' ? 'spanChapters' : 'spanEpisodes', {
    from: span.from,
    to: span.to,
  });
}

function since(span: SpanParts, axis: SpanAxis, locale: Locale): string {
  return tf(locale, axis === 'manga' ? 'sinceChapter' : 'sinceEpisode', { n: span.from });
}

/**
 * An arc's spans as the row reads them, one piece per axis: a span that
 * is not over says only where it started, so « ep. 890 » never reads as
 * a single episode. Two open spans join into one phrase.
 */
export function spanPieces(
  locale: Locale,
  axis: SpanAxis,
  main: SpanParts,
  other: SpanParts | null,
): readonly string[] {
  const second: SpanAxis = axis === 'manga' ? 'anime' : 'manga';
  if (main.to === null && other !== null && other.to === null) {
    return [
      axis === 'manga'
        ? tf(locale, 'sinceChapterEpisode', { ch: main.from, ep: other.from })
        : tf(locale, 'sinceEpisodeChapter', { ep: main.from, ch: other.from }),
    ];
  }
  const first = main.to === null ? since(main, axis, locale) : closed(main, axis, locale);
  if (other === null) return [first];
  return [first, other.to === null ? since(other, second, locale) : closed(other, second, locale)];
}
