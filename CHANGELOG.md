# Changelog

## [Non publié] · TP4 · Intégration fiable
### Ajouté
- Contrat d'événement `CommandePayeeV1` (topic `billetterie.commande-payee.v1`) et `ConcertAnnuleV1`, en types simples et versionnés ; ADR 004.
- Broker en mémoire avec enveloppes (id, topic), panne simulée et redistribution des doublons.
- Outbox de la Billetterie (`PublicateurOutbox`, `RelaisOutbox`, `TraducteurEvenements`) : aucun message perdu si le broker tombe.
- Contrôle d'accès : émission d'un QR code par billet, consommateur idempotent.
- Contexte Notification (generic) : e-mail de confirmation, consommateur idempotent, Conformist avec le prestataire.
- Saga d'annulation de concert (`SagaAnnulationConcert`) : idempotente, 3 essais par billet, traitement manuel, relance par le support.
- PSP simulé qui refuse 1 remboursement sur 5 (générateur injectable pour des tests reproductibles).
- Tests TP4 (`tests/tp4`) : relais, doublons, saga, scénario de bout en bout ; tests d'architecture TP4.
- `docs/bilan.md` et `docs/soutenance.md`.
### Modifié
- `PayerCommandeUseCase` écrit dans l'outbox au lieu de publier les billets et d'envoyer l'e-mail.
- Le bus devient une façade typée au-dessus du broker ; le message `BilletEmis` est remplacé par `CommandePayeeV1`.

## [Non publié] · Intégration des bounded contexts
### Ajouté
- Contextes Revente, Contrôle d'accès, Cashless, Programmation et Remboursements, chacun avec son domaine et ses tests.
- Langage publié et bus d'événements, Open Host Service de la Billetterie, ACL PSP par contexte, Conformist e-mail.
- Composition root `Festival.ts` et scénario d'intégration de bout en bout.
- Tests d'architecture étendus aux 6 contextes ; ADR 003.
### Modifié
- Billetterie : jours de validité des pass (pass 1 jour = un jour choisi), billet remboursé, publication des événements, confirmation d'achat par e-mail.
- Tests de la Billetterie déplacés dans `tests/billetterie/`.

## [Non publié] · TP3
### Ajouté
- Contexte Billetterie en TypeScript (architecture hexagonale) : agrégats GrilleTarifaire, Commande, Billet.
- Règles R1 à R6 dans le domaine, avec tests nommés par règle et cas limites.
- Cas d'usage : AcheterPass, PayerCommande, ExpirerCommandes, ChangerTitulaire, MettreEnRevente.
- ACL du PSP (PspPaiementAdapter) et tests d'architecture.
- ADR 002, glossaire terme → classe, README.

## TP2
- Context Map, canvas Billetterie, ADR 001 (Revente séparée), processus achat et annulation.

## TP1
- Event Storming, sous-domaines, glossaire, hotspots.
