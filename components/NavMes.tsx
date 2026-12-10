import Link from "next/link";
import { antesDoApp, chaveMes, nomeDoMes, somarMes, type Mes } from "@/lib/financeiro";
import { hojeBR } from "@/lib/formatar";

export default function NavMes({ m, base }: { m: Mes; base: string }) {
  const hoje = hojeBR();
  const fora = chaveMes(m) !== chaveMes({ ano: hoje.ano, mes: hoje.mes });
  return (
    <>
      <div className="navegar-mes">
        {antesDoApp(somarMes(m, -1)) ? <span className="botao secundario pequeno nav-off" aria-hidden>‹</span> : <Link href={`${base}?mes=${chaveMes(somarMes(m, -1))}`} className="botao secundario pequeno" aria-label="Mês anterior">‹</Link>}
        <b>{nomeDoMes(m)}</b>
        <Link href={`${base}?mes=${chaveMes(somarMes(m, 1))}`} className="botao secundario pequeno" aria-label="Próximo mês">›</Link>
      </div>
      {fora && <Link href={base} className="mes-atual">↺ Voltar para o mês atual</Link>}
    </>
  );
}
