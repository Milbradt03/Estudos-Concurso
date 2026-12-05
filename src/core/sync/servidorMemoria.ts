import type { LinhaRemota, Remoto } from './motor';

/** Servidor em memória com a mesma regra do gatilho SQL (supabase/schema.sql). Usado nos testes. */
export class ServidorMemoria implements Remoto {
  linhas = new Map<string, LinhaRemota>();
  private relogio = 0;

  private carimbo() {
    this.relogio++;
    return new Date(Date.UTC(2030, 0, 1) + this.relogio).toISOString();
  }

  async enviar(linhas: LinhaRemota[]) {
    for (const l of linhas) {
      const k = `${l.tabela}/${l.id}`;
      const atual = this.linhas.get(k);
      if (atual && (l.atualizado_em < atual.atualizado_em || (l.atualizado_em === atual.atualizado_em && l.versao <= atual.versao))) continue;
      this.linhas.set(k, { ...structuredClone(l), servidor_em: this.carimbo() });
    }
  }

  async receber(desde: string | null, limite: number) {
    return [...this.linhas.values()].filter((l) => !desde || l.servidor_em! > desde)
      .sort((a, b) => a.servidor_em!.localeCompare(b.servidor_em!)).slice(0, limite).map((l) => structuredClone(l));
  }

  /** Simula outro aparelho alterando um registro na nuvem. */
  async alterarComoOutroAparelho(tabela: string, id: string, mudancas: Record<string, unknown>, atualizado_em: string) {
    const atual = this.linhas.get(`${tabela}/${id}`)!;
    const versao = atual.versao + 1;
    await this.enviar([{ ...atual, dados: { ...atual.dados, ...mudancas, atualizado_em, versao, dispositivo_origem: 'outro' }, atualizado_em, versao, dispositivo_origem: 'outro', excluido_em: (mudancas.excluido_em as string | null | undefined) ?? atual.excluido_em }]);
  }
}
