"use server";

import { revalidatePath } from "next/cache";
import { carregarPortal, donoPeloToken } from "@/lib/portalDados";
import { enviarEmail } from "@/lib/email";
import { montarRelatorioInquilino, textoRelatorio } from "@/lib/relatorioInquilino";
import { lerMes } from "@/lib/financeiro";
import { fimDasParcelas } from "@/lib/contas";

const dataOk = (d?: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
const SEM_TABELA = "O proprietário ainda precisa terminar a configuração (migração 024).";

/** Link para o inquilino enviar um comprovante direto para o armazenamento. */
export async function urlEnvioPortal(token: string, nome: string) {
  const a = await donoPeloToken(token);
  if (!a) return { erro: "Link inválido." };
  const ext = (nome.split(".").pop() ?? "pdf").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "pdf";
  const path = `${a.dono}/inquilinos/${a.inq.id}/comprovantes/${Date.now()}.${ext}`;
  const { data, error } = await a.db.storage.from("arquivos").createSignedUploadUrl(path);
  if (error || !data) return { erro: "Não foi possível enviar o arquivo agora." };
  return { path, token: data.token };
}

/** O inquilino avisa que pagou o aluguel do mês; o proprietário confere e dá baixa. */
export async function informarPagamento(token: string, d: { referencia: string; pagoEm: string; valor: number; comprovante?: string | null; obs?: string | null }) {
  const a = await donoPeloToken(token);
  if (!a || !a.contratoId) return { erro: "Link inválido." };
  if (!dataOk(d.referencia) || !dataOk(d.pagoEm)) return { erro: "Informe a data do pagamento." };
  if (!(Number(d.valor) > 0)) return { erro: "Informe o valor pago." };
  if (d.comprovante && !d.comprovante.startsWith(`${a.dono}/inquilinos/${a.inq.id}/`)) return { erro: "Comprovante inválido." };
  const { error } = await a.db.from("pagamentos_informados").insert({
    owner_id: a.dono,
    inquilino_id: a.inq.id,
    contrato_id: a.contratoId,
    referencia: d.referencia,
    pago_em: d.pagoEm,
    valor: Math.round(Number(d.valor) * 100) / 100,
    comprovante_path: d.comprovante ?? null,
    obs: d.obs?.slice(0, 500) || null,
  });
  if (error) return { erro: /relation|does not exist|schema cache/i.test(error.message) ? SEM_TABELA : "Não foi possível registrar. Tente de novo." };
  revalidatePath(`/i/${token}`);
  revalidatePath("/painel");
  return { ok: true };
}

// ---------- contas do inquilino (mesma tabela de contas, com origem = 'inquilino') ----------

export type ContaInquilino = { id?: string; descricao: string; categoria?: string | null; valor: number; vencimento: string; repeteMensal: boolean; parcelas?: number | null; fim?: string | null; lembrete: boolean; obs?: string | null };

export async function salvarContaInquilino(token: string, d: ContaInquilino) {
  const a = await donoPeloToken(token);
  if (!a) return { erro: "Link inválido." };
  if (!d.descricao?.trim()) return { erro: "Dê um nome para a conta." };
  if (!(Number(d.valor) > 0)) return { erro: "Informe o valor." };
  if (!dataOk(d.vencimento)) return { erro: "Informe o vencimento." };
  const n = Math.round(Number(d.parcelas ?? 0));
  const parcelado = n >= 2;
  if (d.parcelas != null && !(n >= 2 && n <= 120)) return { erro: "O parcelamento precisa ter de 2 a 120 parcelas." };
  if (d.fim && (!dataOk(d.fim) || d.fim < d.vencimento)) return { erro: "A data final precisa ser depois do primeiro vencimento." };
  const linha = {
    owner_id: a.dono,
    origem: "inquilino",
    inquilino_id: a.inq.id,
    descricao: d.descricao.trim().slice(0, 120),
    categoria: d.categoria?.trim() || null,
    valor: Math.round(Number(d.valor) * 100) / 100,
    vencimento: d.vencimento,
    repete_mensal: !!d.repeteMensal || parcelado,
    fim: parcelado ? fimDasParcelas(d.vencimento, n) : d.repeteMensal ? d.fim || null : null,
    parcelas: parcelado ? n : null,
    lembrete: !!d.lembrete,
    obs: d.obs?.trim().slice(0, 500) || null,
  };
  const r = d.id
    ? await a.db.from("contas").update(linha).eq("id", d.id).eq("owner_id", a.dono).eq("inquilino_id", a.inq.id).eq("origem", "inquilino")
    : await a.db.from("contas").insert(linha);
  if (r.error) return { erro: "Não foi possível salvar a conta." };
  revalidatePath(`/i/${token}/contas`);
  return { ok: true };
}

async function contaDoInquilino(token: string, contaId: string) {
  const a = await donoPeloToken(token);
  if (!a) return null;
  const { data } = await a.db.from("contas").select("id").eq("id", contaId).eq("owner_id", a.dono).eq("inquilino_id", a.inq.id).eq("origem", "inquilino").maybeSingle();
  return data ? a : null;
}

export async function excluirContaInquilino(token: string, contaId: string) {
  const a = await contaDoInquilino(token, contaId);
  if (!a) return { erro: "Conta não encontrada." };
  const { error } = await a.db.from("contas").delete().eq("id", contaId).eq("owner_id", a.dono);
  if (error) return { erro: "Não foi possível excluir." };
  revalidatePath(`/i/${token}/contas`);
  return { ok: true };
}

/** Marca (ou desmarca) a conta como paga no mês. */
export async function marcarContaInquilino(token: string, contaId: string, ref: string, pago: { em: string; valor: number } | null) {
  const a = await contaDoInquilino(token, contaId);
  if (!a) return { erro: "Conta não encontrada." };
  if (!dataOk(ref)) return { erro: "Mês inválido." };
  const r = pago
    ? await a.db.from("contas_pagamentos").upsert({ owner_id: a.dono, conta_id: contaId, referencia: ref, valor_pago: Math.round(pago.valor * 100) / 100, pago_em: pago.em }, { onConflict: "conta_id,referencia" })
    : await a.db.from("contas_pagamentos").delete().eq("conta_id", contaId).eq("referencia", ref).eq("owner_id", a.dono);
  if (r.error) return { erro: "Não foi possível marcar." };
  revalidatePath(`/i/${token}/contas`);
  return { ok: true };
}

// ---------- relatório do inquilino ----------

/** O inquilino confere e aprova o relatório do mês; vai por e-mail para ele e para o proprietário. */
export async function aprovarRelatorioInquilino(token: string, mes: string) {
  const a = await donoPeloToken(token);
  if (!a) return { erro: "Link inválido." };
  const m = lerMes(mes, { ano: 0, mes: 0 });
  if (!m.ano) return { erro: "Mês inválido." };
  const ref = `${mes}-01`;
  const { error } = await a.db.from("relatorios_inquilino").upsert({ owner_id: a.dono, inquilino_id: a.inq.id, referencia: ref, aprovado_em: new Date().toISOString() }, { onConflict: "inquilino_id,referencia" });
  if (error) return { erro: /relation|does not exist|schema cache/i.test(error.message) ? SEM_TABELA : "Não foi possível aprovar." };
  const p = await carregarPortal(token);
  const r = await montarRelatorioInquilino(p.db, p.dono, p.inq, p.contrato, p.imovel, m, p.hoje);
  const texto = textoRelatorio(r, p.inq.nome, `https://tetto-rho.vercel.app/i/${token}/relatorio?mes=${mes}`);
  const assunto = `Relatório de ${r.nomeMes} · ${p.inq.nome}`;
  const destinos = [p.inq.email, p.perfil.email_contato].filter((x: any): x is string => !!x && /@/.test(x));
  let aviso: string | null = null;
  for (const para of [...new Set(destinos)]) {
    const e = await enviarEmail(p.db, p.dono, { para, assunto, texto });
    if ("erro" in e) aviso = "Aprovado, mas o e-mail não foi enviado (o locador precisa configurar o envio).";
  }
  if (destinos.length === 0) aviso = "Aprovado. Não há e-mail cadastrado para enviar.";
  revalidatePath(`/i/${token}/relatorio`);
  return { ok: true, aviso };
}
