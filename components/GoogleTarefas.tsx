"use client";

import { useState } from "react";

const script = (link: string) => `// tetto → Google Tarefas (aparece no Google Agenda com caixinha para marcar)
const LINK = "${link}";

function sincronizarTetto() {
  const r = JSON.parse(UrlFetchApp.fetch(LINK).getContentText());
  let lista = (Tasks.Tasklists.list().items || []).find((l) => l.title === "tetto");
  if (!lista) lista = Tasks.Tasklists.insert({ title: "tetto" });
  const existentes = {};
  let pagina;
  do {
    const p = Tasks.Tasks.list(lista.id, { showCompleted: true, showHidden: true, maxResults: 100, pageToken: pagina });
    (p.items || []).forEach((t) => {
      const m = /\\[tetto:([^\\]]+)\\]/.exec(t.notes || "");
      if (m) existentes[m[1]] = t;
    });
    pagina = p.nextPageToken;
  } while (pagina);
  r.tarefas.forEach((t) => {
    const ja = existentes[t.id];
    if (!ja) {
      if (t.feito) return;
      Tasks.Tasks.insert({ title: t.titulo, notes: t.notas + "\\n[tetto:" + t.id + "]", due: t.data + "T12:00:00.000Z" }, lista.id);
    } else if (t.feito && ja.status !== "completed") {
      Tasks.Tasks.patch({ status: "completed" }, lista.id, ja.id);
    }
  });
}

// Rode esta função UMA vez: ela cria as tarefas agora e depois atualiza sozinha a cada 6 horas.
function instalar() {
  ScriptApp.getProjectTriggers().forEach((g) => ScriptApp.deleteTrigger(g));
  ScriptApp.newTrigger("sincronizarTetto").timeBased().everyHours(6).create();
  sincronizarTetto();
}
`;

export default function GoogleTarefas({ link }: { link: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    await navigator.clipboard.writeText(script(link));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };
  return (
    <>
      <p className="sutil ajuste-txt">Tarefas com caixinha no seu Google Agenda: enviar boleto 10 dias antes, contas no vencimento e aviso de reajuste 60 dias antes.</p>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="botao secundario pequeno" onClick={copiar}>{copiado ? "✓ Copiado" : "Copiar código para o Google"}</button>
        <details className="gt-passos">
          <summary className="link sutil">Como configurar</summary>
          <ol>
            <li>Toque em “Copiar código para o Google”.</li>
            <li>No computador, abra <a className="link" href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer">script.google.com</a> (com a sua conta Google).</li>
            <li>Apague o que estiver escrito e cole o código.</li>
            <li>À esquerda, em “Serviços”, clique em <b>+</b>, escolha <b>Google Tasks API</b> e clique em Adicionar.</li>
            <li>No alto, escolha a função <b>instalar</b> e clique em <b>Executar</b>. Autorize com a sua conta (em “avançado”, clique para continuar).</li>
          </ol>
          <p className="sutil">Pronto: as tarefas aparecem na lista “tetto”, no Google Agenda. Quando você dá baixa no app (boleto enviado, conta paga), a tarefa se marca sozinha.</p>
        </details>
      </div>
    </>
  );
}
