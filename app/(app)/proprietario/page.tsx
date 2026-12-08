import FormLocadora from "@/components/FormLocadora";
import { contexto } from "@/lib/db";

export default async function Proprietario() {
  const { db, uid } = await contexto();
  const { data: perfil } = await db.from("profiles").select("*").eq("id", uid).maybeSingle();

  return (
    <>
      <div className="saudacao"><h1>Proprietário</h1></div>
      <div className="vidro em-breve" style={{ maxWidth: 900 }}>
        <span className="rotulo">Dados da empresa</span>
        <p className="sutil">Estes dados aparecem nos recibos de aluguel, e o nome da empresa aparece no menu.</p>
        <FormLocadora perfil={perfil ?? {}} />
      </div>
    </>
  );
}
