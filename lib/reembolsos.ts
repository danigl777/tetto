import "server-only";
import { hojeBR, iso } from "@/lib/formatar";

export type ContaOpcao = { id: string; descricao: string; categoria: string | null; valor: number; galpao: string | null; marcada: boolean; deOutro: string | null; doGalpao: boolean };

/** Contas a pagar em vigor, para escolher quais o inquilino reembolsa no boleto. */
export async function contasParaReembolso(db: any, uid: string, inquilinoId: string, imovelId: string | null): Promise<ContaOpcao[]> {
  const h = hojeBR();
  const inicioMes = iso(h.ano, h.mes, 1);
  const [{ data: contas }, { data: galpoes }, { data: contratos }] = await Promise.all([
    db.from("contas").select("*").eq("owner_id", uid).eq("origem", "proprietaria"),
    db.from("imoveis").select("id, nome").eq("owner_id", uid),
    db.from("contratos").select("inquilino_id, inquilinos(nome)").eq("owner_id", uid).eq("ativo", true),
  ]);
  const nomeGalpao = new Map(((galpoes ?? []) as any[]).map((g) => [g.id, g.nome]));
  const nomeInq = new Map(((contratos ?? []) as any[]).map((c) => [c.inquilino_id, (Array.isArray(c.inquilinos) ? c.inquilinos[0] : c.inquilinos)?.nome ?? "outro inquilino"]));
  return ((contas ?? []) as any[])
    // só condomínio e IPTU
    .filter((c) => /condom|iptu/i.test(`${c.categoria ?? ""} ${c.descricao ?? ""}`))
    .filter((c) => (c.repete_mensal ? !c.fim || c.fim >= inicioMes : c.vencimento >= inicioMes))
    .map((c) => ({
      id: c.id,
      descricao: c.descricao,
      categoria: c.categoria ?? null,
      valor: Number(c.valor),
      galpao: c.imovel_id ? nomeGalpao.get(c.imovel_id) ?? null : null,
      marcada: !!c.reembolso && c.inquilino_id === inquilinoId,
      deOutro: c.reembolso && c.inquilino_id && c.inquilino_id !== inquilinoId ? nomeInq.get(c.inquilino_id) ?? "outro inquilino" : null,
      doGalpao: !!imovelId && c.imovel_id === imovelId,
    }))
    .sort((a, b) => Number(b.marcada) - Number(a.marcada) || Number(b.doGalpao) - Number(a.doGalpao) || a.descricao.localeCompare(b.descricao));
}

/** Liga ao inquilino as contas escolhidas (reembolsadas no boleto) e desliga as que foram desmarcadas. */
export async function vincularReembolsos(db: any, uid: string, inquilinoId: string, ids: string[]): Promise<string | null> {
  const { data: atuais, error } = await db.from("contas").select("id").eq("owner_id", uid).eq("inquilino_id", inquilinoId).eq("reembolso", true);
  if (error) return /reembolso/.test(error.message ?? "") ? "Rode a migração 017 no Supabase." : "Não foi possível ler as contas.";
  const tirar = ((atuais ?? []) as any[]).map((a) => a.id).filter((id) => !ids.includes(id));
  if (tirar.length) await db.from("contas").update({ reembolso: false }).in("id", tirar).eq("owner_id", uid);
  if (ids.length) {
    const { error: e2 } = await db.from("contas").update({ reembolso: true, inquilino_id: inquilinoId }).in("id", ids).eq("owner_id", uid).eq("origem", "proprietaria");
    if (e2) return "Não foi possível ligar as contas.";
  }
  return null;
}
