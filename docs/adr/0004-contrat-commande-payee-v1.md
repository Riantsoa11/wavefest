# ADR 004 : Le contrat d'événement « commande-payee.v1 » (TP4)

- **Statut :** accepté
- **Date :** TP4 (intégration et soutenance)
- **Note :** c'est l'« ADR n°3 » demandé par le TP4. Le numéro 003 était déjà pris par l'intégration des 6 contextes, d'où le 004.

## Contexte

Quand une commande est payée, deux autres contextes doivent réagir **sans que la Billetterie les appelle** :

- le **Contrôle d'accès** émet un QR code par billet ;
- la **Notification** envoie l'e-mail de confirmation à l'acheteur.

Il faut un message que les deux comprennent, qui ne fuit pas notre modèle interne et qui puisse évoluer sans casser les consommateurs. Le transport (outbox + relais + broker) garantit une livraison « au moins une fois » : un message peut arriver deux fois.

## Options envisagées

1. **Publier l'événement du domaine tel quel** (`CommandePayee`, avec des objets `Montant`, `Titulaire`, `Formule`…). Rien à écrire, mais chaque consommateur dépend de notre modèle : renommer une classe de la Billetterie casserait le Contrôle d'accès.
2. **Un message minimal** (`commandeId` seulement) : les consommateurs rappellent la Billetterie pour le reste. Le contrat est minuscule, mais on recrée un couplage synchrone (si la Billetterie est indisponible, pas de QR).
3. **Un événement d'intégration dédié et versionné, `CommandePayeeV1`**, en types simples, qui contient tout ce dont les consommateurs ont besoin.

## Décision

**Option 3.** Le contrat est dans `src/fr/wavefest/integration/contrats/CommandePayeeV1.ts`, sur le topic `billetterie.commande-payee.v1`. La traduction domaine → V1 est faite à un seul endroit : `billetterie/infrastructure/outbox/TraducteurEvenements.ts`.

### Pourquoi ces champs ?

| Champ | Type | Pourquoi |
|---|---|---|
| `eventId` | texte | Clé d'idempotence ; c'est aussi l'id du message sur le broker. |
| `commandeId` | texte | Référence pour le support et l'e-mail. |
| `emailAcheteur` | texte | Destinataire de la confirmation (Notification). |
| `nomTitulaire` | texte | « Prénom Nom » du premier titulaire, pour saluer dans l'e-mail. |
| `montantTotalCentimes` | entier | Montant affiché dans l'e-mail. En centimes : jamais de nombre à virgule pour l'argent. |
| `billets[]` | liste | Un élément par billet émis : `billetId`, `typePass`, `jour` (pass 1 jour, sinon `null`), `joursValables`, `titulaire` (prénom, nom, e-mail). |
| `survenuLe` | texte ISO-8601 | Date du paiement, sans ambiguïté de fuseau. |

Écart avec le modèle du cours : les billets WaveFest sont **nominatifs**. Chaque billet porte donc son propre `titulaire` (le Contrôle d'accès vérifie l'identité au portique), et `joursValables` évite au Contrôle d'accès de recalculer la règle « pass 3 jours = 3 jours ».

### Règles d'évolution

- **Ajouter un champ optionnel** : compatible, on reste en V1. Les consommateurs ignorent ce qu'ils ne connaissent pas.
- **Supprimer, renommer un champ ou en changer le sens** (ex. passer le montant en euros) : **nouvelle version** `CommandePayeeV2` sur `billetterie.commande-payee.v2`, publiée **en parallèle** de la V1 jusqu'à ce que tous les consommateurs aient migré.
- La version est dans le nom du topic : un consommateur choisit explicitement la version qu'il écoute.
- Un test vérifie que le contrat ne contient que des types simples (aller-retour JSON) et la liste exacte de ses champs (`tests/tp4/ScenarioBoutEnBout.test.ts`) : un changement involontaire du contrat casse le build.

### Donnée personnelle (RGPD)

Le message contient des données personnelles : e-mail de l'acheteur, nom et e-mail des titulaires.

- Elles ne servent qu'à émettre les QR codes et à envoyer la confirmation ; on n'en ajoute pas d'autres (pas d'adresse, pas de téléphone).
- **Rétention proposée** : les messages de l'outbox et du broker sont purgés **30 jours après publication** ; la table « messages traités » des consommateurs ne garde que les `id`, sans donnée personnelle.
- Les données des titulaires au Contrôle d'accès sont supprimées après le festival (+15 jours, fin des remboursements cashless).
- Ces durées sont **à valider avec l'expert métier**.

### Idempotence et transport

- **Outbox** : la commande payée, ses billets et le message sont écrits dans la même transaction (`PayerCommandeUseCase` → `PublicateurOutbox`). La Billetterie ne parle jamais au broker (vérifié par un test d'architecture).
- **Relais** (`RelaisOutbox`) : il publie les messages en attente dans l'ordre. Si le broker est en panne, il s'arrête et réessaie au passage suivant. S'il plante entre « publié » et « marqué publié », le message est republié.
- **Consommateurs idempotents** : le Contrôle d'accès et la Notification mémorisent l'`id` des messages traités. Un doublon ne crée ni second QR code ni second e-mail.

## Conséquences

**Plus simple :**
- la Billetterie peut refactorer son modèle sans prévenir personne, tant que le traducteur produit la même V1 ;
- un nouveau consommateur (ex. Comptabilité) s'abonne au topic sans toucher à la Billetterie ;
- un broker en panne ne fait perdre aucune commande payée.

**Plus difficile :**
- deux modèles à maintenir (domaine et contrat) et un traducteur entre les deux ;
- cohérence à terme : les QR codes et l'e-mail arrivent « un peu plus tard » que le paiement (quelques secondes), ce que le métier accepte déjà ;
- chaque consommateur doit gérer les doublons ;
- une V2 impose une période où les deux versions sont publiées.
