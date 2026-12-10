import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { linksTemporarios } from "@/lib/arquivos";
import { contasReembolsadas, valorLocacao } from "@/lib/contas";
import { calcularExtrato, NOME_SIT } from "@/lib/extrato";
import { INICIO_APP, numeroWhatsApp, referencia, somarMes, type Mes } from "@/lib/financeiro";
import { brl, dataBR, hojeBR, iso } from "@/lib/formatar";
import { formatarDoc } from "@/lib/mascaras";
import { idDoToken, tokenValido } from "@/lib/portal";
import { proximoReajuste } from "@/lib/reajustes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sua locação · tetto", robots: { index: false, follow: false } };

const SELO = { pago: "ok", pago_atraso: "ok", atrasado: "atraso", a_vencer: "aberto" } as const;
const um = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x) ?? null;

/** Página do inquilino, aberta pelo link exclusivo que o proprietário manda. Só leitura. */
export default async function PortalInquilino({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const id = idDoToken(token);
  if (!id) notFound();
  const db = createAdminClient();
  const { data: inq } = await db.from("inquilinos").select("*, imoveis(*), contratos(*, contrato_documentos(*))").eq("id", id).maybeSingle();
  if (!inq || !tokenValido(token, id, (inq as any).portal_versao)) notFound();
  const i: any = inq;
  const dono = i.owner_id as string;
  const contratos = ((i.contratos ?? []) as any[]).sort((a, b) => Number(b.ativo) - Number(a.ativo) || (b.inicio ?? "").localeCompare(a.inicio ?? ""));
  const contrato = contratos[0];
  const imovel = i.imoveis;
  const { data: perfil } = await db.from("profiles").select("nome, razao_social, telefone, email_contato").eq("id", dono).maybeSingle();
  const locadora = (perfil as any)?.razao_social || (perfil as any)?.nome || "Proprietário";

  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const atual: Mes = { ano: h.ano, mes: h.mes };
  const ate = somarMes(atual, 1);
  const de12 = somarMes(atual, -11);
  const de = de12.ano * 12 + de12.mes < INICIO_APP.ano * 12 + INICIO_APP.mes ? INICIO_APP : de12;

  const doc = i.documento ? formatarDoc(i.documento, i.tipo_pessoa === "pj" ? "cnpj" : "cpf") : null;
  const extrato = contrato ? await calcularExtrato(db, dono, contrato, { ...i, documento: doc }, imovel, de, ate, hoje) : null;
  const valor = contrato ? valorLocacao(contrato, await contasReembolsadas(db, dono), atual) : 0;

  // boletos e recibos guardados no app
  const { data: boletos } = contrato
    ? await db.from("boletos").select("referencia, pdf_path, baixas(recibo_pdf_path, recibo_assinado, numero_recibo, data_pagamento)").eq("owner_id", dono).eq("contrato_id", contrato.id).gte("referencia", referencia(de)).lte("referencia", referencia(ate))
    : { data: [] as any[] };
  const documentos = ((contrato?.contrato_documentos ?? []) as any[]).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const links = await linksTemporarios(db, [
    ...((boletos ?? []) as any[]).flatMap((b) => [b.pdf_path, um<any>(b.baixas)?.recibo_assinado !== false ? um<any>(b.baixas)?.recibo_pdf_path : null]),
    ...documentos.map((d) => d.arquivo_path),
  ]);
  const porRef = new Map(((boletos ?? []) as any[]).map((b) => [String(b.referencia).slice(0, 7), b]));
  const arquivosDo = (venc: string) => {
    const b = porRef.get(venc.slice(0, 7));
    const bx = um<any>(b?.baixas);
    return {
      boleto: b?.pdf_path ? links[b.pdf_path] ?? null : null,
      recibo: bx?.recibo_pdf_path && bx.recibo_assinado !== false ? links[bx.recibo_pdf_path] ?? null : null,
    };
  };

  const linhas = (extrato?.linhas ?? []).slice().reverse();
  const proxima = (extrato?.linhas ?? []).find((l) => l.situacao !== "pago" && l.situacao !== "pago_atraso");
  const reajuste = contrato?.inicio ? proximoReajuste(contrato.reajuste_base ?? null, contrato.inicio, contrato.created_at) : null;
  const zap = numeroWhatsApp((perfil as any)?.telefone);

  return (
    <main className="portal">
      <header className="portal-topo">
        <span className="portal-marca">tetto.</span>
        <h1>{i.nome}</h1>
        <p className="sutil">{imovel?.endereco && (!imovel?.nome || !imovel.endereco.startsWith(imovel.nome)) ? `${imovel?.nome ? `${imovel.nome} · ` : ""}${imovel.endereco}` : imovel?.nome ?? imovel?.endereco ?? ""}</p>
        <p className="sutil portal-loc">Locador: {locadora}</p>
      </header>

      {contrato ? (
        <>
          <section className="vidro portal-cartao portal-destaque">
            <span className="rotulo">Aluguel</span>
            <b className="portal-valor">{brl(valor)}</b>
            <span className="sutil">vence todo dia {contrato.dia_vencimento}</span>
            {proxima && (
              <div className="portal-proxima">
                <span>Próximo: <b>{proxima.referencia}</b> · vence {dataBR(proxima.vencimento)}</span>
                <span className={`selo ${SELO[proxima.situacao]}`}>{NOME_SIT[proxima.situacao]}</span>
                {arquivosDo(proxima.vencimento).boleto && <a className="botao pequeno" href={arquivosDo(proxima.vencimento).boleto!} target="_blank" rel="noreferrer">Baixar boleto</a>}
              </div>
            )}
            {extrato && extrato.totais.emAberto > 0 && (
              <p className="portal-aberto">Em aberto: <b>{brl(extrato.totais.emAbertoAtualizado)}</b> <span className="sutil">(com multa e juros até hoje)</span></p>
            )}
          </section>

          <div className="portal-grade">
            <section className="vidro portal-cartao">
              <span className="rotulo">Contrato</span>
              <div className="linha-dado"><span className="sutil">Vigência</span><span>{dataBR(contrato.inicio)} a {contrato.fim ? dataBR(contrato.fim) : "sem data"}</span></div>
              {reajuste && <div className="linha-dado"><span className="sutil">Próximo reajuste</span><span>{dataBR(reajuste)} · {contrato.indice_reajuste || "IGP-M"}</span></div>}
              {documentos.length > 0 && (
                <ul className="portal-docs">
                  {documentos.map((d) => (
                    <li key={d.id}>{links[d.arquivo_path] ? <a className="link" href={links[d.arquivo_path]} target="_blank" rel="noreferrer">{d.tipo === "contrato" ? "Contrato" : "Aditivo"} · {d.nome ?? "arquivo"}</a> : d.nome}</li>
                  ))}
                </ul>
              )}
            </section>

            {(zap || (perfil as any)?.email_contato) && <section className="vidro portal-cartao">
              <span className="rotulo">Falar com o locador</span>
              <p className="sutil" style={{ margin: "4px 0 10px", fontSize: 13.5 }}>Dúvidas sobre boleto, recibo ou o imóvel.</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {zap && <a className="botao pequeno" href={`https://wa.me/${zap}`} target="_blank" rel="noreferrer">WhatsApp</a>}
                {(perfil as any)?.email_contato && <a className="botao secundario pequeno" href={`mailto:${(perfil as any).email_contato}`}>E-mail</a>}
              </div>
            </section>}
          </div>

          <section className="vidro portal-cartao">
            <span className="rotulo">Pagamentos</span>
            {linhas.length === 0 ? (
              <p className="sutil">Ainda não há aluguéis lançados.</p>
            ) : (
              <ul className="portal-lista">
                {linhas.map((l) => {
                  const a = arquivosDo(l.vencimento);
                  return (
                    <li key={l.vencimento}>
                      <div className="portal-l1">
                        <b>{l.referencia}</b>
                        <span>{brl(l.valorPago ?? l.valor)}</span>
                      </div>
                      <div className="portal-l2">
                        <span className="sutil">{l.pagoEm ? `pago em ${dataBR(l.pagoEm)}` : `vence ${dataBR(l.vencimento)}`}</span>
                        <span className={`selo ${SELO[l.situacao]}`}>{NOME_SIT[l.situacao]}</span>
                      </div>
                      {(a.boleto || a.recibo) && (
                        <div className="portal-l3">
                          {a.boleto && !l.pagoEm && <a className="link" href={a.boleto} target="_blank" rel="noreferrer">Boleto</a>}
                          {a.recibo && <a className="link" href={a.recibo} target="_blank" rel="noreferrer">Recibo</a>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : (
        <section className="vidro portal-cartao"><p className="sutil">Nenhum contrato ativo.</p></section>
      )}
      <p className="sutil portal-rodape">Link exclusivo seu. Não compartilhe.</p>
    </main>
  );
}
