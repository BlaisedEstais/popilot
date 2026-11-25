import {
  type BriefDraft,
  checkBriefDraft,
  idsIn,
  numberWordsIn,
} from '@popilot/core/brief/check.ts';
import { computeBrief } from '@popilot/core/brief/facts.ts';
import { shortName } from '@popilot/core/brief/format.ts';
import { renderFacts } from '@popilot/core/brief/render.ts';
import { keyEvidence, materialize, templateDraft } from '@popilot/core/brief/template.ts';
import { figuresIn } from '@popilot/core/scoring/figures.ts';
import { describe, expect, it } from 'vitest';
import { fixtureState } from '../../fixtures/brief/etats.ts';

const input = fixtureState({ live: false });
const { facts } = computeBrief(input);
const source = renderFacts(facts, input.workspace.demoToday);

/** A valid draft: the template of the morning. */
function draft(change: (d: BriefDraft) => void = () => undefined): BriefDraft {
  const d = structuredClone(templateDraft(facts));
  change(d);
  return d;
}

const problemsOf = (d: BriefDraft) => checkBriefDraft(d, facts, source).problems;

describe('les contrôles du brief par le code', () => {
  it('acceptent le brief du gabarit, et comptent ce qu’ils ont vérifié', () => {
    const result = checkBriefDraft(draft(), facts, source);
    expect(result.problems).toEqual([]);
    expect(result.figures).toBeGreaterThan(20);
    expect(result.ids).toBeGreaterThan(10);
    expect(result.links).toBe(draft().points.length + draft().decisions.length);
  });

  it('refusent un chiffre absent des faits, et une somme calculée par le modèle', () => {
    const invented = problemsOf(
      draft((d) => {
        (d.points[0] as BriefDraft['points'][number]).text = 'Le SSO bloque 412 k€ et 12 comptes.';
      }),
    );
    expect(invented.join('\n')).toContain('« 412 k€ »');
    expect(invented.join('\n')).toContain('« 12 »');
    const summed = problemsOf(
      draft((d) => {
        // 332 736 € + 251 136 € : a sum the facts never give.
        (d.points[1] as BriefDraft['points'][number]).text = 'En tout, 583 872 € bloqués.';
      }),
    );
    expect(summed.join('\n')).toContain('« 583 872 € »');
  });

  it('acceptent un montant arrondi en k€, et un nombre en lettres qui figure dans les faits', () => {
    expect(
      problemsOf(
        draft((d) => {
          (d.points[0] as BriefDraft['points'][number]).text =
            'Le SSO bloque 333 k€ chez trois prospects.';
        }),
      ),
    ).toEqual([]);
    // A number in letters whose value the facts never give.
    const known = new Set(figuresIn(source).map((t) => t.value));
    const absent = Object.entries({ onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30 }).find(
      ([, value]) => !known.has(value),
    );
    expect(absent).toBeDefined();
    const word = absent?.[0] ?? '';
    const words = problemsOf(
      draft((d) => {
        (d.points[0] as BriefDraft['points'][number]).text = `${word} comptes attendent.`;
      }),
    );
    expect(words.join('\n')).toContain(`« ${word} » ne correspond à aucun chiffre des faits`);
  });

  it('refusent un identifiant inconnu, une preuve ou un lien qui n’appartient pas aux faits cités', () => {
    const problems = problemsOf(
      draft((d) => {
        const point = d.points[0] as BriefDraft['points'][number];
        point.text = `${point.text} Voir JAL-999.`;
        point.evidenceIds = ['FB-0001'];
        point.link = 'vue:capacite';
      }),
    );
    expect(problems.join('\n')).toContain('l’identifiant JAL-999 n’apparaît pas dans les faits');
    expect(problems.join('\n')).toContain('cite la preuve FB-0001');
    expect(problems.join('\n')).toContain('renvoie au lien « vue:capacite »');
  });

  it('refusent un fait inconnu ou un fait réservé à l’écran (le coût du jour)', () => {
    const problems = problemsOf(
      draft((d) => {
        (d.decisions[0] as BriefDraft['decisions'][number]).factIds = ['cout', 'inventé'];
      }),
    );
    expect(problems.join('\n')).toContain('cite le fait inconnu « cout »');
    expect(problems.join('\n')).toContain('cite le fait inconnu « inventé »');
  });

  it('exigent les faits obligatoires et le bon nombre de points et de décisions', () => {
    const required = facts.filter((f) => f.required).map((f) => f.id);
    expect(required).toEqual(
      expect.arrayContaining(['emergent:N-001', 'risque:ACC-007', 'ventes:JAL-134', 'capacite']),
    );
    const problems = problemsOf(
      draft((d) => {
        d.points = d.points.filter((p) => !p.factIds.includes('emergent:N-001')).slice(0, 2);
        d.decisions = d.decisions.filter((x) => !x.factIds.includes('emergent:N-001'));
      }),
    );
    expect(problems.join('\n')).toContain('il faut entre 3 et 5 points (tu en as écrit 2)');
    expect(problems.join('\n')).toContain('le fait obligatoire « emergent:N-001 »');
  });

  it('lisent les identifiants et les nombres en lettres d’un texte', () => {
    expect(idsIn('Voir FB-0042, N-001 et JAL-134 (pas O2 ni v2.0.1).')).toEqual([
      'FB-0042',
      'N-001',
      'JAL-134',
    ]);
    expect(numberWordsIn('Deux comptes, dix-sept retours, un client.')).toEqual([
      { word: 'Deux', value: 2 },
    ]);
  });
});

describe('le brief du gabarit', () => {
  it('fait 3 à 5 points et 1 à 3 décisions, et cite tous les faits obligatoires', () => {
    for (const live of [false, true]) {
      const state = computeBrief(fixtureState({ live }));
      const d = templateDraft(state.facts);
      expect(d.points.length).toBeGreaterThanOrEqual(3);
      expect(d.points.length).toBeLessThanOrEqual(5);
      expect(d.decisions.length).toBeGreaterThanOrEqual(1);
      expect(d.decisions.length).toBeLessThanOrEqual(3);
      const cited = new Set([...d.points, ...d.decisions].flatMap((x) => x.factIds));
      for (const f of state.facts.filter((x) => x.required)) expect(cited.has(f.id)).toBe(true);
      const text = renderFacts(state.facts, input.workspace.demoToday);
      expect(checkBriefDraft(d, state.facts, text).problems).toEqual([]);
    }
  });

  it('résout les liens des faits cités et garde 3 preuves au plus par point', () => {
    const { points, decisions } = materialize(templateDraft(facts), facts);
    for (const p of points) {
      expect(p.link.href.startsWith('/')).toBe(true);
      expect(p.evidenceIds.length).toBeLessThanOrEqual(3);
    }
    expect(decisions[0]?.link.href).toBeTruthy();
    const gantt = facts.find((f) => f.id === 'emergent:N-001');
    expect(keyEvidence(gantt as (typeof facts)[number])).toHaveLength(3);
  });

  it('abrège les noms longs des titres', () => {
    expect(shortName('SSO SAML 2.0 (Entra ID, Okta, Google Workspace)')).toBe('SSO SAML 2.0');
    expect(shortName('Gantt v2 : lenteurs, gels et plantages sur les gros plannings')).toBe(
      'Gantt v2',
    );
    expect(shortName('Modèles de projet réutilisables')).toBe('Modèles de projet réutilisables');
  });
});
