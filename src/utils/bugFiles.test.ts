import { describe, expect, it } from 'vitest';
import { effectiveMaxBytes, fileProblem, formatBytes, MAX_REPORT_FILES, validateFiles } from './bugFiles';

const MB = 1024 * 1024;
describe('bug file rules (mirror of the backend)', () => {
  it('caps at min(20 MB, the workspace limit)', () => {
    expect(effectiveMaxBytes(5 * MB)).toBe(5 * MB);
    expect(effectiveMaxBytes(undefined)).toBe(20 * MB);
  });
  it('names the problem with each file', () => {
    expect(fileProblem({ name: 'setup.msi', size: 1 }, MB)).toBe('setup.msi: .msi files are not allowed.');
    expect(fileProblem({ name: 'big.mov', size: 3 * MB }, MB)).toBe('big.mov is larger than 1.0 MB.');
    expect(fileProblem({ name: 'log.txt', size: 1 }, MB)).toBeNull();
    expect(validateFiles(Array.from({ length: 11 }, (_, i) => ({ name: `${i}.png`, size: 1 })), { maxCount: MAX_REPORT_FILES, maxBytes: MB })).toEqual(['At most 10 files.']);
    expect(formatBytes(5 * MB)).toBe('5.0 MB');
  });
  it('strips trailing dots and spaces before reading the extension (x.exe. bypass)', () => {
    expect(fileProblem({ name: 'x.exe.', size: 1 }, MB)).toBe('x.exe.: .exe files are not allowed.');
    expect(fileProblem({ name: 'x.EXE. . ', size: 1 }, MB)).toContain('.exe files are not allowed.');
    expect(fileProblem({ name: 'notes.txt.', size: 1 }, MB)).toBeNull();
  });
});
