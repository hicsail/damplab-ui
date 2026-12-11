import { describe, expect, it } from 'vitest';
import source from './ParameterSetEditor.tsx?raw';

describe('ParameterSetEditor', () => {
  it('tells the payload whether the other sets have loaded (pin 4)', () => {
    expect(source).toContain('setsLoaded: setsData !== undefined');
  });
});
