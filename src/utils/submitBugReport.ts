import type { ReportBugInput } from '../gql/graphql';

export interface BugSubmitCallers {
  reportBug: (input: ReportBugInput) => Promise<string | undefined>;
  createUploadUrls: (bugId: string, files: File[]) => Promise<{ filename: string; uploadUrl: string; key: string; contentType: string; size: number }[]>;
  upload: (files: File[], uploads: { uploadUrl: string; contentType: string }[]) => Promise<void>;
  addAttachments: (bugId: string, attachments: { filename: string; key: string; contentType: string; size: number }[]) => Promise<void>;
}

/** Thrown when the report itself is saved but attaching the files failed; carries the id so a retry only redoes the files. */
export class BugFilesError extends Error {
  constructor(public bugId: string, cause: unknown) {
    super(cause instanceof Error ? cause.message : 'Could not attach the files.');
  }
}

/**
 * R3: submit the report, then upload. `savedBugId` is the id from an earlier attempt whose report was saved
 * but whose files were not: reportBug (a Mongo write plus a shared Notion row) is then NOT called again.
 */
export async function submitBugReport(
  args: { input: ReportBugInput; files: File[]; savedBugId?: string | null },
  c: BugSubmitCallers
): Promise<string> {
  let bugId = args.savedBugId ?? undefined;
  if (!bugId) {
    bugId = await c.reportBug(args.input);
    if (!bugId) throw new Error('The report was not saved.');
  }
  if (args.files.length) {
    try {
      const uploads = await c.createUploadUrls(bugId, args.files);
      await c.upload(args.files, uploads);
      await c.addAttachments(bugId, uploads.map((u) => ({ filename: u.filename, key: u.key, contentType: u.contentType, size: u.size })));
    } catch (err) {
      throw new BugFilesError(bugId, err);
    }
  }
  return bugId;
}
