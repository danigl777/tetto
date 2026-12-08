/** Aparece na hora em que você clica num item do menu, enquanto a página carrega. */
export default function Carregando() {
  return (
    <div className="carregando" aria-busy="true" aria-label="Carregando">
      <div className="esqueleto titulo" />
      <div className="esqueleto-linha">
        <div className="esqueleto cartao" />
        <div className="esqueleto cartao" />
        <div className="esqueleto cartao" />
      </div>
      <div className="esqueleto bloco" />
    </div>
  );
}
