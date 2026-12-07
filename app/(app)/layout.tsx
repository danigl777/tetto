import { redirect } from "next/navigation";
import Logo from "@/components/Logo";
import { BarraInferior, MenuLateral } from "@/components/Navegacao";
import { createClient } from "@/lib/supabase/server";
import { sair } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");

  return (
    <div className="app">
      <aside className="lateral vidro">
        <div>
          <Logo />
          <div className="sutil" style={{ marginTop: 8 }}>Proprietária</div>
        </div>
        <MenuLateral />
        <div className="fim">
          <form action={sair}>
            <button className="botao secundario">Sair</button>
          </form>
          <p className="sutil" style={{ margin: 0, fontSize: 14 }}>Cada proprietária vê só os próprios inquilinos.</p>
        </div>
      </aside>
      <main className="conteudo">{children}</main>
      <BarraInferior />
    </div>
  );
}
