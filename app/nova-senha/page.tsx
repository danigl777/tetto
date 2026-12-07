import Logo from "@/components/Logo";
import { FormNovaSenha } from "@/components/AuthForms";

export default function NovaSenha() {
  return (
    <main className="acesso">
      <Logo grande />
      <h1>Criar nova senha</h1>
      <p>Escolha 4 números que só você saiba.</p>
      <div className="vidro cartao"><FormNovaSenha /></div>
    </main>
  );
}
