import NovoInquilino from "@/components/NovoInquilino";

// A leitura do contrato pela IA pode levar até um minuto.
export const maxDuration = 120;

export default function Page() {
  return (
    <>
      <div className="saudacao"><h1>Novo inquilino</h1><p className="sutil">Preencha os dados e anexe os documentos. Tudo é salvo junto quando você clicar em Salvar.</p></div>
      <NovoInquilino iaAtiva={!!process.env.ANTHROPIC_API_KEY} />
    </>
  );
}
