import { ACTIVITIES, type ActivityId } from '@demo/shared';
import { useWords } from '../words.ts';

const START = 6;
const SPAN = 12;
const hour = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60;
const place = (h: number) => `${(Math.min(Math.max(h - START, 0), SPAN) / SPAN) * 100}%`;

export interface StripProps {
  from: string;
  to: string;
  worked: number;
  minutes: Record<ActivityId, number>;
}

/** The day as a line, from clock in to clock out. It fills up with activities, and what is still missing stays hatched. */
export function Strip({ from, to, worked, minutes }: StripProps) {
  const { t, f } = useWords();
  const parts = ACTIVITIES.filter((a) => minutes[a] > 0);
  const missing = worked - parts.reduce((sum, a) => sum + minutes[a], 0);
  return (
    <div role="img" aria-label={t.stripLabel(from, to, parts.map((a) => `${t.activities[a]} ${f.hours(minutes[a])}`).join(', ') || t.noHours)} className="relative h-7 bg-[linear-gradient(90deg,var(--color-line)_1px,transparent_1px)] bg-[size:25%_100%]">
      <div className="absolute inset-y-0 flex gap-px overflow-hidden rounded-mark border border-line-strong bg-surface" style={{ left: place(hour(from)), right: `calc(100% - ${place(hour(to))})` }}>
        {parts.map((a) => (
          <span key={a} className="grid min-w-0 place-items-center overflow-hidden font-mono text-xs transition-[flex-grow] duration-300 ease-settle" style={{ flex: `${minutes[a]} 1 0`, background: `var(--${a})`, color: `var(--on-${a})` }}>
            {minutes[a] >= 120 && t.codes[a]}
          </span>
        ))}
        {missing > 0 && <span className="hatched transition-[flex-grow] duration-300 ease-settle" style={{ flex: `${missing} 1 0` }} />}
      </div>
    </div>
  );
}

/** The hours the strips below share. */
export function StripAxis() {
  return (
    <div aria-hidden className="relative h-4 font-mono text-xs text-ink-soft">
      {[6, 9, 12, 15, 18].map((h) => (
        <span key={h} className="absolute" style={{ left: place(h), translate: h === START ? '0' : h === START + SPAN ? '-100%' : '-50%' }}>
          {String(h).padStart(2, '0')}
        </span>
      ))}
    </div>
  );
}

/** The whole crew's day at a glance, for a card that already says it in words. */
export function MiniStrips({ people }: { people: StripProps[] }) {
  return (
    <span aria-hidden className="block space-y-1">
      {people.map((p, i) => {
        const parts = ACTIVITIES.filter((a) => p.minutes[a] > 0);
        const missing = p.worked - parts.reduce((sum, a) => sum + p.minutes[a], 0);
        return (
          <span key={i} className="relative block h-2.5">
            <span className="absolute inset-y-0 flex gap-px overflow-hidden rounded-[3px] outline -outline-offset-1 outline-line-strong" style={{ left: place(hour(p.from)), right: `calc(100% - ${place(hour(p.to))})` }}>
              {parts.map((a) => (
                <span key={a} style={{ flex: `${p.minutes[a]} 1 0`, background: `var(--${a})` }} />
              ))}
              {missing > 0 && <span className="hatched" style={{ flex: `${missing} 1 0` }} />}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** What each color is. */
export function StripScale() {
  const { t } = useWords();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-soft">
      {ACTIVITIES.map((a) => (
        <li key={a} className="flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-[3px]" style={{ background: `var(--${a})` }} />
          {t.activities[a]}
        </li>
      ))}
    </ul>
  );
}
