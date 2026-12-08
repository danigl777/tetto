import Link from "next/link";
import { contexto } from "@/lib/db";
import FotoCapa from "@/components/FotoCapa";
import { linksTemporarios } from "@/lib/arquivos";
import { brl, iniciais } from "@/lib/formatar";

export default async function Inquilinos() {
  const { db: supabase, uid } = await contexto();
  const { data } = await supabase
    .from("inquilinos")
    .select("id, nome, telefone, imoveis(*), contratos(valor, dia_vencimento, ativo)")
    .eq("owner_id", uid)
    .order("nome");

  const lista = (data ?? []) as any[];
  const links = await linksTemporarios(supabase, lista.map((i) => i.imoveis?.foto_path));

  return (
    <>
      <div className="saudacao topo-acoes">
        <h1>Inquilinos</h1>
        <Link href="/inquilinos/novo" className="botao ouro auto">+ Novo inquilino</Link>
      </div>

      {lista.length === 0 ? (
        <div className="vidro vazio" style={{ marginTop: 28 }}>
          <h2>Nenhum inquilino cadastrado</h2>
          <p className="sutil">Cadastre o inquilino, o imóvel e o contrato num formulário só.</p>
          <Link href="/inquilinos/novo" className="botao" style={{ maxWidth: 320, margin: "0 auto" }}>Cadastrar o primeiro</Link>
        </div>
      ) : (
        <div className="grade-cartoes">
          {lista.map((i) => {
            const c = (i.contratos ?? []).find((x: any) => x.ativo) ?? i.contratos?.[0];
            const foto = i.imoveis?.foto_path ? links[i.imoveis.foto_path] : null;
            return (
              <Link key={i.id} href={`/inquilinos/${i.id}`} className="vidro cartao-inquilino">
                <div className="foto">
                  {foto ? (
                    <FotoCapa src={foto} e={{ x: Number(i.imoveis.foto_pos_x ?? 50), y: Number(i.imoveis.foto_pos_y ?? 50), zoom: Number(i.imoveis.foto_zoom ?? 1) }} />
                  ) : (
                    <span>{iniciais(i.nome)}</span>
                  )}
                </div>
                <div className="info">
                  <b>{i.nome}</b>
                  <span className="sutil">{i.imoveis?.nome ?? "Sem imóvel"}{i.imoveis?.tipo ? ` · ${i.imoveis.tipo}` : ""}</span>
                  {c && <span>{brl(Number(c.valor))} · vence dia {c.dia_vencimento}{!c.ativo && <em className="selo atraso" style={{ marginLeft: 8 }}>Encerrado</em>}</span>}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
