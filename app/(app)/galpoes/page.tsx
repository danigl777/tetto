import Link from "next/link";
import { contexto } from "@/lib/db";
import FotoCapa from "@/components/FotoCapa";
import AlternarVisao from "@/components/AlternarVisao";
import { linksTemporarios } from "@/lib/arquivos";
import { contaNoMes, sugerirGalpao, valorLocacao } from "@/lib/contas";
import { brl, hojeBR, iniciais, iso, nomeCurto } from "@/lib/formatar";

export default async function Galpoes() {
  const { db, uid } = await contexto();
  const h = hojeBR();
  const ref = iso(h.ano, h.mes, 1);
  const [{ data: imoveis }, { data: contratos }, { data: contas }, { data: pagas }, { data: reparos }] = await Promise.all([
    db.from("imoveis").select("*").eq("owner_id", uid).order("nome"),
    db.from("contratos").select("*, inquilinos(id, nome)").eq("owner_id", uid),
    db.from("contas").select("*").eq("owner_id", uid),
    db.from("contas_pagamentos").select("conta_id").eq("owner_id", uid).eq("referencia", ref),
    db.from("reparos").select("imovel_id, valor").eq("owner_id", uid),
  ]);
  const lista = (imoveis ?? []) as any[];
  const links = await linksTemporarios(db, lista.map((i) => i.foto_path));
  const pagasSet = new Set((pagas ?? []).map((p: any) => p.conta_id));
  const m = { ano: h.ano, mes: h.mes };
  const opcoes = lista.map((x) => ({ id: x.id, nome: x.nome, endereco: x.endereco }));
  const galpaoDa = (c: any) => c.imovel_id ?? sugerirGalpao(`${c.descricao} ${c.obs ?? ""}`, opcoes);

  return (
    <>
      <div className="saudacao topo-acoes">
        <h1>Galpões</h1>
        <span className="sutil">A ficha de cada galpão: quem está lá, contas ligadas e reparos.</span>
      </div>
      {lista.length === 0 ? (
        <div className="vidro vazio" style={{ marginTop: 28 }}>
          <h2>Nenhum galpão ainda</h2>
          <p className="sutil">Os galpões aparecem aqui quando você cadastra um inquilino com o imóvel.</p>
          <Link href="/inquilinos/novo" className="botao" style={{ maxWidth: 320, margin: "0 auto" }}>Cadastrar inquilino</Link>
        </div>
      ) : (
        <AlternarVisao chave="galpoes">
        <div className="grade-cartoes grade-galpoes">
          {lista.map((g) => {
            const ativos = ((contratos ?? []) as any[]).filter((c) => c.imovel_id === g.id && c.ativo && c.inquilinos);
            const contasG = ((contas ?? []) as any[]).filter((c) => galpaoDa(c) === g.id && c.origem !== "inquilino" && contaNoMes(c, m));
            const abertas = contasG.filter((c) => !pagasSet.has(c.id)).length;
            const reps = ((reparos ?? []) as any[]).filter((r) => r.imovel_id === g.id);
            const foto = g.foto_path ? links[g.foto_path] : null;
            return (
              <Link key={g.id} href={`/galpoes/${g.id}`} className="vidro cartao-inquilino">
                <div className="foto">
                  {foto ? <FotoCapa src={foto} e={{ x: Number(g.foto_pos_x ?? 50), y: Number(g.foto_pos_y ?? 50), zoom: Number(g.foto_zoom ?? 1) }} /> : <span>{iniciais(g.nome)}</span>}
                </div>
                <div className="info">
                  <b className="corta" title={g.nome}>{g.nome}</b>
                  <span className="sutil corta" title={ativos.map((c) => c.inquilinos.nome).join(", ")}>
                    {ativos.length ? ativos.map((c) => nomeCurto(c.inquilinos.nome)).join(", ") : "Vago"}
                  </span>
                  <span className="sutil" style={{ fontSize: 13 }}>
                    {ativos.length ? `${brl(ativos.reduce((t, c) => t + valorLocacao(c, contas ?? [], m), 0))}/mês · ` : ""}
                    {contasG.length ? `${contasG.length} ${contasG.length === 1 ? "conta" : "contas"}${abertas ? ` (${abertas} a pagar)` : " pagas"}` : "sem contas ligadas"}
                    {reps.length ? ` · ${reps.length} ${reps.length === 1 ? "reparo" : "reparos"}` : ""}
                  </span>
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
