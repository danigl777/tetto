import "server-only";
import { contaNoMes, parcelaNoMes, vencimentoContaNoMes } from "@/lib/contas";
import { enviarEmail } from "@/lib/email";
import { antesDoApp, nomeDoMes, type Mes } from "@/lib/financeiro";
import { brl, dataBR, hojeBR, iso } from "@/lib/formatar";
import { urlPortal } from "@/lib/portal";
import { primeiroDiaUtil } from "@/lib/push";

/** E-mails automáticos para os inquilinos: lembrete das contas (véspera e dia) e relatório pronto no 1º dia útil. */
export async function emailsInquilinosDoDia(db: any): Promise<number> {
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const amanhaD = new Date(Date.parse(hoje) + 86400000);
  const amanha = amanhaD.toISOString().slice(0, 10);
  const meses: Mes[] = [{ ano: h.ano, mes: h.mes }];
  if (amanhaD.getUTCMonth() + 1 !== h.mes) meses.push({ ano: amanhaD.getUTCFullYear(), mes: amanhaD.getUTCMonth() + 1 });
  let enviados = 0;

  // anota antes de mandar: se a chave já existe, já foi enviado
  const primeiraVez = async (dono: string, chave: string) => !(await db.from("push_enviados").insert({ owner_id: dono, chave })).error;

  const { data: inqs } = await db.from("inquilinos").select("id, owner_id, nome, email, portal_versao");
  const porId = new Map(((inqs ?? []) as any[]).map((i) => [i.id, i]));

  // 1) contas do inquilino com lembrete
  const { data: contas } = await db.from("contas").select("*").eq("origem", "inquilino").neq("lembrete", false);
  const refs = meses.map((m) => iso(m.ano, m.mes, 1));
  const { data: pags } = await db.from("contas_pagamentos").select("conta_id, referencia").in("referencia", refs);
  const pago = new Set(((pags ?? []) as any[]).map((p) => `${p.conta_id}:${String(p.referencia).slice(0, 10)}`));
  const grupos = new Map<string, string[]>();
  for (const m of meses) {
    for (const c of (contas ?? []) as any[]) {
      if (!c.inquilino_id || !contaNoMes(c, m) || pago.has(`${c.id}:${iso(m.ano, m.mes, 1)}`)) continue;
      const v = vencimentoContaNoMes(c, m);
      if (v !== hoje && v !== amanha) continue;
      const pc = parcelaNoMes(c, m);
      const linha = `• ${c.descricao}${pc ? ` (${pc.k}/${pc.n})` : ""} · ${brl(Number(c.valor))} · vence ${v === hoje ? "HOJE" : "amanhã"} (${dataBR(v)})`;
      grupos.set(c.inquilino_id, [...(grupos.get(c.inquilino_id) ?? []), linha]);
    }
  }
  for (const [id, linhas] of grupos) {
    const i: any = porId.get(id);
    if (!i?.email || !(await primeiraVez(i.owner_id, `email-contas-inq:${id}:${hoje}`))) continue;
    const r = await enviarEmail(db, i.owner_id, {
      para: i.email,
      assunto: linhas.length === 1 ? "Lembrete: conta vencendo" : `Lembrete: ${linhas.length} contas vencendo`,
      texto: `Olá, ${i.nome}!\n\nContas da locação:\n${linhas.join("\n")}\n\nMarque como paga em: ${urlPortal(id, i.portal_versao)}/contas`,
    });
    if ("ok" in r) enviados++;
  }

  // 2) relatório do mês anterior pronto, no 1º dia útil
  const ant: Mes = h.mes === 1 ? { ano: h.ano - 1, mes: 12 } : { ano: h.ano, mes: h.mes - 1 };
  if (h.dia === primeiroDiaUtil(h.ano, h.mes) && !antesDoApp(ant)) {
    const { data: cts } = await db.from("contratos").select("inquilino_id").eq("ativo", true);
    for (const idInq of new Set(((cts ?? []) as any[]).map((c) => c.inquilino_id))) {
      const i: any = porId.get(idInq);
      if (!i?.email || !(await primeiraVez(i.owner_id, `email-rel-inq:${idInq}:${iso(ant.ano, ant.mes, 1)}`))) continue;
      const mesTxt = `${ant.ano}-${String(ant.mes).padStart(2, "0")}`;
      const r = await enviarEmail(db, i.owner_id, {
        para: i.email,
        assunto: `Relatório de ${nomeDoMes(ant)} pronto para conferir`,
        texto: `Olá, ${i.nome}!\n\nO relatório de ${nomeDoMes(ant)} (aluguel, contas, atrasos e histórico) está pronto.\nConfira e aprove em: ${urlPortal(idInq, i.portal_versao)}/relatorio?mes=${mesTxt}\n\nAo aprovar, uma cópia vai para você e para o locador.`,
      });
      if ("ok" in r) enviados++;
    }
  }
  return enviados;
}
