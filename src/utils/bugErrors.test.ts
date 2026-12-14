import { describe, expect, it } from 'vitest';
import { ApolloError } from '@apollo/client/index.js';
import { GraphQLError } from 'graphql';
import { bugActionError } from './bugErrors';

const forbidden = new ApolloError({ graphQLErrors: [new GraphQLError('Missing permission: bug:comment')] });
const outage = new ApolloError({ graphQLErrors: [new GraphQLError('Notion is unavailable')] });

describe('bugActionError (F15)', () => {
  it('says permission was refused and never offers a retry on a 403', () => {
    const msg = bugActionError(forbidden, 'post the comment');
    expect(msg).toContain('You do not have permission to post the comment');
    expect(msg).toContain('Missing permission: bug:comment');
    expect(msg).not.toMatch(/try again/i);
  });
  it('shows the server message, not Apollo wrapper text, for other failures', () => {
    expect(bugActionError(outage, 'post the comment')).toBe('Notion is unavailable');
  });
  it('falls back to the action wording for an unknown error', () => {
    expect(bugActionError('boom', 'submit')).toBe('Could not submit. Please try again.');
    expect(bugActionError('boom', 'retry', '')).toBe('Could not retry.');
  });
});
