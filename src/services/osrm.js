import { api } from "./api";
import { avisar } from "../utils/avisos";

// Busca a rota real entre 2 pontos "lng,lat". Retorna { geometry, distance,
// duration } ou null se tudo falhar. OSRM é o padrão e o Google (via backend) a
// reserva -- decisão e motivos em truker-app/docs/ROTAS.md.
//
// router.project-osrm.org é o servidor público de demonstração: sem garantia
// de disponibilidade e com limite de uso. Por isso: timeout pra não deixar a
// promise pendurada, 1 nova tentativa e cache em memória -- a Home remonta o
// mapa quando o GPS chega, e sem cache isso refazia a mesma consulta.
const TIMEOUT_MS = 8000;
const TENTATIVAS = 2;
const LIMITE_CACHE = 30;
const cache = new Map();

async function consultarOSRM(start, end) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${start};${end}?overview=full&geometries=geojson`,
      { signal: controller.signal }
    );
    if (!r.ok) return null;
    const data = await r.json();
    return data.routes?.[0] || null;
  } finally {
    clearTimeout(timeoutId);
  }
}

const paraLatLng = (lngLat) => lngLat.split(",").reverse().join(",");

async function consultarReservaGoogle(start, end) {
  const token = localStorage.getItem("truker_token");
  if (!token) return null;
  return api("GET", `/api/maps/rota?origem=${paraLatLng(start)}&destino=${paraLatLng(end)}`, null, token);
}

async function buscarSemCache(start, end) {
  for (let i = 0; i < TENTATIVAS; i++) {
    try {
      const rota = await consultarOSRM(start, end);
      if (rota) return rota;
    } catch { /* timeout/rede: cai na próxima tentativa */ }
  }
  try {
    return await consultarReservaGoogle(start, end);
  } catch {
    return null;
  }
}

export async function buscarRotaOSRM(start, end) {
  const chave = `${start};${end}`;
  if (cache.has(chave)) return cache.get(chave);
  const rota = await buscarSemCache(start, end);
  if (!rota) {
    avisar("Não foi possível traçar a rota no mapa agora.");
    return null;
  }
  if (cache.size >= LIMITE_CACHE) cache.delete(cache.keys().next().value);
  cache.set(chave, rota);
  return rota;
}
