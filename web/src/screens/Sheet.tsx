import type { ActivityId } from '@demo/shared';
import { ArrowRight, Send } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import type { Field } from '../field/field.ts';
import type { SheetView } from '../field/view.ts';
import { Crew } from '../parts/Crew.tsx';
import { History } from '../parts/History.tsx';
import { PersonDialog } from '../parts/PersonDialog.tsx';
import { BackLink, SheetTabs, StatusTag } from '../parts/status.tsx';
import { StripScale } from '../parts/Strip.tsx';
import { Button, Notice, PageBand, PageBody, Panel } from '../plano/index.ts';
import { useWords } from '../words.ts';

export function Sheet({ sheet, tab, field, pill, onElena }: { sheet: SheetView; tab: 'hours' | 'history'; field: Field; pill: ReactNode; onElena: () => void }) {
  const { t, f } = useWords();
  const [, navigate] = useLocation();
  const [open, setOpen] = useState<string | null>(null);
  // A sheet on its way can only be corrected when something in it is stuck.
  const editable = sheet.status === 'open' && !(sheet.sending === 'waiting');
  const off = sheet.people.filter((p) => p.gap !== 0);
  const person = editable ? sheet.people.find((p) => p.id === open) : undefined;
  const pick = (id: string) => (sheet.conflicts.includes(id) ? navigate('/outbox') : setOpen(id));
  const settled = sheet.people.filter((p) => !sheet.conflicts.includes(p.id));

  return (
    <>
      <PageBand
        title={f.day(sheet.day)}
        before={<BackLink>{t.yourSheets}</BackLink>}
        meta={
          <span className="flex flex-wrap items-center gap-3">
            <StatusTag sheet={sheet} />
            {sheet.project}
          </span>
        }
        aside={pill}
      />
      <PageBody>
        <SheetTabs id={sheet.id} at={tab} />
        {tab === 'history' ? (
          <Panel className="mt-4">
            <History events={sheet.events} />
          </Panel>
        ) : (
          <>
            {sheet.note && sheet.status === 'open' && !sheet.sending && (
              <Notice tone="mark" className="mt-4">
                <span className="block font-semibold">{t.returnedBy}</span>
                {sheet.note}
              </Notice>
            )}
            <Panel className="mt-4">
              <Crew people={sheet.people} onPick={editable ? pick : undefined} />
              <div className="border-t border-line px-4 py-4 sm:px-6">
                <StripScale />
              </div>
            </Panel>
            <div className="mt-4" aria-live="polite">
              <Closing sheet={sheet} missing={off.length} field={field} onElena={onElena} />
            </div>
          </>
        )}
      </PageBody>
      <PersonDialog
        person={person && !sheet.conflicts.includes(person.id) ? person : undefined}
        next={settled.find((p) => p.gap !== 0 && p.id !== open)}
        onSet={(activityId: ActivityId, minutes) => void field.setHours(sheet.id, open!, activityId, minutes)}
        onNext={setOpen}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/** The end of the sheet: what it needs before it can go, or where it is now. */
function Closing({ sheet, missing, field, onElena }: { sheet: SheetView; missing: number; field: Field; onElena: () => void }) {
  const { t } = useWords();
  if (sheet.status === 'approved') return <Notice tone="good">{t.approvedNote}</Notice>;
  if (sheet.status === 'sent') {
    return (
      <Notice
        action={
          <Button look="primary" onClick={onElena}>
            {t.asElena}
            <ArrowRight size={16} aria-hidden />
          </Button>
        }
      >
        {t.withOffice}
      </Notice>
    );
  }
  const takeBack = !sheet.gone && (
    <Button size="sm" onClick={() => void field.takeBack(sheet.id)}>
      {t.takeBack}
    </Button>
  );
  if (sheet.sending === 'waiting') {
    return (
      <Notice action={takeBack}>
        <span className="block font-semibold">{t.goingTitle}</span>
        {t.going}
      </Notice>
    );
  }
  if (sheet.conflicts.length) {
    return (
      <Notice
        tone="mark"
        action={
          <Link href="/outbox" className="inline-flex min-h-11 items-center gap-2 rounded-control bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-strong">
            {t.settleNow}
            <ArrowRight size={16} aria-hidden />
          </Link>
        }
      >
        {t.heldConflict}
      </Notice>
    );
  }
  if (sheet.sending === 'held' && missing) return <Notice tone="mark" action={takeBack}>{t.heldGap}</Notice>;
  return (
    <Panel className="flex flex-wrap items-center justify-between gap-4 p-5 sm:px-6">
      <p className={missing ? 'text-ink-soft' : 'font-semibold'}>{missing ? t.sendMissing(missing) : t.sendReady}</p>
      <Button look="primary" disabled={missing > 0} onClick={() => void field.sendSheet(sheet.id)} className="max-sm:w-full">
        <Send size={16} aria-hidden />
        {t.send}
      </Button>
    </Panel>
  );
}
