/**
 * Types for the versioned SOW document.
 *
 * The server owns every generated value; the editor owns what the staff member
 * has changed. That split is why `value` and `calculatedValue` are separate:
 * `calculatedValue` is refreshed from the server on every preview, while `value`
 * only moves when the generator moves and the field is not overridden.
 */

import { isEquipmentLineDescription, splitContractedLines, sumLineCosts } from '../../utils/servicePricing';
import { periodDays } from '../../utils/sowDateUtils';

export type SowFieldKind = 'CALCULATED' | 'PROSE' | 'CUSTOM';

export type SowStatus = 'DRAFT' | 'SENT' | 'SIGNED' | 'FINAL' | 'CANCELLED';

export interface SowField {
  key: string;
  label: string;
  kind: SowFieldKind;
  order: number;
  /** What the reader sees. */
  value: string;
  /** What the generator would produce right now; the target of "revert". */
  calculatedValue?: string | null;
  isOverridden: boolean;
  isEnabled: boolean;
  /** False on Fee Schedule, whose figures invoices bill from. */
  allowsTextOverride: boolean;
  /** False on fields the document cannot be sent to the customer without. */
  allowsEmpty: boolean;
  /**
   * False where asking for initials is meaningless — Signatures, which is not
   * part of the section-by-section document the customer is shown. Optional so
   * versions frozen before the flag existed read as "allowed", which is what
   * every other section is.
   */
  allowsInitials?: boolean;
  /** Staff flag: when true, the customer must type their initials for this section before they can sign. */
  requiresInitials: boolean;
}

export interface SowPeriod {
  startDate: string;
  durationDays: number;
  label?: string | null;
  /** Client-only. A stable identity for the reorder list, since periods have no
   *  server id and their array index is the thing being changed. Stripped by
   *  toInputsPayload, so it reaches neither the mutation nor the dirty check. */
  _dragKey?: string;
}

export interface SowVersionService {
  serviceId: string;
  name: string;
  description?: string | null;
  /** What the line bills: `unitCost` x `multiplier`. Invoices read this. */
  cost: number;
  /** Price of a single run, before the multiplier. Absent on lines written
   *  before unit prices were recorded — treat `cost` as the whole story there. */
  unitCost?: number | null;
  /** Everything baked into cost on top of `unitCost` — the run count and any
   *  other multiplier parameter. Comes from the workflow; not editable here. */
  multiplier?: number | null;
  /** The run count alone. Superseded by `multiplier`; still returned for older documents. */
  runCount?: number | null;
  /** Category of the service, carried so an invoice billed from a version can state it. */
  category?: string | null;
  /** How `unitCost` was arrived at, for a parameter-priced line. Rendered under the line on both documents. */
  pricingDetails?: Array<{ label: string; quantity: number; unitPrice: number; total: number }> | null;
  /** The job step this line prices. Absent on lines written before node ids were recorded. */
  nodeId?: string | null;
  /** Set only on a line whose price was edited on this SOW: the catalog unit price it replaced. */
  catalogUnitCost?: number | null;
  /** Set only on an edited line: the catalog line total it replaced. */
  catalogCost?: number | null;
}

/** A price typed on this SOW for one job step, in place of the catalog price. */
export interface SowLineOverride {
  nodeId: string;
  unitCost: number;
}

/** The multiplier a line actually applies, defaulting to 1 on anything unset or nonsensical. */
export function serviceMultiplier(s: Pick<SowVersionService, 'multiplier'>): number {
  const m = Number(s.multiplier);
  return Number.isFinite(m) && m > 0 ? m : 1;
}

/** What the box in the Fee Schedule editor shows: the unit price, falling back
 *  to the line total on a document that predates unit prices. */
export function serviceUnitCost(s: Pick<SowVersionService, 'unitCost' | 'cost'>): number {
  // `== null` rather than a truthiness or Number() check: the server sends null
  // for a line that predates unit prices, and Number(null) is a perfectly finite
  // 0 — which would quietly present every legacy line as free.
  if (s.unitCost == null) return Number(s.cost) || 0;
  const u = Number(s.unitCost);
  return Number.isFinite(u) ? u : Number(s.cost) || 0;
}

export type SowAdjustmentType = 'DISCOUNT' | 'ADDITIONAL_COST';

/** What the adjustment is charging for. Absent on adjustments written before categories existed. */
export type SowAdjustmentCategory = 'SERVICE' | 'CONSUMABLE' | 'STAFF' | 'DAYS' | 'SAMPLES';

export const SOW_ADJUSTMENT_CATEGORIES: { value: SowAdjustmentCategory; label: string }[] = [
  { value: 'SERVICE', label: 'Service' },
  { value: 'CONSUMABLE', label: 'Consumable' },
  { value: 'STAFF', label: 'Staff' },
  { value: 'DAYS', label: 'Days' },
  { value: 'SAMPLES', label: 'Samples' }
];

export interface SowVersionAdjustment {
  type: SowAdjustmentType;
  description: string;
  /** What the adjustment moves: `unitAmount` x `multiplier`. Invoices read this. */
  amount: number;
  /** Amount for a single unit, before the multiplier. Absent on adjustments
   *  written before unit amounts existed — treat `amount` as the whole story there. */
  unitAmount?: number | null;
  /** How many units the unit amount is charged for. Absent means 1. */
  multiplier?: number | null;
  category?: SowAdjustmentCategory | null;
  reason?: string | null;
}

/** The multiplier an adjustment applies, defaulting to 1 on anything unset or nonsensical. */
export function adjustmentMultiplier(a: Pick<SowVersionAdjustment, 'multiplier'>): number {
  const m = Number(a.multiplier);
  return Number.isFinite(m) && m > 0 ? m : 1;
}

/** What the amount box shows: the unit amount, falling back to the stored total
 *  on an adjustment that predates unit amounts. The `== null` check is the same
 *  one serviceUnitCost makes, for the same reason — Number(null) is a finite 0,
 *  which would present every legacy adjustment as $0. */
export function adjustmentUnitAmount(a: Pick<SowVersionAdjustment, 'unitAmount' | 'amount'>): number {
  if (a.unitAmount == null) return Number(a.amount) || 0;
  const u = Number(a.unitAmount);
  return Number.isFinite(u) ? u : Number(a.amount) || 0;
}

/**
 * The one line of wording an adjustment carries.
 *
 * Description and reason were separate boxes, and the Fee Schedule joins them
 * with this same dash (see buildFeeSchedule) — so an adjustment written back
 * then reads here exactly as it reads in the document, and folding the reason
 * into the description leaves the generated text unchanged.
 */
export function adjustmentDescriptionText(a: Pick<SowVersionAdjustment, 'description' | 'reason'>): string {
  return [(a.description || '').trim(), (a.reason || '').trim()].filter(Boolean).join(' — ');
}

/** A unit amount times its multiplier, to the cent. Mirrors the server's round2. */
export function adjustmentLineAmount(unitAmount: number, multiplier: number): number {
  return Math.round(unitAmount * multiplier * 100) / 100;
}

export interface SowVersionInputs {
  projectManager: string;
  projectManagerId?: string;
  projectLead: string;
  projectLeadId?: string;
  sowTitle?: string | null;
  scopeOfWork: string[];
  deliverables: string[];
  periods: SowPeriod[];
  services: SowVersionService[];
  adjustments: SowVersionAdjustment[];
  baseCost?: number;
  totalCost?: number;
  /** Equipment-use estimate held out of baseCost/totalCost — see sowTotals. */
  estimatedEquipmentCost?: number;
  customerCategory?: string | null;
  /** Prices typed on this SOW, by job step. Absent on versions frozen before line prices existed. */
  lineOverrides?: SowLineOverride[];
}

export interface SowSectionInitial {
  key: string;
  label: string;
  initials: string;
}

export interface SowConsent {
  name: string;
  signedAt: string;
  consentedGroups?: SowFieldKind[];
  sectionInitials?: SowSectionInitial[];
  /** Drawn signature carried over by the migration; absent on new signatures. */
  legacySignatureDataUrl?: string | null;
}

export interface SowVersion {
  id: string;
  versionNumber: number;
  /** Human-facing "<sent-count>.<sub-revision>" label, e.g. "1.2". See sow-version.service.ts. */
  displayVersion?: string | null;
  status: SowStatus;
  visibleToCustomer: boolean;
  sentToCustomerAt?: string | null;
  note?: string | null;
  createdByName: string;
  createdAt: string;
  sourceJobVersionNumber?: number | null;
  sourceContractFingerprint?: string | null;
  clientSignature?: SowConsent | null;
  staffSignature?: SowConsent | null;
  fields: SowField[];
  inputs: SowVersionInputs;
}

/**
 * Why a SOW cannot move to its next lifecycle stage, in the order staff should
 * clear them. The order is the point: these are steps in one repair sequence,
 * not competing alarms.
 */
export type DocumentBlocker =
  | 'NOT_ACCEPTED'
  | 'ACCEPTED_SOURCE_UNAVAILABLE'
  | 'JOB_CHANGED_SINCE_ACCEPTANCE'
  | 'DOCUMENT_STALE'
  | 'DRAFT_INCOMPLETE'
  | 'NO_DRAFT_TO_SEND'
  | 'STALE_SIGN_VERSION'
  | 'AWAITING_SENT_VERSION'
  | 'AWAITING_CUSTOMER_SIGNATURE'
  | 'UNSENT_DRAFT';

/**
 * Blockers that describe a settled document rather than something staff can fix.
 * They belong in a button's tooltip, never in a "here is what to do" checklist.
 */
export const SETTLED_BLOCKERS: readonly DocumentBlocker[] = ['NO_DRAFT_TO_SEND', 'AWAITING_CUSTOMER_SIGNATURE'];

export function isSettledBlocker(blocker: DocumentBlocker): boolean {
  return SETTLED_BLOCKERS.includes(blocker);
}

export function repairBlockers(blockers: readonly DocumentBlocker[]): DocumentBlocker[] {
  return blockers.filter((blocker) => !isSettledBlocker(blocker));
}

/**
 * The step text for a blocker, with a fallback.
 *
 * The map is keyed by a hand-written union rather than by the backend enum, so a
 * blocker added server-side arrives here unmapped until the union catches up.
 * Indexing directly returned `undefined` and rendered a numbered bullet with
 * nothing in it; this at least says something true.
 */
export function blockerStep(blocker: DocumentBlocker): string {
  return BLOCKER_STEP[blocker] ?? 'This SOW is not ready to move on yet.';
}

const CUSTOMER_BLOCKER_MESSAGE: Record<DocumentBlocker, string> = {
  NOT_ACCEPTED: 'The lab is still preparing this Statement of Work.',
  ACCEPTED_SOURCE_UNAVAILABLE: 'The lab must issue an updated Statement of Work before you can sign.',
  JOB_CHANGED_SINCE_ACCEPTANCE: 'The lab must issue an updated Statement of Work before you can sign.',
  DOCUMENT_STALE: 'The lab must update this Statement of Work before you can sign.',
  DRAFT_INCOMPLETE: 'The lab is still completing this Statement of Work.',
  NO_DRAFT_TO_SEND: 'This Statement of Work is not available to sign.',
  STALE_SIGN_VERSION: 'A newer Statement of Work has been issued. Reload this job to read it before signing.',
  AWAITING_SENT_VERSION: 'There is nothing to sign right now — the lab may have withdrawn the Statement of Work to make changes.',
  AWAITING_CUSTOMER_SIGNATURE: 'This Statement of Work is waiting for your signature.',
  UNSENT_DRAFT: 'The lab is still revising this Statement of Work.'
};

/** Customer-safe copy: never exposes the staff-only repair checklist. */
export function customerBlockerMessage(blocker: DocumentBlocker): string {
  return CUSTOMER_BLOCKER_MESSAGE[blocker] ?? 'This Statement of Work is not available to sign right now.';
}

export function customerSigningState(input: {
  isActive: boolean;
  status?: SowStatus | null;
  canSign?: boolean | null;
  signBlockers?: readonly DocumentBlocker[] | null;
}): { enabled: boolean; blockerMessage: string | null } {
  const isSignableVersion = input.isActive && input.status === 'SENT';
  const blockersLoaded = Array.isArray(input.signBlockers);
  const enabled = isSignableVersion && input.canSign === true && blockersLoaded && input.signBlockers!.length === 0;
  const firstBlocker = isSignableVersion && blockersLoaded ? input.signBlockers![0] : undefined;
  return {
    enabled,
    blockerMessage: firstBlocker ? customerBlockerMessage(firstBlocker) : null
  };
}

export interface SowActionGate {
  canSend: boolean;
  sendBlockers: DocumentBlocker[];
  canSign: boolean;
  signBlockers: DocumentBlocker[];
  canDecline: boolean;
  declineBlockers: DocumentBlocker[];
  canCountersign: boolean;
  countersignBlockers: DocumentBlocker[];
  missingFields: string[];
}

/** What each blocker asks staff to do, in the words the banner and button use. */
export const BLOCKER_STEP: Record<DocumentBlocker, string> = {
  NOT_ACCEPTED: 'Use Review Job to accept it, so the spec these prices come from is agreed before the customer sees them.',
  ACCEPTED_SOURCE_UNAVAILABLE: 'Use Review Job to re-accept it, save a fresh draft, and reissue it.',
  JOB_CHANGED_SINCE_ACCEPTANCE: 'The job changed after it was accepted. Use Review Job to re-accept it, save a fresh draft, and reissue it.',
  DOCUMENT_STALE: "Recalculate the Fee Schedule and save — this document still bills the job's earlier figures.",
  DRAFT_INCOMPLETE: 'Fill in the required sections.',
  NO_DRAFT_TO_SEND: 'This version has already been issued. Edit the document to start a new draft.',
  STALE_SIGN_VERSION: 'Reload the latest version before signing.',
  AWAITING_SENT_VERSION: 'Send the document to the customer.',
  AWAITING_CUSTOMER_SIGNATURE: 'Waiting for the customer to sign.',
  UNSENT_DRAFT: 'Revert to the signed version to countersign it, or send this draft for the customer to sign.'
};

export interface SowEditorState {
  id: string;
  sowNumber: string;
  currentVersionNumber: number;
  activeVersionNumber: number;
  documentStale: boolean;
  /** What each current service line should cost right now — read fresh on every
   *  query, independent of whatever a local draft's inputs.services holds. */
  liveServices?: SowVersionService[];
  /** The job's current pricing category — may differ from a stale local draft's. */
  liveCustomerCategory?: string | null;
  /** Which lifecycle actions this SOW permits, and what is in the way of each. Enforced server-side too. */
  actionGate?: SowActionGate | null;
  currentVersion?: SowVersion | null;
  activeVersion?: Pick<SowVersion, 'versionNumber' | 'displayVersion' | 'status' | 'visibleToCustomer' | 'sourceJobVersionNumber' | 'sourceContractFingerprint'> | null;
  versions?: SowVersion[];
}

export const CUSTOM_KEY_PREFIX = 'custom-';

export const newPeriodDragKey = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `period-${Date.now()}-${Math.random().toString(16).slice(2)}`;

/**
 * Give every period a drag key, keeping any it already has — a draft reloaded
 * from localStorage carries its keys, and reissuing them would remount each row
 * for no reason.
 *
 * Also the load-time normalisation for the period editor: a legacy stored
 * `durationDays: 0` becomes 1 (End = Start, one day), which is how the prose
 * already reads it and what the server's ≥ 1 save check requires. Every load
 * path — server, local draft, restore — and the dirty-check snapshot pass
 * through here, so the fix is not mistaken for an edit.
 */
export function withPeriodDragKeys(inputs: SowVersionInputs): SowVersionInputs {
  return {
    ...inputs,
    periods: (inputs.periods ?? []).map((p) => {
      const durationDays = periodDays(p.durationDays);
      const keyed = p._dragKey ? p : { ...p, _dragKey: newPeriodDragKey() };
      return durationDays === p.durationDays ? keyed : { ...keyed, durationDays };
    })
  };
}

/** Shared labels for job / SOW pricing-category selects and read-only displays. */
export const CUSTOMER_CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'INTERNAL_CUSTOMERS', label: 'Internal customers' },
  { value: 'EXTERNAL_CUSTOMER_ACADEMIC', label: 'External (Academic)' },
  { value: 'EXTERNAL_CUSTOMER_MARKET', label: 'External (Market)' },
  { value: 'EXTERNAL_CUSTOMER_NO_SALARY', label: 'External (No salary)' }
];

export function customerCategoryLabel(value?: string | null): string {
  if (!value) return '—';
  return CUSTOMER_CATEGORY_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function isCustomField(key: string): boolean {
  return key.startsWith(CUSTOM_KEY_PREFIX);
}

/**
 * Only these reach the server; everything else is derived there.
 *
 * `refreshFeeSchedule` is an intent, not a figure: it tells the server to adopt
 * the job's current pricing instead of carrying this document's forward. The
 * numbers themselves are never sent, which is what keeps prices calculated.
 */
export function toInputsPayload(inputs: SowVersionInputs, refreshFeeSchedule = false): Record<string, unknown> {
  return {
    refreshFeeSchedule,
    projectManager: inputs.projectManager ?? '',
    projectManagerId: inputs.projectManagerId ?? undefined,
    projectLead: inputs.projectLead ?? '',
    projectLeadId: inputs.projectLeadId ?? undefined,
    sowTitle: inputs.sowTitle ?? '',
    scopeOfWork: inputs.scopeOfWork ?? [],
    deliverables: inputs.deliverables ?? [],
    periods: (inputs.periods ?? []).map((p) => ({
      startDate: p.startDate,
      durationDays: Number(p.durationDays) || 0,
      label: p.label || null
    })),
    // `services` is deliberately not sent. Service lines belong to the job spec;
    // the server reads them off the SOW on save (sow-version.service.ts
    // deriveInputs), so anything sent from here would be ignored at best and
    // stale at worst.
    // Sorted by node id, as the server stores it, so an unchanged list compares equal whatever order it was typed in.
    lineOverrides: (inputs.lineOverrides ?? [])
      .map((o) => ({ nodeId: o.nodeId, unitCost: Number(o.unitCost) || 0 }))
      .sort((a, b) => (a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0)),
    adjustments: (inputs.adjustments ?? []).map((a) => ({
      type: a.type,
      description: a.description ?? '',
      // The server derives the figure from the unit amount and multiplier;
      // `amount` above is only read for an adjustment that has no unit amount yet.
      amount: Number(a.amount) || 0,
      unitAmount: a.unitAmount == null ? null : Number(a.unitAmount) || 0,
      multiplier: a.multiplier == null ? null : Number(a.multiplier) || 1,
      category: a.category ?? null,
      reason: a.reason || null
    }))
  };
}

const STATUS_COLORS: Record<SowStatus, 'default' | 'info' | 'warning' | 'success' | 'error'> = {
  DRAFT: 'default',
  SENT: 'info',
  SIGNED: 'warning', // the customer has signed; the lab still has to countersign
  FINAL: 'success',
  CANCELLED: 'error'
};

export function statusColor(status?: SowStatus | null): 'default' | 'info' | 'warning' | 'success' | 'error' {
  return status ? STATUS_COLORS[status] ?? 'default' : 'default';
}

/** Customer-facing wording for a SOW status — used anywhere a status appears in the UI, staff or customer side. */
const STATUS_LABELS: Record<SowStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent to Customer',
  SIGNED: 'Customer Signed',
  FINAL: 'Finalized',
  CANCELLED: 'Cancelled'
};

export function sowStatusLabel(status?: SowStatus | string | null): string {
  return (status && STATUS_LABELS[status as SowStatus]) || (status ?? '—');
}

/**
 * "1.2" style label for a version. `versionNumber` itself is major*1000+minor
 * (see SowVersionService on the backend) — the field is always resolved
 * whenever a query asks for it, but if some caller's selection set ever
 * forgets to, decoding versionNumber directly here still produces the right
 * label rather than the internal number falling through to the screen.
 */
export function versionDisplayLabel(v?: { displayVersion?: string | null; versionNumber: number } | null): string {
  if (!v) return '';
  if (v.displayVersion) return v.displayVersion;
  return `${Math.floor(v.versionNumber / 1000)}.${v.versionNumber % 1000}`;
}

/** What each field kind is called when describing consent — shared between the
 *  customer's signing checkbox/summary and the staff-side signature summary. */
export const GROUP_LABELS: Record<SowFieldKind, string> = {
  CALCULATED: 'the dates, people and costs',
  PROSE: 'the standard terms',
  CUSTOM: 'the additional sections'
};

export const GROUP_ORDER: SowFieldKind[] = ['CALCULATED', 'PROSE', 'CUSTOM'];

/**
 * How a stored consent reads back to a human.
 *
 * `consentedGroups` is finer-grained than the act that produced it: the customer
 * ticks a single box covering the whole document, and it is fanned out into one
 * entry per field kind present. Listing those entries separately —  "Agreed to
 * the dates, people and costs", "Agreed to the standard terms" — claims they
 * made distinct decisions they were never asked to make. The two boilerplate
 * groups therefore collapse into one line here.
 *
 * Custom sections stay their own line: their content is written per SOW, so
 * "the additional sections" is genuinely saying something the rest does not.
 *
 * Display only — the stored groups are untouched, so existing signatures keep
 * whatever they recorded.
 */
export function consentSummaryLabels(groups: SowFieldKind[] | null | undefined): string[] {
  const present = new Set(groups ?? []);
  const labels: string[] = [];
  if (present.has('CALCULATED') || present.has('PROSE')) labels.push('the terms');
  if (present.has('CUSTOM')) labels.push(GROUP_LABELS.CUSTOM);
  return labels;
}

/** Catalogue default — same string the backend seeds (sow-field-defaults.ts). */
export const SIGNATURES_FIELD_KEY = 'signatures';
export const DEFAULT_SIGNATURES_TEXT =
  'IN WITNESS WHEREOF, the parties hereto have caused this SOW to be effective as of the day, month and year first written above.';

/**
 * Agreement copy shown next to the customer's name field.
 *
 * Prefers the Signatures section stored on this version. A blank or missing
 * section (legacy documents) falls back to the catalogue default so signing
 * never loses its clause.
 */
export function signingAgreementText(fields: SowField[] | null | undefined): string {
  const value = (fields ?? []).find((f) => f.key === SIGNATURES_FIELD_KEY)?.value?.trim();
  return value || DEFAULT_SIGNATURES_TEXT;
}

/** Enabled sections the customer reads as the document, excluding Signatures —
 *  that clause lives in the signing block so it is not shown twice. */
export function customerDocumentFields(fields: SowField[] | null | undefined): SowField[] {
  return [...(fields ?? [])].filter((f) => f.isEnabled && f.key !== SIGNATURES_FIELD_KEY).sort((a, b) => a.order - b.order);
}

/**
 * True when the version on screen no longer prices the job the way the job
 * currently prices itself.
 *
 * The document is a static record, so this is expected and not an error — it is
 * simply the signal that a Recalculate is available. Deliberately ignores
 * adjustments: those are staff-authored on the document and are never drift.
 *
 * The draft's line prices are applied to both sides before comparing, so typing
 * a price is never drift: the document and the job are priced the same way.
 */
export function feeScheduleIsStale(
  inputs: Pick<SowVersionInputs, 'services' | 'customerCategory' | 'lineOverrides'>,
  sow?: { liveServices?: SowVersionService[] | null; liveCustomerCategory?: string | null } | null
): boolean {
  const live = sow?.liveServices;
  if (!live) return false;
  const documented = inputs.customerCategory ?? null;
  const liveCategory = sow?.liveCustomerCategory ?? null;
  if (documented != null && liveCategory != null && documented !== liveCategory) return true;
  const key = (list: SowVersionService[]): string =>
    list.map((s) => `${s.serviceId}:${Number(s.cost).toFixed(2)}:${s.unitCost == null ? '' : Number(s.unitCost).toFixed(2)}:${s.multiplier ?? ''}`).join('|');
  return key(applyLineOverrides(inputs.services, inputs.lineOverrides)) !== key(applyLineOverrides(live, inputs.lineOverrides));
}

/**
 * The local patch Recalculate applies: the job's figures, with totals rederived
 * the same way the server does, and adjustments left alone.
 *
 * Local only. The figures become the record when staff save, and the save sends
 * `refreshFeeSchedule: true` rather than these numbers — the server derives them
 * again from the job. It never authors a catalog price; only the SOW's own line
 * prices, which the save sends as `lineOverrides`. The draft's list is applied to
 * the job's lines, so a typed price survives Recalculate.
 */
export function feeScheduleLivePatch(inputs: SowVersionInputs, liveServices: SowVersionService[], liveCustomerCategory?: string | null): Partial<SowVersionInputs> {
  const services = applyLineOverrides(liveServices, inputs.lineOverrides);
  return { services, ...sowTotals(services, inputs.adjustments), customerCategory: liveCustomerCategory ?? inputs.customerCategory };
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** True for a line whose price was edited on this SOW. An edited line always carries `catalogCost`; `catalogUnitCost` is absent when the line stored no unit price. */
export function isOverriddenLine(line: Pick<SowVersionService, 'catalogCost'> | null | undefined): boolean {
  return line?.catalogCost != null;
}

/**
 * Prices each line that has an override at the override's unit price, keeping the catalog figures it
 * replaced; restores them exactly, and drops the catalog keys, when the override is gone. Equipment-use
 * lines and lines without a node id are never priced. A missing or non-positive multiplier counts as 1.
 *
 * Twin of `applyLineOverrides` in damplab-backend/src/sow/line-overrides.ts, which must stay in sync.
 */
export function applyLineOverrides(lines: SowVersionService[] | null | undefined, overrides: SowLineOverride[] | null | undefined): SowVersionService[] {
  const byNode = new Map<string, number>();
  for (const o of overrides ?? []) byNode.set(o.nodeId, o.unitCost);

  return (lines ?? []).map((line) => {
    const overridden = isOverriddenLine(line);
    // On an edited line the current unitCost is the override, so the base is the catalog pair (the unit one maybe absent).
    const baseUnit = overridden ? line.catalogUnitCost : line.unitCost;
    const baseTotal = overridden ? line.catalogCost : line.cost;
    const price = line.nodeId != null ? byNode.get(line.nodeId) : undefined;

    if (price !== undefined && !isEquipmentLineDescription(line.description)) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { catalogUnitCost, catalogCost, ...rest } = line;
      return { ...rest, ...(baseUnit != null ? { catalogUnitCost: baseUnit } : {}), catalogCost: baseTotal, unitCost: price, cost: round2(price * serviceMultiplier(line)) };
    }
    if (overridden) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { catalogUnitCost, catalogCost, unitCost, ...rest } = line;
      return { ...rest, ...(baseUnit != null ? { unitCost: baseUnit } : {}), cost: baseTotal } as SowVersionService;
    }
    return line;
  });
}

/** Adds (appended), replaces (in place) or, with null, removes one step's price. Rounds to the cent. */
export function setLineOverride(overrides: SowLineOverride[] | null | undefined, nodeId: string, unitCost: number | null): SowLineOverride[] {
  const list = overrides ?? [];
  if (unitCost == null) return list.filter((o) => o.nodeId !== nodeId);
  const next = { nodeId, unitCost: round2(unitCost) };
  return list.some((o) => o.nodeId === nodeId) ? list.map((o) => (o.nodeId === nodeId ? next : o)) : [...list, next];
}

/**
 * What typed text means as a line price: a number of zero or more whose cent value is finite, else
 * null (empty, "-", non-numeric, any negative even one that rounds to zero, 1e999, or one that
 * overflows once rounded). Null means "leave the price as it was". Twin of the server's
 * normalizeLineOverrides check.
 */
export function parseLinePriceText(text: string): number | null {
  const t = text.trim();
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  const r = round2(n);
  return Number.isFinite(r) && r >= 0 ? r + 0 : null;
}

/** The unit price a line is priced at when it has no edited price: what Reset would restore. */
export function lineCatalogUnit(line: Pick<SowVersionService, 'unitCost' | 'cost' | 'catalogUnitCost' | 'catalogCost'>): number {
  // Same fallback as serviceUnitCost, for an edited line that stored no unit price.
  return isOverriddenLine(line) ? Number(line.catalogUnitCost ?? line.catalogCost) || 0 : serviceUnitCost(line);
}

/** What a typed price does to the list: the price to store, or null (Reset) when it equals the catalog unit to the cent. */
export function linePriceEdit(line: Pick<SowVersionService, 'unitCost' | 'cost' | 'catalogUnitCost' | 'catalogCost'>, value: number): number | null {
  return round2(value) === round2(lineCatalogUnit(line)) ? null : round2(value);
}

/**
 * What one keystroke in the unit-price box does to the line's price: undefined leaves it exactly as
 * it was, otherwise the value to commit (null = Reset). Text that starts with "-" never commits, so
 * typing a negative price key by key cannot pass through "-0" and land on $0 (F21);
 * parseLinePriceText still reads "-0" as 0 to match the server.
 */
export function linePriceKeystroke(line: Pick<SowVersionService, 'unitCost' | 'cost' | 'catalogUnitCost' | 'catalogCost'>, raw: string): number | null | undefined {
  if (raw.trim().startsWith('-')) return undefined;
  const value = parseLinePriceText(raw);
  return value === null ? undefined : linePriceEdit(line, value);
}

/** One patch for a price edit: the list, the repriced lines, and the totals they add up to. */
export function lineOverridePatch(
  inputs: SowVersionInputs,
  overrides: SowLineOverride[]
): Pick<SowVersionInputs, 'lineOverrides' | 'services' | 'baseCost' | 'totalCost' | 'estimatedEquipmentCost'> {
  const services = applyLineOverrides(inputs.services, overrides);
  return { lineOverrides: overrides, services, ...sowTotals(services, inputs.adjustments) };
}

export type LinePriceEditability = 'editable' | 'equipment' | 'needs-recalculate';

/** Whether staff can type a price on this line, and if not, why. */
export function linePriceEditability(line: Pick<SowVersionService, 'nodeId' | 'description'>): LinePriceEditability {
  if (isEquipmentLineDescription(line.description)) return 'equipment';
  return line.nodeId == null ? 'needs-recalculate' : 'editable';
}

/**
 * A1. A document line with no node id takes the id of the job's step for the same service, but only
 * when that service is on exactly one document line and exactly one job step. The count covers every
 * line on each side, including lines that already carry an id and equipment-use lines, and a line is
 * not linked when its candidate id already sits on another document line. An equipment-use line is
 * never linked. Nothing but `nodeId` may change: an old SOW's figures stay as they were. A line it
 * does not link is returned by reference.
 *
 * Twin of `linkLineNodeIds` in damplab-backend/src/sow/line-overrides.ts, which must stay in sync.
 */
export function linkLineNodeIds(
  lines: SowVersionService[] | null | undefined,
  steps: ReadonlyArray<Pick<SowVersionService, 'serviceId' | 'nodeId'>> | null | undefined
): SowVersionService[] {
  const doc = lines ?? [];
  const live = steps ?? [];
  const key = (l: Pick<SowVersionService, 'serviceId'>): string => String(l.serviceId ?? '');
  const count = (items: ReadonlyArray<Pick<SowVersionService, 'serviceId'>>): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
    return counts;
  };
  const docCounts = count(doc);
  const stepCounts = count(live);
  const taken = new Set(doc.map((l) => l.nodeId).filter((n): n is string => n != null));

  return doc.map((line) => {
    const k = key(line);
    if (line.nodeId || isEquipmentLineDescription(line.description) || !k) return line;
    if (docCounts.get(k) !== 1 || stepCounts.get(k) !== 1) return line;
    const step = live.find((s) => key(s) === k);
    if (!step?.nodeId || taken.has(String(step.nodeId))) return line;
    return { ...line, nodeId: String(step.nodeId) };
  });
}

/** Applies `linkLineNodeIds` to an inputs object against the job's live lines. Display only: services are never sent. */
export function withLinkedNodeIds(inputs: SowVersionInputs, liveServices?: SowVersionService[] | null): SowVersionInputs {
  return { ...inputs, services: linkLineNodeIds(inputs.services, liveServices) };
}

/**
 * Pairs each document line with the job's line for the same step, for "Job now". Matches by node id
 * first; a line without one then takes the next unclaimed job line of its own service, in order. A
 * line that carries an id is never matched by position, and a job line a linked line already shows is
 * never reused. Twin of the backend carry-over in `collectSowServiceInputs`.
 */
export function pairLiveLines(lines: SowVersionService[] | null | undefined, live: SowVersionService[] | null | undefined): Array<SowVersionService | undefined> {
  const byNode = new Map<string, SowVersionService>();
  for (const l of live ?? []) if (l.nodeId != null) byNode.set(l.nodeId, l);
  const claimed = new Set((lines ?? []).map((l) => l.nodeId).filter((n): n is string => n != null && byNode.has(n)));
  const queues = new Map<string, SowVersionService[]>();
  for (const l of live ?? []) {
    if (l.nodeId != null && claimed.has(l.nodeId)) continue;
    const k = String(l.serviceId ?? '');
    queues.set(k, [...(queues.get(k) ?? []), l]);
  }
  return (lines ?? []).map((line) => (line.nodeId != null ? byNode.get(line.nodeId) : queues.get(String(line.serviceId ?? ''))?.shift()));
}

/**
 * The Recalculate gate's second arm (the first is `feeScheduleIsStale`). True when the job's lines
 * carry ids and some non-equipment document line still has none after `linkLineNodeIds`. It is
 * separate from `feeScheduleIsStale` because adopting node ids is not drift and must not light the
 * out-of-date banner. Without it, a line the A1 rule cannot link, on a SOW that is not out of date,
 * could never reach the Recalculate that makes it editable. Equipment lines never count: no price is
 * typed on them.
 */
export function feeScheduleNeedsNodeIds(inputs: Pick<SowVersionInputs, 'services'>, sow?: { liveServices?: SowVersionService[] | null } | null): boolean {
  const live = sow?.liveServices ?? [];
  return live.some((l) => l.nodeId != null) && linkLineNodeIds(inputs.services, live).some((s) => s.nodeId == null && !isEquipmentLineDescription(s.description));
}

/**
 * What the Fee Schedule currently adds up to, derived the same way the server
 * derives it on save (sow-version.service.ts). The editor recomputes this on
 * every price or adjustment edit, so the figure on screen is never a saved
 * number waiting to catch up with the boxes above it.
 *
 * Equipment-use lines are estimates billed from bookings, so they are in no
 * total — the same split the server applies in SOWService.calculateBaseCost.
 */
export function sowTotals(
  services?: SowVersionService[] | null,
  adjustments?: SowVersionAdjustment[] | null
): { baseCost: number; totalCost: number; estimatedEquipmentCost: number } {
  const { contracted, equipment } = splitContractedLines(services ?? []);
  const baseCost = sumLineCosts(contracted);
  const totalCost = (adjustments ?? []).reduce((sum, a) => sum + (a.type === 'DISCOUNT' ? -Math.abs(a.amount) : Math.abs(a.amount)), baseCost);
  return { baseCost, totalCost, estimatedEquipmentCost: sumLineCosts(equipment) };
}

/** "× 10", not "× 10.00" — but a multiplier is not always a whole number. */
export function formatMultiplier(value: number): string {
  return String(Number(Number(value).toFixed(4)));
}

export function formatCurrency(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  const magnitude = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}$${magnitude}`;
}

/**
 * The label a draft will carry once it is sent.
 *
 * Sending bumps the whole number and resets the sub-revision — the same rule
 * SowVersionService.nextVersionNumber applies — so the draft staff are looking
 * at is never the version the customer receives. Saying "version 0.4 will be
 * sent" when the customer will see 1.0 is the kind of small lie that makes the
 * version history unreadable afterwards.
 */
export function nextSentVersionLabel(v?: { versionNumber: number } | null): string {
  if (!v) return '';
  return `${Math.floor(v.versionNumber / 1000) + 1}.0`;
}
