import { describe, expect, it } from 'vitest';
import { appVersionLabel } from './appVersion';

describe('appVersionLabel (R11)', () => {
  it('shows the build arg as given', () => {
    expect(appVersionLabel('v0.10.0')).toBe('v0.10.0');
    expect(appVersionLabel(' staging-abc1234 ')).toBe('staging-abc1234');
  });
  it('is dev when the build had none', () => {
    expect(appVersionLabel(undefined)).toBe('dev');
    expect(appVersionLabel('')).toBe('dev');
  });
});
