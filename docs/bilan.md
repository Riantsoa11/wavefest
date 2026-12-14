# Bilan du projet WaveFest (TP4)

> Brouillon à relire et compléter en groupe avant 16h00.

## 3 choses que nous referions autrement

1. **Penser l'intégration fiable dès le TP3.** Au TP3, la Billetterie publiait ses messages et envoyait l'e-mail directement dans `PayerCommandeUseCase`. Si l'application plantait entre l'enregistrement et la publication, les billets n'arrivaient jamais au Contrôle d'accès. L'outbox du TP4 a corrigé ça, mais il a fallu modifier le cas d'usage et plusieurs tests : nous l'aurions prévu dès le départ.
2. **Écrire les contrats d'événements avant le code.** Le premier langage publié (`BilletEmis`) n'avait ni version ni identifiant de message. Écrire `CommandePayeeV1` et ses règles d'évolution d'abord (ADR 004) aurait évité de le remplacer après coup.
3. **Tester les échecs aussi tôt que le cas nominal.** La première version des remboursements pouvait rembourser deux fois un billet si l'annulation arrivait en double. Ce sont les tests d'échec (doublon, PSP en panne, broker en panne) qui ont fait apparaître ces trous : nous les écririons dès le premier jour.

## Répartition du travail

| Membre | Contribution principale |
|---|---|
| Tsiory ANDRIANASOLOHARISON | à compléter |
| à compléter | à compléter |
| à compléter | à compléter |
| à compléter | à compléter |
