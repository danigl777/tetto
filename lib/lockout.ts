import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

export const MAX_FALHAS = 5;
export const BLOQUEIO_MIN = 15;

export async function checarBloqueio(email: string): Promise<{ bloqueado: boolean; minutos: number }> {
  const admin = createAdminClient();
  const { data } = await admin.from("login_tentativas").select("bloqueado_ate").eq("email", email).maybeSingle();
  if (data?.bloqueado_ate && new Date(data.bloqueado_ate) > new Date()) {
    const minutos = Math.ceil((new Date(data.bloqueado_ate).getTime() - Date.now()) / 60000);
    return { bloqueado: true, minutos };
  }
  return { bloqueado: false, minutos: 0 };
}

/** Registra uma falha. Devolve quantas tentativas ainda restam (0 = bloqueou agora). */
export async function registrarFalha(email: string): Promise<number> {
  const admin = createAdminClient();
  const { data } = await admin.from("login_tentativas").select("falhas, bloqueado_ate").eq("email", email).maybeSingle();
  // depois que um bloqueio venceu, recomeça a contagem
  const venceu = data?.bloqueado_ate && new Date(data.bloqueado_ate) <= new Date();
  const falhas = (venceu ? 0 : data?.falhas ?? 0) + 1;
  const bloquear = falhas >= MAX_FALHAS;
  await admin.from("login_tentativas").upsert({
    email,
    falhas: bloquear ? 0 : falhas,
    bloqueado_ate: bloquear ? new Date(Date.now() + BLOQUEIO_MIN * 60000).toISOString() : null,
    atualizado_em: new Date().toISOString(),
  });
  return bloquear ? 0 : MAX_FALHAS - falhas;
}

export async function limparFalhas(email: string) {
  const admin = createAdminClient();
  await admin.from("login_tentativas").delete().eq("email", email);
}
