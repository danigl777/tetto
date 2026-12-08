import type { Metadata, Viewport } from "next";
import { Fraunces } from "next/font/google";
import "./globals.css";
import RegistrarSW from "@/components/RegistrarSW";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });

export const metadata: Metadata = {
  title: "tetto.",
  description: "Administração de imóveis alugados",
  appleWebApp: { capable: true, title: "tetto.", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#111111",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Mostra a abertura preta só uma vez por sessão (ao abrir o app).
const scriptAbertura = `try{if(sessionStorage.getItem('tetto-abertura')){document.documentElement.classList.add('sem-abertura')}else{sessionStorage.setItem('tetto-abertura','1')}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={fraunces.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptAbertura }} />
      </head>
      <body>
        <div id="abertura" aria-hidden="true">
          <div className="logo abertura-logo">tetto<span className="ponto">.</span></div>
        </div>
        {children}
        <RegistrarSW />
      </body>
    </html>
  );
}
