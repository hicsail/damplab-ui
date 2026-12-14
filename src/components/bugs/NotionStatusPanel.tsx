import { useState } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client';
import { Alert, Box, Button, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import type { BugReport, BugTrackerStatus } from '../../gql/graphql';
import { GET_BUG_REPORTS_PENDING_NOTION, GET_BUG_TRACKER_STATUS } from '../../gql/queries';
import { RETRY_BUG_TO_NOTION } from '../../gql/mutations';
import { bugActionError } from '../../utils/bugErrors';
import { formatGqlError } from '../../utils/gqlError';

type Pending = Pick<BugReport, 'id' | 'name' | 'reporterName' | 'createdAt'> & Partial<Pick<BugReport, 'notionFilesPending' | 'attachments'>>;
const keyFileName = (key: string): string => (key.split('/').pop() ?? key).trim() || key;
const filesNote = (r: Pending): string => {
  const keys = r.notionFilesPending ?? [];
  if (!keys.length) return '';
  const names = keys.map((k) => r.attachments?.find((a) => a?.key === k)?.filename || keyFileName(k));
  return ` · ${keys.length} file${keys.length === 1 ? '' : 's'} not copied to Notion: ${names.join(', ')}`;
};
const ability = (probe: BugTrackerStatus | null, ok?: boolean) => (probe ? (ok ? 'ok' : 'failed') : 'not tested');

/** Presentational half: R13 "not connected", R3 "Not fully in Notion" (no row, or files not copied) with Retry, D4 "Run write test". */
export function NotionStatusView({ status, probe, pending, probing, retrying, error, statusError, pendingError, onRunProbe, onRetry }: {
  status?: (Pick<BugTrackerStatus, 'configured' | 'error'> & Partial<Pick<BugTrackerStatus, 'statusMismatches' | 'missingProperties'>>) | null;
  probe: BugTrackerStatus | null;
  pending: Pending[];
  probing: boolean;
  retrying: boolean;
  error: string | null;
  statusError?: string | null;
  pendingError?: string | null;
  onRunProbe: () => void;
  onRetry: (id: string) => void;
}) {
  return (
    <Stack spacing={1.5}>
      {statusError && <Alert severity="warning">Could not check the Notion connection: {statusError}</Alert>}
      {pendingError && <Alert severity="warning">Could not load the reports not fully in Notion, so this list may be incomplete: {pendingError}</Alert>}
      {status && !status.configured && (
        <Alert severity="info">
          The bug tracker isn't connected to Notion yet. Reports are still saved in Canvas. Set NOTION_API_TOKEN, NOTION_BUG_DATA_SOURCE_ID and CANVAS_ENV on the backend.
        </Alert>
      )}
      {status?.configured && status.error && <Alert severity="warning">Notion: {status.error}</Alert>}
      {status?.configured && (
        <Box>
          <Button size="small" disabled={probing} onClick={onRunProbe}>Run write test</Button>
          <Typography variant="caption" sx={{ ml: 1 }}>
            Create a row: {ability(probe, probe?.canInsert)} · Comment: {ability(probe, probe?.canComment)}{probe?.error ? ` — ${probe.error}` : ''}
          </Typography>
        </Box>
      )}
      {!!status?.missingProperties?.length && (
        <Alert severity="warning" icon={false}>
          <Typography variant="subtitle2">Missing columns ({status.missingProperties.length})</Typography>
          <List dense disablePadding>
            {status.missingProperties.map((name) => <ListItem key={name} disableGutters><ListItemText primary={name} /></ListItem>)}
          </List>
        </Alert>
      )}
      {!!status?.statusMismatches?.length && (
        <Alert severity="warning" icon={false}>
          <Typography variant="subtitle2">Status mismatch ({status.statusMismatches.length})</Typography>
          <List dense disablePadding>
            {status.statusMismatches.map((line) => <ListItem key={line} disableGutters><ListItemText primary={line} /></ListItem>)}
          </List>
        </Alert>
      )}
      {pending.length > 0 && (
        <Alert severity="warning" icon={false}>
          <Typography variant="subtitle2">Not fully in Notion ({pending.length})</Typography>
          <List dense>
            {pending.map((r) => (
              <ListItem key={r.id} secondaryAction={<Button size="small" disabled={retrying} onClick={() => onRetry(r.id)}>Retry</Button>}>
                <ListItemText primary={r.name} secondary={`${r.reporterName ?? 'Unknown'} · ${new Date(r.createdAt).toLocaleString()}${filesNote(r)}`} />
              </ListItem>
            ))}
          </List>
        </Alert>
      )}
      {/* Outside the list: a refused Retry's list may refetch empty (F55). */}
      {error && <Typography color="error" variant="caption">{error}</Typography>}
    </Stack>
  );
}

/**
 * One Retry, as the panel runs it (F55). Whether the server resolved or refused, the list is refetched and the page
 * told: a refused Retry may still have copied some files, and the list must stop naming them. The refusal is set
 * first and stays; a failed refetch never replaces it (the query's own error warns about that). The page's own refetch
 * (onRetried) is awaited and a failure dropped here (F58): the page's query shows its error, and nothing is left unhandled.
 */
export async function retryThenRefresh({ retry, refetch, onRetried, setError }: {
  retry: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
  onRetried: () => void | Promise<unknown>;
  setError: (message: string | null) => void;
}): Promise<void> {
  setError(null);
  try { await retry(); }
  catch (e) { setError(bugActionError(e, 'retry this report', '')); }
  finally {
    await refetch().catch(() => undefined);
    try { await onRetried(); } catch { /* the page's query shows its own error */ }
  }
}

/** Staff only; Bugs.tsx wraps it in <Can permission={PERMISSIONS.BugBacklogView}>. */
export default function NotionStatusPanel({ onRetried }: { onRetried: () => void | Promise<unknown> }) {
  const client = useApolloClient();
  // The page's own status query never sets probeWrites: a write test creates a row in the shared Notion database,
  // so it runs as a one-off query below and must not become variables that a later refetch would reuse.
  const { data, error: statusError } = useQuery(GET_BUG_TRACKER_STATUS);
  const pending = useQuery(GET_BUG_REPORTS_PENDING_NOTION, { fetchPolicy: 'network-only' });
  const [retry, { loading: retrying }] = useMutation(RETRY_BUG_TO_NOTION);
  const [probe, setProbe] = useState<BugTrackerStatus | null>(null);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runWriteTest = async () => {
    setProbing(true);
    try {
      const res = await client.query({ query: GET_BUG_TRACKER_STATUS, variables: { probeWrites: true }, fetchPolicy: 'network-only' });
      setProbe(res.data?.bugTrackerStatus ?? null);
    } catch (e) {
      setProbe({ configured: true, reachable: false, canRead: false, canInsert: false, canComment: false, missingProperties: [], statusMismatches: [], error: formatGqlError(e, 'Write test failed') });
    } finally {
      setProbing(false);
    }
  };
  const retryOne = (id: string) => retryThenRefresh({ retry: () => retry({ variables: { bugReportId: id } }), refetch: () => pending.refetch(), onRetried, setError });

  return (
    <NotionStatusView status={data?.bugTrackerStatus} probe={probe} pending={pending.data?.bugReportsPendingNotion ?? []}
      probing={probing} retrying={retrying} error={error}
      statusError={statusError ? formatGqlError(statusError) : null} pendingError={pending.error ? formatGqlError(pending.error) : null} onRunProbe={runWriteTest} onRetry={retryOne} />
  );
}
