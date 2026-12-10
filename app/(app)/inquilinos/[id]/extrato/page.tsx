import Link from "next/link";
import EnviarExtrato from "@/components/EnviarExtrato";
import { NOME_SIT } from "@/lib/extrato";
import { dadosExtrato } from "@/lib/extratoDados";
import { chaveMes } from "@/lib/financeiro";
import { brl, dataBR } from "@/lib/formatar";

const SELO = { pago: "ok", pago_atraso: "aberto", atrasado: "atraso", a_vencer: "neutro" } as const;

export default async function Extrato({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ de?: string; ate?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { inq, extrato: e, de, ate } = await dadosExtrato(id, sp.de, sp.ate);
  const deTxt = chaveMes(de), ateTxt = chaveMes(ate);

  if (!e) {
    return (
      <>
        <div className="saudacao"><h1>Extrato de locação</h1></div>
        <div className="vidro em-breve"><p>{inq.nome} ainda não tem contrato cadastrado.</p><Link href={`/inquilinos/${id}`} className="link">Voltar</Link></div>
      </>
    );
  }

  const t = e.totais;
  const resumo = [
    `Período: ${e.periodo}`,
    `Total pago: ${brl(t.pago)}`,
    t.atrasados > 0 ? `Em aberto: ${t.atrasados} ${t.atrasados === 1 ? "aluguel" : "aluguéis"}, ${brl(t.emAberto)} (${brl(t.emAbertoAtualizado)} com multa e juros até hoje)` : "Nenhum aluguel em aberto.",
  ].join("\n");

  return (
    <div className="fin">
      <div className="fin-topo">
        <div>
          <Link href={`/inquilinos/${id}`} className="link sutil" style={{ fontSize: 14 }}>‹ {inq.nome}</Link>
          <h1>Extrato de locação</h1>
        </div>
        <form className="periodo" action="">
          <label>De <input type="month" name="de" defaultValue={deTxt} /></label>
          <label>até <input type="month" name="ate" defaultValue={ateTxt} /></label>
          <button className="botao secundario pequeno">Ver</button>
        </form>
        <div className="fin-topo-fim">
          <a href={`/inquilinos/${id}/extrato/pdf?de=${deTxt}&ate=${ateTxt}`} target="_blank" rel="noreferrer" className="botao pequeno">Baixar PDF</a>
          <EnviarExtrato inquilinoId={id} de={deTxt} ate={ateTxt} telefone={inq.telefone} email={inq.email} resumo={resumo} nome={inq.nome} />
        </div>
      </div>

      <div className="resumo-mes cinco">
        <div className="vidro"><span className="rotulo">Devido no período</span><b>{brl(t.devido)}</b><span className="sutil">{e.linhas.length} meses</span></div>
        <div className="vidro"><span className="rotulo">Pago</span><b className="texto-ok">{brl(t.pago)}</b><span className="sutil">{t.pagosComAtraso} pagos com atraso</span></div>
        <div className="vidro"><span className="rotulo">Multa e juros pagos</span><b>{brl(t.encargosPagos)}</b><span className="sutil">multa {e.multaPct ?? 0}% · juros {e.jurosPct ?? 0}% a.m.</span></div>
        <div className="vidro"><span className="rotulo">Em aberto</span><b className={t.emAberto ? "texto-atraso" : ""}>{brl(t.emAberto)}</b><span className="sutil">{t.atrasados} {t.atrasados === 1 ? "aluguel" : "aluguéis"}</span></div>
        <div className="vidro"><span className="rotulo">Atualizado até hoje</span><b className={t.emAbertoAtualizado ? "texto-atraso" : ""}>{brl(t.emAbertoAtualizado)}</b><span className="sutil">com multa e juros</span></div>
      </div>

      <div className="fin-corpo">
        <div className="vidro aluguel planilha-painel">
          <div className="planilha-topo"><span className="sutil">{e.imovel} · {e.periodo}</span></div>
          <div className="planilha-rolagem">
            <table className="tabela planilha planilha-ext">
              <thead>
                <tr><th>Aluguel de</th><th>Vencimento</th><th className="num">Valor</th><th>Pago em</th><th className="num">Valor pago</th><th className="num">Atraso</th><th className="num">Multa/juros</th><th>Situação</th><th>Recibo</th></tr>
              </thead>
              <tbody>
                {e.linhas.map((l, i) => (
                  <tr key={i}>
                    <td>{l.referencia}</td>
                    <td>{dataBR(l.vencimento)}</td>
                    <td className="num">{brl(l.valor)}</td>
                    <td>{l.pagoEm ? dataBR(l.pagoEm) : "—"}</td>
                    <td className="num">{l.valorPago != null ? brl(l.valorPago) : "—"}</td>
                    <td className="num">{l.dias > 0 ? `${l.dias} dias` : "—"}</td>
                    <td className="num">{l.encargos > 0 ? brl(l.encargos) : "—"}</td>
                    <td><span className={`selo ${SELO[l.situacao]}`}>{NOME_SIT[l.situacao]}</span></td>
                    <td className="sutil">{l.recibo ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
