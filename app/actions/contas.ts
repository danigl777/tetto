"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { contaNoMes, fimDasParcelas, vencimentoContaNoMes } from "@/lib/contas";
import { chaveMes, lerMes, referencia, somarMes } from "@/lib/financeiro";
import { diasNoMes, iso } from "@/lib/formatar";

type Resultado = { ok: true; id?: string } | { ok?: false; erro: string };

const dataOk = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const atualizar = () => {
  revalidatePath("/financeiro");
  revalidatePath("/painel");
  revalidatePath("/galpoes", "layout");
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
  imovelId?: string | null;
  descricao: string;
  categoria?: string | null;
  valor: number;
  vencimento: string;
  repeteMensal: boolean;
  fim?: string | null;
  parcelas?: number | null;
  obs?: string | null;
  reembolso?: boolean;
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
  if (d.imovelId) {
    const { data: im } = await db.from("imoveis").select("id").eq("id", d.imovelId).eq("owner_id", uid).maybeSingle();
    if (!im) return { erro: "Galpão não encontrado." };
  }
  const n = Math.round(Number(d.parcelas ?? 0));
  const parcelado = n >= 2;
  if (d.parcelas != null && !(n >= 2 && n <= 120)) return { erro: "O parcelamento precisa ter de 2 a 120 parcelas." };
  const linha: Record<string, unknown> = {
    owner_id: uid,
    imovel_id: d.imovelId || null,
    origem: d.origem,
    inquilino_id: d.inquilinoId || null,
    descricao: d.descricao.trim(),
    categoria: d.categoria?.trim() || null,
    valor: Math.round(Number(d.valor) * 100) / 100,
    vencimento: d.vencimento,
    repete_mensal: !!d.repeteMensal || parcelado,
    fim: parcelado ? fimDasParcelas(d.vencimento, n) : d.repeteMensal ? d.fim || null : null,
    parcelas: parcelado ? n : null,
    obs: d.obs?.trim() || null,
  };
  // reembolsada: o inquilino do galpão paga junto com o aluguel
  if (d.reembolso) {
    if (!d.imovelId) return { erro: "Para o inquilino reembolsar, escolha de qual galpão é a conta." };
    const { data: ct } = await db.from("contratos").select("inquilino_id").eq("owner_id", uid).eq("imovel_id", d.imovelId).eq("ativo", true).limit(1).maybeSingle();
    if (!ct) return { erro: "Esse galpão não tem inquilino com contrato ativo." };
    linha.inquilino_id = ct.inquilino_id;
    linha.reembolso = true;
  } else if (d.id) {
    linha.reembolso = false;
  }
  const gravar = (l: Record<string, unknown>) =>
    d.id ? db.from("contas").update(l).eq("id", d.id).eq("owner_id", uid).select("id").maybeSingle() : db.from("contas").insert(l).select("id").single();
  let { data: salva, error } = await gravar(linha);
  // sem as migrações 012/013 as colunas novas não existem: salva sem elas (se não forem usadas)
  for (let i = 0; i < 3 && error; i++) {
    if (/reembolso/.test(error.message ?? "")) {
      if (d.reembolso) return { erro: "Para o inquilino reembolsar a conta, rode a migração 017 no Supabase." };
      delete linha.reembolso;
    } else if (/imovel_id/.test(error.message ?? "")) {
      if (d.imovelId) return { erro: "Para ligar a conta a um galpão, rode a migração 012 no Supabase." };
      delete linha.imovel_id;
    } else if (/parcelas/.test(error.message ?? "")) {
      if (parcelado) return { erro: "Para parcelar, rode a migração 013 no Supabase." };
      delete linha.parcelas;
    } else break;
    ({ data: salva, error } = await gravar(linha));
  }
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
 * Muda o vencimento de uma conta só no mês aberto.
 * Conta única: troca a data. Conta que repete: só este mês muda; os outros meses seguem a programação original.
 */
export async function moverConta(contaId: string, mes: string, novaData: string): Promise<Resultado> {
  const { db, uid, conta } = await contaDela(contaId);
  if (!conta) return { erro: "Conta não encontrada." };
  if (!dataOk(novaData)) return { erro: "Data inválida." };
  const m = lerMes(mes, { ano: 0, mes: 0 });
  if (!m.ano || !contaNoMes(conta, m)) return { erro: "Esta conta não vence neste mês." };

  if (!conta.repete_mensal) {
    const { error } = await db.from("contas").update({ vencimento: novaData }).eq("id", contaId).eq("owner_id", uid);
    if (error) return { erro: "Não foi possível mudar a data." };
    // conta única que mudou de mês: pagamento e anexos acompanham
    if (novaData.slice(0, 7) !== conta.vencimento.slice(0, 7)) {
      const novaRef = novaData.slice(0, 7) + "-01";
      await db.from("contas_pagamentos").update({ referencia: novaRef }).eq("conta_id", contaId).eq("owner_id", uid);
      await db.from("contas_arquivos").update({ referencia: novaRef }).eq("conta_id", contaId).eq("owner_id", uid);
    }
    atualizar();
    return { ok: true };
  }

  const chave = chaveMes(m);
  const ajustes = { ...((conta.vencimentos_mes as Record<string, string>) ?? {}) };
  const original = vencimentoContaNoMes({ ...conta, vencimentos_mes: {} }, m);
  if (novaData === original) delete ajustes[chave];
  else ajustes[chave] = novaData;
  const { error } = await db.from("contas").update({ vencimentos_mes: ajustes }).eq("id", contaId).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível mudar a data." + (error.message?.includes("vencimentos_mes") ? " Rode a migração 011 no Supabase." : "") };
  atualizar();
  return { ok: true };
}
