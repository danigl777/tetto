"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { diasNoMes, iso } from "@/lib/formatar";

type R = { ok: true; id?: string } | { erro: string };
const dataOk = (d?: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
const r2 = (n: number) => Math.round(n * 100) / 100;
const dica = (e: { message?: string } | null) => {
  const m = e?.message ?? "";
  if (/comissionados|valor_total|comissao_pagos|imposto_|vendas_irpj/.test(m)) return " Rode a migração 016 no Supabase.";
  return /vendas/.test(m) ? " Rode a migração 015 no Supabase." : "";
};
export type Comissionado = { nome: string; pct: number };
const pct = (v?: number | null) => (v != null && v >= 0 && v <= 100 ? Math.round(v * 1000) / 1000 : null);

function atualizar() {
  revalidatePath("/vendas");
  revalidatePath("/impostos");
  revalidatePath("/painel");
}

export type DadosVenda = {
  id?: string;
  descricao: string;
  comprador?: string | null;
  totalParcelas?: number | null;
  comissaoPct?: number | null;
  comissionado?: string | null;
  valorTotal?: number | null;
  comissionados?: Comissionado[];
  aliquotaPct?: number | null;
  obs?: string | null;
  // só ao cadastrar: as parcelas que ainda faltam
  restantes?: { primeiroNumero: number; quantidade: number; valor: number; primeiroVencimento: string } | null;
};

export async function salvarVenda(d: DadosVenda): Promise<R> {
  const { db, uid } = await contexto();
  if (!d.descricao?.trim()) return { erro: "Dê um nome para a venda (ex.: Terreno Rua X)." };
  const linha = {
    owner_id: uid,
    descricao: d.descricao.trim().slice(0, 200),
    comprador: d.comprador?.trim() || null,
    total_parcelas: d.totalParcelas && d.totalParcelas > 0 ? Math.round(d.totalParcelas) : null,
    comissao_pct: pct(d.comissaoPct),
    comissionado: d.comissionado?.trim() || null,
    aliquota_pct: pct(d.aliquotaPct),
    obs: d.obs?.trim() || null,
    valor_total: d.valorTotal && d.valorTotal > 0 ? r2(d.valorTotal) : null,
    comissionados: (d.comissionados ?? []).filter((c) => c.nome?.trim()).slice(0, 6).map((c) => ({ nome: c.nome.trim().slice(0, 80), pct: pct(c.pct) ?? 0 })),
  };
  const somaSplit = linha.comissionados.reduce((t, c) => t + c.pct, 0);
  if (linha.comissionados.length && Math.abs(somaSplit - 100) > 0.01) return { erro: `A divisão da comissão precisa somar 100% (está em ${String(somaSplit).replace(".", ",")}%).` };
  const r = d.restantes;
  if (r) {
    if (!(r.quantidade >= 1 && r.quantidade <= 360)) return { erro: "Informe quantas parcelas faltam." };
    if (!(r.valor > 0)) return { erro: "Informe o valor da parcela." };
    if (!dataOk(r.primeiroVencimento)) return { erro: "Informe o vencimento da próxima parcela." };
  }
  let id = d.id;
  if (id) {
    const { error } = await db.from("vendas").update(linha).eq("id", id).eq("owner_id", uid);
    if (error) return { erro: "Não foi possível salvar." + dica(error) };
    // comissão nova vale para as parcelas cuja comissão ainda não foi paga
    if (linha.comissao_pct != null) {
      const { data: ps } = await db.from("vendas_parcelas").select("id, valor, valor_pago, comissao_pagos").eq("venda_id", id).eq("owner_id", uid).is("comissao_paga_em", null);
      for (const p of (ps ?? []) as any[]) {
        if (p.comissao_pagos && Object.keys(p.comissao_pagos).length) continue;
        await db.from("vendas_parcelas").update({ comissao_valor: r2(Number(p.valor_pago ?? p.valor) * (linha.comissao_pct / 100)) }).eq("id", p.id).eq("owner_id", uid);
      }
    }
  } else {
    const { data, error } = await db.from("vendas").insert(linha).select("id").single();
    if (error || !data) return { erro: "Não foi possível salvar." + dica(error) };
    id = data.id;
  }
  if (r && id) {
    const ini = Math.max(1, Math.round(r.primeiroNumero || 1));
    const dia = Number(r.primeiroVencimento.slice(8, 10));
    let ano = Number(r.primeiroVencimento.slice(0, 4)), mes = Number(r.primeiroVencimento.slice(5, 7));
    const parcelas = [];
    for (let k = 0; k < Math.round(r.quantidade); k++) {
      parcelas.push({
        owner_id: uid,
        venda_id: id,
        numero: ini + k,
        vencimento: iso(ano, mes, Math.min(dia, diasNoMes(ano, mes))),
        valor: r2(r.valor),
        comissao_valor: linha.comissao_pct != null ? r2(r.valor * (linha.comissao_pct / 100)) : null,
      });
      mes++;
      if (mes > 12) { mes = 1; ano++; }
    }
    const { error } = await db.from("vendas_parcelas").upsert(parcelas, { onConflict: "venda_id,numero" });
    if (error) return { erro: "A venda foi salva, mas as parcelas não." + dica(error) };
  }
  atualizar();
  return { ok: true, id };
}

export async function excluirVenda(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { data: ps } = await db.from("vendas_parcelas").select("comprovante_path").eq("venda_id", id).eq("owner_id", uid);
  const { error } = await db.from("vendas").delete().eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível apagar." };
  const paths = ((ps ?? []) as any[]).map((p) => p.comprovante_path).filter(Boolean);
  if (paths.length) await db.storage.from("arquivos").remove(paths);
  atualizar();
  return { ok: true };
}

export async function baixarParcelaVenda(id: string, valorPago: number, data: string, comprovante?: string | null): Promise<R> {
  const { db, uid } = await contexto();
  if (!(valorPago > 0)) return { erro: "Informe o valor recebido." };
  if (!dataOk(data)) return { erro: "Informe a data do recebimento." };
  if (comprovante && !comprovante.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
  const { data: p } = await db.from("vendas_parcelas").select("comissao_paga_em, comissao_pagos, vendas(comissao_pct)").eq("id", id).eq("owner_id", uid).maybeSingle();
  if (!p) return { erro: "Parcela não encontrada." };
  const v: any = Array.isArray((p as any).vendas) ? (p as any).vendas[0] : (p as any).vendas;
  const linha: Record<string, unknown> = { recebida_em: data, valor_pago: r2(valorPago) };
  if (comprovante) linha.comprovante_path = comprovante;
  if (!(p as any).comissao_paga_em && !Object.keys((p as any).comissao_pagos ?? {}).length && v?.comissao_pct != null) linha.comissao_valor = r2(valorPago * (Number(v.comissao_pct) / 100));
  const { error } = await db.from("vendas_parcelas").update(linha).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível dar baixa." + dica(error) };
  atualizar();
  return { ok: true };
}

export async function desfazerParcelaVenda(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { data } = await db.from("vendas_parcelas").select("comprovante_path").eq("id", id).eq("owner_id", uid).maybeSingle();
  const { error } = await db.from("vendas_parcelas").update({ recebida_em: null, valor_pago: null, comprovante_path: null }).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível desfazer." };
  if ((data as any)?.comprovante_path) await db.storage.from("arquivos").remove([(data as any).comprovante_path]);
  atualizar();
  return { ok: true };
}

export async function comissaoParcela(id: string, valor: number | null, pagaEm: string | null): Promise<R> {
  const { db, uid } = await contexto();
  if (pagaEm && !dataOk(pagaEm)) return { erro: "Data inválida." };
  const linha: Record<string, unknown> = { comissao_paga_em: pagaEm };
  if (valor != null) {
    if (!(valor >= 0)) return { erro: "Valor inválido." };
    linha.comissao_valor = r2(valor);
  }
  const { error } = await db.from("vendas_parcelas").update(linha).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível salvar a comissão." };
  atualizar();
  return { ok: true };
}

export async function editarParcelaVenda(id: string, vencimento: string, valor: number, comissao?: number | null): Promise<R> {
  const { db, uid } = await contexto();
  if (!dataOk(vencimento) || !(valor > 0)) return { erro: "Confira a data e o valor." };
  const linha: Record<string, unknown> = { vencimento, valor: r2(valor) };
  if (comissao != null && comissao >= 0) linha.comissao_valor = r2(comissao);
  const { error } = await db.from("vendas_parcelas").update(linha).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível salvar." };
  atualizar();
  return { ok: true };
}

export async function excluirParcelaVenda(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { error } = await db.from("vendas_parcelas").delete().eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível apagar." };
  atualizar();
  return { ok: true };
}

/* comissão de um corretor nesta parcela: marca a data em que foi paga (null desfaz) */
export async function comissaoCorretor(id: string, indice: number, pagaEm: string | null): Promise<R> {
  const { db, uid } = await contexto();
  if (pagaEm && !dataOk(pagaEm)) return { erro: "Data inválida." };
  const { data: p, error: e1 } = await db.from("vendas_parcelas").select("comissao_pagos").eq("id", id).eq("owner_id", uid).maybeSingle();
  if (e1 || !p) return { erro: "Parcela não encontrada." + dica(e1) };
  const pagos: Record<string, string> = { ...((p as any).comissao_pagos ?? {}) };
  if (pagaEm) pagos[String(indice)] = pagaEm;
  else delete pagos[String(indice)];
  const { error } = await db.from("vendas_parcelas").update({ comissao_pagos: pagos }).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível salvar." + dica(error) };
  atualizar();
  return { ok: true };
}

/* PIS/COFINS da parcela: valor (null = pela alíquota) e data em que a guia foi paga (null desfaz) */
export async function impostoParcelaVenda(id: string, valor: number | null, pagoEm: string | null): Promise<R> {
  const { db, uid } = await contexto();
  if (pagoEm && !dataOk(pagoEm)) return { erro: "Data inválida." };
  if (valor != null && !(valor >= 0)) return { erro: "Valor inválido." };
  const linha: Record<string, unknown> = { imposto_pago_em: pagoEm };
  if (valor != null) linha.imposto_valor = r2(valor);
  const { error } = await db.from("vendas_parcelas").update(linha).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível salvar." + dica(error) };
  atualizar();
  return { ok: true };
}

/* IRPJ/CSLL trimestral da venda */
export async function salvarIrpj(d: { id?: string; vendaId: string; referencia: string; valor: number; vencimento?: string | null; pagoEm?: string | null }): Promise<R> {
  const { db, uid } = await contexto();
  if (!d.referencia?.trim()) return { erro: "Informe a referência (ex.: 4º trimestre/2026)." };
  if (!(d.valor > 0)) return { erro: "Informe o valor." };
  if ((d.vencimento && !dataOk(d.vencimento)) || (d.pagoEm && !dataOk(d.pagoEm))) return { erro: "Confira as datas." };
  const linha = { owner_id: uid, venda_id: d.vendaId, referencia: d.referencia.trim().slice(0, 60), valor: r2(d.valor), vencimento: d.vencimento || null, pago_em: d.pagoEm || null };
  const { error } = d.id ? await db.from("vendas_irpj").update(linha).eq("id", d.id).eq("owner_id", uid) : await db.from("vendas_irpj").insert(linha);
  if (error) return { erro: "Não foi possível salvar." + dica(error) };
  atualizar();
  return { ok: true };
}

export async function pagarIrpj(id: string, pagoEm: string | null): Promise<R> {
  const { db, uid } = await contexto();
  if (pagoEm && !dataOk(pagoEm)) return { erro: "Data inválida." };
  const { error } = await db.from("vendas_irpj").update({ pago_em: pagoEm }).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível salvar." + dica(error) };
  atualizar();
  return { ok: true };
}

export async function excluirIrpj(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { error } = await db.from("vendas_irpj").delete().eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível apagar." };
  atualizar();
  return { ok: true };
}
