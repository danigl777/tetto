"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { vincularReembolsos } from "@/lib/reembolsos";

type R = { ok: true } | { erro: string };

/** Composição do boleto na ficha do inquilino: reajuste já aplicado + contas a pagar que ele reembolsa. */
export async function salvarComposicao(contratoId: string, v: { reajuste: number | null; contas: string[] }): Promise<R> {
  const { db, uid } = await contexto();
  const { data: ct } = await db.from("contratos").select("id, inquilino_id").eq("id", contratoId).eq("owner_id", uid).maybeSingle();
  if (!ct) return { erro: "Contrato não encontrado." };
  if (v.reajuste != null && !(v.reajuste >= 0)) return { erro: "Confira o valor do reajuste." };
  const { error: e1 } = await db.from("contratos").update({ reajuste_valor: v.reajuste ? Math.round(v.reajuste * 100) / 100 : null }).eq("id", contratoId).eq("owner_id", uid);
  if (e1) return { erro: /reajuste_valor/.test(e1.message ?? "") ? "Rode a migração 018 no Supabase." : "Não foi possível salvar o reajuste." };
  const erro = await vincularReembolsos(db, uid, (ct as any).inquilino_id, (v.contas ?? []).slice(0, 30));
  if (erro) return { erro };
  revalidatePath("/inquilinos/" + (ct as any).inquilino_id);
  revalidatePath("/financeiro");
  revalidatePath("/painel");
  return { ok: true };
}
