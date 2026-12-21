// RespondRadar - Módulo 1
const MAX_NAME_WINDOW_MS = 3 * 60 * 1000;
const DEFAULT_FLASH_GREETING = "Hola, cómo estás? De donde eres y qué edad tienes?";
var FLASH_GREETING_MESSAGE = DEFAULT_FLASH_GREETING;
var radarApartadorMode = 'flash';
var radarHumanAgileSeconds = 3.0;
var autoPausaTagEnabled = false;
var radarGlobalTurnState = { activeLock: null, config: null, userRule: null, broadcast: null, serverNowMs: Date.now() };
var slaPreAlertsEnabled = true;
var slaWaitingChats = {};
var slaOwnerUid = '';
var radarBadgeMetric = 'leads';
var radarActivityLogsByAccount = {};
var radarActiveAccountKey = null;
var radarActivitySyncMetaByAccount = {};
var radarAssignedSnapshotByAccount = {};
var radarVpsSyncState = { status: 'unknown', wsConnected: false, loginRequired: false, startedAt: 0, lastBeatAt: 0, lastSyncAt: 0 };

function normalizeRadarAgileSeconds(raw) {
  const num = parseFloat(String(raw ?? '').replace(',', '.').trim());
  if (!Number.isFinite(num) || num <= 0) return 3.0;
  const clamped = Math.min(15.0, Math.max(0.8, num));
  return Math.round(clamped * 10) / 10;
}

function getRadarHumanAgileSeconds() {
  try {
    if (typeof radarHumanAgileSeconds === 'number' && Number.isFinite(radarHumanAgileSeconds) && radarHumanAgileSeconds > 0) {
      return normalizeRadarAgileSeconds(radarHumanAgileSeconds);
    }
  } catch (e) {}
  try {
    const lsSec = localStorage.getItem('__radar_agile_seconds');
    if (lsSec) return normalizeRadarAgileSeconds(lsSec);
  } catch (e) {}
  return 3.0;
}

function setRadarHumanAgileSecondsLocal(nextSeconds, persist = true) {
  const clean = normalizeRadarAgileSeconds(nextSeconds);
  radarHumanAgileSeconds = clean;
  try {
    localStorage.setItem('__radar_agile_seconds', String(clean));
    sessionStorage.setItem('__radar_agile_seconds', String(clean));
  } catch (e) {}
  if (persist) {
    try {
      if (typeof safeStorageSet === 'function') {
        safeStorageSet({ radarHumanAgileSeconds: clean });
      } else if (chrome?.storage?.local) {
        chrome.storage.local.set({ radarHumanAgileSeconds: clean });
      }
    } catch (e) {}
  }
  return clean;
}

function isAutoPausaTagEnabled() {
  if (typeof autoPausaTagEnabled === 'boolean') return autoPausaTagEnabled;
  try {
    return localStorage.getItem('__radar_auto_pausa_tag') === '1';
  } catch (e) {}
  return false;
}

function setAutoPausaTagEnabledLocal(nextVal, persist = true) {
  const clean = Boolean(nextVal);
  autoPausaTagEnabled = clean;
  try {
    localStorage.setItem('__radar_auto_pausa_tag', clean ? '1' : '0');
    sessionStorage.setItem('__radar_auto_pausa_tag', clean ? '1' : '0');
  } catch (e) {}
  try {
    window.dispatchEvent(new CustomEvent('RADAR_SET_AUTO_PAUSA_TAG', { detail: { enabled: clean } }));
  } catch (e) {}
  if (persist) {
    try {
      if (typeof safeStorageSet === 'function') {
        safeStorageSet({ autoPausaTagEnabled: clean });
      } else if (chrome?.storage?.local) {
        chrome.storage.local.set({ autoPausaTagEnabled: clean });
      }
    } catch (e) {}
  }
  return clean;
}

const RADAR_APARTADOR_MODES = {
  flash: {
    id: 'flash',
    shortLabel: 'Flash',
    label: 'Flash (0ms)',
    badgeText: '⚡ Flash',
    isHuman: false
  },
  human_agile: {
    id: 'human_agile',
    shortLabel: 'Humano Ágil',
    label: 'Humano · Ágil (3.0s)',
    badgeText: '🧑 Humano Ágil (3.0s)',
    isHuman: true
  }
};

function normalizeRadarApartadorMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  if (m === 'human_agile' || m === 'agile' || m === 'human_natural' || m === 'natural' || m === 'human') return 'human_agile';
  return 'flash';
}

function getRadarApartadorModeMeta(mode) {
  const norm = normalizeRadarApartadorMode(mode || radarApartadorMode);
  if (norm === 'human_agile') {
    const secStr = getRadarHumanAgileSeconds().toFixed(1);
    return {
      id: 'human_agile',
      shortLabel: 'Humano Ágil',
      label: `Humano · Ágil (${secStr}s)`,
      badgeText: `🧑 Humano Ágil (${secStr}s)`,
      isHuman: true
    };
  }
  return RADAR_APARTADOR_MODES[norm] || RADAR_APARTADOR_MODES.flash;
}

try {
  const lsMode = localStorage.getItem('__radar_apartador_mode');
  if (lsMode) radarApartadorMode = normalizeRadarApartadorMode(lsMode);
  const lsSec = localStorage.getItem('__radar_agile_seconds');
  if (lsSec) radarHumanAgileSeconds = normalizeRadarAgileSeconds(lsSec);
  const lsAutoPausa = localStorage.getItem('__radar_auto_pausa_tag');
  if (lsAutoPausa === '1' || lsAutoPausa === 'true') autoPausaTagEnabled = true;
} catch (e) {}
const VIP_TARGET_CHAT_IDS = [
  "548074609",
  "551846513",
  "550389332",
  "552251307",
  "551322271",
  "550993952",
  "550302302",
  "548238128",
  "550389812",
  "549656101"
];

const TEAMMATE_NAMES = [
  'diego tacuri', 'diego tacu', 'dutandiego', '1073785',
  'gabriela moya',
  'daniela moya',
  'claudia montano', 'claudia montaño',
  'sole reynoso', 'reynoso',
  'meredith',
  'dorian',
  'yeray sibaja', 'yeray',
  'dustin lamar', 'dustin',
  'nico vega moreno', 'nico vega', 'vega moreno',
  'juan francisco acevedo', 'juan francisco', 'acevedo',
  'adrian avivar ramirez', 'adrian avivar', 'avivar',
  'agustina fogel', 'agustina',
  'fxkings twb',
  'aracely', 'yuquita', 'yusabeth', 'rodolfo', 'manrique'
];

const TEAMMATE_SHORT_REGEX = [
  /\bdiego\b/i,
  /\bnico\b/i,
  /\bdanny\b/i,
  /\bdylan\b/i,
  /\bjeremy\b/i,
  /\bpz\b/i,
  /\bmoya\b/i
];

function isRadarAdminEditionCore() {
  try {
    const manifestName = (chrome?.runtime?.getManifest?.()?.name || '').toLowerCase();
    return manifestName ? !manifestName.includes('standalone') : false;
  } catch (e) {
    return false;
  }
}

function getRadarDisplayAdvisorName() {
  try {
    if (typeof radarOperatorName === 'string' && radarOperatorName.trim()) {
      return radarOperatorName.trim();
    }
  } catch (e) {}
  try {
    const lsName = (localStorage.getItem('__radar_operator_name') || '').trim();
    if (lsName) return lsName;
  } catch (e) {}
  return isRadarAdminEditionCore() ? 'Dey' : 'Mío';
}

function decodeJwtPayloadSafe(tokenStr) {
  try {
    const raw = String(tokenStr || '').replace(/^"|"$/g, '').trim();
    const parts = raw.split('.');
    if (parts.length < 2 || !parts[1]) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    if (typeof atob !== 'function') return null;
    const bin = atob(pad);
    let jsonStr = bin;
    try {
      if (typeof TextDecoder === 'function') {
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        jsonStr = new TextDecoder('utf-8').decode(bytes);
      }
    } catch (e2) {}
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (e) {
    return null;
  }
}

function doesTextMatchSelfCandidate(fullLower, candidateRaw) {
  const s = String(fullLower || '').toLowerCase().trim();
  const cand = String(candidateRaw || '').toLowerCase().trim();
  if (!s || cand.length < 3 || cand.includes('diego')) return false;
  if (s.includes(cand)) return true;
  const first = cand.split(/\s+/)[0] || '';
  if (
    first.length >= 4 &&
    !first.startsWith('diego') &&
    !first.startsWith('admin') &&
    !(first === 'daniela' && s.includes('moya')) &&
    s.includes(first)
  ) {
    return true;
  }
  return false;
}

function isStaticProtectedTeammateLabel(label) {
  const s = String(label || '').toLowerCase().trim();
  if (!s) return false;
  for (const name of TEAMMATE_NAMES) {
    if (s.includes(name)) return true;
  }
  return TEAMMATE_SHORT_REGEX.some(re => re.test(s));
}

function getRespondSelfIdentity() {
  const verifiedSeatList = [];
  const verifiedSeatSeen = new Set();
  const addVerifiedSeat = (raw) => {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    const lower = clean.toLowerCase();
    if (!lower || lower.length < 3 || lower.includes('diego')) return;
    if (verifiedSeatSeen.has(lower)) return;
    verifiedSeatSeen.add(lower);
    verifiedSeatList.push({ raw: clean, lower });
  };

  let detectedUserId = '';
  try {
    if (typeof window !== 'undefined') {
      if (window.__radarSessionUserId) detectedUserId = String(window.__radarSessionUserId);
      if (window.__radarSessionUserName) addVerifiedSeat(window.__radarSessionUserName);
    }
  } catch (e) {}

  try {
    if (typeof apiSessionState === 'object' && apiSessionState && apiSessionState.lastUpdated > 0) {
      if (apiSessionState.userName) addVerifiedSeat(apiSessionState.userName);
      if (!detectedUserId && apiSessionState.userId && apiSessionState.userId !== '76248775') {
        detectedUserId = String(apiSessionState.userId);
      }
    }
  } catch (e) {}

  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      const rawSess = sessionStorage.getItem('__radar_api_session');
      if (rawSess) {
        const parsed = JSON.parse(rawSess);
        if (parsed && parsed.userName) addVerifiedSeat(parsed.userName);
        if (!detectedUserId && parsed && parsed.userId) detectedUserId = String(parsed.userId);
      }
    }
  } catch (e) {}

  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const rawTraits = localStorage.getItem('ajs_user_traits');
      if (rawTraits) {
        const traits = JSON.parse(rawTraits);
        if (traits && typeof traits === 'object') {
          addVerifiedSeat(traits.name || traits.fullName);
          if (traits.firstName || traits.lastName) {
            addVerifiedSeat([traits.firstName, traits.lastName].filter(Boolean).join(' '));
          }
          if (!detectedUserId && (traits.id || traits.userId)) {
            detectedUserId = String(traits.id || traits.userId);
          }
        }
      }
      const rawIdToken = localStorage.getItem('ID_TOKEN');
      if (rawIdToken) {
        const payload = decodeJwtPayloadSafe(rawIdToken);
        if (payload) {
          addVerifiedSeat(payload.name);
          if (payload.given_name || payload.family_name) {
            addVerifiedSeat([payload.given_name, payload.family_name].filter(Boolean).join(' '));
          }
          if (!detectedUserId && (payload.sub || payload.userId || payload.user_id)) {
            detectedUserId = String(payload.userId || payload.user_id || payload.sub);
          }
        }
      }
    }
  } catch (e) {}

  const seatList = [...verifiedSeatList];
  if (verifiedSeatList.length === 0) {
    try {
      const claimed = typeof window !== 'undefined' ? String(window.__radarLastSelfAssignedLabel || '').replace(/\s+/g, ' ').trim() : '';
      const claimedLower = claimed.toLowerCase();
      if (
        claimedLower.length >= 3 &&
        !claimedLower.includes('diego') &&
        !isStaticProtectedTeammateLabel(claimedLower)
      ) {
        seatList.push({ raw: claimed, lower: claimedLower });
      }
    } catch (e) {}
  }

  let opRaw = '';
  try {
    opRaw = String(
      (typeof radarOperatorName === 'string' && radarOperatorName) ||
      (typeof localStorage !== 'undefined' && localStorage && localStorage.getItem('__radar_operator_name')) ||
      ''
    ).replace(/\s+/g, ' ').trim();
  } catch (e) {}
  const opLower = opRaw.toLowerCase();

  const seatNames = seatList.map(x => x.lower);
  const allSelfSet = new Set(seatNames);
  if (opLower.length >= 3 && !opLower.includes('diego')) {
    allSelfSet.add(opLower);
  }
  const seatName = seatList[0]?.raw || '';
  const isCustomRespondSeat = seatNames.length > 0 && !seatNames.some(n => n.includes('daniela'));

  return {
    primaryName: seatName || opRaw,
    seatName,
    seatNames,
    operatorName: opRaw,
    allSelfNames: Array.from(allSelfSet),
    userId: detectedUserId,
    isCustomRespondSeat
  };
}

function isTeammateName(text) {
  if (!text) return false;
  const s = String(text).toLowerCase().trim();
  const identity = getRespondSelfIdentity();

  for (const selfCand of identity.seatNames) {
    if (doesTextMatchSelfCandidate(s, selfCand)) return false;
  }
  if (identity.operatorName && doesTextMatchSelfCandidate(s, identity.operatorName)) {
    return false;
  }

  if (s.includes('daniela tacuri') || (s.includes('daniela') && !s.includes('moya'))) {
    return identity.isCustomRespondSeat ? true : false;
  }
  return isStaticProtectedTeammateLabel(s);
}

try {
  const initialSelfIdentity = getRespondSelfIdentity();
  if (initialSelfIdentity.seatName && !window.__radarSessionUserName) {
    window.__radarSessionUserName = initialSelfIdentity.seatName;
  }
  if (initialSelfIdentity.userId && !window.__radarSessionUserId) {
    window.__radarSessionUserId = initialSelfIdentity.userId;
  }
  window.addEventListener('RADAR_API_SESSION_UPDATED', (e) => {
    if (e?.detail?.userName) window.__radarSessionUserName = e.detail.userName;
    if (e?.detail?.userId) window.__radarSessionUserId = String(e.detail.userId);
    if (e?.detail?.verifiedUserId) window.__radarSessionVerifiedUserId = String(e.detail.verifiedUserId);
    if (e?.detail?.verifiedUserName) window.__radarSessionVerifiedUserName = String(e.detail.verifiedUserName);
  });
} catch (e) {}

const LEAD_PROCESS_STAGES = [
  { id: '150', label: '150 ✅', icon: '✅', color: '#10b981' },
  { id: 'registro', label: 'En registro', icon: '📝', color: '#38bdf8' },
  { id: 'fondeo', label: 'En fondeo', icon: '💳', color: '#f59e0b' },
  { id: 'ingresando', label: 'Ingresando', icon: '📲', color: '#a855f7' },
  { id: 'revision', label: 'En revisión', icon: '⚠️', color: '#f97316' },
  { id: 'final', label: 'Final', icon: '🏁', color: '#ec4899' }
];

function getStageSlug(stage) {
  if (!stage) return '';
  const s = String(stage).toLowerCase();
  if (s.includes('150')) return '150';
  if (s.includes('registro')) return 'registro';
  if (s.includes('fondeo')) return 'fondeo';
  if (s.includes('ingresando')) return 'ingresando';
  if (s.includes('revisi')) return 'revision';
  if (s.includes('final')) return 'final';
  if (s.includes('venta')) return 'sold';
  return 'custom';
}

function getQuickFollowUpDate(type) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (type === 'tomorrow') {
    d.setDate(d.getDate() + 1);
    return { date: d.toISOString().slice(0, 10), label: 'Mañana' };
  }
  if (type === 'saturday') {
    const day = d.getDay();
    let diff = (6 - day);
    if (diff <= 0) diff += 7;
    d.setDate(d.getDate() + diff);
    return { date: d.toISOString().slice(0, 10), label: 'Este Sábado' };
  }
  if (type === 'week1') {
    d.setDate(d.getDate() + 7);
    return { date: d.toISOString().slice(0, 10), label: 'En 1 semana' };
  }
  if (type === 'week2') {
    d.setDate(d.getDate() + 14);
    return { date: d.toISOString().slice(0, 10), label: 'En 2 semanas' };
  }
  if (type === 'month_end') {
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { date: end.toISOString().slice(0, 10), label: 'Fin de mes' };
  }
  if (type === 'month1') {
    d.setMonth(d.getMonth() + 1);
    return { date: d.toISOString().slice(0, 10), label: 'En 1 mes' };
  }
  return null;
}

function getFollowUpStatus(dateStr) {
  if (!dateStr) return null;
  const now = new Date();
  const todayStr = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString().slice(0, 10);

  if (dateStr === todayStr) {
    return { status: 'today', text: '¡Hoy tiene el dinero!', badge: '🚨 Hoy' };
  }

  const partsToday = todayStr.split('-').map(Number);
  const partsTarget = String(dateStr).slice(0, 10).split('-').map(Number);
  const dateToday = new Date(partsToday[0], partsToday[1] - 1, partsToday[2]);
  const dateTarget = new Date(partsTarget[0], partsTarget[1] - 1, partsTarget[2]);
  const diffDays = Math.round((dateTarget - dateToday) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return { status: 'overdue', text: `Vencido hace ${overdueDays}d`, badge: `⚠️ -${overdueDays}d`, diffDays };
  }

  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const dayName = dayNames[dateTarget.getDay()];
  const monthName = monthNames[dateTarget.getMonth()];
  const dayNum = dateTarget.getDate();

  if (diffDays === 1) {
    return { status: 'tomorrow', text: 'Mañana', badge: 'Mañana', diffDays };
  }
  return {
    status: 'future',
    text: `${dayName} ${dayNum} ${monthName} (en ${diffDays}d)`,
    badge: `📅 ${dayName} ${dayNum}`,
    diffDays
  };
}

var watchedLeads = {};
var radarOperatorName = '';
var phraseTrackedLeads = {};
var autoAssignQueue = {};
var dismissedLeads = {};
var lastDetectedSnippet = {};
var customTrackingPhrases = [];
var DEFAULT_FLASH_KEYWORDS = ['KING', 'REY', 'SECRETO'];
var flashTriggerKeywords = ['KING', 'REY', 'SECRETO'];

function buildFlexibleKeywordPattern(word) {
  const clean = String(word).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!clean) return null;
  const tokens = clean.split(/\s+/).filter(Boolean);
  const tokenPatterns = tokens.map(token => {
    const parts = [];
    for (const ch of token) {
      if (/[a-z0-9]/.test(ch)) {
        parts.push(ch + '+');
      } else {
        parts.push('\\' + ch);
      }
    }
    let p = parts.join('[\\s._-]*');
    if (token.endsWith('y')) {
      p += '(?:es|s)?';
    } else if (token.endsWith('g') || token.endsWith('o') || token.endsWith('a') || token.endsWith('e')) {
      p += '[s]?';
    }
    return p;
  });
  const inner = tokenPatterns.join('[\\s._-]+');
  return new RegExp('(?:^|[^a-z0-9])' + inner + '(?:$|[^a-z0-9])', 'i');
}

function isFlashTriggerMatch(text, customKeywords = null) {
  if (!text) return false;
  const raw = String(text);
  const norm = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^[↙↗↖↘▲▼►◄\s]+/, '').trim();

  if (/\bfx\s*[-_]?\s*(?:k+i+n+g+[s]?|r+e+y+[e]?s?|s+e+c+r+e+t+o+[s]?)\b/i.test(norm) || norm.includes('fxking') || norm.includes('fxkings')) {
    return false;
  }

  const isCrown = raw.includes('👑') && (norm.length <= 4 || /^[👑\s¡!¿?._-]+$/.test(raw));
  if (isCrown) return true;

  const keywords = (Array.isArray(customKeywords) && customKeywords.length) ? customKeywords : flashTriggerKeywords;
  for (const kw of keywords) {
    if (!kw) continue;
    if (!/[a-z0-9]/i.test(kw)) {
      if (raw.includes(kw)) return true;
      continue;
    }
    const rgx = buildFlexibleKeywordPattern(kw);
    if (rgx && rgx.test(norm)) return true;
  }
  return false;
}
var planPricesConfig = {
  starter: 29,
  pro: 59,
  black: 130,
  currency: 'EUR'
};

function matchesTrackingPhrase(text) {
  if (!text || typeof text !== 'string' || !customTrackingPhrases || !customTrackingPhrases.length) return false;
  const clean = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (clean.length < 5) return false;

  for (const phrase of customTrackingPhrases) {
    if (!phrase) continue;
    const cleanPhrase = phrase.toLowerCase().replace(/\s+/g, ' ').trim();
    if (cleanPhrase.length >= 4 && clean.includes(cleanPhrase)) {
      return true;
    }
  }
  return false;
}
var isSoundEnabled = true;
var keyboardNavigationEnabled = true;
var isWidgetHidden = false;
var isWidgetExpanded = false;
var isFollowPopoverOpen = false;
var isMenuOpen = false;
var activeFloatingMenuTab = 'pipeline';
var activeFollowPopoverTab = 'planes';
var isBridgeOnline = true;
var isSyncingBridge = false;
var isInternalDomUpdate = false;
var scanDebounceTimer = null;
var sequentialSession = null;
var crawlAbortController = null;
var lastUrl = window.location.href;

var flashApartadorState = {
  active: false,
  get running() { return this.active; },
  set running(v) { this.active = !!v; },
  mode: radarApartadorMode || 'flash',
  dailyLimitMinutes: 0,
  dailyUsedBeforeSessionMs: 0,
  dailyBudgetAtStartMs: 0,
  sessionStartedServerMs: 0,
  timerId: null,
  apartadosCount: 0,
  scannedCount: 0,
  skippedCount: 0,
  statusText: 'Iniciando Auto-Apartador Flash...',
  processedIds: new Set(),
  isProcessingCandidate: false,
  priorityCandidateId: null,
  targetAdvisorName: 'Daniela Tacuri',
  apartadosList: []
};

var apiSessionState = {
  token: null,
  spaceId: '384258',
  userId: '76248775',
  userName: 'Daniela Tacuri',
  hasEndpoints: false,
  lastUpdated: 0
};

window.addEventListener('RADAR_API_SESSION_UPDATED', (e) => {
  if (e && e.detail) {
    const d = e.detail;
    apiSessionState.token = d.token || apiSessionState.token;
    apiSessionState.spaceId = d.spaceId || apiSessionState.spaceId;
    apiSessionState.userId = d.userId || apiSessionState.userId;
    apiSessionState.userName = d.userName || apiSessionState.userName;
    apiSessionState.hasEndpoints = !!(d.endpoints && (d.endpoints.assign || d.endpoints.takeover || d.endpoints.sendMessage));
    apiSessionState.lastUpdated = Date.now();
  }
});

setTimeout(() => {
  window.dispatchEvent(new CustomEvent('RADAR_REQUEST_API_SESSION'));
}, 60);

function isExtensionValid() {
  return typeof chrome !== 'undefined' && chrome.runtime && !!chrome.runtime.id;
}

function safeStorageSet(data) {
  if (!isExtensionValid()) return Promise.resolve();
  try {
    return chrome.storage.local.set(data).catch(() => { });
  } catch (e) {
    return Promise.resolve();
  }
}

function safeSendMessage(msg, callback) {
  if (!isExtensionValid()) return;
  try {
    chrome.runtime.sendMessage(msg, (response) => {
      if (chrome.runtime?.lastError) {
        if (typeof callback === 'function') callback(null);
        return;
      }
      if (typeof callback === 'function') callback(response);
    });
  } catch (e) {
    if (typeof callback === 'function') callback(null);
  }
}

var sharedAudioCtx = null;
var hasUserInteracted = false;

function unlockAudioContext() {
  hasUserInteracted = true;
  try {
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtxClass) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtxClass();
    }
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => { });
    }
  } catch (e) { }
}

['click', 'keydown', 'pointerdown', 'mousedown', 'touchstart'].forEach(evt => {
  window.addEventListener(evt, unlockAudioContext, { passive: true, capture: true });
});

function playSalesAlertSound() {
  if (!isSoundEnabled) return;
  try {
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtxClass) return;

    const isActivationActive = typeof navigator !== 'undefined' && navigator.userActivation
      ? navigator.userActivation.hasBeenActive
      : hasUserInteracted;

    if (!isActivationActive && (!sharedAudioCtx || sharedAudioCtx.state !== 'running')) {
      return;
    }

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtxClass();
    }

    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => { });
      if (sharedAudioCtx.state !== 'running') {
        return;
      }
    }

    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    gain1.gain.setValueAtTime(0.3, now);
    gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.15);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(987.77, now + 0.12);
    gain2.gain.setValueAtTime(0.35, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.35);
  } catch (err) { }
}

function truncate(str, max) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max) + '...' : str;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.innerText = text || '';
  return div.innerHTML;
}

function normalizeContactName(name) {
  if (!name) return '';
  const stripped = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return stripped || name.trim().toLowerCase();
}

function isContactNameMatch(nameA, nameB) {
  if (!nameA || !nameB) return false;
  const cleanA = normalizeContactName(nameA);
  const cleanB = normalizeContactName(nameB);
  if (!cleanA || !cleanB) return false;

  if (cleanA === cleanB) return true;

  const digitsA = cleanA.match(/\d{7,16}/);
  const digitsB = cleanB.match(/\d{7,16}/);
  if (digitsA && digitsB && digitsA[0] === digitsB[0]) {
    return true;
  }

  const wordsA = cleanA.split(/\s+/).filter(w => w.length > 1);
  const wordsB = cleanB.split(/\s+/).filter(w => w.length > 1);
  if (wordsA.length === 0 || wordsB.length === 0) return false;

  if (wordsA.length === 1 || wordsB.length === 1) {
    return wordsA.length === 1 && wordsB.length === 1 && wordsA[0] === wordsB[0];
  }

  const setA = new Set(wordsA);
  const setB = new Set(wordsB);
  let commonCount = 0;
  for (const w of setA) {
    if (setB.has(w)) commonCount++;
  }

  if (commonCount >= 2) {
    return true;
  }

  return false;
}

function isDateString(str) {
  if (!str) return false;
  const s = str.trim().toLowerCase();

  const daysRegex = /^(domingo|s[aá]bado|sabado|viernes|jueves|mi[eé]rcoles|miercoles|martes|lunes|sunday|saturday|friday|thursday|wednesday|tuesday|monday|dom|s[aá]b|sab|vie|jue|mi[eé]|mie|mar|lun|ayer|yesterday|hoy|today)[.,\s]*$/i;
  if (daysRegex.test(s)) return true;

  if (/^\d{1,2}:\d{2}(?:\s*(?:am|pm))?[.,\s]*$/i.test(s)) return true;

  if (/^(?:domingo|s[aá]bado|sabado|viernes|jueves|mi[eé]rcoles|miercoles|martes|lunes|sunday|saturday|friday|thursday|wednesday|tuesday|monday|dom|s[aá]b|sab|vie|jue|mi[eé]|mie|mar|lun|ayer|yesterday|hoy|today)[.,\s]+\d{1,2}:\d{2}(?:\s*(?:am|pm))?[.,\s]*$/i.test(s)) return true;

  if (/^(?:\d{1,2}\s+(?:de\s+)?(?:oct|nov|dic|sep|ago|jul|jun|may|abr|mar|feb|ene|octubre|noviembre|diciembre|septiembre|agosto|julio|junio|mayo|abril|marzo|febrero|enero)|(?:oct|nov|dic|sep|ago|jul|jun|may|abr|mar|feb|ene)\s+\d{1,2}|\d{1,2}[\/\-\.]\d{1,2}(?:[\/\-\.]\d{2,4})?)(?:\s+\d{1,2}:\d{2}(?:\s*(?:am|pm))?)?[.,\s]*$/i.test(s)) return true;

  if (/^(?:hace\s*)?\d+\s*(?:d|d[ií]as|dias|h|horas|m|min|minutos|days|hours|mins)(?:\s*ago)?[.,\s]*$/i.test(s)) return true;

  const cleanTokens = s.replace(/^(?:domingo|s[aá]bado|sabado|viernes|jueves|mi[eé]rcoles|miercoles|martes|lunes|sunday|saturday|friday|thursday|wednesday|tuesday|monday|dom|s[aá]b|sab|vie|jue|mi[eé]|mie|mar|lun|ayer|yesterday|hoy|today)\b/i, '')
    .replace(/\b\d{1,2}:\d{2}(?:\s*(?:am|pm))?\b/i, '')
    .replace(/\b(?:am|pm)\b/i, '')
    .replace(/[\d\s.,\/:–\-]/g, '');
  if (cleanTokens.length === 0 && s.length > 0) return true;

  return false;
}

function isTagOrRoleLine(str) {
  if (!str) return false;
  const s = str.trim();
  if (/^(New Lead|Lead|Customer|Assigned|Process|Follow-up|Offer|Booked|Lost|FU|Abierta|Cerrada)$/i.test(s)) return true;
  if (/^(?:[🟢🔵🟣🟠🌸🩵💛⭐👤⏳👑\s]*)(?:Dylan|Danny|Juan|Pz|Diego|Aracely|Yuquita|Yusabeth|Mío|Mine|Mio|Sales Agent|Sin asignar)(?:[🟢🔵🟣🟠🌸🩵💛⭐👤⏳👑\s]*)$/i.test(s)) return true;
  if (/^(instagram|whatsapp|facebook|telegram|web|email)$/i.test(s)) return true;
  return false;
}

function isNameMatch(text, contactName) {
  if (!text || !contactName) return false;
  const lowerT = text.toLowerCase().trim();
  const lowerN = contactName.toLowerCase().trim();
  if (lowerT === lowerN) return true;
  if (lowerT.startsWith(lowerN) && lowerT.length < lowerN.length + 20) return true;

  const normT = normalizeContactName(text);
  const normN = normalizeContactName(contactName);
  if (normN && (normT === normN || normT.startsWith(normN) || normT.includes(normN)) && normT.length < normN.length + 20) return true;

  return false;
}

function parseTimeMinutesAgo(text) {
  if (!text) return null;
  if (/(?:just now|ahora|hace instantes|hace un momento|right now)/i.test(text)) return 0;

  const minMatch = text.match(/(?:hace\s+)?(\d+)\s*(?:m|min|mins|minutos?)(?:\s+ago)?/i);
  if (minMatch) return parseInt(minMatch[1], 10);

  if (/(?:yesterday|ayer|d[ií]as?|days?|semanas?|weeks?|meses?|months?|\b202\d\b)/i.test(text)) return 9999;
  const hrMatch = text.match(/(?:hace\s+)?(\d+)\s*(?:h|hr|hrs|horas?)(?:\s+ago)?/i);
  if (hrMatch) return parseInt(hrMatch[1], 10) * 60;

  const timeMatch = text.match(/\b(\d{1,2}):(\d{2})(?:\s*([AaPp][Mm]))?\b/);
  if (timeMatch) {
    let [_, hh, mm, ampm] = timeMatch;
    let h = parseInt(hh, 10);
    const m = parseInt(mm, 10);
    if (ampm) {
      ampm = ampm.toUpperCase();
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
    }
    const now = new Date();
    let cardDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);
    let diffMs = now.getTime() - cardDate.getTime();

    if (!ampm && h < 12 && diffMs < -120000) {
      const altCardDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h + 12, m, 0);
      const altDiffMs = now.getTime() - altCardDate.getTime();
      if (altDiffMs >= -120000) {
        cardDate = altCardDate;
        diffMs = altDiffMs;
      }
    }

    if (diffMs < -120000) {
      cardDate.setDate(cardDate.getDate() - 1);
      diffMs = now.getTime() - cardDate.getTime();
    }

    if (diffMs < 0 && diffMs >= -120000) return 0;
    return diffMs / 60000;
  }
  return null;
}

function estimateChatAgeDays(timeStr) {
  if (!timeStr) return 0;
  const s = timeStr.toLowerCase().replace(/[.,]/g, '').trim();

  if (/^\d{1,2}:\d{2}/.test(s) || s.includes('am') || s.includes('pm') || s.includes('hoy') || s.includes('today')) {
    return 0;
  }

  if (s.includes('ayer') || s.includes('yesterday')) {
    return 1;
  }

  if (s.includes('dom') || s.includes('sun')) return 1;
  if (s.includes('sáb') || s.includes('sab') || s.includes('sat')) return 2;
  if (s.includes('vie') || s.includes('fri')) return 3;
  if (s.includes('jue') || s.includes('thu')) return 4;
  if (s.includes('mié') || s.includes('mie') || s.includes('wed')) return 5;
  if (s.includes('mar') || s.includes('tue')) return 6;

  const agoMatch = s.match(/(?:hace\s*)?(\d+)\s*(?:d|días|dias|days)/);
  if (agoMatch) {
    return parseInt(agoMatch[1], 10);
  }

  const months = {
    ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, oct: 9, nov: 10, dic: 11,
    jan: 0, apr: 3, aug: 7, dec: 11
  };

  for (const [mName, mIdx] of Object.entries(months)) {
    if (s.includes(mName)) {
      const dayMatch = s.match(/\b(\d{1,2})\b/);
      if (dayMatch) {
        const day = parseInt(dayMatch[1], 10);
        const now = new Date();
        const refDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        let year = now.getFullYear();
        let chatDate = new Date(year, mIdx, day);
        if (chatDate > refDate) {
          chatDate = new Date(year - 1, mIdx, day);
        }
        const diffMs = refDate.getTime() - chatDate.getTime();
        const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
        if (diffDays >= 0) return diffDays;
      }
    }
  }

  return 0;
}

const SLA_STATE_VERSION = 9;

async function loadStoredData() {
  try {
    const data = await chrome.storage.local.get(['watchedLeads', 'phraseTrackedLeads', 'autoAssignQueue', 'dismissedLeads', 'soundEnabled', 'widgetHidden', 'bridgeOnline', 'customTrackingPhrases', 'flashGreetingMessage', 'planPricesConfig', 'flashTriggerKeywords', 'keyboardNavigationEnabled', 'radarOperatorName', 'radarApartadorMode', 'radarHumanAgileSeconds', 'autoPausaTagEnabled', 'slaPreAlertsEnabled', 'slaWaitingChats', 'slaOwnerUid', 'slaStateVersion', 'slaLearnedApiSnippets', 'radarBadgeMetric', 'radarActivityLogsByAccount', 'radarActiveAccountKey', 'radarActivitySyncMetaByAccount', 'radarAssignedSnapshotByAccount', 'radarVpsSyncState']);
    watchedLeads = data.watchedLeads || {};
    phraseTrackedLeads = data.phraseTrackedLeads || {};
    autoAssignQueue = data.autoAssignQueue || {};
    dismissedLeads = data.dismissedLeads || {};
    radarBadgeMetric = data.radarBadgeMetric === 'actions' ? 'actions' : 'leads';
    if (data.radarActivityLogsByAccount && typeof data.radarActivityLogsByAccount === 'object' && !Array.isArray(data.radarActivityLogsByAccount)) {
      const sanitizedLogs = {};
      for (const [k, arr] of Object.entries(data.radarActivityLogsByAccount)) {
        if (Array.isArray(arr)) sanitizedLogs[k] = arr.slice(0, 120);
      }
      radarActivityLogsByAccount = sanitizedLogs;
    } else {
      radarActivityLogsByAccount = {};
    }
    if (data.radarActiveAccountKey && typeof data.radarActiveAccountKey === 'object') {
      radarActiveAccountKey = data.radarActiveAccountKey;
    }
    if (data.radarActivitySyncMetaByAccount && typeof data.radarActivitySyncMetaByAccount === 'object') {
      radarActivitySyncMetaByAccount = { ...data.radarActivitySyncMetaByAccount };
    }
    if (data.radarAssignedSnapshotByAccount && typeof data.radarAssignedSnapshotByAccount === 'object') {
      radarAssignedSnapshotByAccount = { ...data.radarAssignedSnapshotByAccount };
    }
    if (data.radarVpsSyncState && typeof data.radarVpsSyncState === 'object') {
      radarVpsSyncState = { ...radarVpsSyncState, ...data.radarVpsSyncState };
    }
    slaPreAlertsEnabled = data.slaPreAlertsEnabled !== false;
    slaOwnerUid = typeof data.slaOwnerUid === 'string' ? data.slaOwnerUid.trim() : '';
    try {
      localStorage.setItem('__radar_sla_enabled', slaPreAlertsEnabled ? '1' : '0');
      window.dispatchEvent(new CustomEvent('RADAR_SET_SLA_PREALERTS_ENABLED', { detail: { enabled: slaPreAlertsEnabled } }));
    } catch (e) {}
    if (Array.isArray(data.slaLearnedApiSnippets)) {
      slaLearnedApiSnippets = data.slaLearnedApiSnippets
        .filter(item => item && item.kind === 'wait_apology' && typeof item.norm === 'string' && item.norm.length >= 18)
        .slice(0, 60);
      syncLearnedApiSnippetsToBridge();
    }
    if (data.slaStateVersion !== SLA_STATE_VERSION) {
      slaWaitingChats = {};
      await safeStorageSet({ slaWaitingChats, slaLearnedApiSnippets, slaStateVersion: SLA_STATE_VERSION });
    } else {
      slaWaitingChats = (data.slaWaitingChats && typeof data.slaWaitingChats === 'object' && !Array.isArray(data.slaWaitingChats))
        ? { ...data.slaWaitingChats }
        : {};
    }
    try {
      const storageOp = typeof data.radarOperatorName === 'string' ? data.radarOperatorName.trim() : '';
      const lsOp = (localStorage.getItem('__radar_operator_name') || '').trim();
      if (storageOp) {
        radarOperatorName = storageOp;
        if (lsOp !== storageOp) localStorage.setItem('__radar_operator_name', storageOp);
      } else if (lsOp) {
        radarOperatorName = lsOp;
        safeStorageSet({ radarOperatorName: lsOp });
      }
    } catch (e) {}
    try {
      const storageMode = typeof data.radarApartadorMode === 'string' ? data.radarApartadorMode.trim() : '';
      const lsMode = (localStorage.getItem('__radar_apartador_mode') || '').trim();
      const resolvedMode = normalizeRadarApartadorMode(storageMode || lsMode || 'flash');
      radarApartadorMode = resolvedMode;
      flashApartadorState.mode = resolvedMode;
      localStorage.setItem('__radar_apartador_mode', resolvedMode);
      sessionStorage.setItem('__radar_apartador_mode', resolvedMode);
      if (!storageMode && lsMode) safeStorageSet({ radarApartadorMode: resolvedMode });
      window.dispatchEvent(new CustomEvent('RADAR_SET_APARTADOR_MODE', { detail: { mode: resolvedMode } }));
    } catch (e) {}
    try {
      const resolvedAutoPausa = data.autoPausaTagEnabled !== undefined
        ? Boolean(data.autoPausaTagEnabled)
        : (localStorage.getItem('__radar_auto_pausa_tag') === '1');
      setAutoPausaTagEnabledLocal(resolvedAutoPausa, false);
    } catch (e) {}
    try {
      const hasStorageSec = data.radarHumanAgileSeconds !== undefined && data.radarHumanAgileSeconds !== null && String(data.radarHumanAgileSeconds).trim() !== '';
      const lsSec = (localStorage.getItem('__radar_agile_seconds') || '').trim();
      const resolvedSec = normalizeRadarAgileSeconds(hasStorageSec ? data.radarHumanAgileSeconds : (lsSec || 3.0));
      radarHumanAgileSeconds = resolvedSec;
      localStorage.setItem('__radar_agile_seconds', String(resolvedSec));
      sessionStorage.setItem('__radar_agile_seconds', String(resolvedSec));
      if (!hasStorageSec && lsSec) safeStorageSet({ radarHumanAgileSeconds: resolvedSec });
    } catch (e) {}
    if (data.bridgeOnline !== undefined) isBridgeOnline = !!data.bridgeOnline;
    if (data.keyboardNavigationEnabled !== undefined) keyboardNavigationEnabled = !!data.keyboardNavigationEnabled;
    if (data.planPricesConfig) {
      planPricesConfig = { ...planPricesConfig, ...data.planPricesConfig };
    }
    if (Array.isArray(data.flashTriggerKeywords) && data.flashTriggerKeywords.length > 0) {
      flashTriggerKeywords = data.flashTriggerKeywords;
    } else {
      flashTriggerKeywords = [...DEFAULT_FLASH_KEYWORDS];
    }
    try {
      localStorage.setItem('__radar_flash_keywords', JSON.stringify(flashTriggerKeywords));
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_KEYWORDS', { detail: { keywords: flashTriggerKeywords } }));

    if (Array.isArray(data.customTrackingPhrases)) {
      customTrackingPhrases = data.customTrackingPhrases;
      try {
        localStorage.setItem('__radar_tracking_phrases', JSON.stringify(customTrackingPhrases));
      } catch (e) {}
    }
    if (typeof data.flashGreetingMessage === 'string' && data.flashGreetingMessage.trim()) {
      FLASH_GREETING_MESSAGE = data.flashGreetingMessage.trim();
    } else {
      FLASH_GREETING_MESSAGE = DEFAULT_FLASH_GREETING;
    }
    try {
      localStorage.setItem('__radar_flash_greeting', FLASH_GREETING_MESSAGE);
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_GREETING', { detail: { greeting: FLASH_GREETING_MESSAGE } }));

    let cleaned = false;
    for (const id in watchedLeads) {
      const l = watchedLeads[id];
      const clean = normalizeContactName(l.name);
      if (clean.includes('12224464') || clean.includes('vantage')) {
        delete watchedLeads[id];
        cleaned = true;
        continue;
      }
      if (
        l.owner === 'mine' &&
        !l.manuallyWatched &&
        !l.processStage &&
        !l.followUpDate &&
        !(l.sale && l.sale.isSold) &&
        !l.source &&
        typeof matchesTrackingPhrase === 'function' &&
        matchesTrackingPhrase(l.lastMessage)
      ) {
        phraseTrackedLeads[id] = {
          conversationId: id,
          spaceId: l.spaceId || '384258',
          name: l.name,
          trackedByPhrase: true,
          addedAt: l.addedAt || new Date().toISOString(),
          lastMessage: l.lastMessage || '',
          lastMessageTime: l.lastMessageTime || new Date().toISOString(),
          unreadCount: 0
        };
        delete watchedLeads[id];
        cleaned = true;
      }
    }
    for (const qKey in autoAssignQueue) {
      if (qKey.includes('12224464') || qKey.includes('vantage')) {
        delete autoAssignQueue[qKey];
        cleaned = true;
      }
    }
    for (const slaId of Object.keys(slaWaitingChats)) {
      const entry = slaWaitingChats[slaId];
      const windowRefMs = Number(entry?.lastIncomingMs || entry?.waitingSinceMs);
      if (!entry || !Number.isFinite(Number(entry.waitingSinceMs)) || !Number.isFinite(windowRefMs) || (Date.now() - windowRefMs) >= SLA_MAX_HISTORY_LOOKBACK_MS) {
        delete slaWaitingChats[slaId];
        cleaned = true;
      }
    }
    if (cleaned) {
      await safeStorageSet({ watchedLeads, phraseTrackedLeads, autoAssignQueue, dismissedLeads, slaWaitingChats });
    }

    if (typeof updateWidgetUI === 'function') updateWidgetUI();
    if (typeof updateChatListBadges === 'function') updateChatListBadges();
    if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
    if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
  } catch (e) {
    console.error('Error loading stored data:', e);
  }
}

// ==========================================
// SLA PRE-ALERTS: MONITOREO CONTINUO 24/7 & TIERS (VENTANA MÁXIMA 4 DÍAS)
// ==========================================
const SLA_MAX_HISTORY_LOOKBACK_MS = 4 * 24 * 60 * 60 * 1000;

const SLA_PREALERT_TIERS = [
  { tier: 1, minMinutes: 22, label: '22m', targetLabel: '30 min (Aviso Bot)', badge: 'Aviso en ~8m', urgent: false },
  { tier: 2, minMinutes: 50, label: '50m', targetLabel: '1 hora (2do Aviso)', badge: '1h en ~10m', urgent: false },
  { tier: 3, minMinutes: 80, label: '1h 20m', targetLabel: '1h 30m (Alerta Alta)', badge: '1h30 en ~10m', urgent: true },
  { tier: 4, minMinutes: 105, label: '1h 45m', targetLabel: '2 horas (Reasignación)', badge: '¡Pasa en ~15m!', urgent: true }
];

function computeSlaActiveWaitMs(waitSinceMs, nowMs = Date.now()) {
  const start = Number(waitSinceMs);
  const end = Number(nowMs);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.min(SLA_MAX_HISTORY_LOOKBACK_MS, end - start);
}

function formatSlaDurationShort(ms) {
  const totalMin = Math.max(0, Math.floor((Number(ms) || 0) / 60000));
  if (totalMin < 60) return `${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function getSlaPreAlertTierInfo(activeWaitMs) {
  const mins = Math.floor((Number(activeWaitMs) || 0) / 60000);
  let matched = null;
  for (const tierDef of SLA_PREALERT_TIERS) {
    if (mins >= tierDef.minMinutes) {
      matched = tierDef;
    }
  }
  return matched;
}

// Clasificador + auto-aprendizaje de mensajes automáticos enviados por API/Bot (NO cuentan como respuesta humana del asesor activo)
let slaLearnedApiSnippets = [];
let _slaApiSnippetPersistTimer = null;

const SLA_API_WAIT_APOLOGY_PATTERNS = [
  /que locura de dia.*(?:perdona|disculpa|demora|espera|respondo|contesto)/i,
  /que dia tan loco.*(?:perdona|disculpa|demora|espera|respondo|contesto)/i,
  /(?:perdona|disculpa|perdon por)\s+la\s+(?:demora|espera).*(?:ahorita|en breve|en un momento|en unos minutos|enseguida|con calma|ya casi|ahora)\s+te\s+(?:respondo|contesto)/i,
  /(?:perdona|disculpa|perdon por)\s+la\s+(?:demora|espera).*(?:te\s+(?:respondo|contesto)\s+con\s+calma)/i,
  /(?:perdona|disculpa|perdon|disculpame)\s+(?:por\s+)?la\s+(?:demora|espera|tardanza)\b/i,
  /ahorita\s+te\s+respondo\s+con\s+calma/i,
  /en\s+(?:breve|un momento|unos minutos)\s+te\s+(?:respondo|contesto)\s+con\s+calma/i
];

const SLA_API_FOLLOWUP_PATTERNS = [
  /pudiste\s+(?:ver|revisar)\s+lo\s+que\s+te\b/i,
  /si\s+te\s+quedo\s+alguna\s+duda[,.\s]*dime\s+y\s+te\s+la\s+resuelvo/i,
  /\bme\s+quedan\s+\d+\s+plazas\b/i,
  /si\s+no\s+la\s+vas\s+a\s+querer\s+dimelo.*otra\s+persona/i,
  /te\s+escribo\s+de\s+nuevo\s+por\s+si\s+(?:no\s+viste|se\s+te\s+paso)/i
];

function normalizeSlaApiSnippet(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText
    .replace(/^[↙↗↖↘▲▼►◄¡¿"'«»\s]+/, '')
    .replace(/^(?:tú|tu|you)\s*:\s*/i, '')
    .replace(/\.{2,}\s*$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .toLowerCase()
    .replace(/^(?:ey|hey|hola|buenas)[!,\s]+[a-záéíóúñ]{2,20}[,!.\s]+/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyAutomatedApiMessage(rawText) {
  const norm = normalizeSlaApiSnippet(rawText);
  if (!norm || norm.length < 14) return null;

  for (const rgx of SLA_API_FOLLOWUP_PATTERNS) {
    if (rgx.test(norm)) return 'api_followup';
  }
  for (const rgx of SLA_API_WAIT_APOLOGY_PATTERNS) {
    if (rgx.test(norm)) return 'wait_apology';
  }

  for (const item of slaLearnedApiSnippets) {
    if (!item || item.kind !== 'wait_apology' || !item.norm || item.norm.length < 18) continue;
    const target = item.norm;
    if (norm === target || norm.includes(target) || (norm.length >= 22 && target.startsWith(norm))) {
      return 'wait_apology';
    }
  }
  return null;
}

function syncLearnedApiSnippetsToBridge() {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('RADAR_SYNC_SLA_API_SNIPPETS', {
      detail: { snippets: slaLearnedApiSnippets.slice(0, 60) }
    }));
  } catch (e) {}
}

function rememberLearnedSlaApiSnippet(rawText, hintKind = '') {
  const norm = normalizeSlaApiSnippet(rawText);
  if (!norm || norm.length < 18 || norm.length > 260) return false;
  // Nunca aprender mensajes de seguimiento ni respuestas de Sales Agent como disculpa de espera
  for (const rgx of SLA_API_FOLLOWUP_PATTERNS) {
    if (rgx.test(norm)) return false;
  }
  for (const rgx of SLA_API_WAIT_APOLOGY_PATTERNS) {
    if (rgx.test(norm)) return false;
  }

  const trimmedNorm = norm.slice(0, 96).trim();
  if (trimmedNorm.length < 18) return false;

  const isExplicitApology = hintKind === 'wait_apology' ||
    /(?:perdona|disculpa|perdon|disculpame).*(?:demora|espera|tardanza)|(?:demora|espera|tardanza).*(?:respondo|contesto|atiendo)/i.test(trimmedNorm);
  if (!isExplicitApology) return false;

  const existing = slaLearnedApiSnippets.find(x => x && (x.norm === trimmedNorm || x.norm.startsWith(trimmedNorm) || trimmedNorm.startsWith(x.norm)));
  if (existing) {
    if (existing.kind !== 'wait_apology') {
      existing.kind = 'wait_apology';
      syncLearnedApiSnippetsToBridge();
    }
    return false;
  }

  slaLearnedApiSnippets.unshift({
    norm: trimmedNorm,
    kind: 'wait_apology',
    sample: String(rawText || '').trim().slice(0, 120)
  });
  if (slaLearnedApiSnippets.length > 60) {
    slaLearnedApiSnippets = slaLearnedApiSnippets.slice(0, 60);
  }

  syncLearnedApiSnippetsToBridge();
  if (!_slaApiSnippetPersistTimer) {
    _slaApiSnippetPersistTimer = setTimeout(() => {
      _slaApiSnippetPersistTimer = null;
      safeStorageSet({ slaLearnedApiSnippets });
    }, 800);
  }
  return true;
}

// -------------------------------------------------------------------------
// Estado y Persistencia del Historial de Acciones por Cuenta Respond.io
// -------------------------------------------------------------------------

const MAX_ACTIVITY_LOGS_PER_ACCOUNT = 120;
let _actLogPersistTimer = null;

function normActivityPersonName(v) {
  return String(v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildAccountLogStorageKey(id, name) {
  const cleanId = String(id || '').trim();
  if (cleanId && cleanId !== 'null' && cleanId !== 'undefined' && !cleanId.includes('|')) {
    return `uid_${cleanId}`;
  }
  const cleanName = normActivityPersonName(name);
  if (cleanName) {
    return `name_${cleanName.replace(/[^a-z0-9]+/g, '_')}`;
  }
  return '';
}

function resolveCurrentActivityAccount() {
  let id = '';
  let name = '';
  let verified = false;

  try {
    if (typeof apiSessionState === 'object' && apiSessionState) {
      const vId = String(apiSessionState.verifiedUserId || '').trim();
      const vName = String(apiSessionState.verifiedUserName || '').trim();
      if (vId || vName) {
        id = vId || String(apiSessionState.userId || '').trim();
        name = vName || String(apiSessionState.userName || '').trim();
        verified = true;
      }
    }
  } catch (e) {}

  if (!id && !name) {
    try {
      const rawSess = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('__radar_api_session') : null;
      if (rawSess) {
        const parsed = JSON.parse(rawSess);
        const vId = String(parsed?.verifiedUserId || '').trim();
        const vName = String(parsed?.verifiedUserName || '').trim();
        if (vId || vName) {
          id = vId || String(parsed.userId || '').trim();
          name = vName || String(parsed.userName || '').trim();
          verified = true;
        }
      }
    } catch (e) {}
  }

  if (!id || !name) {
    try {
      const rawTraits = typeof localStorage !== 'undefined' ? localStorage.getItem('ajs_user_traits') : null;
      if (rawTraits) {
        const traits = JSON.parse(rawTraits);
        const tId = String(traits?.userId || traits?.id || '').trim();
        const tName = String(traits?.displayName || traits?.name || traits?.fullName || [traits?.firstName, traits?.lastName].filter(Boolean).join(' ')).trim();
        if (!id && tId) { id = tId; verified = true; }
        if (!name && tName) { name = tName; verified = true; }
      }
      if (!id) {
        const rawUid = typeof localStorage !== 'undefined' ? localStorage.getItem('ajs_user_id') : null;
        const cleanUid = String(rawUid || '').replace(/^"|"$/g, '').trim();
        if (cleanUid) { id = cleanUid; verified = true; }
      }
    } catch (e) {}
  }

  if (!id && !name && radarActiveAccountKey && typeof radarActiveAccountKey === 'object') {
    id = String(radarActiveAccountKey.id || '').trim();
    name = String(radarActiveAccountKey.name || '').trim();
  }

  const key = buildAccountLogStorageKey(id, name);
  return { key, id, name, verified };
}

function setActiveActivityAccount(id, name, verified = false) {
  const cleanId = String(id || '').trim();
  const cleanName = String(name || '').trim();
  const key = buildAccountLogStorageKey(cleanId, cleanName);
  if (!key) return null;

  const curKey = radarActiveAccountKey?.key || '';
  const curName = radarActiveAccountKey?.name || '';
  const curVerified = Boolean(radarActiveAccountKey?.verified);
  if (!verified && curVerified && curKey && curKey !== key) {
    return radarActiveAccountKey;
  }

  if (curKey !== key || (cleanName && cleanName !== curName) || (verified && !curVerified)) {
    radarActiveAccountKey = {
      key,
      id: cleanId || radarActiveAccountKey?.id || '',
      name: cleanName || radarActiveAccountKey?.name || '',
      verified: Boolean(verified || curVerified),
      updatedAt: Date.now()
    };
    safeStorageSet({ radarActiveAccountKey });
    if (typeof updateActivityLogPillUI === 'function') {
      updateActivityLogPillUI();
    }
  }
  return radarActiveAccountKey;
}

function getActiveAccountLogs() {
  const acct = resolveCurrentActivityAccount();
  if (!acct.key) return [];
  const list = radarActivityLogsByAccount?.[acct.key];
  return Array.isArray(list) ? list : [];
}

function getActiveAccountUnreadActionsCount() {
  const list = getActiveAccountLogs();
  let count = 0;
  for (const item of list) {
    if (item && item.unread !== false) count++;
  }
  return count;
}

function scheduleActivityLogsPersist() {
  if (_actLogPersistTimer) return;
  _actLogPersistTimer = setTimeout(() => {
    _actLogPersistTimer = null;
    safeStorageSet({ radarActivityLogsByAccount });
  }, 300);
}

function appendAccountActivityLog(acctId, acctName, entry) {
  if (!entry || !entry.contactId) return false;
  const acct = setActiveActivityAccount(acctId, acctName, true) || resolveCurrentActivityAccount();
  const key = acct?.key || buildAccountLogStorageKey(acctId, acctName);
  if (!key) return false;

  if (!radarActivityLogsByAccount || typeof radarActivityLogsByAccount !== 'object') {
    radarActivityLogsByAccount = {};
  }
  const existing = Array.isArray(radarActivityLogsByAccount[key]) ? [...radarActivityLogsByAccount[key]] : [];
  const cleanEntry = {
    unread: true,
    ...entry,
    ts: Number(entry.ts) || Date.now()
  };

  existing.unshift(cleanEntry);
  if (existing.length > MAX_ACTIVITY_LOGS_PER_ACCOUNT) {
    existing.length = MAX_ACTIVITY_LOGS_PER_ACCOUNT;
  }
  radarActivityLogsByAccount[key] = existing;
  scheduleActivityLogsPersist();

  if (typeof updateActivityLogPillUI === 'function') {
    updateActivityLogPillUI();
  }
  return true;
}

function markAllAccountActivitiesRead() {
  const acct = resolveCurrentActivityAccount();
  if (!acct.key || !Array.isArray(radarActivityLogsByAccount?.[acct.key])) return;
  let changed = false;
  const updated = radarActivityLogsByAccount[acct.key].map(item => {
    if (item && item.unread !== false) {
      changed = true;
      return { ...item, unread: false };
    }
    return item;
  });
  if (changed) {
    radarActivityLogsByAccount[acct.key] = updated;
    safeStorageSet({ radarActivityLogsByAccount });
    if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
  }
}

function markAccountActivityRead(entryId) {
  const acct = resolveCurrentActivityAccount();
  if (!acct.key || !Array.isArray(radarActivityLogsByAccount?.[acct.key])) return;
  let changed = false;
  radarActivityLogsByAccount[acct.key] = radarActivityLogsByAccount[acct.key].map(item => {
    if (item && item.id === entryId && item.unread !== false) {
      changed = true;
      return { ...item, unread: false };
    }
    return item;
  });
  if (changed) {
    safeStorageSet({ radarActivityLogsByAccount });
    if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
  }
}

function removeAccountActivityEntry(entryId) {
  const acct = resolveCurrentActivityAccount();
  if (!acct.key || !Array.isArray(radarActivityLogsByAccount?.[acct.key])) return;
  const target = radarActivityLogsByAccount[acct.key].find(item => item && item.id === entryId);
  const before = radarActivityLogsByAccount[acct.key].length;
  radarActivityLogsByAccount[acct.key] = radarActivityLogsByAccount[acct.key].filter(item => item && item.id !== entryId);
  if (radarActivityLogsByAccount[acct.key].length !== before) {
    const meta = { ...(radarActivitySyncMetaByAccount[acct.key] || {}) };
    const dismissed = new Set(Array.isArray(meta.dismissedIds) ? meta.dismissedIds : []);
    if (target?.actId) dismissed.add(String(target.actId));
    if (target?.id) dismissed.add(String(target.id));
    meta.dismissedIds = [...dismissed].slice(-120);
    radarActivitySyncMetaByAccount[acct.key] = meta;
    safeStorageSet({ radarActivityLogsByAccount, radarActivitySyncMetaByAccount });
    if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
  }
}

function clearAccountActivities(filterKind = 'all') {
  const acct = resolveCurrentActivityAccount();
  if (!acct.key || !Array.isArray(radarActivityLogsByAccount?.[acct.key])) return;
  const curList = radarActivityLogsByAccount[acct.key];
  const meta = { ...(radarActivitySyncMetaByAccount[acct.key] || {}) };
  if (filterKind === 'taken' || filterKind === 'mine') {
    const removed = curList.filter(item => item?.category === filterKind);
    const dismissed = new Set(Array.isArray(meta.dismissedIds) ? meta.dismissedIds : []);
    for (const r of removed) {
      if (r?.actId) dismissed.add(String(r.actId));
      if (r?.id) dismissed.add(String(r.id));
    }
    meta.dismissedIds = [...dismissed].slice(-120);
    radarActivityLogsByAccount[acct.key] = curList.filter(item => item?.category !== filterKind);
  } else {
    meta.clearedBeforeTs = Date.now();
    radarActivityLogsByAccount[acct.key] = [];
  }
  radarActivitySyncMetaByAccount[acct.key] = meta;
  safeStorageSet({ radarActivityLogsByAccount, radarActivitySyncMetaByAccount });
  if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
}

let _lastContentVpsSyncTriggerAt = 0;
function triggerVpsActivitySync(force = false) {
  const now = Date.now();
  if (!force && now - _lastContentVpsSyncTriggerAt < 35000) return Promise.resolve(radarVpsSyncState);
  _lastContentVpsSyncTriggerAt = now;
  const acct = resolveCurrentActivityAccount();
  if (!acct.key) return Promise.resolve(radarVpsSyncState);
  return new Promise((resolve) => {
    if (typeof safeSendMessage !== 'function') {
      resolve(radarVpsSyncState);
      return;
    }
    safeSendMessage({ type: 'RADAR_SYNC_VPS_HISTORY', payload: { accountKey: acct.key, force } }, (res) => {
      if (res && typeof res === 'object') {
        radarVpsSyncState = { ...radarVpsSyncState, ...res };
        if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
      }
      resolve(radarVpsSyncState);
    });
  });
}
