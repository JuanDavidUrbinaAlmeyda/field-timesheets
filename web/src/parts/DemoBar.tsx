import type { ReactNode } from 'react';
import { RotateCcw, Wifi, WifiOff } from 'lucide-react';
import { Button, Switch } from '../plano/index.ts';
import { signal, useSignal } from '../signal.ts';
import { useWords } from '../words.ts';

/** Outside the app, with a dashed edge: these are the visitor's controls, and a real product wouldn't have them. */
export function DemoBar({ hint, action, error, busy, onReset }: { hint: string; action?: ReactNode; error?: string | null; busy: boolean; onReset: () => void }) {
  const { t } = useWords();
  const on = useSignal();
  const Icon = on ? Wifi : WifiOff;
  return (
    <aside data-demo-bar aria-label={t.demo.title} className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-dashed border-line-strong bg-surface px-4 py-1.5 text-sm lg:sticky lg:top-0 lg:z-10 lg:h-(--above) lg:flex-nowrap">
      <Switch checked={on} onChange={(next) => signal.set(next)}>
        <span className="flex items-center gap-2">
          <Icon size={16} aria-hidden />
          {t.demo.signal}
        </span>
      </Switch>
      <p role="status" className={`order-1 basis-full pb-1.5 empty:hidden sm:order-none sm:flex-1 sm:basis-60 sm:pb-0 ${error ? 'text-bad' : 'text-ink-soft'}`}>
        {error ?? hint}
      </p>
      {action && <div className="order-2 basis-full pb-1.5 *:w-full sm:order-none sm:basis-auto sm:pb-0">{action}</div>}
      <Button look="quiet" size="sm" disabled={busy} onClick={onReset} className="ml-auto">
        <RotateCcw size={14} aria-hidden />
        {t.demo.reset}
      </Button>
    </aside>
  );
}
