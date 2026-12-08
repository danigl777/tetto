"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { contaNoMes } from "@/lib/contas";
import { chaveMes, lerMes, referencia, somarMes } from "@/lib/financeiro";
import { diasNoMes, iso } from "@/lib/formatar";

type Resultado = { ok: true; id?: string } | { ok?: false; erro: string };

const dataOk = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const atualizar = () => {
  revalidatePath("/financeiro");
  revalidatePath("/painel");
};
const detalhe = (e: { message?: string } | null) =>
  e?.message?.includes("contas_arquivos")
    ? " Rode a migração 009 no Supabase."
    : e?.message?.includes("contas_pagamentos") || e?.message?.includes("categoria")
      ? " Rode a migração 008 no Supabase."
      : "";

async function contaDela(contaId: string) {
  const { db, uid } = await contexto();
  const { data } = await db.from("contas").select("*").eq("id", contaId).eq("owner_id", uid).maybeSingle();
  return { db, uid, conta: data as any };
}

export type DadosConta = {
  id?: string;
  origem: "proprietaria" | "inquilino";
  inquilinoId?: string | null;
  descricao: string;
  categoria?: string | null;
  valor: number;
  vencimento: string;
  repeteMensal: boolean;
  fim?: string | null;
  obs?: string | null;
};

export async function salvarConta(d: DadosConta): Promise<Resultado> {
  const { db, uid } = await contexto();
  if (!d.descricao?.trim()) return { erro: "Dê um nome para a conta." };
  if (!(Number(d.valor) > 0)) return { erro: "Informe o valor." };
  if (!dataOk(d.vencimento)) return { erro: "Informe o vencimento." };
  if (d.origem === "inquilino" && !d.inquilinoId) return { erro: "Escolha o inquilino." };
  if (d.fim && (!dataOk(d.fim) || d.fim < d.vencimento)) return { erro: "A data final precisa ser depois do primeiro vencimento." };
  if (d.inquilinoId) {
    const { data: inq } = await db.from("inquilinos").select("id").eq("id", d.inquilinoId).eq("owner_id", uid).maybeSingle();
    if (!inq) return { erro: "Inquilino não encontrado." };
  }
  const linha = {
    owner_id: uid,
    origem: d.origem,
    inquilino_id: d.inquilinoId || null,
    descricao: d.descricao.trim(),
    categoria: d.categoria?.trim() || null,
    valor: Math.round(Number(d.valor) * 100) / 100,
    vencimento: d.vencimento,
    repete_mensal: !!d.repeteMensal,
    fim: d.repeteMensal ? d.fim || null : null,
    obs: d.obs?.trim() || null,
  };
  const { data: salva, error } = d.id
    ? await db.from("contas").update(linha).eq("id", d.id).eq("owner_id", uid).select("id").maybeSingle()
    : await db.from("contas").insert(linha).select("id").single();
  if (error || !salva) return { erro: "Não foi possível salvar a conta." + detalhe(error) };
  atualizar();
  return { ok: true, id: salva.id };
}

export async function pagarConta(contaId: string, mes: string, valorPago: number, pagoEm: string, comprovantePath?: string | null): Promise<Resultado> {
  const { db, uid, conta } = await contaDela(contaId);
  if (!conta) return { erro: "Conta não encontrada." };
  const m = lerMes(mes, { ano: 0, mes: 0 });
  if (!m.ano || !contaNoMes(conta, m)) return { erro: "Esta conta não vence neste mês." };
  if (!(Number(valorPago) > 0)) return { erro: "Informe o valor pago." };
  if (!dataOk(pagoEm)) return { erro: "Informe a data do pagamento." };
  if (comprovantePath && !comprovantePath.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
  const { error } = await db.from("contas_pagamentos").upsert(
    { owner_id: uid, conta_id: contaId, referencia: referencia(m), valor_pago: Math.round(Number(valorPago) * 100) / 100, pago_em: pagoEm, comprovante_path: comprovantePath || null },
    { onConflict: "conta_id,referencia" },
  );
  if (error) return { erro: "Não foi possível registrar o pagamento." + detalhe(error) };
  atualizar();
  return { ok: true };
}

export async function desfazerPagamento(contaId: string, mes: string): Promise<Resultado> {
  const { db, uid } = await contexto();
  const m = lerMes(mes, { ano: 0, mes: 0 });
  const { data } = await db
    .from("contas_pagamentos")
    .delete()
    .eq("conta_id", contaId)
    .eq("owner_id", uid)
    .eq("referencia", referencia(m))
    .select("comprovante_path")
    .maybeSingle();
  if (data?.comprovante_path) await db.storage.from("arquivos").remove([data.comprovante_path]);
  atualizar();
  return { ok: true };
}

/** Conta que repete: para de aparecer a partir deste mês (o histórico fica). Conta única: é apagada. */
export async function encerrarConta(contaId: string, mes: string): Promise<Resultado> {
  const { db, uid, conta } = await contaDela(contaId);
  if (!conta) return { erro: "Conta não encontrada." };
  const m = lerMes(mes, { ano: 0, mes: 0 });
  const inicioMes = iso(m.ano, m.mes, 1);
  if (conta.repete_mensal && conta.vencimento < inicioMes) {
    const ant = somarMes(m, -1);
    const { error } = await db.from("contas").update({ fim: iso(ant.ano, ant.mes, diasNoMes(ant.ano, ant.mes)) }).eq("id", contaId).eq("owner_id", uid);
    if (error) return { erro: "Não foi possível encerrar." + detalhe(error) };
    // pagamentos deste mês em diante deixam de valer
    await db.from("contas_pagamentos").delete().eq("conta_id", contaId).eq("owner_id", uid).gte("referencia", inicioMes);
  } else {
    return excluirConta(contaId);
  }
  atualizar();
  return { ok: true };
}

export async function excluirConta(contaId: string): Promise<Resultado> {
  const { db, uid } = await contexto();
  const [{ data: pags }, { data: anexos }] = await Promise.all([
    db.from("contas_pagamentos").select("comprovante_path").eq("conta_id", contaId).eq("owner_id", uid),
    db.from("contas_arquivos").select("path").eq("conta_id", contaId).eq("owner_id", uid),
  ]);
  const arquivos = [...(pags ?? []).map((p: any) => p.comprovante_path), ...(anexos ?? []).map((a: any) => a.path)].filter(Boolean);
  const { error } = await db.from("contas").delete().eq("id", contaId).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível apagar a conta." };
  if (arquivos.length) await db.storage.from("arquivos").remove(arquivos);
  atualizar();
  return { ok: true };
}

/** Boleto ou nota da conta, guardado no mês (contas que repetem têm um por mês). */
export async function anexarArquivoConta(contaId: string, mes: string, path: string, nome: string): Promise<Resultado> {
  const { db, uid, conta } = await contaDela(contaId);
  if (!conta) return { erro: "Conta não encontrada." };
  if (!path.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
  const m = lerMes(mes, { ano: 0, mes: 0 });
  if (!m.ano) return { erro: "Mês inválido." };
  const { error } = await db.from("contas_arquivos").insert({ owner_id: uid, conta_id: contaId, referencia: referencia(m), path, nome: nome.slice(0, 200) });
  if (error) {
    await db.storage.from("arquivos").remove([path]);
    return { erro: "Não foi possível anexar o arquivo." + detalhe(error) };
  }
  atualizar();
  return { ok: true };
}

export async function removerArquivoConta(arquivoId: string): Promise<Resultado> {
  const { db, uid } = await contexto();
  const { data } = await db.from("contas_arquivos").delete().eq("id", arquivoId).eq("owner_id", uid).select("path").maybeSingle();
  if (data?.path) await db.storage.from("arquivos").remove([data.path]);
  atualizar();
  return { ok: true };
}

/**
 * Muda o vencimento de uma conta a partir do mês aberto.
 * Conta única: só troca a data. Conta que repete: os meses anteriores ficam como estavam
 * e deste mês em diante passa a vencer no novo dia (inclusive pagamentos e anexos já lançados).
 */
export async function moverConta(contaId: string, mes: string, novaData: string): Promise<Resultado> {
  const { db, uid, conta } = await contaDela(contaId);
  if (!conta) return { erro: "Conta não encontrada." };
  if (!dataOk(novaData)) return { erro: "Data inválida." };
  const m = lerMes(mes, { ano: 0, mes: 0 });
  if (!m.ano || !contaNoMes(conta, m)) return { erro: "Esta conta não vence neste mês." };
  const inicioMes = iso(m.ano, m.mes, 1);

  if (!conta.repete_mensal || conta.vencimento >= inicioMes) {
    // conta única, ou o mês aberto é o primeiro da conta: basta trocar a data
    if (conta.repete_mensal && conta.fim && novaData > conta.fim) return { erro: "A nova data passa do fim da repetição." };
    const { error } = await db.from("contas").update({ vencimento: novaData }).eq("id", contaId).eq("owner_id", uid);
    if (error) return { erro: "Não foi possível mudar a data." };
    // conta única que mudou de mês: pagamento e anexos acompanham
    if (!conta.repete_mensal && novaData.slice(0, 7) !== conta.vencimento.slice(0, 7)) {
      const novaRef = novaData.slice(0, 7) + "-01";
      await db.from("contas_pagamentos").update({ referencia: novaRef }).eq("conta_id", contaId).eq("owner_id", uid);
      await db.from("contas_arquivos").update({ referencia: novaRef }).eq("conta_id", contaId).eq("owner_id", uid);
    }
    atualizar();
    return { ok: true };
  }

  // repete e já tem meses anteriores: encerra a antiga no mês passado e continua numa nova a partir daqui
  if (!novaData.startsWith(chaveMes(m))) return { erro: "Para conta que repete, escolha um dia dentro do mesmo mês." };
  const ant = somarMes(m, -1);
  const { data: nova, error } = await db
    .from("contas")
    .insert({
      owner_id: uid,
      origem: conta.origem,
      inquilino_id: conta.inquilino_id,
      descricao: conta.descricao,
      categoria: conta.categoria,
      valor: conta.valor,
      vencimento: novaData,
      repete_mensal: true,
      fim: conta.fim,
      obs: conta.obs,
      lembrete: conta.lembrete,
    })
    .select("id")
    .single();
  if (error || !nova) return { erro: "Não foi possível mudar a data." + detalhe(error) };
  await db.from("contas").update({ fim: iso(ant.ano, ant.mes, diasNoMes(ant.ano, ant.mes)) }).eq("id", contaId).eq("owner_id", uid);
  await db.from("contas_pagamentos").update({ conta_id: nova.id }).eq("conta_id", contaId).eq("owner_id", uid).gte("referencia", inicioMes);
  await db.from("contas_arquivos").update({ conta_id: nova.id }).eq("conta_id", contaId).eq("owner_id", uid).gte("referencia", inicioMes);
  atualizar();
  return { ok: true, id: nova.id };
}
