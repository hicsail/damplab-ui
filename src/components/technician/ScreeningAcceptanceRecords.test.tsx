import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import ScreeningAcceptanceRecords from './ScreeningAcceptanceRecords';
import type { ScreeningAcceptance } from './screeningRunTypes';

const record: ScreeningAcceptance = {
  id: 'a1', jobId: 'j1', operationId: 'op1', acceptedAt: '2026-12-08T15:04:00.000Z', acceptedByName: 'Ada Lovelace', acceptedJobVersionNumber: 1, overridden: true,
  gateState: 'NOT_RUN', gateMessage: 'This job has not been screened. Press Screen before accepting it.',
  screen: null,
  kyc: {
    checkId: 'k1', state: 'CURRENT', status: 'PASSED', verdict: null, decisionStatus: null, startedAt: '2026-12-03T10:00:00.000Z', completedAt: null, triggeredBy: null,
    fromJobId: 'j0', fromJobName: 'Earlier job', name: 'Ada Lovelace', company: 'BU', email: 'ada@bu.edu'
  }
};

describe('ScreeningAcceptanceRecords (F24)', () => {
  it('renders nothing when the job has no record', () => {
    expect(renderToStaticMarkup(<MemoryRouter><ScreeningAcceptanceRecords records={[]} /></MemoryRouter>)).toBe('');
  });

  it('lists each record under "Accepted on", linking the job a KYC came from', () => {
    const html = renderToStaticMarkup(<MemoryRouter><ScreeningAcceptanceRecords records={[record]} /></MemoryRouter>);
    for (const t of ['Accepted on', 'by Ada Lovelace', 'screening override', 'Press Screen before accepting it.', 'Homology: no screen on record', 'Earlier job', '/technician_view/j0', 'ada@bu.edu']) {
      expect(html).toContain(t);
    }
  });
});
