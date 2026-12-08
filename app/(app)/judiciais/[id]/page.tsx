import Link from "next/link";
import { notFound } from "next/navigation";
import { contexto } from "@/lib/db";
import { AnexosProcesso, ApagarProcesso, BotaoProcesso, ListaParcelas, type Parcela } from "@/components/Judiciais";
import { linksTemporarios } from "@/lib/arquivos";
import { brl, dataBR, hojeBR, iso } from "@/lib/formatar";

export default async function FichaProcesso({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, uid } = await contexto();
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const [{ data: p }, { data: parcRaw }, { data: arqRaw }, { data: inquilinos }] = await Promise.all([
    db.from("processos").select("*, inquilinos(id, nome)").eq("id", id).eq("owner_id", uid).maybeSingle(),
    db.from("parcelas_judiciais").select("*").eq("processo_id", id).eq("owner_id", uid).order("numero"),
    db.from("processos_arquivos").select("*").eq("processo_id", id).eq("owner_id", uid).order("created_at"),
    db.from("inquilinos").select("id, nome").eq("owner_id", uid).order("nome"),
  ]);
  if (!p) notFound();
  const pr = p as any;
  const links = await linksTemporarios(db, [...((parcRaw ?? []) as any[]).map((x) => x.comprovante_path), ...((arqRaw ?? []) as any[]).map((a) => a.path)]);
  const total = Math.max(Number(pr.num_parcelas ?? 0), ((parcRaw ?? []) as any[]).filter((x) => x.numero > 0).length);
  const ent: any = ((parcRaw ?? []) as any[]).find((x) => x.numero === 0);
  const parcelas: Parcela[] = ((parcRaw ?? []) as any[]).map((x) => ({
    id: x.id,
    numero: x.numero,
    total,
    vencimento: x.vencimento,
    valor: Number(x.valor),
    recebidaEm: x.recebida_em,
    valorPago: x.valor_pago != null ? Number(x.valor_pago) : null,
    comprovanteUrl: x.comprovante_path ? links[x.comprovante_path] ?? null : null,
  }));
  const pagas = parcelas.filter((x) => x.recebidaEm);
  const recebido = pagas.reduce((t, x) => t + (x.valorPago ?? x.valor), 0);
  const valorTotal = Number(pr.valor_acordado ?? parcelas.reduce((t, x) => t + x.valor, 0));
  const prox = parcelas.find((x) => !x.recebidaEm);
  const atrasadas = parcelas.filter((x) => !x.recebidaEm && x.vencimento < hoje);
  const arquivos = ((arqRaw ?? []) as any[]).map((a) => ({ id: a.id, nome: a.nome ?? "Documento", url: links[a.path] ?? null }));
  const ops = ((inquilinos ?? []) as any[]).map((i) => ({ id: i.id, nome: i.nome }));

  return (
    <div className="ficha-galpao">
      <p className="ficha-voltar"><Link href="/judiciais" className="link">← Judiciais</Link></p>
      <header className="vidro ficha-topo ficha-processo">
        <div className="ficha-dados">
          <h1 className="corta" title={pr.inquilinos?.nome}>{pr.inquilinos?.nome ?? "Inquilino"}</h1>
          <p className="sutil corta">Processo {pr.numero}{pr.obs ? ` · ${pr.obs}` : ""}</p>
          <div className="ficha-chips">
            <span>Acordo: <b>{brl(valorTotal)}</b></span>
            {ent && <span>Entrada: <b>{brl(Number(ent.valor))}</b>{ent.recebida_em ? " (paga)" : ""}</span>}
            <span>Parcelas pagas: <b>{pagas.filter((x) => x.numero > 0).length} de {total}</b></span>
            <span>Recebido: <b className="texto-ok">{brl(recebido)}</b></span>
            <span>Falta: <b>{brl(Math.max(0, valorTotal - recebido))}</b></span>
            <span>{prox ? <>Próxima: <b>{dataBR(prox.vencimento)}</b> ({brl(prox.valor)})</> : total ? <b className="texto-ok">Quitado</b> : null}</span>
            {atrasadas.length > 0 && <span className="texto-atraso"><b>{atrasadas.length} atrasada{atrasadas.length > 1 ? "s" : ""}</b></span>}
          </div>
          <div className="ficha-docs">
            {pr.inquilinos?.id && <Link href={`/inquilinos/${pr.inquilinos.id}`} className="botao secundario pequeno">Ficha do inquilino</Link>}
            <BotaoProcesso
              inquilinos={ops}
              hoje={hoje}
              rotulo="Editar acordo"
              classe="botao secundario pequeno"
              inicial={{ id: pr.id, inquilinoId: pr.inquilino_id, numero: pr.numero, obs: pr.obs ?? null, valorTotal: pr.valor_acordado != null ? Number(pr.valor_acordado) : null, numParcelas: pr.num_parcelas ?? null, primeiroVencimento: pr.primeiro_vencimento ?? null, temBaixa: pagas.length > 0, entradaValor: ent ? Number(ent.valor) : null, entradaData: ent?.vencimento ?? null }}
            />
            <ApagarProcesso id={pr.id} />
          </div>
        </div>
      </header>
      <div className="ficha-grade ficha-grade-2">
        <section className="vidro ficha-col">
          <div className="ficha-cab"><span className="rotulo">Parcelas</span></div>
          <div className="ficha-rola"><ListaParcelas parcelas={parcelas} hoje={hoje} /></div>
        </section>
        <section className="vidro ficha-col">
          <div className="ficha-cab"><span className="rotulo">Documentos</span></div>
          <div className="ficha-rola"><AnexosProcesso processoId={pr.id} arquivos={arquivos} /></div>
        </section>
      </div>
    </div>
  );
}
