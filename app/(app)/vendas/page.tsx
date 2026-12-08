import Link from "next/link";
import { contexto } from "@/lib/db";
import { ApagarVenda, BotaoVenda, TabelaParcelasVenda, type ParcelaVenda, type Venda } from "@/components/Vendas";
import { linksTemporarios } from "@/lib/arquivos";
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

  const { data: parcRaw } = await db.from("vendas_parcelas").select("*").eq("venda_id", venda.id).eq("owner_id", uid).order("numero");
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
    comissaoPagaEm: x.comissao_paga_em ?? null,
  }));
  const recebidas = parcelas.filter((p) => p.recebidaEm);
  const abertas = parcelas.filter((p) => !p.recebidaEm);
  const recebido = recebidas.reduce((t, p) => t + (p.valorPago ?? p.valor), 0);
  const falta = abertas.reduce((t, p) => t + p.valor, 0);
  const prox = abertas[0];
  const atrasadas = abertas.filter((p) => p.vencimento < hoje).length;
  const comPaga = parcelas.filter((p) => p.comissaoPagaEm).reduce((t, p) => t + (p.comissaoValor ?? 0), 0);
  const comAPagar = recebidas.filter((p) => !p.comissaoPagaEm).reduce((t, p) => t + (p.comissaoValor ?? 0), 0);
  const ultimo = parcelas.length ? parcelas[parcelas.length - 1].numero : 0;
  const total = venda.totalParcelas ?? ultimo;

  return (
    <div className="ficha-galpao">
      <header className="vidro ficha-topo ficha-processo">
        <div className="ficha-dados">
          <div className="topo-acoes" style={{ gap: 12 }}>
            <h1 className="corta" title={venda.descricao}>{venda.descricao}</h1>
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
            <span>Falta receber: <b>{brl(falta)}</b></span>
            <span>Parcelas restantes: <b>{abertas.length}</b>{total ? ` (até a ${total}ª)` : ""}</span>
            <span>Recebido aqui: <b className="texto-ok">{brl(recebido)}</b></span>
            <span>{prox ? <>Próxima: <b>{dataBR(prox.vencimento)}</b> ({brl(prox.valor)})</> : parcelas.length ? <b className="texto-ok">Quitado</b> : "Sem parcelas"}</span>
            {atrasadas > 0 && <span className="texto-atraso"><b>{atrasadas} atrasada{atrasadas > 1 ? "s" : ""}</b></span>}
            <span>Comissão{venda.comissionado ? ` (${venda.comissionado})` : ""} {pct(venda.comissaoPct)}: paga <b>{brl(comPaga)}</b> · a pagar <b className={comAPagar > 0 ? "texto-atraso" : ""}>{brl(comAPagar)}</b></span>
            <span>Imposto: <b>{pct(venda.aliquotaPct)}</b></span>
          </div>
          <div className="ficha-docs">
            <BotaoVenda hoje={hoje} rotulo="Editar venda" classe="botao secundario pequeno" inicial={venda} />
            <BotaoVenda hoje={hoje} rotulo="+ Outra venda" classe="botao secundario pequeno" />
            <ApagarVenda id={venda.id} />
          </div>
        </div>
      </header>
      <section className="vidro ficha-col venda-col">
        <div className="ficha-cab"><span className="rotulo">Parcelas e comissões</span></div>
        <div className="ficha-rola">
          {parcelas.length === 0 ? (
            <p className="sutil ficha-vazio">Nenhuma parcela em aberto.</p>
          ) : (
            <TabelaParcelasVenda parcelas={parcelas} total={total || null} hoje={hoje} comissionado={venda.comissionado} />
          )}
        </div>
      </section>
    </div>
  );
}
