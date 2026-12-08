"use client";

import { useState } from "react";
import { subir } from "@/components/EnviarArquivo";

export type Anexos = {
  foto?: { path: string; nome: string };
  planta?: { path: string; nome: string };
  aditivos: { path: string; nome: string }[];
  laudoFotos: { path: string; nome: string }[];
};

export function anexosVazios(): Anexos {
  return {
    aditivos: [],
    laudoFotos: [],
  };
}

export default function AnexosNovos({ valor, mudar }: { valor: Anexos; mudar: (a: (x: Anexos) => Anexos) => void }) {
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(arquivos: FileList | null, pasta: string, onde: "foto" | "planta" | "aditivos" | "laudoFotos") {
    const lista = Array.from(arquivos ?? []);
    if (lista.length === 0) return;
    setErro(null);
    setEnviando(onde);
    try {
      for (const f of lista) {
        const path = await subir(f, pasta);
        const item = { path, nome: f.name };
        mudar((x) => (onde === "foto" || onde === "planta" ? { ...x, [onde]: item } : { ...x, [onde]: [...x[onde], item] }));
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao enviar.");
    } finally {
      setEnviando(null);
    }
  }

  const remover = (onde: "aditivos" | "laudoFotos", path: string) => mudar((x) => ({ ...x, [onde]: x[onde].filter((i) => i.path !== path) }));

  return (
    <section className="vidro bloco anexos">
      <input type="hidden" name="anexos" value={JSON.stringify({ foto: valor.foto?.path, planta: valor.planta?.path, aditivos: valor.aditivos, laudoFotos: valor.laudoFotos.map((f) => f.path) })} />
      <h2 className="rotulo legenda">Foto, planta, aditivos e laudo de entrada</h2>
      {erro && <div className="aviso erro">{erro}</div>}

      <div className="anexos-grade">
        <div className="campo">
          <label>Foto do imóvel</label>
          <label className="botao secundario pequeno">
            {enviando === "foto" ? "Enviando…" : valor.foto ? "Trocar foto" : "Escolher foto"}
            <input type="file" accept="image/*" hidden onChange={(e) => { enviar(e.target.files, "imoveis", "foto"); e.target.value = ""; }} />
          </label>
          {valor.foto && <span className="sutil">{valor.foto.nome}</span>}
        </div>

        <div className="campo">
          <label>Planta do imóvel (PDF ou imagem)</label>
          <label className="botao secundario pequeno">
            {enviando === "planta" ? "Enviando…" : valor.planta ? "Trocar planta" : "Escolher planta"}
            <input type="file" accept="application/pdf,image/*" hidden onChange={(e) => { enviar(e.target.files, "imoveis", "planta"); e.target.value = ""; }} />
          </label>
          {valor.planta && <span className="sutil">{valor.planta.nome}</span>}
        </div>

        <div className="campo">
          <label>Aditivos (PDF ou foto)</label>
          <label className="botao secundario pequeno">
            {enviando === "aditivos" ? "Enviando…" : "+ Aditivo"}
            <input type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { enviar(e.target.files, "contratos", "aditivos"); e.target.value = ""; }} />
          </label>
          {valor.aditivos.map((a) => (
            <span key={a.path} className="sutil item-anexo">{a.nome} <button type="button" className="link" onClick={() => remover("aditivos", a.path)}>remover</button></span>
          ))}
        </div>
      </div>

      <div className="campo">
        <label>Laudo de entrada assinado (PDF ou foto)</label>
        <label className="botao secundario pequeno">
          {enviando === "laudoFotos" ? "Enviando…" : "+ Laudo"}
          <input type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { enviar(e.target.files, "laudos", "laudoFotos"); e.target.value = ""; }} />
        </label>
        {valor.laudoFotos.map((a) => (
          <span key={a.path} className="sutil item-anexo">{a.nome} <button type="button" className="link" onClick={() => remover("laudoFotos", a.path)}>remover</button></span>
        ))}
      </div>
    </section>
  );
}
