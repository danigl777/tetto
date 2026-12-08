"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { diasNoMes, iso } from "@/lib/formatar";

type R = { ok: true; id?: string } | { erro: string };
const dataOk = (d?: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
const r2 = (n: number) => Math.round(n * 100) / 100;
const dica = (e: { message?: string } | null) =>
  /situacao|vara|advogado|assunto|valor_pago|comprovante_path|processos_arquivos|null value/.test(e?.message ?? "") ? " Rode a migração 014 no Supabase." : "";

function atualizar() {
  revalidatePath("/judiciais", "layout");
  revalidatePath("/financeiro");
  revalidatePath("/painel");
  revalidatePath("/visao-geral");
  revalidatePath("/relatorios");
  revalidatePath("/impostos");
  revalidatePath("/inquilinos", "layout");
}

export type Acordo = { valorTotal: number; numParcelas: number; primeiroVencimento: string; valorParcela?: number | null; pagas?: number; entradaValor?: number | null; entradaData?: string | null; entradaPaga?: boolean };
export type DadosProcesso = {
  id?: string;
  inquilinoId: string;
  numero: string;
  vara?: string | null;
  advogado?: string | null;
  assunto?: string | null;
  situacao: "andamento" | "acordo" | "encerrado";
  obs?: string | null;
  acordo?: Acordo | null;
};

/** Gera as parcelas mês a mês no mesmo dia do 1º vencimento; a última fecha o valor total. */
function montarParcelas(a: Acordo) {
  const n = Math.round(a.numParcelas);
  const base = a.valorTotal - (a.entradaValor && a.entradaValor > 0 ? a.entradaValor : 0); // a entrada sai do total
  const valor = a.valorParcela && a.valorParcela > 0 ? r2(a.valorParcela) : r2(base / n);
  const dia = Number(a.primeiroVencimento.slice(8, 10));
  let ano = Number(a.primeiroVencimento.slice(0, 4)), mes = Number(a.primeiroVencimento.slice(5, 7));
  const lista: { numero: number; vencimento: string; valor: number }[] = [];
  for (let k = 1; k <= n; k++) {
    const v = k === n ? r2(base - valor * (n - 1)) : valor;
    lista.push({ numero: k, vencimento: iso(ano, mes, Math.min(dia, diasNoMes(ano, mes))), valor: v > 0 ? v : valor });
    mes++;
    if (mes > 12) { mes = 1; ano++; }
  }
  return lista;
}

export async function salvarProcesso(d: DadosProcesso): Promise<R> {
  const { db, uid } = await contexto();
  if (!d.numero?.trim()) return { erro: "Informe o número do processo." };
  const { data: inq } = await db.from("inquilinos").select("id").eq("id", d.inquilinoId).eq("owner_id", uid).maybeSingle();
  if (!inq) return { erro: "Escolha o inquilino." };
  const a = d.acordo;
  if (a) {
    if (!(a.valorTotal > 0)) return { erro: "Informe o valor total do acordo." };
    if (!(a.numParcelas >= 1 && a.numParcelas <= 240)) return { erro: "Número de parcelas inválido." };
    if (!dataOk(a.primeiroVencimento)) return { erro: "Informe o vencimento da 1ª parcela." };
    const entrada = a.entradaValor && a.entradaValor > 0 ? a.entradaValor : 0;
    if (entrada && entrada >= a.valorTotal) return { erro: "A entrada precisa ser menor que o valor total do acordo." };
    if (entrada && !dataOk(a.entradaData)) return { erro: "Informe a data da entrada." };
    if (a.valorParcela && a.valorParcela * (a.numParcelas - 1) >= a.valorTotal - entrada) return { erro: "O valor da parcela está alto demais para o total do acordo." };
  }
  const linha: Record<string, unknown> = {
    owner_id: uid,
    inquilino_id: d.inquilinoId,
    numero: d.numero.trim().slice(0, 60),
    vara: d.vara?.trim() || null,
    advogado: d.advogado?.trim() || null,
    assunto: d.assunto?.trim() || null,
    situacao: ["andamento", "acordo", "encerrado"].includes(d.situacao) ? d.situacao : "acordo",
    obs: d.obs?.trim() || null,
  };
  if (a) Object.assign(linha, { valor_acordado: r2(a.valorTotal), num_parcelas: Math.round(a.numParcelas), primeiro_vencimento: a.primeiroVencimento });

  let id = d.id;
  if (id) {
    const { error } = await db.from("processos").update(linha).eq("id", id).eq("owner_id", uid);
    if (error) return { erro: "Não foi possível salvar o processo." + dica(error) };
  } else {
    const { data, error } = await db.from("processos").insert(linha).select("id").single();
    if (error || !data) return { erro: "Não foi possível salvar o processo." + dica(error) };
    id = data.id;
  }

  // acordo novo (ou refeito sem nenhuma parcela paga): gera as parcelas
  if (a && id) {
    const { data: atuais } = await db.from("parcelas_judiciais").select("id, recebida_em").eq("processo_id", id).eq("owner_id", uid);
    if ((atuais ?? []).some((p: any) => p.recebida_em)) {
      if (d.id) { atualizar(); return { ok: true, id }; } // já tem baixa: mantém as parcelas como estão
    }
    await db.from("parcelas_judiciais").delete().eq("processo_id", id).eq("owner_id", uid);
    const pagas = Math.max(0, Math.min(Math.round(a.pagas ?? 0), Math.round(a.numParcelas)));
    const parcelas = montarParcelas(a).map((p) => ({
      owner_id: uid,
      processo_id: id,
      ...p,
      recebida_em: p.numero <= pagas ? p.vencimento : null,
      valor_pago: p.numero <= pagas ? p.valor : null,
    }));
    if (a.entradaValor && a.entradaValor > 0 && a.entradaData) {
      parcelas.unshift({
        owner_id: uid,
        processo_id: id,
        numero: 0,
        vencimento: a.entradaData,
        valor: r2(a.entradaValor),
        recebida_em: a.entradaPaga ? a.entradaData : null,
        valor_pago: a.entradaPaga ? r2(a.entradaValor) : null,
      });
    }
    const { error } = await db.from("parcelas_judiciais").insert(parcelas);
    if (error) return { erro: "O processo foi salvo, mas as parcelas não." + dica(error) };
  }
  atualizar();
  return { ok: true, id };
}

export async function excluirProcesso(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const [{ data: parc }, { data: arqs }] = await Promise.all([
    db.from("parcelas_judiciais").select("comprovante_path").eq("processo_id", id).eq("owner_id", uid),
    db.from("processos_arquivos").select("path").eq("processo_id", id).eq("owner_id", uid),
  ]);
  const { error } = await db.from("processos").delete().eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível apagar." };
  const paths = [...((parc ?? []) as any[]).map((p) => p.comprovante_path), ...((arqs ?? []) as any[]).map((a) => a.path)].filter(Boolean);
  if (paths.length) await db.storage.from("arquivos").remove(paths);
  atualizar();
  return { ok: true };
}

export async function baixarParcela(id: string, valorPago: number, data: string, comprovante?: string | null): Promise<R> {
  const { db, uid } = await contexto();
  if (!(valorPago > 0)) return { erro: "Informe o valor recebido." };
  if (!dataOk(data)) return { erro: "Informe a data do recebimento." };
  if (comprovante && !comprovante.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
  const linha: Record<string, unknown> = { recebida_em: data, valor_pago: r2(valorPago) };
  if (comprovante) linha.comprovante_path = comprovante;
  const { error } = await db.from("parcelas_judiciais").update(linha).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível dar baixa." + dica(error) };
  atualizar();
  return { ok: true };
}

export async function desfazerParcela(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { data } = await db.from("parcelas_judiciais").select("comprovante_path").eq("id", id).eq("owner_id", uid).maybeSingle();
  const { error } = await db.from("parcelas_judiciais").update({ recebida_em: null, valor_pago: null, comprovante_path: null }).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível desfazer." + dica(error) };
  if ((data as any)?.comprovante_path) await db.storage.from("arquivos").remove([(data as any).comprovante_path]);
  atualizar();
  return { ok: true };
}

export async function editarParcela(id: string, vencimento: string, valor: number): Promise<R> {
  const { db, uid } = await contexto();
  if (!dataOk(vencimento)) return { erro: "Data inválida." };
  if (!(valor > 0)) return { erro: "Valor inválido." };
  const { error } = await db.from("parcelas_judiciais").update({ vencimento, valor: r2(valor) }).eq("id", id).eq("owner_id", uid);
  if (error) return { erro: "Não foi possível salvar a parcela." };
  atualizar();
  return { ok: true };
}

export async function anexarArquivoProcesso(processoId: string, path: string, nome: string): Promise<R> {
  const { db, uid } = await contexto();
  if (!path.startsWith(`${uid}/`)) return { erro: "Arquivo inválido." };
  const { data: p } = await db.from("processos").select("id").eq("id", processoId).eq("owner_id", uid).maybeSingle();
  if (!p) return { erro: "Processo não encontrado." };
  const { error } = await db.from("processos_arquivos").insert({ owner_id: uid, processo_id: processoId, path, nome: nome.slice(0, 200) });
  if (error) return { erro: "Não foi possível anexar." + dica(error) };
  revalidatePath("/judiciais", "layout");
  return { ok: true };
}

export async function removerArquivoProcesso(id: string): Promise<R> {
  const { db, uid } = await contexto();
  const { data, error } = await db.from("processos_arquivos").delete().eq("id", id).eq("owner_id", uid).select("path").maybeSingle();
  if (error) return { erro: "Não foi possível remover." };
  if ((data as any)?.path) await db.storage.from("arquivos").remove([(data as any).path]);
  revalidatePath("/judiciais", "layout");
  return { ok: true };
}
