"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";

type R = { ok: true } | { erro: string };
const SEM_MIGRACAO = "Rode a migração 020 (020_reajustes.sql) no Supabase.";
const reais = (v: number) => Math.round(v * 100) / 100;

function atualizarTelas(inquilinoId?: string) {
  for (const p of ["/reajustes", "/painel", "/financeiro", "/inquilinos", "/galpoes"]) revalidatePath(p);
  if (inquilinoId) revalidatePath("/inquilinos/" + inquilinoId);
}

/** Aplica o reajuste: o aluguel atual (base + reajustes anteriores) é corrigido e vira o novo "reajuste já aplicado". */
export async function aplicarReajuste(contratoId: string, v: { data: string; indice: string; percentual: number }): Promise<R> {
  const { db, uid } = await contexto();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data)) return { erro: "Confira a data do reajuste." };
  if (!Number.isFinite(v.percentual) || v.percentual > 100 || v.percentual < -50) return { erro: "Confira o percentual." };
  const { data: ct } = await db.from("contratos").select("*").eq("id", contratoId).eq("owner_id", uid).maybeSingle();
  if (!ct) return { erro: "Contrato não encontrado." };
  const c = ct as any;
  const base = Number(c.valor);
  const anterior = reais(base + Number(c.reajuste_valor ?? 0));
  const pct = Math.max(0, v.percentual); // índice negativo: o aluguel é mantido
  const novo = reais(anterior * (1 + pct / 100));
  const { error: e1 } = await db.from("reajustes").insert({ owner_id: uid, contrato_id: contratoId, data: v.data, indice: v.indice || c.indice_reajuste || "IGP-M", percentual: pct, valor_anterior: anterior, valor_novo: novo });
  if (e1) return { erro: SEM_MIGRACAO };
  const { error: e2 } = await db.from("contratos").update({ reajuste_valor: novo - base > 0 ? reais(novo - base) : null, reajuste_base: v.data }).eq("id", contratoId).eq("owner_id", uid);
  if (e2) return { erro: SEM_MIGRACAO };
  atualizarTelas(c.inquilino_id);
  return { ok: true };
}

/** Desfaz o último reajuste do contrato (volta o valor e a data base anteriores). */
export async function desfazerReajuste(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { data: r } = await db.from("reajustes").select("*").eq("id", id).eq("owner_id", uid).maybeSingle();
  if (!r) return { erro: "Reajuste não encontrado." };
  const x = r as any;
  const { data: todos } = await db.from("reajustes").select("id, data").eq("contrato_id", x.contrato_id).eq("owner_id", uid).order("data", { ascending: false }).order("created_at", { ascending: false });
  const lista = (todos ?? []) as any[];
  if (lista[0]?.id !== id) return { erro: "Só dá para desfazer o reajuste mais recente." };
  const { data: ct } = await db.from("contratos").select("id, valor, inquilino_id").eq("id", x.contrato_id).eq("owner_id", uid).maybeSingle();
  if (!ct) return { erro: "Contrato não encontrado." };
  const extra = reais(Number(x.valor_anterior) - Number((ct as any).valor));
  await db.from("contratos").update({ reajuste_valor: extra > 0 ? extra : null, reajuste_base: lista[1]?.data ?? null }).eq("id", x.contrato_id).eq("owner_id", uid);
  await db.from("reajustes").delete().eq("id", id).eq("owner_id", uid);
  atualizarTelas((ct as any).inquilino_id);
  return { ok: true };
}

/** Dados do reajuste do contrato: data base, índice e o que o contrato diz. */
export async function salvarDadosReajuste(contratoId: string, v: { base: string | null; indice: string; obs: string; minimo: number | null }): Promise<R> {
  const { db, uid } = await contexto();
  if (v.base && !/^\d{4}-\d{2}-\d{2}$/.test(v.base)) return { erro: "Confira a data." };
  const { error } = await db
    .from("contratos")
    .update({ reajuste_base: v.base || null, indice_reajuste: v.indice || "IGP-M", reajuste_obs: v.obs.trim() || null, reajuste_minimo: v.minimo && v.minimo > 0 ? v.minimo : null })
    .eq("id", contratoId)
    .eq("owner_id", uid);
  if (error) return { erro: SEM_MIGRACAO };
  atualizarTelas();
  return { ok: true };
}
