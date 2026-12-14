export const RELOAD_FAILED_MESSAGE = 'Saved, but the page could not reload. Reload to see the latest.';

export interface ParameterSetSaveOutcome {
  /** The mutation returned: the set is stored, whatever happens to the refetch. */
  saved: boolean;
  error: string | null;
  /** The parameters the server stored, handed to the editor so it locks their ids. */
  savedParameters: unknown;
}

/** Saves, then refetches. Only the mutation decides "saved"; a failed refetch after it is a reload message, not a save failure. */
export async function saveParameterSet(mutate: () => Promise<{ data?: any }>, refetch: () => Promise<unknown>, formatError: (e: unknown) => string): Promise<ParameterSetSaveOutcome> {
  let savedParameters: unknown;
  try {
    const result = await mutate();
    savedParameters = result.data?.updateParameterSet?.parameters;
  } catch (e) {
    return { saved: false, error: formatError(e), savedParameters: undefined };
  }
  try {
    await refetch();
  } catch {
    return { saved: true, error: RELOAD_FAILED_MESSAGE, savedParameters };
  }
  return { saved: true, error: null, savedParameters };
}
