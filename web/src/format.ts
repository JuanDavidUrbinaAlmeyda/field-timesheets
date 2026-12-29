import type { Language } from './plano/index.ts';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function makeFormat(language: Language) {
  const locale = language === 'es' ? 'es-CO' : 'en-US';
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const day = (iso: string, options: Intl.DateTimeFormatOptions) => capital(new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale, { ...options, timeZone: 'UTC' }));
  return {
    /** Minutes, read as hours: 450 is 7.5 h. */
    hours: (minutes: number) => `${number.format(minutes / 60)} h`,
    day: (iso: string) => day(iso, { weekday: 'long', day: 'numeric', month: 'long' }),
    shortDay: (iso: string) => day(iso, { weekday: 'short', day: 'numeric', month: 'short' }),
    time: (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }),
    /** The day something happened, as short as it gets: Dec 17, 17 dic. */
    date: (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' }).replace(' de ', ' '),
    moment: (iso: string) => new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
  };
}
export type Format = ReturnType<typeof makeFormat>;
