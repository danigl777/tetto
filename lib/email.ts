import "server-only";
import nodemailer from "nodemailer";

type Anexo = { filename: string; content: Buffer | Uint8Array; contentType?: string };

/** Envia pelo Gmail cadastrado em Ajustes (senha de app do Google). */
export async function enviarEmail(db: any, uid: string, m: { para: string; assunto: string; texto: string; anexos?: Anexo[] }): Promise<{ ok: true } | { erro: string }> {
  const { data: cfg, error } = await db.from("email_envio").select("gmail, senha_app").eq("owner_id", uid).maybeSingle();
  if (error) return { erro: "Rode a migração 022 no Supabase." };
  if (!cfg) return { erro: "Configure o Gmail de envio em Ajustes." };
  try {
    const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: cfg.gmail, pass: String(cfg.senha_app).replace(/\s/g, "") } });
    await t.sendMail({
      from: `tetto. <${cfg.gmail}>`,
      to: m.para,
      subject: m.assunto,
      text: m.texto,
      attachments: (m.anexos ?? []).map((a) => ({ filename: a.filename, content: Buffer.from(a.content), contentType: a.contentType })),
    });
    return { ok: true };
  } catch (e: any) {
    if (e?.responseCode === 535 || /auth|credentials|Username and Password/i.test(String(e?.message))) return { erro: "O Google recusou o login: confira o Gmail e a senha de app em Ajustes." };
    return { erro: "Não foi possível enviar o e-mail agora." };
  }
}
