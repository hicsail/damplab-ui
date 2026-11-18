const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' };
const pad = (n: number) => String(n).padStart(2, '0');

/** Image files on the clipboard, renamed screenshot-YYYY-MM-DD-HHmmss[-n].<ext>. Empty when the clipboard carries no image (so text paste is left alone). */
export function filesFromClipboard(data: DataTransfer | null | undefined, now: Date = new Date()): File[] {
  if (!data) return [];
  let raw: File[] = Array.from(data.files ?? []);
  if (!raw.length) raw = Array.from(data.items ?? []).filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter((f): f is File => !!f);
  const images = raw.filter((f) => f.type.startsWith('image/'));
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return images.map((f, i) => {
    const ext = EXT[f.type] ?? (f.type.slice('image/'.length).replace(/[^a-z0-9].*$/i, '') || 'png');
    return new File([f], `screenshot-${stamp}${i ? `-${i}` : ''}.${ext}`, { type: f.type });
  });
}
