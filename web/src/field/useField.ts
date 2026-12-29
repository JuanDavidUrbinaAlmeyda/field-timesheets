import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSignal } from '../signal.ts';
import type { Field, SyncResult } from './field.ts';
import { view } from './view.ts';

const EVERY = 15_000;
/** Taps on the same person come in bursts, so the sync waits for a pause. */
const PAUSE = 900;

export type SyncState = SyncResult | 'syncing';

/** The device's data, always current, and the sync that runs behind it. */
export function useField(field: Field) {
  const signal = useSignal();
  const [status, setStatus] = useState<SyncState>('syncing');
  const data = useLiveQuery(async () => {
    const { db } = field;
    const [sheets, queue, journal, synced] = await Promise.all([db.sheets.toArray(), db.queue.orderBy('seq').toArray(), db.journal.orderBy('seq').reverse().toArray(), db.meta.get('synced')]);
    return { queue, journal, synced: synced?.value ?? null, sheets: sheets.map((s) => view(s, queue)).sort((a, b) => b.day.localeCompare(a.day)) };
  }, [field]);

  const sync = useCallback(async () => {
    setStatus((s) => (s === 'signed_out' ? s : 'syncing'));
    setStatus(await field.sync());
  }, [field]);

  // On opening, when the signal changes, when the tab comes back, and every few seconds for news from the office.
  useEffect(() => {
    const quiet = () => void field.sync().then(setStatus);
    const visible = () => document.visibilityState === 'visible' && quiet();
    void sync();
    const timer = setInterval(visible, EVERY);
    addEventListener('online', quiet);
    addEventListener('offline', quiet);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(timer);
      removeEventListener('online', quiet);
      removeEventListener('offline', quiet);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [field, sync, signal]);

  const fresh = useMemo(() => data?.queue.filter((q) => q.state === 'waiting' && !q.tried).map((q) => q.id).join() ?? '', [data]);
  useEffect(() => {
    if (!fresh || !signal) return;
    const timer = setTimeout(() => void sync(), PAUSE);
    return () => clearTimeout(timer);
  }, [fresh, signal, sync]);

  return { data, status, sync };
}
export type FieldData = NonNullable<ReturnType<typeof useField>['data']>;
