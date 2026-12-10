"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";

/** Gera um link novo para o inquilino; o antigo deixa de funcionar. */
export async function trocarLinkPortal(inquilinoId: string) {
  const { db, uid } = await contexto();
  const { data, error } = await db.from("inquilinos").select("portal_versao").eq("id", inquilinoId).eq("owner_id", uid).maybeSingle();
  if (error) return { erro: /portal_versao/.test(error.message) ? "Rode a migração 023 no Supabase (arquivo 023_portal_inquilino.sql)." : "Não foi possível trocar o link." };
  if (!data) return { erro: "Inquilino não encontrado." };
  const { error: e2 } = await db.from("inquilinos").update({ portal_versao: Number((data as any).portal_versao ?? 1) + 1 }).eq("id", inquilinoId).eq("owner_id", uid);
  if (e2) return { erro: "Não foi possível trocar o link." };
  revalidatePath(`/inquilinos/${inquilinoId}`);
  return { ok: true };
}
