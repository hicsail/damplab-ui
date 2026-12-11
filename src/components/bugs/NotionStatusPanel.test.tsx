import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApolloError } from '@apollo/client/index.js';
import { GraphQLError } from 'graphql';
import { NotionStatusView, retryThenRefresh } from './NotionStatusPanel';

const decode = (s: string) => s.replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (el: React.ReactElement) => decode(renderToStaticMarkup(el).replace(/<style[^>]*>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
const noop = () => undefined;
const base = { status: { configured: true, error: null } as never, probe: null, pending: [], retrying: false, error: null, probing: false, onRunProbe: noop, onRetry: noop };

describe('NotionStatusView', () => {
  it('says the tracker is not connected (R13)', () => {
    const out = text(<NotionStatusView {...base} status={{ configured: false } as never} />);
    expect(out).toContain("isn't connected to Notion yet");
    expect(out).toContain('still saved in Canvas');
    expect(out).not.toContain('Run write test');
  });
  it('labels write abilities "not tested" until the test runs (D4)', () => {
    const out = text(<NotionStatusView {...base} />);
    expect(out).toContain('Run write test');
    expect(out).toContain('Create a row: not tested');
    expect(out).toContain('Comment: not tested');
    expect(out).not.toContain('failed');
  });
  it('shows ok / failed once the test has run', () => {
    const out = text(<NotionStatusView {...base} probe={{ canInsert: true, canComment: false, error: 'no comment capability' } as never} />);
    expect(out).toContain('Create a row: ok');
    expect(out).toContain('Comment: failed');
    expect(out).toContain('no comment capability');
  });
  it('lists reports not yet in Notion with a Retry each (R3)', () => {
    const out = text(<NotionStatusView {...base} pending={[{ id: 'r1', name: 'Broken invoice', reporterName: 'Pat', createdAt: '2026-11-01T00:00:00Z' } as never]} />);
    expect(out).toContain('Not fully in Notion (1)');
    expect(out).toContain('Broken invoice');
    expect(out).toContain('Retry');
  });
  it('lists a report whose files were not copied, with a Retry (F46)', () => {
    const out = text(<NotionStatusView {...base} pending={[{ id: 'r2', name: 'Shot lost', reporterName: 'Pat', createdAt: '2026-11-01T00:00:00Z', notionPageId: 'p2', notionFilesPending: ['k1', 'k2'] } as never]} />);
    expect(out).toContain('Shot lost');
    expect(out).toContain('2 files not copied to Notion: k1, k2');
    expect(out).toContain('Retry');
  });
  it('says "1 file" for one file, and nothing about files when none are pending (F46)', () => {
    expect(text(<NotionStatusView {...base} pending={[{ id: 'r2', name: 'A', createdAt: '2026-11-01T00:00:00Z', notionFilesPending: ['k1'] } as never]} />)).toContain('1 file not copied to Notion');
    expect(text(<NotionStatusView {...base} pending={[{ id: 'r1', name: 'B', createdAt: '2026-11-01T00:00:00Z', notionFilesPending: [] } as never]} />)).not.toContain('not copied');
  });
  it('names each file not copied, matched from the attachments, falling back to the key file name (F53)', () => {
    const out = text(<NotionStatusView {...base} pending={[{ id: 'r2', name: 'Shot lost', createdAt: '2026-11-01T00:00:00Z', notionFilesPending: ['bugs/r2/attachments/u1-shot.png', 'bugs/r2/attachments/u2-log.txt'], attachments: [{ key: 'bugs/r2/attachments/u1-shot.png', filename: 'Screen shot.png' }] } as never]} />);
    expect(out).toContain('2 files not copied to Notion: Screen shot.png, u2-log.txt');
  });
  it('shows the reason a Retry failed beside the list (F53)', () => {
    const out = text(<NotionStatusView {...base} error="1 file still could not be copied to Notion: a.png." pending={[{ id: 'r2', name: 'A', createdAt: '2026-11-01T00:00:00Z', notionFilesPending: ['k1'] } as never]} />);
    expect(out).toContain('1 file still could not be copied to Notion: a.png.');
  });
  it('shows a refusal even when the refetched list is empty, once (F55)', () => {
    const msg = 'This report is already in Notion.';
    const out = text(<NotionStatusView {...base} pending={[]} error={msg} />);
    expect(out.split(msg).length - 1).toBe(1);
    const listed = text(<NotionStatusView {...base} error={msg} pending={[{ id: 'r2', name: 'A', createdAt: '2026-11-01T00:00:00Z', notionFilesPending: ['k1'] } as never]} />);
    expect(listed.split(msg).length - 1).toBe(1);
  });
  it('lists each status mismatch and missing column once, as the backend sends them (A10, F36, F38)', () => {
    const mismatch = ['Notion has a Status "On hold" Canvas does not know', 'Canvas has "Completed" but Notion does not'];
    const status = { configured: true, error: null, missingProperties: ['Workaround', 'Files'], statusMismatches: mismatch } as never;
    const out = text(<NotionStatusView {...base} status={status} />);
    expect(out).toContain('Status mismatch (2)');
    expect(out).toContain('Missing columns (2)');
    for (const line of [...mismatch, 'Workaround', 'Files']) expect(out.split(line).length - 1).toBe(1);
  });
  it('still shows an unrelated error beside the lists', () => {
    const out = text(<NotionStatusView {...base} status={{ configured: true, error: 'Unauthorized', missingProperties: [], statusMismatches: [] } as never} />);
    expect(out).toContain('Notion: Unauthorized');
  });
  it('shows nothing extra when there are no mismatches (A10)', () => {
    const out = text(<NotionStatusView {...base} status={{ configured: true, error: null, missingProperties: [], statusMismatches: [] } as never} />);
    expect(out).not.toContain('Status mismatch');
    expect(out).not.toContain('Missing columns');
  });
  it('warns once per failed query so staff know the panel is incomplete (F9)', () => {
    const out = text(<NotionStatusView {...base} status={null} statusError="status down" pendingError="pending down" />);
    expect(out).toContain('Could not check the Notion connection: status down');
    expect(out).toContain('may be incomplete: pending down');
    const only = text(<NotionStatusView {...base} pendingError="pending down" />);
    expect(only).not.toContain('Could not check the Notion connection');
  });
});

describe('retryThenRefresh: what the panel runs for one Retry (F55)', () => {
  const a = { key: 'bugs/r2/attachments/u1-a.png', filename: 'a.png' };
  const b = { key: 'bugs/r2/attachments/u2-b.png', filename: 'b.png' };
  const refusalText = '1 file still could not be copied to Notion: b.png.';
  const refusal = new ApolloError({ graphQLErrors: [new GraphQLError(refusalText, { extensions: { code: 'SERVICE_UNAVAILABLE' } })] });
  /** A stand-in server holding one linked report with a.png and b.png pending, and the panel's state around it. */
  const world = () => {
    const w = {
      stored: [a.key, b.key],
      list: [] as never[],
      error: null as string | null,
      onRetried: vi.fn(),
      report: () => ({ id: 'r2', name: 'Shot lost', reporterName: 'Pat', createdAt: '2026-11-01T00:00:00Z', notionPageId: 'p2', notionFilesPending: [...w.stored], attachments: [a, b] }) as never,
      refetch: async () => { w.list = w.stored.length ? [w.report()] : []; },
      setError: (m: string | null) => { w.error = m; },
      render: () => text(<NotionStatusView {...base} pending={w.list} error={w.error} />)
    };
    w.list = [w.report()];
    return w;
  };

  it('refetches after a refused Retry: the file it copied leaves the line, and the refusal stays', async () => {
    const w = world();
    expect(w.render()).toContain('2 files not copied to Notion: a.png, b.png');
    // a.png copies on this Retry, b.png is refused again: the server pulls a.png, then refuses
    const retry = async () => { w.stored = [b.key]; throw refusal; };
    await expect(retryThenRefresh({ retry, refetch: w.refetch, onRetried: w.onRetried, setError: w.setError })).resolves.toBeUndefined();
    const out = w.render();
    expect(out).toContain('1 file not copied to Notion: b.png');
    expect(out).toContain(refusalText);
    expect(out).not.toContain('a.png');
    expect(w.onRetried).toHaveBeenCalledTimes(1);
  });
  it('keeps the refusal when the refetch itself fails, and still tells the page', async () => {
    const w = world();
    const refetch = async () => { throw new ApolloError({ networkError: new Error('offline') }); };
    await expect(retryThenRefresh({ retry: async () => { throw refusal; }, refetch, onRetried: w.onRetried, setError: w.setError })).resolves.toBeUndefined();
    expect(w.error).toBe(refusalText);
    expect(w.onRetried).toHaveBeenCalledTimes(1);
  });
  /** Runs one Retry whose page refetch (onRetried) rejects, and collects any rejection nobody handled (F58). */
  const withRejectingPageRefetch = async (retry: (w: ReturnType<typeof world>) => Promise<unknown>) => {
    const w = world();
    const pageRefetchFailed = new ApolloError({ networkError: new Error('offline') });
    // A plain function, not vi.fn: a spy attaches its own .then to a returned promise, which would hide the rejection.
    let pageRefetches = 0;
    const onRetried = () => { pageRefetches += 1; return Promise.reject(pageRefetchFailed); };
    const unhandled: unknown[] = [];
    const listen = (reason: unknown) => { unhandled.push(reason); };
    process.on('unhandledRejection', listen);
    try {
      await expect(retryThenRefresh({ retry: () => retry(w), refetch: w.refetch, onRetried, setError: w.setError })).resolves.toBeUndefined();
      // Node reports an unhandled rejection once the microtasks drain; a macrotask later, it would have been seen.
      await new Promise((r) => setTimeout(r, 0));
    } finally {
      process.off('unhandledRejection', listen);
    }
    return { w, pageRefetches, unhandled, pageRefetchFailed };
  };
  it('handles a page refetch that fails after a refused Retry: no unhandled rejection, and the refusal stays (F58)', async () => {
    const { w, pageRefetches, unhandled, pageRefetchFailed } = await withRejectingPageRefetch(async () => { throw refusal; });
    expect(pageRefetches).toBe(1);
    expect(unhandled).not.toContain(pageRefetchFailed);
    expect(w.error).toBe(refusalText);
  });
  it('handles a page refetch that fails after a Retry that worked: no unhandled rejection, and no panel error (F58)', async () => {
    const { w, pageRefetches, unhandled, pageRefetchFailed } = await withRejectingPageRefetch(async (w) => { w.stored = []; });
    expect(pageRefetches).toBe(1);
    expect(unhandled).not.toContain(pageRefetchFailed);
    expect(w.error).toBeNull();
    expect(w.render()).not.toContain('Not fully in Notion');
  });
  it('refetches after a Retry that worked: the report leaves the list and an earlier refusal is cleared', async () => {
    const w = world();
    w.error = refusalText;
    await retryThenRefresh({ retry: async () => { w.stored = []; }, refetch: w.refetch, onRetried: w.onRetried, setError: w.setError });
    const out = w.render();
    expect(out).not.toContain('Not fully in Notion');
    expect(out).not.toContain(refusalText);
    expect(w.onRetried).toHaveBeenCalledTimes(1);
  });
});
