import Link from "next/link";
import { contexto } from "@/lib/db";
import { sair } from "@/app/actions/auth";
import FormLocadora from "@/components/FormLocadora";
import BaixarCSV from "@/components/BaixarCSV";
import AtivarNotificacoes from "@/components/AtivarNotificacoes";
import ConfigEmail from "@/components/ConfigEmail";
import GoogleTarefas from "@/components/GoogleTarefas";
import { tokenTarefas } from "@/lib/tarefas";
import { planilhaConferencia } from "@/lib/conferencia";
import { consultarCnpj, nomeConfere } from "@/lib/cnpj";

export default async function Ajustes() {
  const { db, uid, user } = await contexto();
  const [{ data: perfil }, conferencia, { data: envio }] = await Promise.all([db.from("profiles").select("*").eq("id", uid).maybeSingle(), planilhaConferencia(db, uid), db.from("email_envio").select("gmail").eq("owner_id", uid).maybeSingle()]);

  // CNPJs já cadastrados conferidos na Receita
  const { data: inqs } = await db.from("inquilinos").select("id, nome, documento").eq("owner_id", uid).order("nome");
  const comCnpj = [
    ...(String(perfil?.cpf_cnpj ?? "").replace(/\D/g, "").length === 14 ? [{ id: "eu", nome: perfil?.razao_social || perfil?.nome || "Proprietário", doc: String(perfil?.cpf_cnpj) }] : []),
    ...((inqs ?? []) as any[]).filter((i) => String(i.documento ?? "").replace(/\D/g, "").length === 14).map((i) => ({ id: i.id, nome: i.nome, doc: String(i.documento) })),
  ];
  const cnpjs = await Promise.all(
    comCnpj.map(async (x) => {
      const r = await consultarCnpj(x.doc);
      return { ...x, r, confere: r && r !== "nao-encontrado" ? nomeConfere(x.nome, r) : false };
    }),
  );

  return (
    <>
      <div className="saudacao"><h1>Ajustes</h1></div>
      <div className="ajustes-grade ajustes-grupos">
        <div className="ajustes-grupo">
          <h2 className="ajustes-titulo">Cadastro</h2>
          <section className="vidro em-breve">
            <span className="rotulo">Dados do proprietário</span>
            <p className="sutil" style={{ fontSize: 13, margin: "2px 0 0" }}>Aparecem nos recibos e relatórios. O nome da empresa aparece no menu.</p>
            <FormLocadora perfil={perfil ?? {}} />
          </section>
          <section className="vidro em-breve">
            <span className="rotulo">Sua conta</span>
            <p style={{ margin: "6px 0 10px" }}><b>{perfil?.razao_social || perfil?.nome || "Proprietário"}</b><br /><span className="sutil">{user?.email}</span></p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link href="/esqueci" className="botao secundario pequeno">Trocar minha senha</Link>
              <form action={sair}><button className="botao pequeno">Sair</button></form>
            </div>
          </section>
        </div>
        <div className="ajustes-grupo">
          <h2 className="ajustes-titulo">App</h2>
          <section className="vidro em-breve">
            <span className="rotulo">Notificações no celular</span>
            <p className="sutil ajuste-txt">Às 10h: contas que vencem amanhã e hoje, reajustes 60 dias antes e o relatório pronto no 1º dia útil do mês.</p>
            <AtivarNotificacoes />
          </section>
          <section className="vidro em-breve">
            <span className="rotulo">Google Agenda (tarefas)</span>
            <GoogleTarefas link={`https://tetto-rho.vercel.app/api/tarefas?t=${tokenTarefas(uid)}`} />
          </section>
          <section className="vidro em-breve">
            <span className="rotulo">Relatório por e-mail</span>
            <p className="sutil ajuste-txt">Ao aprovar o relatório do mês, o PDF vai para o e-mail de contato do cadastro.</p>
            <ConfigEmail gmail={(envio as any)?.gmail ?? null} para={perfil?.email_contato ?? null} />
          </section>
        </div>
        <div className="ajustes-grupo">
          <h2 className="ajustes-titulo">Locações</h2>
          <section className="vidro em-breve">
            <span className="rotulo">Conferência</span>
            <p className="sutil ajuste-txt">Tudo o que está cadastrado e o que o app vai lançar nos próximos 4 meses, numa planilha.</p>
            <BaixarCSV linhas={conferencia} nome="tetto-conferencia" rotulo="Baixar planilha de conferência" />
          </section>
          <section className="vidro em-breve ajustes-cnpj">
            {cnpjs.length === 0 ? (
              <>
                <span className="rotulo">CNPJs na Receita</span>
                <p className="sutil ajuste-txt">Nenhum CNPJ cadastrado.</p>
              </>
            ) : (
              <details className="cnpj-pasta">
                <summary>
                  <span className="rotulo">CNPJs na Receita</span>
                  <span className="sutil cnpj-resumo">
                    {cnpjs.filter((x) => x.confere).length} de {cnpjs.length} conferidos ✓
                    {cnpjs.some((x) => x.r === "nao-encontrado" || (x.r && !x.confere)) ? " · ⚠ ver" : ""}
                  </span>
                </summary>
              <ul className="cnpj-lista">
                {cnpjs.map((x) => (
                  <li key={x.id}>
                    <span className="corta" title={x.nome}>{x.nome}</span>
                    {x.r === null ? <span className="sutil">sem resposta da Receita agora</span> : x.r === "nao-encontrado" ? <span className="cnpj-info alerta">⚠ não encontrado</span> : x.confere ? <span className="cnpj-info ok">✓ confere</span> : <span className="cnpj-info alerta" title={x.r.razao}>⚠ está em nome de {x.r.razao}</span>}
                  </li>
                ))}
              </ul>
              </details>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
