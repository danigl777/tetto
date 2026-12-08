import "server-only";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/**
 * Confere quem está logado (pelo Supabase Auth) e devolve um cliente do servidor.
 * Toda consulta feita com ele PRECISA filtrar por owner_id = uid (ou gravar owner_id = uid),
 * para que cada proprietária veja só os próprios dados.
 */
export async function contexto() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");
  return { db: createAdminClient(), uid: user.id, user };
}
