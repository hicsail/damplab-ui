import { Autocomplete, FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import type { BugItem, BugType } from '../../gql/graphql';
import { ENV_LABEL, facetValues, FILTER_KEYS, IMPORTANCE_LABEL, STAFF_ONLY_FILTERS, STATUS_LABEL, TYPE_LABEL, type BugFilters, type FilterKey, type SortKey } from '../../utils/bugFilters';

const FILTER_LABEL: Record<FilterKey, string> = {
  status: 'Status', type: 'Type', importance: 'Importance', area: 'Area', subArea: 'Sub-area', owner: 'Owner', role: 'Reporter Role',
  env: 'Canvas Env', ver: 'Canvas Ver', group: 'Research Group'
};
const SORT_LABEL: Record<SortKey, string> = { reported: 'Reported on', updated: 'Last edited', importance: 'Importance', occurrences: 'Occurrences' };
const optionLabel = (key: FilterKey, v: string): string =>
  key === 'status' ? (STATUS_LABEL as Record<string, string>)[v] ?? v
  : key === 'importance' ? (IMPORTANCE_LABEL as Record<string, string>)[v] ?? v
  : key === 'env' ? (ENV_LABEL as Record<string, string>)[v] ?? v
  : key === 'type' ? (TYPE_LABEL[v as BugType] ?? v) : v;

export default function BugFilterBar({ items, filters, staff, onChange }: { items: BugItem[]; filters: BugFilters; staff: boolean; onChange: (f: BugFilters) => void }) {
  const keys = FILTER_KEYS.filter((k) => staff || !STAFF_ONLY_FILTERS.includes(k));
  const set = (key: FilterKey, values: string[]) => onChange({ ...filters, values: { ...filters.values, [key]: values } });
  return (
    <Stack spacing={1.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
        <TextField size="small" label="Search name, summary or reporter" value={filters.q} onChange={(e) => onChange({ ...filters, q: e.target.value })} sx={{ flex: 1 }} />
        <TextField size="small" select label="Sort by" value={filters.sort} onChange={(e) => onChange({ ...filters, sort: e.target.value as SortKey })} sx={{ minWidth: 160 }}>
          {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => <MenuItem key={k} value={k}>{SORT_LABEL[k]}</MenuItem>)}
        </TextField>
        <FormControlLabel control={<Switch checked={filters.mine} onChange={(e) => onChange({ ...filters, mine: e.target.checked })} />} label="Mine" />
      </Stack>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        {keys.map((key) => (
          <Autocomplete key={key} multiple size="small" sx={{ minWidth: 170 }} options={Array.from(new Set([...facetValues(items, key), ...filters.values[key]]))}
            value={filters.values[key]} getOptionLabel={(v) => optionLabel(key, v)} onChange={(_e, v) => set(key, v)}
            renderInput={(params) => <TextField {...params} label={FILTER_LABEL[key]} />} />
        ))}
      </Stack>
    </Stack>
  );
}
