import Link from "next/link";
import { contexto } from "@/lib/db";
import { sair } from "@/app/actions/auth";
import FormLocadora from "@/components/FormLocadora";
import BaixarCSV from "@/components/BaixarCSV";
import AtivarNotificacoes from "@/components/AtivarNotificacoes";
import { planilhaConferencia } from "@/lib/conferencia";

export default async function Ajustes() {
  const { db, uid, user } = await contexto();
  const [{ data: perfil }, conferencia] = await Promise.all([db.from("profiles").select("*").eq("id", uid).maybeSingle(), planilhaConferencia(db, uid)]);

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
          <span className="rotulo" style={{ marginTop: 18, display: "block" }}>Notificações</span>
          <p className="sutil" style={{ fontSize: 13 }}>Às 10h: contas que vencem amanhã e hoje, e o relatório pronto no 1º dia útil do mês.</p>
          <AtivarNotificacoes />
          <span className="rotulo" style={{ marginTop: 18, display: "block" }}>Conferência</span>
          <p className="sutil" style={{ fontSize: 13 }}>Tudo o que está cadastrado (contratos, contas, acordos) e o que o app vai lançar nos próximos 4 meses, numa planilha.</p>
          <BaixarCSV linhas={conferencia} nome="tetto-conferencia" rotulo="Baixar planilha de conferência" />
        </section>
      </div>
    </>
  );
}
