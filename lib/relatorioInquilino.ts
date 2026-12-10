import "server-only";
import { contaNoMes, parcelaNoMes, vencimentoContaNoMes } from "@/lib/contas";
import { calcularExtrato, NOME_SIT, type LinhaExtrato } from "@/lib/extrato";
import { INICIO_APP, nomeDoMes, referencia, type Mes } from "@/lib/financeiro";
import { brl, dataBR } from "@/lib/formatar";
import { formatarDoc } from "@/lib/mascaras";
import { acordosDoInquilino } from "@/lib/judiciais";

export type ContaRel = { descricao: string; vencimento: string; valor: number; pagoEm: string | null; valorPago: number | null; atrasada: boolean };
export type RelatorioInq = {
  mes: Mes;
  nomeMes: string;
  aluguel: LinhaExtrato | null;
  contas: ContaRel[];
  atrasos: { descricao: string; valor: number }[];
  historico: LinhaExtrato[];
  parcelasAcordo: { descricao: string; vencimento: string; valor: number; pagoEm: string | null; atrasada: boolean }[];
  aprovadoEm: string | null;
};

/** Relatório do mês do inquilino: aluguel, contas, o que ficou em atraso e o histórico desde dez/2026. */
export async function montarRelatorioInquilino(db: any, dono: string, inq: any, contrato: any, imovel: any, m: Mes, hoje: string): Promise<RelatorioInq> {
  const doc = inq.documento ? formatarDoc(inq.documento, inq.tipo_pessoa === "pj" ? "cnpj" : "cpf") : null;
  const extrato = contrato ? await calcularExtrato(db, dono, contrato, { ...inq, documento: doc }, imovel, INICIO_APP, m, hoje) : null;
  const historico = extrato?.linhas ?? [];
  const ref = referencia(m);
  const aluguel = historico.find((l) => l.vencimento.slice(0, 7) === ref.slice(0, 7)) ?? null;

  const [{ data: contas }, { data: pags }, { data: rel }, { data: pend }] = await Promise.all([
    db.from("contas").select("*").eq("owner_id", dono).eq("inquilino_id", inq.id).eq("origem", "inquilino"),
    db.from("contas_pagamentos").select("conta_id, referencia, pago_em, valor_pago").eq("owner_id", dono).eq("referencia", ref),
    db.from("relatorios_inquilino").select("aprovado_em").eq("inquilino_id", inq.id).eq("referencia", ref).maybeSingle(),
    db.from("pendencias").select("descricao, vencimento, valor, protestado").eq("owner_id", dono).eq("inquilino_id", inq.id).is("pago_em", null).order("vencimento"),
  ]);
  const pago = new Map(((pags ?? []) as any[]).map((p) => [p.conta_id, p]));
  const lista: ContaRel[] = ((contas ?? []) as any[])
    .filter((c) => contaNoMes(c, m))
    .map((c) => {
      const v = vencimentoContaNoMes(c, m);
      const p = pago.get(c.id);
      const pc = parcelaNoMes(c, m);
      return { descricao: `${c.descricao}${pc ? ` (${pc.k}/${pc.n})` : ""}`, vencimento: v, valor: Number(c.valor), pagoEm: p?.pago_em ?? null, valorPago: p ? Number(p.valor_pago) : null, atrasada: !p && v < hoje };
    })
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const acordos = await acordosDoInquilino(db, dono, inq.id, hoje);
  const parcelasAcordo = acordos.flatMap((a) =>
    a.parcelas
      .filter((p) => p.vencimento.slice(0, 7) === ref.slice(0, 7))
      .map((p) => ({ descricao: `Acordo judicial · parcela ${p.numero}/${a.total}`, vencimento: p.vencimento, valor: p.valorPago ?? p.valor, pagoEm: p.recebidaEm, atrasada: !p.recebidaEm && p.vencimento < hoje })),
  );
  const atrasos = [
    ...acordos.flatMap((a) => a.atrasadas.map((p) => ({ descricao: `Acordo judicial · parcela ${p.numero}/${a.total} · venceu ${dataBR(p.vencimento)}`, valor: p.valor }))),
    ...((pend ?? []) as any[]).map((p) => ({ descricao: `${p.descricao}${p.vencimento ? ` · venceu ${dataBR(p.vencimento)}` : ""}${p.protestado ? " · protestado" : ""}`, valor: Number(p.valor) })),
    ...historico.filter((l) => l.situacao === "atrasado").map((l) => ({ descricao: `Aluguel de ${l.referencia.toLowerCase()} (com multa e juros)`, valor: l.valor + l.encargos })),
    ...lista.filter((c) => c.atrasada).map((c) => ({ descricao: c.descricao, valor: c.valor })),
  ];
  return { mes: m, nomeMes: nomeDoMes(m), aluguel, contas: lista, atrasos, historico, parcelasAcordo, aprovadoEm: (rel as any)?.aprovado_em ?? null };
}

/** O relatório em texto, para o e-mail. */
export function textoRelatorio(r: RelatorioInq, nomeInq: string, link: string) {
  const L: string[] = [];
  L.push(`Relatório de ${r.nomeMes} · ${nomeInq}`, "");
  L.push("ALUGUEL");
  if (r.aluguel) L.push(`${brl(r.aluguel.valor)} · vence ${dataBR(r.aluguel.vencimento)} · ${r.aluguel.pagoEm ? `pago em ${dataBR(r.aluguel.pagoEm)} (${brl(r.aluguel.valorPago ?? r.aluguel.valor)})` : NOME_SIT[r.aluguel.situacao]}`);
  else L.push("Sem aluguel neste mês.");
  L.push("", "CONTAS DO MÊS");
  if (r.contas.length === 0) L.push("Nenhuma conta cadastrada.");
  for (const c of r.contas) L.push(`${c.descricao} · ${brl(c.valor)} · ${c.pagoEm ? `paga em ${dataBR(c.pagoEm)}` : c.atrasada ? "EM ATRASO" : `vence ${dataBR(c.vencimento)}`}`);
  if (r.parcelasAcordo.length) {
    L.push("", "ACORDO JUDICIAL");
    for (const p of r.parcelasAcordo) L.push(`${p.descricao} · ${brl(p.valor)} · ${p.pagoEm ? `paga em ${dataBR(p.pagoEm)}` : p.atrasada ? "EM ATRASO" : `vence ${dataBR(p.vencimento)}`}`);
  }
  L.push("", "EM ATRASO");
  if (r.atrasos.length === 0) L.push("Nada em atraso. ✓");
  for (const a of r.atrasos) L.push(`${a.descricao} · ${brl(a.valor)}`);
  L.push("", "HISTÓRICO DO ALUGUEL");
  for (const h of r.historico) L.push(`${h.referencia} · ${brl(h.valorPago ?? h.valor)} · ${NOME_SIT[h.situacao]}${h.pagoEm ? ` (${dataBR(h.pagoEm)})` : ""}`);
  L.push("", `Ver online: ${link}`);
  return L.join("\n");
}
