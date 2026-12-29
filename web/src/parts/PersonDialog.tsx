import { ACTIVITIES, MAX_MINUTES, STEP, type ActivityId } from '@demo/shared';
import { ArrowRight, Check } from 'lucide-react';
import { dayMinutes, type PersonView } from '../field/view.ts';
import { Button, Dialog, Facts, Stepper } from '../plano/index.ts';
import { useWords } from '../words.ts';
import { Strip } from './Strip.tsx';

/** One person's hours. Every tap is already saved on the device, so there's no save button. */
export function PersonDialog({ person, next, onSet, onNext, onClose }: { person: PersonView | undefined; next: PersonView | undefined; onSet: (activityId: ActivityId, minutes: number) => void; onNext: (id: string) => void; onClose: () => void }) {
  const { t, f } = useWords();
  return (
    <Dialog open={Boolean(person)} side="right" title={person?.name ?? ''} onClose={onClose}>
      {person && (
        <>
          <Facts
            className="*:basis-20"
            items={[
              { label: t.clockIn, value: person.in },
              { label: t.clockOut, value: person.out },
              { label: t.break, value: person.breakMinutes ? t.minutes(person.breakMinutes) : t.none },
              { label: t.worked, value: f.hours(person.worked) },
            ]}
          />
          <ul className="mt-4 divide-y divide-line">
            {ACTIVITIES.map((a) => {
              const { minutes } = person.hours[a];
              const name = t.activities[a];
              return (
                <li key={a} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-semibold">
                      <span aria-hidden className="size-3 shrink-0 rounded-[3px]" style={{ background: `var(--${a})` }} />
                      {name}
                    </span>
                    {person.gap > 0 && (
                      <Button look="quiet" size="sm" className="-ml-3" aria-label={t.restLabel(f.hours(person.gap), name)} onClick={() => onSet(a, minutes + person.gap)}>
                        {t.rest(f.hours(person.gap))}
                      </Button>
                    )}
                  </span>
                  <Stepper label={name} value={minutes} shown={f.hours(minutes)} step={STEP} max={MAX_MINUTES} less={t.less(name)} more={t.more(name)} onChange={(m) => onSet(a, m)} />
                </li>
              );
            })}
          </ul>
          <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-line bg-surface px-5 pt-4 pb-5 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6">
            <div aria-live="polite" className="mb-2 flex items-center justify-between gap-3 text-sm">
              <span className="figures font-semibold">{t.assigned(f.hours(person.assigned), f.hours(person.worked))}</span>
              {person.gap === 0 ? (
                <span className="flex items-center gap-1.5 font-semibold text-good">
                  <Check size={16} aria-hidden />
                  {t.addsUp}
                </span>
              ) : (
                <span className="font-semibold text-bad">{person.gap > 0 ? t.missing(f.hours(person.gap)) : t.over(f.hours(-person.gap))}</span>
              )}
            </div>
            <Strip from={person.in} to={person.out} worked={person.worked} minutes={dayMinutes(person)} />
            {next && person.gap === 0 ? (
              <Button look="primary" className="mt-4 w-full" onClick={() => onNext(next.id)}>
                {t.next(next.name)}
                <ArrowRight size={16} aria-hidden />
              </Button>
            ) : (
              <Button look={person.gap === 0 ? 'primary' : 'secondary'} className="mt-4 w-full" onClick={onClose}>
                {t.done}
              </Button>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
