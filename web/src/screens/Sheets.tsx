import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { dayMinutes, type SheetView } from '../field/view.ts';
import { StatusTag } from '../parts/status.tsx';
import { MiniStrips } from '../parts/Strip.tsx';
import { Notice, PageBand, PageBody, Panel, Ring } from '../plano/index.ts';
import { useWords } from '../words.ts';

function OpenSheet({ sheet }: { sheet: SheetView }) {
  const { t, f } = useWords();
  const done = sheet.people.filter((p) => p.gap === 0 && !sheet.conflicts.includes(p.id)).length;
  return (
    <Panel className="flex flex-col">
      <Link href={`/sheets/${sheet.id}`} className="group flex flex-1 flex-col rounded-panel p-5 sm:p-6">
        <span className="flex items-start justify-between gap-4">
          <span>
            <StatusTag sheet={sheet} />
            <span className="wide mt-3 block text-xl leading-tight text-balance">{f.day(sheet.day)}</span>
            <span className="mt-1 block text-ink-soft">{sheet.project}</span>
          </span>
          <Ring value={done} total={sheet.people.length} label={t.ready(done, sheet.people.length)}>
            {done}/{sheet.people.length}
          </Ring>
        </span>
        <span className="mt-5 block">
          <MiniStrips people={sheet.people.map((p) => ({ from: p.in, to: p.out, worked: p.worked, minutes: dayMinutes(p) }))} />
        </span>
        {sheet.note && (
          <Notice tone="mark" className="mt-4">
            <span className="block font-semibold">{t.returnedBy}</span>
            {sheet.note}
          </Notice>
        )}
        <span className="mt-auto flex items-center justify-between gap-3 pt-5 text-sm font-semibold text-accent">
          {t.ready(done, sheet.people.length)}
          <ArrowRight size={18} aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>
      </Link>
    </Panel>
  );
}

export function SheetRow({ sheet, about, children }: { sheet: Pick<SheetView, 'id' | 'day'>; about: string; children: ReactNode }) {
  const { f } = useWords();
  return (
    <li>
      <Link href={`/sheets/${sheet.id}`} className="flex min-h-16 items-center justify-between gap-4 px-5 py-3 focus-visible:-outline-offset-2 transition-colors duration-150 hover:bg-accent-wash sm:px-6">
        <span className="min-w-0">
          <span className="block font-semibold">{f.day(sheet.day)}</span>
          <span className="block text-sm text-ink-soft">{about}</span>
        </span>
        {children}
      </Link>
    </li>
  );
}

export function Sheets({ sheets, pill }: { sheets: SheetView[]; pill: ReactNode }) {
  const { t } = useWords();
  const open = sheets.filter((s) => s.status === 'open');
  const closed = sheets.filter((s) => s.status !== 'open');
  return (
    <>
      <PageBand title={t.yourSheets} aside={pill} />
      <PageBody className="space-y-8">
        <section aria-labelledby="open">
          <h2 id="open" className="sr-only">
            {t.toFinish}
          </h2>
          {open.length ? (
            <div className={`grid gap-4 ${open.length > 1 ? 'md:grid-cols-2' : ''}`}>
              {open.map((s) => (
                <OpenSheet key={s.id} sheet={s} />
              ))}
            </div>
          ) : (
            <Panel className="p-6 text-ink-soft">{t.nothingToFinish}</Panel>
          )}
        </section>
        {closed.length > 0 && (
          <section aria-labelledby="closed">
            <h2 id="closed" className="wide mb-3 text-lg">
              {t.earlier}
            </h2>
            <Panel>
              <ul className="divide-y divide-line overflow-hidden rounded-panel">
                {closed.map((s) => (
                  <SheetRow key={s.id} sheet={s} about={s.project}>
                    <StatusTag sheet={s} />
                  </SheetRow>
                ))}
              </ul>
            </Panel>
          </section>
        )}
      </PageBody>
    </>
  );
}
