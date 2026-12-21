import { readFileSync, writeFileSync, existsSync, unlinkSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const STATION = { name: '八王子駅', lat: 35.65562, lng: 139.33891 };
const RADIUS = 500;
const DATA_FILE = 'data';
const HP_ENDPOINT = 'https://webservice.recruit.co.jp/hotpepper/gourmet/v1/';
const HP_CACHE = 'hotpepper-cache';
const HP_CACHE_HOURS = 24;
const OSM_FILE = 'osm-data';
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
const USER_AGENT = 'T05-Hachioji-Location-Analytics/1.0 (Tokyo University of Technology student project)';
const OSM_FOOD = ['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'izakaya', 'food_court', 'biergarten'];
const AREA_PREFIX = /^P-T\d+_/;
const AREA_SUFFIX = /\d+$/;

function readEnv() {
  if (!existsSync('.env')) return {};
  const env = {};
  readFileSync('.env', 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  });
  return env;
}

function distance(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanAreaName = (raw) => {
  const s = String(raw || '').normalize('NFKC').trim();
  return AREA_PREFIX.test(s) ? s.replace(AREA_PREFIX, '').replace(AREA_SUFFIX, '') : s;
};

function findCsvFiles(dir, depth = 0) {
  if (depth > 2) return [];
  let out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === 'node_modules') continue;
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) out = out.concat(findCsvFiles(p, depth + 1));
    else if (/\.csv$/i.test(name)) out.push(p);
  }
  return out;
}

function decodeCsv(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, ''); } catch { }
  return new TextDecoder('shift_jis').decode(buf);
}

function readAreaCentersFromCsv() {
  const found = new Map();
  for (const file of findCsvFiles('.')) {
    const text = decodeCsv(readFileSync(file));
    const lines = text.split(/\r?\n/).filter(Boolean);
    const head = (lines[0] || '').split(',').map((h) => h.trim());
    const iId = head.indexOf('area_id'), iName = head.indexOf('area_name'), iLat = head.indexOf('area_lat'), iLng = head.indexOf('area_lon');
    if (iId < 0 || iName < 0 || iLat < 0 || iLng < 0) continue;
    for (const line of lines.slice(1)) {
      const c = line.split(',');
      const id = c[iId]?.trim(), lat = Number(c[iLat]), lng = Number(c[iLng]);
      if (!id || found.has(id) || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      found.set(id, { machirepoAreaId: id, name: cleanAreaName(c[iName]), lat, lng, file });
    }
  }
  return [...found.values()];
}

function loadAreas() {
  if (!existsSync(DATA_FILE)) return { areas: [], updated: [] };
  const data = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  data.areas = Array.isArray(data.areas) ? data.areas : [];
  const updated = [];
  for (const c of readAreaCentersFromCsv()) {
    let a = data.areas.find((x) => x.machirepoAreaId === c.machirepoAreaId) || data.areas.find((x) => x.name === c.name);
    if (!a) { a = { id: c.name, name: c.name, radius: null }; data.areas.push(a); }
    if (a.lat === c.lat && a.lng === c.lng && a.machirepoAreaId === c.machirepoAreaId) continue;
    Object.assign(a, { machirepoAreaId: c.machirepoAreaId, lat: c.lat, lng: c.lng, description: '中心座標はマチレポ「来訪者居住地マップ」の area_lat / area_lon（同じ area_id）' });
    updated.push(`${c.name}（${c.file}）`);
  }
  if (updated.length) writeFileSync(DATA_FILE, JSON.stringify(data, null, 1));
  const areas = data.areas.filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng))
    .map((a) => ({ name: a.name, machirepoAreaId: a.machirepoAreaId ?? null, lat: a.lat, lng: a.lng }));
  return { areas, updated };
}

const withinAny = (centers, lat, lng) => Number.isFinite(lat) && Number.isFinite(lng)
  && centers.some((c) => distance(c.lat, c.lng, lat, lng) <= RADIUS);

async function fetchHotpepper(key, centers) {
  const byId = new Map();
  for (const c of centers) {
    let start = 1, available = 0;
    do {
      const url = new URL(HP_ENDPOINT);
      Object.entries({ key, lat: c.lat, lng: c.lng, range: 2, count: 100, start, format: 'json' })
        .forEach(([k, v]) => url.searchParams.set(k, v));
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`ホットペッパーAPI：HTTP ${res.status}`);
      const json = await res.json();
      const r = json.results || {};
      if (r.error) throw new Error(`ホットペッパーAPI：${[].concat(r.error)[0]?.message || 'エラー'}`);
      available = Number(r.results_available) || 0;
      [].concat(r.shop || []).forEach((s) => byId.set(s.id, s));
      start += 100;
      await sleep(1000);
    } while (start <= available);
    console.log(`  ・${c.name}：${available} 店`);
  }
  return [...byId.values()]
    .map((s) => ({ ...s, lat: Number(s.lat), lng: Number(s.lng) }))
    .filter((s) => withinAny(centers, s.lat, s.lng))
    .map((s) => ({
      source: 'hotpepper',
      sourceId: s.id,
      name: s.name,
      genre: s.genre?.name ?? null,
      category: s.genre?.name ?? null,
      hours: s.open || null,
      lunch: s.lunch || null,
      address: s.address || null,
      lat: s.lat,
      lng: s.lng,
      url: s.urls?.pc || null,
    }));
}

function osmCategory(t) {
  const name = String(t['name:ja'] || t.name || '').normalize('NFKC').toLowerCase();
  const c = String(t.cuisine || '').toLowerCase();
  if (/(居酒屋|izakaya)/.test(name)) return '居酒屋・バー';
  if (/(ラーメン|らーめん|らあめん|ら[~〜～ー]めん|拉麺|中華そば|つけ麺|油そば|まぜそば|ramen)/.test(name) || /ramen/.test(c)) return 'ラーメン';
  if (/(うどん|饂飩|そば|蕎麦|udon|soba)/.test(name) || /(soba|udon)/.test(c)) return 'そば・うどん';
  if (/(焼肉|yakiniku)/.test(name) || /(yakiniku|bbq|barbecue)/.test(c)) return '焼肉';
  if (t.amenity === 'cafe' || /(coffee|cafe|cake|crepe|donut|ice_cream|dessert|tea)/.test(c)) return 'カフェ';
  if (['bar', 'pub', 'biergarten', 'izakaya'].includes(t.amenity)) return '居酒屋・バー';
  if (t.amenity === 'fast_food') return /(sushi|tonkatsu|japanese)/.test(c) ? 'レストラン' : 'ファストフード';
  if (t.amenity === 'restaurant') return /(burger|beef_bowl|fried_chicken)/.test(c) ? 'ファストフード' : 'レストラン';
  return 'その他';
}
function osmAddress(t) {
  if (t['addr:full']) return t['addr:full'];
  const parts = ['addr:province', 'addr:city', 'addr:suburb', 'addr:quarter', 'addr:neighbourhood', 'addr:block_number', 'addr:housenumber'].map((k) => t[k]).filter(Boolean);
  return parts.length ? parts.join('') : null;
}
const FACILITY_TAGS = ['amenity', 'shop', 'office', 'building', 'government', 'power'];
function facilityType(t) {
  if (['school', 'university', 'college'].includes(t.amenity)) return '学校';
  if (t.office === 'government' || ['townhall', 'courthouse', 'police', 'post_office', 'library', 'community_centre'].includes(t.amenity)) return '公共施設';
  if (t.power || t.man_made) return 'その他';
  if (t.shop || t.building === 'retail') return '商業施設';
  if (t.office || t.building === 'office') return 'オフィス';
  if (t.building === 'commercial') return '商業・業務ビル';
  return 'その他';
}

async function overpass(query) {
  let lastError;
  for (let round = 0; round < 3; round++) {
    if (round) { console.log(`  …混雑しているため ${round * 15} 秒後に再試行します`); await sleep(round * 15000); }
    for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT, Accept: 'application/json' },
        body: `data=${encodeURIComponent(query)}`,
      });
      const text = await res.text();
      if (!res.ok || !text.trim().startsWith('{')) throw new Error(`${endpoint}：HTTP ${res.status}`);
      return { endpoint, json: JSON.parse(text) };
    } catch (e) {
      lastError = e;
    }
    }
  }
  throw lastError;
}

async function fetchOsm(centers) {
  const parts = centers.map((c) => {
    const a = `(around:${RADIUS},${c.lat},${c.lng})`;
    return `nwr${a}["amenity"~"^(${OSM_FOOD.join('|')})$"];
  nwr${a}["amenity"~"^(school|university|college)$"];
  nwr${a}["office"];
  nwr${a}["shop"~"^(mall|department_store|supermarket|convenience|electronics)$"];
  nwr${a}["building"~"^(commercial|retail|office)$"]["name"];`;
  }).join('\n  ');
  const c0 = centers[0];
  const query = `[out:json][timeout:180];
(
  ${parts}
  nwr(around:6000,${c0.lat},${c0.lng})["railway"="station"]["name"];
);
out center tags;`;
  const { endpoint, json } = await overpass(query);
  const pos = (e) => ({ lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon });
  const restaurants = [], facilities = [], stations = [];
  const seen = new Set();
  for (const e of json.elements || []) {
    const id = `${e.type}/${e.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const t = e.tags || {};
    const { lat, lng } = pos(e);
    if (t.railway === 'station') {
      if (Number.isFinite(lat)) stations.push({ sourceId: id, name: t['name:ja'] || t.name, lat, lng, operator: t.operator || null });
      continue;
    }
    if (!withinAny(centers, lat, lng)) continue;
    const base = { source: 'osm', sourceId: id, lat, lng };
    if (OSM_FOOD.includes(t.amenity)) {
      const name = t['name:ja'] || t.name;
      if (!name) continue;
      restaurants.push({
        ...base, name,
        genre: [t.amenity, t.cuisine].filter(Boolean).join(' / '),
        category: osmCategory(t),
        hours: t.opening_hours || null,
        address: osmAddress(t),
        url: t.website || null,
      });
    } else {
      const tags = Object.fromEntries(FACILITY_TAGS.filter((k) => t[k]).map((k) => [k, t[k]]));
      facilities.push({ ...base, name: t['name:ja'] || t.name || null, category: facilityType(t), address: osmAddress(t), tags });
    }
  }
  return { endpoint, timestamp: json.osm3s?.timestamp_osm_base ?? null, restaurants, facilities, stations };
}

async function main() {
  const env = readEnv();
  const key = (process.env.HOTPEPPER_API_KEY || env.HOTPEPPER_API_KEY || '').trim();
  const now = new Date().toISOString();

  const { areas, updated } = loadAreas();
  if (updated.length) console.log(`マチレポのCSVからエリアの位置を data に追加しました：${updated.join('、')}`);
  const centers = areas.length ? areas : [{ ...STATION, machirepoAreaId: null }];
  console.log(`対象エリア（半径${RADIUS}m）：${centers.map((c) => c.name).join('、')}`);
  const missing = existsSync(DATA_FILE)
    ? [...new Set(JSON.parse(readFileSync(DATA_FILE, 'utf8')).pedestrianTraffic?.map((r) => r.areaId) || [])].filter((n) => !centers.some((c) => c.name === n))
    : [];
  if (missing.length) console.log(`位置がないため取得できないエリア：${missing.join('、')}（マチレポの「来訪者居住地マップ」CSVをこのフォルダに入れて再実行してください）`);

  console.log('OpenStreetMap：飲食店・周辺施設を取得しています（1〜2分かかることがあります）…');
  try {
    const osm = await fetchOsm(centers);
    writeFileSync(OSM_FILE, JSON.stringify({
      source: 'OpenStreetMap', license: 'ODbL', attribution: '© OpenStreetMap contributors',
      fetchedAt: now, osmTimestamp: osm.timestamp, endpoint: osm.endpoint,
      radius: RADIUS, areas: centers, stations: osm.stations,
      restaurants: osm.restaurants, facilities: osm.facilities,
    }, null, 1));
    console.log(`  → 飲食店 ${osm.restaurants.length} 件、周辺施設 ${osm.facilities.length} 件、駅 ${osm.stations.length} 件を ${OSM_FILE} に保存しました`);
  } catch (e) {
    console.error(`  × OpenStreetMap の取得に失敗しました：${e.message}`);
  }

  if (!key) {
    console.log('ホットペッパー：.env に HOTPEPPER_API_KEY が設定されていないため、取得しませんでした');
    return;
  }
  console.log('ホットペッパー グルメサーチAPI：店舗を取得しています…');
  try {
    const shops = await fetchHotpepper(key, centers);
    writeFileSync(HP_CACHE, JSON.stringify({
      source: 'ホットペッパー グルメサーチAPI', credit: 'Powered by ホットペッパーグルメ Webサービス',
      fetchedAt: now, expiresAt: new Date(Date.now() + HP_CACHE_HOURS * 3600e3).toISOString(),
      radius: RADIUS, areas: centers, shops: shops.map((s) => ({ ...s, fetchedAt: now })),
    }, null, 1));
    console.log(`  → ${shops.length} 店を ${HP_CACHE} に保存しました（利用規約により ${HP_CACHE_HOURS} 時間後に期限切れ）`);
  } catch (e) {
    console.error(`  × ホットペッパーの取得に失敗しました：${e.message}`);
  }
}

if (process.argv.includes('--clean')) {
  if (existsSync(HP_CACHE)) { unlinkSync(HP_CACHE); console.log(`${HP_CACHE} を削除しました`); }
} else {
  main();
}
