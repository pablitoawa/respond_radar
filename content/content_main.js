// RespondRadar - Módulo 7
function requestScan() {
  if (!isExtensionValid()) {
    try { observer.disconnect(); } catch (e) {}
    return;
  }
  if (window.__radarFlashActive || (typeof flashApartadorState !== 'undefined' && flashApartadorState.active)) return;
  if (isInternalDomUpdate) return;
  if (scanDebounceTimer) return;
  scanDebounceTimer = setTimeout(() => {
    scanDebounceTimer = null;
    if (window.__radarFlashActive || (typeof flashApartadorState !== 'undefined' && flashApartadorState.active)) return;
    if (typeof scanInboxSidebar === 'function') scanInboxSidebar();
  }, 250);
}

const observer = new MutationObserver((mutations) => {
  if (!isExtensionValid()) {
    try { observer.disconnect(); } catch (e) {}
    return;
  }
  if (window.__radarFlashActive || (typeof flashApartadorState !== 'undefined' && flashApartadorState.active)) return;
  if (isInternalDomUpdate) return;

  let shouldScan = false;
  for (const m of mutations) {
    const target = m.target;
    if (target) {
      if (
        target.id === 'respond-radar-widget' ||
        target.id === 'radar-activity-pill' ||
        target.id === 'radar-activity-popover' ||
        target.closest?.('#respond-radar-widget, #radar-activity-pill, #radar-activity-popover')
      ) continue;
      if (target.classList?.contains('radar-chat-badge') || target.classList?.contains('radar-has-badge')) continue;
    }
    shouldScan = true;
    break;
  }

  if (shouldScan) {
    requestScan();
  }
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'SMOOTH_NAVIGATE_TO_CHAT') {
    const { url, conversationId } = message.payload || {};
    if (typeof performSmoothNavigation === 'function') {
      performSmoothNavigation(conversationId, url).then((success) => {
        sendResponse({ success: !!success });
      });
    } else {
      sendResponse({ success: false });
    }
    return true;
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') {
    if (changes.watchedLeads) {
      watchedLeads = changes.watchedLeads.newValue || {};
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
      if (typeof updateChatListBadges === 'function') updateChatListBadges();
    }
    if (changes.phraseTrackedLeads !== undefined) {
      phraseTrackedLeads = changes.phraseTrackedLeads.newValue || {};
    }
    if (changes.autoAssignQueue !== undefined) {
      autoAssignQueue = changes.autoAssignQueue.newValue || {};
      if (typeof updateChatListBadges === 'function') updateChatListBadges();
    }
    if (changes.soundEnabled !== undefined) {
      isSoundEnabled = changes.soundEnabled.newValue;
    }
    if (changes.widgetHidden !== undefined) {
      isWidgetHidden = changes.widgetHidden.newValue;
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
    }
    if (changes.dismissedLeads !== undefined) {
      dismissedLeads = changes.dismissedLeads.newValue || {};
    }
    if (changes.customTrackingPhrases !== undefined) {
      customTrackingPhrases = changes.customTrackingPhrases.newValue || [];
      try {
        localStorage.setItem('__radar_tracking_phrases', JSON.stringify(customTrackingPhrases));
      } catch (e) {}
      window.dispatchEvent(new CustomEvent('RADAR_SET_TRACKING_PHRASES', { detail: { phrases: customTrackingPhrases } }));
    }
    if (changes.flashGreetingMessage !== undefined) {
      const newGreeting = changes.flashGreetingMessage.newValue;
      FLASH_GREETING_MESSAGE = (typeof newGreeting === 'string' && newGreeting.trim()) ? newGreeting.trim() : DEFAULT_FLASH_GREETING;
      try {
        localStorage.setItem('__radar_flash_greeting', FLASH_GREETING_MESSAGE);
      } catch (e) {}
      window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_GREETING', { detail: { greeting: FLASH_GREETING_MESSAGE } }));
    }
    if (changes.flashTriggerKeywords !== undefined) {
      flashTriggerKeywords = (Array.isArray(changes.flashTriggerKeywords.newValue) && changes.flashTriggerKeywords.newValue.length)
        ? changes.flashTriggerKeywords.newValue
        : DEFAULT_FLASH_KEYWORDS;
      try {
        localStorage.setItem('__radar_flash_keywords', JSON.stringify(flashTriggerKeywords));
      } catch (e) {}
      window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_KEYWORDS', { detail: { keywords: flashTriggerKeywords } }));
      console.log('⚡ [RespondRadar] Palabras clave de campaña actualizadas:', flashTriggerKeywords);
    }
    if (changes.keyboardNavigationEnabled !== undefined) {
      keyboardNavigationEnabled = !!changes.keyboardNavigationEnabled.newValue;
    }
    if (changes.planPricesConfig !== undefined) {
      planPricesConfig = { ...planPricesConfig, ...(changes.planPricesConfig.newValue || {}) };
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
    }
    if (changes.radarOperatorName !== undefined) {
      const nextOp = String(changes.radarOperatorName.newValue || '').trim();
      radarOperatorName = nextOp;
      try {
        if (nextOp) localStorage.setItem('__radar_operator_name', nextOp);
        else localStorage.removeItem('__radar_operator_name');
      } catch (e) {}
      const hudNameEl = document.getElementById('radar-hud-operator-name');
      if (hudNameEl) hudNameEl.textContent = nextOp || 'Operador';
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
      if (typeof updateChatListBadges === 'function') updateChatListBadges();
    }
    if (changes.radarApartadorMode !== undefined) {
      const nextMode = typeof normalizeRadarApartadorMode === 'function'
        ? normalizeRadarApartadorMode(changes.radarApartadorMode.newValue)
        : String(changes.radarApartadorMode.newValue || 'flash');
      radarApartadorMode = nextMode;
      if (typeof flashApartadorState !== 'undefined') flashApartadorState.mode = nextMode;
      try {
        localStorage.setItem('__radar_apartador_mode', nextMode);
        sessionStorage.setItem('__radar_apartador_mode', nextMode);
      } catch (e) {}
      window.dispatchEvent(new CustomEvent('RADAR_SET_APARTADOR_MODE', { detail: { mode: nextMode } }));
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
      if (typeof renderFlashApartadorHUD === 'function' && typeof flashApartadorState !== 'undefined' && flashApartadorState.active) {
        renderFlashApartadorHUD();
      }
    }
    if (changes.radarHumanAgileSeconds !== undefined) {
      const nextSec = typeof normalizeRadarAgileSeconds === 'function'
        ? normalizeRadarAgileSeconds(changes.radarHumanAgileSeconds.newValue)
        : 3.0;
      if (typeof setRadarHumanAgileSecondsLocal === 'function') {
        setRadarHumanAgileSecondsLocal(nextSec, false);
      } else {
        radarHumanAgileSeconds = nextSec;
      }
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
      if (typeof renderFlashApartadorHUD === 'function' && typeof flashApartadorState !== 'undefined' && flashApartadorState.active) {
        renderFlashApartadorHUD();
      }
    }
    if (changes.autoPausaTagEnabled !== undefined) {
      if (typeof setAutoPausaTagEnabledLocal === 'function') {
        setAutoPausaTagEnabledLocal(Boolean(changes.autoPausaTagEnabled.newValue), false);
      } else {
        autoPausaTagEnabled = Boolean(changes.autoPausaTagEnabled.newValue);
        window.dispatchEvent(new CustomEvent('RADAR_SET_AUTO_PAUSA_TAG', { detail: { enabled: autoPausaTagEnabled } }));
      }
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
    }
    if (changes.radarActivityLogsByAccount !== undefined) {
      const nextLogs = changes.radarActivityLogsByAccount.newValue;
      radarActivityLogsByAccount = (nextLogs && typeof nextLogs === 'object' && !Array.isArray(nextLogs))
        ? nextLogs
        : {};
      if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
    }
    if (changes.radarActiveAccountKey !== undefined) {
      radarActiveAccountKey = changes.radarActiveAccountKey.newValue || null;
      if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
    }
    if (changes.radarBadgeMetric !== undefined) {
      radarBadgeMetric = changes.radarBadgeMetric.newValue === 'actions' ? 'actions' : 'leads';
    }
    if (changes.radarActivitySyncMetaByAccount !== undefined && changes.radarActivitySyncMetaByAccount.newValue) {
      radarActivitySyncMetaByAccount = changes.radarActivitySyncMetaByAccount.newValue;
    }
    if (changes.radarVpsSyncState !== undefined && changes.radarVpsSyncState.newValue) {
      radarVpsSyncState = { ...radarVpsSyncState, ...changes.radarVpsSyncState.newValue };
      if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
    }
  }
});

window.addEventListener('keydown', (e) => {
  if (e.altKey && (e.key === 'h' || e.key === 'H')) {
    e.preventDefault();
    if (typeof toggleWidgetVisibility === 'function') toggleWidgetVisibility();
  }
  if (keyboardNavigationEnabled && e.altKey && (e.key === 'ArrowDown' || e.key === 'Down')) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof navigateChatList === 'function') navigateChatList('down');
  }
  if (keyboardNavigationEnabled && e.altKey && (e.key === 'ArrowUp' || e.key === 'Up')) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof navigateChatList === 'function') navigateChatList('up');
  }
}, true);

window.addEventListener('click', (e) => {
  if (isMenuOpen && !e.target.closest('#respond-radar-widget')) {
    isMenuOpen = false;
    if (typeof updateWidgetUI === 'function') updateWidgetUI();
  }
  if (isFollowPopoverOpen && !e.target.closest('#respond-radar-widget')) {
    isFollowPopoverOpen = false;
    if (typeof updateWidgetUI === 'function') updateWidgetUI();
  }
});

const pollInterval = setInterval(() => {
  if (!isExtensionValid()) {
    clearInterval(pollInterval);
    try { observer.disconnect(); } catch (e) {}
    return;
  }
  if (window.__radarFlashActive || (typeof flashApartadorState !== 'undefined' && flashApartadorState.active)) {
    return;
  }
  if (window.location.href !== lastUrl) {
    lastUrl = window.location.href;
    if (typeof updateWidgetUI === 'function') updateWidgetUI();
    if (typeof updateChatNavAnchorFromCurrent === 'function') updateChatNavAnchorFromCurrent();
  }
  requestScan();
  if (typeof updateActivityLogPillUI === 'function') updateActivityLogPillUI();
}, 1200);

setInterval(() => {
  if (isExtensionValid()) {
    safeSendMessage({ type: 'HEARTBEAT_PULSE' });
  }
}, 3.5 * 60 * 1000);

setInterval(() => {
  if (isExtensionValid() && !document.hidden && !window.__radarFlashActive && typeof triggerVpsActivitySync === 'function') {
    triggerVpsActivitySync(false);
  }
}, 60 * 1000);

loadStoredData().then(() => {
  setTimeout(() => {
    if (isExtensionValid() && typeof triggerVpsActivitySync === 'function') {
      triggerVpsActivitySync(true);
    }
  }, 2200);
});
