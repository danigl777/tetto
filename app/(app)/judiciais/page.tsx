import Link from "next/link";
import { contexto } from "@/lib/db";
import { BotaoProcesso } from "@/components/Judiciais";
import { brl, dataBR, hojeBR, iso, nomeCurto } from "@/lib/formatar";

export default async function Judiciais() {
  const { db, uid } = await contexto();
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const [{ data: processos }, { data: inquilinos }] = await Promise.all([
    db.from("processos").select("*, inquilinos(id, nome), parcelas_judiciais(numero, vencimento, valor, recebida_em, valor_pago)").eq("owner_id", uid).order("created_at"),
    db.from("inquilinos").select("id, nome").eq("owner_id", uid).order("nome"),
  ]);
  const lista = (processos ?? []) as any[];
  const ops = ((inquilinos ?? []) as any[]).map((i) => ({ id: i.id, nome: i.nome }));

  return (
    <>
      <div className="saudacao topo-acoes">
        <h1>Judiciais</h1>
        {ops.length > 0 && <BotaoProcesso inquilinos={ops} hoje={hoje} rotulo="+ Novo acordo" classe="botao ouro auto" />}
      </div>
      {lista.length === 0 ? (
        <div className="vidro vazio" style={{ marginTop: 28 }}>
          <h2>Nenhum processo cadastrado</h2>
          <p className="sutil">Cadastre o acordo com o número do processo, o valor total e as parcelas. As parcelas entram no Financeiro como valores a receber e contam para o PIS/COFINS.</p>
        </div>
      ) : (
        <div className="grade-cartoes">
          {lista.map((p) => {
            const parc = ((p.parcelas_judiciais ?? []) as any[]).sort((a, b) => a.numero - b.numero);
            const pagas = parc.filter((x) => x.recebida_em);
            const soParcelas = parc.filter((x) => x.numero > 0);
            const recebido = pagas.reduce((t, x) => t + Number(x.valor_pago ?? x.valor), 0);
            const total = Number(p.valor_acordado ?? parc.reduce((t, x) => t + Number(x.valor), 0));
            const prox = parc.find((x) => !x.recebida_em);
            const atrasadas = parc.filter((x) => !x.recebida_em && x.vencimento < hoje).length;
            const pct = total ? (pagas.reduce((t, x) => t + Number(x.valor_pago ?? x.valor), 0) / total) * 100 : 0;
            return (
              <Link key={p.id} href={`/judiciais/${p.id}`} className="vidro cartao-processo">
                <div className="topo-acoes">
                  <b className="corta" title={p.inquilinos?.nome}>{nomeCurto(p.inquilinos?.nome ?? "Inquilino")}</b>
                  {!prox && parc.length > 0 ? <span className="selo ok">Quitado</span> : atrasadas ? <span className="selo atraso">{atrasadas} atrasada{atrasadas > 1 ? "s" : ""}</span> : <span className="selo aberto">Em dia</span>}
                </div>
                <span className="sutil corta">Processo {p.numero}</span>
                <span>Acordo de <b>{brl(total)}</b> · {soParcelas.filter((x) => x.recebida_em).length} de {soParcelas.length} parcelas pagas</span>
                <div className="contrato-barra"><span style={{ width: `${pct}%` }} /></div>
                <span className="sutil" style={{ fontSize: 13 }}>
                  Recebido {brl(recebido)} · falta {brl(Math.max(0, total - recebido))}
                  {prox ? ` · próxima ${dataBR(prox.vencimento)} (${brl(Number(prox.valor))})` : ""}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
