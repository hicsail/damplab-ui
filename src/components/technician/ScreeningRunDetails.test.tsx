import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ScreeningHistory from './ScreeningHistory';
import { ScreeningRunDetailsContent } from './ScreeningRunDetailsModal';
import type { ScreeningRunDetail } from './screeningRunTypes';
import type { ScreeningBatch } from '../../securedna/types';

const run: ScreeningRunDetail = {
  id: 'r1', jobId: 'j1', trigger: 'RERUN', triggeredBy: 'staff@bu.edu', status: 'FAILED', startedAt: '2026-10-29T16:05:00.000Z', completedAt: '2026-10-29T16:06:00.000Z',
  sequenceCount: 2, skippedCount: 1, detail: 'Aclid controlled; 1 value skipped: not DNA',
  sequences: [
    { name: 's1', label: 'Plates › Plate map › row 1 › Insert', length: 960, aclidEligible: true },
    { name: 's2', label: 'Plates › Plate map › row 2 › Insert', length: 25, aclidEligible: false }
  ],
  aclid: {
    screenId: 'scr_1', homologyStatus: 'FAILED', status: 'succeeded', regulatoryStatus: 'controlled', verificationStatus: 'pending', decisionStatus: 'awaiting', matchCount: 4, materialCount: 1,
    findings: { us_ccl_export_control: { reason_code: 'toxin', regulatory_status: 'controlled', material: 'Ricin' } },
    materialSummary: { Ricin: { control_type: 'toxin', coverage: 0.4, unique_coverage: 0.1, total_sequences: 1, risk_factors: { close_match: true } } },
    details: { s1: { regulatory_status: 'controlled', findings: null, matches: [{ organism: 'Ricinus communis', gene: 'RCA', function: 'toxin', pident: 98.5, qcov: 100, evalue: 1e-50, pathogenesis: true, housekeeping: false, funsocs: [] }] } },
    raw: { id: 'scr_1', length: 985 }, detail: null
  },
  secureDna: { batchId: null, status: 'PASSED', detail: null },
  customer: null, unscreenedNotes: []
};

describe('screening run details (biosecurity-update)', () => {
  it('shows each sequence under its label, Aclid’s header, findings, materials and per-sequence matches (behaviour 13)', () => {
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={run} batch={null} />);
    for (const text of ['Plates › Plate map › row 1 › Insert', 'Controlled', 'US Commerce Control List', 'toxin', 'Ricin', 'Close sequence match', 'Ricinus communis', '98.5%', 'Total length', '985']) {
      expect(html).toContain(text);
    }
  });

  it('says the details are not available yet when the run has none (behaviour 13)', () => {
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={{ ...run, aclid: { ...run.aclid!, details: null } }} batch={null} />);
    expect(html).toContain('Details not available yet');
  });

  it('the history reads “No screenings recorded yet” with no runs, and a dropdown otherwise (behaviour 10)', () => {
    expect(renderToStaticMarkup(<ScreeningHistory runs={[]} onSelect={() => undefined} />)).toContain('No screenings recorded yet');
    expect(renderToStaticMarkup(<ScreeningHistory runs={[run]} onSelect={() => undefined} />)).toContain('Screening history (1)');
  });
});

describe('screening run details, sequence text (F24, A3)', () => {
  const texts = [{ runId: 'r1', name: 's1', sequence: 'ATGCATGCAA' }];

  it('shows each sequence text under its row, matched by name', () => {
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={run} batch={null} sequenceTexts={texts} />);
    expect(html).toContain('ATGCATGCAA');
    expect(html).toContain('Sequence text');
    expect(html.split('Sequence text').length - 1).toBe(1);
  });

  it('shows nothing extra for a run without texts', () => {
    for (const sequenceTexts of [undefined, []]) {
      const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={run} batch={null} sequenceTexts={sequenceTexts} />);
      expect(html).not.toContain('Sequence text');
    }
  });

  it('shows the run note once, above the list, when the text was not kept', () => {
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={{ ...run, sequenceTextNote: 'Sequence text was not kept for this screen.' }} batch={null} />);
    expect(html.split('Sequence text was not kept for this screen.').length - 1).toBe(1);
    expect(html.indexOf('Sequence text was not kept')).toBeLessThan(html.indexOf('Plates › Plate map › row 1 › Insert'));
  });
});

describe('screening run details, customer leg (behaviour 11)', () => {
  it("shows the customer leg's status, verdict and each check", () => {
    const customer = { status: 'NEEDS_REVIEW' as const, requesterId: 'r', verdict: 'needs_review', decisionStatus: 'awaiting', checks: [{ group: 'person', state: 'issue', finding: 'Watchlist hit' }], counts: null, detail: null };
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={{ ...run, customer }} batch={null} />);
    for (const t of ['Customer', 'Needs review', 'Watchlist hit']) expect(html).toContain(t);
  });
  it('shows a Customer section only for a run that has a customer leg (biosecurity-evaluate-and-tweak)', () => {
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={{ ...run, customer: null }} batch={null} />);
    expect(html).not.toContain('>Customer</h6>');
    expect(html).not.toContain('Not part of this run');
  });
  it('lists unscreened notes', () => {
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={{ ...run, unscreenedNotes: ['a.csv was not uploaded'] }} batch={null} />);
    expect(html).toContain('a.csv was not uploaded');
  });
});

describe('screening run details, stale batch guard', () => {
  const batchFor = (id: string) => ({ id, batchRunId: 'run-x', region: 'us', synthesisPermission: 'granted', screeningCompletedAt: '2026-10-29T16:05:00.000Z', created_at: '2026-10-29T16:05:00.000Z', sequences: [{ name: 's1', recordId: 'r', order: 0, threats: [{}, {}] }] }) as unknown as ScreeningBatch;
  const withBatch = { ...run, secureDna: { batchId: 'b1', status: 'PASSED' as const, detail: null } };
  it('ignores a batch whose id differs from the run’s batchId', () => {
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={withBatch} batch={batchFor('other')} />);
    expect(html).not.toContain('Batch run id');
    expect(html).not.toMatch(/align-right[^>]*>2</);
  });
  it('uses the batch when the ids match', () => {
    const html = renderToStaticMarkup(<ScreeningRunDetailsContent run={withBatch} batch={batchFor('b1')} />);
    expect(html).toContain('Batch run id');
  });
});
