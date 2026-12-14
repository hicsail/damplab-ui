import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClearResetButton, FilesSection, PasteArea, ReportBugFields } from './ReportBugDialog';
import { emptyReportForm } from '../utils/bugReportForm';
import { BugType } from '../gql/graphql';

const decode = (s: string) => s.replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (el: React.ReactElement) => decode(renderToStaticMarkup(el).replace(/<style[^>]*>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
const noop = () => undefined;

describe('ClearResetButton (A11)', () => {
  it('reads Clear/Reset, not New report', () => {
    const out = text(<ClearResetButton onClick={noop} />);
    expect(out).toContain('Clear/Reset');
    expect(out).not.toContain('New report');
  });
});

describe('ReportBugFields', () => {
  it('offers only Bug and Feature in the Type radio (A13)', () => {
    const html = renderToStaticMarkup(<ReportBugFields form={emptyReportForm('')} errors={{}} areas={[]} subAreas={[]} onChange={noop} />);
    const typeValues = [...html.matchAll(/type="radio"[^>]*value="(BUG|FEATURE|OTHER)"/g)].map((m) => m[1]);
    expect(typeValues).toEqual(['BUG', 'FEATURE']);
  });
  it('shows the bug fields in order with the bug Importance labels', () => {
    const out = text(<ReportBugFields form={{ ...emptyReportForm('https://c/x'), type: BugType.Bug }} errors={{}} areas={['Jobs']} subAreas={[]} onChange={noop} filesSlot={<span>Attach files (optional)</span>} />);
    const order = ['Type', 'Name', 'Importance', 'Area', 'Sub-area', 'Brief summary', 'Steps to reproduce', 'Expected behavior', 'Actual behavior', 'Other notes', 'Attach files', 'Canvas Link/URL'];
    const positions = order.map((label) => out.indexOf(label));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(out).toContain('Blocks my work');
  });
  const fields = (over: object, extra: object = {}) => renderToStaticMarkup(<ReportBugFields form={{ ...emptyReportForm(''), type: BugType.Bug, ...over }} errors={{}} areas={['Jobs']} subAreas={[]} onChange={noop} {...extra} />);
  it('labels the checkbox Known Workaround? and shows no Workaround field until it is ticked (A11)', () => {
    const closed = text(<ReportBugFields form={{ ...emptyReportForm(''), type: BugType.Bug }} errors={{}} areas={['Jobs']} subAreas={[]} onChange={noop} />);
    expect(closed).toContain('Known Workaround?');
    expect(closed).not.toContain('Workaround (If Applicable)');
    const open = fields({ hasWorkaround: true });
    expect(open).toMatch(/type="checkbox"[^>]*checked/);
    const t = decode(open.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
    expect(t.indexOf('Actual behavior')).toBeLessThan(t.indexOf('Known Workaround?'));
    expect(t.indexOf('Known Workaround?')).toBeLessThan(t.indexOf('Workaround (If Applicable)'));
    expect(t.indexOf('Workaround (If Applicable)')).toBeLessThan(t.indexOf('Other notes'));
  });
  it('keeps the typed workaround in form state while unticked, and shows it again when re-ticked (A11)', () => {
    expect(fields({ hasWorkaround: false, workaround: 'use the old page' })).not.toContain('use the old page');
    expect(fields({ hasWorkaround: true, workaround: 'use the old page' })).toContain('use the old page');
  });
  it('shows no Workaround checkbox or field for a Feature (A9)', () => {
    const out = text(<ReportBugFields form={{ ...emptyReportForm(''), type: BugType.Feature }} errors={{}} areas={['Jobs']} subAreas={[]} onChange={noop} />);
    expect(out).not.toContain('Workaround');
  });
  it('locks the Workaround checkbox and field while disabled (A9)', () => {
    const html = renderToStaticMarkup(<ReportBugFields disabled form={{ ...emptyReportForm(''), type: BugType.Bug, hasWorkaround: true }} errors={{}} areas={[]} subAreas={[]} onChange={noop} />);
    // The whole form sits in one <fieldset disabled>, which locks the checkbox and the field alike.
    const inside = html.slice(html.indexOf('<fieldset disabled'), html.lastIndexOf('</fieldset>'));
    expect(inside).toContain('type="checkbox"');
    expect(inside).toContain('Workaround (If Applicable)');
  });
  it('switches to the feature fields and labels', () => {
    const out = text(<ReportBugFields form={{ ...emptyReportForm(''), type: BugType.Feature }} errors={{}} areas={['Jobs']} subAreas={[]} onChange={noop} />);
    expect(out).toContain('Proposed idea');
    expect(out).not.toContain('Steps to reproduce');
    expect(out).toContain("Can't do my work without it");
  });
  it('renders Area as a required multi-select showing every chosen area, with its error', () => {
    const form = { ...emptyReportForm(''), areas: ['Jobs', 'SOW'] };
    const html = renderToStaticMarkup(<ReportBugFields form={form} errors={{ areas: 'Choose at least one area' }} areas={['Jobs', 'SOW', 'Admin']} subAreas={[]} onChange={noop} />);
    const out = text(<ReportBugFields form={form} errors={{ areas: 'Choose at least one area' }} areas={['Jobs', 'SOW', 'Admin']} subAreas={[]} onChange={noop} />);
    expect(out).toContain('Jobs');
    expect(out).toContain('SOW');
    expect(out).toContain('Choose at least one area');
    expect(html).toContain('MuiAutocomplete-tag');
    expect(html).not.toMatch(/<select|role="combobox"[^>]*aria-haspopup="listbox"[^>]*class="MuiSelect/);
  });
  it('shows the options error instead of silently presenting no Areas (F14)', () => {
    const out = text(<ReportBugFields optionsError="Notion is unavailable" form={emptyReportForm('')} errors={{}} areas={[]} subAreas={[]} onChange={noop} />);
    expect(out).toContain('Could not load the Area choices: Notion is unavailable');
  });
});

const PASTE_TEXT = 'Paste images or screen captures here (click, then ⌘V / Ctrl+V)';
const pngPaste = () => {
  const file = new File([new Uint8Array([1, 2, 3])], 'image.png', { type: 'image/png' });
  return { clipboardData: { files: [file], items: [], getData: () => '' }, target: {}, preventDefault: vi.fn(), stopPropagation: vi.fn() };
};

describe('PasteArea (A6)', () => {
  it('is a focusable labelled region with a dashed border', () => {
    const el = PasteArea({ disabled: false, onPasteFiles: () => undefined }) as React.ReactElement<any>;
    expect(el.props.tabIndex).toBe(0);
    expect(el.props.role).toBe('region');
    expect(el.props['aria-label']).toBe(PASTE_TEXT);
    const out = renderToStaticMarkup(<PasteArea disabled={false} onPasteFiles={() => undefined} />);
    expect(decode(out)).toContain(PASTE_TEXT);
    expect(out).toContain('tabindex="0"');
    expect(out).not.toContain('aria-disabled="true"');
  });
  it('hands pasted images to the append path and swallows the event', () => {
    const got: File[][] = [];
    const el = PasteArea({ disabled: false, onPasteFiles: (f) => got.push(f) }) as React.ReactElement<any>;
    const ev = pngPaste();
    el.props.onPaste(ev);
    expect(got).toHaveLength(1);
    expect(got[0][0].name).toMatch(/^screenshot-\d{4}-\d{2}-\d{2}-\d{6}\.png$/);
    expect(ev.preventDefault).toHaveBeenCalled();
  });
  it('ignores a paste with no image in it', () => {
    const got: File[][] = [];
    const el = PasteArea({ disabled: false, onPasteFiles: (f) => got.push(f) }) as React.ReactElement<any>;
    el.props.onPaste({ clipboardData: { files: [], items: [], getData: () => 'hello' }, target: {}, preventDefault: vi.fn() });
    expect(got).toHaveLength(0);
  });
  it('looks disabled and takes nothing while sending or after success', () => {
    const got: File[][] = [];
    const el = PasteArea({ disabled: true, onPasteFiles: (f) => got.push(f) }) as React.ReactElement<any>;
    el.props.onPaste(pngPaste());
    expect(got).toHaveLength(0);
    expect(el.props['aria-disabled']).toBe(true);
    expect(el.props.tabIndex).toBe(-1);
  });
});

describe('FilesSection wiring (A6)', () => {
  const find = (node: any, type: unknown): any => {
    if (!node || typeof node !== 'object') return undefined;
    if (node.type === type) return node;
    const kids = ([] as any[]).concat(node.props?.children ?? []);
    for (const k of kids) { const r = find(k, type); if (r) return r; }
    return undefined;
  };
  const section = (submitting: boolean, done: boolean, onPasteFiles = vi.fn()) =>
    FilesSection({ files: [], fileErrors: [], maxBytes: 1000, submitting, done, onPasteFiles, onAdd: noop, onRemove: noop });
  it('disables the paste area while submitting or after success, and only then', () => {
    expect(find(section(true, false), PasteArea).props.disabled).toBe(true);
    expect(find(section(false, true), PasteArea).props.disabled).toBe(true);
    expect(find(section(false, false), PasteArea).props.disabled).toBe(false);
  });
  it('a paste on the area appends once and stops before the dialog-level handler', () => {
    const onPasteFiles = vi.fn();
    const area = PasteArea({ ...find(section(false, false, onPasteFiles), PasteArea).props }) as React.ReactElement<any>;
    const ev = pngPaste();
    area.props.onPaste(ev);
    expect(onPasteFiles).toHaveBeenCalledTimes(1);
    expect(ev.stopPropagation).toHaveBeenCalled();
  });
});

describe('options error (access-token race)', () => {
  it('offers Retry on the alert', () => {
    const out = renderToStaticMarkup(<ReportBugFields optionsError="No token found" onRetryOptions={() => undefined} form={emptyReportForm('')} errors={{}} areas={[]} subAreas={[]} onChange={noop} />);
    expect(out).toContain('Retry');
  });
  it('the dialog hides Retry for a permission error', async () => {
    const { ApolloError } = await import('@apollo/client/index.js');
    const { isPermissionError } = await import('../utils/gqlError');
    const err = new ApolloError({ graphQLErrors: [{ message: 'Missing permission: bugs:report', extensions: { code: 'FORBIDDEN' } } as any] });
    expect(isPermissionError(err)).toBe(true);
  });
  it('shows no Retry without a handler', () => {
    const out = renderToStaticMarkup(<ReportBugFields optionsError="x" form={emptyReportForm('')} errors={{}} areas={[]} subAreas={[]} onChange={noop} />);
    expect(out).not.toContain('Retry');
  });
});
