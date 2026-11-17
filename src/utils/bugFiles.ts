/** Mirror of damplab-backend/src/notion-bugs/bug-file-rules.ts. The server enforces these again. */
export const BLOCKED_EXTENSIONS: readonly string[] = ['.exe', '.bat', '.cmd', '.sh', '.msi', '.dmg', '.app', '.js', '.jar', '.scr'];
export const NOTION_SINGLE_PART_MAX_BYTES = 20 * 1024 * 1024;
export const MAX_REPORT_FILES = 10;
export const MAX_COMMENT_FILES = 3;

export function effectiveMaxBytes(workspaceLimit?: number | null): number {
  return typeof workspaceLimit === 'number' && workspaceLimit > 0 ? Math.min(NOTION_SINGLE_PART_MAX_BYTES, workspaceLimit) : NOTION_SINGLE_PART_MAX_BYTES;
}

export const formatBytes = (n: number): string => `${(n / (1024 * 1024)).toFixed(1)} MB`;

export function fileProblem(file: { name: string; size: number }, maxBytes: number): string | null {
  // Trailing dots and spaces are ignored by Windows, so "x.exe." is still an .exe; mirror the server.
  const trimmed = file.name.replace(/[. ]+$/, '');
  const dot = trimmed.lastIndexOf('.');
  const ext = dot >= 0 ? trimmed.slice(dot).toLowerCase() : '';
  if (BLOCKED_EXTENSIONS.includes(ext)) return `${file.name}: ${ext} files are not allowed.`;
  if (!(file.size > 0)) return `${file.name} is empty.`;
  if (file.size > maxBytes) return `${file.name} is larger than ${formatBytes(maxBytes)}.`;
  return null;
}

export function validateFiles(files: { name: string; size: number }[], opts: { maxCount: number; maxBytes: number }): string[] {
  if (files.length > opts.maxCount) return [`At most ${opts.maxCount} files.`];
  return files.map((f) => fileProblem(f, opts.maxBytes)).filter((p): p is string => !!p);
}

/** PUT each file to its presigned URL. The server returns uploads in the order the files were sent. */
export async function uploadToPresigned(files: File[], uploads: { uploadUrl: string; contentType: string }[]): Promise<void> {
  for (let i = 0; i < uploads.length; i++) {
    const res = await fetch(uploads[i].uploadUrl, { method: 'PUT', headers: { 'Content-Type': uploads[i].contentType }, body: files[i] });
    if (!res.ok) throw new Error(`Failed to upload ${files[i]?.name ?? 'a file'}.`);
  }
}
