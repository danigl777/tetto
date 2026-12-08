"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type FormState = { erro?: string } | undefined;

function texto(form: FormData, campo: string) {
  const v = String(form.get(campo) ?? "").trim();
  return v === "" ? null : v;
}

export async function parseValor(v: string | null) {
  if (!v) return NaN;
  const limpo = v.replace(/[R$\s]/g, "");
  return Number(limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo);
}

async function usuario() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");
  return { supabase, user };
}

/** Cria ou atualiza inquilino + imóvel + contrato num formulário só. */
export async function salvarInquilino(_: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await usuario();
  const inquilinoId = texto(form, "inquilino_id");
  const imovelId = texto(form, "imovel_id");
  const contratoId = texto(form, "contrato_id");

  const nome = texto(form, "nome");
  const imovelNome = texto(form, "imovel_nome");
  const valor = await parseValor(texto(form, "valor"));
  const dia = Number(texto(form, "dia_vencimento"));
  const inicio = texto(form, "inicio");
  if (!nome) return { erro: "Informe o nome do inquilino." };
  if (!imovelNome) return { erro: "Informe o nome do imóvel (ex.: Apto 302)." };
  if (!Number.isFinite(valor) || valor <= 0) return { erro: "Informe o valor do aluguel (ex.: 2.480,00)." };
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) return { erro: "O dia do vencimento vai de 1 a 31." };
  if (!inicio) return { erro: "Informe a data de início do contrato." };
  const fim = texto(form, "fim");
  if (fim && fim < inicio) return { erro: "O fim do contrato não pode ser antes do início." };

  const imovel = {
    nome: imovelNome,
    tipo: texto(form, "tipo"),
    endereco: texto(form, "endereco"),
    iptu: texto(form, "iptu"),
    site_condominio: texto(form, "site_condominio"),
  };
  const inquilino = { nome, telefone: texto(form, "telefone"), email: texto(form, "email") };
  const contrato = {
    valor,
    dia_vencimento: dia,
    inicio,
    fim,
    indice_reajuste: texto(form, "indice_reajuste") ?? "IGP-M",
  };

  let idFinal = inquilinoId;
  if (inquilinoId && imovelId && contratoId) {
    const r1 = await supabase.from("imoveis").update(imovel).eq("id", imovelId);
    const r2 = await supabase.from("inquilinos").update(inquilino).eq("id", inquilinoId);
    const r3 = await supabase.from("contratos").update(contrato).eq("id", contratoId);
    if (r1.error || r2.error || r3.error) return { erro: "Não foi possível salvar. Tente de novo." };
  } else {
    const { data: im, error: e1 } = await supabase.from("imoveis").insert(imovel).select("id").single();
    if (e1 || !im) return { erro: "Não foi possível salvar o imóvel. Tente de novo." };
    const { data: inq, error: e2 } = await supabase
      .from("inquilinos")
      .insert({ ...inquilino, imovel_id: im.id })
      .select("id")
      .single();
    if (e2 || !inq) return { erro: "Não foi possível salvar o inquilino. Tente de novo." };
    const { error: e3 } = await supabase.from("contratos").insert({ ...contrato, inquilino_id: inq.id, imovel_id: im.id });
    if (e3) return { erro: "Não foi possível salvar o contrato. Tente de novo." };
    idFinal = inq.id;
  }

  revalidatePath("/inquilinos");
  revalidatePath("/painel");
  redirect(`/inquilinos/${idFinal}`);
}

type Arquivo = { tipo: "foto_imovel" | "contrato" | "aditivo"; alvoId: string; path: string; nome?: string };

/** Depois que o navegador sobe o arquivo para o Storage, registra no banco. */
export async function registrarArquivo(a: Arquivo) {
  const { supabase, user } = await usuario();
  if (!a.path.startsWith(`${user.id}/`)) return { erro: "Caminho inválido." };

  if (a.tipo === "foto_imovel") {
    const { data: antigo } = await supabase.from("imoveis").select("foto_path").eq("id", a.alvoId).single();
    const { error } = await supabase.from("imoveis").update({ foto_path: a.path }).eq("id", a.alvoId);
    if (error) return { erro: "Não foi possível salvar a foto." };
    if (antigo?.foto_path && antigo.foto_path !== a.path) await supabase.storage.from("arquivos").remove([antigo.foto_path]);
  } else {
    const { error } = await supabase
      .from("contrato_documentos")
      .insert({ contrato_id: a.alvoId, tipo: a.tipo, nome: a.nome ?? null, arquivo_path: a.path });
    if (error) return { erro: "Não foi possível salvar o documento." };
  }
  revalidatePath("/inquilinos", "layout");
  return { ok: true };
}

export async function removerDocumento(form: FormData) {
  const { supabase } = await usuario();
  const id = String(form.get("id"));
  const { data } = await supabase.from("contrato_documentos").delete().eq("id", id).select("arquivo_path").single();
  if (data?.arquivo_path) await supabase.storage.from("arquivos").remove([data.arquivo_path]);
  revalidatePath("/inquilinos", "layout");
}

export async function salvarLaudo(l: { contratoId: string; tipo: "laudo_entrada" | "observacao"; texto: string; data: string; fotos: string[] }) {
  const { supabase, user } = await usuario();
  if (l.fotos.some((f) => !f.startsWith(`${user.id}/`))) return { erro: "Foto inválida." };
  if (!l.texto.trim() && l.fotos.length === 0) return { erro: "Escreva um texto ou adicione fotos." };
  const { error } = await supabase
    .from("laudos")
    .insert({ contrato_id: l.contratoId, tipo: l.tipo, texto: l.texto.trim() || null, data: l.data, fotos: l.fotos });
  if (error) return { erro: "Não foi possível salvar. Tente de novo." };
  revalidatePath("/inquilinos", "layout");
  return { ok: true };
}

export async function removerLaudo(form: FormData) {
  const { supabase } = await usuario();
  const id = String(form.get("id"));
  const { data } = await supabase.from("laudos").delete().eq("id", id).select("fotos").single();
  if (data?.fotos?.length) await supabase.storage.from("arquivos").remove(data.fotos);
  revalidatePath("/inquilinos", "layout");
}

export async function alternarContrato(form: FormData) {
  const { supabase } = await usuario();
  const id = String(form.get("id"));
  const ativo = form.get("ativo") === "true";
  await supabase.from("contratos").update({ ativo }).eq("id", id);
  revalidatePath("/inquilinos", "layout");
  revalidatePath("/painel");
}
