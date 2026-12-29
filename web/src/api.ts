import type { Change, DecisionBody, OfficeBody, SignedOut, State, SyncAnswer } from '@demo/shared';
import { signal } from './signal.ts';

/** `code` is turned into words by the screen, in the person's language. */
export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function request<T>(method: string, path: string, body?: object, always = false): Promise<T> {
  // The demo's switch: with the signal off, the app's requests never leave the device.
  if (!always && !signal.on) throw new ApiError('offline');
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { method, signal: AbortSignal.timeout(20_000), ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  } catch {
    throw new ApiError('offline');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new ApiError(data?.code ?? 'server');
  return data as T;
}

export const api = {
  state: () => request<State | SignedOut>('GET', '/state'),
  signIn: (email: string, password: string) => request<State>('POST', '/sign-in', { email, password }),
  signOut: () => request<SignedOut>('POST', '/sign-out'),
  sync: (changes: Change[]) => request<SyncAnswer>('POST', '/sync', { changes }),
  decide: (sheetId: string, body: DecisionBody) => request<State>('POST', `/sheets/${sheetId}/decision`, body),
  /** These two belong to the demo bar, which isn't in the field: the switch doesn't affect them. */
  office: (body: OfficeBody) => request<State>('POST', '/demo/office', body, true),
  reset: () => request<State>('POST', '/reset', {}, true),
};
