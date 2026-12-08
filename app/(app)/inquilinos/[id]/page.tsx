import Link from "next/link";
import EnviarArquivo from "@/components/EnviarArquivo";
import NovoLaudo from "@/components/NovoLaudo";
import Ver from "@/components/Ver";
import Pasta from "@/components/Pasta";
import FotoCapa from "@/components/FotoCapa";
import AjustarFoto from "@/components/AjustarFoto";
import { formatarDoc } from "@/lib/mascaras";
import { alternarContrato, removerDocumento, removerLaudo } from "@/app/actions/inquilinos";
import { linksTemporarios } from "@/lib/arquivos";
import Pendencias, { type Pendencia } from "@/components/Pendencias";
import { brl, dataBR, hojeBR, iniciais, iso, nomeCurto } from "@/lib/formatar";
import { carregarInquilino } from "./carregar";

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="linha-dado">
      <span className="sutil">{rotulo}</span>
      <span>{valor || "—"}</span>
    </div>
  );
}

const tituloLaudo = (t: string, data: string) => (t === "laudo_entrada" ? "Laudo de entrada assinado" : `Observação · ${dataBR(data)}`);

export default async function DetalheInquilino({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, inq, imovel, contrato } = await carregarInquilino(id);

  const documentos = ((contrato?.contrato_documentos ?? []) as any[]).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const laudos = ((contrato?.laudos ?? []) as any[]).sort(
    (a, b) => (a.tipo === "laudo_entrada" ? -1 : 0) - (b.tipo === "laudo_entrada" ? -1 : 0) || b.data.localeCompare(a.data),
  );
  // pendências de antes do app (sem a migração 012, a lista fica vazia)
  const { data: pendRaw } = await supabase.from("pendencias").select("*").eq("inquilino_id", inq.id).eq("owner_id", inq.owner_id).order("vencimento", { nullsFirst: false });
  const links = await linksTemporarios(supabase, [
    imovel?.foto_path,
    imovel?.planta_path,
    imovel?.habite_se_path,
    imovel?.alvara_path,
    ...((pendRaw ?? []) as any[]).map((p) => p.comprovante_path),
    contrato?.caucao_comprovante_path,
    ...((contrato?.caucao_parcelas ?? []) as any[]).map((p) => p.comprovante),
    ...documentos.map((d) => d.arquivo_path),
    ...laudos.flatMap((l) => l.fotos ?? []),
  ]);
  const foto = imovel?.foto_path ? links[imovel.foto_path] : null;
  // outros inquilinos no mesmo imóvel (imóvel dividido)
  const { data: vizinhos } = imovel
    ? await supabase.from("contratos").select("valor, ativo, inquilinos(id, nome)").eq("imovel_id", imovel.id).eq("owner_id", inq.owner_id).neq("inquilino_id", inq.id)
    : { data: [] as any[] };
  const dividem = (vizinhos ?? []).filter((v: any) => v.ativo && v.inquilinos);
  const pendencias: Pendencia[] = ((pendRaw ?? []) as any[])
    .map((p) => ({
      id: p.id,
      descricao: p.descricao,
      vencimento: p.vencimento,
      valor: Number(p.valor),
      protestado: !!p.protestado,
      obs: p.obs,
      pagoEm: p.pago_em,
      valorPago: p.valor_pago != null ? Number(p.valor_pago) : null,
      comprovanteUrl: p.comprovante_path ? links[p.comprovante_path] ?? null : null,
    }))
    .sort((a, b) => Number(!!a.pagoEm) - Number(!!b.pagoEm));
  const pendAbertas = pendencias.filter((p) => !p.pagoEm);
  const h = hojeBR();
  const whatsapp = inq.telefone ? `https://wa.me/55${String(inq.telefone).replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "")}` : null;

  return (
    <>
      <p style={{ margin: "0 0 8px" }}><Link href="/inquilinos" className="link">← Inquilinos</Link></p>

      <header className="vidro cabecalho-inquilino">
        <div className="capa-mini">
          {foto ? (
            <FotoCapa src={foto} e={{ x: Number(imovel?.foto_pos_x ?? 50), y: Number(imovel?.foto_pos_y ?? 50), zoom: Number(imovel?.foto_zoom ?? 1) }} />
          ) : (
            <span className="capa-iniciais">{iniciais(inq.nome)}</span>
          )}
        </div>
        <div className="cabecalho-info">
          <h1 title={inq.nome}>{nomeCurto(inq.nome, 34)}</h1>
          <p className="sutil">
            {imovel?.nome ?? "Sem imóvel"}
            {imovel?.tipo ? ` · ${imovel.tipo}` : ""}
            {contrato && !contrato.ativo ? " · contrato encerrado" : ""}
          </p>
          <div className="cabecalho-acoes">
            <Link href={`/inquilinos/${inq.id}/editar`} className="botao pequeno">Editar dados</Link>
            {imovel && (
              <>
                <EnviarArquivo tipo="foto_imovel" alvoId={imovel.id} rotulo={foto ? "Trocar foto" : "Adicionar foto"} aceita="image/*" />
                {foto && (
                  <AjustarFoto
                    imovelId={imovel.id}
                    src={foto}
                    inicial={{ x: Number(imovel.foto_pos_x ?? 50), y: Number(imovel.foto_pos_y ?? 50), zoom: Number(imovel.foto_zoom ?? 1) }}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <div className="pastas">
        <div className="pastas-col">
        <Pasta titulo={inq.tipo_pessoa === "pj" ? "Inquilino · pessoa jurídica" : "Inquilino · pessoa física"} resumo={inq.documento && formatarDoc(inq.documento, inq.tipo_pessoa === "pj" ? "cnpj" : "cpf")}>
          <Linha rotulo={inq.tipo_pessoa === "pj" ? "CNPJ" : "CPF"} valor={inq.documento && formatarDoc(inq.documento, inq.tipo_pessoa === "pj" ? "cnpj" : "cpf")} />
          {inq.tipo_pessoa === "pj" && (
            <>
              <Linha rotulo="Representante" valor={inq.rep_nome} />
              <Linha rotulo="CPF do representante" valor={inq.rep_cpf && formatarDoc(inq.rep_cpf, "cpf")} />
              <Linha rotulo="Endereço do representante" valor={inq.rep_endereco} />
            </>
          )}
          <Linha rotulo="Telefone" valor={inq.telefone && (whatsapp ? <a href={whatsapp} target="_blank" rel="noreferrer">{inq.telefone}</a> : inq.telefone)} />
          <Linha rotulo="E-mail" valor={inq.email && <a href={`mailto:${inq.email}`}>{inq.email}</a>} />
        </Pasta>

        {contrato && (
          <Pasta titulo="Contrato" resumo={`${brl(Number(contrato.valor))} · dia ${contrato.dia_vencimento}`}>
            <Linha rotulo="Aluguel" valor={brl(Number(contrato.valor))} />
            <Linha rotulo="Vencimento" valor={`Todo dia ${contrato.dia_vencimento}`} />
            <Linha rotulo="Vigência" valor={`${dataBR(contrato.inicio)} a ${contrato.fim ? dataBR(contrato.fim) : "sem data"}`} />
            {contrato.primeiro_aluguel && <Linha rotulo="Primeiro aluguel" valor={`vence em ${dataBR(contrato.primeiro_aluguel)} (carência até lá)`} />}
            <Linha rotulo="Reajuste" valor={contrato.indice_reajuste} />
            <div style={{ marginTop: 12 }}><Link href={`/inquilinos/${inq.id}/extrato`} className="botao secundario pequeno">Extrato de locação (atrasos e pagamentos)</Link></div>
            <form action={alternarContrato} style={{ marginTop: 14 }}>
              <input type="hidden" name="id" value={contrato.id} />
              <input type="hidden" name="ativo" value={String(!contrato.ativo)} />
              <button className="link sutil">{contrato.ativo ? "Encerrar contrato" : "Reativar contrato"}</button>
            </form>
          </Pasta>
        )}

        {contrato && (
          <Pasta titulo="Caução" resumo={contrato.caucao_valor != null ? `${brl(Number(contrato.caucao_valor))}${contrato.caucao_parcelada ? " · parcelada" : ""}` : undefined}>
            {contrato.caucao_parcelada ? (
              <Linha
                rotulo={`Caução parcelada (${brl(Number(contrato.caucao_valor ?? 0))})`}
                valor={
                  <span>
                    {(contrato.caucao_parcelas ?? []).map((p: any, i: number) => (
                      <span key={i} style={{ display: "block" }}>
                        {i + 1}ª {brl(Number(p.valor))}{p.data ? ` · paga em ${dataBR(p.data)}` : ""}
                        {p.comprovante && links[p.comprovante] && <> · <Ver href={links[p.comprovante]} titulo={`Comprovante da ${i + 1}ª parcela da caução`}>comprovante</Ver></>}
                      </span>
                    ))}
                  </span>
                }
              />
            ) : (
              <Linha
                rotulo="Caução"
                valor={
                  contrato.caucao_valor != null ? (
                    <span>
                      {brl(Number(contrato.caucao_valor))}{contrato.caucao_data ? ` · paga em ${dataBR(contrato.caucao_data)}` : ""}
                      {contrato.caucao_comprovante_path && links[contrato.caucao_comprovante_path] && <> · <Ver href={links[contrato.caucao_comprovante_path]} titulo="Comprovante da caução">comprovante</Ver></>}
                    </span>
                  ) : null
                }
              />
            )}
          </Pasta>
        )}

        {contrato && (
          <Pasta titulo="Laudo de entrada e observações" resumo={`${laudos.length} ${laudos.length === 1 ? "registro" : "registros"}`}>
          {laudos.length === 0 && <p className="sutil">Nada registrado ainda.</p>}
          {laudos.map((l) => (
            <article key={l.id} className="registro">
              <div className="topo-acoes">
                <b>{tituloLaudo(l.tipo, l.data)}</b>
                <form action={removerLaudo}>
                  <input type="hidden" name="id" value={l.id} />
                  <button className="link sutil">Remover</button>
                </form>
              </div>
              {l.texto && <p style={{ whiteSpace: "pre-wrap" }}>{l.texto}</p>}
              {l.fotos?.length > 0 && (
                <div className="miniaturas">
                  {l.fotos.map((f: string) =>
                    f.toLowerCase().endsWith(".pdf") ? (
                      <Ver key={f} href={links[f]} titulo={tituloLaudo(l.tipo, l.data)} className="botao secundario pequeno">Abrir PDF</Ver>
                    ) : (
                      <Ver key={f} href={links[f]} titulo={tituloLaudo(l.tipo, l.data)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={links[f]} alt="Arquivo do laudo" />
                      </Ver>
                    ),
                  )}
                </div>
              )}
            </article>
          ))}
          <NovoLaudo contratoId={contrato.id} temLaudo={laudos.some((l) => l.tipo === "laudo_entrada")} />
        </Pasta>
      )}
        </div>
        <div className="pastas-col">
        <Pasta titulo="Imóvel" resumo={imovel?.tipo ?? undefined}>
          <Linha rotulo="Endereço" valor={imovel?.endereco} />
          <Linha
            rotulo="IPTU"
            valor={
              imovel?.iptu || imovel?.site_prefeitura ? (
                <span>
                  {imovel?.iptu ?? ""}
                  {imovel?.site_prefeitura && (
                    <>
                      {imovel?.iptu ? " · " : ""}
                      <a href={imovel.site_prefeitura} target="_blank" rel="noreferrer">site da prefeitura</a>
                    </>
                  )}
                </span>
              ) : null
            }
          />
          <Linha
            rotulo="Condomínio"
            valor={imovel?.em_condominio || imovel?.site_condominio ? (imovel?.site_condominio ? <a href={imovel.site_condominio} target="_blank" rel="noreferrer">Sim · abrir site</a> : "Sim") : "Não"}
          />
          {dividem.length > 0 && (
            <Linha
              rotulo="Dividido com"
              valor={dividem.map((v: any, i: number) => (
                <span key={i}>{i > 0 ? ", " : ""}<Link href={`/inquilinos/${v.inquilinos.id}`} className="link">{v.inquilinos.nome}</Link> ({brl(Number(v.valor))})</span>
              ))}
            />
          )}
          <Linha
            rotulo="Documentos"
            valor={
              imovel?.planta_path || imovel?.habite_se_path || imovel?.alvara_path ? (
                <span className="docs-imovel">
                  {imovel?.planta_path && <Ver href={links[imovel.planta_path]} titulo="Planta do imóvel">Planta</Ver>}
                  {imovel?.habite_se_path && <Ver href={links[imovel.habite_se_path]} titulo="Habite-se">Habite-se</Ver>}
                  {imovel?.alvara_path && <Ver href={links[imovel.alvara_path]} titulo="Alvará">Alvará</Ver>}
                </span>
              ) : null
            }
          />
          {imovel && (
            <div className="botoes-linha" style={{ marginTop: 10 }}>
              <EnviarArquivo tipo="planta_imovel" alvoId={imovel.id} rotulo={imovel.planta_path ? "Trocar planta" : "+ Planta"} aceita="application/pdf,image/*" />
              <EnviarArquivo tipo="habite_se" alvoId={imovel.id} rotulo={imovel.habite_se_path ? "Trocar habite-se" : "+ Habite-se"} aceita="application/pdf,image/*" />
              <EnviarArquivo tipo="alvara" alvoId={imovel.id} rotulo={imovel.alvara_path ? "Trocar alvará" : "+ Alvará"} aceita="application/pdf,image/*" />
            </div>
          )}
          {imovel && <p style={{ margin: "10px 0 0" }}><Link href={`/galpoes/${imovel.id}`} className="link">Abrir ficha do galpão →</Link></p>}
        </Pasta>

        {contrato && (
          <Pasta titulo="Pagamento e atraso" resumo={contrato.forma_pagamento === "transferencia" ? "Transferência" : "Boleto"}>
            <Linha rotulo="Pagamento" valor={contrato.forma_pagamento === "transferencia" ? "Transferência bancária" : "Boleto"} />
            {contrato.forma_pagamento === "transferencia" && <Linha rotulo="Dados para depósito" valor={contrato.dados_bancarios && <span style={{ whiteSpace: "pre-wrap" }}>{contrato.dados_bancarios}</span>} />}
            <Linha rotulo="Multa" valor={contrato.multa_percentual != null ? `${String(contrato.multa_percentual).replace(".", ",")}%` : null} />
            <Linha rotulo="Juros" valor={contrato.juros_percentual_mes != null ? `${String(contrato.juros_percentual_mes).replace(".", ",")}% ao mês` : null} />
            <Linha rotulo="Protesto" valor={contrato.protesto_dias != null ? `após ${contrato.protesto_dias} dias` : null} />
            {contrato.forma_pagamento !== "transferencia" && <Linha rotulo="Enviar boleto" valor={`${contrato.boleto_envio_dias ?? 10} dias antes do vencimento`} />}
          </Pasta>
        )}

        {contrato && (
          <Pasta titulo="Contrato e aditivos" resumo={`${documentos.length} ${documentos.length === 1 ? "arquivo" : "arquivos"}`}>
            {documentos.length === 0 && <p className="sutil">Nenhum documento anexado.</p>}
            <ul className="lista-docs">
              {documentos.map((d) => (
                <li key={d.id}>
                  <Ver href={links[d.arquivo_path]} titulo={d.nome ?? "Documento"}>
                    {d.tipo === "contrato" ? "Contrato" : "Aditivo"} · {d.nome ?? "arquivo"}
                  </Ver>
                  <form action={removerDocumento}>
                    <input type="hidden" name="id" value={d.id} />
                    <button className="link sutil" aria-label="Remover documento">Remover</button>
                  </form>
                </li>
              ))}
            </ul>
            <div className="botoes-linha">
              <EnviarArquivo tipo="contrato" alvoId={contrato.id} rotulo="+ Contrato" aceita="application/pdf,image/*" />
              <EnviarArquivo tipo="aditivo" alvoId={contrato.id} rotulo="+ Aditivo" aceita="application/pdf,image/*" />
            </div>
          </Pasta>
        )}

        <Pasta
          titulo="Pendências anteriores"
          resumo={pendAbertas.length ? `${pendAbertas.length} em aberto · ${brl(pendAbertas.reduce((t, p) => t + p.valor, 0))}` : pendencias.length ? "tudo quitado" : "nenhuma"}
          aberta={pendAbertas.length > 0}
        >
          <Pendencias inquilinoId={inq.id} lista={pendencias} hoje={iso(h.ano, h.mes, h.dia)} />
        </Pasta>
        </div>
      </div>
    </>
  );
}
