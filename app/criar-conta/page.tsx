import Link from "next/link";
import Logo from "@/components/Logo";
import { FormCriarConta } from "@/components/AuthForms";

export default function CriarConta() {
  return (
    <main className="acesso">
      <Logo grande />
      <h1>Criar conta</h1>
      <p>Nesta fase, só a proprietária cria conta.</p>
      <div className="vidro cartao"><FormCriarConta /></div>
      <div className="rodape"><Link href="/entrar" className="link">Já tenho conta</Link></div>
    </main>
  );
}
