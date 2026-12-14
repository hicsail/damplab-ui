import { describe, expect, it } from 'vitest';
import { BugSeverity, BugType } from '../gql/graphql';
import { detailFieldsFor, emptyReportForm, IMPORTANCE_CHOICES, toReportBugInput, validateReportForm } from './bugReportForm';

describe('report form (R2)', () => {
  it('labels Importance by Type', () => {
    expect(IMPORTANCE_CHOICES[BugType.Bug].map((c) => [c.label, c.value])).toEqual([
      ['Blocks my work', BugSeverity.Blocker], ['Major problem', BugSeverity.Major], ['Minor', BugSeverity.Minor], ['Cosmetic', BugSeverity.Cosmetic]]);
    expect(IMPORTANCE_CHOICES[BugType.Feature].map((c) => c.label)).toEqual(["Can't do my work without it", 'Important', 'Nice to have', 'Cosmetic']);
  });

  it('asks for the Details fields of the chosen Type, in order', () => {
    expect(detailFieldsFor(BugType.Bug).map((f) => f.label)).toEqual(['Brief summary', 'Steps to reproduce', 'Expected behavior', 'Actual behavior', 'Workaround (If Applicable)', 'Other notes']);
    expect(detailFieldsFor(BugType.Bug).find((f) => f.key === 'workaround')?.required).toBe(false);
    expect(detailFieldsFor(BugType.Feature).map((f) => f.label)).toEqual(['Brief summary', 'Proposed idea', 'Other notes']);
  });

  it('pre-fills the link and requires Type, Name, Importance, Area and Brief summary', () => {
    const form = emptyReportForm('https://canvas.damplab.org/jobs/1');
    expect(form.canvasUrl).toBe('https://canvas.damplab.org/jobs/1');
    expect(Object.keys(validateReportForm(form)).sort()).toEqual(['areas', 'importance', 'name', 'summary', 'type']);
  });

  it('says what is missing when no Area is chosen', () => {
    expect(validateReportForm(emptyReportForm('')).areas).toBe('Choose at least one area');
  });

  it('caps the name and requires the link to be a URL', () => {
    const ok = { ...emptyReportForm(''), type: BugType.Bug, name: 'x', importance: BugSeverity.Minor, areas: ['Jobs'], summary: 's' };
    expect(validateReportForm(ok)).toEqual({});
    expect(validateReportForm({ ...ok, name: 'x'.repeat(121) }).name).toBe('120 characters at most');
    expect(validateReportForm({ ...ok, canvasUrl: 'not a url' }).canvasUrl).toBe('Must be a web address');
  });

  it('sends only the current Type\'s Details, so switching keeps typed text without leaking it', () => {
    const form = { ...emptyReportForm('https://c/x'), type: BugType.Feature, name: ' Export ', importance: BugSeverity.Minor, areas: ['Jobs', 'Admin'], subAreas: ['SOW'],
      summary: 'CSV', stepsToReproduce: 'typed while it was a Bug', proposedIdea: 'button', otherNotes: '' };
    expect(toReportBugInput(form, { canvasVersion: 'v0.10.0', userAgent: 'UA' })).toEqual({
      type: BugType.Feature, name: 'Export', importance: BugSeverity.Minor, areas: ['Jobs', 'Admin'], subAreas: ['SOW'],
      details: { summary: 'CSV', proposedIdea: 'button' }, canvasUrl: 'https://c/x', canvasVersion: 'v0.10.0', userAgent: 'UA' });
  });

  it('defaults the Workaround to unchecked and empty (A9)', () => {
    const form = emptyReportForm('');
    expect(form.hasWorkaround).toBe(false);
    expect(form.workaround).toBe('');
  });

  it('sends hasWorkaround and a trimmed details.workaround for a Bug, omitting empty text (A9)', () => {
    const bug = { ...emptyReportForm(''), type: BugType.Bug, name: 'x', importance: BugSeverity.Minor, areas: ['Jobs'], summary: 's', hasWorkaround: true, workaround: '  use the old page ' };
    const ctx = { canvasVersion: 'v', userAgent: 'UA' };
    const out = toReportBugInput(bug, ctx);
    expect(out.hasWorkaround).toBe(true);
    expect(out.details).toEqual({ summary: 's', workaround: 'use the old page' });
    const checkedOnly = toReportBugInput({ ...bug, workaround: '  ' }, ctx);
    expect(checkedOnly.hasWorkaround).toBe(true);
    expect(checkedOnly.details).toEqual({ summary: 's' });
    expect(toReportBugInput({ ...bug, hasWorkaround: false, workaround: '' }, ctx).hasWorkaround).toBe(false);
  });

  it('sends no workaround text when Known Workaround? is unticked, though the text is kept in the form (A11)', () => {
    const bug = { ...emptyReportForm(''), type: BugType.Bug, name: 'x', importance: BugSeverity.Minor, areas: ['Jobs'], summary: 's', hasWorkaround: false, workaround: 'typed then unticked' };
    const out = toReportBugInput(bug, { canvasVersion: 'v', userAgent: 'UA' });
    expect(out.hasWorkaround).toBe(false);
    expect(out.details).toEqual({ summary: 's' });
    expect(bug.workaround).toBe('typed then unticked');
  });

  it('sends neither Workaround field for a Feature (A9)', () => {
    const feat = { ...emptyReportForm(''), type: BugType.Feature, name: 'x', importance: BugSeverity.Minor, areas: ['Jobs'], summary: 's', hasWorkaround: true, workaround: 'typed as a Bug' };
    const out = toReportBugInput(feat, { canvasVersion: 'v', userAgent: 'UA' });
    expect(out).not.toHaveProperty('hasWorkaround');
    expect(out.details).not.toHaveProperty('workaround');
  });
});
