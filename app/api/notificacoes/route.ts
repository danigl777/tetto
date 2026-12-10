import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { avisosDoDia, enviarPara } from "@/lib/push";
import { emailsInquilinosDoDia } from "@/lib/emailsInquilino";

export const dynamic = "force-dynamic";

/**
 * Chamado pela Vercel todo dia às 10h (horário de Brasília).
 * Cada aviso é mandado uma vez só (fica anotado em push_enviados), então chamar de novo não repete nada.
 */
export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (segredo && req.headers.get("authorization") !== `Bearer ${segredo}`) return new NextResponse("não autorizado", { status: 401 });
  const db = createAdminClient();
  const { data: insc, error } = await db.from("push_inscricoes").select("owner_id");
  if (error) return NextResponse.json({ ok: false, erro: "rode a migração 021" });
  const donos = [...new Set(((insc ?? []) as any[]).map((i) => i.owner_id))];
  let enviados = 0;
  for (const dono of donos) {
    for (const a of await avisosDoDia(db, dono)) {
      // anota antes de mandar: se a chave já existe, já foi avisado
      const { error: dup } = await db.from("push_enviados").insert({ owner_id: dono, chave: a.chave });
      if (dup) continue;
      enviados += await enviarPara(db, dono, a);
    }
  }
  // e-mails para os inquilinos (lembretes das contas e relatório pronto)
  let emails = 0;
  try {
    emails = await emailsInquilinosDoDia(db);
  } catch {}
  return NextResponse.json({ ok: true, enviados, emails });
}
