"use client";

import { useRef, useState, useTransition } from "react";
import Janela from "@/components/Janela";
import Ver from "@/components/Ver";
import { subir } from "@/components/EnviarArquivo";
import { excluirReparo, salvarReparo } from "@/app/actions/reparos";
import { brl, dataBR } from "@/lib/formatar";

export type Reparo = { id: string; data: string; descricao: string; valor: number | null; fornecedor: string | null; comprovanteUrl: string | null };

const paraNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));

export function ListaReparos({ lista }: { lista: Reparo[] }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  function apagar(r: Reparo) {
    if (!window.confirm(`Apagar o reparo "${r.descricao}"?`)) return;
    setErro(null);
    iniciar(async () => {
      const x = await excluirReparo(r.id);
      if ("erro" in x) setErro(x.erro);
    });
  }
  return (
    <>
      {erro && <div className="aviso erro">{erro}</div>}
      {lista.length === 0 ? (
        <p className="sutil ficha-vazio">Nenhum reparo registrado.</p>
      ) : (
        <ul className="ficha-lista">
          {lista.map((r) => (
            <li key={r.id}>
              <span className="ficha-item">
                <b className="corta" title={r.descricao}>{r.descricao}</b>
                <span className="sutil corta">{dataBR(r.data)}{r.fornecedor ? ` · ${r.fornecedor}` : ""}</span>
              </span>
              <span className="ficha-dir">
                {r.valor != null && <b>{brl(r.valor)}</b>}
                <span className="ficha-acoes">
                  {r.comprovanteUrl && <Ver href={r.comprovanteUrl} titulo={r.descricao} className="link">nota</Ver>}
                  <button type="button" className="link sutil" onClick={() => apagar(r)} disabled={pendente}>apagar</button>
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function NovoReparo({ imovelId, hoje }: { imovelId: string; hoje: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className="botao secundario pequeno" onClick={() => setAberto(true)}>+ Reparo</button>
      {aberto && <FormReparo imovelId={imovelId} hoje={hoje} fechar={() => setAberto(false)} />}
    </>
  );
}

function FormReparo({ imovelId, hoje, fechar }: { imovelId: string; hoje: string; fechar: () => void }) {
  const [data, setData] = useState(hoje);
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      try {
        const comprovante = arquivo ? await subir(arquivo, "reparos") : null;
        const r = await salvarReparo({ imovelId, data, descricao, valor: valor ? paraNumero(valor) : null, fornecedor, comprovante });
        if ("erro" in r) return setErro(r.erro);
        fechar();
      } catch (err) {
        setErro(err instanceof Error ? err.message : "Erro ao enviar.");
      }
    });
  }

  return (
    <Janela titulo="Novo reparo" rotulo="Ficha do galpão" fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="grade-form">
          <div className="campo g2">
            <label htmlFor="rp-desc">O que foi feito</label>
            <input id="rp-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: troca de telhas, pintura do portão" required />
          </div>
          <div className="campo">
            <label htmlFor="rp-data">Data</label>
            <input id="rp-data" type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          </div>
          <div className="campo">
            <label htmlFor="rp-valor">Valor (R$, opcional)</label>
            <input id="rp-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} />
          </div>
          <div className="campo g2">
            <label htmlFor="rp-forn">Quem fez (opcional)</label>
            <input id="rp-forn" value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} />
          </div>
          <div className="campo g3">
            <label>Nota ou foto (opcional)</label>
            <input ref={input} type="file" accept="application/pdf,image/*" hidden onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
            <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
              <button type="button" className="botao secundario pequeno" onClick={() => input.current?.click()}>{arquivo ? "Trocar arquivo" : "Anexar"}</button>
              {arquivo && <span className="sutil nome-arquivo" style={{ fontSize: 14 }}>{arquivo.name}</span>}
            </div>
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
