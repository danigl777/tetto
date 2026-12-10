import type { Metadata } from "next";
import Logo from "@/components/Logo";
import NavPortal from "@/components/portal/NavPortal";
import { carregarPortal } from "@/lib/portalDados";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sua locação · tetto", robots: { index: false, follow: false } };

export default async function LayoutPortal({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { inq, locadora, imovel } = await carregarPortal(token);
  return (
    <div className="app portal-app">
      <aside className="lateral vidro">
        <div>
          <Logo />
          <div className="sutil ola-menu" style={{ marginTop: 8 }}>Olá, {inq.nome}!</div>
        </div>
        <NavPortal token={token} />
        <div className="fim portal-fim">
          <span className="sutil">{imovel?.nome ?? ""}</span>
          <span className="sutil">Locador: {locadora}</span>
        </div>
      </aside>
      <main className="conteudo">{children}</main>
      <NavPortal token={token} barra />
    </div>
  );
}
