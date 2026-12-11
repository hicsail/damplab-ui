import { describe, expect, it } from 'vitest';
import { idFromName } from '../../utils/idFromName';
import { idsOfOtherSets, lockedDragKeys, parameterSetPayload, usedByLabel } from './parameterSetForm';

describe('parameter set form', () => {
  it('locks exactly the parameters that came from the server (pin 2)', () => {
    expect([...lockedDragKeys([{ _dragKey: 'a', id: 'x' }, { _dragKey: 'b', id: 'y' }])]).toEqual(['a', 'b']);
  });

  it('requires a name and refuses ";" before the server does', () => {
    expect(parameterSetPayload({ name: ' ', description: '', parameters: [] }).errors).toEqual(['Name is required.']);
    expect(parameterSetPayload({ name: 'A; B', description: '', parameters: [] }).errors).toEqual(['A set name cannot contain ";".']);
  });

  it('builds the payload with prepared parameters, blank description as null', () => {
    const { payload, errors } = parameterSetPayload({ name: ' Buffers ', description: '', parameters: [{ _dragKey: 'k', id: '', name: 'Buffer volume', type: 'number' }] });
    expect(errors).toEqual([]);
    expect(payload).toEqual({ name: 'Buffers', description: null, parameters: [{ id: 'buffers_buffer_volume', name: 'Buffer volume', type: 'number' }] });
  });

  it('says how many operations use a set', () => {
    expect(usedByLabel(0)).toBe('Not used');
    expect(usedByLabel(1)).toBe('Used by 1 operation');
    expect(usedByLabel(3)).toBe('Used by 3 operations');
  });

  const sets = [
    { id: 'gel', name: 'Gel', parameters: [{ id: 'ladder' }, { id: 'moclo_ladder' }] },
    { id: 'moclo', name: 'MoClo', parameters: [{ id: 'ladder' }] }
  ];
  const fresh = (name: string, key = 'new-1'): any => ({ _dragKey: key, id: idFromName(name), name, type: 'string' });

  it('gives a new parameter "<set name>_<parameter name>" (pin 1)', () => {
    const { payload } = parameterSetPayload({ name: 'Buffers', description: '', parameters: [fresh('Buffer volume')], conditionContext: { sets: [] } });
    expect(payload!.parameters[0].id).toBe('buffers_buffer_volume');
  });

  it("counts on past every other set's ids (pin 2)", () => {
    const { payload } = parameterSetPayload({ name: 'MoClo', description: '', parameters: [fresh('Ladder')], conditionContext: { setId: 'moclo', sets } });
    expect(payload!.parameters[0].id).toBe('moclo_ladder_2');
  });

  it('never renames a saved id; a new parameter colliding with it is the one counted on (C4, pins 2, 3)', () => {
    const saved: any = { _dragKey: 'saved-1', id: 'buffers_buffer_volume', name: 'Buffer volume', type: 'string' };
    const locked = lockedDragKeys([saved]);
    const { payload, errors } = parameterSetPayload({ name: 'Buffers', description: '', parameters: [fresh('Buffer volume'), saved], isIdLocked: (p) => locked.has(p._dragKey), conditionContext: { setId: 's', sets: [] } });
    expect(errors).toEqual([]);
    expect(payload!.parameters.map((p) => p.id)).toEqual(['buffers_buffer_volume_2', 'buffers_buffer_volume']);
  });

  it('keeps a saved id another set shares (grandfathered), and the set name never changes it (pin 3)', () => {
    const saved: any = { _dragKey: 'saved-1', id: 'ladder', name: 'Ladder', type: 'string' };
    const locked = lockedDragKeys([saved]);
    const { payload } = parameterSetPayload({ name: 'MoClo renamed', description: '', parameters: [saved], isIdLocked: (p) => locked.has(p._dragKey), conditionContext: { setId: 'moclo', sets } });
    expect(payload!.parameters[0].id).toBe('ladder');
  });

  it('follows the set name as it is at save for a parameter not saved yet (pin 3)', () => {
    const { payload } = parameterSetPayload({ name: 'Golden Gate', description: '', parameters: [fresh('Ladder')], conditionContext: { sets } });
    expect(payload!.parameters[0].id).toBe('golden_gate_ladder');
  });

  it('refuses to save new parameters before the other sets have loaded (pin 4)', () => {
    const { payload, errors } = parameterSetPayload({ name: 'MoClo', description: '', parameters: [fresh('Ladder')], setsLoaded: false });
    expect(payload).toBeUndefined();
    expect(errors).toEqual(['The other parameter sets are still loading, so new parameter ids cannot be checked yet. Try again in a moment.']);
  });

  it('a "Show only if" naming a new parameter resolves to its minted id', () => {
    const carrier: any = { ...fresh('Notes', 'new-2'), _showIfText: '"Ladder"=="x"' };
    const { payload, errors } = parameterSetPayload({ name: 'MoClo', description: '', parameters: [fresh('Ladder'), carrier], conditionContext: { setId: 'moclo', sets } });
    expect(errors).toEqual([]);
    expect(payload!.parameters[1].showIf).toMatchObject({ parameterId: 'moclo_ladder_2' });
  });

  it('idsOfOtherSets maps every other set’s ids to its name, leaving out the set being edited', () => {
    expect([...idsOfOtherSets(sets, 'moclo')]).toEqual([['ladder', 'Gel'], ['moclo_ladder', 'Gel']]);
  });

  it('forwards the condition context, so a set parameter can name a parameter of another set', () => {
    const parameters = [{ _dragKey: 'a', id: 'kit', name: 'Kit', type: 'string', _showIfText: '"Cleanup"."Method"=="Column"' }];
    const cleanup = { id: 'set2', name: 'Cleanup', parameters: [{ id: 'method', name: 'Method', type: 'dropdown', options: [{ id: 'col', name: 'Column' }] }] };
    const withContext = parameterSetPayload({ name: 'Extraction', description: '', parameters, conditionContext: { setId: 'set1', sets: [cleanup] } });
    expect(withContext.payload?.parameters[0].showIf).toEqual({ parameterId: 'method', parameterSetId: 'set2', op: 'eq', optionIds: ['col'] });
    expect(parameterSetPayload({ name: 'Extraction', description: '', parameters }).errors).toEqual(['Parameter 1: Show only if - No parameter set is named “Cleanup”.']);
  });
});
