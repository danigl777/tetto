"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Ver from "@/components/Ver";
import { subir } from "@/components/EnviarArquivo";
import { anexarBoleto, anexarReciboAssinado, darBaixa, desfazerBaixa, linkParaEnviar, marcarEnviado } from "@/app/actions/financeiro";
import { brl, dataBR, nomeCurto } from "@/lib/formatar";
import { numeroWhatsApp, valorComAtraso } from "@/lib/financeiro";

export type DadosLinha = {
  mesRef?: string; // vencimento de outro mês, pago no mês que está na tela
  contratoId: string;
  inquilinoId: string;
  inquilino: string;
  telefone: string | null;
  imovel: string;
  valor: number; // aluguel + encargos reembolsados
  aluguel?: number;
  encargos?: { descricao: string; valor: number }[];
  vencimento: string;
  formaPagamento: string;
  multaPct: number | null;
  jurosPct: number | null;
  boletoUrl: string | null;
  enviado: boolean;
  enviadoEm: string | null;
  dataEnvio: string;
  situacao: "pago" | "atrasado" | "enviado" | "aberto";
  baixa: { numero: string; valorPago: number; dataPagamento: string; reciboUrl: string | null; assinado?: boolean } | null;
};

const SELOS = {
  pago: ["ok", "Pago"],
  atrasado: ["atraso", "Atrasado"],
  enviado: ["aberto", "Boleto enviado"],
  aberto: ["aberto", "A receber"],
} as const;

/** "aluguel R$ X + IPTU R$ Y + condomínio R$ Z" */
export function detalheValor(l: { aluguel?: number; encargos?: { descricao: string; valor: number }[] }) {
  if (!l.encargos?.length || l.aluguel == null) return null;
  return [`aluguel ${brl(l.aluguel)}`, ...l.encargos.map((e) => `${e.descricao} ${brl(e.valor)}`)].join(" + ");
}

function primeiroNome(n: string) {
  return n.trim().split(/\s+/)[0] ?? n;
}

/** Abre o WhatsApp. A janela é aberta antes de buscar o link, para o navegador não bloquear. */
async function abrirWhatsApp(telefone: string | null, montar: () => Promise<string>) {
  const numero = numeroWhatsApp(telefone);
  const janela = window.open("", "_blank");
  const texto = await montar();
  const url = `https://wa.me/${numero ?? ""}?text=${encodeURIComponent(texto)}`;
  if (janela) janela.location.href = url;
  else window.location.href = url;
}

export default function LinhaAluguel({
  l,
  mes,
  referencia,
  hoje,
  assinaturaPadrao,
  modo = "completo",
}: {
  l: DadosLinha;
  mes: string;
  referencia: string;
  hoje: string;
  assinaturaPadrao: string;
  modo?: "completo" | "boleto";
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [baixaAberta, setBaixaAberta] = useState(false);
  const [mais, setMais] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const [selo, rotuloSelo] = SELOS[l.situacao];
  const ocupado = pendente || enviando;

  async function aoEscolherBoleto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErro(null);
    setEnviando(true);
    try {
      const path = await subir(f, "boletos");
      const r = await anexarBoleto(l.contratoId, mes, path);
      if (r && "erro" in r && r.erro) throw new Error(r.erro);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao enviar.");
    } finally {
      setEnviando(false);
    }
  }

  function alternarEnviado() {
    setErro(null);
    iniciar(async () => {
      const r = await marcarEnviado(l.contratoId, mes, !l.enviado);
      if (r && "erro" in r && r.erro) setErro(r.erro);
    });
  }

  function whatsBoleto() {
    if (!numeroWhatsApp(l.telefone)) {
      setErro("Cadastre o telefone (WhatsApp) do inquilino para usar este botão.");
      return;
    }
    abrirWhatsApp(l.telefone, async () => {
      const r = l.boletoUrl ? await linkParaEnviar(l.contratoId, mes, "boleto") : {};
      let t = `Olá, ${primeiroNome(l.inquilino)}! Segue o ${l.formaPagamento === "transferencia" ? "lembrete" : "boleto"} do aluguel de ${referencia.toLowerCase()}, no valor de ${brl(l.valor)}${detalheValor(l) ? ` (${detalheValor(l)})` : ""}, com vencimento em ${dataBR(l.vencimento)}.`;
      if (r.url) t += `\n\nBoleto: ${r.url}`;
      t += "\n\nQualquer dúvida, estou à disposição.";
      return t;
    });
    // marca como enviado ao abrir o WhatsApp
    if (!l.enviado && l.situacao !== "pago") {
      iniciar(async () => {
        await marcarEnviado(l.contratoId, mes, true);
      });
    }
  }

  function whatsRecibo(numero = l.baixa?.numero, valorPago = l.baixa?.valorPago) {
    if (!numeroWhatsApp(l.telefone)) {
      setErro("Cadastre o telefone (WhatsApp) do inquilino para usar este botão.");
      return;
    }
    abrirWhatsApp(l.telefone, async () => {
      const r = await linkParaEnviar(l.contratoId, mes, "recibo");
      return `Olá, ${primeiroNome(l.inquilino)}! Recebi o pagamento do aluguel de ${referencia.toLowerCase()} (${brl(valorPago ?? l.valor)}). Obrigada!${r.url ? `\n\nRecibo${numero ? ` nº ${numero}` : ""}: ${r.url}` : ""}`;
    });
  }

  function desfazer() {
    if (!window.confirm("Desfazer a baixa? O recibo deste mês será apagado.")) return;
    setErro(null);
    iniciar(async () => {
      const r = await desfazerBaixa(l.contratoId, mes);
      if (r && "erro" in r && r.erro) setErro(r.erro);
    });
  }

  if (modo === "boleto") {
    const dias = Math.round((Date.parse(l.dataEnvio) - Date.parse(hoje)) / 86400000);
    const prazo = l.enviado
      ? null
      : dias < 0
        ? { cls: "atraso", txt: `Era para enviar em ${dataBR(l.dataEnvio)}` }
        : dias === 0
          ? { cls: "aberto", txt: "Enviar hoje" }
          : { cls: "neutro", txt: `Enviar em ${dataBR(l.dataEnvio)}${dias === 1 ? " (amanhã)" : ` (em ${dias} dias)`}` };
    const enviadoTxt = l.enviadoEm
      ? new Date(l.enviadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", " às")
      : null;
    return (
      <div className={`vidro aluguel${l.enviado ? " boleto-feito" : ""}`}>
        <div className="aluguel-topo">
          <label className="marcar check-boleto">
            <input type="checkbox" checked={l.enviado} onChange={alternarEnviado} disabled={ocupado || l.situacao === "pago"} />
            <span className="aluguel-nome" title={l.inquilino}>{nomeCurto(l.inquilino)}</span>
          </label>
          {prazo ? <span className={`selo ${prazo.cls}`}>{prazo.txt}</span> : <span className="selo ok">Enviado</span>}
        </div>
        <div className="aluguel-valores">
          <span title={detalheValor(l) ?? undefined}><span className="sutil">Valor </span><b>{brl(l.valor)}</b>{l.encargos?.length ? <span className="sutil encargos-txt"> c/ {l.encargos.map((e) => e.descricao.toLowerCase()).join(" e ")}</span> : null}</span>
          <span><span className="sutil">Vence </span><b>{dataBR(l.vencimento)}</b></span>
          {enviadoTxt && <span><span className="sutil">Enviado em </span><b>{enviadoTxt}</b></span>}
        </div>
        {l.situacao !== "pago" && (
          <div className="aluguel-acoes">
            {l.boletoUrl && <Ver href={l.boletoUrl} titulo={`Boleto ${referencia} - ${l.inquilino}`} className="botao secundario pequeno">Ver boleto</Ver>}
            <input ref={arquivo} type="file" accept="application/pdf,image/*" hidden onChange={aoEscolherBoleto} />
            <button type="button" className="botao secundario pequeno" onClick={() => arquivo.current?.click()} disabled={ocupado}>
              {enviando ? "Enviando…" : l.boletoUrl ? "Trocar boleto" : "Anexar boleto"}
            </button>
            <button type="button" className="botao secundario pequeno" onClick={whatsBoleto} disabled={ocupado}>WhatsApp</button>
          </div>
        )}
        {erro && <div className="aviso erro" style={{ marginTop: 12, marginBottom: 0 }}>{erro}</div>}
      </div>
    );
  }

  const sub = [`Vence ${dataBR(l.vencimento).slice(0, 5)}`, l.imovel, l.baixa ? `pago em ${dataBR(l.baixa.dataPagamento).slice(0, 5)}` : l.enviado ? "boleto enviado" : null].filter(Boolean).join(" · ");
  return (
    <div className="vidro aluguel item-fin">
      <div className="item-linha">
        <div className="aluguel-quem">
          <Link href={`/inquilinos/${l.inquilinoId}`} className="aluguel-nome" title={l.inquilino}>{nomeCurto(l.inquilino)}</Link>
          <span className="sutil">{sub}</span>
        </div>
        <div className="item-dir">
          <b title={detalheValor(l) ?? undefined}>{brl(l.baixa ? l.baixa.valorPago : l.valor)}</b>
          <span className={`selo ${selo}`}>{rotuloSelo}</span>
        </div>
      </div>

      <div className="item-acoes">
        {l.baixa ? (
          l.baixa.assinado === false ? (
            <AnexarAssinado contratoId={l.contratoId} mes={mes} aoTerminar={() => router.refresh()} />
          ) : l.baixa.reciboUrl ? (
            <Ver href={l.baixa.reciboUrl} titulo={`Recibo ${l.baixa.numero} - ${l.inquilino}`} className="botao secundario pequeno">Recibo {l.baixa.numero}</Ver>
          ) : null
        ) : (
          <button type="button" className="botao pequeno" onClick={() => setBaixaAberta(true)} disabled={ocupado}>Dar baixa</button>
        )}
        <button type="button" className={`item-mais-botao${mais ? " ativo" : ""}`} aria-label="Mais opções" aria-expanded={mais} onClick={() => setMais(!mais)}>⋯</button>
      </div>
      {mais && (
        <div className="item-mais">
          {l.encargos?.length ? <span className="sutil item-det">{detalheValor(l)}</span> : null}
          {l.baixa ? (
            <>
              {l.baixa.assinado === false && l.baixa.reciboUrl && (
                <Ver href={l.baixa.reciboUrl} titulo={`Recibo ${l.baixa.numero} - ${l.inquilino}`} className="botao secundario pequeno">Recibo {l.baixa.numero} (sem assinatura)</Ver>
              )}
              {l.baixa.assinado !== false && <button type="button" className="botao secundario pequeno" onClick={() => whatsRecibo()}>Recibo no WhatsApp</button>}
              <button type="button" className="link-discreto" onClick={desfazer} disabled={ocupado}>Desfazer baixa</button>
            </>
          ) : (
            <>
              {l.formaPagamento !== "transferencia" && l.boletoUrl && (
                <Ver href={l.boletoUrl} titulo={`Boleto ${referencia} - ${l.inquilino}`} className="botao secundario pequeno">Ver boleto</Ver>
              )}
              {l.formaPagamento !== "transferencia" && (
                <>
                  <input ref={arquivo} type="file" accept="application/pdf,image/*" hidden onChange={aoEscolherBoleto} />
                  <button type="button" className="botao secundario pequeno" onClick={() => arquivo.current?.click()} disabled={ocupado}>
                    {enviando ? "Enviando…" : l.boletoUrl ? "Trocar boleto" : "Anexar boleto"}
                  </button>
                </>
              )}
              <button type="button" className="botao secundario pequeno" onClick={whatsBoleto} disabled={ocupado}>WhatsApp</button>
              <label className="marcar">
                <input type="checkbox" checked={l.enviado} onChange={alternarEnviado} disabled={ocupado} /> Enviado
              </label>
            </>
          )}
        </div>
      )}
      {erro && <div className="aviso erro" style={{ marginTop: 12, marginBottom: 0 }}>{erro}</div>}

      {baixaAberta && (
        <DarBaixa
          l={l}
          mes={mes}
          referencia={referencia}
          hoje={hoje}
          assinaturaPadrao={assinaturaPadrao}
          fechar={() => setBaixaAberta(false)}
          enviarWhats={whatsRecibo}
        />
      )}
    </div>
  );
}

function DarBaixa({
  l,
  mes,
  referencia,
  hoje,
  assinaturaPadrao,
  fechar,
  enviarWhats,
}: {
  l: DadosLinha;
  mes: string;
  referencia: string;
  hoje: string;
  assinaturaPadrao: string;
  fechar: () => void;
  enviarWhats: (numero?: string, valor?: number) => void;
}) {
  const router = useRouter();
  const [passo, setPasso] = useState(1);
  const [vencimento, setVencimento] = useState(l.vencimento);
  const [dataPag, setDataPag] = useState(hoje);
  const calculo = valorComAtraso(l.valor, vencimento, dataPag, l.multaPct, l.jurosPct);
  const [valorTxt, setValorTxt] = useState(String(calculo.total.toFixed(2)).replace(".", ","));
  const [editouValor, setEditouValor] = useState(false);
  const [nome, setNome] = useState(assinaturaPadrao);
  const [declaro, setDeclaro] = useState(false);
  // certificado A1: fica guardado só neste navegador (protegido pela senha, que nunca é guardada)
  const [cert, setCert] = useState<{ nome: string; b64: string } | null>(() => {
    try { return JSON.parse(localStorage.getItem("tetto:certificado") ?? "null"); } catch { return null; }
  });
  const [senhaCert, setSenhaCert] = useState("");
  // sem o .pfx (certificado instalado no Windows, não exportável): assina no Adobe e anexa
  const [modoAssin, setModoAssin] = useState<"pfx" | "fora">(() => (typeof window !== "undefined" && localStorage.getItem("tetto:modo-assinatura") === "fora" ? "fora" : "pfx"));
  const [assinadoFora, setAssinadoFora] = useState(false);
  const [lembrar, setLembrar] = useState(true);
  const seletorCert = useRef<HTMLInputElement>(null);
  function escolherCert(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const r = new FileReader();
    r.onload = () => setCert({ nome: f.name, b64: String(r.result).split(",")[1] ?? "" });
    r.readAsDataURL(f);
  }
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<{ url?: string; numero?: string } | null>(null);

  // recalcula multa e juros quando as datas mudam (se a valor não foi digitado à mão)
  useEffect(() => {
    if (!editouValor) setValorTxt(calculo.total.toFixed(2).replace(".", ","));
  }, [calculo.total, editouValor]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !pendente && fechar();
    document.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", esc);
    };
  }, [fechar, pendente]);

  const valorNum = Number(valorTxt.replace(/\./g, "").replace(",", "."));

  function avancar() {
    setErro(null);
    if (!vencimento || !dataPag) return setErro("Preencha as datas.");
    if (!(valorNum > 0)) return setErro("Informe o valor pago.");
    setPasso(2);
  }

  function confirmar() {
    setErro(null);
    if (nome.trim().length < 3) return setErro("Digite seu nome completo para assinar.");
    if (!declaro) return setErro("Marque a declaração para assinar.");
    if (modoAssin === "pfx" && !cert) return setErro("Escolha o certificado digital A1 (.pfx) da empresa.");
    if (modoAssin === "pfx" && !senhaCert) return setErro("Digite a senha do certificado.");
    try { localStorage.setItem("tetto:modo-assinatura", modoAssin); } catch {}
    iniciar(async () => {
      const r = await darBaixa({ contratoId: l.contratoId, mes, vencimento, valorPago: valorNum, dataPagamento: dataPag, assinaturaNome: nome, modo: modoAssin, certificado: modoAssin === "pfx" ? cert?.b64 : undefined, senhaCertificado: modoAssin === "pfx" ? senhaCert : undefined });
      if ("erro" in r && r.erro) return setErro(r.erro);
      try {
        if (modoAssin === "pfx") {
          if (lembrar) localStorage.setItem("tetto:certificado", JSON.stringify(cert));
          else localStorage.removeItem("tetto:certificado");
        }
      } catch {}
      if (r.ok) {
        setResultado({ url: r.reciboUrl, numero: r.numero });
        setPasso(3);
      }
    });
  }

  function concluir() {
    fechar();
    router.refresh();
  }

  return createPortal(
    <div className="janela-fundo" role="dialog" aria-modal="true" aria-label="Dar baixa" onClick={() => !pendente && (passo === 3 ? concluir() : fechar())}>
      <div className="janela vidro" onClick={(e) => e.stopPropagation()}>
        <div className="janela-topo">
          <div>
            <span className="rotulo">Dar baixa · passo {passo} de 3</span>
            <h2>{l.inquilino}</h2>
            <span className="sutil">Aluguel de {referencia.toLowerCase()} · {detalheValor(l) ?? brl(l.valor)}</span>
          </div>
          <button type="button" className="fechar" aria-label="Fechar" onClick={() => (passo === 3 ? concluir() : fechar())} disabled={pendente}>×</button>
        </div>

        {passo === 1 && (
          <>
<div className="grade-form">
            <div className="campo">
              <label htmlFor="bx-venc">Vencimento</label>
              <input id="bx-venc" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="bx-data">Data do pagamento</label>
              <input id="bx-data" type="date" value={dataPag} onChange={(e) => setDataPag(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="bx-valor">Valor pago (R$)</label>
              <input
                id="bx-valor"
                inputMode="decimal"
                value={valorTxt}
                onChange={(e) => {
                  setEditouValor(true);
                  setValorTxt(e.target.value.replace(/[^\d,.]/g, ""));
                }}
              />
            </div>
            </div>
            <p className="dica-baixa">
              {calculo.dias > 0 ? (
                <span className="sutil" style={{ fontSize: 14 }}>
                  Pago {calculo.dias} {calculo.dias === 1 ? "dia" : "dias"} após o vencimento. Sugestão pelo contrato: {brl(l.valor)} + multa {brl(calculo.multa)} + juros {brl(calculo.juros)} = <b>{brl(calculo.total)}</b>.
                  {editouValor && (
                    <>
                      {" "}
                      <button type="button" className="link-discreto" onClick={() => setEditouValor(false)}>Usar sugestão</button>
                    </>
                  )}
                </span>
              ) : (
                <span className="sutil" style={{ fontSize: 14 }}>Pago em dia, sem multa nem juros.</span>
              )}
            </p>
            {erro && <div className="aviso erro">{erro}</div>}
            <div className="janela-acoes">
              <button type="button" className="botao secundario pequeno" onClick={fechar}>Cancelar</button>
              <button type="button" className="botao pequeno" onClick={avancar}>Continuar</button>
            </div>
          </>
        )}

        {passo === 2 && (
          <>
            <div className="conferir">
              <div className="linha-dado"><span className="sutil">Vencimento</span><span>{dataBR(vencimento)}</span></div>
              <div className="linha-dado"><span className="sutil">Pagamento</span><span>{dataBR(dataPag)}</span></div>
              <div className="linha-dado"><span className="sutil">Valor pago</span><span><b>{brl(valorNum)}</b></span></div>
            </div>
            <div className="campo" style={{ marginTop: 16 }}>
              <label htmlFor="bx-nome">Assinatura (seu nome completo)</label>
              <input id="bx-nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
            </div>
            {nome.trim() && <div className="assinatura-previa">{nome.trim()}</div>}
            <label className="marcar" style={{ alignItems: "flex-start", marginBottom: 16 }}>
              <input type="checkbox" checked={declaro} onChange={(e) => setDeclaro(e.target.checked)} />
              <span>Declaro que recebi {brl(valorNum || 0)} referente ao aluguel de {referencia.toLowerCase()} e dou quitação deste valor.</span>
            </label>
            <div className="modo-assinatura">
              <button type="button" className={modoAssin === "fora" ? "ativo" : ""} onClick={() => setModoAssin("fora")}>Assinar no Adobe (certificado do Windows)</button>
              <button type="button" className={modoAssin === "pfx" ? "ativo" : ""} onClick={() => setModoAssin("pfx")}>Arquivo .pfx</button>
            </div>
            {modoAssin === "fora" ? (
              <p className="sutil" style={{ fontSize: 13, margin: "0 0 14px" }}>
                O app gera o recibo e, no próximo passo, você baixa, assina no Adobe Acrobat Reader e anexa o PDF assinado. Ele só é liberado para o WhatsApp depois de assinado.
              </p>
            ) : (
            <div className="certificado-caixa">
              <span className="rotulo">Certificado digital A1</span>
              <input ref={seletorCert} type="file" accept=".pfx,.p12,application/x-pkcs12" hidden onChange={escolherCert} />
              <div className="certificado-linha">
                <button type="button" className="botao secundario pequeno" onClick={() => seletorCert.current?.click()}>{cert ? "Trocar" : "Escolher .pfx"}</button>
                <span className="sutil nome-arquivo">{cert ? cert.nome : "nenhum certificado escolhido"}</span>
              </div>
              <div className="campo" style={{ margin: 0 }}><input type="password" placeholder="Senha do certificado" value={senhaCert} onChange={(e) => setSenhaCert(e.target.value)} autoComplete="off" aria-label="Senha do certificado" /></div>
              <label className="marcar" style={{ fontSize: 13 }}>
                <input type="checkbox" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} />
                <span>Lembrar o certificado neste computador (a senha nunca fica guardada)</span>
              </label>
            </div>
            )}
            {erro && <div className="aviso erro">{erro}</div>}
            <div className="janela-acoes">
              <button type="button" className="botao secundario pequeno" onClick={() => setPasso(1)} disabled={pendente}>Voltar</button>
              <button type="button" className="botao pequeno" onClick={confirmar} disabled={pendente}>{pendente ? (modoAssin === "fora" ? "Gerando…" : "Assinando…") : modoAssin === "fora" ? "Gerar recibo para assinar" : "Assinar com certificado"}</button>
            </div>
          </>
        )}

        {passo === 3 && resultado && (
          <>
            {modoAssin === "fora" && !assinadoFora ? (
              <>
                <div className="aviso ok">Baixa registrada. Agora assine o recibo nº <b>{resultado.numero}</b> no Adobe:</div>
                <ol className="passos-adobe">
                  <li>Clique em <b>Baixar recibo</b> abaixo e salve o PDF.</li>
                  <li>Abra o PDF no <b>Adobe Acrobat Reader</b>.</li>
                  <li>Vá em <b>Ferramentas → Certificados → Assinar digitalmente</b>.</li>
                  <li>Arraste um retângulo onde quer a assinatura (ex.: sobre a linha de assinatura).</li>
                  <li>Escolha o certificado da empresa, clique em <b>Continuar → Assinar</b> e salve o arquivo.</li>
                  <li>Volte aqui e clique em <b>Anexar recibo assinado</b>.</li>
                </ol>
                <div className="janela-acoes" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
                  {resultado.url && <a href={resultado.url} download={`recibo-${resultado.numero}.pdf`} target="_blank" rel="noreferrer" className="botao secundario pequeno">Baixar recibo</a>}
                  <AnexarAssinado contratoId={l.contratoId} mes={mes} aoTerminar={(url) => { setAssinadoFora(true); if (url) setResultado({ ...resultado, url }); }} />
                  <button type="button" className="link-discreto" onClick={concluir}>Assinar depois</button>
                </div>
              </>
            ) : (
            <>
            <div className="aviso ok">Baixa registrada. Recibo nº <b>{resultado.numero}</b> assinado com o certificado digital.</div>
            <div className="janela-acoes" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
              {resultado.url && (
                <Ver href={resultado.url} titulo={`Recibo ${resultado.numero} - ${l.inquilino}`} className="botao secundario pequeno">Ver e baixar recibo</Ver>
              )}
              <button type="button" className="botao secundario pequeno" onClick={() => enviarWhats(resultado.numero, valorNum)}>Enviar pelo WhatsApp</button>
              <button type="button" className="botao pequeno" onClick={concluir}>Concluir</button>
            </div>
            </>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Recibo assinado no Adobe: anexa o PDF assinado e libera o envio. */
function AnexarAssinado({ contratoId, mes, aoTerminar, rotulo = "Anexar recibo assinado" }: { contratoId: string; mes: string; aoTerminar: (url?: string) => void; rotulo?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/pdf/i.test(f.type) && !/\.pdf$/i.test(f.name)) return setErro("Envie o recibo assinado em PDF.");
    setErro(null);
    iniciar(async () => {
      try {
        const path = await subir(f, "recibos");
        const r = await anexarReciboAssinado(contratoId, mes, path);
        if ("erro" in r && r.erro) return setErro(r.erro);
        aoTerminar(r.ok ? r.reciboUrl : undefined);
      } catch (err) {
        setErro(err instanceof Error ? err.message : "Erro ao enviar.");
      }
    });
  }
  return (
    <>
      <input ref={input} type="file" accept="application/pdf" hidden onChange={escolher} />
      <button type="button" className="botao pequeno" onClick={() => input.current?.click()} disabled={pendente}>{pendente ? "Enviando…" : rotulo}</button>
      {erro && <span className="texto-atraso" style={{ fontSize: 13 }}>{erro}</span>}
    </>
  );
}
