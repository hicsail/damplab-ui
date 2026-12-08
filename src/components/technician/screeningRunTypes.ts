import type { BiosecurityScreeningStatus } from './biosecurityStatus';

/**
 * Hand-written mirror of the backend's ScreeningRun GraphQL types (biosecurity-update), like
 * src/securedna/types.ts for ScreeningBatch. src/gql/graphql.ts carries none of the biosecurity
 * types; regenerate it with codegen against a backend that has them if it ever needs to.
 */
export type ScreeningRunTrigger = 'SUBMISSION' | 'RERUN';

export interface ScreeningRunSummary {
  id: string;
  jobId: string;
  trigger: ScreeningRunTrigger;
  triggeredBy: string | null;
  status: BiosecurityScreeningStatus;
  startedAt: string;
  completedAt: string | null;
  sequenceCount: number;
  skippedCount: number;
  detail: string | null;
}

export interface ScreeningRunSequence {
  name: string;
  label: string;
  length: number;
  aclidEligible: boolean;
}

export interface ScreeningRunAclidLeg {
  screenId: string | null;
  homologyStatus: BiosecurityScreeningStatus;
  status: string | null;
  regulatoryStatus: string | null;
  verificationStatus: string | null;
  decisionStatus: string | null;
  matchCount: number | null;
  materialCount: number | null;
  findings: unknown;
  materialSummary: unknown;
  details: unknown;
  raw: unknown;
  detail: string | null;
}

export interface ScreeningRunSecureDnaLeg {
  batchId: string | null;
  status: BiosecurityScreeningStatus;
  detail: string | null;
}

export type CustomerScreeningStatus = 'PASSED' | 'NEEDS_REVIEW' | 'FAILED' | 'IN_PROGRESS' | 'NOT_AVAILABLE' | 'NOT_RUN' | 'UNAVAILABLE';

export interface ScreeningRunCustomerLeg {
  status: CustomerScreeningStatus;
  requesterId: string | null;
  verdict: string | null;
  decisionStatus: string | null;
  checks: unknown;
  counts: unknown;
  detail: string | null;
}

export type JobKycState = 'CURRENT' | 'NONE' | 'IN_PROGRESS' | 'NOT_PASSED' | 'NOT_AVAILABLE' | 'DETAILS_CHANGED' | 'EXPIRED';

/** Hand-written mirror of the backend's KycCheck (src/job/kyc-check.model.ts): Aclid's per-customer check. */
export interface KycCheck {
  id: string;
  jobId: string;
  customerEmail: string;
  status: CustomerScreeningStatus;
  requesterId: string | null;
  verdict: string | null;
  decisionStatus: string | null;
  checks: unknown;
  counts: unknown;
  detail: string | null;
  screenId: string | null;
  triggeredBy: string | null;
  startedAt: string;
  completedAt: string | null;
}

/** What `jobKyc` answers: the customer's KYC state for a job, and the job it was reused from, if any. */
export interface JobKyc {
  state: JobKycState;
  message: string | null;
  check: KycCheck | null;
  fromJobId: string | null;
  fromJobName: string | null;
}

export interface ScreeningRunDetail extends ScreeningRunSummary {
  sequences: ScreeningRunSequence[];
  aclid: ScreeningRunAclidLeg | null;
  secureDna: ScreeningRunSecureDnaLeg | null;
  customer: ScreeningRunCustomerLeg | null;
  unscreenedNotes: string[];
  /** Set when this run's sequence text was not kept; null for runs that kept it and for runs from before it was kept. */
  sequenceTextNote?: string | null;
}

/** One screened sequence's text, from `screeningRunSequences` (staff, run details only). */
export interface ScreeningRunSequenceText {
  runId: string;
  name: string;
  sequence: string;
}

/** What GET_SCREENING_RUN_CARD selects: the newest run's card, without the raw reports. */
export interface ScreeningRunCard {
  id: string;
  status: BiosecurityScreeningStatus;
  completedAt: string | null;
  sequenceCount: number;
  skippedCount: number;
  detail: string | null;
  unscreenedNotes: string[];
  sequences: Array<{ length: number }>;
  aclid: Pick<ScreeningRunAclidLeg, 'screenId' | 'homologyStatus' | 'status' | 'regulatoryStatus' | 'findings' | 'detail'> | null;
  secureDna: Pick<ScreeningRunSecureDnaLeg, 'batchId' | 'status' | 'detail'> | null;
  customer: ScreeningRunCustomerLeg | null;
}

export type JobAcceptanceScreeningState = 'CLEAR' | 'NOT_REQUIRED' | 'NOT_RUN' | 'IN_PROGRESS' | 'NOT_PASSED' | 'STALE';

export interface JobAcceptanceScreening {
  state: JobAcceptanceScreeningState;
  message: string | null;
  /** The Screen half of the gate alone. Optional so `{ state, message }` fixtures type-check; the server always sends them. */
  screenState?: JobAcceptanceScreeningState;
  screenMessage?: string | null;
}

/** What `jobScreeningFreshness` answers: whether a screened value changed since the newest screen. */
export interface JobScreeningFreshness {
  changedSinceLastScreen: boolean;
  lastScreenedAt: string | null;
}

/** The Screen half frozen on an acceptance record. */
export interface ScreeningAcceptanceScreen {
  runId: string;
  status: BiosecurityScreeningStatus;
  trigger: ScreeningRunTrigger;
  startedAt: string;
  completedAt: string | null;
  sequenceCount: number;
  /** The run's `unscreenedNotes.length`; 0 on records written before it was kept. */
  unscreenedNoteCount: number;
  /** The run's Aclid leg status; null when it had none, and on records written before it was kept. */
  aclidHomologyStatus: BiosecurityScreeningStatus | null;
  triggeredBy: string | null;
}

/** The KYC half frozen on an acceptance record; `company` is the institute the check covered. */
export interface ScreeningAcceptanceKyc {
  checkId: string;
  state: JobKycState;
  status: CustomerScreeningStatus;
  verdict: string | null;
  decisionStatus: string | null;
  startedAt: string;
  completedAt: string | null;
  triggeredBy: string | null;
  fromJobId: string | null;
  fromJobName: string | null;
  name: string;
  company: string;
  email: string | null;
}

/** What `jobScreeningAcceptances` answers, newest first: the screening a job was accepted on (amendment A3). */
export interface ScreeningAcceptance {
  id: string;
  jobId: string;
  operationId: string;
  acceptedAt: string;
  acceptedByName: string;
  acceptedJobVersionNumber: number | null;
  overridden: boolean;
  gateState: JobAcceptanceScreeningState;
  gateMessage: string | null;
  screen: ScreeningAcceptanceScreen | null;
  kyc: ScreeningAcceptanceKyc | null;
}
