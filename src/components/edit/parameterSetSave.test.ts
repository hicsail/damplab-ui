import { describe, expect, it, vi } from 'vitest';
import { RELOAD_FAILED_MESSAGE, saveParameterSet } from './parameterSetSave';

const params = [{ id: 'moclo_ladder' }];
const mutate = vi.fn(async () => ({ data: { updateParameterSet: { parameters: params } } }));

describe('saveParameterSet (F17)', () => {
  it('counts the save as done and returns the saved parameters when everything succeeds', async () => {
    expect(await saveParameterSet(mutate, async () => undefined, () => 'save failed')).toEqual({ saved: true, error: null, savedParameters: params });
  });

  it('a refetch failure after a successful save is a reload message, not a save failure, and keeps the saved parameters', async () => {
    const format = vi.fn(() => 'save failed');
    const result = await saveParameterSet(mutate, async () => Promise.reject(new Error('network')), format);
    expect(result).toEqual({ saved: true, error: RELOAD_FAILED_MESSAGE, savedParameters: params });
    expect(RELOAD_FAILED_MESSAGE).toBe('Saved, but the page could not reload. Reload to see the latest.');
    expect(format).not.toHaveBeenCalled();
  });

  it('a failed mutation is a save failure; nothing is refetched', async () => {
    const refetch = vi.fn();
    const result = await saveParameterSet(async () => Promise.reject(new Error('refused')), refetch, () => 'save failed');
    expect(result).toEqual({ saved: false, error: 'save failed', savedParameters: undefined });
    expect(refetch).not.toHaveBeenCalled();
  });
});
