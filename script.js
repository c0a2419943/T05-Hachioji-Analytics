'use strict';

const CONFIG = {

  station: { name: '八王子駅', lat: 35.65562, lng: 139.33891 },
  analysisRadius: 500,
  mapZoom: 16,

  periods: {
    day:   { label: '昼', start: 11, end: 14 },
    night: { label: '夜', start: 18, end: 21 },
  },

  areaAssignRadius: 250,

  areaNamePrefix: /^P-T\d+_/,
  areaNameSuffix: /\d+$/,

  mainArea: '八王子駅',
  recommendScope: ['八王子駅'],
  areaOrder: ['八王子駅', '八王子駅北口', '八王子駅南口', '西八王子駅北口', '西八王子駅南口', '八王子みなみ野駅北口', '八王子みなみ野駅南口'],

  holidays: new Set([

    '2024-01-01', '2024-01-08', '2024-02-11', '2024-02-12', '2024-02-23', '2024-03-20', '2024-04-29', '2024-05-03', '2024-05-04', '2024-05-05', '2024-05-06',
    '2024-07-15', '2024-08-11', '2024-08-12', '2024-09-16', '2024-09-22', '2024-09-23', '2024-10-14', '2024-11-03', '2024-11-04', '2024-11-23',

    '2025-01-01', '2025-01-13', '2025-02-11', '2025-02-23', '2025-02-24', '2025-03-20', '2025-04-29', '2025-05-03', '2025-05-04', '2025-05-05', '2025-05-06',
    '2025-07-21', '2025-08-11', '2025-09-15', '2025-09-23', '2025-10-13', '2025-11-03', '2025-11-23', '2025-11-24',

    '2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20', '2026-04-29', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06',
    '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23', '2026-10-12', '2026-11-03', '2026-11-23',

    '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-21', '2027-03-22', '2027-04-29', '2027-05-03', '2027-05-04', '2027-05-05',
    '2027-07-19', '2027-08-11', '2027-09-20', '2027-09-23', '2027-10-11', '2027-11-03', '2027-11-23',
  ]),

  storageKey: 't05-hachioji-analysis:v1',
  uiStorageKey: 't05-hachioji-ui:v1',
  maxFileSize: 20 * 1024 * 1024,
  previewRows: 10,
  maxIssueList: 60,

  colors: {
    day: '#EA7C1E', dayFill: 'rgba(234,124,30,.18)', dayBand: 'rgba(234,124,30,.08)',
    night: '#2E6BE6', nightFill: 'rgba(46,107,230,.18)', nightBand: 'rgba(46,107,230,.08)',
    navy: '#14213D', both: '#7A5AF8', neutral: '#98A2B3', facility: '#475467',
    grid: '#EEF1F5', text: '#667085',
    weekday: '#344054', holiday: '#7A5AF8',
  },

  categories: ['居酒屋・バー', 'レストラン', 'カフェ', 'ラーメン', 'そば・うどん', '焼肉', 'ファストフード', 'その他'],
  categoryColors: {
    '居酒屋・バー': '#7A5AF8', 'レストラン': '#2E6BE6', 'カフェ': '#E8833A', 'ラーメン': '#C99A1E',
    'そば・うどん': '#8A6A3D', '焼肉': '#D14343', 'ファストフード': '#2BA39A', 'その他': '#98A2B3',
  },

  facilityTypes: ['オフィス', '商業施設', '公共施設', '学校', '商業・業務ビル', 'その他'],

  hotpepperCacheHours: 24,

  duplicateDistance: 50,

  duplicatePriority: ['hotpepper', 'osm', 'other'],
};

const DEFAULT_PERIODS = { day: { start: 11, end: 14 }, night: { start: 18, end: 21 } };

const MODES = ['day', 'night'];
const BUSINESS_TYPES = {
  day: { label: '昼型', short: '昼' },
  night: { label: '夜型', short: '夜' },
};

const periodText = (k) => `${CONFIG.periods[k].start}:00〜${CONFIG.periods[k].end}:00`;
const periodShort = (k) => `${CONFIG.periods[k].start}–${CONFIG.periods[k].end}時`;

const SOURCES = {
  hotpepper: { label: 'ホットペッパー', short: 'HP' },
  osm: { label: 'OpenStreetMap', short: 'OSM' },
  other: { label: 'その他', short: '他' },
};

const CRITERIA = [
  { key: 'traffic', label: '人流量', unit: '人/時', better: 'high', digits: 0, description: '対象時間帯の1時間あたり平均来訪者数（マチレポ・選択中の平日／休日）' },
  { key: 'hoursFit', label: '時間帯別の人流', unit: '%', better: 'high', digits: 1, description: '1日の時間帯別来訪者数の合計のうち、対象時間帯が占める割合（暫定の定義）' },
  { key: 'holiday', label: '休日の人流', unit: '人/時', better: 'high', digits: 0, description: '休日の対象時間帯の1時間あたり平均来訪者数（マチレポ）' },
  { key: 'competition', label: '競合店舗の状況', unit: '店', better: 'low', digits: 0, description: '半径内の競合店舗数（昼：ランチ営業 / 夜：深夜営業）' },
  { key: 'environment', label: '周辺環境', unit: '件', better: 'high', digits: 0, description: '半径内のオフィス・商業施設・公共施設・学校・商業・業務ビルの数（飲食店は競合店舗で評価するため含めない。暫定の定義）' },
];
const RATING_LABELS = { 5: '非常に良い', 4: '良い', 3: '普通', 2: 'やや悪い', 1: '悪い' };

const DEFAULT_EVALUATION = {
  status: 'provisional',
  maxScore: 100,
  weights: { traffic: 30, hoursFit: 20, holiday: 15, competition: 20, environment: 15 },
  radius: 500,
  lateCloseHour: 3,
  thresholds: {
    day: { traffic: null, hoursFit: null, holiday: null, competition: null, environment: null },
    night: { traffic: null, hoursFit: null, holiday: null, competition: null, environment: null },
  },
};

const DATASETS = {
  areas: {
    label: 'エリア', icon: 'pin', unit: '件',
    description: '分析対象エリアの名称と位置',
    fields: [
      { key: 'id', label: 'エリアID', type: 'area', aliases: ['エリアコード', 'コード', 'code'] },
      { key: 'name', label: 'エリア名', type: 'area', required: true, aliases: ['area_name', 'name', 'エリア', '地点名', '名称'] },
      { key: 'lat', label: '緯度', type: 'lat', aliases: ['latitude', 'lat', 'y'] },
      { key: 'lng', label: '経度', type: 'lng', aliases: ['longitude', 'lng', 'lon', 'long', 'x'] },
      { key: 'radius', label: '半径(m)', type: 'number', aliases: ['radius', '半径', '範囲'] },
      { key: 'description', label: '説明', type: 'string', aliases: ['description', 'note', '備考', 'メモ'] },
      { key: 'machirepoAreaId', label: 'マチレポのエリアID', type: 'string', aliases: ['machirepoareaid'] },
    ],
    finalize(rec) {
      if (rec.id == null) rec.id = rec.name;
      return checkLatLng(rec);
    },
    uniqueKey: (r) => r.id,
    afterAll(res) {

      const seen = new Set();
      res.rows = res.rows.filter((r) => {
        if (seen.has(r.id)) { res.errors.push({ row: r.__line, message: `エリアID「${r.id}」が重複しています` }); return false; }
        seen.add(r.id); return true;
      });
    },
  },

  pedestrianTraffic: {
    label: '人流', icon: 'users', unit: '行',
    description: 'Agoop マチレポ：時間帯別来訪者数（エリア × 年月/日付 × 時間）',
    requiredGroups: [['hour', 'datetime']],
    fields: [
      { key: 'areaId', label: 'エリア', type: 'area', required: true, aliases: ['area_name', 'エリア名', 'area', 'エリア', '地点名', '地点', 'spot', 'area_id', 'エリアid', 'エリアコード', 'メッシュ', 'メッシュコード', 'mesh'] },
      { key: 'period', label: '年月', type: 'month', aliases: ['period', '年月', '集計月', '対象月', 'month'] },
      { key: 'date', label: '日付', type: 'date', aliases: ['date', '年月日', '集計日', '日'] },
      { key: 'hour', label: '時間', type: 'hour', aliases: ['hour', '時', '時間帯', '時刻', 'time', '時台'] },
      { key: 'datetime', label: '日時', type: 'datetime', internal: true, aliases: ['datetime', 'timestamp', 'date_time', '集計日時', '日付時刻'] },
      { key: 'dayType', label: '平日・休日', type: 'dayType', aliases: ['dayflag', 'day_flag', 'day_type', 'daytype', '平日休日', '平日休日全日', '曜日区分', '平休日', '区分', '曜日'] },
      { key: 'count', label: '人数', type: 'number', required: true, aliases: ['population', 'count', 'visitors', 'value', '人流', '人口', '滞在人口', '推計人数', '推計人口', '人数（人）', '来訪者数', '通行量'] },
      { key: 'rate', label: '割合', type: 'number', aliases: ['rate'] },
      { key: 'machirepoAreaId', label: 'マチレポのエリアID', type: 'string', aliases: ['machirepoareaid'] },
      { key: 'machirepoAreaName', label: 'マチレポのエリア名', type: 'string', aliases: ['machirepoareaname'] },
      { key: 'condition', label: '集計条件', type: 'string', aliases: ['condition', '集計条件'] },
    ],
    uniqueKey: (r) => [r.areaId, r.period, r.date, r.hour, r.dayType, r.condition].join('|'),
    finalize(rec) {
      if (rec.datetime) {
        if (rec.date == null) rec.date = rec.datetime.date;
        if (rec.hour == null) rec.hour = rec.datetime.hour;
      }
      delete rec.datetime;
      if (rec.hour == null) return '時間（時）が空欄です';
      if (rec.count < 0) return '人数が負の値です';
      if (rec.dayType == null && rec.date) rec.dayType = dayTypeFromDate(rec.date);
      return null;
    },

    preTransform: (rows) => rows,
  },

  restaurants: {
    label: '競合店舗', icon: 'store', unit: '店',
    description: 'ホットペッパー グルメサーチAPI・OpenStreetMap：店舗名・種類・営業時間・所在地・位置',
    fields: [
      { key: 'id', label: '店舗ID', type: 'string', aliases: ['store_id', 'id'] },
      { key: 'name', label: '店舗名', type: 'string', required: true, aliases: ['name', 'store_name', '店名', '名称'] },
      { key: 'category', label: '店舗の種類', type: 'category', aliases: ['category', 'genre', 'type', 'カテゴリ', 'カテゴリー', 'ジャンル', '業態', '種類'] },
      { key: 'genre', label: 'ジャンル（元データ）', type: 'string', aliases: ['genre_name', '元ジャンル', 'cuisine'] },
      { key: 'hours', label: '営業時間', type: 'string', aliases: ['hours', 'open', 'opening_hours', 'business_hours', '営業'] },
      { key: 'lunch', label: 'ランチ', type: 'string', aliases: ['lunch', 'ランチ営業'] },
      { key: 'address', label: '所在地', type: 'string', aliases: ['address', '住所'] },
      { key: 'storeType', label: '昼型・夜型・バランス型', type: 'storeType', aliases: ['store_type', 'business_type', 'daynight', 'day_night', '昼型夜型', '昼夜', '昼夜区分', '営業タイプ', '店舗タイプ'] },
      { key: 'lat', label: '緯度', type: 'lat', aliases: ['latitude', 'lat'] },
      { key: 'lng', label: '経度', type: 'lng', aliases: ['longitude', 'lng', 'lon'] },
      { key: 'areaId', label: 'エリア', type: 'area', aliases: ['area_name', 'エリア名', 'area', 'area_id', 'エリアid'] },
      { key: 'source', label: '出典', type: 'source', aliases: ['source', 'データソース', '取得元'] },
      { key: 'sourceId', label: '出典ID', type: 'string', aliases: ['source_id', 'place_id', 'shop_id', 'osm_id'] },
      { key: 'url', label: 'URL', type: 'string', aliases: ['url', 'website'] },
      { key: 'fetchedAt', label: '取得日時', type: 'string', aliases: ['fetched_at', '取得日時'] },
    ],
    finalize(rec, line) {
      if (rec.id == null) rec.id = rec.source && rec.sourceId ? `${rec.source}:${rec.sourceId}` : `R-${line}-${Date.now().toString(36)}`;
      if (rec.category == null) rec.category = 'その他';
      if (rec.source == null) rec.source = 'other';

      if (rec.source === 'hotpepper') {
        if (!rec.fetchedAt || Number.isNaN(Date.parse(rec.fetchedAt))) rec.fetchedAt = new Date().toISOString();
        if (isHotpepperExpired(rec)) return 'ホットペッパーのデータが取得から24時間を過ぎています（利用規約により使用できません）。再取得してください';
      }
      return checkLatLng(rec);
    },
  },

  facilities: {
    label: '周辺施設', icon: 'building', unit: '件',
    description: '駅・学校・オフィス・商業施設など',
    fields: [
      { key: 'id', label: '施設ID', type: 'string', aliases: ['facility_id', 'place_id', 'id'] },
      { key: 'name', label: '施設名', type: 'string', aliases: ['name', 'facility_name', '名称'] },
      { key: 'source', label: '出典', type: 'source', aliases: ['source'] },
      { key: 'sourceId', label: '出典ID', type: 'string', aliases: ['source_id', 'osm_id'] },
      { key: 'category', label: '施設の種類', type: 'string', aliases: ['category', 'type', '種類', '種別', '施設種別', 'カテゴリ'] },
      { key: 'address', label: '所在地', type: 'string', aliases: ['address', '住所'] },
      { key: 'lat', label: '緯度', type: 'lat', aliases: ['latitude', 'lat'] },
      { key: 'lng', label: '経度', type: 'lng', aliases: ['longitude', 'lng', 'lon'] },
      { key: 'areaId', label: 'エリア', type: 'area', aliases: ['area_name', 'エリア名', 'area', 'area_id', 'エリアid'] },
    ],
    finalize(rec, line) {
      if (rec.id == null) rec.id = `F-${line}-${Date.now().toString(36)}`;
      return checkLatLng(rec);
    },
  },

  dailyVisitors: {
    label: '日別来訪者数', icon: 'calendar', unit: '日', group: 'machirepo',
    description: 'マチレポ：日別来訪者数（平日・休日は日付と祝日から自動判定）',
    requiredGroups: [['date', 'day']],
    fields: [
      { key: 'areaId', label: 'エリア', type: 'area', required: true, aliases: ['area_name', 'エリア名', 'area', 'エリア', '地点名', '地点', 'spot', 'area_id', 'エリアid', 'エリアコード', 'メッシュ', 'メッシュコード', 'mesh'] },
      { key: 'period', label: '年月', type: 'month', internal: true, aliases: ['period', '年月', '集計月'] },
      { key: 'day', label: '日', type: 'number', internal: true, aliases: ['day', '日'] },
      { key: 'date', label: '日付', type: 'date', aliases: ['date', '年月日', '集計日'] },
      { key: 'weekday', label: '曜日', type: 'string', aliases: ['weekday', '曜日'] },
      { key: 'population', label: '来訪者数', type: 'number', required: true, aliases: ['population', '来訪者数', '人数', 'count'] },
      { key: 'weather', label: '天気', type: 'string', aliases: ['weather', '天気'] },
      { key: 'highTemp', label: '最高気温', type: 'number', aliases: ['high_temperature', '最高気温'] },
      { key: 'lowTemp', label: '最低気温', type: 'number', aliases: ['low_temperature', '最低気温'] },
      { key: 'dayType', label: '平日・休日', type: 'dayType', aliases: [] },
      { key: 'condition', label: '集計条件', type: 'string', aliases: ['condition', '集計条件'] },
    ],
    uniqueKey: (r) => [r.areaId, r.date, r.condition].join('|'),
    finalize(rec) {
      if (rec.date == null) {
        if (rec.period == null || !Number.isInteger(rec.day)) return '日付（period と day）を読み取れません';
        const [y, m] = rec.period.split('-').map(Number);
        const d = validDate(y, m, rec.day);
        if (d === INVALID) return '日付が正しくありません';
        rec.date = d;
      }
      delete rec.period; delete rec.day;
      if (rec.population < 0) return '来訪者数が負の値です';
      rec.dayType = dayTypeFromDate(rec.date);
      if (rec.weekday == null) rec.weekday = '日月火水木金土'[new Date(`${rec.date}T00:00:00`).getDay()];
      return null;
    },
  },

  monthlyVisitors: {
    label: '月別来訪者数', icon: 'activity', unit: 'か月', group: 'machirepo',
    description: 'マチレポ：月別来訪者数推移',
    fields: [
      { key: 'areaId', label: 'エリア', type: 'area', required: true, aliases: ['area_name', 'エリア名', 'area', 'エリア', '地点名', '地点', 'spot', 'area_id', 'エリアid', 'エリアコード', 'メッシュ', 'メッシュコード', 'mesh'] },
      { key: 'period', label: '年月', type: 'month', required: true, aliases: ['period', '年月', '集計月'] },
      { key: 'dayType', label: '平日・休日', type: 'dayType', aliases: ['dayflag', 'day_flag', 'day_type', '平日休日'] },
      { key: 'population', label: '来訪者数', type: 'number', required: true, aliases: ['population', '来訪者数', '人数', 'count'] },
      { key: 'condition', label: '集計条件', type: 'string', aliases: ['condition', '集計条件'] },
    ],
    uniqueKey: (r) => [r.areaId, r.period, r.dayType, r.condition].join('|'),
  },

  areaProfile: {
    label: '来訪者の属性', icon: 'users', unit: '項目', group: 'machirepo',
    description: 'マチレポ：性別・年代・居住者/勤務者・滞在時間の割合',
    requiredGroups: [['label', 'gender', 'generation', 'roflag', 'staytime']],
    fields: [
      { key: 'areaId', label: 'エリア', type: 'area', required: true, aliases: ['area_name', 'エリア名', 'area', 'エリア', '地点名', '地点', 'spot', 'area_id', 'エリアid', 'エリアコード', 'メッシュ', 'メッシュコード', 'mesh'] },
      { key: 'period', label: '年月', type: 'month', aliases: ['period', '年月', '集計月'] },
      { key: 'dayType', label: '平日・休日', type: 'dayType', aliases: ['dayflag', 'day_flag', 'day_type', '平日休日'] },
      { key: 'kind', label: '属性の種類', type: 'string', aliases: ['kind', '属性'] },
      { key: 'label', label: '区分', type: 'string', aliases: ['label', '区分名'] },
      { key: 'gender', label: '性別', type: 'string', internal: true, aliases: ['gender', '性別'] },
      { key: 'generation', label: '年代', type: 'string', internal: true, aliases: ['generation', '年代'] },
      { key: 'roflag', label: '居住者・勤務者', type: 'string', internal: true, aliases: ['roflag', '居住者勤務者'] },
      { key: 'staytime', label: '滞在時間', type: 'string', internal: true, aliases: ['staytime_flg', 'staytime', '滞在時間'] },
      { key: 'population', label: '来訪者数', type: 'number', aliases: ['population', '来訪者数'] },
      { key: 'rate', label: '割合', type: 'number', required: true, aliases: ['rate', '割合', '比率'] },
      { key: 'condition', label: '集計条件', type: 'string', aliases: ['condition', '集計条件'] },
    ],
    uniqueKey: (r) => [r.areaId, r.period, r.dayType, r.kind, r.label, r.condition].join('|'),
    finalize(rec) {
      if (rec.label == null) {
        const src = ['gender', 'generation', 'roflag', 'staytime'].find((k) => rec[k] != null);
        if (!src) return '区分が空欄です';
        rec.kind = src;
        rec.label = rec[src].replace(/^\[\d+\]\.\s*/, '');
      }
      ['gender', 'generation', 'roflag', 'staytime'].forEach((k) => delete rec[k]);
      if (!PROFILE_KINDS[rec.kind]) return `属性の種類「${rec.kind}」は対応していません`;
      if (rec.rate < 0 || rec.rate > 1) return '割合は 0〜1 の値である必要があります';
      return null;
    },
  },
};
const DATASET_KEYS = Object.keys(DATASETS);

const PROFILE_KINDS = { gender: '性別', generation: '年代', roflag: '居住者・勤務者', staytime: '滞在時間' };

const CORE_DATASETS = ['areas', 'pedestrianTraffic', 'restaurants', 'facilities'];

const MACHIREPO_DATASETS = ['pedestrianTraffic', 'dailyVisitors', 'monthlyVisitors', 'areaProfile'];

const MACHIREPO_SKIP_COLS = ['legend', 'weektype', 'fromaddress', 'ranking', 'group', 'residence_flg', 'residence_dist_flg', 'share_rate', 'all_population', 'residence_population_rate'].map((h) => h.replace(/_/g, ''));

function parseMachirepoRequest(text) {
  const t = text.replace(/\r\n?/g, '\n');
  const name = (t.match(/【リクエスト名】\s*\n\s*(.+)/) || [])[1]?.trim() || null;
  const block = (t.split('【滞在時間】')[1] || '').split(/\n\s*\n/)[0];
  const items = [...block.matchAll(/\[(\d+)\]\.\s*([^\n]+)/g)].map((m) => ({ n: Number(m[1]), label: m[2].trim() })).sort((a, b) => a.n - b.n);
  if (!items.length) return { name, condition: null };
  const first = items[0];
  const m = first.label.match(/^(\d+)\s*(min|h)/);
  const condition = first.n === 1 ? '全滞在時間' : m ? `滞在${m[1]}${m[2] === 'h' ? '時間' : '分'}以上` : `滞在 ${first.label} 以上`;
  return { name, condition };
}

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const NO_DATA = 'データなし';
const PREPARING = '評価準備中';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const pad = (n) => String(n).padStart(2, '0');
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const truncate = (s, n = 24) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n)}…` : t; };

function fmtNum(v, digits = 0) {
  if (!isNum(v)) return null;
  return v.toLocaleString('ja-JP', { maximumFractionDigits: digits });
}
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function debounce(fn, ms = 200) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
function emptyState(iconName, title, sub = '') {
  return `<div class="empty"><span class="empty__icon">${icon(iconName)}</span><p class="empty__title">${esc(title)}</p>${sub ? `<p class="empty__sub">${esc(sub)}</p>` : ''}</div>`;
}

function distance(lat1, lng1, lat2, lng2) {
  const R = 6371000, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function downloadFile(content, fileName, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const todayStamp = () => { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };

function toast(type, title, message = '') {
  const icons = { success: 'check-circle', error: 'alert', warn: 'alert', info: 'info' };
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `${icon(icons[type] || 'info')}<p><b>${esc(title)}</b>${message ? esc(message) : ''}</p>
    <button class="icon-btn" style="width:26px;height:26px;border:0" aria-label="通知を閉じる">${icon('x')}</button>`;
  const remove = () => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 250); };
  el.querySelector('button').addEventListener('click', remove);
  $('#toasts').appendChild(el);
  setTimeout(remove, type === 'error' ? 8000 : 4500);
}

const Modal = {
  lastFocus: null,
  open({ title, body, footer = '' }) {
    this.lastFocus = document.activeElement;
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = body;
    $('#modalFoot').innerHTML = footer;
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
    const focusable = $('#modalFoot button') || $('#modal [data-close-modal].icon-btn');
    focusable?.focus();
  },
  close() {
    if ($('#modal').hidden) return;
    $('#modal').hidden = true;
    document.body.style.overflow = '';
    this.lastFocus?.focus?.();
  },
};

function confirmDialog(title, message, { okLabel = 'OK', danger = false } = {}) {
  return new Promise((resolve) => {
    Modal.open({
      title,
      body: `<p style="color:var(--text-2)">${esc(message)}</p>`,
      footer: `<button class="btn btn--ghost" data-answer="no">キャンセル</button>
               <button class="btn ${danger ? 'btn--danger-solid' : 'btn--primary'}" data-answer="yes">${esc(okLabel)}</button>`,
    });
    const foot = $('#modalFoot');
    const onClick = (e) => {
      const b = e.target.closest('[data-answer]');
      if (!b) return;
      cleanup(); Modal.close(); resolve(b.dataset.answer === 'yes');
    };
    const onClose = () => { cleanup(); resolve(false); };
    const closers = $$('#modal [data-close-modal]');
    function cleanup() {
      foot.removeEventListener('click', onClick);
      closers.forEach((c) => c.removeEventListener('click', onClose));
      document.removeEventListener('modal:escape', onClose);
    }
    foot.addEventListener('click', onClick);
    closers.forEach((c) => c.addEventListener('click', onClose));
    document.addEventListener('modal:escape', onClose);
  });
}

const INVALID = Symbol('invalid');
const isBlank = (v) => v == null || (typeof v === 'string' && /^\s*$/.test(v));
const BLANK_WORDS = /^(-|—|–|―|na|n\/a|null|nan|none|なし|不明)$/i;
const nfkc = (v) => String(v).normalize('NFKC').trim();

const PARSERS = {
  string(v) {
    if (isBlank(v)) return null;
    const s = String(v).trim();
    return s === '' ? null : s;
  },
  number(v) {
    if (isBlank(v)) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : INVALID;
    const s = nfkc(v).replace(/[,\s]/g, '').replace(/(人|件|店|m)$/u, '');
    if (s === '' || BLANK_WORDS.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : INVALID;
  },
  lat(v) { const n = PARSERS.number(v); if (n === null || n === INVALID) return n; return n >= -90 && n <= 90 ? n : INVALID; },
  lng(v) { const n = PARSERS.number(v); if (n === null || n === INVALID) return n; return n >= -180 && n <= 180 ? n : INVALID; },
  date(v) {
    if (isBlank(v)) return null;
    const s = nfkc(v);
    if (BLANK_WORDS.test(s)) return null;
    let m = s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if (!m) m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m) return INVALID;
    return validDate(+m[1], +m[2], +m[3]);
  },
  hour(v) {
    if (isBlank(v)) return null;
    if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= 23 ? v : INVALID;
    const s = nfkc(v);
    const m = s.match(/^(\d{1,2})(?:[:：時.]|$)/);
    if (!m) return INVALID;
    const h = Number(m[1]);
    return h >= 0 && h <= 23 ? h : INVALID;
  },
  datetime(v) {
    if (isBlank(v)) return null;
    const s = nfkc(v);
    const m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ T]+(\d{1,2})(?::\d{2})?/);
    if (!m) return INVALID;
    const date = validDate(+m[1], +m[2], +m[3]);
    const hour = Number(m[4]);
    if (date === INVALID || hour > 23) return INVALID;
    return { date, hour };
  },

  area(v) {
    const s = PARSERS.string(v);
    if (s == null) return s;
    let t = CONFIG.areaNamePrefix ? s.replace(CONFIG.areaNamePrefix, '') : s;

    if (CONFIG.areaNameSuffix) {
      const u = t.replace(CONFIG.areaNameSuffix, '');
      if (u && (t !== s || CONFIG.areaOrder.includes(u))) t = u;
    }
    return t || s;
  },

  month(v) {
    if (isBlank(v)) return null;
    const s = nfkc(v);
    const m = s.match(/^(\d{4})[-/.年]?(\d{1,2})月?$/);
    if (!m) return INVALID;
    const mo = Number(m[2]);
    return mo >= 1 && mo <= 12 ? `${m[1]}-${pad(mo)}` : INVALID;
  },
  dayType(v) {
    if (isBlank(v)) return null;
    const s = nfkc(v).toLowerCase();
    if (/^(全日|all|すべて|全て)$/.test(s)) return 'all';
    if (/(休日|土日|祝|holiday|weekend|土曜|日曜|^土$|^日$|sat|sun)/.test(s)) return 'holiday';
    if (/(平日|weekday|月曜|火曜|水曜|木曜|金曜|^[月火水木金]$|mon|tue|wed|thu|fri)/.test(s)) return 'weekday';
    return INVALID;
  },
  category(v) {
    if (isBlank(v)) return null;
    const s = nfkc(v).toLowerCase();
    if (CONFIG.categories.includes(String(v).trim())) return String(v).trim();
    if (/(カフェ|喫茶|珈琲|コーヒー|cafe|café|coffee|ベーカリー|パン|スイーツ)/.test(s)) return 'カフェ';
    if (/(ラーメン|らーめん|拉麺|つけ麺|ramen)/.test(s)) return 'ラーメン';
    if (/(そば|蕎麦|うどん|udon|soba)/.test(s)) return 'そば・うどん';
    if (/(焼肉|ホルモン)/.test(s)) return '焼肉';
    if (/(居酒屋|バー|酒場|焼き?鳥|ダイニングバー|izakaya|bar|pub)/.test(s)) return '居酒屋・バー';
    if (/(ファスト|ファーストフード|fast|ハンバーガー|burger|牛丼|フライドチキン|テイクアウト)/.test(s)) return 'ファストフード';
    if (/(レストラン|食堂|洋食|和食|中華|イタリア|フレンチ|焼肉|寿司|そば|うどん|定食|ファミレス|お好み焼|もんじゃ|韓国|エスニック|各国|創作|restaurant|dining)/.test(s)) return 'レストラン';
    return 'その他';
  },

  source(v) {
    if (isBlank(v)) return null;
    const s = nfkc(v).toLowerCase();
    if (/(hot ?pepper|ホットペッパー|hpg|recruit)/.test(s)) return 'hotpepper';
    if (/(osm|openstreetmap|オープンストリートマップ)/.test(s)) return 'osm';
    return 'other';
  },
  storeType(v) {
    if (isBlank(v)) return null;
    const s = nfkc(v).toLowerCase();
    if (/(両方|昼夜|終日|バランス|both|balance|all)/.test(s)) return 'balance';
    if (/(昼|day|lunch|ランチ)/.test(s)) return 'day';
    if (/(夜|night|dinner|ディナー)/.test(s)) return 'night';
    return INVALID;
  },
};
function validDate(y, mo, d) {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return INVALID;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

function dayTypeFromDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  return wd === 0 || wd === 6 || CONFIG.holidays.has(date) ? 'holiday' : 'weekday';
}

function daysInPeriod(period, dayType) {
  if (!period) return 1;
  const [y, m] = period.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  if (dayType !== 'weekday' && dayType !== 'holiday') return n;
  let c = 0;
  for (let d = 1; d <= n; d++) if (dayTypeFromDate(`${period}-${pad(d)}`) === dayType) c++;
  return c || 1;
}

function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  return [`${month}-01`, `${month}-${pad(new Date(y, m, 0).getDate())}`];
}

function checkLatLng(rec) {
  if ((rec.lat == null) !== (rec.lng == null)) { rec.lat = null; rec.lng = null; rec.__warn = '緯度・経度の片方が空欄のため、位置情報なしとして扱いました'; }
  return null;
}

function isHotpepperExpired(r, now = Date.now()) {
  if (r.source !== 'hotpepper') return false;
  const t = Date.parse(r.fetchedAt);
  return Number.isNaN(t) || now - t > CONFIG.hotpepperCacheHours * 3600 * 1000;
}

function osmCategory(tags) {
  const a = tags.amenity, c = String(tags.cuisine || '').toLowerCase();
  if (/ramen|noodle/.test(c)) return 'ラーメン';
  if (a === 'cafe' || /coffee|cafe/.test(c)) return 'カフェ';
  if (a === 'fast_food' || /burger|fried_chicken/.test(c)) return 'ファストフード';
  if (['bar', 'pub', 'biergarten', 'izakaya'].includes(a) || /izakaya/.test(c)) return '居酒屋';
  if (a === 'restaurant') return 'レストラン';
  return 'その他';
}
function osmAddress(tags) {
  if (tags['addr:full']) return tags['addr:full'];
  const parts = ['addr:province', 'addr:city', 'addr:suburb', 'addr:quarter', 'addr:neighbourhood', 'addr:block_number', 'addr:housenumber'].map((k) => tags[k]).filter(Boolean);
  return parts.length ? parts.join('') : null;
}
const OSM_FOOD = ['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'izakaya', 'food_court', 'biergarten'];

function adaptRestaurantJson(json, fetchedAt) {

  const hp = json?.results;
  if (hp && (hp.shop || hp.error)) {
    if (hp.error) throw new Error(`ホットペッパーAPIのエラー応答です：${(hp.error[0] || hp.error).message || '不明なエラー'}`);
    return {
      source: 'hotpepper',
      rows: [].concat(hp.shop).map((shop) => ({
        source: 'hotpepper', sourceId: shop.id, name: shop.name,
        genre: shop.genre?.name ?? null, category: shop.genre?.name ?? null,
        hours: shop.open ?? null, lunch: shop.lunch ?? null, address: shop.address ?? null,
        lat: shop.lat ?? null, lng: shop.lng ?? null, url: shop.urls?.pc ?? null, fetchedAt,
      })),
    };
  }

  if (Array.isArray(json?.elements)) {
    return {
      source: 'osm',
      rows: json.elements.filter((e) => e.tags && OSM_FOOD.includes(e.tags.amenity)).map((e) => ({
        source: 'osm', sourceId: `${e.type}/${e.id}`, name: e.tags['name:ja'] || e.tags.name || null,
        genre: [e.tags.amenity, e.tags.cuisine].filter(Boolean).join(' / '), category: osmCategory(e.tags),
        hours: e.tags.opening_hours ?? null, address: osmAddress(e.tags),
        lat: e.lat ?? e.center?.lat ?? null, lng: e.lon ?? e.center?.lon ?? null, url: e.tags.website ?? null,
      })),
    };
  }

  if (json?.type === 'FeatureCollection' && Array.isArray(json.features)) {
    const rows = json.features.filter((f) => OSM_FOOD.includes(f.properties?.amenity)).map((f) => {
      const t = f.properties; const g = f.geometry;
      const [lng, lat] = g?.type === 'Point' ? g.coordinates : [null, null];
      return {
        source: 'osm', sourceId: t['@id'] || f.id || null, name: t['name:ja'] || t.name || null,
        genre: [t.amenity, t.cuisine].filter(Boolean).join(' / '), category: osmCategory(t),
        hours: t.opening_hours ?? null, address: osmAddress(t), lat, lng, url: t.website ?? null,
      };
    });
    return { source: 'osm', rows };
  }
  return null;
}

const HP_GENRE_CATEGORY = {
  '居酒屋': '居酒屋・バー', 'ダイニングバー・バル': '居酒屋・バー', 'バー・カクテル': '居酒屋・バー',
  '焼肉・ホルモン': '焼肉', 'カフェ・スイーツ': 'カフェ', 'ラーメン': 'ラーメン',
  '和食': 'レストラン', '洋食': 'レストラン', 'イタリアン・フレンチ': 'レストラン', '中華': 'レストラン', '韓国料理': 'レストラン',
  'アジア・エスニック料理': 'レストラン', '各国料理': 'レストラン', '創作料理': 'レストラン', 'お好み焼き・もんじゃ': 'レストラン',
  'カラオケ・パーティ': 'その他', 'その他グルメ': 'その他',
};
const NAME_RULES = [
  [/(居酒屋|izakaya)/, '居酒屋・バー'],
  [/(ラーメン|らーめん|らあめん|ら[~〜～ー]めん|拉麺|中華そば|つけ麺|油そば|まぜそば|ramen)/, 'ラーメン'],
  [/(うどん|饂飩|そば|蕎麦|udon|soba)/, 'そば・うどん'],
  [/(焼肉|yakiniku)/, '焼肉'],
];
const CAFE_NAME = /(カフェ|cafe|café|珈琲|coffee|喫茶)/;
const NOT_CAFE_NAME = /(bar|バー|バル|居酒屋|酒|ビール|beer|ワイン|wine|dining|ダイニング|restaurant|レストラン|kitchen|キッチン)/;

function storeCategory(r) {
  const name = nfkc(r.name).toLowerCase();
  const genre = nfkc(r.genre || '').toLowerCase();
  for (const [re, cat] of NAME_RULES) if (re.test(name)) return cat;
  if (CAFE_NAME.test(name) && !NOT_CAFE_NAME.test(name)) return 'カフェ';
  if (r.source === 'hotpepper') return HP_GENRE_CATEGORY[nfkc(r.genre || '')] || PARSERS.category(r.genre) || 'その他';
  if (r.source === 'osm') {
    const [amenity = '', cuisine = ''] = genre.split('/').map((x) => x.trim());
    if (/ramen/.test(cuisine)) return 'ラーメン';
    if (/(soba|udon)/.test(cuisine)) return 'そば・うどん';
    if (/(yakiniku|bbq|barbecue)/.test(cuisine)) return '焼肉';
    if (/(coffee|cafe|cake|crepe|donut|ice_cream|dessert|tea)/.test(cuisine) || amenity === 'cafe') return 'カフェ';
    if (['bar', 'pub', 'biergarten', 'izakaya'].includes(amenity)) return '居酒屋・バー';
    if (amenity === 'fast_food') return /(sushi|tonkatsu|japanese)/.test(cuisine) ? 'レストラン' : 'ファストフード';
    if (amenity === 'restaurant') return /(burger|beef_bowl|fried_chicken)/.test(cuisine) ? 'ファストフード' : 'レストラン';
    return 'その他';
  }
  return CONFIG.categories.includes(r.category) ? r.category : (PARSERS.category(r.category) || 'その他');
}

function facilityCategory(f) {
  const t = f.tags || null;
  if (!t) return CONFIG.facilityTypes.includes(f.category) ? f.category : (f.category || 'その他');
  if (['school', 'university', 'college'].includes(t.amenity)) return '学校';
  if (t.office === 'government' || ['townhall', 'courthouse', 'police', 'post_office', 'library', 'community_centre'].includes(t.amenity)) return '公共施設';
  if (t.power || t.man_made) return 'その他';
  if (t.shop || t.building === 'retail') return '商業施設';
  if (t.office || t.building === 'office') return 'オフィス';
  if (t.building === 'commercial') return '商業・業務ビル';
  return 'その他';
}

const NAME_STOPWORDS = new Set(['八王子', '八王子駅', '八王子駅前', '駅前', '南口', '北口', '本店', '本家', '店', 'the', 'ザ', 'pub', 'bar', 'バー', 'cafe', 'カフェ', 'dining', 'ダイニング', '居酒屋', 'ラーメン', 'らーめん', '焼肉', '酒場', 'english', 'restaurant', 'レストラン', '料理', '沖縄料理', '個室', '食べ放題', '飲み放題', 'tokyo']);
function nameTokens(name) {
  return nfkc(name || '').toLowerCase()
    .split(/[\s・･\-_.,'’"&()（）「」【】\[\]〈〉/／!！?？~〜～]+/)
    .map((t) => (t.length > 3 ? t.replace(/(八王子.{0,6})?(本店|店)$/, '') : t))
    .filter((t) => t && !NAME_STOPWORDS.has(t) && (/^[a-z0-9]+$/.test(t) ? t.length >= 3 : t.length >= 2));
}

function normalizeStoreName(name) {
  return String(name || '').normalize('NFKC').toLowerCase()
    .replace(/[\s・･\-_.,'’"&()（）「」【】\[\]〈〉/／]/g, '')
    .replace(/(八王子.{0,6})?(本店|店)$/, '');
}
function bigrams(s) { const out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; }

function nameSimilarity(a, b) {
  const x = normalizeStoreName(a), y = normalizeStoreName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (Math.min(x.length, y.length) >= 2 && (x.includes(y) || y.includes(x))) return 0.9;
  const bx = bigrams(x), by = bigrams(y);
  if (!bx.size || !by.size) return 0;
  let inter = 0; bx.forEach((g) => { if (by.has(g)) inter++; });
  return (2 * inter) / (bx.size + by.size);
}
function storeNameSimilarity(a, b) {
  let best = nameSimilarity(a, b);
  const ta = nameTokens(a), tb = nameTokens(b);
  ta.forEach((x) => tb.forEach((y) => {
    if (x === y) best = Math.max(best, 1);
    else if (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x))) best = Math.max(best, 0.9);
  }));
  return best;
}

function findDuplicates(rows) {
  const pairs = [];
  const rank = (r) => { const i = CONFIG.duplicatePriority.indexOf(r.source || 'other'); return i < 0 ? 99 : i; };
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], b = rows[j];
      let reason = null;
      if (a.source && a.source === b.source && a.sourceId && a.sourceId === b.sourceId) reason = '同じ出典ID';
      else if (isNum(a.lat) && isNum(b.lat)) {
        const dist = distance(a.lat, a.lng, b.lat, b.lng);
        if (dist <= CONFIG.duplicateDistance) {
          if (a.source !== b.source) {
            const sim = storeNameSimilarity(a.name, b.name);
            if (sim >= 0.7) reason = `店名が類似（${Math.round(sim * 100)}%）・距離 ${Math.round(dist)}m`;
          } else if (nfkc(a.name).replace(/\s+/g, '') === nfkc(b.name).replace(/\s+/g, '')) reason = `同じ出典に同名の店舗・距離 ${Math.round(dist)}m`;
        }
      }
      if (reason) {
        const [keep, drop] = rank(a) <= rank(b) ? [a, b] : [b, a];
        pairs.push({ keep, drop, reason });
      }
    }
  }
  return pairs;
}

function classifyByHours(hours) {
  if (!hours) return null;
  const s = nfkc(hours);
  const re = /(\d{1,2})[:：時](\d{2})?\s*[-~〜～–]\s*(\d{1,2})[:：時](\d{2})?/g;
  let m, day = false, night = false, found = false;
  while ((m = re.exec(s))) {
    found = true;
    const start = Number(m[1]) + Number(m[2] || 0) / 60;
    let end = Number(m[3]) + Number(m[4] || 0) / 60;
    if (end <= start) end += 24;
    const overlap = (p) => start < p.end && end > p.start;
    if (overlap(CONFIG.periods.day)) day = true;
    if (overlap(CONFIG.periods.night)) night = true;
  }
  if (!found) return null;
  if (day && night) return 'balance';
  if (day) return 'day';
  if (night) return 'night';
  return null;
}

async function readFileText(file) {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    try { return new TextDecoder('shift_jis').decode(buf); }
    catch { throw new Error('文字コードを判別できませんでした。UTF-8 で保存し直してください。'); }
  }
}

function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delim = [',', '\t', ';'].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];

  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"' && field === '') {
      inQuotes = true;
    } else if (c === delim) {
      row.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (inQuotes) throw new Error('引用符（"）が閉じられていない箇所があります。');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }

  const lines = rows.map((r, i) => ({ r, line: i + 1 })).filter(({ r }) => r.some((c) => c.trim() !== ''));
  if (!lines.length) throw new Error('ファイルにデータがありません。');
  const header = lines[0].r.map((h, i) => h.trim() || `列${i + 1}`);
  if (lines.length < 2) throw new Error('見出し行だけで、データ行がありません。');
  const data = lines.slice(1).map(({ r, line }) => {
    const obj = {};
    header.forEach((h, i) => { obj[h] = r[i] ?? ''; });
    Object.defineProperty(obj, '__line', { value: line, enumerable: false });
    return obj;
  });
  return { header, rows: data };
}

const normHeader = (h) => String(h ?? '').replace(/^﻿/, '').normalize('NFKC').trim().toLowerCase().replace(/[\s_\-・/()（）【】\[\]]/g, '');

DATASET_KEYS.forEach((k) => {
  DATASETS[k].fields.forEach((f) => {

    f._aliasList = [...(f.aliases || []), f.label, f.key].map(normHeader);
  });
});

function mapHeaders(datasetKey, headers) {
  const ds = DATASETS[datasetKey];
  const mapping = {}; const used = new Set();
  const normed = headers.map((h) => [h, normHeader(h)]);
  ds.fields.forEach((f) => {
    let best = null, bestIdx = Infinity;
    normed.forEach(([h, n]) => {
      if (used.has(h)) return;
      const i = f._aliasList.indexOf(n);
      if (i >= 0 && i < bestIdx) { best = h; bestIdx = i; }
    });
    if (best != null) { mapping[f.key] = best; used.add(best); }
  });
  return { mapping, unmapped: headers.filter((h) => !used.has(h)) };
}

function detectDataset(headers) {
  if (headers.some((h) => MACHIREPO_SKIP_COLS.includes(normHeader(h)))) return null;
  const scores = DATASET_KEYS.map((key) => {
    const ds = DATASETS[key];
    const { mapping } = mapHeaders(key, headers);
    const matched = Object.keys(mapping).length;
    const requiredOk = ds.fields.filter((f) => f.required).every((f) => mapping[f.key])
      && (ds.requiredGroups || []).every((g) => g.some((k) => mapping[k]));
    return { key, matched, requiredOk };
  }).filter((s) => s.requiredOk && s.matched > 0).sort((a, b) => b.matched - a.matched);
  if (!scores.length) return null;
  if (scores[1] && scores[1].matched === scores[0].matched) return null;
  return scores[0].key;
}

function validateRows(datasetKey, input) {
  const ds = DATASETS[datasetKey];
  const res = { dataset: datasetKey, rows: [], errors: [], warnings: [], mapping: {}, unmapped: [], total: 0, fatal: false };
  let rows = Array.isArray(input) ? input : [];
  if (ds.preTransform) rows = ds.preTransform(rows);
  res.total = rows.length;
  if (!rows.length) return res;

  const headers = new Set();
  rows.slice(0, 200).forEach((r) => { if (r && typeof r === 'object') Object.keys(r).forEach((k) => headers.add(k)); });
  const { mapping, unmapped } = mapHeaders(datasetKey, [...headers]);
  res.mapping = mapping; res.unmapped = unmapped;

  const missing = ds.fields.filter((f) => f.required && !mapping[f.key]).map((f) => f.label);
  (ds.requiredGroups || []).forEach((g) => {
    if (!g.some((k) => mapping[k])) missing.push(g.map((k) => ds.fields.find((f) => f.key === k).label).join(' または '));
  });
  if (missing.length) {
    res.fatal = true;
    res.errors.push({ row: null, message: `必須の列が見つかりません：${missing.join('、')}` });
    return res;
  }

  rows.forEach((raw, i) => {
    const line = raw?.__line ?? i + 1;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      res.errors.push({ row: line, message: '行の形式が正しくありません' }); return;
    }
    const rec = {}; const rowErrors = [];
    ds.fields.forEach((f) => {
      const src = mapping[f.key];
      const value = src != null ? raw[src] : undefined;
      let parsed = PARSERS[f.type](value);
      if (parsed === INVALID) {
        if (f.required) rowErrors.push(`${f.label}「${truncate(value)}」を読み取れません`);
        else res.warnings.push({ row: line, message: `${f.label}「${truncate(value)}」を読み取れないため空欄として扱いました` });
        parsed = null;
      } else if (parsed == null && f.required) {
        rowErrors.push(`${f.label}が空欄です`);
      }
      rec[f.key] = parsed;
    });
    if (!rowErrors.length && ds.finalize) {
      const msg = ds.finalize(rec, line);
      if (msg) rowErrors.push(msg);
    }
    if (rec.__warn) { res.warnings.push({ row: line, message: rec.__warn }); delete rec.__warn; }
    if (rowErrors.length) { res.errors.push({ row: line, message: rowErrors.join(' / ') }); return; }
    Object.defineProperty(rec, '__line', { value: line, enumerable: false });
    res.rows.push(rec);
  });
  if (ds.afterAll) ds.afterAll(res);
  return res;
}

function validThresholds(c, t) {
  if (!Array.isArray(t) || t.length !== 4 || !t.every(isNum)) return false;
  for (let i = 1; i < 4; i++) if (c.better === 'high' ? t[i] < t[i - 1] : t[i] > t[i - 1]) return false;
  return true;
}

function normalizeEvaluation(src, issues = []) {
  const out = JSON.parse(JSON.stringify(DEFAULT_EVALUATION));
  if (!src || typeof src !== 'object') return out;
  if (typeof src.status === 'string') out.status = src.status;
  if (isNum(src.radius) && src.radius > 0) out.radius = src.radius;
  if (Number.isInteger(src.lateCloseHour) && src.lateCloseHour >= 0 && src.lateCloseHour <= 11) out.lateCloseHour = src.lateCloseHour;
  MODES.forEach((m) => CRITERIA.forEach((c) => {
    const t = src.thresholds?.[m]?.[c.key];
    if (t == null) return;
    if (validThresholds(c, t)) out.thresholds[m][c.key] = t.map(Number);
    else issues.push({ dataset: 'evaluationSettings', type: 'warn', message: `評価基準（${BUSINESS_TYPES[m].label}・${c.label}）の境界値が正しくないため未設定として扱いました` });
  }));
  return out;
}

function normalizeAnalysis(src, issues = []) {
  const out = { confirmed: false, periods: JSON.parse(JSON.stringify(DEFAULT_PERIODS)), machirepoCondition: null };
  if (!src || typeof src !== 'object') return out;
  out.confirmed = src.confirmed === true;
  if (typeof src.machirepoCondition === 'string') out.machirepoCondition = src.machirepoCondition;
  const ok = (p) => p && Number.isInteger(p.start) && Number.isInteger(p.end) && p.start >= 0 && p.end <= 24 && p.start < p.end;
  const d = src.periods?.day, n = src.periods?.night;
  if (ok(d) && ok(n) && (d.end <= n.start || n.end <= d.start)) out.periods = { day: { start: d.start, end: d.end }, night: { start: n.start, end: n.end } };
  else if (src.periods) issues.push({ dataset: 'analysisSettings', type: 'warn', message: '分析時間帯の設定が正しくないため、初期値（昼 11–14時・夜 17–20時）を使用しました' });
  return out;
}

function applyPeriods(settings) {
  ['day', 'night'].forEach((k) => { CONFIG.periods[k].start = settings.periods[k].start; CONFIG.periods[k].end = settings.periods[k].end; });
}

function emptyData() {
  return {
    meta: { project: 'T05 昼型・夜型店舗の立地分析', targetArea: '八王子駅周辺', version: '1.0.0', lastUpdated: null },
    ...Object.fromEntries(DATASET_KEYS.map((k) => [k, []])),
    analysisSettings: normalizeAnalysis(null),
    evaluationSettings: normalizeEvaluation(null),
  };
}

const Store = {
  fileData: emptyData(),
  fileLoaded: false,
  fileError: null,
  fileIssues: [],
  overrides: {},
  data: emptyData(),

  async loadFile() {
    this.fileIssues = [];
    try {
      const res = await fetch(`data?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`data ファイル を取得できませんでした（HTTP ${res.status}）`);
      let json;
      try { json = await res.json(); }
      catch { throw new Error('data ファイル の書式が正しくありません（JSON として読み取れません）'); }
      this.fileData = this.normalizeFile(json, this.fileIssues);
      this.fileLoaded = true; this.fileError = null;
      await this.loadStoreFiles();
    } catch (err) {
      console.warn('[data]', err);
      this.fileData = emptyData();
      this.fileLoaded = false;
      this.fileError = location.protocol === 'file:'
        ? 'ファイルを直接開いているため data ファイル を読み込めません。VS Code の Live Server で開いてください。'
        : err.message;
    }
  },

  async loadStoreFiles() {
    const get = async (name) => {
      try {
        const res = await fetch(`${name}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return null;
        return await res.json();
      } catch { return null; }
    };
    const [osm, hp] = await Promise.all([get('osm-data'), get('hotpepper-cache')]);
    this.storeFiles = { osm: null, hp: null };
    const coverage = (f) => (Array.isArray(f.areas) ? f.areas : f.center ? [f.center] : []).filter((c) => isNum(c?.lat) && isNum(c?.lng));
    if (osm) {
      const r = validateRows('restaurants', osm.restaurants || []);
      const f = validateRows('facilities', osm.facilities || []);
      this.fileData.restaurants.push(...r.rows);
      this.fileData.facilities.push(...f.rows);
      this.storeFiles.osm = { fetchedAt: osm.fetchedAt, restaurants: r.rows.length, facilities: f.rows.length, areas: coverage(osm), radius: Number(osm.radius) || CONFIG.analysisRadius,
        stations: (osm.stations || []).filter((x) => x?.name && isNum(x.lat) && isNum(x.lng)) };
    }
    if (hp) {
      const expired = !hp.fetchedAt || Date.now() - Date.parse(hp.fetchedAt) > CONFIG.hotpepperCacheHours * 3600e3;
      const r = expired ? { rows: [] } : validateRows('restaurants', hp.shops || []);
      this.fileData.restaurants.push(...r.rows);
      this.storeFiles.hp = { fetchedAt: hp.fetchedAt, expiresAt: hp.expiresAt, expired, shops: r.rows.length, areas: coverage(hp), radius: Number(hp.radius) || CONFIG.analysisRadius };
    }
  },

  normalizeFile(json, issues) {
    const out = emptyData();
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      issues.push({ dataset: null, type: 'error', message: 'data ファイル の最上位はオブジェクト（{ }）である必要があります' });
      return out;
    }
    if (json.meta && typeof json.meta === 'object') out.meta = { ...out.meta, ...json.meta };
    DATASET_KEYS.forEach((key) => {
      const arr = json[key];
      if (arr == null) return;
      if (!Array.isArray(arr)) { issues.push({ dataset: key, type: 'error', message: `「${key}」は配列（[ ]）である必要があります` }); return; }
      const r = validateRows(key, arr);
      out[key] = r.rows;
      r.errors.forEach((e) => issues.push({ dataset: key, type: 'error', message: `${DATASETS[key].label} ${e.row ? `#${e.row}` : ''}：${e.message}` }));
      r.warnings.forEach((e) => issues.push({ dataset: key, type: 'warn', message: `${DATASETS[key].label} #${e.row}：${e.message}` }));
    });
    out.evaluationSettings = normalizeEvaluation(json.evaluationSettings, issues);
    out.analysisSettings = normalizeAnalysis(json.analysisSettings, issues);
    return out;
  },

  loadOverrides() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      const parsed = raw ? JSON.parse(raw) : {};
      this.overrides = {};
      DATASET_KEYS.forEach((key) => {
        const o = parsed[key];
        if (o && Array.isArray(o.rows)) {
          this.overrides[key] = { ...o, rows: validateRows(key, o.rows).rows };
        }
      });
      if (parsed.analysisSettings?.value) {
        this.overrides.analysisSettings = { ...parsed.analysisSettings, value: normalizeAnalysis(parsed.analysisSettings.value) };
      }
      if (parsed.evaluationSettings?.value) {
        this.overrides.evaluationSettings = { ...parsed.evaluationSettings, value: normalizeEvaluation(parsed.evaluationSettings.value) };
      }
    } catch (err) {
      console.warn('[localStorage]', err);
      this.overrides = {};
    }
  },

  saveOverrides() {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(this.overrides));
      return true;
    } catch (err) {
      console.warn('[localStorage]', err);
      toast('warn', 'ブラウザに保存できませんでした', 'ページを再読み込みすると、入力した評価基準は失われます。');
      return false;
    }
  },

  compose() {
    const d = emptyData();
    d.meta = { ...this.fileData.meta };
    DATASET_KEYS.forEach((key) => { d[key] = this.overrides[key] ? this.overrides[key].rows : this.fileData[key]; });
    d.evaluationSettings = this.overrides.evaluationSettings ? this.overrides.evaluationSettings.value : this.fileData.evaluationSettings;
    d.analysisSettings = this.overrides.analysisSettings ? this.overrides.analysisSettings.value : this.fileData.analysisSettings;
    applyPeriods(d.analysisSettings);
    this.data = d;
  },

  purgeExpiredHotpepper() {
    const o = this.overrides.restaurants;
    if (!o) return 0;
    const before = o.rows.length;
    o.rows = o.rows.filter((r) => !isHotpepperExpired(r));
    const removed = before - o.rows.length;
    if (removed) { this.saveOverrides(); this.compose(); }
    return removed;
  },

  setAnalysis(value) {
    this.overrides.analysisSettings = { value, updatedAt: new Date().toISOString() };
    this.saveOverrides(); this.compose();
  },

  setDataset(key, rows, mode, fileName) {
    let next;
    const uk = DATASETS[key].uniqueKey;
    if (mode === 'append' && uk) {

      const map = new Map(this.data[key].map((r) => [uk(r), r]));
      rows.forEach((r) => map.set(uk(r), r));
      next = [...map.values()];
    } else if (mode === 'append') next = this.data[key].concat(rows);
    else if (key === 'restaurants') {

      const sources = new Set(rows.map((r) => r.source));
      next = this.data[key].filter((r) => !sources.has(r.source)).concat(rows);
    } else next = rows;
    this.overrides[key] = { rows: next, updatedAt: new Date().toISOString(), fileName };
    this.saveOverrides(); this.compose();
  },

  clearDataset(key) {
    this.overrides[key] = { rows: [], updatedAt: new Date().toISOString(), fileName: null, cleared: true };
    this.saveOverrides(); this.compose();
  },

  setEvaluation(value) {
    this.overrides.evaluationSettings = { value, updatedAt: new Date().toISOString() };
    this.saveOverrides(); this.compose();
  },

  async resetToFile() {
    this.overrides = {};
    try { localStorage.removeItem(CONFIG.storageKey); } catch { }
    await this.loadFile();
    this.compose();
  },

  source(key) {
    if (this.overrides[key]) return this.overrides[key].cleared ? 'cleared' : 'browser';
    return this.fileData[key]?.length ? 'file' : 'none';
  },
  hasData(key) { return this.data[key].length > 0; },
};

const State = {
  section: 'dashboard',
  filters: { area: null, period: 'all', dayType: 'all' },
  layers: { areas: true, lunch: true, late: true, facilities: true },
  evalMode: 'day',
  compare: { sort: { key: 'order', dir: 'asc' } },
  stores: { sort: { key: 'name', dir: 'asc' }, search: '', category: 'all', type: 'all' },
  facilityType: 'all',
  pendingImport: null,
};
let D = null;
let A = null;

const normKey = (v) => String(v ?? '').normalize('NFKC').trim().toLowerCase();
const DAY_TYPE_LABEL = { all: '平日＋休日', weekday: '平日', holiday: '休日' };
const monthLabel = (m) => { const [y, mo] = m.split('-'); return `${y}年${Number(mo)}月`; };

function bandOf(hour) {
  for (const [k, p] of Object.entries(CONFIG.periods)) if (hour >= p.start && hour < p.end) return k;
  return null;
}

function hourRanges(hours) {
  if (!hours) return [];
  const s = nfkc(hours).replace(/翌/g, '');
  const re = /(\d{1,2})[:：時](\d{2})?\s*[-~〜～–]\s*(\d{1,2})[:：時](\d{2})?/g;
  const out = []; let m;
  while ((m = re.exec(s))) {
    const start = Number(m[1]) + Number(m[2] || 0) / 60;
    let end = Number(m[3]) + Number(m[4] || 0) / 60;
    if (end <= start) end += 24;
    out.push({ start, end });
  }
  return out;
}
const is24h = (hours) => /24時間|24\/7|24h/i.test(nfkc(hours || ''));

function servesLunch(r) {
  if (is24h(r.hours)) return true;
  const rs = hourRanges(r.hours);
  if (rs.length) {
    const p = CONFIG.periods.day;
    return rs.some((x) => x.start < p.end && x.end > p.start);
  }
  if (r.lunch) {
    if (/(あり|有|yes|true)/i.test(r.lunch)) return true;
    if (/(なし|無|no|false)/i.test(r.lunch)) return false;
  }
  return null;
}
function isLateNight(r) {
  if (is24h(r.hours)) return true;
  const rs = hourRanges(r.hours);
  if (!rs.length) return null;
  const h = Store.data.evaluationSettings.lateCloseHour;
  return rs.some((x) => x.end - x.start >= 23.9 || x.end >= 24 + h || (x.start < h && x.end >= h));
}

function areaOrderIndex(name) {
  const i = CONFIG.areaOrder.indexOf(name);
  return i < 0 ? 100 : i;
}

function buildDerived() {
  const d = Store.data;
  const areas = []; const byKey = new Map(); const lookup = new Map();
  const addArea = (key, name, extra = {}) => {
    const area = { key, name, lat: null, lng: null, ...extra };
    areas.push(area); byKey.set(key, area);
    lookup.set(normKey(key), key); lookup.set(normKey(name), key);
    return area;
  };
  d.areas.forEach((a) => {
    const key = String(a.id ?? a.name);
    if (!byKey.has(key)) addArea(key, a.name ?? key, { lat: a.lat, lng: a.lng, radius: a.radius, description: a.description });
  });
  const resolve = (raw) => {
    if (raw == null) return null;
    return lookup.get(normKey(raw)) || addArea(String(raw), String(raw)).key;
  };

  const conditions = [...new Set(MACHIREPO_DATASETS.flatMap((k) => d[k].map((r) => r.condition ?? '未指定')))];
  const counts = Object.fromEntries(conditions.map((c) => [c, d.pedestrianTraffic.filter((r) => (r.condition ?? '未指定') === c).length]));
  let condition = d.analysisSettings.machirepoCondition;
  if (!conditions.includes(condition)) condition = conditions.slice().sort((a, b) => counts[b] - counts[a])[0] ?? null;
  const inCond = (r) => (r.condition ?? '未指定') === condition;
  const traffic = d.pedestrianTraffic.filter(inCond).map((r) => ({ ...r, _area: resolve(r.areaId) }));

  const now = Date.now();
  const restaurants = d.restaurants.filter((r) => !isHotpepperExpired(r, now))
    .map((r) => ({ ...r, _dist: isNum(r.lat) && isNum(r.lng) ? distance(r.lat, r.lng, CONFIG.station.lat, CONFIG.station.lng) : null }));
  const duplicates = findDuplicates(restaurants);
  duplicates.forEach((p) => {
    if (p.drop._dupOf) return;
    p.drop._dupOf = { keep: p.keep, reason: p.reason };
    if (!p.keep.hours && p.drop.hours) { p.keep._hours = p.drop.hours; p.keep._hoursSource = p.drop.source; }
  });
  restaurants.forEach((r) => {
    r.category = storeCategory(r);
    const view = { ...r, hours: r.hours || r._hours };
    r._lunch = servesLunch(view);
    r._late = isLateNight(view);
  });

  const withTraffic = new Set(traffic.map((r) => r._area));
  const analysisAreas = areas.filter((a) => withTraffic.has(a.key))
    .sort((a, b) => areaOrderIndex(a.name) - areaOrderIndex(b.name) || a.name.localeCompare(b.name, 'ja'));
  const months = [...new Set(traffic.map((r) => r.period ?? r.date?.slice(0, 7)).filter(Boolean))].sort();

  const facilities = d.facilities.map((f) => ({ ...f, category: facilityCategory(f), _dist: isNum(f.lat) && isNum(f.lng) ? distance(f.lat, f.lng, CONFIG.station.lat, CONFIG.station.lng) : null }));
  facilities.forEach((f, i) => {
    if (!f.name) return;
    const prev = facilities.slice(0, i).find((g) => !g._dupOf && g.name && normalizeStoreName(g.name) === normalizeStoreName(f.name)
      && isNum(g.lat) && isNum(f.lat) && distance(g.lat, g.lng, f.lat, f.lng) <= CONFIG.duplicateDistance);
    if (prev) f._dupOf = prev;
  });

  return { conditions, condition, areas, analysisAreas, byKey, traffic, restaurants, duplicates, facilities: facilities.filter((f) => !f._dupOf), facilityDuplicates: facilities.filter((f) => f._dupOf).length, months };
}

function inPeriod(row) {
  const p = State.filters.period;
  if (p === 'all') return true;
  return row.period === p || (row.date ? row.date.startsWith(p) : false);
}

function selectDayType(rows, mode) {
  if (mode === 'any') return rows;
  if (mode === 'weekday' || mode === 'holiday') return rows.filter((r) => r.dayType === mode);
  const key = (r) => `${r._area}|${r.period ?? r.date ?? ''}`;
  const withAll = new Set(rows.filter((r) => r.dayType === 'all').map(key));
  return rows.filter((r) => (withAll.has(key(r)) ? r.dayType === 'all' : true));
}

function filterTraffic({ area = State.filters.area, dayType = State.filters.dayType, period = true } = {}) {
  const rows = D.traffic.filter((r) => (area == null || r._area === area) && (!period || inPeriod(r)));
  return selectDayType(rows, dayType);
}

function aggregate(rows) {
  const groups = new Map();
  rows.forEach((r) => {
    const k = `${r._area}|${r.date ?? r.period ?? ''}|${r.hour}|${r.dayType ?? ''}`;
    const g = groups.get(k);
    if (g) g.count += r.count;
    else groups.set(k, { hour: r.hour, dayType: r.dayType, count: r.count, w: r.date ? 1 : daysInPeriod(r.period, r.dayType) });
  });
  const acc = {};
  const add = (name, v, w) => { const a = acc[name] || (acc[name] = [0, 0]); a[0] += v * w; a[1] += w; };
  groups.forEach((g) => {
    add(`h${g.hour}`, g.count, g.w);
    const b = bandOf(g.hour);
    if (b) add(b, g.count, g.w);
  });
  const mean = (name) => (acc[name] ? acc[name][0] / acc[name][1] : null);
  const hourly = Array.from({ length: 24 }, (_, h) => mean(`h${h}`));

  const total = hourly.every(isNum) ? hourly.reduce((t, v) => t + v, 0) : null;
  const share = (b) => {
    if (!total) return null;
    const p = CONFIG.periods[b];
    return hourly.slice(p.start, p.end).reduce((t, v) => t + v, 0) / total;
  };
  let peak = null;
  hourly.forEach((v, h) => { if (isNum(v) && (peak == null || v > hourly[peak])) peak = h; });
  return { n: groups.size, day: mean('day'), night: mean('night'), hourly, share: { day: share('day'), night: share('night') }, peak };
}
function aggregateByArea(rows) {
  const byArea = new Map();
  rows.forEach((r) => { (byArea.get(r._area) || byArea.set(r._area, []).get(r._area)).push(r); });
  const out = new Map();
  byArea.forEach((list, key) => out.set(key, aggregate(list)));
  return out;
}

const areaCenter = (a) => (a && isNum(a.lat) && isNum(a.lng) ? { lat: a.lat, lng: a.lng } : null);

function stationFor(area) {
  const base = String(area?.name || '').replace(/(北口|南口|東口|西口)$/, '').replace(/駅$/, '');
  if (!base) return null;
  const hit = (Store.storeFiles?.osm?.stations || []).find((x) => x.name === base || x.name === `${base}駅`);
  if (hit) return { name: `${base}駅`, lat: hit.lat, lng: hit.lng };
  return `${base}駅` === CONFIG.station.name ? CONFIG.station : null;
}

function storeCoverage(area) {
  const c = areaCenter(area);
  const sf = Store.storeFiles || {};
  if (!c) return { center: null, osm: false, hp: false, stores: false, facilities: false };
  const covers = (f) => !!f && f.areas.some((x) => distance(x.lat, x.lng, c.lat, c.lng) + CONFIG.analysisRadius <= f.radius + 1);
  const osm = covers(sf.osm), hp = !!sf.hp && !sf.hp.expired && covers(sf.hp);
  return { center: c, osm, hp, stores: osm || hp, facilities: osm };
}

function nearArea(list, c) {
  if (!c) return [];
  return list.filter((r) => isNum(r.lat) && isNum(r.lng))
    .map((r) => ({ ...r, _dist: distance(c.lat, c.lng, r.lat, r.lng) }))
    .filter((r) => r._dist <= CONFIG.analysisRadius);
}

function computeAll() {
  D = buildDerived();

  if (!D.analysisAreas.some((a) => a.key === State.filters.area)) {
    State.filters.area = (D.analysisAreas.find((a) => a.name === CONFIG.mainArea) || D.analysisAreas[0])?.key ?? null;
  }
  if (State.filters.period !== 'all' && !D.months.includes(State.filters.period)) State.filters.period = 'all';

  const counted = D.restaurants.filter((r) => !r._dupOf);
  const selectedArea = D.byKey.get(State.filters.area);
  const cov = storeCoverage(selectedArea);
  A = {
    coverage: cov,
    storeAreaOk: cov.stores,
    areaStores: cov.stores ? nearArea(counted, cov.center).filter((r) => (r.source === 'hotpepper' ? cov.hp : r.source === 'osm' ? cov.osm : true)) : [],
    areaFacilities: cov.facilities ? nearArea(D.facilities, cov.center) : [],
    areaDuplicates: cov.stores ? nearArea(D.restaurants.filter((r) => r._dupOf), cov.center).length : 0,
    hasTraffic: D.traffic.length > 0,
    hasRestaurants: D.restaurants.length > 0,
    hasFacilities: D.facilities.length > 0,
    counted,
    overall: aggregate(filterTraffic()),
    byDayType: { weekday: aggregate(filterTraffic({ dayType: 'weekday' })), holiday: aggregate(filterTraffic({ dayType: 'holiday' })) },
    perArea: aggregateByArea(filterTraffic({ area: null })),
    perAreaHoliday: aggregateByArea(filterTraffic({ area: null, dayType: 'holiday' })),
    perMonth: D.months.map((m) => ({ month: m, stats: aggregate(filterTraffic({ period: false }).filter((r) => (r.period ?? r.date?.slice(0, 7)) === m)) })),
  };
  A.evaluation = Object.fromEntries(MODES.map((m) => [m, evaluate(m)]));
}

function toRating(c, value, th) {
  if (!isNum(value) || !validThresholds(c, th)) return null;
  for (let r = 5; r >= 2; r--) {
    const t = th[r - 2];
    if (c.better === 'high' ? value >= t : value <= t) return r;
  }
  return 1;
}

function evaluate(mode) {
  const s = Store.data.evaluationSettings;
  const flag = mode === 'day' ? '_lunch' : '_late';
  return D.analysisAreas.map((a) => {
    const st = A.perArea.get(a.key);
    const inScope = CONFIG.recommendScope.includes(a.name);
    const cov = storeCoverage(a);
    const stores = cov.hp && cov.osm ? nearArea(A.counted, cov.center) : null;
    const unknownHours = stores ? stores.filter((r) => r[flag] == null).length : 0;
    const raw = {
      traffic: st?.[mode] ?? null,
      competition: stores && !unknownHours ? stores.filter((r) => r[flag] === true).length : null,
      holiday: A.perAreaHoliday.get(a.key)?.[mode] ?? null,
      hoursFit: isNum(st?.share?.[mode]) ? st.share[mode] * 100 : null,
      environment: cov.facilities ? nearArea(D.facilities, cov.center).filter((f) => f.category !== 'その他').length : null,
    };
    const missingData = {
      traffic: '来訪者データ',
      competition: !cov.center ? 'エリアの位置' : !cov.hp || !cov.osm ? `店舗データ（${[!cov.hp && 'ホットペッパー', !cov.osm && 'OpenStreetMap'].filter(Boolean).join('・')}が未取得）` : `営業時間が不明な店舗（${unknownHours}店）`,
      holiday: '休日の来訪者データ',
      hoursFit: '24時間分の来訪者データ',
      environment: !cov.center ? 'エリアの位置' : '周辺施設データ（未取得）',
    };
    const scores = CRITERIA.map((c) => {
      const weight = Number(s.weights[c.key]) || 0;
      const rating = toRating(c, raw[c.key], s.thresholds[mode][c.key]);
      const reason = raw[c.key] == null ? 'データなし' : rating == null ? '基準が未設定' : null;
      const missing = raw[c.key] == null ? missingData[c.key] : rating == null ? '評価基準' : null;
      return { ...c, weight, raw: raw[c.key], rating, score: rating == null ? null : Math.round((rating / 5) * weight * 10) / 10, reason, missing };
    });
    const complete = scores.every((x) => x.rating != null);
    const total = complete ? Math.round(scores.reduce((t, x) => t + x.score, 0) * 10) / 10 : null;
    const missing = [...new Set(scores.map((x) => x.missing).filter(Boolean))];
    const reasons = complete ? scores.filter((x) => x.rating >= 4).sort((x, y) => y.rating - x.rating || y.weight - x.weight)
      .map((x) => `${x.label}が「${RATING_LABELS[x.rating]}」（${fmtRaw(x, x.raw)}）`) : [];
    return { key: a.key, name: a.name, area: a, scores, complete, total, missing, reasons, inScope };
  }).map((it, _, all) => {
    const ranked = all.filter((x) => x.complete && x.inScope).sort((x, y) => y.total - x.total);
    return { ...it, rank: it.complete && it.inScope && ranked.length > 1 ? ranked.indexOf(it) + 1 : null };
  });
}
const fmtRaw = (c, v) => (v == null ? NO_DATA : `${fmtNum(v, c.digits)} ${c.unit}`);

function renderAll() {
  computeAll();
  renderPeriodLabels();
  renderFilters();
  renderKPIs();
  MapView.update();
  ChartView.update();
  renderDashEval();
  renderCompare();
  renderCompetitors();
  renderCandidates();
}

function renderFilters() {
  const f = State.filters;
  const sel = $('#filterArea');
  sel.innerHTML = D.analysisAreas.length
    ? D.analysisAreas.map((a) => `<option value="${esc(a.key)}">${esc(a.name)}${a.name === CONFIG.mainArea ? '（主な分析対象）' : ''}</option>`).join('')
    : `<option value="">${NO_DATA}</option>`;
  sel.value = f.area ?? '';
  sel.disabled = !D.analysisAreas.length;

  const per = $('#filterPeriod');
  const range = D.months.length ? `${monthLabel(D.months[0])}〜${monthLabel(D.months[D.months.length - 1])}` : '';
  per.innerHTML = D.months.length
    ? `<option value="all">全期間（${range}）</option>${D.months.map((m) => `<option value="${m}">${monthLabel(m)}</option>`).join('')}`
    : `<option value="all">${NO_DATA}</option>`;
  per.value = f.period;
  per.disabled = !D.months.length || State.section === 'competitors';

  $$('.filters .segmented').forEach((seg) => {
    const val = f[seg.dataset.filter];
    $$('button', seg).forEach((b) => { const on = b.dataset.value === val; b.classList.toggle('is-active', on); b.setAttribute('aria-checked', String(on)); });
  });

  const src = Store.data.meta?.source;
  $('#dataSource').innerHTML = A.hasTraffic && src
    ? `<span>人流データ：${esc(src.name)}「${esc(src.report)}」</span><span>期間：${esc(src.period)}</span><span>集計条件：${esc(src.condition)}</span><span>単位：${esc(src.unit)}</span>`
    : `<span>${NO_DATA}</span>`;
}

function renderKPIs() {
  const o = A.overall;
  ['day', 'night'].forEach((b) => {
    $(`[data-kpi="${b}"]`).textContent = isNum(o[b]) ? fmtNum(o[b]) : NO_DATA;
    $(`[data-kpi-unit="${b}"]`).textContent = isNum(o[b]) ? '人/時' : '';
    $(`[data-kpi="${b}"]`).classList.toggle('is-empty', !isNum(o[b]));
  });
  const cmp = $('[data-kpi="compare"]'); const split = $('[data-kpi="split"]'); const note = $('[data-kpi="compareNote"]');
  if (isNum(o.day) && isNum(o.night) && o.day > 0) {
    const diff = (o.night - o.day) / o.day * 100;
    const more = diff >= 0 ? '夜' : '昼';
    cmp.innerHTML = `<b class="${more === '夜' ? 'txt-night' : 'txt-day'}">${more}</b>の方が <b>${fmtNum(Math.abs(diff), 1)}%</b> 多い`;
    const dayPct = (o.day / (o.day + o.night)) * 100;
    $('.split__day', split).style.width = `${dayPct}%`;
    $('.split__night', split).style.width = `${100 - dayPct}%`;
    split.hidden = false;
    note.textContent = `昼 ${fmtNum(dayPct, 0)}% ・ 夜 ${fmtNum(100 - dayPct, 0)}%（昼と夜の合計に対する割合）`;
  } else {
    cmp.textContent = NO_DATA; split.hidden = true; note.textContent = '昼・夜の来訪者数の差';
  }
}

function evalCardHTML(it, mode, compact = false) {
  const head = `<div class="eval-card__head"><span class="tag tag--${mode}">${icon(mode === 'day' ? 'sun' : 'moon')}${BUSINESS_TYPES[mode].label}店舗</span>
    ${it?.complete ? `<span class="eval-card__total"><b>${fmtNum(it.total, 1)}</b> / 100点${it.rank ? `<small>（${it.rank}位）</small>` : ''}</span>` : `<span class="eval-card__pending">${PREPARING}</span>`}</div>`;
  if (!it) return `<div class="eval-card eval-card--${mode}">${head}</div>`;
  const foot = it.complete
    ? (it.reasons.length ? `<p class="eval-card__why"><b>${BUSINESS_TYPES[mode].label}に向いている理由：</b>${it.reasons.map(esc).join('、')}</p>` : '')
    : `<p class="eval-card__missing"><b>評価準備中：</b>不足しているもの … ${it.missing.map(esc).join('、')}</p>`;
  const rows = it.scores.map((x) => `<tr>
      <th scope="row">${esc(x.label)}<small>${x.weight}点</small></th>
      ${compact ? '' : `<td class="num ${x.raw == null ? 'is-empty' : ''}">${esc(fmtRaw(x, x.raw))}</td>`}
      <td class="num">${x.rating != null ? `<span class="rating">${x.rating}<small>${RATING_LABELS[x.rating]}</small></span>` : `<span class="is-empty">${esc(x.reason)}</span>`}</td>
      <td class="num">${x.score != null ? `${fmtNum(x.score, 1)}<small> / ${x.weight}</small>` : '<span class="is-empty">—</span>'}</td>
    </tr>`).join('');
  return `<div class="eval-card eval-card--${mode}">${head}
    <table class="eval-table"><thead><tr><th scope="col">評価項目</th>${compact ? '' : '<th scope="col" class="num">実データ</th>'}<th scope="col" class="num">評価（1〜5）</th><th scope="col" class="num">得点</th></tr></thead><tbody>${rows}</tbody></table>${foot}</div>`;
}
function renderDashEval() {
  const area = D.byKey.get(State.filters.area);
  $('#dashEvalSub').textContent = area ? `${area.name} の評価（100点満点・${DAY_TYPE_LABEL[State.filters.dayType]}）` : '選択中のエリアの評価（100点満点）';
  $('#dashEval').innerHTML = MODES.map((m) => evalCardHTML(A.evaluation[m].find((i) => i.key === State.filters.area), m, true)).join('');
}

const LAYER_DEFS = [
  { key: 'areas', label: 'エリア', color: '#14213D' },
  { key: 'lunch', label: '昼の競合（ランチ）', color: CONFIG.colors.day },
  { key: 'late', label: '夜の競合（深夜）', color: CONFIG.colors.night },
  { key: 'facilities', label: '周辺施設', color: CONFIG.colors.facility, square: true },
];

function sourceCredit(source) {
  if (source === 'hotpepper') return '<p class="credit">Powered by <a href="http://webservice.recruit.co.jp/" target="_blank" rel="noopener">ホットペッパーグルメ Webサービス</a></p>';
  if (source === 'osm') return '<p class="credit">&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>（ODbL）</p>';
  return '';
}
const storeKind = (r) => (r._lunch && r._late ? 'both' : r._lunch ? 'lunch' : r._late ? 'late' : 'other');
const STORE_COLORS = { lunch: CONFIG.colors.day, late: CONFIG.colors.night, both: CONFIG.colors.both, other: CONFIG.colors.neutral };
const yesNo = (v) => (v === true ? '○' : v === false ? '—' : '不明');

const MapView = {
  maps: {},

  init() {
    this.maps.main = this.create('mainMap', 'mainMapCard', ['areas', 'lunch', 'late', 'facilities']);
    this.maps.comp = this.create('compMap', 'compMapCard', ['stores']);
    document.addEventListener('fullscreenchange', () => this.onFullscreenChange());
    document.addEventListener('webkitfullscreenchange', () => this.onFullscreenChange());
  },

  create(elId, cardId, layerKeys) {
    const el = document.getElementById(elId);
    if (typeof L === 'undefined') { el.parentElement.querySelector('.map-fallback').hidden = false; return null; }
    const { lat, lng } = CONFIG.station;
    const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, zoomSnap: 0.5 }).setView([lat, lng], CONFIG.mapZoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
    const layers = { range: L.layerGroup().addTo(map), stations: L.layerGroup().addTo(map) };
    layerKeys.forEach((k) => { layers[k] = L.layerGroup().addTo(map); });
    return { map, layers, card: document.getElementById(cardId) };
  },

  areaPopup(area) {
    const st = A.perArea.get(area.key);
    const ev = (m) => A.evaluation[m].find((i) => i.key === area.key);
    const v = (x) => (isNum(x) ? `${fmtNum(x)} 人/時` : NO_DATA);
    const e = (m) => { const it = ev(m); return it?.complete ? `${fmtNum(it.total, 1)}点` : PREPARING; };
    return `<div class="popup"><h4>${esc(area.name)}</h4><dl>
      <dt>昼の来訪者数</dt><dd>${v(st?.day)}</dd>
      <dt>夜の来訪者数</dt><dd>${v(st?.night)}</dd>
      <dt>昼型の評価</dt><dd class="${ev('day')?.complete ? '' : 'is-empty'}">${e('day')}</dd>
      <dt>夜型の評価</dt><dd class="${ev('night')?.complete ? '' : 'is-empty'}">${e('night')}</dd>
      ${(() => { const stn = stationFor(area); return stn ? `<dt>${esc(stn.name)}から</dt><dd>${fmtNum(distance(area.lat, area.lng, stn.lat, stn.lng))} m</dd>` : ''; })()}
    </dl><p class="credit">エリアの中心点（マチレポ）</p></div>`;
  },

  storePopup(r) {
    const row = (label, val) => `<dt>${label}</dt><dd class="${val ? '' : 'is-empty'}">${val ? esc(val) : NO_DATA}</dd>`;
    return `<div class="popup"><h4>${esc(r.name)}</h4><dl>
      ${row('種類', r.genre || r.category)}${row('営業時間', r.hours || (r._hours ? `${r._hours}（OSM）` : null))}${row('所在地', r.address)}
      ${row('昼の競合', yesNo(r._lunch))}${row('夜の競合', yesNo(r._late))}${row('出典', SOURCES[r.source]?.label)}
    </dl>${r.source === 'hotpepper' && r.url ? `<p class="credit"><a href="${esc(r.url)}" target="_blank" rel="noopener">ホットペッパーで店舗情報を見る</a></p>` : ''}</div>`;
  },

  facilityPopup(f) {
    return `<div class="popup"><h4>${f.name ? esc(f.name) : '<span class="is-empty">名称なし</span>'}</h4><dl>
      <dt>種類</dt><dd>${esc(f.category)}</dd>
      <dt>エリア中心から</dt><dd class="${isNum(f._dist) ? '' : 'is-empty'}">${isNum(f._dist) ? `${fmtNum(f._dist)} m` : NO_DATA}</dd>
    </dl></div>`;
  },

  drawStore(group, r) {
    if (!isNum(r.lat) || !isNum(r.lng)) return;
    L.circleMarker([r.lat, r.lng], { radius: 6, color: '#fff', weight: 1.5, fillColor: STORE_COLORS[storeKind(r)], fillOpacity: 0.95 })
      .bindPopup(this.storePopup(r)).bindTooltip(esc(r.name), { direction: 'top', offset: [0, -6] }).addTo(group);
  },

  drawFrame(entry) {
    const { range, stations } = entry.layers;
    range.clearLayers(); stations.clearLayers();
    const byName = new Map();
    D.analysisAreas.forEach((a) => { const stn = stationFor(a); if (stn) byName.set(stn.name, stn); });
    const list = byName.size ? [...byName.values()] : [CONFIG.station];
    list.forEach((stn) => {
      L.marker([stn.lat, stn.lng], {
        icon: L.divIcon({ className: '', html: '<div class="station-marker">駅</div>', iconSize: [30, 30], iconAnchor: [15, 15] }),
        title: stn.name, keyboard: true, zIndexOffset: 1000,
      }).bindPopup(`<div class="popup"><h4>${esc(stn.name)}</h4></div>`).addTo(stations);
    });
    const c = A.coverage.center;
    if (c) L.circle([c.lat, c.lng], { radius: CONFIG.analysisRadius, color: '#14213D', weight: 2, dashArray: '6 6', fillColor: '#2E6BE6', fillOpacity: 0.04, interactive: false }).addTo(range);
    if (entry.lastArea !== State.filters.area) {
      entry.lastArea = State.filters.area;
      if (c) entry.map.setView([c.lat, c.lng], CONFIG.mapZoom);
    }
  },

  update() {
    const main = this.maps.main;
    Object.values(this.maps).forEach((e) => { if (e) this.drawFrame(e); });
    const located = D.analysisAreas.filter((a) => isNum(a.lat) && isNum(a.lng));
    const missing = D.analysisAreas.filter((a) => !isNum(a.lat) || !isNum(a.lng));
    if (main) {
      ['areas', 'lunch', 'late', 'facilities'].forEach((k) => main.layers[k].clearLayers());
      located.forEach((a) => {
        const selected = a.key === State.filters.area;
        const main_ = CONFIG.recommendScope.includes(a.name);
        L.circleMarker([a.lat, a.lng], { radius: selected ? 11 : 8, color: selected ? '#14213D' : '#fff', weight: 3, fillColor: main_ ? '#14213D' : '#98A2B3', fillOpacity: 0.95 })
          .bindTooltip(`${esc(a.name)}${main_ ? '（主な分析対象）' : '（比較エリア）'}`, { direction: 'top', permanent: selected, className: 'area-label' })
          .bindPopup(() => this.areaPopup(a))
          .on('click', () => { if (State.filters.area !== a.key) setFilter('area', a.key); })
          .addTo(main.layers.areas);
      });
      A.areaStores.forEach((r) => {
        if (r._lunch) this.drawStore(main.layers.lunch, r);
        if (r._late) this.drawStore(main.layers.late, r);
      });
      A.areaFacilities.forEach((f) => {
        L.marker([f.lat, f.lng], { icon: L.divIcon({ className: '', html: '<div class="facility-marker"></div>', iconSize: [12, 12], iconAnchor: [6, 6] }), title: f.name || '名称なし' })
          .bindPopup(this.facilityPopup(f))
          .addTo(main.layers.facilities);
      });
      this.renderLayerBar();
    }
    const note = $('#mapMissing');
    note.hidden = !missing.length;
    note.innerHTML = missing.length ? `${icon('info')}位置データなし：${missing.map((a) => esc(a.name)).join('、')}（マチレポの「来訪者居住地マップ」を取り込むと表示されます）` : '';

    const comp = this.maps.comp;
    if (comp) {
      comp.layers.stores.clearLayers();
      A.areaStores.forEach((r) => this.drawStore(comp.layers.stores, r));
      const n = $('#compMapNote');
      n.textContent = A.areaStores.length ? '' : 'データなし';
      n.hidden = !n.textContent;
    }
  },

  renderLayerBar() {
    const counts = {
      areas: D.analysisAreas.filter((a) => isNum(a.lat)).length,
      lunch: A.storeAreaOk ? A.areaStores.filter((r) => r._lunch).length : null,
      late: A.storeAreaOk ? A.areaStores.filter((r) => r._late).length : null,
      facilities: A.coverage.facilities ? A.areaFacilities.length : null,
    };
    $('#mainLayerBar').innerHTML = LAYER_DEFS.map((l) => `
      <button type="button" class="layer-toggle" data-layer="${l.key}" aria-pressed="${State.layers[l.key]}">
        <span class="swatch ${l.square ? 'swatch--square' : ''}" style="--sw:${l.color}"></span>${esc(l.label)}
        <span class="count ${counts[l.key] == null ? 'is-empty' : ''}">${counts[l.key] == null ? 'データなし' : counts[l.key]}</span>
      </button>`).join('');
  },

  toggleLayer(key) {
    State.layers[key] = !State.layers[key];
    const main = this.maps.main;
    if (main?.layers[key]) { if (State.layers[key]) main.layers[key].addTo(main.map); else main.map.removeLayer(main.layers[key]); }
    $(`#mainLayerBar [data-layer="${key}"]`)?.setAttribute('aria-pressed', String(State.layers[key]));
  },

  reveal(which) {
    const e = this.maps[which];
    if (!e) return;
    e.map.invalidateSize();
    if (!e.shown) { const c = A?.coverage?.center || CONFIG.station; e.map.setView([c.lat, c.lng], CONFIG.mapZoom); e.shown = true; }
  },
  reset(which) {
    const m = this.maps[which]?.map;
    if (!m) return;
    m.closePopup();
    const c = A?.coverage?.center || CONFIG.station;
    m.flyTo([c.lat, c.lng], CONFIG.mapZoom, { duration: 0.5 });
  },

  toggleFullscreen(which) {
    const entry = this.maps[which];
    if (!entry) return;
    const card = entry.card;
    if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (card.classList.contains('is-fullscreen')) { this.setPseudoFullscreen(card, false); return; }
    const req = card.requestFullscreen || card.webkitRequestFullscreen;
    if (req) Promise.resolve(req.call(card)).catch(() => this.setPseudoFullscreen(card, true));
    else this.setPseudoFullscreen(card, true);
  },
  setPseudoFullscreen(card, on) {
    card.classList.toggle('is-fullscreen', on);
    document.body.classList.toggle('has-fullscreen-map', on);
    this.updateFullscreenIcons(on ? card : null);
    this.invalidateAll();
  },
  onFullscreenChange() {
    this.updateFullscreenIcons(document.fullscreenElement || document.webkitFullscreenElement);
    this.invalidateAll();
  },
  updateFullscreenIcons(activeCard) {
    Object.values(this.maps).forEach((e) => {
      if (!e) return;
      const btn = $('[data-map-action="fullscreen"]', e.card);
      const on = e.card === activeCard;
      btn.innerHTML = icon(on ? 'minimize' : 'maximize');
      btn.setAttribute('aria-label', on ? '全画面表示を終了' : '全画面表示');
      btn.title = on ? '全画面表示を終了' : '全画面表示';
    });
  },
  invalidateAll() { setTimeout(() => Object.values(this.maps).forEach((e) => e?.map.invalidateSize()), 120); },
};

const periodBandsPlugin = {
  id: 'periodBands',
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea, scales: { x } } = chart;
    if (!x || !chartArea) return;
    const step = x.getPixelForValue(1) - x.getPixelForValue(0);
    [['day', CONFIG.colors.dayBand], ['night', CONFIG.colors.nightBand]].forEach(([k, color]) => {
      const p = CONFIG.periods[k];
      const left = x.getPixelForValue(p.start) - step / 2;
      const right = x.getPixelForValue(p.end - 1) + step / 2;
      ctx.save(); ctx.fillStyle = color;
      ctx.fillRect(left, chartArea.top, right - left, chartArea.bottom - chartArea.top);
      ctx.restore();
    });
  },
};

const ChartView = {
  charts: {},
  ok: false,

  init() {
    if (typeof Chart === 'undefined') {
      $$('.chart-box').forEach((b) => { b.classList.add('is-error'); b.querySelector('.chart-empty p').textContent = 'グラフを読み込めませんでした。インターネット接続を確認してください。'; });
      return;
    }
    this.ok = true;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 12;
    Chart.defaults.color = CONFIG.colors.text;
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.boxWidth = 8;
    Chart.defaults.plugins.legend.labels.boxHeight = 8;
    Chart.defaults.plugins.tooltip.backgroundColor = '#101828';
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.animation = { duration: 300 };

    const numTick = { callback: (v) => Number(v).toLocaleString('ja-JP') };
    const label = (c) => `${c.dataset.label}：${c.parsed[c.chart.options.indexAxis === 'y' ? 'x' : 'y'] == null ? NO_DATA : `${fmtNum(c.parsed[c.chart.options.indexAxis === 'y' ? 'x' : 'y'])} 人/時`}`;
    const opts = (extra = {}) => ({
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { grid: { display: false }, border: { color: CONFIG.colors.grid } },
        y: { beginAtZero: true, grid: { color: CONFIG.colors.grid }, border: { display: false }, ticks: numTick, title: { display: true, text: '来訪者数（人/時）' } },
      },
      plugins: { tooltip: { callbacks: { label } } },
      ...extra,
    });

    this.charts.hourly = new Chart($('#chartHourly'), {
      type: 'line', data: { labels: Array.from({ length: 24 }, (_, h) => `${h}時`), datasets: [] },
      options: opts({
        plugins: {
          legend: { labels: { usePointStyle: true } },
          tooltip: { callbacks: {
            title: (items) => { const h = items[0].dataIndex; const b = bandOf(h); return `${h}:00〜${h}:59${b ? `（${CONFIG.periods[b].label}）` : ''}`; },
            label: (c) => `${c.dataset.label}：${c.parsed.y == null ? NO_DATA : `${fmtNum(c.parsed.y)} 人/時`}`,
          } },
        },
      }),
      plugins: [periodBandsPlugin],
    });
    this.charts.areas = new Chart($('#chartAreas'), { type: 'bar', data: { labels: [], datasets: [] }, options: opts() });
    this.charts.week = new Chart($('#chartWeek'), { type: 'bar', data: { labels: ['平日', '休日'], datasets: [] }, options: opts() });
    this.charts.monthly = new Chart($('#chartMonthly'), { type: 'bar', data: { labels: [], datasets: [] }, options: opts() });
    this.charts.category = new Chart($('#chartCategory'), {
      type: 'doughnut',
      data: { labels: CONFIG.categories, datasets: [{ data: [], backgroundColor: CONFIG.categories.map((c) => CONFIG.categoryColors[c]), borderColor: '#fff', borderWidth: 2 }] },
      options: { cutout: '68%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.label}：${c.parsed} 店` } } } },
    });
  },

  setEmpty(name, empty) { this.charts[name]?.canvas.parentElement.classList.toggle('is-empty', empty); },
  bar(label, data, color) { return { label, data, backgroundColor: color, borderRadius: 6, maxBarThickness: 36 }; },

  update() {
    if (!this.ok) return;
    const C = CONFIG.colors;
    const dayL = `昼（${periodShort('day')}）`, nightL = `夜（${periodShort('night')}）`;

    const dt = State.filters.dayType;
    const line = (lbl, data, color, dash) => ({ label: lbl, data, borderColor: color, backgroundColor: color, borderDash: dash, tension: 0, borderWidth: 2, pointRadius: 3, pointHoverRadius: 6, pointStyle: dash.length ? 'rectRot' : 'circle', spanGaps: false });
    const sets = dt === 'all'
      ? [line('平日', A.byDayType.weekday.hourly, C.weekday, []), line('休日', A.byDayType.holiday.hourly, C.holiday, [6, 4])]
      : [line(DAY_TYPE_LABEL[dt], A.overall.hourly, dt === 'weekday' ? C.weekday : C.holiday, dt === 'weekday' ? [] : [6, 4])];
    const hasHourly = sets.some((x) => x.data.some(isNum));
    this.charts.hourly.data.datasets = hasHourly ? sets.filter((x) => x.data.some(isNum)) : [];
    this.charts.hourly.update();
    this.setEmpty('hourly', !hasHourly);

    const rows = D.analysisAreas.map((a) => ({ a, st: A.perArea.get(a.key) })).filter((x) => x.st);
    this.charts.areas.data.labels = rows.map((x) => (x.a.key === State.filters.area ? `▶ ${x.a.name}` : x.a.name));
    this.charts.areas.data.datasets = rows.length ? [this.bar(dayL, rows.map((x) => x.st.day), C.day), this.bar(nightL, rows.map((x) => x.st.night), C.night)] : [];
    this.charts.areas.options.indexAxis = 'y';
    this.charts.areas.options.scales.x = { beginAtZero: true, grid: { color: C.grid }, border: { display: false }, ticks: { callback: (v) => Number(v).toLocaleString('ja-JP') }, title: { display: true, text: '来訪者数（人/時）' } };
    this.charts.areas.options.scales.y = { grid: { display: false } };
    this.charts.areas.update();
    this.setEmpty('areas', !rows.length);

    const w = A.byDayType;
    const hasWeek = [w.weekday.day, w.weekday.night, w.holiday.day, w.holiday.night].some(isNum);
    this.charts.week.data.datasets = hasWeek ? [this.bar(dayL, [w.weekday.day, w.holiday.day], C.day), this.bar(nightL, [w.weekday.night, w.holiday.night], C.night)] : [];
    this.charts.week.update();
    this.setEmpty('week', !hasWeek);

    const ms = A.perMonth.filter((x) => isNum(x.stats.day) || isNum(x.stats.night));
    this.charts.monthly.data.labels = ms.map((x) => monthLabel(x.month));
    this.charts.monthly.data.datasets = ms.length ? [this.bar(dayL, ms.map((x) => x.stats.day), C.day), this.bar(nightL, ms.map((x) => x.stats.night), C.night)] : [];
    this.charts.monthly.update();
    this.setEmpty('monthly', !ms.length);

    const st = A.areaStores;
    this.charts.category.data.datasets[0].data = st.length ? CONFIG.categories.map((c) => st.filter((r) => r.category === c).length) : [];
    this.charts.category.update();
    this.setEmpty('category', !st.length);
    $('#chartCategory').parentElement.querySelector('.chart-empty p').textContent = 'データなし';
  },

  resizeAll() { Object.values(this.charts).forEach((c) => c.resize()); },
};

function sortRows(rows, { key, dir }) {
  const m = dir === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const x = a[key], y = b[key];
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === 'string' ? x.localeCompare(y, 'ja') : x - y) * m;
  });
}
function renderCompare() {
  const sort = State.compare.sort;
  let rows = D.analysisAreas.map((a, i) => {
    const st = A.perArea.get(a.key);
    return {
      a, order: i, day: st?.day ?? null, night: st?.night ?? null,
      ratio: isNum(st?.day) && isNum(st?.night) && st.day > 0 ? st.night / st.day : null, peak: st?.peak ?? null,
    };
  });
  rows = sortRows(rows, sort);
  $$('#compareTable .th-sort').forEach((b) => { if (b.dataset.sort === sort.key) b.dataset.dir = sort.dir; else delete b.dataset.dir; });
  if (!rows.length) {
    $('#compareBody').innerHTML = `<tr class="table-empty"><td colspan="6">${emptyState('bars', NO_DATA)}</td></tr>`;
    return;
  }
  const num = (v, unit, d = 0) => (v == null ? `<td class="num is-empty">${NO_DATA}</td>` : `<td class="num">${fmtNum(v, d)}<small class="muted"> ${unit}</small></td>`);
  $('#compareBody').innerHTML = rows.map((r) => `<tr class="${r.a.key === State.filters.area ? 'is-selected' : ''}">
      <td class="cell-name"><button class="link-btn" data-select-area="${esc(r.a.key)}" title="このエリアを選択">${esc(r.a.name)}</button>${r.a.name === CONFIG.mainArea ? ' <span class="badge badge--muted">主な分析対象</span>' : ''}</td>
      ${num(r.day, '人/時')}${num(r.night, '人/時')}${num(r.ratio, '倍', 2)}
      ${r.peak == null ? `<td class="num is-empty">${NO_DATA}</td>` : `<td class="num">${r.peak}時台</td>`}
      <td>${isNum(r.a.lat) ? '<span class="badge badge--success">あり</span>' : '<span class="badge badge--muted">位置データなし</span>'}</td>
    </tr>`).join('');
}

function storeAreaMessage(area) {
  const cov = A.coverage;
  if (!area) return '';
  if (!cov.center) return `${esc(area.name)}：エリアの位置がないため、店舗・周辺施設を集計できません。マチレポの「来訪者居住地マップ」CSV（${esc(area.name)}を含むもの）をフォルダに入れて <code>node fetch-stores.mjs</code> を実行してください。`;
  if (!cov.stores) return `${esc(area.name)}：このエリアの店舗データはまだ取得されていません。<code>node fetch-stores.mjs</code> を実行してください。`;
  const miss = [!cov.hp && 'ホットペッパー', !cov.osm && 'OpenStreetMap'].filter(Boolean);
  return miss.length ? `${esc(area.name)}：${miss.join('・')}のデータがこのエリアで未取得のため、一部の店舗のみ表示しています。<code>node fetch-stores.mjs</code> を実行してください。` : '';
}

function renderCompetitors() {
  const list = A.areaStores;
  const has = A.storeAreaOk;
  const late = Store.data.evaluationSettings.lateCloseHour;
  $$('[data-late-text]').forEach((el) => { el.textContent = `${late}:00`; });
  const area = D.byKey.get(State.filters.area);
  const areaNote = $('#storeAreaNote');
  const msg = storeAreaMessage(area);
  areaNote.hidden = !msg;
  areaNote.innerHTML = msg ? `${icon('info')}<span>${msg}</span>` : '';
  const emptyText = 'データなし';
  const stat = (iconName, cls, label, v) => `<div class="mini-stat"><span class="mini-stat__icon ${cls}">${icon(iconName)}</span><div><span>${label}</span><b class="${has ? '' : 'is-empty'}">${has ? `${fmtNum(v)} 店` : emptyText}</b></div></div>`;
  $('#competitorStats').innerHTML = stat('store', '', '店舗数（重複除く）', list.length)
    + stat('sun', 'mini-stat__icon--day', '昼の競合（ランチ営業）', list.filter((r) => r._lunch === true).length)
    + stat('moon', 'mini-stat__icon--night', `夜の競合（${late}:00以降まで）`, list.filter((r) => r._late === true).length)
    + stat('help', '', '営業時間が不明', list.filter((r) => r._lunch == null && r._late == null).length);
  const sf = Store.storeFiles || {};
  const status = $('#storeStatus');
  status.hidden = !(sf.hp && sf.hp.expired);
  status.innerHTML = status.hidden ? '' : `<span class="is-warn">ホットペッパーのデータは取得から24時間を過ぎたため表示していません。node fetch-stores.mjs を実行してください。</span>`;
  const dupN = A.areaDuplicates;
  $('#dupNote').hidden = !dupN || !has;
  $('#dupNote').innerHTML = dupN ? `${icon('layers')}重複している ${dupN} 店を除外しています（同じ場所で店名が一致・類似する店舗。ホットペッパーを優先）` : '';

  $('#categoryLegend').innerHTML = CONFIG.categories.map((c) => `<li><i style="background:${CONFIG.categoryColors[c]}"></i>${c}<b class="${has ? '' : 'is-empty'}">${has ? list.filter((r) => r.category === c).length : '—'}</b></li>`).join('');
  const catSel = $('#storeCategory');
  if (catSel.options.length <= 1) catSel.insertAdjacentHTML('beforeend', CONFIG.categories.map((c) => `<option value="${c}">${c}</option>`).join(''));

  const { search, category, type, sort } = State.stores;
  let rows = list.map((r) => ({ r, name: r.name, category: r.category, dist: r._dist }));
  const q = normKey(search);
  if (q) rows = rows.filter((x) => normKey(x.name).includes(q));
  if (category !== 'all') rows = rows.filter((x) => x.category === category);
  if (type === 'lunch') rows = rows.filter((x) => x.r._lunch === true);
  if (type === 'late') rows = rows.filter((x) => x.r._late === true);
  if (type === 'unknown') rows = rows.filter((x) => x.r._lunch == null && x.r._late == null);
  rows = sortRows(rows, sort);
  $('#storeCount').textContent = `${rows.length} 件`;
  $$('#storeTable .th-sort').forEach((b) => { if (b.dataset.sort === sort.key) b.dataset.dir = sort.dir; else delete b.dataset.dir; });
  renderFacilities();
  if (!rows.length) {
    $('#storeBody').innerHTML = `<tr class="table-empty"><td colspan="6">${has
      ? emptyState('search', '条件に一致する店舗がありません', '検索語や絞り込み条件を変更してください。')
      : emptyState('store', 'データなし')}</td></tr>`;
    return;
  }
  const typeCell = (r) => {
    if (r._lunch == null && r._late == null) return '<span class="muted">不明</span>';
    const t = [r._lunch ? '<span class="badge badge--day">昼型</span>' : '', r._late ? '<span class="badge badge--night">夜型</span>' : ''].join(' ').trim();
    return t || '<span class="muted">該当なし</span>';
  };
  $('#storeBody').innerHTML = rows.map(({ r }) => `<tr>
      <td class="cell-name">${esc(r.name)}</td>
      <td><span class="tag" title="元の分類：${esc(r.genre || '不明')}" style="background:${CONFIG.categoryColors[r.category]}1f;color:${CONFIG.categoryColors[r.category]}">${esc(r.category)}</span></td>
      <td class="cell-hours">${r.hours ? esc(r.hours) : r._hours ? `${esc(r._hours)} <span class="src src--osm">OSM</span>` : '<span class="muted">不明</span>'}</td>
      <td>${typeCell(r)}</td>
      <td class="num">${isNum(r._dist) ? `${fmtNum(r._dist)} m` : '<span class="muted">不明</span>'}</td>
      <td class="center">${isNum(r.lat) ? `<button class="btn btn--ghost btn--sm" data-show-store="${esc(r.id)}" aria-label="${esc(r.name)}を地図で表示">${icon('pin')}表示</button>` : '<span class="muted">不明</span>'}</td>
    </tr>`).join('');
}

function renderFacilities() {
  const list = A.areaFacilities;
  const has = A.coverage.facilities;
  const types = CONFIG.facilityTypes.filter((t) => D.facilities.some((f) => f.category === t));
  $('#facilityStats').innerHTML = has
    ? types.map((t) => `<li>${esc(t)}<b>${list.filter((f) => f.category === t).length}</b></li>`).join('')
    : '';
  const sel = $('#facilityType');
  const opts = ['all', ...types];
  if (sel.options.length !== opts.length) {
    sel.innerHTML = `<option value="all">すべての種類</option>${types.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}`;
    if (!opts.includes(State.facilityType)) State.facilityType = 'all';
  }
  sel.value = State.facilityType;
  const rows = list.filter((f) => State.facilityType === 'all' || f.category === State.facilityType)
    .slice().sort((a, b) => (a._dist ?? 1e9) - (b._dist ?? 1e9));
  $('#facilityCount').textContent = `${rows.length} 件`;
  $('#facilityBody').innerHTML = rows.length
    ? rows.map((f) => `<tr>
        <td class="cell-name">${f.name ? esc(f.name) : '<span class="muted">名称なし</span>'}</td>
        <td>${esc(f.category)}</td>
        <td class="num">${isNum(f._dist) ? `${fmtNum(f._dist)} m` : '<span class="muted">不明</span>'}</td>
      </tr>`).join('')
    : `<tr class="table-empty"><td colspan="3">${emptyState('building', 'データなし')}</td></tr>`;
}

function renderCandidates() {
  const mode = State.evalMode;
  $$('#evalModeTabs button').forEach((b) => { const on = b.dataset.mode === mode; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });
  const items = A.evaluation[mode].slice().sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || areaOrderIndex(a.name) - areaOrderIndex(b.name));
  const card = (it) => `<article class="card eval-item ${it.key === State.filters.area ? 'is-selected' : ''}">
        <h3 class="eval-item__name">${esc(it.name)}${it.inScope ? ' <span class="badge badge--muted">主な分析対象</span>' : ''}</h3>
        ${evalCardHTML(it, mode)}
      </article>`;
  const inScope = items.filter((x) => x.inScope), others = items.filter((x) => !x.inScope);
  $('#evalList').innerHTML = items.length
    ? `${inScope.map(card).join('')}${others.length ? `<p class="eval-group">比較エリア</p>${others.map(card).join('')}` : ''}`
    : `<div class="card">${emptyState('target', PREPARING)}</div>`;
  renderThresholdForm();
  if (State.section === 'candidates' && renderCandidates.lastArea && renderCandidates.lastArea !== State.filters.area) {
    requestAnimationFrame(() => $('#evalList .eval-item.is-selected')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  renderCandidates.lastArea = State.filters.area;
}

function renderThresholdForm() {
  const s = Store.data.evaluationSettings;
  const mode = State.evalMode;
  $('#setRadius').value = s.radius;
  $('#setLateHour').value = s.lateCloseHour;
  const set = MODES.flatMap((m) => CRITERIA.map((c) => s.thresholds[m][c.key])).filter(Boolean).length;
  const all = MODES.length * CRITERIA.length;
  $('#ruleStatus').textContent = set === 0 ? '未設定' : set === all ? '設定済み' : `一部設定（${set}/${all}）`;
  $('#ruleStatus').className = `badge ${set === all ? 'badge--success' : 'badge--warn'}`;
  $('#thresholdTable').innerHTML = `<thead><tr><th scope="col">評価項目（${BUSINESS_TYPES[mode].label}）</th><th scope="col" class="num">配点</th>
      ${[5, 4, 3, 2].map((r) => `<th scope="col" class="num">${r}<small>${RATING_LABELS[r]}</small></th>`).join('')}<th scope="col">1（悪い）</th></tr></thead>
    <tbody>${CRITERIA.map((c) => {
      const t = s.thresholds[mode][c.key] || [];
      const op = c.better === 'high' ? '以上' : '以下';
      return `<tr><th scope="row">${esc(c.label)}<small>${esc(c.description)}</small></th><td class="num">${s.weights[c.key]}点</td>
        ${[3, 2, 1, 0].map((i) => `<td class="num"><label class="th-input"><input type="number" class="input input--sm" step="any" data-th="${c.key}" data-i="${i}" value="${t[i] ?? ''}" aria-label="${esc(c.label)} 評価${i + 2}の境界"><small>${esc(c.unit)}${op}</small></label></td>`).join('')}
        <td class="muted">それ以外</td></tr>`;
    }).join('')}</tbody>`;
}
function saveThresholds() {
  const s = JSON.parse(JSON.stringify(Store.data.evaluationSettings));
  const mode = State.evalMode;
  const radius = Number($('#setRadius').value), late = Number($('#setLateHour').value);
  if (!(radius > 0)) { toast('error', '半径が正しくありません', '1以上の数値を入力してください。'); return; }
  if (!Number.isInteger(late) || late < 0 || late > 11) { toast('error', '深夜営業の時刻が正しくありません', '0〜11 の整数を入力してください。'); return; }
  for (const c of CRITERIA) {
    const vals = [0, 1, 2, 3].map((i) => $(`#thresholdTable [data-th="${c.key}"][data-i="${i}"]`).value.trim());
    if (vals.every((v) => v === '')) { s.thresholds[mode][c.key] = null; continue; }
    const nums = vals.map(Number);
    if (vals.some((v) => v === '') || !validThresholds(c, nums)) {
      toast('error', `「${c.label}」の基準が正しくありません`, `4つすべてを入力し、${c.better === 'high' ? '評価が高いほど大きい値' : '評価が高いほど小さい値'}にしてください。`);
      return;
    }
    s.thresholds[mode][c.key] = nums;
  }
  s.radius = radius; s.lateCloseHour = late;
  Store.setEvaluation(s);
  renderAll();
  toast('success', '評価基準を保存しました', `${BUSINESS_TYPES[mode].label}店舗の評価を更新しました。`);
}

function renderPeriodLabels() {
  $$('[data-period-text]').forEach((el) => { el.textContent = periodText(el.dataset.periodText); });
  $$('[data-period-short]').forEach((el) => { el.textContent = periodShort(el.dataset.periodShort); });
  ['day', 'night'].forEach((k) => {
    const seg = $(`#timeline-${k}`);
    if (seg) { seg.style.left = `${(CONFIG.periods[k].start / 24) * 100}%`; seg.style.width = `${((CONFIG.periods[k].end - CONFIG.periods[k].start) / 24) * 100}%`; }
  });
  const confirmed = Store.data.analysisSettings.confirmed;
  $$('[data-period-status]').forEach((el) => {
    el.textContent = confirmed ? '確定' : '暫定';
    el.className = `badge ${confirmed ? 'badge--success' : 'badge--warn'}`;
  });
}

const SECTIONS = ['dashboard', 'flow', 'competitors', 'candidates', 'about'];
function go(section, { focus = false } = {}) {
  if (!SECTIONS.includes(section)) section = 'dashboard';
  State.section = section;
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${section}`));
  $$('.nav-item').forEach((n) => {
    const on = n.dataset.section === section;
    n.classList.toggle('is-active', on);
    if (on) n.setAttribute('aria-current', 'page'); else n.removeAttribute('aria-current');
  });
  const view = $(`#view-${section}`);
  $('#breadcrumbCurrent').textContent = view.dataset.title;
  document.title = `${view.dataset.title} | 八王子エリア出店分析 – T05`;

  $('.page-header').classList.toggle('is-compact', section === 'about');
  const storeView = section === 'competitors';
  $('#filters').classList.toggle('is-store-view', storeView);
  $('.page-header').classList.toggle('is-store-view', storeView);
  $$('.filter--flow select, .filter--flow .segmented button').forEach((el) => { el.disabled = storeView; });
  if (location.hash !== `#${section}`) history.replaceState(null, '', `#${section}`);
  closeMobileSidebar();
  requestAnimationFrame(() => {
    if (section === 'dashboard') MapView.reveal('main');
    if (section === 'competitors') MapView.reveal('comp');
    ChartView.resizeAll();
  });
  if (focus) {
    const h = $(`#view-${section} h2`);
    h?.setAttribute('tabindex', '-1');
    h?.focus({ preventScroll: true });
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setFilter(key, value) {
  State.filters[key] = value;
  renderAll();
}
function resetFilters() {
  State.filters = { area: null, period: 'all', dayType: 'all' };
  renderAll();
  toast('info', '分析条件をリセットしました', `${CONFIG.mainArea}・全期間・平日＋休日`);
}

const isMobile = () => window.matchMedia('(max-width: 768px)').matches;
function setCollapsed(collapsed, save = true) {
  document.body.classList.toggle('sidebar-collapsed', collapsed);
  const btn = $('#sidebarCollapse');
  btn.setAttribute('aria-expanded', String(!collapsed));
  btn.setAttribute('aria-label', collapsed ? 'サイドバーを開く' : 'サイドバーを折りたたむ');
  if (save) { try { localStorage.setItem(CONFIG.uiStorageKey, JSON.stringify({ collapsed })); } catch { } }
  MapView.invalidateAll();
  setTimeout(() => ChartView.resizeAll(), 300);
}
function openMobileSidebar() {
  document.body.classList.add('sidebar-open');
  $('#sidebarBackdrop').hidden = false;
  $('#mobileMenuBtn').setAttribute('aria-expanded', 'true');
  $('.nav-item.is-active')?.focus();
}
function closeMobileSidebar() {
  if (!document.body.classList.contains('sidebar-open')) return;
  document.body.classList.remove('sidebar-open');
  $('#sidebarBackdrop').hidden = true;
  $('#mobileMenuBtn').setAttribute('aria-expanded', 'false');
}

function bindEvents() {

  $$('.nav-item').forEach((b) => b.addEventListener('click', () => go(b.dataset.section, { focus: true })));
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (g) { e.preventDefault(); go(g.dataset.goto, { focus: true }); }
  });

  $('#sidebarCollapse').addEventListener('click', () => setCollapsed(!document.body.classList.contains('sidebar-collapsed')));
  $('#mobileMenuBtn').addEventListener('click', () => (document.body.classList.contains('sidebar-open') ? closeMobileSidebar() : openMobileSidebar()));
  $('#sidebarBackdrop').addEventListener('click', closeMobileSidebar);
  window.addEventListener('resize', debounce(() => { if (!isMobile()) closeMobileSidebar(); }, 150));

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#modal').hidden) { document.dispatchEvent(new Event('modal:escape')); Modal.close(); return; }
    const pseudo = $('.card--map.is-fullscreen');
    if (pseudo) { MapView.setPseudoFullscreen(pseudo, false); return; }
    closeMobileSidebar();
  });
  $$('#modal [data-close-modal]').forEach((b) => b.addEventListener('click', () => Modal.close()));
  $('#modal').addEventListener('click', (e) => {
    if (e.target.closest('#modalFoot [data-close-modal]')) Modal.close();
  });

  $('#filterArea').addEventListener('change', (e) => setFilter('area', e.target.value));
  $('#filterPeriod').addEventListener('change', (e) => setFilter('period', e.target.value));
  $$('.filters .segmented').forEach((seg) => {
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      setFilter(seg.dataset.filter, b.dataset.value);
    });

    seg.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const btns = $$('button', seg); const i = btns.indexOf(document.activeElement);
      if (i < 0) return;
      const next = btns[(i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length];
      next.focus(); next.click();
    });
  });
  $('#filterReset').addEventListener('click', resetFilters);

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-map-action]');
    if (b) {
      if (b.dataset.mapAction === 'reset') MapView.reset(b.dataset.map);
      if (b.dataset.mapAction === 'fullscreen') MapView.toggleFullscreen(b.dataset.map);
    }
    const l = e.target.closest('[data-layer]');
    if (l) MapView.toggleLayer(l.dataset.layer);
  });

  $('#compareTable thead').addEventListener('click', (e) => {
    const b = e.target.closest('.th-sort'); if (!b) return;
    const s = State.compare.sort;
    State.compare.sort = { key: b.dataset.sort, dir: s.key === b.dataset.sort && s.dir === 'asc' ? 'desc' : (s.key === b.dataset.sort ? 'asc' : (b.dataset.sort === 'order' ? 'asc' : 'desc')) };
    renderCompare();
  });
  $('#compareBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-select-area]');
    if (b) { setFilter('area', b.dataset.selectArea); toast('info', `エリアを「${D.byKey.get(b.dataset.selectArea)?.name}」に切り替えました`); }
  });

  $('#storeSearch').addEventListener('input', debounce((e) => { State.stores.search = e.target.value; renderCompetitors(); }, 150));
  $('#storeCategory').addEventListener('change', (e) => { State.stores.category = e.target.value; renderCompetitors(); });
  $('#facilityType').addEventListener('change', (e) => { State.facilityType = e.target.value; renderFacilities(); });
  $('#storeType').addEventListener('change', (e) => { State.stores.type = e.target.value; renderCompetitors(); });
  $('#storeTable thead').addEventListener('click', (e) => {
    const b = e.target.closest('.th-sort'); if (!b) return;
    const s = State.stores.sort;
    State.stores.sort = { key: b.dataset.sort, dir: s.key === b.dataset.sort && s.dir === 'asc' ? 'desc' : 'asc' };
    renderCompetitors();
  });

  $('#storeBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-show-store]'); if (!b) return;
    const r = A.areaStores.find((x) => String(x.id) === b.dataset.showStore);
    const m = MapView.maps.comp?.map;
    if (!r || !m) return;
    $('#compMapCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
    m.flyTo([r.lat, r.lng], 18, { duration: 0.5 });
    setTimeout(() => L.popup().setLatLng([r.lat, r.lng]).setContent(MapView.storePopup(r)).openOn(m), 550);
  });

  $('#evalModeTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    State.evalMode = b.dataset.mode; renderCandidates();
  });
  $('#thresholdSave').addEventListener('click', saveThresholds);
  $('#thresholdClear').addEventListener('click', async () => {
    const mode = State.evalMode;
    const ok = await confirmDialog('評価基準を空にする', `${BUSINESS_TYPES[mode].label}店舗の評価基準（境界値）をすべて空にします。評価は「評価準備中」に戻ります。`, { okLabel: '空にする', danger: true });
    if (!ok) return;
    const s = JSON.parse(JSON.stringify(Store.data.evaluationSettings));
    CRITERIA.forEach((c) => { s.thresholds[mode][c.key] = null; });
    Store.setEvaluation(s); renderAll();
    toast('info', '評価基準を空にしました');
  });
}

function setLoading(on) {
  $('.kpi-grid').classList.toggle('is-loading', on);
}

async function init() {
  setLoading(true);

  let savedUI = null;
  try { savedUI = JSON.parse(localStorage.getItem(CONFIG.uiStorageKey) || 'null'); } catch { savedUI = null; }
  const tablet = window.matchMedia('(max-width: 1024px) and (min-width: 769px)').matches;
  setCollapsed(savedUI?.collapsed ?? tablet, false);

  bindEvents();
  try { MapView.init(); } catch (err) { console.error('[map]', err); $$('.map-fallback').forEach((f) => { f.hidden = false; }); }
  try { ChartView.init(); } catch (err) { console.error('[chart]', err); }

  await Store.loadFile();
  Store.loadOverrides();

  Object.keys(Store.overrides).forEach((k) => { if (k !== 'evaluationSettings') delete Store.overrides[k]; });
  Store.saveOverrides();
  Store.compose();
  const purged = Store.purgeExpiredHotpepper();
  if (purged) setTimeout(() => toast('info', `ホットペッパーのデータ ${purged} 店を削除しました`, '取得から24時間を過ぎたため（利用規約）。必要な場合は再取得して取り込んでください。'), 800);

  setInterval(() => {
    const n = Store.purgeExpiredHotpepper();
    if (n) { renderAll(); toast('info', `ホットペッパーのデータ ${n} 店を削除しました`, '取得から24時間を過ぎたため（利用規約）。'); }
  }, 10 * 60 * 1000);

  try {
    renderAll();
  } catch (err) {
    console.error('[render]', err);
    toast('error', '画面の表示中にエラーが発生しました', err.message);
  }
  go(location.hash.slice(1) || 'dashboard');

  if (Store.fileError) toast('warn', 'data ファイル を読み込めませんでした', Store.fileError);
  setLoading(false);
  $('#appLoader').classList.add('is-done');
  setTimeout(() => $('#appLoader')?.remove(), 600);
}

document.addEventListener('DOMContentLoaded', init);
