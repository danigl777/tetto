import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/**
 * Confere quem está logado (pelo Supabase Auth) e devolve um cliente do servidor.
 * Toda consulta feita com ele PRECISA filtrar por owner_id = uid (ou gravar owner_id = uid),
 * para que cada proprietária veja só os próprios dados.
 * Fica guardado durante a mesma requisição (layout e página não conferem duas vezes).
 */
export const contexto = cache(async () => {
  const supabase = await createClient();
  // getClaims confere a assinatura do login sem ir ao servidor quando as chaves são assimétricas
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) redirect("/entrar");
  const user = { id: uid, email: (data!.claims.email as string | undefined) ?? null };
  return { db: createAdminClient(), uid, user };
});
