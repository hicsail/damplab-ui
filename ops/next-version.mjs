/**
 * The next release tag (R11). Reads existing tags on stdin, one per line, and the bump
 * (patch | minor | major) as the first argument. With no vX.Y.Z tag yet, the first release is v0.10.0.
 *   git tag --list 'v*' | node ops/next-version.mjs minor
 */
export const FIRST_VERSION = 'v0.10.0';

export function nextVersion(tags, bump = 'patch') {
  if (!['patch', 'minor', 'major'].includes(bump)) throw new Error(`Unknown bump "${bump}": use patch, minor or major.`);
  const versions = tags
    .map((t) => /^v(\d+)\.(\d+)\.(\d+)$/.exec(String(t).trim()))
    .filter(Boolean)
    .map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
  if (!versions.length) return FIRST_VERSION;
  versions.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const [major, minor, patch] = versions[versions.length - 1];
  if (bump === 'major') return `v${major + 1}.0.0`;
  if (bump === 'minor') return `v${major}.${minor + 1}.0`;
  return `v${major}.${minor}.${patch + 1}`;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => (input += chunk));
  process.stdin.on('end', () => {
    process.stdout.write(`${nextVersion(input.split('\n').filter(Boolean), process.argv[2] ?? 'patch')}\n`);
  });
}
