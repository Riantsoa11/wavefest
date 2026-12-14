import { beforeEach, describe, expect, it } from "vitest";
import { HorlogeFixe } from "../../src/fr/wavefest/billetterie/infrastructure/horloge/Horloges";
import { OutboxEnMemoire } from "../../src/fr/wavefest/billetterie/infrastructure/outbox/Outbox";
import { RelaisOutbox } from "../../src/fr/wavefest/billetterie/infrastructure/outbox/RelaisOutbox";
import { Topics } from "../../src/fr/wavefest/integration/contrats/Topics";
import { BrokerEnMemoire } from "../../src/fr/wavefest/integration/messagerie/Broker";

const MAINTENANT = new Date("2027-03-01T10:00:00Z");

describe("TP4 · Outbox et relais", () => {
  let outbox: OutboxEnMemoire;
  let broker: BrokerEnMemoire;
  let relais: RelaisOutbox;

  const ecrire = (id: string) =>
    outbox.ajouter({ id, topic: Topics.COMMANDE_PAYEE_V1, contenu: { eventId: id }, creeLe: MAINTENANT });

  beforeEach(() => {
    outbox = new OutboxEnMemoire();
    broker = new BrokerEnMemoire();
    relais = new RelaisOutbox(outbox, broker, new HorlogeFixe(MAINTENANT));
  });

  it("le relais publie les messages en attente une seule fois", async () => {
    ecrire("evt-1");
    ecrire("evt-2");

    expect(await relais.publierEnAttente()).toBe(2);
    expect(await relais.publierEnAttente()).toBe(0);
    expect(broker.historique().map((m) => m.id)).toEqual(["evt-1", "evt-2"]);
    expect(outbox.enAttente()).toHaveLength(0);
    expect(outbox.tous().every((m) => m.publieLe?.getTime() === MAINTENANT.getTime())).toBe(true);
  });

  it("broker en panne : le message reste en attente, puis part au passage suivant", async () => {
    ecrire("evt-1");
    broker.tomberEnPanne();

    expect(await relais.publierEnAttente()).toBe(0);
    expect(outbox.enAttente().map((m) => m.id)).toEqual(["evt-1"]); // rien n'est perdu

    broker.redemarrer();
    expect(await relais.publierEnAttente()).toBe(1);
    expect(broker.historique().map((m) => m.id)).toEqual(["evt-1"]);
  });

  it("après une panne, les messages repartent dans l'ordre d'écriture", async () => {
    broker.tomberEnPanne();
    ecrire("evt-1");
    ecrire("evt-2");
    await relais.publierEnAttente();
    ecrire("evt-3");

    broker.redemarrer();
    await relais.publierEnAttente();
    expect(broker.historique().map((m) => m.id)).toEqual(["evt-1", "evt-2", "evt-3"]);
  });

  it("le message garde le même id à chaque publication : c'est la clé d'idempotence", async () => {
    ecrire("evt-1");
    await relais.publierEnAttente();
    expect(broker.historique()[0]).toMatchObject({ id: "evt-1", topic: "billetterie.commande-payee.v1" });
  });
});
