"use client";

/** Botão que monta um arquivo .csv (abre no Excel em português) a partir de linhas prontas. */
export default function BaixarCSV({ linhas, nome, rotulo = "Baixar planilha (Excel)" }: { linhas: (string | number)[][]; nome: string; rotulo?: string }) {
  function baixar() {
    const esc = (c: string | number) => `"${String(c).replace(/"/g, '""')}"`;
    const csv = "﻿" + linhas.map((l) => l.map(esc).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${nome}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <button type="button" className="botao secundario pequeno" onClick={baixar}>{rotulo}</button>;
}
