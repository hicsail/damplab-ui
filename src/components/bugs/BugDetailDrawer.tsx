import { useState, type ClipboardEvent, type ReactNode } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Alert, Box, Button, Chip, CircularProgress, Divider, Drawer, IconButton, Link, Stack, TextField, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import Markdown from '../ReactMarkdown';
import { GET_BUG_ITEM, GET_BUG_FORM_OPTIONS } from '../../gql/queries';
import { ADD_BUG_COMMENT, CREATE_BUG_COMMENT_UPLOAD_URLS } from '../../gql/mutations';
import { BugType, type BugItemDetail } from '../../gql/graphql';
import { PERMISSIONS, usePermissions } from '../../hooks/usePermissions';
import { effectiveMaxBytes, MAX_COMMENT_FILES, uploadToPresigned, validateFiles } from '../../utils/bugFiles';
import { ENV_LABEL, formatBugDate, TYPE_LABEL } from '../../utils/bugFilters';
import { ImportanceChip, StatusChip } from './BugChips';
import { bugActionError } from '../../utils/bugErrors';
import { formatGqlError } from '../../utils/gqlError';
import { filesFromClipboard } from '../../utils/pastedFiles';

export const COMMENT_MAX = 10000;
const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i;
const when = (v?: string | null) => (v ? new Date(v).toLocaleString() : '—');

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="body2" component="div">{children || '—'}</Typography>
    </Box>
  );
}

/** Read-only apart from the comment box (R9). Pure, so it renders in a static test. */
export function BugDetailView({ detail, staff, commentBox }: { detail: BugItemDetail; staff: boolean; commentBox?: ReactNode }) {
  const i = detail.item;
  // A7: someone whose own report was merged into this row sees a summary only; the server withholds the rest.
  if (i.mergedParent) {
    return (
      <Stack spacing={2}>
        <Typography variant="h5">{i.name}</Typography>
        <Stack direction="row" spacing={1} alignItems="center"><StatusChip value={i.status} /></Stack>
        <Field label="Occurrences">{String(i.occurrences)}</Field>
        <Alert severity="info">Your report was merged into this one. Follow your own report for updates and comments.</Alert>
      </Stack>
    );
  }
  return (
    <Stack spacing={2}>
      <Typography variant="h5">{i.name}</Typography>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <StatusChip value={i.status} />
        <ImportanceChip value={i.importance} />
        {i.type && <Chip size="small" variant="outlined" label={TYPE_LABEL[i.type]} />}
        {i.isMine && <Chip size="small" color="primary" variant="outlined" label="Yours" />}
        {staff && i.notionUrl && (
          <Button size="small" href={i.notionUrl} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNewIcon fontSize="small" />}>Open in Notion</Button>
        )}
        {staff && i.clickupUrl && <Link href={i.clickupUrl} target="_blank" rel="noopener noreferrer" variant="caption">ClickUp card (archived)</Link>}
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5 }}>
        <Field label="Area">{[...(i.areas ?? []), ...(i.subAreas ?? [])].filter(Boolean).join(' · ')}</Field>
        <Field label="Owner">{i.owners.map((o) => o.name).join(', ')}</Field>
        <Field label="Reporter">{[i.reporterName, i.reporterRole].filter(Boolean).join(' · ')}</Field>
        <Field label="Reported on">{formatBugDate(i.reportedOn, '')}</Field>
        <Field label="Occurrences">{String(i.occurrences)}</Field>
        <Field label="Canvas">{[i.canvasEnv ? ENV_LABEL[i.canvasEnv] : null, i.canvasVersion].filter(Boolean).join(' · ')}</Field>
        {i.canvasUrl && <Field label="Page"><Link href={i.canvasUrl} target="_blank" rel="noopener noreferrer">{i.canvasUrl}</Link></Field>}
        {staff && i.researchGroups.length > 0 && <Field label="Research Group">{i.researchGroups.join(', ')}</Field>}
        {i.type === BugType.Bug && i.hasWorkaround != null && <Field label="Workaround">{i.hasWorkaround ? 'Yes' : 'No'}</Field>}
        {i.closedOn && <Field label="Closed on">{formatBugDate(i.closedOn)}</Field>}
      </Box>
      <Divider />
      {detail.bodyMarkdown ? <Markdown>{detail.bodyMarkdown}</Markdown> : <Typography color="text.secondary">No details.</Typography>}
      {detail.files.length > 0 && (
        <Stack spacing={1}>
          <Typography variant="subtitle2">Files</Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {detail.files.map((f) => (
              <Box key={f.url}>
                {IMAGE.test(f.name) && <Box component="img" src={f.url} alt={f.name} sx={{ maxWidth: 160, maxHeight: 120, borderRadius: 1, border: 1, borderColor: 'divider', display: 'block' }} />}
                <Link href={f.url} target="_blank" rel="noopener noreferrer" variant="caption">{f.name}</Link>
              </Box>
            ))}
          </Stack>
        </Stack>
      )}
      <Divider />
      <Typography variant="subtitle2">Comments ({detail.comments.length})</Typography>
      <Stack spacing={1.5}>
        {detail.comments.map((c) => (
          <Box key={c.id}>
            <Typography variant="caption" color="text.secondary">{c.author} · {when(c.createdAt)}</Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{c.text}</Typography>
            {c.files.map((f) => <Link key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" variant="caption" sx={{ display: 'block' }}>{f.name}</Link>)}
          </Box>
        ))}
      </Stack>
      {i.canComment ? commentBox : <Alert severity="info">{i.commentBlockedReason ?? 'Comment on this in Notion'}</Alert>}
    </Stack>
  );
}

/** The id ties the visible label to the textarea, so it is found by name (F13). */
export function CommentField({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <TextField id="bug-comment-body" label="Add a comment" multiline minRows={3} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} inputProps={{ maxLength: COMMENT_MAX }}
      helperText={`${value.length}/${COMMENT_MAX}`} fullWidth />
  );
}

function CommentBox({ id, onPosted }: { id: string; onPosted: () => void }) {
  const { data: options } = useQuery(GET_BUG_FORM_OPTIONS);
  const [createUrls] = useMutation(CREATE_BUG_COMMENT_UPLOAD_URLS);
  const [addComment] = useMutation(ADD_BUG_COMMENT);
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const maxBytes = effectiveMaxBytes(options?.bugFormOptions?.maxUploadBytes);

  const setFileList = (next: File[]) => { setFiles(next); setProblems(validateFiles(next, { maxCount: MAX_COMMENT_FILES, maxBytes })); };
  const onPaste = (e: ClipboardEvent) => {
    const pasted = filesFromClipboard(e.clipboardData, new Date(), files.map((f) => f.name), e.target);
    if (!pasted.length) return; // text paste goes through untouched
    e.preventDefault();
    setFileList([...files, ...pasted]);
  };

  const post = async () => {
    if (posting) return;
    setPosting(true); setError(null);
    try {
      let attachmentKeys: string[] = [];
      if (files.length) {
        const res = await createUrls({ variables: { id, files: files.map((f) => ({ filename: f.name, contentType: f.type || 'application/octet-stream', size: f.size })) } });
        const uploads = res.data?.createBugCommentUploadUrls ?? [];
        await uploadToPresigned(files, uploads);
        attachmentKeys = uploads.map((u: any) => u.key);
      }
      await addComment({ variables: { id, body: body.trim(), attachmentKeys } });
      setBody(''); setFiles([]); onPosted();
    } catch (e: any) {
      setError(bugActionError(e, 'post the comment'));
    } finally {
      setPosting(false);
    }
  };

  return (
    <CommentComposer body={body} files={files} posting={posting} problems={problems} error={error} onBody={setBody} onPick={(picked) => setFileList([...files, ...picked])}
      onRemove={(i) => setFileList(files.filter((_, j) => j !== i))} onPaste={onPaste} onPost={post} />
  );
}

/** Presentational half. While a comment posts, typing, pasting and removing files are locked: post() already captured the lists (F49). */
export function CommentComposer({ body, files, posting, problems, error, onBody, onPick, onRemove, onPaste, onPost }: {
  body: string; files: File[]; posting: boolean; problems: string[]; error: string | null;
  onBody: (v: string) => void; onPick: (files: File[]) => void; onRemove: (i: number) => void; onPaste: (e: ClipboardEvent) => void; onPost: () => void;
}) {
  return (
    <Stack spacing={1} onPaste={posting ? undefined : onPaste}>
      <CommentField value={body} onChange={onBody} disabled={posting} />
      <Stack direction="row" spacing={1} alignItems="center">
        <Button component="label" size="small" disabled={posting} startIcon={<AttachFileIcon />}>
          Attach (up to {MAX_COMMENT_FILES} per comment)
          <input type="file" hidden multiple onChange={(e) => { onPick(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
        </Button>
        {files.map((f, i) => <Chip key={`${f.name}-${i}`} size="small" label={f.name} onDelete={posting ? undefined : () => onRemove(i)} />)}
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" size="small" disabled={posting || !body.trim() || problems.length > 0} onClick={onPost}>{posting ? 'Posting…' : 'Comment'}</Button>
      </Stack>
      {problems.map((p) => <Typography key={p} variant="caption" color="error">{p}</Typography>)}
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}

/** Fetched live on every open, never from cache: Notion file URLs expire (R8). */
export default function BugDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = usePermissions();
  const { data, loading, error, refetch } = useQuery(GET_BUG_ITEM, { variables: { id }, skip: !id, fetchPolicy: 'network-only' });
  const detail: BugItemDetail | undefined = data?.bugItem;
  return (
    <Drawer anchor="right" open={!!id} onClose={onClose} PaperProps={{ sx: { width: { xs: '100%', sm: 600 }, p: 3 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}><IconButton aria-label="Close" onClick={onClose}><CloseIcon /></IconButton></Box>
      {loading && <CircularProgress />}
      {error && <Alert severity="warning">{formatGqlError(error, 'Could not load this report.')}</Alert>}
      {detail && id && <BugDetailView detail={detail} staff={can(PERMISSIONS.BugBacklogView)} commentBox={<CommentBox key={id} id={id} onPosted={() => refetch()} />} />}
    </Drawer>
  );
}
