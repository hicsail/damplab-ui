import { describe, expect, it } from 'vitest';
import { formatSOWInstant } from '../../utils/sowDateUtils';
import type { JobKyc, KycCheck, ScreeningAcceptance, ScreeningAcceptanceScreen, ScreeningRunCard } from './screeningRunTypes';
import {
  acceptanceRecordView, aclidFindingRows, customerCardView, kycCardView, DETAILS_NOT_AVAILABLE_TEXT, homologyCardView, isNothingToScreen, paneNothingToScreen, screeningsFromRun, materialRows, NO_SCREENINGS_TEXT, reasonCodeDescription, regulatoryLabel,
  acceptanceGateView, OVERRIDE_SCREENING_LABEL, screeningOverrideOffered, aclidResultLegs, homologyDetailsOpenable, staffHomologyNoteFromRun, screeningBusy, screenButtonLabel, kycButtonLabel, screenPaneView, screeningFreshnessWarning, showRefreshResults, screeningRunIsLoading, screeningRunOptionLabel, screeningRunSecondary, secureDnaHitCounts, sequenceMatchGroup, screeningQueryErrorLines, KYC_CHECKING_TEXT
} from './screeningRunView';
import type { HomologyHeadlineInput } from './screeningRunView';

const run = { id: 'r1', jobId: 'j1', trigger: 'RERUN', triggeredBy: 'staff@bu.edu', status: 'PASSED', startedAt: '2026-10-29T16:05:00.000Z', completedAt: null, sequenceCount: 192, skippedCount: 2, detail: null } as const;

describe('screening run view helpers', () => {
  it('pins the empty-state and no-details sentences (behaviours 10, 13)', () => {
    expect(NO_SCREENINGS_TEXT).toBe('No screenings recorded yet');
    expect(DETAILS_NOT_AVAILABLE_TEXT).toBe('Details not available yet');
  });

  it('labels a history entry as <date time> · <outcome> · <n> sequences', () => {
    expect(screeningRunOptionLabel(run)).toMatch(/^.+ · Passed · 192 sequences$/);
    expect(screeningRunOptionLabel({ ...run, sequenceCount: 1 })).toMatch(/ · 1 sequence$/);
    expect(screeningRunSecondary(run)).toBe('Rerun by staff@bu.edu · 2 skipped');
    expect(screeningRunSecondary({ ...run, trigger: 'SUBMISSION', triggeredBy: null, skippedCount: 0 })).toBe('On submission');
  });

  it('reads regulatory status the way staff say it', () => {
    expect(regulatoryLabel('controlled')).toBe('Controlled');
    expect(regulatoryLabel('not_controlled')).toBe('Not controlled');
    expect(regulatoryLabel(null)).toBe('—');
  });

  it('finds a reason code’s description from the spec’s table, falling back to the common exemptions', () => {
    expect(reasonCodeDescription('us_ccl_export_control', 'toxin')).toMatch(/^This gene encodes a controlled toxin or subunit\./);
    expect(reasonCodeDescription('eu_dual_use_export_control', 'housekeeping')).toMatch(/housekeeping or metabolic/);
    expect(reasonCodeDescription('us_ccl_export_control', 'made_up')).toBeNull();
    expect(reasonCodeDescription('nowhere', null)).toBeNull();
  });

  it('turns findings into one row per framework', () => {
    expect(aclidFindingRows({ us_ccl_export_control: { reason_code: 'toxin', regulatory_status: 'controlled', material: 'Ricin' }, junk: 3 })).toEqual([
      { framework: 'us_ccl_export_control', frameworkLabel: 'US Commerce Control List', reasonCode: 'toxin', reasonDescription: expect.stringMatching(/toxin/), regulatoryStatus: 'controlled', material: 'Ricin' }
    ]);
    expect(aclidFindingRows(null)).toEqual([]);
  });

  it('turns the material summary into rows with all five risk factors', () => {
    const rows = materialRows({ Ricin: { control_type: 'toxin', coverage: 0.42, unique_coverage: 0.1, total_sequences: 2, risk_factors: { distant_matches: false, poorly_characterized: false, close_match: true, virulence: true, virulence_covered: false } } });
    expect(rows[0]).toMatchObject({ material: 'Ricin', controlType: 'toxin', coverage: 0.42, uniqueCoverage: 0.1, totalSequences: 2 });
    expect(rows[0].riskFactors.map((f) => [f.label, f.on])).toEqual([
      ['Only distant matches', false], ['Poorly characterized', false], ['Close sequence match', true], ['Key virulence protein covered', true], ['High pathogenesis gene coverage', false]
    ]);
  });

  it('reads one sequence’s match group from the details map, or null', () => {
    const details = {
      s1: {
        regulatory_status: 'controlled',
        findings: { us_select_agent: { reason_code: 'toxin', regulatory_status: 'controlled', material: 'Ricin' } },
        matches: [{ organism: 'Ricinus communis', gene: 'RCA', function: 'toxin', pident: 98.5, qcov: 100, evalue: 1e-50, pathogenesis: true, housekeeping: false, funsocs: [{ name: 'Toxin', description: 'x' }] }]
      }
    };
    const group = sequenceMatchGroup(details, 's1')!;
    expect(group.regulatoryStatus).toBe('controlled');
    expect(group.findings).toHaveLength(1);
    expect(group.matches[0]).toEqual({ organism: 'Ricinus communis', gene: 'RCA', function: 'toxin', pident: 98.5, qcov: 100, evalue: 1e-50, pathogenesis: true, housekeeping: false, funsocs: ['Toxin'] });
    expect(sequenceMatchGroup(details, 'missing')).toBeNull();
    expect(sequenceMatchGroup(null, 's1')).toBeNull();
  });

  it('counts SecureDNA hits per slice name', () => {
    const counts = secureDnaHitCounts({ sequences: [{ name: 'a', threats: [{}, {}] }, { name: 'b', threats: [] }] } as any);
    expect(counts.get('a')).toBe(2);
    expect(counts.get('b')).toBe(0);
    expect(secureDnaHitCounts(null).size).toBe(0);
  });
});

describe('screeningRunIsLoading (F13)', () => {
  it('spins until the requested run arrives, but treats a loaded null as loaded', () => {
    expect(screeningRunIsLoading({ loading: true, hasError: false, data: undefined, requestedId: 'r1' })).toBe(true);
    expect(screeningRunIsLoading({ loading: false, hasError: false, data: undefined, requestedId: 'r1' })).toBe(true);
    expect(screeningRunIsLoading({ loading: false, hasError: false, data: { screeningRun: { id: 'r0' } }, requestedId: 'r1' })).toBe(true);
    expect(screeningRunIsLoading({ loading: false, hasError: false, data: { screeningRun: { id: 'r1' } }, requestedId: 'r1' })).toBe(false);
    expect(screeningRunIsLoading({ loading: false, hasError: false, data: { screeningRun: null }, requestedId: 'r1' })).toBe(false);
    expect(screeningRunIsLoading({ loading: false, hasError: true, data: undefined, requestedId: 'r1' })).toBe(false);
  });
});

const base: ScreeningRunCard = {
  id: 'r1', status: 'PASSED', completedAt: '2026-10-29T16:05:00.000Z', sequenceCount: 2, skippedCount: 0, detail: null, unscreenedNotes: [],
  sequences: [{ length: 900 }, { length: 100 }],
  aclid: { screenId: 'scr_1', homologyStatus: 'PASSED', status: 'succeeded', regulatoryStatus: 'not_controlled', findings: null, detail: null },
  secureDna: null, customer: null
};

const kycCheck: KycCheck = {
  id: 'k1', jobId: 'j1', customerEmail: 'a@bu.edu', status: 'PASSED', requesterId: 'req_1', verdict: 'no_issues_found', decisionStatus: null,
  checks: [], counts: null, detail: null, screenId: null, triggeredBy: 'Sam Staff', startedAt: '2026-12-01T15:04:00.000Z', completedAt: '2026-12-01T15:05:00.000Z'
};
const kycOf = (over: Partial<KycCheck> = {}, state: JobKyc['state'] = 'CURRENT', rest: Partial<JobKyc> = {}): JobKyc => ({ state, message: null, check: { ...kycCheck, ...over }, fromJobId: null, fromJobName: null, ...rest });
const ran = `Run ${formatSOWInstant(kycCheck.startedAt, 'datetime')} by Sam Staff`;

describe('homologyCardView (behaviour 15)', () => {
  it('passed: count and total bp, then the regulatory status', () => {
    const v = homologyCardView(base);
    expect(v).toMatchObject({ status: 'PASSED', statusText: 'Passed' });
    expect(v.lines).toEqual(['2 sequences · 1,000 bp screened', 'Regulatory status: Not controlled', 'No findings']);
  });
  it('failed: lists each finding', () => {
    const v = homologyCardView({ ...base, status: 'FAILED', aclid: { ...base.aclid!, regulatoryStatus: 'controlled', findings: { us_ccl_export_control: { reason_code: 'toxin', regulatory_status: 'controlled', material: 'Ricin' } } } });
    expect(v.status).toBe('FAILED');
    expect(v.lines.join(' ')).toContain('US Commerce Control List');
    expect(v.lines.join(' ')).toContain('Ricin');
  });
  it('zero sequences reads as nothing to screen', () => {
    expect(homologyCardView({ ...base, status: 'UNAVAILABLE', sequenceCount: 0, sequences: [], aclid: null })).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Nothing to screen' });
  });
  it('a real zero-sequence run carries a detail and still reads as nothing to screen', () => {
    const v = homologyCardView({ ...base, status: 'UNAVAILABLE', sequenceCount: 0, sequences: [], aclid: null, detail: 'No screenable DNA sequences on this job' });
    expect(v).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Nothing to screen' });
    expect(v.lines).toEqual(['No screenable DNA sequences on this job']);
  });
  it('zero sequences with an unscreened note stays unavailable, with its reason', () => {
    const v = homologyCardView({ ...base, status: 'UNAVAILABLE', sequenceCount: 0, sequences: [], aclid: null, detail: 'No screenable DNA sequences on this job', unscreenedNotes: ['Plate: a.csv could not be read'] });
    expect(v).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Unavailable' });
    expect(v.lines).toContain('Plate: a.csv could not be read');
  });
  it('isNothingToScreen: only a completed unavailable run with no sequences and no notes', () => {
    const zero = { ...base, status: 'UNAVAILABLE' as const, sequenceCount: 0, sequences: [], aclid: null };
    expect(isNothingToScreen(zero)).toBe(true);
    expect(isNothingToScreen({ ...zero, detail: 'No screenable DNA sequences on this job' })).toBe(true);
    expect(isNothingToScreen({ ...zero, unscreenedNotes: ['x'] })).toBe(false);
    expect(isNothingToScreen({ ...zero, status: 'PASSED' })).toBe(false);
    expect(isNothingToScreen({ ...zero, sequenceCount: 2 })).toBe(false);
    expect(isNothingToScreen(null)).toBe(false);
  });
  it('the pane reads nothing to screen only when the gate is clear too', () => {
    const zero = { ...base, status: 'UNAVAILABLE' as const, sequenceCount: 0, sequences: [], aclid: null, detail: 'No screenable DNA sequences on this job' };
    expect(paneNothingToScreen(zero, 'CLEAR')).toBe(true);
    expect(paneNothingToScreen(zero, 'NOT_REQUIRED')).toBe(true);
    for (const state of ['NOT_PASSED', 'STALE', 'IN_PROGRESS', 'NOT_RUN'] as const) expect(paneNothingToScreen(zero, state)).toBe(false);
    expect(paneNothingToScreen(zero, undefined)).toBe(false);
    expect(paneNothingToScreen(zero, null)).toBe(false);
    expect(paneNothingToScreen({ ...zero, unscreenedNotes: ['x'] }, 'CLEAR')).toBe(false);
    expect(paneNothingToScreen(null, 'CLEAR')).toBe(false);
  });
  it('a slow Aclid screen reads as in progress', () => {
    expect(homologyCardView({ ...base, status: 'UNAVAILABLE', aclid: { ...base.aclid!, homologyStatus: 'IN_PROGRESS' } })).toMatchObject({ status: 'IN_PROGRESS', statusText: 'In progress' });
  });
  it('an unfinished Aclid screen does not read as clear', () => {
    const v = homologyCardView({ ...base, status: 'UNAVAILABLE', aclid: { ...base.aclid!, homologyStatus: 'IN_PROGRESS', findings: null } });
    expect(v.lines.join(' ')).not.toContain('No findings');
    expect(v.lines.join(' ')).not.toContain('Regulatory status');
  });
  it('an errored Aclid leg shows no findings or regulatory line, but the reason', () => {
    const v = homologyCardView({ ...base, status: 'UNAVAILABLE', detail: 'Aclid unavailable: boom', aclid: { ...base.aclid!, homologyStatus: 'UNAVAILABLE', findings: null, detail: 'boom' } });
    expect(v.lines.join(' ')).not.toContain('No findings');
    expect(v.lines.join(' ')).not.toContain('Regulatory status');
    expect(v.lines).toContain('Aclid unavailable: boom');
  });
  it('a run still going reads as in progress', () => {
    expect(homologyCardView({ ...base, status: 'IN_PROGRESS', completedAt: null }).status).toBe('IN_PROGRESS');
  });
  it('no provider verdict reads as unavailable, with the reason', () => {
    const v = homologyCardView({ ...base, status: 'UNAVAILABLE', detail: 'Aclid unavailable: boom', aclid: null });
    expect(v).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Unavailable' });
    expect(v.lines).toContain('Aclid unavailable: boom');
  });
  it('unscreened notes appear whatever the status', () => {
    expect(homologyCardView({ ...base, unscreenedNotes: ['Plate: a.csv was not uploaded'] }).lines).toContain('Plate: a.csv was not uploaded');
  });
  it('no run reads as not screened', () => {
    expect(homologyCardView(null)).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Not screened' });
  });
});

describe('customerCardView (behaviour 15)', () => {
  const leg = (over: object) => ({ ...base, customer: { status: 'PASSED', requesterId: 'r', verdict: 'no_issues_found', decisionStatus: 'awaiting', checks: [], counts: null, detail: null, ...over } }) as ScreeningRunCard;
  it.each([
    ['PASSED', 'PASSED', 'Passed'], ['NEEDS_REVIEW', 'FAILED', 'Needs review'], ['FAILED', 'FAILED', 'Failed'], ['IN_PROGRESS', 'IN_PROGRESS', 'In progress'],
    ['NOT_AVAILABLE', 'UNAVAILABLE', 'Not available'], ['NOT_RUN', 'UNAVAILABLE', 'Not run'], ['UNAVAILABLE', 'UNAVAILABLE', 'Unavailable']
  ])('%s has tone %s and reads %s', (status, tone, text) => {
    expect(customerCardView(leg({ status }))).toMatchObject({ status: tone, statusText: text });
  });
  it('shows the verdict, then each person and institution check', () => {
    const v = customerCardView(leg({ checks: [
      { id: 'person_watchlist', group: 'person', state: 'confirmed', finding: 'No watchlist match' },
      { id: 'legal_entity', group: 'institution', state: 'issue', finding: 'Entity not found' }
    ] }));
    expect(v.lines).toEqual(['Verdict: no issues found', 'Person · Confirmed: No watchlist match', 'Institution · Issue: Entity not found']);
  });
  it('tolerates checks that are not an array, and malformed entries', () => {
    expect(customerCardView(leg({ checks: { x: 1 } })).lines).toEqual(['Verdict: no issues found']);
    expect(customerCardView(leg({ checks: [null, 'x', {}] })).lines).toEqual(['Verdict: no issues found']);
  });
  it('explains Not available and Not run in words', () => {
    expect(customerCardView(leg({ status: 'NOT_AVAILABLE', verdict: null })).lines).toEqual(['Customer screening is not enabled for this Aclid account.']);
    expect(customerCardView(leg({ status: 'NOT_RUN', verdict: null })).lines).toEqual(['This run has no Aclid screen to attach it to.']);
  });
  it('shows the reason when unavailable', () => {
    expect(customerCardView(leg({ status: 'UNAVAILABLE', verdict: null, detail: 'Aclid returned 500' })).lines).toContain('Aclid returned 500');
  });
  it('a run with no leg says it was not part of the run; the NOT_RUN status keeps "Not run" (M1)', () => {
    expect(customerCardView({ ...base, customer: null })).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Not part of this run', lines: ['Customer screening was not part of this run.'] });
    expect(customerCardView(leg({ status: 'NOT_RUN', verdict: null }))).toMatchObject({ statusText: 'Not run', lines: ['This run has no Aclid screen to attach it to.'] });
    expect(customerCardView(null).statusText).toBe('Not screened');
  });
});

describe('kycCardView (biosecurity-evaluate-and-tweak behaviour 13)', () => {
  // The sentences `jobKyc` really sends for NONE, copied from damplab-backend/src/job/job-kyc.util.ts
  // (KYC_MESSAGES.NONE and KYC_NO_EMAIL_MESSAGE). The server sends a message with every NONE answer.
  const SERVER_NONE_MESSAGE = 'KYC has not been run for this customer. Run KYC before accepting this job.';
  const SERVER_NO_EMAIL_MESSAGE = 'This job has no customer email, so KYC cannot run. An Administrator can override screening to accept this job.';
  const none = (message: string | null): JobKyc => ({ state: 'NONE', message, check: null, fromJobId: null, fromJobName: null });

  it('no KYC reads Not run', () => {
    expect(kycCardView(null)).toEqual({ status: 'UNAVAILABLE', statusText: 'Not run', lines: ['KYC has not been run for this customer.'], fromJob: null });
    expect(kycCardView({ state: 'NONE', message: 'm', check: null, fromJobId: null, fromJobName: null }).statusText).toBe('Not run');
  });
  it('a job with no customer email says why KYC cannot run, in the server\'s words (F51)', () => {
    expect(kycCardView(none(SERVER_NO_EMAIL_MESSAGE), { noEmail: true })).toEqual({ status: 'UNAVAILABLE', statusText: 'Not run', lines: [SERVER_NO_EMAIL_MESSAGE], fromJob: null });
  });
  it('a job with an email that was never checked reads the card\'s line, not the gate\'s "before accepting" sentence (F52)', () => {
    for (const query of [{}, { noEmail: false }]) {
      expect(kycCardView(none(SERVER_NONE_MESSAGE), query)).toEqual({ status: 'UNAVAILABLE', statusText: 'Not run', lines: ['KYC has not been run for this customer.'], fromJob: null });
    }
  });
  it('defensive fallback, never sent by the server: no email but no message still reads the plain line', () => {
    expect(kycCardView(none(null), { noEmail: true }).lines).toEqual(['KYC has not been run for this customer.']);
  });
  it('a current pass shows its status, date and who ran it', () => {
    expect(kycCardView(kycOf())).toMatchObject({ status: 'PASSED', statusText: 'Passed', lines: [ran, 'Verdict: no issues found'] });
  });
  it('says Details changed and Expired in words', () => {
    expect(kycCardView(kycOf({}, 'DETAILS_CHANGED'))).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Details changed', lines: [ran, "The customer's name, institute or email changed after this KYC. Run KYC again."] });
    expect(kycCardView(kycOf({}, 'EXPIRED'))).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Expired', lines: [ran, 'This KYC is more than 12 months old. Run KYC again.'] });
  });
  it.each([
    ['NEEDS_REVIEW', 'FAILED', 'Needs review'], ['FAILED', 'FAILED', 'Failed'], ['IN_PROGRESS', 'IN_PROGRESS', 'In progress'],
    ['NOT_AVAILABLE', 'UNAVAILABLE', 'Not available'], ['NOT_RUN', 'UNAVAILABLE', 'Not run'], ['UNAVAILABLE', 'UNAVAILABLE', 'Unavailable']
  ] as const)('a %s check reads %s / %s', (status, tone, text) => {
    expect(kycCardView(kycOf({ status }, 'NOT_PASSED'))).toMatchObject({ status: tone, statusText: text });
  });
  it('Not available says why; a check that did not pass carries its detail', () => {
    expect(kycCardView(kycOf({ status: 'NOT_AVAILABLE', verdict: null }, 'NOT_AVAILABLE')).lines).toEqual([ran, "KYC is not enabled on the lab's Aclid account."]);
    expect(kycCardView(kycOf({ status: 'NOT_RUN', verdict: null, detail: 'Aclid is not configured' }, 'NOT_PASSED')).lines).toEqual([ran, 'Aclid is not configured']);
  });
  it('omits "by" when nobody is named', () => {
    expect(kycCardView(kycOf({ triggeredBy: null })).lines[0]).toBe(`Run ${formatSOWInstant(kycCheck.startedAt, 'datetime')}`);
  });
  it('names the job a reused check came from, with a fallback name', () => {
    expect(kycCardView(kycOf({}, 'CURRENT', { fromJobId: 'j0', fromJobName: 'Earlier order' })).fromJob).toEqual({ id: 'j0', name: 'Earlier order' });
    expect(kycCardView(kycOf({}, 'CURRENT', { fromJobId: 'j0', fromJobName: null })).fromJob).toEqual({ id: 'j0', name: 'another job' });
  });
});

describe('kycCardView while loading or after a failure (F47)', () => {
  it('reads "Checking KYC…" while the query has not answered, never "Not run"', () => {
    expect(KYC_CHECKING_TEXT).toBe('Checking KYC…');
    expect(kycCardView(null, { loading: true })).toEqual({ status: 'UNAVAILABLE', statusText: 'Checking KYC…', lines: [], fromJob: null });
  });
  it('a failure reads in the server\'s words, or "Could not load KYC." when it gave none', () => {
    expect(kycCardView(null, { error: new Error('Missing permission: jobs:view-all') })).toMatchObject({ status: 'UNAVAILABLE', statusText: 'Could not load', lines: ['Missing permission: jobs:view-all'] });
    expect(kycCardView(null, { error: {} }).lines).toEqual(['Could not load KYC.']);
  });
  it('an answer already in hand is still shown while a refetch loads; a failure outranks stale data', () => {
    expect(kycCardView(kycOf(), { loading: true }).statusText).toBe('Passed');
    expect(kycCardView(kycOf(), { error: new Error('boom') }).statusText).toBe('Could not load');
  });
});

describe('screeningQueryErrorLines (F47)', () => {
  it('says nothing when both queries answered', () => {
    expect(screeningQueryErrorLines({ freshnessError: undefined, acceptancesError: undefined })).toEqual([]);
  });
  it('names each part that failed to load, with the server\'s reason', () => {
    expect(screeningQueryErrorLines({ freshnessError: new Error('f boom'), acceptancesError: undefined })).toEqual(['Could not check whether screened values changed: f boom']);
    expect(screeningQueryErrorLines({ freshnessError: undefined, acceptancesError: new Error('a boom') })).toEqual(['Could not load the acceptance records: a boom']);
  });
});

describe('screeningsFromRun', () => {
  const job = { homologyScreening: { status: 'FAILED' }, aclidScreening: { customerStatus: 'PASSED' } };
  it('Homology from the run, or the job until the runs query answers; KYC only from jobKyc (behaviour 13)', () => {
    expect(screeningsFromRun(job, null)).toMatchObject({ HOMOLOGY: 'FAILED', CUSTOMER: 'UNAVAILABLE' });
    expect(screeningsFromRun(job, base, false, kycOf())).toMatchObject({ HOMOLOGY: 'PASSED', CUSTOMER: 'PASSED' });
  });
  it('the KYC icon follows a loading or failed jobKyc rather than reading Not run (F47)', () => {
    expect(screeningsFromRun(job, base, false, null, { loading: true })).toMatchObject({ HOMOLOGY: 'PASSED', CUSTOMER: 'UNAVAILABLE' });
  });
  it('a job whose runs query answered with none reads Homology unavailable; KYC still from jobKyc (I2)', () => {
    expect(screeningsFromRun(job, null, true, kycOf())).toMatchObject({ HOMOLOGY: 'UNAVAILABLE', CUSTOMER: 'PASSED' });
  });
});

describe('aclidResultLegs (M2)', () => {
  it('credits Aclid with homology only for an Aclid screen, and with KYC only for a check with a requester', () => {
    expect(aclidResultLegs(base, kycOf())).toEqual({ HOMOLOGY: true, CUSTOMER: true });
    expect(aclidResultLegs({ ...base, aclid: null }, kycOf({ requesterId: null }))).toEqual({ HOMOLOGY: false, CUSTOMER: false });
    expect(aclidResultLegs(null, null)).toEqual({ HOMOLOGY: false, CUSTOMER: false });
  });
});

describe('staffHomologyNoteFromRun (M4)', () => {
  it('reads the run, so a lifted run does not repeat the job row\'s stale "still running"', () => {
    const { note } = staffHomologyNoteFromRun({ ...base, status: 'PASSED', aclid: { ...base.aclid!, homologyStatus: 'PASSED', detail: null } });
    expect(note).toContain('cleared by Aclid');
    expect(note).not.toContain('still running');
  });
  it('credits Aclid only when the run\'s SecureDNA leg is UNAVAILABLE with no batch (W1-M1)', () => {
    const { note } = staffHomologyNoteFromRun({
      ...base, status: 'PASSED', sequenceCount: 3,
      aclid: { ...base.aclid!, homologyStatus: 'PASSED', detail: null },
      secureDna: { batchId: null, status: 'UNAVAILABLE', detail: 'SecureDNA call failed' }
    });
    expect(note).toContain('3 sequences cleared by Aclid');
    expect(note).not.toContain('SecureDNA and Aclid');
  });
  it('credits both when the SecureDNA leg has a batch (W1-M1)', () => {
    const { note } = staffHomologyNoteFromRun({
      ...base, status: 'PASSED', sequenceCount: 3,
      aclid: { ...base.aclid!, homologyStatus: 'PASSED', detail: null },
      secureDna: { batchId: 'b1', status: 'PASSED', detail: null }
    });
    expect(note).toContain('cleared by SecureDNA and Aclid');
  });
  it('carries a SecureDNA backup sentence from the run', () => {
    const { backup } = staffHomologyNoteFromRun({ ...base, detail: 'SecureDNA backup (after Aclid error)', aclid: { ...base.aclid!, homologyStatus: 'UNAVAILABLE' } });
    expect(backup).toBe('SecureDNA backup (after Aclid error)');
  });
});

describe('Refresh (Review Focus 5)', () => {
  it.each([
    ['IN_PROGRESS', 'req_1', 'PASSED', true], ['NEEDS_REVIEW', 'req_1', 'PASSED', true], ['NEEDS_REVIEW', null, 'PASSED', false],
    ['PASSED', 'req_1', 'IN_PROGRESS', true], ['PASSED', 'req_1', 'PASSED', false], ['NOT_AVAILABLE', 'req_1', 'PASSED', false]
  ] as const)('Refresh results: KYC %s (requester %s), Aclid %s → %s (behaviour 14)', (status, requesterId, aclid, shown) => {
    expect(showRefreshResults({ ...base, aclid: { ...base.aclid!, homologyStatus: aclid } }, kycOf({ status, requesterId }))).toBe(shown);
  });
  it("reads KYC with no run, and never the run's customer leg", () => {
    expect(showRefreshResults(null, kycOf({ status: 'IN_PROGRESS' }))).toBe(true);
    expect(showRefreshResults({ ...base, customer: { status: 'IN_PROGRESS' } as any }, null)).toBe(false);
    expect(showRefreshResults(null, null)).toBe(false);
  });

  describe('screeningBusy (Review Focus 5)', () => {
    const now = Date.parse('2026-11-01T12:00:00Z');
    it("is busy during this page's own rerun", () => expect(screeningBusy({ status: 'PASSED' }, true, now)).toBe(true));
    it('is busy while a recent run is in progress', () => expect(screeningBusy({ status: 'IN_PROGRESS', startedAt: '2026-11-01T11:55:00Z' }, false, now)).toBe(true));
    it('frees the button when a run has sat in progress for over ten minutes', () => expect(screeningBusy({ status: 'IN_PROGRESS', startedAt: '2026-11-01T11:45:00Z' }, false, now)).toBe(false));
    it('frees the button when there is no start time', () => expect(screeningBusy({ status: 'IN_PROGRESS' }, false, now)).toBe(false));
    it('is free with no homology row', () => expect(screeningBusy(null, false, now)).toBe(false));
  });
});

describe('acceptanceGateView (behaviour 13)', () => {
  it('holds Accept while the answer is loading', () => {
    expect(acceptanceGateView({ data: undefined, loading: true, hasError: false })).toEqual({ disabled: true, note: 'Checking screening…' });
  });
  it.each(['CLEAR', 'NOT_REQUIRED'] as const)('%s leaves Accept on, with no note', (state) => {
    expect(acceptanceGateView({ data: { state, message: null }, loading: false, hasError: false })).toEqual({ disabled: false, note: null });
  });
  it.each(['NOT_RUN', 'IN_PROGRESS', 'NOT_PASSED', 'STALE'] as const)('%s disables Accept with the server\'s message', (state) => {
    expect(acceptanceGateView({ data: { state, message: 'Rerun screening.' }, loading: false, hasError: false })).toEqual({ disabled: true, note: 'Rerun screening.' });
  });
  it('a failed check leaves Accept on: the server still enforces the gate', () => {
    expect(acceptanceGateView({ data: undefined, loading: false, hasError: true })).toEqual({ disabled: false, note: null });
  });
});

describe('screeningOverrideOffered', () => {
  it('pins the label the setup doc quotes', () => expect(OVERRIDE_SCREENING_LABEL).toBe('Override screening and accept anyway'));
  it.each(['NOT_RUN', 'IN_PROGRESS', 'NOT_PASSED', 'STALE'] as const)('offers it to an Administrator when the gate is %s', (state) => {
    expect(screeningOverrideOffered({ data: { state, message: 'm' }, loading: false, canOverride: true })).toBe(true);
  });
  it.each(['CLEAR', 'NOT_REQUIRED'] as const)('does not offer it when the gate is %s', (state) => {
    expect(screeningOverrideOffered({ data: { state, message: null }, loading: false, canOverride: true })).toBe(false);
  });
  it('never offers it to a Technician (A4)', () => {
    expect(screeningOverrideOffered({ data: { state: 'NOT_RUN', message: 'm' }, loading: false, canOverride: false })).toBe(false);
  });
  it('does not offer it while loading or with no answer', () => {
    expect(screeningOverrideOffered({ data: undefined, loading: true, canOverride: true })).toBe(false);
    expect(screeningOverrideOffered({ data: undefined, loading: false, canOverride: true })).toBe(false);
  });
});

describe('homologyDetailsOpenable (I2 follow-up)', () => {
  it('opens the job\'s batch while the runs query has not answered', () => expect(homologyDetailsOpenable('b1', false)).toBe(true));
  it('opens nothing once the runs query answered with none', () => expect(homologyDetailsOpenable('b1', true)).toBe(false));
  it('opens nothing without a batch', () => expect(homologyDetailsOpenable(undefined, false)).toBe(false));
});

describe('Screen and KYC buttons (biosecurity-evaluate-and-tweak behaviour 1)', () => {
  it('Screen reads Screen, or Screening… while its call is in flight', () => {
    expect(screenButtonLabel(false)).toBe('Screen');
    expect(screenButtonLabel(true)).toBe('Screening…');
  });
  it('KYC reads KYC, or Running KYC… while its call is in flight', () => {
    expect(kycButtonLabel(false)).toBe('KYC');
    expect(kycButtonLabel(true)).toBe('Running KYC…');
  });
});

describe('screenPaneView (behaviour 15a)', () => {
  const nothing: ScreeningRunCard = { ...base, status: 'UNAVAILABLE', sequenceCount: 0, sequences: [], aclid: null };
  const kycBlock = { state: 'NOT_PASSED' as const, message: 'KYC has not been run for this customer. Run KYC before accepting this job.', screenState: 'CLEAR' as const, screenMessage: null };

  it('follows the Screen half: a KYC block never hides a passed screen', () => {
    expect(screenPaneView({ run: base, noRuns: false, homologyStatus: 'PASSED', homologyNote: '2 sequences cleared by Aclid', acceptance: kycBlock }))
      .toEqual({ status: 'Passed', color: 'success', description: '2 sequences cleared by Aclid' });
  });
  it("shows the Screen half's message when it blocks", () => {
    const stale = 'Screened values changed after the last screen. Press Screen before accepting this job.';
    expect(screenPaneView({ run: base, noRuns: false, homologyStatus: 'PASSED', homologyNote: null, acceptance: { state: 'STALE', message: stale, screenState: 'STALE', screenMessage: stale } }).description).toBe(stale);
  });
  it('reads Nothing to screen when the Screen half clears, whatever KYC says', () => {
    expect(screenPaneView({ run: nothing, noRuns: false, homologyStatus: 'UNAVAILABLE', homologyNote: null, acceptance: kycBlock }).status).toBe('Nothing to screen');
    expect(screenPaneView({ run: { ...nothing, unscreenedNotes: ['x'] }, noRuns: false, homologyStatus: 'UNAVAILABLE', homologyNote: null, acceptance: { state: 'NOT_PASSED', message: 'u', screenState: 'NOT_PASSED', screenMessage: 'u' } }).status).toBe('Unavailable');
  });
  it('with no runs: Not screened, with the NOT_RUN message or a fallback', () => {
    const notRun = 'This job has not been screened. Press Screen before accepting it.';
    expect(screenPaneView({ run: null, noRuns: true, homologyStatus: 'UNAVAILABLE', homologyNote: null, acceptance: { state: 'NOT_RUN', message: notRun, screenState: 'NOT_RUN', screenMessage: notRun } }))
      .toEqual({ status: 'Not screened', color: 'default', description: notRun });
    expect(screenPaneView({ run: null, noRuns: true, homologyStatus: 'UNAVAILABLE', homologyNote: null, acceptance: null }).description).toBe('No screening on record.');
  });
});

describe('screeningFreshnessWarning (behaviour 8)', () => {
  it('names the last screen when values changed', () => {
    const at = '2026-12-01T15:04:00.000Z';
    expect(screeningFreshnessWarning({ changedSinceLastScreen: true, lastScreenedAt: at })).toBe(`Screened values changed since the last screen on ${formatSOWInstant(at, 'datetime')}. Press Screen to screen them.`);
    expect(screeningFreshnessWarning({ changedSinceLastScreen: true, lastScreenedAt: null })).toBe('Screened values changed since the last screen. Press Screen to screen them.');
  });
  it('nothing when unchanged or not yet known', () => {
    expect(screeningFreshnessWarning({ changedSinceLastScreen: false, lastScreenedAt: '2026-12-01T15:04:00.000Z' })).toBeNull();
    expect(screeningFreshnessWarning(null)).toBeNull();
  });
});

describe('acceptanceRecordView (F24, A3)', () => {
  const at = '2026-12-08T15:04:00.000Z';
  const record: ScreeningAcceptance = {
    id: 'a1', jobId: 'j1', operationId: 'op1', acceptedAt: at, acceptedByName: 'Ada Lovelace', acceptedJobVersionNumber: 2, overridden: false,
    gateState: 'CLEAR', gateMessage: null,
    screen: { runId: 'r1', status: 'PASSED', trigger: 'RERUN', startedAt: '2026-12-08T14:00:00.000Z', completedAt: '2026-12-08T14:02:00.000Z', sequenceCount: 3, unscreenedNoteCount: 0, aclidHomologyStatus: 'PASSED', triggeredBy: 'Sam Staff' },
    kyc: {
      checkId: 'k1', state: 'CURRENT', status: 'PASSED', verdict: 'no_issues_found', decisionStatus: null, startedAt: '2026-12-03T10:00:00.000Z', completedAt: '2026-12-03T10:01:00.000Z',
      triggeredBy: 'Sam Staff', fromJobId: null, fromJobName: null, name: 'Ada Lovelace', company: 'BU', email: 'ada@bu.edu'
    }
  };

  it('reads a plain acceptance in plain words', () => {
    expect(acceptanceRecordView(record)).toEqual({
      id: 'a1',
      accepted: `Accepted ${formatSOWInstant(at, 'datetime')} by Ada Lovelace`,
      overrideMessage: null,
      homology: `Homology: Passed · screened ${formatSOWInstant('2026-12-08T14:02:00.000Z', 'datetime')} by Sam Staff`,
      kyc: `KYC: Passed ${formatSOWInstant('2026-12-03T10:01:00.000Z', 'datetime')}`,
      kycFromJob: null,
      kycCovered: 'Ada Lovelace, BU, ada@bu.edu'
    });
  });

  describe('reads a lapsed KYC in the card\'s words (F44)', () => {
    const done = formatSOWInstant('2026-12-03T10:01:00.000Z', 'datetime');
    it.each([['DETAILS_CHANGED', 'Details changed'], ['EXPIRED', 'Expired']] as const)('a PASSED check the gate read as %s says "%s"', (state, word) => {
      const view = acceptanceRecordView({ ...record, overridden: true, kyc: { ...record.kyc!, state, status: 'PASSED' } });
      expect(view.kyc).toBe(`KYC: ${word} ${done}`);
      expect(view.kyc).toBe(`KYC: ${kycCardView(kycOf({}, state)).statusText} ${done}`);
    });
  });

  it('marks an override and carries the gate message it passed', () => {
    const view = acceptanceRecordView({ ...record, overridden: true, gateState: 'NOT_RUN', gateMessage: 'This job has not been screened. Press Screen before accepting it.' });
    expect(view.accepted).toBe(`Accepted ${formatSOWInstant(at, 'datetime')} by Ada Lovelace · screening override`);
    expect(view.overrideMessage).toBe('This job has not been screened. Press Screen before accepting it.');
  });

  it('names the job a KYC was reused from, and drops the missing email', () => {
    const view = acceptanceRecordView({ ...record, kyc: { ...record.kyc!, fromJobId: 'j0', fromJobName: 'Earlier job', email: null } });
    expect(view.kycFromJob).toEqual({ id: 'j0', name: 'Earlier job' });
    expect(view.kycCovered).toBe('Ada Lovelace, BU');
  });

  describe('reads the Screen half by the card\'s Nothing to screen rule (F28, F29)', () => {
    const screened = `screened ${formatSOWInstant('2026-12-08T14:02:00.000Z', 'datetime')} by Sam Staff`;
    const homologyOf = (screen: Partial<ScreeningAcceptanceScreen>): string => acceptanceRecordView({ ...record, screen: { ...record.screen!, ...screen } }).homology;

    it('a zero-sequence screen with unscreened notes (the job could not be read) reads Unavailable, as the card does', () => {
      expect(homologyOf({ status: 'UNAVAILABLE', sequenceCount: 0, unscreenedNoteCount: 1 })).toBe(`Homology: Unavailable · ${screened}`);
    });

    it('a zero-sequence screen with no notes reads Nothing to screen', () => {
      expect(homologyOf({ status: 'UNAVAILABLE', sequenceCount: 0, unscreenedNoteCount: 0 })).toBe(`Homology: Nothing to screen · ${screened}`);
    });

    it('an unavailable screen that had sequences reads Unavailable', () => {
      expect(homologyOf({ status: 'UNAVAILABLE', sequenceCount: 2, unscreenedNoteCount: 0 })).toBe(`Homology: Unavailable · ${screened}`);
    });
  });

  describe('reads the same headline word as the card for the same run (F30: one rule for both)', () => {
    const screened = `screened ${formatSOWInstant('2026-12-08T14:02:00.000Z', 'datetime')} by Sam Staff`;
    const aclid = (homologyStatus: ScreeningRunCard['status']) => ({ ...base.aclid!, homologyStatus });
    /** What the backend's `screenSnapshot` freezes from this run; a new headline input fails to compile until it is derived here. */
    const frozenInputs = (run: ScreeningRunCard): HomologyHeadlineInput => ({
      status: run.status,
      sequenceCount: run.sequenceCount,
      unscreenedNoteCount: (run.unscreenedNotes ?? []).length,
      aclidHomologyStatus: run.aclid?.homologyStatus ?? null
    });
    const frozen = (run: ScreeningRunCard): ScreeningAcceptanceScreen => ({ ...record.screen!, ...frozenInputs(run) });
    const zero = { sequenceCount: 0, sequences: [] };

    it.each<[string, ScreeningRunCard, string]>([
      ['passed', base, 'Passed'],
      ['failed', { ...base, status: 'FAILED', aclid: aclid('FAILED') }, 'Failed'],
      ['in progress (the run still going)', { ...base, status: 'IN_PROGRESS', completedAt: null, aclid: aclid('IN_PROGRESS') }, 'In progress'],
      ['unavailable while its Aclid leg is still screening', { ...base, status: 'UNAVAILABLE', aclid: aclid('IN_PROGRESS') }, 'In progress'],
      ['nothing to screen', { ...base, ...zero, status: 'UNAVAILABLE', aclid: { ...aclid('UNAVAILABLE'), screenId: null } }, 'Nothing to screen'],
      ['zero sequences with unscreened notes', { ...base, ...zero, status: 'UNAVAILABLE', aclid: null, unscreenedNotes: ["Could not read the job's sequences: boom"] }, 'Unavailable'],
      ['unavailable with sequences', { ...base, status: 'UNAVAILABLE', aclid: aclid('UNAVAILABLE') }, 'Unavailable'],
      ['a record frozen before the note count and Aclid status were kept (count 0, Aclid null)', { ...base, ...zero, status: 'UNAVAILABLE', aclid: null }, 'Nothing to screen']
    ])('%s', (_case, run, word) => {
      expect(homologyCardView(run).statusText).toBe(word);
      expect(acceptanceRecordView({ ...record, screen: frozen(run) }).homology).toBe(`Homology: ${homologyCardView(run).statusText} · ${screened}`);
    });
  });

  it('says so when a half is missing', () => {
    const view = acceptanceRecordView({ ...record, screen: null, kyc: null });
    expect(view.homology).toBe('Homology: no screen on record');
    expect(view.kyc).toBe('KYC: none on record');
    expect(view.kycCovered).toBeNull();
    expect(view.kycFromJob).toBeNull();
  });
});
