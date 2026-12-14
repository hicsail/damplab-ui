import { describe, expect, it } from 'vitest';
import { FIRST_VERSION, nextVersion } from './next-version.mjs';

describe('nextVersion (R11)', () => {
  it('starts at v0.10.0 when no v* tag exists, whatever the bump', () => {
    expect(FIRST_VERSION).toBe('v0.10.0');
    expect(nextVersion([], 'patch')).toBe('v0.10.0');
    expect(nextVersion(['not-a-version', 'release-1'], 'minor')).toBe('v0.10.0');
  });
  it('bumps the highest existing tag', () => {
    expect(nextVersion(['v0.10.0'], 'patch')).toBe('v0.10.1');
    expect(nextVersion(['v0.10.0'], 'minor')).toBe('v0.11.0');
    expect(nextVersion(['v0.10.0'], 'major')).toBe('v1.0.0');
    expect(nextVersion(['v0.9.9', 'v0.10.2', 'v0.10.10', 'v0.2.0'])).toBe('v0.10.11');
  });
  it('refuses an unknown bump', () => {
    expect(() => nextVersion(['v0.10.0'], 'huge')).toThrow('Unknown bump "huge": use patch, minor or major.');
  });
});
