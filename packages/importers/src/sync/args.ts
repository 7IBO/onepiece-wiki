/** Flags of `bun run data-sync`. */

export type SyncArgs = { readonly since: Date; readonly out: string | null; };

const DAY = 86_400_000;
/** The wiki keeps its feed 90 days: past that, changes are missing and
 *  nothing says so. */
const MAX_DAYS = 85;

export function parseSyncArgs(argv: readonly string[], now: Date): SyncArgs {
  let since: Date | null = null;
  let out: string | null = null;
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1];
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
  const from = since ?? new Date(now.getTime() - DAY);
  const age = now.getTime() - from.getTime();
  if (!(age > 0 && age <= MAX_DAYS * DAY)) {
    throw new Error(`the period must start in the last ${MAX_DAYS} days`);
  }
  return { since: from, out };
}
