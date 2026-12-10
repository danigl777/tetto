import Ver from "@/components/Ver";
import { linksTemporarios } from "@/lib/arquivos";
import { dataBR } from "@/lib/formatar";
import { carregarPortal } from "@/lib/portalDados";

/** Documentos do inquilino: laudos com fotos e documentos do imóvel (alvará, planta, habite-se). */
export default async function DocumentosInquilino({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { db, contrato, imovel } = await carregarPortal(token);
  const laudos = ((contrato?.laudos ?? []) as any[]).sort((a, b) => (a.tipo === "laudo_entrada" ? -1 : 0) - (b.tipo === "laudo_entrada" ? -1 : 0) || b.data.localeCompare(a.data));
  const docsImovel = [
    { nome: "Alvará", path: imovel?.alvara_path },
    { nome: "Planta", path: imovel?.planta_path },
    { nome: "Habite-se", path: imovel?.habite_se_path },
  ];
  const links = await linksTemporarios(db, [...laudos.flatMap((l) => l.fotos ?? []), ...docsImovel.map((x) => x.path)]);

  return (
    <div className="portal-tela">
      <h1 className="portal-h1">Documentos</h1>
      <div className="portal-docs-grade">
        <section className="vidro portal-cartao portal-rola">
          <span className="rotulo">Laudos e vistorias</span>
          <div className="portal-rola-corpo">
            {laudos.length === 0 ? (
              <p className="sutil">Nenhum laudo ainda.</p>
            ) : (
              <div className="portal-laudos">
                {laudos.map((l) => (
                  <div key={l.id} className="portal-laudo">
                    <b>{l.tipo === "laudo_entrada" ? "Laudo de entrada" : "Observação"} · {dataBR(l.data)}</b>
                    {l.texto && <p className="sutil" style={{ margin: "2px 0 6px", whiteSpace: "pre-wrap" }}>{l.texto}</p>}
                    {(l.fotos ?? []).length > 0 && (
                      <div className="portal-fotos">
                        {(l.fotos as string[]).map((f) =>
                          links[f] ? (
                            <a key={f} href={links[f]} target="_blank" rel="noreferrer">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={links[f]} alt="Foto do laudo" loading="lazy" />
                            </a>
                          ) : null,
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        <section className="vidro portal-cartao">
          <span className="rotulo">Documentos do imóvel</span>
          {docsImovel.map((x) => (
            <div key={x.nome} className="linha-dado">
              <span className="sutil">{x.nome}</span>
              <span>{x.path && links[x.path] ? <Ver href={links[x.path]} titulo={x.nome}>abrir</Ver> : <span className="sutil">não anexado</span>}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
