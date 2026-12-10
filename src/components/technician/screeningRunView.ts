import { formatSOWInstant } from '../../utils/sowDateUtils';
import { formatGqlError } from '../../utils/gqlError';
import {
  biosecurityFromJob,
  biosecurityStatusColor,
  biosecurityStatusLabel,
  staffHomologyNote,
  type BiosecurityScreeningStatus,
  type BiosecurityScreenings
} from './biosecurityStatus';
import { ACLID_FRAMEWORK_LABELS, ACLID_REASON_CODES } from './aclidReasonCodes';
import type { ChipStatusColor } from '../../utils/technicianProcessStatus';
import type { CustomerScreeningStatus, JobAcceptanceScreening, JobKycState, JobKyc, JobScreeningFreshness, ScreeningAcceptance, ScreeningRunCard, ScreeningRunSummary } from './screeningRunTypes';
import type { ScreeningBatch } from '../../securedna/types';

export const NO_SCREENINGS_TEXT = 'No screenings recorded yet';
export const DETAILS_NOT_AVAILABLE_TEXT = 'Details not available yet';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One history entry: `<date time> · <outcome> · <n> sequences`. */
export function screeningRunOptionLabel(run: Pick<ScreeningRunSummary, 'startedAt' | 'status' | 'sequenceCount'>): string {
  const n = run.sequenceCount;
  return `${formatSOWInstant(run.startedAt, 'datetime')} · ${biosecurityStatusLabel(run.status)} · ${n} ${n === 1 ? 'sequence' : 'sequences'}`;
}

/** The second line: who or what started it, and how many values were not DNA. */
export function screeningRunSecondary(run: Pick<ScreeningRunSummary, 'trigger' | 'triggeredBy' | 'skippedCount'>): string {
  const who = run.trigger === 'RERUN' ? (run.triggeredBy ? `Rerun by ${run.triggeredBy}` : 'Rerun') : 'On submission';
  return run.skippedCount > 0 ? `${who} · ${run.skippedCount} skipped` : who;
}

export function regulatoryLabel(status: unknown): string {
  if (status === 'controlled') return 'Controlled';
  if (status === 'not_controlled') return 'Not controlled';
  return '—';
}

/** The spec's description of a reason code under its framework, else among the common exemptions. */
export function reasonCodeDescription(framework: string, code: string | null | undefined): string | null {
  if (!code) return null;
  return ACLID_REASON_CODES[framework]?.[code] ?? ACLID_REASON_CODES['*']?.[code] ?? null;
}

export interface FindingRow {
  framework: string;
  frameworkLabel: string;
  reasonCode: string | null;
  reasonDescription: string | null;
  regulatoryStatus: string | null;
  material: string | null;
}

/** Aclid `findings` (framework → Finding) as rows; anything that is not a Finding is skipped. */
export function aclidFindingRows(findings: unknown): FindingRow[] {
  if (!isObject(findings)) return [];
  return Object.entries(findings)
    .filter((entry): entry is [string, Json] => isObject(entry[1]))
    .map(([framework, finding]) => ({
      framework,
      frameworkLabel: ACLID_FRAMEWORK_LABELS[framework] ?? framework,
      reasonCode: str(finding.reason_code),
      reasonDescription: reasonCodeDescription(framework, str(finding.reason_code)),
      regulatoryStatus: str(finding.regulatory_status),
      material: str(finding.material)
    }));
}

const RISK_FACTORS: ReadonlyArray<[string, string]> = [
  ['distant_matches', 'Only distant matches'],
  ['poorly_characterized', 'Poorly characterized'],
  ['close_match', 'Close sequence match'],
  ['virulence', 'Key virulence protein covered'],
  ['virulence_covered', 'High pathogenesis gene coverage']
];

export interface MaterialRow {
  material: string;
  controlType: string | null;
  coverage: number | null;
  uniqueCoverage: number | null;
  totalSequences: number | null;
  riskFactors: Array<{ key: string; label: string; on: boolean }>;
}

/** Aclid `material_summary` (material → MaterialSummary) as rows, with all five risk factors in the spec's order. */
export function materialRows(summary: unknown): MaterialRow[] {
  if (!isObject(summary)) return [];
  return Object.entries(summary)
    .filter((entry): entry is [string, Json] => isObject(entry[1]))
    .map(([material, m]) => {
      const factors = isObject(m.risk_factors) ? m.risk_factors : {};
      return {
        material,
        controlType: str(m.control_type),
        coverage: num(m.coverage),
        uniqueCoverage: num(m.unique_coverage),
        totalSequences: num(m.total_sequences),
        riskFactors: RISK_FACTORS.map(([key, label]) => ({ key, label, on: factors[key] === true }))
      };
    });
}

export interface MatchRow {
  organism: string | null;
  gene: string | null;
  function: string | null;
  pident: number | null;
  qcov: number | null;
  evalue: number | null;
  pathogenesis: boolean;
  housekeeping: boolean;
  funsocs: string[];
}

export interface MatchGroupView {
  regulatoryStatus: string | null;
  findings: FindingRow[];
  matches: MatchRow[];
}

/** One sequence's `MatchGroup` from the details map (keyed by slice name), or null when absent. */
export function sequenceMatchGroup(details: unknown, name: string): MatchGroupView | null {
  if (!isObject(details) || !isObject(details[name])) return null;
  const group = details[name] as Json;
  const matches = Array.isArray(group.matches) ? group.matches.filter(isObject) : [];
  return {
    regulatoryStatus: str(group.regulatory_status),
    findings: aclidFindingRows(group.findings),
    matches: matches.map((m) => ({
      organism: str(m.organism),
      gene: str(m.gene),
      function: str(m.function),
      pident: num(m.pident),
      qcov: num(m.qcov),
      evalue: num(m.evalue),
      pathogenesis: m.pathogenesis === true,
      housekeeping: m.housekeeping === true,
      funsocs: Array.isArray(m.funsocs) ? m.funsocs.filter(isObject).map((f) => str(f.name)).filter((n): n is string => !!n) : []
    }))
  };
}

/** SecureDNA hazard hits per slice name, for the sequence table. */
export function secureDnaHitCounts(batch: Pick<ScreeningBatch, 'sequences'> | null | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  for (const slice of batch?.sequences ?? []) {
    const name = (slice as { name?: string }).name;
    if (name) counts.set(name, (slice.threats ?? []).length);
  }
  return counts;
}

/**
 * Whether the run modal should still spin. A run that resolved `null` (no error) is loaded: the
 * modal says "No screening run found." Data for a different run than the one requested is stale.
 */
export function screeningRunIsLoading(args: { loading: boolean; hasError: boolean; data: { screeningRun: { id: string } | null } | undefined; requestedId: string | null }): boolean {
  if (args.loading) return true;
  if (args.hasError) return false;
  if (!args.data) return true;
  return args.data.screeningRun !== null && args.data.screeningRun.id !== args.requestedId;
}

export const PLANNED_FEATURE_TEXT = 'Planned feature; implementation pending';
export const NOT_SCREENED_TEXT = 'Not screened';

export interface ScreeningCardView {
  status: BiosecurityScreeningStatus;
  statusText: string;
  lines: string[];
}

const HOMOLOGY_TEXT: Record<BiosecurityScreeningStatus, string> = {
  PASSED: 'Passed',
  FAILED: 'Failed',
  IN_PROGRESS: 'In progress',
  UNAVAILABLE: 'Unavailable'
};

export const NOTHING_TO_SCREEN_TEXT = 'Nothing to screen';

/**
 * Every input the Homology headline reads. The Screen half frozen on an acceptance record
 * (`ScreeningAcceptanceScreen`) carries each one under the same name, so the record passes itself in
 * and a field added here that the record does not freeze fails to compile.
 */
export interface HomologyHeadlineInput {
  status: BiosecurityScreeningStatus;
  sequenceCount: number;
  unscreenedNoteCount: number;
  /** The run's Aclid leg; null when it had none. */
  aclidHomologyStatus: BiosecurityScreeningStatus | null;
}

function headlineInputOf(run: ScreeningRunCard): HomologyHeadlineInput {
  return {
    status: run.status,
    sequenceCount: run.sequenceCount,
    unscreenedNoteCount: (run.unscreenedNotes ?? []).length,
    aclidHomologyStatus: run.aclid?.homologyStatus ?? null
  };
}

/**
 * Unavailable only because it found no DNA, and its Aclid leg is not still running. A run with
 * unscreened notes (a collection threw, a table could not be read) also has zero sequences, but it
 * blocks, so it is not "nothing to screen".
 */
function foundNothingToScreen(input: HomologyHeadlineInput): boolean {
  return input.status === 'UNAVAILABLE' && input.sequenceCount === 0 && input.unscreenedNoteCount === 0 && input.aclidHomologyStatus !== 'IN_PROGRESS';
}

/**
 * The Homology headline, the one rule behind the card and the acceptance record: Not screened with
 * no run, Nothing to screen, In progress while Aclid is still screening a run that otherwise reads
 * unavailable, and the run's own status otherwise.
 */
export function homologyHeadline(input: HomologyHeadlineInput | null): { status: BiosecurityScreeningStatus; statusText: string } {
  if (!input) return { status: 'UNAVAILABLE', statusText: NOT_SCREENED_TEXT };
  if (foundNothingToScreen(input)) return { status: 'UNAVAILABLE', statusText: NOTHING_TO_SCREEN_TEXT };
  const status: BiosecurityScreeningStatus = input.status === 'UNAVAILABLE' && input.aclidHomologyStatus === 'IN_PROGRESS' ? 'IN_PROGRESS' : input.status;
  return { status, statusText: HOMOLOGY_TEXT[status] };
}

/** A completed run that found no DNA to screen, and whose Aclid leg is not still running. */
export function isNothingToScreen(run: ScreeningRunCard | null | undefined): boolean {
  return !!run && foundNothingToScreen(headlineInputOf(run));
}

/**
 * Whether the pane may read "Nothing to screen". The card speaks for homology alone; the pane speaks
 * for the job, so it needs the server's gate to agree that nothing blocks acceptance.
 */
export function paneNothingToScreen(
  run: ScreeningRunCard | null | undefined,
  acceptanceState: JobAcceptanceScreening['state'] | null | undefined
): boolean {
  return isNothingToScreen(run) && (acceptanceState === 'CLEAR' || acceptanceState === 'NOT_REQUIRED');
}

/** The Homology card for a run: the count, Aclid's regulatory status and findings, SecureDNA's verdict. */
export function homologyCardView(run: ScreeningRunCard | null): ScreeningCardView {
  const { status, statusText } = homologyHeadline(run && headlineInputOf(run));
  if (!run) return { status, statusText, lines: [] };
  if (statusText === NOTHING_TO_SCREEN_TEXT) return { status, statusText, lines: run.detail ? [run.detail] : [] };
  const notes = run.unscreenedNotes ?? [];

  const lines: string[] = [];
  if ((status === 'PASSED' || status === 'FAILED') && run.sequenceCount > 0) {
    const bp = run.sequences.reduce((sum, s) => sum + s.length, 0);
    lines.push(`${run.sequenceCount} ${run.sequenceCount === 1 ? 'sequence' : 'sequences'} · ${bp.toLocaleString('en-US')} bp screened`);
  }
  if (run.aclid) {
    const finished = run.aclid.homologyStatus === 'PASSED' || run.aclid.homologyStatus === 'FAILED';
    if (finished && run.aclid.regulatoryStatus) lines.push(`Regulatory status: ${regulatoryLabel(run.aclid.regulatoryStatus)}`);
    const rows = aclidFindingRows(run.aclid.findings);
    if (finished && rows.length === 0) lines.push('No findings');
    for (const r of rows) lines.push(`${r.frameworkLabel}: ${r.reasonCode ?? '—'}${r.material ? ` · ${r.material}` : ''}`);
  }
  if (run.secureDna) lines.push(`SecureDNA: ${biosecurityStatusLabel(run.secureDna.status)}`);
  if (status !== 'PASSED' && run.detail) lines.push(run.detail);
  lines.push(...notes);
  return { status, statusText, lines };
}

const CUSTOMER_VIEW: Record<CustomerScreeningStatus, { tone: BiosecurityScreeningStatus; text: string }> = {
  PASSED: { tone: 'PASSED', text: 'Passed' },
  NEEDS_REVIEW: { tone: 'FAILED', text: 'Needs review' },
  FAILED: { tone: 'FAILED', text: 'Failed' },
  IN_PROGRESS: { tone: 'IN_PROGRESS', text: 'In progress' },
  NOT_AVAILABLE: { tone: 'UNAVAILABLE', text: 'Not available' },
  NOT_RUN: { tone: 'UNAVAILABLE', text: 'Not run' },
  UNAVAILABLE: { tone: 'UNAVAILABLE', text: 'Unavailable' }
};

const NOT_AVAILABLE_LINE = 'Customer screening is not enabled for this Aclid account.';
const NOT_RUN_LINE = 'This run has no Aclid screen to attach it to.';
/** A run written before the customer leg existed, or by a path that never runs it, has no leg at all. */
const NO_LEG_TEXT = 'Not part of this run';
const NO_LEG_LINE = 'Customer screening was not part of this run.';
const CHECK_STATES: Record<string, string> = { confirmed: 'Confirmed', could_not_confirm: 'Could not confirm', issue: 'Issue', not_run: 'Not run' };
const CHECK_GROUPS: Record<string, string> = { person: 'Person', institution: 'Institution' };

/** The verdict and each person and institution check of a customer result, then its detail when it did not pass. */
function customerResultLines(leg: { status: CustomerScreeningStatus; verdict: string | null; checks: unknown; detail: string | null }): string[] {
  const lines: string[] = [];
  if (leg.verdict) lines.push(`Verdict: ${leg.verdict.replace(/_/g, ' ')}`);
  if (Array.isArray(leg.checks)) {
    for (const c of leg.checks) {
      if (!isObject(c)) continue;
      const finding = str(c.finding);
      if (!finding) continue;
      const group = str(c.group);
      const state = str(c.state);
      const label = [group && (CHECK_GROUPS[group] ?? group), state && (CHECK_STATES[state] ?? state)].filter(Boolean).join(' · ');
      lines.push(label ? `${label}: ${finding}` : finding);
    }
  }
  if (leg.detail && leg.status !== 'PASSED') lines.push(leg.detail);
  return lines;
}

/** The Customer section of a run written before KYC moved to its own check: Aclid's verdict, then each check. */
export function customerCardView(run: ScreeningRunCard | null): ScreeningCardView {
  if (!run) return { status: 'UNAVAILABLE', statusText: NOT_SCREENED_TEXT, lines: [] };
  const leg = run.customer;
  if (!leg) return { status: 'UNAVAILABLE', statusText: NO_LEG_TEXT, lines: [NO_LEG_LINE] };
  const { tone, text } = CUSTOMER_VIEW[leg.status] ?? CUSTOMER_VIEW.UNAVAILABLE;
  const lines: string[] = [];
  if (leg.status === 'NOT_AVAILABLE') lines.push(NOT_AVAILABLE_LINE);
  else if (leg.status === 'NOT_RUN') lines.push(NOT_RUN_LINE);
  else lines.push(...customerResultLines(leg));
  return { status: tone, statusText: text, lines };
}

const KYC_NOT_RUN_LINE = 'KYC has not been run for this customer.';
const KYC_NOT_AVAILABLE_LINE = "KYC is not enabled on the lab's Aclid account.";
const KYC_DETAILS_CHANGED_LINE = "The customer's name, institute or email changed after this KYC. Run KYC again.";
const KYC_EXPIRED_LINE = 'This KYC is more than 12 months old. Run KYC again.';

/** What a lapsed KYC reads, in the card's words; null for any other state. One rule for the card and the acceptance record. */
function kycLapse(state: JobKycState | null | undefined): { text: string; line: string } | null {
  if (state === 'DETAILS_CHANGED') return { text: 'Details changed', line: KYC_DETAILS_CHANGED_LINE };
  if (state === 'EXPIRED') return { text: 'Expired', line: KYC_EXPIRED_LINE };
  return null;
}

export const KYC_CHECKING_TEXT = 'Checking KYC…';
const KYC_COULD_NOT_LOAD_TEXT = 'Could not load';

/**
 * The `jobKyc` query's state, so a slow or failed read is never taken for a customer who was not checked, and
 * `noEmail` when the loaded job has no customer email (the trimmed email is empty, as the server decides it).
 */
export interface KycQueryState {
  loading?: boolean;
  error?: unknown;
  noEmail?: boolean;
}

/**
 * The KYC card: the customer's check from `jobKyc`, and the job it was reused from when it was not run for this one.
 * A failed query reads as the failure and a query still loading with nothing in hand reads "Checking KYC…"; neither
 * reads "Not run", which would claim something about the customer that may be false. With no check, a job with no
 * customer email shows the server's reason KYC cannot run; any other job reads the plain line, never the gate's
 * "before accepting" sentence, which is wrong once the job is accepted.
 */
export function kycCardView(kyc: JobKyc | null, query: KycQueryState = {}): ScreeningCardView & { fromJob: { id: string; name: string } | null } {
  if (query.error) return { status: 'UNAVAILABLE', statusText: KYC_COULD_NOT_LOAD_TEXT, lines: [formatGqlError(query.error, 'Could not load KYC.')], fromJob: null };
  if (!kyc && query.loading) return { status: 'UNAVAILABLE', statusText: KYC_CHECKING_TEXT, lines: [], fromJob: null };
  const check = kyc?.check;
  if (!kyc || !check) return { status: 'UNAVAILABLE', statusText: 'Not run', lines: [query.noEmail && kyc?.message ? kyc.message : KYC_NOT_RUN_LINE], fromJob: null };
  const fromJob = kyc.fromJobId ? { id: kyc.fromJobId, name: kyc.fromJobName ?? 'another job' } : null;
  const ran = `Run ${formatSOWInstant(check.startedAt, 'datetime')}${check.triggeredBy ? ` by ${check.triggeredBy}` : ''}`;
  const lapse = kycLapse(kyc.state);
  if (lapse) return { status: 'UNAVAILABLE', statusText: lapse.text, lines: [ran, lapse.line], fromJob };
  const { tone, text } = CUSTOMER_VIEW[check.status] ?? CUSTOMER_VIEW.UNAVAILABLE;
  const lines = [ran, ...(check.status === 'NOT_AVAILABLE' ? [KYC_NOT_AVAILABLE_LINE] : customerResultLines(check))];
  return { status: tone, statusText: text, lines, fromJob };
}

/** One line each for the freshness and acceptance-record reads that failed, so a missing part is never silent. */
export function screeningQueryErrorLines(errors: { freshnessError?: unknown; acceptancesError?: unknown }): string[] {
  const lines: string[] = [];
  if (errors.freshnessError) lines.push(`Could not check whether screened values changed: ${formatGqlError(errors.freshnessError, 'request failed')}`);
  if (errors.acceptancesError) lines.push(`Could not load the acceptance records: ${formatGqlError(errors.acceptancesError, 'request failed')}`);
  return lines;
}

/**
 * The pane's glance statuses: the run's when there is one, the job's own fields otherwise. Once the
 * runs query has answered with none (`noRuns`), the job's old Homology row is not a result the gate
 * accepts, so it reads unavailable beside "Not screened". KYC is the customer's, not the run's: it
 * always comes from `jobKyc`.
 */
export function screeningsFromRun(
  job: Parameters<typeof biosecurityFromJob>[0],
  run: ScreeningRunCard | null,
  noRuns = false,
  kyc: JobKyc | null = null,
  kycQuery: KycQueryState = {}
): BiosecurityScreenings {
  const fromJob = { ...biosecurityFromJob(job), CUSTOMER: kycCardView(kyc, kycQuery).status };
  if (!run) return noRuns ? { ...fromJob, HOMOLOGY: 'UNAVAILABLE' } : fromJob;
  return { ...fromJob, HOMOLOGY: homologyCardView(run).status };
}

/** Which cards carry the Aclid mark: only a leg that has an Aclid result. */
export function aclidResultLegs(run: ScreeningRunCard | null, kyc: JobKyc | null = null): { HOMOLOGY: boolean; CUSTOMER: boolean } {
  return { HOMOLOGY: Boolean(run?.aclid?.screenId), CUSTOMER: Boolean(kyc?.check?.requesterId) };
}

/**
 * Homology's pane note built from the run, which a refresh keeps current, rather than from the
 * job's stored row, which a refresh that lifts the run leaves behind.
 */
export function staffHomologyNoteFromRun(run: ScreeningRunCard): { note: string | null; backup: string | null } {
  return staffHomologyNote(
    {
      status: homologyCardView(run).status,
      detail: run.detail,
      sequenceCount: run.sequenceCount,
      // SecureDNA is credited only when it returned a batch; a leg that threw stores none.
      batchId: run.secureDna?.batchId ?? null
    },
    run.aclid ? { screenId: run.aclid.screenId, homologyStatus: run.aclid.homologyStatus, regulatoryStatus: run.aclid.regulatoryStatus, detail: run.aclid.detail } : null
  );
}

/**
 * Whether the Homology icon can open the job's SecureDNA batch. Once the runs query has answered
 * with none, the icon shows Not available and opens nothing; until it answers, the job's batch stands in.
 */
export function homologyDetailsOpenable(batchId: string | null | undefined, noRuns: boolean): boolean {
  return Boolean(batchId) && !noRuns;
}

const STUCK_RUN_MS = 10 * 60 * 1000;

export function screenButtonLabel(busy: boolean): 'Screening…' | 'Screen' {
  return busy ? 'Screening…' : 'Screen';
}

export function kycButtonLabel(busy: boolean): 'Running KYC…' | 'KYC' {
  return busy ? 'Running KYC…' : 'KYC';
}

/**
 * The pane's status, color and line, from the Screen half alone (15a): a KYC block never shows here,
 * and nothing in it reads `run.customer`. The gate's Screen half (`screenState`) decides "Nothing to
 * screen"; with no runs the pane says Not screened.
 */
export function screenPaneView(args: {
  run: ScreeningRunCard | null;
  noRuns: boolean;
  acceptance: JobAcceptanceScreening | null;
  homologyStatus: BiosecurityScreeningStatus;
  homologyNote: string | null;
}): { status: string; color: ChipStatusColor; description: string | null } {
  const { run, noRuns, acceptance, homologyStatus, homologyNote } = args;
  const screenState = acceptance?.screenState;
  const screenMessage = acceptance?.screenMessage ?? null;
  if (noRuns) {
    return {
      status: NOT_SCREENED_TEXT,
      color: 'default',
      description: screenState === 'NOT_RUN' && screenMessage ? screenMessage : 'No screening on record.'
    };
  }
  const nothing = homologyStatus === 'UNAVAILABLE' && paneNothingToScreen(run, screenState);
  return {
    status: nothing ? NOTHING_TO_SCREEN_TEXT : biosecurityStatusLabel(homologyStatus),
    color: biosecurityStatusColor(homologyStatus),
    description: screenMessage ?? homologyNote ?? null
  };
}

/** The always-visible warning that a screened value changed after the newest screen, or null. */
export function screeningFreshnessWarning(freshness: JobScreeningFreshness | null): string | null {
  if (!freshness?.changedSinceLastScreen) return null;
  const on = freshness.lastScreenedAt ? ` on ${formatSOWInstant(freshness.lastScreenedAt, 'datetime')}` : '';
  return `Screened values changed since the last screen${on}. Press Screen to screen them.`;
}

/** Refresh re-reads Aclid's KYC verdict and screen; worth offering only while one of them is still open. */
export function showRefreshResults(run: ScreeningRunCard | null, kyc: JobKyc | null = null): boolean {
  if (run?.aclid?.homologyStatus === 'IN_PROGRESS') return true;
  const check = kyc?.check;
  return Boolean(check?.requesterId) && (check?.status === 'IN_PROGRESS' || check?.status === 'NEEDS_REVIEW');
}

/**
 * Whether the screening button is held. A row left IN_PROGRESS by a server crash frees itself after
 * ten minutes (the longest real run is about three), so the acceptance gate cannot wedge a job.
 */
export function screeningBusy(
  homology: { status?: string | null; startedAt?: string | null } | null | undefined,
  rerunning: boolean,
  nowMs: number
): boolean {
  if (rerunning) return true;
  if (homology?.status !== 'IN_PROGRESS' || !homology.startedAt) return false;
  return nowMs - Date.parse(homology.startedAt) < STUCK_RUN_MS;
}

/**
 * The Review modal's Accept gate, the UI twin of the server's. While the answer loads Accept is held;
 * a failed check leaves it on, because the server refuses an ungated accept regardless.
 */
export function acceptanceGateView(args: {
  data: JobAcceptanceScreening | null | undefined;
  loading: boolean;
  hasError: boolean;
}): { disabled: boolean; note: string | null } {
  const { data, loading, hasError } = args;
  if (loading) return { disabled: true, note: 'Checking screening…' };
  if (hasError || !data) return { disabled: false, note: null };
  if (data.state === 'CLEAR' || data.state === 'NOT_REQUIRED') return { disabled: false, note: null };
  return { disabled: true, note: data.message };
}

/** The Review modal's override label; the setup doc quotes it. */
export const OVERRIDE_SCREENING_LABEL = 'Override screening and accept anyway';

/**
 * Whether the Review modal offers the screening override: only once the gate has answered that it
 * blocks, and only to an Administrator (`canOverride`); the server refuses a Technician (A4).
 */
export function screeningOverrideOffered(args: {
  data: JobAcceptanceScreening | null | undefined;
  loading: boolean;
  canOverride: boolean;
}): boolean {
  const { data, loading, canOverride } = args;
  if (!canOverride || loading || !data) return false;
  return data.state !== 'CLEAR' && data.state !== 'NOT_REQUIRED';
}

export interface AcceptanceRecordView {
  id: string;
  accepted: string;
  /** The gate message an override passed; null for a plain acceptance. */
  overrideMessage: string | null;
  homology: string;
  kyc: string;
  kycFromJob: { id: string; name: string } | null;
  /** Who the KYC covered: name, institute, email. */
  kycCovered: string | null;
}

/** One acceptance record in plain words: when and by whom, and the Screen and KYC it was accepted on. */
export function acceptanceRecordView(record: ScreeningAcceptance): AcceptanceRecordView {
  const when = (value: string | null | undefined): string => formatSOWInstant(value, 'datetime');
  const { screen, kyc } = record;
  // The frozen Screen half carries every input the card's headline reads, so it reads the same word.
  const homology = screen
    ? `Homology: ${homologyHeadline(screen).statusText} · screened ${when(screen.completedAt ?? screen.startedAt)}${screen.triggeredBy ? ` by ${screen.triggeredBy}` : ''}`
    : 'Homology: no screen on record';
  return {
    id: record.id,
    accepted: `Accepted ${when(record.acceptedAt)} by ${record.acceptedByName}${record.overridden ? ' · screening override' : ''}`,
    overrideMessage: record.overridden ? record.gateMessage : null,
    homology,
    // A check the gate read as lapsed says so, as the card does, whatever status it once had.
    kyc: kyc ? `KYC: ${kycLapse(kyc.state)?.text ?? (CUSTOMER_VIEW[kyc.status] ?? CUSTOMER_VIEW.UNAVAILABLE).text} ${when(kyc.completedAt ?? kyc.startedAt)}` : 'KYC: none on record',
    kycFromJob: kyc?.fromJobId ? { id: kyc.fromJobId, name: kyc.fromJobName ?? 'another job' } : null,
    kycCovered: kyc ? [kyc.name, kyc.company, kyc.email].filter(Boolean).join(', ') || null : null
  };
}
