"use client";

import { useState, useTransition } from "react";
import { resolverAviso } from "@/app/actions/avisos";
import { Icones } from "./Icones";

export type Aviso = { chave: string; texto: string; urgente?: boolean };

export default function ListaAvisos({ avisos }: { avisos: Aviso[] }) {
  const [ocultos, setOcultos] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  const visiveis = avisos.filter((a) => !ocultos.includes(a.chave));

  function marcar(a: Aviso) {
    setErro(null);
    setOcultos((o) => [...o, a.chave]);
    iniciar(async () => {
      const r = await resolverAviso(a.chave, true);
      if (r && "erro" in r && r.erro) {
        setErro(r.erro);
        setOcultos((o) => o.filter((c) => c !== a.chave));
      }
    });
  }

  return (
    <>
      {erro && <div className="aviso erro">{erro}</div>}
      {visiveis.length === 0 ? (
        <div className="vidro vazio"><p className="sutil" style={{ margin: 0 }}>Nada pendente agora.</p></div>
      ) : (
        visiveis.map((a) => (
          <div key={a.chave} className={`vidro item${a.urgente ? " urgente" : ""}`}>
            <span className="icone">{Icones.alerta}</span>
            <span style={{ flex: 1 }}>{a.texto}</span>
            <label className="check-resolvido" title="Marcar como resolvido">
              <input type="checkbox" onChange={() => marcar(a)} aria-label={`Marcar como resolvido: ${a.texto}`} />
              <span>Feito</span>
            </label>
          </div>
        ))
      )}
    </>
  );
}
