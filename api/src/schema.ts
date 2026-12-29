import type { ActivityId, Clocked, Role, SheetStatus } from '@demo/shared';
import { bigserial, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').$type<Role>().notNull(),
  passwordHash: text('password_hash').notNull(),
});

/** Each browser gets one: its own copy of the sample sheets, shared by everyone who signs in from it. */
export const sandboxes = pgTable('sandboxes', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: createdAt(),
}, (t) => [index('sandboxes_created_at').on(t.createdAt)]);

export const sessions = pgTable('sessions', {
  /** SHA-256 of the cookie, so reading this table doesn't let anyone in. */
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sandboxId: uuid('sandbox_id').notNull().references(() => sandboxes.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const signInFailures = pgTable('sign_in_failures', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** The email and the address it was tried from. */
  key: text('key').notNull(),
  createdAt: createdAt(),
}, (t) => [index('sign_in_failures_key').on(t.key, t.createdAt)]);

export const sheets = pgTable('sheets', {
  id: uuid('id').primaryKey().defaultRandom(),
  sandboxId: uuid('sandbox_id').notNull().references(() => sandboxes.id, { onDelete: 'cascade' }),
  leadId: uuid('lead_id').notNull().references(() => users.id),
  day: date('day').notNull(),
  project: text('project').notNull(),
  status: text('status').$type<SheetStatus>().notNull().default('open'),
  note: text('note'),
  /** Who was there, from the time clock. */
  people: jsonb('people').$type<Clocked[]>().notNull(),
}, (t) => [index('sheets_sandbox').on(t.sandboxId)]);

export const entries = pgTable('entries', {
  sheetId: uuid('sheet_id').notNull().references(() => sheets.id, { onDelete: 'cascade' }),
  personId: text('person_id').notNull(),
  activityId: text('activity_id').$type<ActivityId>().notNull(),
  minutes: integer('minutes').notNull(),
  version: integer('version').notNull().default(1),
  by: text('by').notNull(),
}, (t) => [primaryKey({ columns: [t.sheetId, t.personId, t.activityId] })]);

/** Changes that were already applied, by the ID the device gave them. */
export const changes = pgTable('changes', {
  sandboxId: uuid('sandbox_id').notNull().references(() => sandboxes.id, { onDelete: 'cascade' }),
  id: uuid('id').notNull(),
  version: integer('version').notNull(),
}, (t) => [primaryKey({ columns: [t.sandboxId, t.id] })]);

export interface EventData {
  person?: string;
  activityId?: ActivityId;
  from?: number;
  to?: number;
  settled?: boolean;
  note?: string;
}

/** Append-only log of what each person did. */
export const events = pgTable('events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sheetId: uuid('sheet_id').notNull().references(() => sheets.id, { onDelete: 'cascade' }),
  actor: text('actor').notNull(),
  kind: text('kind').$type<'opened' | 'changed' | 'sent' | 'approved' | 'returned'>().notNull(),
  data: jsonb('data').$type<EventData>().notNull().default({}),
  /** The device's clock. Only shown, never used to decide who wins. */
  typedAt: timestamp('typed_at', { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index('events_sheet').on(t.sheetId)]);
