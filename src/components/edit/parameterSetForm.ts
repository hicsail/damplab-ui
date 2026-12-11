import { EditableParameter, prepareParametersForSave } from './parameters/parameterSave';
import type { ConditionContext } from './parameters/showIfField';
import { setParameterBaseId } from '../../utils/idFromName';
import type { ScopeSet } from '../../utils/parameterConditionText';

/** Parameters loaded from a saved set keep their ids: recorded job answers are keyed by them. */
export function lockedDragKeys(loaded: ReadonlyArray<EditableParameter>): Set<string> {
  return new Set(loaded.map((p) => p._dragKey));
}

/** Every parameter id another set stores, with that set's name. The set being edited is left out: its stored ids are its own. */
export function idsOfOtherSets(sets: ReadonlyArray<ScopeSet>, setId?: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const set of sets) {
    if (setId !== undefined && String(set.id) === String(setId)) continue;
    for (const p of Array.isArray(set.parameters) ? (set.parameters as any[]) : []) {
      const id = typeof p?.id === 'string' ? p.id : '';
      if (id !== '' && !out.has(id)) out.set(id, set.name);
    }
  }
  return out;
}

export function parameterSetPayload(input: {
  name: string;
  description: string;
  parameters: ReadonlyArray<EditableParameter>;
  /**
   * Same predicate passed to ParameterListEditor's `isIdLocked`. Forwarded to
   * prepareParametersForSave so a new parameter colliding with a saved id is
   * the one renamed, never the saved one (controller ruling C4 / pin 2).
   */
  isIdLocked?: (p: EditableParameter) => boolean;
  /** The set's id and every parameter set, for "Show only if" references. */
  conditionContext?: ConditionContext;
  /** False while the editor's set list is loading: new ids cannot be checked against it. */
  setsLoaded?: boolean;
}): { payload?: { name: string; description: string | null; parameters: any[] }; errors: string[] } {
  const name = input.name.trim();
  if (!name) return { errors: ['Name is required.'] };
  if (name.includes(';')) return { errors: ['A set name cannot contain ";".'] };
  const locked = (p: EditableParameter): boolean => input.isIdLocked?.(p) === true;
  if (input.setsLoaded === false && input.parameters.some((p) => !locked(p))) {
    return { errors: ['The other parameter sets are still loading, so new parameter ids cannot be checked yet. Try again in a moment.'] };
  }
  // Rule 1, at save: a parameter not saved yet takes "<set name>_<parameter name>", past every other
  // set's ids. The editor never shows or takes an unsaved id, so it is minted here from the names as
  // they are now; a saved (locked) id never moves, shared or not.
  const foreign = idsOfOtherSets(input.conditionContext?.sets ?? [], input.conditionContext?.setId);
  const minted = input.parameters.map((p) => (locked(p) ? p : { ...p, id: '' }));
  const { parameters, errors } = prepareParametersForSave(minted, input.isIdLocked, input.conditionContext, {
    baseIdOf: (p) => setParameterBaseId(name, String(p.name ?? '')),
    reservedIds: foreign.keys()
  });
  if (errors.length) return { errors };
  return { payload: { name, description: input.description.trim() || null, parameters }, errors: [] };
}

export function usedByLabel(count: number): string {
  if (count === 0) return 'Not used';
  return `Used by ${count} operation${count === 1 ? '' : 's'}`;
}
