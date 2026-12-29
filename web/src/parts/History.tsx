import type { SheetEvent } from '@demo/shared';
import { Clock, GitMerge, MessageSquareText } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWords, type Dictionary } from '../words.ts';
import type { Format } from '../format.ts';

function sentence(e: SheetEvent, t: Dictionary, f: Format) {
  return e.kind === 'changed' ? t.events.changed(e.person, t.activities[e.activityId], f.hours(e.from), f.hours(e.to)) : t.events[e.kind];
}

/** How long it stayed on the device. The device's clock can be wrong, so odd values are left out. */
function waited(e: SheetEvent, t: Dictionary) {
  if (!e.typedAt) return null;
  const seconds = Math.round((Date.parse(e.at) - Date.parse(e.typedAt)) / 1000);
  if (seconds < 5 || seconds > 7 * 86_400) return null;
  if (seconds < 60) return t.waited(seconds, 's');
  return seconds < 3600 ? t.waited(Math.round(seconds / 60), 'min') : t.waited(Math.round(seconds / 3600), 'h');
}

function Note({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="mt-1 flex items-start gap-1.5 text-sm text-ink-soft">
      <span className="mt-0.5 shrink-0">{icon}</span>
      {children}
    </span>
  );
}

/** Everything that happened to a sheet, the newest first. */
export function History({ events }: { events: SheetEvent[] }) {
  const { t, f } = useWords();
  return (
    <ol className="divide-y divide-line px-4 sm:px-6">
      {events.toReversed().map((e) => {
        const wait = waited(e, t);
        return (
          <li key={e.id} className="grid gap-x-5 py-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <time dateTime={e.at} className="figures text-sm text-ink-soft sm:pt-0.5">
              {f.moment(e.at)}
            </time>
            <div>
              <p>
                <strong className="font-semibold">{e.actor}</strong> {sentence(e, t, f)}
              </p>
              {e.kind === 'returned' && <Note icon={<MessageSquareText size={14} aria-hidden />}>{e.note}</Note>}
              {e.kind === 'changed' && e.settled && <Note icon={<GitMerge size={14} aria-hidden />}>{t.settledNote}</Note>}
              {wait && <Note icon={<Clock size={14} aria-hidden />}>{wait}</Note>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
