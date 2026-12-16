import { linksTemporarios } from "@/lib/arquivos";
import Link from "next/link";
import Logo from "@/components/Logo";
import ListaAvisos, { type Aviso } from "@/components/ListaAvisos";
import { NovaConta } from "@/components/FormConta";
import VisaoGeral from "@/components/VisaoGeral";
import { parcelasDoMes } from "@/lib/judiciais";
import { estimativa, proximoReajuste, resumoEstimativa, variacoes } from "@/lib/reajustes";
import { contexto } from "@/lib/db";
import { contaNoMes, encargosNoMes, parcelaNoMes, somaEncargos, vencimentoContaNoMes, valorLocacao } from "@/lib/contas";
import { brl, dataBR, dataLonga, diasNoMes, hojeBR, iso, mesAno, nomeCurto, nomeMes, saudacao } from "@/lib/formatar";

type Linha = {
  id: string;
  inquilino: string;
  imovel: string;
  valor: number;
  dia: number;
  situacao: "pago" | "atrasado" | "aberto" | "carencia";
  primeiro?: string;
  href?: string;
};

function Pastas({ geral }: { geral: boolean }) {
  return (
    <div className="mini-abas painel-pastas">
      <Link href="/painel" className={geral ? "" : "ativo"}>Aluguéis e avisos</Link>
      <Link href="/painel?ver=geral" className={geral ? "ativo" : ""}>Visão geral</Link>
    </div>
  );
}

export default async function Painel({ searchParams }: { searchParams: Promise<{ ver?: string; de?: string }> }) {
  const sp = await searchParams;
  if (sp.ver === "geral") {
    return (
      <div className="painel-tela">
        <div className="saudacao">
          <Logo />
          <h1>{saudacao()}</h1>
          <p className="sutil">{dataLonga()}</p>
          <Pastas geral />
        </div>
        <VisaoGeral deParam={sp.de} base="/painel?ver=geral" />
      </div>
    );
  }
  const { db: supabase, uid } = await contexto();
  const hoje = hojeBR();
  const hojeIso = iso(hoje.ano, hoje.mes, hoje.dia);
  const referencia = iso(hoje.ano, hoje.mes, 1);

  // select("*") continua funcionando mesmo se uma migração nova ainda não tiver sido rodada
  const [{ data: contratos }, { data: boletos }, { data: contasMes }, { data: pagasMes, error: erroContas }, { data: resolvidos }, { data: galpoes }, { data: pendAbertas }] = await Promise.all([
    supabase.from("contratos").select("*, inquilinos(nome), imoveis(nome)").eq("owner_id", uid).eq("ativo", true).order("dia_vencimento"),
    supabase.from("boletos").select("id, contrato_id, situacao, vencimento, valor, pdf_path, enviado_em, baixas(valor_pago)").eq("owner_id", uid).eq("referencia", referencia),
    supabase.from("contas").select("*, inquilinos(nome)").eq("owner_id", uid),
    supabase.from("contas_pagamentos").select("conta_id").eq("owner_id", uid).eq("referencia", referencia),
    supabase.from("avisos_resolvidos").select("chave").eq("owner_id", uid),
    supabase.from("imoveis").select("id, nome, endereco").eq("owner_id", uid).order("nome"),
    // pendências de antes do app ainda não quitadas (sem a migração 012, vem vazio)
    supabase.from("pendencias").select("id, inquilino_id, descricao, valor, protestado, inquilinos(nome)").eq("owner_id", uid).is("pago_em", null),
  ]);
  const nomeGalpao = new Map<string, string>((galpoes ?? []).map((g: any) => [g.id, g.nome]));
  // galpões para o botão "+ Novo lembrete" (o lembrete é uma conta com aviso no painel)
  const listaGalpoes = (galpoes ?? []).map((g: any) => {
    const ct: any = (contratos ?? []).find((c: any) => c.imovel_id === g.id && c.inquilinos);
    return { id: g.id, nome: g.nome, endereco: g.endereco, inquilino: ct ? { id: ct.inquilino_id, nome: ct.inquilinos.nome } : null };
  });
  // o que vence hoje: contas e aluguéis
  type DoDia = { id: string; tipo: "conta" | "aluguel"; nome: string; detalhe: string; valor: number; pago: boolean; href: string };
  const doDia: DoDia[] = [];
  // relatório do mês que acabou: avisa até ser conferido e aprovado (sem a migração 010, não avisa)
  const mesPassado = hoje.mes === 1 ? { ano: hoje.ano - 1, mes: 12 } : { ano: hoje.ano, mes: hoje.mes - 1 };
  const { data: relPassado, error: semRel } = await supabase
    .from("relatorios")
    .select("situacao")
    .eq("owner_id", uid)
    .eq("referencia", iso(mesPassado.ano, mesPassado.mes, 1))
    .maybeSingle();

  const ultimoDia = diasNoMes(hoje.ano, hoje.mes);
  const avisos: Aviso[] = [];
  const mesRef = `${hoje.ano}-${String(hoje.mes).padStart(2, "0")}`;
  // contratos em carência (primeiro aluguel depois deste mês) ou que ainda não começaram ficam fora do mês
  const fimDoMes = iso(hoje.ano, hoje.mes, ultimoDia);
  const emCobranca = (contratos ?? []).filter((c: any) => {
    if (c.primeiro_aluguel) return c.primeiro_aluguel <= fimDoMes;
    return !c.inicio || c.inicio <= fimDoMes;
  });
  const emCarencia = (contratos ?? []).filter((c: any) => !emCobranca.includes(c));
  for (const c of emCarencia as any[]) {
    if (c.primeiro_aluguel) {
      avisos.push({
        chave: `carencia:${c.id}:${c.primeiro_aluguel}`,
        texto: `${c.inquilinos?.nome ?? "Inquilino"}: em carência, primeiro aluguel vence em ${c.primeiro_aluguel.split("-").reverse().join("/")}`,
      });
    }
  }
  const linhas: Linha[] = emCobranca.map((c: any) => {
    const b: any = (boletos ?? []).find((x: any) => x.contrato_id === c.id);
    const dia = Math.min(c.dia_vencimento, ultimoDia);
    const vencimento = b?.vencimento ?? iso(hoje.ano, hoje.mes, dia);
    const nome = nomeCurto(c.inquilinos?.nome ?? "Inquilino");
    let situacao: Linha["situacao"] = "aberto";
    if (b?.situacao === "pago") situacao = "pago";
    else if (vencimento < hojeIso) situacao = "atrasado";

    if (situacao === "atrasado") avisos.push({ chave: `atraso:${c.id}:${mesRef}`, texto: `${nome}: aluguel de ${nomeMes()} em atraso`, urgente: true });
    else if (situacao === "aberto" && !b?.enviado_em && c.forma_pagamento !== "transferencia") {
      const faltam = dia - hoje.dia;
      const antecedencia = c.boleto_envio_dias ?? 10;
      if (faltam <= antecedencia) {
        avisos.push({
          chave: `boleto:${c.id}:${mesRef}`,
          texto: `${nome}: encaminhar o boleto (vence ${String(dia).padStart(2, "0")}/${String(hoje.mes).padStart(2, "0")}${faltam === 0 ? ", hoje" : faltam === 1 ? ", amanhã" : `, em ${faltam} dias`})`,
        });
      }
    }
    const encargos = somaEncargos(encargosNoMes((contasMes ?? []) as any[], c, { ano: hoje.ano, mes: hoje.mes }));
    if (vencimento === hojeIso) doDia.push({ id: `a:${c.id}`, tipo: "aluguel", nome: `Aluguel · ${nome}`, detalhe: c.imoveis?.nome ?? "", valor: Number(b?.valor ?? c.valor) + encargos, pago: situacao === "pago", href: `/financeiro` });
    return { id: c.id, inquilino: nome, imovel: c.imoveis?.nome ?? "—", valor: Number(c.valor) + encargos, dia: c.dia_vencimento, situacao };
  });

  // boleto do mês que vem: quando o aluguel vence no começo do mês (ex.: dia 1), o prazo para encaminhar
  // o boleto cai ainda neste mês, então olhamos também o próximo vencimento
  const prox = hoje.mes === 12 ? { ano: hoje.ano + 1, mes: 1 } : { ano: hoje.ano, mes: hoje.mes + 1 };
  const refProx = iso(prox.ano, prox.mes, 1);
  const mesRefProx = `${prox.ano}-${String(prox.mes).padStart(2, "0")}`;
  const { data: boletosProx } = await supabase.from("boletos").select("contrato_id, situacao, enviado_em").eq("owner_id", uid).eq("referencia", refProx);
  for (const c of (contratos ?? []) as any[]) {
    if (c.forma_pagamento === "transferencia" || !c.dia_vencimento) continue;
    const dia = Math.min(c.dia_vencimento, diasNoMes(prox.ano, prox.mes));
    const venc = iso(prox.ano, prox.mes, dia);
    if (c.primeiro_aluguel ? c.primeiro_aluguel > venc : c.inicio && c.inicio > venc) continue;
    if (c.fim && c.fim < refProx) continue;
    const b: any = (boletosProx ?? []).find((x: any) => x.contrato_id === c.id);
    if (b?.enviado_em || b?.situacao === "pago") continue;
    const faltam = Math.round((Date.parse(venc) - Date.parse(hojeIso)) / 86400000);
    if (faltam > (c.boleto_envio_dias ?? 10)) continue;
    const nome = nomeCurto(c.inquilinos?.nome ?? "Inquilino");
    avisos.push({
      chave: `boleto:${c.id}:${mesRefProx}`,
      texto: `${nome}: encaminhar o boleto de ${new Date(Date.UTC(prox.ano, prox.mes - 1, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" })} (vence ${dataBR(venc)}${faltam === 0 ? ", hoje" : faltam === 1 ? ", amanhã" : `, em ${faltam} dias`})`,
      curto: `${nome}: encaminhar boleto · vence ${dataBR(venc).slice(0, 5)}`,
      href: `/financeiro?mes=${mesRefProx}`,
      rotuloLink: "abrir boleto",
    });
  }

  // contas a pagar (minhas e do inquilino) vencidas ou vencendo em até 3 dias; sem a migração 008, nada aparece
  if (!erroContas) {
    const mHoje = { ano: hoje.ano, mes: hoje.mes };
    const pagas = new Set((pagasMes ?? []).map((p: any) => p.conta_id));
    for (const c of (contasMes ?? []) as any[]) {
      if (c.origem === "inquilino" || !contaNoMes(c, mHoje)) continue;
      const venc = vencimentoContaNoMes(c, mHoje);
      if (venc === hojeIso) {
        doDia.push({ id: `c:${c.id}`, tipo: "conta", nome: c.descricao, detalhe: [c.imovel_id ? nomeGalpao.get(c.imovel_id) : null, c.obs].filter(Boolean).join(" · "), valor: Number(c.valor), pago: pagas.has(c.id), href: "/financeiro" });
      }
      if (c.lembrete === false || pagas.has(c.id)) continue;
      const faltam = Math.round((Date.parse(venc) - Date.parse(hojeIso)) / 86400000);
      if (faltam > 3) continue;
      const quem = "";
      const quando = faltam < 0 ? "venceu" : faltam === 0 ? "vence hoje" : faltam === 1 ? "vence amanhã" : `vence em ${faltam} dias`;
      avisos.push({
        chave: `conta:${c.id}:${mesRef}`,
        texto: `${quem}${c.descricao}${parcelaNoMes(c, mHoje) ? ` (${parcelaNoMes(c, mHoje)!.k} de ${parcelaNoMes(c, mHoje)!.n})` : ""}${c.obs ? ` · ${c.obs}` : ""} (${brl(Number(c.valor))}) ${quando} (${venc.split("-").reverse().join("/")})`,
        curto: `${c.descricao}${parcelaNoMes(c, mHoje) ? ` (${parcelaNoMes(c, mHoje)!.k}/${parcelaNoMes(c, mHoje)!.n})` : ""} · ${brl(Number(c.valor))} · ${quando}`,
        urgente: faltam < 0,
      });
    }
  }

  // acordos judiciais: parcela atrasada ou vencendo em até 3 dias
  const parcelas = await parcelasDoMes(supabase, uid, { ano: hoje.ano, mes: hoje.mes });
  for (const p of parcelas) {
    if (p.vencimento === hojeIso) doDia.push({ id: `j:${p.id}`, tipo: "aluguel", nome: `Acordo · ${nomeCurto(p.inquilino)}`, detalhe: p.numero === 0 ? "entrada" : `parcela ${p.numero} de ${p.total}`, valor: p.valor, pago: !!p.recebidaEm, href: `/judiciais/${p.processoId}` });
    if (p.recebidaEm) continue;
    const faltam = Math.round((Date.parse(p.vencimento) - Date.parse(hojeIso)) / 86400000);
    if (faltam > 3) continue;
    avisos.push({
      chave: `judicial:${p.id}`,
      texto: `${nomeCurto(p.inquilino)}: ${p.numero === 0 ? "entrada" : `parcela ${p.numero} de ${p.total}`} do acordo (${brl(p.valor)}) ${faltam < 0 ? "venceu" : faltam === 0 ? "vence hoje" : faltam === 1 ? "vence amanhã" : `vence em ${faltam} dias`}`,
      urgente: faltam < 0,
    });
  }

  // venda de terreno: só aviso de parcela perto de vencer (fica fora do Financeiro; sem a migração 015, vem vazio)
  const limiteVenda = new Date(Date.parse(hojeIso) + 3 * 86400000).toISOString().slice(0, 10);
  const { data: vendaAbertas } = await supabase.from("vendas_parcelas").select("id, numero, vencimento, valor, vendas(descricao)").eq("owner_id", uid).is("recebida_em", null).lte("vencimento", limiteVenda);
  for (const p of (vendaAbertas ?? []) as any[]) {
    const v = Array.isArray(p.vendas) ? p.vendas[0] : p.vendas;
    const faltam = Math.round((Date.parse(p.vencimento) - Date.parse(hojeIso)) / 86400000);
    if (faltam > 3) continue;
    avisos.push({
      chave: `venda:${p.id}`,
      texto: `${v?.descricao ?? "Venda de terreno"}: parcela ${p.numero} (${brl(Number(p.valor))}) ${faltam < 0 ? "venceu" : faltam === 0 ? "vence hoje" : faltam === 1 ? "vence amanhã" : `vence em ${faltam} dias`}`,
      urgente: faltam < 0,
    });
  }

  for (const p of (pendAbertas ?? []) as any[]) {
    const quem = nomeCurto((Array.isArray(p.inquilinos) ? p.inquilinos[0] : p.inquilinos)?.nome ?? "Inquilino");
    avisos.push({
      chave: `pendencia:${p.id}`,
      texto: `${quem}: pendência em aberto (${p.descricao}, ${brl(Number(p.valor))})${p.protestado ? " · protestado" : ""}. Dê baixa na ficha do inquilino quando pagar`,
      curto: `${quem}: pendência · ${p.descricao} · ${brl(Number(p.valor))}${p.protestado ? " · protestado" : ""}`,
      urgente: !!p.protestado,
    });
  }

  // reajuste anual: avisa 60 dias antes (com a prévia do índice) e fica até ser aplicado em Reajustes
  const temReajuste = ((contratos ?? []) as any[]).some((c) => c.inicio && proximoReajuste(c.reajuste_base ?? null, c.inicio, c.created_at) <= new Date(Date.parse(hojeIso) + 60 * 86400000).toISOString().slice(0, 10));
  if (temReajuste) {
    const series = { "IGP-M": await variacoes("IGP-M"), IPCA: await variacoes("IPCA") };
    for (const c of (contratos ?? []) as any[]) {
      if (!c.inicio) continue;
      const e = estimativa(c, series, hojeIso);
      if (e.faltam > 60) continue;
      avisos.push({
        chave: `reajuste:${c.id}:${e.proximo}`,
        texto: `${nomeCurto(c.inquilinos?.nome ?? "Inquilino")}: reajuste em ${e.proximo.split("-").reverse().join("/")} (${e.faltam < 0 ? "venceu" : e.faltam === 0 ? "hoje" : `em ${e.faltam} dias`}). ${resumoEstimativa(e)}. Avise o inquilino e aplique em Reajustes`,
        urgente: e.faltam <= 0,
      });
    }
  }

  const inicioRelatorios = "2026-12-01"; // relatórios começam no primeiro mês de uso do app
  if (!semRel && relPassado?.situacao !== "aprovado" && (contratos ?? []).length > 0 && iso(mesPassado.ano, mesPassado.mes, 1) >= inicioRelatorios) {
    const nome = new Date(Date.UTC(mesPassado.ano, mesPassado.mes - 1, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
    avisos.push({
      chave: `relatorio:${mesPassado.ano}-${String(mesPassado.mes).padStart(2, "0")}:pendente`,
      texto: `Relatório de ${nome} pronto para conferência: confira com a conta da empresa e aprove em Relatórios`,
      urgente: hoje.dia > 10,
    });
  }

  // pagamentos que os inquilinos informaram pela página deles (sem a migração 024, nada)
  const { data: informados } = await supabase.from("pagamentos_informados").select("id, referencia, pago_em, valor, comprovante_path, inquilinos(nome)").eq("owner_id", uid).eq("situacao", "pendente").order("created_at");
  const linksInf = await linksTemporarios(supabase, ((informados ?? []) as any[]).map((p) => p.comprovante_path));
  for (const p of (informados ?? []) as any[]) {
    const nome = (Array.isArray(p.inquilinos) ? p.inquilinos[0] : p.inquilinos)?.nome ?? "Inquilino";
    const mesRefP = String(p.referencia).slice(0, 7);
    const nomeM = new Date(Date.UTC(Number(mesRefP.slice(0, 4)), Number(mesRefP.slice(5, 7)) - 1, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
    avisos.push({
      chave: `informado:${p.id}`,
      texto: `${nome} informou o pagamento do aluguel de ${nomeM} (${brl(Number(p.valor))}, pago em ${dataBR(p.pago_em)}): confira e dê baixa no Financeiro para emitir o recibo`,
      curto: `${nome.split(" ")[0]} informou pagamento · ${brl(Number(p.valor))}`,
      urgente: true,
      href: p.comprovante_path && linksInf[p.comprovante_path] ? linksInf[p.comprovante_path] : `/financeiro?mes=${mesRefP}`,
      rotuloLink: p.comprovante_path ? "ver comprovante" : "abrir Financeiro",
    });
  }

  // avisos já marcados como resolvidos não voltam (se a migração 006 não rodou, nada é filtrado)
  const feitos = new Set((resolvidos ?? []).map((r: any) => r.chave));
  const avisosAbertos = avisos.filter((a) => !feitos.has(a.chave));
  const avisosFeitos = avisos.filter((a) => feitos.has(a.chave) && !feitos.has(`x:${a.chave}`));

  const linhasCarencia: Linha[] = (emCarencia as any[]).map((c) => ({
    id: c.id,
    inquilino: nomeCurto(c.inquilinos?.nome ?? "Inquilino"),
    imovel: c.imoveis?.nome ?? "—",
    valor: valorLocacao(c, (contasMes ?? []) as any[], { ano: hoje.ano, mes: hoje.mes }),
    dia: c.dia_vencimento,
    situacao: "carencia",
    primeiro: c.primeiro_aluguel ?? c.inicio,
  }));
  // ordem: atrasados, depois os próximos a vencer (dia mais perto primeiro), depois os pagos e a carência
  const ordemSit = { atrasado: 0, aberto: 1, pago: 2, carencia: 3 } as const;
  // parcelas e entrada de acordo judicial que vencem neste mês entram na tabela junto com os aluguéis
  const linhasAcordo: Linha[] = parcelas
    .filter((p) => p.vencimento.slice(0, 7) === mesRef)
    .map((p) => ({
      id: `j:${p.id}`,
      inquilino: nomeCurto(p.inquilino),
      imovel: `Acordo · ${p.numero === 0 ? "entrada" : `parcela ${p.numero} de ${p.total}`}`,
      valor: p.valor,
      dia: Number(p.vencimento.slice(8, 10)),
      situacao: p.recebidaEm ? "pago" : p.vencimento < hojeIso ? "atrasado" : "aberto",
      href: `/judiciais/${p.processoId}`,
    }));
  const linhasMes = [...linhas, ...linhasAcordo];
  const tabela = [...linhasMes, ...linhasCarencia].sort((a, b) => ordemSit[a.situacao] - ordemSit[b.situacao] || a.dia - b.dia);

  // recebido = o que entrou neste mês (pela data do pagamento), mesmo que seja aluguel de outro mês
  const { data: baixasMes } = await supabase.from("baixas").select("valor_pago").eq("owner_id", uid).gte("data_pagamento", referencia).lte("data_pagamento", fimDoMes);
  const recebido =
    (baixasMes ?? []).reduce((s: number, b: any) => s + Number(b.valor_pago ?? 0), 0) +
    parcelas.filter((p) => p.recebidaEm && p.recebidaEm.slice(0, 7) === mesRef).reduce((s, p) => s + (p.valorPago ?? p.valor), 0);
  const previsto = linhasMes.reduce((s, l) => s + l.valor, 0);
  const atraso = linhasMes.filter((l) => l.situacao === "atrasado").reduce((s, l) => s + l.valor, 0);
  const aberto = linhasMes.filter((l) => l.situacao === "aberto").reduce((s, l) => s + l.valor, 0);
  const n = (sit: Linha["situacao"]) => linhasMes.filter((l) => l.situacao === sit).length;
  const contratosTxt = (k: number) => `${k} ${k === 1 ? "contrato" : "contratos"}`;
  const itensTxt = (k: number) => (linhasAcordo.length ? `${k} ${k === 1 ? "lançamento" : "lançamentos"}` : contratosTxt(k));
  const pct = previsto ? Math.min(100, ((recebido + aberto) / previsto) * 100) : 0;

  return (
    <div className="painel-tela">
      <div className="saudacao">
        <Logo />
        <h1>{saudacao()}</h1>
        <p className="sutil">
          {dataLonga()}<span className="so-pc"> · </span><span className="painel-locados">{(contratos ?? []).length} {(contratos ?? []).length === 1 ? "imóvel locado" : "imóveis locados"}</span>
        </p>
        <Pastas geral={false} />
      </div>

      {/* celular */}
      <section className="resumo" aria-label="Resumo do mês">
        <div>Previsto para {nomeMes()}</div>
        <div className="valor">{brl(previsto)}</div>
        <div className="progresso"><span style={{ width: `${pct}%` }} /></div>
        <div className="tres">
          <div>Recebido<b>{brl(recebido)}</b></div>
          <div>Em aberto<b>{brl(aberto)}</b></div>
          <div>Em atraso<b>{brl(atraso)}</b></div>
        </div>
      </section>

      {/* computador */}
      <section className="cards-totais" aria-label="Resumo do mês">
        <div className="card-total escuro"><div>{linhasAcordo.length ? "Aluguéis e acordos" : "Aluguéis do mês"}</div><div className="num">{brl(previsto)}</div><div>{contratosTxt(linhas.length)} ativos{linhasAcordo.length ? ` + ${linhasAcordo.length} ${linhasAcordo.length === 1 ? "parcela" : "parcelas"}` : ""}</div></div>
        <div className="card-total verde"><div>Recebido</div><div className="num">{brl(recebido)}</div><div>{itensTxt(n("pago"))}</div></div>
        <div className="card-total amarelo"><div>A receber</div><div className="num">{brl(aberto)}</div><div>{itensTxt(n("aberto"))}</div></div>
        <div className="card-total vermelho"><div>Em atraso</div><div className="num">{brl(atraso)}</div><div>{itensTxt(n("atrasado"))}</div></div>
      </section>

      <div className="painel-grade">
        <section className="secao">
          {tabela.length === 0 ? (
            <div className="vidro vazio">
              <h2>Nenhum inquilino ainda</h2>
              <p className="sutil">Quando você cadastrar imóveis, inquilinos e contratos, os aluguéis de {mesAno().toLowerCase()} aparecem aqui.</p>
              <Link href="/inquilinos" className="botao ouro" style={{ maxWidth: 320, margin: "0 auto" }}>Ver Inquilinos</Link>
            </div>
          ) : (
            <div className="vidro tabela-painel">
              <table className="tabela">
                <colgroup><col style={{ width: "34%" }} /><col /><col style={{ width: 96 }} /><col style={{ width: 150 }} /></colgroup>
                <thead><tr><th>INQUILINO</th><th>DESCRIÇÃO</th><th>VENCE</th><th style={{ textAlign: "right" }}>SITUAÇÃO</th></tr></thead>
                <tbody>
                  {tabela.map((l) => (
                    <tr key={l.id}>
                      <td><b className="corta" title={l.inquilino}>{l.inquilino}</b><span className="sutil">{brl(l.valor)}</span></td>
                      <td>{l.href ? <Link href={l.href} className="corta sutil link-acordo" title={l.imovel}>{l.imovel}</Link> : <span className="corta sutil" title={l.imovel}>{l.imovel}</span>}</td>
                      <td>Dia {l.dia}</td>
                      <td style={{ textAlign: "right" }}>
                        {l.situacao === "pago" && <span className="selo ok">Pago</span>}
                        {l.situacao === "aberto" && <span className="selo aberto">Em dia</span>}
                        {l.situacao === "atrasado" && <span className="selo atraso">Atrasado</span>}
                        {l.situacao === "carencia" && <span className="selo carencia">Carência até {l.primeiro?.split("-").reverse().join("/")}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="secao">
          <span className="rotulo">Vence hoje</span>
          <div className="vidro do-dia">
            {doDia.length === 0 ? (
              <p className="sutil" style={{ margin: 0, fontSize: 13.5 }}>Nenhuma conta ou aluguel vence hoje.</p>
            ) : (
              doDia.map((d) => (
                <Link key={d.id} href={d.href} className="do-dia-item">
                  <span className="do-dia-nome">
                    <b className="corta" title={d.nome}>{d.nome}</b>
                    {d.detalhe && <span className="sutil corta" title={d.detalhe}>{d.detalhe}</span>}
                  </span>
                  <span className="do-dia-valor">
                    <b>{brl(d.valor)}</b>
                    {d.pago ? <span className="selo ok">{d.tipo === "conta" ? "Paga" : "Recebido"}</span> : <span className="selo aberto">{d.tipo === "conta" ? "Pagar" : "Receber"}</span>}
                  </span>
                </Link>
              ))
            )}
          </div>
          <div className="rotulo-com-acao">
            <span className="rotulo">Precisa de atenção</span>
            {!erroContas && <NovaConta galpoes={listaGalpoes} hoje={hojeIso} rotulo="+ Novo lembrete" classe="botao secundario mini" titulo="Novo lembrete de boleto" rotuloJanela="Lembretes" />}
          </div>
          <div className="avisos-rolagem"><ListaAvisos avisos={avisosAbertos} feitosAntes={avisosFeitos} /></div>
        </section>
      </div>
    </div>
  );
}
