import React, { useContext, useEffect, useRef, useState, type ClipboardEvent, type ReactNode } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/index.js';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, FormHelperText,
  FormLabel, Radio, RadioGroup, Stack, TextField, Typography
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { GET_BUG_FORM_OPTIONS } from '../gql/queries';
import { ADD_BUG_ATTACHMENTS, CREATE_BUG_ATTACHMENT_UPLOAD_URLS, REPORT_BUG } from '../gql/mutations';
import { BugSeverity, BugType } from '../gql/graphql';
import { detailFieldsFor, emptyReportForm, IMPORTANCE_CHOICES, NAME_MAX, reportable, toReportBugInput, validateReportForm, type ReportForm } from '../utils/bugReportForm';
import { effectiveMaxBytes, formatBytes, MAX_REPORT_FILES, uploadToPresigned, validateFiles } from '../utils/bugFiles';
import { BugFilesError, submitBugReport } from '../utils/submitBugReport';
import { APP_VERSION } from '../utils/appVersion';
import { bugActionError } from '../utils/bugErrors';
import { formatGqlError, isPermissionError } from '../utils/gqlError';
import { UserContext } from '../contexts/UserContext';
import { clearDraft, loadDraft, saveDraft } from '../utils/bugDraft';
import { filesFromClipboard } from '../utils/pastedFiles';

type Errors = Partial<Record<keyof ReportForm, string>>;

export const PASTE_AREA_TEXT = 'Paste images or screen captures here (click, then ⌘V / Ctrl+V)';

/** A focusable target for screenshot paste (A6). Clicking it focuses it, so the next ⌘V / Ctrl+V lands here. */
export function PasteArea({ disabled, onPasteFiles, existingNames = [] }: { disabled: boolean; onPasteFiles: (files: File[]) => void; existingNames?: readonly string[] }) {
  return (
    <Box
      tabIndex={disabled ? -1 : 0}
      role="region"
      aria-label={PASTE_AREA_TEXT}
      aria-disabled={disabled}
      onPaste={(e: ClipboardEvent) => {
        if (disabled) return;
        const pasted = filesFromClipboard(e.clipboardData, new Date(), existingNames, e.target);
        if (!pasted.length) return;
        e.preventDefault();
        e.stopPropagation();
        onPasteFiles(pasted);
      }}
      sx={{
        mt: 1, p: 2, textAlign: 'center', border: '2px dashed', borderColor: 'divider', borderRadius: 1, color: 'text.secondary',
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
        '&:focus-visible, &:focus': disabled ? undefined : { outline: '2px solid', outlineColor: 'primary.main', borderColor: 'primary.main' }
      }}
    >
      <Typography variant="body2">{PASTE_AREA_TEXT}</Typography>
    </Box>
  );
}

/** A2/A11: wipes the form and the draft; the label is "Clear/Reset". */
export function ClearResetButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return <Button onClick={onClick} disabled={disabled} sx={{ mr: 'auto' }}>Clear/Reset</Button>;
}

/** The form body, separated from Apollo so it renders in a static test (R2 field order). */
export function ReportBugFields({ form, errors, areas, subAreas, onChange, filesSlot, optionsError, onRetryOptions, disabled }: { onRetryOptions?: () => void; disabled?: boolean; optionsError?: string | null; filesSlot?: ReactNode; form: ReportForm; errors: Errors; areas: string[]; subAreas: string[]; onChange: (patch: Partial<ReportForm>) => void }) {
  const choices = IMPORTANCE_CHOICES[reportable(form.type)];
  return (
    <Stack spacing={2}>
      <fieldset disabled={disabled} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      <Stack spacing={2}>
      {optionsError && (
        <Alert severity="warning" action={onRetryOptions ? <Button color="inherit" size="small" onClick={onRetryOptions}>Retry</Button> : undefined}>
          Could not load the Area choices: {optionsError}
        </Alert>
      )}
      <FormControl error={!!errors.type} required>
        <FormLabel>Type</FormLabel>
        <RadioGroup row value={form.type} onChange={(e) => onChange({ type: e.target.value as BugType })}>
          <FormControlLabel value={BugType.Bug} control={<Radio />} label="Bug" />
          <FormControlLabel value={BugType.Feature} control={<Radio />} label="Feature" />
        </RadioGroup>
        {errors.type && <FormHelperText>{errors.type}</FormHelperText>}
      </FormControl>
      <TextField label="Name" required value={form.name} onChange={(e) => onChange({ name: e.target.value })} error={!!errors.name}
        helperText={errors.name ?? `${form.name.length}/${NAME_MAX}`} inputProps={{ maxLength: NAME_MAX }} fullWidth />
      <FormControl error={!!errors.importance} required>
        <FormLabel>Importance</FormLabel>
        <RadioGroup value={form.importance} onChange={(e) => onChange({ importance: e.target.value as BugSeverity })}>
          {choices.map((c) => <FormControlLabel key={c.value} value={c.value} control={<Radio size="small" />} label={c.label} />)}
        </RadioGroup>
        {errors.importance && <FormHelperText>{errors.importance}</FormHelperText>}
      </FormControl>
      <Autocomplete multiple disabled={disabled} options={areas} value={form.areas} onChange={(_e, v) => onChange({ areas: v })}
        renderTags={(v, getTagProps) => v.map((o, i) => <Chip size="small" label={o} {...getTagProps({ index: i })} key={o} />)}
        renderInput={(params) => <TextField {...params} label="Area" required error={!!errors.areas} helperText={errors.areas} />} />
      <Autocomplete multiple disabled={disabled} options={subAreas} value={form.subAreas} onChange={(_e, v) => onChange({ subAreas: v })}
        renderTags={(v, getTagProps) => v.map((o, i) => <Chip size="small" label={o} {...getTagProps({ index: i })} key={o} />)}
        renderInput={(params) => <TextField {...params} label="Sub-area" placeholder="Optional" />} />
      {detailFieldsFor(form.type).map((f) => (
        <React.Fragment key={f.key}>
          {f.key === 'workaround' && (
            <FormControlLabel label="Known Workaround?" control={<Checkbox checked={form.hasWorkaround} onChange={(e) => onChange({ hasWorkaround: e.target.checked })} />} />
          )}
          {/* A11: unticking only hides the field; its text stays in the form (and the draft) for a re-tick. */}
          {(f.key !== 'workaround' || form.hasWorkaround) && <TextField label={f.label} required={f.required} value={form[f.key]} onChange={(e) => onChange({ [f.key]: e.target.value } as Partial<ReportForm>)}
            error={!!errors[f.key]} helperText={errors[f.key]} multiline minRows={f.key === 'summary' ? 2 : 3} fullWidth />}
        </React.Fragment>
      ))}
      {filesSlot}
      <TextField label="Canvas Link/URL" value={form.canvasUrl} onChange={(e) => onChange({ canvasUrl: e.target.value })} error={!!errors.canvasUrl}
        helperText={errors.canvasUrl ?? 'The page this is about. Pre-filled with where you opened this from.'} fullWidth />
      </Stack>
      </fieldset>
    </Stack>
  );
}

/** The files part of the form; the paste area is locked while sending and after success (A6). */
export function FilesSection({ files, fileErrors, maxBytes, submitting, done, onPasteFiles, onAdd, onRemove }: { files: File[]; fileErrors: string[]; maxBytes: number; submitting: boolean; done: boolean; onPasteFiles: (f: File[]) => void; onAdd: (f: File[]) => void; onRemove: (i: number) => void }) {
  return (
    <Box>
    <Button component="label" variant="outlined" startIcon={<CloudUploadIcon />}>
      Attach files (optional)
      <input type="file" hidden multiple onChange={(e) => { onAdd(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
    </Button>
    <PasteArea disabled={submitting || done} onPasteFiles={onPasteFiles} existingNames={files.map((f) => f.name)} />
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
      Up to {MAX_REPORT_FILES}, each under {formatBytes(maxBytes)}. No programs or scripts. You can also paste screenshots.
    </Typography>
    {files.length > 0 && (
      <>
        <Stack direction="row" useFlexGap flexWrap="wrap" spacing={0.5} sx={{ mt: 0.5 }}>
          {files.map((f, i) => <Chip key={`${f.name}-${i}`} size="small" label={f.name} onDelete={submitting ? undefined : () => onRemove(i)} />)}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Attached files are kept until you reload the page.</Typography>
      </>
    )}
    {fileErrors.map((m) => <Typography key={m} variant="caption" color="error" sx={{ display: 'block' }}>{m}</Typography>)}
    </Box>
  );
}

export default function ReportBugDialog({ open, onClose, initialUrl, onSubmitted }: { open: boolean; onClose: () => void; initialUrl: string; onSubmitted?: () => void }) {
  const apollo = useApolloClient();
  // Drafts are per account so a shared browser never shows one user's draft to another. No sub (not signed in): one shared "anonymous" key.
  const sub = useContext(UserContext)?.userProps?.subject || 'anonymous';
  // Asked again on every open: an error from an earlier ask (a request that left before the sign-in token was ready) must not stick.
  const { data, error: optionsError, refetch: refetchOptions } = useQuery(GET_BUG_FORM_OPTIONS, { skip: !open, fetchPolicy: 'cache-and-network', notifyOnNetworkStatusChange: true });
  const [reportBug] = useMutation(REPORT_BUG);
  const [createUploadUrls] = useMutation(CREATE_BUG_ATTACHMENT_UPLOAD_URLS);
  const [addAttachments] = useMutation(ADD_BUG_ATTACHMENTS);
  const [form, setForm] = useState<ReportForm>(() => loadDraft(sub) ?? emptyReportForm(initialUrl));
  const [errors, setErrors] = useState<Errors>({});
  const [files, setFiles] = useState<File[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const savedBugId = useRef<string | null>(null);

  // Reopening keeps what was typed (the saved draft, else a fresh form pointing at this page) and the attached files; only transient
  // errors are cleared. A report already saved with files still to retry stays as it is, so it never files a second row.
  useEffect(() => {
    if (!open) return;
    setErrors({}); setFailure(null);
    if (!savedBugId.current && !done) setForm(loadDraft(sub) ?? emptyReportForm(initialUrl));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const options = data?.bugFormOptions;
  const maxBytes = effectiveMaxBytes(options?.maxUploadBytes);

  const updateForm = (patch: Partial<ReportForm>) => setForm((f) => {
    const next = { ...f, ...patch };
    if (!savedBugId.current) saveDraft(sub, next);
    return next;
  });

  const setFileList = (next: File[]) => {
    setFiles(next);
    setFileErrors(validateFiles(next, { maxCount: MAX_REPORT_FILES, maxBytes }));
  };
  const addFiles = (added: File[]) => setFileList([...files, ...added]);

  const onPaste = (e: ClipboardEvent) => {
    if (done || submitting) return;
    const pasted = filesFromClipboard(e.clipboardData, new Date(), files.map((f) => f.name), e.target);
    if (!pasted.length) return; // text paste goes through untouched
    e.preventDefault();
    addFiles(pasted);
  };
  // The paste area appends through the same rules; its own handler stops the event, so the dialog-level paste never sees it twice.
  const pasteIntoArea = (pasted: File[]) => { if (!done && !submitting) addFiles(pasted); };

  const startFresh = () => {
    clearDraft(sub);
    savedBugId.current = null;
    setForm(emptyReportForm(initialUrl)); setErrors({}); setFiles([]); setFileErrors([]); setFailure(null); setDone(false);
  };
  const close = () => {
    if (done) startFresh();
    onClose();
  };

  const submit = async () => {
    const e = validateReportForm(form);
    setErrors(e);
    if (Object.keys(e).length || fileErrors.length) return;
    setSubmitting(true); setFailure(null);
    try {
      const bugId = await submitBugReport({ input: toReportBugInput(form, { canvasVersion: APP_VERSION, userAgent: navigator.userAgent }), files, savedBugId: savedBugId.current }, {
        reportBug: async (input) => {
          const id = (await reportBug({ variables: { input } })).data?.reportBug?.id;
          if (id) { clearDraft(sub); savedBugId.current = id; } // saved: no keystroke re-saves the draft, and a reopen never offers the same report again
          return id;
        },
        createUploadUrls: async (id, fs) => {
          const meta = await createUploadUrls({ variables: { bugId: id, files: fs.map((f) => ({ filename: f.name, contentType: f.type || 'application/octet-stream', size: f.size })) } });
          return meta.data?.createBugAttachmentUploadUrls ?? [];
        },
        upload: uploadToPresigned,
        addAttachments: async (id, attachments) => { await addAttachments({ variables: { bugId: id, attachments } }); }
      });
      savedBugId.current = bugId;
      setDone(true);
      onSubmitted?.();
      // Best effort and outside the failure path: the report is saved either way. Only an active BugItems query is touched,
      // so there is no "unknown query" warning from pages that do not show the list.
      apollo.refetchQueries({ include: 'active', onQueryUpdated: (obs) => (obs.queryName === 'BugItems' ? obs.refetch() : false) }).catch(() => undefined);
    } catch (err: any) {
      if (err instanceof BugFilesError) {
        savedBugId.current = err.bugId;
        setFailure(`Your report was saved, but the files were not attached (${err.message}). Retry the files, or close and add them later.`);
      } else {
        setFailure(bugActionError(err, 'submit the report'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !submitting && close()} maxWidth="sm" fullWidth>
      <DialogTitle>Report a bug or idea</DialogTitle>
      <DialogContent dividers onPaste={onPaste}>
        {done ? (
          <Alert severity="success">Thanks — your report was sent. You can follow it on the Bugs page; we'll let you know when it's resolved.</Alert>
        ) : (
          <Stack spacing={2}>
            <ReportBugFields disabled={submitting} optionsError={optionsError ? formatGqlError(optionsError, 'the form options are unavailable.') : null} onRetryOptions={optionsError && !isPermissionError(optionsError) ? () => { refetchOptions().catch(() => undefined); } : undefined} form={form} errors={errors} areas={options?.areas ?? []} subAreas={options?.subAreas ?? []} onChange={updateForm}
              filesSlot={<FilesSection files={files} fileErrors={fileErrors} maxBytes={maxBytes} submitting={submitting} done={done} onPasteFiles={pasteIntoArea} onAdd={addFiles} onRemove={(i) => setFileList(files.filter((_, j) => j !== i))} />} />
            {failure && <Alert severity="error">{failure}</Alert>}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {!done && <ClearResetButton onClick={startFresh} disabled={submitting} />}
        <Button onClick={close} disabled={submitting}>{done ? 'Close' : 'Cancel'}</Button>
        {!done && <Button variant="contained" onClick={submit} disabled={submitting}>{submitting ? 'Sending…' : savedBugId.current ? 'Retry files' : 'Send report'}</Button>}
      </DialogActions>
    </Dialog>
  );
}
