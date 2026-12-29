import type { DecisionBody, State } from '@demo/shared';
import { ArrowRight, CircleCheck, ClipboardCheck, Undo2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Route, Switch, useLocation } from 'wouter';
import { api, ApiError } from './api.ts';
import { view, type SheetView } from './field/view.ts';
import { Crew } from './parts/Crew.tsx';
import { DemoBar } from './parts/DemoBar.tsx';
import { History } from './parts/History.tsx';
import { BackLink, Missing, SheetTabs, StatusTag } from './parts/status.tsx';
import { StripScale } from './parts/Strip.tsx';
import { AppShell, Button, Dialog, Notice, PageBand, PageBody, Panel, Segmented, StageTrack, Stamp, TextareaField } from './plano/index.ts';
import { REVISION } from './revision.ts';
import { SheetRow } from './screens/Sheets.tsx';
import { useSignal } from './signal.ts';
import { useWords } from './words.ts';

const EVERY = 15_000;

/** The coordinator's side. It works in the office, so it asks the server for everything. */
export function Office({ state, onState, onSignedOut, onSignOut, onMarco }: { state: State; onState: (state: State) => void; onSignedOut: () => void; onSignOut: () => void; onMarco: () => void }) {
  const { t, error: say } = useWords();
  const [path, navigate] = useLocation();
  const signal = useSignal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await api.state();
        if (next.user) onState(next);
        else onSignedOut();
      } catch {
        // The next one will tell.
      }
    };
    const timer = setInterval(() => void refresh(), EVERY);
    return () => clearInterval(timer);
  }, [onState, onSignedOut, signal]);

  const run = async (action: () => Promise<State>) => {
    setBusy(true);
    setError(null);
    try {
      onState(await action());
      return true;
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'server';
      if (code === 'signed_out') onSignedOut();
      else setError(code);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sheets = state.sheets.map((s) => view(s, []));
  const waiting = sheets.filter((s) => s.status === 'sent').length;
  const review = (id: string, tab: 'hours' | 'history') => {
    const sheet = sheets.find((s) => s.id === id);
    return sheet ? <Review sheet={sheet} tab={tab} busy={busy} onDecide={(body) => run(() => api.decide(sheet.id, body))} onMarco={onMarco} /> : <Missing />;
  };
  return (
    <>
      <DemoBar hint={signal ? '' : t.errors.offline!} busy={busy} onReset={() => void run(api.reset).then(() => navigate('/'))} />
      <AppShell
        theme="timesheets"
        revision={REVISION}
        nav={[{ label: t.approvals, href: '/', icon: ClipboardCheck, active: path === '/' || path.startsWith('/sheets'), count: waiting }]}
        user={{ name: state.user.name, job: t.jobs[state.user.role] }}
        onNavigate={navigate}
        onSignOut={onSignOut}
      >
        {error && (
          <Notice tone="bad" className="rounded-none sm:px-8" action={<Button size="sm" onClick={() => setError(null)}>{t.dismiss}</Button>}>
            <span role="alert">{say(error)}</span>
          </Notice>
        )}
        <Switch>
          <Route path="/">
            <Approvals sheets={sheets} waiting={waiting} />
          </Route>
          <Route path="/sheets/:id">{({ id }) => review(id, 'hours')}</Route>
          <Route path="/sheets/:id/history">{({ id }) => review(id, 'history')}</Route>
          <Route>
            <Missing />
          </Route>
        </Switch>
      </AppShell>
    </>
  );
}

function Approvals({ sheets, waiting }: { sheets: SheetView[]; waiting: number }) {
  const { t } = useWords();
  const [show, setShow] = useState<'waiting' | 'all'>('waiting');
  const shown = show === 'all' ? sheets : sheets.filter((s) => s.status === 'sent');
  return (
    <>
      <PageBand title={t.approvalsTitle(waiting)} />
      <PageBody>
        <Segmented label={t.filter} value={show} onChange={setShow} options={[{ value: 'waiting', label: t.waitingOnes, count: waiting }, { value: 'all', label: t.all, count: sheets.length }]} />
        <Panel className="mt-4">
          {shown.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-panel">
              {shown.map((s) => (
                <SheetRow key={s.id} sheet={s} about={`${s.lead}, ${s.project}`}>
                  <StatusTag sheet={s} office />
                </SheetRow>
              ))}
            </ul>
          ) : (
            <p className="p-6 text-ink-soft">{t.nothingToApprove}</p>
          )}
        </Panel>
      </PageBody>
    </>
  );
}

function Review({ sheet, tab, busy, onDecide, onMarco }: { sheet: SheetView; tab: 'hours' | 'history'; busy: boolean; onDecide: (body: DecisionBody) => Promise<boolean>; onMarco: () => void }) {
  const { t, f } = useWords();
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState('');
  const at = { open: 0, sent: 1, approved: 2 }[sheet.status];
  const last = (kind: 'sent' | 'approved') => sheet.events.findLast((e) => e.kind === kind)?.at;
  const stage = (i: number, label: string, when?: string) => ({ label, value: when ? f.date(when) : '–', state: i < at || at === 2 ? ('done' as const) : i === at ? ('now' as const) : ('next' as const) });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await onDecide({ decision: 'return', note })) {
      setReturning(false);
      setNote('');
    }
  };
  return (
    <>
      <PageBand
        title={f.day(sheet.day)}
        before={<BackLink>{t.approvals}</BackLink>}
        meta={
          <span className="flex flex-wrap items-center gap-3">
            <StatusTag sheet={sheet} office />
            {sheet.lead}, {sheet.project}
          </span>
        }
      />
      <PageBody>
        <SheetTabs id={sheet.id} at={tab} />
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <Panel>
            {tab === 'history' ? (
              <History events={sheet.events} />
            ) : (
              <>
                <Crew people={sheet.people} />
                <div className="border-t border-line px-4 py-4 sm:px-6">
                  <StripScale />
                </div>
              </>
            )}
          </Panel>
          <Panel className="p-5 sm:p-6">
            <StageTrack
              label={t.view}
              stages={[stage(0, t.stages.field, sheet.events[0]?.at), stage(1, t.stages.office, at >= 1 ? last('sent') : undefined), stage(2, t.stages.approved, at === 2 ? last('approved') : undefined)]}
            />
            {sheet.status === 'sent' && (
              <div className="mt-6 grid gap-3">
                <Button look="primary" disabled={busy} onClick={() => void onDecide({ decision: 'approve' })}>
                  <CircleCheck size={16} aria-hidden />
                  {t.approve}
                </Button>
                <Button disabled={busy} onClick={() => setReturning(true)}>
                  <Undo2 size={16} aria-hidden />
                  {t.return}
                </Button>
              </div>
            )}
            {sheet.status === 'approved' && (
              <div className="mt-8 mb-2 text-center">
                <Stamp note={f.shortDay((last('approved') ?? sheet.day).slice(0, 10))}>{t.approvedStamp}</Stamp>
              </div>
            )}
            {sheet.status === 'open' && (
              <>
                {sheet.note && (
                  <Notice tone="mark" className="mt-6">
                    <span className="block font-semibold">{t.returnedBy}</span>
                    {sheet.note}
                  </Notice>
                )}
                {sheet.lead === 'Marco Silva' && (
                  <Button className="mt-4 w-full" onClick={onMarco}>
                    {t.asMarco}
                    <ArrowRight size={16} aria-hidden />
                  </Button>
                )}
              </>
            )}
          </Panel>
        </div>
      </PageBody>
      <Dialog open={returning} title={t.returnTitle} onClose={() => setReturning(false)}>
        <form onSubmit={(e) => void submit(e)}>
          <p className="mb-4 text-ink-soft">{t.returnBody(sheet.lead)}</p>
          <TextareaField id="note" label={t.note} required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="mt-6 flex justify-end gap-3">
            <Button onClick={() => setReturning(false)}>{t.cancel}</Button>
            <Button type="submit" look="primary" disabled={busy || !note.trim()}>
              {t.return}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
