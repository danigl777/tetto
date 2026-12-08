"use client";

import { useRef, useState, useTransition } from "react";
import Janela from "@/components/Janela";
import Ver from "@/components/Ver";
import { subir } from "@/components/EnviarArquivo";
import { baixarParcelaVenda, comissaoParcela, desfazerParcelaVenda, editarParcelaVenda, excluirParcelaVenda, excluirVenda, salvarVenda } from "@/app/actions/vendas";
import { brl, dataBR } from "@/lib/formatar";

const paraNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
const paraTexto = (v?: number | null) => (v != null && v !== 0 ? v.toFixed(2).replace(".", ",") : "");
const pctTexto = (v?: number | null) => (v != null ? String(v).replace(".", ",") : "");

export type Venda = { id: string; descricao: string; comprador: string | null; totalParcelas: number | null; comissaoPct: number | null; comissionado: string | null; aliquotaPct: number | null; obs: string | null };
export type ParcelaVenda = {
  id: string;
  numero: number;
  vencimento: string;
  valor: number;
  recebidaEm: string | null;
  valorPago: number | null;
  comprovanteUrl: string | null;
  comissaoValor: number | null;
  comissaoPagaEm: string | null;
};

/* ---------- cadastro / edição ---------- */
export function BotaoVenda({ inicial, hoje, rotulo, classe = "botao pequeno" }: { inicial?: Venda; hoje: string; rotulo: string; classe?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className={classe} onClick={() => setAberto(true)}>{rotulo}</button>
      {aberto && <FormVenda inicial={inicial} hoje={hoje} fechar={() => setAberto(false)} />}
    </>
  );
}

function FormVenda({ inicial, hoje, fechar }: { inicial?: Venda; hoje: string; fechar: () => void }) {
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [comprador, setComprador] = useState(inicial?.comprador ?? "");
  const [totalParcelas, setTotalParcelas] = useState(inicial?.totalParcelas ? String(inicial.totalParcelas) : "");
  const [comissaoPct, setComissaoPct] = useState(pctTexto(inicial?.comissaoPct));
  const [comissionado, setComissionado] = useState(inicial?.comissionado ?? "");
  const [aliquota, setAliquota] = useState(pctTexto(inicial?.aliquotaPct));
  const [obs, setObs] = useState(inicial?.obs ?? "");
  const [primeiroNumero, setPrimeiroNumero] = useState("1");
  const [quantidade, setQuantidade] = useState("");
  const [valor, setValor] = useState("");
  const [primeiroVenc, setPrimeiroVenc] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const num = (t: string) => (t.trim() ? Number(t.replace(",", ".")) : null);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarVenda({
        id: inicial?.id,
        descricao,
        comprador,
        totalParcelas: num(totalParcelas),
        comissaoPct: num(comissaoPct),
        comissionado,
        aliquotaPct: num(aliquota),
        obs,
        restantes: inicial || !quantidade ? null : { primeiroNumero: Number(primeiroNumero) || 1, quantidade: Number(quantidade), valor: paraNumero(valor), primeiroVencimento: primeiroVenc },
      });
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  }

  return (
    <Janela titulo={inicial ? "Editar venda" : "Nova venda"} rotulo="Venda de terreno" fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="grade-form">
          <div className="campo g2">
            <label htmlFor="vd-desc">Descrição</label>
            <input id="vd-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Terreno Rua X, lote 5" required />
          </div>
          <div className="campo">
            <label htmlFor="vd-comp">Comprador</label>
            <input id="vd-comp" value={comprador} onChange={(e) => setComprador(e.target.value)} />
          </div>
          {!inicial && (
            <>
              <div className="campo">
                <label htmlFor="vd-q">Quantas parcelas faltam</label>
                <input id="vd-q" type="number" min={1} max={360} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} required />
              </div>
              <div className="campo">
                <label htmlFor="vd-v">Valor da parcela (R$)</label>
                <input id="vd-v" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} required />
              </div>
              <div className="campo">
                <label htmlFor="vd-pv">Próxima parcela vence</label>
                <input id="vd-pv" type="date" value={primeiroVenc} onChange={(e) => setPrimeiroVenc(e.target.value)} required />
              </div>
              <div className="campo">
                <label htmlFor="vd-pn">Nº da próxima parcela</label>
                <input id="vd-pn" type="number" min={1} value={primeiroNumero} onChange={(e) => setPrimeiroNumero(e.target.value)} />
                <span className="sutil dica">Ex.: 13, se já recebeu 12</span>
              </div>
            </>
          )}
          <div className="campo">
            <label htmlFor="vd-tot">Total de parcelas do contrato</label>
            <input id="vd-tot" type="number" min={1} value={totalParcelas} onChange={(e) => setTotalParcelas(e.target.value)} placeholder="ex.: 40" />
          </div>
          <div className="campo">
            <label htmlFor="vd-ali">Imposto sobre a venda (%)</label>
            <input id="vd-ali" inputMode="decimal" value={aliquota} onChange={(e) => setAliquota(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="ex.: 5,93" />
            <span className="sutil dica">Calculado à parte, em Impostos</span>
          </div>
          <div className="campo">
            <label htmlFor="vd-cp">Comissão (% da parcela)</label>
            <input id="vd-cp" inputMode="decimal" value={comissaoPct} onChange={(e) => setComissaoPct(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="ex.: 6" />
          </div>
          <div className="campo">
            <label htmlFor="vd-cq">Comissão para</label>
            <input id="vd-cq" value={comissionado} onChange={(e) => setComissionado(e.target.value)} placeholder="corretor / imobiliária" />
          </div>
          <div className="campo">
            <label htmlFor="vd-obs">Observação</label>
            <input id="vd-obs" value={obs} onChange={(e) => setObs(e.target.value)} />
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

export function ApagarVenda({ id }: { id: string }) {
  const [pendente, iniciar] = useTransition();
  return (
    <button
      type="button"
      className="link-discreto"
      disabled={pendente}
      onClick={() => {
        if (!window.confirm("Apagar esta venda e todas as parcelas?")) return;
        iniciar(async () => {
          await excluirVenda(id);
        });
      }}
    >
      Apagar venda
    </button>
  );
}

/* ---------- parcelas ---------- */
export function TabelaParcelasVenda({ parcelas, total, hoje, comissionado }: { parcelas: ParcelaVenda[]; total: number | null; hoje: string; comissionado: string | null }) {
  const [baixando, setBaixando] = useState<ParcelaVenda | null>(null);
  const [comissao, setComissao] = useState<ParcelaVenda | null>(null);
  const [editando, setEditando] = useState<ParcelaVenda | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const rot = (n: number) => (total ? `${n} de ${total}` : `${n}ª`);
  const agir = (msg: string, f: () => Promise<{ ok: true } | { erro: string }>) => {
    if (!window.confirm(msg)) return;
    setErro(null);
    iniciar(async () => {
      const r = await f();
      if ("erro" in r) setErro(r.erro);
    });
  };
  return (
    <>
      {erro && <div className="aviso erro">{erro}</div>}
      <table className="tabela planilha venda-tabela">
        <colgroup><col style={{ width: 80 }} /><col style={{ width: 110 }} /><col style={{ width: 120 }} /><col /><col style={{ width: 120 }} /><col /></colgroup>
        <thead>
          <tr><th>Parcela</th><th>Vencimento</th><th className="num">Valor</th><th>Recebimento</th><th className="num">Comissão</th><th>Comissão paga</th></tr>
        </thead>
        <tbody>
          {parcelas.map((p) => {
            const atrasada = !p.recebidaEm && p.vencimento < hoje;
            return (
              <tr key={p.id}>
                <td><b>{rot(p.numero)}</b></td>
                <td>{dataBR(p.vencimento)}</td>
                <td className="num">{brl(p.recebidaEm ? p.valorPago ?? p.valor : p.valor)}</td>
                <td>
                  <span className="venda-acoes">
                    {p.recebidaEm ? (
                      <>
                        <span className="selo ok">Recebida {dataBR(p.recebidaEm).slice(0, 5)}</span>
                        {p.comprovanteUrl && <Ver href={p.comprovanteUrl} titulo={`Comprovante · parcela ${rot(p.numero)}`} className="link">comprovante</Ver>}
                        <button type="button" className="link sutil" disabled={pendente} onClick={() => agir("Desfazer o recebimento?", () => desfazerParcelaVenda(p.id))}>desfazer</button>
                      </>
                    ) : (
                      <>
                        <span className={`selo ${atrasada ? "atraso" : "aberto"}`}>{atrasada ? "Atrasada" : "A receber"}</span>
                        <button type="button" className="botao pequeno" disabled={pendente} onClick={() => setBaixando(p)}>Dar baixa</button>
                        <button type="button" className="link sutil" disabled={pendente} onClick={() => setEditando(p)}>editar</button>
                        <button type="button" className="link sutil" disabled={pendente} onClick={() => agir(`Apagar a parcela ${rot(p.numero)}?`, () => excluirParcelaVenda(p.id))}>apagar</button>
                      </>
                    )}
                  </span>
                </td>
                <td className="num">{p.comissaoValor != null ? brl(p.comissaoValor) : "—"}</td>
                <td>
                  <span className="venda-acoes">
                    {p.comissaoPagaEm ? (
                      <>
                        <span className="selo ok">Paga {dataBR(p.comissaoPagaEm).slice(0, 5)}</span>
                        <button type="button" className="link sutil" disabled={pendente} onClick={() => agir("Desfazer o pagamento da comissão?", () => comissaoParcela(p.id, null, null))}>desfazer</button>
                      </>
                    ) : p.comissaoValor ? (
                      <button type="button" className="botao secundario pequeno" disabled={pendente} onClick={() => setComissao(p)}>Pagar comissão</button>
                    ) : (
                      <span className="sutil">—</span>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {baixando && <BaixaVenda p={baixando} titulo={`Parcela ${rot(baixando.numero)}`} hoje={hoje} fechar={() => setBaixando(null)} />}
      {comissao && <PagarComissao p={comissao} titulo={`Comissão da parcela ${rot(comissao.numero)}`} para={comissionado} hoje={hoje} fechar={() => setComissao(null)} />}
      {editando && <EditarParcela p={editando} titulo={`Parcela ${rot(editando.numero)}`} fechar={() => setEditando(null)} />}
    </>
  );
}

function BaixaVenda({ p, titulo, hoje, fechar }: { p: ParcelaVenda; titulo: string; hoje: string; fechar: () => void }) {
  const [valor, setValor] = useState(paraTexto(p.valor));
  const [data, setData] = useState(hoje);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  function confirmar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      try {
        const path = arquivo ? await subir(arquivo, "vendas") : null;
        const r = await baixarParcelaVenda(p.id, paraNumero(valor), data, path);
        if ("erro" in r) return setErro(r.erro);
        fechar();
      } catch (err) {
        setErro(err instanceof Error ? err.message : "Erro ao enviar.");
      }
    });
  }
  return (
    <Janela titulo={titulo} rotulo="Dar baixa · venda de terreno" sub={`Vence ${dataBR(p.vencimento)} · ${brl(p.valor)}`} fechar={fechar} travada={pendente}>
      <form onSubmit={confirmar}>
        <div className="duas-colunas">
          <div className="campo"><label htmlFor="bv-v">Valor recebido (R$)</label><input id="bv-v" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} /></div>
          <div className="campo"><label htmlFor="bv-d">Data do recebimento</label><input id="bv-d" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
        </div>
        <div className="campo">
          <label>Comprovante (opcional)</label>
          <input ref={input} type="file" accept="application/pdf,image/*" hidden onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
          <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
            <button type="button" className="botao secundario pequeno" onClick={() => input.current?.click()}>{arquivo ? "Trocar arquivo" : "Anexar comprovante"}</button>
            {arquivo && <span className="sutil nome-arquivo" style={{ fontSize: 14 }}>{arquivo.name}</span>}
          </div>
        </div>
        <p className="sutil" style={{ fontSize: 13, margin: "4px 0 0" }}>Conta no mês do recebimento, com imposto calculado à parte da locação.</p>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Confirmar"}</button>
        </div>
      </form>
    </Janela>
  );
}

function PagarComissao({ p, titulo, para, hoje, fechar }: { p: ParcelaVenda; titulo: string; para: string | null; hoje: string; fechar: () => void }) {
  const [valor, setValor] = useState(paraTexto(p.comissaoValor));
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  function confirmar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await comissaoParcela(p.id, paraNumero(valor), data);
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  }
  return (
    <Janela titulo={titulo} rotulo="Pagar comissão" sub={para ? `Para ${para}` : undefined} fechar={fechar} travada={pendente}>
      <form onSubmit={confirmar}>
        <div className="duas-colunas">
          <div className="campo"><label htmlFor="pc-v">Valor da comissão (R$)</label><input id="pc-v" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} /></div>
          <div className="campo"><label htmlFor="pc-d">Data do pagamento</label><input id="pc-d" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
        </div>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Confirmar"}</button>
        </div>
      </form>
    </Janela>
  );
}

function EditarParcela({ p, titulo, fechar }: { p: ParcelaVenda; titulo: string; fechar: () => void }) {
  const [valor, setValor] = useState(paraTexto(p.valor));
  const [venc, setVenc] = useState(p.vencimento);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  function salvar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await editarParcelaVenda(p.id, venc, paraNumero(valor));
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  }
  return (
    <Janela titulo={titulo} rotulo="Editar parcela" fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="duas-colunas">
          <div className="campo"><label htmlFor="ev-v">Valor (R$)</label><input id="ev-v" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} /></div>
          <div className="campo"><label htmlFor="ev-d">Vencimento</label><input id="ev-d" type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></div>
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
