import { describe, it, expect } from 'vitest';
import {
  applyLineOverrides,
  feeScheduleNeedsNodeIds,
  isOverriddenLine,
  lineOverridePatch,
  linePriceEditability,
  lineCatalogUnit,
  linePriceEdit,
  linePriceKeystroke,
  linkLineNodeIds,
  parseLinePriceText,
  pairLiveLines,
  setLineOverride,
  withLinkedNodeIds,
  adjustmentDescriptionText,
  adjustmentLineAmount,
  adjustmentMultiplier,
  adjustmentUnitAmount,
  blockerStep,
  consentSummaryLabels,
  customerBlockerMessage,
  customerDocumentFields,
  customerSigningState,
  DEFAULT_SIGNATURES_TEXT,
  feeScheduleIsStale,
  feeScheduleLivePatch,
  formatMultiplier,
  isSettledBlocker,
  repairBlockers,
  serviceMultiplier,
  serviceUnitCost,
  signingAgreementText,
  statusColor,
  SowActionGate,
  SowEditorState,
  SowField,
  SowVersion,
  SowVersionInputs,
  sowStatusLabel,
  sowTotals,
  toInputsPayload,
  withPeriodDragKeys,
  versionDisplayLabel
, nextSentVersionLabel} from './sowTypes';

describe('SOW contract repair types', () => {
  it('represents accepted source linkage and the customer signing gate', () => {
    const version = {
      id: 'version-1',
      versionNumber: 1000,
      status: 'SENT',
      visibleToCustomer: true,
      sourceJobVersionNumber: 7,
      sourceContractFingerprint: 'contract-fingerprint',
      createdByName: 'Technician',
      createdAt: '2026-08-21T12:00:00Z',
      fields: [],
      inputs: {} as SowVersionInputs
    } satisfies SowVersion;
    const gate = {
      canSend: false,
      sendBlockers: ['NO_DRAFT_TO_SEND'],
      canSign: true,
      signBlockers: [],
      canDecline: true,
      declineBlockers: [],
      canCountersign: false,
      countersignBlockers: ['AWAITING_CUSTOMER_SIGNATURE'],
      missingFields: []
    } satisfies SowActionGate;
    const state = { id: 'sow-1', sowNumber: 'SOW-1', currentVersionNumber: 1000, activeVersionNumber: 1000, documentStale: false, currentVersion: version, actionGate: gate } satisfies SowEditorState;

    expect(state.currentVersion?.sourceJobVersionNumber).toBe(7);
    expect(state.actionGate?.canSign).toBe(true);
  });

  it('keeps waiting states settled and identifies source/sign-version blockers as repairs', () => {
    expect(isSettledBlocker('NO_DRAFT_TO_SEND')).toBe(true);
    expect(isSettledBlocker('AWAITING_CUSTOMER_SIGNATURE')).toBe(true);
    expect(repairBlockers(['AWAITING_CUSTOMER_SIGNATURE', 'ACCEPTED_SOURCE_UNAVAILABLE', 'STALE_SIGN_VERSION'])).toEqual([
      'ACCEPTED_SOURCE_UNAVAILABLE',
      'STALE_SIGN_VERSION'
    ]);
  });

  it.each([
    ['ACCEPTED_SOURCE_UNAVAILABLE', /re-accept.*save a fresh draft.*reissue/i],
    ['JOB_CHANGED_SINCE_ACCEPTANCE', /re-accept.*save a fresh draft.*reissue/i],
    ['STALE_SIGN_VERSION', /reload.*latest version/i],
    ['AWAITING_SENT_VERSION', /send the document/i],
    ['UNSENT_DRAFT', /revert to the signed version/i]
  ] as const)('gives %s an actionable repair step', (blocker, expected) => {
    expect(blockerStep(blocker)).toMatch(expected);
  });
});

describe('customer signing gate', () => {
  it('enables signing only for the active SENT version with an explicit clear gate', () => {
    expect(customerSigningState({ isActive: true, status: 'SENT', canSign: true, signBlockers: [] })).toEqual({
      enabled: true,
      blockerMessage: null
    });
    expect(customerSigningState({ isActive: false, status: 'SENT', canSign: true, signBlockers: [] }).enabled).toBe(false);
    expect(customerSigningState({ isActive: true, status: 'SIGNED', canSign: true, signBlockers: [] }).enabled).toBe(false);
    expect(customerSigningState({ isActive: true, status: 'SENT', canSign: false, signBlockers: [] }).enabled).toBe(false);
    expect(customerSigningState({ isActive: true, status: 'SENT', canSign: true, signBlockers: undefined }).enabled).toBe(false);
  });

  it('explains the first blocker without exposing staff repair instructions', () => {
    const state = customerSigningState({
      isActive: true,
      status: 'SENT',
      canSign: false,
      signBlockers: ['JOB_CHANGED_SINCE_ACCEPTANCE']
    });
    expect(state.enabled).toBe(false);
    expect(state.blockerMessage).toBe(customerBlockerMessage('JOB_CHANGED_SINCE_ACCEPTANCE'));
    expect(state.blockerMessage).toMatch(/lab must issue an updated/i);
    expect(state.blockerMessage).not.toMatch(/re-accept|save.*draft/i);
  });
});

describe('consentSummaryLabels', () => {
  it('reads the two boilerplate groups back as a single agreement', () => {
    // The customer ticked one box; showing two lines implied two decisions.
    expect(consentSummaryLabels(['CALCULATED', 'PROSE'])).toEqual(['the terms']);
  });

  it('says the same thing when only one boilerplate group was recorded', () => {
    expect(consentSummaryLabels(['CALCULATED'])).toEqual(['the terms']);
    expect(consentSummaryLabels(['PROSE'])).toEqual(['the terms']);
  });

  it('keeps custom sections as their own line', () => {
    expect(consentSummaryLabels(['CALCULATED', 'PROSE', 'CUSTOM'])).toEqual(['the terms', 'the additional sections']);
    expect(consentSummaryLabels(['CUSTOM'])).toEqual(['the additional sections']);
  });

  it('has nothing to say about an empty or missing consent', () => {
    expect(consentSummaryLabels([])).toEqual([]);
    expect(consentSummaryLabels(null)).toEqual([]);
    expect(consentSummaryLabels(undefined)).toEqual([]);
  });
});

function field(key: string, value: string, over: Partial<SowField> = {}): SowField {
  return {
    key,
    label: key,
    kind: 'PROSE',
    order: 10,
    value,
    calculatedValue: value,
    isOverridden: false,
    isEnabled: true,
    allowsTextOverride: true,
    allowsEmpty: true,
    requiresInitials: false,
    ...over
  };
}

describe('signingAgreementText', () => {
  it('uses the Signatures section the staff set on this document', () => {
    expect(signingAgreementText([field('scopeOfWork', 'Do the work'), field('signatures', 'We agree to the terms as written.')])).toBe('We agree to the terms as written.');
  });

  it('falls back to the catalogue default when a legacy SOW has no Signatures text', () => {
    expect(signingAgreementText([field('scopeOfWork', 'Do the work')])).toBe(DEFAULT_SIGNATURES_TEXT);
    expect(signingAgreementText([field('signatures', '   ')])).toBe(DEFAULT_SIGNATURES_TEXT);
    expect(signingAgreementText([])).toBe(DEFAULT_SIGNATURES_TEXT);
  });
});

describe('customerDocumentFields', () => {
  it('omits Signatures from the document body so the clause is not shown twice', () => {
    const fields = [field('scopeOfWork', 'Do the work', { order: 20 }), field('signatures', 'Witness.', { order: 180 }), field('feeSchedule', 'Costs', { order: 10 })];
    expect(customerDocumentFields(fields).map((f) => f.key)).toEqual(['feeSchedule', 'scopeOfWork']);
  });

  it('still hides sections the staff turned off', () => {
    expect(customerDocumentFields([field('scopeOfWork', 'Do the work', { isEnabled: false })]).map((f) => f.key)).toEqual([]);
  });
});

describe('sowStatusLabel', () => {
  it('translates internal statuses to customer-facing wording', () => {
    expect(sowStatusLabel('DRAFT')).toBe('Draft');
    expect(sowStatusLabel('SENT')).toBe('Sent to Customer');
    expect(sowStatusLabel('SIGNED')).toBe('Customer Signed');
    expect(sowStatusLabel('FINAL')).toBe('Finalized');
    expect(sowStatusLabel('CANCELLED')).toBe('Cancelled');
  });

  it('falls back to a dash for a missing status', () => {
    expect(sowStatusLabel(null)).toBe('—');
    expect(sowStatusLabel(undefined)).toBe('—');
  });
});

describe('versionDisplayLabel', () => {
  it('prefers the server-computed label', () => {
    expect(versionDisplayLabel({ versionNumber: 3, displayVersion: '1.2' })).toBe('1.2');
  });

  it('decodes versionNumber itself if the server has not labelled it yet', () => {
    expect(versionDisplayLabel({ versionNumber: 1002 })).toBe('1.2');
    expect(versionDisplayLabel({ versionNumber: 1 })).toBe('0.1');
  });

  it('returns an empty string for no version', () => {
    expect(versionDisplayLabel(null)).toBe('');
    expect(versionDisplayLabel(undefined)).toBe('');
  });
});

/**
 * The document keeps its own figures; this is the signal that the job's have
 * moved on and a Recalculate is available. Not an error state — a static record
 * disagreeing with a changed job is the expected condition.
 */
describe('feeScheduleIsStale', () => {
  const live = [{ serviceId: 's1', name: 'PCR', cost: 350, unitCost: 5, multiplier: 70 }] as any;

  it('is false when the document already matches the job', () => {
    expect(feeScheduleIsStale({ services: live } as any, { liveServices: live })).toBe(false);
  });

  it('is true when the job repriced a line', () => {
    const documented = [{ ...live[0], cost: 420, unitCost: 6 }];
    expect(feeScheduleIsStale({ services: documented } as any, { liveServices: live })).toBe(true);
  });

  it('is true when the job added a line the document does not have', () => {
    expect(feeScheduleIsStale({ services: [] } as any, { liveServices: live })).toBe(true);
  });

  it('is true when only the pricing category moved', () => {
    expect(
      feeScheduleIsStale({ services: live, customerCategory: 'INTERNAL_CUSTOMERS' } as any, { liveServices: live, liveCustomerCategory: 'EXTERNAL_CUSTOMER_MARKET' })
    ).toBe(true);
  });

  it('ignores adjustments entirely — those are staff-authored, never drift', () => {
    const withAdjustments = { services: live, adjustments: [{ type: 'DISCOUNT', amount: 50 }] } as any;
    expect(feeScheduleIsStale(withAdjustments, { liveServices: live })).toBe(false);
  });

  it('reports nothing when the job figures have not loaded', () => {
    expect(feeScheduleIsStale({ services: live } as any, null)).toBe(false);
    expect(feeScheduleIsStale({ services: live } as any, { liveServices: undefined })).toBe(false);
  });
});

describe('feeScheduleLivePatch', () => {
  const live = [{ serviceId: 's1', name: 'PCR', cost: 420 }] as any;
  const inputs = { services: [{ serviceId: 's1', name: 'PCR', cost: 350 }], adjustments: [], customerCategory: 'INTERNAL_CUSTOMERS' } as any;

  it('adopts the job figures and rederives the totals', () => {
    const patch = feeScheduleLivePatch(inputs, live, 'EXTERNAL_CUSTOMER_MARKET');
    expect(patch.services).toEqual(live);
    expect(patch.baseCost).toBe(420);
    expect(patch.customerCategory).toBe('EXTERNAL_CUSTOMER_MARKET');
  });

  it('leaves adjustments alone and folds them into the new total', () => {
    const withDiscount = { ...inputs, adjustments: [{ type: 'DISCOUNT', amount: 20 }] } as any;
    const patch = feeScheduleLivePatch(withDiscount, live, 'INTERNAL_CUSTOMERS');
    expect(patch.adjustments).toBeUndefined();
    expect(patch.totalCost).toBe(400);
  });
});

describe('fee schedule line arithmetic', () => {
  it('reads the unit price off a line that has one', () => {
    expect(serviceUnitCost({ unitCost: 5, cost: 350 })).toBe(5);
  });

  it('falls back to the line total on a document written before unit prices existed', () => {
    expect(serviceUnitCost({ cost: 350 })).toBe(350);
    expect(serviceUnitCost({ unitCost: null, cost: 350 })).toBe(350);
  });

  it('keeps a legitimate zero unit price rather than falling back to the total', () => {
    expect(serviceUnitCost({ unitCost: 0, cost: 0 })).toBe(0);
  });

  it('treats an absent, zero or negative multiplier as 1', () => {
    expect(serviceMultiplier({})).toBe(1);
    expect(serviceMultiplier({ multiplier: null })).toBe(1);
    expect(serviceMultiplier({ multiplier: 0 })).toBe(1);
    expect(serviceMultiplier({ multiplier: -3 })).toBe(1);
    expect(serviceMultiplier({ multiplier: 70 })).toBe(70);
  });

  it('writes a multiplier without trailing zeros', () => {
    expect(formatMultiplier(10)).toBe('10');
    expect(formatMultiplier(2.5)).toBe('2.5');
  });
});

describe('adjustment line arithmetic', () => {
  it('reads the unit amount off an adjustment that has one', () => {
    expect(adjustmentUnitAmount({ unitAmount: 120, amount: 1680 })).toBe(120);
  });

  it('falls back to the stored figure on an adjustment written before unit amounts existed', () => {
    expect(adjustmentUnitAmount({ amount: 500 })).toBe(500);
    expect(adjustmentUnitAmount({ unitAmount: null, amount: 500 })).toBe(500);
  });

  it('keeps a legitimate zero unit amount rather than falling back to the figure', () => {
    expect(adjustmentUnitAmount({ unitAmount: 0, amount: 0 })).toBe(0);
  });

  it('treats an absent, zero or negative multiplier as 1', () => {
    expect(adjustmentMultiplier({})).toBe(1);
    expect(adjustmentMultiplier({ multiplier: null })).toBe(1);
    expect(adjustmentMultiplier({ multiplier: 0 })).toBe(1);
    expect(adjustmentMultiplier({ multiplier: -4 })).toBe(1);
    expect(adjustmentMultiplier({ multiplier: 14 })).toBe(14);
  });

  it('reads an adjustment written before the reason box was folded in as the one line the document quotes', () => {
    expect(adjustmentDescriptionText({ description: 'Academic discount', reason: 'grant' })).toBe('Academic discount — grant');
  });

  it('adds no dash when only one of the two was ever filled in', () => {
    expect(adjustmentDescriptionText({ description: 'Rush handling', reason: null })).toBe('Rush handling');
    expect(adjustmentDescriptionText({ description: '', reason: 'grant' })).toBe('grant');
    expect(adjustmentDescriptionText({ description: '', reason: null })).toBe('');
  });

  it('rounds the line figure to the cent, matching the server', () => {
    expect(adjustmentLineAmount(120, 14)).toBe(1680);
    expect(adjustmentLineAmount(3.3, 3)).toBe(9.9);
  });
});

describe('toInputsPayload', () => {
  function inputs(services: any[]): SowVersionInputs {
    return {
      projectManager: '',
      projectLead: '',
      scopeOfWork: [],
      deliverables: [],
      periods: [],
      services,
      adjustments: []
    } as unknown as SowVersionInputs;
  }

  it('never sends service lines — figures are derived server-side, never named by the client', () => {
    const payload = toInputsPayload(inputs([{ serviceId: 's1', name: 'PCR', description: '', cost: 350, unitCost: 5, multiplier: 70 }]));
    expect(payload.services).toBeUndefined();
  });

  it('sends the refresh intent rather than the refreshed figures', () => {
    expect(toInputsPayload(inputs([]), true).refreshFeeSchedule).toBe(true);
    expect(toInputsPayload(inputs([])).refreshFeeSchedule).toBe(false);
  });

  it('sends the adjustment unit amount, multiplier and category so the server can derive the figure', () => {
    const withAdjustments = { ...inputs([]), adjustments: [{ type: 'ADDITIONAL_COST', description: 'Staff time', amount: 1680, unitAmount: 120, multiplier: 14, category: 'DAYS' }] } as unknown as SowVersionInputs;
    expect((toInputsPayload(withAdjustments).adjustments as any[])[0]).toMatchObject({ amount: 1680, unitAmount: 120, multiplier: 14, category: 'DAYS' });
  });

  it('sends nulls for an adjustment written before unit amounts and categories existed, so its stored figure is written through as before', () => {
    const legacy = { ...inputs([]), adjustments: [{ type: 'DISCOUNT', description: 'Academic', amount: 500 }] } as unknown as SowVersionInputs;
    const adj = (toInputsPayload(legacy).adjustments as any[])[0];
    expect(adj).toMatchObject({ amount: 500 });
    expect(adj.unitAmount).toBeNull();
    expect(adj.multiplier).toBeNull();
    expect(adj.category).toBeNull();
  });
});

describe('sowTotals', () => {
  const services = [
    { serviceId: 'a', name: 'NGS', cost: 350 },
    { serviceId: 'b', name: 'Prep', cost: 125.5 }
  ];

  it('adds the service lines', () => {
    expect(sowTotals(services, [])).toEqual({ baseCost: 475.5, totalCost: 475.5, estimatedEquipmentCost: 0 });
  });

  it('leaves an equipment estimate out of the base and reports it beside it', () => {
    const withEquipment = [
      ...services,
      { serviceId: 'e1', name: 'Plate reader', description: 'Plate reader — 10 hrs/wk x 4 wks (estimate; billed on actual hours)', cost: 400 }
    ];
    expect(sowTotals(withEquipment, [])).toEqual({ baseCost: 475.5, totalCost: 475.5, estimatedEquipmentCost: 400 });
  });

  it('subtracts a discount and adds a cost, whatever sign was typed', () => {
    const adjustments = [
      { type: 'DISCOUNT' as const, description: 'Academic', amount: 75 },
      { type: 'ADDITIONAL_COST' as const, description: 'Rush', amount: -50 }
    ];
    expect(sowTotals(services, adjustments).totalCost).toBe(450.5);
  });

  it('still totals a legacy adjustment from its stored figure, with no unit amount or multiplier on it', () => {
    expect(sowTotals(services, [{ type: 'DISCOUNT' as const, description: 'Academic', amount: 75 }]).totalCost).toBe(400.5);
  });

  it('treats missing lists as nothing rather than NaN', () => {
    expect(sowTotals(null, null)).toEqual({ baseCost: 0, totalCost: 0, estimatedEquipmentCost: 0 });
    expect(sowTotals(undefined, undefined)).toEqual({ baseCost: 0, totalCost: 0, estimatedEquipmentCost: 0 });
  });
});

describe('nextSentVersionLabel', () => {
  // Sending bumps the whole number, so the draft label is never what the
  // customer ends up holding.
  it('reports the version the customer will actually receive', () => {
    expect(nextSentVersionLabel({ versionNumber: 4 })).toBe('1.0');
    expect(nextSentVersionLabel({ versionNumber: 1003 })).toBe('2.0');
    expect(nextSentVersionLabel({ versionNumber: 2000 })).toBe('3.0');
  });

  it('is empty with nothing to send', () => {
    expect(nextSentVersionLabel(null)).toBe('');
  });
});

describe('feeScheduleIsStale: a price corrected in the catalog', () => {
  const line = (over: Record<string, unknown> = {}) => ({ serviceId: 's1', name: 'PCR', cost: 10, unitCost: 10, multiplier: 1, ...over } as any);

  it('flags a document whose figures the catalog has moved past', () => {
    // liveServices is now priced from the catalog rather than read back off the
    // stored billing core, so a price fixed in the catalog lights the chip and
    // enables Recalculate. It could not before: both sides read the same stale
    // copy and always agreed.
    const stale = feeScheduleIsStale({ services: [line()], customerCategory: 'INTERNAL_CUSTOMERS' } as any, {
      liveServices: [line({ cost: 999, unitCost: 999 })],
      liveCustomerCategory: 'INTERNAL_CUSTOMERS'
    });
    expect(stale).toBe(true);
  });

  it('ignores fields that carry no pricing meaning', () => {
    // category and pricingDetails ride along on the line but must not trip the
    // chip on their own, or the document would read as permanently stale.
    const stale = feeScheduleIsStale({ services: [line()], customerCategory: 'INTERNAL_CUSTOMERS' } as any, {
      liveServices: [line({ category: 'sequencing', pricingDetails: [{ label: 'Kit', quantity: 1, unitPrice: 10, total: 10 }] })],
      liveCustomerCategory: 'INTERNAL_CUSTOMERS'
    });
    expect(stale).toBe(false);
  });
});

describe('statusColor (behaviour 14)', () => {
  it('is orange once the customer signs, until the lab countersigns', () => {
    expect(statusColor('SIGNED')).toBe('warning');
  });

  it('keeps the other statuses', () => {
    expect(statusColor('DRAFT')).toBe('default');
    expect(statusColor('SENT')).toBe('info');
    expect(statusColor('FINAL')).toBe('success');
    expect(statusColor('CANCELLED')).toBe('error');
    expect(statusColor(null)).toBe('default');
  });
});

describe('withPeriodDragKeys: legacy 0-day periods (behaviour 2)', () => {
  const base = { projectManager: '', projectLead: '', scopeOfWork: [], deliverables: [], services: [], adjustments: [] } as unknown as SowVersionInputs;

  it('reads a stored 0-day period as one day, so End = Start', () => {
    const out = withPeriodDragKeys({ ...base, periods: [{ startDate: '2026-11-02T00:00:00.000Z', durationDays: 0 }] });
    expect(out.periods[0].durationDays).toBe(1);
    expect(out.periods[0]._dragKey).toBeTruthy();
  });

  it('keeps a keyed, valid period as the same object, so its row does not remount', () => {
    const p = { startDate: '2026-11-02T00:00:00.000Z', durationDays: 14, _dragKey: 'k1' };
    expect(withPeriodDragKeys({ ...base, periods: [p] }).periods[0]).toBe(p);
  });

  it('keeps an existing drag key while fixing the count', () => {
    const out = withPeriodDragKeys({ ...base, periods: [{ startDate: '2026-11-02T00:00:00.000Z', durationDays: 0, _dragKey: 'k1' }] });
    expect(out.periods[0]).toEqual({ startDate: '2026-11-02T00:00:00.000Z', durationDays: 1, _dragKey: 'k1' });
  });

  it('saves the normalised count, so re-saving an old draft passes the server’s ≥ 1 check', () => {
    const loaded = withPeriodDragKeys({ ...base, periods: [{ startDate: '2026-11-02T00:00:00.000Z', durationDays: 0 }] });
    expect((toInputsPayload(loaded).periods as any[])[0].durationDays).toBe(1);
  });
});

const pcr = { serviceId: 'svc-a', nodeId: 'node-1', name: 'PCR', description: '', cost: 200, unitCost: 50, multiplier: 4, pricingDetails: [{ label: 'Reads', quantity: 4, unitPrice: 50, total: 200 }] };
const gel = { serviceId: 'svc-b', nodeId: 'node-2', name: 'Gel', description: '', cost: 20, unitCost: 20, multiplier: 1 };
const confocal = { serviceId: 'svc-eq', nodeId: 'node-eq', name: 'Confocal', description: 'Confocal — 10 hrs/wk x 2 wks (estimate; billed on actual hours)', cost: 600, unitCost: 30, multiplier: 20 };

describe('applyLineOverrides (UI twin of line-overrides.ts)', () => {
  it('prices the line at U x M and keeps the catalog figures it replaced', () => {
    expect(applyLineOverrides([pcr], [{ nodeId: 'node-1', unitCost: 40 }])[0]).toMatchObject({ unitCost: 40, cost: 160, catalogUnitCost: 50, catalogCost: 200 });
  });
  it('restores the catalog figures exactly and drops the catalog keys when the override goes', () => {
    const [restored] = applyLineOverrides(applyLineOverrides([pcr], [{ nodeId: 'node-1', unitCost: 40 }]), []);
    expect(restored).toEqual(pcr);
    expect('catalogUnitCost' in restored).toBe(false);
  });
  it('never prices an equipment line or a line with no node id, and counts a bad multiplier as 1', () => {
    expect(applyLineOverrides([confocal], [{ nodeId: 'node-eq', unitCost: 1 }])).toEqual([confocal]);
    expect(applyLineOverrides([{ ...gel, multiplier: 0 }], [{ nodeId: 'node-2', unitCost: 12.5 }])[0].cost).toBe(12.5);
  });
});

describe('setLineOverride', () => {
  it('adds, replaces and (with null) removes one step’s price, rounding to the cent', () => {
    const one = setLineOverride([], 'node-1', 39.999);
    expect(one).toEqual([{ nodeId: 'node-1', unitCost: 40 }]);
    expect(setLineOverride(one, 'node-1', 30)).toEqual([{ nodeId: 'node-1', unitCost: 30 }]);
    expect(setLineOverride(one, 'node-1', null)).toEqual([]);
  });
});

describe('lineOverridePatch (4)', () => {
  it('reprices the line and the totals in one patch', () => {
    const inputs = { services: [pcr, gel], adjustments: [{ type: 'DISCOUNT', description: 'd', amount: 10 }] } as any;
    expect(lineOverridePatch(inputs, [{ nodeId: 'node-1', unitCost: 40 }])).toMatchObject({
      lineOverrides: [{ nodeId: 'node-1', unitCost: 40 }], baseCost: 180, totalCost: 170
    });
  });
});

describe('linePriceEditability (17)', () => {
  it('distinguishes job-priced, equipment and pre-node-id lines', () => {
    expect(linePriceEditability(pcr)).toBe('editable');
    expect(linePriceEditability(confocal)).toBe('equipment');
    expect(linePriceEditability({ nodeId: null, description: '' })).toBe('needs-recalculate');
  });
});

describe('pairLiveLines (18, A1)', () => {
  it('pairs the same step by node id, whatever its position', () => {
    expect(pairLiveLines([pcr], [gel, { ...pcr, cost: 999 }])[0]?.cost).toBe(999);
  });
  it('pairs an id-less line with the next unpaired job line of its own service, never another service', () => {
    const oldGel = { ...gel, nodeId: undefined };
    const liveGel = { ...gel, cost: 21 };
    expect(pairLiveLines([pcr, oldGel], [liveGel, pcr])).toEqual([pcr, liveGel]);
    expect(pairLiveLines([{ ...pcr, nodeId: undefined }], [gel])).toEqual([undefined]);
  });
  it('never pairs a job line that a linked line already shows', () => {
    expect(pairLiveLines([pcr, { ...pcr, nodeId: undefined }], [pcr])).toEqual([pcr, undefined]);
  });
});

describe('linkLineNodeIds (UI twin of line-overrides.ts, A1)', () => {
  const oldPcr = { ...pcr, nodeId: undefined };
  const live = [pcr, gel, { ...gel, nodeId: 'node-3', cost: 40 }];
  it('links a service on one line of each side, and changes nothing else', () => {
    expect(linkLineNodeIds([oldPcr], live)).toEqual([pcr]);
  });
  it('leaves a service on two job steps, an equipment line and an already-linked line as they are', () => {
    const oldGel = { ...gel, nodeId: undefined };
    const oldConfocal = { ...confocal, nodeId: undefined };
    const out = linkLineNodeIds([oldGel, oldConfocal, pcr], [...live, confocal]);
    expect(out[0]).toBe(oldGel);
    expect(out[1]).toBe(oldConfocal);
    expect(out[2]).toBe(pcr);
  });
});

describe('feeScheduleNeedsNodeIds (17, D7)', () => {
  const oldGel = { ...gel, nodeId: undefined };
  it('is true while a line the A1 twin cannot link lacks a node id', () => {
    // Gel is on two lines, so neither can be linked with certainty.
    expect(feeScheduleNeedsNodeIds({ services: [oldGel, { ...oldGel, name: 'Gel 2' }] }, { liveServices: [gel, { ...gel, nodeId: 'node-3' }] })).toBe(true);
  });
  it('is false when the twin links every line, for equipment lines, and before the job’s lines have loaded', () => {
    expect(feeScheduleNeedsNodeIds({ services: [{ ...pcr, nodeId: undefined }] }, { liveServices: [pcr] })).toBe(false);
    expect(feeScheduleNeedsNodeIds({ services: [pcr, { ...confocal, nodeId: undefined }] }, { liveServices: [pcr, confocal] })).toBe(false);
    expect(feeScheduleNeedsNodeIds({ services: [oldGel, oldGel] }, { liveServices: null })).toBe(false);
  });
});

describe('feeScheduleIsStale with line prices', () => {
  it('is false while staff edit a price, since the draft applies to both sides (11)', () => {
    const lineOverrides = [{ nodeId: 'node-1', unitCost: 40 }];
    const inputs = { services: applyLineOverrides([pcr], lineOverrides), lineOverrides, customerCategory: null } as any;
    expect(feeScheduleIsStale(inputs, { liveServices: [pcr] })).toBe(false);
  });
  it('is false when only node ids differ (19)', () => {
    const legacy = { ...pcr, nodeId: undefined };
    expect(feeScheduleIsStale({ services: [legacy], customerCategory: null } as any, { liveServices: [pcr] })).toBe(false);
  });
});

describe('feeScheduleLivePatch with line prices (8)', () => {
  it('keeps the draft price on a recalculated line, at the job’s current multiplier', () => {
    const inputs = { services: [pcr], adjustments: [], lineOverrides: [{ nodeId: 'node-1', unitCost: 40 }] } as any;
    const patch = feeScheduleLivePatch(inputs, [{ ...pcr, multiplier: 5, cost: 250 }]);
    expect(patch.services?.[0]).toMatchObject({ unitCost: 40, cost: 200, catalogCost: 250 });
    expect(patch.baseCost).toBe(200);
  });
});

describe('toInputsPayload line prices', () => {
  it('sends the list, and an empty one when there is none', () => {
    expect(toInputsPayload({ lineOverrides: [{ nodeId: 'node-1', unitCost: 40 }] } as any).lineOverrides).toEqual([{ nodeId: 'node-1', unitCost: 40 }]);
    expect(toInputsPayload({} as any).lineOverrides).toEqual([]);
  });
});

describe('an old SOW opened in the editor (A2)', () => {
  // The backend pin's fixture: PCR once, Sequencing twice, a $45 discount. No
  // node ids and no lineOverrides key, as a SOW written before this ships.
  const kit = [{ label: 'Kit: Standard', quantity: 1, unitPrice: 50, total: 50 }];
  const old = {
    projectManager: 'Tess Technician',
    projectLead: 'Lee Lead',
    scopeOfWork: [],
    deliverables: [],
    periods: [],
    services: [
      { serviceId: 'pcr', name: 'PCR backbone', description: 'Amplify the plasmid backbone', cost: 100, unitCost: 100, multiplier: 1, category: 'cloning' },
      { serviceId: 'seq', name: 'Sequencing first pass', description: 'Two samples', cost: 100, unitCost: 50, multiplier: 2, category: 'sequencing', pricingDetails: kit },
      { serviceId: 'seq', name: 'Sequencing confirmation', description: 'Five samples', cost: 250, unitCost: 50, multiplier: 5, category: 'sequencing-qc', pricingDetails: kit }
    ],
    adjustments: [{ type: 'DISCOUNT', description: 'Pilot discount', amount: 45 }],
    baseCost: 450,
    totalCost: 405,
    estimatedEquipmentCost: 0,
    customerCategory: 'INTERNAL_CUSTOMERS'
  } as unknown as SowVersionInputs;
  const live = old.services.map((s, i) => ({ ...s, nodeId: `node-${i}` }));
  const sow = { liveServices: live, liveCustomerCategory: 'INTERNAL_CUSTOMERS' };
  const opened = withLinkedNodeIds(old, live);

  it('links only PCR, and leaves every figure on every line as it was', () => {
    expect(opened.services.map((s) => s.nodeId)).toEqual(['node-0', undefined, undefined]);
    expect(opened.services[0]).toEqual({ ...old.services[0], nodeId: 'node-0' });
    expect(opened.services[1]).toBe(old.services[1]);
    expect(opened.services[2]).toBe(old.services[2]);
  });

  it('is not an edit: Save stays clean, and the out-of-date banner stays off', () => {
    expect(toInputsPayload(opened)).toEqual(toInputsPayload(old));
    expect(toInputsPayload(opened).lineOverrides).toEqual([]);
    expect(feeScheduleIsStale(opened, sow)).toBe(false);
  });

  it('adds up to what the document already says', () => {
    expect(sowTotals(opened.services, opened.adjustments)).toEqual({ baseCost: 450, totalCost: 405, estimatedEquipmentCost: 0 });
  });

  it('offers PCR’s price, and Recalculate for the two Sequencing lines it could not link (17, D7)', () => {
    expect(linePriceEditability(opened.services[0])).toBe('editable');
    expect(linePriceEditability(opened.services[1])).toBe('needs-recalculate');
    expect(feeScheduleNeedsNodeIds(opened, sow)).toBe(true);
  });
});

describe('isOverriddenLine', () => {
  it('keys on catalogCost alone', () => {
    expect(isOverriddenLine({ catalogCost: 5 })).toBe(true);
    expect(isOverriddenLine({ catalogUnitCost: 5 } as any)).toBe(false);
  });
  it('is true only for a line carrying the catalog price it replaced', () => {
    expect(isOverriddenLine(applyLineOverrides([pcr], [{ nodeId: 'node-1', unitCost: 40 }])[0])).toBe(true);
    expect(isOverriddenLine({ ...pcr, catalogCost: null })).toBe(false);
    expect(isOverriddenLine(null)).toBe(false);
  });
});

describe('override then reset is byte-exact (F9)', () => {
  const noUnit = { serviceId: 'svc-c', nodeId: 'node-3', name: 'Bare', description: '', cost: 75, multiplier: 3 };
  it.each([['with unitCost', pcr], ['without unitCost', noUnit]])('round-trips a line %s', (_n, line) => {
    const set = [{ nodeId: line.nodeId, unitCost: 10 }];
    const overridden = applyLineOverrides([line as any], set);
    expect(overridden[0]).toMatchObject({ unitCost: 10, catalogCost: line.cost });
    expect(applyLineOverrides(overridden, [])).toStrictEqual([line]);
  });
  it('keeps catalogUnitCost absent when the line had none, and the base through re-applying', () => {
    const once = applyLineOverrides([noUnit as any], [{ nodeId: 'node-3', unitCost: 10 }]);
    expect('catalogUnitCost' in once[0]).toBe(false);
    expect(once[0].catalogCost).toBe(75);
    const again = applyLineOverrides(once, [{ nodeId: 'node-3', unitCost: 20 }]);
    expect(again[0]).toMatchObject({ unitCost: 20, cost: 60, catalogCost: 75 });
    expect('catalogUnitCost' in again[0]).toBe(false);
    expect(applyLineOverrides(again, [{ nodeId: 'node-3', unitCost: 20 }])).toStrictEqual(again);
    expect(applyLineOverrides(again, [])).toStrictEqual([noUnit]);
  });
  it('a catalog-less edited line falls back to catalogCost for its catalog unit', () => {
    const [edited] = applyLineOverrides([noUnit as any], [{ nodeId: 'node-3', unitCost: 10 }]);
    expect(lineCatalogUnit(edited)).toBe(75);
    expect(lineCatalogUnit(pcr)).toBe(50);
  });
});

describe('line price list order (F13)', () => {
  const two = [{ nodeId: 'node-1', unitCost: 40 }, { nodeId: 'node-2', unitCost: 15 }];
  const json = (o: typeof two): string => JSON.stringify(toInputsPayload({ lineOverrides: o } as any));
  it('replaces an existing entry in place and appends a new one', () => {
    expect(setLineOverride(two, 'node-1', 41)).toEqual([{ nodeId: 'node-1', unitCost: 41 }, two[1]]);
    expect(setLineOverride(two, 'node-3', 9).map((o) => o.nodeId)).toEqual(['node-1', 'node-2', 'node-3']);
  });
  it('typing the first price back leaves the payload equal to the original', () => {
    expect(json(setLineOverride(setLineOverride(two, 'node-1', 41), 'node-1', 40))).toBe(json(two));
  });
  it('resetting a price and typing it back leaves the payload equal', () => {
    expect(json(setLineOverride(setLineOverride(two, 'node-1', null), 'node-1', 40))).toBe(json(two));
  });
  it('sends the list sorted by node id', () => {
    expect(toInputsPayload({ lineOverrides: [two[1], two[0]] } as any).lineOverrides).toEqual(two);
  });
});

describe('parseLinePriceText (F5)', () => {
  it.each(['', '  ', '-', 'abc', '-1', '-0.004', '-0.005', '1e999', '1e307', '12abc'])('refuses %j', (t) => expect(parseLinePriceText(t)).toBeNull());
  it.each([['12.', 12], ['0', 0], ['-0', 0], ['39.999', 40], ['.5', 0.5], ['1e2', 100]])('reads %j as %d', (t, n) => expect(parseLinePriceText(t)).toBe(n));
  it.each(['0', '-0'])('reads %j as +0, never -0 (F20)', (t) => expect(Object.is(parseLinePriceText(t), 0)).toBe(true));
});

describe('linePriceEdit (F14)', () => {
  it('is Reset (null) for the catalog unit to the cent, on an unedited and an edited line', () => {
    expect(linePriceEdit(pcr, 50)).toBeNull();
    expect(linePriceEdit(pcr, 50.004)).toBeNull();
    expect(linePriceEdit(pcr, 40)).toBe(40);
    const [edited] = applyLineOverrides([pcr], [{ nodeId: 'node-1', unitCost: 40 }]);
    expect(linePriceEdit(edited, 50)).toBeNull();
    expect(linePriceEdit(edited, 40.5)).toBe(40.5);
  });
  it('compares against catalogCost when an edited line has no catalog unit price', () => {
    const [edited] = applyLineOverrides([{ ...pcr, unitCost: undefined, cost: 75 } as any], [{ nodeId: 'node-1', unitCost: 10 }]);
    expect(linePriceEdit(edited, 75)).toBeNull();
  });
});

describe('linePriceKeystroke (F21)', () => {
  const NODE = 'node-1';
  const catalog12 = { ...pcr, unitCost: 12.5, cost: 50 };
  const catalog0 = { ...pcr, unitCost: 0, cost: 0 };
  /** Types `text` one character at a time into a line, committing as the field does; returns the override list after each keystroke. */
  const type = (base: typeof pcr, start: SowLineOverrideList, text: string): SowLineOverrideList[] => {
    let overrides = start;
    const trail: SowLineOverrideList[] = [];
    for (let i = 1; i <= text.length; i++) {
      const [line] = applyLineOverrides([base], overrides);
      const commit = linePriceKeystroke(line, text.slice(0, i));
      if (commit !== undefined) overrides = setLineOverride(overrides, NODE, commit);
      trail.push(overrides);
    }
    return trail;
  };
  type SowLineOverrideList = { nodeId: string; unitCost: number }[];
  const starts: [string, typeof pcr, SowLineOverrideList][] = [
    ['catalog 12.5', catalog12, []],
    ['edited to 7 over catalog 12.5', catalog12, [{ nodeId: NODE, unitCost: 7 }]],
    ['catalog unit 0', catalog0, []],
    ['edited to 7 over catalog 0', catalog0, [{ nodeId: NODE, unitCost: 7 }]]
  ];

  describe.each(starts)('on a line at %s', (_name, base, start) => {
    it.each(['-0.5', '-0.004', '-5', ' -0', '-', '-0'])('commits nothing at any prefix of %j', (text) => {
      for (const state of type(base, start, text)) expect(state).toEqual(start);
    });
  });

  it('still commits live while a valid price is typed (F5)', () => {
    const trail = type(catalog12, [], '70.');
    expect(trail[0]).toEqual([{ nodeId: NODE, unitCost: 7 }]);
    expect(trail[1]).toEqual([{ nodeId: NODE, unitCost: 70 }]);
    expect(trail[2]).toEqual([{ nodeId: NODE, unitCost: 70 }]);
  });
  it('ends at Reset (null) when the typed text equals the catalog unit (F14)', () => {
    const trail = type(catalog12, [], '12.5');
    expect(trail[trail.length - 1]).toEqual([]);
  });
  it('commits 0 on a priced line (behaviour 16) and nothing for empty text', () => {
    expect(type(catalog12, [], '0')[0]).toEqual([{ nodeId: NODE, unitCost: 0 }]);
    expect(linePriceKeystroke(catalog12, '')).toBeUndefined();
    expect(linePriceKeystroke(catalog12, '   ')).toBeUndefined();
  });
});
