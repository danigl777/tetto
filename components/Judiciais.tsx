"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Janela from "@/components/Janela";
import Ver from "@/components/Ver";
import { subir } from "@/components/EnviarArquivo";
import { anexarArquivoProcesso, baixarParcela, desfazerParcela, editarParcela, excluirProcesso, removerArquivoProcesso, salvarProcesso } from "@/app/actions/judiciais";
import { brl, dataBR, rotuloParcela } from "@/lib/formatar";

const paraNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
const paraTexto = (v?: number | null) => (v ? v.toFixed(2).replace(".", ",") : "");
type Op = { id: string; nome: string };
export type Proc = { id: string; inquilinoId: string; numero: string; obs: string | null; valorTotal: number | null; numParcelas: number | null; primeiroVencimento: string | null; temBaixa: boolean; entradaValor?: number | null; entradaData?: string | null };
export type Parcela = { id: string; numero: number; total: number; vencimento: string; valor: number; recebidaEm: string | null; valorPago: number | null; comprovanteUrl: string | null };

/* ---------- cadastro / edição do acordo ---------- */
export function BotaoProcesso({ inquilinos, hoje, inicial, rotulo, classe = "botao pequeno" }: { inquilinos: Op[]; hoje: string; inicial?: Proc; rotulo: string; classe?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className={classe} onClick={() => setAberto(true)}>{rotulo}</button>
      {aberto && <FormProcesso inquilinos={inquilinos} hoje={hoje} inicial={inicial} fechar={() => setAberto(false)} />}
    </>
  );
}

function FormProcesso({ inquilinos, hoje, inicial, fechar }: { inquilinos: Op[]; hoje: string; inicial?: Proc; fechar: () => void }) {
  const router = useRouter();
  const [inquilinoId, setInquilinoId] = useState(inicial?.inquilinoId ?? inquilinos[0]?.id ?? "");
  const [numero, setNumero] = useState(inicial?.numero ?? "");
  const [total, setTotal] = useState(paraTexto(inicial?.valorTotal));
  const [n, setN] = useState(String(inicial?.numParcelas ?? ""));
  const [primeiro, setPrimeiro] = useState(inicial?.primeiroVencimento ?? hoje);
  const [valorParcela, setValorParcela] = useState("");
  const [pagas, setPagas] = useState("0");
  const [entrada, setEntrada] = useState(paraTexto(inicial?.entradaValor));
  const [entradaData, setEntradaData] = useState(inicial?.entradaData ?? hoje);
  const [entradaPaga, setEntradaPaga] = useState(false);
  const [obs, setObs] = useState(inicial?.obs ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const travado = !!inicial?.temBaixa; // com parcela recebida, o acordo não é refeito
  const nNum = Number(n) || 0;
  const entradaNum = entrada ? paraNumero(entrada) : 0;
  const parcelaCalc = valorParcela ? paraNumero(valorParcela) : nNum ? (paraNumero(total) - entradaNum) / nNum : 0;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarProcesso({
        id: inicial?.id,
        inquilinoId,
        numero,
        situacao: "acordo",
        obs,
        acordo: travado ? null : { valorTotal: paraNumero(total), numParcelas: nNum, primeiroVencimento: primeiro, valorParcela: valorParcela ? paraNumero(valorParcela) : null, pagas: Number(pagas) || 0, entradaValor: entradaNum || null, entradaData: entradaNum ? entradaData : null, entradaPaga },
      });
      if ("erro" in r) return setErro(r.erro);
      fechar();
      if (!inicial && r.id) router.push(`/judiciais/${r.id}`);
    });
  }

  return (
    <Janela titulo={inicial ? "Editar acordo" : "Novo acordo judicial"} rotulo="Judiciais" fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="grade-form">
          <div className="campo">
            <label htmlFor="pj-inq">Inquilino</label>
            <select id="pj-inq" value={inquilinoId} onChange={(e) => setInquilinoId(e.target.value)} required>
              {inquilinos.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
            </select>
          </div>
          <div className="campo g2">
            <label htmlFor="pj-num">Nº do processo</label>
            <input id="pj-num" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="0000000-00.0000.0.00.0000" required />
          </div>
          {travado ? (
            <p className="sutil g3" style={{ margin: 0, fontSize: 13 }}>Já há parcelas recebidas, então as parcelas não são refeitas. Para mudar uma parcela, use “editar” na lista.</p>
          ) : (
            <>
              <div className="campo">
                <label htmlFor="pj-total">Valor total do acordo (R$)</label>
                <input id="pj-total" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^\d,.]/g, ""))} required />
              </div>
              <div className="campo">
                <label htmlFor="pj-ent">Entrada (R$, opcional)</label>
                <input id="pj-ent" inputMode="decimal" value={entrada} onChange={(e) => setEntrada(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="sem entrada" />
              </div>
              <div className="campo">
                <label htmlFor="pj-entd">Data da entrada</label>
                <div className="modo-conta">
                  <input id="pj-entd" type="date" value={entradaData} onChange={(e) => setEntradaData(e.target.value)} disabled={!entradaNum} />
                  <label className="marcar" style={{ whiteSpace: "nowrap", fontSize: 13 }}><input type="checkbox" checked={entradaPaga} onChange={(e) => setEntradaPaga(e.target.checked)} disabled={!entradaNum} /> paga</label>
                </div>
              </div>
              <div className="campo">
                <label htmlFor="pj-n">Nº de parcelas (sem a entrada)</label>
                <input id="pj-n" type="number" min={1} max={240} value={n} onChange={(e) => setN(e.target.value)} required />
              </div>
              <div className="campo">
                <label htmlFor="pj-prim">1ª parcela vence</label>
                <input id="pj-prim" type="date" value={primeiro} onChange={(e) => setPrimeiro(e.target.value)} required />
              </div>
              <div className="campo">
                <label htmlFor="pj-vp">Valor de cada parcela (opcional)</label>
                <input id="pj-vp" inputMode="decimal" value={valorParcela} onChange={(e) => setValorParcela(e.target.value.replace(/[^\d,.]/g, ""))} placeholder={parcelaCalc ? paraTexto(parcelaCalc) : "divide igual"} />
                <span className="sutil dica">Vazio: divide o restante (total − entrada) igual.</span>
              </div>
              <div className="campo">
                <label htmlFor="pj-pagas">Quantas já foram pagas?</label>
                <input id="pj-pagas" type="number" min={0} max={nNum || 240} value={pagas} onChange={(e) => setPagas(e.target.value)} />
                <span className="sutil dica">Ficam como recebidas na data do vencimento.</span>
              </div>
            </>
          )}
          <div className={travado ? "campo g3" : "campo g2"}>
            <label htmlFor="pj-obs">Observação (opcional)</label>
            <input id="pj-obs" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: vara, advogado, condições do acordo" />
          </div>
        </div>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </Janela>
  );
}

export function ApagarProcesso({ id }: { id: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return (
    <button
      type="button"
      className="link-discreto"
      disabled={pendente}
      onClick={() => {
        if (!window.confirm("Apagar este processo e todas as parcelas?")) return;
        iniciar(async () => {
          const r = await excluirProcesso(id);
          if (!("erro" in r)) router.push("/judiciais");
        });
      }}
    >
      Apagar processo
    </button>
  );
}

/* ---------- parcelas ---------- */
export function ListaParcelas({ parcelas, hoje }: { parcelas: Parcela[]; hoje: string }) {
  const [baixando, setBaixando] = useState<Parcela | null>(null);
  const [editando, setEditando] = useState<Parcela | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  function desfazer(p: Parcela) {
    if (!window.confirm(`Desfazer a baixa (${rotuloParcela(p.numero, p.total)})?`)) return;
    setErro(null);
    iniciar(async () => {
      const r = await desfazerParcela(p.id);
      if ("erro" in r) setErro(r.erro);
    });
  }
  return (
    <>
      {erro && <div className="aviso erro">{erro}</div>}
      {parcelas.length === 0 ? (
        <p className="sutil ficha-vazio">Nenhuma parcela. Edite o acordo para gerar as parcelas.</p>
      ) : (
        <ul className="ficha-lista parcelas-jud">
          {parcelas.map((p) => {
            const atrasada = !p.recebidaEm && p.vencimento < hoje;
            return (
              <li key={p.id}>
                <span className="parc-num">{rotuloParcela(p.numero, p.total)}</span>
                <span className="ficha-item">
                  <b>{brl(p.recebidaEm ? p.valorPago ?? p.valor : p.valor)}</b>
                  <span className="sutil">vence {dataBR(p.vencimento)}{p.recebidaEm ? ` · recebida ${dataBR(p.recebidaEm)}` : ""}</span>
                </span>
                <span className="ficha-acoes">
                  {p.recebidaEm ? (
                    <>
                      <span className="selo ok">Recebida</span>
                      {p.comprovanteUrl && <Ver href={p.comprovanteUrl} titulo={`Comprovante · ${rotuloParcela(p.numero, p.total)}`} className="link">comprovante</Ver>}
                      <button type="button" className="link sutil" disabled={pendente} onClick={() => desfazer(p)}>desfazer</button>
                    </>
                  ) : (
                    <>
                      <span className={`selo ${atrasada ? "atraso" : "aberto"}`}>{atrasada ? "Atrasada" : "A receber"}</span>
                      <button type="button" className="botao pequeno" disabled={pendente} onClick={() => setBaixando(p)}>Dar baixa</button>
                      <button type="button" className="link sutil" disabled={pendente} onClick={() => setEditando(p)}>editar</button>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {baixando && <BaixaParcela p={baixando} hoje={hoje} fechar={() => setBaixando(null)} />}
      {editando && <EditarParcela p={editando} fechar={() => setEditando(null)} />}
    </>
  );
}

export function BaixaParcela({ p, hoje, fechar, titulo }: { p: Parcela; hoje: string; fechar: () => void; titulo?: string }) {
  const [valor, setValor] = useState(paraTexto(p.valor));
  const [data, setData] = useState(hoje);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  function confirmar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      try {
        const path = arquivo ? await subir(arquivo, "judiciais") : null;
        const r = await baixarParcela(p.id, paraNumero(valor), data, path);
        if ("erro" in r) return setErro(r.erro);
        fechar();
      } catch (err) {
        setErro(err instanceof Error ? err.message : "Erro ao enviar.");
      }
    });
  }
  return (
    <Janela titulo={titulo ?? (p.numero === 0 ? "Entrada do acordo" : `Parcela ${p.numero} de ${p.total}`)} rotulo="Dar baixa no acordo" sub={`Vence ${dataBR(p.vencimento)} · ${brl(p.valor)}`} fechar={fechar} travada={pendente}>
      <form onSubmit={confirmar}>
        <div className="duas-colunas">
          <div className="campo">
            <label htmlFor="bj-valor">Valor recebido (R$)</label>
            <input id="bj-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} />
          </div>
          <div className="campo">
            <label htmlFor="bj-data">Data do recebimento</label>
            <input id="bj-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
        </div>
        <div className="campo">
          <label>Comprovante (opcional)</label>
          <input ref={input} type="file" accept="application/pdf,image/*" hidden onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
          <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
            <button type="button" className="botao secundario pequeno" onClick={() => input.current?.click()}>{arquivo ? "Trocar arquivo" : "Anexar comprovante"}</button>
            {arquivo && <span className="sutil nome-arquivo" style={{ fontSize: 14 }}>{arquivo.name}</span>}
          </div>
        </div>
        <p className="sutil" style={{ fontSize: 13, margin: "4px 0 0" }}>Entra como recebido no mês do recebimento (relatório e PIS/COFINS).</p>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Confirmar"}</button>
        </div>
      </form>
    </Janela>
  );
}

/** Botão "Dar baixa" usado fora da ficha (Financeiro). */
export function BotaoBaixaParcela({ p, hoje, titulo }: { p: Parcela; hoje: string; titulo: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className="botao pequeno" onClick={() => setAberto(true)}>Dar baixa</button>
      {aberto && <BaixaParcela p={p} hoje={hoje} titulo={titulo} fechar={() => setAberto(false)} />}
    </>
  );
}

function EditarParcela({ p, fechar }: { p: Parcela; fechar: () => void }) {
  const [valor, setValor] = useState(paraTexto(p.valor));
  const [venc, setVenc] = useState(p.vencimento);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  function salvar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await editarParcela(p.id, venc, paraNumero(valor));
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  }
  return (
    <Janela titulo={p.numero === 0 ? "Entrada do acordo" : `Parcela ${p.numero} de ${p.total}`} rotulo="Editar parcela" fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="duas-colunas">
          <div className="campo">
            <label htmlFor="ej-valor">Valor (R$)</label>
            <input id="ej-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} />
          </div>
          <div className="campo">
            <label htmlFor="ej-venc">Vencimento</label>
            <input id="ej-venc" type="date" value={venc} onChange={(e) => setVenc(e.target.value)} />
          </div>
        </div>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </Janela>
  );
}

/* ---------- documentos ---------- */
export function AnexosProcesso({ processoId, arquivos }: { processoId: string; arquivos: { id: string; nome: string; url: string | null }[] }) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [pendente, iniciar] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  async function anexar(e: React.ChangeEvent<HTMLInputElement>) {
    const lista = Array.from(e.target.files ?? []);
    e.target.value = "";
    setErro(null);
    setEnviando(true);
    try {
      for (const f of lista) {
        const path = await subir(f, "judiciais");
        const r = await anexarArquivoProcesso(processoId, path, f.name);
        if ("erro" in r) throw new Error(r.erro);
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao enviar.");
    } finally {
      setEnviando(false);
    }
  }
  return (
    <>
      {erro && <div className="aviso erro">{erro}</div>}
      {arquivos.length === 0 ? (
        <p className="sutil ficha-vazio">Nenhum documento. Anexe o acordo homologado, a petição ou a sentença.</p>
      ) : (
        <ul className="ficha-lista">
          {arquivos.map((a) => (
            <li key={a.id}>
              <span className="ficha-item"><Ver href={a.url ?? undefined} titulo={a.nome} className="link corta">{a.nome}</Ver></span>
              <button
                type="button"
                className="link sutil"
                disabled={pendente}
                onClick={() => {
                  if (!window.confirm(`Remover "${a.nome}"?`)) return;
                  iniciar(async () => {
                    await removerArquivoProcesso(a.id);
                  });
                }}
              >
                remover
              </button>
            </li>
          ))}
        </ul>
      )}
      <input ref={input} type="file" accept="application/pdf,image/*" multiple hidden onChange={anexar} />
      <button type="button" className="botao secundario pequeno" style={{ marginTop: 8 }} onClick={() => input.current?.click()} disabled={enviando}>
        {enviando ? "Enviando…" : "+ Documento"}
      </button>
    </>
  );
}
