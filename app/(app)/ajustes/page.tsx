import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { sair } from "@/app/actions/auth";

export default async function Ajustes() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = await supabase.from("profiles").select("nome").eq("id", user!.id).maybeSingle();

  return (
    <>
      <div className="saudacao"><h1>Ajustes</h1></div>
      <div className="vidro em-breve">
        <span className="rotulo">Sua conta</span>
        <p><b>{perfil?.nome ?? "Proprietária"}</b><br /><span className="sutil">{user?.email}</span></p>
        <p className="sutil">Dados da locadora e lembretes chegam nas próximas fases.</p>
        <div style={{ display: "grid", gap: 12, maxWidth: 360 }}>
          <Link href="/esqueci" className="botao secundario">Trocar minha senha</Link>
          <form action={sair}><button className="botao">Sair</button></form>
        </div>
      </div>
    </>
  );
}
