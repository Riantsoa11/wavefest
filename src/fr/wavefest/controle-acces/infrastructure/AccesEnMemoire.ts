import { Acces } from "../application/ControleDAccesUseCases";
import { MessagesTraites } from "../application/EmettreBilletsQrQuandCommandePayee";
import { BilletDAcces, Bracelet } from "../domaine/BilletDAcces";

export class AccesEnMemoire implements Acces {
  private readonly billets_ = new Map<string, BilletDAcces>();
  private readonly bracelets = new Map<string, Bracelet>();
  private compteur = 0;

  async sauverBillet(billet: BilletDAcces): Promise<void> {
    this.billets_.set(billet.billet, billet);
  }

  async billet(billet: string): Promise<BilletDAcces | undefined> {
    return this.billets_.get(billet);
  }

  async billets(): Promise<readonly BilletDAcces[]> {
    return [...this.billets_.values()];
  }

  async sauverBracelet(bracelet: Bracelet): Promise<void> {
    this.bracelets.set(bracelet.id, bracelet);
  }

  async bracelet(bracelet: string): Promise<Bracelet | undefined> {
    return this.bracelets.get(bracelet);
  }

  nouveauBracelet(): string {
    this.compteur += 1;
    return `BRA-${this.compteur}`;
  }
}

export class MessagesTraitesEnMemoire implements MessagesTraites {
  private readonly ids = new Set<string>();

  async marquerSiNouveau(idMessage: string): Promise<boolean> {
    if (this.ids.has(idMessage)) return false;
    this.ids.add(idMessage);
    return true;
  }
}
