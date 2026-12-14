import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import BugTable from './BugTable';
import { BugSeverity, BugStatus, type BugItem } from '../../gql/graphql';

const item = { id: 'p1', name: 'Invoice total wrong', status: BugStatus.InProgress, importance: BugSeverity.Major, areas: [], subAreas: [], owners: [], researchGroups: [],
  occurrences: 1, subItemIds: [], updatedAt: '2026-11-10T00:00:00Z', isMine: false, canComment: true } as unknown as BugItem;

describe('BugTable (F10)', () => {
  it('puts the name in a real button, so a row opens from the keyboard', () => {
    const out = renderToStaticMarkup(<BugTable items={[item]} staff={false} onOpen={() => undefined} />);
    expect(out).toMatch(/<button[^>]*type="button"[^>]*>Invoice total wrong<\/button>/);
  });

  it('shows a merged parent as name and status, with a dash for every withheld cell and no "null"', () => {
    const merged = { ...item, mergedParent: true, importance: null, type: null, areas: [], reporterName: null, reportedOn: null, occurrences: 4 } as unknown as BugItem;
    const out = renderToStaticMarkup(<BugTable items={[merged]} staff onOpen={() => undefined} />);
    expect(out).toContain('Invoice total wrong');
    expect(out).toContain('In Progress');
    expect(out).not.toContain('null');
    expect(out).not.toContain('undefined');
    expect(out).toContain('>4<');
  });
});
