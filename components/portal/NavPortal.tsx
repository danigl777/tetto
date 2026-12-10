"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const ICONES = {
  aluguel: <svg viewBox="0 0 24 24" {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></svg>,
  documentos: <svg viewBox="0 0 24 24" {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h6" /></svg>,
  contrato: <svg viewBox="0 0 24 24" {...p}><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4" /><path d="M9 12h7M9 16h4" /><path d="M14.5 19.5l1.5-1.5 2 2" /></svg>,
  contas: <svg viewBox="0 0 24 24" {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18" /><path d="M7 15h4" /></svg>,
  relatorio: <svg viewBox="0 0 24 24" {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
};
const ITENS = [
  { sufixo: "", nome: "Aluguel", icone: ICONES.aluguel },
  { sufixo: "/contas", nome: "Contas", icone: ICONES.contas },
  { sufixo: "/contrato", nome: "Contrato", icone: ICONES.contrato },
  { sufixo: "/documentos", nome: "Documentos", icone: ICONES.documentos },
  { sufixo: "/relatorio", nome: "Relatório", icone: ICONES.relatorio },
];

export default function NavPortal({ token, barra }: { token: string; barra?: boolean }) {
  const path = usePathname();
  const base = `/i/${token}`;
  const ativo = (s: string) => (s === "" ? path === base : path.startsWith(base + s));
  return (
    <nav className={barra ? "barra-inferior barra-portal vidro" : undefined} aria-label="Menu do inquilino">
      {ITENS.map((it) => (
        <Link key={it.nome} href={base + it.sufixo} className={ativo(it.sufixo) ? "ativo" : ""}>
          {it.icone}
          {it.nome}
        </Link>
      ))}
    </nav>
  );
}
