"use client";

import Link from "next/link";
import { useActionState } from "react";
import { criarConta, entrar, esqueci, novaSenha, type FormState } from "@/app/actions/auth";

function Mensagem({ estado }: { estado: FormState }) {
  if (estado?.erro) return <div className="aviso erro" role="alert">{estado.erro}</div>;
  if (estado?.ok) return <div className="aviso ok" role="status">{estado.ok}</div>;
  return null;
}

function CampoPin({ name, label, autoComplete }: { name: string; label: string; autoComplete: string }) {
  return (
    <div className="campo">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        className="pin"
        type="password"
        inputMode="numeric"
        pattern="\d{4}"
        maxLength={4}
        minLength={4}
        placeholder="••••"
        autoComplete={autoComplete}
        required
      />
    </div>
  );
}

function CampoEmail() {
  return (
    <div className="campo">
      <label htmlFor="email">E-mail</label>
      <input id="email" name="email" type="email" placeholder="voce@email.com" autoComplete="email" required />
    </div>
  );
}

export function FormEntrar({ perfil = "proprietario" }: { perfil?: "proprietario" | "inquilino" }) {
  const [estado, acao, pendente] = useActionState(entrar, undefined);
  return (
    <form action={acao}>
      <input type="hidden" name="perfil" value={perfil} />
      <Mensagem estado={estado} />
      <CampoEmail />
      <CampoPin name="pin" label="Senha (4 números)" autoComplete="current-password" />
      <button className="botao" disabled={pendente}>{pendente ? "Entrando…" : "Entrar"}</button>
      <p style={{ textAlign: "center", marginTop: 16, marginBottom: 0 }}>
        <Link href="/esqueci" className="link">Esqueci minha senha</Link>
      </p>
    </form>
  );
}

export function FormCriarConta() {
  const [estado, acao, pendente] = useActionState(criarConta, undefined);
  return (
    <form action={acao}>
      <Mensagem estado={estado} />
      <div className="campo">
        <label htmlFor="nome">Seu nome</label>
        <input id="nome" name="nome" autoComplete="name" required />
      </div>
      <CampoEmail />
      <CampoPin name="pin" label="Crie uma senha de 4 números" autoComplete="new-password" />
      <CampoPin name="pin2" label="Repita a senha" autoComplete="new-password" />
      <button className="botao" disabled={pendente}>{pendente ? "Criando…" : "Criar minha conta"}</button>
    </form>
  );
}

export function FormEsqueci({ expirado }: { expirado?: boolean }) {
  const [estado, acao, pendente] = useActionState(esqueci, undefined);
  return (
    <form action={acao}>
      {expirado && !estado && <div className="aviso erro">O link expirou ou já foi usado. Peça um novo.</div>}
      <Mensagem estado={estado} />
      <CampoEmail />
      <button className="botao" disabled={pendente}>{pendente ? "Enviando…" : "Enviar link"}</button>
    </form>
  );
}

export function FormNovaSenha() {
  const [estado, acao, pendente] = useActionState(novaSenha, undefined);
  return (
    <form action={acao}>
      <Mensagem estado={estado} />
      <CampoPin name="pin" label="Nova senha (4 números)" autoComplete="new-password" />
      <CampoPin name="pin2" label="Repita a nova senha" autoComplete="new-password" />
      <button className="botao" disabled={pendente}>{pendente ? "Salvando…" : "Salvar nova senha"}</button>
    </form>
  );
}
