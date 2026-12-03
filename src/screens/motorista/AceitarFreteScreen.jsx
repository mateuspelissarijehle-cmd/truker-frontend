import { useState } from "react";
import { useAuth } from "../../context/useAuth";
import { api } from "../../services/api";
import { formatMoney, formatKm, formatPeso } from "../../utils/format";
import { TIPOS_CARGA, TIPOS_VEICULO, ICONE_CARROCERIA } from "../../data/catalogos";
import { Loading } from "../../components/Loading";
import { HistoricoPrecoRota } from "../../components/HistoricoPrecoRota";
import { getCurrentPosition } from "../../services/geolocation";
import { Avatar } from "../../components/Avatar";
import { DesktopShell } from "../../components/DesktopShell";
import { COMISSAO_TRUKER_PERCENTUAL, valorFreteParaLiquido } from "../../utils/comissao";

// ─────────────────────────────────────────────
// ACEITAR FRETE
// ─────────────────────────────────────────────
export function AceitarFreteScreen({ frete, onNavigate }) {
  const { token } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [propondoValor, setPropondoValor] = useState(false);
  const [valorProposta, setValorProposta] = useState("");
  const [propostaEnviada, setPropostaEnviada] = useState(false);
  if (!frete) return <Loading />;
  const cargaObj = TIPOS_CARGA.find(c => c.id === frete.tipo_carga);

  const capturarGPS = async () => {
    try {
      const { lat, lng } = await getCurrentPosition({ timeoutMs: 6000 });
      return { lat, lng };
    } catch {
      return { lat: null, lng: null }; // GPS indisponível — segue sem lat/lng
    }
  };

  const aceitar = async () => {
    setLoading(true); setError("");
    try {
      const { lat, lng } = await capturarGPS();
      await api("PATCH", `/api/fretes/${frete.id}/aceitar`, { lat, lng }, token);
      onNavigate("home-motorista");
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  const enviarProposta = async () => {
    const valor = parseFloat(String(valorProposta).replace(",", "."));
    if (!valor || valor <= 0) return setError("Informe um valor válido");
    setLoading(true); setError("");
    try {
      const { lat, lng } = await capturarGPS();
      // O motorista digita o que quer RECEBER; o servidor trabalha com o valor do frete
      // (o que o contratante paga, com os 3% do TRUKER por cima).
      await api("POST", `/api/fretes/${frete.id}/propor`, { valorProposto: valorFreteParaLiquido(valor), lat, lng }, token);
      setPropostaEnviada(true);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  if (propostaEnviada) {
    const conteudoSucesso = (
      <>
        <div className="alert alert-success">✅ Sua proposta foi enviada: você recebe {formatMoney(parseFloat(String(valorProposta).replace(",", ".")))} (o contratante vê {formatMoney(valorFreteParaLiquido(parseFloat(String(valorProposta).replace(",", "."))))}, com os {COMISSAO_TRUKER_PERCENTUAL}% do TRUKER).</div>
        <p style={{ fontSize: 13, color: "var(--text3)", marginBottom: 16 }}>
          Acompanhe a resposta em <strong>Minhas Propostas</strong>. O contratante pode aceitar, recusar ou enviar uma contraproposta.
        </p>
        <button className="btn btn-primary" onClick={() => onNavigate("minhas-propostas")}>Ver Minhas Propostas</button>
        <button className="btn btn-secondary" style={{ marginTop: 10 }} onClick={() => onNavigate("home-motorista")}>Voltar ao início</button>
      </>
    );
    return (
      <>
        <div className="only-mobile screen">
          <div className="header"><button className="back-btn" onClick={() => onNavigate("home-motorista")}>←</button><h1>Proposta Enviada</h1></div>
          <div className="content">{conteudoSucesso}</div>
        </div>
        <DesktopShell tipo="motorista" active="inicio" onNavigate={onNavigate}>
          <div className="desktop-form-narrow">
            <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20 }}>Proposta Enviada</h1>
            {conteudoSucesso}
          </div>
        </DesktopShell>
      </>
    );
  }

  const corpo = (
    <>
        {error && (
          <div className="alert alert-error">
            {error}
            {error.includes("seguro de frete registrado") && (
              <button className="btn btn-primary btn-sm" style={{ marginTop: 10, width: "100%" }} onClick={() => onNavigate("seguro-motorista")}>🛡️ Registrar Seguro</button>
            )}
            {error.includes("certificado de lavagem") && (
              <button className="btn btn-primary btn-sm" style={{ marginTop: 10, width: "100%" }} onClick={() => onNavigate("lavagem-veiculo")}>🧼 Registrar Lavagem do Veículo</button>
            )}
          </div>
        )}
        <div style={{ textAlign: "center", padding: "16px 0 24px" }}>
          <div className="price" style={{ fontSize: 42 }}>{formatMoney(frete.valor_motorista || 0)}</div>
          <div style={{ fontSize: 13, color: "var(--text2)", marginTop: 4 }}>Seu valor como motorista (valor publicado)</div>
        </div>
        <div className="card">
          <div className="map-placeholder">
            <div style={{ fontSize: 28 }}>🗺️</div>
            <span style={{ fontWeight: 700 }}>{frete.origem_cidade || "—"} → {frete.dest_cidade || "—"}</span>
          </div>
          {frete.contratante_nome && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <Avatar nome={frete.contratante_nome} fotoUrl={frete.contratante_foto_url} logoEmpresaUrl={frete.contratante_logo_empresa_url} size={40} />
              <div>
                <div style={{ fontSize: 11, color: "var(--text3)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>Contratante</div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{frete.contratante_nome}</div>
                {frete.contratante_nome_empresa && <div style={{ fontSize: 12, color: "var(--text3)" }}>{frete.contratante_nome_empresa}</div>}
              </div>
            </div>
          )}
          <div className="info-row"><span className="info-label">Distância</span><span className="info-value">{formatKm(frete.distancia_km)}</span></div>
          <div className="info-row"><span className="info-label">Tipo de carga</span><span className="info-value">{cargaObj?.icon} {cargaObj?.label || frete.tipo_carga}</span></div>
          <div className="info-row"><span className="info-label">Peso</span><span className="info-value">{formatPeso(frete.peso_tons)}</span></div>
          <div className="info-row"><span className="info-label">Veículo necessário</span><span className="info-value">{TIPOS_VEICULO.find(v => v.id === frete.tipo_veiculo)?.label || frete.tipo_veiculo}{frete.numero_eixos ? ` · ${frete.numero_eixos} eixos` : ""}</span></div>
          {frete.carroceria && <div className="info-row"><span className="info-label">Carroceria desejada</span><span className="info-value">{ICONE_CARROCERIA[frete.carroceria] || ""} {frete.carroceria}</span></div>}
        </div>

        <HistoricoPrecoRota
          origemCidade={frete.origem_cidade} origemUf={frete.origem_estado}
          destCidade={frete.dest_cidade} destUf={frete.dest_estado}
          tipoVeiculo={frete.tipo_veiculo} tipoCarga={frete.tipo_carga} numeroEixos={frete.numero_eixos}
          mostrarPiso={false}
        />

        {(() => {
          const d = frete.detalhes_carga;
          if (!d || (typeof d === "object" && Object.keys(d).length === 0)) return null;
          const det = typeof d === "string" ? (() => { try { return JSON.parse(d); } catch { return {}; } })() : d;
          const temDim = det.dimensoes && (det.dimensoes.comprimentoM || det.dimensoes.larguraM || det.dimensoes.alturaM);
          const temAlgo = det.descricao || temDim || det.animal || det.material || (det.itens && det.itens.length);
          if (!temAlgo) return null;
          return (
            <div className="card">
              <div className="card-title">📋 Detalhes da Carga</div>
              {det.animal && (
                <div className="info-row"><span className="info-label">🐄 Animal</span><span className="info-value">{det.animal.tipo}{det.animal.quantidade ? ` · ${det.animal.quantidade} cabeças` : ""}</span></div>
              )}
              {det.material && (
                <div className="info-row"><span className="info-label">🧱 Material</span><span className="info-value">{det.material}</span></div>
              )}
              {temDim && (
                <div className="info-row"><span className="info-label">📏 Dimensões</span><span className="info-value">{[det.dimensoes.comprimentoM && `${det.dimensoes.comprimentoM}m C`, det.dimensoes.larguraM && `${det.dimensoes.larguraM}m L`, det.dimensoes.alturaM && `${det.dimensoes.alturaM}m A`].filter(Boolean).join(" × ")}</span></div>
              )}
              {det.itens && det.itens.length > 0 && (
                <div style={{ marginTop: 4 }}>
                  <div className="info-label" style={{ marginBottom: 6 }}>📦 Itens da mudança</div>
                  {det.itens.map((it, i) => (
                    <div key={i} style={{ fontSize: 13, color: "var(--text2)", padding: "2px 0" }}>• {it.nome}{it.qtd ? ` (${it.qtd})` : ""}</div>
                  ))}
                </div>
              )}
              {det.descricao && (
                <div style={{ marginTop: 8 }}>
                  <div className="info-label" style={{ marginBottom: 4 }}>Observações</div>
                  <div style={{ fontSize: 13, color: "var(--text2)" }}>{det.descricao}</div>
                </div>
              )}
            </div>
          );
        })()}

        {frete.custosEstimados && (
          <div className="card">
            <div className="card-title">💰 Estimativa antes de decidir</div>
            <div className="info-row"><span className="info-label">⛽ Combustível estimado</span><span className="info-value" style={{ color: "var(--red)" }}>− {formatMoney(frete.custosEstimados.combustivel)}</span></div>
            <div className="info-row"><span className="info-label">🔧 Desgaste estimado</span><span className="info-value" style={{ color: "var(--red)" }}>− {formatMoney(frete.custosEstimados.desgaste)}</span></div>
            <div className="divider" />
            <div className="info-row">
              <span className="info-label" style={{ fontWeight: 700 }}>Líquido estimado (valor publicado)</span>
              <span className="info-value" style={{ color: frete.valorLiquidoEstimado >= 0 ? "var(--green)" : "var(--red)", fontWeight: 800, fontSize: 16 }}>
                {formatMoney(frete.valorLiquidoEstimado)}
              </span>
            </div>
            <p style={{ fontSize: 11, color: "var(--text3)", marginTop: 8 }}>
              Combustível e desgaste calculados com base nos coeficientes oficiais da ANTT para o veículo do seu perfil. Pedágio, alimentação e pernoite não estão incluídos aqui — você lança o valor real durante a viagem.
            </p>
          </div>
        )}

        {!propondoValor && (
          <>
            <button className="btn btn-primary" onClick={aceitar} disabled={loading} style={{ marginBottom: 10 }}>{loading ? "Aceitando..." : "✅ Aceitar pelo valor publicado"}</button>
            <button className="btn btn-secondary" onClick={() => setPropondoValor(true)} style={{ marginBottom: 10 }}>💬 Propor outro valor</button>
            <button className="btn btn-secondary" onClick={() => onNavigate("home-motorista")}>Voltar</button>
          </>
        )}

        {propondoValor && (
          <div className="card">
            <div className="card-title">Sua proposta de valor</div>
            <p style={{ fontSize: 12, color: "var(--text3)", marginBottom: 10 }}>
              O valor publicado para você é {formatMoney(frete.valor_motorista || 0)}. Proponha o valor que você gostaria de receber (sujeito ao piso mínimo ANTT). A comissão do TRUKER ({COMISSAO_TRUKER_PERCENTUAL}%) é somada por cima, paga pelo contratante.
            </p>
            <div className="field">
              <label>Valor proposto (o que você vai receber, R$)</label>
              <input type="number" step="0.01" placeholder={String(frete.valor_motorista || "")} value={valorProposta} onChange={e => setValorProposta(e.target.value)} />
            </div>
            {valorProposta && !isNaN(parseFloat(String(valorProposta).replace(",", "."))) && (() => {
              const seuTake = parseFloat(String(valorProposta).replace(",", "."));
              return (
                <div className="alert alert-info" style={{ fontSize: 12 }}>
                  Se aceito: você recebe <strong>{formatMoney(seuTake)}</strong>. O contratante vê {formatMoney(valorFreteParaLiquido(seuTake))} (inclui {COMISSAO_TRUKER_PERCENTUAL}% do TRUKER).
                  {frete.totalCustosEstimados != null && <> Descontando {formatMoney(frete.totalCustosEstimados)} de combustível+desgaste: <strong>{formatMoney(seuTake - frete.totalCustosEstimados)} líquido estimado</strong>.</>}
                </div>
              );
            })()}
            <button className="btn btn-primary" onClick={enviarProposta} disabled={loading} style={{ marginBottom: 10 }}>{loading ? "Enviando..." : "📨 Enviar Proposta"}</button>
            <button className="btn btn-secondary" onClick={() => setPropondoValor(false)}>Cancelar</button>
          </div>
        )}
    </>
  );

  return (
    <>
      <div className="only-mobile screen">
        <div className="header"><button className="back-btn" onClick={() => onNavigate("home-motorista")}>←</button><h1>Aceitar Frete</h1></div>
        <div className="content">{corpo}</div>
      </div>
      <DesktopShell tipo="motorista" active="inicio" onNavigate={onNavigate}>
        <div className="desktop-form-narrow">
          <button className="back-btn" style={{ marginBottom: 8 }} onClick={() => onNavigate("home-motorista")}>← Voltar</button>
          <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20 }}>Aceitar Frete</h1>
          {corpo}
        </div>
      </DesktopShell>
    </>
  );
}
