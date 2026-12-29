import type { Sheet } from '@demo/shared';
import { CircleCheck } from 'lucide-react';
import { Link } from 'wouter';
import type { SheetView } from '../field/view.ts';
import { Tag } from '../plano/index.ts';
import { useWords } from '../words.ts';

export function StatusTag({ sheet, office = false }: { sheet: Pick<Sheet, 'status' | 'note'> & Partial<Pick<SheetView, 'sending'>>; office?: boolean }) {
  const { t } = useWords();
  if (sheet.sending === 'held' || sheet.sending === 'rejected') return <Tag tone="mark">{t.status.held}</Tag>;
  if (sheet.sending) return <Tag tone="accent">{t.status.going}</Tag>;
  if (sheet.status === 'approved') return <Tag tone="good" icon={<CircleCheck size={14} aria-hidden />}>{t.status.approved}</Tag>;
  if (sheet.status === 'sent') return <Tag tone="accent">{t.status.sent}</Tag>;
  if (sheet.note) return <Tag tone="mark">{t.status.returned}</Tag>;
  return <Tag>{office ? t.status.inField : t.status.open}</Tag>;
}

/** The two sides of a sheet, each with its own address. */
export function SheetTabs({ id, at }: { id: string; at: 'hours' | 'history' }) {
  const { t } = useWords();
  const tab = (to: 'hours' | 'history', href: string) => (
    <Link href={href} aria-current={at === to ? 'page' : undefined} className={`flex min-h-9 items-center rounded-full px-4 text-sm font-semibold transition-colors duration-150 ${at === to ? 'bg-accent text-on-accent' : 'text-ink-soft hover:bg-accent-wash hover:text-ink'}`}>
      {t[to]}
    </Link>
  );
  return (
    <nav aria-label={t.view} className="inline-flex gap-1 rounded-full bg-surface p-1 shadow-lifted">
      {tab('hours', `/sheets/${id}`)}
      {tab('history', `/sheets/${id}/history`)}
    </nav>
  );
}

export function BackLink({ children }: { children: string }) {
  return (
    <Link href="/" className="mb-3 inline-flex min-h-9 items-center text-sm font-semibold text-on-deep-soft underline decoration-deep-line underline-offset-4 hover:text-on-deep">
      {children}
    </Link>
  );
}

export function Missing() {
  const { t } = useWords();
  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:px-8">
      <h1 className="wide text-2xl">{t.missingTitle}</h1>
      <p className="mt-2 text-ink-soft">{t.missingBody}</p>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
        {t.toStart}
      </Link>
    </div>
  );
}
