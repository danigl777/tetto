import { contexto } from "@/lib/db";
import { BotaoAplicar, BotaoDados, DesfazerReajuste, type LinhaReajuste } from "@/components/Reajustes";
import { acumulado, proximoReajuste, variacoes } from "@/lib/reajustes";
import { brl, dataBR, hojeBR, iso, nomeCurto } from "@/lib/formatar";

const pct = (v: number) => `${v.toFixed(2).replace(".", ",")}%`;
const pctC = (v: number) => `${String(Math.round(v * 100) / 100).replace(".", ",")}%`;

export default async function Reajustes() {
  const { db, uid } = await contexto();
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const em30 = new Date(Date.parse(hoje) + 30 * 86400000).toISOString().slice(0, 10);
  const [{ data: contratos }, { data: hist, error: semMigracao }, igpm, ipca] = await Promise.all([
    db.from("contratos").select("*, inquilinos(nome), imoveis(nome)").eq("owner_id", uid).eq("ativo", true),
    db.from("reajustes").select("*").eq("owner_id", uid).order("data", { ascending: false }).order("created_at", { ascending: false }),
    variacoes("IGP-M"),
    variacoes("IPCA"),
  ]);
  const series: Record<string, Awaited<ReturnType<typeof variacoes>>> = { "IGP-M": igpm, IPCA: ipca };

  const linhas: LinhaReajuste[] = ((contratos ?? []) as any[])
    .filter((c) => c.inicio)
    .map((c) => {
      const proximo = proximoReajuste(c.reajuste_base ?? null, c.inicio, c.created_at);
      const indice = c.indice_reajuste || "IGP-M";
      return {
        contratoId: c.id,
        inquilino: nomeCurto(c.inquilinos?.nome ?? "Inquilino"),
        galpao: c.imoveis?.nome ?? "—",
        indice,
        base: c.reajuste_base ?? null,
        inicio: c.inicio,
        proximo,
        obs: c.reajuste_obs ?? null,
        minimo: c.reajuste_minimo != null ? Number(c.reajuste_minimo) : null,
        atual: Math.round((Number(c.valor) + Number(c.reajuste_valor ?? 0)) * 100) / 100,
        acumulado: acumulado(series[indice] ?? null, proximo),
      };
    })
    .sort((a, b) => a.proximo.localeCompare(b.proximo));

  const nomes = new Map(linhas.map((l) => [l.contratoId, l.inquilino]));
  const historico = ((hist ?? []) as any[]).filter((r) => nomes.has(r.contrato_id));
  const ultimoDe = new Map<string, string>();
  for (const r of historico) if (!ultimoDe.has(r.contrato_id)) ultimoDe.set(r.contrato_id, r.id);
  const indiceFora = !igpm && !ipca;

  return (
    <div className="ficha-galpao">
      <div className="saudacao topo-acoes">
        <h1>Reajustes</h1>
        <span className="sutil" style={{ fontSize: 13 }}>Índices do Banco Central{indiceFora ? " indisponíveis agora (digite o percentual)" : ", atualizados todo dia"} · índice negativo mantém o aluguel</span>
      </div>
      {semMigracao && <div className="aviso erro">Rode a migração 020 (020_reajustes.sql) no Supabase para liberar o histórico e a aplicação dos reajustes.</div>}
      <div className="venda-grade reajuste-grade">
        <section className="vidro ficha-col">
          <div className="ficha-cab"><span className="rotulo">Próximos reajustes</span><span className="sutil" style={{ fontSize: 12 }}>acumulado dos 12 meses antes do mês do reajuste</span></div>
          <div className="ficha-rola">
            {linhas.length === 0 ? (
              <p className="sutil ficha-vazio">Nenhum contrato ativo.</p>
            ) : (
              <table className="tabela planilha reajuste-tabela">
                <thead>
                  <tr>
                    <th>Inquilino</th>
                    <th>Próximo</th>
                    <th className="num">Acumulado</th>
                    <th className="num">Atual</th>
                    <th className="num">Novo</th>
                    <th>Situação</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => {
                    const p = l.acumulado ? Math.max(l.minimo ?? 0, l.acumulado.pct) : l.minimo;
                    const novo = p != null ? Math.round(l.atual * (1 + p / 100) * 100) / 100 : null;
                    const atrasado = l.proximo <= hoje;
                    const perto = !atrasado && l.proximo <= em30;
                    return (
                      <tr key={l.contratoId}>
                        <td>
                          <span style={{ display: "flex", gap: 5, alignItems: "center", minWidth: 0 }}><b className="corta" title={l.inquilino}>{l.inquilino}</b><BotaoDados l={l} /></span>
                          <span className="sutil corta" style={{ fontSize: 12 }} title={l.obs ?? undefined}>{l.galpao}</span>
                          <span className="rj-indice">Índice: <b>{l.indice}</b>{l.minimo ? <> · mínimo {pctC(l.minimo)} (só se o {l.indice} ficar abaixo de {pctC(l.minimo)})</> : " · sem mínimo"}</span>
                        </td>
                        <td>{dataBR(l.proximo)}</td>
                        <td className="num" title={l.acumulado ? `${l.acumulado.meses} de 12 meses publicados` : "índice indisponível"}>
                          {l.acumulado ? <>{l.indice} {pct(l.acumulado.pct)}{l.acumulado.meses < 12 && <span className="sutil"> parcial</span>}</> : `${l.indice} —`}
                          {l.acumulado && (l.minimo && l.acumulado.pct < l.minimo
                            ? <span className="rj-vale min">vale o mínimo {pctC(l.minimo)}</span>
                            : l.acumulado.pct < 0 ? <span className="rj-vale min">negativo: mantém</span> : <span className="rj-vale">vale o {l.indice}</span>)}
                        </td>
                        <td className="num">{brl(l.atual)}</td>
                        <td className="num">{novo != null ? <b>{brl(novo)}</b> : "—"}</td>
                        <td>{atrasado ? <span className="selo atraso">{l.proximo === hoje ? "hoje" : "venceu"}</span> : perto ? <span className="selo aberto">em 30 dias</span> : <span className="selo ok">em dia</span>}</td>
                        <td>{(atrasado || perto) && !semMigracao ? <BotaoAplicar l={l} /> : !semMigracao ? <BotaoAplicar l={l} classe="link-discreto" /> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
        <aside className="venda-lado">
          <section className="vidro ficha-col">
            <div className="ficha-cab"><span className="rotulo">Histórico</span></div>
            <div className="ficha-rola">
              {historico.length === 0 ? (
                <p className="sutil ficha-vazio">Nenhum reajuste registrado ainda.</p>
              ) : (
                <ul className="ficha-lista">
                  {historico.map((r) => (
                    <li key={r.id}>
                      <span className="ficha-item">
                        <b className="corta">{nomes.get(r.contrato_id)}</b>
                        <span className="sutil">{dataBR(r.data)} · {r.indice} {pct(Number(r.percentual))}</span>
                        <span className="sutil">{brl(Number(r.valor_anterior))} → <b>{brl(Number(r.valor_novo))}</b></span>
                      </span>
                      {ultimoDe.get(r.contrato_id) === r.id && <DesfazerReajuste id={r.id} />}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
