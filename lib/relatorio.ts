import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cobraNoMes, nomeDoMes, referencia, vencimentoNoMes, type Mes } from "@/lib/financeiro";
import { contaNoMes, encargosNoMes, somaEncargos, vencimentoContaNoMes } from "@/lib/contas";
import { diasNoMes, iso } from "@/lib/formatar";

/** PIS (0,65%) + COFINS (3%) no regime cumulativo = 3,65% sobre a receita de locação. */
export const ALIQ_PIS = 0.0065;
export const ALIQ_COFINS = 0.03;
export const ALIQ_TOTAL = 0.0365;

export type Entrada = { inquilino: string; imovel: string; referencia: string; pagamento: string; valor: number; recibo: string | null };
export type Saida = { descricao: string; categoria: string | null; vencimento: string | null; pagamento: string; valor: number };
export type Pendente = { tipo: "receber" | "pagar"; descricao: string; vencimento: string; valor: number };

export type DadosMes = {
  mes: string; // YYYY-MM
  nomeMes: string;
  entradas: Entrada[];
  saidas: Saida[];
  pendentes: Pendente[];
  totais: { entradas: number; saidas: number; pis: number; cofins: number; imposto: number; resultado: number; aReceber: number; aPagar: number };
  vencimentoGuia: string; // dia 25 do mês seguinte
  geradoEm: string;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const um = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x) ?? null;

/** Junta tudo o que entrou e saiu no mês (pela data do pagamento) e o que ficou em aberto. */
export async function calcularMes(db: SupabaseClient, uid: string, m: Mes): Promise<DadosMes> {
  const ini = iso(m.ano, m.mes, 1);
  const fim = iso(m.ano, m.mes, diasNoMes(m.ano, m.mes));
  const ref = referencia(m);

  const [{ data: baixas }, { data: pags }, { data: contratos }, { data: boletos }, { data: contas }, { data: pagsRef }, { data: pends }, { data: parcJud }, { data: parcAbertas }] = await Promise.all([
    db
      .from("baixas")
      .select("valor_pago, data_pagamento, numero_recibo, boletos(referencia, contratos(inquilinos(nome), imoveis(nome, endereco)))")
      .eq("owner_id", uid)
      .gte("data_pagamento", ini)
      .lte("data_pagamento", fim)
      .order("data_pagamento"),
    db.from("contas_pagamentos").select("valor_pago, pago_em, referencia, contas(descricao, categoria, vencimento, repete_mensal)").eq("owner_id", uid).gte("pago_em", ini).lte("pago_em", fim).order("pago_em"),
    db.from("contratos").select("*, inquilinos(nome)").eq("owner_id", uid).eq("ativo", true),
    db.from("boletos").select("contrato_id, situacao").eq("owner_id", uid).eq("referencia", ref),
    db.from("contas").select("*").eq("owner_id", uid),
    db.from("contas_pagamentos").select("conta_id").eq("owner_id", uid).eq("referencia", ref),
    // pendências de antes do app quitadas no mês (sem a migração 012, vem vazio)
    db.from("pendencias").select("descricao, valor_pago, valor, pago_em, inquilinos(nome)").eq("owner_id", uid).gte("pago_em", ini).lte("pago_em", fim).order("pago_em"),
    // parcelas de acordo judicial recebidas no mês: contam como receita (PIS/COFINS)
    db.from("parcelas_judiciais").select("*, processos(numero, num_parcelas, inquilinos(nome))").eq("owner_id", uid).gte("recebida_em", ini).lte("recebida_em", fim),
    db.from("parcelas_judiciais").select("numero, vencimento, valor, processos(num_parcelas, inquilinos(nome))").eq("owner_id", uid).gte("vencimento", ini).lte("vencimento", fim).is("recebida_em", null),
  ]);

  const entradas: Entrada[] = (baixas ?? []).map((b: any) => {
    const bol: any = um(b.boletos);
    const c: any = um(bol?.contratos);
    const refTxt = bol?.referencia ? nomeDoMes({ ano: Number(bol.referencia.slice(0, 4)), mes: Number(bol.referencia.slice(5, 7)) }) : "";
    return {
      inquilino: um<any>(c?.inquilinos)?.nome ?? "Inquilino",
      imovel: um<any>(c?.imoveis)?.endereco ?? um<any>(c?.imoveis)?.nome ?? "",
      referencia: refTxt,
      pagamento: b.data_pagamento,
      valor: Number(b.valor_pago),
      recibo: b.numero_recibo ?? null,
    };
  });

  for (const p of (pends ?? []) as any[]) {
    entradas.push({
      inquilino: um<any>(p.inquilinos)?.nome ?? "Inquilino",
      imovel: "",
      referencia: `Pendência · ${p.descricao}`,
      pagamento: p.pago_em,
      valor: Number(p.valor_pago ?? p.valor),
      recibo: null,
    });
  }
  for (const p of (parcJud ?? []) as any[]) {
    const pr: any = um(p.processos);
    entradas.push({
      inquilino: um<any>(pr?.inquilinos)?.nome ?? "Inquilino",
      imovel: pr?.numero ? `Processo ${pr.numero}` : "",
      referencia: p.numero === 0 ? "Acordo judicial · entrada" : `Acordo judicial · ${p.numero} de ${pr?.num_parcelas ?? p.numero}`,
      pagamento: p.recebida_em,
      valor: Number(p.valor_pago ?? p.valor),
      recibo: null,
    });
  }
  entradas.sort((a, b) => (a.pagamento ?? "").localeCompare(b.pagamento ?? ""));

  const saidas: Saida[] = (pags ?? []).map((p: any) => {
    const c: any = um(p.contas);
    return {
      descricao: c?.descricao ?? "Conta",
      categoria: c?.categoria ?? null,
      vencimento: c ? vencimentoContaNoMes(c, { ano: Number(p.referencia.slice(0, 4)), mes: Number(p.referencia.slice(5, 7)) }) : null,
      pagamento: p.pago_em,
      valor: Number(p.valor_pago),
    };
  });

  const pagos = new Set((boletos ?? []).filter((b: any) => b.situacao === "pago").map((b: any) => b.contrato_id));
  const contasPagas = new Set((pagsRef ?? []).map((p: any) => p.conta_id));
  const pendentes: Pendente[] = [
    ...(contratos ?? [])
      .filter((c: any) => cobraNoMes(c, m) && !pagos.has(c.id))
      .map((c: any) => ({ tipo: "receber" as const, descricao: `Aluguel · ${c.inquilinos?.nome ?? "Inquilino"}`, vencimento: vencimentoNoMes(c, m), valor: Number(c.valor) + somaEncargos(encargosNoMes(contas ?? [], c.inquilino_id, m)) })),
    ...(contas ?? [])
      .filter((c: any) => c.origem !== "inquilino" && contaNoMes(c, m) && !contasPagas.has(c.id))
      .map((c: any) => ({ tipo: "pagar" as const, descricao: c.descricao, vencimento: vencimentoContaNoMes(c, m), valor: Number(c.valor) })),
    ...((parcAbertas ?? []) as any[]).map((p) => {
      const pr: any = um(p.processos);
      return { tipo: "receber" as const, descricao: `Acordo judicial ${p.numero === 0 ? "entrada" : `${p.numero}/${pr?.num_parcelas ?? p.numero}`} · ${um<any>(pr?.inquilinos)?.nome ?? "Inquilino"}`, vencimento: p.vencimento, valor: Number(p.valor) };
    }),
  ].sort((a, b) => a.vencimento.localeCompare(b.vencimento));

  const tEntradas = r2(entradas.reduce((s, e) => s + e.valor, 0));
  const tSaidas = r2(saidas.reduce((s, e) => s + e.valor, 0));
  const pis = r2(tEntradas * ALIQ_PIS);
  const cofins = r2(tEntradas * ALIQ_COFINS);
  const imposto = r2(tEntradas * ALIQ_TOTAL);
  const seg = m.mes === 12 ? { ano: m.ano + 1, mes: 1 } : { ano: m.ano, mes: m.mes + 1 };

  return {
    mes: `${m.ano}-${String(m.mes).padStart(2, "0")}`,
    nomeMes: nomeDoMes(m),
    entradas,
    saidas,
    pendentes,
    totais: {
      entradas: tEntradas,
      saidas: tSaidas,
      pis,
      cofins,
      imposto,
      resultado: r2(tEntradas - tSaidas - imposto),
      aReceber: r2(pendentes.filter((p) => p.tipo === "receber").reduce((s, p) => s + p.valor, 0)),
      aPagar: r2(pendentes.filter((p) => p.tipo === "pagar").reduce((s, p) => s + p.valor, 0)),
    },
    vencimentoGuia: iso(seg.ano, seg.mes, 25),
    geradoEm: new Date().toISOString(),
  };
}
