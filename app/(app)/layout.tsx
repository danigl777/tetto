import Logo from "@/components/Logo";
import { BarraInferior, MenuLateral } from "@/components/Navegacao";
import { contexto } from "@/lib/db";
import { sair } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { db, uid } = await contexto();
  const { data: perfil } = await db.from("profiles").select("nome, razao_social").eq("id", uid).maybeSingle();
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
          <p className="sutil so-celular" style={{ margin: 0, fontSize: 14 }}>Cada proprietária vê só os próprios inquilinos.</p>
        </div>
      </aside>
      <main className="conteudo">{children}</main>
      <BarraInferior />
    </div>
  );
}
