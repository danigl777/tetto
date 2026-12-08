import Link from "next/link";
import { chaveMes, nomeDoMes, somarMes, type Mes } from "@/lib/financeiro";

export default function NavMes({ m, base }: { m: Mes; base: string }) {
  return (
    <div className="navegar-mes">
      <Link href={`${base}?mes=${chaveMes(somarMes(m, -1))}`} className="botao secundario pequeno" aria-label="Mês anterior">‹</Link>
      <b>{nomeDoMes(m)}</b>
      <Link href={`${base}?mes=${chaveMes(somarMes(m, 1))}`} className="botao secundario pequeno" aria-label="Próximo mês">›</Link>
    </div>
  );
}
