/** The words and colors of Jalon's screens: statuses, roles, plans, lots, dates. */
import type { Member, TaskStatus } from './types.ts';

export const STATUS: Record<
  TaskStatus,
  { label: string; tone: 'neutral' | 'info' | 'danger' | 'success' }
> = {
  todo: { label: 'À faire', tone: 'neutral' },
  in_progress: { label: 'En cours', tone: 'info' },
  blocked: { label: 'Bloquée', tone: 'danger' },
  done: { label: 'Terminée', tone: 'success' },
};

export const ROLE: Record<Member['role'], string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  member: 'Membre',
  guest: 'Invité',
};

/** A color per lot (swimlane) of the planning, and per project. */
export const LOT_COLORS = [
  '#1baf7a',
  '#2a78d6',
  '#eb6834',
  '#6250d6',
  '#eda100',
  '#008300',
  '#e34948',
];

export function lotColor(lots: readonly string[], lot: string | null): string {
  if (lot === null) return '#5b6478';
  const i = lots.indexOf(lot);
  return LOT_COLORS[Math.max(0, i) % LOT_COLORS.length] ?? '#1baf7a';
}

export const PROJECT_COLORS: Record<string, string> = {
  '9101': '#1baf7a',
  '9102': '#2a78d6',
  '9103': '#eb6834',
  '9104': '#6250d6',
  '9105': '#e34948',
  '9106': '#eda100',
  '9107': '#8a8fa3',
};

export function projectColor(id: string): string {
  return PROJECT_COLORS[id] ?? '#1baf7a';
}

const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const DAY_YEAR = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const LONG = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

function utc(date: string): Date {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`);
}

/** « 27 nov. » (with the year when it is not 2026). */
export function shortDate(date: string): string {
  return date.startsWith('2026') ? DAY.format(utc(date)) : DAY_YEAR.format(utc(date));
}

/** « vendredi 27 novembre ». */
export function longDate(date: string): string {
  return LONG.format(utc(date));
}

/** Days from `a` to `b`. */
export function daysBetween(a: string, b: string): number {
  return Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000);
}

export function addDays(date: string, days: number): string {
  return new Date(utc(date).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

/** Initials of a name, for an avatar. */
export function memberById(members: readonly Member[], id: string | null): Member | undefined {
  return id === null ? undefined : members.find((m) => m.id === id);
}
