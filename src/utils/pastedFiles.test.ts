import { describe, expect, it } from 'vitest';
import { filesFromClipboard } from './pastedFiles';

const file = (name: string, type: string) => new File(['x'], name, { type });
const dt = (files: File[]) => ({ files, items: files.map((f) => ({ kind: 'file', type: f.type, getAsFile: () => f })) }) as unknown as DataTransfer;
const NOW = new Date(2026, 10, 18, 9, 5, 7);

describe('filesFromClipboard', () => {
  it('names a pasted image screenshot-<date>-<time>.png', () => {
    const out = filesFromClipboard(dt([file('image.png', 'image/png')]), NOW);
    expect(out.map((f) => f.name)).toEqual(['screenshot-2026-11-18-090507.png']);
    expect(out[0].type).toBe('image/png');
  });
  it('suffixes -1, -2 on collisions within one paste and takes the extension from the MIME type', () => {
    const out = filesFromClipboard(dt([file('a', 'image/png'), file('b', 'image/png'), file('c', 'image/jpeg')]), NOW);
    expect(out.map((f) => f.name)).toEqual(['screenshot-2026-11-18-090507.png', 'screenshot-2026-11-18-090507-1.png', 'screenshot-2026-11-18-090507-2.jpg']);
  });
  it('ignores non-image files and text-only clipboards (so text paste is left alone)', () => {
    expect(filesFromClipboard(dt([file('x.pdf', 'application/pdf')]), NOW)).toEqual([]);
    expect(filesFromClipboard(dt([]), NOW)).toEqual([]);
    expect(filesFromClipboard(null, NOW)).toEqual([]);
  });
});
