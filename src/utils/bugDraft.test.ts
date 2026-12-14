import { beforeEach, describe, expect, it } from 'vitest';
import { clearDraft, loadDraft, saveDraft } from './bugDraft';
import { emptyReportForm } from './bugReportForm';

const store: Record<string, string> = {};
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  (globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
});

describe('bug draft', () => {
  it('round-trips per user under canvas.bugDraft.<sub>', () => {
    const form = { ...emptyReportForm('https://c/x'), name: 'Hello', areas: ['Jobs'] };
    saveDraft('u1', form);
    expect(Object.keys(store)).toEqual(['canvas.bugDraft.u1']);
    expect(loadDraft('u1')).toEqual(form);
    expect(loadDraft('u2')).toBeNull();
  });
  it('clears', () => {
    saveDraft('u1', emptyReportForm(''));
    clearDraft('u1');
    expect(loadDraft('u1')).toBeNull();
  });
  it('treats corrupt or wrong-shaped JSON as no draft, and fills missing fields', () => {
    store['canvas.bugDraft.u1'] = '{nope';
    expect(loadDraft('u1')).toBeNull();
    store['canvas.bugDraft.u1'] = '[1]';
    expect(loadDraft('u1')).toBeNull();
    store['canvas.bugDraft.u1'] = JSON.stringify({ name: 'only', areas: 'bad' });
    expect(loadDraft('u1')).toEqual({ ...emptyReportForm(''), name: 'only' });
  });
  it('restores a draft saved before Workaround existed with the defaults, and keeps a saved Workaround (A9)', () => {
    store['canvas.bugDraft.u1'] = JSON.stringify({ name: 'old', summary: 's' });
    const old = loadDraft('u1');
    expect(old?.hasWorkaround).toBe(false);
    expect(old?.workaround).toBe('');
    saveDraft('u1', { ...emptyReportForm(''), hasWorkaround: true, workaround: 'reload' });
    expect(loadDraft('u1')).toMatchObject({ hasWorkaround: true, workaround: 'reload' });
    store['canvas.bugDraft.u1'] = JSON.stringify({ hasWorkaround: 'yes' });
    expect(loadDraft('u1')?.hasWorkaround).toBe(false);
  });
});
