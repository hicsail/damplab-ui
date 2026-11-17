import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/index.js';
import {
  Alert, Autocomplete, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, FormHelperText,
  FormLabel, MenuItem, Radio, RadioGroup, Stack, TextField, Typography
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { GET_BUG_FORM_OPTIONS } from '../gql/queries';
import { ADD_BUG_ATTACHMENTS, CREATE_BUG_ATTACHMENT_UPLOAD_URLS, REPORT_BUG } from '../gql/mutations';
import { BugSeverity, BugType } from '../gql/graphql';
import { detailFieldsFor, emptyReportForm, IMPORTANCE_CHOICES, NAME_MAX, toReportBugInput, validateReportForm, type ReportForm } from '../utils/bugReportForm';
import { effectiveMaxBytes, formatBytes, MAX_REPORT_FILES, uploadToPresigned, validateFiles } from '../utils/bugFiles';
import { BugFilesError, submitBugReport } from '../utils/submitBugReport';
import { APP_VERSION } from '../utils/appVersion';
import { bugActionError } from '../utils/bugErrors';
import { formatGqlError } from '../utils/gqlError';

type Errors = Partial<Record<keyof ReportForm, string>>;

/** The form body, separated from Apollo so it renders in a static test (R2 field order). */
export function ReportBugFields({ form, errors, areas, subAreas, onChange, filesSlot, optionsError }: { optionsError?: string | null; filesSlot?: ReactNode; form: ReportForm; errors: Errors; areas: string[]; subAreas: string[]; onChange: (patch: Partial<ReportForm>) => void }) {
  const choices = IMPORTANCE_CHOICES[(form.type || BugType.Bug) as BugType];
  return (
    <Stack spacing={2}>
      {optionsError && <Alert severity="warning">Could not load the Area choices: {optionsError}</Alert>}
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
      <TextField select label="Area" required value={form.area} onChange={(e) => onChange({ area: e.target.value })} error={!!errors.area} helperText={errors.area} fullWidth>
        {areas.map((a) => <MenuItem key={a} value={a}>{a}</MenuItem>)}
      </TextField>
      <Autocomplete multiple options={subAreas} value={form.subAreas} onChange={(_e, v) => onChange({ subAreas: v })}
        renderTags={(v, getTagProps) => v.map((o, i) => <Chip size="small" label={o} {...getTagProps({ index: i })} key={o} />)}
        renderInput={(params) => <TextField {...params} label="Sub-area" placeholder="Optional" />} />
      {detailFieldsFor(form.type).map((f) => (
        <TextField key={f.key} label={f.label} required={f.required} value={form[f.key]} onChange={(e) => onChange({ [f.key]: e.target.value } as Partial<ReportForm>)}
          error={!!errors[f.key]} helperText={errors[f.key]} multiline minRows={f.key === 'summary' ? 2 : 3} fullWidth />
      ))}
      {filesSlot}
      <TextField label="Canvas Link/URL" value={form.canvasUrl} onChange={(e) => onChange({ canvasUrl: e.target.value })} error={!!errors.canvasUrl}
        helperText={errors.canvasUrl ?? 'The page this is about. Pre-filled with where you opened this from.'} fullWidth />
    </Stack>
  );
}

export default function ReportBugDialog({ open, onClose, initialUrl, onSubmitted }: { open: boolean; onClose: () => void; initialUrl: string; onSubmitted?: () => void }) {
  const apollo = useApolloClient();
  const { data, error: optionsError } = useQuery(GET_BUG_FORM_OPTIONS, { skip: !open });
  const [reportBug] = useMutation(REPORT_BUG);
  const [createUploadUrls] = useMutation(CREATE_BUG_ATTACHMENT_UPLOAD_URLS);
  const [addAttachments] = useMutation(ADD_BUG_ATTACHMENTS);
  const [form, setForm] = useState<ReportForm>(() => emptyReportForm(initialUrl));
  const [errors, setErrors] = useState<Errors>({});
  const [files, setFiles] = useState<File[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const savedBugId = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(emptyReportForm(initialUrl)); setErrors({}); setFiles([]); setFileErrors([]); setFailure(null); setDone(false); savedBugId.current = null;
    }
  }, [open, initialUrl]);

  const options = data?.bugFormOptions;
  const maxBytes = effectiveMaxBytes(options?.maxUploadBytes);

  const pickFiles = (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    setFiles(picked);
    setFileErrors(validateFiles(picked, { maxCount: MAX_REPORT_FILES, maxBytes }));
  };

  const submit = async () => {
    const e = validateReportForm(form);
    setErrors(e);
    if (Object.keys(e).length || fileErrors.length) return;
    setSubmitting(true); setFailure(null);
    try {
      const bugId = await submitBugReport({ input: toReportBugInput(form, { canvasVersion: APP_VERSION, userAgent: navigator.userAgent }), files, savedBugId: savedBugId.current }, {
        reportBug: async (input) => (await reportBug({ variables: { input } })).data?.reportBug?.id,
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
    <Dialog open={open} onClose={() => !submitting && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>Report a bug or idea</DialogTitle>
      <DialogContent dividers>
        {done ? (
          <Alert severity="success">Thanks — your report was sent. You can follow it on the Bugs page; we'll let you know when it's resolved.</Alert>
        ) : (
          <Stack spacing={2}>
            <ReportBugFields optionsError={optionsError ? formatGqlError(optionsError, 'the form options are unavailable.') : null} form={form} errors={errors} areas={options?.areas ?? []} subAreas={options?.subAreas ?? []} onChange={(p) => setForm((f) => ({ ...f, ...p }))}
              filesSlot={(
                <Box>
                <Button component="label" variant="outlined" startIcon={<CloudUploadIcon />}>
                  Attach files (optional)
                  <input type="file" hidden multiple onChange={(e) => pickFiles(e.target.files)} />
                </Button>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  {files.length ? `${files.length} file${files.length > 1 ? 's' : ''} selected. ` : ''}Up to {MAX_REPORT_FILES}, each under {formatBytes(maxBytes)}. No programs or scripts.
                </Typography>
                {fileErrors.map((m) => <Typography key={m} variant="caption" color="error" sx={{ display: 'block' }}>{m}</Typography>)}
                </Box>
              )} />
            {failure && <Alert severity="error">{failure}</Alert>}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>{done ? 'Close' : 'Cancel'}</Button>
        {!done && <Button variant="contained" onClick={submit} disabled={submitting}>{submitting ? 'Sending…' : savedBugId.current ? 'Retry files' : 'Send report'}</Button>}
      </DialogActions>
    </Dialog>
  );
}
