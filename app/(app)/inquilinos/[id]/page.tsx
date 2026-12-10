import Link from "next/link";
import { contasReembolsadas, valorLocacao } from "@/lib/contas";
import EnviarArquivo from "@/components/EnviarArquivo";
import NovoLaudo from "@/components/NovoLaudo";
import Ver from "@/components/Ver";
import AbasFicha, { Aba, IrParaAba } from "@/components/AbasFicha";
import FotoCapa from "@/components/FotoCapa";
import AjustarFoto from "@/components/AjustarFoto";
import { formatarDoc } from "@/lib/mascaras";
import { alternarContrato, removerDocumento, removerLaudo } from "@/app/actions/inquilinos";
import { linksTemporarios } from "@/lib/arquivos";
import Pendencias, { type Pendencia } from "@/components/Pendencias";
import { brl, dataBR, hojeBR, iniciais, iso, nomeCurto } from "@/lib/formatar";
import { carregarInquilino } from "./carregar";
import ComposicaoBoleto from "@/components/ComposicaoBoleto";
import { contasParaReembolso } from "@/lib/reembolsos";
import LinkInquilino from "@/components/LinkInquilino";
import { urlPortal } from "@/lib/portal";
import { numeroWhatsApp } from "@/lib/financeiro";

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
  const { data: processosRaw } = await supabase.from("processos").select("id, numero, valor_acordado, obs").eq("inquilino_id", inq.id).eq("owner_id", inq.owner_id);
  const processos = (processosRaw ?? []) as any[];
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
    ? await supabase.from("contratos").select("*, inquilinos(id, nome)").eq("imovel_id", imovel.id).eq("owner_id", inq.owner_id).neq("inquilino_id", inq.id)
    : { data: [] as any[] };
  const dividem = (vizinhos ?? []).filter((v: any) => v.ativo && v.inquilinos);
  // contas a pagar que o inquilino pode reembolsar no boleto (condomínio, IPTU…)
  const contasOpcoes = await contasParaReembolso(supabase, inq.owner_id, inq.id, imovel?.id ?? null);
  // valor atualizado do boleto: base + reajuste já aplicado + condomínio/IPTU reembolsados
  const reembolsadas = await contasReembolsadas(supabase, inq.owner_id);
  const mesAtual = { ano: hojeBR().ano, mes: hojeBR().mes };
  const totalBoleto = contrato ? valorLocacao(contrato, reembolsadas, mesAtual) : 0;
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

  // números principais no topo da ficha
  const hojeIso = iso(h.ano, h.mes, h.dia);
  const barra = contrato?.inicio && contrato?.fim
    ? (() => {
        const a = Date.parse(contrato.inicio), b = Date.parse(contrato.fim), agora = Date.parse(hojeIso);
        const dias = Math.round((b - agora) / 86400000);
        return { pct: b > a ? Math.max(0, Math.min(100, ((agora - a) / (b - a)) * 100)) : 100, falta: dias < 0 ? "vencido" : dias <= 60 ? `faltam ${dias} dias` : `faltam ${Math.round(dias / 30.44)} meses`, alerta: dias <= 90 };
      })()
    : null;

  return (
    <div className="ficha-inquilino">
      <p className="ficha-voltar"><Link href="/inquilinos" className="link">← Inquilinos</Link></p>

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
          {contrato && (
            <div className="ficha-numeros">
              <div>
                <span className="sutil">Aluguel</span>
                <IrParaAba id="contrato" className="aluguel-topo-botao" ><b title="Clique para editar a composição do boleto">{brl(totalBoleto)}</b></IrParaAba>
                <small className="aluguel-topo-det">{totalBoleto !== Number(contrato.valor) ? `base ${brl(Number(contrato.valor))} + encargos` : `dia ${contrato.dia_vencimento}`} · <IrParaAba id="contrato" className="link aluguel-topo-editar">editar</IrParaAba></small>
              </div>
              <div className="ficha-numeros-contrato">
                <span className="sutil">Contrato</span>
                <div className={`contrato-barra${barra?.alerta ? " alerta" : ""}`}><span style={{ width: `${barra?.pct ?? 0}%` }} /></div>
                <small>{dataBR(contrato.inicio)} a {contrato.fim ? dataBR(contrato.fim) : "sem data"}{barra ? ` · ${barra.falta}` : ""}</small>
              </div>
              <div><span className="sutil">Caução</span><b>{contrato.caucao_valor != null ? brl(Number(contrato.caucao_valor)) : "—"}</b><small>{contrato.caucao_parcelada ? "parcelada" : " "}</small></div>
              <div><span className="sutil">Pendências</span><b className={pendAbertas.length ? "texto-atraso" : ""}>{pendAbertas.length ? brl(pendAbertas.reduce((t, p) => t + p.valor, 0)) : "nenhuma"}</b><small>{pendAbertas.length ? `${pendAbertas.length} em aberto` : " "}</small></div>
            </div>
          )}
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

      <AbasFicha chave={inq.id}>
        <Aba id="inquilino" titulo="Inquilino" resumo={inq.tipo_pessoa === "pj" ? "pessoa jurídica" : "pessoa física"}>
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
          <LinkInquilino id={inq.id} url={urlPortal(inq.id, inq.portal_versao)} zap={numeroWhatsApp(inq.telefone)} nome={inq.nome} />
        </Aba>

        <Aba id="imovel" titulo="Imóvel" resumo={imovel?.tipo ?? undefined}>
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
                <span key={i}>{i > 0 ? ", " : ""}<Link href={`/inquilinos/${v.inquilinos.id}`} className="link">{v.inquilinos.nome}</Link> ({brl(valorLocacao(v, reembolsadas, mesAtual))})</span>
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
        </Aba>

        {contrato && (
          <Aba id="contrato" titulo="Contrato" resumo={`${brl(totalBoleto)} · dia ${contrato.dia_vencimento}`}>
            <Linha rotulo="Vencimento" valor={`Todo dia ${contrato.dia_vencimento}`} />
            <Linha rotulo="Vigência" valor={`${dataBR(contrato.inicio)} a ${contrato.fim ? dataBR(contrato.fim) : "sem data"}`} />
            <ComposicaoBoleto contratoId={contrato.id} aluguel={Number(contrato.valor)} indice={contrato.indice_reajuste ?? "IGP-M"} reajusteInicial={contrato.reajuste_valor != null ? Number(contrato.reajuste_valor) : null} contas={contasOpcoes}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <Link href={`/inquilinos/${inq.id}/extrato`} className="botao secundario pequeno">Extrato de locação (atrasos e pagamentos)</Link>
              <form action={alternarContrato}>
                <input type="hidden" name="id" value={contrato.id} />
                <input type="hidden" name="ativo" value={String(!contrato.ativo)} />
                <button className="link sutil">{contrato.ativo ? "Encerrar contrato" : "Reativar contrato"}</button>
              </form>
            </div>
            </ComposicaoBoleto>
          </Aba>
        )}

        {contrato && (
          <Aba id="pagamento" titulo="Pagamento" resumo={contrato.forma_pagamento === "transferencia" ? "Transferência" : "Boleto"}>
            <Linha rotulo="Pagamento" valor={contrato.forma_pagamento === "transferencia" ? "Transferência bancária" : "Boleto"} />
            {contrato.forma_pagamento === "transferencia" && <Linha rotulo="Dados para depósito" valor={contrato.dados_bancarios && <span style={{ whiteSpace: "pre-wrap" }}>{contrato.dados_bancarios}</span>} />}
            <Linha rotulo="Multa" valor={contrato.multa_percentual != null ? `${String(contrato.multa_percentual).replace(".", ",")}%` : null} />
            <Linha rotulo="Juros" valor={contrato.juros_percentual_mes != null ? `${String(contrato.juros_percentual_mes).replace(".", ",")}% ao mês` : null} />
            <Linha rotulo="Protesto" valor={contrato.protesto_dias != null ? `após ${contrato.protesto_dias} dias` : null} />
            {contrato.forma_pagamento !== "transferencia" && <Linha rotulo="Enviar boleto" valor={`${contrato.boleto_envio_dias ?? 10} dias antes do vencimento`} />}
          </Aba>
        )}

        {contrato && (
          <Aba id="caucao" titulo="Caução" resumo={contrato.caucao_valor != null ? `${brl(Number(contrato.caucao_valor))}${contrato.caucao_parcelada ? " · parcelada" : ""}` : undefined}>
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
          </Aba>
        )}

        {contrato && (
          <Aba id="documentos" titulo="Contrato e aditivos" resumo={`${documentos.length} ${documentos.length === 1 ? "arquivo" : "arquivos"}`}>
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
          </Aba>
        )}

        {contrato && (
          <Aba id="laudo" titulo="Laudo e observações" resumo={`${laudos.length} ${laudos.length === 1 ? "registro" : "registros"}`}>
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
        </Aba>
      )}
        <Aba id="pendencias"
          titulo="Pendências"
          resumo={pendAbertas.length ? `${pendAbertas.length} em aberto · ${brl(pendAbertas.reduce((t, p) => t + p.valor, 0))}` : pendencias.length ? "tudo quitado" : "nenhuma"}
          alerta={pendAbertas.length > 0}
        >
          <Pendencias inquilinoId={inq.id} lista={pendencias} hoje={iso(h.ano, h.mes, h.dia)} />
        </Aba>
        {processos.length > 0 && (
          <Aba id="judicial" titulo="Judicial" resumo={`${processos.length} ${processos.length === 1 ? "processo" : "processos"}`}>
            <ul className="ficha-lista">
              {processos.map((p: any) => (
                <li key={p.id}>
                  <span className="ficha-item">
                    <Link href={`/judiciais/${p.id}`} className="link-forte">Processo {p.numero}</Link>
                    <span className="sutil">{p.valor_acordado != null ? `Acordo de ${brl(Number(p.valor_acordado))}` : "Sem acordo"}{p.obs ? ` · ${p.obs}` : ""}</span>
                  </span>
                  <Link href={`/judiciais/${p.id}`} className="botao secundario pequeno">Ver parcelas</Link>
                </li>
              ))}
            </ul>
          </Aba>
        )}
      </AbasFicha>
    </div>
  );
}
