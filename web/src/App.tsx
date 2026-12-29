import { DEMO_PASSWORD, type SignedOut, type State, type User } from '@demo/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { api, ApiError } from './api.ts';
import { Field } from './field/field.ts';
import { Lead } from './Lead.tsx';
import { Office } from './Office.tsx';
import { Button, usePrefs } from './plano/index.ts';
import { SignIn } from './screens/SignIn.tsx';
import { reachable, signal } from './signal.ts';
import { useWords } from './words.ts';

/** Who used this device last, so a crew lead can open the app without a connection. */
const WHO = 'who';
function lastUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(WHO) ?? 'null') as User | null;
  } catch {
    return null;
  }
}
function remember(user: User | null) {
  try {
    if (user) localStorage.setItem(WHO, JSON.stringify(user));
    else localStorage.removeItem(WHO);
  } catch {}
}

const fieldOf = (user: User) => new Field(user.email, api.sync, reachable);

type Place =
  | { at: 'opening' }
  | { at: 'error'; code: string }
  /** `kept` is how many changes wait on the device for this person. */
  | { at: 'door'; email?: string; kept: number }
  | { at: 'field'; user: User; field: Field; dropped: number }
  | { at: 'office'; state: State };

export function App() {
  const { t, error: say } = useWords();
  const { words, language } = usePrefs();
  const [, navigate] = useLocation();
  const [place, setPlace] = useState<Place>({ at: 'opening' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => void (document.title = words.sheets.timesheets), [words, language]);

  const enter = useCallback(async (state: State) => {
    remember(state.user);
    if (state.user.role === 'coordinator') return setPlace({ at: 'office', state });
    const field = fieldOf(state.user);
    const { dropped } = await field.adopt(state);
    setPlace({ at: 'field', user: state.user, field, dropped });
  }, []);

  /** Without a session. If this device still has the person's changes, it says so. */
  const toDoor = useCallback(async () => {
    const user = lastUser();
    const kept = user?.role === 'lead' ? await fieldOf(user).db.queue.count() : 0;
    setPlace({ at: 'door', kept, ...(user && kept ? { email: user.email } : {}) });
  }, []);

  const open = useCallback(async () => {
    setPlace({ at: 'opening' });
    let answer: State | SignedOut;
    try {
      answer = await api.state();
    } catch (e) {
      const user = lastUser();
      const code = e instanceof ApiError ? e.code : 'server';
      if (user?.role === 'lead') setPlace({ at: 'field', user, field: fieldOf(user), dropped: 0 });
      else if (!signal.on) signal.set(true), void open();
      else setPlace({ at: 'error', code });
      return;
    }
    await (answer.user ? enter(answer) : toDoor());
  }, [enter, toDoor]);
  useEffect(() => void open(), [open]);

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    // Accounts need the server, so the demo's switch goes back on.
    signal.set(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'server');
    } finally {
      setBusy(false);
    }
  };
  const signIn = (email: string, password: string) => void attempt(async () => enter(await api.signIn(email, password)));
  const signOut = () =>
    void attempt(async () => {
      await api.signOut();
      remember(null);
      navigate('/');
      setPlace({ at: 'door', kept: 0 });
    });
  const as = (name: string) => () => signIn(`${name}@northvale.example`, DEMO_PASSWORD);
  const onState = useCallback((state: State) => setPlace((p) => (p.at === 'office' ? { at: 'office', state } : p)), []);
  const onSignedOut = useCallback(() => {
    setError('signed_out');
    setPlace({ at: 'door', kept: 0 });
  }, []);
  const notice = useMemo(() => (place.at !== 'field' ? null : error ? say(error) : place.dropped ? t.expired(place.dropped) : null), [place, error, say, t]);

  switch (place.at) {
    case 'opening':
      return (
        <div role="status" className="min-h-dvh bg-deep">
          <span className="sr-only">{t.opening}</span>
        </div>
      );
    case 'error':
      return (
        <main className="mx-auto max-w-xl px-4 py-16">
          <h1 className="wide text-2xl">{t.couldNotOpen}</h1>
          <p className="mt-2 text-ink-soft">{say(place.code)}</p>
          <Button look="primary" className="mt-6" onClick={() => void open()}>
            {t.tryAgain}
          </Button>
        </main>
      );
    case 'door':
      return <SignIn busy={busy} error={error} kept={place.kept} {...(place.email ? { email: place.email } : {})} onSignIn={signIn} />;
    case 'office':
      return <Office state={place.state} onState={onState} onSignedOut={onSignedOut} onSignOut={signOut} onMarco={as('marco')} />;
    case 'field':
      return <Lead key={place.user.email} user={place.user} field={place.field} notice={notice} onSignOut={signOut} onSignIn={() => void toDoor()} onElena={as('elena')} />;
  }
}
