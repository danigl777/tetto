"use client";

import { useRef, useState, useTransition } from "react";
import Janela from "@/components/Janela";
import Ver from "@/components/Ver";
import { subir } from "@/components/EnviarArquivo";
import { baixarPendencia, desfazerBaixaPendencia, excluirPendencia, salvarPendencia } from "@/app/actions/pendencias";
import { brl, dataBR } from "@/lib/formatar";

export type Pendencia = {
  id: string;
  descricao: string;
  vencimento: string | null;
  valor: number;
  protestado: boolean;
  obs: string | null;
  pagoEm: string | null;
  valorPago: number | null;
  comprovanteUrl: string | null;
};

const paraNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
const paraTexto = (v?: number | null) => (v ? v.toFixed(2).replace(".", ",") : "");

export default function Pendencias({ inquilinoId, lista, hoje }: { inquilinoId: string; lista: Pendencia[]; hoje: string }) {
  const [nova, setNova] = useState(false);
  const [editando, setEditando] = useState<Pendencia | null>(null);
  const [baixando, setBaixando] = useState<Pendencia | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const agir = (msg: string, f: () => Promise<{ ok: true } | { erro: string }>) => {
    if (!window.confirm(msg)) return;
    setErro(null);
    iniciar(async () => {
      const r = await f();
      if ("erro" in r) setErro(r.erro);
    });
  };

  return (
    <div>
      {lista.length === 0 && <p className="sutil" style={{ margin: "0 0 10px" }}>Nenhuma pendência. Use para boletos atrasados de antes do app, protestos ou acordos.</p>}
      <ul className="lista-docs pendencias">
        {lista.map((p) => (
          <li key={p.id}>
            <div className="pend-info">
              <b className="corta" title={p.descricao}>{p.descricao}</b>
              <span className="sutil">
                {brl(p.valor)}{p.vencimento ? ` · venceu ${dataBR(p.vencimento)}` : ""}{p.obs ? ` · ${p.obs}` : ""}
              </span>
            </div>
            <div className="pend-acoes">
              {p.pagoEm ? (
                <>
                  <span className="selo ok" title={`Pago ${brl(p.valorPago ?? p.valor)}`}>Pago {dataBR(p.pagoEm)}</span>
                  {p.comprovanteUrl && <Ver href={p.comprovanteUrl} titulo={`Comprovante · ${p.descricao}`} className="link">comprovante</Ver>}
                  <button type="button" className="link sutil" disabled={pendente} onClick={() => agir("Desfazer a baixa desta pendência?", () => desfazerBaixaPendencia(p.id))}>desfazer</button>
                </>
              ) : (
                <>
                  {p.protestado && <span className="selo atraso">Protestado</span>}
                  <button type="button" className="botao pequeno" disabled={pendente} onClick={() => setBaixando(p)}>Dar baixa</button>
                  <button type="button" className="link sutil" disabled={pendente} onClick={() => setEditando(p)}>editar</button>
                  <button type="button" className="link sutil" disabled={pendente} onClick={() => agir("Apagar esta pendência?", () => excluirPendencia(p.id))}>apagar</button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {erro && <div className="aviso erro">{erro}</div>}
      <button type="button" className="botao secundario pequeno" onClick={() => setNova(true)}>+ Pendência</button>
      {(nova || editando) && <FormPendencia inquilinoId={inquilinoId} inicial={editando} fechar={() => { setNova(false); setEditando(null); }} />}
      {baixando && <Baixa p={baixando} hoje={hoje} fechar={() => setBaixando(null)} />}
    </div>
  );
}

function FormPendencia({ inquilinoId, inicial, fechar }: { inquilinoId: string; inicial: Pendencia | null; fechar: () => void }) {
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [valor, setValor] = useState(paraTexto(inicial?.valor));
  const [vencimento, setVencimento] = useState(inicial?.vencimento ?? "");
  const [protestado, setProtestado] = useState(inicial?.protestado ?? false);
  const [obs, setObs] = useState(inicial?.obs ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarPendencia({ id: inicial?.id, inquilinoId, descricao, valor: paraNumero(valor), vencimento: vencimento || null, protestado, obs });
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  }

  return (
    <Janela titulo={inicial ? "Editar pendência" : "Nova pendência"} rotulo="Pendência anterior ao app" fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="grade-form">
          <div className="campo g2">
            <label htmlFor="pd-desc">Do que é</label>
            <input id="pd-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Aluguel de agosto/2026" required />
          </div>
          <div className="campo">
            <label htmlFor="pd-valor">Valor (R$)</label>
            <input id="pd-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} required />
          </div>
          <div className="campo">
            <label htmlFor="pd-venc">Venceu em</label>
            <input id="pd-venc" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
          </div>
          <div className="campo g2">
            <label htmlFor="pd-obs">Observação (opcional)</label>
            <input id="pd-obs" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: cartório, protocolo, acordo" />
          </div>
          <div className="campo g3">
            <label className="marcar">
              <input type="checkbox" checked={protestado} onChange={(e) => setProtestado(e.target.checked)} /> Já foi para protesto
            </label>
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

function Baixa({ p, hoje, fechar }: { p: Pendencia; hoje: string; fechar: () => void }) {
  const [valor, setValor] = useState(paraTexto(p.valor));
  const [data, setData] = useState(hoje);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function confirmar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const v = paraNumero(valor);
    if (!(v > 0)) return setErro("Informe o valor pago.");
    iniciar(async () => {
      try {
        const path = arquivo ? await subir(arquivo, "pendencias") : null;
        const r = await baixarPendencia(p.id, v, data, path);
        if ("erro" in r) return setErro(r.erro);
        fechar();
      } catch (err) {
        setErro(err instanceof Error ? err.message : "Erro ao enviar.");
      }
    });
  }

  return (
    <Janela titulo={p.descricao} rotulo="Dar baixa na pendência" sub={`${brl(p.valor)}${p.protestado ? " · protestado" : ""}`} fechar={fechar} travada={pendente}>
      <form onSubmit={confirmar}>
        <div className="duas-colunas">
          <div className="campo">
            <label htmlFor="pb-valor">Valor pago (R$)</label>
            <input id="pb-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} />
          </div>
          <div className="campo">
            <label htmlFor="pb-data">Data do pagamento</label>
            <input id="pb-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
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
        <p className="sutil" style={{ fontSize: 13, margin: "4px 0 0" }}>O valor entra como recebido no mês do pagamento (relatório e impostos).</p>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Confirmar baixa"}</button>
        </div>
      </form>
    </Janela>
  );
}
