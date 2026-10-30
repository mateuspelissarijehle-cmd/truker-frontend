import { useState, useEffect, useRef } from "react";
import { useAuth } from "../../context/useAuth";
import { api } from "../../services/api";
import { formatMoney, formatKm, formatPeso } from "../../utils/format";
import { TIPOS_CARGA, labelCarga } from "../../data/catalogos";
import { Loading } from "../../components/Loading";
import { StatusBadge } from "../../components/StatusBadge";
import { MapaLeaflet } from "../../components/MapaLeaflet";
import { CampoCidadeAutocomplete } from "../../components/CampoCidadeAutocomplete";
import { BottomNavMotorista } from "../../components/BottomNavMotorista";
import { DesktopShell } from "../../components/DesktopShell";
import { watchPosition, clearWatch } from "../../services/geolocation";
import { avisar, avisarFalha } from "../../utils/avisos";

// ─────────────────────────────────────────────
// MOTORISTA HOME — ✅ toggle online chama API
// ─────────────────────────────────────────────
export function MotoristaHome({ onNavigate }) {
  const { user, token } = useAuth();
  const [disponiveis, setDisponiveis] = useState([]);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(() => { try { return localStorage.getItem("truker_online") === "true"; } catch { return false; } });
  const [erroOnline, setErroOnline] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("todos");
  const [filtroPeso, setFiltroPeso] = useState("todos");
  const [buscaCidade, setBuscaCidade] = useState("");
  const [buscaCidadeDebounced, setBuscaCidadeDebounced] = useState("");
  const [kmVazio, setKmVazio] = useState(0);
  const [metaKmVazio, setMetaKmVazio] = useState(800);

  // Busca km vazio real do dia (e a meta mensal do motorista, editável em Finanças)
  useEffect(() => {
    api("GET", "/api/motoristas/ganhos", null, token)
      .then(d => {
        setKmVazio(parseFloat(d.km_vazio_hoje || 0));
        if (d?.meta_km_vazio) setMetaKmVazio(parseFloat(d.meta_km_vazio));
      })
      .catch(avisarFalha("Não foi possível atualizar alguns dados. Verifique sua conexão."));
  }, [token]);
  const [posicaoAtual, setPosicaoAtual] = useState(null);
  const [fretesAtivos, setFretesAtivos] = useState([]);
  const [propostasPendentes, setPropostasPendentes] = useState(0);
  const [convitesPendentes, setConvitesPendentes] = useState(0);
  const [temDisponibilidadeAtiva, setTemDisponibilidadeAtiva] = useState(false);
  const [seguroValido, setSeguroValido] = useState(true);
  const [bloqueadoHigienizacao, setBloqueadoHigienizacao] = useState(false);
  const [placaCavalo, setPlacaCavalo] = useState("");
  const [conjuntoAtivo, setConjuntoAtivo] = useState(null);
  const posicaoRef = useRef(null);

  // Placa do cavalo mecânico + conjunto (carroceria) ativo, pro resumo no header
  useEffect(() => {
    api("GET", "/api/motoristas/perfil", null, token)
      .then(d => setPlacaCavalo(d.placa_veiculo || ""))
      .catch(avisarFalha("Não foi possível atualizar alguns dados. Verifique sua conexão."));
    api("GET", "/api/motoristas/conjuntos", null, token)
      .then(lista => setConjuntoAtivo(Array.isArray(lista) ? (lista.find(c => c.ativo) || null) : null))
      .catch(avisarFalha("Não foi possível atualizar alguns dados. Verifique sua conexão.", () => setConjuntoAtivo(null)));
  }, [token]);

  // Verifica se há contrapropostas do contratante aguardando resposta do motorista
  useEffect(() => {
    api("GET", "/api/fretes/propostas/minhas", null, token)
      .then(lista => setPropostasPendentes(lista.filter(p => p.status === "pendente" && p.rodada === 2).length))
      .catch(avisarFalha("Não foi possível atualizar alguns dados. Verifique sua conexão."));
  }, [token]);

  // Verifica se há convites diretos de contratantes aguardando resposta
  useEffect(() => {
    api("GET", "/api/fretes/convidados", null, token)
      .then(lista => setConvitesPendentes(lista.length))
      .catch(avisarFalha("Não foi possível atualizar alguns dados. Verifique sua conexão."));
  }, [token]);

  // Verifica se já existe um anúncio de disponibilidade ativo (pra decidir se mostra o convite pra publicar)
  useEffect(() => {
    api("GET", "/api/motoristas/disponibilidade", null, token)
      .then(() => setTemDisponibilidadeAtiva(true))
      .catch(err => {
        setTemDisponibilidadeAtiva(false);
        // 404 aqui é normal: significa só que não há anúncio ativo.
        if (err.status !== 404) avisar("Não foi possível atualizar alguns dados. Verifique sua conexão.");
      });
  }, [token]);

  // Seguro é obrigatório pra aceitar fretes — avisa na Home se estiver faltando/vencido
  useEffect(() => {
    api("GET", "/api/motoristas/seguro", null, token)
      .then(s => setSeguroValido(!!s.valido))
      .catch(avisarFalha("Não foi possível atualizar alguns dados. Verifique sua conexão."));
  }, [token]);

  // Item 5 (27/08/2026): avisa na Home se o veículo está bloqueado pra grão
  // por falta de lavagem pós-fertilizante — mesmo padrão do aviso de seguro.
  useEffect(() => {
    api("GET", "/api/motoristas/higienizacao/status", null, token)
      .then(s => setBloqueadoHigienizacao(!!s.bloqueado))
      .catch(avisarFalha("Não foi possível atualizar alguns dados. Verifique sua conexão."));
  }, [token]);

  // GPS para mostrar no mapa
  useEffect(() => {
    let handle = null;
    let cancelado = false;
    watchPosition(
      coords => { setPosicaoAtual(coords); posicaoRef.current = coords; },
      err => console.error("GPS home:", err)
    ).then(h => { if (cancelado) clearWatch(h); else handle = h; })
      .catch(err => console.error("GPS home (start):", err.message));
    return () => { cancelado = true; if (handle) clearWatch(handle); };
  }, []);

  // Envia posição para o backend a cada 30s para todos os fretes ativos
  useEffect(() => {
    if (fretesAtivos.length === 0 || !token) return;
    const interval = setInterval(async () => {
      if (!posicaoRef.current) return;
      try {
        for (const f of fretesAtivos) {
          await api("PATCH", "/api/motoristas/localizacao", {
            lat: posicaoRef.current.lat,
            lng: posicaoRef.current.lng,
            freteId: f.id,
          }, token);
        }
      } catch (e) { console.error("GPS send home:", e.message); }
    }, 30000);
    return () => clearInterval(interval);
  }, [fretesAtivos, token]);

  // Debounce da busca por cidade antes de consultar o backend
  useEffect(() => {
    const t = setTimeout(() => setBuscaCidadeDebounced(buscaCidade.trim()), 400);
    return () => clearTimeout(t);
  }, [buscaCidade]);

  // Carrega fretes disponíveis quando fica online ou quando a busca por cidade muda
  useEffect(() => {
    if (!online) { queueMicrotask(() => { setDisponiveis([]); setLoading(false); }); return; }
    queueMicrotask(() => setLoading(true));
    const qs = buscaCidadeDebounced ? `?busca_origem_cidade=${encodeURIComponent(buscaCidadeDebounced)}` : "";
    api("GET", `/api/fretes/disponiveis${qs}`, null, token)
      .then(setDisponiveis).catch(avisarFalha("Não foi possível carregar os fretes. Verifique sua conexão.", () => setDisponiveis([]))).finally(() => setLoading(false));
  }, [online, buscaCidadeDebounced, token]);

  // Carrega fretes ativos do motorista (aceito/coletando/em_rota)
  useEffect(() => {
    api("GET", "/api/fretes", null, token)
      .then(todos => setFretesAtivos(todos.filter(f => ["aceito", "coletando", "em_rota"].includes(f.status))))
      .catch(avisarFalha("Não foi possível carregar os fretes. Verifique sua conexão.", () => setFretesAtivos([])));
  }, [token]);

  // ✅ Toggle online/offline — atualiza no banco, com rollback se falhar
  const toggleOnline = async (val) => {
    const anterior = online;
    setOnline(val);
    localStorage.setItem("truker_online", val ? "true" : "false");
    setErroOnline("");
    try {
      await api("PATCH", "/api/motoristas/online", { online: val }, token);
    } catch (e) {
      setOnline(anterior);
      localStorage.setItem("truker_online", anterior ? "true" : "false");
      setErroOnline("Não foi possível atualizar seu status. Tente novamente.");
      console.error("Erro ao atualizar status online:", e.message);
    }
  };

  const pctMeta = Math.min(100, Math.round((kmVazio / metaKmVazio) * 100));

  const filtrados = disponiveis.filter(f => {
    if (filtroTipo !== "todos" && f.tipo_frete !== filtroTipo) return false;
    const peso = f.peso_tons || 0;
    if (filtroPeso === "leve" && peso > 3) return false;
    if (filtroPeso === "medio" && (peso < 3 || peso > 14)) return false;
    if (filtroPeso === "pesado" && peso < 14) return false;
    return true;
  });

  const marcadoresFretes = disponiveis
    .filter(f => f.origem_lat && f.origem_lng)
    .map(f => ({ lat: parseFloat(f.origem_lat), lng: parseFloat(f.origem_lng), label: f.origem_cidade || "Frete" }));

  // Rotas otimizadas: ordenar por proximidade do motorista (greedy)
  const rotasAtivas = [...fretesAtivos]
    .filter(f => f.origem_lat && (f.dest_lat || f.destino_lat))
    .sort((a, b) => {
      if (!posicaoAtual) return 0;
      const dA = Math.pow(parseFloat(a.origem_lat) - posicaoAtual.lat, 2) + Math.pow(parseFloat(a.origem_lng) - posicaoAtual.lng, 2);
      const dB = Math.pow(parseFloat(b.origem_lat) - posicaoAtual.lat, 2) + Math.pow(parseFloat(b.origem_lng) - posicaoAtual.lng, 2);
      return dA - dB;
    })
    .map(f => ({
      origem: { lat: parseFloat(f.origem_lat), lng: parseFloat(f.origem_lng), label: f.origem_cidade || "Coleta" },
      destino: { lat: parseFloat(f.dest_lat || f.destino_lat), lng: parseFloat(f.dest_lng || f.destino_lng), label: f.dest_cidade || f.destino_cidade || "Entrega" },
    }));

  return (
    <>
    <div className="only-mobile screen">
      <div className="header" style={{ alignItems: "flex-start" }}>
        <div style={{ textAlign: "left" }}>
          <div style={{ fontSize: 11, color: "var(--text2)", display: "flex", alignItems: "center" }}>
            <span className={online ? "online-dot" : "offline-dot"} />
            {online ? "Online — aceitando fretes" : "Offline"}
          </div>
          <h1>{user?.nome?.split(" ")[0] || "Motorista"}</h1>
          {(placaCavalo || conjuntoAtivo) && (
            <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 2 }}>
              🚛 {placaCavalo || "cavalo não cadastrado"}
              {conjuntoAtivo ? ` · ${conjuntoAtivo.carroceria_label || conjuntoAtivo.nome}` : ""}
            </div>
          )}
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12, paddingTop: 2 }}>
          <label className="toggle">
            <input type="checkbox" checked={online} onChange={e => toggleOnline(e.target.checked)} />
            <span className="toggle-slider" />
          </label>
        </div>
      </div>
      <div className="content">
        {erroOnline && <div className="alert alert-error" style={{ marginBottom: 14 }}>{erroOnline}</div>}
        {!seguroValido && (
          <div className="card" style={{ borderColor: "var(--red)", borderWidth: 2, cursor: "pointer", marginBottom: 14 }} onClick={() => onNavigate("seguro-motorista")}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 24 }}>🛡️</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Registre seu seguro pra poder aceitar fretes</div>
                <div style={{ fontSize: 12, color: "var(--text3)" }}>Toque para regularizar</div>
              </div>
              <span style={{ color: "var(--text3)", fontSize: 18 }}>›</span>
            </div>
          </div>
        )}
        {bloqueadoHigienizacao && (
          <div className="card" style={{ borderColor: "var(--red)", borderWidth: 2, cursor: "pointer", marginBottom: 14 }} onClick={() => onNavigate("lavagem-veiculo")}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 24 }}>🧼</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Veículo bloqueado pra frete de grão</div>
                <div style={{ fontSize: 12, color: "var(--text3)" }}>Registre a lavagem pós-fertilizante pra liberar</div>
              </div>
              <span style={{ color: "var(--text3)", fontSize: 18 }}>›</span>
            </div>
          </div>
        )}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: "var(--text2)", marginBottom: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>Oportunidades</div>
          <div style={{ display: "flex", gap: 8 }}>
            <div className="card" style={{ flex: 1, textAlign: "center", padding: "12px 6px", cursor: "pointer", position: "relative" }} onClick={() => onNavigate("minhas-propostas")}>
              {propostasPendentes > 0 && (
                <span style={{ position: "absolute", top: 6, right: 6, background: "var(--red)", color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 800, padding: "1px 6px", minWidth: 16 }}>{propostasPendentes}</span>
              )}
              <div style={{ fontSize: 22, marginBottom: 4 }}>📨</div>
              <div style={{ fontSize: 11, fontWeight: 700 }}>Propostas</div>
            </div>
            <div className="card" style={{ flex: 1, textAlign: "center", padding: "12px 6px", cursor: "pointer", position: "relative" }} onClick={() => onNavigate("convites-motorista")}>
              {convitesPendentes > 0 && (
                <span style={{ position: "absolute", top: 6, right: 6, background: "var(--red)", color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 800, padding: "1px 6px", minWidth: 16 }}>{convitesPendentes}</span>
              )}
              <div style={{ fontSize: 22, marginBottom: 4 }}>🎯</div>
              <div style={{ fontSize: 11, fontWeight: 700 }}>Convites</div>
            </div>
            <div className="card" style={{ flex: 1, textAlign: "center", padding: "12px 6px", cursor: "pointer" }} onClick={() => onNavigate("disponibilidade-motorista")}>
              <div style={{ fontSize: 22, marginBottom: 4 }}>📢</div>
              <div style={{ fontSize: 11, fontWeight: 700 }}>Disponibilidade</div>
              {temDisponibilidadeAtiva && <div style={{ fontSize: 9, color: "var(--green)", marginTop: 2, fontWeight: 700 }}>● ativa</div>}
            </div>
          </div>
        </div>
        <div className="km-vazio-bar">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#888" }}>📊 KM VAZIO HOJE</span>
            <span style={{ fontSize: 11, color: "var(--text2)" }}>Meta: {formatKm(metaKmVazio)}</span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 6 }}>
            <span style={{ fontSize: 24, fontWeight: 800, color: pctMeta > 100 ? "var(--red)" : pctMeta > 75 ? "var(--orange)" : "var(--green)" }}>{formatKm(kmVazio)}</span>
            <span style={{ fontSize: 12, color: "var(--text2)" }}>({pctMeta}% da meta)</span>
          </div>
          <div className="progress-bar">
            <div className={`progress-fill ${pctMeta > 100 ? "red" : pctMeta > 75 ? "" : "green"}`} style={{ width: `${Math.min(pctMeta, 100)}%` }} />
          </div>
        </div>

        <MapaLeaflet
          key={`home-map-${rotasAtivas.length}-${posicaoAtual ? 1 : 0}`}
          lat={posicaoAtual?.lat}
          lng={posicaoAtual?.lng}
          height={rotasAtivas.length > 0 ? 220 : 180}
          marcadores={rotasAtivas.length === 0 ? marcadoresFretes : []}
          rotas={rotasAtivas}
        />

        {fretesAtivos.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: "var(--text3)", marginBottom: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>
              🚛 Fretes em andamento ({fretesAtivos.length})
            </div>
            {fretesAtivos.map((f, idx) => {
              const cores = ["#C9A84C", "#2D7A3A", "#2563EB", "#9333EA", "#EF4444"];
              const cor = cores[idx % cores.length];
              return (
                <div key={f.id} style={{ background: "var(--surface)", borderRadius: 12, padding: "12px 14px", marginBottom: 8, border: `2px solid ${cor}`, cursor: "pointer" }}
                  onClick={() => onNavigate("em-transito", f)}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <div style={{ width: 20, height: 20, borderRadius: "50%", background: cor, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800 }}>{idx + 1}</div>
                      <StatusBadge status={f.status} />
                    </div>
                    <span style={{ color: "var(--green)", fontWeight: 800, fontSize: 14 }}>{formatMoney(f.valor_motorista || 0)}</span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{f.origem_cidade || "—"} → {f.dest_cidade || "—"}</div>
                  <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 2 }}>📏 {formatKm(f.distancia_km)} · 📦 {labelCarga(f.tipo_carga)}</div>
                </div>
              );
            })}
          </div>
        )}
        <div style={{ marginBottom: 12 }}>
          <CampoCidadeAutocomplete
            label={null}
            value={buscaCidade}
            onChange={setBuscaCidade}
            onSelecionar={({ cidade }) => setBuscaCidade(cidade)}
            placeholder="🔍 Buscar por cidade de origem"
            inputStyle={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 13, fontFamily: "Inter, sans-serif" }}
          />
        </div>
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 11, color: "var(--text2)", marginBottom: 6, fontWeight: 700, textTransform: "uppercase" }}>Tipo de frete</div>
          <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }}>
            {[["todos", "Todos"], ["urbano", "🏙️ Urbano"], ["intermunicipal", "🛣️ Intermunic."], ["interestadual", "🗺️ Interestadual"]].map(([id, label]) => (
              <button key={id} onClick={() => setFiltroTipo(id)} style={{ padding: "6px 12px", borderRadius: 20, border: "1px solid", borderColor: filtroTipo === id ? "var(--orange)" : "var(--border)", background: filtroTipo === id ? "var(--orange)" : "var(--dark3)", color: filtroTipo === id ? "#fff" : "var(--text3)", fontSize: 11, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", fontFamily: "Inter, sans-serif" }}>{label}</button>
            ))}
          </div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: "var(--text2)", marginBottom: 6, fontWeight: 700, textTransform: "uppercase" }}>Peso da carga</div>
          <div style={{ display: "flex", gap: 6 }}>
            {[["todos", "Todos"], ["leve", "Até 3t"], ["medio", "3–14t"], ["pesado", "+14t"]].map(([id, label]) => (
              <button key={id} onClick={() => setFiltroPeso(id)} style={{ padding: "6px 12px", borderRadius: 20, border: "1px solid", borderColor: filtroPeso === id ? "var(--orange)" : "var(--border)", background: filtroPeso === id ? "var(--orange)" : "var(--dark3)", color: filtroPeso === id ? "#fff" : "var(--text3)", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "Inter, sans-serif" }}>{label}</button>
            ))}
          </div>
        </div>

        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>
          {online ? `${filtrados.length || disponiveis.length} Fretes Disponíveis` : "Você está offline"}
        </div>

        {!online && (
          <div className="card" style={{ textAlign: "center", padding: 32, color: "var(--text2)" }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>😴</div>
            <p style={{ fontWeight: 600 }}>Você está offline</p>
            <p style={{ fontSize: 13, marginTop: 4 }}>Ative o toggle para receber fretes</p>
          </div>
        )}

        {online && loading && <Loading />}

        {online && !loading && (disponiveis.length === 0 ? (
          <div className="card" style={{ textAlign: "center", padding: 32, color: "var(--text2)" }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>🔍</div>
            <p style={{ fontWeight: 600 }}>Nenhum frete disponível</p>
            <p style={{ fontSize: 13, marginTop: 4, color: "#444" }}>Novos fretes aparecem aqui automaticamente</p>
          </div>
        ) : (filtrados.length > 0 ? filtrados : disponiveis).map(f => {
          const cargaObj = TIPOS_CARGA.find(c => c.id === f.tipo_carga);
          return (
            <div key={f.id} className="uber-card" onClick={() => onNavigate("aceitar-frete", f)} style={f.prioridade_rota ? { borderColor: "var(--gold)" } : undefined}>
              <div className="uber-card-header">
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                    <span className="tag-chip">{cargaObj?.icon || "📦"} {cargaObj?.label || f.tipo_carga}</span>
                    <span className="tag-chip">📏 {formatKm(f.distancia_km)}</span>
                    {f.prioridade_rota && <span className="tag-chip">📍 Perto da sua última entrega</span>}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{f.origem_cidade || "—"} → {f.dest_cidade || "—"}</div>
                  <div style={{ fontSize: 12, color: "var(--text2)", marginTop: 4 }}>⚖️ {formatPeso(f.peso_tons)} · 🚛 {f.tipo_veiculo}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="price">{formatMoney(f.valor_motorista || 0)}</div>
                  <div style={{ fontSize: 11, color: "var(--text2)" }}>motorista</div>
                  {f.valorLiquidoEstimado != null && (
                    <div style={{ fontSize: 11, color: f.valorLiquidoEstimado >= 0 ? "var(--green)" : "var(--red)", fontWeight: 700, marginTop: 2 }}>
                      ≈ {formatMoney(f.valorLiquidoEstimado)} líquido
                    </div>
                  )}
                </div>
              </div>
              <div className="uber-card-footer">
                <span style={{ fontSize: 12, color: "var(--text2)" }}>📍 {f.distancia_motorista_km || "?"} km de você</span>
                <button className="btn btn-primary btn-sm" onClick={e => { e.stopPropagation(); onNavigate("aceitar-frete", f); }}>Ver frete</button>
              </div>
            </div>
          );
        }))}
      </div>
      <BottomNavMotorista active="inicio" onNavigate={onNavigate} />
    </div>

    {/* Desktop: primeira tela desktop do motorista (item 6, 08/09/2026 --
        não existia nenhum tratamento antes, motorista era só o app mobile).
        Mesmo shell (TopNavDesktop) das telas do solicitante -- barra lateral
        com status/alertas/oportunidades fixa, conteúdo principal (mapa +
        fretes) com a largura real da tela, grade de cards em vez de lista
        empilhada. */}
    <DesktopShell tipo="motorista" active="inicio" onNavigate={onNavigate}>
      <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 24, alignItems: "start" }}>
        <div style={{ position: "sticky", top: 16 }}>
          <div className="card" style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <div style={{ fontSize: 13, color: "var(--text2)", display: "flex", alignItems: "center" }}>
                <span className={online ? "online-dot" : "offline-dot"} />
                {online ? "Online" : "Offline"}
              </div>
              <label className="toggle">
                <input type="checkbox" checked={online} onChange={e => toggleOnline(e.target.checked)} />
                <span className="toggle-slider" />
              </label>
            </div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{user?.nome?.split(" ")[0] || "Motorista"}</div>
            {(placaCavalo || conjuntoAtivo) && (
              <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 4 }}>
                🚛 {placaCavalo || "cavalo não cadastrado"}
                {conjuntoAtivo ? ` · ${conjuntoAtivo.carroceria_label || conjuntoAtivo.nome}` : ""}
              </div>
            )}
          </div>
          {erroOnline && <div className="alert alert-error" style={{ marginBottom: 14 }}>{erroOnline}</div>}
          {!seguroValido && (
            <div className="card" style={{ borderColor: "var(--red)", borderWidth: 2, cursor: "pointer", marginBottom: 14 }} onClick={() => onNavigate("seguro-motorista")}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 22 }}>🛡️</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Registre seu seguro pra aceitar fretes</div>
                </div>
              </div>
            </div>
          )}
          {bloqueadoHigienizacao && (
            <div className="card" style={{ borderColor: "var(--red)", borderWidth: 2, cursor: "pointer", marginBottom: 14 }} onClick={() => onNavigate("lavagem-veiculo")}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 22 }}>🧼</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Veículo bloqueado pra frete de grão</div>
                </div>
              </div>
            </div>
          )}
          <div style={{ fontSize: 11, color: "var(--text2)", marginBottom: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>Oportunidades</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
            <div className="card" style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", position: "relative", padding: "12px 14px" }} onClick={() => onNavigate("minhas-propostas")}>
              <span style={{ fontSize: 20 }}>📨</span><span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>Propostas</span>
              {propostasPendentes > 0 && <span style={{ background: "var(--red)", color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 800, padding: "1px 7px" }}>{propostasPendentes}</span>}
            </div>
            <div className="card" style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", position: "relative", padding: "12px 14px" }} onClick={() => onNavigate("convites-motorista")}>
              <span style={{ fontSize: 20 }}>🎯</span><span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>Convites</span>
              {convitesPendentes > 0 && <span style={{ background: "var(--red)", color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 800, padding: "1px 7px" }}>{convitesPendentes}</span>}
            </div>
            <div className="card" style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", padding: "12px 14px" }} onClick={() => onNavigate("disponibilidade-motorista")}>
              <span style={{ fontSize: 20 }}>📢</span><span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>Disponibilidade</span>
              {temDisponibilidadeAtiva && <span style={{ fontSize: 9, color: "var(--green)", fontWeight: 700 }}>● ativa</span>}
            </div>
          </div>
          <div className="km-vazio-bar">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#888" }}>📊 KM VAZIO HOJE</span>
              <span style={{ fontSize: 11, color: "var(--text2)" }}>Meta: {formatKm(metaKmVazio)}</span>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 6 }}>
              <span style={{ fontSize: 22, fontWeight: 800, color: pctMeta > 100 ? "var(--red)" : pctMeta > 75 ? "var(--orange)" : "var(--green)" }}>{formatKm(kmVazio)}</span>
              <span style={{ fontSize: 12, color: "var(--text2)" }}>({pctMeta}%)</span>
            </div>
            <div className="progress-bar">
              <div className={`progress-fill ${pctMeta > 100 ? "red" : pctMeta > 75 ? "" : "green"}`} style={{ width: `${Math.min(pctMeta, 100)}%` }} />
            </div>
          </div>
        </div>

        <div>
          <MapaLeaflet
            key={`home-map-desktop-${rotasAtivas.length}-${posicaoAtual ? 1 : 0}`}
            lat={posicaoAtual?.lat}
            lng={posicaoAtual?.lng}
            height={340}
            marcadores={rotasAtivas.length === 0 ? marcadoresFretes : []}
            rotas={rotasAtivas}
          />

          {fretesAtivos.length > 0 && (
            <div style={{ margin: "18px 0" }}>
              <div style={{ fontSize: 12, color: "var(--text3)", marginBottom: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>
                🚛 Fretes em andamento ({fretesAtivos.length})
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 10 }}>
                {fretesAtivos.map((f, idx) => {
                  const cores = ["#C9A84C", "#2D7A3A", "#2563EB", "#9333EA", "#EF4444"];
                  const cor = cores[idx % cores.length];
                  return (
                    <div key={f.id} style={{ background: "var(--surface)", borderRadius: 12, padding: "12px 14px", border: `2px solid ${cor}`, cursor: "pointer" }}
                      onClick={() => onNavigate("em-transito", f)}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <div style={{ width: 20, height: 20, borderRadius: "50%", background: cor, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800 }}>{idx + 1}</div>
                          <StatusBadge status={f.status} />
                        </div>
                        <span style={{ color: "var(--green)", fontWeight: 800, fontSize: 14 }}>{formatMoney(f.valor_motorista || 0)}</span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{f.origem_cidade || "—"} → {f.dest_cidade || "—"}</div>
                      <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 2 }}>📏 {formatKm(f.distancia_km)} · 📦 {labelCarga(f.tipo_carga)}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 12, alignItems: "flex-end", margin: "18px 0 14px", flexWrap: "wrap" }}>
            <div style={{ flex: "2 1 260px" }}>
              <div style={{ fontSize: 11, color: "var(--text2)", marginBottom: 6, fontWeight: 700, textTransform: "uppercase" }}>Buscar por cidade</div>
              <CampoCidadeAutocomplete
                label={null}
                value={buscaCidade}
                onChange={setBuscaCidade}
                onSelecionar={({ cidade }) => setBuscaCidade(cidade)}
                placeholder="🔍 Cidade de origem"
                inputStyle={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 13, fontFamily: "Inter, sans-serif" }}
              />
            </div>
            <div style={{ flex: "1 1 220px" }}>
              <div style={{ fontSize: 11, color: "var(--text2)", marginBottom: 6, fontWeight: 700, textTransform: "uppercase" }}>Tipo de frete</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {[["todos", "Todos"], ["urbano", "🏙️"], ["intermunicipal", "🛣️"], ["interestadual", "🗺️"]].map(([id, label]) => (
                  <button key={id} onClick={() => setFiltroTipo(id)} style={{ padding: "9px 12px", borderRadius: 20, border: "1px solid", borderColor: filtroTipo === id ? "var(--orange)" : "var(--border)", background: filtroTipo === id ? "var(--orange)" : "var(--dark3)", color: filtroTipo === id ? "#fff" : "var(--text3)", fontSize: 11, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", fontFamily: "Inter, sans-serif" }}>{label}</button>
                ))}
              </div>
            </div>
            <div style={{ flex: "1 1 220px" }}>
              <div style={{ fontSize: 11, color: "var(--text2)", marginBottom: 6, fontWeight: 700, textTransform: "uppercase" }}>Peso</div>
              <div style={{ display: "flex", gap: 6 }}>
                {[["todos", "Todos"], ["leve", "Até 3t"], ["medio", "3–14t"], ["pesado", "+14t"]].map(([id, label]) => (
                  <button key={id} onClick={() => setFiltroPeso(id)} style={{ padding: "9px 12px", borderRadius: 20, border: "1px solid", borderColor: filtroPeso === id ? "var(--orange)" : "var(--border)", background: filtroPeso === id ? "var(--orange)" : "var(--dark3)", color: filtroPeso === id ? "#fff" : "var(--text3)", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "Inter, sans-serif" }}>{label}</button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 14 }}>
            {online ? `${filtrados.length || disponiveis.length} Fretes Disponíveis` : "Você está offline"}
          </div>

          {!online && (
            <div className="card" style={{ textAlign: "center", padding: 40, color: "var(--text2)" }}>
              <div style={{ fontSize: 40, marginBottom: 10 }}>😴</div>
              <p style={{ fontWeight: 600 }}>Você está offline</p>
              <p style={{ fontSize: 13, marginTop: 4 }}>Ative o toggle na barra lateral para receber fretes</p>
            </div>
          )}

          {online && loading && <Loading />}

          {online && !loading && (disponiveis.length === 0 ? (
            <div className="card" style={{ textAlign: "center", padding: 40, color: "var(--text2)" }}>
              <div style={{ fontSize: 40, marginBottom: 10 }}>🔍</div>
              <p style={{ fontWeight: 600 }}>Nenhum frete disponível</p>
              <p style={{ fontSize: 13, marginTop: 4, color: "#444" }}>Novos fretes aparecem aqui automaticamente</p>
            </div>
          ) : (
            <div className="ofertas-grid-desktop">
              {(filtrados.length > 0 ? filtrados : disponiveis).map(f => {
                const cargaObj = TIPOS_CARGA.find(c => c.id === f.tipo_carga);
                return (
                  <div key={f.id} className="uber-card" onClick={() => onNavigate("aceitar-frete", f)} style={f.prioridade_rota ? { borderColor: "var(--gold)" } : undefined}>
                    <div className="uber-card-header">
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                          <span className="tag-chip">{cargaObj?.icon || "📦"} {cargaObj?.label || f.tipo_carga}</span>
                          <span className="tag-chip">📏 {formatKm(f.distancia_km)}</span>
                        </div>
                        <div style={{ fontSize: 15, fontWeight: 700 }}>{f.origem_cidade || "—"} → {f.dest_cidade || "—"}</div>
                        <div style={{ fontSize: 12, color: "var(--text2)", marginTop: 4 }}>⚖️ {formatPeso(f.peso_tons)} · 🚛 {f.tipo_veiculo}</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="price">{formatMoney(f.valor_motorista || 0)}</div>
                        {f.valorLiquidoEstimado != null && (
                          <div style={{ fontSize: 11, color: f.valorLiquidoEstimado >= 0 ? "var(--green)" : "var(--red)", fontWeight: 700, marginTop: 2 }}>
                            ≈ {formatMoney(f.valorLiquidoEstimado)} líquido
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="uber-card-footer">
                      <span style={{ fontSize: 12, color: "var(--text2)" }}>📍 {f.distancia_motorista_km || "?"} km de você</span>
                      <button className="btn btn-primary btn-sm" onClick={e => { e.stopPropagation(); onNavigate("aceitar-frete", f); }}>Ver frete</button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </DesktopShell>
    </>
  );
}
