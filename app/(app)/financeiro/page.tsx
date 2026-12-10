import Link from "next/link";
import LinhaAluguel, { type DadosLinha } from "@/components/LinhaAluguel";
import LinhaConta, { type DadosLinhaConta } from "@/components/LinhaConta";
import { NovaConta } from "@/components/FormConta";
import PlanilhaFinanceiro from "@/components/PlanilhaFinanceiro";
import CalendarioFinanceiro from "@/components/CalendarioFinanceiro";
import { contexto } from "@/lib/db";
import { linksTemporarios } from "@/lib/arquivos";
import { brl, dataBR, hojeBR, iso, nomeCurto, rotuloParcela } from "@/lib/formatar";
import { parcelasDoMes, type ParcelaMes } from "@/lib/judiciais";
import { BotaoBaixaParcela } from "@/components/Judiciais";
import { antesDoApp, chaveMes, cobraNoMes, lerMes, noApp, nomeDoMes, referencia, somarMes, vencimentoNoMes, type Mes } from "@/lib/financeiro";
import { contaNoMes, encargosNoMes, parcelaNoMes, somaEncargos, sugerirGalpao, vencimentoContaNoMes, valorLocacao } from "@/lib/contas";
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
] as const;
type Visao = (typeof VISOES)[number][0];
type Filtro = (typeof FILTROS)[number][0];

const um = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x) ?? null;

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ mes?: string; ver?: string; filtro?: string; aba?: string; contas?: string; so?: string }> }) {
  const { db, uid } = await contexto();
  const sp = await searchParams;
  const hoje = hojeBR();
  const hojeIso = iso(hoje.ano, hoje.mes, hoje.dia);
  const m = noApp(lerMes(sp.mes, { ano: hoje.ano, mes: hoje.mes }));
  const ref = referencia(m);
  const ver: Visao = VISOES.some(([v]) => v === sp.ver) ? (sp.ver as Visao) : "lista";
  const filtro: Filtro = FILTROS.some(([f]) => f === sp.filtro) ? (sp.filtro as Filtro) : "todas";
  const aba = sp.aba === "boletos" || sp.aba === "recebidos" ? sp.aba : "receber";
  const abaContas = sp.contas === "pagas" ? "pagas" : "pagar";
  const so = sp.so === "abertos" || sp.so === "pagos" ? sp.so : "";
  const url = (o: { mes?: string; ver?: string; filtro?: string; aba?: string; contas?: string; so?: string }) => {
    const p = new URLSearchParams({ mes: o.mes ?? chaveMes(m), ver: o.ver ?? ver, filtro: o.filtro ?? filtro, aba: o.aba ?? aba, contas: o.contas ?? abaContas });
    const s2 = o.so ?? (o.filtro !== undefined ? "" : so);
    if (s2) p.set("so", s2);
    return `/financeiro?${p}`;
  };

  const [{ data: contratos }, { data: boletos }, { data: perfil }, { data: contas }, { data: pagamentos, error: erroContas }, { data: galpoes }, { data: anexosContas }] = await Promise.all([
    db.from("contratos").select("*, inquilinos(*), imoveis(*)").eq("owner_id", uid).eq("ativo", true).order("dia_vencimento"),
    db.from("boletos").select("*, baixas(*)").eq("owner_id", uid).eq("referencia", ref),
    db.from("profiles").select("nome, razao_social, cpf_cnpj").eq("id", uid).maybeSingle(),
    db.from("contas").select("*, inquilinos(nome)").eq("owner_id", uid).order("vencimento"),
    db.from("contas_pagamentos").select("*").eq("owner_id", uid).eq("referencia", ref),
    db.from("imoveis").select("id, nome, endereco").eq("owner_id", uid).order("nome"),
    // boletos e notas das contas (sem a migração 009, a lista fica vazia)
    db.from("contas_arquivos").select("id, conta_id, path, nome").eq("owner_id", uid).eq("referencia", ref).order("created_at"),
  ]);
  // pagamentos feitos NESTE mês de vencimentos de outros meses: contam no mês em que foram pagos
  const iniMes = iso(m.ano, m.mes, 1);
  const fimMes = iso(m.ano, m.mes, new Date(Date.UTC(m.ano, m.mes, 0)).getUTCDate());
  const [{ data: boletosFora }, { data: pagamentosFora }] = await Promise.all([
    db.from("boletos").select("*, baixas!inner(*)").eq("owner_id", uid).neq("referencia", ref).gte("baixas.data_pagamento", iniMes).lte("baixas.data_pagamento", fimMes),
    db.from("contas_pagamentos").select("*").eq("owner_id", uid).neq("referencia", ref).gte("pago_em", iniMes).lte("pago_em", fimMes),
  ]);
  const noMes = (d?: string | null) => !!d && d >= iniMes && d <= fimMes;

  // ---- acordos judiciais: as parcelas entram como valores a receber
  const parcelasJud = (await parcelasDoMes(db, uid, m)).filter((p) => !p.recebidaEm || noMes(p.recebidaEm));
  const situacaoParcela = (p: ParcelaMes) => (p.recebidaEm ? "pago" : p.vencimento < hojeIso ? "atrasado" : "aberto");

  // ---- aluguéis
  const doMes = (contratos ?? []).filter((c: any) => cobraNoMes(c, m));
  const caminhos: string[] = [];
  for (const b of [...(boletos ?? []), ...(boletosFora ?? [])]) {
    if (b.pdf_path) caminhos.push(b.pdf_path);
    const bx: any = um(b.baixas);
    if (bx?.recibo_pdf_path) caminhos.push(bx.recibo_pdf_path);
  }
  for (const p of [...(pagamentos ?? []), ...(pagamentosFora ?? [])]) if (p.comprovante_path) caminhos.push(p.comprovante_path);
  for (const a of anexosContas ?? []) caminhos.push(a.path);
  const links = await linksTemporarios(db, caminhos);

  const linhaAluguel = (c: any, b: any, mm: Mes, mesRef?: string): DadosLinha => {
    const bx: any = b ? um(b.baixas) : null;
    const vencimento = b?.vencimento ?? vencimentoNoMes(c, mm);
    const pago = b?.situacao === "pago" && !!bx;
    return {
      mesRef,
      contratoId: c.id,
      inquilinoId: c.inquilino_id,
      inquilino: c.inquilinos?.nome ?? "Inquilino",
      telefone: c.inquilinos?.telefone ?? null,
      imovel: c.imoveis?.endereco ?? c.imoveis?.nome ?? "—",
      aluguel: Number(b?.valor ?? c.valor),
      encargos: encargosNoMes(contas ?? [], c, mm),
      valor: valorLocacao(c, contas ?? [], mm, b?.valor ?? c.valor),
      vencimento,
      formaPagamento: c.forma_pagamento ?? "boleto",
      multaPct: c.multa_percentual != null ? Number(c.multa_percentual) : null,
      jurosPct: c.juros_percentual_mes != null ? Number(c.juros_percentual_mes) : null,
      boletoUrl: b?.pdf_path ? links[b.pdf_path] ?? null : null,
      enviado: !!b?.enviado_em,
      enviadoEm: b?.enviado_em ?? null,
      dataEnvio: new Date(Date.parse(vencimento) - (c.boleto_envio_dias ?? 10) * 86400000).toISOString().slice(0, 10),
      situacao: pago ? "pago" : vencimento < hojeIso ? "atrasado" : b?.enviado_em ? "enviado" : "aberto",
      baixa: pago
        ? { numero: bx.numero_recibo, valorPago: Number(bx.valor_pago), dataPagamento: bx.data_pagamento, reciboUrl: bx.recibo_pdf_path ? links[bx.recibo_pdf_path] ?? null : null, assinado: bx.recibo_assinado !== false }
        : null,
    };
  };
  const alugueis: DadosLinha[] = [
    // do mês: sai daqui se foi pago em outro mês
    ...doMes
      .map((c: any) => linhaAluguel(c, (boletos ?? []).find((x: any) => x.contrato_id === c.id), m))
      .filter((l) => !l.baixa || noMes(l.baixa.dataPagamento)),
    // de outros meses, pagos neste mês
    ...((boletosFora ?? []) as any[]).flatMap((b) => {
      const c = (contratos ?? []).find((x: any) => x.id === b.contrato_id);
      if (!c) return [];
      const mm = { ano: Number(b.referencia.slice(0, 4)), mes: Number(b.referencia.slice(5, 7)) };
      return [linhaAluguel(c, b, mm, chaveMes(mm))];
    }),
  ];

  // ---- contas
  const nomeGalpao = new Map<string, string>((galpoes ?? []).map((g: any) => [g.id, g.nome]));
  const listaGalpoes = (galpoes ?? []).map((g: any) => {
    const ct: any = (contratos ?? []).find((c: any) => c.imovel_id === g.id && c.inquilinos);
    return { id: g.id, nome: g.nome, endereco: g.endereco, inquilino: ct ? { id: ct.inquilino_id, nome: ct.inquilinos.nome } : null };
  });
  const linhaConta = (c: any, p: any, mm: Mes, mesRef?: string): DadosLinhaConta => {
          const vencimento = vencimentoContaNoMes(c, mm);
          return {
            mesRef,
            conta: {
              id: c.id,
              origem: c.origem,
              inquilinoId: c.inquilino_id,
              imovelId: c.imovel_id ?? null,
              descricao: c.descricao,
              categoria: c.categoria,
              valor: Number(c.valor),
              vencimento: c.vencimento,
              repeteMensal: c.repete_mensal,
              fim: c.fim,
              obs: c.obs,
              parcelas: c.parcelas ?? null,
              reembolso: !!c.reembolso,
            },
            reembolsoDe: c.reembolso ? (contratos ?? []).find((x: any) => x.inquilino_id === c.inquilino_id)?.inquilinos?.nome ?? null : null,
            parcela: parcelaNoMes(c, mm),
            inquilino: nomeGalpao.get(c.imovel_id ?? sugerirGalpao(`${c.descricao} ${c.obs ?? ""}`, listaGalpoes) ?? "") || c.inquilinos?.nome || null,
            vencimento,
            situacao: p ? "pago" : vencimento < hojeIso ? "atrasado" : "aberto",
            arquivos: (mesRef ? [] : anexosContas ?? [])
              .filter((a: any) => a.conta_id === c.id)
              .map((a: any) => ({ id: a.id, nome: a.nome ?? "Arquivo", url: links[a.path] ?? null })),
            pago: p ? { valor: Number(p.valor_pago), em: p.pago_em, comprovanteUrl: p.comprovante_path ? links[p.comprovante_path] ?? null : null } : null,
          } as DadosLinhaConta;
  };
  const linhasContas: DadosLinhaConta[] = erroContas
    ? []
    : [
        ...(contas ?? [])
          .filter((c: any) => c.origem !== "inquilino" && contaNoMes(c, m))
          .map((c: any) => linhaConta(c, (pagamentos ?? []).find((x: any) => x.conta_id === c.id), m))
          .filter((d) => !d.pago || noMes(d.pago.em)),
        ...((pagamentosFora ?? []) as any[]).flatMap((p) => {
          const c = (contas ?? []).find((x: any) => x.id === p.conta_id);
          if (!c) return [];
          const mm = { ano: Number(p.referencia.slice(0, 4)), mes: Number(p.referencia.slice(5, 7)) };
          return [linhaConta(c, p, mm, chaveMes(mm))];
        }),
      ].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const minhas = linhasContas;

  // ---- lançamentos unificados (planilha e calendário)
  const itens: Item[] = [
    ...alugueis.map<Item>((a) => ({
      id: `a:${a.contratoId}:${a.mesRef ?? ""}`,
      tipo: "receber",
      descricao: "Aluguel",
      pessoa: nomeCurto(a.inquilino),
      detalhe: a.imovel,
      vencimento: a.vencimento,
      valor: a.valor,
      valorPago: a.baixa?.valorPago ?? null,
      pagoEm: a.baixa?.dataPagamento ?? null,
      situacao: a.situacao,
    })),
    ...parcelasJud.map<Item>((p) => ({
      id: `j:${p.id}`,
      tipo: "receber",
      descricao: `Acordo judicial · ${rotuloParcela(p.numero, p.total)}`,
      pessoa: nomeCurto(p.inquilino),
      detalhe: p.processo ? `Processo ${p.processo}` : null,
      vencimento: p.vencimento,
      valor: p.valor,
      valorPago: p.valorPago,
      pagoEm: p.recebidaEm,
      situacao: situacaoParcela(p),
    })),
    ...linhasContas.map<Item>((l) => ({
      id: `c:${l.conta.id}:${l.mesRef ?? ""}`,
      tipo: "pagar",
      descricao: l.parcela ? `${l.conta.descricao} · ${l.parcela.k} de ${l.parcela.n}` : l.conta.descricao,
      pessoa: l.inquilino ?? "Você",
      detalhe: l.conta.categoria,
      vencimento: l.vencimento,
      valor: l.conta.valor,
      valorPago: l.pago?.valor ?? null,
      pagoEm: l.pago?.em ?? null,
      situacao: l.situacao,
      repete: l.conta.repeteMensal && !l.parcela,
    })),
  ]
    .filter((i) => filtro === "todas" || i.tipo === filtro)
    .filter((i) => !so || (so === "pagos" ? !!i.pagoEm : !i.pagoEm))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));

  // ---- resumo
  const aReceber = alugueis.reduce((s, l) => s + l.valor, 0) + parcelasJud.reduce((s, p) => s + p.valor, 0);
  const recebido = alugueis.reduce((s, l) => s + (l.baixa?.valorPago ?? 0), 0) + parcelasJud.reduce((s, p) => s + (p.recebidaEm ? p.valorPago ?? p.valor : 0), 0);
  const atrasoReceber =
    alugueis.filter((l) => l.situacao === "atrasado").reduce((s, l) => s + l.valor, 0) + parcelasJud.filter((p) => situacaoParcela(p) === "atrasado").reduce((s, p) => s + p.valor, 0);
  const aPagar = minhas.reduce((s, l) => s + l.conta.valor, 0);
  const pago = minhas.reduce((s, l) => s + (l.pago?.valor ?? 0), 0);
  // valor original (sem multa) do que já foi quitado, para o "A receber"/"A pagar" mostrar só o que falta
  const recebidoPrevisto = alugueis.filter((l) => l.baixa).reduce((s, l) => s + l.valor, 0) + parcelasJud.filter((p) => p.recebidaEm).reduce((s, p) => s + p.valor, 0);
  const pagoPrevisto = minhas.filter((l) => l.pago).reduce((s, l) => s + l.conta.valor, 0);
  const mesTxt = chaveMes(m);
  const mostrar = (f: Filtro) => filtro === "todas" || filtro === f;

  const vazio = (t: string) => <p className="sutil vazio-coluna">{t}</p>;
  const nomeRef = (k?: string) => (k ? nomeDoMes({ ano: Number(k.slice(0, 4)), mes: Number(k.slice(5, 7)) }) : nomeDoMes(m));
  const aluguelCard = (l: DadosLinha) => <LinhaAluguel key={`${l.contratoId}:${l.mesRef ?? ""}`} l={l} mes={l.mesRef ?? mesTxt} referencia={nomeRef(l.mesRef)} hoje={hojeIso} assinaturaPadrao={perfil?.nome ?? ""} />;
  const contaCard = (d: DadosLinhaConta) => <LinhaConta key={`${d.conta.id}:${d.mesRef ?? ""}`} d={d} mes={d.mesRef ?? mesTxt} hoje={hojeIso} galpoes={listaGalpoes} />;
  const aReceberAbertos = alugueis.filter((l) => !l.baixa);
  const parcAbertas = parcelasJud.filter((p) => !p.recebidaEm);
  const parcRecebidas = parcelasJud.filter((p) => p.recebidaEm);
  const parcelaCard = (p: ParcelaMes) => {
    const sit = situacaoParcela(p);
    return (
      <div key={p.id} className="vidro aluguel">
        <div className="aluguel-topo">
          <div className="aluguel-quem">
            <Link href={`/judiciais/${p.processoId}`} className="aluguel-nome" title={p.inquilino}>{nomeCurto(p.inquilino)}</Link>
            <span className="sutil">Acordo judicial · {p.numero === 0 ? "entrada" : `parcela ${p.numero} de ${p.total}`}</span>
          </div>
          <span className={`selo ${sit === "pago" ? "ok" : sit === "atrasado" ? "atraso" : "aberto"}`}>{sit === "pago" ? "Recebida" : sit === "atrasado" ? "Atrasada" : "A receber"}</span>
        </div>
        <div className="aluguel-valores">
          <span><span className="sutil">Valor </span><b>{brl(p.valor)}</b></span>
          <span><span className="sutil">Vence </span><b>{dataBR(p.vencimento)}</b></span>
          {p.recebidaEm && <span><span className="sutil">Recebida em </span><b>{dataBR(p.recebidaEm)}</b> · {brl(p.valorPago ?? p.valor)}</span>}
        </div>
        <div className="aluguel-acoes">
          {!p.recebidaEm && <BotaoBaixaParcela p={{ id: p.id, numero: p.numero, total: p.total, vencimento: p.vencimento, valor: p.valor, recebidaEm: null, valorPago: null, comprovanteUrl: null }} hoje={hojeIso} titulo={`${nomeCurto(p.inquilino)} · ${p.numero === 0 ? "entrada" : `parcela ${p.numero} de ${p.total}`}`} />}
          <Link href={`/judiciais/${p.processoId}`} className="botao secundario pequeno">Ver acordo</Link>
        </div>
      </div>
    );
  };
  const recebidos = alugueis.filter((l) => l.baixa);
  const boletoCard = (l: DadosLinha) => <LinhaAluguel key={`${l.contratoId}:${l.mesRef ?? ""}`} l={l} mes={l.mesRef ?? mesTxt} referencia={nomeRef(l.mesRef)} hoje={hojeIso} assinaturaPadrao="" modo="boleto" />;
  const comBoleto = alugueis.filter((l) => l.formaPagamento !== "transferencia");
  const boletosAEnviar = comBoleto.filter((l) => !l.enviado && !l.baixa).sort((a, b) => a.dataEnvio.localeCompare(b.dataEnvio));
  const boletosEnviados = comBoleto.filter((l) => l.enviado || l.baixa);
  const boletosPendentes = boletosAEnviar.filter((l) => l.dataEnvio <= hojeIso).length;
  const contasAbertas = minhas.filter((d) => !d.pago);
  const contasPagas = minhas.filter((d) => d.pago);
  const totalRecebido = recebidos.reduce((s, l) => s + (l.baixa?.valorPago ?? 0), 0);
  const totalPago = contasPagas.reduce((s, d) => s + (d.pago?.valor ?? 0), 0);
  const colunas = [
    mostrar("receber") && (
      <section key="r" className="coluna-fin vidro">
        <div className="titulo-coluna">
          <span className="bolinha receber" />
          <div className="mini-abas">
            <Link href={url({ aba: "receber" })} className={aba === "receber" ? "ativo" : ""}>A receber <span>{aReceberAbertos.length + parcAbertas.length}</span></Link>
            <Link href={url({ aba: "recebidos" })} className={aba === "recebidos" ? "ativo" : ""}>Recebidos <span>{recebidos.length + parcRecebidas.length}</span></Link>
            <Link href={url({ aba: "boletos" })} className={aba === "boletos" ? "ativo" : ""}>
              Enviar boletos {boletosPendentes > 0 && <span className="contador">{boletosPendentes}</span>}
            </Link>
          </div>
        </div>
        <div className="coluna-rolagem">
          {aba === "receber" && (
            <>
              {alugueis.length === 0
                ? parcAbertas.length === 0 && vazio(`Nenhum aluguel a receber em ${nomeDoMes(m).toLowerCase()}.`)
                : aReceberAbertos.length === 0
                  ? parcAbertas.length === 0 && vazio("Todos os aluguéis do mês foram recebidos. ✓")
                  : aReceberAbertos.map(aluguelCard)}
              {parcAbertas.map(parcelaCard)}
            </>
          )}
          {aba === "recebidos" && (
            <>
              {recebidos.length + parcRecebidas.length > 0 && <p className="total-aba">Total recebido: <b>{brl(totalRecebido + parcRecebidas.reduce((s, p) => s + (p.valorPago ?? p.valor), 0))}</b></p>}
              {recebidos.length + parcRecebidas.length === 0 ? vazio("Nenhum aluguel recebido neste mês ainda.") : recebidos.map(aluguelCard)}
              {parcRecebidas.map(parcelaCard)}
            </>
          )}
          {aba === "boletos" && (
            <>
              {comBoleto.length === 0
                ? vazio("Nenhum boleto para enviar neste mês.")
                : boletosAEnviar.length === 0
                  ? vazio("Todos os boletos do mês foram enviados. ✓")
                  : boletosAEnviar.map(boletoCard)}
              {boletosEnviados.length > 0 && <p className="total-aba">Já enviados</p>}
              {boletosEnviados.map(boletoCard)}
            </>
          )}
        </div>
      </section>
    ),
    mostrar("pagar") && !erroContas && (
      <section key="p" className="coluna-fin vidro">
        <div className="titulo-coluna">
          <span className="bolinha pagar" />
          <div className="mini-abas">
            <Link href={url({ contas: "pagar" })} className={abaContas === "pagar" ? "ativo" : ""}>Contas a pagar <span>{contasAbertas.length}</span></Link>
            <Link href={url({ contas: "pagas" })} className={abaContas === "pagas" ? "ativo" : ""}>Pagas <span>{contasPagas.length}</span></Link>
          </div>
        </div>
        <div className="coluna-rolagem">
          {abaContas === "pagar" &&
            (minhas.length === 0
              ? vazio("Nenhuma conta sua neste mês. Use “+ Nova conta” para cadastrar IPTU, condomínio, seguro…")
              : contasAbertas.length === 0
                ? vazio("Todas as contas do mês estão pagas. ✓")
                : contasAbertas.map(contaCard))}
          {abaContas === "pagas" && (
            <>
              {contasPagas.length > 0 && <p className="total-aba">Total pago: <b>{brl(totalPago)}</b></p>}
              {contasPagas.length === 0 ? vazio("Nenhuma conta paga neste mês ainda.") : contasPagas.map(contaCard)}
            </>
          )}
        </div>
      </section>
    ),
  ].filter(Boolean);

  return (
    <div className="fin">
      <div className="fin-topo">
        <h1>Financeiro</h1>
        <div className="navegar-mes">
          {antesDoApp(somarMes(m, -1)) ? <span className="botao secundario pequeno nav-off" aria-hidden>‹</span> : <Link href={url({ mes: chaveMes(somarMes(m, -1)) })} className="botao secundario pequeno" aria-label="Mês anterior">‹</Link>}
          <b>{nomeDoMes(m)}</b>
          <Link href={url({ mes: chaveMes(somarMes(m, 1)) })} className="botao secundario pequeno" aria-label="Próximo mês">›</Link>
        </div>
        {mesTxt !== chaveMes({ ano: hoje.ano, mes: hoje.mes }) && (
          <Link href={url({ mes: chaveMes({ ano: hoje.ano, mes: hoje.mes }) })} className="mes-atual">↺ Voltar para o mês atual</Link>
        )}
        <div className="fin-topo-fim">
          {!perfil?.cpf_cnpj && <Link href="/ajustes" className="lembrete-locadora">Preencha seus dados para os recibos →</Link>}
          {!erroContas && <NovaConta galpoes={listaGalpoes} hoje={hojeIso} />}
        </div>
      </div>

      <div className="resumo-mes cinco">
        <Link href={url({ filtro: "receber", so: "abertos", aba: "receber" })} scroll={false} className={`vidro resumo-filtro${filtro === "receber" && so === "abertos" ? " ativo" : ""}`}>
          <span className="rotulo">A receber</span>
          <b>{brl(aReceber - recebidoPrevisto)}</b>
          <span className="sutil">{atrasoReceber ? <span className="texto-atraso">{brl(atrasoReceber)} em atraso</span> : `de ${brl(aReceber)} no mês`}</span>
        </Link>
        <Link href={url({ filtro: "receber", so: "pagos", aba: "recebidos" })} scroll={false} className={`vidro resumo-filtro${filtro === "receber" && so === "pagos" ? " ativo" : ""}`}>
          <span className="rotulo">Recebido</span>
          <b className="texto-ok">{brl(recebido)}</b>
          <span className="sutil">{recebidos.length + parcRecebidas.length} de {alugueis.length + parcelasJud.length} {parcelasJud.length ? "recebimentos" : "aluguéis"}</span>
        </Link>
        <Link href={url({ filtro: "pagar", so: "abertos", contas: "pagar" })} scroll={false} className={`vidro resumo-filtro${filtro === "pagar" && so === "abertos" ? " ativo" : ""}`}>
          <span className="rotulo">A pagar</span>
          <b>{brl(aPagar - pagoPrevisto)}</b>
          <span className="sutil">de {brl(aPagar)} no mês</span>
        </Link>
        <Link href={url({ filtro: "pagar", so: "pagos", contas: "pagas" })} scroll={false} className={`vidro resumo-filtro${filtro === "pagar" && so === "pagos" ? " ativo" : ""}`}>
          <span className="rotulo">Pago</span>
          <b>{brl(pago)}</b>
          <span className="sutil">{contasPagas.length} de {minhas.length} contas</span>
        </Link>
        <Link href={url({ filtro: "todas", so: "", aba: "receber", contas: "pagar" })} scroll={false} className={`vidro resumo-filtro${filtro === "todas" && so === "" ? " ativo" : ""}`}>
          <span className="rotulo">Saldo do mês</span>
          <b className={recebido - pago < 0 ? "texto-atraso" : "texto-ok"}>{brl(recebido - pago)}</b>
          <span className="sutil">previsto {brl(aReceber - aPagar)}</span>
        </Link>
      </div>

      {erroContas && <div className="aviso erro aviso-fino">As contas a pagar precisam da migração 008 no Supabase (arquivo 008_contas.sql). Os aluguéis já funcionam.</div>}

      <div className="barra-financeiro">
        <div className="abas" role="tablist">
          {VISOES.map(([v, nome]) => (
            <Link key={v} href={url({ ver: v })} className={v === ver ? "ativo" : ""} role="tab" aria-selected={v === ver}>{nome}</Link>
          ))}
        </div>
      </div>

      <div className="fin-corpo">
        {ver === "planilha" && <PlanilhaFinanceiro itens={itens} nomeArquivo={`financeiro-${mesTxt}`} />}
        {ver === "calendario" && <CalendarioFinanceiro key={mesTxt} itens={itens} ano={m.ano} mes={m.mes} hoje={hojeIso} mesTxt={mesTxt} />}
        {ver === "lista" && <div className={`colunas-fin c${colunas.length}`}>{colunas}</div>}
      </div>
    </div>
  );
}
