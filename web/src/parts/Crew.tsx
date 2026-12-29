import { ChevronRight } from 'lucide-react';
import { ACTIVITIES } from '@demo/shared';
import { dayMinutes, type PersonView } from '../field/view.ts';
import { Tag } from '../plano/index.ts';
import { useWords } from '../words.ts';
import { Strip, StripAxis } from './Strip.tsx';

function Verdict({ person }: { person: PersonView }) {
  const { t, f } = useWords();
  const states = ACTIVITIES.map((a) => person.hours[a].state);
  if (states.includes('conflict')) return <Tag tone="mark">{t.toSettle}</Tag>;
  if (states.includes('rejected')) return <Tag tone="bad">{t.refused}</Tag>;
  if (person.gap) return <span className="figures text-sm font-semibold text-bad">{person.gap > 0 ? t.missing(f.hours(person.gap)) : t.over(f.hours(-person.gap))}</span>;
  return <span className="figures text-sm font-semibold">{f.hours(person.worked)}</span>;
}

function Row({ person }: { person: PersonView }) {
  const { t, f } = useWords();
  const parts = ACTIVITIES.filter((a) => person.hours[a].minutes > 0);
  const waiting = ACTIVITIES.some((a) => person.hours[a].state === 'waiting');
  return (
    <span className="grid gap-x-5 gap-y-2 sm:grid-cols-[11rem_minmax(0,1fr)_8.5rem] sm:items-center">
      <span className="flex items-baseline justify-between gap-3 sm:block">
        <span className="font-semibold">{person.name}</span>
        <span className="figures font-mono text-xs text-ink-soft sm:mt-0.5 sm:block">
          {person.in}–{person.out}
        </span>
      </span>
      <Strip from={person.in} to={person.out} worked={person.worked} minutes={dayMinutes(person)} />
      <span className="flex items-center justify-between gap-3 sm:justify-end">
        <span className="text-sm text-ink-soft sm:hidden">{parts.map((a) => `${t.activities[a]} ${f.hours(person.hours[a].minutes)}`).join(', ') || t.noHours}</span>
        <span className="shrink-0 text-right">
          <Verdict person={person} />
          {waiting && <span className="block text-xs text-ink-soft">{t.onDevice}</span>}
        </span>
      </span>
    </span>
  );
}

/** One row per person. With `onPick`, each one opens their hours. */
export function Crew({ people, onPick }: { people: PersonView[]; onPick?: ((id: string) => void) | undefined }) {
  const { t } = useWords();
  return (
    <>
      <div className={`grid gap-x-5 border-b border-line px-4 pt-4 pb-2 sm:grid-cols-[11rem_minmax(0,1fr)_8.5rem] sm:px-6 ${onPick ? 'pr-[calc(1rem+26px)] sm:pr-[calc(1.5rem+26px)]' : ''}`}>
        <div className="sm:col-start-2">
          <StripAxis />
        </div>
      </div>
      <ul aria-label={t.crew} className="divide-y divide-line">
        {people.map((p) => (
          <li key={p.id}>
            {onPick ? (
              <button type="button" onClick={() => onPick(p.id)} className="flex w-full items-center gap-2 px-4 py-4 text-left focus-visible:-outline-offset-2 transition-colors duration-150 hover:bg-accent-wash sm:px-6">
                <span className="min-w-0 flex-1">
                  <Row person={p} />
                </span>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-soft" />
              </button>
            ) : (
              <div className="px-4 py-4 sm:px-6">
                <Row person={p} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
