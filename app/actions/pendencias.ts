"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";

type R = { ok: true } | { erro: string };
const dataOk = (d?: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
const r2 = (n: number) => Math.round(n * 100) / 100;
const semTabela = (e: { message?: string } | null) => (e?.message?.includes("pendencias") ? " Rode a migração 012 no Supabase." : "");

function atualizar() {
  revalidatePath("/inquilinos", "layout");
  revalidatePath("/painel");
  revalidatePath("/relatorios");
  revalidatePath("/impostos");
}

export type DadosPendencia = { id?: string; inquilinoId: string; descricao: string; vencimento?: string | null; valor: number; protestado: boolean; obs?: string | null };

export async function salvarPendencia(p: DadosPendencia): Promise<R> {
  const { db, uid } = await contexto();
  if (!p.descricao?.trim()) return { erro: "Diga do que é a pendência (ex.: aluguel de agosto)." };
  if (!(Number(p.valor) > 0)) return { erro: "Informe o valor." };
  if (p.vencimento && !dataOk(p.vencimento)) return { erro: "Data de vencimento inválida." };
  const { data: inq } = await db.from("inquilinos").select("id").eq("id", p.inquilinoId).eq("owner_id", uid).maybeSingle();
  if (!inq) return { erro: "Inquilino não encontrado." };
  const linha = {
    owner_id: uid,
    inquilino_id: p.inquilinoId,
    descricao: p.descricao.trim().slice(0, 200),
    vencimento: p.vencimento || null,
    valor: r2(Number(p.valor)),
    protestado: !!p.protestado,
    obs: p.obs?.trim() || null,
  };
  const { error } = p.id ? await db.from("pendencias").update(linha).eq("id", p.id).eq("owner_id", uid) : await db.from("pendencias").insert(linha);
  if (error) return { erro: "Não foi possível salvar a pendência." + semTabela(error) };
  atualizar();
  return { ok: true };
}

export async function baixarPendencia(id: string, valorPago: number, pagoEm: string, comprovante?: string | null): Promise<R> {
  const { db, uid } = await contexto();
  if (!(Number(valorPago) > 0)) return { erro: "Informe o valor pago." };
  if (!dataOk(pagoEm)) return { erro: "Informe a data do pagamento." };
  if (comprovante && !comprovante.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
  const { error } = await db
    .from("pendencias")
    .update({ valor_pago: r2(Number(valorPago)), pago_em: pagoEm, comprovante_path: comprovante || null })
    .eq("id", id)
    .eq("owner_id", uid);
  if (error) return { erro: "Não foi possível dar baixa." + semTabela(error) };
  atualizar();
  return { ok: true };
}

export async function desfazerBaixaPendencia(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { data } = await db.from("pendencias").select("comprovante_path").eq("id", id).eq("owner_id", uid).maybeSingle();
  const { error } = await db.from("pendencias").update({ valor_pago: null, pago_em: null, comprovante_path: null }).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível desfazer." };
  if (data?.comprovante_path) await db.storage.from("arquivos").remove([data.comprovante_path]);
  atualizar();
  return { ok: true };
}

export async function excluirPendencia(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { data, error } = await db.from("pendencias").delete().eq("id", id).eq("owner_id", uid).select("comprovante_path").maybeSingle();
  if (error) return { erro: "Não foi possível apagar." };
  if (data?.comprovante_path) await db.storage.from("arquivos").remove([data.comprovante_path]);
  atualizar();
  return { ok: true };
}
