import { useState, useEffect } from "react";
import { registrarOuvinteAvisos } from "../utils/avisos";

const DURACAO_MS = 6000;

export function AvisoGlobal() {
  const [mensagem, setMensagem] = useState(null);

  useEffect(() => {
    let timer = null;
    registrarOuvinteAvisos((m) => {
      setMensagem(m);
      clearTimeout(timer);
      timer = setTimeout(() => setMensagem(null), DURACAO_MS);
    });
    return () => { clearTimeout(timer); registrarOuvinteAvisos(null); };
  }, []);

  if (!mensagem) return null;
  return (
    <div role="alert" onClick={() => setMensagem(null)} style={{
      position: "fixed", top: 12, left: 12, right: 12, zIndex: 9999, maxWidth: 480, margin: "0 auto",
      background: "#7A2C22", color: "#fff", padding: "12px 16px", borderRadius: 10, fontSize: 13,
      fontWeight: 600, boxShadow: "0 4px 14px rgba(0,0,0,0.3)", cursor: "pointer",
    }}>
      ⚠️ {mensagem}
    </div>
  );
}
