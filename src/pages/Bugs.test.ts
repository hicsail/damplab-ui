import { describe, expect, it } from 'vitest';
import { ApolloError } from '@apollo/client/index.js';
import { refreshTracker } from './Bugs';

describe('refreshTracker: what the Refresh button runs (F60)', () => {
  it('handles a failed refetch: no unhandled rejection', async () => {
    const failed = new ApolloError({ networkError: new Error('offline') });
    // A plain function, not vi.fn: a spy attaches its own .then to a returned promise, which would hide the rejection (F61).
    let refetches = 0;
    const refetch = () => { refetches += 1; return Promise.reject(failed); };
    const unhandled: unknown[] = [];
    const listen = (reason: unknown) => { unhandled.push(reason); };
    process.on('unhandledRejection', listen);
    try {
      await expect(refreshTracker(refetch)).resolves.toBeUndefined();
      // Node reports an unhandled rejection once the microtasks drain; a macrotask later, it would have been seen.
      await new Promise((r) => setTimeout(r, 0));
    } finally {
      process.off('unhandledRejection', listen);
    }
    expect(refetches).toBe(1);
    expect(unhandled).not.toContain(failed);
  });
});
