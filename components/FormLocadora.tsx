"use client";

import { startTransition, useActionState, useState } from "react";
import { salvarLocadora } from "@/app/actions/financeiro";
import { formatarDoc } from "@/lib/mascaras";

type Perfil = { nome?: string | null; razao_social?: string | null; cpf_cnpj?: string | null; telefone?: string | null; email_contato?: string | null };

export default function FormLocadora({ perfil }: { perfil: Perfil }) {
  const [estado, acao, pendente] = useActionState(salvarLocadora, null as null | { ok?: string; erro?: string });
  const [doc, setDoc] = useState(perfil.cpf_cnpj ?? "");

  return (
    <form
      style={{ maxWidth: 520 }}
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
      }}
    >
      <div className="campo">
        <label htmlFor="loc-nome">Seu nome completo (assina os recibos)</label>
        <input id="loc-nome" name="nome" defaultValue={perfil.nome ?? ""} required />
      </div>
      <div className="campo">
        <label htmlFor="loc-razao">Razão social (se recebe como empresa)</label>
        <input id="loc-razao" name="razao_social" defaultValue={perfil.razao_social ?? ""} />
      </div>
      <div className="campo">
        <label htmlFor="loc-doc">CPF ou CNPJ</label>
        <input id="loc-doc" name="cpf_cnpj" inputMode="numeric" value={doc} onChange={(e) => setDoc(formatarDoc(e.target.value))} />
      </div>
      <div className="campo">
        <label htmlFor="loc-tel">Telefone</label>
        <input id="loc-tel" name="telefone" inputMode="tel" defaultValue={perfil.telefone ?? ""} />
      </div>
      <div className="campo">
        <label htmlFor="loc-email">E-mail de contato</label>
        <input id="loc-email" name="email_contato" type="email" defaultValue={perfil.email_contato ?? ""} />
      </div>
      {estado?.erro && <div className="aviso erro">{estado.erro}</div>}
      {estado?.ok && <div className="aviso ok">{estado.ok}</div>}
      <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Salvar dados"}</button>
    </form>
  );
}
