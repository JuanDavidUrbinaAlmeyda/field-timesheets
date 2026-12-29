import { DEMO_PASSWORD, DEMO_PEOPLE } from '@demo/shared';
import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Coverage } from '../parts/Coverage.tsx';
import { Avatar, Button, Notice, SignInLayout, TextField, usePrefs } from '../plano/index.ts';
import { REVISION } from '../revision.ts';
import { useWords } from '../words.ts';

const QUICK = DEMO_PEOPLE.filter((p) => p.name !== 'Ana Becker');

export function SignIn({ busy, error, kept, email: known = '', onSignIn }: { busy: boolean; error: string | null; kept: number; email?: string; onSignIn: (email: string, password: string) => void }) {
  const { t, error: say } = useWords();
  const { words } = usePrefs();
  const [email, setEmail] = useState(known);
  const [password, setPassword] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSignIn(email, password);
  };
  return (
    <SignInLayout
      theme="timesheets"
      revision={REVISION}
      headline={t.signIn.headline}
      visual={
        <div className="absolute inset-x-0 top-10 -bottom-16 lg:top-16 lg:bottom-0">
          <Coverage />
        </div>
      }
    >
      <h2 className="wide text-2xl">{words.sheets.timesheets}</h2>
      <p className="mt-2 text-ink-soft">{t.signIn.intro}</p>
      {kept > 0 && (
        <Notice tone="mark" className="mt-4">
          {t.signIn.kept(kept)}
        </Notice>
      )}
      <ul className="mt-6 space-y-3">
        {QUICK.map((p) => (
          <li key={p.email}>
            <button
              type="button"
              disabled={busy}
              onClick={() => onSignIn(p.email, DEMO_PASSWORD)}
              className="group flex w-full items-center gap-3 rounded-control border border-line-strong p-3 text-left transition-colors duration-150 hover:border-accent hover:bg-accent-wash disabled:cursor-wait"
            >
              <Avatar name={p.name} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {p.name}, {t.jobs[p.role].toLowerCase()}
                </span>
                <span className="block text-sm text-ink-soft">{t.signIn[p.role]}</span>
              </span>
              <ArrowRight size={18} aria-hidden className="text-accent transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-8 space-y-4 border-t border-line pt-6">
        <h3 className="font-semibold">{t.signIn.or}</h3>
        <div aria-live="polite">{error && <Notice tone="bad">{say(error)}</Notice>}</div>
        <TextField id="email" label={t.signIn.email} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          id="password"
          label={t.signIn.password}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={
            <>
              {t.signIn.hint('ana@northvale.example')} <span className="font-mono whitespace-nowrap">{DEMO_PASSWORD}</span>
            </>
          }
        />
        <Button type="submit" look="primary" className="w-full" disabled={busy}>
          {t.signIn.submit}
        </Button>
      </form>
    </SignInLayout>
  );
}
