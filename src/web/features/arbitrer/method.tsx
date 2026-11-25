/** « Comment c'est calculé » : the formulas and rules of the page, in plain French. */

import { CRITERIA } from '@popilot/core/prioritization.ts';
import { velocityText } from '@popilot/core/scoring/rice.ts';
import { CRITERION_HELP, CRITERION_LABEL } from '@popilot/core/scoring/weighted.ts';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Board } from './use-board.ts';

export function MethodCard({ board }: { board: Board }) {
  const [open, setOpen] = useState(false);
  return (
    <Card size="sm">
      <CardHeader>
        <button
          type="button"
          className="flex w-full items-center justify-between text-left"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          <CardTitle>Comment c’est calculé</CardTitle>
          <ChevronDown
            className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </button>
      </CardHeader>
      {open ? (
        <CardContent className="grid gap-4 text-sm md:grid-cols-2">
          <div className="space-y-1.5">
            <h4 className="font-semibold">RICE (Intercom)</h4>
            <p>Score = portée × impact × confiance ÷ effort, calculé par le code.</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>
                Portée : comptes clients distincts ayant un retour sur 90 jours (des comptes, pas
                des messages ; les prospects comptent dans la valeur).
              </li>
              <li>
                Impact : 3 massif, 2 fort, 1 moyen, 0,5 faible, 0,25 minime ; proposé par l’IA avec
                sa justification.
              </li>
              <li>
                Confiance, par une règle : au moins 3 organisations, au moins 2 canaux, un retour
                dans les 30 derniers jours, une estimation fiable (PO, équipe ou story relue). 4
                critères : 100 % ; 3 : 80 % ; sinon 50 %.
              </li>
              <li>
                Effort en points (le PO, puis la story, puis le backlog, puis l’IA), converti en
                semaines d’équipe : {velocityText(board.team)}.
              </li>
            </ul>
          </div>
          <div className="space-y-1.5">
            <h4 className="font-semibold">MoSCoW (DSDM) et capacité</h4>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>
                Proposé par l’IA avec le test de DSDM : « que se passe-t-il si on ne le fait pas ce
                cycle ? ». S’il existe un contournement, même manuel, ce n’est pas un Must (contrôlé
                par le code).
              </li>
              <li>
                Must ≤ 60 % de l’effort du cycle ; environ 20 % gardés en Could comme marge (donc
                Must + Should ≤ 80 %).
              </li>
              <li>
                Au-delà, Boussole propose de repasser en Should les Must les moins bien classés ; le
                PO décide.
              </li>
            </ul>
            <h4 className="pt-2 font-semibold">Score pondéré</h4>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {CRITERIA.map((c) => (
                <li key={c}>
                  {CRITERION_LABEL[c]} : {CRITERION_HELP[c]}
                </li>
              ))}
              <li>
                Score = moyenne des critères pondérée par les curseurs ; un critère encore inconnu
                est écarté (score « partiel »).
              </li>
            </ul>
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <h4 className="font-semibold">Ce que fait l’IA, ce que fait le code</h4>
            <p className="text-muted-foreground">
              L’IA (Claude) propose l’impact, la catégorie MoSCoW, l’alignement aux objectifs, une
              estimation quand il n’y en a pas, trois raisons et ce qui la ferait changer d’avis ;
              elle reçoit les faits calculés et les citations exactes des retours. Le code calcule
              tout le reste, refuse une réponse qui cite un retour inconnu ou un chiffre absent des
              faits, et classe. Un retour marqué « injection » compte dans la portée, jamais dans
              l’urgence. Les chiffres des besoins (comptes, ARR, tendance) sont ceux de la page «
              Besoins », calculés par la même fonction.
            </p>
          </div>
        </CardContent>
      ) : null}
    </Card>
  );
}
