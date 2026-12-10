import Link from "next/link";
import { contexto } from "@/lib/db";
import BaixarCSV from "@/components/BaixarCSV";
import { chaveMes, cobraNoMes, lerMes, nomeDoMes, referencia, somarMes, vencimentoNoMes, type Mes } from "@/lib/financeiro";
import { contaNoMes, parcelaNoMes, sugerirGalpao, vencimentoContaNoMes, valorLocacao } from "@/lib/contas";
import { brl, diasNoMes, hojeBR, iso, nomeCurto } from "@/lib/formatar";

type Sit = "pago" | "pendente" | "avencer" | "na";
type Linha = { id: string; categoria: string; detalhe?: string; valor: number; dia: number; responsavel: string; obs: string; locatario: string; locTitulo: string; meses: Sit[]; receber: boolean };

const MESES = 1;
const NOME_SIT: Record<Sit, string> = { pago: "pago", pendente: "pendente", avencer: "a vencer", na: "—" };
const mesCurto = (m: Mes) => new Date(Date.UTC(m.ano, m.mes - 1, 15)).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e", "ltda", "ltda.", "me", "epp", "eireli", "sa", "s.a."]);
const sigla = (nome: string) => nome.split(/\s+/).filter((w) => w && !PARTICULAS.has(w.toLowerCase())).map((w) => w[0].toUpperCase()).join("").slice(0, 4);
const primeiro = (nome: string) => nome.trim().split(/\s+/)[0];

const INICIO = { ano: 2026, mes: 12 }; // primeiro mês de uso do app: antes disso nada foi lançado aqui

/** Visão geral estilo planilha: uma linha por aluguel/conta/acordo e a situação no mês (fica numa pasta do Painel). */
export default async function VisaoGeral({ deParam, base }: { deParam?: string; base: string }) {
  const { db, uid } = await contexto();
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const atual = { ano: h.ano, mes: h.mes };
  // mostra um mês por vez (o mês corrente, ou o escolhido nas setas)
  const de = lerMes(deParam, atual).ano * 12 + lerMes(deParam, atual).mes < INICIO.ano * 12 + INICIO.mes ? INICIO : lerMes(deParam, atual);
  const meses = Array.from({ length: MESES }, (_, i) => somarMes(de, i));
  const ate = meses[MESES - 1];
  const antesDoApp = (m: Mes) => chaveMes(m) < chaveMes(INICIO);
  const refs = meses.map(referencia);

  const [{ data: perfil }, { data: contratos }, { data: boletos }, { data: contas }, { data: pags }, { data: imoveis }, { data: pend }] = await Promise.all([
    db.from("profiles").select("nome, razao_social").eq("id", uid).maybeSingle(),
    db.from("contratos").select("*, inquilinos(nome), imoveis(id, nome)").eq("owner_id", uid),
    db.from("boletos").select("contrato_id, referencia, situacao").eq("owner_id", uid).in("referencia", refs),
    db.from("contas").select("*").eq("owner_id", uid),
    db.from("contas_pagamentos").select("conta_id, referencia").eq("owner_id", uid).in("referencia", refs),
    db.from("imoveis").select("id, nome, endereco").eq("owner_id", uid),
    db.from("pendencias").select("valor, inquilino_id").eq("owner_id", uid).is("pago_em", null),
  ]);
  const { data: jud } = await db
    .from("parcelas_judiciais")
    .select("processo_id, numero, vencimento, valor, recebida_em, processos(numero, num_parcelas, inquilinos(nome))")
    .eq("owner_id", uid)
    .gte("vencimento", iso(meses[0].ano, meses[0].mes, 1))
    .lte("vencimento", iso(ate.ano, ate.mes, diasNoMes(ate.ano, ate.mes)));
  const empresa = sigla((perfil as any)?.razao_social || (perfil as any)?.nome || "Você") || "Você";
  const pagoBoleto = new Set(((boletos ?? []) as any[]).filter((b) => b.situacao === "pago").map((b) => `${b.contrato_id}|${b.referencia}`));
  const pagoConta = new Set(((pags ?? []) as any[]).map((p) => `${p.conta_id}|${p.referencia}`));
  const opcoes = ((imoveis ?? []) as any[]).map((g) => ({ id: g.id, nome: g.nome, endereco: g.endereco }));
  const nomeGalpao = new Map<string, string>(opcoes.map((g) => [g.id, g.nome]));
  const ativos = ((contratos ?? []) as any[]).filter((c) => c.ativo || c.fim);
  // quem ocupa cada galpão (para a coluna Locatário das contas)
  const ocupantes = new Map<string, string[]>();
  for (const c of ativos.filter((x) => x.ativo && x.inquilinos)) ocupantes.set(c.imovel_id, [...(ocupantes.get(c.imovel_id) ?? []), primeiro(c.inquilinos.nome)]);

  const situacao = (pago: boolean, aplica: boolean, venc: string): Sit => (!aplica ? "na" : pago ? "pago" : venc < hoje ? "pendente" : "avencer");

  const linhas: Linha[] = [];
  for (const c of ativos) {
    const ms = meses.map((m) => situacao(pagoBoleto.has(`${c.id}|${referencia(m)}`), !antesDoApp(m) && cobraNoMes(c, m), vencimentoNoMes(c, m)));
    if (ms.every((s) => s === "na")) continue;
    const quem = c.inquilinos?.nome ?? "Inquilino";
    linhas.push({
      id: `a:${c.id}`,
      categoria: "Locação",
      valor: valorLocacao(c, contas ?? [], meses[0]),
      dia: c.dia_vencimento,
      responsavel: nomeCurto(quem, 16),
      obs: "mensal",
      locatario: primeiro(quem),
      locTitulo: c.imoveis?.nome ?? "",
      meses: ms,
      receber: true,
    });
  }
  for (const c of (contas ?? []) as any[]) {
    if (c.origem === "inquilino") continue;
    const ms = meses.map((m) => situacao(pagoConta.has(`${c.id}|${referencia(m)}`), !antesDoApp(m) && contaNoMes(c, m), contaNoMes(c, m) ? vencimentoContaNoMes(c, m) : "9999"));
    if (ms.every((s) => s === "na")) continue;
    const g = c.imovel_id ?? sugerirGalpao(`${c.descricao} ${c.obs ?? ""}`, opcoes);
    const parc = parcelaNoMes(c, atual) ?? meses.map((m) => parcelaNoMes(c, m)).find(Boolean);
    linhas.push({
      id: `c:${c.id}`,
      categoria: c.descricao,
      detalhe: c.obs ?? undefined,
      valor: Number(c.valor),
      dia: Number(c.vencimento.slice(8, 10)),
      responsavel: empresa,
      obs: c.parcelas ? `parcelado${parc ? ` ${parc.k}/${parc.n}` : ""}` : c.repete_mensal ? "mensal" : "única",
      locatario: g ? (ocupantes.get(g) ?? []).join("/") || "vago" : "",
      locTitulo: g ? nomeGalpao.get(g) ?? "" : "",
      meses: ms,
      receber: false,
    });
  }
  // acordos judiciais: uma linha por processo, com a parcela do mês
  const porProcesso = new Map<string, any[]>();
  for (const p of (jud ?? []) as any[]) porProcesso.set(p.processo_id, [...(porProcesso.get(p.processo_id) ?? []), p]);
  for (const [pid, ps] of porProcesso) {
    const pr: any = Array.isArray(ps[0].processos) ? ps[0].processos[0] : ps[0].processos;
    const quem = (Array.isArray(pr?.inquilinos) ? pr.inquilinos[0] : pr?.inquilinos)?.nome ?? "Inquilino";
    const ms = meses.map((m) => {
      const p = ps.find((x) => x.vencimento.startsWith(chaveMes(m)));
      return p ? situacao(!!p.recebida_em, true, p.vencimento) : ("na" as Sit);
    });
    const p0 = ps[0];
    linhas.push({
      id: `j:${pid}`,
      categoria: "Acordo judicial",
      detalhe: pr?.numero ? `proc. ${pr.numero}` : undefined,
      valor: Number(p0.valor),
      dia: Number(p0.vencimento.slice(8, 10)),
      responsavel: nomeCurto(quem, 16),
      obs: p0.numero === 0 ? "entrada" : `parcelado ${p0.numero}/${pr?.num_parcelas ?? p0.numero}`,
      locatario: primeiro(quem),
      locTitulo: "",
      meses: ms,
      receber: true,
    });
  }
  linhas.sort((a, b) => a.dia - b.dia || Number(b.receber) - Number(a.receber) || a.categoria.localeCompare(b.categoria));

  // resumo do mês atual (ou do último mês da janela, se o atual não estiver nela)
  const idxAtual = meses.findIndex((m) => chaveMes(m) === chaveMes(atual));
  const ultimo = idxAtual >= 0 ? idxAtual : MESES - 1;
  const mesResumo = meses[ultimo];
  const conta = (s: Sit) => linhas.filter((l) => l.meses[ultimo] === s).length;
  const pendAnteriores = ((pend ?? []) as any[]).reduce((t, p) => t + Number(p.valor), 0);
  // um inquilino só: abre direto a aba Pendências da ficha; mais de um: a lista de inquilinos
  const inqsPend = [...new Set(((pend ?? []) as any[]).map((p) => p.inquilino_id).filter(Boolean))];
  const linkPend = inqsPend.length === 1 ? `/inquilinos/${inqsPend[0]}?aba=pendencias` : "/inquilinos";
  const nomeJanela = nomeDoMes(de);

  const csv: (string | number)[][] = [
    ["Categoria", "Observação", "Valor", "Vencimento", "Responsável", "Tipo", "Locatário", ...meses.map((m) => `${mesCurto(m)}/${m.ano}`)],
    ...linhas.map((l) => [l.categoria, l.detalhe ?? "", l.valor.toFixed(2).replace(".", ","), l.dia, l.responsavel, l.obs, l.locatario, ...l.meses.map((s) => NOME_SIT[s])]),
  ];

  return (
    <div className="visao-tela">
      <div className="visao-topo">
        <div className="navegar-mes">
          {antesDoApp(somarMes(de, -1)) ? <span className="botao secundario pequeno nav-off" aria-hidden>‹</span> : <Link href={`${base}&de=${chaveMes(somarMes(de, -1))}`} className="botao secundario pequeno" aria-label="Voltar um mês">‹</Link>}
          <b>{nomeJanela}</b>
          <Link href={`${base}&de=${chaveMes(somarMes(de, 1))}`} className="botao secundario pequeno" aria-label="Avançar um mês">›</Link>
        </div>
        {chaveMes(de) !== chaveMes(atual) && <Link href={base} className="mes-atual">↺ Voltar para o mês atual</Link>}
        <div className="visao-resumo">
          <span className="chip-sit pago">{conta("pago")} pagos</span>
          <span className="chip-sit pendente">{conta("pendente")} pendentes</span>
          <span className="chip-sit avencer">{conta("avencer")} a vencer</span>
          <span className="sutil">em {mesCurto(mesResumo)}</span>
          {pendAnteriores > 0 && <Link href={linkPend} className="sutil link">· pendências anteriores {brl(pendAnteriores)}</Link>}
        </div>
        <BaixarCSV linhas={csv} nome={`visao-geral-${chaveMes(de)}`} rotulo="Baixar (Excel)" />
      </div>

      <div className="vidro visao-tabela">
        {linhas.length === 0 ? (
          <p className="sutil" style={{ padding: 16 }}>Cadastre inquilinos e contas para ver a visão geral.</p>
        ) : (
          <table className="tabela visao">
            <colgroup>
              <col style={{ width: "21%" }} /><col style={{ width: 96 }} /><col style={{ width: 44 }} /><col style={{ width: "11%" }} /><col style={{ width: 86 }} /><col style={{ width: "11%" }} />
              {meses.map((m) => <col key={chaveMes(m)} />)}
            </colgroup>
            <thead>
              <tr>
                <th>Categoria</th><th className="num">Valor</th><th className="num">Dia</th><th>Responsável</th><th>Tipo</th><th>Locatário</th>
                {meses.map((m) => <th key={chaveMes(m)} className="mes">Situação</th>)}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id} className={l.receber ? "receber" : ""}>
                  <td><span className="corta" title={[l.categoria, l.detalhe].filter(Boolean).join(" · ")}>{l.categoria}{l.detalhe && <span className="sutil"> · {l.detalhe}</span>}</span></td>
                  <td className="num">{brl(l.valor)}</td>
                  <td className="num">{l.dia}</td>
                  <td><span className="corta" title={l.responsavel}>{l.responsavel}</span></td>
                  <td><span className="corta">{l.obs}</span></td>
                  <td><span className="corta" title={l.locTitulo}>{l.locatario || "—"}</span></td>
                  {l.meses.map((s, i) => (
                    <td key={i} className="mes"><span className={`sit ${s}`}>{NOME_SIT[s]}</span></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="sutil visao-legenda">Linhas com fundo dourado são aluguéis a receber; as outras são contas a pagar. Para marcar como pago, use o Financeiro.</p>
    </div>
  );
}
