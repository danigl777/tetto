import Link from "next/link";
import { contexto } from "@/lib/db";
import { ApagarVenda, BotaoVenda, ListaIrpj, TabelaParcelasVenda, type Irpj, type ParcelaVenda, type Venda } from "@/components/Vendas";
import { linksTemporarios } from "@/lib/arquivos";
import { impostoDa, parteDe } from "@/lib/vendas";
import { brl, dataBR, hojeBR, iso } from "@/lib/formatar";

const pct = (v: number | null) => (v == null ? "—" : `${String(v).replace(".", ",")}%`);

export default async function Vendas({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { db, uid } = await contexto();
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const { v } = await searchParams;
  const { data: vendasRaw, error } = await db.from("vendas").select("*").eq("owner_id", uid).order("created_at");
  const vendas: Venda[] = ((vendasRaw ?? []) as any[]).map((x) => ({
    id: x.id,
    descricao: x.descricao,
    comprador: x.comprador ?? null,
    totalParcelas: x.total_parcelas ?? null,
    comissaoPct: x.comissao_pct != null ? Number(x.comissao_pct) : null,
    comissionado: x.comissionado ?? null,
    aliquotaPct: x.aliquota_pct != null ? Number(x.aliquota_pct) : null,
    obs: x.obs ?? null,
    valorTotal: x.valor_total != null ? Number(x.valor_total) : null,
    comissionados: Array.isArray(x.comissionados) ? x.comissionados.map((c: any) => ({ nome: String(c.nome ?? ""), pct: Number(c.pct ?? 0) })) : [],
  }));
  const venda = vendas.find((x) => x.id === v) ?? vendas[0];

  if (error || !venda) {
    return (
      <>
        <div className="saudacao topo-acoes">
          <h1>Venda de terreno</h1>
          {!error && <BotaoVenda hoje={hoje} rotulo="+ Nova venda" classe="botao ouro auto" />}
        </div>
        <div className="vidro vazio" style={{ marginTop: 28 }}>
          <h2>{error ? "Falta preparar o banco" : "Nenhuma venda cadastrada"}</h2>
          <p className="sutil">
            {error
              ? "Rode a migração 015 (015_venda_terreno.sql) no Supabase para liberar esta aba."
              : "Cadastre a venda só com as parcelas que ainda faltam receber. Fica separada dos inquilinos, e o imposto é calculado à parte em Impostos."}
          </p>
        </div>
      </>
    );
  }

  const [{ data: parcRaw }, { data: irRaw }] = await Promise.all([
    db.from("vendas_parcelas").select("*").eq("venda_id", venda.id).eq("owner_id", uid).order("numero"),
    db.from("vendas_irpj").select("*").eq("venda_id", venda.id).eq("owner_id", uid).order("vencimento"),
  ]);
  const irpj: Irpj[] = ((irRaw ?? []) as any[]).map((x) => ({ id: x.id, referencia: x.referencia, valor: Number(x.valor), vencimento: x.vencimento ?? null, pagoEm: x.pago_em ?? null }));
  const links = await linksTemporarios(db, ((parcRaw ?? []) as any[]).map((x) => x.comprovante_path));
  const parcelas: ParcelaVenda[] = ((parcRaw ?? []) as any[]).map((x) => ({
    id: x.id,
    numero: x.numero,
    vencimento: x.vencimento,
    valor: Number(x.valor),
    recebidaEm: x.recebida_em ?? null,
    valorPago: x.valor_pago != null ? Number(x.valor_pago) : null,
    comprovanteUrl: x.comprovante_path ? links[x.comprovante_path] ?? null : null,
    comissaoValor: x.comissao_valor != null ? Number(x.comissao_valor) : null,
    comissaoPaga: x.comissao_pagos && typeof x.comissao_pagos === "object" ? x.comissao_pagos : x.comissao_paga_em ? { "0": x.comissao_paga_em } : {},
    impostoValor: x.imposto_valor != null ? Number(x.imposto_valor) : null,
    impostoPagoEm: x.imposto_pago_em ?? null,
  }));
  const corretores = venda.comissionados.length ? venda.comissionados : [{ nome: venda.comissionado ?? "Comissão", pct: 100 }];
  const porCorretor = corretores.map((c, i) => ({
    nome: c.nome,
    pct: c.pct,
    pago: parcelas.filter((p) => p.comissaoPaga[String(i)]).reduce((t, p) => t + parteDe(p, c), 0),
    aPagar: parcelas.filter((p) => p.recebidaEm && !p.comissaoPaga[String(i)]).reduce((t, p) => t + parteDe(p, c), 0),
    falta: parcelas.filter((p) => !p.recebidaEm).reduce((t, p) => t + parteDe(p, c), 0),
  }));
  const pisAPagar = parcelas.filter((p) => p.recebidaEm && !p.impostoPagoEm).reduce((t, p) => t + (impostoDa(p, venda.aliquotaPct) ?? 0), 0);
  const recebidas = parcelas.filter((p) => p.recebidaEm);
  const abertas = parcelas.filter((p) => !p.recebidaEm);
  const recebido = recebidas.reduce((t, p) => t + (p.valorPago ?? p.valor), 0);
  const falta = abertas.reduce((t, p) => t + p.valor, 0);
  const prox = abertas[0];
  const atrasadas = abertas.filter((p) => p.vencimento < hoje).length;
  const comTotal = parcelas.reduce((t, p) => t + (p.comissaoValor ?? 0), 0);
  const comAPagar = porCorretor.reduce((t, c) => t + c.aPagar, 0);
  const ultimo = parcelas.length ? parcelas[parcelas.length - 1].numero : 0;
  const total = venda.totalParcelas ?? ultimo;

  return (
    <div className="ficha-galpao">
      <header className="vidro ficha-topo ficha-processo">
        <div className="ficha-dados">
          <div className="topo-acoes" style={{ gap: 12 }}>
            <h1 className="corta" title={venda.descricao}>{venda.descricao}</h1>
            <BotaoVenda hoje={hoje} rotulo="✎ editar endereço" classe="link sutil venda-editar-nome" inicial={venda} />
            {vendas.length > 1 && (
              <span className="venda-troca">
                {vendas.map((x) => (
                  <Link key={x.id} href={`/vendas?v=${x.id}`} className={x.id === venda.id ? "ativo" : ""}>{x.descricao}</Link>
                ))}
              </span>
            )}
          </div>
          <p className="sutil corta">Venda de terreno{venda.comprador ? ` · comprador: ${venda.comprador}` : ""}{venda.obs ? ` · ${venda.obs}` : ""}</p>
          <div className="ficha-chips">
            {venda.valorTotal != null && <span>Valor da venda: <b>{brl(venda.valorTotal)}</b></span>}
            <span>Falta receber: <b>{brl(falta)}</b></span>
            <span>Parcelas restantes: <b>{abertas.length}</b>{total ? ` de ${total}` : ""}</span>
            <span>Recebido: <b className="texto-ok">{brl(recebido)}</b></span>
            <span>{prox ? <>Próxima: <b>{dataBR(prox.vencimento)}</b> ({brl(prox.valor)})</> : parcelas.length ? <b className="texto-ok">Quitado</b> : "Sem parcelas"}</span>
            {atrasadas > 0 && <span className="texto-atraso"><b>{atrasadas} atrasada{atrasadas > 1 ? "s" : ""}</b></span>}
            <span>Comissão {pct(venda.comissaoPct)}: <b>{brl(comTotal)}</b>{comAPagar > 0 && <> · a pagar <b className="texto-atraso">{brl(comAPagar)}</b></>}</span>
            <span title="Pago na mesma guia dos aluguéis (veja Impostos)">PIS/COFINS {pct(venda.aliquotaPct)} (guia única){pisAPagar > 0 ? <> · a pagar <b className="texto-atraso">{brl(pisAPagar)}</b></> : <> · <b className="texto-ok">em dia</b></>}</span>
          </div>
          <div className="ficha-docs">
            <BotaoVenda hoje={hoje} rotulo="Editar venda" classe="botao secundario pequeno" inicial={venda} />
            <BotaoVenda hoje={hoje} rotulo="+ Outra venda" classe="botao secundario pequeno" />
            <ApagarVenda id={venda.id} />
          </div>
        </div>
      </header>
      <div className="venda-grade">
        <section className="vidro ficha-col">
          <div className="ficha-cab"><span className="rotulo">Parcelas, comissões e PIS/COFINS</span><span className="sutil" style={{ fontSize: 12 }}>valores em R$ · clique no valor para marcar como pago</span></div>
          <div className="ficha-rola">
            {parcelas.length === 0 ? (
              <p className="sutil ficha-vazio">Nenhuma parcela cadastrada.</p>
            ) : (
              <TabelaParcelasVenda parcelas={parcelas} total={total || null} hoje={hoje} corretores={venda.comissionados} aliquota={venda.aliquotaPct} />
            )}
          </div>
        </section>
        <aside className="venda-lado">
          <section className="vidro ficha-col">
            <div className="ficha-cab"><span className="rotulo">Comissão por corretor</span></div>
            <ul className="ficha-lista">
              {porCorretor.map((c, i) => (
                <li key={i}>
                  <span className="ficha-item"><b className="corta" title={c.nome}>{c.nome}</b><span className="sutil">{pct(c.pct)} · falta {brl(c.falta)}</span></span>
                  <span className="ficha-dir"><span title="já pago">{brl(c.pago)}</span>{c.aPagar > 0 ? <span className="selo atraso">a pagar {brl(c.aPagar)}</span> : <span className="selo ok">em dia</span>}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="vidro ficha-col venda-irpj">
            <div className="ficha-rola"><ListaIrpj vendaId={venda.id} itens={irpj} hoje={hoje} /></div>
          </section>
        </aside>
      </div>
    </div>
  );
}
