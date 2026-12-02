import { describe, it, expect } from 'vitest';
import type { SowNextAction } from './sowEditorView';
import {
  nextSowAction,
  UNSAVED_VIEW,
  isShowingWorkingCopy,
  editorIsReadOnly,
  viewingAfterDirtyChange,
  compareToVersions,
  baselineAfterViewingChange,
  displayedVersion,
  editorDiff,
  pdfSourceVersion,
  revertIsEnabled,
  revertAction,
  cloneVersionDocument,
  loadedWorkingInputs,
  workingInputsFor,
  statusCardRepair,
  cancelIsOffered
} from './sowEditorView';
import { SowField, SowStatus, SowVersion, SowVersionInputs, toInputsPayload } from './sowTypes';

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

function emptyInputs(): SowVersionInputs {
  return { projectManager: '', projectLead: '', scopeOfWork: [], deliverables: [], periods: [], services: [], adjustments: [] };
}

function version(n: number, fields: SowField[], over: Partial<SowVersion> = {}): SowVersion {
  return {
    id: `v${n}`,
    versionNumber: n,
    displayVersion: `${Math.floor(n / 1000)}.${n % 1000}`,
    status: 'DRAFT' as SowStatus,
    visibleToCustomer: false,
    createdByName: 'tech',
    createdAt: '2026-08-09T12:00:00.000Z',
    fields,
    inputs: emptyInputs(),
    ...over
  };
}

describe('isShowingWorkingCopy', () => {
  it('is the Unsaved view, or the current saved version when there is nothing unsaved', () => {
    expect(isShowingWorkingCopy(UNSAVED_VIEW, 1002, true)).toBe(true);
    expect(isShowingWorkingCopy(1002, 1002, false)).toBe(true);

    // Browsing the saved current while Unsaved exists is looking at a snapshot.
    expect(isShowingWorkingCopy(1002, 1002, true)).toBe(false);
    expect(isShowingWorkingCopy(1001, 1002, true)).toBe(false);
  });
});

describe('editorIsReadOnly', () => {
  const editable = { cancelled: false, viewing: UNSAVED_VIEW, currentVersionNumber: 1002, dirty: true, baseline: null };

  it('locks the fields while Compare to is set, even on Unsaved', () => {
    expect(editorIsReadOnly({ ...editable, baseline: 1001 })).toBe(true);
    expect(editorIsReadOnly(editable)).toBe(false);
  });

  it('locks historic snapshots', () => {
    expect(editorIsReadOnly({ ...editable, viewing: 1001, dirty: false })).toBe(true);
  });

  it('allows editing the current saved version when it is the working copy', () => {
    expect(editorIsReadOnly({ ...editable, viewing: 1002, dirty: false, baseline: null })).toBe(false);
  });
});

describe('viewingAfterDirtyChange', () => {
  it('promotes the current saved view to Unsaved on the first edit, and back when the copy is clean', () => {
    expect(viewingAfterDirtyChange(1002, 1002, true)).toBe(UNSAVED_VIEW);
    expect(viewingAfterDirtyChange(UNSAVED_VIEW, 1002, false)).toBe(1002);
  });

  it('does not yank the staff member off a historic version they are browsing', () => {
    expect(viewingAfterDirtyChange(1001, 1002, true)).toBe(1001);
    expect(viewingAfterDirtyChange(1001, 1002, false)).toBe(1001);
    expect(viewingAfterDirtyChange(UNSAVED_VIEW, 1002, true)).toBe(UNSAVED_VIEW);
  });
});

describe('compareToVersions', () => {
  const v1 = version(1001, [field('a', 'one')]);
  const v2 = version(1002, [field('a', 'two')]);

  it('offers every saved version when the screen is Unsaved, including the parent', () => {
    expect(compareToVersions([v2, v1], UNSAVED_VIEW).map((v) => v.versionNumber)).toEqual([1002, 1001]);
  });

  it('omits the version already on screen so Compare to cannot target itself', () => {
    expect(compareToVersions([v2, v1], 1002).map((v) => v.versionNumber)).toEqual([1001]);
  });
});

describe('baselineAfterViewingChange', () => {
  it('clears Compare to when it would otherwise be the version now on screen', () => {
    expect(baselineAfterViewingChange(1001, 1001)).toBeNull();
    expect(baselineAfterViewingChange(1001, UNSAVED_VIEW)).toBe(1001);
    expect(baselineAfterViewingChange(1001, 1002)).toBe(1001);
    expect(baselineAfterViewingChange(null, 1002)).toBeNull();
  });
});

describe('displayedVersion', () => {
  it('overlays the working copy onto the current version when viewing Unsaved', () => {
    const current = version(1002, [field('scope', 'saved text')], { inputs: { ...emptyInputs(), projectManager: 'Saved' } });
    const workingFields = [field('scope', 'unsaved text')];
    const workingInputs = { ...emptyInputs(), projectManager: 'Unsaved' };

    const shown = displayedVersion(UNSAVED_VIEW, [current], current, workingFields, workingInputs);

    expect(shown.fields[0].value).toBe('unsaved text');
    expect(shown.inputs.projectManager).toBe('Unsaved');
    expect(shown.versionNumber).toBe(1002);
    expect(current.fields[0].value).toBe('saved text');
  });

  it('returns the saved snapshot when viewing a version number', () => {
    const v1 = version(1001, [field('scope', 'old')]);
    const current = version(1002, [field('scope', 'new')]);
    const shown = displayedVersion(1001, [v1, current], current, [field('scope', 'unsaved')], emptyInputs());
    expect(shown.fields[0].value).toBe('old');
    expect(shown.id).toBe('v1001');
  });
});

describe('displayedVersion links old lines for display (A1, D11)', () => {
  const line = (nodeId?: string) => ({ serviceId: 'svc-1', name: 'PCR', cost: 10, quantity: 1, ...(nodeId ? { nodeId } : {}) }) as any;
  const live = [line('node-1')];
  const current = version(1002, [field('scope', 'x')], { inputs: { ...emptyInputs(), services: [line()] } });
  const older = version(1001, [field('scope', 'y')], { inputs: { ...emptyInputs(), services: [line()] } });

  it('shows node ids on the current saved version while nothing is unsaved', () => {
    const shown = displayedVersion(1002, [older, current], current, [], emptyInputs(), live);
    expect(shown.inputs.services[0].nodeId).toBe('node-1');
    expect(current.inputs.services[0].nodeId).toBeUndefined();
  });

  it('leaves a historic version untouched', () => {
    const shown = displayedVersion(1001, [older, current], current, [], emptyInputs(), live);
    expect(shown.inputs.services[0].nodeId).toBeUndefined();
  });
});

describe('pdfSourceVersion', () => {
  it('uses a saved snapshot, never the Unsaved working copy', () => {
    const current = version(1002, [field('scope', 'saved text')]);
    const older = version(1001, [field('scope', 'old')]);
    expect(pdfSourceVersion(UNSAVED_VIEW, [older, current], current)?.id).toBe('v1002');
    expect(pdfSourceVersion(1001, [older, current], current)?.id).toBe('v1001');
    expect(pdfSourceVersion(1002, [older, current], current)?.id).toBe('v1002');
  });
});

describe('editorDiff', () => {
  it('diffs Unsaved against the last saved version even though they share a version number', () => {
    const current = version(1002, [field('scope', 'saved text')]);
    const workingFields = [field('scope', 'saved text plus an edit')];
    const d = editorDiff(1002, UNSAVED_VIEW, [current], current, workingFields, emptyInputs());
    expect(d?.hasChanges).toBe(true);
    expect(d?.fields[0].kind).toBe('changed');
  });

  it('does not diff when Compare to is Nothing, or when a saved view is compared to itself', () => {
    const current = version(1002, [field('scope', 'saved text')]);
    expect(editorDiff(null, UNSAVED_VIEW, [current], current, current.fields, emptyInputs())).toBeNull();
    expect(editorDiff(1002, 1002, [current], current, current.fields, emptyInputs())).toBeNull();
  });
});

describe('revertIsEnabled', () => {
  it('is enabled only for a saved version, never for Unsaved', () => {
    expect(revertIsEnabled(UNSAVED_VIEW)).toBe(false);
    expect(revertIsEnabled(1002)).toBe(true);
  });
});

describe('revertAction', () => {
  const signed = { currentVersionNumber: 1001, activeVersionNumber: 1000, activeStatus: 'SIGNED' as const };

  it('restores the signed version in force when a later draft sits above it', () => {
    expect(revertAction({ viewing: 1000, ...signed })).toEqual({ kind: 'restore-signed' });
  });

  it('copies the signed version into Unsaved when it is already current (local edits only)', () => {
    expect(revertAction({ viewing: 1000, currentVersionNumber: 1000, activeVersionNumber: 1000, activeStatus: 'SIGNED' })).toEqual({
      kind: 'replace-unsaved'
    });
  });

  it('copies any other historic version into Unsaved', () => {
    expect(revertAction({ viewing: 999, ...signed })).toEqual({ kind: 'replace-unsaved' });
  });

  it('is disabled on Unsaved', () => {
    expect(revertAction({ viewing: UNSAVED_VIEW, ...signed })).toBeNull();
  });
});

describe('cloneVersionDocument', () => {
  it('copies fields and inputs so reverting does not alias the history entry', () => {
    const source = version(1001, [field('scope', 'old wording')], { inputs: { ...emptyInputs(), projectManager: 'Ada' } });
    const copy = cloneVersionDocument(source);
    copy.fields[0].value = 'mutated';
    copy.inputs.projectManager = 'mutated';
    expect(source.fields[0].value).toBe('old wording');
    expect(source.inputs.projectManager).toBe('Ada');
    expect(copy.fields[0].value).toBe('mutated');
  });
});

/**
 * The single action button.
 *
 * Save, Send and Countersign are one pipeline with exactly one legal step at a
 * time. These cases are that pipeline written out; the ordering between them is
 * the behaviour, not an implementation detail.
 */
describe('nextSowAction', () => {
  /** Narrows the union so the reason is readable, and asserts the kind on the way. */
  const blockedReason = (action: SowNextAction): string => {
    expect(action.kind).toBe('blocked');
    return action.kind === 'blocked' ? action.reason ?? '' : '';
  };

  const clearGate = { canSend: true, sendBlockers: [], canCountersign: true, countersignBlockers: [], missingFields: [] } as any;
  const base = { dirty: false, status: 'DRAFT' as const, activeStatus: null, gate: clearGate, missingRequired: [] };

  it('offers Save while there are unsaved changes, whatever else is true', () => {
    expect(nextSowAction({ ...base, dirty: true })).toMatchObject({ kind: 'save' });
    expect(nextSowAction({ ...base, dirty: true, activeStatus: 'SIGNED' })).toMatchObject({ kind: 'save' });
  });

  it('offers Send once the draft is clean and nothing blocks it', () => {
    expect(nextSowAction(base)).toMatchObject({ kind: 'send', label: 'Send to customer' });
  });

  it('blocks the send and names the first blocker as the next step', () => {
    const gate = { ...clearGate, canSend: false, sendBlockers: ['NOT_ACCEPTED', 'DOCUMENT_STALE'] };
    expect(blockedReason(nextSowAction({ ...base, gate }))).toContain('Review Job');
  });

  it('blocks the send on a required section the server has not seen yet', () => {
    expect(blockedReason(nextSowAction({ ...base, missingRequired: ['Engagement Resources'] }))).toContain('Engagement Resources');
  });

  it('waits while the customer holds a sent version', () => {
    expect(nextSowAction({ ...base, status: 'SENT' })).toMatchObject({ kind: 'blocked', label: 'Awaiting customer' });
  });

  it('offers Countersign once the customer has signed and no draft is outstanding', () => {
    expect(nextSowAction({ ...base, status: 'SIGNED', activeStatus: 'SIGNED' })).toMatchObject({ kind: 'countersign' });
  });

  /**
   * UNSENT_DRAFT is never surfaced as a blocked countersignature in the UI: a
   * draft above the signed version means Send is the live stage, so the button
   * offers it. The backend blocker still exists because finalize enforces it
   * against direct callers.
   */
  it('routes a revision past the signed version to Send rather than a blocked Countersign', () => {
    const gate = { ...clearGate, canCountersign: false, countersignBlockers: ['UNSENT_DRAFT'] };

    expect(nextSowAction({ ...base, status: 'DRAFT', activeStatus: 'SIGNED', gate }).kind).toBe('send');
  });

  it('blocks the countersignature when the document no longer matches the job', () => {
    const gate = { ...clearGate, canSend: false, sendBlockers: ['DOCUMENT_STALE'], canCountersign: false, countersignBlockers: ['DOCUMENT_STALE'] };
    expect(blockedReason(nextSowAction({ ...base, status: 'SIGNED', activeStatus: 'SIGNED', gate }))).toContain('Recalculate');
  });

  it('never offers an outward-facing action before the draft is saved', () => {
    const kinds = (['DRAFT', 'SENT', 'SIGNED'] as const).map(
      (activeStatus) => nextSowAction({ ...base, dirty: true, activeStatus }).kind
    );

    expect(kinds).toEqual(['save', 'save', 'save']);
  });

  /**
   * The revise-after-signature loop, walked end to end.
   *
   * The bug this guards: testing the signature stage before the draft stage
   * offered a permanently blocked "Countersign and finalize" whose own tooltip
   * told staff to send the revision it was refusing to offer.
   */
  it('offers Send, not a blocked Countersign, once a signed SOW has been revised', () => {
    // Customer has signed v2.0; staff have since saved a revised draft v2.1.
    const gate = { ...clearGate, canCountersign: false, countersignBlockers: ['UNSENT_DRAFT'] };
    const action = nextSowAction({ ...base, status: 'DRAFT', activeStatus: 'SIGNED', gate });

    expect(action).toMatchObject({ kind: 'send', label: 'Send to customer' });
  });

  it('walks the whole revise-after-signature loop without getting stuck', () => {
    const signedGate = { ...clearGate, canCountersign: false, countersignBlockers: ['UNSENT_DRAFT'] };
    const staleGate = { ...clearGate, canSend: false, sendBlockers: ['DOCUMENT_STALE'], canCountersign: false, countersignBlockers: ['DOCUMENT_STALE'] };

    // 1. Signed and settled → countersign is the live stage.
    expect(nextSowAction({ ...base, status: 'SIGNED', activeStatus: 'SIGNED' }).kind).toBe('countersign');
    // 2. Job edited → stale blocks it.
    expect(nextSowAction({ ...base, status: 'SIGNED', activeStatus: 'SIGNED', gate: staleGate }).kind).toBe('blocked');
    // 3. Staff edit the document → Save.
    expect(nextSowAction({ ...base, dirty: true, status: 'SIGNED', activeStatus: 'SIGNED', gate: staleGate }).kind).toBe('save');
    // 4. Saved: a draft now sits above the signed version → Send it.
    expect(nextSowAction({ ...base, status: 'DRAFT', activeStatus: 'SIGNED', gate: signedGate }).kind).toBe('send');
    // 5. Sent, awaiting the customer's re-signature.
    expect(nextSowAction({ ...base, status: 'SENT', activeStatus: 'SENT', gate: signedGate })).toMatchObject({ kind: 'blocked', label: 'Awaiting customer' });
    // 6. Re-signed → countersign again.
    expect(nextSowAction({ ...base, status: 'SIGNED', activeStatus: 'SIGNED' }).kind).toBe('countersign');
  });

  /**
   * Terminal states. The fallthrough used to claim the lab was waiting on a
   * customer who had already signed *and* been countersigned.
   */
  it('reports a countersigned SOW as complete, not as awaiting the customer', () => {
    const action = nextSowAction({ ...base, status: 'FINAL', activeStatus: 'FINAL' });

    expect(action).toMatchObject({ kind: 'blocked', label: 'Countersigned' });
    expect(blockedReason(action)).not.toContain('has not signed');
  });

  // Cancellation is not terminal. A job has exactly one Statement of Work, so
  // editing the cancelled one into a new version is the only way to replace it —
  // freezing it left staff with a document they could neither use nor discard.
  it('lets a cancelled SOW be edited and reissued', () => {
    expect(nextSowAction({ ...base, status: 'CANCELLED', activeStatus: 'CANCELLED', dirty: true }).kind).toBe('save');
    expect(nextSowAction({ ...base, status: 'DRAFT', activeStatus: 'CANCELLED' }).kind).toBe('send');
  });

  it('still offers Send on a draft saved above a countersigned version', () => {
    expect(nextSowAction({ ...base, status: 'DRAFT', activeStatus: 'FINAL' }).kind).toBe('send');
  });

  it('offers nothing while a historic version is on screen', () => {
    // Every action operates on the current version, not the one being viewed.
    const viewing = { ...base, readOnly: true };
    expect(nextSowAction(viewing)).toMatchObject({ kind: 'blocked', label: 'Viewing history' });
    expect(nextSowAction({ ...viewing, dirty: true }).kind).toBe('blocked');
    expect(nextSowAction({ ...viewing, activeStatus: 'SIGNED' }).kind).toBe('blocked');
  });

  it('treats a missing gate as blocking rather than permitting', () => {
    expect(nextSowAction({ ...base, gate: null }).kind).toBe('blocked');
    expect(nextSowAction({ ...base, status: 'SIGNED', activeStatus: 'SIGNED', gate: null }).kind).toBe('blocked');
  });
});

describe('statusCardRepair', () => {
  const gate = {
    canSend: false,
    sendBlockers: ['DRAFT_INCOMPLETE'],
    canSign: false,
    signBlockers: ['SOW_SOURCE_MISMATCH'],
    canCountersign: false,
    countersignBlockers: ['JOB_CHANGED_SINCE_ACCEPTANCE'],
    missingFields: []
  } as any;

  it('uses send blockers for an unsent current draft', () => {
    expect(statusCardRepair({ currentStatus: 'DRAFT', activeStatus: 'SENT', hasUnsentDraft: true, gate })).toEqual({
      title: 'Not ready to send',
      blockers: ['DRAFT_INCOMPLETE']
    });
  });

  it('uses sign blockers when the active sent version cannot be signed', () => {
    expect(statusCardRepair({ currentStatus: 'SENT', activeStatus: 'SENT', hasUnsentDraft: false, gate })).toEqual({
      title: 'Customer cannot sign',
      blockers: ['SOW_SOURCE_MISMATCH']
    });
  });

  it('uses countersign blockers for a signed active version only when no newer draft exists', () => {
    expect(statusCardRepair({ currentStatus: 'SIGNED', activeStatus: 'SIGNED', hasUnsentDraft: false, gate })).toEqual({
      title: 'Not ready to countersign',
      blockers: ['JOB_CHANGED_SINCE_ACCEPTANCE']
    });
    expect(statusCardRepair({ currentStatus: 'DRAFT', activeStatus: 'SIGNED', hasUnsentDraft: true, gate })?.title).toBe('Not ready to send');
  });
});

describe('cancelIsOffered', () => {
  const v = (status: string): any => ({ versionNumber: 1000, status });

  // A draft nobody has seen is edited or discarded, not cancelled.
  it('is hidden until the document has reached the client', () => {
    expect(cancelIsOffered([v('DRAFT')])).toBe(false);
    expect(cancelIsOffered([])).toBe(false);
  });

  it('is offered once it has been issued', () => {
    expect(cancelIsOffered([v('DRAFT'), v('SENT')])).toBe(true);
    expect(cancelIsOffered([v('SIGNED')])).toBe(true);
  });

  // Withdrawal resets activeVersionNumber to 0, so a pointer-based check would
  // hide Cancel exactly when the document most needs disposing of.
  it('survives a withdrawal, which leaves nothing in force', () => {
    expect(cancelIsOffered([v('SENT'), v('DRAFT')])).toBe(true);
  });
});

describe('nextSowAction — reissuing a cancelled SOW', () => {
  const cancelled = { dirty: false, status: 'CANCELLED' as SowStatus, activeStatus: 'CANCELLED' as SowStatus, missingRequired: [], gate: null };

  // A job has one Statement of Work, so reissuing means a fresh draft from the
  // cancelled one — and there is often nothing to edit, the terms being reissued
  // verbatim once the reason for cancelling has passed.
  it('offers a new draft with nothing edited, rather than requiring a token change', () => {
    expect(nextSowAction(cancelled)).toMatchObject({ kind: 'save', label: 'Start a new draft' });
  });

  it('never claims the lab is waiting on a customer who holds nothing', () => {
    expect(nextSowAction(cancelled).label).not.toMatch(/awaiting customer/i);
  });

  it('still reads as an ordinary save once staff do edit it', () => {
    expect(nextSowAction({ ...cancelled, dirty: true })).toMatchObject({ kind: 'save', label: 'Save draft' });
  });

  // The draft that results is sendable like any other.
  it('offers Send once the new draft is saved', () => {
    expect(nextSowAction({ ...cancelled, status: 'DRAFT', gate: { canSend: true } as any }).kind).toBe('send');
  });
});

describe('the editor link sites (F10, D11)', () => {
  const line = (over: object) => ({ name: 'n', description: '', cost: 10, unitCost: 10, multiplier: 1, ...over });
  const stored = { periods: [], services: [line({ serviceId: 'svc-a' }), line({ serviceId: 'svc-b', nodeId: 'node-b' })], adjustments: [], lineOverrides: [] } as unknown as SowVersionInputs;
  const live = [line({ serviceId: 'svc-a', nodeId: 'node-a' }), line({ serviceId: 'svc-b', nodeId: 'node-b' })] as any;
  const payload = (i: SowVersionInputs): string => JSON.stringify(toInputsPayload(i));

  it('a loaded version gets its lines linked, with absent lists defaulted, and is not dirty against its snapshot', () => {
    const loaded = loadedWorkingInputs({ ...stored, adjustments: undefined, lineOverrides: undefined } as any, live);
    expect(loaded.services.map((s) => s.nodeId)).toEqual(['node-a', 'node-b']);
    expect(loaded.lineOverrides).toEqual([]);
    expect(loaded.adjustments).toEqual([]);
    expect(payload(loaded)).toBe(payload(loadedWorkingInputs(stored, live)));
    expect(payload(loaded)).toBe(payload(stored));
  });
  it('a restored local draft and a Revert copy are linked the same way, and agree with the snapshot', () => {
    const snapshot = loadedWorkingInputs(stored, live);
    const draft = workingInputsFor(JSON.parse(JSON.stringify(stored)), live);
    const reverted = workingInputsFor(cloneVersionDocument({ fields: [], inputs: stored } as any).inputs, live);
    for (const i of [draft, reverted]) {
      expect(i.services.map((s) => s.nodeId)).toEqual(['node-a', 'node-b']);
      expect(payload(i)).toBe(payload(snapshot));
    }
  });
  it('links nothing without live lines', () => {
    expect(workingInputsFor(stored, null).services.map((s) => s.nodeId)).toEqual([undefined, 'node-b']);
  });
});
