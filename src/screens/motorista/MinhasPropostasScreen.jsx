import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../../context/useAuth";
import { api } from "../../services/api";
import { formatMoney } from "../../utils/format";
import { COMISSAO_TRUKER_PERCENTUAL, liquidoMotorista } from "../../utils/comissao";
import { Loading } from "../../components/Loading";
import { BottomNavMotorista } from "../../components/BottomNavMotorista";
import { Avatar } from "../../components/Avatar";
import { DesktopShell } from "../../components/DesktopShell";

// ─────────────────────────────────────────────
// MINHAS PROPOSTAS (Motorista)
// ─────────────────────────────────────────────
export function MinhasPropostasScreen({ onNavigate }) {
  const { token } = useAuth();
  const [propostas, setPropostas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [acao, setAcao] = useState(null);

  const carregar = useCallback(() => {
    setLoading(true);
    api("GET", "/api/fretes/propostas/minhas", null, token)
      .then(setPropostas)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => { queueMicrotask(carregar); }, [carregar]);

  const aceitar = async (propostaId) => {
    setAcao(propostaId); setError(""); setMsg("");
    try {
      await api("PATCH", `/api/fretes/propostas/${propostaId}/aceitar`, null, token);
      setMsg("✅ Contraproposta aceita! O frete foi atribuído a você.");
      setTimeout(() => onNavigate("home-motorista"), 1500);
    } catch (e) { setError(e.message); }
    finally { setAcao(null); }
  };

  const recusar = async (propostaId) => {
    setAcao(propostaId); setError(""); setMsg("");
    try {
      await api("PATCH", `/api/fretes/propostas/${propostaId}/recusar`, null, token);
      setMsg("Contraproposta recusada.");
      carregar();
    } catch (e) { setError(e.message); }
    finally { setAcao(null); }
  };

  const StatusProposta = ({ p }) => {
    const map = {
      pendente: p.rodada === 2 ? ["badge-pending", "Contraproposta recebida"] : ["badge-active", "Aguardando contratante"],
      aceita:   ["badge-done", "Aceita"],
      recusada: ["badge-cancel", "Recusada"],
      expirada: ["", "Encerrada"],
    };
    const [cls, label] = map[p.status] || ["", p.status];
    return <span className={`badge ${cls}`} style={!cls ? { background: "var(--surface2)", color: "var(--text3)", border: "1px solid var(--border)" } : {}}>{label}</span>;
  };

  const cardProposta = (p) => (
    <div key={p.id} className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar nome={p.contratante_nome} fotoUrl={p.contratante_foto_url} logoEmpresaUrl={p.contratante_logo_empresa_url} size={36} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{p.origem_cidade} → {p.dest_cidade}</div>
            <div style={{ fontSize: 12, color: "var(--text3)" }}>Contratante: {p.contratante_nome}</div>
          </div>
        </div>
        <StatusProposta p={p} />
      </div>

      <div className="divider" />

      <div className="info-row">
        <span className="info-label">Sua proposta (você recebe)</span>
        <span className="info-value">{formatMoney(liquidoMotorista(p.valor_motorista))}</span>
      </div>
      {p.valor_contratante && (
        <div className="info-row">
          <span className="info-label">Contraproposta do contratante (você recebe)</span>
          <span className="info-value price" style={{ fontSize: 18 }}>{formatMoney(liquidoMotorista(p.valor_contratante))}</span>
        </div>
      )}
      <p style={{ fontSize: 11, color: "var(--text3)", marginTop: 4 }}>
        Valores já sem a comissão do TRUKER ({COMISSAO_TRUKER_PERCENTUAL}%), que é paga pelo contratante. Você nunca recebe abaixo do piso ANTT.
      </p>

      {p.status === "pendente" && p.rodada === 2 && (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button className="btn btn-primary btn-sm" onClick={() => aceitar(p.id)} disabled={acao === p.id}>✅ Aceitar</button>
          <button className="btn btn-danger btn-sm" onClick={() => recusar(p.id)} disabled={acao === p.id}>✕ Recusar</button>
        </div>
      )}

      {p.status === "pendente" && p.rodada === 1 && (
        <p style={{ fontSize: 12, color: "var(--text3)", marginTop: 8 }}>Aguardando resposta do contratante...</p>
      )}
    </div>
  );

  const vazio = (
    <div className="card" style={{ textAlign: "center", padding: 32, color: "var(--text2)" }}>
      <div style={{ fontSize: 36, marginBottom: 10 }}>📨</div>
      <p style={{ fontWeight: 600 }}>Nenhuma proposta enviada ainda</p>
      <p style={{ fontSize: 13, marginTop: 4 }}>Proponha valores nos fretes disponíveis para negociar com contratantes</p>
    </div>
  );

  const alertaErro = error && (
    <div className="alert alert-error">
      {error}
      {error.includes("seguro de frete registrado") && (
        <button className="btn btn-primary btn-sm" style={{ marginTop: 10, width: "100%" }} onClick={() => onNavigate("seguro-motorista")}>🛡️ Registrar Seguro</button>
      )}
    </div>
  );

  return (
    <>
      <div className="only-mobile screen">
        <div className="header">
          <button className="back-btn" onClick={() => onNavigate("home-motorista")}>←</button>
          <h1>Minhas Propostas</h1>
        </div>
        <div className="content">
          {alertaErro}
          {msg && <div className="alert alert-success">{msg}</div>}
          {loading && <Loading />}
          {!loading && propostas.length === 0 && vazio}
          {!loading && propostas.map(cardProposta)}
        </div>
        <BottomNavMotorista active="inicio" onNavigate={onNavigate} />
      </div>

      <DesktopShell tipo="motorista" active="inicio" onNavigate={onNavigate}>
        <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20 }}>Minhas Propostas</h1>
        {alertaErro}
        {msg && <div className="alert alert-success">{msg}</div>}
        {loading && <Loading />}
        {!loading && propostas.length === 0 && vazio}
        {!loading && propostas.length > 0 && (
          <div className="ofertas-grid-desktop">{propostas.map(cardProposta)}</div>
        )}
      </DesktopShell>
    </>
  );
}
