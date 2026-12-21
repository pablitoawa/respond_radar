// RespondRadar - Main World Bridge & API Interceptor (Runs in page 'top' context)
// Permite ejecución en 0 ms vía API interna de Respond.io y comandos en la consola

(function () {
  if (window.__respondRadarBridgeLoaded) return;
  window.__respondRadarBridgeLoaded = true;

  // -------------------------------------------------------------------------
  // Almacén de Sesión y Credenciales de la API de Respond.io
  // -------------------------------------------------------------------------
  const apiSession = {
    token: null,
    spaceId: '384258',
    userId: '76248775',
    userName: 'Daniela Tacuri',
    verifiedUserId: null,
    verifiedUserName: '',
    orgId: '378238',
    timezone: 'America/Bogota',
    teamId: 52147,
    authHeaders: {},
    endpoints: {
      assign: null,
      takeover: null,
      sendMessage: null
    },
    samplePayloads: {},
    lastCapturedAt: null
  };

  // Intentar cargar credenciales cacheadas de la sesión (verificando coherencia)
  try {
    const cached = sessionStorage.getItem('__radar_api_session');
    if (cached) {
      const parsed = JSON.parse(cached);
      // Solo sobreescribir si coincide con el usuario activo o si el storage no lo contradice
      Object.assign(apiSession, parsed);
    }
  } catch (e) { }

  try {
    const savedTagEp = localStorage.getItem('__radar_tag_endpoint_v1');
    if (savedTagEp) {
      const parsedTagEp = JSON.parse(savedTagEp);
      if (parsedTagEp?.url) {
        apiSession.endpoints = apiSession.endpoints || {};
        apiSession.samplePayloads = apiSession.samplePayloads || {};
        apiSession.endpoints.addTag = {
          url: parsedTagEp.url,
          method: parsedTagEp.method || 'POST',
          verified: Boolean(parsedTagEp.verified)
        };
        if (parsedTagEp.samplePayload !== undefined) {
          apiSession.samplePayloads.addTag = parsedTagEp.samplePayload;
        }
      }
    }
  } catch (e) { }

  function persistLearnedTagEndpoint(epObj, samplePayload) {
    if (!epObj || !epObj.url) return;
    apiSession.endpoints = apiSession.endpoints || {};
    apiSession.samplePayloads = apiSession.samplePayloads || {};
    apiSession.endpoints.addTag = {
      url: epObj.url,
      method: epObj.method || 'POST',
      verified: Boolean(epObj.verified)
    };
    if (samplePayload !== undefined) {
      apiSession.samplePayloads.addTag = samplePayload;
    }
    try {
      localStorage.setItem('__radar_tag_endpoint_v1', JSON.stringify({
        url: epObj.url,
        method: epObj.method || 'POST',
        verified: Boolean(epObj.verified),
        samplePayload: samplePayload !== undefined ? samplePayload : apiSession.samplePayloads.addTag,
        savedAt: Date.now()
      }));
    } catch (e) {}
    persistSession();
  }

  function persistSession() {
    apiSession.lastCapturedAt = Date.now();
    try {
      sessionStorage.setItem('__radar_api_session', JSON.stringify(apiSession));
    } catch (e) { }
    window.dispatchEvent(new CustomEvent('RADAR_API_SESSION_UPDATED', { detail: { ...apiSession } }));
  }

  // -------------------------------------------------------------------------
  // Lista Unificada de Protección de Compañeros de Equipo (Ámbito Global IIFE)
  // -------------------------------------------------------------------------
  const PROTECTED_TEAMMATES_NAMES = [
    'diego tacuri', 'dutandiego', 'diego tacu', '1073785',
    'gabriela moya', 'daniela moya',
    'claudia montano', 'claudia montaño',
    'sole reynoso', 'soledad reynoso',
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

  // Regex con palabra completa obligatoria (\b) para nombres cortos para NUNCA coincidir con handles de leads (ej: nico_2808)
  const PROTECTED_TEAMMATES_REGEX = [
    /\bdiego\b/i,
    /\bnico\b/i,
    /\bdanny\b/i,
    /\bdylan\b/i,
    /\bjeremy\b/i,
    /\bpz\b/i,
    /\bmoya\b/i
  ];

  function isSelfIdentityBridge(text) {
    if (!text) return false;
    const s = String(text).toLowerCase().trim();
    const selfName = (apiSession.userName || '').toLowerCase().trim();
    const selfFirst = selfName.split(/\s+/)[0] || '';
    if (selfName && !selfName.includes('diego')) {
      if (s.includes(selfName)) return true;
      if (
        selfFirst.length >= 4 &&
        !selfFirst.startsWith('diego') &&
        !selfFirst.startsWith('admin') &&
        s.includes(selfFirst) &&
        !(selfFirst === 'daniela' && s.includes('moya'))
      ) {
        return true;
      }
    }
    if (!selfName || selfName.includes('daniela')) {
      return s.includes('daniela tacuri') || (s.includes('daniela') && !s.includes('moya'));
    }
    return false;
  }

  function isTeammateCheck(text) {
    if (!text) return false;
    const s = String(text).toLowerCase().trim();
    if (isSelfIdentityBridge(s)) return false;
    if (s.includes('daniela tacuri') || (s.includes('daniela') && !s.includes('moya'))) return true;
    if (PROTECTED_TEAMMATES_NAMES.some(tm => s.includes(tm))) return true;
    return PROTECTED_TEAMMATES_REGEX.some(re => re.test(s));
  }
  function parseTimestampMs(val) {
    if (!val) return null;
    if (typeof val === 'number') {
      return val < 10000000000 ? val * 1000 : val;
    }
    if (typeof val === 'string') {
      if (/^\d+$/.test(val)) {
        const num = Number(val);
        return num < 10000000000 ? num * 1000 : num;
      }
      const parsed = new Date(val).getTime();
      return isNaN(parsed) ? null : parsed;
    }
    return null;
  }

  function scanLocalStorage() {
    try {
      const pathMatch = window.location.pathname.match(/\/space\/([^/]+)/);
      if (pathMatch) apiSession.spaceId = pathMatch[1];

      // 1. Obtener traits oficiales de Respond.io (ajs_user_traits)
      const ajsTraits = localStorage.getItem('ajs_user_traits');
      if (ajsTraits) {
        try {
          const traits = JSON.parse(ajsTraits);
          const traitUid = traits.userId || traits.id;
          const traitName = traits.displayName || traits.name || traits.fullName || [traits.firstName, traits.lastName].filter(Boolean).join(' ').trim();
          if (traitUid) {
            apiSession.userId = String(traitUid);
            apiSession.verifiedUserId = String(traitUid);
          }
          if (traitName) {
            apiSession.userName = traitName;
            apiSession.verifiedUserName = traitName;
          }
          if (traits.currentSpaceId) apiSession.spaceId = String(traits.currentSpaceId);
          console.log(`👤 [RespondRadar API] Asesor identificado vía ajs_user_traits: "${apiSession.userName}" (ID: ${apiSession.userId})`);
        } catch (e) { }
      }

      // 2. Fallback ajs_user_id
      const ajsUserId = localStorage.getItem('ajs_user_id');
      if (ajsUserId) {
        try {
          const parsedUid = String(JSON.parse(ajsUserId));
          if (parsedUid && !apiSession.verifiedUserId) {
            apiSession.userId = parsedUid;
            apiSession.verifiedUserId = parsedUid;
          }
        } catch (e) {
          const rawUid = String(ajsUserId).replace(/^"|"$/g, '');
          if (rawUid && !apiSession.verifiedUserId) {
            apiSession.userId = rawUid;
            apiSession.verifiedUserId = rawUid;
          }
        }
      }

      // 3. Obtener token directo de ID_TOKEN y decodificar identidad activa del JWT si existe
      const idToken = localStorage.getItem('ID_TOKEN');
      if (idToken) {
        apiSession.token = `Bearer ${idToken}`;
        apiSession.authHeaders['authorization'] = apiSession.token;
        try {
          const jwtParts = idToken.split('.');
          if (jwtParts.length === 3) {
            const b64 = jwtParts[1].replace(/-/g, '+').replace(/_/g, '/');
            const payload = JSON.parse(atob(b64));
            const jwtUid = payload?.userId || payload?.user_id || payload?.sub;
            const jwtName = payload?.name || [payload?.given_name, payload?.family_name].filter(Boolean).join(' ').trim();
            if (jwtUid && !apiSession.verifiedUserId && !String(jwtUid).includes('|')) {
              apiSession.userId = String(jwtUid);
              apiSession.verifiedUserId = String(jwtUid);
            }
            if (jwtName && !apiSession.verifiedUserName) {
              apiSession.userName = jwtName;
              apiSession.verifiedUserName = jwtName;
            }
          }
        } catch (e) {}
      }

      const storageList = [localStorage, sessionStorage];
      for (const st of storageList) {
        if (!st) continue;
        for (let i = 0; i < st.length; i++) {
          const key = st.key(i);
          if (!key) continue;
          const val = st.getItem(key);
          if (!val || typeof val !== 'string') continue;

          // 1. Búsqueda profunda de token JWT Bearer por regex si aún no se tiene
          if (!apiSession.token) {
            const jwtMatch = val.match(/eyJh[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+/);
            if (jwtMatch) {
              apiSession.token = `Bearer ${jwtMatch[0]}`;
              apiSession.authHeaders['authorization'] = apiSession.token;
              console.log(`🔑 [RespondRadar API] Token JWT Bearer detectado en ${st === localStorage ? 'localStorage' : 'sessionStorage'} (${key})`);
            } else if (val.startsWith('Bearer ') && val.length > 30) {
              apiSession.token = val;
              apiSession.authHeaders['authorization'] = val;
              console.log('🔑 [RespondRadar API] Token Bearer detectado:', key);
            }
          }

          // 2. Búsqueda de datos de usuario de Daniela o Diego Tacuri si faltara ID
          if (!apiSession.userId && (val.includes('Daniela Tacuri') || val.includes('Diego Tacuri'))) {
            try {
              const parsed = JSON.parse(val);
              findAdvisorUserId(parsed);
            } catch (e) { }
          }
        }
      }
      persistSession();
    } catch (e) { }
  }

  function findAdvisorUserId(obj) {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      obj.forEach(findAdvisorUserId);
      return;
    }
    const name = obj.name || obj.displayName || obj.fullName || obj.firstName;
    if (typeof name === 'string' && (name.toLowerCase().includes('daniela') || name.toLowerCase().includes('diego'))) {
      const id = obj.id || obj._id || obj.userId || obj.user_id;
      if (id) {
        apiSession.userId = String(id);
        apiSession.userName = name;
        console.log(`👤 [RespondRadar API] ID de usuario detectado: ${apiSession.userName} (${apiSession.userId})`);
      }
    }
    for (const k in obj) {
      if (typeof obj[k] === 'object') findAdvisorUserId(obj[k]);
    }
  }

  scanLocalStorage();

  // -------------------------------------------------------------------------
  // Sniffer Transparente de Peticiones Network (fetch & XMLHttpRequest)
  // -------------------------------------------------------------------------

  function extractHeaders(rawHeaders) {
    const res = {};
    if (!rawHeaders) return res;
    if (typeof rawHeaders.forEach === 'function') {
      rawHeaders.forEach((val, key) => { res[key.toLowerCase()] = val; });
    } else if (typeof rawHeaders === 'object') {
      for (const k in rawHeaders) {
        res[k.toLowerCase()] = rawHeaders[k];
      }
    }
    return res;
  }

  function analyzeNetworkRequest(url, method, headers, body) {
    if (!url || typeof url !== 'string') return;
    const lowerUrl = url.toLowerCase();

    // 1. Capturar Authorization header si está presente
    if (headers && headers['authorization']) {
      const auth = headers['authorization'];
      if (auth.startsWith('Bearer ') && auth !== apiSession.token) {
        apiSession.token = auth;
        apiSession.authHeaders = { ...headers };
        console.log('🔑 [RespondRadar API] Nuevo Bearer token capturado de petición HTTP.');
        persistSession();
      }
    }

    // 2. Extraer Space ID de la URL si aparece + headers orgid / timezone / botid dinámicos
    const spaceMatch = url.match(/\/space\/([^\/?#]+)/i);
    if (spaceMatch && spaceMatch[1]) {
      apiSession.spaceId = spaceMatch[1];
    }
    if (headers) {
      if (headers['orgid'] && String(headers['orgid']) !== String(apiSession.orgId)) {
        apiSession.orgId = String(headers['orgid']);
      }
      if (headers['timezone'] && String(headers['timezone']) !== String(apiSession.timezone)) {
        apiSession.timezone = String(headers['timezone']);
      }
      if (headers['botid'] && String(headers['botid']) !== String(apiSession.spaceId)) {
        apiSession.spaceId = String(headers['botid']);
      }
    }

    // 3. Detectar ruta de Asignación de Cesionario (Assign)
    if (lowerUrl.includes('/assign') || lowerUrl.includes('/assignee') || lowerUrl.includes('assignconversation') || (body && typeof body === 'string' && (body.includes('assigneeId') || body.includes('AssignConversation') || body.includes('assignConversation')))) {
      apiSession.endpoints.assign = {
        url,
        method: method || 'POST',
        headers: { ...headers }
      };
      if (body) {
        try {
          const parsed = JSON.parse(body);
          apiSession.samplePayloads.assign = parsed;
          if (parsed.assigneeId || parsed.userId) {
            apiSession.userId = String(parsed.assigneeId || parsed.userId);
          } else if (parsed.variables?.assigneeId || parsed.variables?.userId) {
            apiSession.userId = String(parsed.variables.assigneeId || parsed.variables.userId);
          }
        } catch (e) { }
      }
      console.log('🎯 [RespondRadar API] Endpoint de Asignación capturado:', url);
      persistSession();
    }

    // 4. Detectar ruta de Asumir / Takeover del Bot (NUNCA capturar /bot-status como takeover automático)
    if (!lowerUrl.includes('bot-status') && (lowerUrl.includes('/takeover') || lowerUrl.includes('/take-over') || lowerUrl.includes('/pause') || (body && typeof body === 'string' && (body.includes('takeover') || body.includes('take_over') || body.includes('pauseBot') || body.includes('PauseBot'))))) {
      apiSession.endpoints.takeover = {
        url,
        method: method || 'POST',
        headers: { ...headers }
      };
      console.log('🛑 [RespondRadar API] Endpoint de Asumir/Takeover capturado:', url);
      persistSession();
    }

    // 5. Detectar ruta de Envío de Mensaje
    if (lowerUrl.includes('/message') || lowerUrl.includes('/send') || lowerUrl.includes('sendmessage') || (body && typeof body === 'string' && (body.includes('SendMessage') || body.includes('sendMessage') || (body.includes('message') && body.includes('text'))))) {
      apiSession.endpoints.sendMessage = {
        url,
        method: method || 'POST',
        headers: { ...headers }
      };
      if (body) {
        try {
          const parsedSend = JSON.parse(body);
          apiSession.samplePayloads.sendMessage = parsedSend;
          if (parsedSend?.payload?.sender?.teamId) {
            apiSession.teamId = Number(parsedSend.payload.sender.teamId) || apiSession.teamId;
          }
          if (parsedSend?.payload?.sender?.userId && apiSession.userId === '76248775') {
            apiSession.userId = String(parsedSend.payload.sender.userId);
          }
        } catch (e) { }
      }
      console.log('💬 [RespondRadar API] Endpoint de Envío de Mensaje capturado:', url);
      persistSession();
    }

    // 6. Detectar ruta de Etiquetas de Contacto (para etiqueta automática PAUSA en backend)
    const upperTagMethod = String(method || 'GET').toUpperCase();
    const isTagPath = /(?:^|[\/_-])tags?(?:[\/_?-]|$)/i.test(lowerUrl);
    const isTagBody = typeof body === 'string' && /"tags?"|"tagnames?"|"tagids?"|"tag_ids?"|"pausa"/i.test(body);
    const isRespondTagUrl = isTagPath || (/\/contacts?/i.test(lowerUrl) && isTagBody);
    if (
      (upperTagMethod === 'POST' || upperTagMethod === 'PUT' || upperTagMethod === 'PATCH') &&
      isRespondTagUrl &&
      !lowerUrl.includes('bot-status') &&
      !lowerUrl.includes('lifecycle') &&
      !lowerUrl.includes('/remove') &&
      !lowerUrl.includes('/delete') &&
      !lowerUrl.includes('/untag') &&
      !lowerUrl.includes('127.0.0.1:4848') &&
      !lowerUrl.includes('localhost:4848') &&
      !lowerUrl.includes('firebaseio.com')
    ) {
      let parsedSample;
      if (body && typeof body === 'string') {
        try {
          parsedSample = JSON.parse(body);
        } catch (e) {}
      }
      persistLearnedTagEndpoint({ url, method: upperTagMethod, verified: true }, parsedSample);
      console.log('🏷️ [RespondRadar API] Endpoint exacto de Etiquetas capturado de Respond.io:', upperTagMethod, url, parsedSample || '');
    }
  }

  // Filtro de Telemetría y Analytics de Terceros de Respond.io (Se silencian en 0ms mientras el Modo Turbo está activo)
  const TELEMETRY_URL_REGEX = /(?:api\.segment\.io|cdn\.segment\.com|sentry\.io|ingest\.sentry\.io|browser-intake-datadoghq|datadoghq\.com|amplitude\.com|pendo\.io|hotjar\.com|clarity\.ms|mixpanel\.com|fullstory\.com|logrocket\.io|intercom\.io|google-analytics\.com|googletagmanager\.com|analytics\.google\.com)/i;
  function isThirdPartyTelemetryUrl(url) {
    return typeof url === 'string' && url.length > 12 && TELEMETRY_URL_REGEX.test(url);
  }

  // Interceptar window.fetch
  const originalFetch = window.fetch;
  window.fetch = async function (resource, init) {
    const url = typeof resource === 'string' ? resource : (resource?.url || '');

    // 🔇 MEJORA #5: Silenciar telemetría pesada solo en Modo Flash (en Modo Humano el navegador luce 100% normal)
    if (isTurboApiAllowedForMode() && isThirdPartyTelemetryUrl(url)) {
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    }

    try {
      // Mientras el Modo Turbo está activo y ya tenemos token, solo inspeccionar si es una ruta relevante de Respond.io
      const rawBody = init?.body || (typeof resource === 'object' ? resource?.body : null);
      const rawBodyStr = typeof rawBody === 'string' ? rawBody : null;
      const lowerFetchUrl = String(url || '').toLowerCase();
      if (!isFlashApartadorActive || !apiSession.token || lowerFetchUrl.includes('/assign') || lowerFetchUrl.includes('/message') || lowerFetchUrl.includes('/takeover') || /(?:^|[\/_-])tags?(?:[\/_?-]|$)/i.test(lowerFetchUrl) || (rawBodyStr && /"tags?"|"tagnames?"|"tagids?"|"tag_ids?"|"pausa"/i.test(rawBodyStr))) {
        const method = (init?.method || (typeof resource === 'object' ? resource?.method : 'GET')) || 'GET';
        const headers = extractHeaders(init?.headers || (typeof resource === 'object' ? resource?.headers : null));
        analyzeNetworkRequest(url, method, headers, rawBodyStr);
      }
    } catch (e) { }

    const response = await originalFetch.apply(this, arguments);

    // Analizar respuestas JSON relevantes en busca de datos de usuario y catálogo de etiquetas (sin bloquear el flujo)
    try {
      const lowerResUrl = String(url || '').toLowerCase();
      const reqMethod = (init?.method || (typeof resource === 'object' ? resource?.method : 'GET')) || 'GET';
      if (response && response.ok && /(?:^|[\/_-])tags?(?:[\/_?-]|$)/i.test(lowerResUrl) && String(reqMethod).toUpperCase() === 'GET') {
        response.clone().json().then(data => {
          recordWorkspaceTagsFromPayload(data);
        }).catch(() => {});
      }
      if (!isFlashApartadorActive && response && response.ok && /inbox|contact|conversation/i.test(lowerResUrl)) {
        const snapBodyStr = typeof init?.body === 'string' ? init.body : null;
        response.clone().json().then(data => {
          captureMineSnapshotFromInboxResponse(url, snapBodyStr, data);
        }).catch(() => {});
      }
      if (!isFlashApartadorActive && (url.includes('/user') || url.includes('/me') || url.includes('/profile') || url.includes('/member'))) {
        response.clone().json().then(data => {
          findAdvisorUserId(data);
          if (apiSession.userId) persistSession();
        }).catch(() => { });
      }
    } catch (e) { }

    return response;
  };

  // Interceptar XMLHttpRequest
  const originalXHROpen = XMLHttpRequest.prototype.open;
  const originalXHRSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  const originalXHRSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    this.__radarMethod = method;
    this.__radarUrl = url;
    this.__radarHeaders = {};
    return originalXHROpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.setRequestHeader = function (header, value) {
    if (this.__radarHeaders) {
      this.__radarHeaders[header.toLowerCase()] = value;
    }
    return originalXHRSetHeader.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function (body) {
    // 🔇 MEJORA #5: Bloquear envíos XHR de telemetría de terceros solo en Modo Flash
    if (isTurboApiAllowedForMode() && isThirdPartyTelemetryUrl(this.__radarUrl)) {
      return;
    }
    try {
      const xhrLower = String(this.__radarUrl || '').toLowerCase();
      const xhrBodyStr = typeof body === 'string' ? body : null;
      if (!isFlashApartadorActive || !apiSession.token || /(?:^|[\/_-])tags?(?:[\/_?-]|$)/i.test(xhrLower) || (xhrBodyStr && /"tags?"|"tagnames?"|"tagids?"|"tag_ids?"|"pausa"/i.test(xhrBodyStr))) {
        analyzeNetworkRequest(this.__radarUrl, this.__radarMethod, this.__radarHeaders, xhrBodyStr);
      }
    } catch (e) { }
    if (!isFlashApartadorActive && this.__radarUrl && /inbox|contact|conversation/i.test(String(this.__radarUrl))) {
      const snapXhrUrl = this.__radarUrl;
      const snapXhrBody = typeof body === 'string' ? body : null;
      this.addEventListener('load', function () {
        if (this.status < 200 || this.status >= 300) return;
        try {
          let parsedRes = null;
          if (this.responseType === 'json' && this.response) parsedRes = this.response;
          else if ((this.responseType === '' || this.responseType === 'text') && this.responseText) parsedRes = JSON.parse(this.responseText);
          if (parsedRes) captureMineSnapshotFromInboxResponse(snapXhrUrl, snapXhrBody, parsedRes);
        } catch (e) {}
      });
    }
    return originalXHRSend.apply(this, arguments);
  };

  // -------------------------------------------------------------------------
  // Intercepción WebSocket en Tiempo Real (wss://service.respond.io/socket/v2/ws)
  // Sincronización Atómica Multi-Pestaña (CERO Mensajes Dobles)
  // -------------------------------------------------------------------------
  const processedTakeoverIds = new Set();
  const recentReassigns = new Map();
  const crossTabLockChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('radar_king_cross_tab_lock') : null;

  function tryAcquireCrossTabKingLock(cIdStr) {
    if (!cIdStr) return false;
    const now = Date.now();
    const lockKey = `__radar_king_lock_${cIdStr}`;
    try {
      const existing = localStorage.getItem(lockKey);
      if (existing) {
        const timestamp = parseInt(existing, 10);
        if (now - timestamp < 45000) {
          return false; // Ya fue tomado por otra pestaña abierta
        }
      }
      localStorage.setItem(lockKey, String(now));
    } catch (e) { }

    try {
      if (crossTabLockChannel) {
        crossTabLockChannel.postMessage({ type: 'KING_LOCKED', conversationId: cIdStr, timestamp: now });
      }
    } catch (e) { }

    return true;
  }

  function releaseCrossTabKingLock(cIdStr) {
    if (!cIdStr) return;
    try { localStorage.removeItem(`__radar_king_lock_${cIdStr}`); } catch (e) { }
    try {
      if (crossTabLockChannel) {
        crossTabLockChannel.postMessage({ type: 'KING_UNLOCKED', conversationId: cIdStr });
      }
    } catch (e) { }
  }

  if (crossTabLockChannel) {
    crossTabLockChannel.onmessage = (event) => {
      const data = event.data;
      if (data && data.type === 'KING_LOCKED' && data.conversationId) {
        const cId = String(data.conversationId);
        processedTakeoverIds.add(cId);
        window.dispatchEvent(new CustomEvent('RADAR_TURBO_LOCK_CONTACT', {
          detail: { conversationId: cId, externalTab: true }
        }));
      } else if (data && data.type === 'KING_UNLOCKED' && data.conversationId) {
        const cId = String(data.conversationId);
        processedTakeoverIds.delete(cId);
      }
    };
  }

  window.addEventListener('storage', (e) => {
    if (e.key && e.key.startsWith('__radar_king_lock_')) {
      const cId = e.key.replace('__radar_king_lock_', '');
      if (e.newValue) {
        processedTakeoverIds.add(cId);
        window.dispatchEvent(new CustomEvent('RADAR_TURBO_LOCK_CONTACT', {
          detail: { conversationId: cId, externalTab: true }
        }));
      } else {
        processedTakeoverIds.delete(cId);
      }
    }
  });

  const normalizeBridgeApartadorMode = (rawMode) => {
    const s = String(rawMode || '').toLowerCase().trim();
    if (s === 'human_agile' || s === 'agile' || s === 'human_natural' || s === 'natural' || s === 'human') return 'human_agile';
    return 'flash';
  };
  let isFlashApartadorActive = false;
  let activeApartadorMode = 'flash';
  try {
    sessionStorage.setItem('__radar_flash_active', 'false');
    activeApartadorMode = normalizeBridgeApartadorMode(
      sessionStorage.getItem('__radar_apartador_mode') || localStorage.getItem('__radar_apartador_mode') || 'flash'
    );
  } catch (e) { }

  function isTurboApiAllowedForMode() {
    return isFlashApartadorActive && activeApartadorMode === 'flash';
  }

  window.addEventListener('RADAR_SET_FLASH_ACTIVE', (e) => {
    isFlashApartadorActive = !!(e.detail?.active);
    if (e.detail?.mode) activeApartadorMode = normalizeBridgeApartadorMode(e.detail.mode);
    console.log(`⚡ [RespondRadar Bridge] Auto-Apartador actualizado: ${isFlashApartadorActive ? 'ACTIVO' : 'INACTIVO'} (Modo: ${activeApartadorMode})`);
  });

  const DEFAULT_PAUSA_TAG_ID_BY_SPACE = { '384258': 5179404 };
  const KNOWN_TAG_IDS_BY_SPACE = {
    '384258': {
      'organico': 5039101,
      'pausa': 5179404
    }
  };
  let autoPausaTagEnabledBridge = false;
  try {
    autoPausaTagEnabledBridge = localStorage.getItem('__radar_auto_pausa_tag') === '1';
  } catch (e) {}
  const appliedPausaTagIdsBridge = new Set();
  const inFlightPausaTagIdsBridge = new Set();
  const workspaceTagsCacheBridge = new Map();
  let workspaceTagsFetchedOnceBridge = false;

  // Pre-cargar IDs conocidos del espacio actual
  try {
    const knownForSpace = KNOWN_TAG_IDS_BY_SPACE[String(apiSession.spaceId || '384258')];
    if (knownForSpace) {
      for (const [k, v] of Object.entries(knownForSpace)) {
        workspaceTagsCacheBridge.set(k, { id: v, name: k.toUpperCase() });
      }
    }
  } catch (e) {}

  function recordWorkspaceTagsFromPayload(payload) {
    try {
      const list = Array.isArray(payload)
        ? payload
        : (Array.isArray(payload?.data) ? payload.data
          : (Array.isArray(payload?.items) ? payload.items
            : (Array.isArray(payload?.tags) ? payload.tags : [])));
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const nm = String(item.name || item.label || item.title || '').trim();
        const rawId = item.id ?? item._id ?? item.tagId ?? null;
        const id = (rawId !== null && rawId !== undefined && /^\d+$/.test(String(rawId))) ? Number(rawId) : rawId;
        if (nm && id !== null && id !== undefined) {
          workspaceTagsCacheBridge.set(nm.toLowerCase(), { id, name: nm });
        }
      }
    } catch (e) {}
  }

  async function ensureWorkspaceTagsLoadedBridge(headers, spaceId) {
    if (workspaceTagsFetchedOnceBridge) return;
    workspaceTagsFetchedOnceBridge = true;
    const targetSpace = String(spaceId || apiSession.spaceId || '384258');
    const tagListUrls = [
      'https://app.respond.io/api/v2/tag',
      'https://app.respond.io/api/v2/tags',
      `https://app.respond.io/api/v2/space/${targetSpace}/tags`
    ];
    for (const u of tagListUrls) {
      try {
        const r = await originalFetch(u, { method: 'GET', headers, credentials: 'include' }).catch(() => null);
        if (r && r.ok) {
          const j = await r.json().catch(() => null);
          recordWorkspaceTagsFromPayload(j);
          if (workspaceTagsCacheBridge.size > 2) break;
        }
      } catch (e) {}
    }
  }

  async function resolvePausaTagIdBridge(headers, spaceId) {
    const targetSpace = String(spaceId || apiSession.spaceId || '384258');
    const cached = workspaceTagsCacheBridge.get('pausa');
    if (cached && Number.isFinite(Number(cached.id))) return Number(cached.id);
    if (DEFAULT_PAUSA_TAG_ID_BY_SPACE[targetSpace]) {
      return DEFAULT_PAUSA_TAG_ID_BY_SPACE[targetSpace];
    }
    await ensureWorkspaceTagsLoadedBridge(headers, targetSpace);
    const afterFetch = workspaceTagsCacheBridge.get('pausa');
    if (afterFetch && Number.isFinite(Number(afterFetch.id))) return Number(afterFetch.id);
    return null;
  }

  function extractContactTagsFromResponse(payload) {
    const cd = payload?.data || payload?.contact || payload || {};
    const rawList = Array.isArray(cd.tags)
      ? cd.tags
      : (Array.isArray(cd.tagIds) ? cd.tagIds
        : (Array.isArray(cd.contactTags) ? cd.contactTags
          : (Array.isArray(cd.tagNames) ? cd.tagNames : null)));
    if (!Array.isArray(rawList)) return null;
    const names = [];
    const ids = [];
    for (const t of rawList) {
      if (typeof t === 'number' && Number.isFinite(t)) {
        ids.push(t);
      } else if (typeof t === 'string') {
        const s = t.trim();
        if (!s) continue;
        if (/^\d+$/.test(s)) {
          ids.push(Number(s));
        } else {
          names.push(s);
          const mapped = workspaceTagsCacheBridge.get(s.toLowerCase());
          if (mapped && Number.isFinite(Number(mapped.id))) ids.push(Number(mapped.id));
        }
      } else if (t && typeof t === 'object') {
        const lbl = String(t.name || t.label || t.title || '').trim();
        const rawTid = t.id ?? t.tagId ?? t._id;
        if (lbl) names.push(lbl);
        if (rawTid !== undefined && rawTid !== null && /^\d+$/.test(String(rawTid))) {
          ids.push(Number(rawTid));
        }
      }
    }
    return { raw: rawList, names, ids: Array.from(new Set(ids)) };
  }

  window.addEventListener('RADAR_SET_AUTO_PAUSA_TAG', (e) => {
    autoPausaTagEnabledBridge = Boolean(e.detail?.enabled);
    console.log(`🏷️ [RespondRadar Bridge] Etiqueta PAUSA automática: ${autoPausaTagEnabledBridge ? 'ACTIVA' : 'INACTIVA'}`);
  });

  async function applyPausaTagApiBridge(cIdStr, spaceId, options = {}) {
    const cleanId = String(cIdStr || '').trim();
    if (!cleanId) return { ok: false, error: 'Missing contactId' };
    const isForceRetry = Boolean(options && options.forceRecheck);
    if (!isForceRetry && appliedPausaTagIdsBridge.has(cleanId)) return { ok: true, alreadyTagged: true };
    if (inFlightPausaTagIdsBridge.has(cleanId)) return { ok: true, inFlight: true };
    inFlightPausaTagIdsBridge.add(cleanId);

    try {
      const targetSpace = String(spaceId || apiSession.spaceId || '384258');
      const headers = getFastApiHeaders(targetSpace);
      const numId = Number(cleanId);
      const pausaTagId = await resolvePausaTagIdBridge(headers, targetSpace);

      // 1. Leer estado actual del contacto para preservar TODAS las etiquetas existentes (ej. ORGANICO = 5039101)
      let parsedTags = null;
      try {
        const getRes = await originalFetch(`https://app.respond.io/api/v2/contact/${cleanId}`, {
          method: 'GET',
          headers,
          credentials: 'include'
        }).catch(() => null);
        if (getRes && getRes.ok) {
          const j = await getRes.json().catch(() => null);
          parsedTags = extractContactTagsFromResponse(j);
          // Si vinieron nombres sin ID numérico (ej. ["ORGANICO"]), cargar catálogo de tags para mapear a sus IDs
          if (parsedTags && parsedTags.names.length > 0 && parsedTags.ids.length < parsedTags.names.length) {
            await ensureWorkspaceTagsLoadedBridge(headers, targetSpace);
            parsedTags = extractContactTagsFromResponse(j);
          }
        }
      } catch (e) {}

      const existingIds = parsedTags ? [...parsedTags.ids] : [];
      const existingNames = parsedTags ? [...parsedTags.names] : [];

      if (
        (pausaTagId !== null && existingIds.includes(pausaTagId)) ||
        existingNames.some(lbl => /^pausa$/i.test(lbl))
      ) {
        appliedPausaTagIdsBridge.add(cleanId);
        const alreadyOut = { ok: true, alreadyTagged: true, contactId: cleanId, tagIds: existingIds };
        window.__radarLastPausaTagResult = alreadyOut;
        return alreadyOut;
      }

      // 2. Endpoint oficial exacto de Respond.io Web App:
      // PUT https://app.respond.io/api/v2/contact/tags -> {"id":608043526,"name":"tags","value":[5039101,5179404]}
      if (pausaTagId !== null && Number.isFinite(numId)) {
        const mergedIds = Array.from(new Set([...existingIds, pausaTagId]));
        const exactUrl = 'https://app.respond.io/api/v2/contact/tags';
        const exactBody = { id: numId, name: 'tags', value: mergedIds };
        try {
          const res = await originalFetch(exactUrl, {
            method: 'PUT',
            headers,
            credentials: 'include',
            body: JSON.stringify(exactBody)
          });
          if (res && res.ok) {
            appliedPausaTagIdsBridge.add(cleanId);
            persistLearnedTagEndpoint({ url: exactUrl, method: 'PUT', verified: true }, exactBody);
            const out = { ok: true, method: 'api', url: exactUrl, body: exactBody, status: res.status };
            window.__radarLastPausaTagResult = out;
            console.log(`🏷️ [RespondRadar API] Etiqueta "PAUSA" (${pausaTagId}) aplicada en backend para contacto ${cleanId} -> value=${JSON.stringify(mergedIds)}`);

            // Re-verificación silenciosa post-workflow (+3.2s) por si un workflow (ej. ORGANICO OFICIAL) termina justo después
            if (!isForceRetry && options?.schedulePostWorkflowCheck) {
              setTimeout(() => {
                applyPausaTagApiBridge(cleanId, targetSpace, { forceRecheck: true }).catch(() => {});
              }, 3200);
            }
            return out;
          }
          console.warn(`⚠️ [RespondRadar API] PUT /api/v2/contact/tags respondió ${res ? res.status : 0} para ${cleanId}. Probando fallbacks...`);
        } catch (e) {
          console.warn(`⚠️ [RespondRadar API] Error en PUT /api/v2/contact/tags para ${cleanId}:`, e?.message || e);
        }
      }

      // 3. Fallback si otro espacio usa un formato distinto o un endpoint capturado diferente
      const mergedTagNames = Array.from(new Set([...existingNames, 'PAUSA']));
      const fallbackCandidates = [];
      if (apiSession.endpoints?.addTag?.url && !String(apiSession.endpoints.addTag.url).endsWith('/contact/tags')) {
        let capUrl = String(apiSession.endpoints.addTag.url);
        if (capUrl.startsWith('/')) capUrl = `https://app.respond.io${capUrl}`;
        capUrl = capUrl.replace(/(\/contacts?\/)\d+/i, `$1${cleanId}`);
        fallbackCandidates.push({
          url: capUrl,
          method: apiSession.endpoints.addTag.method || 'PUT',
          body: pausaTagId !== null
            ? { id: numId, name: 'tags', value: Array.from(new Set([...existingIds, pausaTagId])) }
            : { tags: mergedTagNames }
        });
      }
      fallbackCandidates.push(
        { url: `https://app.respond.io/api/v2/contact/${cleanId}/tags`, method: 'PUT', body: { tags: mergedTagNames } },
        { url: `https://app.respond.io/api/v2/contact/${cleanId}/tag`, method: 'POST', body: ['PAUSA'] }
      );

      const attemptStatuses = [];
      for (const cand of fallbackCandidates) {
        try {
          const res = await originalFetch(cand.url, {
            method: cand.method,
            headers,
            credentials: 'include',
            body: JSON.stringify(cand.body)
          });
          attemptStatuses.push(`${cand.method} ${cand.url.replace('https://app.respond.io', '')}=${res ? res.status : 0}`);
          if (res && res.ok) {
            appliedPausaTagIdsBridge.add(cleanId);
            const out = { ok: true, method: 'api', url: cand.url, body: cand.body, attempts: attemptStatuses };
            window.__radarLastPausaTagResult = out;
            console.log(`🏷️ [RespondRadar API] Etiqueta "PAUSA" aplicada vía fallback para contacto ${cleanId} (${cand.method} ${cand.url}).`);
            return out;
          }
        } catch (e) {
          attemptStatuses.push(`${cand.method} ERR`);
        }
      }

      const failOut = { ok: false, attempts: attemptStatuses, contactId: cleanId, pausaTagId };
      window.__radarLastPausaTagResult = failOut;
      console.warn(`⚠️ [RespondRadar API] No se pudo aplicar PAUSA en backend para ${cleanId} [${attemptStatuses.join(', ')}].`);
      return failOut;
    } finally {
      inFlightPausaTagIdsBridge.delete(cleanId);
    }
  }

  window.RespondRadarApplyPausaTag = (contactId) => {
    let targetId = String(contactId || '').trim();
    if (!targetId) {
      const m = window.location.pathname.match(/\/inbox\/(\d+)/);
      if (m && m[1]) targetId = m[1];
    }
    return applyPausaTagApiBridge(targetId, apiSession.spaceId, { forceRecheck: true });
  };

  window.addEventListener('RADAR_APPLY_PAUSA_TAG_API', async (e) => {
    const detail = e.detail || {};
    const isEnabledNow = Boolean(
      detail.forceEnabled ||
      autoPausaTagEnabledBridge ||
      (() => { try { return localStorage.getItem('__radar_auto_pausa_tag') === '1'; } catch (err) { return false; } })()
    );
    if (!detail.conversationId || !isEnabledNow) return;
    await applyPausaTagApiBridge(String(detail.conversationId), detail.spaceId || apiSession.spaceId, { schedulePostWorkflowCheck: true });
  });

  window.addEventListener('RADAR_SET_APARTADOR_MODE', (e) => {
    if (e.detail?.mode) {
      activeApartadorMode = normalizeBridgeApartadorMode(e.detail.mode);
      console.log(`🎚️ [RespondRadar Bridge] Modo de Apartador actualizado a: ${activeApartadorMode}`);
    }
  });

  let activeRespondWebSocket = null;
  const OriginalWebSocket = window.WebSocket;

  // 🥇 MEJORA #3: Prioridad 0 en la Cola del WebSocket
  // Garantiza que nuestro interceptor procese el paquete ANTES que el motor Vue/Pinia de Respond.io
  window.WebSocket = function (...args) {
    const ws = new OriginalWebSocket(...args);
    try {
      const url = args[0] || '';
      if (typeof url === 'string' && (url.includes('service.respond.io/socket') || url.includes('/socket/v2/ws') || url.includes('respond.io'))) {
        activeRespondWebSocket = ws;
        console.log('⚡ [RespondRadar Socket] Respond.io WebSocket interceptado con Prioridad #0 en MAIN world!');

        const runRadarFirst = (event) => {
          if (!event || event.__radarProcessed) return;
          event.__radarProcessed = true;
          try {
            handleIncomingSocketFrame(event.data);
          } catch (e) {
            console.error('⚠️ [RespondRadar Socket Error]:', e);
          }
        };

        // 1. Registrar nuestro listener en el tope absoluto de la cola
        ws.addEventListener('message', runRadarFirst);

        // 2. Interceptar ws.addEventListener para envolver cualquier listener de Respond.io y asegurar que runRadarFirst corra antes
        const origAddEventListener = ws.addEventListener.bind(ws);
        ws.addEventListener = function (type, listener, options) {
          if (type === 'message' && typeof listener === 'function') {
            const wrappedListener = function (event) {
              runRadarFirst(event);
              return listener.apply(this, arguments);
            };
            return origAddEventListener(type, wrappedListener, options);
          }
          return origAddEventListener(type, listener, options);
        };

        // 3. Interceptar propiedad ws.onmessage por si Respond.io asigna el callback directo
        let respondOnMessage = null;
        Object.defineProperty(ws, 'onmessage', {
          configurable: true,
          enumerable: true,
          get() {
            return respondOnMessage;
          },
          set(fn) {
            if (typeof fn === 'function') {
              respondOnMessage = function (event) {
                runRadarFirst(event);
                return fn.apply(this, arguments);
              };
            } else {
              respondOnMessage = fn;
            }
          }
        });
      }
    } catch (e) { }
    return ws;
  };
  window.WebSocket.prototype = OriginalWebSocket.prototype;
  window.WebSocket.CONNECTING = OriginalWebSocket.CONNECTING;
  window.WebSocket.OPEN = OriginalWebSocket.OPEN;
  window.WebSocket.CLOSING = OriginalWebSocket.CLOSING;
  window.WebSocket.CLOSED = OriginalWebSocket.CLOSED;

  // -------------------------------------------------------------------------
  // Gestión de Frases Clave de Autoría / Tracking (0ms)
  // -------------------------------------------------------------------------
  let customTrackingPhrases = [];
  try {
    const rawP = localStorage.getItem('__radar_tracking_phrases');
    if (rawP) customTrackingPhrases = JSON.parse(rawP);
  } catch (e) { }

  window.addEventListener('RADAR_SET_TRACKING_PHRASES', (e) => {
    if (Array.isArray(e.detail?.phrases)) {
      customTrackingPhrases = e.detail.phrases;
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === '__radar_tracking_phrases') {
      try {
        customTrackingPhrases = JSON.parse(e.newValue || '[]');
      } catch (err) { }
    }
  });

  // -------------------------------------------------------------------------
  // Mensaje de Bienvenida del Auto-Apartador Flash
  // -------------------------------------------------------------------------
  const DEFAULT_FLASH_GREETING = "Hola, cómo estás? De donde eres y qué edad tienes?";
  let currentFlashGreeting = DEFAULT_FLASH_GREETING;
  try {
    const rawG = localStorage.getItem('__radar_flash_greeting');
    if (rawG && typeof rawG === 'string' && rawG.trim()) currentFlashGreeting = rawG.trim();
  } catch (e) { }

  window.addEventListener('RADAR_SET_FLASH_GREETING', (e) => {
    if (e.detail?.greeting && typeof e.detail.greeting === 'string') {
      currentFlashGreeting = e.detail.greeting.trim() || DEFAULT_FLASH_GREETING;
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === '__radar_flash_greeting') {
      currentFlashGreeting = (e.newValue && typeof e.newValue === 'string' && e.newValue.trim()) ? e.newValue.trim() : DEFAULT_FLASH_GREETING;
    }
  });

  // -------------------------------------------------------------------------
  // Gestión de Palabras Clave de Campaña Pre-Compiladas en Memoria (0.02ms)
  // -------------------------------------------------------------------------
  const DEFAULT_FLASH_KEYWORDS_BRIDGE = ['KING', 'REY', 'SECRETO'];
  let flashTriggerKeywordsBridge = [...DEFAULT_FLASH_KEYWORDS_BRIDGE];
  let compiledFlashKeywordsBridge = [];

  const FXKING_COMMUNITY_REGEX_BRIDGE = /\bfx\s*[-_]?\s*(?:k+i+n+g+[s]?|r+e+y+[e]?s?|s+e+c+r+e+t+o+[s]?)\b/i;
  const CROWN_ONLY_REGEX_BRIDGE = /^[👑\s¡!¿?._-]+$/;
  const SLANG_REY_PATTERNS_BRIDGE = [
    /\b(?:va|dale|voy|ya|quedo|gracias|muchas\s+gracias|ok|okay|listo|bueno|de\s+una|hola|buenas|oye|ey|que\s+tal|si|no|claro|bien|dimelo|dime|saludos|como\s+estas|que\s+haces|que\s+paso|aqui|ahi|hermano|bro|crack|amigo)\s+r+e+y+[e]?s?\b/i,
    /\br+e+y+[e]?s?\s+(?:va|dale|voy|ya|gracias|ok|okay|listo|bueno|si|no|claro|bien|bro|crack|hermano)\b/i
  ];

  // Mapa de leads King confirmados y auditados (protegidos contra robo de workflow durante 15s)
  const verifiedKingClaimTimestamps = new Map();

  // Cachés ultra-rápidos en RAM de actividad pre-mensaje del WebSocket (0ms)
  // 1. Contactos que acaban de disparar "Conversation opened by Contact" en los últimos segundos
  const freshOpenedContactsMap = new Map();
  // 2. Contactos asignados a Diego, Gabriela Moya o compañeros, o en etapa Process/Cerrados detectados en tiempo real
  const teammateAssignedContactsMap = new Map();
  // 3. Caché de Pre-Auditoría Anticipada (GET /contact y GET /conversations lanzados en "Conversation opened")
  const preFetchedContactsMap = new Map();
  const preFetchedConvsMap = new Map();

  // Limpieza periódica de cachés en RAM y locks antiguos en localStorage (estabilidad jornadas largas)
  function pruneMapByAgeOrSize(map, maxAgeMs, maxEntries, tsExtractor = (v) => (typeof v === 'number' ? v : v?.ts || v?.timestamp || 0)) {
    const now = Date.now();
    for (const [k, v] of map.entries()) {
      const ts = tsExtractor(v);
      if (ts && (now - ts > maxAgeMs)) {
        map.delete(k);
      }
    }
    while (map.size > maxEntries) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  function cleanupRadarBridgeMemory() {
    try {
      pruneMapByAgeOrSize(verifiedKingClaimTimestamps, 300000, 1200, (v) => Number(v) || 0);
      pruneMapByAgeOrSize(freshOpenedContactsMap, 300000, 1200, (v) => Number(v?.timestamp) || 0);
      pruneMapByAgeOrSize(teammateAssignedContactsMap, 600000, 1500, (v) => Number(v?.ts) || 0);
      pruneMapByAgeOrSize(preFetchedContactsMap, 180000, 600, (v) => Number(v?.ts) || 0);
      pruneMapByAgeOrSize(preFetchedConvsMap, 180000, 600, (v) => Number(v?.ts) || 0);
      pruneMapByAgeOrSize(recentReassigns, 300000, 1000, (v) => Number(v) || 0);
      if (processedTakeoverIds.size > 2000) {
        const dropCount = processedTakeoverIds.size - 1200;
        let removed = 0;
        for (const k of processedTakeoverIds) {
          processedTakeoverIds.delete(k);
          removed++;
          if (removed >= dropCount) break;
        }
      }
      const now = Date.now();
      const staleLockKeys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('__radar_king_lock_')) {
          const ts = parseInt(localStorage.getItem(key) || '0', 10);
          if (!ts || (now - ts > 90000)) staleLockKeys.push(key);
        }
      }
      staleLockKeys.forEach(k => localStorage.removeItem(k));
    } catch (e) { }
  }
  setInterval(cleanupRadarBridgeMemory, 60000);

  // 🛡️ Validador estricto de Lifecycle Stage:
  // En Respond.io, un lead virgen SIEMPRE tiene lifecycle vacío o "New Lead".
  // Si tiene "Process" (ej. leads de Gabriela Moya cerrados por auto-close), "Assigned", "Customer",
  // "Follow-up", "Offer", "Booked", "Lost", "FU", etc., está ESTRICTAMENTE PROHIBIDO tocarlo.
  function isForbiddenLifecycleStageBridge(stageVal) {
    if (!stageVal) return false;
    const s = String(stageVal).toLowerCase().trim();
    if (!s || s === 'null' || s === 'undefined' || s === 'none' || s === 'lead') return false;
    if (s === 'new lead' || s === 'new_lead' || s === 'nuevo lead' || s === 'lead nuevo' || s === 'new' || s === 'paid' || s.includes('paid')) {
      return false;
    }
    return true;
  }

  const KNOWN_BOT_IDS_BRIDGE = ['1073778', '76233979', '0', 'null', 'undefined', ''];

  function isAiBotIdentityBridge(idVal, nameVal, objVal) {
    const idStr = String(idVal || '').trim();
    const nStr = String(nameVal || '').toLowerCase().trim();
    if (KNOWN_BOT_IDS_BRIDGE.includes(idStr) || idStr.toLowerCase().startsWith('ai')) return true;
    if (objVal && (objVal.type === 'bot' || objVal.type === 'ai_agent' || objVal.type === 'aiAgent' || objVal.role === 'bot' || objVal.isBot === true)) {
      return true;
    }
    if (!nStr) return true;
    if (isTeammateCheck(nStr) || /\b(?:diego|daniela|danny|dylan|aracely|meredith|claudia|sole|dorian|gabriela|juan|yuquita|yusabeth|nico)\b/i.test(nStr)) {
      return false;
    }
    return (
      nStr.includes('sales agent') ||
      nStr.includes('sales_agent') ||
      nStr.includes('ai agent') ||
      nStr.includes('ai_agent') ||
      nStr.includes('agente ia') ||
      nStr.includes('agente de ia') ||
      nStr.includes('asistente ia') ||
      nStr.includes('unassigned') ||
      nStr.includes('sin asignar') ||
      nStr.includes('bot') ||
      nStr.includes('🤑') ||
      nStr.includes('😎') ||
      nStr.includes('🤖') ||
      /\b(?:sales|agent|agente|ia|ai)\b/i.test(nStr)
    );
  }

  function triggerCapturedTakeoverApiBridge(cIdStr, spaceId) {
    try {
      const ep = apiSession.endpoints?.takeover;
      if (!ep || !ep.url) return;
      const resolvedUrl = ep.url.replace(/\/\d+(\/|$)/, `/${cIdStr}$1`);
      originalFetch(resolvedUrl, {
        method: ep.method || 'POST',
        headers: getFastApiHeaders(spaceId),
        credentials: 'include',
        keepalive: true
      }).catch(() => {});
    } catch (e) {}
  }

  function prefetchContactAudit(cIdStr, spaceId) {
    if (!cIdStr) return Promise.resolve(null);
    const now = Date.now();
    const existing = preFetchedContactsMap.get(cIdStr);
    if (existing && (now - existing.ts < 8000)) {
      return existing.promise;
    }
    const headers = getFastApiHeaders(spaceId);
    const entry = { ts: now, resolvedData: null, promise: null };
    entry.promise = originalFetch(`https://app.respond.io/api/v2/contact/${cIdStr}`, {
      method: 'GET',
      headers,
      credentials: 'include',
      priority: 'high'
    }).then(async (res) => {
      if (!res || !res.ok) return null;
      const rawJson = await res.json();
      const contactData = rawJson?.data || rawJson || null;
      if (contactData) {
        entry.resolvedData = contactData;
        const realName = contactData.firstName || contactData.name || [contactData.firstName, contactData.lastName].filter(Boolean).join(' ').trim();
        if (realName && freshOpenedContactsMap.has(cIdStr)) {
          freshOpenedContactsMap.get(cIdStr).name = realName;
        }
        const lifecycleRaw = contactData.lifecycle?.name || contactData.lifecycle?.stage || contactData.lifecycleStage || contactData.lifecycle || contactData.stage || '';
        const assigneeObj = contactData.assignee || {};
        const cAssigneeId = String(contactData.assigneeUserId || assigneeObj.id || contactData.assigneeId || '');
        const cAssigneeName = [
          assigneeObj.displayName || '',
          assigneeObj.name || '',
          contactData.assigneeName || ''
        ].join(' ').toLowerCase().trim();
        if (
          cAssigneeId === '1073785' ||
          cAssigneeName.includes('diego') ||
          cAssigneeName.includes('meredith') ||
          isTeammateCheck(cAssigneeName) ||
          (typeof lifecycleRaw === 'string' && isForbiddenLifecycleStageBridge(lifecycleRaw))
        ) {
          teammateAssignedContactsMap.set(cIdStr, {
            id: cAssigneeId,
            name: cAssigneeName || `Lifecycle:${lifecycleRaw}`,
            ts: Date.now()
          });
        }
      }
      return contactData;
    }).catch(() => null);

    preFetchedContactsMap.set(cIdStr, entry);
    return entry.promise;
  }

  function prefetchConvsAudit(cIdStr, spaceId) {
    if (!cIdStr) return Promise.resolve(null);
    const now = Date.now();
    const existing = preFetchedConvsMap.get(cIdStr);
    if (existing && (now - existing.ts < 8000)) {
      return existing.promise;
    }
    const headers = getFastApiHeaders(spaceId);
    const entry = { ts: now, promise: null };
    entry.promise = originalFetch(`https://app.respond.io/api/v2/contact/${cIdStr}/conversations`, {
      method: 'GET',
      headers,
      credentials: 'include',
      priority: 'high'
    }).then(async (res) => {
      if (!res || !res.ok) return null;
      return await res.json();
    }).catch(() => null);

    preFetchedConvsMap.set(cIdStr, entry);
    return entry.promise;
  }

  // Pre-calentamiento HTTP/2 (Keep-Alive Pool): mantiene abierta la sesión TLS/TCP con app.respond.io
  // mientras el Auto-Apartador está activo para ahorrar ~80-150ms de handshake en el disparo 0-RTT
  setInterval(() => {
    if (!isFlashApartadorActive) return;
    try {
      const targetSpace = apiSession.spaceId || '384258';
      originalFetch(`https://app.respond.io/api/v2/space/${targetSpace}`, {
        method: 'HEAD',
        headers: getFastApiHeaders(targetSpace),
        credentials: 'include'
      }).catch(() => {});
    } catch (e) {}
  }, 25000);

  // Caché en RAM de cabeceras de API y payload JSON pre-serializado para evitar trabajo en el hot-path
  let cachedIdToken = null;
  let lastTokenReadMs = 0;
  let cachedAssignUid = null;
  let cachedAssignBodyStr = '{"assigneeUserId":76248775}';

  function getFastAssignBody(uid) {
    const numId = Number(uid || apiSession.userId || 76248775);
    if (numId !== cachedAssignUid) {
      cachedAssignUid = numId;
      cachedAssignBodyStr = JSON.stringify({ assigneeUserId: numId });
    }
    return cachedAssignBodyStr;
  }

  function getFastApiHeaders(spaceId) {
    const now = Date.now();
    if (!cachedIdToken || now - lastTokenReadMs > 5000) {
      lastTokenReadMs = now;
      cachedIdToken = apiSession.token || (localStorage.getItem('ID_TOKEN') ? `Bearer ${localStorage.getItem('ID_TOKEN')}` : null);
    }
    const targetSpace = spaceId || apiSession.spaceId || '384258';
    return {
      'content-type': 'application/json',
      'accept': 'application/json, text/plain, */*',
      'x-requested-with': 'XMLHttpRequest',
      ...(cachedIdToken ? { 'authorization': cachedIdToken } : {}),
      'botid': String(targetSpace),
      'orgid': String(apiSession.orgId || '378238'),
      'timezone': String(apiSession.timezone || 'America/Bogota')
    };
  }

  function buildFlexibleKeywordPatternBridge(word) {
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

  function recompileFlashKeywordsBridge(keywords) {
    const list = (Array.isArray(keywords) && keywords.length > 0) ? keywords : DEFAULT_FLASH_KEYWORDS_BRIDGE;
    flashTriggerKeywordsBridge = list;
    compiledFlashKeywordsBridge = list.filter(Boolean).map(kw => {
      const kwStr = String(kw);
      const isAlphaNum = /[a-z0-9]/i.test(kwStr);
      return {
        raw: kwStr,
        isRey: kwStr.toLowerCase().includes('rey'),
        isAlphaNum,
        rgx: isAlphaNum ? buildFlexibleKeywordPatternBridge(kwStr) : null
      };
    });
  }

  try {
    const rawK = localStorage.getItem('__radar_flash_keywords');
    if (rawK) {
      const parsed = JSON.parse(rawK);
      if (Array.isArray(parsed) && parsed.length > 0) flashTriggerKeywordsBridge = parsed;
    }
  } catch (e) { }
  recompileFlashKeywordsBridge(flashTriggerKeywordsBridge);

  window.addEventListener('RADAR_SET_FLASH_KEYWORDS', (e) => {
    if (Array.isArray(e.detail?.keywords) && e.detail.keywords.length > 0) {
      recompileFlashKeywordsBridge(e.detail.keywords);
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === '__radar_flash_keywords') {
      try {
        const parsed = JSON.parse(e.newValue || '[]');
        if (Array.isArray(parsed) && parsed.length > 0) recompileFlashKeywordsBridge(parsed);
      } catch (err) { }
    }
  });

  function isConversationalSlangTriggerBridge(norm) {
    if (!norm) return false;
    return SLANG_REY_PATTERNS_BRIDGE.some(rgx => rgx.test(norm));
  }

  function isFlashTriggerMatchBridge(text) {
    if (!text) return false;
    const raw = String(text);
    const norm = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^[↙↗↖↘▲▼►◄\s]+/, '').trim();

    // Exclusión estricta de marcas de comunidad ("fxkings", "fxking", etc.)
    if (FXKING_COMMUNITY_REGEX_BRIDGE.test(norm) || norm.includes('fxking') || norm.includes('fxkings')) {
      return false;
    }

    // Coincidencia por emoji de corona 👑
    if (raw.includes('👑') && (norm.length <= 4 || CROWN_ONLY_REGEX_BRIDGE.test(raw))) {
      return true;
    }

    const isSlangRey = isConversationalSlangTriggerBridge(norm);

    for (let i = 0; i < compiledFlashKeywordsBridge.length; i++) {
      const entry = compiledFlashKeywordsBridge[i];
      if (isSlangRey && entry.isRey) continue;
      if (!entry.isAlphaNum) {
        if (raw.includes(entry.raw)) return true;
        continue;
      }
      if (entry.rgx && entry.rgx.test(norm)) return true;
    }
    return false;
  }

  function matchesTrackingPhraseBridge(text) {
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

  // =========================================================================
  // Monitor de Acciones de Cuenta (por sesión activa + Snapshot respaldo)
  // =========================================================================
  const actAgentCache = new Map();
  const actTagCache = new Map();
  const actLifecycleCache = new Map();
  const actFieldCache = new Map();
  const actContactCache = new Map();
  const actRecentTagActs = new Map();
  const actRecentFieldActs = new Map();
  const actRecentNewEntry = new Map();
  const actWsLookupTimes = new Map();
  const actRecentTagActIds = new Set();
  let lastActMetaSyncAt = 0;
  let lastActUsersFetchAt = 0;
  let lastActFieldsFetchAt = 0;

  function actDisplayName(u) {
    if (!u || typeof u !== 'object') return '';
    return [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || String(u.displayName || u.fullName || u.name || '').trim();
  }

  function isActivityBotUser(idVal, nameVal, objVal) {
    const id = String(idVal || '').trim();
    if (id && (KNOWN_BOT_IDS_BRIDGE.includes(id) || id.toLowerCase().startsWith('ai'))) return true;
    const role = String(objVal?.role || objVal?.type || '').toLowerCase();
    if (role === 'ai_agent' || role === 'bot' || role === 'system' || objVal?.isBot === true) return true;
    const n = String(nameVal || '').trim().toLowerCase();
    return Boolean(
      n === 'sales agent' ||
      n === 'sales_agent' ||
      n === 'ai agent' ||
      n === 'ai_agent' ||
      n.includes('agente ia') ||
      n.includes('asistente ia') ||
      n === 'bot' ||
      n === 'system'
    );
  }

  function refreshLoggedUserFromApp(emitIfUpdated = true) {
    let changed = false;
    try {
      const store = window.$app?.$store;
      const storeUser = store?.getters?.['users/current/user'];
      const storeUid = store?.getters?.['users/current/id'] ?? storeUser?.id;
      if (storeUid !== undefined && storeUid !== null && String(storeUid).trim()) {
        const uid = String(storeUid).trim();
        if (apiSession.verifiedUserId !== uid || apiSession.userId !== uid) {
          apiSession.userId = uid;
          apiSession.verifiedUserId = uid;
          changed = true;
        }
      }
      const sName = actDisplayName(storeUser);
      if (sName && (apiSession.verifiedUserName !== sName || apiSession.userName !== sName)) {
        apiSession.userName = sName;
        apiSession.verifiedUserName = sName;
        changed = true;
      }
    } catch (e) {}

    try {
      if (!apiSession.verifiedUserId || !apiSession.verifiedUserName) {
        const rawTraits = localStorage.getItem('ajs_user_traits');
        if (rawTraits) {
          const traits = JSON.parse(rawTraits);
          const uid = traits?.userId || traits?.id;
          const tName = traits?.displayName || traits?.name || traits?.fullName || [traits?.firstName, traits?.lastName].filter(Boolean).join(' ').trim();
          if (uid && !apiSession.verifiedUserId) {
            apiSession.userId = String(uid);
            apiSession.verifiedUserId = String(uid);
            changed = true;
          }
          if (tName && !apiSession.verifiedUserName) {
            apiSession.userName = tName;
            apiSession.verifiedUserName = tName;
            changed = true;
          }
        }
        const ajsUidRaw = localStorage.getItem('ajs_user_id');
        if (ajsUidRaw && !apiSession.verifiedUserId) {
          const cleanUid = String(ajsUidRaw).replace(/^"|"$/g, '').trim();
          if (cleanUid) {
            apiSession.userId = cleanUid;
            apiSession.verifiedUserId = cleanUid;
            changed = true;
          }
        }
      }
    } catch (e) {}

    const spaceMatch = window.location.pathname.match(/\/space\/(\d+)/);
    if (spaceMatch && apiSession.spaceId !== spaceMatch[1]) {
      apiSession.spaceId = spaceMatch[1];
      changed = true;
    }

    if (changed && emitIfUpdated) {
      persistSession();
    }
    return {
      id: apiSession.verifiedUserId || apiSession.userId || '',
      name: apiSession.verifiedUserName || apiSession.userName || '',
      verified: Boolean(apiSession.verifiedUserId || apiSession.verifiedUserName),
      spaceId: apiSession.spaceId || '384258'
    };
  }

  setTimeout(() => refreshLoggedUserFromApp(true), 1500);
  setTimeout(() => refreshLoggedUserFromApp(true), 4500);

  function captureMineSnapshotFromInboxResponse(url, bodyStr, data) {
    try {
      if (!data || typeof data !== 'object' || isFlashApartadorActive) return;
      const arr = Array.isArray(data?.data)
        ? data.data
        : (Array.isArray(data?.items)
          ? data.items
          : (Array.isArray(data?.data?.items) ? data.data.items : (Array.isArray(data) ? data : null)));
      if (!arr || arr.length === 0) return;

      const acct = refreshLoggedUserFromApp(false);
      const myUid = String(acct.id || '').trim();
      const myNorm = normActStr(acct.name || '');
      const combinedReq = `${url || ''} ${bodyStr || ''}`.toLowerCase();
      const isMineFiltered = Boolean(
        (myUid && combinedReq.includes(myUid)) ||
        combinedReq.includes('"mine"') ||
        combinedReq.includes('inbox=mine') ||
        combinedReq.includes('assignee=me') ||
        combinedReq.includes('inboxid=-2') ||
        combinedReq.includes('inbox_id=-2')
      );

      const contacts = [];
      const seen = new Set();
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const contactObj = (item.contact && typeof item.contact === 'object') ? item.contact : item;
        const cid = String(item.contactId ?? item.contact_id ?? contactObj.id ?? item.id ?? '').trim();
        if (!cid || !/^\d+$/.test(cid) || seen.has(cid)) continue;
        seen.add(cid);

        const convObj = item.activeConversation || item.conversation || contactObj.activeConversation || contactObj.conversation || item;
        const statusRaw = String(convObj?.status || contactObj?.status || item.conversationStatus || item.status || '').toLowerCase().trim();
        const isClosed = statusRaw === 'closed' || statusRaw === 'done' || statusRaw === 'resolved' || Boolean(convObj?.isClosed || item.isClosed);
        if (isClosed) continue;

        const assigneeObj = (contactObj.assignee && typeof contactObj.assignee === 'object') ? contactObj.assignee : ((item.assignee && typeof item.assignee === 'object') ? item.assignee : null);
        const aId = String(contactObj.assigneeUserId ?? contactObj.assigneeId ?? convObj?.assigneeUserId ?? item.assigneeUserId ?? item.assigneeId ?? assigneeObj?.id ?? '').trim();
        const aName = actDisplayName(assigneeObj) || String(contactObj.assigneeName || item.assigneeName || '').trim();
        const matchesMe = Boolean(
          (myUid && aId && aId === myUid) ||
          (!aId && myNorm && aName && normActStr(aName) === myNorm) ||
          (!aId && !aName && isMineFiltered)
        );
        if (!matchesMe) continue;

        const cname = actDisplayName(contactObj) || actDisplayName(item) || `Lead #${cid}`;
        contacts.push({ contactId: cid, name: cname });
      }

      if (contacts.length > 0 || isMineFiltered) {
        window.dispatchEvent(new CustomEvent('RADAR_ASSIGNED_SNAPSHOT_SYNC', {
          detail: {
            account: acct,
            contacts,
            isMineBatch: Boolean(isMineFiltered || contacts.length >= 15),
            spaceId: acct.spaceId || '384258',
            syncedAt: Date.now()
          }
        }));
      }
    } catch (e) {}
  }

  function rememberActContact(contactId, cObj, extra = {}) {
    const cid = String(contactId || '').trim();
    if (!cid) return null;
    const prev = actContactCache.get(cid) || {};
    const cName = actDisplayName(cObj) || String(extra.name || '').trim() || prev.name || '';
    const assigneeObj = cObj?.assignee || null;
    const hasExplicitAssignee = Boolean(
      extra.assigneeId !== undefined ||
      cObj?.assigneeUserId !== undefined ||
      cObj?.assigneeId !== undefined ||
      (assigneeObj && assigneeObj.id !== undefined)
    );
    const nextAssigneeId = extra.assigneeId !== undefined
      ? (extra.assigneeId ? String(extra.assigneeId) : null)
      : (hasExplicitAssignee ? (String(cObj?.assigneeUserId ?? cObj?.assigneeId ?? assigneeObj?.id ?? '').trim() || null) : prev.assigneeId || null);
    const rawAssigneeName = extra.assigneeName !== undefined
      ? String(extra.assigneeName || '').trim()
      : (hasExplicitAssignee ? actDisplayName(assigneeObj) : prev.assigneeName || '');
    const cachedAgent = nextAssigneeId ? actAgentCache.get(nextAssigneeId) : null;
    const nextAssigneeName = rawAssigneeName || cachedAgent?.name || (hasExplicitAssignee ? '' : prev.assigneeName || '');
    const nextIsBot = nextAssigneeId
      ? Boolean(extra.assigneeIsBot ?? cachedAgent?.isBot ?? isActivityBotUser(nextAssigneeId, nextAssigneeName, assigneeObj))
      : false;
    const next = {
      name: cName,
      assigneeId: nextAssigneeId,
      assigneeName: nextAssigneeName,
      assigneeIsBot: nextIsBot,
      lastHumanId: (nextAssigneeId && !nextIsBot) ? nextAssigneeId : (prev.lastHumanId || null),
      lastHumanName: (nextAssigneeId && !nextIsBot) ? (nextAssigneeName || prev.lastHumanName || '') : (prev.lastHumanName || ''),
      collaboratorIds: Array.isArray(cObj?.collaboratorUserIds)
        ? cObj.collaboratorUserIds.map(x => String(x)).filter(Boolean)
        : (Array.isArray(extra.collaboratorIds) ? extra.collaboratorIds : (prev.collaboratorIds || [])),
      tags: Array.isArray(extra.tags) ? extra.tags : (Array.isArray(cObj?.tags) ? cObj.tags.map(t => String(typeof t === 'object' ? t.id : t)) : (prev.tags || [])),
      updatedAt: Date.now()
    };
    actContactCache.delete(cid);
    actContactCache.set(cid, next);
    if (actContactCache.size > 1200) {
      actContactCache.delete(actContactCache.keys().next().value);
    }
    return next;
  }

  function syncActMetadataFromApp(force = false) {
    const now = Date.now();
    if (!force && now - lastActMetaSyncAt < 25000) return;
    lastActMetaSyncAt = now;
    try {
      const queries = window.$app?.$_queryClient?.getQueryCache()?.getAll() || [];
      for (const q of queries) {
        const keyStr = JSON.stringify(q.queryKey) || '';
        const data = q.state && q.state.data;
        if (Array.isArray(q.queryKey) && q.queryKey[1] === 'contacts' && q.queryKey[2] && data && typeof data === 'object') {
          rememberActContact(q.queryKey[2], data);
          continue;
        }
        if (!Array.isArray(data) || !data.length || typeof data[0] !== 'object') continue;
        if (data[0]._contract || /agent|users/i.test(keyStr)) {
          for (const u of data) {
            if (!u || !u.id) continue;
            const n = actDisplayName(u);
            if (!n) continue;
            const uid = String(u.id);
            actAgentCache.set(uid, { id: uid, name: n, role: String(u.role || ''), isBot: isActivityBotUser(uid, n, u) });
          }
        } else if (/lifecycle/i.test(keyStr)) {
          for (const l of data) {
            if (l && l.id && l.name) actLifecycleCache.set(String(l.id), String(l.name));
          }
        } else if (/field/i.test(keyStr)) {
          for (const f of data) {
            if (f && f.id && f.name) actFieldCache.set(String(f.id), { name: String(f.name), type: String(f.type || '') });
          }
        } else if (/tag/i.test(keyStr)) {
          for (const t of data) {
            if (t && t.id && t.name) actTagCache.set(String(t.id), String(t.name));
          }
        }
      }
    } catch (e) {}

    try {
      const stores = window.$app?.$pinia?._s;
      if (stores && typeof stores.forEach === 'function') {
        stores.forEach((store, key) => {
          if (key === 'tag' && store?.tagsMap) {
            const tm = store.tagsMap?.value || store.tagsMap;
            if (tm && typeof tm.forEach === 'function') {
              tm.forEach((val, k) => { if (val && val.name) actTagCache.set(String(k), String(val.name)); });
            }
          }
          const lcList = Array.isArray(store?.lifecycles?.value) ? store.lifecycles.value : Array.isArray(store?.lifecycles) ? store.lifecycles : [];
          for (const l of lcList) {
            if (l && l.id && l.name) actLifecycleCache.set(String(l.id), String(l.name));
          }
          const fldList = Array.isArray(store?.fields?.value) ? store.fields.value : Array.isArray(store?.fields) ? store.fields : [];
          for (const f of fldList) {
            if (f && f.id && f.name) actFieldCache.set(String(f.id), { name: String(f.name), type: String(f.type || '') });
          }
        });
      }
    } catch (e) {}
  }

  function resolveActUser(idVal, fallbackObj = null) {
    const id = idVal !== null && idVal !== undefined && String(idVal).trim() ? String(idVal).trim() : null;
    if (!id) return { id: null, name: '', isBot: false };
    if (!actAgentCache.has(id)) syncActMetadataFromApp(false);
    const cached = actAgentCache.get(id);
    if (cached) return cached;
    const name = actDisplayName(fallbackObj);
    return { id, name, isBot: isActivityBotUser(id, name, fallbackObj) };
  }

  async function actApiGet(url, spaceId) {
    try {
      const fullUrl = new URL(url, window.location.origin).href;
      const res = await originalFetch(fullUrl, {
        method: 'GET',
        headers: getFastApiHeaders(spaceId),
        credentials: 'include'
      });
      if (!res || !res.ok) return null;
      return await res.json();
    } catch (e) {
      return null;
    }
  }

  async function actApiPost(url, body, spaceId) {
    try {
      const fullUrl = new URL(url, window.location.origin).href;
      const res = await originalFetch(fullUrl, {
        method: 'POST',
        headers: getFastApiHeaders(spaceId),
        credentials: 'include',
        body: JSON.stringify(body)
      });
      if (!res || !res.ok) return null;
      return await res.json();
    } catch (e) {
      return null;
    }
  }

  async function fetchActMissingUsersIfNeeded(spaceId) {
    const now = Date.now();
    if (now - lastActUsersFetchAt < 60000) return;
    lastActUsersFetchAt = now;
    const res = await actApiGet('/workspace/users', spaceId);
    const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    for (const u of list) {
      if (!u || !u.id) continue;
      const n = actDisplayName(u);
      if (n) {
        const uid = String(u.id);
        actAgentCache.set(uid, { id: uid, name: n, role: String(u.role || ''), isBot: isActivityBotUser(uid, n, u) });
      }
    }
  }

  async function resolveActTagNames(tagIds, spaceId) {
    syncActMetadataFromApp(false);
    const ids = (Array.isArray(tagIds) ? tagIds : [tagIds]).map(x => Number(x)).filter(n => Number.isFinite(n) && n > 0);
    const missing = ids.filter(id => !actTagCache.has(String(id)));
    if (missing.length > 0) {
      let res = await actApiPost('/workspace/tags/fetch/bulk', missing, spaceId);
      let list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      if (!list.length) {
        res = await actApiPost('/workspace/tags/fetch', missing, spaceId);
        list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      }
      for (const t of list) {
        if (t && t.id && t.name) actTagCache.set(String(t.id), String(t.name));
      }
    }
    const out = {};
    for (const id of ids) {
      const k = String(id);
      out[k] = actTagCache.get(k) || '';
    }
    return out;
  }

  async function fetchActCustomFieldsIfNeeded(spaceId) {
    const now = Date.now();
    if (now - lastActFieldsFetchAt < 120000) return;
    lastActFieldsFetchAt = now;
    const res = await actApiGet('/workspace/custom-field/', spaceId);
    const list = Array.isArray(res?.data?.items)
      ? res.data.items
      : Array.isArray(res?.items)
      ? res.items
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res)
      ? res
      : [];
    for (const f of list) {
      if (f && f.id && f.name) {
        actFieldCache.set(String(f.id), { name: String(f.name), type: String(f.type || '') });
      }
    }
  }

  async function fetchActContactDetails(contactId, spaceId) {
    const cid = String(contactId || '').trim();
    if (!cid) return null;
    const cached = actContactCache.get(cid);
    if (cached && cached.name && cached.assigneeId !== undefined && (Date.now() - (cached.updatedAt || 0) < 8000)) {
      return cached;
    }
    const raw = await actApiGet(`/api/v2/contact/${encodeURIComponent(cid)}`, spaceId);
    const c = raw?.contact || raw?.data || raw;
    if (!c || typeof c !== 'object') return cached || null;
    if (Array.isArray(c.tags)) {
      for (const t of c.tags) {
        if (t && typeof t === 'object' && t.id && t.name) actTagCache.set(String(t.id), String(t.name));
      }
    }
    return rememberActContact(cid, c);
  }

  async function fetchActLatestChatActivities(contactId, spaceId) {
    let res = await actApiPost('/chat-activity/activity', { contactId: Number(contactId), lastChatActivityId: null }, spaceId);
    let list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    if (!list.length) {
      res = await actApiGet(`/api/v2/chat-activity/chat?contactId=${encodeURIComponent(contactId)}`, spaceId);
      list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    }
    return list.slice(0, 10);
  }

  function normActStr(v) {
    return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  function evMightInvolveAccount(ev, acct) {
    const myId = String(acct?.id || '').trim();
    const myNorm = normActStr(acct?.name || '');
    const matchOne = (id, name) => {
      if (myId && id && String(id) === myId) return true;
      if (myNorm && name && normActStr(name) === myNorm) return true;
      return false;
    };
    if (matchOne(ev.actorId, ev.actorNombre)) return true;
    if (matchOne(ev.previoId, ev.previoNombre)) return true;
    if (matchOne(ev.nuevoId, ev.nuevoNombre)) return true;
    if (matchOne(ev.contactAssigneeId, ev.contactAssigneeNombre)) return true;
    if (Array.isArray(ev.collaborators) && ev.collaborators.some(c => matchOne(c?.id, c?.name))) return true;
    if (Array.isArray(ev.contactCollaborators) && myId && ev.contactCollaborators.map(String).includes(myId)) return true;
    const cached = ev.contactId ? actContactCache.get(ev.contactId) : null;
    if (cached && (matchOne(cached.assigneeId, cached.assigneeName) || matchOne(cached.lastHumanId, cached.lastHumanName))) return true;
    return false;
  }

  async function enrichAndDispatchAccountActivity(ev, spaceId) {
    try {
      const acct = refreshLoggedUserFromApp(false);
      if (!acct.id && !acct.name) return;

      const et = String(ev.eventType || '');
      const needsContactLookup = !ev.contactName || (!ev.contactAssigneeId && !ev.previoId && !ev.nuevoId && !ev.actorId);
      const isAssignOrUnassign = /^on_user_(un)?assigned(_|$)/.test(et);
      const mightInvolve = evMightInvolveAccount(ev, acct);

      if (mightInvolve || (isAssignOrUnassign && !ev.contactName) || window.location.pathname.includes(`/inbox/${ev.contactId}`)) {
        if ((ev.actorId && !ev.actorNombre) || (ev.previoId && !ev.previoNombre) || (ev.nuevoId && !ev.nuevoNombre)) {
          await fetchActMissingUsersIfNeeded(spaceId);
          if (ev.actorId && !ev.actorNombre) {
            const u = resolveActUser(ev.actorId);
            ev.actorNombre = u.name;
            ev.actorIsBot = u.isBot;
          }
          if (ev.previoId && !ev.previoNombre) {
            const u = resolveActUser(ev.previoId);
            ev.previoNombre = u.name;
            ev.previoIsBot = u.isBot;
          }
          if (ev.nuevoId && !ev.nuevoNombre) {
            const u = resolveActUser(ev.nuevoId);
            ev.nuevoNombre = u.name;
            ev.nuevoIsBot = u.isBot;
          }
        }
        if (needsContactLookup && ev.contactId && (mightInvolve || isAssignOrUnassign || window.location.pathname.includes(`/inbox/${ev.contactId}`))) {
          const det = await fetchActContactDetails(ev.contactId, spaceId);
          if (det) {
            if (!ev.contactName && det.name) ev.contactName = det.name;
            if (!ev.contactAssigneeId && det.assigneeId) {
              ev.contactAssigneeId = det.assigneeId;
              ev.contactAssigneeNombre = det.assigneeName;
              ev.contactAssigneeIsBot = det.assigneeIsBot;
            }
          }
        }
        if (ev.tagId && !ev.tagName) {
          const tagMap = await resolveActTagNames([ev.tagId], spaceId);
          if (tagMap[ev.tagId]) ev.tagName = tagMap[ev.tagId];
        }
        if (ev.contactFieldId && !ev.fieldName) {
          await fetchActCustomFieldsIfNeeded(spaceId);
          const fMeta = actFieldCache.get(String(ev.contactFieldId));
          if (fMeta?.name) ev.fieldName = fMeta.name;
        }
      }

      window.dispatchEvent(new CustomEvent('RADAR_ACCOUNT_ACTIVITY_EVENT', {
        detail: {
          account: acct,
          event: ev
        }
      }));
    } catch (e) {}
  }

  function buildNormalizedActivityObject(activity, payloadRoot, spaceId) {
    const p = activity.payload || {};
    const c = payloadRoot?.contact || activity.contact || {};
    const cid = String(activity.contactId || p.contactId || activity.conversationId || '').trim();
    if (!cid) return null;

    syncActMetadataFromApp(false);
    const contactAssigneeId = String(c.assigneeUserId ?? c.assignee?.id ?? p.contactAssigneeUserId ?? '').trim() || null;
    const contactAssignee = resolveActUser(contactAssigneeId, c.assignee);
    const cachedContact = rememberActContact(cid, c, {
      name: actDisplayName(c),
      assigneeId: contactAssigneeId !== null ? contactAssigneeId : undefined,
      assigneeName: contactAssigneeId ? contactAssignee.name : undefined,
      assigneeIsBot: contactAssigneeId ? contactAssignee.isBot : undefined
    });

    const eventType = String(activity.eventType || (activity.activityType === 'comment' ? 'on_user_comment' : '')).trim();
    const isUnassign = /^on_user_unassigned(_|$)/.test(eventType);

    if (/^on_contact_lifecycle_created$/.test(eventType) || /^on_workflow_started$/.test(eventType)) {
      actRecentNewEntry.set(cid, Date.now());
      if (actRecentNewEntry.size > 400) actRecentNewEntry.delete(actRecentNewEntry.keys().next().value);
    }
    if (eventType === 'on_contact_tag_added' || eventType === 'on_contact_tag_deleted') {
      actRecentTagActs.set(cid, Date.now());
    }
    if (eventType === 'on_contact_field_updated') {
      actRecentFieldActs.set(cid, Date.now());
    }

    const actorId = p.userId !== undefined && p.userId !== null && String(p.userId).trim() ? String(p.userId).trim() : null;
    const actor = resolveActUser(actorId);
    const previoId = p.previousAssigneeUserId !== undefined && p.previousAssigneeUserId !== null && String(p.previousAssigneeUserId).trim() ? String(p.previousAssigneeUserId).trim() : null;
    const previo = resolveActUser(previoId);
    const nuevoId = isUnassign ? null : (p.assigneeUserId !== undefined && p.assigneeUserId !== null && String(p.assigneeUserId).trim() ? String(p.assigneeUserId).trim() : null);
    const nuevo = resolveActUser(nuevoId);

    const autoMatch = /_by_(.+)$/.exec(eventType);
    const source = String(p.source || '').trim();
    const auto = autoMatch ? autoMatch[1].replace(/_/g, ' ') : (source && source !== 'user' ? source : '');

    const tagId = p.tagId !== undefined && p.tagId !== null ? String(p.tagId) : null;
    const tagName = String(p.tagName || (tagId && actTagCache.get(tagId)) || '').trim();

    const lifecycleId = p.lifecycleId !== undefined && p.lifecycleId !== null ? String(p.lifecycleId) : null;
    const lifecycleName = (lifecycleId && actLifecycleCache.get(lifecycleId)) || '';
    const prevLifecycleId = p.previousLifecycleId !== undefined && p.previousLifecycleId !== null ? String(p.previousLifecycleId) : null;
    const prevLifecycleName = (prevLifecycleId && actLifecycleCache.get(prevLifecycleId)) || '';

    const contactFieldId = p.contactFieldId !== undefined && p.contactFieldId !== null ? String(p.contactFieldId) : null;
    const fieldMeta = contactFieldId ? actFieldCache.get(contactFieldId) : null;

    const collaborators = Array.isArray(p.collaboratorUserIds)
      ? p.collaboratorUserIds.map(colId => resolveActUser(String(colId)))
      : [];

    const commentRaw = activity.activityType === 'comment'
      ? String(p.comment?.text || p.comment || p.text || activity.text || '').trim().slice(0, 260)
      : '';

    const tsRaw = activity.timestamp || activity.createdAt;
    let tsMs = Date.now();
    if (typeof tsRaw === 'number') tsMs = tsRaw < 1e12 ? tsRaw * 1000 : tsRaw;
    else if (typeof tsRaw === 'string') tsMs = Date.parse(tsRaw) || Date.now();

    return {
      tipo: activity.type === 'call' ? 'llamada' : 'actividad',
      actId: activity.id ? String(activity.id) : '',
      contactId: cid,
      spaceId: String(spaceId || apiSession.spaceId || '384258'),
      activityType: String(activity.activityType || activity.type || ''),
      eventType,
      callEventType: String(activity.callEventType || p.callState || ''),
      traffic: String(activity.traffic || ''),
      contactName: cachedContact?.name || actDisplayName(c) || '',
      contactAssigneeId: cachedContact?.assigneeId || contactAssignee.id,
      contactAssigneeNombre: cachedContact?.assigneeName || contactAssignee.name,
      contactAssigneeIsBot: Boolean(cachedContact ? cachedContact.assigneeIsBot : contactAssignee.isBot),
      contactCollaborators: Array.isArray(c.collaboratorUserIds) ? c.collaboratorUserIds.map(String) : (cachedContact?.collaboratorIds || []),
      actorId: actor.id,
      actorNombre: actor.name || String(p.aiAgentName || '').trim(),
      actorIsBot: actor.isBot || Boolean(p.aiAgentName),
      aiAgentName: String(p.aiAgentName || '').trim(),
      previoId: previo.id,
      previoNombre: previo.name,
      previoIsBot: previo.isBot,
      nuevoId: nuevo.id,
      nuevoNombre: nuevo.name,
      nuevoIsBot: nuevo.isBot,
      collaborators,
      source,
      workflowName: String(p.workflowName || '').trim(),
      auto,
      tagId,
      tagName,
      lifecycleId,
      lifecycleName,
      prevLifecycleId,
      prevLifecycleName,
      contactFieldId,
      fieldName: fieldMeta?.name || String(p.contactFieldName || '').trim(),
      fieldValue: p.value !== undefined ? String(p.value) : '',
      category: String(p.category || '').trim(),
      summary: String(p.summary || '').trim(),
      snoozedTill: p.snoozedTill || null,
      commentText: commentRaw,
      isFlashActiveNow: Boolean(isFlashApartadorActive),
      ts: tsMs
    };
  }

  function scheduleActWsFieldOrTagCheck(payload, spaceId) {
    if (!payload || !payload.contactId || isFlashApartadorActive) return;
    const cid = String(payload.contactId).trim();
    const isTag = payload.type === 'contact_tag';
    const newEntryAt = actRecentNewEntry.get(cid) || 0;
    if (newEntryAt && Date.now() - newEntryAt < 15000) return;

    setTimeout(async () => {
      try {
        if (isFlashApartadorActive) return;
        const now = Date.now();
        if (isTag) {
          const recAt = actRecentTagActs.get(cid) || 0;
          if (now - recAt < 5000) return;
        } else {
          const recAt = actRecentFieldActs.get(cid) || 0;
          if (now - recAt < 5000) return;
        }

        const acct = refreshLoggedUserFromApp(false);
        const myUid = String(acct.id || '');
        const cached = actContactCache.get(cid);
        const isOpenHere = window.location.pathname.includes(`/inbox/${cid}`);

        if (!isOpenHere) {
          if (cached && cached.assigneeId && myUid && cached.assigneeId !== myUid && !cached.assigneeIsBot) return;
          if (!cached && teammateAssignedContactsMap.has(cid)) return;
          if (!cached && !isTag) return;
        }

        const lastLookup = actWsLookupTimes.get(cid) || 0;
        if (now - lastLookup < 6000) return;
        actWsLookupTimes.set(cid, now);

        const acts = await fetchActLatestChatActivities(cid, spaceId);
        const matched = (acts || []).filter(a => {
          if (a.id && actRecentTagActIds.has(String(a.id))) return false;
          const ts = Number(a.timestamp) < 1e12 ? Number(a.timestamp) * 1000 : Number(a.timestamp);
          if (Math.abs(now - ts) > 20000) return false;
          if (isTag) return /^on_contact_tag_(added|deleted)$/.test(a.eventType || '');
          return a.eventType === 'on_contact_field_updated';
        });
        if (!matched.length) return;

        const details = await fetchActContactDetails(cid, spaceId);
        for (const m of matched.slice(0, 3)) {
          if (m.id) {
            actRecentTagActIds.add(String(m.id));
            if (actRecentTagActIds.size > 400) actRecentTagActIds.delete(actRecentTagActIds.values().next().value);
          }
          const synthActivity = {
            ...m,
            contactId: cid,
            contact: details ? { firstName: details.name, assigneeUserId: details.assigneeId, assignee: { id: details.assigneeId, name: details.assigneeName } } : undefined
          };
          const normEv = buildNormalizedActivityObject(synthActivity, { contact: synthActivity.contact }, spaceId);
          if (normEv) {
            await enrichAndDispatchAccountActivity(normEv, spaceId);
          }
        }
      } catch (e) {}
    }, 1450);
  }

  let _actAuditInFlight = false;
  window.addEventListener('RADAR_AUDIT_MISSING_CONTACTS', async (e) => {
    if (_actAuditInFlight || isFlashApartadorActive) return;
    const ids = Array.isArray(e?.detail?.contactIds) ? e.detail.contactIds.slice(0, 12) : [];
    const targetSpace = String(e?.detail?.spaceId || apiSession.spaceId || '384258');
    if (ids.length === 0) return;
    _actAuditInFlight = true;
    try {
      const acct = refreshLoggedUserFromApp(false);
      for (const rawId of ids) {
        if (isFlashApartadorActive) break;
        const cid = String(rawId || '').trim();
        if (!cid) continue;
        const acts = await fetchActLatestChatActivities(cid, targetSpace);
        const targetAct = (acts || []).find(a =>
          a && a.type !== 'message' && /^on_(user_(?:un)?assigned|conversation_closed|contact_marked_done)(_|$)/.test(a.eventType || '')
        );
        if (!targetAct) continue;
        const det = await fetchActContactDetails(cid, targetSpace);
        const synthActivity = {
          ...targetAct,
          contactId: cid,
          contact: det ? { firstName: det.name, assigneeUserId: det.assigneeId, assignee: { id: det.assigneeId, name: det.assigneeName } } : undefined
        };
        const normEv = buildNormalizedActivityObject(synthActivity, { contact: synthActivity.contact }, targetSpace);
        if (normEv) {
          normEv.contactName = normEv.contactName || det?.name || '';
          await enrichAndDispatchAccountActivity(normEv, targetSpace);
        }
        await new Promise(r => setTimeout(r, 240));
      }
      if (!acct.id && !acct.name) refreshLoggedUserFromApp(true);
    } catch (err) {} finally {
      _actAuditInFlight = false;
    }
  });

  function handleIncomingSocketFrame(rawData) {
    // 🥇 MEJORA #3: Pre-filtro ultra-rápido en C++ (0.001ms) antes de JSON.parse
    // Descarta heartbeats ("2", "3", "pong"), eventos de presencia o recibos de lectura sin gastar CPU
    if (!rawData || typeof rawData !== 'string' || rawData.length < 20 || (!rawData.includes('OnChatActivity') && !rawData.includes('OnContactFieldUpdated'))) return;
    try {
      const parsed = JSON.parse(rawData);
      // Estructura de paquete Respond.io:
      // { channel: "events.384258", name: "PlatformEvent", data: { type: "OnChatActivity", module: "messages", payload: { chatActivity: ... } } }
      const eventData = parsed.data || parsed;
      const frameSpace = ((/events\.(\d+)$/.exec(parsed.channel || '') || [])[1]) || apiSession.spaceId || '384258';

      if (eventData?.type === 'OnContactFieldUpdated' || parsed.type === 'OnContactFieldUpdated') {
        if (eventData?.module === 'testAiAgent') return;
        const fp = eventData?.payload || parsed.payload || {};
        scheduleActWsFieldOrTagCheck(fp, frameSpace);
        return;
      }

      if (eventData?.type === 'OnChatActivity' || parsed.type === 'OnChatActivity') {
        const activity = eventData.payload?.chatActivity || eventData.chatActivity || parsed.payload?.chatActivity;
        if (!activity) return;

        if (activity.type === 'message') {
          const mCid = String(activity.contactId || activity.payload?.contactId || activity.conversationId || '').trim();
          const mContact = eventData.payload?.contact || activity.contact;
          if (mCid && mContact) {
            rememberActContact(mCid, mContact);
          }
        } else {
          const normEv = buildNormalizedActivityObject(activity, eventData.payload || parsed.payload, frameSpace);
          if (normEv) {
            enrichAndDispatchAccountActivity(normEv, frameSpace);
          }
        }

        // 🛡️ CACHÉ PRE-MENSAJE EN RAM (0ms) + GUARDIÁN ANTI-WORKFLOW 0ms POR SOCKET:
        const anyContactId = String(activity.contactId || activity.payload?.contactId || activity.conversationId || '');
        const actType = String(activity.type || '').toLowerCase();
        const actContactName = activity.contact?.firstName || activity.contact?.name || activity.sender?.name || '';
        const newAssigneeId = String(
          activity.payload?.assigneeUserId ||
          activity.payload?.userId ||
          activity.contact?.assigneeUserId ||
          activity.contact?.assignee?.id ||
          ''
        );
        const newAssigneeName = String(
          activity.payload?.assigneeName ||
          activity.contact?.assignee?.name ||
          activity.contact?.assigneeName ||
          ''
        ).toLowerCase();

        if (anyContactId) {
          const rawLifecycle =
            activity.contact?.lifecycle?.name ||
            activity.contact?.lifecycleStage ||
            activity.contact?.lifecycle ||
            activity.contact?.stage ||
            activity.payload?.lifecycle?.name ||
            activity.payload?.lifecycleStage ||
            activity.payload?.lifecycle ||
            activity.conversation?.lifecycle ||
            '';

          // A. Si el socket reporta "Conversation opened", "Lifecycle" o el primer evento de anuncio ("Unsupported Message" / Ad Click),
          // lanzar Pre-Auditoría ultraligera de GET /contact en 0ms para que cuando llegue la palabra "King"/"Secreto" ya esté resuelta en RAM (0ms).
          if ((actType.includes('open') && !actType.includes('reopen')) || actType === 'conversation_opened' || actType.includes('lifecycle')) {
            if (typeof rawLifecycle === 'string' && isForbiddenLifecycleStageBridge(rawLifecycle)) {
              teammateAssignedContactsMap.set(anyContactId, { id: newAssigneeId, name: `Lifecycle:${rawLifecycle}`, ts: Date.now() });
              processedTakeoverIds.add(anyContactId);
            } else {
              freshOpenedContactsMap.set(anyContactId, { ts: Date.now(), name: actContactName });
              if (isFlashApartadorActive) {
                prefetchContactAudit(anyContactId, apiSession.spaceId);
              }
            }
          } else if (actType.includes('close') || actType.includes('reopen') || actType.includes('unassign')) {
            freshOpenedContactsMap.delete(anyContactId);
            teammateAssignedContactsMap.set(anyContactId, { id: newAssigneeId, name: `Evento:${actType}`, ts: Date.now() });
            processedTakeoverIds.add(anyContactId);
          } else {
            if (actContactName && freshOpenedContactsMap.has(anyContactId) && !freshOpenedContactsMap.get(anyContactId).name) {
              freshOpenedContactsMap.get(anyContactId).name = actContactName;
            }
            // Si el Auto-Apartador está activo y llega cualquier actividad previa de un contacto aún no auditado (ej. clic en anuncio / tarjeta inicial),
            // pre-cargar GET /contact en segundo plano para tener su Lifecycle y fecha de creación listos en 0ms.
            if (isFlashApartadorActive && !processedTakeoverIds.has(anyContactId) && !teammateAssignedContactsMap.has(anyContactId)) {
              prefetchContactAudit(anyContactId, apiSession.spaceId);
            }
          }

          // B. Si el socket reporta asignación a Diego, Gabriela Moya, compañero o Lifecycle "Process", blindarlo en RAM en 0ms
          if (
            newAssigneeId === '1073785' ||
            newAssigneeName.includes('diego') ||
            newAssigneeName.includes('meredith') ||
            isTeammateCheck(newAssigneeName) ||
            (typeof rawLifecycle === 'string' && isForbiddenLifecycleStageBridge(rawLifecycle))
          ) {
            teammateAssignedContactsMap.set(anyContactId, { id: newAssigneeId, name: newAssigneeName || `Lifecycle:${rawLifecycle}`, ts: Date.now() });
            processedTakeoverIds.add(anyContactId);
          }
        }

        const claimedAt = anyContactId ? verifiedKingClaimTimestamps.get(anyContactId) : 0;
        if (anyContactId && claimedAt && (Date.now() - claimedAt < 15000)) {
          const myUid = String(apiSession.userId || '76248775');
          const isBotOrUnassignedTarget = isAiBotIdentityBridge(newAssigneeId, newAssigneeName, activity.payload?.assignee || activity.contact?.assignee);
          const isOtherHumanAssignee =
            (newAssigneeId && newAssigneeId !== myUid && !isBotOrUnassignedTarget) ||
            newAssigneeId === '1073785' ||
            newAssigneeName.includes('diego') ||
            newAssigneeName.includes('meredith') ||
            (newAssigneeId !== myUid && newAssigneeName.includes('daniela')) ||
            isTeammateCheck(newAssigneeName);

          // JAMÁS hacer ping-pong ni contra-atacar si fue asignado a otro asesor humano (Diego, Daniela en otra cuenta, o cualquier compañero)
          if (isOtherHumanAssignee) {
            console.log(`🛡️ [RespondRadar Anti-PingPong] Contacto ${anyContactId} asignado a humano (${newAssigneeName || newAssigneeId}). Cancelando olas de reasignación.`);
            verifiedKingClaimTimestamps.delete(anyContactId);
            teammateAssignedContactsMap.set(anyContactId, { id: newAssigneeId, name: newAssigneeName || 'Humano', ts: Date.now() });
          } else {
            const isWorkflowOrBotSteal =
              actType.includes('workflow') ||
              (actType.includes('assign') && isBotOrUnassignedTarget) ||
              (newAssigneeId && newAssigneeId !== myUid && isBotOrUnassignedTarget);

            // Comprobar si el chat está cerrado por auto-close antes de contra-atacar (solo si es el chat abierto)
            if (window.location.href.includes(anyContactId)) {
              const openView = document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [data-pw="conversation-view"], [class*="conversation-view"]');
              const openText = (openView ? (openView.textContent || '') : '').toLowerCase();
              if (
                openText.includes('conversation closed') ||
                openText.includes('closed by auto-close') ||
                openText.includes('conversación cerrada') ||
                openText.includes('auto-close') ||
                openText.includes('reopened')
              ) {
                return;
              }
            }

            if (isWorkflowOrBotSteal) {
              const nowRe = Date.now();
              const lastRe = recentReassigns.get(`wf_${anyContactId}`) || 0;
              if (nowRe - lastRe > 120) {
                recentReassigns.set(`wf_${anyContactId}`, nowRe);
                console.log(`🛡️ [RespondRadar Socket Anti-Workflow 0ms] Detectada interferencia de Workflow/Bot en King ${anyContactId}. Re-afirmando asignación en 0ms...`);
                originalFetch(`https://app.respond.io/api/v2/contact/${anyContactId}/assign`, {
                  method: 'PUT',
                  headers: getFastApiHeaders(),
                  credentials: 'include',
                  priority: 'high',
                  keepalive: true,
                  body: getFastAssignBody(myUid)
                }).catch(() => {});
                triggerCapturedTakeoverApiBridge(anyContactId, apiSession.spaceId);
              }
            }
          }
        }

        // ⚡ Notificar mensajes salientes (DESACTIVADO automáticamente mientras corre el Auto-Apartador Flash)
        if (!isFlashApartadorActive && activity.traffic === 'outgoing' && activity.type === 'message') {
          const outContactId = activity.contactId || activity.payload?.contactId || activity.conversationId;
          if (outContactId) {
            const outText = activity.payload?.message?.text || activity.payload?.message?.content || activity.text || '';
            window.dispatchEvent(new CustomEvent('RADAR_SOCKET_CHAT_ACTIVITY', {
              detail: {
                traffic: 'outgoing',
                contactId: String(outContactId),
                text: outText,
                createdAt: activity.createdAt || activity.payload?.message?.createdAt || new Date().toISOString(),
                spaceId: apiSession.spaceId || '384258'
              }
            }));

            // 🛡️ Blindaje por Frase Clave: Si Daniela envió su frase, reclamar el lead automáticamente
            if (matchesTrackingPhraseBridge(outText)) {
              console.log(`🛡️ [RespondRadar Phrase Tracker 0ms] ¡Frase de Dey enviada en chat ${outContactId}! Blindando lead...`);
              window.dispatchEvent(new CustomEvent('RADAR_PHRASE_MATCH_DETECTED', {
                detail: {
                  conversationId: String(outContactId),
                  name: activity.contact?.name || `Lead #${outContactId}`,
                  text: outText,
                  traffic: 'outgoing'
                }
              }));
            }
          }
        }

        // Verificar si es un mensaje entrante nuevo
        if (activity.traffic === 'incoming' && activity.type === 'message') {
          const rawText = (activity.payload?.message?.text || activity.payload?.message?.content || activity.text || '').toLowerCase().trim();
          const contactId = activity.contactId || activity.payload?.contactId || activity.conversationId;
          const contactChannelId = activity.contactChannelId;
          const channel = activity.payload?.channel || activity.channel;
          const cachedFresh = contactId ? freshOpenedContactsMap.get(String(contactId)) : null;
          const contactName = activity.contact?.name || activity.contact?.firstName || activity.sender?.name || cachedFresh?.name || `Lead #${contactId}`;

          // -------------------------------------------------------------------
          // ⚡ RASTREO REAL-TIME DE LEADS APARTADOS VÍA WEBSOCKET (0ms)
          // Se pausa automáticamente cuando el Auto-Apartador Flash está activo
          // para dedicar el 100% de prioridad al apartado de Kings sin interferencias
          // -------------------------------------------------------------------
          if (!isFlashApartadorActive && contactId) {
            let msgText = activity.payload?.message?.text || activity.payload?.message?.content || activity.text || activity.payload?.text || '';
            if (!msgText) {
              const mType = activity.messageType || activity.payload?.message?.type || activity.payload?.type || '';
              if (mType === 'audio' || mType === 'voice') msgText = '🎤 [Nota de voz]';
              else if (mType === 'image' || mType === 'photo') msgText = '📷 [Foto]';
              else if (mType === 'video') msgText = '🎥 [Video]';
              else if (mType === 'document' || mType === 'file') msgText = '📎 [Archivo adjunto]';
              else if (mType === 'sticker') msgText = '✨ [Sticker]';
              else msgText = '💬 [Nuevo mensaje]';
            }
            const msgCreatedAt = activity.createdAt || activity.payload?.message?.createdAt || activity.timestamp || new Date().toISOString();
            const msgMs = parseTimestampMs(msgCreatedAt) || 0;
            const isFreshSocketMsg = !msgMs || (Date.now() - msgMs <= 15 * 60 * 1000);

            if (isFreshSocketMsg) {
              window.dispatchEvent(new CustomEvent('RADAR_SOCKET_CHAT_ACTIVITY', {
                detail: {
                  traffic: 'incoming',
                  contactId: String(contactId),
                  text: msgText,
                  name: contactName,
                  createdAt: msgCreatedAt,
                  spaceId: apiSession.spaceId || '384258'
                }
              }));

              // 🛡️ Blindaje por Frase Clave: Si el lead citó o respondió con la frase de Dey
              if (matchesTrackingPhraseBridge(msgText)) {
                console.log(`🛡️ [RespondRadar Phrase Tracker 0ms] ¡Frase de Dey recibida en chat ${contactId}! Blindando lead...`);
                window.dispatchEvent(new CustomEvent('RADAR_PHRASE_MATCH_DETECTED', {
                  detail: {
                    conversationId: String(contactId),
                    name: contactName,
                    text: msgText,
                    traffic: 'incoming'
                  }
                }));
              }
            }
          }

          // Validar coincidencia de disparadores de campaña (King, Rey, Secreto y palabras configuradas)
          const isKingMatch = isFlashTriggerMatchBridge(rawText);

          if (isKingMatch && contactId) {
            console.log(`👑 [RespondRadar Socket 0ms] ¡LEAD DE CAMPAÑA DETECTADO! Contacto ID: ${contactId} | Nombre: "${contactName}" | Texto: "${rawText}"`);

            // -------------------------------------------------------------------
            // FILTROS DE SEGURIDAD ESTRICTA: Anti-Robo de Compañeros y Anti-Historial
            // -------------------------------------------------------------------
            const myUserId = String(apiSession.userId || '76248775');
            const contactAssigneeId = String(
              activity.contact?.assigneeUserId ||
              activity.contact?.assignee?.id ||
              activity.conversation?.assigneeUserId ||
              activity.conversation?.assignee?.id ||
              activity.payload?.conversation?.assigneeUserId ||
              activity.payload?.conversation?.assignee?.id ||
              ''
            );
            const assigneeObjName = (
              activity.contact?.assignee?.name ||
              activity.contact?.assigneeName ||
              activity.conversation?.assignee?.name ||
              activity.conversation?.assigneeName ||
              activity.payload?.conversation?.assignee?.name ||
              ''
            ).toLowerCase().trim();

            // 0. REGLA CACHÉ RAM 0ms: Si un evento de socket previo ya marcó este contacto como de Diego o compañero
            if (teammateAssignedContactsMap.has(String(contactId))) {
              const tmCached = teammateAssignedContactsMap.get(String(contactId));
              console.log(`🛡️ [RespondRadar Socket RAM 0ms] OMITIDO: Contacto ${contactId} pertenece a compañero/Diego en caché de socket ("${tmCached?.name || tmCached?.id}").`);
              return;
            }

            // 1. REGLA ESTRICTA MÁXIMA: Diego Tacuri (ID: 1073785) - ¡PROHIBIDO TOCAR!
            if (
              contactAssigneeId === '1073785' ||
              assigneeObjName.includes('diego tacuri') ||
              assigneeObjName.includes('diego') ||
              assigneeObjName.includes('dutandiego') ||
              assigneeObjName.includes('tacuri')
            ) {
              console.log(`🛡️ [RespondRadar Socket] OMITIDO: Contacto ${contactId} pertenece a Diego Tacuri (ID: 1073785). ¡PROHIBIDO!`);
              return;
            }

            // 2. REGLA ESTRICTA DE COMPAÑERO: Si el cesionario coincide con algún compañero humano de la lista
            if (isTeammateCheck(assigneeObjName)) {
              console.log(`🛡️ [RespondRadar Socket] OMITIDO: Contacto ${contactId} (${contactName}) ya pertenece al compañero "${assigneeObjName}". ¡PROHIBIDO!`);
              return;
            }

            // 3. REGLA UNIVERSAL: Si contactAssigneeId está asignado a CUALQUIER persona que NO sea Daniela ni Sales Agent
            const isBotOrSales = (
              assigneeObjName.includes('sales agent') ||
              assigneeObjName.includes('sales_agent') ||
              assigneeObjName.includes('sales') ||
              assigneeObjName.includes('bot') ||
              assigneeObjName.includes('agent')
            );
            const hasAssigneeId = contactAssigneeId && contactAssigneeId !== '0' && contactAssigneeId !== 'null' && contactAssigneeId !== 'undefined';
            const hasAssigneeName = assigneeObjName && !assigneeObjName.includes('sin asignar') && !assigneeObjName.includes('unassigned');
            const isUnassigned = (!hasAssigneeId && !hasAssigneeName) || assigneeObjName.includes('sin asignar') || assigneeObjName.includes('unassigned');
            const isMineAlready = (contactAssigneeId === myUserId || isSelfIdentityBridge(assigneeObjName));

            // Si ya es nuestro, evitar reenviar saludo duplicado
            if (isMineAlready) {
              console.log(`🛡️ [RespondRadar Socket] OMITIDO: Contacto ${contactId} ya está asignado a nuestra sesión (${apiSession.userName || myUserId}). Evitando saludo duplicado.`);
              return;
            }

            // Si NO está sin asignar y NO es bot/sales agent -> ES OTRO ASESOR HUMANO (cualquiera) -> PROHIBIDO TOCAR
            if (!isUnassigned && !isBotOrSales) {
              console.log(`🛡️ [RespondRadar Socket] OMITIDO: Contacto ${contactId} (${contactName}) asignado a asesor humano ("${assigneeObjName || contactAssigneeId}"). ¡PROHIBIDO ROBAR!`);
              return;
            }

            // 3.1 REGLA ESTRICTA DE LIFECYCLE STAGE (Ej. "✅ Process" de Gabriela Moya / compañeros)
            const socketLifecycle =
              activity.contact?.lifecycle?.name ||
              activity.contact?.lifecycleStage ||
              activity.contact?.lifecycle ||
              activity.contact?.stage ||
              activity.conversation?.lifecycle ||
              '';
            if (typeof socketLifecycle === 'string' && isForbiddenLifecycleStageBridge(socketLifecycle)) {
              console.log(`🛡️ [RespondRadar Socket] OMITIDO: Contacto ${contactId} (${contactName}) está en Lifecycle Stage "${socketLifecycle}" (NO es New Lead). ¡PROHIBIDO TOCAR!`);
              processedTakeoverIds.add(String(contactId));
              return;
            }

            // 3.2 REGLA ESTRICTA DE CONVERSACIONES CERRADAS PREVIAS (Anti-Robo de Contactos Reciclados)
            const convoStatus = (
              activity.conversation?.status ||
              activity.payload?.conversation?.status ||
              activity.contact?.conversationStatus ||
              activity.status ||
              ''
            ).toLowerCase();
            const hasClosedIndicator =
              convoStatus === 'closed' ||
              activity.conversation?.closedAt ||
              activity.payload?.conversation?.closedAt ||
              (activity.contact?.conversationsCount && activity.contact.conversationsCount > 1) ||
              (activity.contact?.conversationCount && activity.contact.conversationCount > 1);

            if (hasClosedIndicator) {
              console.log(`🛡️ [RespondRadar Socket] OMITIDO: Contacto ${contactId} (${contactName}) tiene conversación cerrada previa. Pertenece al asesor anterior.`);
              processedTakeoverIds.add(String(contactId));
              return;
            }

            // 4. Verificar que el mensaje recibido sea reciente (enviado en los últimos 15 minutos)
            const msgTimestamp = activity.createdAt || activity.payload?.message?.createdAt;
            if (msgTimestamp) {
              const msgMs = parseTimestampMs(msgTimestamp);
              if (msgMs) {
                const msgAgeMinutes = (Date.now() - msgMs) / (1000 * 60);
                if (msgAgeMinutes > 15 && msgAgeMinutes < 525600) {
                  console.log(`🛡️ [RespondRadar Socket] OMITIDO: Mensaje recibido en socket es antiguo (${msgAgeMinutes.toFixed(1)} min).`);
                  processedTakeoverIds.add(String(contactId));
                  return;
                }
              }
            }

            // 5. Comprobar si el contacto es reciclado/antiguo confirmado (> 15 minutos):
            // 🔒 REGLA ESTRICTA: Si el contacto fue creado hace más de 15 minutos, NUNCA es un lead nuevo virgen.
            // JAMÁS enviarlo al rescate DOM (para no tocar leads antiguos de Gabriela Moya cerrados por auto-close).
            const contactCreatedAt = activity.contact?.createdAt || activity.payload?.contact?.createdAt || activity.conversation?.createdAt;
            if (contactCreatedAt) {
              const createdMs = parseTimestampMs(contactCreatedAt);
              if (createdMs) {
                const contactAgeMinutes = (Date.now() - createdMs) / (1000 * 60);
                if (contactAgeMinutes > 15 && contactAgeMinutes < 525600) {
                  console.log(`🛡️ [RespondRadar Socket] BLOQUEADO PERMANENTE: Contacto "${contactName}" (${contactId}) fue creado hace ${contactAgeMinutes.toFixed(0)} min (contacto antiguo/reciclado). ¡PROHIBIDO TOCAR!`);
                  processedTakeoverIds.add(String(contactId));
                  return;
                }
              }
            }

            // 6. Verificación instantánea en el DOM del Sidebar y Chat Abierto (0ms en RAM, sin reflow)
            const cIdStr = String(contactId);

            // 6.1 Si el chat actualmente abierto en pantalla corresponde a este contacto:
            if (window.location.href.includes(cIdStr)) {
              const openView = document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [data-pw="conversation-view"], [class*="conversation-view"]');
              const openText = (openView ? (openView.textContent || '') : '').toLowerCase();

              // Verificar Lifecycle Stage en la cabecera del chat abierto (ej. "✅ Process")
              const headerEl = document.querySelector('[data-pw="conversation-header"], [class*="conversation-view"] header, [class*="chat-header"], [class*="conversation-header"]');
              const headerChips = headerEl ? Array.from(headerEl.querySelectorAll('.lifecycle-variant, [class*="lifecycle"], .v-chip, [class*="chip"], button')) : [];
              for (const hc of headerChips) {
                const hTxt = (hc.textContent || '').trim().toLowerCase();
                if (/\b(?:process|proceso|assigned|asignado|customer|cliente|follow|offer|booked|lost|vip|fu)\b/i.test(hTxt) && !hTxt.includes('new lead')) {
                  console.log(`🛡️ [RespondRadar Socket Turbo] OMITIDO: El contacto ${cIdStr} (${contactName}) tiene Lifecycle "${hTxt}" en cabecera. ¡PROHIBIDO!`);
                  processedTakeoverIds.add(cIdStr);
                  return;
                }
              }

              if (
                openText.includes('assigned to meredith') ||
                openText.includes('asignado a meredith') ||
                openText.includes('meredith') ||
                openText.includes('diego') ||
                isTeammateCheck(openText)
              ) {
                console.log(`🛡️ [RespondRadar Socket Turbo] OMITIDO: El contacto ${cIdStr} (${contactName}) en pantalla pertenece a compañero o Diego. ¡PROHIBIDO!`);
                processedTakeoverIds.add(cIdStr);
                return;
              }

              const isOpenChatClosed = openText.includes('conversation closed') ||
                openText.includes('closed by auto-close') ||
                openText.includes('conversación cerrada') ||
                openText.includes('conversacion cerrada') ||
                openText.includes('auto-close') ||
                openText.includes('reopened');

              if (isOpenChatClosed) {
                console.log(`🛡️ [RespondRadar Socket Turbo] OMITIDO: El contacto ${cIdStr} (${contactName}) está cerrado por auto-close en pantalla. ¡PROHIBIDO ASIGNAR O TAKEOVER!`);
                processedTakeoverIds.add(cIdStr);
                return;
              }
            }

            const rawCards = Array.from(document.querySelectorAll('a.conversation-list--item, [data-pw="link-convo-item"]'));
            const matchingCard = rawCards.find(c => {
              const href = c.getAttribute('href') || '';
              return href.includes(`/${cIdStr}`) || (c.dataset && c.dataset.id === cIdStr);
            });
            if (matchingCard) {
              const cardText = (matchingCard.textContent || '').toLowerCase();
              const assigneeEl = matchingCard.querySelector('[data-pw="messages-conversation-item-assignee"]');
              const assigneeAttrs = assigneeEl ? `${assigneeEl.getAttribute('title') || ''} ${assigneeEl.getAttribute('aria-label') || ''} ${assigneeEl.textContent || ''}`.toLowerCase() : '';

              // Verificar chip de Lifecycle Stage en la tarjeta del sidebar (ej. "✅ Process")
              const stageChips = matchingCard.querySelectorAll('.lifecycle-variant, [class*="lifecycle"], .v-chip, [class*="chip"]');
              for (const sc of stageChips) {
                if (sc.classList?.contains('radar-chat-badge')) continue;
                const scText = (sc.textContent || '').trim().toLowerCase();
                if (/\b(?:process|proceso|assigned|asignado|customer|cliente|follow|offer|booked|lost|vip|fu)\b/i.test(scText) && !scText.includes('new lead')) {
                  console.log(`🛡️ [RespondRadar Socket Turbo] OMITIDO: Tarjeta en sidebar tiene Lifecycle Stage "${scText}" (${contactName}). ¡PROHIBIDO!`);
                  processedTakeoverIds.add(cIdStr);
                  return;
                }
              }

              if (
                assigneeAttrs.includes('diego') ||
                assigneeAttrs.includes('dutandiego') ||
                assigneeAttrs.includes('1073785') ||
                cardText.includes('diego')
              ) {
                console.log(`🛡️ [RespondRadar Socket Turbo] OMITIDO: Tarjeta en sidebar pertenece a Diego Tacuri (${contactName}). ¡PROHIBIDO!`);
                processedTakeoverIds.add(cIdStr);
                return;
              }

              if (isTeammateCheck(assigneeAttrs) || isTeammateCheck(cardText) || assigneeAttrs.includes('meredith') || cardText.includes('meredith')) {
                console.log(`🛡️ [RespondRadar Socket Turbo] OMITIDO: Tarjeta en sidebar pertenece a compañero (${contactName}). ¡PROHIBIDO!`);
                processedTakeoverIds.add(cIdStr);
                return;
              }

              // Si la tarjeta indica mensaje saliente previo (↗) o conversación cerrada
              const hasOutgoingArrow = matchingCard.querySelector('[class*="outgoing"], [class*="arrow-up-right"]') || cardText.includes('↗') || cardText.includes('tú:') || cardText.includes('you:');
              if (
                hasOutgoingArrow ||
                cardText.includes('conversation closed') ||
                cardText.includes('conversación cerrada') ||
                cardText.includes('auto-close')
              ) {
                console.log(`🛡️ [RespondRadar Socket Turbo] OMITIDO: Tarjeta en sidebar tiene respuestas salientes o está cerrada (${contactName}).`);
                processedTakeoverIds.add(cIdStr);
                return;
              }
            }

            // -------------------------------------------------------------------
            // 🚀 MODO TURBO SEGURO: Auditoría Paralela Primero -> Disparo Simultáneo Asignación + Saludo
            // -------------------------------------------------------------------
            if (isTurboApiAllowedForMode() && !processedTakeoverIds.has(cIdStr)) {
              // 🔒 Candado Atómico Multi-Pestaña: Si otra pestaña abierta ya lo tomó, abortar de inmediato
              if (!tryAcquireCrossTabKingLock(cIdStr)) {
                console.log(`🛡️ [RespondRadar Multi-Pestaña] Contacto ${cIdStr} (${contactName}) ya fue reclamado por otra pestaña abierta. Bloqueando saludo duplicado.`);
                processedTakeoverIds.add(cIdStr);
                return;
              }

              processedTakeoverIds.add(cIdStr);
              const tSocketStart = performance.now();

              // 🔒 CANDADO INMEDIATO DE DOBLE ENVÍO A FLASH_APARTADOR (T = 0ms)
              // Bloquea al DOM antes de que comience cualquier petición HTTP
              window.dispatchEvent(new CustomEvent('RADAR_TURBO_LOCK_CONTACT', {
                detail: { conversationId: cIdStr, name: contactName }
              }));

              console.log(`🚀 [RespondRadar Socket TURBO] ¡Candidato King detectado! Verificando virginidad 100% en API antes de asignar/saludar a "${contactName}" (${contactId})...`);

              executeApiFlashTakeover({
                conversationId: contactId,
                name: contactName,
                contactChannelId,
                channel,
                spaceId: apiSession.spaceId,
                greetingText: currentFlashGreeting || DEFAULT_FLASH_GREETING,
                fastPath: true
              }).then((result) => {
                const durationMs = Math.max(1, Math.round(performance.now() - tSocketStart));
                const finalLeadName = (result && result.name && !result.name.startsWith('Lead #')) ? result.name : contactName;
                if (result && result.ok) {
                  console.log(`⚡ [RespondRadar Socket TURBO] ¡Capturado con éxito en ${durationMs}ms! "${finalLeadName}" (${contactId})`);
                  window.dispatchEvent(new CustomEvent('RADAR_TURBO_KING_APARTADO_SUCCESS', {
                    detail: {
                      conversationId: String(contactId),
                      name: finalLeadName,
                      text: rawText,
                      contactChannelId,
                      channel,
                      durationMs,
                      result
                    }
                  }));
                } else {
                  console.warn(`🛡️ [RespondRadar Turbo] Bloqueado por seguridad para ${cIdStr} (${result?.error || 'no elegible'}).`);
                  // 🔒 REGLA DE ORO: Si fue rechazado por seguridad (compañero, Process, cerrado, antiguo),
                  // MANTENER BLOQUEADO en processedTakeoverIds y JAMÁS enviarlo al escáner DOM.
                }
              }).catch(() => {
              });
            } else if (!isTurboApiAllowedForMode()) {
              // Si está en Modo Humano o inactivo, notificar al escáner DOM/Humano tradicional
              window.dispatchEvent(new CustomEvent('RADAR_SOCKET_KING_DETECTED', {
                detail: { contactId, name: contactName, text: rawText, contactChannelId, channel }
              }));
            }
          }
        }
      }
    } catch (e) { }
  }

  // -------------------------------------------------------------------------
  // Despachador Flash con Blindaje Total (Auditoría Previa 100% + Disparo Simultáneo Asignación/Saludo)
  // -------------------------------------------------------------------------

  async function executeApiFlashTakeover({ conversationId, name, contactChannelId, channel, spaceId, greetingText, skipMessage = false, fastPath = false }) {
    if (!conversationId) {
      return { ok: false, error: 'Falta conversationId' };
    }

    const cIdStr = String(conversationId);
    processedTakeoverIds.add(cIdStr);

    const targetSpace = spaceId || apiSession.spaceId || '384258';
    const GREETING = greetingText || currentFlashGreeting || DEFAULT_FLASH_GREETING;
    const userId = Number(apiSession.userId || '76248775');
    const headers = getFastApiHeaders(targetSpace);
    const assignUrl = `https://app.respond.io/api/v2/contact/${cIdStr}/assign`;
    const assignBodyStr = getFastAssignBody(userId);

    let dynamicChannelId = contactChannelId;
    let resolvedContactName = name || `Lead #${cIdStr}`;
    let cAssigneeId = '';
    let isBot = false;
    let contactData = null;

    // 🛡️ PASO 1 (AUDITORÍA ULTRA-RÁPIDA ANTES DE TOCAR EL CHAT):
    // 1. Leemos primero GET /contact (que ya viene pre-cargado en RAM desde "Conversation opened" / clic en anuncio, o tarda ~250ms solo).
    // 2. En GET /contact verificamos: Lifecycle Stage (bloqueo inmediato de "Process"), dueño actual (Gabriela Moya, Diego, etc.) y fecha exacta de creación (createdAt).
    // 3. Si el contacto nació en Respond.io hace menos de 2 minutos (< 120s) y está en New Lead / sin etapa, es físicamente imposible que tenga un auto-close de días atrás -> ¡Disparo inmediato sin esperar el lento GET /conversations!
    // 4. Solo si el contacto tiene más de 2 minutos (entre 2 y 15 min) o no trae fecha de creación, consultamos GET /conversations por seguridad adicional.
    try {
      contactData = await prefetchContactAudit(cIdStr, targetSpace);

      const KNOWN_BOT_IDS = KNOWN_BOT_IDS_BRIDGE;

      // Si no se pudo obtener contactData, abortar por seguridad (fail-closed)
      if (!contactData) {
        console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: No se pudo verificar GET /contact para ${cIdStr}. Abortando por seguridad.`);
        return { ok: false, error: 'No se pudo verificar contacto', isClosedLead: true, name: resolvedContactName };
      }

      // Extraer el nombre real del contacto (ej. "Manuel") para mostrarlo en el HUD y Toast
      const realName = contactData.firstName || contactData.name || [contactData.firstName, contactData.lastName].filter(Boolean).join(' ').trim();
      if (realName) {
        resolvedContactName = realName;
      }

      if (!dynamicChannelId && Array.isArray(contactData.channels) && contactData.channels.length > 0) {
        dynamicChannelId = contactData.channels[0].id || contactData.channels[0].contactChannelId;
      }

      const activeConv = contactData.activeConversation || contactData.conversation || {};

      // 🔒 1. CANDADO INFRANQUEABLE DE LIFECYCLE STAGE (Ej. "✅ Process" de Gabriela Moya):
      // Un lead virgen SIEMPRE tiene Lifecycle vacío o "New Lead". Si dice "Process", "Assigned", "Customer", etc., ¡PROHIBIDO TOCAR!
      const contactLifecycle =
        contactData.lifecycle?.name ||
        contactData.lifecycle?.stage ||
        contactData.lifecycleStage ||
        contactData.lifecycle ||
        contactData.stage ||
        contactData.lifecycleName ||
        activeConv.lifecycle?.name ||
        activeConv.lifecycleStage ||
        activeConv.lifecycle ||
        '';

      if (typeof contactLifecycle === 'string' && isForbiddenLifecycleStageBridge(contactLifecycle)) {
        console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: El contacto "${resolvedContactName}" (${cIdStr}) tiene Lifecycle Stage "${contactLifecycle}" (NO es New Lead). ¡PROHIBIDO TOCAR!`);
        teammateAssignedContactsMap.set(cIdStr, { id: '', name: `Lifecycle:${contactLifecycle}`, ts: Date.now() });
        return { ok: false, error: `Lifecycle Stage prohibido (${contactLifecycle})`, isClosedLead: true, name: resolvedContactName };
      }

      const assigneeObj = contactData.assignee || {};
      cAssigneeId = String(contactData.assigneeUserId || assigneeObj.id || contactData.assigneeId || '');
      const cAssigneeName = [
        assigneeObj.displayName || '',
        assigneeObj.name || '',
        assigneeObj.firstName || '',
        assigneeObj.lastName || '',
        contactData.assigneeName || '',
        assigneeObj.email || ''
      ].join(' ').toLowerCase().trim();

      const activeConvAssignee = activeConv.assignee || {};
      const activeConvAssigneeName = [
        activeConvAssignee.displayName || '',
        activeConvAssignee.name || '',
        activeConv.assigneeName || '',
        activeConvAssignee.email || ''
      ].join(' ').toLowerCase().trim();
      const activeConvAssigneeId = String(activeConv.assigneeUserId || activeConvAssignee.id || '');

      // 🔒 2. Diego Tacuri (ID 1073785 o nombre) - ¡ESTRICTAMENTE PROHIBIDO!
      if (
        cAssigneeId === '1073785' ||
        activeConvAssigneeId === '1073785' ||
        cAssigneeName.includes('diego tacuri') ||
        cAssigneeName.includes('diego tacu') ||
        cAssigneeName.includes('dutandiego') ||
        activeConvAssigneeName.includes('diego') ||
        /\bdiego\b/i.test(cAssigneeName) ||
        /\bdiego\b/i.test(activeConvAssigneeName)
      ) {
        console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: El contacto ${cIdStr} pertenece a Diego Tacuri (ID: 1073785). ¡INTACTO!`);
        return { ok: false, error: 'Pertenece a Diego Tacuri', isClosedLead: true, name: resolvedContactName };
      }

      // 🔒 3. Cualquier compañero del equipo humano protegido (Gabriela Moya, Meredith, Claudia, Sole, Dorian, etc.)
      if (
        (cAssigneeName && isTeammateCheck(cAssigneeName)) ||
        (activeConvAssigneeName && isTeammateCheck(activeConvAssigneeName)) ||
        cAssigneeName.includes('meredith') ||
        activeConvAssigneeName.includes('meredith') ||
        cAssigneeName.includes('gabriela') ||
        activeConvAssigneeName.includes('gabriela') ||
        cAssigneeName.includes('moya') ||
        activeConvAssigneeName.includes('moya')
      ) {
        const tm = cAssigneeName || activeConvAssigneeName || 'Compañero';
        console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: El contacto ${cIdStr} pertenece a compañero "${tm}". ¡INTACTO!`);
        return { ok: false, error: `Pertenece a compañero ${tm}`, isClosedLead: true, name: resolvedContactName };
      }

      // 🔒 4. Ya está asignado al asesor activo
      const isMineAlready = (cAssigneeId === String(userId) || isSelfIdentityBridge(cAssigneeName));
      if (isMineAlready) {
        console.log(`🛡️ [RespondRadar API Turbo] Contacto ${cIdStr} ya está asignado a ${apiSession.userName || userId}. Evitando envío repetido.`);
        return { ok: true, alreadyMine: true, name: resolvedContactName };
      }

      // 🔒 5. Identificar si es un Bot / Sales Agent / Agente IA / Sin Asignar
      isBot = isAiBotIdentityBridge(cAssigneeId, cAssigneeName, assigneeObj);

      if (cAssigneeId && !KNOWN_BOT_IDS.includes(cAssigneeId) && cAssigneeId !== String(userId) && !isBot) {
        console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Contacto ${cIdStr} asignado a asesor humano ajeno (ID: ${cAssigneeId}, Nombre: "${cAssigneeName}"). ¡INTACTO!`);
        return { ok: false, error: 'Asignado a otro asesor', isClosedLead: true, name: resolvedContactName };
      }

      // 🔒 6. Verificar antigüedad exacta de creación del contacto en Respond.io
      let isConfirmedNewlyBornUnder2Min = false;
      const cCreated = contactData.createdAt || contactData.created_at || contactData.createdDate || contactData.firstSeen;
      if (cCreated) {
        const createdMs = parseTimestampMs(cCreated);
        if (createdMs) {
          const contactAgeMin = (Date.now() - createdMs) / 60000;
          if (contactAgeMin > 15 && contactAgeMin < 525600) {
            console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO PERMANENTE: Contacto "${resolvedContactName}" (${cIdStr}) fue creado hace ${contactAgeMin.toFixed(0)} min (NO es virgen). ¡INTACTO!`);
            return { ok: false, error: 'Contacto antiguo no virgen', isClosedLead: true, name: resolvedContactName };
          }
          if (contactAgeMin >= -1 && contactAgeMin <= 2) {
            isConfirmedNewlyBornUnder2Min = true;
          }
        }
      }

      // 🔒 7. Historial de conversaciones previas o cerradas en contactData
      const convCount = contactData.conversationsCount || contactData.conversationCount || 0;
      if (
        convCount > 1 ||
        activeConv.status === 'closed' ||
        activeConv.closedAt ||
        (Array.isArray(contactData.conversations) && contactData.conversations.some(cv => cv.status === 'closed' || cv.closedAt || cv.isClosed))
      ) {
        console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: El contacto "${resolvedContactName}" (${cIdStr}) tiene conversaciones cerradas previas en contactData. ¡INTACTO!`);
        return { ok: false, error: 'Tiene conversaciones previas', isClosedLead: true, name: resolvedContactName };
      }

      // 🔒 8. Si el contacto NO acaba de nacer hace < 2 minutos, auditamos también /conversations antes de tocarlo:
      if (!isConfirmedNewlyBornUnder2Min) {
        const convsJson = await prefetchConvsAudit(cIdStr, targetSpace);
        const convList = convsJson?.data || convsJson?.conversations || (Array.isArray(convsJson) ? convsJson : []);
        if (Array.isArray(convList) && convList.length > 0) {
          if (convList.length > 1) {
            console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Contacto "${resolvedContactName}" (${cIdStr}) tiene ${convList.length} conversaciones en historial. ¡INTACTO!`);
            return { ok: false, error: 'Múltiples conversaciones previas', isClosedLead: true, name: resolvedContactName };
          }

          for (const cv of convList) {
            const cvStatus = String(cv.status || '').toLowerCase();
            if (cvStatus === 'closed' || cv.closedAt || cv.isClosed || cv.closeReason || cv.closedBy) {
              console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Conversación cerrada previa detectada en /conversations para "${resolvedContactName}" (${cIdStr}). ¡INTACTO!`);
              return { ok: false, error: 'Conversación cerrada previa en historial', isClosedLead: true, name: resolvedContactName };
            }

            const cvLifecycle = cv.lifecycle?.name || cv.lifecycleStage || cv.lifecycle || '';
            if (typeof cvLifecycle === 'string' && isForbiddenLifecycleStageBridge(cvLifecycle)) {
              console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Conversación en Lifecycle "${cvLifecycle}" para "${resolvedContactName}" (${cIdStr}). ¡INTACTO!`);
              return { ok: false, error: `Conversación en Lifecycle ${cvLifecycle}`, isClosedLead: true, name: resolvedContactName };
            }

            const cvCreated = cv.createdAt || cv.created_at || cv.openedAt;
            if (cvCreated) {
              const cvMs = parseTimestampMs(cvCreated);
              if (cvMs) {
                const cvAgeMin = (Date.now() - cvMs) / 60000;
                if (cvAgeMin > 15 && cvAgeMin < 525600) {
                  console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Conversación de "${resolvedContactName}" (${cIdStr}) abierta hace ${cvAgeMin.toFixed(0)} min. ¡INTACTO!`);
                  return { ok: false, error: 'Conversación antigua (>15 min)', isClosedLead: true, name: resolvedContactName };
                }
              }
            }

            const cvAssignee = cv.assignee || {};
            const cvName = [
              cvAssignee.displayName || '',
              cvAssignee.name || '',
              cv.assigneeName || '',
              cvAssignee.email || ''
            ].join(' ').toLowerCase().trim();
            const cvId = String(cv.assigneeUserId || cvAssignee.id || '');

            if (cvId === '1073785' || cvName.includes('diego') || /\bdiego\b/i.test(cvName)) {
              console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Conversación de "${resolvedContactName}" (${cIdStr}) pertenece a Diego Tacuri. ¡INTACTO!`);
              return { ok: false, error: 'Pertenece a Diego Tacuri', isClosedLead: true, name: resolvedContactName };
            }
            if ((cvName && isTeammateCheck(cvName)) || cvName.includes('meredith') || cvName.includes('gabriela') || cvName.includes('moya')) {
              console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Conversación de "${resolvedContactName}" (${cIdStr}) asignada a compañero "${cvName}". ¡INTACTO!`);
              return { ok: false, error: `Conversación asignada a compañero ${cvName}`, isClosedLead: true, name: resolvedContactName };
            }
            if (cvId && !KNOWN_BOT_IDS.includes(cvId) && cvId !== String(userId)) {
              if (!isAiBotIdentityBridge(cvId, cvName, cvAssignee)) {
                console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Conversación de "${resolvedContactName}" (${cIdStr}) asignada a asesor ${cvName || cvId}. ¡INTACTO!`);
                return { ok: false, error: `Conversación asignada a asesor ${cvName || cvId}`, isClosedLead: true, name: resolvedContactName };
              }
            }
            if (cv.lastMessage?.traffic === 'outgoing' || (cv.messageCount && cv.messageCount > 4)) {
              if (!cv.lastMessage?.sender?.isBot && !isAiBotIdentityBridge(cvId, cvName, cvAssignee)) {
                console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: Conversación de "${resolvedContactName}" (${cIdStr}) ya tiene respuestas salientes de asesor. ¡INTACTO!`);
                return { ok: false, error: 'Conversación ya atendida por asesor', isClosedLead: true, name: resolvedContactName };
              }
            }
          }
        }
      }

      // 🔒 9. Comprobar si el chat actualmente abierto en pantalla corresponde a este contacto y tiene historial, Lifecycle Process o pertenece a compañero
      if (window.location.href.includes(cIdStr)) {
        const openView = document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [data-pw="conversation-view"], [class*="conversation-view"]');
        const openText = (openView ? (openView.textContent || '') : '').toLowerCase();
        if (
          openText.includes('assigned to meredith') ||
          openText.includes('asignado a meredith') ||
          openText.includes('assigned to gabriela') ||
          openText.includes('asignado a gabriela') ||
          openText.includes('meredith') ||
          openText.includes('gabriela moya') ||
          openText.includes('diego') ||
          isTeammateCheck(openText) ||
          openText.includes('conversation closed') ||
          openText.includes('closed by auto-close') ||
          openText.includes('conversación cerrada') ||
          openText.includes('auto-close') ||
          openText.includes('reopened')
        ) {
          console.warn(`🛡️ [RespondRadar API Turbo] BLOQUEADO: El chat abierto ${cIdStr} en pantalla es de compañero o conversación cerrada previa. ¡INTACTO!`);
          return { ok: false, error: 'Chat de compañero o cerrado en pantalla', isClosedLead: true, name: resolvedContactName };
        }
      }
    } catch (e) {
      console.warn('🛡️ [RespondRadar Turbo] Error en pre-verificación API, abortando por seguridad:', e.message);
      return { ok: false, error: 'Error en verificación API', isClosedLead: true, name: resolvedContactName };
    }

    // ✅ AUDITORÍA SUPERADA AL 100% (Lead 100% Virgen, New Lead, Sin Historial, Sin Compañero):
    // Ahora sí activamos el escudo anti-workflow de 15s y disparamos PUT /assign + POST /message/send SIMULTÁNEAMENTE
    verifiedKingClaimTimestamps.set(cIdStr, Date.now());
    window.dispatchEvent(new CustomEvent('RADAR_TURBO_LOCK_CONTACT', {
      detail: { conversationId: cIdStr, name: resolvedContactName }
    }));

    console.log(`⚡ [RespondRadar API Turbo] Confirmado lead 100% virgen "${resolvedContactName}" (${cIdStr}). Disparando Asignación + Saludo simultáneos a Daniela Tacuri (ID: ${userId})...`);

    // 1. Endpoint A: PUT /api/v2/contact/{id}/assign (Prioridad Alta)
    const assignPromise = originalFetch(assignUrl, {
      method: 'PUT',
      headers,
      credentials: 'include',
      priority: 'high',
      keepalive: true,
      body: assignBodyStr
    }).then(r => r.ok).catch(() => false);

    // Si estaba en manos de la IA/Bot, disparar endpoint takeover capturado si existe (SIN desactivar botStatus del contacto)
    if (isBot && cAssigneeId && cAssigneeId !== '0' && cAssigneeId !== 'null') {
      triggerCapturedTakeoverApiBridge(cIdStr, targetSpace);
    }

    // 2. Endpoint B: POST /messaging/ajax/message/send (Disparo simultáneo en el mismo milisegundo con priority: 'high')
    let sendDispatched = false;
    let sendPromise = null;
    if (!skipMessage && greetingText !== false && GREETING) {
      const resolvedChannelId = dynamicChannelId ||
        apiSession.samplePayloads.sendMessage?.contactChannelId ||
        517692485;
      const now = Date.now();
      const sendBodyStr = JSON.stringify({
        id: now,
        timestamp: now,
        type: 'message',
        traffic: 'outgoing',
        contactId: Number(cIdStr),
        contactChannelId: Number(resolvedChannelId),
        messageType: 'text',
        payload: {
          message: {
            type: 'text',
            text: GREETING
          },
          sender: {
            source: 'user',
            type: 'message',
            userId: userId,
            teamId: Number(apiSession.teamId || 52147)
          },
          replyTo: null,
          limit: 1000,
          channel: channel || { id: 541885, source: 'instagram' },
          status: [],
          meta: { traceId: now }
        }
      });

      sendDispatched = true;
      sendPromise = originalFetch(`https://app.respond.io/messaging/ajax/message/send`, {
        method: 'POST',
        headers,
        credentials: 'include',
        priority: 'high',
        keepalive: true,
        body: sendBodyStr
      }).then(r => {
        if (!r.ok) {
          return originalFetch(`https://app.respond.io/messaging/ajax/message/send`, {
            method: 'POST',
            headers,
            credentials: 'include',
            priority: 'high',
            keepalive: true,
            body: sendBodyStr
          }).then(r2 => r2.ok).catch(() => false);
        }
        return true;
      }).catch(() => false);
    }

    const firstConfirmedOk = sendPromise
      ? await Promise.race([assignPromise, sendPromise])
      : await assignPromise;

    const results = {
      takeover: true,
      assigned: firstConfirmedOk,
      messageSent: sendDispatched
    };

    const overallOk = firstConfirmedOk || sendDispatched;
    console.log(`🚀 [RespondRadar API Takeover] Resultado ultra-rápido para "${resolvedContactName}" (${cIdStr}):`, results);

    const isAutoPausaActiveNow = Boolean(
      autoPausaTagEnabledBridge ||
      (() => { try { return localStorage.getItem('__radar_auto_pausa_tag') === '1'; } catch (e) { return false; } })()
    );
    if (overallOk && isAutoPausaActiveNow) {
      applyPausaTagApiBridge(cIdStr, targetSpace, { schedulePostWorkflowCheck: true }).catch(() => {});
    }

    // -----------------------------------------------------------------------
    // Bloqueo Anti-Workflow Seguro (5 Olas de Precisión desde +250ms)
    // -----------------------------------------------------------------------
    function scheduleAntiWorkflowLock(delayMs, waveNum) {
      const jitter = Math.floor(Math.random() * 25);
      setTimeout(async () => {
        try {
          if (!verifiedKingClaimTimestamps.has(cIdStr)) return;

          // Comprobar que no sea un chat cerrado ni asignado a compañero en pantalla (solo toca DOM si es el chat abierto)
          if (window.location.href.includes(cIdStr)) {
            const openView = document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [data-pw="conversation-view"], [class*="conversation-view"]');
            const openText = (openView ? (openView.textContent || '') : '').toLowerCase();
            if (
              openText.includes('conversation closed') ||
              openText.includes('closed by auto-close') ||
              openText.includes('conversación cerrada') ||
              openText.includes('auto-close') ||
              openText.includes('reopened') ||
              openText.includes('assigned to meredith') ||
              openText.includes('asignado a meredith') ||
              openText.includes('gabriela moya') ||
              isTeammateCheck(openText)
            ) {
              console.log(`🛡️ [RespondRadar Lock] Contacto ${cIdStr} cerrado o de compañero en pantalla. Cancelando ola #${waveNum}.`);
              return;
            }
          }

          console.log(`🛡️ [RespondRadar Lock] Ola #${waveNum} (+${delayMs + jitter}ms): Re-afirmando asignación de Daniela Tacuri en ${cIdStr}...`);
          originalFetch(`https://app.respond.io/api/v2/contact/${cIdStr}/assign`, {
            method: 'PUT',
            headers: getFastApiHeaders(targetSpace),
            credentials: 'include',
            priority: 'high',
            keepalive: true,
            body: assignBodyStr
          }).catch(() => { });

          // Si el chat está abierto en pantalla y NO está cerrado, disparar Takeover nativo
          window.dispatchEvent(new CustomEvent('RADAR_CLICK_TAKEOVER_MAIN'));
        } catch (e) { }
      }, delayMs + jitter);
    }

    // 5 olas de blindaje ultra-rápidas (+250ms, +700ms, +1500ms, +3000ms y +5500ms)
    scheduleAntiWorkflowLock(250, 1);
    scheduleAntiWorkflowLock(700, 2);
    scheduleAntiWorkflowLock(1500, 3);
    scheduleAntiWorkflowLock(3000, 4);
    scheduleAntiWorkflowLock(5500, 5);

    return {
      ok: overallOk,
      attemptedSend: true,
      details: results,
      conversationId: cIdStr,
      name: resolvedContactName
    };
  }

  // Escuchar evento despachado desde flash_apartador.js
  window.addEventListener('RADAR_EXEC_API_TAKEOVER', async (e) => {
    const detail = e.detail || {};
    const result = await executeApiFlashTakeover(detail);
    window.dispatchEvent(new CustomEvent('RADAR_API_TAKEOVER_RESULT', { detail: result }));
  });

  // Forzar re-asignación y escudo anti-IA seguro para un chat reclamado
  window.addEventListener('RADAR_FORCE_REASSIGN', async (e) => {
    const detail = e.detail || {};
    const conversationId = detail.conversationId;
    if (!conversationId) return;

    const cIdStr = String(conversationId);
    const lastReassign = recentReassigns.get(cIdStr) || 0;
    if (Date.now() - lastReassign < 1500) {
      return; // Debounce para evitar ráfagas
    }
    recentReassigns.set(cIdStr, Date.now());

    const targetSpace = detail.spaceId || apiSession.spaceId || '384258';
    const userId = Number(apiSession.userId || '76248775');
    const headers = getFastApiHeaders(targetSpace);

    const openAssignContainer = document.querySelector('[data-pendo="messages-assignment"]');
    const openAssignText = (openAssignContainer?.innerText || '').toLowerCase().trim();
    if (openAssignText && window.location.href.includes(cIdStr)) {
      if (
        openAssignText.includes('diego tacuri') ||
        openAssignText.includes('dutandiego') ||
        /\bdiego\b/i.test(openAssignText)
      ) {
        console.warn(`🛡️ [RespondRadar Reassign] ABORTADO: Chat ${cIdStr} pertenece a Diego Tacuri.`);
        return;
      }
      if (isTeammateCheck(openAssignText)) {
        console.warn(`🛡️ [RespondRadar Reassign] ABORTADO: Chat ${cIdStr} pertenece a compañero "${openAssignText}".`);
        return;
      }
    }

    verifiedKingClaimTimestamps.set(cIdStr, Date.now());

    async function inspectContactAndReassertAgainstAi(forceImmediatePut = false) {
      if (!verifiedKingClaimTimestamps.has(cIdStr)) return { stop: true };
      let currentAssigneeId = '';
      let currentAssigneeName = '';
      let currentAssigneeObj = {};
      let stolenByHuman = false;
      try {
        const res = await originalFetch(`https://app.respond.io/api/v2/contact/${cIdStr}`, {
          method: 'GET',
          headers,
          credentials: 'include'
        });
        if (res && res.ok) {
          const cData = await res.json();
          const aObj = cData?.assignee || {};
          currentAssigneeObj = aObj;
          currentAssigneeId = String(cData?.assigneeUserId || aObj.id || cData?.assigneeId || '');
          currentAssigneeName = [
            aObj.displayName || '',
            aObj.name || '',
            aObj.firstName || '',
            aObj.lastName || '',
            cData?.assigneeName || ''
          ].join(' ').toLowerCase().trim();

          const assignedToOtherHuman = Boolean(
            (currentAssigneeId && currentAssigneeId !== String(userId) && !isAiBotIdentityBridge(currentAssigneeId, currentAssigneeName, aObj)) ||
            currentAssigneeId === '1073785' ||
            isTeammateCheck(currentAssigneeName) ||
            (currentAssigneeId !== String(userId) && currentAssigneeName.includes('daniela'))
          );
          if (assignedToOtherHuman) {
            stolenByHuman = true;
          }
        }
      } catch (e) { }

      if (stolenByHuman) {
        console.warn(`🛡️ [RespondRadar Anti-IA] Chat ${cIdStr} tomado por humano (${currentAssigneeName || currentAssigneeId}). Deteniendo guardián.`);
        verifiedKingClaimTimestamps.delete(cIdStr);
        return { stop: true, assigned: false };
      }

      const alreadyMine = currentAssigneeId === String(userId);
      if (alreadyMine && !forceImmediatePut) {
        return { stop: false, assigned: true };
      }

      const isBotHeld = Boolean(currentAssigneeId && currentAssigneeId !== String(userId) && isAiBotIdentityBridge(currentAssigneeId, currentAssigneeName, currentAssigneeObj));
      const putOk = await originalFetch(`https://app.respond.io/api/v2/contact/${cIdStr}/assign`, {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: getFastAssignBody(userId)
      }).then(r => r.ok).catch(() => false);

      if (isBotHeld) {
        triggerCapturedTakeoverApiBridge(cIdStr, targetSpace);
        if (window.location.href.includes(cIdStr)) {
          window.dispatchEvent(new CustomEvent('RADAR_CLICK_TAKEOVER_MAIN'));
        }
      }
      return { stop: false, assigned: putOk };
    }

    let aOk = true;
    if (!detail.antiAiGuardOnly) {
      const firstCheck = await inspectContactAndReassertAgainstAi(true);
      aOk = Boolean(firstCheck?.assigned);
    }

    for (const delayMs of [1100, 2600, 5200]) {
      setTimeout(async () => {
        try {
          if (!verifiedKingClaimTimestamps.has(cIdStr)) return;
          await inspectContactAndReassertAgainstAi(false);
        } catch (e) { }
      }, delayMs);
    }

    window.dispatchEvent(new CustomEvent('RADAR_FORCE_REASSIGN_RESULT', {
      detail: { conversationId: cIdStr, success: aOk, assigned: aOk }
    }));
  });

  // Responder a peticiones del estado de la sesión
  window.addEventListener('RADAR_REQUEST_API_SESSION', () => {
    refreshLoggedUserFromApp(false);
    window.dispatchEvent(new CustomEvent('RADAR_API_SESSION_UPDATED', { detail: { ...apiSession } }));
  });

  // -------------------------------------------------------------------------
  // Manipulación Directa de Quill y Envío en MAIN World
  // -------------------------------------------------------------------------
  const findMainComposerQlContainer = () => {
    const exactPendo = document.querySelector('[data-pendo="messages-composer-input"] .ql-container');
    if (exactPendo) return exactPendo;
    const isValidComposerContainer = (c) => {
      if (!c || c.closest('#respond-radar-widget, #radar-flash-hud, [class*="comment"], [data-pendo*="comment"]')) return false;
      const ed = c.querySelector('.ql-editor');
      const ph = (ed?.getAttribute('data-placeholder') || c.getAttribute('data-placeholder') || '').toLowerCase();
      return !ph.includes('@');
    };
    const allContainers = Array.from(document.querySelectorAll('.respond-text-area.ql-container, .ql-container'));
    return allContainers.find(isValidComposerContainer) || document.querySelector('.ql-container');
  };

  const applyQuillTextMainWorld = (text) => {
    const qlContainer = findMainComposerQlContainer();
    const quill = qlContainer?.__quill || (typeof window !== 'undefined' && window.Quill?.find ? window.Quill.find(qlContainer) : null);
    const ed = qlContainer?.querySelector?.('.ql-editor') || quill?.root || document.querySelector('[data-pendo="messages-composer-input"] .ql-editor');
    const normMain = (v) => String(v || '').replace(/\u200B/g, '').replace(/\s+/g, ' ').trim();
    const expectedPref = normMain(text).slice(0, 16).toLowerCase();
    const editorHasExpectedText = () => {
      if (!ed) return false;
      const cur = normMain(ed.innerText || ed.textContent || '').toLowerCase();
      return expectedPref ? cur.includes(expectedPref) : cur.length > 0;
    };
    const isSendBtnDisabledInVue = () => {
      const sb = document.querySelector('button[data-pendo="messages-message-composer-send"], [data-pendo="messages-message-composer-send"]');
      return !sb || sb.disabled === true || sb.hasAttribute?.('disabled') || sb.getAttribute?.('data-disabled') === 'true';
    };

    if (ed?.dataset) ed.dataset.radarVueSync = '0';

    let usedQuill = false;
    if (quill) {
      usedQuill = true;
      try { quill.focus(); } catch (e0) {}
      try {
        quill.setText(text, 'user');
        quill.setSelection(text.length, 0, 'user');
      } catch (e1) {
        quill.setText(text);
        quill.setSelection(text.length, 0);
      }
      if (ed) {
        try { ed.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: text })); } catch (e2) {}
        try { ed.dispatchEvent(new Event('input', { bubbles: true, composed: true })); } catch (e3) {}
        try { ed.dispatchEvent(new Event('change', { bubbles: true, composed: true })); } catch (e4) {}
      }
    }

    // Si Quill no estaba expuesto o Vue mantuvo el botón Send deshabilitado, ejecutar inserción nativa en MAIN world
    if (ed && (!usedQuill || !editorHasExpectedText() || isSendBtnDisabledInVue())) {
      try {
        if (typeof ed.focus === 'function') ed.focus();
        const sel = window.getSelection?.();
        if (sel && document.createRange) {
          const range = document.createRange();
          range.selectNodeContents(ed);
          sel.removeAllRanges();
          sel.addRange(range);
        }
        let okExec = false;
        try { okExec = Boolean(document.execCommand?.('insertText', false, text)); } catch (e5) {}
        if (!okExec || !editorHasExpectedText()) {
          let p = ed.querySelector?.('p');
          if (!p && document.createElement) {
            p = document.createElement('p');
            ed.appendChild?.(p);
          }
          if (p) p.textContent = text;
          ed.classList?.remove?.('ql-blank');
        }
        try {
          ed.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, composed: true, inputType: 'insertText', data: text }));
          ed.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, composed: true, inputType: 'insertText', data: text }));
        } catch (e6) {}
        try { ed.dispatchEvent(new Event('input', { bubbles: true, composed: true })); } catch (e7) {}
        try { ed.dispatchEvent(new Event('change', { bubbles: true, composed: true })); } catch (e8) {}
      } catch (e9) {}
    }

    if (ed?.dataset && editorHasExpectedText() && !isSendBtnDisabledInVue()) {
      ed.dataset.radarVueSync = '1';
    }
    return usedQuill || editorHasExpectedText();
  };

  window.addEventListener('RADAR_PAGE_INSERT_TEXT', (e) => {
    try {
      const text = e.detail?.text;
      if (!text) return;
      if (applyQuillTextMainWorld(text)) {
        console.log('⚡ [RespondRadar Bridge] Texto inyectado con éxito en __quill (MAIN world).');
      }
      const sendBtn = document.querySelector('button[data-pendo="messages-message-composer-send"], [data-pendo="messages-message-composer-send"]');
      if (sendBtn && sendBtn.getAttribute?.('data-disabled') !== 'true') {
        sendBtn.removeAttribute('disabled');
        sendBtn.disabled = false;
        sendBtn.style.pointerEvents = 'auto';
      }
    } catch (err) {
      console.warn('⚠️ [RespondRadar Bridge] Error inyectando texto en Quill:', err);
    }
  });

  window.addEventListener('RADAR_PAGE_PRESS_ENTER', () => {
    try {
      const qlContainer = findMainComposerQlContainer();
      const ed = qlContainer?.querySelector?.('.ql-editor') || document.querySelector('[data-pendo="messages-composer-input"] .ql-editor');
      if (ed) {
        ed.focus?.();
        const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true };
        ed.dispatchEvent(new KeyboardEvent('keydown', opts));
        ed.dispatchEvent(new KeyboardEvent('keypress', opts));
        ed.dispatchEvent(new KeyboardEvent('keyup', opts));
      }
    } catch (e) {}
  });

  window.addEventListener('RADAR_PAGE_CLICK_SEND', () => {
    try {
      const sendBtn = document.querySelector('button[data-pendo="messages-message-composer-send"], [data-pendo="messages-message-composer-send"]');
      if (sendBtn) {
        sendBtn.removeAttribute('disabled');
        sendBtn.setAttribute('data-disabled', 'false');
        sendBtn.disabled = false;
        sendBtn.style.pointerEvents = 'auto';
        sendBtn.click();
        console.log('🚀 [RespondRadar Bridge] Clic nativo disparado en botón de enviar (MAIN world).');
      }
    } catch (err) {
      console.warn('⚠️ [RespondRadar Bridge] Error clickeando botón de enviar:', err);
    }
  });

  // Disparo combinado instantáneo (0 ms) de texto + envío
  window.addEventListener('RADAR_TURBO_DISPATCH_GREETING', (e) => {
    try {
      const text = e.detail?.text || currentFlashGreeting || DEFAULT_FLASH_GREETING;
      if (applyQuillTextMainWorld(text)) {
        console.log('⚡ [RespondRadar Turbo] Texto inyectado instantáneamente en __quill (0 ms).');
      }
      const sendBtn = document.querySelector('button[data-pendo="messages-message-composer-send"], [data-pendo="messages-message-composer-send"]');
      if (sendBtn) {
        sendBtn.removeAttribute('disabled');
        sendBtn.setAttribute('data-disabled', 'false');
        sendBtn.disabled = false;
        sendBtn.style.pointerEvents = 'auto';
        sendBtn.click();
        console.log('🚀 [RespondRadar Turbo] Mensaje disparado instantáneamente en 0 ms.');
      }
    } catch (err) {
      console.warn('⚠️ [RespondRadar Turbo] Error en disparo turbo:', err);
    }
  });

  // Disparo nativo de clic en Takeover desde el contexto MAIN de la página
  window.addEventListener('RADAR_CLICK_TAKEOVER_MAIN', () => {
    try {
      const isIgnoredEl = (el) => Boolean(
        !el ||
        el.closest('#respond-radar-widget, #radar-flash-hud, #radar-live-turn-pill, [data-pendo*="ai-assist"]')
      );
      const isVisEl = (el) => {
        if (typeof el.getBoundingClientRect !== 'function') return true;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };

      // 1. Coincidencia directa por selectores de atributos o texto visible
      const directCandidates = Array.from(document.querySelectorAll(
        'button, [role="button"], a.v-btn, a[class*="btn"], [data-pw*="takeover"], [data-pw*="asumir"], [data-testid*="takeover"], [data-pendo*="takeover"]'
      ));

      for (const el of directCandidates) {
        if (isIgnoredEl(el) || !isVisEl(el)) continue;
        const t = (el.innerText || el.textContent || el.getAttribute('aria-label') || '').trim().toLowerCase();
        if (t === 'asistente ia' || t === 'ai assist' || t.includes('asistente de escritura')) continue;
        if (
          t === 'takeover' ||
          t === 'asumir' ||
          t === 'take over' ||
          t.includes('takeover') ||
          t.includes('asumir') ||
          t.includes('tomar control') ||
          t.includes('tomar el control') ||
          t.includes('hacerse cargo') ||
          t.includes('intervenir') ||
          t.includes('detener ia') ||
          t.includes('pausar ia') ||
          t.includes('stop workflow') ||
          t.includes('detener flujo')
        ) {
          const btn = el.closest('button, [role="button"], a') || el;
          btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
          btn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
          btn.click();
          console.log('🚀 [RespondRadar Bridge] Clic nativo Takeover disparado en MAIN world:', t.slice(0, 30));
          return;
        }
      }

      // 2. Coincidencia dentro de banners de Sales Agent, Agente IA o Workflows
      const banners = Array.from(document.querySelectorAll('[class*="banner"], [class*="alert"], [class*="callout"], div[role="alert"], [class*="handling"]'));
      for (const b of banners) {
        if (isIgnoredEl(b) || !isVisEl(b)) continue;
        const bText = (b.innerText || '').toLowerCase();
        if (
          bText.includes('sales agent') ||
          bText.includes('sales is typing') ||
          bText.includes('sales está escribiendo') ||
          bText.includes('ai agent') ||
          bText.includes('agente ia') ||
          bText.includes('agente de ia') ||
          bText.includes('workflow') ||
          bText.includes('flujo de trabajo') ||
          bText.includes('handling') ||
          bText.includes('gestionando')
        ) {
          const actionButtons = Array.from(b.querySelectorAll('button, [role="button"], a'));
          const actionBtn = actionButtons.find(ab => {
            if (isIgnoredEl(ab) || !isVisEl(ab)) return false;
            const abt = (ab.innerText || ab.textContent || ab.getAttribute('aria-label') || '').toLowerCase();
            if (!abt || abt.includes('desactivar')) return false;
            return (
              abt.includes('asumir') ||
              abt.includes('take') ||
              abt.includes('control') ||
              abt.includes('cargo') ||
              abt.includes('intervenir') ||
              abt.includes('stop') ||
              abt.includes('detener') ||
              abt.includes('pausar') ||
              abt.includes('responder')
            );
          });
          if (actionBtn) {
            actionBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            actionBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            actionBtn.click();
            console.log('🚀 [RespondRadar Bridge] Clic nativo Takeover en banner disparado en MAIN world.');
            return;
          }
        }
      }
    } catch (e) { }
  });

  // -------------------------------------------------------------------------
  // Control Directo de Bot en Respond.io (Bot Status ON / OFF vía PUT Oficial)
  // -------------------------------------------------------------------------
  async function executeSetContactBotStatus({ conversationId, botStatus = false, spaceId }) {
    if (!conversationId) {
      return { ok: false, error: 'Falta conversationId' };
    }

    const cIdStr = String(conversationId);
    const targetSpace = spaceId || apiSession.spaceId || '384258';
    const token = apiSession.token || (localStorage.getItem('ID_TOKEN') ? `Bearer ${localStorage.getItem('ID_TOKEN')}` : null);

    const headers = {
      'content-type': 'application/json',
      'accept': 'application/json, text/plain, */*',
      'x-requested-with': 'XMLHttpRequest',
      ...(token ? { 'authorization': token } : {}),
      'botid': String(targetSpace),
      'orgid': String(apiSession.orgId || '378238'),
      'timezone': String(apiSession.timezone || 'America/Bogota')
    };

    const targetVal = Boolean(botStatus);
    console.log(`🛑 [RespondRadar] Modificando botStatus a ${targetVal ? 'ON (true)' : 'OFF (false)'} para contacto ${cIdStr}...`);

    let ok = false;
    let resStatus = null;

    // 1. Endpoint oficial de Respond.io v2: PUT /api/v2/contact/bot-status
    try {
      const res = await originalFetch('https://app.respond.io/api/v2/contact/bot-status', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          id: Number(cIdStr),
          name: 'botStatus',
          value: targetVal
        })
      });
      resStatus = res ? res.status : null;
      ok = !!(res && (res.ok || res.status === 200 || res.status === 204));
      console.log(`📡 [RespondRadar] PUT /api/v2/contact/bot-status status=${resStatus}, ok=${ok}`);
    } catch (e) {
      console.warn('⚠️ [RespondRadar] Error en PUT /api/v2/contact/bot-status:', e);
    }

    // 2. Intentar payload alternativo si el primero no respondió 200
    if (!ok) {
      try {
        const resAlt = await originalFetch('https://app.respond.io/api/v2/contact/bot-status', {
          method: 'PUT',
          headers,
          credentials: 'include',
          body: JSON.stringify({
            id: Number(cIdStr),
            name: 'botStatus',
            value: targetVal ? 'on' : 'off'
          })
        });
        if (resAlt && (resAlt.ok || resAlt.status === 200 || resAlt.status === 204)) ok = true;
      } catch (e) {}
    }

    // 3. Fallback en endpoint general de contacto
    if (!ok) {
      try {
        const resContact = await originalFetch(`https://app.respond.io/api/v2/contact/${cIdStr}`, {
          method: 'PUT',
          headers,
          credentials: 'include',
          body: JSON.stringify({ botStatus: targetVal })
        });
        if (resContact && resContact.ok) ok = true;
      } catch (e) {}
    }

    // Notificar al contenido
    window.dispatchEvent(new CustomEvent('RADAR_SET_BOT_STATUS_RESULT', {
      detail: { conversationId: cIdStr, botStatus: targetVal, success: ok, status: resStatus }
    }));
    window.dispatchEvent(new CustomEvent('RADAR_DEACTIVATE_AI_RESULT', {
      detail: { conversationId: cIdStr, success: ok }
    }));

    return { ok, conversationId: cIdStr, botStatus: targetVal };
  }

  // Escuchar eventos despachados para cambiar bot status (Bot Off / Bot On)
  window.addEventListener('RADAR_EXEC_SET_BOT_STATUS', async (e) => {
    const detail = e.detail || {};
    await executeSetContactBotStatus(detail);
  });

  window.addEventListener('RADAR_EXEC_DEACTIVATE_AI', async (e) => {
    const detail = e.detail || {};
    await executeSetContactBotStatus({ conversationId: detail.conversationId, botStatus: false, spaceId: detail.spaceId });
  });

  // Si ya tenemos credenciales detectadas, emitir inmediatamente
  if (apiSession.token) {
    persistSession();
  }

  // -------------------------------------------------------------------------
  // Consola de Comandos para el Usuario (DevTools)
  // -------------------------------------------------------------------------

  console.log('%c⚡ [RespondRadar] Consola conectada (contexto top). Comandos disponibles:\n👉 RespondRadarBotOff("547237638")       - Apagar el bot (Bot Off) para un chat en 0ms\n👉 RespondRadarBotOn("547237638")        - Re-encender el bot (Bot On) para un chat\n👉 RespondRadarSimulateKingSocket("547237638") - Simular King entrante por WebSocket en 0ms\n👉 RespondRadarShowApiSession()  - Ver token y endpoints capturados de Respond.io\n👉 RespondRadarLearnVIPChats()   - Analizar y aprender de los 9 chats VIP\n👉 RespondRadarLearnActiveChat()  - Aprender del chat abierto en pantalla\n👉 RespondRadarCrawl(5)           - Rastrear chats de 5 días atrás\n👉 RespondRadarScan()             - Escanear estructura del DOM\n👉 RespondRadarStartFlashApartador() - Iniciar Auto-Apartador Flash', 'color: #38bdf8; font-weight: bold; font-size: 11px;');

  window.RespondRadarSetKeywords = function (keywords) {
    let list = [];
    if (typeof keywords === 'string') {
      list = keywords.split(/[,\n]+/).map(k => k.trim()).filter(Boolean);
    } else if (Array.isArray(keywords)) {
      list = keywords.map(k => String(k).trim()).filter(Boolean);
    }
    if (list.length > 0) {
      flashTriggerKeywordsBridge = list;
      try {
        localStorage.setItem('__radar_flash_keywords', JSON.stringify(list));
      } catch (e) {}
      window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_KEYWORDS', { detail: { keywords: list } }));
      return `✅ Palabras clave actualizadas a: ${list.join(', ')}`;
    }
    return '⚠️ Proporciona palabras válidas (ej: RespondRadarSetKeywords("KING, REY, SECRETO"))';
  };

  window.RespondRadarGetKeywords = function () {
    return flashTriggerKeywordsBridge;
  };

  window.RespondRadarBotOff = async function (convoId) {
    if (!convoId) {
      const match = window.location.pathname.match(/\/inbox\/(\d+)/);
      if (match) convoId = match[1];
    }
    if (!convoId) return '👉 Pasa el ID del chat: RespondRadarBotOff("541479536") o abre un chat';
    const res = await executeSetContactBotStatus({ conversationId: convoId, botStatus: false });
    return res.ok ? `🛑 Bot APAGADO (Bot Off) con éxito para chat ${convoId}` : `⚠️ Solicitud de Bot Off enviada para chat ${convoId} (ver consola)`;
  };

  window.RespondRadarBotOn = async function (convoId) {
    if (!convoId) {
      const match = window.location.pathname.match(/\/inbox\/(\d+)/);
      if (match) convoId = match[1];
    }
    if (!convoId) return '👉 Pasa el ID del chat: RespondRadarBotOn("541479536") o abre un chat';
    const res = await executeSetContactBotStatus({ conversationId: convoId, botStatus: true });
    return res.ok ? `🟢 Bot ENCENDIDO (Bot On) con éxito para chat ${convoId}` : `⚠️ Solicitud de Bot On enviada para chat ${convoId} (ver consola)`;
  };

  window.RespondRadarSetBotStatus = executeSetContactBotStatus;

  window.RespondRadarDeactivateAi = async function (convoId) {
    return window.RespondRadarBotOff(convoId);
  };

  window.RespondRadarShowApiSession = function () {
    console.log('%c🔍 [RespondRadar] Estado actual de la sesión de la API:', 'color: #38bdf8; font-weight: bold;');
    console.table({
      'Token Detectado': apiSession.token ? '🟢 Sí (' + apiSession.token.slice(0, 20) + '...)' : '🔴 Aún no (realiza una acción en Respond.io)',
      'Asesor Activo': apiSession.userId ? `${apiSession.userName} (${apiSession.userId})` : 'Buscando...',
      'Space ID': apiSession.spaceId || 'No detectado',
      'Endpoint Asignar': apiSession.endpoints.assign?.url || 'Esperando captura',
      'Endpoint Asumir/Takeover': apiSession.endpoints.takeover?.url || 'Esperando captura',
      'Endpoint Mensaje': apiSession.endpoints.sendMessage?.url || 'Esperando captura'
    });
    return apiSession;
  };

  window.RespondRadarSimulateKingSocket = function (convoId = "547237638", name = "Lead de Prueba Turbo", text = "King", assigneeUserId = 0, assigneeName = "") {
    const fakeFrame = JSON.stringify({
      channel: `events.${apiSession.spaceId || '384258'}`,
      name: "PlatformEvent",
      data: {
        type: "OnChatActivity",
        module: "messages",
        payload: {
          chatActivity: {
            traffic: "incoming",
            type: "message",
            contactId: Number(convoId),
            contactChannelId: 517692485,
            createdAt: new Date().toISOString(),
            payload: {
              message: { text: text },
              channel: { id: 541885, source: "instagram" }
            },
            contact: {
              name: name,
              assigneeUserId: Number(assigneeUserId) || 0,
              assignee: { id: assigneeUserId || null, name: assigneeName || "" }
            }
          }
        }
      }
    });
    handleIncomingSocketFrame(fakeFrame);
    return `⚡ [RespondRadar] Simulación de socket disparada para chat ${convoId} ("${name}", Asignado a: "${assigneeName || 'Sin asignar'}") con mensaje "${text}"`;
  };

  window.RespondRadarSimulateLeadMessage = function (convoId = "547237638", text = "Hola, ya tengo el dinero listo!", name = "Lead Apartado") {
    const fakeFrame = JSON.stringify({
      channel: `events.${apiSession.spaceId || '384258'}`,
      name: "PlatformEvent",
      data: {
        type: "OnChatActivity",
        module: "messages",
        payload: {
          chatActivity: {
            traffic: "incoming",
            type: "message",
            contactId: Number(convoId),
            createdAt: new Date().toISOString(),
            payload: {
              message: { text: text },
              channel: { id: 541885, source: "instagram" }
            },
            contact: {
              name: name
            }
          }
        }
      }
    });
    handleIncomingSocketFrame(fakeFrame);
    return `⚡ [RespondRadar] Simulación de mensaje entrante disparada para chat ${convoId} con texto: "${text}"`;
  };

  window.RespondRadarTestApiTakeover = async function (convoId) {
    if (!convoId) return '⚠️ Pasa el ID del chat: RespondRadarTestApiTakeover("541479536")';
    return await executeApiFlashTakeover({ conversationId: convoId });
  };

  window.RespondRadarLearnVIPChats = function (ids = null) {
    window.dispatchEvent(new CustomEvent('RADAR_EXEC_LEARN_TARGETS', { detail: { chatIds: ids } }));
    return '⏳ Iniciando navegación y extracción de chats VIP...';
  };

  window.RespondRadarLearnActiveChat = function () {
    window.dispatchEvent(new CustomEvent('RADAR_EXEC_LEARN_CURRENT'));
    return '⏳ Extrayendo mensajes del chat activo y enviando a la IA...';
  };

  window.RespondRadarCrawl = function (days = 5) {
    const targetDays = Number(days) || 5;
    window.dispatchEvent(new CustomEvent('RADAR_EXEC_CRAWL', { detail: { days: targetDays } }));
    return `⏳ Rastreando chats de los últimos ${targetDays} días...`;
  };

  window.RespondRadarScan = function () {
    window.dispatchEvent(new CustomEvent('RADAR_EXEC_SCAN'));
    return '⏳ Analizando elementos de la interfaz de Respond.io...';
  };

  window.RespondRadarStartFlashApartador = function () {
    window.dispatchEvent(new CustomEvent('RADAR_EXEC_START_FLASH'));
    return '⚡ Auto-Apartador Flash activado.';
  };

  window.RespondRadarStopFlashApartador = function () {
    window.dispatchEvent(new CustomEvent('RADAR_EXEC_STOP_FLASH'));
    return '🛑 Auto-Apartador Flash detenido.';
  };

  window.RespondRadarDump = function () {
    try {
      const html = document.documentElement.outerHTML;
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respond_dump_${Date.now()}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      console.log('✅ [RespondRadar] Dump HTML del DOM exportado y descargado con éxito.');
      return '✅ Dump descargado con éxito.';
    } catch (e) {
      console.error('❌ Error al exportar dump:', e);
      return '❌ Error: ' + e.message;
    }
  };

  window.addEventListener('RADAR_EXEC_DUMP', () => {
    window.RespondRadarDump();
  });

  // -------------------------------------------------------------------------
  // Navegación SPA Suave en 0ms (Sin Recargar la Página)
  // -------------------------------------------------------------------------
  window.addEventListener('RADAR_SPA_NAVIGATE', (e) => {
    const detail = e.detail || {};
    const conversationId = String(detail.conversationId || '');
    const rawUrl = detail.url || '';

    let targetPath = '';
    try {
      if (rawUrl.startsWith('http')) {
        targetPath = new URL(rawUrl).pathname;
      } else if (rawUrl.startsWith('/')) {
        targetPath = rawUrl;
      }
    } catch (err) { }

    if (!targetPath && conversationId) {
      const spaceId = apiSession.spaceId || '384258';
      targetPath = `/space/${spaceId}/inbox/${conversationId}`;
    }

    console.log(`🚀 [RespondRadar Bridge] Solicitud de navegación suave SPA a: ${targetPath}`);
    let success = false;

    // 1. Intentar encontrar y usar Vue Router en el contexto de la aplicación
    try {
      let router = null;

      // Buscar en el elemento raíz de Vue (#root o [data-v-app])
      const rootEl = document.querySelector('#root') || document.querySelector('[data-v-app]') || document.getElementById('app');
      const vueApp = rootEl?.__vue_app__;

      if (vueApp) {
        if (vueApp.config?.globalProperties?.$router) {
          router = vueApp.config.globalProperties.$router;
        } else if (vueApp._context?.provides) {
          for (const sym of Object.getOwnPropertySymbols(vueApp._context.provides)) {
            const val = vueApp._context.provides[sym];
            if (val && typeof val.push === 'function' && typeof val.replace === 'function') {
              router = val;
              break;
            }
          }
        }
      }

      // Si no se encontró en el root, buscar en componentes montados en el árbol DOM
      if (!router) {
        const candidateEls = [
          document.querySelector('.v-application'),
          document.querySelector('.messages-page'),
          document.querySelector('main'),
          document.body.firstElementChild
        ].filter(Boolean);

        for (const el of candidateEls) {
          const comp = el.__vueParentComponent;
          if (comp) {
            const r = comp.appContext?.config?.globalProperties?.$router || comp.proxy?.$router;
            if (r && typeof r.push === 'function') {
              router = r;
              break;
            }
            const provides = comp.appContext?.provides || comp.provides;
            if (provides) {
              for (const sym of Object.getOwnPropertySymbols(provides)) {
                const val = provides[sym];
                if (val && typeof val.push === 'function' && typeof val.replace === 'function') {
                  router = val;
                  break;
                }
              }
            }
          }
          if (router) break;
        }
      }

      // Si encontramos Vue Router, usar router.push() nativo
      if (router && typeof router.push === 'function') {
        console.log('⚡ [RespondRadar Bridge] Vue Router detectado. Ejecutando router.push nativo...');
        router.push(targetPath).then(() => {
          console.log('✅ [RespondRadar Bridge] router.push completado con éxito.');
        }).catch((err) => {
          console.log('ℹ️ [RespondRadar Bridge] router.push info:', err?.message || err);
        });
        success = true;
      }
    } catch (err) {
      console.warn('⚠️ [RespondRadar Bridge] Error intentando Vue Router:', err);
    }

    // 2. Si no fue posible con Vue Router directo, utilizar History API con PopState
    if (!success && targetPath) {
      try {
        if (window.location.pathname !== targetPath) {
          window.history.pushState(window.history.state || {}, '', targetPath);
          window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
          console.log('✅ [RespondRadar Bridge] pushState + popstate disparado con éxito.');
          success = true;
        } else {
          success = true;
        }
      } catch (err) {
        console.warn('⚠️ [RespondRadar Bridge] Error en pushState:', err);
      }
    }

    // 3. Notificar resultado a content script
    window.dispatchEvent(new CustomEvent('RADAR_SPA_NAVIGATE_RESULT', {
      detail: { conversationId, path: targetPath, success }
    }));
  });
})();

