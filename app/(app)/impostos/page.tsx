import BaixarCSV from "@/components/BaixarCSV";
import NavMes from "@/components/NavMes";
import { contexto } from "@/lib/db";
import { lerMes } from "@/lib/financeiro";
import { brl, dataBR, hojeBR } from "@/lib/formatar";
import { calcularMes } from "@/lib/relatorio";

const num = (v: number) => v.toFixed(2).replace(".", ",");

export default async function Impostos({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { db, uid } = await contexto();
  const hoje = hojeBR();
  const m = lerMes((await searchParams).mes, { ano: hoje.ano, mes: hoje.mes });
  const d = await calcularMes(db, uid, m);
  const t = d.totais;

  const csv: (string | number)[][] = [
    ["Inquilino", "Imóvel", "Aluguel de", "Data do pagamento", "Valor recebido"],
    ...d.entradas.map((e) => [e.inquilino, e.imovel, e.referencia, dataBR(e.pagamento), num(e.valor)]),
    [],
    ["", "", "", "Total recebido", num(t.entradas)],
    ["", "", "", "PIS (0,65%)", num(t.pis)],
    ["", "", "", "COFINS (3%)", num(t.cofins)],
    ["", "", "", "Total a recolher (3,65%)", num(t.imposto)],
  ];

  return (
    <div className="fin">
      <div className="fin-topo">
        <h1>Impostos</h1>
        <NavMes m={m} base="/impostos" />
        <div className="fin-topo-fim"><BaixarCSV linhas={csv} nome={`impostos-${d.mes}`} /></div>
      </div>

      <div className="resumo-mes">
        <div className="vidro"><span className="rotulo">Locação recebida</span><b>{brl(t.entradas)}</b><span className="sutil">{d.entradas.length} pagamentos no mês</span></div>
        <div className="vidro"><span className="rotulo">PIS 0,65% · COFINS 3%</span><b>{brl(t.pis)} · {brl(t.cofins)}</b><span className="sutil">regime cumulativo</span></div>
        <div className="vidro"><span className="rotulo">PIS/COFINS a recolher</span><b className="texto-atraso">{brl(t.imposto)}</b><span className="sutil">total × 3,65% · guia vence {dataBR(d.vencimentoGuia)}</span></div>
      </div>

      <div className="fin-corpo">
        <div className="vidro aluguel planilha-painel">
          <div className="planilha-topo"><span className="sutil">Aluguéis recebidos em {d.nomeMes.toLowerCase()}, pela data do pagamento</span></div>
          <div className="planilha-rolagem">
            {d.entradas.length === 0 ? (
              <p className="sutil">Nenhum aluguel recebido neste mês. Quando você der baixa num aluguel, ele aparece aqui.</p>
            ) : (
              <table className="tabela planilha">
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
                  <tr><td colSpan={4}><b>Total a recolher (× 0,0365)</b></td><td className="num"><b className="texto-atraso">{brl(t.imposto)}</b></td><td /></tr>
                </tfoot>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
