'use client';

import { useCallback, useRef, useState } from 'react';
import {
  createErrorState,
  createIdleState,
  createLoadingState,
  createSuccessState,
  type AsyncState,
} from '@/types/async-state';

export function useAsyncState<T>(initialData: T | null = null) {
  const [state, setState] = useState<AsyncState<T>>(() => createIdleState(initialData));
  const inFlightRef = useRef(false);

  const run = useCallback(
    async (operation: () => Promise<T>, options?: { preserveDataOnLoad?: boolean }) => {
      if (inFlightRef.current) {
        return null;
      }
      inFlightRef.current = true;
      setState((prev) => createLoadingState(options?.preserveDataOnLoad ? prev.data : null));

      try {
        const result = await operation();
        setState(createSuccessState(result));
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
        setState((prev) => createErrorState(message, prev.data));
        return null;
      } finally {
        inFlightRef.current = false;
      }
    },
    [],
  );

  const reset = useCallback(() => {
    inFlightRef.current = false;
    setState(createIdleState(initialData));
  }, [initialData]);

  return {
    ...state,
    isLoading: state.status === 'loading',
    isError: state.status === 'error',
    isSuccess: state.status === 'success',
    run,
    reset,
  };
}
