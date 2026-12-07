import type { Metadata, Viewport } from "next";
import { Fraunces } from "next/font/google";
import "./globals.css";
import RegistrarSW from "@/components/RegistrarSW";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });

export const metadata: Metadata = {
  title: "tetto.",
  description: "Administração de imóveis alugados",
  appleWebApp: { capable: true, title: "tetto.", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f2f2f2",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={fraunces.variable}>
      <body>
        {children}
        <RegistrarSW />
      </body>
    </html>
  );
}
