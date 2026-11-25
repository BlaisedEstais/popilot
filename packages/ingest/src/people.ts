/**
 * The people the sources name (senders and recipients of the mails, requesters of the tickets,
 * authors of the comments and notes, senders quoted in a forward or a reply): their names are
 * masked wherever they appear, along with their first names in a greeting or a signature.
 * Organizational senders (« Support Jalon », « Service achats Ardanel ») are not people. Pure.
 */

/** A person known from the sources. */
export interface Person {
  /** Full name as written (« Gwenaël Le Floch »). */
  fullName: string;
  /** First name (« Gwenaël »). */
  firstName: string;
  /** Last name (« Le Floch »). */
  lastName: string;
}

/** Words that mark a sender as a team or a company, not a person. */
const ORGANIZATION_WORDS = new Set(
  [
    'support',
    'service',
    'services',
    'équipe',
    'equipe',
    'facturation',
    'comptabilité',
    'comptabilite',
    'compta',
    'contact',
    'rédaction',
    'redaction',
    'médias',
    'medias',
    'direction',
    'secrétariat',
    'secretariat',
    'accueil',
    'administration',
    'achats',
    'finances',
    'mandatement',
    'commercial',
    'ventes',
    'info',
    'noreply',
    'no-reply',
    'newsletter',
    'jalon',
    'partenaires',
    'groupe',
    'société',
    'societe',
  ].map((w) => w.toLowerCase()),
);

/** Particles of last names (« Le Floch », « de La Tour »). */
const PARTICLES = new Set(['de', 'du', 'des', 'le', 'la', "d'", 'd’', 'van', 'von', 'di', 'da']);

const NAME_WORD = /^[A-ZÀ-ÖØ-Þ][\p{L}'’-]*$/u;

/** True when a display name looks like the name of a person (two to four words, no team word). */
export function looksLikePersonName(name: string): boolean {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean === '' || /[\d@<>()|/]/.test(clean) || clean.includes(' - ')) return false;
  const words = clean.split(' ');
  if (words.length < 2 || words.length > 4) return false;
  if (words.some((w) => ORGANIZATION_WORDS.has(w.toLowerCase()))) return false;
  const first = words[0] as string;
  if (!NAME_WORD.test(first)) return false;
  return words.slice(1).every((w) => NAME_WORD.test(w) || PARTICLES.has(w.toLowerCase()));
}

/** Splits a full name into first and last name (the first word is the first name). */
export function splitName(fullName: string): Person {
  const clean = fullName.trim().replace(/\s+/g, ' ');
  const at = clean.indexOf(' ');
  return { fullName: clean, firstName: clean.slice(0, at), lastName: clean.slice(at + 1) };
}

/** Collects the people named by the sources, without doubles. */
export class PeopleDirectory {
  private readonly byName = new Map<string, Person>();

  /** Adds a display name, if it looks like a person. */
  add(name: string | null | undefined): void {
    if (!name || !looksLikePersonName(name)) return;
    const person = splitName(name);
    const key = person.fullName.toLowerCase();
    if (!this.byName.has(key)) this.byName.set(key, person);
  }

  /** The people, longest names first (so that « Hélène Vidal » is masked before « Vidal »). */
  list(): Person[] {
    return [...this.byName.values()].sort(
      (a, b) => b.fullName.length - a.fullName.length || a.fullName.localeCompare(b.fullName),
    );
  }
}
