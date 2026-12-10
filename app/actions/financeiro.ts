"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { cobraNoMes, lerMes, nomeDoMes, referencia, vencimentoNoMes } from "@/lib/financeiro";
import { dataBR } from "@/lib/formatar";
import { encargosNoMes } from "@/lib/contas";
import { formatarDoc } from "@/lib/mascaras";
import { gerarReciboPDF } from "@/lib/recibo";
import { lerCertificado } from "@/lib/certificado";

type Resultado = { ok: true; reciboUrl?: string; numero?: string } | { ok?: false; erro: string };

async function contratoDela(contratoId: string) {
  const { db, uid } = await contexto();
  const { data: c } = await db
    .from("contratos")
    .select("*, inquilinos(*), imoveis(*)")
    .eq("id", contratoId)
    .eq("owner_id", uid)
    .maybeSingle();
  return { db, uid, c: c as any };
}

/** Garante que existe o registro do aluguel do mês (criado na primeira ação). */
async function garantirBoleto(contratoId: string, mesTxt: string) {
  const { db, uid, c } = await contratoDela(contratoId);
  if (!c) throw new Error("Contrato não encontrado.");
  const m = lerMes(mesTxt, { ano: 0, mes: 0 });
  if (!m.ano) throw new Error("Mês inválido.");
  if (!cobraNoMes(c, m)) throw new Error("Este contrato não tem aluguel neste mês.");
  const ref = referencia(m);
  const { data: existente } = await db.from("boletos").select("*").eq("owner_id", uid).eq("contrato_id", contratoId).eq("referencia", ref).maybeSingle();
  if (existente) return { db, uid, c, b: existente as any, m };
  const { data: novo, error } = await db
    .from("boletos")
    .insert({ owner_id: uid, contrato_id: contratoId, referencia: ref, vencimento: vencimentoNoMes(c, m), valor: Number(c.valor), situacao: "a_emitir" })
    .select("*")
    .single();
  if (error || !novo) throw new Error("Não foi possível registrar o aluguel do mês.");
  return { db, uid, c, b: novo as any, m };
}

const falha = (e: unknown): Resultado => ({ erro: e instanceof Error ? e.message : "Algo deu errado. Tente de novo." });

export async function anexarBoleto(contratoId: string, mes: string, path: string, linha?: string): Promise<Resultado> {
  try {
    const { db, uid, b } = await garantirBoleto(contratoId, mes);
    if (!path.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
    const antigo = b.pdf_path as string | null;
    const { error } = await db
      .from("boletos")
      .update({ pdf_path: path, linha_digitavel: linha?.trim() || b.linha_digitavel })
      .eq("id", b.id)
      .eq("owner_id", uid);
    if (error) return { erro: "Não foi possível salvar o boleto." };
    if (antigo && antigo !== path) await db.storage.from("arquivos").remove([antigo]);
    revalidatePath("/financeiro");
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function marcarEnviado(contratoId: string, mes: string, enviado: boolean): Promise<Resultado> {
  try {
    const { db, uid, b } = await garantirBoleto(contratoId, mes);
    if (b.situacao === "pago") return { erro: "Este aluguel já foi baixado." };
    await db
      .from("boletos")
      .update({ enviado_em: enviado ? new Date().toISOString() : null, situacao: enviado ? "enviado" : "a_emitir" })
      .eq("id", b.id)
      .eq("owner_id", uid);
    revalidatePath("/financeiro");
    revalidatePath("/painel");
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

function codigoVerificacao() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = randomBytes(8);
  const s = Array.from(b, (x) => a[x % a.length]).join("");
  return `TT-${s.slice(0, 4)}-${s.slice(4)}`;
}

function agoraBR() {
  return new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
}

export async function darBaixa(dados: {
  contratoId: string;
  mes: string;
  vencimento: string;
  valorPago: number;
  dataPagamento: string;
  assinaturaNome: string;
  modo?: "pfx" | "fora"; // fora: assina no Adobe e anexa depois
  certificado?: string; // .pfx em base64
  senhaCertificado?: string;
}): Promise<Resultado> {
  try {
    const { db, uid, c, b, m } = await garantirBoleto(dados.contratoId, dados.mes);
    if (b.situacao === "pago") return { erro: "Este aluguel já foi baixado." };
    const valor = Number(dados.valorPago);
    if (!Number.isFinite(valor) || valor <= 0) return { erro: "Informe o valor pago." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.dataPagamento) || !/^\d{4}-\d{2}-\d{2}$/.test(dados.vencimento)) return { erro: "Confira as datas." };
    const nome = dados.assinaturaNome.trim();
    if (nome.length < 3) return { erro: "Digite seu nome completo para assinar." };
    // o recibo só é liberado assinado com o certificado digital: aqui (.pfx) ou fora, no Adobe
    const fora = dados.modo === "fora";
    let cert: { p12: Buffer; senha: string; titular: string; documento: string | null } | undefined;
    if (!fora) {
      if (!dados.certificado) return { erro: "Escolha o certificado digital (.pfx) para assinar." };
      if (!dados.senhaCertificado) return { erro: "Digite a senha do certificado." };
      const p12 = Buffer.from(dados.certificado, "base64");
      if (p12.length < 500 || p12.length > 200_000) return { erro: "Arquivo de certificado inválido." };
      try {
        const t = lerCertificado(p12, dados.senhaCertificado);
        cert = { p12, senha: dados.senhaCertificado, titular: t.nome, documento: t.documento };
      } catch (e) {
        return { erro: e instanceof Error ? e.message : "Certificado inválido." };
      }
    }

    // número sequencial por ano
    const ano = dados.dataPagamento.slice(0, 4);
    const { data: ultimo } = await db
      .from("baixas")
      .select("numero_recibo")
      .eq("owner_id", uid)
      .like("numero_recibo", `${ano}-%`)
      .order("numero_recibo", { ascending: false })
      .limit(1)
      .maybeSingle();
    const seq = ultimo?.numero_recibo ? Number(String(ultimo.numero_recibo).split("-")[1]) + 1 : 1;
    const numero = `${ano}-${String(seq).padStart(4, "0")}`;

    const { data: perfil } = await db.from("profiles").select("*").eq("id", uid).maybeSingle();
    // IPTU/condomínio que o inquilino reembolsa neste mês (sem a migração 017, nenhum)
    const { data: contasReemb } = await db.from("contas").select("*").eq("owner_id", uid).eq("inquilino_id", c.inquilino_id).eq("reembolso", true);
    const encargos = encargosNoMes(contasReemb ?? [], c, m);
    const codigo = codigoVerificacao();
    const assinadoEm = new Date();
    const inq = c.inquilinos ?? {};
    const pdf = await gerarReciboPDF({
      numero,
      locadora: {
        nome: perfil?.razao_social || perfil?.nome || nome,
        documento: perfil?.cpf_cnpj ? formatarDoc(perfil.cpf_cnpj) : null,
        telefone: perfil?.telefone,
        email: perfil?.email_contato,
      },
      inquilino: { nome: inq.nome ?? "Inquilino", documento: inq.documento ? formatarDoc(inq.documento, inq.tipo_pessoa === "pj" ? "cnpj" : "cpf") : null },
      imovel: c.imoveis?.endereco ?? c.imoveis?.nome ?? "—",
      referencia: nomeDoMes(m),
      vencimento: dataBR(dados.vencimento),
      pagamento: dataBR(dados.dataPagamento),
      valorAluguel: Number(b.valor ?? c.valor),
      encargos,
      valorPago: valor,
      assinatura: { nome, em: agoraBR(), codigo },
      certificado: cert,
      assinaturaExterna: fora,
    });

    const path = `${uid}/recibos/recibo-${numero}-${randomBytes(3).toString("hex")}.pdf`;
    const up = await db.storage.from("arquivos").upload(path, pdf, { contentType: "application/pdf" });
    if (up.error) return { erro: "Não foi possível salvar o recibo." };

    const { error } = await db.from("baixas").insert({
      owner_id: uid,
      boleto_id: b.id,
      vencimento: dados.vencimento,
      valor_pago: valor,
      data_pagamento: dados.dataPagamento,
      numero_recibo: numero,
      assinatura_nome: nome,
      assinatura_em: assinadoEm.toISOString(),
      assinatura_codigo: codigo,
      recibo_pdf_path: path,
      ...(fora ? { recibo_assinado: false } : {}),
    });
    if (error && /recibo_assinado/.test(error.message ?? "")) {
      await db.storage.from("arquivos").remove([path]);
      return { erro: "Para assinar no Adobe, rode a migração 019 no Supabase." };
    }
    if (error) {
      await db.storage.from("arquivos").remove([path]);
      return { erro: "Não foi possível registrar a baixa. Tente de novo." };
    }
    await db.from("boletos").update({ situacao: "pago", vencimento: dados.vencimento }).eq("id", b.id).eq("owner_id", uid);
    // pagamento que o inquilino informou pela página dele: fica conferido
    await db.from("pagamentos_informados").update({ situacao: "confirmado" }).eq("owner_id", uid).eq("contrato_id", c.id).eq("referencia", b.referencia).eq("situacao", "pendente");

    const { data: link } = await db.storage.from("arquivos").createSignedUrl(path, 60 * 60 * 24 * 30, fora ? { download: `recibo-${numero}.pdf` } : undefined);
    // sem revalidar aqui: a janela mostra o recibo e a página atualiza ao concluir
    return { ok: true, reciboUrl: link?.signedUrl, numero };
  } catch (e) {
    return falha(e);
  }
}

/** Desfaz uma baixa feita por engano (o número do recibo não é reaproveitado se houver outro depois). */
export async function desfazerBaixa(contratoId: string, mes: string): Promise<Resultado> {
  try {
    const { db, uid, b } = await garantirBoleto(contratoId, mes);
    const { data: baixa } = await db.from("baixas").delete().eq("boleto_id", b.id).eq("owner_id", uid).select("recibo_pdf_path").maybeSingle();
    if (baixa?.recibo_pdf_path) await db.storage.from("arquivos").remove([baixa.recibo_pdf_path]);
    await db.from("boletos").update({ situacao: b.enviado_em ? "enviado" : "a_emitir" }).eq("id", b.id).eq("owner_id", uid);
    revalidatePath("/financeiro");
    revalidatePath("/painel");
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function salvarLocadora(_: unknown, form: FormData) {
  const { db, uid } = await contexto();
  const v = (k: string) => String(form.get(k) ?? "").trim() || null;
  const doc = v("cpf_cnpj");
  const { error } = await db
    .from("profiles")
    .upsert({ id: uid, nome: v("nome"), razao_social: v("razao_social"), cpf_cnpj: doc ? formatarDoc(doc) : null, telefone: v("telefone"), email_contato: v("email_contato"), site: v("site") });
  revalidatePath("/", "layout");
  return error ? { erro: "Não foi possível salvar." } : { ok: "Dados salvos. Eles aparecem nos recibos e no menu." };
}

/** Link de 30 dias do boleto ou do recibo, para mandar ao inquilino pelo WhatsApp. */
export async function linkParaEnviar(contratoId: string, mes: string, tipo: "boleto" | "recibo"): Promise<{ url?: string; erro?: string }> {
  try {
    const { db, uid, b } = await garantirBoleto(contratoId, mes);
    let path: string | null = b.pdf_path;
    if (tipo === "recibo") {
      const { data: bx } = await db.from("baixas").select("*").eq("boleto_id", b.id).eq("owner_id", uid).maybeSingle();
      if (bx && (bx as any).recibo_assinado === false) return { erro: "Anexe o recibo assinado antes de enviar." };
      path = bx?.recibo_pdf_path ?? null;
    }
    if (!path) return {};
    const { data } = await db.storage.from("arquivos").createSignedUrl(path, 60 * 60 * 24 * 30);
    return { url: data?.signedUrl };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Erro." };
  }
}

/** Recibo assinado fora do app (Adobe): substitui o recibo gerado e libera para envio. */
export async function anexarReciboAssinado(contratoId: string, mes: string, path: string): Promise<Resultado> {
  try {
    const { db, uid, b } = await garantirBoleto(contratoId, mes);
    if (!path.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
    const { data: bx } = await db.from("baixas").select("id, recibo_pdf_path").eq("boleto_id", b.id).eq("owner_id", uid).maybeSingle();
    if (!bx) return { erro: "Este aluguel ainda não tem baixa." };
    const { error } = await db.from("baixas").update({ recibo_pdf_path: path, recibo_assinado: true }).eq("id", (bx as any).id).eq("owner_id", uid);
    if (error) return { erro: "Não foi possível salvar o recibo assinado." };
    const antigo = (bx as any).recibo_pdf_path as string | null;
    if (antigo && antigo !== path) await db.storage.from("arquivos").remove([antigo]);
    const { data: link } = await db.storage.from("arquivos").createSignedUrl(path, 60 * 60 * 24 * 30);
    revalidatePath("/financeiro");
    return { ok: true, reciboUrl: link?.signedUrl };
  } catch (e) {
    return falha(e);
  }
}
