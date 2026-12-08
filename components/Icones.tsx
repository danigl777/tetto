const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const Icones = {
  painel: (
    <svg viewBox="0 0 24 24" {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></svg>
  ),
  inquilinos: (
    <svg viewBox="0 0 24 24" {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><circle cx="17" cy="7" r="2.6" /><path d="M17 12.5c2.4 0 4 1.5 4.6 4" /></svg>
  ),
  visao: (
    <svg viewBox="0 0 24 24" {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M3 14h18M9 9v11M15 9v11" /></svg>
  ),
  galpoes: (
    <svg viewBox="0 0 24 24" {...p}><path d="M2.5 10 12 4l9.5 6" /><path d="M4.5 9v11.5h15V9" /><path d="M8 20.5v-7h8v7M8 16.5h8" /></svg>
  ),
  terreno: (
    <svg viewBox="0 0 24 24" {...p}><path d="M3 20h18" /><path d="M5 20l3-9 4 4 3-6 4 11" /><path d="M15 4v5M15 4h4l-1 1.5L19 7h-4" /></svg>
  ),
  financeiro: (
    <svg viewBox="0 0 24 24" {...p}><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
  ),
  judiciais: (
    <svg viewBox="0 0 24 24" {...p}><path d="M12 4v16M7 20h10M5 7h14" /><path d="M5 7l-3 6a3 3 0 0 0 6 0L5 7zM19 7l-3 6a3 3 0 0 0 6 0l-3-6z" /></svg>
  ),
  reajustes: (
    <svg viewBox="0 0 24 24" {...p}><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg>
  ),
  proprietario: (
    <svg viewBox="0 0 24 24" {...p}><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="11" r="2.3" /><path d="M5.8 16.2c.6-1.7 1.8-2.6 3.2-2.6s2.6.9 3.2 2.6" /><path d="M14.5 10h4M14.5 13.5h3" /></svg>
  ),
  impostos: (
    <svg viewBox="0 0 24 24" {...p}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h2M13 12h2M9 16h2M13 16h2" /></svg>
  ),
  relatorios: (
    <svg viewBox="0 0 24 24" {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 17v-3M12 17v-5M15 17v-2" /></svg>
  ),
  ajustes: (
    <svg viewBox="0 0 24 24" {...p}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
  ),
  alerta: (
    <svg viewBox="0 0 24 24" {...p} width="22" height="22"><path d="M12 3 2 20h20L12 3z" /><path d="M12 10v4M12 17h.01" /></svg>
  ),
};
