"use client";

import { useRef, useState, useTransition } from "react";
import Janela from "@/components/Janela";
import Ver from "@/components/Ver";
import { subir } from "@/components/EnviarArquivo";
import {
  baixarParcelaVenda, comissaoCorretor, desfazerParcelaVenda, editarParcelaVenda, excluirIrpj, excluirParcelaVenda, excluirVenda,
  impostoParcelaVenda, pagarIrpj, salvarIrpj, salvarVenda, type Comissionado,
} from "@/app/actions/vendas";
import { brl, dataBR, nomeCurto } from "@/lib/formatar";
import { impostoDa, parteDe } from "@/lib/vendas";

const paraNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
const paraTexto = (v?: number | null) => (v != null && v !== 0 ? v.toFixed(2).replace(".", ",") : "");
const pctTexto = (v?: number | null) => (v != null ? String(v).replace(".", ",") : "");
const sem = (v: number) => brl(v).replace(/R\$\s?/, "");
const soNum = (t: string) => t.replace(/[^\d,.]/g, "");
type Res = { ok: true } | { erro: string };

export type Venda = {
  id: string; descricao: string; comprador: string | null; totalParcelas: number | null; comissaoPct: number | null;
  comissionado: string | null; aliquotaPct: number | null; obs: string | null; valorTotal: number | null; comissionados: Comissionado[];
};
export type ParcelaVenda = {
  id: string;
  numero: number;
  vencimento: string;
  valor: number;
  recebidaEm: string | null;
  valorPago: number | null;
  comprovanteUrl: string | null;
  comissaoValor: number | null;
  comissaoPaga: Record<string, string>;
  impostoValor: number | null;
  impostoPagoEm: string | null;
};
export type Irpj = { id: string; referencia: string; valor: number; vencimento: string | null; pagoEm: string | null };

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
  const [valorTotal, setValorTotal] = useState(paraTexto(inicial?.valorTotal));
  const [totalParcelas, setTotalParcelas] = useState(inicial?.totalParcelas ? String(inicial.totalParcelas) : "");
  const [comissaoPct, setComissaoPct] = useState(pctTexto(inicial?.comissaoPct));
  const [corretores, setCorretores] = useState<{ nome: string; pct: string }[]>(
    inicial?.comissionados?.length ? inicial.comissionados.map((c) => ({ nome: c.nome, pct: pctTexto(c.pct) })) : [{ nome: inicial?.comissionado ?? "", pct: "100" }],
  );
  const [aliquota, setAliquota] = useState(inicial ? pctTexto(inicial.aliquotaPct) : "3,65");
  const [obs, setObs] = useState(inicial?.obs ?? "");
  const [primeiroNumero, setPrimeiroNumero] = useState("1");
  const [quantidade, setQuantidade] = useState("");
  const [valor, setValor] = useState("");
  const [primeiroVenc, setPrimeiroVenc] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const num = (t: string) => (t.trim() ? Number(t.replace(",", ".")) : null);
  const mudar = (i: number, campo: "nome" | "pct", v: string) => setCorretores((cs) => cs.map((c, k) => (k === i ? { ...c, [campo]: v } : c)));

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarVenda({
        id: inicial?.id,
        descricao,
        comprador,
        valorTotal: valorTotal ? paraNumero(valorTotal) : null,
        totalParcelas: num(totalParcelas),
        comissaoPct: num(comissaoPct),
        comissionados: corretores.filter((c) => c.nome.trim()).map((c) => ({ nome: c.nome, pct: num(c.pct) ?? 0 })),
        comissionado: corretores[0]?.nome ?? null,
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
            <label htmlFor="vd-desc">Endereço do terreno (vira o nome da venda)</label>
            <input id="vd-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Rua das Palmeiras, 300 - lote 5" required autoFocus={!!inicial} />
          </div>
          <div className="campo">
            <label htmlFor="vd-comp">Comprador</label>
            <input id="vd-comp" value={comprador} onChange={(e) => setComprador(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="vd-vt">Valor da venda (R$)</label>
            <input id="vd-vt" inputMode="decimal" value={valorTotal} onChange={(e) => setValorTotal(soNum(e.target.value))} placeholder="ex.: 1.300.000,00" />
          </div>
          {!inicial && (
            <>
              <div className="campo">
                <label htmlFor="vd-q">Quantas parcelas faltam</label>
                <input id="vd-q" type="number" min={1} max={360} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} required />
              </div>
              <div className="campo">
                <label htmlFor="vd-v">Valor da parcela (R$)</label>
                <input id="vd-v" inputMode="decimal" value={valor} onChange={(e) => setValor(soNum(e.target.value))} required />
              </div>
              <div className="campo">
                <label htmlFor="vd-pv">Próxima parcela vence</label>
                <input id="vd-pv" type="date" value={primeiroVenc} onChange={(e) => setPrimeiroVenc(e.target.value)} required />
              </div>
              <div className="campo">
                <label htmlFor="vd-pn">Nº da próxima parcela</label>
                <input id="vd-pn" type="number" min={1} value={primeiroNumero} onChange={(e) => setPrimeiroNumero(e.target.value)} />
              </div>
            </>
          )}
          <div className="campo">
            <label htmlFor="vd-tot">Total de parcelas</label>
            <input id="vd-tot" type="number" min={1} value={totalParcelas} onChange={(e) => setTotalParcelas(e.target.value)} placeholder="ex.: 12" />
          </div>
          <div className="campo">
            <label htmlFor="vd-ali">PIS/COFINS da venda (%)</label>
            <input id="vd-ali" inputMode="decimal" value={aliquota} onChange={(e) => setAliquota(soNum(e.target.value))} placeholder="3,65" />
          </div>
          <div className="campo">
            <label htmlFor="vd-cp">Comissão (% de cada parcela)</label>
            <input id="vd-cp" inputMode="decimal" value={comissaoPct} onChange={(e) => setComissaoPct(soNum(e.target.value))} placeholder="ex.: 6" />
          </div>
          <div className="campo">
            <label htmlFor="vd-obs">Observação</label>
            <input id="vd-obs" value={obs} onChange={(e) => setObs(e.target.value)} />
          </div>
          <div className="campo g2">
            <label>Divisão da comissão</label>
            <div className="venda-corretores">
              {corretores.map((c, i) => (
                <div key={i} className="venda-corretor">
                  <input aria-label="Nome" value={c.nome} onChange={(e) => mudar(i, "nome", e.target.value)} placeholder="Nome do corretor" />
                  <input aria-label="%" inputMode="decimal" value={c.pct} onChange={(e) => mudar(i, "pct", soNum(e.target.value))} placeholder="%" />
                  <span className="sutil">%</span>
                  {corretores.length > 1 && <button type="button" className="link sutil" onClick={() => setCorretores((cs) => cs.filter((_, k) => k !== i))}>tirar</button>}
                </div>
              ))}
              {corretores.length < 6 && <button type="button" className="link" onClick={() => setCorretores((cs) => [...cs, { nome: "", pct: "" }])}>+ corretor</button>}
            </div>
            <span className="sutil dica">A soma precisa dar 100%. Ex.: 50, 25 e 25.</span>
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
type Marcar = { titulo: string; sub?: string; valor?: number | null; rotuloValor?: string; salvar: (valor: number | null, data: string) => Promise<Res> };

export function TabelaParcelasVenda({ parcelas, total, hoje, corretores, aliquota }: { parcelas: ParcelaVenda[]; total: number | null; hoje: string; corretores: Comissionado[]; aliquota: number | null }) {
  const [baixando, setBaixando] = useState<ParcelaVenda | null>(null);
  const [editando, setEditando] = useState<ParcelaVenda | null>(null);
  const [marcando, setMarcando] = useState<Marcar | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const rot = (n: number) => (total ? `${n} de ${total}` : `${n}ª`);
  const curto = (n: number) => (total ? `${n}/${total}` : `${n}ª`);
  const agir = (msg: string, f: () => Promise<Res>) => {
    if (!window.confirm(msg)) return;
    setErro(null);
    iniciar(async () => {
      const r = await f();
      if ("erro" in r) setErro(r.erro);
    });
  };
  const soma = (f: (p: ParcelaVenda) => number) => parcelas.reduce((t, p) => t + f(p), 0);
  const cs = corretores.length ? corretores : [{ nome: "Comissão", pct: 100 }];

  return (
    <>
      {erro && <div className="aviso erro">{erro}</div>}
      <table className="tabela planilha venda-tabela">
        <thead>
          <tr>
            <th style={{ width: 46 }}>Parc.</th>
            <th style={{ width: 70 }}>Vence</th>
            <th className="num" style={{ width: 92 }}>Valor</th>
            <th style={{ width: 84 }}>Recebida</th>
            <th className="num" style={{ width: 78 }}>Comissão</th>
            {cs.map((c, i) => <th key={i} title={`${c.nome} · ${pctTexto(c.pct)}% da comissão`}><span className="corta">{nomeCurto(c.nome, 14)}</span></th>)}
            <th>PIS/COFINS</th>
          </tr>
        </thead>
        <tbody>
          {parcelas.map((p) => {
            const atrasada = !p.recebidaEm && p.vencimento < hoje;
            const imp = impostoDa(p, aliquota);
            return (
              <tr key={p.id}>
                <td data-l="Parcela"><button type="button" className="link-forte venda-num" title="Editar parcela" onClick={() => setEditando(p)}>{curto(p.numero)}</button></td>
                <td data-l="Vence" className={atrasada ? "texto-atraso" : ""}>{dataBR(p.vencimento).slice(0, 6) + dataBR(p.vencimento).slice(8)}</td>
                <td data-l="Valor" className="num">{sem(p.valorPago ?? p.valor)}</td>
                <td data-l="Recebida">
                  {p.recebidaEm ? (
                    <span className="venda-acoes">
                      <button type="button" className="chip-pg pago desfaz" disabled={pendente} title={`Recebida em ${dataBR(p.recebidaEm)} · clique para desfazer`} onClick={() => agir(`Desfazer o recebimento da parcela ${rot(p.numero)}?`, () => desfazerParcelaVenda(p.id))}>
                        <span className="ver">✓ {dataBR(p.recebidaEm).slice(0, 5)}</span><span className="hover">desfazer</span>
                      </button>
                      {p.comprovanteUrl && <Ver href={p.comprovanteUrl} titulo={`Comprovante · parcela ${rot(p.numero)}`} className="link">ver</Ver>}
                    </span>
                  ) : (
                    <button type="button" className="botao pequeno" disabled={pendente} onClick={() => setBaixando(p)}>Dar baixa</button>
                  )}
                </td>
                <td data-l="Comissão" className="num">{p.comissaoValor != null ? sem(p.comissaoValor) : "—"}</td>
                {cs.map((c, i) => {
                  const pago = p.comissaoPaga[String(i)];
                  const v = parteDe(p, c);
                  return (
                    <td key={i} data-l={nomeCurto(c.nome, 14)}>
                      <Chip
                        pago={pago}
                        valor={v}
                        devido={!!p.recebidaEm}
                        disabled={pendente || p.comissaoValor == null}
                        onPago={() => agir(`Desfazer o pagamento da comissão de ${c.nome}?`, () => comissaoCorretor(p.id, i, null))}
                        onPagar={() => setMarcando({ titulo: `Comissão de ${c.nome}`, sub: `Parcela ${rot(p.numero)} · ${brl(v)}`, salvar: (_, d) => comissaoCorretor(p.id, i, d) })}
                      />
                    </td>
                  );
                })}
                <td data-l="PIS/COFINS">
                  <Chip
                    pago={p.impostoPagoEm}
                    valor={imp}
                    devido={!!p.recebidaEm}
                    disabled={pendente}
                    onPago={() => agir("Desfazer o pagamento do PIS/COFINS desta parcela?", () => impostoParcelaVenda(p.id, null, null))}
                    onPagar={() => setMarcando({ titulo: "PIS/COFINS da parcela", sub: `Parcela ${rot(p.numero)}${p.recebidaEm ? ` · recebida ${dataBR(p.recebidaEm)}` : ""}`, valor: imp, rotuloValor: "Valor da guia (R$)", salvar: (v, d) => impostoParcelaVenda(p.id, v, d) })}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}><b>Total</b></td>
            <td data-l="Valor" className="num"><b>{brl(soma((p) => p.valorPago ?? p.valor)).replace(/R\$\s?/, "")}</b></td>
            <td className="venda-vz" />
            <td data-l="Comissão" className="num"><b>{sem(soma((p) => p.comissaoValor ?? 0))}</b></td>
            {cs.map((c, i) => <td key={i} data-l={nomeCurto(c.nome, 14)} className="venda-tot"><b>{sem(soma((p) => parteDe(p, c)))}</b></td>)}
            <td data-l="PIS/COFINS" className="venda-tot"><b>{sem(soma((p) => impostoDa(p, aliquota) ?? 0))}</b></td>
          </tr>
        </tfoot>
      </table>
      {baixando && <BaixaVenda p={baixando} titulo={`Parcela ${rot(baixando.numero)}`} hoje={hoje} fechar={() => setBaixando(null)} />}
      {editando && <EditarParcela p={editando} titulo={`Parcela ${rot(editando.numero)}`} fechar={() => setEditando(null)} />}
      {marcando && <MarcarPago m={marcando} hoje={hoje} fechar={() => setMarcando(null)} />}
    </>
  );
}

function Chip({ pago, valor, devido, disabled, onPago, onPagar }: { pago: string | null | undefined; valor: number | null; devido: boolean; disabled?: boolean; onPago: () => void; onPagar: () => void }) {
  if (valor == null) return <span className="sutil">—</span>;
  const v = brl(valor).replace(/R\$\s?/, "");
  if (pago) return <button type="button" className="chip-pg pago" disabled={disabled} title={`${brl(valor)} · pago em ${dataBR(pago)} · clique para desfazer`} onClick={onPago}>✓ {v}</button>;
  return <button type="button" className={`chip-pg ${devido ? "devido" : "futuro"}`} disabled={disabled} title={`${brl(valor)} · ${devido ? "a pagar" : "parcela ainda não recebida"} · clique para marcar como pago`} onClick={onPagar}>{v}</button>;
}

function MarcarPago({ m, hoje, fechar }: { m: Marcar; hoje: string; fechar: () => void }) {
  const [valor, setValor] = useState(paraTexto(m.valor));
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  function confirmar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await m.salvar(m.rotuloValor && valor ? paraNumero(valor) : null, data);
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  }
  return (
    <Janela titulo={m.titulo} rotulo="Marcar como pago" sub={m.sub} fechar={fechar} travada={pendente}>
      <form onSubmit={confirmar}>
        <div className="duas-colunas">
          {m.rotuloValor && <div className="campo"><label htmlFor="mp-v">{m.rotuloValor}</label><input id="mp-v" inputMode="decimal" value={valor} onChange={(e) => setValor(soNum(e.target.value))} /></div>}
          <div className="campo"><label htmlFor="mp-d">Data do pagamento</label><input id="mp-d" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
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

function EditarParcela({ p, titulo, fechar }: { p: ParcelaVenda; titulo: string; fechar: () => void }) {
  const [valor, setValor] = useState(paraTexto(p.valor));
  const [venc, setVenc] = useState(p.vencimento);
  const [comissao, setComissao] = useState(paraTexto(p.comissaoValor));
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const rodar = (f: () => Promise<Res>) =>
    iniciar(async () => {
      const r = await f();
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  return (
    <Janela titulo={titulo} rotulo="Editar parcela" fechar={fechar} travada={pendente}>
      <form onSubmit={(e) => { e.preventDefault(); rodar(() => editarParcelaVenda(p.id, venc, paraNumero(valor), comissao ? paraNumero(comissao) : null)); }}>
        <div className="duas-colunas">
          <div className="campo"><label htmlFor="ev-v">Valor (R$)</label><input id="ev-v" inputMode="decimal" value={valor} onChange={(e) => setValor(soNum(e.target.value))} /></div>
          <div className="campo"><label htmlFor="ev-d">Vencimento</label><input id="ev-d" type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></div>
        </div>
        <div className="campo"><label htmlFor="ev-c">Comissão total da parcela (R$)</label><input id="ev-c" inputMode="decimal" value={comissao} onChange={(e) => setComissao(soNum(e.target.value))} /></div>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          {p.recebidaEm ? (
            <button type="button" className="link sutil" disabled={pendente} onClick={() => window.confirm("Desfazer o recebimento desta parcela?") && rodar(() => desfazerParcelaVenda(p.id))}>Desfazer recebimento</button>
          ) : (
            <button type="button" className="link sutil" disabled={pendente} onClick={() => window.confirm("Apagar esta parcela?") && rodar(() => excluirParcelaVenda(p.id))}>Apagar parcela</button>
          )}
          <span style={{ flex: 1 }} />
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </Janela>
  );
}

/* ---------- IRPJ/CSLL trimestral ---------- */
export function ListaIrpj({ vendaId, itens, hoje }: { vendaId: string; itens: Irpj[]; hoje: string }) {
  const [form, setForm] = useState<Irpj | "novo" | null>(null);
  const [marcando, setMarcando] = useState<Marcar | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const agir = (msg: string, f: () => Promise<Res>) => {
    if (!window.confirm(msg)) return;
    iniciar(async () => {
      const r = await f();
      if ("erro" in r) setErro(r.erro);
    });
  };
  return (
    <>
      <div className="ficha-cab"><span className="rotulo">IRPJ/CSLL (trimestral)</span><button type="button" className="botao secundario pequeno" style={{ whiteSpace: "nowrap" }} onClick={() => setForm("novo")}>+ Lançar</button></div>
      {erro && <div className="aviso erro">{erro}</div>}
      {itens.length === 0 ? (
        <p className="sutil ficha-vazio">Nenhum lançamento.</p>
      ) : (
        <ul className="ficha-lista">
          {itens.map((x) => (
            <li key={x.id}>
              <span className="ficha-item">
                <button type="button" className="link-forte corta venda-num" style={{ textAlign: "left" }} title="Editar" onClick={() => setForm(x)}>{x.referencia}</button>
                <span className="sutil">{x.vencimento ? `vence ${dataBR(x.vencimento)}` : "sem vencimento"}</span>
              </span>
              <Chip
                pago={x.pagoEm}
                valor={x.valor}
                devido
                disabled={pendente}
                onPago={() => agir("Desfazer o pagamento?", () => pagarIrpj(x.id, null))}
                onPagar={() => setMarcando({ titulo: `IRPJ/CSLL · ${x.referencia}`, sub: brl(x.valor), salvar: (_, d) => pagarIrpj(x.id, d) })}
              />
            </li>
          ))}
        </ul>
      )}
      {form && <FormIrpj vendaId={vendaId} inicial={form === "novo" ? undefined : form} fechar={() => setForm(null)} />}
      {marcando && <MarcarPago m={marcando} hoje={hoje} fechar={() => setMarcando(null)} />}
    </>
  );
}

function FormIrpj({ vendaId, inicial, fechar }: { vendaId: string; inicial?: Irpj; fechar: () => void }) {
  const [referencia, setReferencia] = useState(inicial?.referencia ?? "");
  const [valor, setValor] = useState(paraTexto(inicial?.valor));
  const [venc, setVenc] = useState(inicial?.vencimento ?? "");
  const [pago, setPago] = useState(inicial?.pagoEm ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const rodar = (f: () => Promise<Res>) =>
    iniciar(async () => {
      const r = await f();
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  return (
    <Janela titulo={inicial ? "Editar IRPJ/CSLL" : "Lançar IRPJ/CSLL"} rotulo="Venda de terreno" fechar={fechar} travada={pendente}>
      <form onSubmit={(e) => { e.preventDefault(); rodar(() => salvarIrpj({ id: inicial?.id, vendaId, referencia, valor: paraNumero(valor), vencimento: venc || null, pagoEm: pago || null })); }}>
        <div className="duas-colunas">
          <div className="campo"><label htmlFor="ir-r">Referência</label><input id="ir-r" value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="ex.: 4º trimestre/2026" required /></div>
          <div className="campo"><label htmlFor="ir-v">Valor (R$)</label><input id="ir-v" inputMode="decimal" value={valor} onChange={(e) => setValor(soNum(e.target.value))} required /></div>
          <div className="campo"><label htmlFor="ir-d">Vencimento</label><input id="ir-d" type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></div>
          <div className="campo"><label htmlFor="ir-p">Pago em (se já pagou)</label><input id="ir-p" type="date" value={pago} onChange={(e) => setPago(e.target.value)} /></div>
        </div>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          {inicial && <button type="button" className="link sutil" disabled={pendente} onClick={() => window.confirm("Apagar este lançamento?") && rodar(() => excluirIrpj(inicial.id))}>Apagar</button>}
          <span style={{ flex: 1 }} />
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </Janela>
  );
}
