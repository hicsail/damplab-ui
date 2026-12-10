import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BiosecurityDemoStages, DEMO_ANIMATED, demoInitialState, demoPaneText, demoScreenings } from './BiosecurityDemo';

describe('biosecurity demo (biosecurity-evaluate-and-tweak behaviours 18, 19)', () => {
  it('animates only Homology and KYC', () => expect(DEMO_ANIMATED).toEqual(['HOMOLOGY', 'CUSTOMER']));

  it('starts with Additional already at its final result', () => {
    expect(demoInitialState('pass').stages).toEqual({ HOMOLOGY: 'QUEUED', CUSTOMER: 'QUEUED', METADATA: 'PASSED', WATERMARKING: 'PASSED', FUNCTIONAL: 'PASSED' });
    expect(demoInitialState('fail').stages).toEqual({ HOMOLOGY: 'QUEUED', CUSTOMER: 'QUEUED', METADATA: 'FAILED', WATERMARKING: 'PASSED', FUNCTIONAL: 'FAILED' });
    expect(demoInitialState('fail').done).toBe(false);
  });

  it('the glance icons show all five, Additional at its result', () => {
    expect(demoScreenings(demoInitialState('fail'))).toEqual({ HOMOLOGY: 'UNAVAILABLE', CUSTOMER: 'UNAVAILABLE', METADATA: 'FAILED', WATERMARKING: 'PASSED', FUNCTIONAL: 'FAILED' });
  });

  it('the progress line counts only Homology and KYC', () => {
    const start = demoInitialState('pass');
    expect(demoPaneText(start).description).toBe('Submitting sequences and order details to screening…');
    expect(demoPaneText({ ...start, stages: { ...start.stages, HOMOLOGY: 'PASSED' } }).description).toBe('1 of 2 screenings complete');
  });

  it('the closing text keeps its wording', () => {
    expect(demoPaneText({ ...demoInitialState('fail'), done: true }).description).toBe('All 5 screenings ran successfully. Homology, Metadata and Functional flagged concerns.');
  });

  it('renders Additional Screening collapsed, holding the final results, and titles the customer stage KYC', () => {
    const html = renderToStaticMarkup(<BiosecurityDemoStages demo={demoInitialState('fail')} />);
    expect(html).toContain('aria-expanded="false"');
    for (const t of ['Additional Screening', 'Metadata', 'Design provenance: Revision 13 flagged (see details)', 'KYC']) expect(html).toContain(t);
  });
});
