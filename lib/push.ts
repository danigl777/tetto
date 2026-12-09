import "server-only";
import * as webpush from "web-push";
import { contaNoMes, parcelaNoMes, vencimentoContaNoMes } from "@/lib/contas";
import { brl, hojeBR, iso } from "@/lib/formatar";
import { estimativa, resumoEstimativa, variacoes } from "@/lib/reajustes";

type Db = any;

/** Chaves VAPID do app: geradas uma vez e guardadas no banco (nada para configurar na Vercel). */
export async function chavesPush(db: Db): Promise<{ publicKey: string; privateKey: string } | null> {
  const { data, error } = await db.from("push_config").select("public_key, private_key").eq("id", 1).maybeSingle();
  if (error) return null;
  if (data) return { publicKey: data.public_key, privateKey: data.private_key };
  const k = webpush.generateVAPIDKeys();
  const { error: e2 } = await db.from("push_config").insert({ id: 1, public_key: k.publicKey, private_key: k.privateKey });
  if (e2) {
    const { data: outra } = await db.from("push_config").select("public_key, private_key").eq("id", 1).maybeSingle();
    return outra ? { publicKey: outra.public_key, privateKey: outra.private_key } : null;
  }
  return k;
}

export type Mensagem = { titulo: string; texto: string; url: string; tag: string };

/** Manda para todos os aparelhos do dono; apaga inscrições que o celular cancelou. */
export async function enviarPara(db: Db, ownerId: string, m: Mensagem): Promise<number> {
  const chaves = await chavesPush(db);
  if (!chaves) return 0;
  webpush.setVapidDetails("https://tetto-rho.vercel.app", chaves.publicKey, chaves.privateKey);
  const { data: insc } = await db.from("push_inscricoes").select("*").eq("owner_id", ownerId);
  let ok = 0;
  for (const s of (insc ?? []) as any[]) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(m), { TTL: 60 * 60 * 12, urgency: "high" });
      ok++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_inscricoes").delete().eq("id", s.id);
    }
  }
  return ok;
}

// feriados nacionais fixos (o relatório sai no 1º dia útil do mês)
const FERIADOS = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"];
export function primeiroDiaUtil(ano: number, mes: number) {
  for (let d = 1; d <= 10; d++) {
    const dt = new Date(Date.UTC(ano, mes - 1, d));
    const sem = dt.getUTCDay();
    const md = `${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (sem !== 0 && sem !== 6 && !FERIADOS.includes(md)) return d;
  }
  return 1;
}

const INICIO_RELATORIOS = "2026-12-01";
const nomeMesLongo = (ano: number, mes: number) => new Date(Date.UTC(ano, mes - 1, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });

/** Os avisos de hoje para um dono: contas que vencem amanhã ou hoje, e o relatório no 1º dia útil do mês. */
export async function avisosDoDia(db: Db, ownerId: string): Promise<(Mensagem & { chave: string })[]> {
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const amanhaD = new Date(Date.parse(hoje) + 86400000);
  const amanha = amanhaD.toISOString().slice(0, 10);
  const saida: (Mensagem & { chave: string })[] = [];

  const { data: contas } = await db.from("contas").select("*").eq("owner_id", ownerId);
  const meses = [{ ano: h.ano, mes: h.mes }];
  const mA = { ano: amanhaD.getUTCFullYear(), mes: amanhaD.getUTCMonth() + 1 };
  if (mA.mes !== h.mes) meses.push(mA);
  const refs = meses.map((m) => iso(m.ano, m.mes, 1));
  const { data: pagos } = await db.from("contas_pagamentos").select("conta_id, referencia").eq("owner_id", ownerId).in("referencia", refs);
  const pago = new Set(((pagos ?? []) as any[]).map((p) => `${p.conta_id}:${p.referencia}`));

  const hojeL: string[] = [];
  const amanhaL: string[] = [];
  for (const m of meses) {
    for (const c of (contas ?? []) as any[]) {
      if (c.origem === "inquilino" || c.lembrete === false || !contaNoMes(c, m)) continue;
      if (pago.has(`${c.id}:${iso(m.ano, m.mes, 1)}`)) continue;
      const v = vencimentoContaNoMes(c, m);
      const pc = parcelaNoMes(c, m);
      const linha = `${c.descricao}${pc ? ` (${pc.k}/${pc.n})` : ""} · ${brl(Number(c.valor))}`;
      if (v === hoje) hojeL.push(linha);
      else if (v === amanha) amanhaL.push(linha);
    }
  }
  if (hojeL.length) saida.push({ chave: `contas-hoje:${hoje}`, tag: `contas-hoje-${hoje}`, url: "/financeiro", titulo: hojeL.length === 1 ? "Conta vence hoje" : `${hojeL.length} contas vencem hoje`, texto: hojeL.join("\n") });
  if (amanhaL.length) saida.push({ chave: `contas-amanha:${hoje}`, tag: `contas-amanha-${hoje}`, url: "/financeiro", titulo: amanhaL.length === 1 ? "Conta vence amanhã" : `${amanhaL.length} contas vencem amanhã`, texto: amanhaL.join("\n") });

  // reajuste: 60 dias antes, uma vez por reajuste (para avisar o inquilino)
  const { data: cts } = await db.from("contratos").select("*, inquilinos(nome)").eq("owner_id", ownerId).eq("ativo", true);
  let series: Record<string, any> | null = null;
  for (const c of (cts ?? []) as any[]) {
    if (!c.inicio) continue;
    series ??= { "IGP-M": await variacoes("IGP-M"), IPCA: await variacoes("IPCA") };
    const e = estimativa(c, series, hoje);
    if (e.faltam > 60 || e.faltam < 0) continue;
    const nome = (Array.isArray(c.inquilinos) ? c.inquilinos[0] : c.inquilinos)?.nome ?? "Inquilino";
    saida.push({
      chave: `reajuste60:${c.id}:${e.proximo}`,
      tag: `reajuste-${c.id}-${e.proximo}`,
      url: `/reajustes?c=${c.id}`,
      titulo: `Reajuste ${e.indice} em ${e.faltam} dias · ${nome.split(" ")[0]}`,
      texto: `Reajuste em ${e.proximo.split("-").reverse().join("/")}. ${resumoEstimativa(e)}. Avise o inquilino.`,
    });
  }

  // relatório do mês que acabou, no 1º dia útil (só a partir de dezembro/2026)
  const ant = h.mes === 1 ? { ano: h.ano - 1, mes: 12 } : { ano: h.ano, mes: h.mes - 1 };
  if (h.dia === primeiroDiaUtil(h.ano, h.mes) && iso(ant.ano, ant.mes, 1) >= INICIO_RELATORIOS) {
    const nome = nomeMesLongo(ant.ano, ant.mes);
    saida.push({ chave: `relatorio:${ant.ano}-${ant.mes}`, tag: `relatorio-${ant.ano}-${ant.mes}`, url: "/relatorios", titulo: "Relatório pronto para análise", texto: `O relatório de ${nome} está pronto. Confira e aprove em Relatórios.` });
  }
  return saida;
}
