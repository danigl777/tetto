import "server-only";
import { createHmac } from "crypto";
import { contaNoMes, parcelaNoMes, vencimentoContaNoMes } from "@/lib/contas";
import { cobraNoMes, somarMes, vencimentoNoMes, type Mes } from "@/lib/financeiro";
import { brl, hojeBR, iso } from "@/lib/formatar";
import { estimativa, resumoEstimativa, variacoes } from "@/lib/reajustes";

type Db = any;
export type Tarefa = { id: string; titulo: string; data: string; notas: string; feito: boolean };

const segredo = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "tetto";
/** Senha do link das tarefas: muda só se a chave do servidor mudar. */
export const tokenTarefas = (uid: string) => `${uid}.${createHmac("sha256", segredo()).update(`tarefas:${uid}`).digest("hex").slice(0, 32)}`;
export function donoDoToken(token: string): string | null {
  const [uid] = token.split(".");
  return uid && token === tokenTarefas(uid) ? uid : null;
}

const dataBR = (d: string) => d.split("-").reverse().join("/");
const menosDias = (d: string, n: number) => new Date(Date.parse(d) - n * 86400000).toISOString().slice(0, 10);

/** Tarefas para o Google Tarefas: boleto 10 dias antes, contas no vencimento e reajuste 60 dias antes. */
export async function tarefasDoDono(db: Db, uid: string): Promise<Tarefa[]> {
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const limite = new Date(Date.parse(hoje) + 183 * 86400000).toISOString().slice(0, 10);
  const meses: Mes[] = Array.from({ length: 7 }, (_, i) => i).map((n) => somarMes({ ano: h.ano, mes: h.mes }, n));
  const refs = meses.map((m) => iso(m.ano, m.mes, 1));
  const saida: Tarefa[] = [];

  const [{ data: cts }, { data: boletos }, { data: contas }, { data: pagos }] = await Promise.all([
    db.from("contratos").select("*, inquilinos(nome), imoveis(nome)").eq("owner_id", uid).eq("ativo", true),
    db.from("boletos").select("contrato_id, referencia, enviado_em").eq("owner_id", uid).in("referencia", refs),
    db.from("contas").select("*").eq("owner_id", uid),
    db.from("contas_pagamentos").select("conta_id, referencia").eq("owner_id", uid).in("referencia", refs),
  ]);
  const enviado = new Set(((boletos ?? []) as any[]).filter((b) => b.enviado_em).map((b) => `${b.contrato_id}:${b.referencia}`));
  const pago = new Set(((pagos ?? []) as any[]).map((p) => `${p.conta_id}:${p.referencia}`));
  const nomeDe = (c: any) => (Array.isArray(c.inquilinos) ? c.inquilinos[0] : c.inquilinos)?.nome ?? "Inquilino";

  // aluguel: enviar o boleto 10 dias antes do vencimento
  for (const c of (cts ?? []) as any[]) {
    if ((c.forma_pagamento ?? "boleto") !== "boleto") continue;
    for (const m of meses) {
      if (!cobraNoMes(c, m)) continue;
      const venc = vencimentoNoMes(c, m);
      const data = menosDias(venc, 10);
      if (data > limite || venc < hoje) continue;
      if (c.fim && venc > c.fim) continue; // depois do fim do contrato
      saida.push({
        id: `boleto:${c.id}:${iso(m.ano, m.mes, 1)}`,
        titulo: `Enviar boleto · ${nomeDe(c)}`,
        data,
        notas: `Aluguel ${brl(Number(c.valor))} · vence ${dataBR(venc)}`,
        feito: enviado.has(`${c.id}:${iso(m.ano, m.mes, 1)}`),
      });
    }
  }

  // contas a pagar: no dia do vencimento
  for (const m of meses) {
    for (const c of (contas ?? []) as any[]) {
      if (c.origem === "inquilino" || !contaNoMes(c, m)) continue;
      const venc = vencimentoContaNoMes(c, m);
      if (venc > limite) continue;
      const ref = iso(m.ano, m.mes, 1);
      const feito = pago.has(`${c.id}:${ref}`);
      if (venc < hoje && feito) continue;
      const pc = parcelaNoMes(c, m);
      saida.push({
        id: `conta:${c.id}:${ref}`,
        titulo: `Pagar ${c.descricao}${pc ? ` (${pc.k}/${pc.n})` : ""}`,
        data: venc,
        notas: `${brl(Number(c.valor))} · vence ${dataBR(venc)}`,
        feito,
      });
    }
  }

  // reajuste: avisar o inquilino 60 dias antes
  let series: Record<string, any> | null = null;
  for (const c of (cts ?? []) as any[]) {
    if (!c.inicio) continue;
    series ??= { "IGP-M": await variacoes("IGP-M"), IPCA: await variacoes("IPCA") };
    const e = estimativa(c, series, hoje);
    if (e.faltam < 0 || e.faltam > 243) continue;
    if (c.fim && e.proximo > c.fim) continue; // contrato acaba antes do reajuste
    const data = menosDias(e.proximo, 60);
    saida.push({
      id: `reajuste:${c.id}:${e.proximo}`,
      titulo: `Avisar reajuste · ${nomeDe(c)}`,
      data: data < hoje ? hoje : data,
      notas: `Reajuste ${e.indice} em ${dataBR(e.proximo)}. ${resumoEstimativa(e)}.`,
      feito: false,
    });
  }
  return saida.sort((a, b) => a.data.localeCompare(b.data));
}
