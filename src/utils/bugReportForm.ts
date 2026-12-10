import { BugSeverity, BugType, type ReportBugInput } from '../gql/graphql';

export const NAME_MAX = 120;

/** A13: the form offers only Bug and Feature; Other rows are created by staff in Notion. */
export type ReportableBugType = Exclude<BugType, BugType.Other>;

/** R2: the same four Importance values, worded for the Type. */
export const IMPORTANCE_CHOICES: Record<ReportableBugType, { value: BugSeverity; label: string }[]> = {
  [BugType.Bug]: [
    { value: BugSeverity.Blocker, label: 'Blocks my work' },
    { value: BugSeverity.Major, label: 'Major problem' },
    { value: BugSeverity.Minor, label: 'Minor' },
    { value: BugSeverity.Cosmetic, label: 'Cosmetic' }
  ],
  [BugType.Feature]: [
    { value: BugSeverity.Blocker, label: "Can't do my work without it" },
    { value: BugSeverity.Major, label: 'Important' },
    { value: BugSeverity.Minor, label: 'Nice to have' },
    { value: BugSeverity.Cosmetic, label: 'Cosmetic' }
  ]
};

export interface ReportForm {
  type: BugType | ''; name: string; importance: BugSeverity | ''; areas: string[]; subAreas: string[];
  summary: string; stepsToReproduce: string; expected: string; actual: string; hasWorkaround: boolean; workaround: string; proposedIdea: string; otherNotes: string; canvasUrl: string;
}
export type DetailField = 'summary' | 'stepsToReproduce' | 'expected' | 'actual' | 'workaround' | 'proposedIdea' | 'otherNotes';

const LABEL: Record<DetailField, string> = {
  summary: 'Brief summary', stepsToReproduce: 'Steps to reproduce', expected: 'Expected behavior', actual: 'Actual behavior', workaround: 'Workaround (If Applicable)',
  proposedIdea: 'Proposed idea', otherNotes: 'Other notes'
};
const ORDER: Record<ReportableBugType, DetailField[]> = {
  [BugType.Bug]: ['summary', 'stepsToReproduce', 'expected', 'actual', 'workaround', 'otherNotes'],
  [BugType.Feature]: ['summary', 'proposedIdea', 'otherNotes']
};

/** The form only ever holds Bug or Feature; anything else (including no choice yet) lays out as a Bug. */
export const reportable = (t: BugType | ''): ReportableBugType => (t === BugType.Feature ? BugType.Feature : BugType.Bug);

export function emptyReportForm(canvasUrl: string): ReportForm {
  return { type: '', name: '', importance: '', areas: [], subAreas: [], summary: '', stepsToReproduce: '', expected: '', actual: '', hasWorkaround: false, workaround: '', proposedIdea: '', otherNotes: '', canvasUrl };
}

/** Before a Type is chosen, show the Bug layout; the shared fields (Brief summary, Other notes) carry over either way. */
export function detailFieldsFor(type: BugType | ''): { key: DetailField; label: string; required: boolean }[] {
  return ORDER[reportable(type)].map((key) => ({ key, label: LABEL[key], required: key === 'summary' }));
}

const isWebUrl = (v: string): boolean => {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

export function validateReportForm(form: ReportForm): Partial<Record<keyof ReportForm, string>> {
  const e: Partial<Record<keyof ReportForm, string>> = {};
  if (!form.type) e.type = 'Choose Bug or Feature';
  if (!form.name.trim()) e.name = 'Required';
  else if (form.name.trim().length > NAME_MAX) e.name = '120 characters at most';
  if (!form.importance) e.importance = 'Required';
  if (!form.areas.length) e.areas = 'Choose at least one area';
  if (!form.summary.trim()) e.summary = 'Required';
  if (form.canvasUrl.trim() && !isWebUrl(form.canvasUrl.trim())) e.canvasUrl = 'Must be a web address';
  return e;
}

export function toReportBugInput(form: ReportForm, ctx: { canvasVersion: string; userAgent: string }): ReportBugInput {
  const type = reportable(form.type);
  const details: Record<string, string> = {};
  for (const key of ORDER[type]) {
    if (key === 'workaround' && !form.hasWorkaround) continue; // A11: unticked, the text is kept in the form but not sent
    const v = form[key].trim();
    if (v) details[key] = v;
  }
  return {
    type, name: form.name.trim(), importance: form.importance as BugSeverity, areas: form.areas, subAreas: form.subAreas,
    // A9: the Workaround checkbox is a Bug-only field; a Feature sends neither it nor the text.
    ...(type === BugType.Bug ? { hasWorkaround: form.hasWorkaround } : {}),
    details: details as ReportBugInput['details'], canvasUrl: form.canvasUrl.trim() || null, canvasVersion: ctx.canvasVersion, userAgent: ctx.userAgent
  };
}
