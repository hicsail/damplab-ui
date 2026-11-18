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
    expect(detailFieldsFor(BugType.Bug).map((f) => f.label)).toEqual(['Brief summary', 'Steps to reproduce', 'Expected behavior', 'Actual behavior', 'Other notes']);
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
});
