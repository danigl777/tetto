import Link from "next/link";
import { contexto } from "@/lib/db";
import { sair } from "@/app/actions/auth";
import FormLocadora from "@/components/FormLocadora";

export default async function Ajustes() {
  const { db, uid, user } = await contexto();
  const { data: perfil } = await db.from("profiles").select("*").eq("id", uid).maybeSingle();

  return (
    <>
      <div className="saudacao"><h1>Ajustes</h1></div>
      <div className="ajustes-grade">
        <section className="vidro em-breve">
          <span className="rotulo">Dados do proprietário</span>
          <p className="sutil">Aparecem nos recibos e relatórios. O nome da empresa aparece no menu.</p>
          <FormLocadora perfil={perfil ?? {}} />
        </section>
        <section className="vidro em-breve">
          <span className="rotulo">Sua conta</span>
          <p><b>{perfil?.razao_social || perfil?.nome || "Proprietário"}</b><br /><span className="sutil">{user?.email}</span></p>
          <div style={{ display: "grid", gap: 12 }}>
            <Link href="/esqueci" className="botao secundario">Trocar minha senha</Link>
            <form action={sair}><button className="botao">Sair</button></form>
          </div>
        </section>
      </div>
    </>
  );
}
