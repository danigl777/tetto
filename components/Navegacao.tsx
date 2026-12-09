"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icones } from "./Icones";

export const AREAS = [
  { href: "/painel", nome: "Painel", icone: Icones.painel, celular: true },
  { href: "/financeiro", nome: "Financeiro", icone: Icones.financeiro, celular: true },
  { href: "/impostos", nome: "Impostos", icone: Icones.impostos, celular: false },
  { href: "/judiciais", nome: "Judiciais", icone: Icones.judiciais, celular: false },
  { href: "/inquilinos", nome: "Inquilinos", icone: Icones.inquilinos, celular: true },
  { href: "/galpoes", nome: "Galpões", icone: Icones.galpoes, celular: false },
  { href: "/vendas", nome: "Venda de terreno", icone: Icones.terreno, celular: false },
  { href: "/reajustes", nome: "Reajustes", icone: Icones.reajustes, celular: true },
  { href: "/relatorios", nome: "Relatórios", icone: Icones.relatorios, celular: false },
  { href: "/ajustes", nome: "Ajustes", icone: Icones.ajustes, celular: true },
];

export function MenuLateral() {
  const path = usePathname();
  return (
    <nav aria-label="Menu principal">
      {AREAS.map((a) => (
        <Link key={a.href} href={a.href} className={path.startsWith(a.href) ? "ativo" : ""}>
          {a.icone}
          {a.nome}
        </Link>
      ))}
    </nav>
  );
}

export function BarraInferior() {
  const path = usePathname();
  return (
    <nav className="barra-inferior vidro" aria-label="Menu principal">
      {AREAS.filter((a) => a.celular).map((a) => (
        <Link key={a.href} href={a.href} className={path.startsWith(a.href) ? "ativo" : ""}>
          {a.icone}
          {a.nome}
        </Link>
      ))}
    </nav>
  );
}
