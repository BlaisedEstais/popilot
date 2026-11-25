/** The modes of the model calls, as the header and Réglages name and explain them. */

/** How each mode of the model calls is named and explained, everywhere in the app. */
export const MODE_INFO = {
  live: {
    label: 'Appels réels',
    hint: 'Chaque appel part au modèle (Claude) et compte dans le journal des coûts.',
  },
  hybrid: {
    label: 'Hybride',
    hint: 'Les réponses enregistrées sont rejouées (démo identique, rapide, sans coût) ; une demande imprévue part au modèle, en appel réel compté.',
  },
  replay: {
    label: 'Rejeu',
    hint: 'Réponses enregistrées seulement : aucun appel au modèle, aucun coût ; une demande imprévue n’a pas de réponse.',
  },
  record: {
    label: 'Enregistrement',
    hint: 'Appels réels au modèle, chaque réponse enregistrée pour le rejeu (choisi au démarrage).',
  },
} as const;
