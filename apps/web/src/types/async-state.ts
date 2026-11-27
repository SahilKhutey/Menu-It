export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error';

export interface AsyncState<T> {
  status: AsyncStatus;
  data: T | null;
  error: string | null;
}

export function createIdleState<T>(initialData: T | null = null): AsyncState<T> {
  return { status: 'idle', data: initialData, error: null };
}

export function createLoadingState<T>(previousData: T | null = null): AsyncState<T> {
  return { status: 'loading', data: previousData, error: null };
}

export function createSuccessState<T>(data: T): AsyncState<T> {
  return { status: 'success', data, error: null };
}

export function createErrorState<T>(error: string, previousData: T | null = null): AsyncState<T> {
  return { status: 'error', data: previousData, error };
}
