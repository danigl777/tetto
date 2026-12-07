import Link from "next/link";
import Logo from "@/components/Logo";
import { FormEntrar } from "@/components/AuthForms";

export default function Entrar() {
  return (
    <main className="acesso">
      <Logo grande />
      <h1>Entrar</h1>
      <p>Use seu e-mail e sua senha de 4 números.</p>
      <div className="vidro cartao"><FormEntrar /></div>
      <div className="rodape">
        <span>Primeiro acesso?</span>
        <Link href="/criar-conta" className="botao secundario">Criar minha conta</Link>
        <span className="sutil">Depois de 5 tentativas erradas, o acesso fica bloqueado por 15 minutos.</span>
      </div>
    </main>
  );
}
