import { useMemo, useState } from 'react';
import { Alert, Button, Stack, TextField } from '@mui/material';
import { useNavigate } from 'react-router';
import { useQuery } from '@apollo/client';
import { GET_PARAMETER_SETS } from '../../gql/queries';
import { setRefsFrom } from '../../utils/serviceParameters';
import ParameterListEditor from './parameters/ParameterListEditor';
import { EditableParameter, withDragKeys } from './parameters/parameterSave';
import { ReadOnlyFieldset } from '../ReadOnlyFieldset';
import { lockedDragKeys, parameterSetPayload, savedIdsByDragKey } from './parameterSetForm';

export interface ParameterSetEditorProps {
  initial?: { id?: string; name: string; description?: string | null; parameters: any[] };
  /** True on the edit page: parameters loaded from the server keep their id (pin 2). */
  lockSavedIds: boolean;
  canWrite: boolean;
  saving: boolean;
  saveLabel: string;
  /**
   * Resolves with the parameter list the server saved, once the save has gone through. The editor then
   * locks those parameters under the ids the server stored, so a later save never re-mints them.
   */
  onSave: (payload: { name: string; description: string | null; parameters: any[] }) => void | Promise<unknown>;
  extraActions?: React.ReactNode;
  errorMessage?: string | null;
}

/** Shared by AdminNewParameterSet and AdminEditParameterSet (pins 1, 2, 8). */
export default function ParameterSetEditor({
  initial,
  lockSavedIds,
  canWrite,
  saving,
  saveLabel,
  onSave,
  extraActions,
  errorMessage
}: ParameterSetEditorProps) {
  const navigate = useNavigate();
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [parameters, setParameters] = useState<EditableParameter[]>(() => withDragKeys(initial?.parameters ?? []));
  const [localError, setLocalError] = useState<string | null>(null);
  // What was loaded is locked; a parameter added in this session is not, until a save of it goes through.
  const [locked, setLocked] = useState<ReadonlySet<string>>(() => (lockSavedIds ? lockedDragKeys(parameters) : new Set<string>()));
  const isIdLocked = (p: EditableParameter) => locked.has(p._dragKey);
  // Every set, so a "Show only if" can name a parameter of another set ("Set"."Parameter").
  const { data: setsData } = useQuery(GET_PARAMETER_SETS, { fetchPolicy: 'cache-and-network' });
  const conditionContext = useMemo(() => ({ setId: initial?.id, sets: setRefsFrom(setsData, { withParameters: true }) }), [initial?.id, setsData]);

  const handleSave = async () => {
    // Same predicate passed to ParameterListEditor below, so a new parameter
    // colliding with a saved id is the one renamed — never the saved one (C4).
    const { payload, errors } = parameterSetPayload({ name, description, parameters, isIdLocked, conditionContext, setsLoaded: setsData !== undefined });
    if (!payload) {
      setLocalError(errors.join(' '));
      return;
    }
    setLocalError(null);
    const sent = parameters;
    const savedIds = savedIdsByDragKey(sent, await onSave(payload));
    if (savedIds.size === 0) return;
    // From the save's own result, not from a refetch: the ids it stored are now the parameters' own.
    setLocked((prev) => new Set([...prev, ...savedIds.keys()]));
    setParameters((prev) => prev.map((p) => (savedIds.has(p._dragKey) ? { ...p, id: savedIds.get(p._dragKey) } : p)));
  };

  const shownError = localError ?? errorMessage;

  return (
    <Stack spacing={3}>
      {!!shownError && <Alert severity='error'>{shownError}</Alert>}
      <ReadOnlyFieldset canWrite={canWrite} noun='the service catalog'>
        <Stack spacing={2}>
          <TextField label='Name' required value={name} onChange={(e) => setName(e.target.value)} sx={{ maxWidth: 480 }} />
          <TextField label='Description' multiline minRows={2} value={description} onChange={(e) => setDescription(e.target.value)} sx={{ maxWidth: 720 }} />
          <ParameterListEditor
            parameters={parameters}
            setParameters={setParameters}
            canWrite={canWrite}
            sampleSheetOwner={{ parameterSetId: initial?.id }}
            isIdLocked={isIdLocked}
            conditionContext={conditionContext}
          />
        </Stack>
      </ReadOnlyFieldset>
      {/* Outside the fieldset — see ReadOnlyFieldset. */}
      <Stack direction='row' spacing={2}>
        <Button variant='outlined' disabled={saving} onClick={() => navigate('/edit', { state: { editType: 'Parameter Sets' } })}>
          {canWrite ? 'Cancel' : 'Back to catalog'}
        </Button>
        {canWrite && (
          <Button variant='contained' disabled={saving} onClick={() => void handleSave()}>
            {saving ? 'Saving...' : saveLabel}
          </Button>
        )}
        {extraActions}
      </Stack>
    </Stack>
  );
}
