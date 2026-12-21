

const notificationToChatMap = new Map();

async function updateBadge() {
  try {
    const data = await chrome.storage.local.get([
      'watchedLeads',
      'radarBadgeMetric',
      'radarActivityLogsByAccount',
      'radarActiveAccountKey'
    ]);
    const metric = data.radarBadgeMetric === 'actions' ? 'actions' : 'leads';

    if (metric === 'actions') {
      const byAcct = (data.radarActivityLogsByAccount && typeof data.radarActivityLogsByAccount === 'object')
        ? data.radarActivityLogsByAccount
        : {};
      let acctKey = data.radarActiveAccountKey?.key || '';
      if (!acctKey || !Array.isArray(byAcct[acctKey])) {
        const keys = Object.keys(byAcct).filter(k => Array.isArray(byAcct[k]));
        if (keys.length === 1) acctKey = keys[0];
        else if (!acctKey) acctKey = 'uid_76248775';
      }
      const logs = Array.isArray(byAcct[acctKey]) ? byAcct[acctKey] : [];
      let unreadCount = 0;
      let takenUnreadCount = 0;
      for (const item of logs) {
        if (!item) continue;
        if (item.unread !== false) {
          unreadCount++;
          if (item.category === 'taken') takenUnreadCount++;
        }
      }

      if (unreadCount > 0) {
        await chrome.action.setBadgeText({ text: unreadCount > 99 ? '99+' : String(unreadCount) });
        await chrome.action.setBadgeBackgroundColor({
          color: takenUnreadCount > 0 ? '#EF4444' : '#F59E0B'
        });
      } else if (logs.length > 0) {
        await chrome.action.setBadgeText({ text: logs.length > 99 ? '99+' : String(logs.length) });
        await chrome.action.setBadgeBackgroundColor({ color: '#0EA5E9' });
      } else {
        await chrome.action.setBadgeText({ text: '' });
      }
      return;
    }

    const leads = data.watchedLeads || {};
    let totalUnread = 0;
    let myActiveCount = 0;

    for (const id in leads) {
      const lead = leads[id];
      if (!lead) continue;

      if (lead.unreadCount) {
        totalUnread += lead.unreadCount;
      }
      if (!lead.isSold && lead.processStage !== 'Venta') {
        myActiveCount++;
      }
    }

    if (totalUnread > 0) {
      await chrome.action.setBadgeText({ text: totalUnread > 99 ? '99+' : String(totalUnread) });
      await chrome.action.setBadgeBackgroundColor({ color: '#EF4444' });
    } else if (myActiveCount > 0) {
      await chrome.action.setBadgeText({ text: String(myActiveCount) });
      await chrome.action.setBadgeBackgroundColor({ color: '#0EA5E9' });
    } else {
      await chrome.action.setBadgeText({ text: '' });
    }
  } catch (err) {
    console.error('Error updating badge:', err);
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'NOTIFY_NEW_MESSAGE') {
    handleNewMessageNotification(request.payload);
    sendResponse({ success: true });
    return true;
  }

  if (request.type === 'NOTIFY_SLA_PREALERT') {
    handleSlaPreAlertNotification(request.payload);
    sendResponse({ success: true });
    return true;
  }

  if (request.type === 'NAVIGATE_TO_CHAT') {
    navigateToChat(request.payload);
    sendResponse({ success: true });
    return true;
  }

  if (request.type === 'HEARTBEAT_PULSE') {
    sendResponse({ alive: true, timestamp: Date.now() });
    return true;
  }

  if (request.type === 'RADAR_FIREBASE_PROXY') {
    proxyFirebaseRequest(request.payload || {})
      .then(result => sendResponse(result))
      .catch(err => sendResponse({ ok: false, status: 0, data: null, etag: null, serverNowMs: Date.now(), error: err?.message || 'Proxy error' }));
    return true;
  }

  if (request.type === 'RADAR_SYNC_VPS_HISTORY') {
    syncVpsActivityHistory(request.payload || {})
      .then(result => sendResponse(result))
      .catch(err => sendResponse({ ok: false, status: 'offline', error: err?.message || 'Sync error' }));
    return true;
  }

  if (request.type === 'RADAR_CHECK_BROWSER_PERMISSIONS') {
    checkBrowserPermissionsDiagnostic(request.payload || {})
      .then(report => sendResponse(report))
      .catch(err => sendResponse({ ok: false, issues: [err?.message || 'Error verificando permisos'] }));
    return true;
  }

  if (request.type === 'RADAR_REQUEST_BROWSER_PERMISSIONS') {
    requestBrowserPermissionsAndCheck()
      .then(report => sendResponse(report))
      .catch(err => sendResponse({ ok: false, granted: false, issues: [err?.message || 'No se pudieron solicitar permisos'] }));
    return true;
  }

  if (request.type === 'RADAR_NOTIFY_TURN_EVENT') {
    handleTurnEventNotification(request.payload || {}, sender?.tab || null)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ ok: false, error: err?.message }));
    return true;
  }

  return false;
});

async function handleNewMessageNotification(payload) {
  const { contactName, messageSnippet, conversationId, spaceId, fullUrl } = payload;

  const data = await chrome.storage.local.get(['watchedLeads', 'soundEnabled']);
  const leads = data.watchedLeads || {};
  const lead = leads[conversationId];

  if (lead && lead.muted) {
    return;
  }

  const notificationId = `lead_msg_${conversationId}_${Date.now()}`;
  notificationToChatMap.set(notificationId, {
    url: fullUrl || `https://app.respond.io/space/${spaceId}/inbox/${conversationId}`,
    conversationId
  });

  const options = {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: `🔥 [Lead] ${contactName} te escribió`,
    message: messageSnippet || 'Nuevo mensaje recibido',
    priority: 2,
    requireInteraction: true
  };

  chrome.notifications.create(notificationId, options, () => {
    updateBadge();
  });
}

chrome.notifications.onClicked.addListener(async (notificationId) => {
  const target = notificationToChatMap.get(notificationId);
  if (target) {
    await navigateToChat(target);
    chrome.notifications.clear(notificationId);
    notificationToChatMap.delete(notificationId);
  }
});

// Pre-Alertas SLA (cuando la pestaña de Respond está en segundo plano)
async function handleSlaPreAlertNotification(payload) {
  const { contactName, waitLabel, targetLabel, tier, conversationId, spaceId, fullUrl } = payload || {};
  const notificationId = `radar-sla-${conversationId}-t${tier || 0}-${Date.now()}`;
  notificationToChatMap.set(notificationId, { conversationId, spaceId, fullUrl });

  const iconUrl = chrome.runtime.getURL('icons/icon128.png');
  const title = (Number(tier) >= 4)
    ? `🚨 SLA CRÍTICO: ${contactName || 'Lead'} (${waitLabel})`
    : `⏱️ Pre-Alerta SLA: ${contactName || 'Lead'} (${waitLabel})`;

  chrome.notifications.create(notificationId, {
    type: 'basic',
    iconUrl,
    title,
    message: `Próximo límite: ${targetLabel || 'Revisión SLA'}. Haz clic para abrir y responder o cerrar.`,
    priority: 2,
    requireInteraction: Boolean(Number(tier) >= 3)
  });
}

async function navigateToChat({ url, conversationId, tabId, focusOnly }) {
  try {
    const tabs = await chrome.tabs.query({ url: '*://app.respond.io/*' });

    if (tabs.length > 0) {
      const targetTab = (tabId && tabs.find(t => t.id === tabId)) || tabs.find(t => t.active) || tabs[0];

      await chrome.tabs.update(targetTab.id, { active: true });
      await chrome.windows.update(targetTab.windowId, { focused: true });

      if (focusOnly || !conversationId) {
        return;
      }

      chrome.tabs.sendMessage(targetTab.id, {
        type: 'SMOOTH_NAVIGATE_TO_CHAT',
        payload: { url, conversationId }
      }, (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.success) {
          console.warn('[RespondRadar] Fallback a tabs.update con recarga:', chrome.runtime.lastError?.message);
          chrome.tabs.update(targetTab.id, { url });
        }
      });
    } else {
      await chrome.tabs.create({ url: url || 'https://app.respond.io', active: true });
    }

    if (conversationId) {
      const data = await chrome.storage.local.get(['watchedLeads']);
      const leads = data.watchedLeads || {};
      if (leads[conversationId]) {
        leads[conversationId].unreadCount = 0;
        await chrome.storage.local.set({ watchedLeads: leads });
        updateBadge();
      }
    }
  } catch (err) {
    console.error('Error navigating to chat:', err);
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (
    area === 'local' &&
    (changes.watchedLeads || changes.radarBadgeMetric || changes.radarActivityLogsByAccount || changes.radarActiveAccountKey)
  ) {
    updateBadge();
  }
});

updateBadge();

// =========================================================================
// Sincronización VPS 24/7 (Firebase Hub) con manejo Online / Offline + Backoff
// =========================================================================
let _vpsSyncInFlight = null;
let _vpsSyncConsecutiveFails = 0;
let _vpsNextAllowedSyncAt = 0;

function mergeEntriesIntoAccountLogs(existingLogs, vpsEntries, syncMeta = {}) {
  const clearedBeforeTs = Number(syncMeta.clearedBeforeTs) || 0;
  const dismissedSet = new Set(Array.isArray(syncMeta.dismissedIds) ? syncMeta.dismissedIds.map(String) : []);
  const wasInitialized = Boolean(syncMeta.initialized);
  const now = Date.now();
  const baseList = Array.isArray(existingLogs) ? [...existingLogs] : [];
  let addedCount = 0;

  const isDuplicate = (cand, existing) => {
    if (!existing) return false;
    if (cand.actId && existing.actId && String(cand.actId) === String(existing.actId)) return true;
    if (cand.id && existing.id && String(cand.id) === String(existing.id)) return true;
    if (
      cand.contactId &&
      String(cand.contactId) === String(existing.contactId) &&
      cand.type === existing.type &&
      Math.abs((Number(cand.ts) || 0) - (Number(existing.ts) || 0)) < 4000
    ) {
      return true;
    }
    return false;
  };

  for (const raw of Array.isArray(vpsEntries) ? vpsEntries : []) {
    if (!raw || !raw.contactId) continue;
    const ts = Number(raw.ts) || 0;
    if (clearedBeforeTs && ts <= clearedBeforeTs) continue;
    if (raw.actId && dismissedSet.has(String(raw.actId))) continue;
    if (raw.id && dismissedSet.has(String(raw.id))) continue;
    if (baseList.some(item => isDuplicate(raw, item))) continue;

    const defaultUnread = wasInitialized
      ? true
      : (raw.category === 'taken' && (now - ts) < 24 * 60 * 60 * 1000);

    baseList.push({
      ...raw,
      ts: ts || now,
      unread: raw.unread !== undefined ? Boolean(raw.unread) : defaultUnread
    });
    addedCount++;
  }

  baseList.sort((a, b) => (Number(b?.ts) || 0) - (Number(a?.ts) || 0));
  if (baseList.length > 120) baseList.length = 120;
  return { merged: baseList, addedCount };
}

async function syncVpsActivityHistory({ accountKey = '', force = false } = {}) {
  const now = Date.now();
  if (!force && now < _vpsNextAllowedSyncAt) {
    const stored = await chrome.storage.local.get(['radarVpsSyncState']);
    return stored.radarVpsSyncState || { status: 'offline', backoff: true };
  }
  if (_vpsSyncInFlight && !force) return _vpsSyncInFlight;

  const runner = (async () => {
    try {
      const stored = await chrome.storage.local.get([
        'radarActiveAccountKey',
        'radarActivityLogsByAccount',
        'radarActivitySyncMetaByAccount',
        'radarVpsSyncState'
      ]);

      const acctKey = String(accountKey || stored.radarActiveAccountKey?.key || '').trim();
      const statusRes = await proxyFirebaseRequest({
        path: 'radar_activity_hub/status',
        method: 'GET',
        useEtag: true,
        cacheTtlMs: force ? 0 : 20000,
        bypassCache: Boolean(force),
        timeoutMs: 5500
      });

      if (!statusRes.ok) {
        _vpsSyncConsecutiveFails++;
        const backoffMs = Math.min(5 * 60 * 1000, 10000 * Math.pow(2, Math.min(_vpsSyncConsecutiveFails - 1, 5)));
        _vpsNextAllowedSyncAt = Date.now() + backoffMs;
        const offlineState = {
          ...(stored.radarVpsSyncState || {}),
          status: 'offline',
          wsConnected: false,
          loginRequired: false,
          lastAttemptAt: Date.now(),
          error: statusRes.error || 'VPS no accesible',
          consecutiveFails: _vpsSyncConsecutiveFails
        };
        await chrome.storage.local.set({ radarVpsSyncState: offlineState });
        return { ok: false, ...offlineState };
      }

      _vpsSyncConsecutiveFails = 0;
      _vpsNextAllowedSyncAt = 0;

      const sData = (statusRes.data && typeof statusRes.data === 'object') ? statusRes.data : null;
      const serverClockNow = Number(statusRes.serverNowMs) || Date.now();
      const beatAgeMs = sData?.lastBeatAt ? Math.max(0, serverClockNow - Number(sData.lastBeatAt)) : Infinity;
      const isHeartbeatFresh = beatAgeMs < 130000;

      let vpsStatus = 'offline';
      if (sData?.online === true && isHeartbeatFresh) {
        vpsStatus = (sData.wsConnected === true && !sData.loginRequired) ? 'online' : 'degraded';
      }

      let addedCount = 0;
      if (acctKey) {
        const acctRes = await proxyFirebaseRequest({
          path: `radar_activity_hub/accounts/${encodeURIComponent(acctKey)}`,
          method: 'GET',
          useEtag: true,
          cacheTtlMs: force ? 0 : 20000,
          bypassCache: Boolean(force),
          timeoutMs: 6000
        });

        const vpsEntries = Array.isArray(acctRes?.data?.entries) ? acctRes.data.entries : [];
        const byAcct = (stored.radarActivityLogsByAccount && typeof stored.radarActivityLogsByAccount === 'object')
          ? { ...stored.radarActivityLogsByAccount }
          : {};
        const syncMetaMap = (stored.radarActivitySyncMetaByAccount && typeof stored.radarActivitySyncMetaByAccount === 'object')
          ? { ...stored.radarActivitySyncMetaByAccount }
          : {};
        const curMeta = { ...(syncMetaMap[acctKey] || {}) };

        const { merged, addedCount: delta } = mergeEntriesIntoAccountLogs(byAcct[acctKey], vpsEntries, curMeta);
        addedCount = delta;
        curMeta.initialized = true;
        curMeta.lastVpsSyncAt = Date.now();
        syncMetaMap[acctKey] = curMeta;

        if (addedCount > 0 || !stored.radarActivitySyncMetaByAccount?.[acctKey]?.initialized) {
          byAcct[acctKey] = merged;
          await chrome.storage.local.set({
            radarActivityLogsByAccount: byAcct,
            radarActivitySyncMetaByAccount: syncMetaMap
          });
          if (addedCount > 0) updateBadge();
        }
      }

      const nextState = {
        status: vpsStatus,
        wsConnected: Boolean(sData?.wsConnected),
        loginRequired: Boolean(sData?.loginRequired),
        startedAt: Number(sData?.startedAt) || 0,
        lastBeatAt: Number(sData?.lastBeatAt) || 0,
        lastSyncAt: Date.now(),
        lastAttemptAt: Date.now(),
        syncedNewCount: addedCount,
        consecutiveFails: 0,
        error: null
      };
      await chrome.storage.local.set({ radarVpsSyncState: nextState });
      return { ok: true, ...nextState };
    } catch (err) {
      const nextErr = {
        status: 'offline',
        wsConnected: false,
        lastAttemptAt: Date.now(),
        error: err?.message || 'Error sincronizando con VPS'
      };
      await chrome.storage.local.set({ radarVpsSyncState: nextErr }).catch(() => {});
      return { ok: false, ...nextErr };
    } finally {
      _vpsSyncInFlight = null;
    }
  })();

  if (!force) _vpsSyncInFlight = runner;
  return runner;
}

setTimeout(() => { syncVpsActivityHistory({ force: false }).catch(() => {}); }, 4000);
setInterval(() => { syncVpsActivityHistory({ force: false }).catch(() => {}); }, 5 * 60 * 1000);

// =========================================================================
// Turn Coordination Hub Proxy, Permission Verification & Lease Keepalive
// =========================================================================
const RADAR_FIREBASE_DB_URL = 'https://respond-radar-default-rtdb.firebaseio.com';
const RADAR_FIRE_HEARTBEAT_MS = 22000;
const activeTurnLeases = new Map();
const recentTurnNotifEvents = new Set();
const firebaseGetCache = new Map(); // path -> { data, etag, fetchedAtMs, serverOffsetMs }
const firebaseInFlightGets = new Map(); // path -> Promise
let turnLeaseInterval = null;
let turnLeaseTickCounter = 0;

function invalidateFirebaseCache(cleanPath) {
  firebaseGetCache.delete(cleanPath);
  for (const key of Array.from(firebaseGetCache.keys())) {
    if (key === 'radar_hub' || key.startsWith(`${cleanPath}/`) || cleanPath.startsWith(`${key}/`)) {
      firebaseGetCache.delete(key);
    }
  }
}

async function proxyFirebaseRequest({ path, method = 'GET', bodyObj = null, useEtag = false, ifMatch = null, timeoutMs = 8000, cacheTtlMs = 0, bypassCache = false } = {}) {
  const cleanPath = String(path || '').replace(/^\/+/, '').replace(/\.\./g, '');
  if (!cleanPath) {
    return { ok: false, status: 400, data: null, etag: null, serverNowMs: Date.now(), error: 'Invalid Firebase path' };
  }

  const upperMethod = String(method || 'GET').toUpperCase();
  if (upperMethod !== 'GET') {
    invalidateFirebaseCache(cleanPath);
  }

  const canUseCache = upperMethod === 'GET' && !bypassCache && !ifMatch;
  const cachedEntry = canUseCache ? firebaseGetCache.get(cleanPath) : null;
  const ttlMs = Number(cacheTtlMs) || 0;
  if (canUseCache && ttlMs > 0 && cachedEntry && (Date.now() - cachedEntry.fetchedAtMs) < ttlMs) {
    return {
      ok: true,
      status: 200,
      fromCache: true,
      data: cachedEntry.data,
      etag: cachedEntry.etag || null,
      serverNowMs: Date.now() + (Number(cachedEntry.serverOffsetMs) || 0),
      error: null
    };
  }

  if (canUseCache && firebaseInFlightGets.has(cleanPath)) {
    return firebaseInFlightGets.get(cleanPath);
  }

  const runFetch = async () => {
    const url = `${RADAR_FIREBASE_DB_URL}/${cleanPath}.json`;
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), Number(timeoutMs) || 8000);

    try {
      const headers = { 'Content-Type': 'application/json' };
      const shouldRequestEtag = useEtag || upperMethod === 'GET';
      if (shouldRequestEtag) headers['X-Firebase-ETag'] = 'true';
      if (ifMatch !== null && ifMatch !== undefined && ifMatch !== '') {
        headers['If-Match'] = String(ifMatch);
      } else if (canUseCache && cachedEntry?.etag) {
        headers['If-None-Match'] = String(cachedEntry.etag);
      }

      const opts = {
        method: upperMethod,
        headers,
        cache: 'no-store',
        signal: controller.signal
      };
      if (bodyObj !== null && bodyObj !== undefined && upperMethod !== 'GET' && upperMethod !== 'DELETE') {
        opts.body = JSON.stringify(bodyObj);
      }

      const res = await fetch(url, opts);
      const etag = res.headers?.get?.('etag') || null;
      const dateHdr = res.headers?.get?.('date');
      const parsedServer = dateHdr ? Date.parse(dateHdr) : NaN;
      const serverNowMs = Number.isFinite(parsedServer) ? parsedServer : Date.now();

      if (res.status === 304 && cachedEntry) {
        cachedEntry.fetchedAtMs = Date.now();
        cachedEntry.serverOffsetMs = serverNowMs - Date.now();
        if (etag) cachedEntry.etag = etag;
        return {
          ok: true,
          status: 200,
          notModified: true,
          data: cachedEntry.data,
          etag: cachedEntry.etag || null,
          serverNowMs,
          error: null
        };
      }

      let data = null;
      try {
        const text = await res.text();
        if (text) data = JSON.parse(text);
      } catch (e) {}

      if (upperMethod === 'GET' && res.ok) {
        firebaseGetCache.set(cleanPath, {
          data,
          etag,
          fetchedAtMs: Date.now(),
          serverOffsetMs: serverNowMs - Date.now()
        });
      }

      return {
        ok: res.ok,
        status: res.status,
        data,
        etag,
        serverNowMs,
        error: res.ok ? null : (data?.error || `HTTP ${res.status}`)
      };
    } catch (err) {
      const isTimeout = err && err.name === 'AbortError';
      return {
        ok: false,
        status: 0,
        data: null,
        etag: null,
        serverNowMs: Date.now(),
        error: isTimeout ? 'Tiempo de espera agotado conectando con Firebase' : (err?.message || 'Error de red')
      };
    } finally {
      clearTimeout(timerId);
    }
  };

  if (!canUseCache) {
    return runFetch();
  }

  const p = runFetch().finally(() => {
    firebaseInFlightGets.delete(cleanPath);
  });
  firebaseInFlightGets.set(cleanPath, p);
  return p;
}

async function checkBrowserPermissionsDiagnostic({ skipNetworkPing = false } = {}) {
  const perms = {
    notificationsApi: false,
    storageApi: false,
    tabsApi: false,
    respondHost: false,
    firebaseHost: false
  };
  let notificationLevel = 'unknown';

  if (chrome.permissions?.contains) {
    try { perms.notificationsApi = await chrome.permissions.contains({ permissions: ['notifications'] }); } catch (e) {}
    try { perms.storageApi = await chrome.permissions.contains({ permissions: ['storage'] }); } catch (e) {}
    try { perms.tabsApi = await chrome.permissions.contains({ permissions: ['tabs'] }); } catch (e) {}
    try { perms.respondHost = await chrome.permissions.contains({ origins: ['https://app.respond.io/*'] }); } catch (e) {}
    try { perms.firebaseHost = await chrome.permissions.contains({ origins: ['https://respond-radar-default-rtdb.firebaseio.com/*'] }); } catch (e) {}
  }

  if (chrome.notifications?.getPermissionLevel) {
    try {
      notificationLevel = await new Promise((resolve) => {
        chrome.notifications.getPermissionLevel((lvl) => resolve(lvl || 'unknown'));
      });
    } catch (e) {}
  }

  let firebaseReachable = false;
  let firebaseStatus = 0;
  let firebaseLatencyMs = 0;
  let firebaseError = null;

  if (!skipNetworkPing) {
    const t0 = Date.now();
    const ping = await proxyFirebaseRequest({ path: 'radar_hub/activeLock', method: 'GET', useEtag: true, bypassCache: true, timeoutMs: 6000 });
    firebaseLatencyMs = Date.now() - t0;
    firebaseReachable = !!ping.ok;
    firebaseStatus = ping.status || 0;
    firebaseError = ping.error || null;
  }

  const issues = [];
  if (!perms.respondHost || !perms.firebaseHost) {
    issues.push('Falta permiso de acceso a sitios (app.respond.io / firebaseio.com) en Chrome.');
  }
  if (!perms.notificationsApi || notificationLevel !== 'granted') {
    issues.push('Las notificaciones del navegador/sistema están bloqueadas para RespondRadar.');
  }
  if (!skipNetworkPing && !firebaseReachable) {
    issues.push(`Sin conexión al servidor de turnos Firebase (${firebaseError || `status ${firebaseStatus}`}).`);
  }

  return {
    ok: perms.respondHost && perms.firebaseHost && perms.notificationsApi && notificationLevel === 'granted' && (skipNetworkPing || firebaseReachable),
    turnNetworkReady: perms.firebaseHost && (skipNetworkPing || firebaseReachable),
    notificationsReady: perms.notificationsApi && notificationLevel === 'granted',
    permissions: perms,
    notificationLevel,
    firebaseReachable,
    firebaseStatus,
    firebaseLatencyMs,
    firebaseError,
    issues
  };
}

async function requestBrowserPermissionsAndCheck() {
  let granted = false;
  if (chrome.permissions?.request) {
    try {
      granted = await chrome.permissions.request({
        permissions: ['notifications', 'tabs'],
        origins: ['https://app.respond.io/*', 'https://respond-radar-default-rtdb.firebaseio.com/*']
      });
    } catch (e) {
      granted = false;
    }
  }
  const report = await checkBrowserPermissionsDiagnostic();
  return { ...report, granted };
}

async function handleTurnEventNotification(payload, senderTab) {
  const { kind, title, message, eventId, tabId } = payload || {};
  const dedupKey = `${kind || 'turn'}_${eventId || ''}`;
  if (eventId && recentTurnNotifEvents.has(dedupKey)) {
    return { ok: true, deduped: true };
  }
  if (eventId) {
    recentTurnNotifEvents.add(dedupKey);
    if (recentTurnNotifEvents.size > 80) {
      const firstKey = recentTurnNotifEvents.values().next().value;
      recentTurnNotifEvents.delete(firstKey);
    }
  }

  const permLevel = chrome.notifications?.getPermissionLevel
    ? await new Promise((resolve) => chrome.notifications.getPermissionLevel((lvl) => resolve(lvl || 'unknown')))
    : 'unknown';
  if (permLevel !== 'granted') {
    return { ok: false, reason: 'notifications_blocked', notificationLevel: permLevel };
  }

  const notifId = `turn_${kind || 'evt'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  notificationToChatMap.set(notifId, {
    url: senderTab?.url || 'https://app.respond.io',
    tabId: tabId || senderTab?.id || null,
    focusOnly: true
  });

  chrome.notifications.create(notifId, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: title || 'RespondRadar · Solicitud de Toma',
    message: message || 'Tienes una actualización de turno en el Auto-Apartador.',
    priority: 2,
    requireInteraction: kind === 'incoming_request' || kind === 'escalation'
  });

  return { ok: true, notificationId: notifId };
}

function getRadarServerDayInfo(serverNowMs = Date.now()) {
  const tzOffsetMs = 5 * 3600 * 1000;
  const shiftedMs = (Number(serverNowMs) || Date.now()) - tzOffsetMs;
  const d = new Date(shiftedMs);
  const dayKey = d.toISOString().slice(0, 10);
  const dayStartServerMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0) + tzOffsetMs;
  return { dayKey, dayStartServerMs };
}

function computeAccumulatedDailyUsedMs(lock, serverNowMs = Date.now()) {
  const { dayKey, dayStartServerMs } = getRadarServerDayInfo(serverNowMs);
  const startedAt = Number(lock?.startedAt) || serverNowMs;
  const effectiveStart = Math.max(startedAt, dayStartServerMs);
  const priorUsed = (lock?.dailyUsageDate === dayKey) ? (Number(lock?.dailyUsedBeforeSessionMs) || 0) : 0;
  return priorUsed + Math.max(0, (Number(serverNowMs) || Date.now()) - effectiveStart);
}

async function flushDailyUsageSnapshot(userKey, lock, serverNowMs) {
  if (!userKey || !lock || !lock.startedAt) return;
  const { dayKey } = getRadarServerDayInfo(serverNowMs);
  const totalUsedMs = computeAccumulatedDailyUsedMs(lock, serverNowMs);
  await Promise.all([
    proxyFirebaseRequest({
      path: `radar_hub/rules/${userKey}`,
      method: 'PATCH',
      bodyObj: {
        userKey,
        dailyUsageDate: dayKey,
        dailyUsedMs: totalUsedMs,
        updatedAt: { '.sv': 'timestamp' }
      }
    }),
    proxyFirebaseRequest({
      path: `radar_hub/users/${userKey}`,
      method: 'PATCH',
      bodyObj: {
        dailyUsageDate: dayKey,
        dailyUsedMs: totalUsedMs,
        activeMode: lock.mode || 'flash',
        lastSeen: { '.sv': 'timestamp' }
      }
    })
  ]);
}

async function releaseExactLeaseInFirebase(lease, reason = 'tab_closed') {
  if (!lease || !lease.sessionId || !lease.clientId) return;
  try {
    const getRes = await proxyFirebaseRequest({ path: 'radar_hub/activeLock', method: 'GET', useEtag: true, timeoutMs: 5000 });
    const cur = getRes.ok ? getRes.data : null;
    const srvNow = getRes.serverNowMs || Date.now();
    if (cur && cur.active && cur.clientId === lease.clientId && cur.sessionId === lease.sessionId) {
      if (lease.userKey) {
        await flushDailyUsageSnapshot(lease.userKey, cur, srvNow);
      }
      await proxyFirebaseRequest({
        path: 'radar_hub/activeLock',
        method: 'PUT',
        ifMatch: getRes.etag,
        bodyObj: {
          active: false,
          userKey: '',
          userName: '',
          clientId: '',
          tabId: '',
          sessionId: '',
          mode: '',
          modeLabel: '',
          startedAt: 0,
          lastHeartbeat: { '.sv': 'timestamp' },
          leadsInSession: 0,
          releasedBy: lease.userName || '',
          releasedReason: reason
        }
      });
    }
    if (lease.userKey) {
      await proxyFirebaseRequest({
        path: `radar_hub/users/${lease.userKey}`,
        method: 'PATCH',
        bodyObj: {
          isCurrentlyActive: false,
          activeMode: '',
          currentSessionId: null,
          lastSeen: { '.sv': 'timestamp' }
        }
      });
      await proxyFirebaseRequest({
        path: `radar_hub/users/${lease.userKey}/sessions/${lease.sessionId}`,
        method: 'PATCH',
        bodyObj: {
          endedAt: { '.sv': 'timestamp' },
          lastUpdatedAt: { '.sv': 'timestamp' },
          status: reason,
          leadsCount: Number(lease.leadsCount) || 0
        }
      });
    }
  } catch (e) {}
}

function ensureTurnLeaseLoop() {
  if (turnLeaseInterval) return;
  turnLeaseInterval = setInterval(async () => {
    if (activeTurnLeases.size === 0) {
      clearInterval(turnLeaseInterval);
      turnLeaseInterval = null;
      return;
    }
    turnLeaseTickCounter++;

    for (const [chromeTabId, entry] of Array.from(activeTurnLeases.entries())) {
      const lease = entry?.lease;
      if (!lease) {
        activeTurnLeases.delete(chromeTabId);
        continue;
      }

      try {
        const tab = await chrome.tabs.get(chromeTabId).catch(() => null);
        if (!tab || !tab.url || !tab.url.includes('respond.io')) {
          activeTurnLeases.delete(chromeTabId);
          await releaseExactLeaseInFirebase(lease, 'tab_left_respond');
          continue;
        }

        const getRes = await proxyFirebaseRequest({ path: 'radar_hub/activeLock', method: 'GET', useEtag: true, bypassCache: true, timeoutMs: 5500 });
        if (!getRes.ok) continue;
        const lock = getRes.data;
        const srvNow = getRes.serverNowMs || Date.now();

        if (!lock || !lock.active || lock.clientId !== lease.clientId || lock.sessionId !== lease.sessionId) {
          activeTurnLeases.delete(chromeTabId);
          try {
            entry.port?.postMessage({ type: 'LEASE_LOST', activeLock: lock || null, serverNowMs: srvNow });
          } catch (e) {}
          continue;
        }

        const dailyLimitMin = Number(lock.dailyLimitMinutes) || 0;
        const totalDailyUsed = computeAccumulatedDailyUsedMs(lock, srvNow);
        if (dailyLimitMin > 0 && totalDailyUsed >= dailyLimitMin * 60000) {
          activeTurnLeases.delete(chromeTabId);
          await releaseExactLeaseInFirebase(lease, 'daily_limit_reached');
          try {
            entry.port?.postMessage({
              type: 'LEASE_LOST',
              activeLock: { active: false, releasedReason: 'daily_limit_reached' },
              serverNowMs: srvNow
            });
          } catch (e) {}
          continue;
        }

        const updatedLock = {
          ...lock,
          lastHeartbeat: { '.sv': 'timestamp' },
          leadsInSession: Number(lease.leadsCount) || Number(lock.leadsInSession) || 0
        };
        const putRes = await proxyFirebaseRequest({
          path: 'radar_hub/activeLock',
          method: 'PUT',
          ifMatch: getRes.etag,
          bodyObj: updatedLock
        });
        if (putRes.status === 412) {
          const checkAgain = await proxyFirebaseRequest({ path: 'radar_hub/activeLock', method: 'GET', bypassCache: true, timeoutMs: 5000 });
          const cur = checkAgain.ok ? checkAgain.data : null;
          if (!cur || !cur.active || cur.sessionId !== lease.sessionId) {
            activeTurnLeases.delete(chromeTabId);
            try {
              entry.port?.postMessage({ type: 'LEASE_LOST', activeLock: cur || null, serverNowMs: checkAgain.serverNowMs });
            } catch (e) {}
          }
          continue;
        }

        const leadsChanged = (Number(lease.leadsCount) || 0) !== (Number(entry._lastFlushedLeads) || 0);
        if (lease.userKey && (turnLeaseTickCounter % 2 === 0 || leadsChanged)) {
          entry._lastFlushedLeads = Number(lease.leadsCount) || 0;
          await flushDailyUsageSnapshot(lease.userKey, lock, srvNow);
          if (lease.sessionId) {
            await proxyFirebaseRequest({
              path: `radar_hub/users/${lease.userKey}/sessions/${lease.sessionId}`,
              method: 'PATCH',
              bodyObj: {
                lastUpdatedAt: { '.sv': 'timestamp' },
                leadsCount: Number(lease.leadsCount) || 0
              }
            });
          }
        }
      } catch (e) {}
    }
  }, RADAR_FIRE_HEARTBEAT_MS);
}

chrome.runtime.onConnect.addListener((port) => {
  if (!port || port.name !== 'radar-turn-keepalive') return;
  const chromeTabId = port.sender?.tab?.id;
  if (!chromeTabId) return;

  port.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'START_LEASE' && msg.lease) {
      activeTurnLeases.set(chromeTabId, { port, lease: { ...msg.lease, leadsCount: Number(msg.lease.leadsCount) || 0 } });
      ensureTurnLeaseLoop();
    } else if (msg.type === 'UPDATE_LEASE_COUNT') {
      const entry = activeTurnLeases.get(chromeTabId);
      if (entry && entry.lease) {
        entry.lease.leadsCount = Number(msg.leadsCount) || 0;
      }
    } else if (msg.type === 'STOP_LEASE') {
      const entry = activeTurnLeases.get(chromeTabId);
      if (!msg.sessionId || entry?.lease?.sessionId === msg.sessionId) {
        activeTurnLeases.delete(chromeTabId);
      }
    }
  });

  port.onDisconnect.addListener(() => {
    const entry = activeTurnLeases.get(chromeTabId);
    if (entry && entry.port === port) {
      entry.port = null;
    }
  });
});

chrome.tabs.onRemoved.addListener((removedTabId) => {
  const entry = activeTurnLeases.get(removedTabId);
  if (entry && entry.lease) {
    activeTurnLeases.delete(removedTabId);
    releaseExactLeaseInFirebase(entry.lease, 'tab_closed');
  }
});
