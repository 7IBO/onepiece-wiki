/** Flags of `bun run data-sync`. */

export type SyncArgs = {
  /** `behind`: every followed page behind Fandom, whenever it changed. */
  readonly scope: 'period' | 'behind';
  readonly write: boolean;
  readonly since: Date;
  readonly out: string | null;
};

const DAY = 86_400_000;
/** The wiki keeps its feed 90 days: past that, changes are missing and
 *  nothing says so. */
const MAX_DAYS = 85;

export function parseSyncArgs(argv: readonly string[], now: Date): SyncArgs {
  let since: Date | null = null;
  let out: string | null = null;
  const write = argv.includes('--write');
  // A page skipped by a period would be skipped for good once written.
  const behind = write || argv.includes('--behind');
  const valued = argv.filter((flag) => flag !== '--write' && flag !== '--behind');
  for (let i = 0; i < valued.length; i += 2) {
    const flag = valued[i];
    const value = valued[i + 1];
    if (flag !== '--days' && flag !== '--since' && flag !== '--out') {
      throw new Error(`unknown flag: ${flag}`);
    }
    if (value === undefined || value.startsWith('--')) throw new Error(`${flag} expects a value`);
    if (flag === '--out') {
      out = value;
      continue;
    }
    if (since !== null) throw new Error('give --days or --since, once');
    if (flag === '--days' && !/^\d+$/.test(value)) throw new Error('--days expects a whole number');
    since = flag === '--days' ? new Date(now.getTime() - Number(value) * DAY) : new Date(value);
  }
  if (behind && since !== null) throw new Error('--behind and --write take no period');
  const from = since ?? new Date(now.getTime() - (behind ? MAX_DAYS : 1) * DAY);
  const age = now.getTime() - from.getTime();
  if (!(age > 0 && age <= MAX_DAYS * DAY)) {
    throw new Error(`the period must start in the last ${MAX_DAYS} days`);
  }
  return { scope: behind ? 'behind' : 'period', write, since: from, out };
}
