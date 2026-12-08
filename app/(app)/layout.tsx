import { redirect } from "next/navigation";
import Logo from "@/components/Logo";
import { BarraInferior, MenuLateral } from "@/components/Navegacao";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { sair } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");
  const { data: perfil } = await createAdminClient().from("profiles").select("nome, razao_social").eq("id", user.id).maybeSingle();
  const nomeMenu = perfil?.razao_social || perfil?.nome;

  return (
    <div className="app">
      <aside className="lateral vidro">
        <div>
          <Logo />
          <div className="sutil ola-menu" style={{ marginTop: 8 }}>{nomeMenu ? `Olá, ${nomeMenu}!` : "Olá!"}</div>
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
