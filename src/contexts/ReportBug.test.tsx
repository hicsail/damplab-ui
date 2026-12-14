import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('../components/ReportBugDialog', () => ({ default: () => <i data-testid="report-dialog" /> }));
import { ReportBugProvider, useReportBug } from './ReportBug';

describe('one report dialog (F48, A2)', () => {
  it('mounts a single dialog, and the header button and the page button open that same one', () => {
    const seen: Array<() => void> = [];
    const Header = () => { seen.push(useReportBug().openReport); return null; };
    const Page = () => { seen.push(useReportBug().openReport); return null; };
    const html = renderToStaticMarkup(<ReportBugProvider><Header /><Page /></ReportBugProvider>);
    expect(html.match(/data-testid="report-dialog"/g)).toHaveLength(1);
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]);
  });
});
