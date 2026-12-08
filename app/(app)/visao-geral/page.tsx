import Link from "next/link";
import { contexto } from "@/lib/db";
import BaixarCSV from "@/components/BaixarCSV";
import { chaveMes, cobraNoMes, lerMes, referencia, somarMes, vencimentoNoMes, type Mes } from "@/lib/financeiro";
import { contaNoMes, parcelaNoMes, sugerirGalpao, vencimentoContaNoMes } from "@/lib/contas";
import { brl, hojeBR, iso, nomeCurto } from "@/lib/formatar";

type Sit = "pago" | "pendente" | "avencer" | "na";
type Linha = { id: string; categoria: string; detalhe?: string; valor: number; dia: number; responsavel: string; obs: string; locatario: string; locTitulo: string; meses: Sit[]; receber: boolean };

const MESES = 6;
const NOME_SIT: Record<Sit, string> = { pago: "pago", pendente: "pendente", avencer: "a vencer", na: "—" };
const mesCurto = (m: Mes) => new Date(Date.UTC(m.ano, m.mes - 1, 15)).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e", "ltda", "ltda.", "me", "epp", "eireli", "sa", "s.a."]);
const sigla = (nome: string) => nome.split(/\s+/).filter((w) => w && !PARTICULAS.has(w.toLowerCase())).map((w) => w[0].toUpperCase()).join("").slice(0, 4);
const primeiro = (nome: string) => nome.trim().split(/\s+/)[0];

const INICIO = { ano: 2026, mes: 12 }; // primeiro mês de uso do app: antes disso nada foi lançado aqui

export default async function VisaoGeral({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  const sp = await searchParams;
  const { db, uid } = await contexto();
  const h = hojeBR();
  const hoje = iso(h.ano, h.mes, h.dia);
  const atual = { ano: h.ano, mes: h.mes };
  // janela: 2 meses para trás e 3 para frente (nunca antes do início do app)
  const padrao = somarMes(atual, -2);
  const de = lerMes(sp.de, chaveMes(padrao) < chaveMes(INICIO) ? INICIO : padrao);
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
    db.from("pendencias").select("valor").eq("owner_id", uid).is("pago_em", null),
  ]);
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
      valor: Number(c.valor),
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
  linhas.sort((a, b) => a.dia - b.dia || Number(b.receber) - Number(a.receber) || a.categoria.localeCompare(b.categoria));

  // resumo do mês atual (ou do último mês da janela, se o atual não estiver nela)
  const idxAtual = meses.findIndex((m) => chaveMes(m) === chaveMes(atual));
  const ultimo = idxAtual >= 0 ? idxAtual : MESES - 1;
  const mesResumo = meses[ultimo];
  const conta = (s: Sit) => linhas.filter((l) => l.meses[ultimo] === s).length;
  const totalPendentes = linhas.reduce((t, l) => t + l.meses.filter((s) => s === "pendente").length, 0);
  const pendAnteriores = ((pend ?? []) as any[]).reduce((t, p) => t + Number(p.valor), 0);
  const nomeJanela = `${mesCurto(meses[0])} ${meses[0].ano !== ate.ano ? meses[0].ano + " " : ""}a ${mesCurto(ate)} ${ate.ano}`;

  const csv: (string | number)[][] = [
    ["Categoria", "Observação", "Valor", "Vencimento", "Responsável", "Tipo", "Locatário", ...meses.map((m) => `${mesCurto(m)}/${m.ano}`)],
    ...linhas.map((l) => [l.categoria, l.detalhe ?? "", l.valor.toFixed(2).replace(".", ","), l.dia, l.responsavel, l.obs, l.locatario, ...l.meses.map((s) => NOME_SIT[s])]),
  ];

  return (
    <div className="visao-tela">
      <div className="visao-topo">
        <h1>Visão geral</h1>
        <div className="navegar-mes">
          <Link href={`/visao-geral?de=${chaveMes(somarMes(de, -1))}`} className="botao secundario pequeno" aria-label="Voltar um mês">‹</Link>
          <b>{nomeJanela}</b>
          <Link href={`/visao-geral?de=${chaveMes(somarMes(de, 1))}`} className="botao secundario pequeno" aria-label="Avançar um mês">›</Link>
        </div>
        <div className="visao-resumo">
          <span className="chip-sit pago">{conta("pago")} pagos</span>
          <span className="chip-sit pendente">{conta("pendente")} pendentes</span>
          <span className="chip-sit avencer">{conta("avencer")} a vencer</span>
          <span className="sutil">em {mesCurto(mesResumo)}</span>
          {totalPendentes > conta("pendente") && <span className="sutil">· {totalPendentes} pendências na janela</span>}
          {pendAnteriores > 0 && <Link href="/inquilinos" className="sutil link">· pendências anteriores {brl(pendAnteriores)}</Link>}
        </div>
        <BaixarCSV linhas={csv} nome={`visao-geral-${chaveMes(de)}-a-${chaveMes(ate)}`} rotulo="Baixar (Excel)" />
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
                {meses.map((m) => <th key={chaveMes(m)} className={`mes${chaveMes(m) === chaveMes(atual) ? " atual" : ""}`}>{mesCurto(m)}</th>)}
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
      <p className="sutil visao-legenda">Linhas com fundo dourado são aluguéis a receber; as outras são contas a pagar. Para marcar como pago, use o Financeiro. Meses antes de dezembro/2026 (início do app) aparecem com "—".</p>
    </div>
  );
}
