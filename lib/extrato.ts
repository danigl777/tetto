import "server-only";
import { contasReembolsadas, valorLocacao } from "@/lib/contas";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cobraNoMes, nomeDoMes, referencia, somarMes, valorComAtraso, vencimentoNoMes, type Mes } from "@/lib/financeiro";

export type LinhaExtrato = {
  referencia: string; // "Novembro de 2026"
  vencimento: string;
  valor: number;
  pagoEm: string | null;
  valorPago: number | null;
  recibo: string | null;
  dias: number; // dias de atraso (pago depois do vencimento, ou em aberto até hoje)
  encargos: number; // multa + juros (cobrados, se pago; devidos até hoje, se em aberto)
  situacao: "pago" | "pago_atraso" | "atrasado" | "a_vencer";
};

export type Extrato = {
  inquilino: string;
  documento: string | null;
  imovel: string;
  periodo: string;
  linhas: LinhaExtrato[];
  totais: { devido: number; pago: number; encargosPagos: number; emAberto: number; emAbertoAtualizado: number; atrasados: number; pagosComAtraso: number };
  multaPct: number | null;
  jurosPct: number | null;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const um = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x) ?? null;

/** Histórico do aluguel de um contrato mês a mês, com pagamentos, atrasos e saldo em aberto. */
export async function calcularExtrato(db: SupabaseClient, uid: string, contrato: any, inq: any, imovel: any, de: Mes, ate: Mes, hojeIso: string): Promise<Extrato> {
  const { data: boletos } = await db
    .from("boletos")
    .select("referencia, vencimento, valor, situacao, baixas(valor_pago, data_pagamento, numero_recibo)")
    .eq("owner_id", uid)
    .eq("contrato_id", contrato.id)
    .gte("referencia", referencia(de))
    .lte("referencia", referencia(ate));
  const reemb = await contasReembolsadas(db, uid);
  const porRef = new Map((boletos ?? []).map((b: any) => [String(b.referencia).slice(0, 10), b]));
  const multa = contrato.multa_percentual != null ? Number(contrato.multa_percentual) : null;
  const juros = contrato.juros_percentual_mes != null ? Number(contrato.juros_percentual_mes) : null;

  const linhas: LinhaExtrato[] = [];
  for (let m = de; referencia(m) <= referencia(ate); m = somarMes(m, 1)) {
    if (!cobraNoMes(contrato, m)) continue;
    const b: any = porRef.get(referencia(m));
    const bx: any = b ? um(b.baixas) : null;
    const venc = b?.vencimento ?? vencimentoNoMes(contrato, m);
    const valor = valorLocacao(contrato, reemb, m, b?.valor ?? contrato.valor);
    if (bx && b?.situacao === "pago") {
      const pago = Number(bx.valor_pago);
      const dias = Math.max(0, Math.round((Date.parse(bx.data_pagamento) - Date.parse(venc)) / 86400000));
      linhas.push({ referencia: nomeDoMes(m), vencimento: venc, valor, pagoEm: bx.data_pagamento, valorPago: pago, recibo: bx.numero_recibo, dias, encargos: r2(Math.max(0, pago - valor)), situacao: dias > 0 ? "pago_atraso" : "pago" });
    } else if (venc < hojeIso) {
      const c = valorComAtraso(valor, venc, hojeIso, multa, juros);
      linhas.push({ referencia: nomeDoMes(m), vencimento: venc, valor, pagoEm: null, valorPago: null, recibo: null, dias: c.dias, encargos: r2(c.multa + c.juros), situacao: "atrasado" });
    } else {
      linhas.push({ referencia: nomeDoMes(m), vencimento: venc, valor, pagoEm: null, valorPago: null, recibo: null, dias: 0, encargos: 0, situacao: "a_vencer" });
    }
  }

  const atrasados = linhas.filter((l) => l.situacao === "atrasado");
  const pagos = linhas.filter((l) => l.valorPago != null);
  return {
    inquilino: inq.nome,
    documento: inq.documento ?? null,
    imovel: imovel?.endereco ?? imovel?.nome ?? "",
    periodo: `${nomeDoMes(de)} a ${nomeDoMes(ate)}`,
    linhas,
    totais: {
      devido: r2(linhas.filter((l) => l.situacao !== "a_vencer").reduce((s, l) => s + l.valor, 0)),
      pago: r2(pagos.reduce((s, l) => s + (l.valorPago ?? 0), 0)),
      encargosPagos: r2(pagos.reduce((s, l) => s + l.encargos, 0)),
      emAberto: r2(atrasados.reduce((s, l) => s + l.valor, 0)),
      emAbertoAtualizado: r2(atrasados.reduce((s, l) => s + l.valor + l.encargos, 0)),
      atrasados: atrasados.length,
      pagosComAtraso: linhas.filter((l) => l.situacao === "pago_atraso").length,
    },
    multaPct: multa,
    jurosPct: juros,
  };
}

export const NOME_SIT = { pago: "Pago em dia", pago_atraso: "Pago com atraso", atrasado: "Em atraso", a_vencer: "A vencer" } as const;
