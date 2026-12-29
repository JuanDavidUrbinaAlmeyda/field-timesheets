import { CloudAlert, CloudCheck, CloudUpload, GitCompareArrows, RefreshCw, WifiOff } from 'lucide-react';
import { Link } from 'wouter';
import type { SyncState } from '../field/useField.ts';
import { useWords } from '../words.ts';

/** Whether what's on the screen has reached the office. Always in the same corner. */
export function SyncPill({ status, pending, conflicts }: { status: SyncState; pending: number; conflicts: number }) {
  const { t } = useWords();
  const [Icon, label] =
    status === 'offline' ? [WifiOff, t.signal.offline]
    : status === 'signed_out' ? [CloudAlert, t.signal.signedOut]
    : conflicts ? [GitCompareArrows, t.signal.settle(conflicts)]
    : status === 'server' ? [CloudAlert, t.signal.trouble]
    : status === 'syncing' && pending ? [RefreshCw, t.signal.syncing]
    : pending ? [CloudUpload, t.signal.waiting(pending)]
    : [CloudCheck, t.signal.saved];
  const count = pending > 0 && (status === 'offline' || status === 'signed_out' || (status === 'server' && !conflicts));
  const alert = conflicts > 0 && status !== 'offline';
  const text = count ? `${label} · ${t.signal.waiting(pending)}` : label;
  return (
    <>
      <span role="status" className="sr-only">
        {text}
      </span>
      <Link href="/outbox" className={`figures flex min-h-11 items-center gap-2 rounded-control px-3.5 text-sm font-semibold transition-colors duration-150 ${alert ? 'bg-mark text-on-mark' : 'bg-deep-raised text-on-deep hover:bg-deep-line'}`}>
        <Icon size={16} aria-hidden />
        {text}
      </Link>
    </>
  );
}
