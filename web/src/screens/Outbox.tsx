import { ACTIVITIES, assigned, type ActivityId } from '@demo/shared';
import { CircleCheck, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Queued } from '../field/db.ts';
import type { Field } from '../field/field.ts';
import type { FieldData, SyncState } from '../field/useField.ts';
import { dayMinutes, type PersonView, type SheetView } from '../field/view.ts';
import { Strip } from '../parts/Strip.tsx';
import { Button, PageBand, PageBody, Panel, Tag } from '../plano/index.ts';
import { useWords } from '../words.ts';

type Minutes = Record<ActivityId, number>;

function Version({ title, person, minutes, other, primary, action, onChoose }: { title: string; person: PersonView; minutes: Minutes; other: Minutes; primary: boolean; action: string; onChoose: () => void }) {
  const { t, f } = useWords();
  const gap = person.worked - ACTIVITIES.reduce((sum, a) => sum + minutes[a], 0);
  return (
    <section aria-label={title} className="flex flex-col rounded-control border border-line p-4">
      <h3 className="mb-3 font-semibold">{title}</h3>
      <Strip from={person.in} to={person.out} worked={person.worked} minutes={minutes} />
      <dl className="mt-3 flex-1">
        {ACTIVITIES.filter((a) => minutes[a] > 0 || other[a] > 0).map((a) => (
          <div key={a} className={`flex justify-between gap-3 rounded-mark px-2 py-1.5 ${minutes[a] !== other[a] ? 'bg-mark-wash' : ''}`}>
            <dt>{t.activities[a]}</dt>
            <dd className="figures font-semibold">{f.hours(minutes[a])}</dd>
          </div>
        ))}
      </dl>
      {gap !== 0 && <p className="mt-2 px-2 text-sm font-semibold text-bad">{gap > 0 ? t.missing(f.hours(gap)) : t.over(f.hours(-gap))}</p>}
      <Button look={primary ? 'primary' : 'secondary'} className="mt-4 w-full" onClick={onChoose}>
        {action}
      </Button>
    </section>
  );
}

function Conflict({ sheet, person, onSettle }: { sheet: SheetView; person: PersonView; onSettle: (choice: 'mine' | 'office') => void }) {
  const { t, f } = useWords();
  const known = sheet.entries.filter((e) => e.personId === person.id);
  const mine = dayMinutes(person);
  const office = Object.fromEntries(ACTIVITIES.map((a) => [a, assigned(known.filter((e) => e.activityId === a), person.id)])) as Minutes;
  const by = known.find((e) => person.hours[e.activityId].state === 'conflict')?.by ?? '';
  return (
    <Panel className="p-5 sm:p-6">
      <h2 className="wide text-xl leading-tight text-balance">{t.conflictTitle(person.name)}</h2>
      <p className="mt-2 text-ink-soft">{t.conflictBody(by, f.shortDay(sheet.day))}</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Version title={t.yours} person={person} minutes={mine} other={office} primary action={t.keepMine} onChoose={() => onSettle('mine')} />
        <Version title={t.theirs} person={person} minutes={office} other={mine} primary={false} action={t.useTheirs} onChoose={() => onSettle('office')} />
      </div>
    </Panel>
  );
}

export function Outbox({ data, status, field, pill, onSync }: { data: FieldData; status: SyncState; field: Field; pill: ReactNode; onSync: () => void }) {
  const { t, f } = useWords();
  const { queue, journal, sheets, synced } = data;
  const waiting = queue.filter((q) => q.state !== 'conflict');
  // While it's on its way there's nothing to say yet.
  const unconfirmed = (q: Queued) => q.tried && status !== 'syncing';

  const describe = (change: Queued['change']) => {
    const sheet = sheets.find((s) => s.id === change.sheetId);
    const day = sheet ? f.shortDay(sheet.day) : '';
    if (change.kind === 'send') return { title: t.sheetOf(day), day: '' };
    const person = sheet?.people.find((p) => p.id === change.personId)?.name ?? '';
    return { title: t.hoursOf(person, t.activities[change.activityId], f.hours(change.minutes)), day };
  };
  const stateOf = (q: Queued) => {
    if (q.state === 'rejected') return <Tag tone="bad">{t.states.rejected}</Tag>;
    if (unconfirmed(q)) return <Tag tone="accent">{t.states.tried}</Tag>;
    if (q.change.kind === 'send' && sheets.find((s) => s.id === q.sheetId)?.sending === 'held') return <Tag tone="mark">{t.states.held}</Tag>;
    return <Tag>{t.states.waiting}</Tag>;
  };

  return (
    <>
      <PageBand title={t.outboxTitle(queue.length)} meta={synced ? t.lastSync(f.time(synced)) : t.neverSynced} aside={pill} />
      <PageBody className="space-y-4">
        {sheets.flatMap((s) => s.conflicts.map((id) => <Conflict key={`${s.id} ${id}`} sheet={s} person={s.people.find((p) => p.id === id)!} onSettle={(choice) => void field.settle(s.id, id, choice).then(onSync)} />))}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel>
            <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3 sm:px-6">
              <h2 className="wide text-lg">{t.waitingList}</h2>
              <Button size="sm" disabled={status === 'syncing' || status === 'offline'} onClick={onSync}>
                <RefreshCw size={14} aria-hidden />
                {t.syncNow}
              </Button>
            </div>
            {waiting.length ? (
              <ul className="divide-y divide-line px-5 pb-2 sm:px-6">
                {waiting.map((q) => {
                  const { title, day } = describe(q.change);
                  return (
                    <li key={q.seq} className="flex items-start justify-between gap-4 py-3.5">
                      <div className="min-w-0">
                        <p className="font-semibold">{title}</p>
                        <p className="mt-0.5 text-sm text-ink-soft">{[day, q.change.kind === 'send' ? f.time(q.change.typedAt) : t.typed(f.time(q.change.typedAt))].filter(Boolean).join(' · ')}</p>
                        {unconfirmed(q) && <p className="mt-1 text-sm text-ink-soft">{t.triedNote}</p>}
                        {q.reason && <p className="mt-1 text-sm text-bad">{t.reasons[q.reason]}</p>}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {stateOf(q)}
                        {q.state === 'rejected' && (
                          <Button look="danger" size="sm" onClick={() => void field.dismiss(q.seq)}>
                            {t.remove}
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 pb-6 text-ink-soft sm:px-6">{t.nothingWaiting}</p>
            )}
          </Panel>
          <Panel>
            <h2 className="wide px-5 pt-5 pb-3 text-lg sm:px-6">{t.arrived}</h2>
            {journal.length ? (
              <ul className="divide-y divide-line px-5 pb-2 sm:px-6">
                {journal.map((d) => (
                  <li key={d.seq} className="flex items-start gap-3 py-3">
                    <CircleCheck size={18} aria-hidden className="mt-0.5 shrink-0 text-good" />
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold">{describe(d.change).title}</p>
                      <p className="text-ink-soft">
                        {t.outcomes[d.outcome]}, {f.time(d.at)}
                      </p>
                      {d.outcome === 'repeated' && <p className="text-ink-soft">{t.repeatedNote}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 pb-6 text-ink-soft sm:px-6">{t.nothingArrived}</p>
            )}
          </Panel>
        </div>
      </PageBody>
    </>
  );
}
