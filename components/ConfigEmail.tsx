"use client";

import { useState, useTransition } from "react";
import { salvarEmailEnvio } from "@/app/actions/email";

export default function ConfigEmail({ gmail, para }: { gmail: string | null; para: string | null }) {
  const [aberto, setAberto] = useState(false);
  const [g, setG] = useState(gmail ?? "");
  const [s, setS] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; erro?: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  if (!aberto) {
    return (
      <div className="email-cfg">
        <span className="sutil" style={{ fontSize: 13 }}>
          {gmail ? <>Enviado por <b>{gmail}</b> para <b>{para || gmail}</b>.</> : "Ainda não configurado."}
        </span>
        <button type="button" className="botao secundario pequeno" onClick={() => setAberto(true)}>{gmail ? "✎ Trocar" : "Configurar"}</button>
        {msg?.ok && <span className="sutil" style={{ fontSize: 13 }}>{msg.ok}</span>}
      </div>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        iniciar(async () => {
          const r = await salvarEmailEnvio(g, s);
          setMsg(r);
          if ("ok" in r) {
            setS("");
            setAberto(false);
          }
        });
      }}
    >
      <p className="sutil" style={{ fontSize: 12.5, margin: "4px 0 8px" }}>
        No Google, com a verificação em duas etapas ligada, crie uma senha de app em{" "}
        <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">myaccount.google.com/apppasswords</a> (nome: tetto) e cole as 16 letras aqui.
      </p>
      <div className="grade-form">
        <div className="campo">
          <label htmlFor="em-g">Gmail que envia</label>
          <input id="em-g" type="email" value={g} onChange={(e) => setG(e.target.value)} placeholder="empresa@gmail.com" required />
        </div>
        <div className="campo g2">
          <label htmlFor="em-s">Senha de app (16 letras)</label>
          <input id="em-s" value={s} onChange={(e) => setS(e.target.value)} placeholder="abcd efgh ijkl mnop" autoComplete="off" required />
        </div>
      </div>
      {msg?.erro && <div className="aviso erro">{msg.erro}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="botao secundario pequeno" onClick={() => setAberto(false)} disabled={pendente}>Cancelar</button>
        <button className="botao pequeno" disabled={pendente}>{pendente ? "Testando…" : "Salvar e testar"}</button>
      </div>
    </form>
  );
}
