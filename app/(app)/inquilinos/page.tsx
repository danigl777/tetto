import Link from "next/link";
import { contasReembolsadas, valorLocacao } from "@/lib/contas";
import { contexto } from "@/lib/db";
import FotoCapa from "@/components/FotoCapa";
import AlternarVisao from "@/components/AlternarVisao";
import { linksTemporarios } from "@/lib/arquivos";
import { brl, dataBR, hojeBR, iniciais, iso, nomeCurto } from "@/lib/formatar";

export default async function Inquilinos() {
  const { db: supabase, uid } = await contexto();
  const { data } = await supabase
    .from("inquilinos")
    .select("id, nome, telefone, imoveis(*), contratos(*)")
    .eq("owner_id", uid)
    .order("nome");

  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const reemb = await contasReembolsadas(supabase, uid);
  const contratoDe = (i: any) => (i.contratos ?? []).find((x: any) => x.ativo) ?? i.contratos?.[0];
  // ordem: quem sai mais cedo primeiro; sem data de fim depois; encerrados por último
  const peso = (i: any) => {
    const c = contratoDe(i);
    if (!c) return "3";
    if (!c.ativo) return "2" + (c.fim ?? "");
    return c.fim ? "0" + c.fim : "1";
  };
  const lista = ((data ?? []) as any[]).sort((a, b) => peso(a).localeCompare(peso(b)) || a.nome.localeCompare(b.nome));
  const barra = (c: any) => {
    if (!c?.inicio || !c?.fim) return null;
    const ini = Date.parse(c.inicio), fim = Date.parse(c.fim), agora = Date.parse(hoje);
    const pct = fim > ini ? Math.max(0, Math.min(100, ((agora - ini) / (fim - ini)) * 100)) : 100;
    const dias = Math.round((fim - agora) / 86400000);
    const meses = Math.round(dias / 30.44);
    const falta = dias < 0 ? "vencido" : dias <= 60 ? `faltam ${dias} dias` : `faltam ${meses} meses`;
    return { pct, falta, alerta: dias <= 90 };
  };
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
        <AlternarVisao>
        <div className="grade-cartoes">
          {lista.map((i) => {
            const c = contratoDe(i);
            const b = barra(c);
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
                  <b className="corta" title={i.nome}>{nomeCurto(i.nome)}</b>
                  <span className="sutil">{i.imoveis?.nome ?? "Sem imóvel"}{i.imoveis?.tipo ? ` · ${i.imoveis.tipo}` : ""}</span>
                  {c && <span>{brl(valorLocacao(c, reemb, { ano: h.ano, mes: h.mes }))} · vence dia {c.dia_vencimento}{!c.ativo && <em className="selo atraso" style={{ marginLeft: 8 }}>Encerrado</em>}</span>}
                  {c && (
                    <div className="contrato-tempo" title={b ? `Contrato de ${dataBR(c.inicio)} a ${dataBR(c.fim)}` : undefined}>
                      <div className={`contrato-barra${b?.alerta ? " alerta" : ""}`}><span style={{ width: `${b?.pct ?? 0}%` }} /></div>
                      <div className="contrato-datas">
                        <span>{c.inicio ? dataBR(c.inicio) : "—"}</span>
                        <span className={b?.alerta ? "falta alerta" : "falta"}>{b ? b.falta : c.fim ? "" : "sem data de fim"}</span>
                        <span>{c.fim ? dataBR(c.fim) : "—"}</span>
                      </div>
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
        </AlternarVisao>
      )}
    </>
  );
}
