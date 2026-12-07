import Link from "next/link";
import Logo from "@/components/Logo";
import { FormEsqueci } from "@/components/AuthForms";

export default async function Esqueci({ searchParams }: { searchParams: Promise<{ expirado?: string }> }) {
  const { expirado } = await searchParams;
  return (
    <main className="acesso">
      <Logo grande />
      <h1>Nova senha</h1>
      <p>Enviamos um link para o seu e-mail para você criar uma nova senha de 4 números.</p>
      <div className="vidro cartao"><FormEsqueci expirado={expirado === "1"} /></div>
      <div className="rodape"><Link href="/entrar" className="link">Voltar para Entrar</Link></div>
    </main>
  );
}
