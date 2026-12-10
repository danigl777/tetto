import Link from "next/link";
import CalendarioFinanceiro from "@/components/CalendarioFinanceiro";
import PlanilhaFinanceiro from "@/components/PlanilhaFinanceiro";
import ListaContasInquilino, { NovaContaInquilino, type LinhaContaInq } from "@/components/portal/ContasInquilino";
import { contaNoMes, parcelaNoMes, vencimentoContaNoMes } from "@/lib/contas";
import { antesDoApp, chaveMes, lerMes, nomeDoMes, noApp, referencia, somarMes } from "@/lib/financeiro";
import { brl } from "@/lib/formatar";
import type { Item } from "@/lib/itens";
import { carregarPortal } from "@/lib/portalDados";

/** Contas do inquilino ligadas à locação: lista com check, planilha e calendário. */
export default async function ContasDoInquilino({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ mes?: string; ver?: string; so?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const { db, dono, inq, hoje, mesAtual } = await carregarPortal(token);
  const m = noApp(lerMes(sp.mes, mesAtual));
  const ver = sp.ver === "planilha" || sp.ver === "calendario" ? sp.ver : "lista";
  const so = sp.so === "pagar" || sp.so === "pagas" || sp.so === "atraso" ? sp.so : "";
  const ref = referencia(m);
  const base = `/i/${token}/contas`;
  const url = (o: { mes?: string; ver?: string; so?: string }) => {
    const p = new URLSearchParams({ mes: o.mes ?? chaveMes(m), ver: o.ver ?? ver });
    const s = o.so ?? so;
    if (s) p.set("so", s);
    return `${base}?${p}`;
  };

  const [{ data: contas }, { data: pags }] = await Promise.all([
    db.from("contas").select("*").eq("owner_id", dono).eq("inquilino_id", inq.id).eq("origem", "inquilino"),
    db.from("contas_pagamentos").select("conta_id, referencia, pago_em, valor_pago").eq("owner_id", dono).eq("referencia", ref),
  ]);
  const pago = new Map(((pags ?? []) as any[]).map((p) => [p.conta_id, p]));
  const todas: LinhaContaInq[] = ((contas ?? []) as any[])
    .filter((c) => contaNoMes(c, m))
    .map((c) => {
      const v = vencimentoContaNoMes(c, m);
      const p = pago.get(c.id);
      const pc = parcelaNoMes(c, m);
      return {
        id: c.id,
        ref,
        descricao: c.descricao,
        categoria: c.categoria,
        valor: Number(c.valor),
        vencimento: v,
        parcela: pc ? `${pc.k}/${pc.n}` : null,
        mensal: !!c.repete_mensal,
        lembrete: c.lembrete !== false,
        pagoEm: p?.pago_em ?? null,
        valorPago: p ? Number(p.valor_pago) : null,
        situacao: p ? "pago" : v < hoje ? "atrasado" : "aberto",
        conta: { id: c.id, descricao: c.descricao, categoria: c.categoria, valor: Number(c.valor), vencimento: c.vencimento, repeteMensal: !!c.repete_mensal, parcelas: c.parcelas, fim: c.fim, lembrete: c.lembrete !== false, obs: c.obs },
      } as LinhaContaInq;
    })
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const linhas = todas.filter((l) => !so || (so === "pagas" ? l.pagoEm : so === "atraso" ? l.situacao === "atrasado" : !l.pagoEm));
  const soma = (f: (l: LinhaContaInq) => boolean, v = (l: LinhaContaInq) => l.valor) => todas.filter(f).reduce((t, l) => t + v(l), 0);
  const itens: Item[] = linhas.map((l) => ({ id: l.id, tipo: "pagar", descricao: l.descricao, pessoa: inq.nome, detalhe: l.categoria, vencimento: l.vencimento, valor: l.valor, valorPago: l.valorPago, pagoEm: l.pagoEm, situacao: l.situacao, repete: l.mensal }));
  const cartoes = [
    { so: "pagar", nome: "A pagar", valor: soma((l) => !l.pagoEm), sub: `${todas.filter((l) => !l.pagoEm).length} contas` },
    { so: "pagas", nome: "Pago", valor: soma((l) => !!l.pagoEm, (l) => l.valorPago ?? l.valor), sub: `${todas.filter((l) => l.pagoEm).length} de ${todas.length}` },
    { so: "atraso", nome: "Em atraso", valor: soma((l) => l.situacao === "atrasado"), sub: `${todas.filter((l) => l.situacao === "atrasado").length} contas`, atraso: true },
    { so: "", nome: "Total do mês", valor: soma(() => true), sub: "todas as contas" },
  ];

  return (
    <div className="portal-tela fin">
      <div className="fin-topo">
        <h1>Contas</h1>
        <div className="navegar-mes">
          {antesDoApp(somarMes(m, -1)) ? <span className="botao secundario pequeno nav-off" aria-hidden>‹</span> : <Link href={url({ mes: chaveMes(somarMes(m, -1)) })} className="botao secundario pequeno" aria-label="Mês anterior">‹</Link>}
          <b>{nomeDoMes(m)}</b>
          <Link href={url({ mes: chaveMes(somarMes(m, 1)) })} className="botao secundario pequeno" aria-label="Próximo mês">›</Link>
        </div>
        {chaveMes(m) !== chaveMes(mesAtual) && <Link href={url({ mes: chaveMes(mesAtual) })} className="mes-atual">↺ Voltar para o mês atual</Link>}
        <div className="fin-topo-fim"><NovaContaInquilino token={token} hoje={hoje} /></div>
      </div>
      <div className="resumo-mes ci-resumo">
        {cartoes.map((c) => (
          <Link key={c.nome} href={url({ so: c.so })} scroll={false} className={`vidro resumo-filtro${so === c.so ? " ativo" : ""}`}>
            <span className="rotulo">{c.nome}</span>
            <b className={c.atraso && c.valor > 0 ? "texto-atraso" : ""}>{brl(c.valor)}</b>
            <span className="sutil">{c.sub}</span>
          </Link>
        ))}
      </div>
      <div className="barra-financeiro">
        <div className="abas" role="tablist">
          {[["lista", "Lista"], ["planilha", "Planilha"], ["calendario", "Calendário"]].map(([v, n]) => (
            <Link key={v} href={url({ ver: v })} className={v === ver ? "ativo" : ""} role="tab" aria-selected={v === ver}>{n}</Link>
          ))}
        </div>
      </div>
      <div className="fin-corpo">
        {ver === "lista" && <div className="vidro portal-cartao ci-caixa"><ListaContasInquilino token={token} linhas={linhas} hoje={hoje} /></div>}
        {ver === "planilha" && <PlanilhaFinanceiro itens={itens} nomeArquivo={`contas-${chaveMes(m)}`} />}
        {ver === "calendario" && <CalendarioFinanceiro key={chaveMes(m)} itens={itens} ano={m.ano} mes={m.mes} hoje={hoje} mesTxt={chaveMes(m)} />}
      </div>
    </div>
  );
}
