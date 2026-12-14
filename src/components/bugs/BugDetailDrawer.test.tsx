import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BugDetailView, CommentComposer, CommentField } from './BugDetailDrawer';
import { BugSeverity, BugStatus, BugType, CanvasEnv, type BugItemDetail } from '../../gql/graphql';

const detail = (over: Partial<BugItemDetail['item']> = {}): BugItemDetail => ({
  item: { id: 'p1', name: 'Invoice total wrong', status: BugStatus.InProgress, importance: BugSeverity.Major, areas: [], subAreas: [], owners: [{ id: 'u', name: 'Dana' }],
    researchGroups: [], occurrences: 2, subItemIds: [], updatedAt: '2026-11-10T00:00:00Z', isMine: true, mergedParent: false, canComment: true, canvasEnv: CanvasEnv.Staging,
    notionUrl: 'https://notion.so/p1', clickupUrl: 'https://app.clickup.com/t/1', ...over },
  bodyMarkdown: '## Brief summary\n\nTotal is off', details: { summary: 'Total is off' },
  files: [{ name: 'shot.png', url: 'https://s3/shot.png' }],
  comments: [{ id: 'c1', author: 'Dana', text: 'Looking into it', createdAt: '2026-11-10T00:00:00Z', files: [] }]
});
const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe('BugDetailView (R8)', () => {
  it('shows the columns, body, files and comments, and the comment box when allowed', () => {
    const out = html(<BugDetailView detail={detail()} staff={false} commentBox={<div>COMMENT-BOX</div>} />);
    for (const s of ['Invoice total wrong', 'In Progress', 'Major', 'Dana', 'Total is off', 'shot.png', 'Looking into it', 'COMMENT-BOX']) expect(out).toContain(s);
    expect(out).not.toContain('Open in Notion');
    expect(out).not.toContain('ClickUp');
  });

  it('shows Workaround Yes/No for a Bug that has it recorded, nothing for a Feature or an unknown value (A9)', () => {
    expect(html(<BugDetailView detail={detail({ type: BugType.Bug, hasWorkaround: true })} staff={false} commentBox={null} />)).toMatch(/>Workaround<\/span><div[^>]*>Yes</);
    expect(html(<BugDetailView detail={detail({ type: BugType.Bug, hasWorkaround: false })} staff={false} commentBox={null} />)).toMatch(/>Workaround<\/span><div[^>]*>No</);
    expect(html(<BugDetailView detail={detail({ type: BugType.Bug, hasWorkaround: null })} staff={false} commentBox={null} />)).not.toContain('>Workaround<');
    expect(html(<BugDetailView detail={detail({ type: BugType.Feature, hasWorkaround: null })} staff={false} commentBox={null} />)).not.toContain('>Workaround<');
    expect(html(<BugDetailView detail={detail({ type: BugType.Feature, hasWorkaround: true })} staff={false} commentBox={null} />)).not.toContain('>Workaround<');
  });

  it('shows an Other row with an Other chip, its body as it is and no Workaround (A13)', () => {
    const out = html(<BugDetailView detail={detail({ type: BugType.Other, hasWorkaround: null })} staff={false} commentBox={null} />);
    expect(out).toContain('>Other<');
    expect(out).toContain('Total is off');
    expect(out).not.toContain('Workaround');
    expect(html(<BugDetailView detail={detail({ type: BugType.Other, hasWorkaround: true })} staff={false} commentBox={null} />)).not.toContain('>Workaround<');
  });

  it('shows no Workaround on an A7 summary row (A9)', () => {
    expect(html(<BugDetailView detail={detail({ type: BugType.Bug, hasWorkaround: true, mergedParent: true })} staff={false} commentBox={null} />)).not.toContain('Workaround');
  });

  it('joins every area, then the sub-areas, in the Area field', () => {
    const out = html(<BugDetailView detail={detail({ areas: ['Jobs', 'SOW'], subAreas: ['PDF'] })} staff={false} commentBox={null} />);
    expect(out).toContain('Jobs · SOW · PDF');
  });

  it('gives staff Open in Notion and the deprecated ClickUp link', () => {
    const out = html(<BugDetailView detail={detail()} staff commentBox={null} />);
    expect(out).toContain('href="https://notion.so/p1"');
    expect(out).toContain('Open in Notion');
    expect(out).toContain('href="https://app.clickup.com/t/1"');
  });

  it('replaces the comment box with the reason when commenting is blocked (R6)', () => {
    const out = html(<BugDetailView detail={detail({ canComment: false, commentBlockedReason: 'Comment on this from Prod' })} staff commentBox={<div>COMMENT-BOX</div>} />);
    expect(out).toContain('Comment on this from Prod');
    expect(out).not.toContain('COMMENT-BOX');
  });
});

describe('BugDetailView, merged parent (A7)', () => {
  const merged = () => html(<BugDetailView detail={{ ...detail({ mergedParent: true, isMine: false, canComment: false, occurrences: 3, owners: [], areas: ['Jobs'], canvasUrl: 'https://c/x' }), bodyMarkdown: '', details: {}, files: [], comments: [] }} staff={false} commentBox={<div>COMMENT-BOX</div>} />);
  it('shows only name, status, occurrences and the note', () => {
    const out = merged().replace(/<style[^>]*>[\s\S]*?<\/style>/g, '');
    for (const s of ['Invoice total wrong', 'In Progress', 'Occurrences', '3', 'Your report was merged into this one. Follow your own report for updates and comments.']) expect(out).toContain(s);
    for (const s of ['No details', 'Files', 'Comments', 'COMMENT-BOX', 'Add a comment', 'Area', 'Owner', 'Reported on', 'Canvas', 'Page', 'Major', 'Yours', 'Reporter']) expect(out).not.toContain(s);
  });
  it('is unchanged when mergedParent is false', () => {
    const out = html(<BugDetailView detail={detail()} staff={false} commentBox={<div>COMMENT-BOX</div>} />);
    expect(out).toContain('COMMENT-BOX');
    expect(out).toContain('Total is off');
    expect(out).not.toContain('was merged into this one');
  });
});

describe('CommentField (F13)', () => {
  it('associates the "Add a comment" label with the textarea', () => {
    const out = html(<CommentField value="" onChange={() => undefined} />);
    const forId = /<label[^>]*for="([^"]+)"[^>]*>Add a comment/.exec(out)?.[1];
    expect(forId).toBeTruthy();
    expect(out).toMatch(new RegExp(`<textarea[^>]*id="${forId}"`));
  });
});

describe('CommentComposer while posting (F49)', () => {
  const props = { body: 'hi', files: [new File(['x'], 'a.png', { type: 'image/png' })], posting: false, problems: [] as string[], error: null, onBody: () => undefined, onPick: () => undefined, onRemove: () => undefined, onPaste: () => undefined, onPost: () => undefined };
  it('takes pastes, removals and typing when idle', () => {
    const out = html(<CommentComposer {...props} />);
    expect(out).not.toMatch(/<textarea[^>]*disabled/);
    expect(out).toMatch(/class="[^"]*MuiChip-deleteIcon/);
    expect((CommentComposer(props) as React.ReactElement<any>).props.onPaste).toBeTypeOf('function');
  });
  it('locks the text, the paste and the file removal while the comment posts', () => {
    const out = html(<CommentComposer {...props} posting />);
    expect(out).toMatch(/<textarea[^>]*disabled/);
    expect(out).not.toMatch(/class="[^"]*MuiChip-deleteIcon/);
    expect((CommentComposer({ ...props, posting: true }) as React.ReactElement<any>).props.onPaste).toBeUndefined();
  });
});
