import { formatGqlError, isPermissionError } from './gqlError';

/**
 * The message for a failed bug-tracker action. A refusal (403) says so and never suggests
 * trying again; anything else shows the server's own message, with a retry hint only in the fallback.
 */
export function bugActionError(error: unknown, action: string, retryHint = ' Please try again.'): string {
  if (isPermissionError(error)) return `You do not have permission to ${action}. ${formatGqlError(error)}`;
  return formatGqlError(error, `Could not ${action}.${retryHint}`);
}
