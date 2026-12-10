import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { donoDoToken, tarefasDoDono } from "@/lib/tarefas";

export const dynamic = "force-dynamic";

/** Lido pelo script do Google (Apps Script) da proprietária para criar as tarefas no Google Tarefas. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const uid = donoDoToken(token);
  if (!uid) return NextResponse.json({ erro: "link inválido" }, { status: 401 });
  const tarefas = await tarefasDoDono(createAdminClient(), uid);
  return NextResponse.json({ tarefas }, { headers: { "Cache-Control": "no-store" } });
}
