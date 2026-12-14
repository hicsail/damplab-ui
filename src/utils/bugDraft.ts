import { emptyReportForm, type ReportForm } from './bugReportForm';

const key = (sub: string) => `canvas.bugDraft.${sub}`;

/** The saved draft for this account, or null. Text only: attached files are never persisted. Corrupt JSON reads as no draft. */
export function loadDraft(sub: string): ReportForm | null {
  try {
    const raw = localStorage.getItem(key(sub));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const base = emptyReportForm('');
    const out: Record<string, unknown> = { ...base };
    for (const k of Object.keys(base) as (keyof ReportForm)[]) {
      const v = parsed[k];
      if (Array.isArray(base[k])) { if (Array.isArray(v) && v.every((s) => typeof s === 'string')) out[k] = v; }
      else if (typeof base[k] === 'boolean') { if (typeof v === 'boolean') out[k] = v; }
      else if (typeof v === 'string') out[k] = v;
    }
    return out as unknown as ReportForm;
  } catch {
    return null;
  }
}

export function saveDraft(sub: string, form: ReportForm): void {
  try { localStorage.setItem(key(sub), JSON.stringify(form)); } catch { /* storage full or blocked: the draft is best effort */ }
}

export function clearDraft(sub: string): void {
  try { localStorage.removeItem(key(sub)); } catch { /* ignore */ }
}
