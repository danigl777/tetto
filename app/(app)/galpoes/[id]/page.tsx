import Link from "next/link";
import { notFound } from "next/navigation";
import { contexto } from "@/lib/db";
import FotoCapa from "@/components/FotoCapa";
import Ver from "@/components/Ver";
import EnviarArquivo from "@/components/EnviarArquivo";
import { NovaConta } from "@/components/FormConta";
import { ListaReparos, NovoReparo, type Reparo } from "@/components/Reparos";
import { linksTemporarios } from "@/lib/arquivos";
import { contaNoMes, parcelaNoMes, sugerirGalpao, vencimentoContaNoMes, valorLocacao } from "@/lib/contas";
import { brl, dataBR, hojeBR, iniciais, iso, nomeCurto } from "@/lib/formatar";

export default async function FichaGalpao({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, uid } = await contexto();
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const ref = iso(h.ano, h.mes, 1);
  const m = { ano: h.ano, mes: h.mes };

  const [{ data: g }, { data: contratos }, { data: todasContas }, { data: reparosRaw }, { data: galpoes }] = await Promise.all([
    db.from("imoveis").select("*").eq("id", id).eq("owner_id", uid).maybeSingle(),
    db.from("contratos").select("*, inquilinos(id, nome)").eq("owner_id", uid).eq("imovel_id", id),
    db.from("contas").select("*").eq("owner_id", uid).order("vencimento"),
    db.from("reparos").select("*").eq("owner_id", uid).eq("imovel_id", id).order("data", { ascending: false }),
    db.from("imoveis").select("id, nome, endereco").eq("owner_id", uid).order("nome"),
  ]);
  if (!g) notFound();
  // contas ligadas a este galpão, ou sem galpão escolhido mas que citam este galpão na descrição/observação
  const ocupante: any = ((contratos ?? []) as any[]).find((c) => c.ativo && c.inquilinos);
  const opcoes = ((galpoes ?? []) as any[]).map((x) => ({ id: x.id, nome: x.nome, endereco: x.endereco, inquilino: x.id === id && ocupante ? { id: ocupante.inquilinos.id, nome: ocupante.inquilinos.nome } : null }));
  const contas = ((todasContas ?? []) as any[])
    .map((c) => ({ ...c, sugerida: !c.imovel_id }))
    .filter((c) => (c.imovel_id ? c.imovel_id === id : sugerirGalpao(`${c.descricao} ${c.obs ?? ""}`, opcoes) === id));

  const idsContas = ((contas ?? []) as any[]).map((c) => c.id);
  const { data: pagamentos } = idsContas.length
    ? await db.from("contas_pagamentos").select("conta_id, referencia, valor_pago, pago_em").eq("owner_id", uid).in("conta_id", idsContas).order("pago_em", { ascending: false }).limit(40)
    : { data: [] as any[] };

  const links = await linksTemporarios(db, [g.foto_path, g.planta_path, g.habite_se_path, g.alvara_path, ...((reparosRaw ?? []) as any[]).map((r) => r.comprovante_path)]);
  const foto = g.foto_path ? links[g.foto_path] : null;

  const lista = ((contratos ?? []) as any[]).filter((c) => c.inquilinos).sort((a, b) => Number(b.ativo) - Number(a.ativo) || (b.inicio ?? "").localeCompare(a.inicio ?? ""));
  const ativos = lista.filter((c) => c.ativo);
  const nomeConta = new Map<string, string>(((contas ?? []) as any[]).map((c) => [c.id, c.descricao]));
  const pagasMes = new Map<string, any>(((pagamentos ?? []) as any[]).filter((p) => p.referencia === ref).map((p) => [p.conta_id, p]));
  const doMes = ((contas ?? []) as any[])
    .filter((c) => c.origem !== "inquilino" && contaNoMes(c, m))
    .map((c) => ({ c, venc: vencimentoContaNoMes(c, m), pago: pagasMes.get(c.id) }))
    .sort((a, b) => a.venc.localeCompare(b.venc));
  const reparos: Reparo[] = ((reparosRaw ?? []) as any[]).map((r) => ({
    id: r.id,
    data: r.data,
    descricao: r.descricao,
    valor: r.valor != null ? Number(r.valor) : null,
    fornecedor: r.fornecedor,
    comprovanteUrl: r.comprovante_path ? links[r.comprovante_path] ?? null : null,
  }));
  const totalReparos = reparos.reduce((t, r) => t + (r.valor ?? 0), 0);
  const mesNome = new Date(Date.UTC(h.ano, h.mes - 1, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
  const pct = (c: any) => {
    if (!c.inicio || !c.fim) return null;
    const a = Date.parse(c.inicio), b = Date.parse(c.fim);
    return b > a ? Math.max(0, Math.min(100, ((Date.parse(hoje) - a) / (b - a)) * 100)) : 100;
  };

  return (
    <div className="ficha-galpao">
      <p className="ficha-voltar"><Link href="/galpoes" className="link">← Galpões</Link></p>

      <header className="vidro ficha-topo">
        <div className="capa-mini">
          {foto ? <FotoCapa src={foto} e={{ x: Number(g.foto_pos_x ?? 50), y: Number(g.foto_pos_y ?? 50), zoom: Number(g.foto_zoom ?? 1) }} /> : <span className="capa-iniciais">{iniciais(g.nome)}</span>}
        </div>
        <div className="ficha-dados">
          <h1 className="corta" title={g.nome}>{g.nome}</h1>
          <p className="sutil corta" title={g.endereco ?? ""}>{[g.endereco, g.tipo].filter(Boolean).join(" · ") || "Sem endereço"}</p>
          <div className="ficha-chips">
            <span>IPTU: <b>{g.iptu || "—"}</b>{g.site_prefeitura && <> · <a href={g.site_prefeitura} target="_blank" rel="noreferrer">prefeitura</a></>}</span>
            <span>Condomínio: <b>{g.em_condominio || g.site_condominio ? "Sim" : "Não"}</b>{g.site_condominio && <> · <a href={g.site_condominio} target="_blank" rel="noreferrer">site</a></>}</span>
            <span>Aluguel: <b>{ativos.length ? `${brl(ativos.reduce((t, c) => t + valorLocacao(c, todasContas ?? [], m), 0))}/mês` : "vago"}</b></span>
          </div>
          <div className="ficha-docs">
            {g.planta_path ? <Ver href={links[g.planta_path]} titulo="Planta" className="botao secundario pequeno">Planta</Ver> : <EnviarArquivo tipo="planta_imovel" alvoId={g.id} rotulo="+ Planta" aceita="application/pdf,image/*" />}
            {g.habite_se_path ? <Ver href={links[g.habite_se_path]} titulo="Habite-se" className="botao secundario pequeno">Habite-se</Ver> : <EnviarArquivo tipo="habite_se" alvoId={g.id} rotulo="+ Habite-se" aceita="application/pdf,image/*" />}
            {g.alvara_path ? <Ver href={links[g.alvara_path]} titulo="Alvará" className="botao secundario pequeno">Alvará</Ver> : <EnviarArquivo tipo="alvara" alvoId={g.id} rotulo="+ Alvará" aceita="application/pdf,image/*" />}
          </div>
        </div>
      </header>

      <div className="ficha-grade">
        <section className="vidro ficha-col">
          <div className="ficha-cab"><span className="rotulo">Quem está lá</span></div>
          <div className="ficha-rola">
            {lista.length === 0 ? (
              <p className="sutil ficha-vazio">Nenhuma empresa neste galpão.</p>
            ) : (
              <ul className="ficha-lista">
                {lista.map((c) => {
                  const p = pct(c);
                  return (
                    <li key={c.id} className="ficha-contrato">
                      <span className="ficha-item">
                        <Link href={`/inquilinos/${c.inquilinos.id}`} className="corta link-forte" title={c.inquilinos.nome}>{nomeCurto(c.inquilinos.nome)}</Link>
                        <span className="sutil corta">{brl(valorLocacao(c, todasContas ?? [], m))} · dia {c.dia_vencimento}{c.ativo ? "" : " · encerrado"}</span>
                        {p != null && (
                          <span className="contrato-tempo">
                            <span className="contrato-barra"><span style={{ width: `${p}%` }} /></span>
                            <span className="contrato-datas"><span>{dataBR(c.inicio)}</span><span>{dataBR(c.fim)}</span></span>
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="vidro ficha-col">
          <div className="ficha-cab">
            <span className="rotulo">Contas de {mesNome}</span>
            <NovaConta galpoes={opcoes} galpaoFixo={g.id} hoje={hoje} rotulo="+ Conta" />
          </div>
          <div className="ficha-rola">
            {doMes.length === 0 ? (
              <p className="sutil ficha-vazio">Nenhuma conta ligada neste mês. Ao criar ou editar uma conta no Financeiro, escolha o galpão.</p>
            ) : (
              <ul className="ficha-lista">
                {doMes.map(({ c, venc, pago }) => (
                  <li key={c.id}>
                    <span className="ficha-item">
                      <b className="corta" title={c.descricao}>{c.descricao}</b>
                      <span className="sutil corta" title={c.sugerida ? "Ligada pela descrição. Para fixar, edite a conta e escolha o galpão." : undefined}>vence {dataBR(venc)}{parcelaNoMes(c, m) ? ` · ${parcelaNoMes(c, m)!.k} de ${parcelaNoMes(c, m)!.n}` : c.repete_mensal ? " · todo mês" : ""}{c.obs ? ` · ${c.obs}` : ""}{c.sugerida ? " · pela descrição" : ""}</span>
                    </span>
                    <span className="ficha-dir">
                      <b>{brl(pago ? Number(pago.valor_pago) : Number(c.valor))}</b>
                      {pago ? <span className="selo ok">Paga {dataBR(pago.pago_em).slice(0, 5)}</span> : <span className={`selo ${venc < hoje ? "atraso" : "aberto"}`}>{venc < hoje ? "Atrasada" : "A pagar"}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {(pagamentos ?? []).some((p: any) => p.referencia !== ref) && (
              <>
                <span className="rotulo ficha-sub">Pagas antes</span>
                <ul className="ficha-lista">
                  {((pagamentos ?? []) as any[])
                    .filter((p) => p.referencia !== ref)
                    .slice(0, 12)
                    .map((p, i) => (
                      <li key={i}>
                        <span className="ficha-item">
                          <span className="corta">{nomeConta.get(p.conta_id) ?? "Conta"}</span>
                          <span className="sutil">paga em {dataBR(p.pago_em)}</span>
                        </span>
                        <span className="ficha-dir"><span>{brl(Number(p.valor_pago))}</span></span>
                      </li>
                    ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <section className="vidro ficha-col">
          <div className="ficha-cab">
            <span className="rotulo">Reparos{totalReparos ? ` · ${brl(totalReparos)}` : ""}</span>
            <NovoReparo imovelId={g.id} hoje={hoje} />
          </div>
          <div className="ficha-rola"><ListaReparos lista={reparos} /></div>
        </section>
      </div>
    </div>
  );
}
