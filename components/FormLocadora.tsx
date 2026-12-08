"use client";

import { startTransition, useActionState, useState } from "react";
import { salvarLocadora } from "@/app/actions/financeiro";
import { formatarDoc } from "@/lib/mascaras";

type Perfil = { nome?: string | null; razao_social?: string | null; cpf_cnpj?: string | null; telefone?: string | null; email_contato?: string | null; site?: string | null };

function mascaraTelefone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export default function FormLocadora({ perfil }: { perfil: Perfil }) {
  const [estado, acao, pendente] = useActionState(salvarLocadora, null as null | { ok?: string; erro?: string });
  const [doc, setDoc] = useState(perfil.cpf_cnpj ?? "");
  const [tel, setTel] = useState(perfil.telefone ?? "");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
      }}
    >
      <div className="grade-form">
        <div className="campo g2">
          <label htmlFor="loc-razao">Nome da empresa</label>
          <input id="loc-razao" name="razao_social" defaultValue={perfil.razao_social ?? ""} placeholder="Ex.: Imobiliária Exemplo Ltda" />
        </div>
        <div className="campo">
          <label htmlFor="loc-doc">CNPJ (ou CPF)</label>
          <input id="loc-doc" name="cpf_cnpj" inputMode="numeric" value={doc} onChange={(e) => setDoc(formatarDoc(e.target.value))} />
        </div>
        <div className="campo g2">
          <label htmlFor="loc-nome">Responsável (assina os recibos)</label>
          <input id="loc-nome" name="nome" defaultValue={perfil.nome ?? ""} required />
        </div>
        <div className="campo">
          <label htmlFor="loc-tel">Telefone / WhatsApp</label>
          <input id="loc-tel" name="telefone" inputMode="tel" value={tel} onChange={(e) => setTel(mascaraTelefone(e.target.value))} />
        </div>
        <div className="campo g2">
          <label htmlFor="loc-email">E-mail de contato</label>
          <input id="loc-email" name="email_contato" type="email" defaultValue={perfil.email_contato ?? ""} />
        </div>
        <div className="campo">
          <label htmlFor="loc-site">Site (opcional)</label>
          <input id="loc-site" name="site" defaultValue={perfil.site ?? ""} />
        </div>
      </div>
      {estado?.erro && <div className="aviso erro">{estado.erro}</div>}
      {estado?.ok && <div className="aviso ok">{estado.ok}</div>}
      <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Salvar dados"}</button>
    </form>
  );
}
