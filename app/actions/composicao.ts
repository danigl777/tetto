"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { aplicarReembolsos } from "@/lib/reembolsos";

type R = { ok: true } | { erro: string };
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Composição do boleto na ficha do inquilino: reajuste já aplicado + condomínio e IPTU
 * que a empresa paga e o inquilino reembolsa junto com o aluguel.
 */
export async function salvarComposicao(contratoId: string, v: { reajuste: number | null; condominio: number | null; iptu: number | null }): Promise<R> {
  const { db, uid } = await contexto();
  const { data: ct } = await db.from("contratos").select("id, inquilino_id, imovel_id, dia_vencimento, imoveis(nome)").eq("id", contratoId).eq("owner_id", uid).maybeSingle();
  if (!ct) return { erro: "Contrato não encontrado." };
  for (const x of [v.reajuste, v.condominio, v.iptu]) if (x != null && !(x >= 0)) return { erro: "Confira os valores." };

  const { error: e1 } = await db.from("contratos").update({ reajuste_valor: v.reajuste ? r2(v.reajuste) : null }).eq("id", contratoId).eq("owner_id", uid);
  if (e1) return { erro: /reajuste_valor/.test(e1.message ?? "") ? "Rode a migração 018 no Supabase." : "Não foi possível salvar o reajuste." };

  const erro = await aplicarReembolsos(db, uid, ct as any, v.condominio, v.iptu);
  if (erro) return { erro };
  const c: any = ct;
  revalidatePath("/inquilinos/" + c.inquilino_id);
  revalidatePath("/financeiro");
  revalidatePath("/painel");
  return { ok: true };
}
