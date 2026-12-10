"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icones } from "./Icones";

export const AREAS = [
  { href: "/painel", nome: "Painel", icone: Icones.painel, celular: true },
  { href: "/financeiro", nome: "Financeiro", icone: Icones.financeiro, celular: true },
  { href: "/impostos", nome: "Impostos", icone: Icones.impostos, celular: true },
  { href: "/judiciais", nome: "Judiciais", icone: Icones.judiciais, celular: false },
  { href: "/inquilinos", nome: "Inquilinos", icone: Icones.inquilinos, celular: true },
  { href: "/galpoes", nome: "Galpões", icone: Icones.galpoes, celular: false },
  { href: "/vendas", nome: "Venda de terreno", icone: Icones.terreno, celular: false },
  { href: "/reajustes", nome: "Reajustes", icone: Icones.reajustes, celular: false },
  { href: "/relatorios", nome: "Relatórios", icone: Icones.relatorios, celular: false },
  { href: "/ajustes", nome: "Ajustes", icone: Icones.ajustes, celular: false },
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

const iconeMais = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></svg>
);

export function BarraInferior() {
  const path = usePathname();
  const [aberto, setAberto] = useState(false);
  useEffect(() => setAberto(false), [path]);
  const principais = AREAS.filter((a) => a.celular);
  const noMais = !principais.some((a) => path.startsWith(a.href));
  return (
    <>
      {aberto && (
        <div className="menu-mais-fundo" onClick={() => setAberto(false)}>
          <nav className="menu-mais vidro" aria-label="Todas as seções" onClick={(e) => e.stopPropagation()}>
            {AREAS.map((a) => (
              <Link key={a.href} href={a.href} className={path.startsWith(a.href) ? "ativo" : ""} onClick={() => setAberto(false)}>
                {a.icone}
                <span>{a.nome}</span>
              </Link>
            ))}
          </nav>
        </div>
      )}
      <nav className="barra-inferior vidro" aria-label="Menu principal">
        {principais.map((a) => (
          <Link key={a.href} href={a.href} className={path.startsWith(a.href) && !aberto ? "ativo" : ""}>
            {a.icone}
            {a.nome}
          </Link>
        ))}
        <button type="button" className={aberto || noMais ? "ativo" : ""} aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
          {iconeMais}
          Mais
        </button>
      </nav>
    </>
  );
}
