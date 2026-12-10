"use client";

import { useState, useTransition } from "react";
import { aprovarRelatorioInquilino } from "@/app/actions/portal-inquilino";

export default function AprovarRelatorio({ token, mes, aprovadoEm }: { token: string; mes: string; aprovadoEm: string | null }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  if (aprovadoEm)
    return <span className="selo ok">Aprovado em {new Date(aprovadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>;
  return (
    <span className="rel-aprovar">
      <button
        type="button"
        className="botao pequeno"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await aprovarRelatorioInquilino(token, mes);
            setMsg("erro" in r && r.erro ? r.erro : ("aviso" in r && r.aviso) || "Aprovado e enviado por e-mail.");
          })
        }
      >
        {pendente ? "Enviando…" : "Conferi e aprovo"}
      </button>
      {msg && <span className="sutil" style={{ fontSize: 12.5 }}>{msg}</span>}
    </span>
  );
}
