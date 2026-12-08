/** Seção que abre e fecha ao clicar (como uma pasta). */
export default function Pasta({ titulo, resumo, children, aberta }: { titulo: string; resumo?: React.ReactNode; children: React.ReactNode; aberta?: boolean }) {
  return (
    <details className="vidro pasta" open={aberta}>
      <summary>
        <span className="pasta-titulo">{titulo}</span>
        {resumo && <span className="pasta-resumo">{resumo}</span>}
        <svg className="pasta-seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="pasta-corpo">{children}</div>
    </details>
  );
}
