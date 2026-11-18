import { describe, expect, it, vi } from 'vitest';
import { BugType, BugSeverity, type ReportBugInput } from '../gql/graphql';
import { BugFilesError, submitBugReport } from './submitBugReport';

const input = { type: BugType.Bug, name: 'n', importance: BugSeverity.Minor, areas: ['Jobs'], subAreas: [], details: { summary: 's' }, canvasVersion: 'dev', userAgent: 'UA' } as ReportBugInput;
const file = new File(['x'], 'a.png');
const up = [{ filename: 'a.png', uploadUrl: 'u', key: 'k', contentType: 'image/png', size: 1 }];

describe('submitBugReport', () => {
  it('does not save the report twice when the upload fails and the user retries', async () => {
    const reportBug = vi.fn().mockResolvedValue('bug1');
    const upload = vi.fn().mockRejectedValueOnce(new Error('S3 down')).mockResolvedValue(undefined);
    const c = { reportBug, createUploadUrls: vi.fn().mockResolvedValue(up), upload, addAttachments: vi.fn().mockResolvedValue(undefined) };

    const err = await submitBugReport({ input, files: [file] }, c).catch((e) => e);
    expect(err).toBeInstanceOf(BugFilesError);
    expect(err.bugId).toBe('bug1');

    await expect(submitBugReport({ input, files: [file], savedBugId: err.bugId }, c)).resolves.toBe('bug1');
    expect(reportBug).toHaveBeenCalledTimes(1);
    expect(c.addAttachments).toHaveBeenCalledWith('bug1', [{ filename: 'a.png', key: 'k', contentType: 'image/png', size: 1 }]);
  });
  it('a failed save is a plain error with no bug id', async () => {
    const c = { reportBug: vi.fn().mockResolvedValue(undefined), createUploadUrls: vi.fn(), upload: vi.fn(), addAttachments: vi.fn() };
    await expect(submitBugReport({ input, files: [] }, c)).rejects.toThrow('The report was not saved.');
  });
});
