import { BugSeverity, BugType, type ReportBugInput } from '../gql/graphql';

export const NAME_MAX = 120;

/** R2: the same four Importance values, worded for the Type. */
export const IMPORTANCE_CHOICES: Record<BugType, { value: BugSeverity; label: string }[]> = {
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
const ORDER: Record<BugType, DetailField[]> = {
  [BugType.Bug]: ['summary', 'stepsToReproduce', 'expected', 'actual', 'workaround', 'otherNotes'],
  [BugType.Feature]: ['summary', 'proposedIdea', 'otherNotes']
};

export function emptyReportForm(canvasUrl: string): ReportForm {
  return { type: '', name: '', importance: '', areas: [], subAreas: [], summary: '', stepsToReproduce: '', expected: '', actual: '', hasWorkaround: false, workaround: '', proposedIdea: '', otherNotes: '', canvasUrl };
}

/** Before a Type is chosen, show the Bug layout; the shared fields (Brief summary, Other notes) carry over either way. */
export function detailFieldsFor(type: BugType | ''): { key: DetailField; label: string; required: boolean }[] {
  return ORDER[type || BugType.Bug].map((key) => ({ key, label: LABEL[key], required: key === 'summary' }));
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
  const type = (form.type || BugType.Bug) as BugType;
  const details: Record<string, string> = {};
  for (const key of ORDER[type]) {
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
