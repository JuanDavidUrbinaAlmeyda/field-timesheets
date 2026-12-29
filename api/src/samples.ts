import type { ActivityId, Clocked, SheetStatus } from '@demo/shared';

const at = (id: string, name: string, from: string, to: string, breakMinutes = 60): Clocked => ({ id, name, in: from, out: to, breakMinutes });
type Hours = Partial<Record<ActivityId, number>>;

export interface SampleSheet {
  lead: string;
  day: string;
  project: string;
  status: SheetStatus;
  note?: string;
  crew: [Clocked, Hours][];
}

/** Hours are written in hours here, and stored in minutes. */
export const SAMPLES: SampleSheet[] = [
  {
    lead: 'Marco Silva', day: '2026-12-17', project: 'Riverside Clinic', status: 'open',
    crew: [
      [at('rosa', 'Rosa Medina', '07:00', '16:00'), {}],
      [at('luis', 'Luis Ferrer', '07:00', '16:30'), {}],
      [at('kofi', 'Kofi Mensah', '07:00', '16:00'), { concrete: 6, cleanup: 2 }],
      [at('dana', 'Dana Whitfield', '07:30', '16:00'), { formwork: 7.5 }],
      [at('ivan', 'Ivan Petrov', '07:00', '12:00', 0), { rebar: 5 }],
      [at('sam', 'Sam Ortega', '07:00', '17:00'), { electrical: 9 }],
    ],
  },
  {
    lead: 'Marco Silva', day: '2026-12-16', project: 'Riverside Clinic', status: 'open', note: 'Dana has two hours of rebar, but it arrived on Thursday. Was it formwork?',
    crew: [
      [at('rosa', 'Rosa Medina', '07:00', '16:00'), { formwork: 8 }],
      [at('luis', 'Luis Ferrer', '07:00', '16:00'), { formwork: 6, cleanup: 2 }],
      [at('kofi', 'Kofi Mensah', '07:00', '16:30'), { concrete: 8.5 }],
      [at('dana', 'Dana Whitfield', '07:00', '16:00'), { formwork: 6, rebar: 2 }],
      [at('ivan', 'Ivan Petrov', '07:00', '16:00'), { concrete: 8 }],
      [at('sam', 'Sam Ortega', '08:00', '16:00'), { electrical: 7 }],
    ],
  },
  {
    lead: 'Marco Silva', day: '2026-12-15', project: 'Riverside Clinic', status: 'approved',
    crew: [
      [at('rosa', 'Rosa Medina', '07:00', '16:00'), { formwork: 5, cleanup: 3 }],
      [at('luis', 'Luis Ferrer', '07:00', '16:00'), { formwork: 8 }],
      [at('kofi', 'Kofi Mensah', '07:00', '16:00'), { concrete: 8 }],
      [at('dana', 'Dana Whitfield', '07:00', '16:00'), { formwork: 8 }],
      [at('sam', 'Sam Ortega', '07:00', '16:00'), { electrical: 8 }],
    ],
  },
  {
    lead: 'Marco Silva', day: '2026-12-14', project: 'Riverside Clinic', status: 'approved',
    crew: [
      [at('rosa', 'Rosa Medina', '07:00', '16:00'), { cleanup: 8 }],
      [at('luis', 'Luis Ferrer', '07:00', '16:00'), { formwork: 8 }],
      [at('kofi', 'Kofi Mensah', '07:00', '15:00'), { concrete: 7 }],
      [at('dana', 'Dana Whitfield', '07:00', '16:00'), { formwork: 8 }],
    ],
  },
  {
    lead: 'Ana Becker', day: '2026-12-17', project: 'North Depot', status: 'sent',
    crew: [
      [at('nadia', 'Nadia Rahman', '06:30', '15:30'), { electrical: 8 }],
      [at('owen', 'Owen Clarke', '06:30', '15:30'), { concrete: 5, rebar: 3 }],
      [at('teresa', 'Teresa Vidal', '06:30', '14:00'), { rebar: 6.5 }],
      [at('paul', 'Paul Jensen', '07:00', '16:30'), { formwork: 6, cleanup: 2.5 }],
    ],
  },
  {
    lead: 'Ana Becker', day: '2026-12-16', project: 'North Depot', status: 'approved',
    crew: [
      [at('nadia', 'Nadia Rahman', '06:30', '15:30'), { electrical: 8 }],
      [at('owen', 'Owen Clarke', '06:30', '15:30'), { concrete: 8 }],
      [at('teresa', 'Teresa Vidal', '06:30', '15:30'), { rebar: 8 }],
      [at('paul', 'Paul Jensen', '06:30', '15:30'), { formwork: 8 }],
    ],
  },
];
