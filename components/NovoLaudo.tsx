"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { salvarLaudo } from "@/app/actions/inquilinos";
import { subir } from "./EnviarArquivo";

export default function NovoLaudo({ contratoId, temLaudo }: { contratoId: string; temLaudo: boolean }) {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<"laudo_entrada" | "vistoria_entrada" | "observacao">(temLaudo ? "observacao" : "laudo_entrada");
  const [texto, setTexto] = useState("");
  const [data, setData] = useState(hoje);
  const [fotos, setFotos] = useState<File[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const router = useRouter();

  async function salvar() {
    setErro(null);
    setSalvando(true);
    try {
      const paths: string[] = [];
      for (const f of fotos) paths.push(await subir(f, tipo === "vistoria_entrada" ? "vistorias" : "laudos"));
      const r = await salvarLaudo({ contratoId, tipo, texto, data, fotos: paths });
      if (r && "erro" in r && r.erro) throw new Error(r.erro);
      setTexto("");
      setFotos([]);
      setAberto(false);
      router.refresh();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  if (!aberto) {
    return (
      <button type="button" className="botao secundario pequeno" onClick={() => setAberto(true)}>
        + Vistoria, laudo ou observação
      </button>
    );
  }

  return (
    <div className="vidro bloco" style={{ marginTop: 12 }}>
      {erro && <div className="aviso erro">{erro}</div>}
      <div className="segmentos" role="radiogroup">
        <button type="button" className={tipo === "vistoria_entrada" ? "ativo" : ""} onClick={() => setTipo("vistoria_entrada")}>Vistoria</button>
        <button type="button" className={tipo === "laudo_entrada" ? "ativo" : ""} onClick={() => setTipo("laudo_entrada")}>Laudo</button>
        <button type="button" className={tipo === "observacao" ? "ativo" : ""} onClick={() => setTipo("observacao")}>Observação</button>
      </div>
      {tipo === "observacao" && (<>
      <div className="campo">
        <label htmlFor="laudo-data">Data</label>
        <input id="laudo-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
      </div>
      <div className="campo">
        <label htmlFor="laudo-texto">Descrição</label>
        <textarea id="laudo-texto" rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: pintura nova, piso da sala com risco perto da janela…" />
      </div>
      </>)}
      <div className="campo">
        <label htmlFor="laudo-fotos">{tipo === "laudo_entrada" ? "Laudo assinado (PDF ou foto)" : tipo === "vistoria_entrada" ? "Vistoria de entrada (fotos ou PDF)" : "Fotos"}</label>
        <input id="laudo-fotos" type="file" accept={tipo === "observacao" ? "image/*" : "application/pdf,image/*"} multiple onChange={(e) => setFotos(Array.from(e.target.files ?? []))} />
        {fotos.length > 0 && <span className="sutil">{fotos.length} arquivo(s) selecionado(s)</span>}
      </div>
      <div className="acoes-form">
        <button type="button" className="botao secundario" onClick={() => setAberto(false)} disabled={salvando}>Cancelar</button>
        <button type="button" className="botao" onClick={salvar} disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
      </div>
    </div>
  );
}
