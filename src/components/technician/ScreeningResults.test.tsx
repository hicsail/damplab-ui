import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import ScreeningResults from './ScreeningResults';
import ReportingOptionsDialog, { REPORTING_OPTIONS_TEXT } from './ReportingOptionsDialog';
import { BiosecurityDemoStages, type BiosecurityDemoState } from './BiosecurityDemo';
import type { JobKyc, ScreeningRunCard } from './screeningRunTypes';

const run: ScreeningRunCard = {
  id: 'r1', status: 'PASSED', completedAt: '2026-10-29T16:05:00.000Z', sequenceCount: 2, skippedCount: 0, detail: null, unscreenedNotes: [],
  sequences: [{ length: 900 }, { length: 100 }],
  aclid: { screenId: 'scr_1', homologyStatus: 'PASSED', status: 'succeeded', regulatoryStatus: 'not_controlled', findings: null, detail: null },
  secureDna: null,
  customer: null
};

const kyc: JobKyc = {
  state: 'CURRENT', message: null, fromJobId: null, fromJobName: null,
  check: {
    id: 'k1', jobId: 'j0', customerEmail: 'a@bu.edu', status: 'PASSED', requesterId: 'req_1', verdict: 'no_issues_found', decisionStatus: null,
    checks: [], counts: null, detail: null, screenId: null, triggeredBy: 'Sam Staff', startedAt: '2026-12-01T15:04:00.000Z', completedAt: '2026-12-01T15:05:00.000Z'
  }
};

describe('ScreeningResults', () => {
  it('shows the Homology and KYC cards side by side (behaviour 13)', () => {
    const html = renderToStaticMarkup(<ScreeningResults run={run} kyc={kyc} />);
    for (const t of ['Homology', 'KYC', '1,000 bp screened', 'Passed', 'by Sam Staff']) expect(html).toContain(t);
  });

  it('no KYC reads Not run', () => {
    expect(renderToStaticMarkup(<ScreeningResults run={run} kyc={null} />)).toContain('Not run');
  });

  it('links a reused check to the staff page of the job it came from (behaviour 13)', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ScreeningResults run={run} kyc={{ ...kyc, fromJobId: 'j0', fromJobName: 'Earlier order' }} />
      </MemoryRouter>
    );
    expect(html).toContain('From');
    expect(html).toContain('href="/technician_view/j0"');
    expect(html).toContain('Earlier order');
  });

  it('credits Aclid only on a leg that has an Aclid result (M2)', () => {
    const count = (html: string): number => html.split('Screened by').length - 1;
    expect(count(renderToStaticMarkup(<ScreeningResults run={run} kyc={kyc} />))).toBe(2);
    expect(count(renderToStaticMarkup(<ScreeningResults run={run} kyc={{ ...kyc, check: { ...kyc.check!, requesterId: null } }} />))).toBe(1);
    expect(count(renderToStaticMarkup(<ScreeningResults run={{ ...run, aclid: null }} kyc={null} />))).toBe(0);
    expect(count(renderToStaticMarkup(<ScreeningResults run={null} kyc={null} />))).toBe(0);
  });

  it('additional screening is collapsed by default, each block reading the planned text (behaviour 16)', () => {
    const html = renderToStaticMarkup(<ScreeningResults run={run} />);
    expect(html).toContain('aria-expanded="false"');
    for (const t of ['Additional Screening', 'Metadata', 'Watermarking', 'Functional']) expect(html).toContain(t);
    expect(html.split('Planned feature; implementation pending')).toHaveLength(4);
  });

  it('has no Reporting Guidelines button (behaviour 17)', () => {
    expect(renderToStaticMarkup(<ScreeningResults run={run} />)).not.toContain('Reporting Guidelines');
  });

  it('a demo card still renders through the shared card', () => {
    const demo: BiosecurityDemoState = {
      mode: 'fail', done: true,
      stages: { HOMOLOGY: 'FAILED', CUSTOMER: 'PASSED', METADATA: 'FAILED', WATERMARKING: 'PASSED', FUNCTIONAL: 'FAILED' }
    };
    const html = renderToStaticMarkup(<BiosecurityDemoStages demo={demo} />);
    expect(html).toContain('Reporting Guidelines');
    expect(html).toContain('Match to a regulated sequence');
  });
});

describe('Reporting options (behaviour 17)', () => {
  it('the reporting text names nobody and points to the representative', () => {
    const text = REPORTING_OPTIONS_TEXT.join(' ');
    expect(text).toContain('biosecurity representative');
    expect(text).toContain('next steps');
    expect(() => renderToStaticMarkup(<ReportingOptionsDialog open={false} onClose={() => undefined} />)).not.toThrow();
  });
});
