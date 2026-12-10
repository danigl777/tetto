"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";

export async function resolverAviso(chave: string, resolvido: boolean) {
  const { db, uid } = await contexto();
  if (!chave || chave.length > 200) return { erro: "Aviso inválido." };
  const r = resolvido
    ? await db.from("avisos_resolvidos").upsert({ owner_id: uid, chave })
    : await db.from("avisos_resolvidos").delete().eq("owner_id", uid).eq("chave", chave);
  if (r.error) {
    return {
      erro: /relation|does not exist|schema cache/i.test(r.error.message)
        ? "Falta rodar a migração 006 no Supabase para guardar os avisos resolvidos."
        : "Não foi possível marcar. Tente de novo.",
    };
  }
  revalidatePath("/painel");
  return { ok: true };
}

/** Exclui o aviso de vez: fica resolvido e some também da lista de "feitos". */
export async function excluirAviso(chave: string) {
  const { db, uid } = await contexto();
  if (!chave || chave.length > 190) return { erro: "Aviso inválido." };
  const r = await db.from("avisos_resolvidos").upsert([{ owner_id: uid, chave }, { owner_id: uid, chave: `x:${chave}` }]);
  if (r.error) return { erro: "Não foi possível excluir. Tente de novo." };
  revalidatePath("/painel");
  return { ok: true };
}
