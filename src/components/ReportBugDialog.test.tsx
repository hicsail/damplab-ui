import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReportBugFields } from './ReportBugDialog';
import { emptyReportForm } from '../utils/bugReportForm';
import { BugType } from '../gql/graphql';

const decode = (s: string) => s.replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (el: React.ReactElement) => decode(renderToStaticMarkup(el).replace(/<style[^>]*>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
const noop = () => undefined;

describe('ReportBugFields', () => {
  it('shows the bug fields in order with the bug Importance labels', () => {
    const out = text(<ReportBugFields form={{ ...emptyReportForm('https://c/x'), type: BugType.Bug }} errors={{}} areas={['Jobs']} subAreas={[]} onChange={noop} filesSlot={<span>Attach files (optional)</span>} />);
    const order = ['Type', 'Name', 'Importance', 'Area', 'Sub-area', 'Brief summary', 'Steps to reproduce', 'Expected behavior', 'Actual behavior', 'Other notes', 'Attach files', 'Canvas Link/URL'];
    const positions = order.map((label) => out.indexOf(label));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(out).toContain('Blocks my work');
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
