import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client';
import { Alert, Button, IconButton, LinearProgress, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import BugReportIcon from '@mui/icons-material/BugReport';
import RefreshIcon from '@mui/icons-material/Refresh';
import { GET_BUG_FORM_OPTIONS, GET_BUG_ITEMS } from '../gql/queries';
import type { BugItem } from '../gql/graphql';
import { Can } from '../components/PermissionGate';
import { PERMISSIONS, usePermissions } from '../hooks/usePermissions';
import { useReportBug } from '../contexts/ReportBug';
import BugFilterBar from '../components/bugs/BugFilterBar';
import BugTable from '../components/bugs/BugTable';
import BugBoard from '../components/bugs/BugBoard';
import BugDetailDrawer from '../components/bugs/BugDetailDrawer';
import NotionStatusPanel from '../components/bugs/NotionStatusPanel';
import { formatGqlError } from '../utils/gqlError';
import { applyBugFilters, filtersToParams, parseBugFilters, VIEW_STORAGE_KEY, type BugFilters } from '../utils/bugFilters';

type View = 'table' | 'board';

/** What the Refresh button runs. A failed refetch is handled here; the page's error alert still shows it (F60). */
export async function refreshTracker(refetch: () => Promise<unknown>): Promise<void> {
  try { await refetch(); } catch { /* useQuery's error drives the alert below */ }
}

/** The one page for following bugs and ideas (R9). Rows are scoped server-side (R4); this filters in the browser. */
export default function Bugs() {
  const { can } = usePermissions();
  const staff = can(PERMISSIONS.BugBacklogView);
  const [params, setParams] = useSearchParams();
  const { data, loading, error, refetch } = useQuery(GET_BUG_ITEMS, { fetchPolicy: 'cache-and-network' });
  const { data: optionsData } = useQuery(GET_BUG_FORM_OPTIONS);
  const defaultEnv = staff ? optionsData?.bugFormOptions?.canvasEnv ?? null : null;
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_STORAGE_KEY) === 'board' ? 'board' : 'table'));
  const { openReport } = useReportBug();

  const items: BugItem[] = data?.bugItems ?? [];
  const filters = useMemo(() => parseBugFilters(params, { defaultEnv }), [params, defaultEnv]);
  const visible = useMemo(() => applyBugFilters(items, filters, { staff }), [items, filters, staff]);

  const setFilters = (f: BugFilters) => setParams(filtersToParams(f, { defaultEnv, keep: params }), { replace: true });
  const open = (id: string) => { const p = new URLSearchParams(params); p.set('id', id); setParams(p); };
  const chooseView = (v: View | null) => { if (!v) return; setView(v); localStorage.setItem(VIEW_STORAGE_KEY, v); };

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 1400 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Stack direction="row" spacing={1.5} alignItems="center">
          <BugReportIcon color="primary" />
          <Typography variant="h2">Bugs & Ideas</Typography>
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center">
          <ToggleButtonGroup size="small" exclusive value={view} onChange={(_e, v) => chooseView(v)}>
            <ToggleButton value="table">Table</ToggleButton>
            <ToggleButton value="board">Board</ToggleButton>
          </ToggleButtonGroup>
          <Tooltip title="Refresh"><IconButton onClick={() => refreshTracker(refetch)}><RefreshIcon /></IconButton></Tooltip>
          <Button variant="contained" startIcon={<BugReportIcon />} onClick={openReport}>Report</Button>
        </Stack>
      </Stack>
      <Typography color="text.secondary">
        {staff ? 'Every report and idea in the tracker. Edit them in Notion; here you can read and comment.' : 'The bugs and ideas you reported. Open one to see its progress or add a comment.'}
      </Typography>
      <Can permission={PERMISSIONS.BugBacklogView}><NotionStatusPanel onRetried={() => refetch()} /></Can>
      <BugFilterBar items={items} filters={filters} staff={staff} onChange={setFilters} />
      {loading && !data && <LinearProgress />}
      {error && <Alert severity="error">Could not load the tracker: {formatGqlError(error)}</Alert>}
      {view === 'table' ? <BugTable items={visible} staff={staff} onOpen={open} /> : <BugBoard items={visible} onOpen={open} />}
      <BugDetailDrawer id={params.get('id')} onClose={() => { const p = new URLSearchParams(params); p.delete('id'); setParams(p, { replace: true }); }} />
    </Stack>
  );
}
