"use client";

import { useEffect, useRef, useState } from "react";
import { conferirCnpj, type ResultadoCnpj } from "@/app/actions/cnpj";

/** Confere na Receita (BrasilAPI) se o CNPJ digitado é mesmo de quem está no campo de nome. */
export default function ConferirCnpj({ docId, nomeId }: { docId: string; nomeId: string }) {
  const [r, setR] = useState<ResultadoCnpj | null>(null);
  const [carregando, setCarregando] = useState(false);
  const ultimo = useRef("");

  useEffect(() => {
    const doc = document.getElementById(docId) as HTMLInputElement | null;
    const nome = document.getElementById(nomeId) as HTMLInputElement | null;
    if (!doc || !nome) return;
    let t: ReturnType<typeof setTimeout>;
    const checar = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const d = doc.value.replace(/\D/g, "");
        const chave = `${d}|${nome.value.trim()}`;
        if (d.length !== 14) return setR(null);
        if (chave === ultimo.current) return;
        ultimo.current = chave;
        setCarregando(true);
        try {
          setR(await conferirCnpj(d, nome.value));
        } catch {
          setR({ tipo: "indisponivel" });
        }
        setCarregando(false);
      }, 600);
    };
    checar();
    doc.addEventListener("input", checar);
    nome.addEventListener("change", checar);
    doc.addEventListener("change", checar);
    return () => {
      clearTimeout(t);
      doc.removeEventListener("input", checar);
      nome.removeEventListener("change", checar);
      doc.removeEventListener("change", checar);
    };
  }, [docId, nomeId]);

  function usarNome(razao: string) {
    const nome = document.getElementById(nomeId) as HTMLInputElement | null;
    if (!nome) return;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    set?.call(nome, razao);
    nome.dispatchEvent(new Event("input", { bubbles: true }));
    nome.dispatchEvent(new Event("change", { bubbles: true }));
  }

  if (carregando) return <p className="cnpj-info sutil">Conferindo o CNPJ na Receita…</p>;
  if (!r) return null;
  const inativa = "situacao" in r && r.situacao && !/ATIVA/i.test(r.situacao);
  if (r.tipo === "ok") return <p className={`cnpj-info ${inativa ? "alerta" : "ok"}`}>✓ CNPJ confere: {r.razao}{inativa ? ` · situação: ${r.situacao}` : ""}</p>;
  if (r.tipo === "nao-encontrado") return <p className="cnpj-info alerta">⚠ CNPJ não encontrado na Receita. Confira os números.</p>;
  if (r.tipo === "indisponivel") return <p className="cnpj-info sutil">Não deu para conferir o CNPJ agora.</p>;
  return (
    <p className="cnpj-info alerta">
      ⚠ Este CNPJ está em nome de <b>{r.razao}</b>{r.fantasia ? ` (${r.fantasia})` : ""}{r.situacao ? ` · ${r.situacao}` : ""}.{" "}
      <button type="button" className="link-discreto" onClick={() => usarNome(r.razao)}>usar este nome</button>
    </p>
  );
}
