import { linksTemporarios } from "@/lib/arquivos";
import { contasReembolsadas, encargosNoMes } from "@/lib/contas";
import { calcularExtrato, NOME_SIT } from "@/lib/extrato";
import { INICIO_APP, nomeDoMes, numeroWhatsApp, referencia, somarMes, type Mes } from "@/lib/financeiro";
import { brl, dataBR } from "@/lib/formatar";
import { formatarDoc } from "@/lib/mascaras";
import { carregarPortal } from "@/lib/portalDados";
import InformarPagamento from "@/components/portal/InformarPagamento";
import { acordosDoInquilino } from "@/lib/judiciais";

const SELO = { pago: "ok", pago_atraso: "ok", atrasado: "atraso", a_vencer: "aberto" } as const;
const um = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x) ?? null;
const meses = (a: string, b: string) => Math.max(0, (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)));

/** Aba inicial do inquilino: o aluguel do mês, o tempo de locação e o histórico. */
export default async function AluguelInquilino({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { db, inq, dono, contrato, imovel, perfil, hoje, mesAtual } = await carregarPortal(token);
  if (!contrato) return <div className="vidro portal-cartao"><p className="sutil">Nenhum contrato ativo.</p></div>;

  const de12 = somarMes(mesAtual, -11);
  const de: Mes = de12.ano * 12 + de12.mes < INICIO_APP.ano * 12 + INICIO_APP.mes ? INICIO_APP : de12;
  const doc = inq.documento ? formatarDoc(inq.documento, inq.tipo_pessoa === "pj" ? "cnpj" : "cpf") : null;
  const extrato = await calcularExtrato(db, dono, contrato, { ...inq, documento: doc }, imovel, de, mesAtual, hoje);
  const encargos = encargosNoMes(await contasReembolsadas(db, dono), contrato, mesAtual);
  const total = Math.round((Number(contrato.valor) + encargos.reduce((t, e) => t + e.valor, 0)) * 100) / 100;

  const [{ data: boletos }, { data: informados }, { data: pendencias }] = await Promise.all([
    db.from("boletos").select("referencia, pdf_path, baixas(recibo_pdf_path, recibo_assinado)").eq("owner_id", dono).eq("contrato_id", contrato.id).gte("referencia", referencia(de)).lte("referencia", referencia(mesAtual)),
    db.from("pagamentos_informados").select("referencia, pago_em, valor, situacao, created_at").eq("contrato_id", contrato.id).order("created_at", { ascending: false }),
    db.from("pendencias").select("id, descricao, vencimento, valor, protestado").eq("owner_id", dono).eq("inquilino_id", inq.id).is("pago_em", null).order("vencimento"),
  ]);
  const links = await linksTemporarios(db, ((boletos ?? []) as any[]).flatMap((b) => [b.pdf_path, um<any>(b.baixas)?.recibo_assinado !== false ? um<any>(b.baixas)?.recibo_pdf_path : null]));
  const porRef = new Map(((boletos ?? []) as any[]).map((b) => [String(b.referencia).slice(0, 7), b]));
  const arquivos = (venc: string) => {
    const b = porRef.get(venc.slice(0, 7));
    const bx = um<any>(b?.baixas);
    return { boleto: b?.pdf_path ? links[b.pdf_path] ?? null : null, recibo: bx?.recibo_pdf_path && bx.recibo_assinado !== false ? links[bx.recibo_pdf_path] ?? null : null };
  };
  const informado = (venc: string) => ((informados ?? []) as any[]).find((p) => String(p.referencia).slice(0, 7) === venc.slice(0, 7) && p.situacao !== "recusado");

  const acordos = await acordosDoInquilino(db, dono, inq.id, hoje);
  const linhas = extrato.linhas;
  const atual = linhas.find((l) => l.vencimento.slice(0, 7) === referencia(mesAtual).slice(0, 7)) ?? linhas[linhas.length - 1];
  const atrasados = linhas.filter((l) => l.situacao === "atrasado" && l !== atual);
  const arqAtual = atual ? arquivos(atual.vencimento) : { boleto: null, recibo: null };
  const infAtual = atual ? informado(atual.vencimento) : null;

  // tempo de locação
  const ini = contrato.inicio as string | null;
  const fim = contrato.fim as string | null;
  const pct = ini && fim ? Math.min(100, Math.max(0, ((Date.parse(hoje) - Date.parse(ini)) / (Date.parse(fim) - Date.parse(ini))) * 100)) : null;
  const faltam = fim ? meses(hoje, fim) : null;
  const passados = ini ? meses(ini, hoje) : null;
  const zap = numeroWhatsApp(perfil.telefone);

  return (
    <div className="portal-tela">
      <h1 className="portal-h1">Aluguel</h1>
      <div className="portal-aluguel">
        <section className="vidro portal-cartao portal-destaque">
          <span className="rotulo">Aluguel de {atual ? atual.referencia.toLowerCase() : nomeDoMes(mesAtual).toLowerCase()}</span>
          <b className="portal-valor">{brl(atual?.valor ?? total)}</b>
          <ul className="portal-comp">
            <li><span>Aluguel</span><span>{brl(Number(contrato.valor))}</span></li>
            {encargos.map((e, k) => <li key={k}><span>{e.descricao}</span><span>{brl(e.valor)}</span></li>)}
          </ul>
          {atual && (
            <div className="portal-proxima">
              <span>Vence {dataBR(atual.vencimento)}</span>
              <span className={`selo ${SELO[atual.situacao]}`}>{NOME_SIT[atual.situacao]}</span>
            </div>
          )}
          {infAtual && !atual?.pagoEm && <p className="portal-ok">Pagamento informado em {dataBR(infAtual.pago_em)} ({brl(Number(infAtual.valor))}) · aguardando conferência do locador</p>}
          <div className="portal-botoes">
            {arqAtual.boleto && !atual?.pagoEm && <a className="botao pequeno" href={arqAtual.boleto} target="_blank" rel="noreferrer">Baixar boleto</a>}
            {atual && !atual.pagoEm && !infAtual && <InformarPagamento token={token} referencia={atual.vencimento.slice(0, 7) + "-01"} valor={atual.valor} hoje={hoje} mes={atual.referencia.toLowerCase()} />}
            {arqAtual.recibo && <a className="botao pequeno" href={arqAtual.recibo} target="_blank" rel="noreferrer">Baixar recibo</a>}
            {!arqAtual.boleto && atual && !atual.pagoEm && <span className="sutil" style={{ fontSize: 12.5 }}>O boleto aparece aqui quando o locador anexar.</span>}
          </div>
          {((pendencias ?? []) as any[]).length > 0 && (
            <div className="portal-pend">
              <span className="rotulo">Pendências em aberto</span>
              {((pendencias ?? []) as any[]).map((p) => (
                <div key={p.id} className="portal-pend-l">
                  <span>{p.descricao}{p.vencimento ? ` · venceu ${dataBR(p.vencimento)}` : ""}{p.protestado ? " · protestado" : ""}</span>
                  <b>{brl(Number(p.valor))}</b>
                </div>
              ))}
            </div>
          )}
          {atrasados.length > 0 && <p className="portal-aberto">Em atraso: {atrasados.map((l) => l.referencia).join(", ")} · {brl(atrasados.reduce((t, l) => t + l.valor + l.encargos, 0))} com multa e juros</p>}
        </section>

        <div className="portal-coluna">
          <section className="vidro portal-cartao">
            <span className="rotulo">Tempo de locação</span>
            {pct != null ? (
              <>
                <div className="portal-barra"><span style={{ width: `${pct}%` }} /></div>
                <div className="portal-barra-legenda">
                  <span>{dataBR(ini)}<small>{passados} {passados === 1 ? "mês" : "meses"} passados</small></span>
                  <span style={{ textAlign: "right" }}>{dataBR(fim)}<small>{faltam === 0 ? "termina este mês" : `faltam ${faltam} ${faltam === 1 ? "mês" : "meses"}`}</small></span>
                </div>
              </>
            ) : (
              <p className="sutil" style={{ margin: 0 }}>Início {dataBR(ini)} · sem data de fim</p>
            )}
          </section>

          {acordos.map((a) => (
            <section key={a.id} className="vidro portal-cartao">
              <span className="rotulo">Acordo judicial{a.processo ? ` · ${a.processo}` : ""}</span>
              <div className="portal-barra"><span style={{ width: `${(a.pagas / Math.max(1, a.total)) * 100}%` }} /></div>
              <div className="portal-barra-legenda">
                <span>{a.pagas} de {a.total} parcelas pagas<small>{brl(a.parcelas.filter((p) => p.recebidaEm).reduce((t, p) => t + (p.valorPago ?? p.valor), 0))} pagos</small></span>
                {a.proxima && <span style={{ textAlign: "right" }}>Próxima: {brl(a.proxima.valor)}<small>{a.proxima.numero}ª · vence {dataBR(a.proxima.vencimento)}</small></span>}
              </div>
              {a.atrasadas.length > 0 && <span className="texto-atraso" style={{ fontSize: 13 }}>{a.atrasadas.length} {a.atrasadas.length === 1 ? "parcela atrasada" : "parcelas atrasadas"}: {brl(a.atrasadas.reduce((t, p) => t + p.valor, 0))}</span>}
            </section>
          ))}

          <section className="vidro portal-cartao portal-hist">
            <span className="rotulo">Pagamentos</span>
            <ul className="portal-lista">
              {linhas.slice().reverse().map((l) => {
                const a = arquivos(l.vencimento);
                const inf = informado(l.vencimento);
                return (
                  <li key={l.vencimento}>
                    <div className="portal-l1"><b>{l.referencia}</b><span>{brl(l.valorPago ?? l.valor)}</span></div>
                    <div className="portal-l2">
                      <span className="sutil">{l.pagoEm ? `pago em ${dataBR(l.pagoEm)}` : inf ? `informado ${dataBR(inf.pago_em)}` : `vence ${dataBR(l.vencimento)}`}</span>
                      <span className="portal-l3">
                        {a.recibo && <a className="link" href={a.recibo} target="_blank" rel="noreferrer">Recibo</a>}
                        <span className={`selo ${SELO[l.situacao]}`}>{NOME_SIT[l.situacao]}</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {(zap || perfil.email_contato) && (
            <div className="portal-contato">
              <span className="sutil">Dúvidas? Fale com o locador</span>
              {zap && <a className="botao secundario pequeno" href={`https://wa.me/${zap}`} target="_blank" rel="noreferrer">WhatsApp</a>}
              {perfil.email_contato && <a className="botao secundario pequeno" href={`mailto:${perfil.email_contato}`}>E-mail</a>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
