export default function EmBreve({ titulo, fase, texto }: { titulo: string; fase: number; texto: string }) {
  return (
    <>
      <div className="saudacao"><h1>{titulo}</h1></div>
      <div className="vidro em-breve">
        <span className="rotulo">Chega na fase {fase}</span>
        <p style={{ marginBottom: 0 }}>{texto}</p>
      </div>
    </>
  );
}
