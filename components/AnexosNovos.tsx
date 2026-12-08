"use client";

import { useState } from "react";
import { subir } from "@/components/EnviarArquivo";

type Arq = { path: string; nome: string };
export type Anexos = {
  planta?: Arq;
  habiteSe?: Arq;
  alvara?: Arq;
  aditivos: Arq[];
  laudoFotos: Arq[];
};

export function anexosVazios(): Anexos {
  return {
    aditivos: [],
    laudoFotos: [],
  };
}

type Unico = "planta" | "habiteSe" | "alvara";
type Varios = "aditivos" | "laudoFotos";

export default function AnexosNovos({ valor, mudar }: { valor: Anexos; mudar: (a: (x: Anexos) => Anexos) => void }) {
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(arquivos: FileList | null, pasta: string, onde: Unico | Varios) {
    const lista = Array.from(arquivos ?? []);
    if (lista.length === 0) return;
    setErro(null);
    setEnviando(onde);
    try {
      for (const f of lista) {
        const path = await subir(f, pasta);
        const item = { path, nome: f.name };
        mudar((x) => (onde === "aditivos" || onde === "laudoFotos" ? { ...x, [onde]: [...x[onde], item] } : { ...x, [onde]: item }));
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao enviar.");
    } finally {
      setEnviando(null);
    }
  }

  const remover = (onde: Varios, path: string) => mudar((x) => ({ ...x, [onde]: x[onde].filter((i) => i.path !== path) }));
  const tirar = (onde: Unico) => mudar((x) => ({ ...x, [onde]: undefined }));

  const unico = (onde: Unico, rotulo: string, curto: string) => (
    <div className="campo">
      <label>{rotulo}</label>
      <label className="botao secundario pequeno">
        {enviando === onde ? "Enviando…" : valor[onde] ? `Trocar ${curto}` : `+ ${curto[0].toUpperCase()}${curto.slice(1)}`}
        <input type="file" accept="application/pdf,image/*" hidden onChange={(e) => { enviar(e.target.files, "imoveis", onde); e.target.value = ""; }} />
      </label>
      {valor[onde] && (
        <span className="sutil item-anexo">
          <span className="nome-arquivo" title={valor[onde]!.nome}>{valor[onde]!.nome}</span>
          <button type="button" className="link" onClick={() => tirar(onde)}>remover</button>
        </span>
      )}
    </div>
  );

  const varios = (onde: Varios, rotulo: string, botao: string, pasta: string) => (
    <div className="campo">
      <label>{rotulo}</label>
      <label className="botao secundario pequeno">
        {enviando === onde ? "Enviando…" : botao}
        <input type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { enviar(e.target.files, pasta, onde); e.target.value = ""; }} />
      </label>
      {valor[onde].map((a) => (
        <span key={a.path} className="sutil item-anexo">
          <span className="nome-arquivo" title={a.nome}>{a.nome}</span>
          <button type="button" className="link" onClick={() => remover(onde, a.path)}>remover</button>
        </span>
      ))}
    </div>
  );

  return (
    <section className="vidro bloco anexos">
      <input
        type="hidden"
        name="anexos"
        value={JSON.stringify({
          planta: valor.planta?.path,
          habiteSe: valor.habiteSe?.path,
          alvara: valor.alvara?.path,
          aditivos: valor.aditivos,
          laudoFotos: valor.laudoFotos.map((f) => f.path),
        })}
      />
      <h2 className="rotulo legenda">Laudo de entrada, aditivos, planta e documentos do imóvel</h2>
      {erro && <div className="aviso erro">{erro}</div>}

      <div className="anexos-grade">
        {unico("planta", "Planta (PDF ou imagem)", "planta")}
        {varios("aditivos", "Aditivos (PDF ou foto)", "+ Aditivo", "contratos")}
        {unico("habiteSe", "Habite-se", "habite-se")}
        {unico("alvara", "Alvará", "alvará")}
      </div>
      {varios("laudoFotos", "Laudo de entrada assinado (PDF ou foto)", "+ Laudo", "laudos")}
    </section>
  );
}
