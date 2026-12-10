import Ver from "@/components/Ver";
import { linksTemporarios } from "@/lib/arquivos";
import { contasReembolsadas, encargosNoMes } from "@/lib/contas";
import { brl, dataBR } from "@/lib/formatar";
import { carregarPortal } from "@/lib/portalDados";
import { proximoReajuste } from "@/lib/reajustes";

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="linha-dado">
      <span className="sutil">{rotulo}</span>
      <span>{valor ?? "—"}</span>
    </div>
  );
}
const pct = (n: any) => (n == null ? null : `${String(Number(n)).replace(".", ",")}%`);

/** Contrato do inquilino: resumo do que consta no contrato e os arquivos do contrato e aditivos. */
export default async function ContratoInquilino({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { db, dono, contrato, mesAtual } = await carregarPortal(token);
  if (!contrato) return <div className="vidro portal-cartao"><p className="sutil">Nenhum contrato ativo.</p></div>;

  const documentos = ((contrato.contrato_documentos ?? []) as any[]).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const encargos = encargosNoMes(await contasReembolsadas(db, dono), contrato, mesAtual);
  const total = Number(contrato.valor) + encargos.reduce((t, e) => t + e.valor, 0);
  const parcelasCaucao = (contrato.caucao_parcelas ?? []) as any[];
  const links = await linksTemporarios(db, [
    ...documentos.map((d) => d.arquivo_path),
    contrato.caucao_comprovante_path,
    ...parcelasCaucao.map((p) => p.comprovante),
  ]);
  const reajuste = contrato.inicio ? proximoReajuste(contrato.reajuste_base ?? null, contrato.inicio, contrato.created_at) : null;
  const contratos = documentos.filter((d) => d.tipo === "contrato");
  const aditivos = documentos.filter((d) => d.tipo !== "contrato");

  return (
    <div className="portal-tela">
      <h1 className="portal-h1">Contrato</h1>
      <div className="portal-contrato-grade">
        <section className="vidro portal-cartao portal-resumo">
          <span className="rotulo">Resumo do contrato</span>
          <div className="portal-resumo-grade">
            <Linha rotulo="Vigência" valor={`${dataBR(contrato.inicio)} a ${contrato.fim ? dataBR(contrato.fim) : "sem data"}`} />
            <Linha rotulo="Vencimento" valor={`Todo dia ${contrato.dia_vencimento}`} />
            <Linha rotulo="Aluguel" valor={brl(Number(contrato.valor))} />
            {encargos.map((e, k) => <Linha key={k} rotulo={`+ ${e.descricao}`} valor={brl(e.valor)} />)}
            {encargos.length > 0 && <Linha rotulo="Total da locação" valor={<b>{brl(total)}</b>} />}
            <Linha rotulo="Reajuste" valor={`${contrato.indice_reajuste || "IGP-M"}${contrato.reajuste_minimo ? ` · mínimo ${pct(contrato.reajuste_minimo)}` : ""}${reajuste ? ` · próximo ${dataBR(reajuste)}` : ""}`} />
            <Linha rotulo="Multa por atraso" valor={pct(contrato.multa_percentual)} />
            <Linha rotulo="Juros por atraso" valor={contrato.juros_percentual_mes != null ? `${pct(contrato.juros_percentual_mes)} ao mês` : null} />
            <Linha rotulo="Protesto" valor={contrato.protesto_dias != null ? `após ${contrato.protesto_dias} dias de atraso` : null} />
            <Linha rotulo="Pagamento" valor={contrato.forma_pagamento === "transferencia" ? "Transferência bancária" : "Boleto"} />
            {contrato.forma_pagamento === "transferencia" && contrato.dados_bancarios && <Linha rotulo="Dados para depósito" valor={<span style={{ whiteSpace: "pre-wrap" }}>{contrato.dados_bancarios}</span>} />}
            {contrato.caucao_parcelada && parcelasCaucao.length > 0 ? (
              <Linha
                rotulo={`Caução (${brl(Number(contrato.caucao_valor ?? 0))})`}
                valor={<span>{parcelasCaucao.map((p, i) => <span key={i} style={{ display: "block" }}>{i + 1}ª {brl(Number(p.valor))}{p.data ? ` · paga em ${dataBR(p.data)}` : ""}</span>)}</span>}
              />
            ) : (
              <Linha rotulo="Caução" valor={contrato.caucao_valor != null ? `${brl(Number(contrato.caucao_valor))}${contrato.caucao_data ? ` · paga em ${dataBR(contrato.caucao_data)}` : ""}` : null} />
            )}
            {aditivos.length > 0 && <Linha rotulo="Aditivos" valor={`${aditivos.length} ${aditivos.length === 1 ? "aditivo" : "aditivos"}`} />}
          </div>
        </section>

        <section className="vidro portal-cartao">
          <span className="rotulo">Contrato e aditivos</span>
          {documentos.length === 0 ? (
            <p className="sutil">O locador ainda não juntou o contrato.</p>
          ) : (
            <ul className="lista-docs portal-arquivos">
              {[...contratos, ...aditivos].map((d) => (
                <li key={d.id}>
                  {links[d.arquivo_path] ? <Ver href={links[d.arquivo_path]} titulo={d.nome ?? "Documento"}>{d.tipo === "contrato" ? "Contrato" : "Aditivo"} · {d.nome ?? "arquivo"}</Ver> : d.nome}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
