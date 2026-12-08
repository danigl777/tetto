"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { lerMes, referencia } from "@/lib/financeiro";
import { calcularMes } from "@/lib/relatorio";
import { gerarRelatorioPDF } from "@/lib/relatorioPdf";

type Resultado = { ok: true } | { ok?: false; erro: string };
const semTabela = (e: { message?: string } | null) => (e?.message?.includes("relatorios") ? " Rode a migração 010 no Supabase." : "");

export async function salvarObsRelatorio(mes: string, obs: string): Promise<Resultado> {
  const { db, uid } = await contexto();
  const m = lerMes(mes, { ano: 0, mes: 0 });
  if (!m.ano) return { erro: "Mês inválido." };
  const { data: atual } = await db.from("relatorios").select("situacao").eq("owner_id", uid).eq("referencia", referencia(m)).maybeSingle();
  if (atual?.situacao === "aprovado") return { erro: "Reabra o relatório para mudar as anotações." };
  const { error } = await db.from("relatorios").upsert({ owner_id: uid, referencia: referencia(m), obs: obs.slice(0, 4000) }, { onConflict: "owner_id,referencia" });
  if (error) return { erro: "Não foi possível salvar." + semTabela(error) };
  revalidatePath("/relatorios");
  return { ok: true };
}

/** Congela os números do mês, gera o PDF e guarda como aprovado. */
export async function aprovarRelatorio(mes: string, obs: string): Promise<Resultado> {
  const { db, uid } = await contexto();
  const m = lerMes(mes, { ano: 0, mes: 0 });
  if (!m.ano) return { erro: "Mês inválido." };
  const ref = referencia(m);
  const [dados, { data: perfil }, { data: atual }] = await Promise.all([
    calcularMes(db, uid, m),
    db.from("profiles").select("nome, razao_social, cpf_cnpj").eq("id", uid).maybeSingle(),
    db.from("relatorios").select("pdf_path").eq("owner_id", uid).eq("referencia", ref).maybeSingle(),
  ]);
  const aprovadoEm = new Date().toISOString();
  const pdf = await gerarRelatorioPDF(dados, { empresa: perfil?.razao_social || perfil?.nome || "Proprietário", documento: perfil?.cpf_cnpj, obs, aprovadoEm });
  const path = `${uid}/relatorios/relatorio-${dados.mes}-${randomBytes(3).toString("hex")}.pdf`;
  const up = await db.storage.from("arquivos").upload(path, pdf, { contentType: "application/pdf" });
  if (up.error) return { erro: "Não foi possível guardar o PDF." };
  const { error } = await db
    .from("relatorios")
    .upsert({ owner_id: uid, referencia: ref, situacao: "aprovado", dados, obs: obs.slice(0, 4000), aprovado_em: aprovadoEm, pdf_path: path }, { onConflict: "owner_id,referencia" });
  if (error) {
    await db.storage.from("arquivos").remove([path]);
    return { erro: "Não foi possível aprovar." + semTabela(error) };
  }
  if (atual?.pdf_path) await db.storage.from("arquivos").remove([atual.pdf_path]);
  revalidatePath("/relatorios");
  revalidatePath("/painel");
  return { ok: true };
}

/** Volta para rascunho (os números passam a ser recalculados até aprovar de novo). */
export async function reabrirRelatorio(mes: string): Promise<Resultado> {
  const { db, uid } = await contexto();
  const m = lerMes(mes, { ano: 0, mes: 0 });
  const { error } = await db.from("relatorios").update({ situacao: "rascunho", aprovado_em: null }).eq("owner_id", uid).eq("referencia", referencia(m));
  if (error) return { erro: "Não foi possível reabrir." + semTabela(error) };
  revalidatePath("/relatorios");
  revalidatePath("/painel");
  return { ok: true };
}
