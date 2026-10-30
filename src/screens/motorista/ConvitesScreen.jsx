import { useState, useEffect } from "react";
import { useAuth } from "../../context/useAuth";
import { api } from "../../services/api";
import { formatMoney, formatKm, formatPeso } from "../../utils/format";
import { TIPOS_CARGA } from "../../data/catalogos";
import { Loading } from "../../components/Loading";
import { Avatar } from "../../components/Avatar";
import { DesktopShell } from "../../components/DesktopShell";
import { avisarFalha } from "../../utils/avisos";

// ─────────────────────────────────────────────
// CONVITES (Motorista — proposta inversa)
// ─────────────────────────────────────────────
export function ConvitesScreen({ onNavigate }) {
  const { token } = useAuth();
  const [convites, setConvites] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api("GET", "/api/fretes/convidados", null, token)
      .then(setConvites).catch(avisarFalha("Não foi possível carregar os convites.", () => setConvites([]))).finally(() => setLoading(false));
  }, [token]);

  const vazio = (
    <div className="card" style={{ textAlign: "center", padding: 32, color: "var(--text3)" }}>
      <div style={{ fontSize: 36, marginBottom: 8 }}>🎯</div>
      <p style={{ fontWeight: 600 }}>Nenhum convite no momento</p>
      <p style={{ fontSize: 13, marginTop: 4 }}>Publique sua disponibilidade pra contratantes te encontrarem</p>
    </div>
  );

  const cardConvite = (f) => {
    const cargaObj = TIPOS_CARGA.find(c => c.id === f.tipo_carga);
    const expiraTexto = f.negociando_expira_em
      ? `expira ${new Date(f.negociando_expira_em).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
      : "";
    return (
      <div key={f.id} className="uber-card" onClick={() => onNavigate("aceitar-frete", f)} style={{ borderColor: "var(--gold)" }}>
        <div className="uber-card-header">
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
              <span className="tag-chip" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Avatar nome={f.contratante_nome} fotoUrl={f.contratante_foto_url} logoEmpresaUrl={f.contratante_logo_empresa_url} size={16} />
                Convite de {f.contratante_nome}
              </span>
              <span className="tag-chip">{cargaObj?.icon || "📦"} {cargaObj?.label || f.tipo_carga}</span>
            </div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{f.origem_cidade || "—"} → {f.dest_cidade || "—"}</div>
            <div style={{ fontSize: 12, color: "var(--text2)", marginTop: 4 }}>📏 {formatKm(f.distancia_km)} · ⚖️ {formatPeso(f.peso_tons)}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="price">{formatMoney(f.valor_motorista || 0)}</div>
            <div style={{ fontSize: 11, color: "var(--text2)" }}>motorista</div>
          </div>
        </div>
        <div className="uber-card-footer">
          <span style={{ fontSize: 12, color: "var(--text2)" }}>⏳ {expiraTexto}</span>
          <button className="btn btn-primary btn-sm" onClick={e => { e.stopPropagation(); onNavigate("aceitar-frete", f); }}>Ver e decidir</button>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="only-mobile screen">
        <div className="header"><button className="back-btn" onClick={() => onNavigate(-1)}>←</button><h1>Convites</h1></div>
        <div className="content">
          {loading ? <Loading /> : convites.length === 0 ? vazio : convites.map(cardConvite)}
        </div>
      </div>
      <DesktopShell tipo="motorista" active="inicio" onNavigate={onNavigate}>
        <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20 }}>Convites</h1>
        {loading ? <Loading /> : convites.length === 0 ? vazio : (
          <div className="ofertas-grid-desktop">{convites.map(cardConvite)}</div>
        )}
      </DesktopShell>
    </>
  );
}
