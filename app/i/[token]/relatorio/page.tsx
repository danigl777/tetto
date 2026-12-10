import Link from "next/link";
import AprovarRelatorio from "@/components/portal/AprovarRelatorio";
import { NOME_SIT } from "@/lib/extrato";
import { chaveMes, INICIO_APP, lerMes, nomeDoMes, noApp, somarMes, type Mes } from "@/lib/financeiro";
import { brl, dataBR } from "@/lib/formatar";
import { carregarPortal } from "@/lib/portalDados";
import { montarRelatorioInquilino } from "@/lib/relatorioInquilino";

const SELO = { pago: "ok", pago_atraso: "ok", atrasado: "atraso", a_vencer: "aberto" } as const;

/** Relatório mensal do inquilino: sai no 1º dia útil do mês seguinte; ele confere e aprova. */
export default async function RelatorioInquilino({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ mes?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const { db, dono, inq, contrato, imovel, hoje, mesAtual } = await carregarPortal(token);
  const anterior = somarMes(mesAtual, -1);
  const padrao = noApp(anterior);
  const m = noApp(lerMes(sp.mes, padrao));
  const r = await montarRelatorioInquilino(db, dono, inq, contrato, imovel, m, hoje);
  const terminou = m.ano * 12 + m.mes < mesAtual.ano * 12 + mesAtual.mes;
  const lista: Mes[] = [];
  for (let x = mesAtual; x.ano * 12 + x.mes >= INICIO_APP.ano * 12 + INICIO_APP.mes; x = somarMes(x, -1)) lista.push(x);

  return (
    <div className="portal-tela">
      <h1 className="portal-h1">Relatório</h1>
      <div className="rel-inq-grade">
        <nav className="vidro rel-meses" aria-label="Meses">
          {lista.map((x) => (
            <Link key={chaveMes(x)} href={`/i/${token}/relatorio?mes=${chaveMes(x)}`} className={chaveMes(x) === chaveMes(m) ? "ativo" : ""}>
              {nomeDoMes(x)}
              <span className={`selo ${x.ano * 12 + x.mes < mesAtual.ano * 12 + mesAtual.mes ? "ok" : "aberto"}`}>{x.ano * 12 + x.mes < mesAtual.ano * 12 + mesAtual.mes ? "fechado" : "em andamento"}</span>
            </Link>
          ))}
        </nav>
        <section className="vidro portal-cartao rel-inq-corpo">
          <div className="rel-inq-cab">
            <div>
              <span className="rotulo">{terminou ? "Para conferir e aprovar" : "Mês em andamento"}</span>
              <h2 style={{ margin: 0 }}>{r.nomeMes}</h2>
            </div>
            {terminou ? <AprovarRelatorio token={token} mes={chaveMes(m)} aprovadoEm={r.aprovadoEm} /> : <span className="sutil" style={{ fontSize: 13 }}>Fica pronto no 1º dia útil do mês seguinte.</span>}
          </div>
          <div className="rel-inq-rola">
            <div className="rel-inq-blocos">
              <div>
                <h3>Aluguel</h3>
                {r.aluguel ? (
                  <div className="linha-dado"><span>{brl(r.aluguel.valor)} · vence {dataBR(r.aluguel.vencimento)}{r.aluguel.pagoEm ? ` · pago em ${dataBR(r.aluguel.pagoEm)}` : ""}</span><span className={`selo ${SELO[r.aluguel.situacao]}`}>{NOME_SIT[r.aluguel.situacao]}</span></div>
                ) : <p className="sutil">Sem aluguel neste mês.</p>}
                <h3>Contas do mês</h3>
                {r.contas.length === 0 ? <p className="sutil">Nenhuma conta cadastrada.</p> : r.contas.map((c, i) => (
                  <div key={i} className="linha-dado"><span className="corta">{c.descricao} · {brl(c.valorPago ?? c.valor)}</span><span className={`selo ${c.pagoEm ? "ok" : c.atrasada ? "atraso" : "aberto"}`}>{c.pagoEm ? `paga ${dataBR(c.pagoEm).slice(0, 5)}` : c.atrasada ? "atrasada" : `vence ${dataBR(c.vencimento).slice(0, 5)}`}</span></div>
                ))}
                {r.parcelasAcordo.length > 0 && (
                  <>
                    <h3>Acordo judicial</h3>
                    {r.parcelasAcordo.map((p, i) => (
                      <div key={i} className="linha-dado"><span className="corta">{p.descricao} · {brl(p.valor)}</span><span className={`selo ${p.pagoEm ? "ok" : p.atrasada ? "atraso" : "aberto"}`}>{p.pagoEm ? `paga ${dataBR(p.pagoEm).slice(0, 5)}` : p.atrasada ? "atrasada" : `vence ${dataBR(p.vencimento).slice(0, 5)}`}</span></div>
                    ))}
                  </>
                )}
                <h3>Em atraso</h3>
                {r.atrasos.length === 0 ? <p className="sutil">Nada em atraso. ✓</p> : r.atrasos.map((a, i) => <div key={i} className="linha-dado"><span className="corta">{a.descricao}</span><b className="texto-atraso">{brl(a.valor)}</b></div>)}
              </div>
              <div>
                <h3>Histórico do aluguel</h3>
                {r.historico.slice().reverse().map((h) => (
                  <div key={h.vencimento} className="linha-dado"><span>{h.referencia} · {brl(h.valorPago ?? h.valor)}</span><span className={`selo ${SELO[h.situacao]}`}>{NOME_SIT[h.situacao]}</span></div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
