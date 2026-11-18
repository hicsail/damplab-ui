const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' };
const pad = (n: number) => String(n).padStart(2, '0');

const isTextTarget = (t: EventTarget | null | undefined): boolean => {
  const el = t as { tagName?: string; isContentEditable?: boolean } | null | undefined;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true);
};

/**
 * Image files on the clipboard, renamed screenshot-YYYY-MM-DD-HHmmss[-n].<ext>; `-n` is the next free suffix given the names already
 * attached. Empty when the clipboard carries no image, or when it carries text and the paste is into a text field (Word and Excel put a
 * PNG beside the text; the text must win). A pure screenshot still attaches.
 */
export function filesFromClipboard(data: DataTransfer | null | undefined, now: Date = new Date(), existingNames: readonly string[] = [], target?: EventTarget | null): File[] {
  if (!data) return [];
  let raw: File[] = Array.from(data.files ?? []);
  if (!raw.length) raw = Array.from(data.items ?? []).filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter((f): f is File => !!f);
  const images = raw.filter((f) => f.type.startsWith('image/'));
  if (!images.length) return [];
  if (isTextTarget(target) && (data.getData?.('text/plain') ?? '') !== '') return [];
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const used = new Set(existingNames);
  return images.map((f) => {
    const ext = EXT[f.type] ?? (f.type.slice('image/'.length).replace(/[^a-z0-9].*$/i, '') || 'png');
    let name = `screenshot-${stamp}.${ext}`;
    for (let n = 1; used.has(name); n++) name = `screenshot-${stamp}-${n}.${ext}`;
    used.add(name);
    return new File([f], name, { type: f.type });
  });
}
