import Link from "next/link";
import { contexto } from "@/lib/db";
import { sair } from "@/app/actions/auth";

export default async function Ajustes() {
  const { db: supabase, user } = await contexto();
  const { data: perfil } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle();

  return (
    <>
      <div className="saudacao"><h1>Ajustes</h1></div>
      <div className="vidro em-breve" style={{ marginBottom: 16 }}>
        <span className="rotulo">Proprietário</span>
        <p className="sutil">Nome da empresa, CNPJ e contato que saem nos recibos.</p>
        <Link href="/proprietario" className="botao secundario pequeno">Editar dados do proprietário</Link>
      </div>
      <div className="vidro em-breve">
        <span className="rotulo">Sua conta</span>
        <p><b>{perfil?.razao_social || perfil?.nome || "Proprietário"}</b><br /><span className="sutil">{user?.email}</span></p>
        <div style={{ display: "grid", gap: 12, maxWidth: 360 }}>
          <Link href="/esqueci" className="botao secundario">Trocar minha senha</Link>
          <form action={sair}><button className="botao">Sair</button></form>
        </div>
      </div>
    </>
  );
}
