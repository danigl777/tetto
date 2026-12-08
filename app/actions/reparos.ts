"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";

type R = { ok: true } | { erro: string };
const dataOk = (d?: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

export type DadosReparo = { id?: string; imovelId: string; data: string; descricao: string; valor?: number | null; fornecedor?: string | null; comprovante?: string | null };

export async function salvarReparo(r: DadosReparo): Promise<R> {
  const { db, uid } = await contexto();
  if (!r.descricao?.trim()) return { erro: "Descreva o reparo." };
  if (!dataOk(r.data)) return { erro: "Informe a data." };
  if (r.comprovante && !r.comprovante.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
  const { data: im } = await db.from("imoveis").select("id").eq("id", r.imovelId).eq("owner_id", uid).maybeSingle();
  if (!im) return { erro: "Galpão não encontrado." };
  const linha: Record<string, unknown> = {
    owner_id: uid,
    imovel_id: r.imovelId,
    data: r.data,
    descricao: r.descricao.trim().slice(0, 300),
    valor: r.valor && r.valor > 0 ? Math.round(r.valor * 100) / 100 : null,
    fornecedor: r.fornecedor?.trim() || null,
  };
  if (r.comprovante) linha.comprovante_path = r.comprovante;
  const { error } = r.id ? await db.from("reparos").update(linha).eq("id", r.id).eq("owner_id", uid) : await db.from("reparos").insert(linha);
  if (error) return { erro: "Não foi possível salvar o reparo." + (error.message?.includes("reparos") ? " Rode a migração 012 no Supabase." : "") };
  revalidatePath("/galpoes", "layout");
  return { ok: true };
}

export async function excluirReparo(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { data, error } = await db.from("reparos").delete().eq("id", id).eq("owner_id", uid).select("comprovante_path").maybeSingle();
  if (error) return { erro: "Não foi possível apagar." };
  if (data?.comprovante_path) await db.storage.from("arquivos").remove([data.comprovante_path]);
  revalidatePath("/galpoes", "layout");
  return { ok: true };
}
