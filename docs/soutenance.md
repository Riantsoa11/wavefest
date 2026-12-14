# Soutenance TP4 · 15 minutes (10 min + 5 min de questions)

> Plan à répartir entre les membres : chacun présente une partie et doit pouvoir répondre sur toutes.

| Durée | Partie | Ce qu'on montre | Qui |
|---|---|---|---|
| 1 min | Le contexte et le core domain | WaveFest, 40 000 festivaliers par jour. Core : Billetterie (vagues, quotas) et Revente plafonnée. | à compléter |
| 2 min | Context Map et frontières | 6 contextes + Notification ; OHS + PL depuis la Billetterie, ACL face au PSP, Conformist pour l'e-mail, Partnership Contrôle d'accès ↔ Cashless. Le mot « billet » change de sens selon le contexte. | à compléter |
| 2 min | Agrégats et invariants | `GrilleTarifaire`, `Commande`, `Billet` ; R1 à R6 dans le domaine ; « un billet n'est jamais remboursé deux fois ». | à compléter |
| 3 min | Démo | `npx vitest run tests/tp4/ScenarioBoutEnBout.test.ts` : achat → outbox → broker en panne → relais → doublon → 2 QR, 1 e-mail ; annulation reçue deux fois → un seul remboursement. | à compléter |
| 1 min | Un choix difficile | ADR 004 : un événement d'intégration versionné plutôt que publier notre modèle interne. | à compléter |
| 1 min | Bilan | Les 3 points de `docs/bilan.md`. | à compléter |

## Réponses préparées aux questions du jury

**Pourquoi la Billetterie est-elle votre core domain ?**
C'est là que WaveFest gagne de l'argent et se différencie : vente en vagues à prix croissant, quotas, revente plafonnée contre le marché noir. Les règles changent chaque édition. Le paiement ou l'e-mail, eux, sont des problèmes génériques qu'on achète.

**Que se passe-t-il si le relais plante juste après avoir publié, avant de marquer le message ?**
Le message est encore « en attente » dans l'outbox : il sera republié au passage suivant. C'est la garantie « au moins une fois ». C'est pour ça que les consommateurs sont idempotents : le Contrôle d'accès et la Notification mémorisent l'id du message et ignorent le doublon (test : `ConsommateursIdempotents.test.ts`).

**Pourquoi ne pas appeler directement le Contrôle d'accès depuis PayerCommande ?**
Couplage temporel : si le Contrôle d'accès est indisponible, le paiement échouerait alors que le client a payé. Couplage de modèle : la Billetterie devrait connaître le modèle du Contrôle d'accès. Avec l'événement, la Billetterie annonce un fait et ne sait pas qui écoute ; un test d'architecture interdit même l'appel direct.

**Votre agrégat GrilleTarifaire tiendra-t-il 5 000 achats par minute ?**
Non, pas tel quel : c'est un seul agrégat pour toute l'édition, donc un point de contention (verrou à chaque réservation). C'est un compromis assumé : le quota est partagé par toutes les commandes, il doit rester cohérent pour ne jamais survendre et basculer de vague au bon moment (ADR 002). Pistes si la charge l'exige : un agrégat par vague, ou des compteurs de quota découpés par lot. On le vérifierait avec un test de charge avant de changer le modèle.

**Si le PSP change demain, quels fichiers modifiez-vous ?**
Seulement les ACL : `billetterie/infrastructure/psp/PspPaiementAdapter.ts`, `cashless/infrastructure/psp/PspCashlessAdapter.ts`, `remboursements/infrastructure/psp/PspRemboursementAdapter.ts`. Aucun domaine ni cas d'usage. Un test d'architecture vérifie que le vocabulaire du PSP (`succeeded`, `payment_intent`…) ne sort pas de ces dossiers.

**Comment ajouter un champ à CommandePayeeV1 sans casser les consommateurs ?**
On l'ajoute en optionnel : c'est compatible, on reste en V1, les consommateurs ignorent ce qu'ils ne connaissent pas. Renommer ou supprimer un champ impose une V2 sur un nouveau topic, publiée en parallèle de la V1 le temps que tout le monde migre (ADR 004).

**Et si le broker tombe en panne ?**
Le paiement réussit quand même : le message est dans l'outbox. Le relais s'arrête, garde l'ordre et republie au redémarrage (test : `RelaisOutbox.test.ts`).

**Et si le PSP échoue pendant les remboursements ?**
La saga réessaie jusqu'à 3 fois par billet. Ensuite le dossier passe « à traiter à la main » sans bloquer les autres billets, et le support peut le relancer. La même annulation reçue deux fois ne rembourse qu'une fois (test : `SagaAnnulationConcert.test.ts`).
