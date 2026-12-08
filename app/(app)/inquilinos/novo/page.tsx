import FormInquilino from "@/components/FormInquilino";

export default function NovoInquilino() {
  return (
    <>
      <div className="saudacao"><h1>Novo inquilino</h1><p className="sutil">Depois de salvar, você pode anexar a foto, o contrato e o laudo de entrada.</p></div>
      <FormInquilino />
    </>
  );
}
