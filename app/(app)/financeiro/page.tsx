import Link from "next/link";
import LinhaAluguel, { type DadosLinha } from "@/components/LinhaAluguel";
import LinhaConta, { type DadosLinhaConta } from "@/components/LinhaConta";
import { NovaConta } from "@/components/FormConta";
import PlanilhaFinanceiro from "@/components/PlanilhaFinanceiro";
import CalendarioFinanceiro from "@/components/CalendarioFinanceiro";
import { contexto } from "@/lib/db";
import { linksTemporarios } from "@/lib/arquivos";
import { brl, hojeBR, iso } from "@/lib/formatar";
import { chaveMes, cobraNoMes, lerMes, nomeDoMes, referencia, somarMes, vencimentoNoMes } from "@/lib/financeiro";
import { contaNoMes, vencimentoContaNoMes } from "@/lib/contas";
import type { Item } from "@/lib/itens";

const VISOES = [
  ["lista", "Lista"],
  ["planilha", "Planilha"],
  ["calendario", "Calendário"],
] as const;
const FILTROS = [
  ["todas", "Todas"],
  ["receber", "A receber"],
  ["pagar", "A pagar"],
  ["inquilino", "Do inquilino"],
] as const;
type Visao = (typeof VISOES)[number][0];
type Filtro = (typeof FILTROS)[number][0];

const um = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x) ?? null;

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ mes?: string; ver?: string; filtro?: string }> }) {
  const { db, uid } = await contexto();
  const sp = await searchParams;
  const hoje = hojeBR();
  const hojeIso = iso(hoje.ano, hoje.mes, hoje.dia);
  const m = lerMes(sp.mes, { ano: hoje.ano, mes: hoje.mes });
  const ref = referencia(m);
  const ver: Visao = VISOES.some(([v]) => v === sp.ver) ? (sp.ver as Visao) : "lista";
  const filtro: Filtro = FILTROS.some(([f]) => f === sp.filtro) ? (sp.filtro as Filtro) : "todas";
  const url = (o: { mes?: string; ver?: string; filtro?: string }) => {
    const p = new URLSearchParams({ mes: o.mes ?? chaveMes(m), ver: o.ver ?? ver, filtro: o.filtro ?? filtro });
    return `/financeiro?${p}`;
  };

  const [{ data: contratos }, { data: boletos }, { data: perfil }, { data: contas }, { data: pagamentos, error: erroContas }, { data: inquilinos }] = await Promise.all([
    db.from("contratos").select("*, inquilinos(*), imoveis(*)").eq("owner_id", uid).eq("ativo", true).order("dia_vencimento"),
    db.from("boletos").select("*, baixas(*)").eq("owner_id", uid).eq("referencia", ref),
    db.from("profiles").select("nome, razao_social, cpf_cnpj").eq("id", uid).maybeSingle(),
    db.from("contas").select("*, inquilinos(nome)").eq("owner_id", uid).order("vencimento"),
    db.from("contas_pagamentos").select("*").eq("owner_id", uid).eq("referencia", ref),
    db.from("inquilinos").select("id, nome").eq("owner_id", uid).order("nome"),
  ]);

  // ---- aluguéis
  const doMes = (contratos ?? []).filter((c: any) => cobraNoMes(c, m));
  const caminhos: string[] = [];
  for (const b of boletos ?? []) {
    if (b.pdf_path) caminhos.push(b.pdf_path);
    const bx: any = um(b.baixas);
    if (bx?.recibo_pdf_path) caminhos.push(bx.recibo_pdf_path);
  }
  for (const p of pagamentos ?? []) if (p.comprovante_path) caminhos.push(p.comprovante_path);
  const links = await linksTemporarios(db, caminhos);

  const alugueis: DadosLinha[] = doMes.map((c: any) => {
    const b: any = (boletos ?? []).find((x: any) => x.contrato_id === c.id);
    const bx: any = b ? um(b.baixas) : null;
    const vencimento = b?.vencimento ?? vencimentoNoMes(c, m);
    const pago = b?.situacao === "pago" && !!bx;
    return {
      contratoId: c.id,
      inquilinoId: c.inquilino_id,
      inquilino: c.inquilinos?.nome ?? "Inquilino",
      telefone: c.inquilinos?.telefone ?? null,
      imovel: c.imoveis?.endereco ?? c.imoveis?.nome ?? "—",
      valor: Number(b?.valor ?? c.valor),
      vencimento,
      formaPagamento: c.forma_pagamento ?? "boleto",
      multaPct: c.multa_percentual != null ? Number(c.multa_percentual) : null,
      jurosPct: c.juros_percentual_mes != null ? Number(c.juros_percentual_mes) : null,
      boletoUrl: b?.pdf_path ? links[b.pdf_path] ?? null : null,
      enviado: !!b?.enviado_em,
      situacao: pago ? "pago" : vencimento < hojeIso ? "atrasado" : b?.enviado_em ? "enviado" : "aberto",
      baixa: pago
        ? { numero: bx.numero_recibo, valorPago: Number(bx.valor_pago), dataPagamento: bx.data_pagamento, reciboUrl: bx.recibo_pdf_path ? links[bx.recibo_pdf_path] ?? null : null }
        : null,
    };
  });

  // ---- contas
  const linhasContas: DadosLinhaConta[] = erroContas
    ? []
    : (contas ?? [])
        .filter((c: any) => contaNoMes(c, m))
        .map((c: any) => {
          const p: any = (pagamentos ?? []).find((x: any) => x.conta_id === c.id);
          const vencimento = vencimentoContaNoMes(c, m);
          return {
            conta: {
              id: c.id,
              origem: c.origem,
              inquilinoId: c.inquilino_id,
              descricao: c.descricao,
              categoria: c.categoria,
              valor: Number(c.valor),
              vencimento: c.vencimento,
              repeteMensal: c.repete_mensal,
              fim: c.fim,
              obs: c.obs,
            },
            inquilino: c.inquilinos?.nome ?? null,
            vencimento,
            situacao: p ? "pago" : vencimento < hojeIso ? "atrasado" : "aberto",
            pago: p ? { valor: Number(p.valor_pago), em: p.pago_em, comprovanteUrl: p.comprovante_path ? links[p.comprovante_path] ?? null : null } : null,
          } as DadosLinhaConta;
        })
        .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const minhas = linhasContas.filter((l) => l.conta.origem === "proprietaria");
  const doInquilino = linhasContas.filter((l) => l.conta.origem === "inquilino");

  // ---- lançamentos unificados (planilha e calendário)
  const itens: Item[] = [
    ...alugueis.map<Item>((a) => ({
      id: `a:${a.contratoId}`,
      tipo: "receber",
      descricao: "Aluguel",
      pessoa: a.inquilino,
      detalhe: a.imovel,
      vencimento: a.vencimento,
      valor: a.valor,
      valorPago: a.baixa?.valorPago ?? null,
      pagoEm: a.baixa?.dataPagamento ?? null,
      situacao: a.situacao,
    })),
    ...linhasContas.map<Item>((l) => ({
      id: `c:${l.conta.id}`,
      tipo: l.conta.origem === "inquilino" ? "inquilino" : "pagar",
      descricao: l.conta.descricao,
      pessoa: l.conta.origem === "inquilino" ? l.inquilino ?? "Inquilino" : "Você",
      detalhe: l.conta.categoria,
      vencimento: l.vencimento,
      valor: l.conta.valor,
      valorPago: l.pago?.valor ?? null,
      pagoEm: l.pago?.em ?? null,
      situacao: l.situacao,
    })),
  ]
    .filter((i) => filtro === "todas" || i.tipo === filtro)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));

  // ---- resumo
  const aReceber = alugueis.reduce((s, l) => s + l.valor, 0);
  const recebido = alugueis.reduce((s, l) => s + (l.baixa?.valorPago ?? 0), 0);
  const atrasoReceber = alugueis.filter((l) => l.situacao === "atrasado").reduce((s, l) => s + l.valor, 0);
  const aPagar = minhas.reduce((s, l) => s + l.conta.valor, 0);
  const pago = minhas.reduce((s, l) => s + (l.pago?.valor ?? 0), 0);
  const listaInquilinos = (inquilinos ?? []).map((i: any) => ({ id: i.id, nome: i.nome }));
  const mesTxt = chaveMes(m);
  const mostrar = (f: Filtro) => filtro === "todas" || filtro === f;

  return (
    <>
      <div className="saudacao"><h1>Financeiro</h1></div>

      <div className="navegar-mes">
        <Link href={url({ mes: chaveMes(somarMes(m, -1)) })} className="botao secundario pequeno" aria-label="Mês anterior">‹</Link>
        <b>{nomeDoMes(m)}</b>
        <Link href={url({ mes: chaveMes(somarMes(m, 1)) })} className="botao secundario pequeno" aria-label="Próximo mês">›</Link>
      </div>
      {mesTxt !== chaveMes({ ano: hoje.ano, mes: hoje.mes }) && (
        <p style={{ margin: "-6px 0 14px" }}><Link href={url({ mes: chaveMes({ ano: hoje.ano, mes: hoje.mes }) })} className="link">Voltar para o mês atual</Link></p>
      )}

      <div className="resumo-mes">
        <div className="vidro">
          <span className="rotulo">A receber</span>
          <b>{brl(recebido)}</b>
          <span className="sutil">de {brl(aReceber)}{atrasoReceber ? <span className="texto-atraso"> · {brl(atrasoReceber)} em atraso</span> : null}</span>
        </div>
        <div className="vidro">
          <span className="rotulo">A pagar</span>
          <b>{brl(pago)}</b>
          <span className="sutil">pago de {brl(aPagar)}</span>
        </div>
        <div className="vidro">
          <span className="rotulo">Saldo do mês</span>
          <b className={recebido - pago < 0 ? "texto-atraso" : ""}>{brl(recebido - pago)}</b>
          <span className="sutil">previsto {brl(aReceber - aPagar)}</span>
        </div>
      </div>

      {!perfil?.cpf_cnpj && (
        <div className="aviso" style={{ background: "var(--amarelo-bg)", color: "var(--amarelo)" }}>
          Para os recibos saírem com seu nome e CPF/CNPJ, preencha <Link href="/ajustes" className="link">Ajustes → Dados da locadora</Link>.
        </div>
      )}
      {erroContas && (
        <div className="aviso erro">As contas a pagar precisam da migração 008 no Supabase (arquivo 008_contas.sql). Os aluguéis já funcionam.</div>
      )}

      <div className="barra-financeiro">
        <div className="abas" role="tablist">
          {VISOES.map(([v, nome]) => (
            <Link key={v} href={url({ ver: v })} className={v === ver ? "ativo" : ""} role="tab" aria-selected={v === ver}>{nome}</Link>
          ))}
        </div>
        {!erroContas && <NovaConta inquilinos={listaInquilinos} hoje={hojeIso} />}
      </div>
      <div className="filtros">
        {FILTROS.map(([f, nome]) => (
          <Link key={f} href={url({ filtro: f })} className={`chip${f === filtro ? " ativo" : ""}`}>{nome}</Link>
        ))}
      </div>

      {ver === "planilha" && <PlanilhaFinanceiro itens={itens} nomeArquivo={`financeiro-${mesTxt}`} />}
      {ver === "calendario" && <CalendarioFinanceiro key={mesTxt} itens={itens} ano={m.ano} mes={m.mes} hoje={hojeIso} />}

      {ver === "lista" && (
        <>
          {mostrar("receber") && (
            <>
              <h2 className="titulo-secao">Aluguéis a receber</h2>
              {alugueis.length === 0 ? (
                <div className="vidro aluguel"><p className="sutil" style={{ margin: 0 }}>Nenhum aluguel a receber em {nomeDoMes(m).toLowerCase()}.</p></div>
              ) : (
                <div className="lista-alugueis">
                  {alugueis.map((l) => (
                    <LinhaAluguel key={l.contratoId} l={l} mes={mesTxt} referencia={nomeDoMes(m)} hoje={hojeIso} assinaturaPadrao={perfil?.nome ?? ""} />
                  ))}
                </div>
              )}
            </>
          )}
          {mostrar("pagar") && !erroContas && (
            <>
              <h2 className="titulo-secao">Minhas contas a pagar</h2>
              {minhas.length === 0 ? (
                <div className="vidro aluguel"><p className="sutil" style={{ margin: 0 }}>Nenhuma conta sua neste mês. Use “+ Nova conta” para cadastrar IPTU, condomínio, seguro…</p></div>
              ) : (
                <div className="lista-alugueis">
                  {minhas.map((d) => (
                    <LinhaConta key={d.conta.id} d={d} mes={mesTxt} hoje={hojeIso} inquilinos={listaInquilinos} />
                  ))}
                </div>
              )}
            </>
          )}
          {mostrar("inquilino") && !erroContas && (
            <>
              <h2 className="titulo-secao">Contas do inquilino</h2>
              {doInquilino.length === 0 ? (
                <div className="vidro aluguel"><p className="sutil" style={{ margin: 0 }}>Nenhuma conta do inquilino para acompanhar neste mês.</p></div>
              ) : (
                <div className="lista-alugueis">
                  {doInquilino.map((d) => (
                    <LinhaConta key={d.conta.id} d={d} mes={mesTxt} hoje={hojeIso} inquilinos={listaInquilinos} />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
