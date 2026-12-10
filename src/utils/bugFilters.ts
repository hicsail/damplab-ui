import { BugSeverity, BugStatus, BugType, CanvasEnv, type BugItem } from '../gql/graphql';

export const STATUS_ORDER: BugStatus[] = [
  BugStatus.Triaging, BugStatus.NeedsClarification, BugStatus.Open, BugStatus.Queued, BugStatus.InProgress, BugStatus.InReview, BugStatus.Duplicate, BugStatus.Canceled, BugStatus.Completed
];
export const STATUS_LABEL: Record<BugStatus, string> = {
  [BugStatus.Triaging]: 'Triaging', [BugStatus.Queued]: 'Queued',
  [BugStatus.Open]: 'Open', [BugStatus.NeedsClarification]: 'Needs Clarification', [BugStatus.InProgress]: 'In Progress',
  [BugStatus.InReview]: 'In Review', [BugStatus.Duplicate]: 'Duplicate', [BugStatus.Canceled]: 'Canceled', [BugStatus.Completed]: 'Completed'
};
export const TYPE_LABEL: Record<BugType, string> = { [BugType.Bug]: 'Bug', [BugType.Feature]: 'Feature', [BugType.Other]: 'Other' };
export const IMPORTANCE_LABEL: Record<BugSeverity, string> = {
  [BugSeverity.Blocker]: 'Blocker', [BugSeverity.Major]: 'Major', [BugSeverity.Minor]: 'Minor', [BugSeverity.Cosmetic]: 'Cosmetic'
};
const IMPORTANCE_RANK: Record<string, number> = { BLOCKER: 0, MAJOR: 1, MINOR: 2, COSMETIC: 3 };
export const ENV_LABEL: Record<CanvasEnv, string> = { [CanvasEnv.Prod]: 'Prod', [CanvasEnv.Staging]: 'Staging' };

export type SortKey = 'reported' | 'updated' | 'importance' | 'occurrences';
export type FilterKey = 'status' | 'type' | 'importance' | 'area' | 'subArea' | 'owner' | 'role' | 'env' | 'ver' | 'group';
export const FILTER_KEYS: FilterKey[] = ['status', 'type', 'importance', 'area', 'subArea', 'owner', 'role', 'env', 'ver', 'group'];
export const STAFF_ONLY_FILTERS: FilterKey[] = ['owner', 'group', 'env'];
export const SORT_KEYS: SortKey[] = ['reported', 'updated', 'importance', 'occurrences'];
export const VIEW_STORAGE_KEY = 'bugs.view';

export interface BugFilters { values: Record<FilterKey, string[]>; mine: boolean; q: string; sort: SortKey }

/** The values an item has for a filter key (multi-valued fields return several). */
function valuesOf(item: BugItem, key: FilterKey): string[] {
  switch (key) {
    case 'status': return [item.status];
    case 'type': return item.type ? [item.type] : [];
    case 'importance': return item.importance ? [item.importance] : [];
    case 'area': return item.areas;
    case 'subArea': return item.subAreas;
    case 'owner': return item.owners.map((o) => o.name);
    case 'role': return item.reporterRole ? [item.reporterRole] : [];
    case 'env': return item.canvasEnv ? [item.canvasEnv] : [];
    case 'ver': return item.canvasVersion ? [item.canvasVersion] : [];
    case 'group': return item.researchGroups;
  }
}

export function parseBugFilters(params: URLSearchParams, opts: { defaultEnv: string | null }): BugFilters {
  const values = Object.fromEntries(FILTER_KEYS.map((k) => [k, (params.get(k) ?? '').split(',').map((s) => s.trim()).filter(Boolean)])) as Record<FilterKey, string[]>;
  // An old link's status (REVIEW, CLOSED, ...) is no longer a BugStatus: drop it rather than filter everything out.
  values.status = values.status.filter((s) => STATUS_ORDER.includes(s as BugStatus));
  const rawEnv = params.get('env');
  if (rawEnv === 'all') values.env = [];
  else if (rawEnv === null && opts.defaultEnv) values.env = [opts.defaultEnv];
  const sort = params.get('sort') as SortKey;
  return { values, mine: params.get('mine') === '1', q: params.get('q') ?? '', sort: SORT_KEYS.includes(sort) ? sort : 'reported' };
}

export function filtersToParams(f: BugFilters, opts: { defaultEnv: string | null; keep?: URLSearchParams }): URLSearchParams {
  const p = new URLSearchParams(opts.keep ?? undefined);
  for (const k of FILTER_KEYS) p.delete(k);
  ['mine', 'q', 'sort'].forEach((k) => p.delete(k));
  for (const k of FILTER_KEYS) {
    if (k === 'env') {
      const isDefault = opts.defaultEnv ? f.values.env.length === 1 && f.values.env[0] === opts.defaultEnv : f.values.env.length === 0;
      if (!isDefault) p.set('env', f.values.env.length ? f.values.env.join(',') : 'all');
      continue;
    }
    if (f.values[k].length) p.set(k, f.values[k].join(','));
  }
  if (f.mine) p.set('mine', '1');
  if (f.q) p.set('q', f.q);
  if (f.sort !== 'reported') p.set('sort', f.sort);
  return p;
}

export function facetValues(items: BugItem[], key: FilterKey): string[] {
  return Array.from(new Set(items.flatMap((i) => valuesOf(i, key)))).sort((a, b) => a.localeCompare(b));
}

const time = (v?: string | null) => (v ? new Date(v).getTime() : 0);

export function applyBugFilters(items: BugItem[], f: BugFilters, opts: { staff: boolean }): BugItem[] {
  const q = f.q.trim().toLowerCase();
  const active = FILTER_KEYS.filter((k) => f.values[k].length && (opts.staff || !STAFF_ONLY_FILTERS.includes(k)));
  const kept = items.filter((i) => {
    if (f.mine && !i.isMine) return false;
    for (const k of active) if (!valuesOf(i, k).some((v) => f.values[k].includes(v))) return false;
    if (q && ![i.name, i.summary, i.reporterName].filter(Boolean).join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  const reported = (i: BugItem) => time(i.reportedOn) || time(i.updatedAt);
  const byReported = (a: BugItem, b: BugItem) => reported(b) - reported(a);
  const cmp: Record<SortKey, (a: BugItem, b: BugItem) => number> = {
    reported: byReported,
    updated: (a, b) => time(b.updatedAt) - time(a.updatedAt),
    importance: (a, b) => (IMPORTANCE_RANK[a.importance ?? ''] ?? 9) - (IMPORTANCE_RANK[b.importance ?? ''] ?? 9) || byReported(a, b),
    occurrences: (a, b) => b.occurrences - a.occurrences || byReported(a, b)
  };
  return [...kept].sort(cmp[f.sort]);
}

export function groupByStatus(items: BugItem[]): Record<BugStatus, BugItem[]> {
  const out = Object.fromEntries(STATUS_ORDER.map((s) => [s, [] as BugItem[]])) as Record<BugStatus, BugItem[]>;
  for (const i of items) (out[i.status] ?? out[BugStatus.Open]).push(i);
  return out;
}

/** Format a Notion date column (`Reported on`, `Closed on`) for display. These are calendar dates, not instants:
 *  the backend sends either "YYYY-MM-DD" or a DateTime at UTC midnight, and both must show that same day in any
 *  timezone. So the calendar day is read in UTC (date-only is built locally), never shifted by the viewer's zone. */
export function formatBugDate(v?: string | null, fallback = '—'): string {
  if (!v) return fallback;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? fallback : d.toLocaleDateString(undefined, { timeZone: 'UTC' });
}
