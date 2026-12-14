/**
 * Noms des topics : ils font partie du contrat publié. La version est dans le nom :
 * une évolution incompatible crée un nouveau topic (…v2), publié en parallèle du v1.
 */
export const Topics = {
  COMMANDE_PAYEE_V1: "billetterie.commande-payee.v1",
  TITULAIRE_CHANGE_V1: "billetterie.titulaire-change.v1",
  LINE_UP_PUBLIE_V1: "programmation.line-up-publie.v1",
  CONCERT_ANNULE_V1: "programmation.concert-annule.v1",
  BILLET_REVENDU_V1: "revente.billet-revendu.v1",
  CAMPAGNE_OUVERTE_V1: "remboursements.campagne-ouverte.v1",
  BILLET_ECHANGE_V1: "controle-acces.billet-echange-contre-bracelet.v1",
} as const;

export type Topic = (typeof Topics)[keyof typeof Topics];
