"use server";

import { contexto } from "@/lib/db";
import { enviarEmail } from "@/lib/email";

export async function salvarEmailEnvio(gmail: string, senha: string): Promise<{ ok: string } | { erro: string }> {
  const { db, uid } = await contexto();
  const g = gmail.trim().toLowerCase();
  const s = senha.replace(/\s/g, "");
  if (!/^[^@\s]+@(gmail|googlemail)\.com$/.test(g)) return { erro: "Use um endereço do Gmail." };
  if (!/^[a-z]{16}$/i.test(s)) return { erro: "A senha de app do Google tem 16 letras." };
  const { error } = await db.from("email_envio").upsert({ owner_id: uid, gmail: g, senha_app: s, updated_at: new Date().toISOString() });
  if (error) return { erro: "Rode a migração 022 (022_email_envio.sql) no Supabase." };
  const { data: perfil } = await db.from("profiles").select("email_contato").eq("id", uid).maybeSingle();
  const para = perfil?.email_contato || g;
  const r = await enviarEmail(db, uid, { para, assunto: "tetto. · e-mail de teste", texto: "Tudo certo! Os relatórios aprovados vão chegar neste e-mail." });
  if ("erro" in r) return r;
  return { ok: `Salvo. Mandei um e-mail de teste para ${para}.` };
}

export async function situacaoEmailEnvio(): Promise<string | null> {
  const { db, uid } = await contexto();
  const { data } = await db.from("email_envio").select("gmail").eq("owner_id", uid).maybeSingle();
  return data?.gmail ?? null;
}
