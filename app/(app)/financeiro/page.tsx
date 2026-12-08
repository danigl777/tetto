import Link from "next/link";
import LinhaAluguel, { type DadosLinha } from "@/components/LinhaAluguel";
import { contexto } from "@/lib/db";
import { linksTemporarios } from "@/lib/arquivos";
import { brl, hojeBR, iso } from "@/lib/formatar";
import { chaveMes, cobraNoMes, lerMes, nomeDoMes, referencia, somarMes, vencimentoNoMes } from "@/lib/financeiro";

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { db, uid } = await contexto();
  const hoje = hojeBR();
  const hojeIso = iso(hoje.ano, hoje.mes, hoje.dia);
  const m = lerMes((await searchParams).mes, { ano: hoje.ano, mes: hoje.mes });
  const ref = referencia(m);

  const [{ data: contratos }, { data: boletos }, { data: perfil }] = await Promise.all([
    db.from("contratos").select("*, inquilinos(*), imoveis(*)").eq("owner_id", uid).eq("ativo", true).order("dia_vencimento"),
    db.from("boletos").select("*, baixas(*)").eq("owner_id", uid).eq("referencia", ref),
    db.from("profiles").select("nome, razao_social, cpf_cnpj").eq("id", uid).maybeSingle(),
  ]);

  const doMes = (contratos ?? []).filter((c: any) => cobraNoMes(c, m));
  const caminhos: string[] = [];
  for (const b of boletos ?? []) {
    if (b.pdf_path) caminhos.push(b.pdf_path);
    const bx = Array.isArray(b.baixas) ? b.baixas[0] : b.baixas;
    if (bx?.recibo_pdf_path) caminhos.push(bx.recibo_pdf_path);
  }
  const links = await linksTemporarios(db, caminhos);

  const linhas: DadosLinha[] = doMes.map((c: any) => {
    const b: any = (boletos ?? []).find((x: any) => x.contrato_id === c.id);
    const bx = b ? (Array.isArray(b.baixas) ? b.baixas[0] : b.baixas) : null;
    const vencimento = b?.vencimento ?? vencimentoNoMes(c, m);
    const pago = b?.situacao === "pago" && !!bx;
    return {
      contratoId: c.id,
      inquilinoId: c.inquilino_id,
      inquilino: c.inquilinos?.nome ?? "Inquilino",
      telefone: c.inquilinos?.telefone ?? null,
      imovel: c.imoveis?.endereco ?? c.imoveis?.nome ?? "—",
      valor: Number(b?.valor ?? c.valor),
      vencimento,
      formaPagamento: c.forma_pagamento ?? "boleto",
      multaPct: c.multa_percentual != null ? Number(c.multa_percentual) : null,
      jurosPct: c.juros_percentual_mes != null ? Number(c.juros_percentual_mes) : null,
      boletoUrl: b?.pdf_path ? links[b.pdf_path] ?? null : null,
      enviado: !!b?.enviado_em,
      situacao: pago ? "pago" : vencimento < hojeIso ? "atrasado" : b?.enviado_em ? "enviado" : "aberto",
      baixa: pago
        ? {
            numero: bx.numero_recibo,
            valorPago: Number(bx.valor_pago),
            dataPagamento: bx.data_pagamento,
            reciboUrl: bx.recibo_pdf_path ? links[bx.recibo_pdf_path] ?? null : null,
          }
        : null,
    };
  });

  const previsto = linhas.reduce((s, l) => s + l.valor, 0);
  const recebido = linhas.reduce((s, l) => s + (l.baixa?.valorPago ?? 0), 0);
  const emAtraso = linhas.filter((l) => l.situacao === "atrasado").reduce((s, l) => s + l.valor, 0);
  const assinatura = perfil?.nome ?? "";
  const semDados = !perfil?.cpf_cnpj;

  return (
    <>
      <div className="saudacao"><h1>Financeiro</h1></div>

      <div className="navegar-mes">
        <Link href={`/financeiro?mes=${chaveMes(somarMes(m, -1))}`} className="botao secundario pequeno" aria-label="Mês anterior">‹</Link>
        <b>{nomeDoMes(m)}</b>
        <Link href={`/financeiro?mes=${chaveMes(somarMes(m, 1))}`} className="botao secundario pequeno" aria-label="Próximo mês">›</Link>
      </div>

      <div className="resumo-mes">
        <div className="vidro"><span className="rotulo">Previsto</span><b>{brl(previsto)}</b></div>
        <div className="vidro"><span className="rotulo">Recebido</span><b>{brl(recebido)}</b></div>
        <div className="vidro"><span className="rotulo">Em atraso</span><b className={emAtraso ? "texto-atraso" : ""}>{brl(emAtraso)}</b></div>
      </div>

      {semDados && (
        <div className="aviso" style={{ background: "var(--amarelo-bg)", color: "var(--amarelo)" }}>
          Para os recibos saírem com seu nome e CPF/CNPJ, preencha <Link href="/ajustes" className="link">Ajustes → Dados da locadora</Link>.
        </div>
      )}

      <h2 className="titulo-secao">Aluguéis do mês</h2>
      {linhas.length === 0 ? (
        <div className="vidro"><p className="sutil" style={{ margin: 0 }}>Nenhum aluguel a receber em {nomeDoMes(m).toLowerCase()}.</p></div>
      ) : (
        <div className="lista-alugueis">
          {linhas.map((l) => (
            <LinhaAluguel key={l.contratoId} l={l} mes={chaveMes(m)} referencia={nomeDoMes(m)} hoje={hojeIso} assinaturaPadrao={assinatura} />
          ))}
        </div>
      )}
    </>
  );
}
