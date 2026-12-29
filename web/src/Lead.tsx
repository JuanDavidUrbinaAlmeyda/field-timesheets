import type { ActivityId, User } from '@demo/shared';
import { ClipboardList, Pencil, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Route, Switch, useLocation } from 'wouter';
import { api, ApiError } from './api.ts';
import type { Field } from './field/field.ts';
import { useField } from './field/useField.ts';
import { isHours } from './field/view.ts';
import { DemoBar } from './parts/DemoBar.tsx';
import { Missing } from './parts/status.tsx';
import { SyncPill } from './parts/SyncPill.tsx';
import { AppShell, Button, Dialog, Notice } from './plano/index.ts';
import { REVISION } from './revision.ts';
import { Outbox } from './screens/Outbox.tsx';
import { Sheet } from './screens/Sheet.tsx';
import { Sheets } from './screens/Sheets.tsx';
import { useSignal } from './signal.ts';
import { useWords } from './words.ts';

interface Props {
  user: User;
  field: Field;
  notice: string | null;
  onSignOut: () => void;
  onSignIn: () => void;
  onElena: () => void;
}

/** The crew lead's app. It only talks to the device; the sync does the rest. */
export function Lead({ user, field, notice, onSignOut, onSignIn, onElena }: Props) {
  const { t, error: say } = useWords();
  const [path, navigate] = useLocation();
  const { data, status, sync } = useField(field);
  const signal = useSignal();
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Whose hours the office has just changed, until the conflict shows up. */
  const [corrected, setCorrected] = useState<string | null>(null);
  const conflicts = data?.sheets.reduce((n, s) => n + s.conflicts.length, 0) ?? 0;
  useEffect(() => {
    if (signal) setCorrected(null);
  }, [signal]);
  if (!data) return null;

  const { queue, sheets } = data;
  const target = queue.filter(isHours).findLast((q) => q.state === 'waiting' && !q.tried);
  const demo = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(say(e instanceof ApiError ? e.code : 'server'));
    } finally {
      setBusy(false);
    }
  };
  const correct = (sheetId: string, personId: string, activityId: ActivityId, typed: number) =>
    demo(async () => {
      await api.office({ sheetId, personId, activityId, typed });
      setCorrected(sheets.find((s) => s.id === sheetId)?.people.find((p) => p.id === personId)?.name ?? null);
    });
  const steps = t.demo.steps;
  const hint = conflicts ? steps.settle : signal ? (sheets[0]?.status === 'sent' ? steps.closed : steps.start) : corrected ? steps.back(corrected) : target ? steps.office : steps.type;

  const pill = <SyncPill status={status} pending={queue.length} conflicts={conflicts} />;
  const nav = [
    { label: t.sheets, href: '/', icon: ClipboardList, active: path === '/' || path.startsWith('/sheets') },
    { label: t.outbox, href: '/outbox', icon: Upload, active: path === '/outbox', count: queue.length },
  ];
  const sheetAt = (id: string, tab: 'hours' | 'history') => {
    const sheet = sheets.find((s) => s.id === id);
    return sheet ? <Sheet sheet={sheet} tab={tab} field={field} pill={pill} onElena={onElena} /> : <Missing />;
  };

  return (
    <>
      <DemoBar
        hint={hint}
        error={error}
        busy={busy}
        onReset={() => void demo(async () => { const state = await api.reset(); await field.clear(); await field.adopt(state); setCorrected(null); navigate('/'); })}
        action={
          !signal && target && !corrected ? (
            <Button size="sm" disabled={busy} onClick={() => void correct(target.sheetId, target.change.personId, target.change.activityId, target.change.minutes)}>
              <Pencil size={14} aria-hidden />
              {t.demo.office}
            </Button>
          ) : null
        }
      />
      <AppShell theme="timesheets" revision={REVISION} nav={nav} user={{ name: user.name, job: t.jobs[user.role] }} onNavigate={navigate} onSignOut={() => (queue.length ? setLeaving(true) : onSignOut())}>
        {(status === 'signed_out' || notice) && (
          <Notice tone="mark" className="rounded-none sm:px-8" action={status === 'signed_out' ? <Button size="sm" onClick={onSignIn}>{t.signInAgain}</Button> : undefined}>
            {status === 'signed_out' ? t.ended : notice}
          </Notice>
        )}
        <Switch>
          <Route path="/">
            <Sheets sheets={sheets} pill={pill} />
          </Route>
          <Route path="/outbox">
            <Outbox data={data} status={status} field={field} pill={pill} onSync={() => void sync()} />
          </Route>
          <Route path="/sheets/:id">{({ id }) => sheetAt(id, 'hours')}</Route>
          <Route path="/sheets/:id/history">{({ id }) => sheetAt(id, 'history')}</Route>
          <Route>
            <Missing />
          </Route>
        </Switch>
      </AppShell>
      <Dialog open={leaving} title={t.leaving.title} onClose={() => setLeaving(false)}>
        <p>{t.leaving.body(queue.length)}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button onClick={onSignOut}>{t.leaving.leave}</Button>
          <Button look="primary" onClick={() => setLeaving(false)}>
            {t.leaving.stay}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
