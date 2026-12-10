import BaixarCSV from "@/components/BaixarCSV";
import NavMes from "@/components/NavMes";
import { contexto } from "@/lib/db";
import { lerMes, noApp } from "@/lib/financeiro";
import { brl, dataBR, diasNoMes, hojeBR, iso } from "@/lib/formatar";
import { calcularMes } from "@/lib/relatorio";

const num = (v: number) => v.toFixed(2).replace(".", ",");

export default async function Impostos({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { db, uid } = await contexto();
  const hoje = hojeBR();
  const m = noApp(lerMes((await searchParams).mes, { ano: hoje.ano, mes: hoje.mes }));
  const d = await calcularMes(db, uid, m);
  const t = d.totais;

  // venda de terreno: calculada à parte, pela data do recebimento (sem a migração 015, vem vazio)
  const { data: vRaw } = await db
    .from("vendas_parcelas")
    .select("*, vendas(descricao, aliquota_pct)")
    .eq("owner_id", uid)
    .gte("recebida_em", iso(m.ano, m.mes, 1))
    .lte("recebida_em", iso(m.ano, m.mes, diasNoMes(m.ano, m.mes)))
    .order("recebida_em");
  const vendas = ((vRaw ?? []) as any[]).map((x) => {
    const v = Array.isArray(x.vendas) ? x.vendas[0] : x.vendas;
    const valor = Number(x.valor_pago ?? x.valor);
    const aliq = v?.aliquota_pct != null ? Number(v.aliquota_pct) : null;
    return { descricao: v?.descricao ?? "Venda", numero: x.numero as number, data: x.recebida_em as string, valor, aliq, imposto: x.imposto_valor != null ? Number(x.imposto_valor) : aliq != null ? Math.round(valor * aliq) / 100 : null, pagoEm: (x.imposto_pago_em ?? null) as string | null };
  });
  const vTotal = vendas.reduce((a, x) => a + x.valor, 0);
  const vImposto = vendas.reduce((a, x) => a + (x.imposto ?? 0), 0);
  const semAliq = vendas.some((x) => x.aliq == null && x.imposto == null);
  // IRPJ/CSLL trimestral da venda que vence ou foi pago neste mês (sem a migração 016, vem vazio)
  const ini = iso(m.ano, m.mes, 1), fim = iso(m.ano, m.mes, diasNoMes(m.ano, m.mes));
  const { data: irRaw } = await db.from("vendas_irpj").select("referencia, valor, vencimento, pago_em").eq("owner_id", uid);
  const irpj = ((irRaw ?? []) as any[]).filter((x) => (x.vencimento >= ini && x.vencimento <= fim) || (x.pago_em >= ini && x.pago_em <= fim));

  const csv: (string | number)[][] = [
    ["Inquilino", "Imóvel", "Aluguel de", "Data do pagamento", "Valor recebido"],
    ...d.entradas.map((e) => [e.inquilino, e.imovel, e.referencia, dataBR(e.pagamento), num(e.valor)]),
    [],
    ["", "", "", "Total recebido", num(t.entradas)],
    ["", "", "", "PIS (0,65%)", num(t.pis)],
    ["", "", "", "COFINS (3%)", num(t.cofins)],
    ["", "", "", "PIS/COFINS dos aluguéis (3,65%)", num(t.imposto)],
    ["", "", "", "PIS/COFINS da venda do terreno", num(vImposto)],
    ["", "", "", "Guia única a recolher (aluguéis + terreno)", num(t.imposto + vImposto)],
    ...(vendas.length
      ? [
          [],
          ["Venda de terreno (calculada à parte)"],
          ["Venda", "Parcela", "Alíquota", "Data do recebimento", "Valor recebido", "Imposto"],
          ...vendas.map((x) => [x.descricao, x.numero, x.aliq != null ? num(x.aliq) + "%" : "definir", dataBR(x.data), num(x.valor), x.imposto != null ? num(x.imposto) : ""]),
          ["", "", "", "Total venda", num(vTotal), num(vImposto)],
          ...irpj.map((x) => ["IRPJ/CSLL " + x.referencia, "", "", x.pago_em ? "pago " + dataBR(x.pago_em) : "vence " + dataBR(x.vencimento), "", num(Number(x.valor))]),
        ]
      : []),
  ];

  return (
    <div className="fin">
      <div className="fin-topo">
        <h1>Impostos</h1>
        <NavMes m={m} base="/impostos" />
        <div className="fin-topo-fim"><BaixarCSV linhas={csv} nome={`impostos-${d.mes}`} /></div>
      </div>

      <div className="resumo-mes">
        <div className="vidro"><span className="rotulo">Recebido no mês</span><b>{brl(t.entradas + vTotal)}</b><span className="sutil">aluguéis {brl(t.entradas)}{vTotal > 0 ? ` · terreno ${brl(vTotal)}` : ""}</span></div>
        <div className="vidro"><span className="rotulo">PIS/COFINS aluguéis · terreno</span><b>{brl(t.imposto)} · {brl(vImposto)}</b><span className="sutil">PIS {brl(t.pis)} + COFINS {brl(t.cofins)} nos aluguéis</span></div>
        <div className="vidro"><span className="rotulo">Guia única a recolher</span><b className="texto-atraso">{brl(t.imposto + vImposto)}</b><span className="sutil">aluguéis + terreno · vence {dataBR(d.vencimentoGuia)}</span></div>
      </div>

      <div className="fin-corpo com-venda">
        <div className="vidro aluguel planilha-painel">
          <div className="planilha-topo"><span className="sutil">Aluguéis recebidos em {d.nomeMes.toLowerCase()}, pela data do pagamento</span></div>
          <div className="planilha-rolagem">
            {d.entradas.length === 0 ? (
              <p className="sutil">Nenhum aluguel recebido neste mês. Quando você der baixa num aluguel, ele aparece aqui.</p>
            ) : (
              <table className="tabela planilha planilha-imp">
                <thead>
                  <tr><th>Inquilino</th><th>Imóvel</th><th>Aluguel de</th><th>Pago em</th><th className="num">Valor recebido</th><th className="num">PIS/COFINS</th></tr>
                </thead>
                <tbody>
                  {d.entradas.map((e, i) => (
                    <tr key={i}>
                      <td>{e.inquilino}</td>
                      <td className="sutil">{e.imovel}</td>
                      <td>{e.referencia}</td>
                      <td>{dataBR(e.pagamento)}</td>
                      <td className="num">{brl(e.valor)}</td>
                      <td className="num sutil">{brl(Math.round(e.valor * 365) / 10000)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><td colSpan={4}><b>Total recebido</b></td><td className="num"><b>{brl(t.entradas)}</b></td><td /></tr>
                  <tr><td colSpan={4}>PIS (0,65%) + COFINS (3%)</td><td className="num">{brl(t.pis)} + {brl(t.cofins)}</td><td /></tr>
                  <tr><td colSpan={4}>PIS/COFINS dos aluguéis (× 0,0365)</td><td className="num">{brl(t.imposto)}</td><td /></tr>
                  <tr><td colSpan={4}>PIS/COFINS da venda do terreno (quadro ao lado)</td><td className="num">{brl(vImposto)}</td><td /></tr>
                  <tr><td colSpan={4}><b>Guia única a recolher</b></td><td className="num"><b className="texto-atraso">{brl(t.imposto + vImposto)}</b></td><td /></tr>
                </tfoot>
              </table>
            )}
          </div>
        </div>
        <div className="vidro planilha-painel imp-venda">
          <div className="planilha-topo"><b>Venda de terreno</b><span className="sutil" style={{ fontSize: 12.5 }}>soma na guia única</span></div>
          <div className="planilha-rolagem">
            {vendas.length === 0 ? (
              <p className="sutil" style={{ fontSize: 13.5 }}>Nenhuma parcela da venda recebida neste mês.</p>
            ) : (
              vendas.map((x, i) => (
                <div key={i} className="linha">
                  <span>Parcela {x.numero} · {dataBR(x.data).slice(0, 5)}</span>
                  <b>{brl(x.valor)}</b>
                </div>
              ))
            )}
          </div>
          <div className="linha"><span>Recebido</span><b>{brl(vTotal)}</b></div>
          <div className="linha"><span>PIS/COFINS {vendas[0]?.aliq != null ? `(${String(vendas[0].aliq).replace(".", ",")}%)` : ""}{vendas.length > 0 && vendas.every((x) => x.pagoEm) ? " · pago" : ""}</span><b className="texto-atraso">{brl(vImposto)}</b></div>
          {irpj.map((x, i) => (
            <div key={i} className="linha"><span>IRPJ/CSLL {x.referencia}{x.pago_em ? " · pago" : ""}</span><b className="texto-atraso">{brl(Number(x.valor))}</b></div>
          ))}
          {semAliq && <p className="sutil" style={{ fontSize: 12.5, margin: 0 }}>Defina a alíquota em <a href="/vendas" className="link">Venda de terreno</a> (Editar venda).</p>}
        </div>
        <div className="vidro imp-guia-final">
          <span className="rotulo">Guia única a recolher</span>
          <b className="texto-atraso">{brl(t.imposto + vImposto)}</b>
          <span className="sutil">aluguéis {brl(t.imposto)} + terreno {brl(vImposto)} · vence {dataBR(d.vencimentoGuia)}</span>
        </div>
      </div>
    </div>
  );
}
