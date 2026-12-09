"use server";

import { contexto } from "@/lib/db";
import { chavesPush, enviarPara } from "@/lib/push";

const SEM_MIGRACAO = "Rode a migração 021 (021_notificacoes.sql) no Supabase.";

export async function chavePublica(): Promise<{ chave: string } | { erro: string }> {
  const { db } = await contexto();
  const k = await chavesPush(db);
  return k ? { chave: k.publicKey } : { erro: SEM_MIGRACAO };
}

export async function salvarInscricao(s: { endpoint: string; p256dh: string; auth: string; aparelho: string }): Promise<{ ok: true } | { erro: string }> {
  const { db, uid } = await contexto();
  if (!/^https:\/\//.test(s.endpoint) || !s.p256dh || !s.auth) return { erro: "Inscrição inválida." };
  const { error } = await db
    .from("push_inscricoes")
    .upsert({ owner_id: uid, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth, aparelho: s.aparelho.slice(0, 80) }, { onConflict: "endpoint" });
  if (error) return { erro: SEM_MIGRACAO };
  return { ok: true };
}

export async function removerInscricao(endpoint: string): Promise<{ ok: true }> {
  const { db, uid } = await contexto();
  await db.from("push_inscricoes").delete().eq("endpoint", endpoint).eq("owner_id", uid);
  return { ok: true };
}

export async function enviarTeste(): Promise<{ ok: true; aparelhos: number } | { erro: string }> {
  const { db, uid } = await contexto();
  const n = await enviarPara(db, uid, { titulo: "tetto.", texto: "Notificações ativadas. Você vai receber as contas a vencer e o relatório do mês, às 10h.", url: "/painel", tag: "teste" });
  return n ? { ok: true, aparelhos: n } : { erro: "Nenhum aparelho ativado ainda." };
}
