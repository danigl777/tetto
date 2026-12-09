import "server-only";
import { contaNoMes, parcelaNoMes, valorLocacao, vencimentoContaNoMes } from "@/lib/contas";
import { parcelasDoMes } from "@/lib/judiciais";
import { diasNoMes, hojeBR, iso } from "@/lib/formatar";

const n = (v: any) => (v == null || v === "" ? "" : Number(v).toFixed(2).replace(".", ","));
const d = (v: any) => (v ? String(v).slice(0, 10).split("-").reverse().join("/") : "");
const um = (x: any) => (Array.isArray(x) ? x[0] : x);

/** Planilha com tudo o que está cadastrado e o que o app vai cobrar e pagar nos próximos meses (para conferência e cópia de segurança). */
export async function planilhaConferencia(db: any, uid: string): Promise<(string | number)[][]> {
  const [{ data: cts }, { data: contas }, { data: galpoes }, { data: procs }] = await Promise.all([
    db.from("contratos").select("*, inquilinos(nome), imoveis(nome)").eq("owner_id", uid).order("created_at"),
    db.from("contas").select("*, inquilinos(nome)").eq("owner_id", uid).order("vencimento"),
    db.from("imoveis").select("id, nome").eq("owner_id", uid),
    db.from("processos").select("*, inquilinos(nome)").eq("owner_id", uid),
  ]);
  const galpao = new Map<string, string>(((galpoes ?? []) as any[]).map((g) => [g.id, g.nome]));
  const L: (string | number)[][] = [];

  L.push(["CONTRATOS"]);
  L.push(["Inquilino", "Galpão", "Ativo", "Aluguel base", "Reajuste aplicado", "Início", "Fim", "1º aluguel", "Dia venc.", "Forma", "Envio boleto (dias antes)", "Índice", "Último reajuste", "Mínimo %", "Multa %", "Juros % mês", "Caução", "Obs. reajuste"]);
  for (const c of (cts ?? []) as any[]) {
    L.push([um(c.inquilinos)?.nome ?? "", um(c.imoveis)?.nome ?? "", c.ativo ? "sim" : "não", n(c.valor), n(c.reajuste_valor), d(c.inicio), d(c.fim), d(c.primeiro_aluguel), c.dia_vencimento ?? "", c.forma_pagamento ?? "", c.boleto_envio_dias ?? "", c.indice_reajuste ?? "", d(c.reajuste_base), n(c.reajuste_minimo), n(c.multa_percentual), n(c.juros_percentual_mes), n(c.caucao_valor), c.reajuste_obs ?? ""]);
  }

  L.push([]);
  L.push(["CONTAS A PAGAR"]);
  L.push(["Descrição", "Categoria", "Galpão", "Valor", "1º vencimento", "Repete todo mês", "Parcelas", "Até", "Reembolsada pelo inquilino", "Inquilino", "Lembrete", "Obs."]);
  for (const c of (contas ?? []) as any[]) {
    L.push([c.descricao ?? "", c.categoria ?? "", c.imovel_id ? galpao.get(c.imovel_id) ?? "" : "", n(c.valor), d(c.vencimento), c.repete_mensal ? "sim" : "não", c.parcelas ?? "", d(c.fim), c.reembolso ? "sim" : "não", um(c.inquilinos)?.nome ?? "", c.lembrete === false ? "não" : "sim", c.obs ?? ""]);
  }

  L.push([]);
  L.push(["ACORDOS JUDICIAIS"]);
  L.push(["Inquilino", "Processo", "Valor acordado", "Parcelas", "Obs."]);
  for (const p of (procs ?? []) as any[]) L.push([um(p.inquilinos)?.nome ?? "", p.numero ?? "", n(p.valor_acordado), p.num_parcelas ?? "", p.obs ?? ""]);

  // o que o app vai lançar nos próximos 4 meses
  const h = hojeBR();
  L.push([]);
  L.push(["PRÓXIMOS MESES (o que o app vai lançar sozinho)"]);
  L.push(["Mês", "Tipo", "Descrição", "Galpão", "Vencimento", "Valor"]);
  for (let k = 0; k < 4; k++) {
    const t = h.ano * 12 + (h.mes - 1) + k;
    const m = { ano: Math.floor(t / 12), mes: (t % 12) + 1 };
    const rot = `${String(m.mes).padStart(2, "0")}/${m.ano}`;
    const fim = iso(m.ano, m.mes, diasNoMes(m.ano, m.mes));
    for (const c of ((cts ?? []) as any[]).filter((c) => c.ativo)) {
      const comeca = c.primeiro_aluguel ?? c.inicio;
      if (comeca && comeca > fim) continue;
      if (c.fim && c.fim < iso(m.ano, m.mes, 1)) continue;
      const dia = Math.min(Number(c.dia_vencimento), diasNoMes(m.ano, m.mes));
      L.push([rot, "a receber · aluguel", um(c.inquilinos)?.nome ?? "", um(c.imoveis)?.nome ?? "", d(iso(m.ano, m.mes, dia)), n(valorLocacao(c, (contas ?? []) as any[], m))]);
    }
    for (const p of await parcelasDoMes(db, uid, m)) {
      L.push([rot, "a receber · acordo", `${p.inquilino} (${p.numero === 0 ? "entrada" : `parcela ${p.numero} de ${p.total}`})`, "", d(p.vencimento), n(p.valor)]);
    }
    for (const c of (contas ?? []) as any[]) {
      if (c.origem === "inquilino" || !contaNoMes(c, m)) continue;
      const pc = parcelaNoMes(c, m);
      L.push([rot, c.reembolso ? "a pagar · reembolsada" : "a pagar", `${c.descricao}${pc ? ` (${pc.k} de ${pc.n})` : ""}`, c.imovel_id ? galpao.get(c.imovel_id) ?? "" : "", d(vencimentoContaNoMes(c, m)), n(c.valor)]);
    }
  }
  return L;
}
