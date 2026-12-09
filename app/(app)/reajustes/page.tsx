import Link from "next/link";
import { contexto } from "@/lib/db";
import { BotaoAplicar, BotaoDados, DesfazerReajuste, type LinhaReajuste } from "@/components/Reajustes";
import { estimativa, mensagemInquilino, variacoes } from "@/lib/reajustes";
import { numeroWhatsApp } from "@/lib/financeiro";
import { brl, dataBR, hojeBR, iso, nomeCurto } from "@/lib/formatar";

const pct = (v: number) => `${v.toFixed(2).replace(".", ",")}%`;
const pctC = (v: number) => `${String(Math.round(v * 100) / 100).replace(".", ",")}%`;
const maisAnos = (d: string, k: number) => `${Number(d.slice(0, 4)) + k}${d.slice(4)}`;
const dias = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);

export default async function Reajustes({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { db, uid } = await contexto();
  const { c: escolhido } = await searchParams;
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const [{ data: contratos }, { data: hist, error: semMigracao }, igpm, ipca] = await Promise.all([
    db.from("contratos").select("*, inquilinos(nome, telefone), imoveis(nome)").eq("owner_id", uid).eq("ativo", true),
    db.from("reajustes").select("*").eq("owner_id", uid).order("data").order("created_at"),
    variacoes("IGP-M"),
    variacoes("IPCA"),
  ]);
  const series = { "IGP-M": igpm, IPCA: ipca };

  const itens = ((contratos ?? []) as any[])
    .filter((c) => c.inicio)
    .map((c) => {
      const e = estimativa(c, series, hoje);
      const inq = Array.isArray(c.inquilinos) ? c.inquilinos[0] : c.inquilinos;
      const linha: LinhaReajuste = {
        contratoId: c.id,
        inquilino: nomeCurto(inq?.nome ?? "Inquilino"),
        galpao: c.imoveis?.nome ?? "—",
        indice: e.indice,
        base: c.reajuste_base ?? null,
        inicio: c.inicio,
        proximo: e.proximo,
        obs: c.reajuste_obs ?? null,
        minimo: e.minimo,
        atual: e.atual,
        acumulado: e.acumulado,
      };
      const tel = numeroWhatsApp(inq?.telefone);
      const whats = `https://wa.me/${tel ?? ""}?text=${encodeURIComponent(mensagemInquilino(e, inq?.nome ?? "", c.imoveis?.nome ?? ""))}`;
      return { c, e, linha, whats, temTelefone: !!tel };
    })
    .sort((a, b) => a.e.proximo.localeCompare(b.e.proximo));

  const sel = itens.find((x) => x.c.id === escolhido) ?? itens[0];
  const histSel = ((hist ?? []) as any[]).filter((r) => sel && r.contrato_id === sel.c.id);
  const ultimoId = histSel.length ? histSel[histSel.length - 1].id : null;

  // linha do tempo do contrato escolhido: cada aniversário até o fim do contrato (e o próximo, mesmo na renovação)
  type Evento = { data: string; tipo: "aplicado" | "sem-registro" | "proximo" | "futuro"; r?: any };
  const eventos: Evento[] = [];
  if (sel) {
    const usados = new Set<string>();
    const limite = sel.c.fim && sel.c.fim > sel.e.proximo ? sel.c.fim : sel.e.proximo;
    for (let k = 1; k <= 30; k++) {
      const d = maisAnos(sel.c.inicio, k);
      if (d > limite) break;
      const r = histSel.find((x) => !usados.has(x.id) && Math.abs(dias(x.data, d)) <= 45);
      if (r) {
        usados.add(r.id);
        eventos.push({ data: r.data, tipo: "aplicado", r });
      } else eventos.push({ data: d, tipo: d === sel.e.proximo ? "proximo" : d < sel.e.proximo ? "sem-registro" : "futuro" });
    }
    for (const r of histSel) if (!usados.has(r.id)) eventos.push({ data: r.data, tipo: "aplicado", r });
    eventos.sort((a, b) => a.data.localeCompare(b.data));
  }

  return (
    <div className="ficha-galpao">
      <div className="saudacao topo-acoes">
        <h1>Reajustes</h1>
        <span className="sutil" style={{ fontSize: 13 }}>Índices do Banco Central{!igpm && !ipca ? " indisponíveis agora (digite o percentual)" : ", atualizados todo dia"} · aviso 60 dias antes</span>
      </div>
      {semMigracao && <div className="aviso erro">Rode a migração 020 (020_reajustes.sql) no Supabase para liberar o histórico e a aplicação dos reajustes.</div>}
      <div className="venda-grade reajuste-grade">
        <section className="vidro ficha-col">
          <div className="ficha-cab"><span className="rotulo">Contratos</span><span className="sutil" style={{ fontSize: 12 }}>cada um usa os 12 meses antes do seu aniversário · clique no nome para ver cada reajuste</span></div>
          <div className="ficha-rola">
            {itens.length === 0 ? (
              <p className="sutil ficha-vazio">Nenhum contrato ativo.</p>
            ) : (
              <table className="tabela planilha reajuste-tabela">
                <thead>
                  <tr>
                    <th>Inquilino</th>
                    <th>Início</th>
                    <th>Próximo</th>
                    <th className="num">Índice</th>
                    <th className="num">Aluguel</th>
                    <th>Situação</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {itens.map(({ c, e, linha: l, whats, temTelefone }) => {
                    const vencido = e.faltam <= 0;
                    const avisar = !vencido && e.faltam <= 60;
                    return (
                      <tr key={c.id} className={sel?.c.id === c.id ? "rj-sel" : ""}>
                        <td>
                          <span style={{ display: "flex", gap: 5, alignItems: "center", minWidth: 0 }}>
                            <Link href={`/reajustes?c=${c.id}`} className="corta rj-nome" title={l.inquilino}>{l.inquilino}</Link>
                            <BotaoDados l={l} />
                          </span>
                          <span className="sutil corta" style={{ fontSize: 12 }} title={l.obs ?? undefined}>{l.galpao}</span>
                          <span className="rj-indice">Índice: <b>{l.indice}</b>{l.minimo ? <> · mínimo {pctC(l.minimo)} (só se o {l.indice} ficar abaixo de {pctC(l.minimo)})</> : " · sem mínimo"}</span>
                        </td>
                        <td>{dataBR(c.inicio)}<span className="rj-sub">todo {c.inicio.slice(8, 10)}/{c.inicio.slice(5, 7)}</span></td>
                        <td>{dataBR(e.proximo)}{c.fim && e.proximo > c.fim && <span className="rj-sub">na renovação</span>}</td>
                        <td className="num" title={e.acumulado ? `${e.acumulado.meses} de 12 meses publicados` : "índice indisponível"}>
                          {e.acumulado ? <>{e.indice} {pct(e.acumulado.pct)}<span className="rj-sub">{e.acumulado.meses < 12 ? `prévia · ${e.acumulado.meses}/12 meses` : "12/12 meses"}</span></> : `${e.indice} —`}
                          {e.regra === "minimo" ? <span className="rj-vale min">vale o mínimo {pctC(e.minimo!)}</span> : e.regra === "negativo" ? <span className="rj-vale min">negativo: mantém</span> : e.regra === "indice" ? <span className="rj-vale">vale o {e.indice}</span> : null}
                        </td>
                        <td className="num">
                          <span className="rj-sub" style={{ marginTop: 0 }}>hoje {brl(e.atual)}</span>
                          {e.novo != null ? <b>{brl(e.novo)}</b> : "—"}
                        </td>
                        <td>{vencido ? <span className="selo atraso">{e.faltam === 0 ? "hoje" : "venceu"}</span> : avisar ? <span className="selo aberto">em {e.faltam} dias</span> : <span className="selo ok">em dia</span>}</td>
                        <td className="rj-acoes">
                          {!semMigracao && <BotaoAplicar l={l} classe={vencido || avisar ? "botao pequeno" : "link-discreto"} />}
                          {avisar && (temTelefone ? <a className="link-discreto" href={whats} target="_blank" rel="noreferrer">avisar no WhatsApp</a> : <span className="sutil" style={{ fontSize: 11 }} title="Cadastre o telefone do inquilino">sem telefone</span>)}
                        </td>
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
            <div className="ficha-cab"><span className="rotulo corta">Reajustes{sel ? ` · ${sel.linha.inquilino}` : ""}</span></div>
            {sel && <p className="sutil" style={{ fontSize: 12, margin: "0 0 6px" }}>Início {dataBR(sel.c.inicio)}{sel.c.fim ? ` · fim ${dataBR(sel.c.fim)}` : ""} · base {brl(Number(sel.c.valor))}</p>}
            <div className="ficha-rola">
              {!sel ? (
                <p className="sutil ficha-vazio">Nenhum contrato.</p>
              ) : eventos.length === 0 ? (
                <p className="sutil ficha-vazio">O primeiro reajuste é em {dataBR(sel.e.proximo)}.</p>
              ) : (
                <ul className="ficha-lista">
                  {eventos.map((ev, i) => (
                    <li key={i}>
                      <span className="ficha-item">
                        <b>{dataBR(ev.data)}<span className="sutil" style={{ fontWeight: 400 }}> · {i + 1}º reajuste</span></b>
                        {ev.tipo === "aplicado" && (
                          <>
                            <span className="sutil">{ev.r.indice} {pct(Number(ev.r.percentual))}</span>
                            <span className="sutil">{brl(Number(ev.r.valor_anterior))} → <b>{brl(Number(ev.r.valor_novo))}</b></span>
                          </>
                        )}
                        {ev.tipo === "proximo" && <span className="sutil">estimativa {sel.e.pct != null ? pctC(sel.e.pct) : "—"}{sel.e.regra === "minimo" ? " (mínimo)" : ""} · {brl(sel.e.atual)} → <b>{sel.e.novo != null ? brl(sel.e.novo) : "—"}</b></span>}
                        {ev.tipo === "sem-registro" && <span className="sutil">sem registro no app (valor já considerado no aluguel)</span>}
                        {ev.tipo === "futuro" && <span className="sutil">a calcular</span>}
                      </span>
                      {ev.tipo === "aplicado" ? (ev.r.id === ultimoId ? <DesfazerReajuste id={ev.r.id} /> : <span className="selo ok">aplicado</span>) : ev.tipo === "proximo" ? <span className="selo aberto">próximo</span> : null}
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
