"use server";

import { revalidatePath } from "next/cache";
import { aplicarReembolsos } from "@/lib/reembolsos";
import { redirect } from "next/navigation";
import { contexto } from "@/lib/db";
import { formatarDoc } from "@/lib/mascaras";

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

function erroBanco(e: { message?: string; code?: string } | null, etapa = "") {
  const msg = e?.message ?? "";
  console.error("Erro ao salvar", etapa, e);
  if (/column|schema cache/i.test(msg)) {
    return "O banco de dados precisa de uma atualização: rode a migração mais recente (pasta supabase/migracoes) no Supabase e clique em Salvar de novo. Seus dados continuam preenchidos.";
  }
  return `Não foi possível salvar${etapa ? ` (${etapa})` : ""}. Detalhe técnico: ${msg || "sem resposta do banco"}. Seus dados continuam preenchidos.`;
}

async function usuario() {
  const { db, user } = await contexto();
  return { supabase: db, user };
}

/** Confere se o contrato é da proprietária logada antes de anexar algo a ele. */
async function contratoEhDela(supabase: Awaited<ReturnType<typeof usuario>>["supabase"], contratoId: string, uid: string) {
  const { data } = await supabase.from("contratos").select("id").eq("id", contratoId).eq("owner_id", uid).maybeSingle();
  return !!data;
}

/** Cria ou atualiza inquilino + imóvel + contrato num formulário só. */
export async function salvarInquilino(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await usuario();
  const uid = user.id;
  const inquilinoId = texto(form, "inquilino_id");
  const imovelId = texto(form, "imovel_id");
  const contratoId = texto(form, "contrato_id");

  const nome = texto(form, "nome");
  const endereco = texto(form, "endereco");
  const valor = await parseValor(texto(form, "valor"));
  const dia = Number(texto(form, "dia_vencimento"));
  const inicio = texto(form, "inicio");
  if (!nome) return { erro: "Informe o nome ou a razão social do inquilino." };
  // imóvel já cadastrado (dividido entre inquilinos): só vale ao criar
  const imovelExistente = !inquilinoId && form.get("qual_imovel") === "existente" ? texto(form, "imovel_existente") : null;
  if (form.get("qual_imovel") === "existente" && !inquilinoId && !imovelExistente) return { erro: "Escolha o imóvel já cadastrado." };
  if (!endereco && !imovelExistente) return { erro: "Informe o endereço do imóvel." };
  if (!Number.isFinite(valor) || valor <= 0) return { erro: "Informe o valor do aluguel (ex.: 2.480,00)." };
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) return { erro: "O dia do vencimento vai de 1 a 31." };
  if (!inicio) return { erro: "Informe a data de início do contrato." };
  const fim = texto(form, "fim");
  if (fim && fim < inicio) return { erro: "O fim do contrato não pode ser antes do início." };
  const primeiroAluguel = texto(form, "primeiro_aluguel");
  if (primeiroAluguel && primeiroAluguel < inicio) return { erro: "O primeiro aluguel não pode vencer antes do início do contrato." };

  const opcional = async (campo: string) => {
    const v = await parseValor(texto(form, campo));
    return Number.isFinite(v) ? v : null;
  };
  const multa = await opcional("multa_percentual");
  const reajusteValor = await opcional("reajuste_valor");
  const condominioReemb = await opcional("condominio_reembolso");
  const iptuReemb = await opcional("iptu_reembolso");
  const temReembolsos = form.has("condominio_reembolso") || form.has("iptu_reembolso");
  const juros = await opcional("juros_percentual_mes");
  const protesto = await opcional("protesto_dias");
  const caucao = await opcional("caucao_valor");
  if (multa != null && (multa < 0 || multa > 100)) return { erro: "A multa deve ser um percentual entre 0 e 100." };
  if (juros != null && (juros < 0 || juros > 100)) return { erro: "Os juros devem ser um percentual entre 0 e 100." };

  const caucaoParcelada = form.get("caucao_parcelada") === "sim";
  const doDono = (p: unknown): p is string => typeof p === "string" && p.startsWith(`${uid}/`);
  let caucaoParcelas: { valor: number; data: string | null; comprovante: string | null }[] = [];
  if (caucaoParcelada) {
    try {
      const brutas = JSON.parse(String(form.get("caucao_parcelas") ?? "[]")) as { valor: string; data: string; comprovante?: string }[];
      for (const p of brutas) {
        const v = await parseValor(String(p?.valor ?? ""));
        if (!Number.isFinite(v) || v <= 0) continue;
        caucaoParcelas.push({
          valor: v,
          data: /^\d{4}-\d{2}-\d{2}$/.test(String(p?.data)) ? p.data : null,
          comprovante: doDono(p?.comprovante) ? p.comprovante : null,
        });
      }
    } catch {
      caucaoParcelas = [];
    }
  }
  const envioDias = Number(texto(form, "boleto_envio_dias") ?? 10);

  const pj = form.get("tipo_pessoa") === "pj";
  const emCondominio = form.get("em_condominio") === "sim";
  const transferencia = form.get("forma_pagamento") === "transferencia";

  const imovel = {
    nome: endereco, // o imóvel é identificado pelo endereço
    endereco,
    tipo: texto(form, "tipo"),
    iptu: texto(form, "iptu"),
    site_prefeitura: texto(form, "site_prefeitura"),
    em_condominio: emCondominio,
    site_condominio: emCondominio ? texto(form, "site_condominio") : null,
  };
  const inquilino = {
    nome,
    tipo_pessoa: pj ? "pj" : "pf",
    documento: texto(form, "documento") ? formatarDoc(texto(form, "documento"), pj ? "cnpj" : "cpf") : null,
    telefone: texto(form, "telefone"),
    email: texto(form, "email"),
    rep_nome: pj ? texto(form, "rep_nome") : null,
    rep_cpf: pj && texto(form, "rep_cpf") ? formatarDoc(texto(form, "rep_cpf"), "cpf") : null,
    rep_endereco: pj ? texto(form, "rep_endereco") : null,
  };
  const contrato = {
    valor,
    dia_vencimento: dia,
    inicio,
    fim,
    indice_reajuste: texto(form, "indice_reajuste") ?? "IGP-M",
    ...(reajusteValor != null || contratoId ? { reajuste_valor: reajusteValor && reajusteValor > 0 ? Math.round(reajusteValor * 100) / 100 : null } : {}),
    forma_pagamento: transferencia ? "transferencia" : "boleto",
    dados_bancarios: transferencia ? texto(form, "dados_bancarios") : null,
    multa_percentual: multa,
    juros_percentual_mes: juros,
    protesto_dias: protesto != null ? Math.round(protesto) : null,
    caucao_parcelada: caucaoParcelada,
    caucao_parcelas: caucaoParcelas,
    caucao_valor: caucaoParcelada ? caucaoParcelas.reduce((t, p) => t + p.valor, 0) || null : caucao,
    caucao_data: caucaoParcelada ? null : texto(form, "caucao_data"),
    caucao_comprovante_path: caucaoParcelada ? null : doDono(texto(form, "caucao_comprovante_path")) ? texto(form, "caucao_comprovante_path") : null,
    primeiro_aluguel: primeiroAluguel,
    boleto_envio_dias: Number.isInteger(envioDias) && envioDias >= 1 && envioDias <= 30 ? envioDias : 10,
  };

  let idFinal = inquilinoId;
  if (inquilinoId && imovelId && contratoId) {
    const r1 = await supabase.from("imoveis").update(imovel).eq("id", imovelId).eq("owner_id", user.id);
    const r2 = await supabase.from("inquilinos").update(inquilino).eq("id", inquilinoId).eq("owner_id", user.id);
    let r3 = await supabase.from("contratos").update(contrato).eq("id", contratoId).eq("owner_id", user.id);
    // sem a migração 018 a coluna do reajuste não existe: salva o resto
    if (r3.error && /reajuste_valor/.test(r3.error.message ?? "")) {
      if (reajusteValor) return { erro: "Para lançar o reajuste já aplicado, rode a migração 018 no Supabase." };
      const { reajuste_valor: _, ...semReajuste } = contrato as Record<string, unknown>;
      r3 = await supabase.from("contratos").update(semReajuste).eq("id", contratoId).eq("owner_id", user.id);
    }
    if (r1.error) return { erro: erroBanco(r1.error, "imóvel") };
    if (r2.error) return { erro: erroBanco(r2.error, "inquilino") };
    if (r3.error) return { erro: erroBanco(r3.error, "contrato") };
    if (temReembolsos) {
      const e = await aplicarReembolsos(supabase, user.id, { inquilino_id: inquilinoId, imovel_id: imovelId, dia_vencimento: dia, imoveis: { nome: imovel.nome } }, condominioReemb, iptuReemb);
      if (e) return { erro: e };
    }
  } else {
    let im: { id: string } | null = null;
    if (imovelExistente) {
      const { data } = await supabase.from("imoveis").select("id").eq("id", imovelExistente).eq("owner_id", uid).maybeSingle();
      if (!data) return { erro: "Imóvel não encontrado." };
      im = data;
    } else {
      const { data, error: e1 } = await supabase.from("imoveis").insert({ ...imovel, owner_id: uid }).select("id").single();
      if (e1 || !data) return { erro: erroBanco(e1, "imóvel") };
      im = data;
    }
    // ao desfazer por erro, só apaga o imóvel se ele foi criado agora
    const apagarImovel = async () => {
      if (!imovelExistente) await supabase.from("imoveis").delete().eq("id", im!.id).eq("owner_id", user.id);
    };
    const { data: inq, error: e2 } = await supabase
      .from("inquilinos")
      .insert({ ...inquilino, imovel_id: im.id, owner_id: uid })
      .select("id")
      .single();
    if (e2 || !inq) {
      await apagarImovel();
      return { erro: erroBanco(e2, "inquilino") };
    }
    const { data: ct, error: e3 } = await supabase
      .from("contratos")
      .insert({ ...contrato, inquilino_id: inq.id, imovel_id: im.id, owner_id: uid })
      .select("id")
      .single();
    if (e3 || !ct) {
      await supabase.from("inquilinos").delete().eq("id", inq.id).eq("owner_id", user.id);
      await apagarImovel();
      return { erro: erroBanco(e3, "contrato") };
    }
    if (temReembolsos && (condominioReemb || iptuReemb)) {
      const e = await aplicarReembolsos(supabase, uid, { inquilino_id: inq.id, imovel_id: im.id, dia_vencimento: dia, imoveis: { nome: (imovel as any).nome } }, condominioReemb, iptuReemb);
      if (e) return { erro: "Inquilino salvo, mas: " + e };
    }
    const contratoPath = texto(form, "contrato_path");
    const meu = doDono;
    if (meu(contratoPath)) {
      await supabase
        .from("contrato_documentos")
        .insert({ contrato_id: ct.id, tipo: "contrato", nome: "Contrato de locação", arquivo_path: contratoPath, owner_id: uid });
    }
    // anexos enviados na mesma página: foto, aditivos e laudo de entrada
    let anexos: { foto?: string; planta?: string; habiteSe?: string; alvara?: string; aditivos?: { path: string; nome: string }[]; laudoFotos?: string[] } = {};
    try {
      anexos = JSON.parse(String(form.get("anexos") ?? "{}"));
    } catch {}
    if (meu(anexos.foto)) await supabase.from("imoveis").update({ foto_path: anexos.foto }).eq("id", im.id).eq("owner_id", user.id);
    if (meu(anexos.planta)) await supabase.from("imoveis").update({ planta_path: anexos.planta }).eq("id", im.id).eq("owner_id", user.id);
    if (meu(anexos.habiteSe)) await supabase.from("imoveis").update({ habite_se_path: anexos.habiteSe }).eq("id", im.id).eq("owner_id", user.id);
    if (meu(anexos.alvara)) await supabase.from("imoveis").update({ alvara_path: anexos.alvara }).eq("id", im.id).eq("owner_id", user.id);
    const aditivos = (anexos.aditivos ?? []).filter((a) => meu(a?.path));
    if (aditivos.length) {
      await supabase
        .from("contrato_documentos")
        .insert(aditivos.map((a) => ({ owner_id: uid, contrato_id: ct.id, tipo: "aditivo", nome: String(a.nome ?? "Aditivo").slice(0, 200), arquivo_path: a.path })));
    }
    // laudo de entrada: feito fora do app e assinado pelas partes, aqui só é anexado
    const laudoArquivos = (anexos.laudoFotos ?? []).filter(meu);
    if (laudoArquivos.length) {
      await supabase.from("laudos").insert({ owner_id: uid, contrato_id: ct.id, tipo: "laudo_entrada", texto: null, fotos: laudoArquivos });
    }
    idFinal = inq.id;
  }

  revalidatePath("/inquilinos");
  revalidatePath("/painel");
  redirect(`/inquilinos/${idFinal}`);
}

type Arquivo = { tipo: "foto_imovel" | "planta_imovel" | "habite_se" | "alvara" | "contrato" | "aditivo"; alvoId: string; path: string; nome?: string };
const COLUNA_IMOVEL = { foto_imovel: "foto_path", planta_imovel: "planta_path", habite_se: "habite_se_path", alvara: "alvara_path" } as const;
const NOME_ARQ = { foto_imovel: "a foto", planta_imovel: "a planta", habite_se: "o habite-se", alvara: "o alvará" } as const;

/** Depois que o navegador sobe o arquivo para o Storage, registra no banco. */
export async function registrarArquivo(a: Arquivo) {
  const { supabase, user } = await usuario();
  if (!a.path.startsWith(`${user.id}/`)) return { erro: "Caminho inválido." };

  if (a.tipo in COLUNA_IMOVEL) {
    const t = a.tipo as keyof typeof COLUNA_IMOVEL;
    const col = COLUNA_IMOVEL[t];
    const { data: antigo } = await supabase.from("imoveis").select("*").eq("id", a.alvoId).eq("owner_id", user.id).single();
    const { error } = await supabase.from("imoveis").update({ [col]: a.path }).eq("id", a.alvoId).eq("owner_id", user.id);
    if (error) return { erro: `Não foi possível salvar ${NOME_ARQ[t]}.${t === "habite_se" || t === "alvara" ? " Rode a migração 012 no Supabase." : ""}` };
    const velho = (antigo as any)?.[col];
    if (velho && velho !== a.path) await supabase.storage.from("arquivos").remove([velho]);
    revalidatePath("/galpoes", "layout");
  } else {
    if (!(await contratoEhDela(supabase, a.alvoId, user.id))) return { erro: "Contrato não encontrado." };
    const { error } = await supabase
      .from("contrato_documentos")
      .insert({ owner_id: user.id, contrato_id: a.alvoId, tipo: a.tipo, nome: a.nome ?? null, arquivo_path: a.path });
    if (error) return { erro: "Não foi possível salvar o documento." };
  }
  revalidatePath("/inquilinos", "layout");
  return { ok: true };
}

export async function removerDocumento(form: FormData) {
  const { supabase, user } = await usuario();
  const id = String(form.get("id"));
  const { data } = await supabase.from("contrato_documentos").delete().eq("id", id).eq("owner_id", user.id).select("arquivo_path").single();
  if (data?.arquivo_path) await supabase.storage.from("arquivos").remove([data.arquivo_path]);
  revalidatePath("/inquilinos", "layout");
}

export async function salvarLaudo(l: { contratoId: string; tipo: "laudo_entrada" | "observacao"; texto: string; data: string; fotos: string[] }) {
  const { supabase, user } = await usuario();
  if (l.fotos.some((f) => !f.startsWith(`${user.id}/`))) return { erro: "Foto inválida." };
  if (!l.texto.trim() && l.fotos.length === 0) return { erro: "Escreva um texto ou adicione fotos." };
  if (!(await contratoEhDela(supabase, l.contratoId, user.id))) return { erro: "Contrato não encontrado." };
  const { error } = await supabase
    .from("laudos")
    .insert({ owner_id: user.id, contrato_id: l.contratoId, tipo: l.tipo, texto: l.texto.trim() || null, data: l.data, fotos: l.fotos });
  if (error) return { erro: "Não foi possível salvar. Tente de novo." };
  revalidatePath("/inquilinos", "layout");
  return { ok: true };
}

export async function removerLaudo(form: FormData) {
  const { supabase, user } = await usuario();
  const id = String(form.get("id"));
  const { data } = await supabase.from("laudos").delete().eq("id", id).eq("owner_id", user.id).select("fotos").single();
  if (data?.fotos?.length) await supabase.storage.from("arquivos").remove(data.fotos);
  revalidatePath("/inquilinos", "layout");
}

export async function alternarContrato(form: FormData) {
  const { supabase, user } = await usuario();
  const id = String(form.get("id"));
  const ativo = form.get("ativo") === "true";
  await supabase.from("contratos").update({ ativo }).eq("id", id).eq("owner_id", user.id);
  revalidatePath("/inquilinos", "layout");
  revalidatePath("/painel");
}

export type LeituraContrato =
  | { ok: true; dados: import("@/lib/ia-contrato").DadosContrato }
  | { ok: false; erro: string };

/** Lê o contrato (PDF ou foto) que o navegador já subiu para o Storage e devolve os dados para conferir. */
export async function lerContratoComIA(path: string): Promise<LeituraContrato> {
  const { supabase, user } = await usuario();
  if (!path.startsWith(`${user.id}/`)) return { ok: false, erro: "Arquivo inválido." };
  const { data: blob, error } = await supabase.storage.from("arquivos").download(path);
  if (error || !blob) return { ok: false, erro: "Não consegui abrir o arquivo enviado." };
  const mime = blob.type || (path.endsWith(".pdf") ? "application/pdf" : "image/jpeg");
  if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mime)) {
    return { ok: false, erro: "Envie o contrato em PDF ou foto (JPG/PNG)." };
  }
  try {
    const { lerContrato } = await import("@/lib/ia-contrato");
    const dados = await lerContrato(await blob.arrayBuffer(), mime);
    return { ok: true, dados };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "SEM_CHAVE") return { ok: false, erro: "A leitura por IA ainda não foi ativada (falta a chave da IA na Vercel). Preencha os campos à mão por enquanto." };
    return { ok: false, erro: "A IA não conseguiu ler este contrato. Confira se o PDF não está protegido ou tente uma foto mais nítida." };
  }
}

export async function ajustarFoto(imovelId: string, e: { x: number; y: number; zoom: number }) {
  const { supabase, user } = await usuario();
  const lim = (v: number, a: number, b: number) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a);
  const { error } = await supabase
    .from("imoveis")
    .update({ foto_pos_x: lim(e.x, 0, 100), foto_pos_y: lim(e.y, 0, 100), foto_zoom: lim(e.zoom, 1, 3) })
    .eq("id", imovelId)
    .eq("owner_id", user.id);
  if (error) {
    return { erro: /column|schema cache/i.test(error.message) ? "Falta rodar a migração 007 no Supabase." : "Não foi possível salvar o enquadramento." };
  }
  revalidatePath("/inquilinos", "layout");
  return { ok: true };
}
