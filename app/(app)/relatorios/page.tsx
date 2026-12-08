import Link from "next/link";
import BaixarCSV from "@/components/BaixarCSV";
import ConferenciaRelatorio from "@/components/ConferenciaRelatorio";
import Ver from "@/components/Ver";
import { contexto } from "@/lib/db";
import { linksTemporarios } from "@/lib/arquivos";
import { chaveMes, lerMes, nomeDoMes, referencia, somarMes } from "@/lib/financeiro";
import { brl, dataBR, hojeBR } from "@/lib/formatar";
import { calcularMes, type DadosMes } from "@/lib/relatorio";

const num = (v: number) => v.toFixed(2).replace(".", ",");

export default async function Relatorios({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { db, uid } = await contexto();
  const hoje = hojeBR();
  const atual = { ano: hoje.ano, mes: hoje.mes };
  const INICIO = { ano: 2026, mes: 12 }; // relatórios começam no primeiro mês de uso do app
  const anterior = somarMes(atual, -1); // o mês que acabou é o que normalmente se confere
  const padrao = referencia(anterior) < referencia(INICIO) ? INICIO : anterior;
  const m = lerMes((await searchParams).mes, padrao);
  const mesTxt = chaveMes(m);

  const { data: salvos, error: semTabela } = await db.from("relatorios").select("referencia, situacao, dados, obs, aprovado_em, pdf_path").eq("owner_id", uid).order("referencia", { ascending: false });
  const porMes = new Map((salvos ?? []).map((r: any) => [String(r.referencia).slice(0, 7), r]));
  const rel: any = porMes.get(mesTxt);
  const aprovado = rel?.situacao === "aprovado" && rel?.dados;
  const d: DadosMes = aprovado ? (rel.dados as DadosMes) : await calcularMes(db, uid, m);
  const links = rel?.pdf_path ? await linksTemporarios(db, [rel.pdf_path]) : {};
  const terminou = referencia(m) < referencia(atual);

  // últimos 12 meses (e qualquer mês mais antigo que já tenha relatório)
  const meses = Array.from({ length: 12 }, (_, i) => somarMes(atual, -i))
    .filter((mm) => referencia(mm) >= referencia(INICIO))
    .map(chaveMes);
  for (const k of porMes.keys()) if (!meses.includes(k)) meses.push(k);
  meses.sort().reverse();

  const t = d.totais;
  const csv: (string | number)[][] = [
    [`Relatório ${d.nomeMes}`],
    [],
    ["Resumo"],
    ["Entradas (aluguéis recebidos)", num(t.entradas)],
    ["Saídas (contas pagas)", num(t.saidas)],
    ["PIS/COFINS a recolher (3,65%)", num(t.imposto)],
    ["Resultado do mês", num(t.resultado)],
    [],
    ["Entradas", "Aluguel de", "Pago em", "Recibo", "Valor"],
    ...d.entradas.map((e) => [e.inquilino, e.referencia, dataBR(e.pagamento), e.recibo ?? "", num(e.valor)]),
    [],
    ["Saídas", "Categoria", "Vencimento", "Pago em", "Valor"],
    ...d.saidas.map((s) => [s.descricao, s.categoria ?? "", dataBR(s.vencimento), dataBR(s.pagamento), num(s.valor)]),
    [],
    ["Guia PIS/COFINS", "", "", `Vence ${dataBR(d.vencimentoGuia)}`, ""],
    ["PIS 0,65%", "", "", "", num(t.pis)],
    ["COFINS 3%", "", "", "", num(t.cofins)],
    ["Total da guia", "", "", "", num(t.imposto)],
    [],
    ["Em aberto", "Tipo", "Vencimento", "", "Valor"],
    ...d.pendentes.map((p) => [p.descricao, p.tipo === "receber" ? "A receber" : "A pagar", dataBR(p.vencimento), "", num(p.valor)]),
  ];

  return (
    <div className="fin">
      <div className="fin-topo">
        <h1>Relatórios</h1>
        <div className="fin-topo-fim">
          <BaixarCSV linhas={csv} nome={`relatorio-${mesTxt}`} rotulo="Baixar Excel" />
          {aprovado && links[rel.pdf_path] ? (
            <Ver href={links[rel.pdf_path]} titulo={`Relatório ${d.nomeMes}`} className="botao pequeno">PDF aprovado</Ver>
          ) : (
            <a href={`/relatorios/pdf?mes=${mesTxt}`} target="_blank" rel="noreferrer" className="botao secundario pequeno">PDF (rascunho)</a>
          )}
        </div>
      </div>
      {semTabela && <div className="aviso erro aviso-fino">Para guardar e aprovar relatórios, rode a migração 010 no Supabase (arquivo 010_relatorios.sql).</div>}

      <div className="fin-corpo rel-grade">
        <nav className="vidro rel-meses" aria-label="Meses">
          {meses.map((k) => {
            const r: any = porMes.get(k);
            const mm = { ano: Number(k.slice(0, 4)), mes: Number(k.slice(5, 7)) };
            const st = r?.situacao === "aprovado" ? ["ok", "Aprovado"] : referencia(mm) >= referencia(atual) ? ["neutro", "Em andamento"] : ["aberto", "Conferir"];
            return (
              <Link key={k} href={`/relatorios?mes=${k}`} className={k === mesTxt ? "ativo" : ""}>
                <span>{nomeDoMes(mm)}</span>
                <span className={`selo ${st[0]}`}>{st[1]}</span>
              </Link>
            );
          })}
        </nav>

        <div className="vidro rel-corpo">
          <div className="rel-cabeca">
            <div>
              <span className="rotulo">{aprovado ? `Aprovado em ${new Date(rel.aprovado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : terminou ? "Rascunho · aguardando sua conferência" : "Mês em andamento"}</span>
              <h2>{d.nomeMes}</h2>
            </div>
          </div>

          <div className="resumo-mes cinco rel-resumo">
            <div className="vidro"><span className="rotulo">Entradas</span><b className="texto-ok">{brl(t.entradas)}</b><span className="sutil">{d.entradas.length} aluguéis</span></div>
            <div className="vidro"><span className="rotulo">Saídas</span><b>{brl(t.saidas)}</b><span className="sutil">{d.saidas.length} contas pagas</span></div>
            <div className="vidro"><span className="rotulo">Impostos</span><b>{brl(t.imposto)}</b><span className="sutil">PIS/COFINS 3,65%</span></div>
            <div className="vidro"><span className="rotulo">Total da guia</span><b className="texto-atraso">{brl(t.imposto)}</b><span className="sutil">vence {dataBR(d.vencimentoGuia)}</span></div>
            <div className="vidro"><span className="rotulo">Resultado</span><b className={t.resultado < 0 ? "texto-atraso" : "texto-ok"}>{brl(t.resultado)}</b><span className="sutil">entradas − saídas − imposto</span></div>
          </div>

          <div className="rel-tabelas">
            <section>
              <h3>Entradas</h3>
              {d.entradas.length === 0 ? <p className="sutil">Nenhum aluguel recebido.</p> : (
                <table className="tabela mini">
                  <tbody>
                    {d.entradas.map((e, i) => (
                      <tr key={i}><td>{e.inquilino}<span className="sutil"> · {e.referencia}</span></td><td>{dataBR(e.pagamento)}</td><td className="num">{brl(e.valor)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section>
              <h3>Saídas</h3>
              {d.saidas.length === 0 ? <p className="sutil">Nenhuma conta paga.</p> : (
                <table className="tabela mini">
                  <tbody>
                    {d.saidas.map((s, i) => (
                      <tr key={i}><td>{s.descricao}{s.categoria ? <span className="sutil"> · {s.categoria}</span> : null}</td><td>{dataBR(s.pagamento)}</td><td className="num">{brl(s.valor)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section>
              <h3>Em aberto no mês</h3>
              {d.pendentes.length === 0 ? <p className="sutil">Nada em aberto. ✓</p> : (
                <table className="tabela mini">
                  <tbody>
                    {d.pendentes.map((p, i) => (
                      <tr key={i}><td><span className={`bolinha ${p.tipo}`} /> {p.descricao}</td><td>{dataBR(p.vencimento)}</td><td className="num">{brl(p.valor)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          {!semTabela && (
            <ConferenciaRelatorio key={mesTxt + (aprovado ? "a" : "r")} mes={mesTxt} obsInicial={rel?.obs ?? ""} aprovado={!!aprovado} podeAprovar={terminou} />
          )}
        </div>
      </div>
    </div>
  );
}
