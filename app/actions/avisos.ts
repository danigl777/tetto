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
