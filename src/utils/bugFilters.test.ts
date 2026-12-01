import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BugSeverity, BugStatus, BugType, CanvasEnv, type BugItem } from '../gql/graphql';
import { formatBugDate, applyBugFilters, facetValues, filtersToParams, groupByStatus, parseBugFilters, STATUS_ORDER } from './bugFilters';

const item = (id: string, over: Partial<BugItem> = {}): BugItem => ({
  id, name: `Item ${id}`, status: BugStatus.Open, type: BugType.Bug, importance: BugSeverity.Minor, areas: ['Jobs'], subAreas: [], owners: [],
  reporterName: 'Pat', reporterRole: 'Client', researchGroups: [], canvasEnv: CanvasEnv.Staging, canvasVersion: 'v0.10.0', occurrences: 1,
  subItemIds: [], reportedOn: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', isMine: false, mergedParent: false, canComment: true, summary: null, ...over
});
const items = [
  item('a', { name: 'Invoice total wrong', importance: BugSeverity.Major, reportedOn: '2026-11-03T00:00:00Z', owners: [{ id: 'u', name: 'Dana' }] }),
  item('b', { status: BugStatus.Closed, canvasEnv: CanvasEnv.Prod, reportedOn: '2026-11-05T00:00:00Z', occurrences: 4, isMine: true }),
  item('c', { summary: 'the SOW pdf is blank', importance: BugSeverity.Blocker, reportedOn: '2026-11-04T00:00:00Z', subAreas: ['SOW'] })
];
const ids = (xs: BugItem[]) => xs.map((x) => x.id);

describe('bug filters (R9)', () => {
  it('defaults staff to the current env, and env=all lifts it (R4)', () => {
    const f = parseBugFilters(new URLSearchParams(''), { defaultEnv: 'STAGING' });
    expect(f.values.env).toEqual(['STAGING']);
    expect(ids(applyBugFilters(items, f, { staff: true }))).toEqual(['c', 'a']);
    const all = parseBugFilters(new URLSearchParams('env=all'), { defaultEnv: 'STAGING' });
    expect(ids(applyBugFilters(items, all, { staff: true }))).toEqual(['b', 'c', 'a']);
  });

  it('round-trips through the URL so a view can be linked', () => {
    const f = parseBugFilters(new URLSearchParams('status=OPEN,REVIEW&mine=1&q=sow&sort=importance&env=all'), { defaultEnv: 'STAGING' });
    expect(f).toMatchObject({ mine: true, q: 'sow', sort: 'importance' });
    expect(f.values.status).toEqual(['OPEN', 'REVIEW']);
    expect(filtersToParams(f, { defaultEnv: 'STAGING' }).toString()).toBe('status=OPEN%2CREVIEW&env=all&mine=1&q=sow&sort=importance');
    expect(filtersToParams(parseBugFilters(new URLSearchParams(''), { defaultEnv: 'STAGING' }), { defaultEnv: 'STAGING', keep: new URLSearchParams('id=p1') }).toString()).toBe('id=p1');
  });

  it('matches the Area filter when a row has any of its areas, and lists every area as a facet', () => {
    const multi = [item('m', { areas: ['Jobs', 'SOW'] }), item('n', { areas: ['Admin'] }), item('o', { areas: [] })];
    const f = (q: string) => parseBugFilters(new URLSearchParams(`${q}&env=all`), { defaultEnv: null });
    expect(ids(applyBugFilters(multi, f('area=SOW'), { staff: true }))).toEqual(['m']);
    expect(ids(applyBugFilters(multi, f('area=SOW,Admin'), { staff: true })).sort()).toEqual(['m', 'n']);
    expect(facetValues(multi, 'area')).toEqual(['Admin', 'Jobs', 'SOW']);
  });

  it('searches name, summary and reporter', () => {
    const f = parseBugFilters(new URLSearchParams('q=SOW&env=all'), { defaultEnv: null });
    expect(ids(applyBugFilters(items, f, { staff: true }))).toEqual(['c']);
  });

  it('sorts by importance, then most recent', () => {
    const f = parseBugFilters(new URLSearchParams('sort=importance&env=all'), { defaultEnv: null });
    expect(ids(applyBugFilters(items, f, { staff: true }))).toEqual(['c', 'a', 'b']);
    const occ = parseBugFilters(new URLSearchParams('sort=occurrences&env=all'), { defaultEnv: null });
    expect(ids(applyBugFilters(items, occ, { staff: true }))[0]).toBe('b');
  });

  it('ignores staff-only filters for everyone else', () => {
    const f = parseBugFilters(new URLSearchParams('owner=Dana&env=PROD'), { defaultEnv: null });
    expect(ids(applyBugFilters(items, f, { staff: false }))).toEqual(['b', 'c', 'a']);
    expect(ids(applyBugFilters(items, f, { staff: true }))).toEqual([]);
  });

  it('filters Mine and multi-valued fields', () => {
    expect(ids(applyBugFilters(items, parseBugFilters(new URLSearchParams('mine=1'), { defaultEnv: null }), { staff: false }))).toEqual(['b']);
    expect(ids(applyBugFilters(items, parseBugFilters(new URLSearchParams('subArea=SOW'), { defaultEnv: null }), { staff: false }))).toEqual(['c']);
    expect(facetValues(items, 'owner')).toEqual(['Dana']);
  });

  it('groups the board by status in database order', () => {
    expect(STATUS_ORDER).toEqual([BugStatus.Open, BugStatus.OnHold, BugStatus.InProgress, BugStatus.Blocked, BugStatus.Review, BugStatus.Closed]);
    const g = groupByStatus(items);
    expect(ids(g[BugStatus.Open])).toEqual(['a', 'c']);
    expect(ids(g[BugStatus.Closed])).toEqual(['b']);
    expect(g[BugStatus.Review]).toEqual([]);
  });
});

describe('formatBugDate', () => {
  const prev = process.env.TZ;
  beforeAll(() => { process.env.TZ = 'America/New_York'; });
  afterAll(() => { process.env.TZ = prev; });
  it('shows a date-only string as that calendar day, west of UTC', () => {
    expect(formatBugDate('2026-11-17')).toBe(new Date(2026, 10, 17).toLocaleDateString());
  });
  it('shows the UTC calendar day of a Notion date serialized as UTC midnight, west of UTC', () => {
    expect(formatBugDate('2026-11-17T00:00:00.000Z')).toBe(new Date(2026, 10, 17).toLocaleDateString());
  });
  it('returns the fallback for empty values', () => {
    expect(formatBugDate(null)).toBe('—');
    expect(formatBugDate('', '')).toBe('');
  });
});
