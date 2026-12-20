// RespondRadar - Módulo 6: Auto-Apartador Flash ("The King")
// content/flash_apartador.js

// -------------------------------------------------------------------------
// Filtros y Verificación de Aptitud de Candidatos
// -------------------------------------------------------------------------

function isKingTriggerText(text) {
  if (typeof isFlashTriggerMatch === 'function') {
    return isFlashTriggerMatch(text);
  }
  if (!text) return false;
  const s = String(text).toLowerCase().replace(/^[↙↗↖↘▲▼►◄\s]+/, '').trim();
  if (/\bfx\s*[-_]?\s*(?:k+i+n+g+[s]?|r+e+y+[e]?s?|s+e+c+r+e+t+o+[s]?)\b/i.test(s) || s.includes('fxking') || s.includes('fxkings')) {
    return false;
  }
  // Excluir modismos coloquiales de "rey" (ej: "va rey", "dale rey", "gracias rey")
  if (/\b(?:va|dale|voy|ya|quedo|gracias|muchas\s+gracias|ok|okay|listo|bueno|de\s+una|hola|buenas|oye|ey|que\s+tal|si|no|claro|bien|dimelo|dime|saludos|como\s+estas|que\s+haces|que\s+paso|aqui|ahi|hermano|bro|crack|amigo)\s+r+e+y+[e]?s?\b/i.test(s)) {
    return false;
  }
  return /\b(?:k+i+n+g+[s]?|r+e+y+[e]?s?|s+e+c+r+e+t+o+[s]?)\b/i.test(s) || s.includes('👑');
}

function isCardTimestampOlderThanOneHour(timeText) {
  if (!timeText) return false;
  const s = timeText.toLowerCase().trim();

  // 1. Fechas pasadas obvias: ayer, semanas, días, meses del calendario o días de la semana
  if (
    s.includes('ayer') || s.includes('yesterday') ||
    (s.includes('hace') && (s.includes('d') || s.includes('sem'))) ||
    /\b\d+[dw]\b/.test(s) ||
    /\b(?:oct|nov|dic|ene|feb|mar|abr|may|jun|jul|ago|sep)\b/.test(s) ||
    /\b(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(s)
  ) {
    return true; // Es antiguo
  }

  // 2. Horas relativas ("1h", "2h", "3 horas", etc.) -> Mayor o igual a 1 hora
  const hourMatch = s.match(/\b(\d+)\s*(?:h|horas?|hrs?)\b/);
  if (hourMatch) {
    const h = parseInt(hourMatch[1], 10);
    if (h >= 1) return true; // Antiguo
  }

  // 3. Minutos relativos ("65m", "90 min")
  const minMatch = s.match(/\b(\d+)\s*(?:m|min|mins|minutos?)\b/);
  if (minMatch) {
    const m = parseInt(minMatch[1], 10);
    if (m > 60) return true; // Antiguo
    return false; // Fresco (< 60 min)
  }

  // 4. Hora del día ("3:13 PM", "10:30 am", "15:45")
  const clockMatch = s.match(/\b(\d{1,2}):(\d{2})(?:\s*(am|pm))?\b/i);
  if (clockMatch) {
    let hour = parseInt(clockMatch[1], 10);
    const minute = parseInt(clockMatch[2], 10);
    const ampm = (clockMatch[3] || '').toLowerCase();

    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;

    const now = new Date();
    const msgDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0);

    let diffMinutes = (now.getTime() - msgDate.getTime()) / (1000 * 60);
    if (diffMinutes < -10) {
      diffMinutes += 24 * 60;
    }

    if (diffMinutes > 60) {
      return true; // Mensaje de hace más de 1 hora
    }
  }

  return false;
}

// 🛡️ Detección rápida y síncrona de si el chat abierto en pantalla está cerrado o fue cerrado previamente por auto-close
function isOpenChatClosedConversation() {
  const fullView = document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [data-pw="conversation-view"], [class*="conversation-view"]');
  if (!fullView) return false;
  const text = (fullView.innerText || '').toLowerCase();
  if (
    text.includes('conversation closed') ||
    text.includes('conversación cerrada') ||
    text.includes('conversacion cerrada') ||
    text.includes('closed by auto-close') ||
    text.includes('closed by') ||
    text.includes('cerrada por') ||
    text.includes('cerrado por') ||
    text.includes('auto-close') ||
    text.includes('closed the conversation') ||
    text.includes('cerró la conversación') ||
    text.includes('cerro la conversacion') ||
    text.includes('cerrado por auto-close') ||
    text.includes('cerrada automáticamente') ||
    text.includes('cerrada automaticamente') ||
    text.includes('conversation reopened') ||
    text.includes('conversación reabierta') ||
    text.includes('reopened')
  ) {
    return true;
  }
  const eventPills = fullView.querySelectorAll(
    '.messenger-event-row, [is-event="true"], [data-pw*="event"], [class*="event"], ' +
    '[class*="pill"], [class*="chip"], [class*="badge"], [class*="activity"], ' +
    '[class*="system-message"], [data-pw*="system"], [class*="conversation-closed"], ' +
    '.v-chip, [class*="v-chip"]'
  );
  for (const p of eventPills) {
    if (p.closest?.('#respond-radar-widget, #radar-flash-hud, #radar-live-turn-pill, .radar-chat-badge, .radar-toast')) continue;
    const pt = (p.innerText || p.textContent || '').toLowerCase();
    if (
      pt.includes('closed') ||
      pt.includes('cerrad') ||
      pt.includes('auto-close') ||
      pt.includes('reopened') ||
      pt.includes('reabiert')
    ) {
      return true;
    }
  }
  return false;
}

function isEligibleUnassignedOrSalesAgent(cardInfo, cardEl) {
  if (!cardEl) return false;

  const cardText = (cardEl.innerText || '').toLowerCase();
  const assigneeEl = cardEl.querySelector('[data-pw="messages-conversation-item-assignee"]');
  const assigneeText = (assigneeEl?.innerText || '').toLowerCase();

  // 0. Si la tarjeta contiene mención explícita a conversación cerrada
  if (
    cardText.includes('conversation closed') ||
    cardText.includes('conversación cerrada') ||
    cardText.includes('auto-close') ||
    cardText.includes('cerrada por')
  ) {
    console.log('🛡️ [FlashApartador] Tarjeta omitida: Conversación cerrada detectada en la tarjeta.');
    return false;
  }

  // 0.1 CANDADO ESTRICTO DE LIFECYCLE STAGE (BLOQUEO TOTAL DE "PROCESS" / "ASSIGNED" / "CUSTOMER" / ETC.):
  // Cuando Respond.io cierra una conversación por auto-close después de 3 días (ej. Alexis Carrillo de Gabriela Moya),
  // el contacto queda "Unassigned" pero CONSERVA su etapa "Process" (o "Assigned" / "Customer" / "Follow-up").
  // Un lead virgen de anuncio SIEMPRE está en "New Lead" o sin etapa.
  const cardStageStr = String(cardInfo?.stage || '').toLowerCase().trim();
  if (cardStageStr && !cardStageStr.includes('new lead') && !cardStageStr.includes('nuevo')) {
    if (/\b(?:process|proceso|assigned|asignado|customer|cliente|follow|seguimiento|offer|oferta|booked|agendado|lost|perdido|vip|fu|closed|cerrado|qualified|calificado|pending|pendiente|active|activo)\b/i.test(cardStageStr)) {
      console.log(`🛡️ [FlashApartador] Tarjeta omitida: Lifecycle Stage "${cardInfo.stage}" detectado (No es New Lead). ¡NO TOCAR!`);
      return false;
    }
  }
  const lifecycleChips = cardEl.querySelectorAll('.lifecycle-variant, [class*="lifecycle"], [data-pw*="lifecycle"], .v-chip, [class*="chip"]');
  for (const chipEl of lifecycleChips) {
    const chipTxt = (chipEl.innerText || chipEl.textContent || '').toLowerCase().trim();
    if (chipTxt && !chipTxt.includes('new lead') && !chipTxt.includes('nuevo')) {
      if (/\b(?:process|proceso|assigned|asignado|customer|cliente|follow|seguimiento|offer|oferta|booked|agendado|lost|perdido|vip|fu|closed|cerrado|qualified|calificado)\b/i.test(chipTxt)) {
        console.log(`🛡️ [FlashApartador] Tarjeta omitida: Chip de Lifecycle "${chipTxt}" en tarjeta lateral (No es New Lead). ¡NO TOCAR!`);
        return false;
      }
    }
  }

  // 1. Si cardInfo detectó que ya es de Daniela Tacuri o Diego Tacuri
  if (cardInfo && (cardInfo.owner === 'Daniela (Mía)' || cardInfo.owner === 'Diego (Mío)' || cardInfo.owner === 'Diego')) {
    console.log('🛡️ [FlashApartador] Tarjeta omitida: Ya pertenece a Daniela o Diego Tacuri.');
    return false;
  }

  // 2. Si cardInfo ya detectó a un compañero de equipo específico
  if (cardInfo && typeof isTeammateName === 'function' && isTeammateName(cardInfo.owner)) {
    console.log(`🛡️ [FlashApartador] Tarjeta omitida: Asignada a compañero "${cardInfo.owner}".`);
    return false;
  }

  // 3. Inspeccionar atributos del cesionario si existe
  const assigneeAttrs = assigneeEl ? [
    assigneeEl.getAttribute('title') || '',
    assigneeEl.getAttribute('aria-label') || '',
    assigneeEl.getAttribute('data-tooltip') || '',
    assigneeText,
    ...Array.from(assigneeEl.querySelectorAll('img[alt]')).map(i => i.alt || ''),
    ...Array.from(assigneeEl.querySelectorAll('[title]')).map(i => i.title || '')
  ].join(' ').toLowerCase() : '';

  // 4. Si los atributos indican Daniela Tacuri -> Ya es nuestro
  if (
    assigneeAttrs.includes('daniela tacuri') ||
    (assigneeAttrs.includes('daniela') && !assigneeAttrs.includes('moya'))
  ) {
    return false;
  }

  // 5. Si los atributos indican Diego Tacuri -> PROHIBIDO
  if (
    assigneeAttrs.includes('diego tacuri') ||
    assigneeAttrs.includes('diego tacu') ||
    assigneeAttrs.includes('dutandiego') ||
    assigneeAttrs.includes('1073785') ||
    /\bdiego\b/i.test(assigneeAttrs)
  ) {
    console.log('🛡️ [FlashApartador] Tarjeta omitida: Pertenece a Diego Tacuri.');
    return false;
  }

  // 6. Si los atributos del cesionario coinciden con un compañero humano de la lista
  if (assigneeAttrs && typeof isTeammateName === 'function' && isTeammateName(assigneeAttrs)) {
    console.log(`🛡️ [FlashApartador] Tarjeta omitida: Compañero de equipo detectado en cesionario.`);
    return false;
  }

  // 7. REGLA ESTRICTA DE 1 HORA: Descartar leads antiguos (> 1h) o con fechas pasadas
  const timeEl = cardEl.querySelector('time, [class*="time"], [data-pw*="time"], [class*="date"]');
  const timeText = (timeEl?.innerText || '').toLowerCase();
  if (isCardTimestampOlderThanOneHour(timeText)) {
    console.log(`🛡️ [FlashApartador] Tarjeta omitida: Mensaje antiguo (> 1h o fecha pasada: "${timeText}").`);
    return false;
  }

  // 8. Detección Positiva Exclusiva de Sales Agent / Agente IA o Sin Asignar (nunca fotos o iniciales humanas)
  const hasHumanPhoto = !!assigneeEl?.querySelector('img[src*="googleusercontent"], img[src*="profile_avatar"], img[src*="avatar"]') &&
    !assigneeAttrs.includes('sales agent') && !assigneeAttrs.includes('ai agent') && !assigneeAttrs.includes('bot');
  if (hasHumanPhoto) {
    console.log('🛡️ [FlashApartador] Tarjeta omitida: Foto real de asesor humano en cesionario.');
    return false;
  }

  const rawAssigneeInner = (assigneeEl?.innerText || '').trim();
  const hasHumanInitials = Boolean(assigneeEl && !assigneeEl.querySelector('i, svg, img') && /^[a-zA-ZáéíóúÁÉÍÓÚñÑ]{1,3}$/.test(rawAssigneeInner));
  if (hasHumanInitials) {
    console.log('🛡️ [FlashApartador] Tarjeta omitida: Iniciales de asesor humano sin foto en cesionario.');
    return false;
  }

  const hasSquareBotIcon = !!assigneeEl?.querySelector('.icon-custom-user-square-bold, [class*="custom-user"], [class*="robot"], [class*="ai-agent"], [data-id*="ai-agent"]');
  const hasNonPhotoBotSilhouette = Boolean(assigneeEl && !hasHumanPhoto && !hasHumanInitials && assigneeEl.querySelector('i, svg'));
  const hasEmojiInAssignee = /\p{Extended_Pictographic}/u.test(assigneeAttrs) || /\p{Extended_Pictographic}/u.test(rawAssigneeInner);
  const isSalesAgent = (
    hasSquareBotIcon ||
    hasNonPhotoBotSilhouette ||
    hasEmojiInAssignee ||
    assigneeAttrs.includes('sales agent') ||
    assigneeAttrs.includes('sales_agent') ||
    assigneeAttrs.includes('ai agent') ||
    assigneeAttrs.includes('agente ia') ||
    assigneeAttrs.includes('agente de ia') ||
    assigneeAttrs.includes('asistente ia') ||
    assigneeAttrs.includes('agent') ||
    cardText.includes('sales agent') ||
    (cardInfo && cardInfo.owner === 'Sales Agent')
  );
  const isUnassigned = (!assigneeEl || assigneeAttrs.includes('sin asignar') || assigneeAttrs.includes('unassigned') || assigneeAttrs.includes('asignar') || (cardInfo && cardInfo.owner === 'Sin asignar')) && !hasHumanPhoto;

  // 9. CANDADO DE RESPUESTA SALIENTE: Bloquear respuestas salientes (↗) de asesores humanos,
  // pero permitir si SOLO el Sales Agent acaba de enviar su saludo inicial automático ("Hola, ¿qué tal? ¿Qué edad tienes...")
  const hasOutgoingPreview = Boolean(cardInfo?.isOutgoingArrow || cardText.includes('↗') || cardText.includes('tú:') || cardText.includes('you:'));
  if (hasOutgoingPreview) {
    const snippetLow = String(cardInfo?.snippet || cardText || '').toLowerCase();
    const isShortSalesAgentGreeting = Boolean(
      isSalesAgent &&
      !snippetLow.includes('vip') &&
      !snippetLow.includes('hfm') &&
      !snippetLow.includes('broker') &&
      !snippetLow.includes('150') &&
      !snippetLow.includes('cupo') &&
      !snippetLow.includes('comprobante') &&
      (
        snippetLow.includes('qué edad tienes') ||
        snippetLow.includes('que edad tienes') ||
        snippetLow.includes('en qué país') ||
        snippetLow.includes('en que pais') ||
        snippetLow.includes('hola, ¿qué tal') ||
        snippetLow.includes('hola, que tal') ||
        snippetLow.includes('de qué país') ||
        snippetLow.includes('de que pais')
      )
    );
    if (!isShortSalesAgentGreeting) {
      console.log('🛡️ [FlashApartador] Tarjeta omitida: Ya existe respuesta saliente previa (↗). ¡No tocar!');
      return false;
    }
  }

  // Solo es elegible si se confirma positivamente como Sales Agent / Bot IA o Sin Asignar
  if (isSalesAgent || isUnassigned) {
    return true;
  }

  // 10. CANDADO DE MÁXIMA SEGURIDAD:
  // Si no se confirmó explícitamente como "Sales Agent" ni "Sin Asignar", se asume asesor humano ajeno. PROHIBIDO TOCAR.
  console.log('🛡️ [FlashApartador] Tarjeta omitida: No confirmada como Sales Agent ni Sin Asignar (cesionario humano ajeno).');
  return false;
}

// -------------------------------------------------------------------------
// Registro y Rastreo de Leads Apartados en la Sesión
// -------------------------------------------------------------------------

function recordLeadApartado({ id, name, text, channel, source }) {
  if (!id) return;
  const cId = String(id);
  const existing = flashApartadorState.apartadosList.find(x => x.id === cId);
  if (!existing) {
    const record = {
      id: cId,
      name: name || `Lead #${cId}`,
      text: text || 'King',
      channel: channel || 'instagram',
      source: source || 'Flash 0ms',
      timestamp: Date.now(),
      timeFormatted: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      url: `https://app.respond.io/space/${apiSessionState?.spaceId || '384258'}/inbox/${cId}`,
      locked: true
    };
    flashApartadorState.apartadosList.push(record);
    try {
      localStorage.setItem('__radar_session_apartados', JSON.stringify(flashApartadorState.apartadosList));
    } catch (e) { }
    console.log(`📋 [RespondRadar] Lead registrado en sesión: "${record.name}" (${record.id}) vía ${record.source}`);
    if (typeof syncCapturedLeadToFirebase === 'function') {
      syncCapturedLeadToFirebase(record);
    }
  }
}

// -------------------------------------------------------------------------
// Envío Rápido de Saludo y Auto-Asignación Directa
// -------------------------------------------------------------------------

// Mapa de canales detectados en tiempo real por WebSocket
const socketChannelMap = new Map();

// Disparador de Victoria por API de Respond.io (Intercepción Network)
function trigger0msApiTakeover(conversationId, greetingText, name, contactChannelId, channel) {
  return new Promise((resolve) => {
    let resolved = false;

    const handler = (e) => {
      const res = e.detail;
      if (res && String(res.conversationId) === String(conversationId)) {
        window.removeEventListener('RADAR_API_TAKEOVER_RESULT', handler);
        resolved = true;
        resolve(res);
      }
    };

    window.addEventListener('RADAR_API_TAKEOVER_RESULT', handler);

    window.dispatchEvent(new CustomEvent('RADAR_EXEC_API_TAKEOVER', {
      detail: {
        conversationId,
        name: name || '',
        greetingText: greetingText || FLASH_GREETING_MESSAGE,
        contactChannelId,
        channel,
        spaceId: apiSessionState?.spaceId || '384258'
      }
    }));

    // Timeout seguro de 3500ms para permitir respuesta de red sin falsos timeouts
    setTimeout(() => {
      if (!resolved) {
        window.removeEventListener('RADAR_API_TAKEOVER_RESULT', handler);
        resolve({ ok: false, error: 'timeout' });
      }
    }, 3500);
  });
}

// Registro de conversaciones que ya recibieron saludo en esta sesión (Anti-Duplicados en Memoria)
const sentGreetingConversationIds = new Set();
const countedApartadosIds = new Set();
const lockedTurboNames = new Set();
const humanSocketQueue = [];

function buildHumanAgileProfile(secondsRaw = null) {
  const hasExplicitSeconds = secondsRaw !== null && secondsRaw !== undefined;
  const sec = typeof normalizeRadarAgileSeconds === 'function'
    ? normalizeRadarAgileSeconds(hasExplicitSeconds ? secondsRaw : (typeof getRadarHumanAgileSeconds === 'function' ? getRadarHumanAgileSeconds() : 3.0))
    : 3.0;
  const totalMs = Math.round(sec * 1000);
  return {
    id: 'human_agile',
    shortLabel: 'Humano Ágil',
    targetSeconds: sec,
    fixedCustomTarget: hasExplicitSeconds,
    reactMin: Math.max(120, Math.round(totalMs * 0.24)),
    reactMax: Math.max(180, Math.round(totalMs * 0.34)),
    readMin: Math.max(80, Math.round(totalMs * 0.12)),
    readMax: Math.max(120, Math.round(totalMs * 0.20)),
    assignGapMin: 60,
    assignGapMax: 100,
    typeMin: Math.max(100, Math.round(totalMs * 0.22)),
    typeMax: Math.max(180, Math.round(totalMs * 0.34)),
    sendBeatMin: 35,
    sendBeatMax: 75,
    cooldownMin: 120,
    cooldownMax: 220,
    targetBudgetMs: totalMs
  };
}

function resolveHumanLeadTargetMs(humanProfile, jitterRatio = 0) {
  if (!humanProfile) return 0;
  let baseSec = Number(humanProfile.targetSeconds) || 3.0;
  if (!humanProfile.fixedCustomTarget && typeof getRadarHumanAgileSeconds === 'function') {
    baseSec = getRadarHumanAgileSeconds();
  }
  const baseMs = Math.round(baseSec * 1000);
  // Variación natural acotada (±5%, tope ±180ms) para que cambios como 2.6s vs 3.0s vs 3.5s vs 4.0s se distingan claramente
  const deltaMs = Math.min(180, Math.max(40, Math.round(baseMs * 0.05)));
  const clampedRatio = Math.max(-1, Math.min(1, Number(jitterRatio) || 0));
  return Math.max(500, Math.round(baseMs + clampedRatio * deltaMs));
}

const HUMAN_APARTADOR_PROFILES = {
  get human_agile() {
    return buildHumanAgileProfile();
  }
};

function randomHumanJitterMs(min, max) {
  const lo = Math.max(0, Number(min) || 0);
  const hi = Math.max(lo, Number(max) || lo);
  // Distribución triangular suave para simular variabilidad humana real
  const r = (Math.random() + Math.random()) / 2;
  return Math.round(lo + r * (hi - lo));
}

async function sleepAbortableMs(ms) {
  const total = Math.max(0, Number(ms) || 0);
  if (total === 0) return !!flashApartadorState.active;
  let elapsed = 0;
  while (elapsed < total) {
    if (!flashApartadorState.active) return false;
    const chunk = Math.min(120, total - elapsed);
    await new Promise(r => setTimeout(r, chunk));
    elapsed += chunk;
  }
  return !!flashApartadorState.active;
}

function isOtherHumanAssigneeStatus(st) {
  return Boolean(st && (st.isOtherHuman || (!st.isAllowed && !st.isSalesAgent && !st.isUnassigned && !st.isMine)));
}

function clickAsumirButtonIfPresent(_conversationId = null, _deactivateAi = false) {
  const btn = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
  if (btn) {
    if (typeof clickElementByCoordinates === 'function') clickElementByCoordinates(btn);
    if (typeof triggerRadixClick === 'function') triggerRadixClick(btn);
    if (typeof triggerPointerClick === 'function') triggerPointerClick(btn);
    if (typeof btn.click === 'function') btn.click();
  }
  try {
    window.dispatchEvent(new CustomEvent('RADAR_CLICK_TAKEOVER_MAIN'));
  } catch (e) { }
  return Boolean(btn);
}

async function sleepHumanAwareMs(ms, options = {}) {
  const total = Math.max(0, Number(ms) || 0);
  const checkAssignee = () => {
    if (!flashApartadorState.active) return { ok: false, reason: 'aborted' };
    if (options.targetCId && (sentGreetingConversationIds.has(options.targetCId) || (options.targetNameLower && lockedTurboNames.has(options.targetNameLower)))) {
      return { ok: false, reason: 'already_sent' };
    }
    if (options.checkOpenChat && typeof getOpenChatAssigneeStatus === 'function') {
      let st = getOpenChatAssigneeStatus();
      if (
        options.allowSelfClaimOnce &&
        isOtherHumanAssigneeStatus(st) &&
        typeof resolveDomSelfIdentity === 'function' &&
        resolveDomSelfIdentity().seatNames.length === 0 &&
        typeof rememberDomSelfAssignedLabel === 'function'
      ) {
        const learned = rememberDomSelfAssignedLabel(st.name);
        if (learned) {
          st = getOpenChatAssigneeStatus();
        }
      }
      if (isOtherHumanAssigneeStatus(st)) {
        return { ok: false, reason: 'taken_by_human', takenBy: st.name || 'compañero' };
      }
    }
    if (
      options.checkInboxCard &&
      options.targetCard &&
      options.targetCard !== document.body &&
      typeof analyzeInboxCard === 'function' &&
      typeof isEligibleUnassignedOrSalesAgent === 'function'
    ) {
      try {
        const refreshed = analyzeInboxCard(options.targetCard);
        if (refreshed && !isEligibleUnassignedOrSalesAgent(refreshed, options.targetCard)) {
          return { ok: false, reason: 'taken_by_human', takenBy: refreshed.assignee || refreshed.assigneeName || 'compañero' };
        }
      } catch (e) { }
    }
    return null;
  };

  const immediate = checkAssignee();
  if (immediate) return immediate;
  const getRemainingWait = (elapsedSoFar) => {
    if (typeof options.getDynamicRemainingMs === 'function') {
      return Math.max(0, Number(options.getDynamicRemainingMs()) || 0);
    }
    return Math.max(0, total - elapsedSoFar);
  };
  if (getRemainingWait(0) <= 0) return { ok: true };

  let elapsed = 0;
  let guardTicks = 0;
  while (guardTicks++ < 400) {
    const rem = getRemainingWait(elapsed);
    if (rem <= 0) break;
    const chunk = Math.min(80, rem);
    await new Promise(r => setTimeout(r, chunk));
    elapsed += chunk;
    const mid = checkAssignee();
    if (mid) return mid;
  }
  return { ok: true };
}

function getPreferredApartadorMode() {
  const raw = flashApartadorState?.mode ||
    (typeof radarApartadorMode === 'string' && radarApartadorMode) ||
    (() => { try { return localStorage.getItem('__radar_apartador_mode') || ''; } catch (e) { return ''; } })() ||
    'flash';
  return typeof normalizeRadarApartadorMode === 'function' ? normalizeRadarApartadorMode(raw) : raw;
}

function setPreferredApartadorModeLocal(nextMode, persist = true) {
  const clean = typeof normalizeRadarApartadorMode === 'function' ? normalizeRadarApartadorMode(nextMode) : (nextMode || 'flash');
  try { radarApartadorMode = clean; } catch (e) {}
  flashApartadorState.mode = clean;
  try {
    sessionStorage.setItem('__radar_apartador_mode', clean);
    if (persist) localStorage.setItem('__radar_apartador_mode', clean);
  } catch (e) {}
  if (persist) {
    try {
      if (typeof safeStorageSet === 'function') {
        safeStorageSet({ radarApartadorMode: clean });
      } else if (chrome?.storage?.local) {
        chrome.storage.local.set({ radarApartadorMode: clean });
      }
    } catch (e) {}
  }
  window.dispatchEvent(new CustomEvent('RADAR_SET_APARTADOR_MODE', { detail: { mode: clean } }));
  if (flashApartadorState.active) {
    window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_ACTIVE', { detail: { active: true, mode: clean } }));
  }
  return clean;
}

function enqueueHumanSocketCandidate(cId) {
  if (!cId) return;
  const idStr = String(cId);
  if (
    flashApartadorState.processedIds.has(idStr) ||
    sentGreetingConversationIds.has(idStr) ||
    humanSocketQueue.includes(idStr)
  ) {
    return;
  }
  humanSocketQueue.push(idStr);
  if (humanSocketQueue.length > 30) {
    humanSocketQueue.shift();
  }
}

async function sendFlashKingGreeting(conversationId = null, options = {}) {
  const GREETING = FLASH_GREETING_MESSAGE || (typeof DEFAULT_FLASH_GREETING !== 'undefined' ? DEFAULT_FLASH_GREETING : "Hola, cómo estás? De donde eres y qué edad tienes?");
  const humanProfile = options?.humanProfile || null;
  let sent = false;
  let assigned = false;
  const urlConvId = (typeof parseCurrentUrl === 'function' && parseCurrentUrl().conversationId) ? String(parseCurrentUrl().conversationId) : null;
  const cIdStr = (conversationId && !String(conversationId).startsWith('tmp_'))
    ? String(conversationId)
    : (urlConvId || (conversationId ? String(conversationId) : null));
  const activeNameLower = (typeof getActiveContactName === 'function' ? (getActiveContactName() || '') : '').toLowerCase().trim();

  // 0. Comprobación en memoria (por ID numérico, ID de URL y nombre bloqueado por Turbo)
  if (
    (cIdStr && sentGreetingConversationIds.has(cIdStr)) ||
    (urlConvId && sentGreetingConversationIds.has(urlConvId)) ||
    (activeNameLower && lockedTurboNames.has(activeNameLower))
  ) {
    console.log(`🛡️ [FlashApartador Anti-Doble] Conversación ${cIdStr || urlConvId} (${activeNameLower}) ya recibió saludo por Turbo/sesión. Evitando envío doble.`);
    if (cIdStr) sentGreetingConversationIds.add(cIdStr);
    if (urlConvId) sentGreetingConversationIds.add(urlConvId);
    assigned = await assignConversationToMe();
    return { ok: true, sent: true, assigned, alreadySent: true };
  }

  // 0.1 Comprobación Cross-Tab de candado atómico (Multi-Pestaña)
  const checkIds = Array.from(new Set([cIdStr, urlConvId].filter(Boolean)));
  for (const idToCheck of checkIds) {
    try {
      const lockKey = `__radar_king_lock_${idToCheck}`;
      const lockVal = localStorage.getItem(lockKey);
      if (lockVal) {
        const lockTime = parseInt(lockVal, 10);
        if (Date.now() - lockTime < 45000) {
          console.log(`🛡️ [FlashApartador Candado Atómico] Conversación ${idToCheck} ya fue reclamada por Turbo/otra pestaña. Cancelando saludo DOM.`);
          sentGreetingConversationIds.add(idToCheck);
          if (cIdStr) sentGreetingConversationIds.add(cIdStr);
          assigned = await assignConversationToMe();
          return { ok: true, sent: true, assigned, alreadySent: true };
        }
      }
      localStorage.setItem(lockKey, String(Date.now()));
    } catch (e) { }
  }

  // 1. Comprobación en el DOM: si el saludo ya fue enviado y aparece en las burbujas, no reenviar
  if (typeof hasGreetingAlreadyBeenSent === 'function' && hasGreetingAlreadyBeenSent(GREETING)) {
    console.log('🛡️ [FlashApartador Anti-Doble] Saludo ya fue enviado previamente en este chat según el DOM.');
    if (cIdStr) sentGreetingConversationIds.add(cIdStr);
    assigned = await assignConversationToMe();
    return { ok: true, sent: true, assigned, alreadySent: true };
  }

  if (humanProfile) {
    console.log(`🧑 [Apartador ${humanProfile.shortLabel}] Esperando ritmo humano y enviando saludo directo (sin apartar antes de tiempo)...`);
    const st0 = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
    if (isOtherHumanAssigneeStatus(st0)) {
      return { ok: false, sent: false, assigned: false, reason: 'taken_by_human', takenBy: st0.name || 'compañero' };
    }
    if (st0?.isMine) assigned = true;

    const leadJitterRatio = Number.isFinite(Number(options?.leadJitterRatio))
      ? Number(options.leadJitterRatio)
      : (Math.random() * 2 - 1);
    const initialTargetMs = resolveHumanLeadTargetMs(humanProfile, leadJitterRatio) || (Number(humanProfile.targetBudgetMs) || 3000);

    flashApartadorState.statusText = `✍️ Preparando saludo (${humanProfile.shortLabel} · ${(initialTargetMs / 1000).toFixed(1)}s)...`;
    renderFlashApartadorHUD();

    // 1. Cumplir la pausa natural configurada ANTES de tocar Asumir o escribir,
    // descontando con precisión el tiempo real que toma Asumir + escribir + triggerMessageSend (~255ms-460ms).
    const rawTypeDelay = randomHumanJitterMs(humanProfile.typeMin, humanProfile.typeMax);
    const minTypeFloor = humanProfile.id === 'human_agile' ? 0 : 450;
    const initialAsumirBtn = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
    const needsAsumirInitial = Boolean(st0?.isSalesAgent || initialAsumirBtn);
    // Reserva: ~460ms si Sales Agent ya requiere Asumir + composer; ~360ms si no (deja ~105ms de margen por si Sales Agent aparece al final)
    const initialReserveMs = needsAsumirInitial ? 460 : 360;
    let typingDelay = Math.max(minTypeFloor, rawTypeDelay);

    if (options?.tDomStart && initialTargetMs > 0) {
      const totalElapsedSoFar = Math.max(0, Math.round(performance.now() - options.tDomStart));
      typingDelay = Math.max(minTypeFloor, initialTargetMs - totalElapsedSoFar - initialReserveMs);
    }

    if (typingDelay >= 35) {
      const typeWait = await sleepHumanAwareMs(typingDelay, {
        checkOpenChat: true,
        targetCId: cIdStr,
        targetNameLower: activeNameLower,
        allowSelfClaimOnce: assigned,
        getDynamicRemainingMs: (options?.tDomStart && initialTargetMs > 0)
          ? () => {
            const curTarget = resolveHumanLeadTargetMs(humanProfile, leadJitterRatio) || initialTargetMs;
            const curAsumir = Boolean(
              (typeof findAsumirButton === 'function' && findAsumirButton()) ||
              (typeof getOpenChatAssigneeStatus === 'function' && getOpenChatAssigneeStatus()?.isSalesAgent)
            );
            const curReserve = curAsumir ? 460 : 360;
            return Math.max(0, curTarget - Math.max(0, Math.round(performance.now() - options.tDomStart)) - curReserve);
          }
          : null
      });
      if (!typeWait.ok) {
        return { ok: false, sent: false, assigned, reason: typeWait.reason, takenBy: typeWait.takenBy };
      }
    }

    if (!flashApartadorState.active || (cIdStr && sentGreetingConversationIds.has(cIdStr))) {
      return { ok: false, sent: false, assigned, reason: 'aborted_or_already_sent' };
    }

    // Releer el objetivo por si el operador ajustó "Tiempo Ágil" en caliente durante la espera
    const liveTargetMs = resolveHumanLeadTargetMs(humanProfile, leadJitterRatio) || initialTargetMs;

    // 2. Si NO apareció Sales Agent durante la espera principal, consumir el pequeño margen restante antes de escribir
    const midAsumirBtn = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
    const stMid = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
    if (isOtherHumanAssigneeStatus(stMid)) {
      return { ok: false, sent: false, assigned: false, reason: 'taken_by_human', takenBy: stMid.name || 'compañero' };
    }
    if (stMid?.isMine) assigned = true;

    if (!midAsumirBtn && !stMid?.isSalesAgent && options?.tDomStart) {
      const elapsedMid = Math.max(0, Math.round(performance.now() - options.tDomStart));
      // Dejar ~255ms para escribir + 35ms settle + ~175ms de triggerMessageSend
      const tailPadMs = liveTargetMs - elapsedMid - 255;
      if (tailPadMs >= 35 && tailPadMs <= 600) {
        const tailWait = await sleepHumanAwareMs(tailPadMs, {
          checkOpenChat: true,
          targetCId: cIdStr,
          targetNameLower: activeNameLower,
          allowSelfClaimOnce: assigned
        });
        if (!tailWait.ok) {
          return { ok: false, sent: false, assigned, reason: tailWait.reason, takenBy: tailWait.takenBy };
        }
      }
    }

    // 3. Verificación final antes de actuar: si un compañero humano lo tomó durante la espera, respetar y salir.
    const stFinal = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
    if (isOtherHumanAssigneeStatus(stFinal)) {
      return { ok: false, sent: false, assigned: false, reason: 'taken_by_human', takenBy: stFinal.name || 'compañero' };
    }
    if (stFinal?.isMine) assigned = true;

    if (typeof hasGreetingAlreadyBeenSent === 'function' && hasGreetingAlreadyBeenSent(GREETING)) {
      if (cIdStr) sentGreetingConversationIds.add(cIdStr);
      return { ok: true, sent: true, assigned, alreadySent: true };
    }

    // 4. Si SOLO Sales Agent bloquea el compositor (botón "Asumir"), pulsar "Asumir" para desbloquearlo
    // (en Respond.io "Asumir" ya asigna automáticamente; si está Sin asignar, NO apartamos antes de enviar).
    const finalAsumir = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
    let composer = null;
    if (stFinal?.isSalesAgent || finalAsumir) {
      clickAsumirButtonIfPresent(cIdStr);
      composer = await ensureTakeoverAndComposerReady(1600);
      assigned = true;
    } else {
      composer = (typeof findChatComposer === 'function' ? findChatComposer() : null) ||
        await ensureTakeoverAndComposerReady(1400);
    }

    if (!composer) {
      console.warn('⚠️ [Apartador Humano] No se encontró el editor de mensajes.');
      return { ok: false, sent: false, assigned, reason: 'composer_not_found' };
    }

    // 5. Escribir y enviar el saludo directamente (sin pausas largas post-Asumir que puedan auto-abortar)
    composer.focus();
    const checkComposerFailed = (res, compEl) => {
      const hasTxt = Boolean((compEl?.innerText || compEl?.textContent || compEl?.value || '').trim().length > 0);
      return res === false || (!res && !hasTxt);
    };
    let wroteRes = await writeTextIntoComposer(composer, GREETING);
    if (checkComposerFailed(wroteRes, composer)) {
      console.warn('⚠️ [Apartador Humano] writeTextIntoComposer no confirmó el texto; verificando Asumir y reintentando editor...');
      if ((typeof findAsumirButton === 'function' && findAsumirButton()) || (typeof getOpenChatAssigneeStatus === 'function' && getOpenChatAssigneeStatus()?.isSalesAgent)) {
        clickAsumirButtonIfPresent(cIdStr);
        composer = (await ensureTakeoverAndComposerReady(1500)) || composer;
        assigned = true;
      }
      const freshComposer = typeof findChatComposer === 'function' ? findChatComposer() : composer;
      if (freshComposer) {
        composer = freshComposer;
        composer.focus();
        wroteRes = await writeTextIntoComposer(composer, GREETING);
      }
      if (checkComposerFailed(wroteRes, composer)) {
        console.warn('⚠️ [Apartador Humano] Falló escritura en compositor tras reintento.');
        return { ok: false, sent: false, assigned, reason: 'composer_write_failed' };
      }
    }

    await new Promise(r => setTimeout(r, 35));

    // Alinear micro-pausa final justo antes del clic de envío (~175ms de confirmación de triggerMessageSend)
    if (options?.tDomStart) {
      const elapsedReady = Math.max(0, Math.round(performance.now() - options.tDomStart));
      const alignPadMs = liveTargetMs - elapsedReady - 175;
      if (alignPadMs >= 25 && alignPadMs <= 350) {
        await new Promise(r => setTimeout(r, alignPadMs));
      }
    }

    const stPreSend = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
    if (isOtherHumanAssigneeStatus(stPreSend)) {
      return { ok: false, sent: false, assigned: false, reason: 'taken_by_human', takenBy: stPreSend.name || 'compañero' };
    }

    // Si Sales Agent interrumpió justo antes del clic de envío, asumir y reescribir
    const preSendAsumir = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
    if (preSendAsumir) {
      clickAsumirButtonIfPresent(cIdStr);
      const recoveredComp = await ensureTakeoverAndComposerReady(1500);
      if (recoveredComp) {
        composer = recoveredComp;
        await writeTextIntoComposer(composer, GREETING);
      }
      assigned = true;
    }

    sent = await triggerMessageSend(composer);
    if (!sent) {
      const postFailSt = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
      const postFailAsumir = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
      if (!isOtherHumanAssigneeStatus(postFailSt) && (postFailSt?.isSalesAgent || postFailAsumir)) {
        console.log('🔄 [Apartador Humano] Sales Agent interrumpió justo al enviar; asumiendo y reintentando envío único...');
        clickAsumirButtonIfPresent(cIdStr);
        const recComp = await ensureTakeoverAndComposerReady(1500);
        if (recComp) {
          composer = recComp;
          await writeTextIntoComposer(composer, GREETING);
          sent = await triggerMessageSend(composer);
          assigned = true;
        }
      }
    }
    if (!sent) {
      console.warn('⚠️ [Apartador Humano] triggerMessageSend devolvió false tras intentar enviar saludo.');
    } else if (options?.tDomStart) {
      const finalElapsedMs = Math.round(performance.now() - options.tDomStart);
      console.log(`⏱️ [Apartador ${humanProfile.shortLabel}] Calibración tiempo: objetivo=${(liveTargetMs / 1000).toFixed(2)}s | total=${finalElapsedMs}ms`);
    }
    if (sent && cIdStr) {
      sentGreetingConversationIds.add(cIdStr);
    }
    return { ok: sent, sent, assigned: assigned || sent };
  }

  console.log('⚡⚡ [FlashApartador] Asegurando Takeover y preparando envío único...');

  // 2. Asegurar Takeover si el Sales Agent / IA está presente y esperar a que el editor de chat esté listo
  const flashSt = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
  if (flashSt?.isSalesAgent || (typeof findAsumirButton === 'function' && findAsumirButton())) {
    clickAsumirButtonIfPresent(cIdStr);
  }
  let composer = await ensureTakeoverAndComposerReady(1800);
  if (!composer) {
    console.warn('⚠️ [FlashApartador] No se encontró el editor de mensajes tras esperar Takeover.');
    return { ok: false, sent: false, assigned: false, reason: 'composer_not_found' };
  }

  // 3. Segunda comprobación tras Takeover (por si el saludo se renderizó tras abrir)
  if (typeof hasGreetingAlreadyBeenSent === 'function' && hasGreetingAlreadyBeenSent(GREETING)) {
    console.log('🛡️ [FlashApartador Anti-Doble] Saludo detectado tras Takeover en el chat. Abortando envío duplicado.');
    if (cIdStr) sentGreetingConversationIds.add(cIdStr);
    assigned = await assignConversationToMe();
    return { ok: true, sent: true, assigned, alreadySent: true };
  }

  // 4. Inyectar el texto del saludo (SOLO INSERCIÓN, SIN ENVÍO)
  if (!composer || composer.isConnected === false) {
    composer = (typeof findChatComposer === 'function' ? findChatComposer() : null) || composer;
  }
  composer.focus();
  let flashWrote = await writeTextIntoComposer(composer, GREETING);
  const flashHasText = (compEl) => Boolean((compEl?.innerText || compEl?.textContent || compEl?.value || '').trim().length > 0);
  if (flashWrote === false || (!flashWrote && !flashHasText(composer))) {
    console.warn('⚠️ [FlashApartador] writeTextIntoComposer devolvió false; reintentando localizar editor...');
    const freshFlashComposer = typeof findChatComposer === 'function' ? findChatComposer() : composer;
    if (freshFlashComposer) {
      composer = freshFlashComposer;
      flashWrote = await writeTextIntoComposer(freshFlashComposer, GREETING);
    }
    if (flashWrote === false || (!flashWrote && !flashHasText(composer))) {
      console.warn('⚠️ [FlashApartador] No se pudo insertar texto en el editor.');
    }
  }

  // Espera breve de 80ms para estabilización del texto en el DOM
  await new Promise(r => setTimeout(r, 80));

  // 5. Disparar el envío físico de forma única y controlada
  sent = await triggerMessageSend(composer);
  if (!sent) {
    console.warn('⚠️ [FlashApartador] triggerMessageSend devolvió false tras intentar enviar.');
  }

  if (sent && cIdStr) {
    sentGreetingConversationIds.add(cIdStr);
  }

  // 6. Asignar la conversación formalmente en el DOM
  assigned = await assignConversationToMe();

  const ok = sent;
  console.log(`🏁 [FlashApartador] Resultado final DOM: Sent=${sent}, Assigned=${assigned}, OK=${ok}`);
  return { ok, sent, assigned };
}

// -------------------------------------------------------------------------
// Etiquetado Automático Opcional "PAUSA" en Backend API (Flash y Humano Ágil, sin DOM)
// -------------------------------------------------------------------------
const pausaTaggedConversationIds = new Set();

function dispatchAutoPausaTagBackend(conversationId, delayMs = 0) {
  const cId = String(conversationId || '').trim();
  if (!cId) return false;
  if (typeof isAutoPausaTagEnabled === 'function' && !isAutoPausaTagEnabled()) return false;
  if (pausaTaggedConversationIds.has(cId)) return false;
  pausaTaggedConversationIds.add(cId);

  const fire = () => {
    try {
      window.dispatchEvent(new CustomEvent('RADAR_APPLY_PAUSA_TAG_API', {
        detail: {
          conversationId: cId,
          spaceId: (typeof apiSessionState !== 'undefined' && apiSessionState?.spaceId) ? apiSessionState.spaceId : '384258',
          forceEnabled: true
        }
      }));
    } catch (e) {}
  };

  if (delayMs > 0) {
    setTimeout(fire, delayMs);
  } else {
    fire();
  }
  return true;
}


// -------------------------------------------------------------------------
// HUD Flotante del Auto-Apartador Flash
// -------------------------------------------------------------------------

let flashHudTimerInterval = null;

function formatFlashElapsedTime(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min >= 60) {
    const hrs = Math.floor(min / 60);
    const remMin = min % 60;
    return `${String(hrs).padStart(2, '0')}:${String(remMin).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function renderFlashApartadorHUD() {
  let hud = document.getElementById('radar-flash-hud');

  if (!flashApartadorState.active) {
    if (hud) hud.remove();
    return;
  }

  const modeMeta = typeof getRadarApartadorModeMeta === 'function'
    ? getRadarApartadorModeMeta(flashApartadorState.mode)
    : { id: 'flash', shortLabel: 'Flash', label: 'Flash (0ms)', badgeText: '⚡ Flash', isHuman: false };

  const cfg = typeof radarGlobalTurnState !== 'undefined' ? radarGlobalTurnState.config : null;
  const usrRule = typeof radarGlobalTurnState !== 'undefined' ? radarGlobalTurnState.userRule : null;
  const forcedRule = typeof getEffectiveForcedMode === 'function' ? getEffectiveForcedMode(cfg, usrRule) : 'any';

  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'radar-flash-hud';
    hud.className = `radar-flash-hud ${modeMeta.isHuman ? 'mode-human' : 'mode-flash'}`;

    const iconRadio = window.RadarIcons?.render('radio', 13, 'radar-icon-pulse') || '';
    const iconList = window.RadarIcons?.render('list', 13) || '';
    const iconStop = window.RadarIcons?.render('stopCircle', 13) || '';
    const iconUser = window.RadarIcons?.render('user', 11) || '';
    const iconEdit = window.RadarIcons?.render('edit', 10) || '';
    const iconCrown = window.RadarIcons?.render('crown', 12) || '';
    const elapsedStr = formatFlashElapsedTime(flashApartadorState.startTime ? (Date.now() - flashApartadorState.startTime) : 0);
    const opName = (typeof getRadarOperatorName === 'function' && getRadarOperatorName()) || 'Operador';
    const isAdminVer = typeof isRadarAdminEdition === 'function' && isRadarAdminEdition();

    const hudShortTitle = modeMeta.isHuman ? '🧑 Ágil' : '⚡ Flash';
    hud.innerHTML = `
      <div class="radar-flash-header">
        <div class="radar-flash-title-wrap">
          <span class="radar-flash-pulsing-dot"></span>
          <span class="radar-flash-title" id="radar-hud-mode-title">${iconRadio} <span>${escapeHtml(hudShortTitle)}</span></span>
        </div>
        <span class="radar-flash-running-badge">
          ACTIVO <span class="radar-flash-timer" id="radar-flash-timer">${elapsedStr}</span>
        </span>
      </div>
      <div class="radar-flash-operator-bar" id="radar-flash-operator-bar">
        <span class="radar-operator-chip" id="radar-hud-operator-chip" title="Clic para cambiar tu nombre de operador">
          ${iconUser} <span id="radar-hud-operator-name">${escapeHtml(opName)}</span> ${iconEdit}
        </span>
        <span class="radar-hud-daily-chip" id="radar-hud-daily-left" title="Cuota diaria restante hoy">⏱️ Libre hoy</span>
        ${isAdminVer ? `
          <button type="button" id="radar-hud-admin-btn" class="radar-hud-admin-pill" title="Abrir Panel de Administrador (Límites, Pop-ups y Sesiones)">
            ${iconCrown} <span>Admin</span>
          </button>
        ` : ''}
      </div>
      <div class="radar-hud-mode-switcher" id="radar-hud-mode-switcher">
        <button type="button" class="radar-mode-pill" data-mode="flash" title="Modo Turbo API 0ms">⚡ Flash</button>
        <button type="button" class="radar-mode-pill" data-mode="human_agile" title="Modo Humano Ágil (tiempo configurable en segundos)">🧑 Ágil 3.0s</button>
      </div>
      <div class="radar-hud-agile-time-row" id="radar-hud-agile-time-row" style="display:none;">
        <span class="radar-agile-time-lbl">⏱️ Tiempo Ágil:</span>
        <div class="radar-agile-time-ctrl">
          <input type="text" inputmode="decimal" maxlength="5" id="radar-hud-agile-sec-input" class="radar-agile-sec-input" value="3.0" title="Segundos objetivo antes de enviar (ej: 2.6, 3, 3.5)">
          <span class="radar-agile-time-unit">s</span>
        </div>
      </div>
      <div class="radar-hud-forced-note" id="radar-hud-forced-note" style="display:none;"></div>
      <div class="radar-flash-stats">
        <div class="radar-flash-stat">
          <span class="stat-label">Apartados</span>
          <span class="stat-val apartados-count">0</span>
        </div>
        <div class="radar-stat-divider"></div>
        <div class="radar-flash-stat">
          <span class="stat-label">Velocidad</span>
          <span class="stat-val stat-speed-val">--</span>
        </div>
        <div class="radar-stat-divider"></div>
        <div class="radar-flash-stat">
          <span class="stat-label">Omitidos</span>
          <span class="stat-val skipped-count">0</span>
        </div>
      </div>
      <div class="radar-flash-status-text" id="radar-flash-status-msg">
        <span class="radar-status-icon-box"></span>
        <span class="radar-status-content">Monitoreando leads en tiempo real</span>
      </div>
      <div id="radar-hud-turn-request-slot"></div>
      <div class="radar-flash-actions">
        <button type="button" id="radar-flash-view-list-btn" class="radar-flash-btn-list" title="Ver leads de la sesión">
          ${iconList} <span>Leads</span> <span class="radar-flash-badge-pill apartados-count-btn">0</span>
        </button>
        <button type="button" id="radar-flash-stop-btn" class="radar-flash-btn-stop" title="Detener Radar">
          ${iconStop} <span>Detener</span>
        </button>
      </div>
    `;

    hud.querySelector('#radar-hud-operator-chip')?.addEventListener('click', () => {
      if (typeof showRadarOperatorNameModal === 'function') {
        showRadarOperatorNameModal(null, true);
      }
    });

    hud.querySelector('#radar-hud-admin-btn')?.addEventListener('click', () => {
      if (typeof showRadarAdminControlModal === 'function') {
        showRadarAdminControlModal();
      }
    });

    hud.querySelectorAll('#radar-hud-mode-switcher .radar-mode-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetMode = btn.getAttribute('data-mode');
        if (typeof switchActiveApartadorMode === 'function') {
          switchActiveApartadorMode(targetMode);
        }
      });
    });

    const hudAgileInput = hud.querySelector('#radar-hud-agile-sec-input');
    if (hudAgileInput) {
      const commitHudAgileSec = async (finalizeInput = false) => {
        const raw = String(hudAgileInput.value || '').trim();
        const normalizedRaw = raw.replace(',', '.');
        const parsed = parseFloat(normalizedRaw);
        const isPartialValid = /^\d{1,2}([.,]\d{0,2})?$/.test(raw) && Number.isFinite(parsed) && parsed >= 0.8 && parsed <= 15;
        if (!finalizeInput && !isPartialValid) return;

        let cleanSec = typeof getRadarHumanAgileSeconds === 'function' ? getRadarHumanAgileSeconds() : 3.0;
        if (Number.isFinite(parsed)) {
          cleanSec = typeof setRadarHumanAgileSecondsLocal === 'function'
            ? setRadarHumanAgileSecondsLocal(normalizedRaw, true)
            : Math.min(15, Math.max(0.8, Math.round(parsed * 10) / 10));
        }
        if (finalizeInput) {
          hudAgileInput.value = cleanSec.toFixed(1);
        }
        renderFlashApartadorHUD();
        if (typeof updateWidgetUI === 'function') updateWidgetUI();
        if (finalizeInput && flashApartadorState.active && getPreferredApartadorMode() === 'human_agile') {
          const freshMeta = typeof getRadarApartadorModeMeta === 'function'
            ? getRadarApartadorModeMeta('human_agile')
            : { badgeText: `🧑 Humano Ágil (${cleanSec.toFixed(1)}s)` };
          try {
            const myClientId = getRadarClientId();
            const myTabId = getRadarTabId();
            const sessId = currentCloudSessionId;
            const lockGet = await firebaseReqEx('radar_hub/activeLock', 'GET', null, { useEtag: true, timeoutMs: 4000 });
            const cur = lockGet.ok ? lockGet.data : null;
            if (cur && cur.active && cur.clientId === myClientId && (!sessId || cur.sessionId === sessId) && (!cur.tabId || cur.tabId === myTabId)) {
              await firebaseReqEx('radar_hub/activeLock', 'PUT', {
                ...cur,
                mode: 'human_agile',
                modeLabel: freshMeta.badgeText,
                lastHeartbeat: { '.sv': 'timestamp' }
              }, { ifMatch: lockGet.etag, timeoutMs: 4000 });
            }
          } catch (e) {}
        }
      };
      ['click', 'mousedown'].forEach(ev => hudAgileInput.addEventListener(ev, e => e.stopPropagation()));
      hudAgileInput.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          commitHudAgileSec(true);
          hudAgileInput.blur();
        }
      });
      hudAgileInput.addEventListener('input', () => commitHudAgileSec(false));
      hudAgileInput.addEventListener('change', () => commitHudAgileSec(true));
      hudAgileInput.addEventListener('blur', () => commitHudAgileSec(true));
    }

    hud.querySelector('#radar-flash-view-list-btn')?.addEventListener('click', () => {
      showApartadosSummaryModal();
    });

    hud.querySelector('#radar-flash-stop-btn')?.addEventListener('click', () => {
      stopFlashApartador();
    });

    document.body.appendChild(hud);
  }

  // Actualizar clases y pills del modo activo in-place
  hud.classList.toggle('mode-human', !!modeMeta.isHuman);
  hud.classList.toggle('mode-flash', !modeMeta.isHuman);
  const titleEl = hud.querySelector('#radar-hud-mode-title');
  if (titleEl) {
    const iconR = window.RadarIcons?.render('radio', 13, 'radar-icon-pulse') || '';
    const hudShortTitle = modeMeta.isHuman ? '🧑 Ágil' : '⚡ Flash';
    titleEl.innerHTML = `${iconR} <span>${escapeHtml(hudShortTitle)}</span>`;
  }

  const curAgileSec = typeof getRadarHumanAgileSeconds === 'function' ? getRadarHumanAgileSeconds() : 3.0;
  const curAgileSecStr = curAgileSec.toFixed(1);

  hud.querySelectorAll('#radar-hud-mode-switcher .radar-mode-pill').forEach(btn => {
    const m = btn.getAttribute('data-mode');
    btn.classList.toggle('active', m === modeMeta.id);
    if (m === 'human_agile') {
      const targetTxt = `🧑 Ágil ${curAgileSecStr}s`;
      if (btn.textContent !== targetTxt) btn.textContent = targetTxt;
    }
    const blocked = (
      (forcedRule === 'human' && m === 'flash') ||
      (forcedRule === 'human_agile' && m !== 'human_agile') ||
      (forcedRule === 'human_natural' && m !== 'human_agile')
    );
    btn.disabled = blocked;
    btn.classList.toggle('is-locked', blocked);
  });

  const agileRowEl = hud.querySelector('#radar-hud-agile-time-row');
  const agileInputEl = hud.querySelector('#radar-hud-agile-sec-input');
  if (agileRowEl) {
    agileRowEl.style.display = modeMeta.isHuman ? 'flex' : 'none';
  }
  if (agileInputEl && document.activeElement !== agileInputEl && agileInputEl.value !== curAgileSecStr) {
    agileInputEl.value = curAgileSecStr;
  }

  const forcedEl = hud.querySelector('#radar-hud-forced-note');
  if (forcedEl) {
    if (forcedRule !== 'any') {
      forcedEl.style.display = 'block';
      const forcedTxt = (forcedRule === 'human_agile' || forcedRule === 'human_natural')
        ? '🔒 Admin fijó Modo Humano Ágil'
        : '🔒 Admin activó Solo Modo Humano';
      forcedEl.textContent = forcedTxt;
    } else {
      forcedEl.style.display = 'none';
    }
  }

  const dailyChip = hud.querySelector('#radar-hud-daily-left');
  if (dailyChip && typeof getCurrentSessionDailyRemainingMs === 'function') {
    const limitMin = Number(flashApartadorState.dailyLimitMinutes) || 0;
    if (limitMin > 0) {
      const remMs = getCurrentSessionDailyRemainingMs();
      dailyChip.textContent = `⏳ Hoy: ${formatFlashElapsedTime(remMs)} / ${limitMin}m`;
      dailyChip.classList.toggle('warn-low', remMs <= 120000 && remMs > 30000);
      dailyChip.classList.toggle('warn-critical', remMs <= 30000);
    } else {
      dailyChip.textContent = '⏱️ Libre hoy';
      dailyChip.classList.remove('warn-low', 'warn-critical');
    }
  }

  // Actualizaciones in-place sin destruir el DOM ni causar reflows
  const statusEl = hud.querySelector('#radar-flash-status-msg');
  if (statusEl) {
    const rawText = flashApartadorState.statusText || 'Monitoreando leads en tiempo real';
    const isScanning = /escaneando|esperando/i.test(rawText);
    const isCandidate = /candidato|verificando|viendo|leyendo|escribiendo/i.test(rawText);
    const isSuccess = /capturado|apartado|éxito/i.test(rawText);
    const isError = /error|falló/i.test(rawText);

    let iconName = 'radio';
    let iconClass = 'radar-status-icon-svg';
    if (isScanning) {
      iconName = 'eye';
      iconClass = 'radar-status-icon-svg icon-eye-pulse';
    } else if (isCandidate || isSuccess) {
      iconName = modeMeta.isHuman ? 'user' : 'zap';
      iconClass = 'radar-status-icon-svg icon-zap-glow';
    } else if (isError) {
      iconName = 'alertCircle';
      iconClass = 'radar-status-icon-svg icon-error';
    }

    const iconSvg = window.RadarIcons?.render(iconName, 13, iconClass) || '';
    const cleanText = rawText.replace(/^[👁️⚡⚠️🛑👀📖✍️🧑\s]+/, '').replace(/[👁️⚡👀📖✍️🧑]/g, '').trim();

    statusEl.innerHTML = `
      <span class="radar-status-icon-box">${iconSvg}</span>
      <span class="radar-status-content">${escapeHtml(cleanText)}</span>
    `;
    statusEl.title = cleanText;
  }

  const apEl = hud.querySelector('.apartados-count');
  if (apEl && apEl.textContent !== String(flashApartadorState.apartadosCount)) {
    apEl.textContent = String(flashApartadorState.apartadosCount);
  }

  const apBtnEl = hud.querySelector('.apartados-count-btn');
  if (apBtnEl && apBtnEl.textContent !== String(flashApartadorState.apartadosCount)) {
    apBtnEl.textContent = String(flashApartadorState.apartadosCount);
  }

  const skipEl = hud.querySelector('.skipped-count');
  if (skipEl && skipEl.textContent !== String(flashApartadorState.skippedCount)) {
    skipEl.textContent = String(flashApartadorState.skippedCount);
  }

  const speedValEl = hud.querySelector('.stat-speed-val');
  if (speedValEl) {
    const speedIcon = window.RadarIcons?.render(modeMeta.isHuman ? 'clock' : 'zap', 11, 'radar-icon-speed') || '';
    if (flashApartadorState.lastDurationMs) {
      const durStr = String(flashApartadorState.lastDurationMs);
      const formatted = /(ms|s)$/i.test(durStr) ? durStr : `${durStr}ms`;
      speedValEl.innerHTML = `${speedIcon} <span>${escapeHtml(formatted)}</span>`;
    } else {
      speedValEl.innerHTML = '--';
    }
  }

  const timerEl = hud.querySelector('#radar-flash-timer');
  if (timerEl && flashApartadorState.startTime) {
    timerEl.textContent = formatFlashElapsedTime(Date.now() - flashApartadorState.startTime);
  }
}

// -------------------------------------------------------------------------
// Apertura y Navegación Robusta de Tarjetas
// -------------------------------------------------------------------------

function openInboxCard(cardEl) {
  if (!cardEl) return false;
  const linkEl = cardEl.matches('a[href*="/inbox/"]') ? cardEl : (cardEl.closest('a[href*="/inbox/"]') || cardEl.querySelector('a[href*="/inbox/"]'));
  const innerClickable = cardEl.querySelector('[data-pw="link-convo-item"]') || cardEl;

  // 1. Simulación completa de MouseEvent / PointerEvent directo en los elementos del chat
  triggerPointerClick(innerClickable);
  if (linkEl && linkEl !== innerClickable) {
    triggerPointerClick(linkEl);
  }

  // 2. Fallback nativo .click() directo sobre la tarjeta y el link (sin depender de coordenadas en pantalla)
  if (typeof innerClickable.click === 'function') innerClickable.click();
  if (linkEl && typeof linkEl.click === 'function') linkEl.click();

  return true;
}

// -------------------------------------------------------------------------
// Bucle de Ejecución del Auto-Apartador Flash
// -------------------------------------------------------------------------

let lastOmissionTime = 0;
let lastGlobalScanTakeoverClickTime = 0;

async function runFlashApartadorStep() {
  if (!flashApartadorState.active) return;
  if (flashApartadorState.isProcessingCandidate) return;

  flashApartadorState.timerId = null;

  try {
    try { ensureTodosFolderActive(); } catch (e) { }

    // 1. Obtener y deduplicar tarjetas de la lista izquierda
    let cards = [];
    if (typeof getInboxCards === 'function') {
      try {
        cards = getInboxCards();
      } catch (e) {
        console.warn('⚠️ [FlashApartador] Error en getInboxCards:', e);
      }
    }
    if (!cards || cards.length === 0) {
      const rawCardEls = Array.from(document.querySelectorAll('a[href*="/inbox/"], [data-pw="link-convo-item"], a.conversation-list--item, .v-virtual-scroll__item, [class*="conversation-list-item"]'));
      const seenKeys = new Set();
      cards = [];
      for (const el of rawCardEls) {
        const cardEl = el.closest('a[href*="/inbox/"], a.conversation-list--item, .v-virtual-scroll__item') || el;
        const convId = extractCardConversationId(cardEl);
        const key = convId || cardEl;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          cards.push(cardEl);
        }
      }
    }

    let targetCard = null;
    let targetInfo = null;

    // 0. Promover siguiente candidato de la cola WebSocket en Modo Humano
    if (!flashApartadorState.priorityCandidateId && humanSocketQueue.length > 0) {
      while (humanSocketQueue.length > 0) {
        const queuedId = humanSocketQueue.shift();
        if (queuedId && !flashApartadorState.processedIds.has(queuedId) && !sentGreetingConversationIds.has(queuedId)) {
          flashApartadorState.priorityCandidateId = queuedId;
          break;
        }
      }
    }

    // 1. Prioridad Máxima: Si el WebSocket interceptó un King por ID en tiempo real
    if (flashApartadorState.priorityCandidateId) {
      const pId = String(flashApartadorState.priorityCandidateId);
      if (!flashApartadorState.processedIds.has(pId)) {
        for (const card of cards) {
          let info = null;
          try { info = analyzeInboxCard(card); } catch (e) { }
          if (info && String(info.conversationId) === pId) {
            if (isEligibleUnassignedOrSalesAgent(info, card)) {
              targetCard = card;
              targetInfo = info;
              console.log(`🚀 [FlashApartador] ¡Candidato prioritario de Socket ${pId} localizado en el DOM!`);
              break;
            }
          }
        }

        // Si el candidato del socket aún no aparece en el DOM visible, forzar un micro-scroll
        if (!targetCard) {
          const scrollContainer = document.querySelector('.v-virtual-scroll, [class*="inbox-conversation-list"], [class*="conversation-list"]');
          if (scrollContainer && scrollContainer.scrollTop === 0) {
            scrollContainer.scrollTop = 70;
            setTimeout(() => { if (scrollContainer) scrollContainer.scrollTop = 0; }, 200);
          }
        }
      }
    }

    // 2. Escaneo secuencial del DOM para tarjetas visibles (fallback general)
    if (!targetCard) {
      for (const card of cards) {
        let info = null;
        try {
          info = analyzeInboxCard(card);
        } catch (e) {
          continue;
        }
        if (!info || !info.conversationId) continue;
        const infoNameLower = (info.name || '').toLowerCase().trim();
        if (
          flashApartadorState.processedIds.has(info.conversationId) ||
          sentGreetingConversationIds.has(info.conversationId) ||
          (infoNameLower && lockedTurboNames.has(infoNameLower))
        ) {
          continue;
        }

        // Obtener el texto del mensaje del lead (NUNCA incluir el nombre del contacto para evitar falsos positivos con emojis o palabras en el nombre)
        const previewEl = card.querySelector('[data-pw="messages-conversation-item-preview"], .conversation-list-item--message, [class*="preview"], [class*="snippet"]');
        const previewText = (previewEl?.innerText || previewEl?.textContent || '').trim();
        const snippetText = (info.snippet || '').trim();

        // Usar previewText o info.snippet (que ya excluyen el nombre del contacto).
        // Si ambos están vacíos, extraer de cardText habiendo removido previamente el nombre del contacto.
        let candidateMsgText = previewText || snippetText;
        if (!candidateMsgText) {
          const contactName = info.name || getCardContactName(card) || '';
          let cardClean = (card.innerText || '').trim();
          if (contactName) {
            cardClean = cardClean.split(contactName).join('');
          }
          candidateMsgText = cardClean;
        }

        // 1. Identificar si es un lead "King" auténtico en el mensaje
        if (!isKingTriggerText(candidateMsgText)) continue;

        // 2. Verificar si está disponible (Sin asignar o Sales Agent)
        if (!isEligibleUnassignedOrSalesAgent(info, card)) {
          continue;
        }

        targetCard = card;
        targetInfo = info;
        break;
      }
    }

    // 3. Chequeo de seguridad: Si el chat ACTUALMENTE ABIERTO en pantalla es un King disponible no procesado
    if (!targetCard) {
      const cur = parseCurrentUrl();
      const curCId = cur.conversationId ? String(cur.conversationId) : '';
      if (curCId && !flashApartadorState.processedIds.has(curCId)) {
        if (isOpenChatClosedConversation()) {
          console.log(`🛡️ [FlashApartador] Chat actualmente abierto (${curCId}) es conversación cerrada previa / auto-close. Omitiendo.`);
          flashApartadorState.processedIds.add(curCId);
        } else {
          let openAssignee = null;
          try { openAssignee = getOpenChatAssigneeStatus(); } catch (e) { }
          if (openAssignee?.isAllowed) {
            const lastMsg = getActiveConversationLastLeadMessage() || '';
            // CRUCIAL: El chat DEBE ser un lead King legítimo. Jamás tomar un chat solo porque tiene takeoverBtn si el lead no dijo King!
            if (isKingTriggerText(lastMsg)) {
              console.log(`🎯 [FlashApartador] ¡El chat actualmente abierto (${cur.conversationId}) es un candidato King legítimo! Mensaje: "${lastMsg}"`);
              targetInfo = {
                conversationId: cur.conversationId,
                name: getActiveContactName() || 'Lead',
                snippet: lastMsg
              };
              targetCard = cards.find(c => extractCardConversationId(c) === cur.conversationId) || document.body;
            }
          } else if (openAssignee && !openAssignee.isAllowed) {
            // Si el chat abierto pertenece a Diego, a un compañero o a Daniela, registrarlo en processedIds
            // para no re-analizarlo cada 50ms y eliminar el spam de logs en la consola
            flashApartadorState.processedIds.add(curCId);
          }
        }
      }
    }

    // 🛡️ Guardián en Tiempo Real para el Chat Abierto (con debounce de 1500ms):
    // Si en el chat activo en pantalla SOLO el Sales Agent intenta tomar el control o aparece Takeover, neutralizar al bot
    // 🔒 REGLA ESTRICTA: JAMÁS pulsar Asumir si es conversación cerrada o si un compañero humano lo tomó
    const activeTakeoverBtn = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
    if (activeTakeoverBtn && (Date.now() - lastGlobalScanTakeoverClickTime > 1500)) {
      const cur = parseCurrentUrl();
      const cIdStr = cur.conversationId ? String(cur.conversationId) : null;
      const scanAssignee = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
      if (isOtherHumanAssigneeStatus(scanAssignee)) {
        if (cIdStr) flashApartadorState.processedIds.add(cIdStr);
      } else if (isOpenChatClosedConversation()) {
        lastGlobalScanTakeoverClickTime = Date.now();
        if (cIdStr) flashApartadorState.processedIds.add(cIdStr);
        console.log(`🛡️ [FlashApartador Scan] Chat abierto ${cIdStr || ''} es conversación cerrada previa / auto-close. PROHIBIDO pulsar Asumir o asignar.`);
      } else if (cIdStr && (sentGreetingConversationIds.has(cIdStr) || countedApartadosIds.has(cIdStr) || isKingTriggerText(getActiveConversationLastLeadMessage() || ''))) {
        lastGlobalScanTakeoverClickTime = Date.now();
        console.log(`🛡️ [FlashApartador Scan] Botón Takeover detectado en chat abierto ${cIdStr}. Neutralizando bot...`);
        clickAsumirButtonIfPresent();
      }
    }

    if (targetCard && targetInfo) {
      let targetCId = String(targetInfo.conversationId);
      const targetNameLower = (targetInfo.name || '').toLowerCase().trim();
      const activeMode = getPreferredApartadorMode();
      const humanProfile = HUMAN_APARTADOR_PROFILES[activeMode] || null;
      const modeMeta = typeof getRadarApartadorModeMeta === 'function'
        ? getRadarApartadorModeMeta(activeMode)
        : { shortLabel: 'Flash', isHuman: false };

      // 🛡️ CANDADO ANTI-DOBLE: Si ya fue apartado por Modo Turbo API (por ID o por Nombre) o ya recibió saludo, JAMÁS procesar en DOM
      if (
        sentGreetingConversationIds.has(targetCId) ||
        flashApartadorState.processedIds.has(targetCId) ||
        (targetNameLower && lockedTurboNames.has(targetNameLower))
      ) {
        console.log(`🛡️ [FlashApartador Anti-Doble] Conversación ${targetCId} (${targetInfo.name}) ya fue apartada. Ignorando escaneo DOM.`);
        flashApartadorState.priorityCandidateId = null;
        return;
      }

      flashApartadorState.priorityCandidateId = null;
      flashApartadorState.isProcessingCandidate = true;
      const tDomStart = performance.now();
      const leadJitterRatio = (Math.random() * 2 - 1);

      try {
        // Simular tiempo de reacción humano antes de abrir el chat si está en Modo Humano
        if (humanProfile) {
          const reactTargetMs = resolveHumanLeadTargetMs(humanProfile, leadJitterRatio);
          const reactCap = Math.max(80, reactTargetMs - 550);
          const plannedReact = randomHumanJitterMs(humanProfile.reactMin, humanProfile.reactMax);
          const actualReact = Math.min(plannedReact, reactCap);
          flashApartadorState.statusText = `👀 Viendo mensaje de ${targetInfo.name}...`;
          renderFlashApartadorHUD();
          const reactWait = await sleepHumanAwareMs(
            actualReact,
            {
              checkInboxCard: true,
              targetCard,
              targetCId,
              targetNameLower
            }
          );
          if (!reactWait.ok) {
            if (reactWait.reason === 'taken_by_human') {
              flashApartadorState.skippedCount++;
              flashApartadorState.processedIds.add(targetCId);
              flashApartadorState.statusText = `⏩ ${targetInfo.name} tomado por ${reactWait.takenBy || 'compañero'}`;
              renderFlashApartadorHUD();
            }
            flashApartadorState.isProcessingCandidate = false;
            if (reactWait.reason === 'taken_by_human' && flashApartadorState.active) {
              flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 120);
            }
            return;
          }
          if (sentGreetingConversationIds.has(targetCId) || flashApartadorState.processedIds.has(targetCId)) {
            flashApartadorState.isProcessingCandidate = false;
            return;
          }
        }

        flashApartadorState.statusText = `Abriendo chat de ${targetInfo.name}...`;
        renderFlashApartadorHUD();

        console.log(`🎯 [${humanProfile ? humanProfile.shortLabel : 'FlashApartador TURBO'}] Candidato King detectado: "${targetInfo.name}" (${targetInfo.conversationId}).`);

        const getThreadRenderSignature = () => {
          try {
            const p = (typeof findChatScrollContainer === 'function' ? findChatScrollContainer() : null) ||
              document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"]');
            if (!p) return '';
            const ids = Array.from(p.querySelectorAll('[id^="message-item-"]')).slice(-8).map(el => el.id).filter(Boolean).join('|');
            const txt = (p.innerText || '').replace(/\s+/g, ' ').trim().slice(-140);
            return (ids || txt) ? `${ids}::${txt}` : '';
          } catch (e) { return ''; }
        };
        const prevConvIdBeforeClick = String(parseCurrentUrl().conversationId || '');
        const prevHdrBeforeClick = (getActiveContactName() || '').toLowerCase().trim();
        const targetName = (targetInfo.name || '').toLowerCase().trim();
        const alreadyViewingTarget = Boolean(
          (prevConvIdBeforeClick && prevConvIdBeforeClick === targetCId) ||
          (!targetCId.startsWith('tmp_') ? false : (prevHdrBeforeClick && targetName && (prevHdrBeforeClick === targetName || prevHdrBeforeClick.includes(targetName) || targetName.includes(prevHdrBeforeClick))))
        );
        const prevThreadSig = alreadyViewingTarget ? '' : getThreadRenderSignature();

        // 1. Abrir la tarjeta simultáneamente con simulación completa de eventos
        openInboxCard(targetCard);

        // 2. Esperar ultra-rápido a que Respond.io cambie la URL o monte el chat (tolerancia ampliada hasta 1200ms)
        let navigated = false;

        for (let w = 0; w < 60; w++) {
          const cur = parseCurrentUrl();
          const curCId = cur.conversationId ? String(cur.conversationId) : '';
          const curActiveName = (getActiveContactName() || '').toLowerCase().trim();
          const isCardSelected = targetCard.classList?.contains('selected') ||
            targetCard.getAttribute('selected') === 'true' ||
            targetCard.getAttribute('aria-selected') === 'true';

          const urlMatched = (curCId && curCId === targetCId) || window.location.href.includes(targetCId);
          const nameMatched = (curActiveName && targetName && (curActiveName === targetName || curActiveName.includes(targetName) || targetName.includes(curActiveName)));

          // Priorizar que la URL o el nombre de contacto en cabecera hayan cambiado al candidato real
          if (urlMatched || nameMatched || (w >= 15 && isCardSelected)) {
            navigated = true;
            break;
          }
          if (w === 5 || w === 20 || w === 40) {
            openInboxCard(targetCard);
          }
          await new Promise(r => setTimeout(r, 20));
        }

        if (!navigated) {
          console.warn(`⚠️ [FlashApartador] No se pudo cambiar la URL a ${targetInfo.conversationId} a tiempo. Reintentando en siguiente ciclo...`);
          flashApartadorState.isProcessingCandidate = false;
          if (flashApartadorState.active) {
            flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 80);
          }
          return;
        }

        // Sincronizar con el ID numérico real de la URL tras navegar (resuelve tarjetas con ID "tmp_...")
        const realNavCId = String(parseCurrentUrl().conversationId || '');
        if (realNavCId) {
          if (sentGreetingConversationIds.has(realNavCId) || flashApartadorState.processedIds.has(realNavCId)) {
            console.log(`🛡️ [FlashApartador Anti-Doble] El chat abierto (${realNavCId}) ya fue capturado por Modo Turbo API. Abortando envío duplicado en DOM.`);
            flashApartadorState.processedIds.add(targetCId);
            flashApartadorState.processedIds.add(realNavCId);
            flashApartadorState.isProcessingCandidate = false;
            if (flashApartadorState.active) {
              flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 80);
            }
            return;
          }
          flashApartadorState.processedIds.add(targetCId);
          targetCId = realNavCId;
          targetInfo.conversationId = realNavCId;
        }

        // Ya navegó con éxito -> ahora sí registrar en processedIds
        flashApartadorState.processedIds.add(targetCId);

        const initialCandidateId = targetCId;
        const switchedFromDifferentChat = Boolean(
          prevThreadSig &&
          prevConvIdBeforeClick &&
          targetCId &&
          prevConvIdBeforeClick !== targetCId
        );

        let threadSwappedConfirmed = !switchedFromDifferentChat;
        // Esperar a que Respond.io cambie tanto los mensajes como la cabecera al candidato (evita leer chat anterior)
        for (let m = 0; m < 40; m++) {
          const threadRoot = document.querySelector('[data-pw="messenger-thread"]');
          const progressBarEl = threadRoot?.querySelector?.('[role="progressbar"], .v-progress-linear');
          const isProgressLoading = Boolean(
            progressBarEl &&
            (typeof isElementVisible === 'function' ? isElementVisible(progressBarEl) : (progressBarEl.style?.display !== 'none'))
          );
          const pane = (typeof findChatScrollContainer === 'function' ? findChatScrollContainer() : null) ||
            document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [class*="conversation-view"] [class*="scroll"], [class*="chat-messages"]');
          const curHdrName = (getActiveContactName() || '').toLowerCase().trim();
          const hdrReady = !targetName || targetName === 'desconocido' || targetName === 'lead' ||
            (curHdrName && curHdrName !== 'lead seleccionado' && (curHdrName === targetName || curHdrName.includes(targetName) || targetName.includes(curHdrName)));
          if (pane && !isProgressLoading) {
            const hasSkeletons = !!pane.querySelector('.v-skeleton-loader, [class*="skeleton"]');
            const items = Array.from(
              pane.querySelectorAll('[id^="message-item-"], .message--item, [class*="message-item"], [data-pw*="message-item"], .messenger-event-row')
            ).filter(el => {
              if (el.closest?.('[class*="conversation-list"], nav, aside')) return false;
              const r = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
              return !r || r.width === 0 || r.left >= 280;
            });
            const curThreadSig = switchedFromDifferentChat ? getThreadRenderSignature() : '';
            const threadSwapped = !switchedFromDifferentChat || !curThreadSig || curThreadSig !== prevThreadSig;
            if (!hasSkeletons && items.length > 0 && threadSwapped && (hdrReady || m >= 8)) {
              threadSwappedConfirmed = true;
              break;
            }
          }
          await new Promise(r => setTimeout(r, 25));
        }

        if (switchedFromDifferentChat && !threadSwappedConfirmed) {
          const finalSig = getThreadRenderSignature();
          if (finalSig && finalSig === prevThreadSig) {
            console.warn(`⚠️ [FlashApartador] Respond.io aún mostraba el historial del chat anterior al abrir ${targetInfo.name}. Reintentando en el siguiente ciclo...`);
            flashApartadorState.processedIds.delete(targetCId);
            if (initialCandidateId) flashApartadorState.processedIds.delete(initialCandidateId);
            flashApartadorState.isProcessingCandidate = false;
            if (flashApartadorState.active) {
              flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 120);
            }
            return;
          }
        }

        // 3. Verificación de cesionario actual en cabecera
        const assigneeStatus = getOpenChatAssigneeStatus();
        if (!assigneeStatus.isAllowed) {
          console.log(`⏩ [FlashApartador] Omitido: Chat ya asignado en cabecera a ${assigneeStatus.name}.`);
          lastOmissionTime = Date.now();
          flashApartadorState.skippedCount++;
          flashApartadorState.statusText = `⏩ Omitido ${targetInfo.name} (asignado a ${assigneeStatus.name})`;
          renderFlashApartadorHUD();
          flashApartadorState.isProcessingCandidate = false;
          if (flashApartadorState.active) {
            flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 100);
          }
          return;
        }

        // 4. Verificación exhaustiva de historial limpio (evitar tocar chats cerrados, auto-close, compañeros o viejos)
        const isClean = await checkChatHasCleanFreshHistory(targetInfo.conversationId, assigneeStatus.isSalesAgent);

        if (!isClean) {
          const reasonDetail = (typeof window !== 'undefined' && window.__radarLastHistoryRejectReason)
            ? window.__radarLastHistoryRejectReason
            : 'cerrado / historial';
          console.log(`⏩ [FlashApartador] Omitido: Conversación cerrada previa, historial previo o compañero detectado en ${targetInfo.name} (${reasonDetail}).`);
          lastOmissionTime = Date.now();
          flashApartadorState.skippedCount++;
          flashApartadorState.processedIds.add(targetCId);
          if (targetInfo.conversationId) flashApartadorState.processedIds.add(String(targetInfo.conversationId));
          flashApartadorState.statusText = `⏩ Omitido ${targetInfo.name} (${reasonDetail})`;
          renderFlashApartadorHUD();
          flashApartadorState.isProcessingCandidate = false;

          if (flashApartadorState.active) {
            flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 100);
          }
          return;
        }

        // 4.1 CANDADO DE SEGURIDAD ESTRICTO: Confirmar en el DOM del chat abierto que el mensaje ENTRANTE del lead es REALMENTE un King
        let chatLeadMsg = getActiveConversationLastLeadMessage() || '';
        let isKingInChat = isKingTriggerText(chatLeadMsg) ||
          (targetInfo.snippet && !targetInfo.isOutgoingArrow && isKingTriggerText(targetInfo.snippet));

        if (!isKingInChat) {
          await new Promise(r => setTimeout(r, 120));
          chatLeadMsg = getActiveConversationLastLeadMessage() || '';
          isKingInChat = isKingTriggerText(chatLeadMsg) ||
            (targetInfo.snippet && !targetInfo.isOutgoingArrow && isKingTriggerText(targetInfo.snippet));
        }

        if (!isKingInChat) {
          console.log(`🛡️ [FlashApartador] ABORTADO: No se encontró la palabra clave King en el chat de ${targetInfo.name}. Ignorando.`);
          lastOmissionTime = Date.now();
          flashApartadorState.skippedCount++;
          flashApartadorState.statusText = `⏩ Omitido ${targetInfo.name} (no es King)`;
          renderFlashApartadorHUD();
          flashApartadorState.isProcessingCandidate = false;

          if (flashApartadorState.active) {
            flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 100);
          }
          return;
        }

        // En Modo Humano simular lectura del historial antes de tomar el chat (limitada al presupuesto restante real)
        if (humanProfile) {
          const elapsedBeforeRead = Math.max(0, Math.round(performance.now() - tDomStart));
          const readTargetMs = resolveHumanLeadTargetMs(humanProfile, leadJitterRatio);
          const maxReadBudget = Math.max(0, readTargetMs - elapsedBeforeRead - 500);
          const plannedRead = randomHumanJitterMs(humanProfile.readMin, humanProfile.readMax);
          const actualRead = Math.min(plannedRead, maxReadBudget);

          if (actualRead >= 35) {
            flashApartadorState.statusText = `📖 Leyendo chat de ${targetInfo.name}...`;
            renderFlashApartadorHUD();
            const readWait = await sleepHumanAwareMs(
              actualRead,
              {
                checkOpenChat: true,
                targetCId,
                targetNameLower
              }
            );
            if (!readWait.ok) {
              if (readWait.reason === 'taken_by_human') {
                flashApartadorState.skippedCount++;
                flashApartadorState.statusText = `⏩ ${targetInfo.name} ya lo tomó ${readWait.takenBy || 'compañero'}`;
                renderFlashApartadorHUD();
              } else {
                flashApartadorState.processedIds.delete(targetCId);
              }
              flashApartadorState.isProcessingCandidate = false;
              if (readWait.reason === 'taken_by_human' && flashApartadorState.active) {
                flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 120);
              }
              return;
            }
          }
          // Re-confirmar tras lectura que ningún compañero humano lo tomó mientras leíamos (Sales Agent sí se asume)
          const recheckAssignee = getOpenChatAssigneeStatus();
          if (!recheckAssignee.isAllowed) {
            flashApartadorState.skippedCount++;
            flashApartadorState.statusText = `⏩ ${targetInfo.name} ya lo tomó ${recheckAssignee.name}`;
            renderFlashApartadorHUD();
            flashApartadorState.isProcessingCandidate = false;
            if (flashApartadorState.active) {
              flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 180);
            }
            return;
          }
        }

        // 5. En Flash, pulsar "Asumir" de inmediato si SOLO la IA / Sales Agent está activo (en Ágil se hace justo antes de escribir/enviar)
        if (!humanProfile && (assigneeStatus?.isSalesAgent || (typeof findAsumirButton === 'function' && findAsumirButton()))) {
          clickAsumirButtonIfPresent(targetCId);
        }

        const advLabel = typeof getRadarDisplayAdvisorName === 'function' ? getRadarDisplayAdvisorName() : 'Operador';
        flashApartadorState.statusText = humanProfile
          ? `🧑 Atendiendo a ${targetInfo.name} (${humanProfile.shortLabel})...`
          : `🚀 Apartando y asignando a ${advLabel}...`;
        renderFlashApartadorHUD();

        // 🛡️ SEGUNDO CANDADO ANTI-DOBLE ENVÍO: Si el saludo ya fue enviado por Modo Turbo API en RAM mientras navegaba
        if (sentGreetingConversationIds.has(targetCId)) {
          console.log(`🛡️ [FlashApartador Anti-Doble] Conversación ${targetCId} ya recibió saludo por Turbo API. Abortando saludo doble en DOM.`);
          flashApartadorState.isProcessingCandidate = false;
          return;
        }

        // 6. Ejecución en DOM: Flash o Flujo Natural Humano
        const domResult = await sendFlashKingGreeting(targetInfo.conversationId, { humanProfile, tDomStart, leadJitterRatio });
        const resultOk = domResult && domResult.ok && domResult.sent;
        const domMs = Math.round(performance.now() - tDomStart);
        const domDurLabel = humanProfile ? `${(domMs / 1000).toFixed(1)}s` : `${domMs}ms`;

        // Escudo de asignación por API solo en Flash (en Humano Ágil no apartamos forzosamente por API)
        if (!humanProfile && domResult?.reason !== 'taken_by_human') {
          try {
            window.dispatchEvent(new CustomEvent('RADAR_FORCE_REASSIGN', {
              detail: {
                conversationId: targetInfo.conversationId,
                spaceId: (typeof apiSessionState !== 'undefined' && apiSessionState?.spaceId) ? apiSessionState.spaceId : '384258',
                antiAiGuardOnly: Boolean(humanProfile && domResult?.assigned)
              }
            }));
          } catch (e) { }
        }

        if (resultOk) {
          if (!countedApartadosIds.has(targetCId)) {
            countedApartadosIds.add(targetCId);
            flashApartadorState.apartadosCount++;
          }
          flashApartadorState.lastDurationMs = domDurLabel;
          flashApartadorState.lastLeadName = targetInfo.name;
          flashApartadorState.statusText = `Apartado en ${domDurLabel} · ${targetInfo.name}`;
          recordLeadApartado({
            id: targetCId,
            name: targetInfo.name,
            text: targetInfo.snippet || 'King',
            channel: 'instagram',
            source: humanProfile ? `${modeMeta.shortLabel} (${domDurLabel})` : `DOM Takeover (${domDurLabel})`,
            duration: domDurLabel
          });
          renderFlashApartadorHUD();
          playSalesAlertSound();
          if (typeof showCrawlProgressToast === 'function') {
            showCrawlProgressToast(`${targetInfo.name} apartado (${modeMeta.shortLabel} · ${domDurLabel}) · Total: ${flashApartadorState.apartadosCount}`);
          }

          // 🛡️ Guardián Anti-Workflow DOM Activo (7 segundos)
          startDomAntiWorkflowWatchdog(targetCId);

          // 🏷️ Etiqueta "PAUSA" opcional vía Backend API (sin tocar DOM, tanto en Flash como en Humano Ágil)
          if (typeof isAutoPausaTagEnabled === 'function' && isAutoPausaTagEnabled()) {
            dispatchAutoPausaTagBackend(targetCId, humanProfile ? randomHumanJitterMs(320, 620) : 0);
          }
        } else if (domResult?.reason === 'taken_by_human') {
          console.log(`⏩ [FlashApartador] Respetando toma de ${domResult.takenBy || 'compañero'} en ${targetInfo.name}.`);
          flashApartadorState.skippedCount++;
          flashApartadorState.statusText = `⏩ ${targetInfo.name} tomado por ${domResult.takenBy || 'compañero'}`;
          renderFlashApartadorHUD();
        } else {
          console.warn(`⚠️ [FlashApartador] No se pudo enviar el saludo a ${targetInfo.name}. Permitiendo reintento...`);
          flashApartadorState.processedIds.delete(targetCId);
          flashApartadorState.statusText = `⚠️ No se pudo enviar saludo a ${targetInfo.name}`;
          renderFlashApartadorHUD();
        }
      } catch (err) {
        console.error('❌ [FlashApartador] Error crítico durante procesamiento de candidato:', err);
        flashApartadorState.statusText = `⚠️ Error en ${targetInfo.name}: ${err.message || 'desconocido'}`;
        renderFlashApartadorHUD();
      }

      const cooldownMs = humanProfile
        ? randomHumanJitterMs(humanProfile.cooldownMin || 160, humanProfile.cooldownMax || 300)
        : 60;
      await sleepAbortableMs(cooldownMs);
      flashApartadorState.isProcessingCandidate = false;

      if (flashApartadorState.active) {
        flashApartadorState.timerId = setTimeout(runFlashApartadorStep, humanProfile ? 250 : 120);
      }
      return;
    }

    // Actualizar estado idle solo si el texto cambió y pasaron al menos 2.5s desde la última omisión
    const now = Date.now();
    if (now - lastOmissionTime > 2500) {
      if (flashApartadorState.statusText !== 'Escaneando "Todos"... esperando nuevo "King"') {
        flashApartadorState.statusText = 'Escaneando "Todos"... esperando nuevo "King"';
        renderFlashApartadorHUD();
      }
    }

    if (flashApartadorState.active) {
      flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 150); // Fallback suave de 150ms
    }
  } catch (err) {
    console.error('❌ [FlashApartador] Error en ciclo runFlashApartadorStep:', err);
  } finally {
    if (flashApartadorState.active && !flashApartadorState.isProcessingCandidate && !flashApartadorState.timerId) {
      flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 150);
    }
  }
}

// -------------------------------------------------------------------------
// Guardián Activo Anti-Workflow en el DOM (Vigilancia post-envío de 7s)
// Neutraliza de inmediato si el bot (Workflow fxking) termina y reasigna a Sales Agent
// -------------------------------------------------------------------------
function startDomAntiWorkflowWatchdog(targetCId) {
  if (!targetCId) return;
  const cIdStr = String(targetCId);
  const startTime = Date.now();
  console.log(`🛡️ [Anti-Workflow Watchdog] Activado guardián DOM de 7s para chat ${cIdStr}...`);

  let lastWatchdogTakeoverClickTime = 0;
  let lastWatchdogReassignDispatch = 0;

  const watchdogInterval = setInterval(() => {
    const elapsed = Date.now() - startTime;
    // Si pasaron más de 7000ms, terminar guardián
    if (elapsed > 7000) {
      clearInterval(watchdogInterval);
      return;
    }

    try {
      const cur = parseCurrentUrl();
      // Periodo de gracia de 2.5s para permitir que Respond.io navegue y cargue la vista
      if (elapsed > 2500 && cur.conversationId && String(cur.conversationId) !== cIdStr) {
        clearInterval(watchdogInterval);
        return;
      }

      // 0. Si un compañero humano tomó el chat, respetar su toma y detener el guardián
      const assignee = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
      if (isOtherHumanAssigneeStatus(assignee)) {
        clearInterval(watchdogInterval);
        return;
      }

      // 1. Si apareció el botón Asumir (Takeover) de Sales Agent, pulsarlo con debounce de 1500ms
      const takeoverBtn = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
      if (takeoverBtn && (Date.now() - lastWatchdogTakeoverClickTime > 1500)) {
        lastWatchdogTakeoverClickTime = Date.now();
        // Postergar RADAR_FORCE_REASSIGN al menos 2200ms para no duplicar la auto-asignación de "Asumir" (evita toast "Contact already assigned to this user!")
        lastWatchdogReassignDispatch = Date.now();
        console.log(`🛡️ [Anti-Workflow Watchdog] ¡Botón Asumir detectado (+${elapsed}ms)! Neutralizando bot...`);
        clickAsumirButtonIfPresent(cIdStr);
      }

      // 2. Si el cesionario en cabecera se convirtió en Sales Agent sin botón Asumir visible, re-afirmar por API con debounce de 2200ms
      if (!takeoverBtn && (Date.now() - lastWatchdogTakeoverClickTime > 1200) && assignee && assignee.isSalesAgent && !assignee.isMine && (Date.now() - lastWatchdogReassignDispatch > 2200)) {
        lastWatchdogReassignDispatch = Date.now();
        console.log(`🛡️ [Anti-Workflow Watchdog] Sales Agent detectado en cesionario (+${elapsed}ms). Re-afirmando asignación vía API silenciosa...`);
        window.dispatchEvent(new CustomEvent('RADAR_FORCE_REASSIGN', {
          detail: { conversationId: cIdStr }
        }));
      }
    } catch (e) {}
  }, 150);
}

// -------------------------------------------------------------------------
// Observador en Tiempo Real (MutationObserver - 60 FPS)
// -------------------------------------------------------------------------

let flashMutationObserver = null;
let pendingFlashScanRaf = null;

function triggerFlashScanDebounced() {
  if (!flashApartadorState.active || flashApartadorState.isProcessingCandidate) return;
  if (pendingFlashScanRaf) return;

  // Sincronizado con el refresco de pantalla del navegador (60 FPS, cero congelamiento)
  pendingFlashScanRaf = requestAnimationFrame(() => {
    pendingFlashScanRaf = null;
    if (flashApartadorState.active && !flashApartadorState.isProcessingCandidate) {
      runFlashApartadorStep();
    }
  });
}

function startFlashMutationObserver() {
  if (flashMutationObserver) flashMutationObserver.disconnect();

  // Enfocar el observador en la barra lateral de conversaciones
  const sidebar = document.querySelector('[data-pw*="conversation"], [class*="conversation-list"], aside, nav') ||
    document.querySelector('main') ||
    document.body;

  flashMutationObserver = new MutationObserver((mutations) => {
    if (!flashApartadorState.active || flashApartadorState.isProcessingCandidate) return;

    let isRelevant = false;
    for (let i = 0; i < mutations.length; i++) {
      const target = mutations[i].target;
      if (!target) continue;
      // Filtrar mutaciones generadas por nuestros propios elementos para evitar bucles
      if (
        target.id === 'radar-flash-hud' ||
        (target.closest && target.closest('#radar-flash-hud, #radar-crawl-toast, #respond-radar-widget, .radar-flash-hud'))
      ) {
        continue;
      }
      isRelevant = true;
      break;
    }

    if (isRelevant) {
      triggerFlashScanDebounced();
    }
  });

  try {
    flashMutationObserver.observe(sidebar, {
      childList: true,
      subtree: true,
      characterData: true
    });
    console.log('⚡ [FlashApartador] MutationObserver activo (con frame budgeting 60 FPS).');
  } catch (e) { }
}

function stopFlashMutationObserver() {
  if (flashMutationObserver) {
    flashMutationObserver.disconnect();
    flashMutationObserver = null;
  }
  if (pendingFlashScanRaf) {
    cancelAnimationFrame(pendingFlashScanRaf);
    pendingFlashScanRaf = null;
  }
}

// -------------------------------------------------------------------------
// Sistema de Control de Turnos en Tiempo Real, Permisos y Panel Admin (Firebase)
// -------------------------------------------------------------------------

const RADAR_FIREBASE_DB_URL = 'https://respond-radar-default-rtdb.firebaseio.com';
const RADAR_HEARTBEAT_INTERVAL_MS = 22000;
const RADAR_HUB_POLL_INTERVAL_MS = 5500;
const RADAR_HUB_POLL_ACTIVE_MS = 5500;
const RADAR_HUB_POLL_IDLE_MS = 16000;
const RADAR_HUB_POLL_HIDDEN_MS = 60000;
const RADAR_LOCK_TTL_MS = 75000; // Basado en reloj del servidor Firebase + keepalive en Background SW
const RADAR_ESCALATE_TO_ADMIN_MS = 15000; // Si el usuario activo no responde en 15s, se escala al Admin
const RADAR_DAILY_TZ_OFFSET_MS = 5 * 3600 * 1000; // UTC-5 (America/Bogota) consistente entre PCs

const _firebasePageEtagCache = new Map();
let _lastHubFocusRefreshMs = 0;
let _lastHubPollExecMs = 0;
let _lastPrunedSessionsAtMs = 0;

let currentCloudSessionId = null;
let radarHeartbeatTimer = null;
let radarHubPollTimer = null;
let turnKeepalivePort = null;
let pendingMyTurnRequestId = null;
let lastNotifiedTurnRequestId = null;
let lastNotifiedAdminEscalationId = null;
let lastProcessedAdminCmdId = null;
let lastNotifiedRejectionId = null;
let isStartingFlashLockCheck = false;
let consecutiveLockLossCount = 0;
let lastServerClockOffsetMs = 0;

function updateServerClockOffset(serverNowMs) {
  const n = Number(serverNowMs);
  if (Number.isFinite(n) && n > 1000000000000) {
    lastServerClockOffsetMs = n - Date.now();
  }
}

function getEstimatedServerNowMs() {
  return Date.now() + (Number.isFinite(lastServerClockOffsetMs) ? lastServerClockOffsetMs : 0);
}

function getRadarServerDayInfo(serverNowMs = getEstimatedServerNowMs()) {
  const shiftedMs = (Number(serverNowMs) || Date.now()) - RADAR_DAILY_TZ_OFFSET_MS;
  const d = new Date(shiftedMs);
  const dayKey = d.toISOString().slice(0, 10);
  const dayStartServerMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0) + RADAR_DAILY_TZ_OFFSET_MS;
  return { dayKey, dayStartServerMs };
}

function getEffectiveForcedMode(config = null, userRule = null) {
  const uForced = String(userRule?.forcedMode || '').trim().toLowerCase();
  if (uForced && uForced !== 'any' && uForced !== 'default') {
    if (uForced === 'human' || uForced === 'human_agile' || uForced === 'human_natural') return uForced;
  }
  const gForced = String(config?.forcedMode || '').trim().toLowerCase();
  if (gForced === 'human' || gForced === 'human_agile' || gForced === 'human_natural') return gForced;
  return 'any';
}

function resolvePermittedMode(requestedMode, config = null, userRule = null) {
  const req = typeof normalizeRadarApartadorMode === 'function' ? normalizeRadarApartadorMode(requestedMode) : (requestedMode || 'flash');
  const forced = getEffectiveForcedMode(config, userRule);
  if (forced === 'human_agile' || forced === 'human_natural' || forced === 'human') {
    return 'human_agile';
  }
  return req;
}

function resolveEffectiveDailyRules(config = null, userRule = null, serverNowMs = getEstimatedServerNowMs()) {
  const { dayKey, dayStartServerMs } = getRadarServerDayInfo(serverNowMs);
  const defaultLimitMin = Math.max(0, Number(config?.defaultDailyLimitMinutes) || 0);
  const hasExplicitUserLimit = userRule && userRule.dailyLimitMinutes !== null && userRule.dailyLimitMinutes !== undefined && userRule.dailyLimitMinutes !== '' && Number.isFinite(Number(userRule.dailyLimitMinutes));
  const limitMinutes = hasExplicitUserLimit ? Math.max(0, Number(userRule.dailyLimitMinutes)) : defaultLimitMin;
  const usedBeforeTodayMs = (userRule?.dailyUsageDate === dayKey) ? Math.max(0, Number(userRule.dailyUsedMs) || 0) : 0;
  const limitMs = limitMinutes > 0 ? limitMinutes * 60000 : 0;
  const remainingTodayMs = limitMinutes > 0 ? Math.max(0, limitMs - usedBeforeTodayMs) : Infinity;
  const effectiveForcedMode = getEffectiveForcedMode(config, userRule);
  return {
    dayKey,
    dayStartServerMs,
    limitMinutes,
    limitMs,
    usedBeforeTodayMs,
    remainingTodayMs,
    effectiveForcedMode,
    usesDefaultLimit: !hasExplicitUserLimit
  };
}

function computeActiveLockDailyUsedMs(lock, serverNowMs = getEstimatedServerNowMs()) {
  if (!lock || !lock.startedAt) return 0;
  const { dayKey, dayStartServerMs } = getRadarServerDayInfo(serverNowMs);
  const started = Number(lock.startedAt) || serverNowMs;
  const effectiveStart = Math.max(started, dayStartServerMs);
  const prior = (lock.dailyUsageDate === dayKey) ? (Number(lock.dailyUsedBeforeSessionMs) || 0) : 0;
  return prior + Math.max(0, (Number(serverNowMs) || Date.now()) - effectiveStart);
}

function getCurrentSessionDailyRemainingMs() {
  if (!flashApartadorState.active || !(Number(flashApartadorState.dailyLimitMinutes) > 0)) {
    return Infinity;
  }
  const srvNow = getEstimatedServerNowMs();
  const { dayKey, dayStartServerMs } = getRadarServerDayInfo(srvNow);
  const started = Number(flashApartadorState.sessionStartedServerMs) || Number(flashApartadorState.startTime) || srvNow;
  const effectiveStart = Math.max(started, dayStartServerMs);
  const prior = (flashApartadorState.dailyUsageDate === dayKey) ? (Number(flashApartadorState.dailyUsedBeforeSessionMs) || 0) : 0;
  const usedMs = prior + Math.max(0, srvNow - effectiveStart);
  return Math.max(0, Number(flashApartadorState.dailyLimitMinutes) * 60000 - usedMs);
}

function isRadarAdminEdition() {
  try {
    const manifestName = (chrome?.runtime?.getManifest?.()?.name || '').toLowerCase();
    if (manifestName.includes('standalone')) return false;
    return true;
  } catch (e) {
    return false;
  }
}

function getRadarClientId() {
  try {
    let cid = localStorage.getItem('__radar_client_id');
    if (!cid) {
      cid = 'cli_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      localStorage.setItem('__radar_client_id', cid);
    }
    return cid;
  } catch (e) {
    return 'cli_default';
  }
}

function getRadarTabId() {
  try {
    let tid = sessionStorage.getItem('__radar_tab_id');
    if (!tid) {
      tid = 'tab_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
      sessionStorage.setItem('__radar_tab_id', tid);
    }
    return tid;
  } catch (e) {
    return 'tab_default';
  }
}

function normalizeRadarUserKey(name) {
  return String(name || 'operador')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'operador';
}

function getRadarOperatorName() {
  try {
    if (typeof radarOperatorName === 'string' && radarOperatorName.trim()) {
      return radarOperatorName.trim();
    }
  } catch (e) { }
  try {
    const saved = (localStorage.getItem('__radar_operator_name') || '').trim();
    if (saved) return saved;
  } catch (e) { }
  return '';
}

function setRadarOperatorName(newName) {
  const clean = String(newName || '').trim();
  if (!clean) return;
  try {
    radarOperatorName = clean;
  } catch (e) { }
  try {
    localStorage.setItem('__radar_operator_name', clean);
    if (typeof safeStorageSet === 'function') {
      safeStorageSet({ radarOperatorName: clean });
    } else if (chrome?.storage?.local) {
      chrome.storage.local.set({ radarOperatorName: clean });
    }
  } catch (e) { }
  const hudNameEl = document.getElementById('radar-hud-operator-name');
  if (hudNameEl) hudNameEl.textContent = clean;
  try {
    if (typeof updateWidgetUI === 'function') updateWidgetUI();
    if (typeof updateChatListBadges === 'function') updateChatListBadges();
  } catch (e) { }
  registerOperatorProfileInFirebase(clean);
}

async function firebaseReqEx(path, method = 'GET', bodyObj = null, options = {}) {
  const cleanPath = String(path || '').replace(/^\/+/, '').replace(/\.\./g, '');
  const upperMethod = String(method || 'GET').toUpperCase();
  const useEtag = !!options?.useEtag;
  const ifMatch = options?.ifMatch || null;
  const timeoutMs = Number(options?.timeoutMs) || 8000;
  const cacheTtlMs = Number(options?.cacheTtlMs) || 0;
  const bypassCache = !!options?.bypassCache;

  if (!cleanPath) {
    return { ok: false, status: 400, data: null, etag: null, serverNowMs: Date.now(), error: 'Invalid Firebase path' };
  }

  if (upperMethod !== 'GET') {
    _firebasePageEtagCache.delete(cleanPath);
  }

  // Preferir proxy del Service Worker (background.js): inmune a bloqueadores/CORS y comparte caché/ETag entre pestañas
  if (!options?.directOnly && typeof isExtensionValid === 'function' && isExtensionValid() && chrome?.runtime?.sendMessage) {
    try {
      const proxyRes = await new Promise((resolve) => {
        chrome.runtime.sendMessage({
          type: 'RADAR_FIREBASE_PROXY',
          payload: { path: cleanPath, method: upperMethod, bodyObj, useEtag, ifMatch, timeoutMs, cacheTtlMs, bypassCache }
        }, (resp) => {
          if (chrome.runtime.lastError || !resp) {
            resolve(null);
          } else {
            resolve(resp);
          }
        });
      });
      if (proxyRes && typeof proxyRes.ok === 'boolean') {
        return proxyRes;
      }
    } catch (e) {}
  }

  // Fallback directo por fetch en página (con soporte de ETag If-None-Match 304)
  const canUsePageCache = upperMethod === 'GET' && !bypassCache && !ifMatch;
  const cachedPage = canUsePageCache ? _firebasePageEtagCache.get(cleanPath) : null;
  if (canUsePageCache && cacheTtlMs > 0 && cachedPage && (Date.now() - cachedPage.fetchedAtMs < cacheTtlMs)) {
    return {
      ok: true,
      status: 200,
      fromCache: true,
      data: cachedPage.data,
      etag: cachedPage.etag || null,
      serverNowMs: Date.now() + (cachedPage.serverOffsetMs || 0),
      error: null
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${RADAR_FIREBASE_DB_URL}/${cleanPath}.json`;
    const headers = { 'Content-Type': 'application/json' };
    if (useEtag || upperMethod === 'GET') headers['X-Firebase-ETag'] = 'true';
    if (ifMatch !== null && ifMatch !== undefined && ifMatch !== '') {
      headers['If-Match'] = String(ifMatch);
    } else if (canUsePageCache && cachedPage?.etag) {
      headers['If-None-Match'] = String(cachedPage.etag);
    }
    const opts = { method: upperMethod, headers, cache: 'no-store', signal: controller.signal };
    if (bodyObj !== null && bodyObj !== undefined && upperMethod !== 'GET' && upperMethod !== 'DELETE') {
      opts.body = JSON.stringify(bodyObj);
    }
    const res = await fetch(url, opts);
    const etag = res.headers?.get?.('etag') || null;
    const dateHdr = res.headers?.get?.('date');
    const parsedServer = dateHdr ? Date.parse(dateHdr) : NaN;
    const serverNowMs = Number.isFinite(parsedServer) ? parsedServer : Date.now();

    if (res.status === 304 && cachedPage) {
      cachedPage.fetchedAtMs = Date.now();
      cachedPage.serverOffsetMs = serverNowMs - Date.now();
      if (etag) cachedPage.etag = etag;
      return {
        ok: true,
        status: 200,
        notModified: true,
        data: cachedPage.data,
        etag: cachedPage.etag || null,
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
      _firebasePageEtagCache.set(cleanPath, {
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
  } catch (e) {
    console.warn('⚠️ [RespondRadar Firebase] Error de red:', e.message);
    return {
      ok: false,
      status: 0,
      data: null,
      etag: null,
      serverNowMs: Date.now(),
      error: e?.name === 'AbortError' ? 'Timeout conectando con Firebase' : (e?.message || 'Error de red')
    };
  } finally {
    clearTimeout(timer);
  }
}

async function firebaseReq(path, method = 'GET', bodyObj = null) {
  const res = await firebaseReqEx(path, method, bodyObj);
  return res && res.ok ? res.data : null;
}

function sendTurnDesktopNotification(kind, title, message, eventId = null) {
  try {
    if (typeof isExtensionValid === 'function' && isExtensionValid() && chrome?.runtime?.sendMessage) {
      chrome.runtime.sendMessage({
        type: 'RADAR_NOTIFY_TURN_EVENT',
        payload: { kind, title, message, eventId }
      }, () => { void chrome.runtime.lastError; });
    }
  } catch (e) {}
}

function isLockAliveServerSide(lock, serverNowMs = Date.now()) {
  if (!lock || !lock.active || !lock.userName) return false;
  const nowMs = serverNowMs || Date.now();
  const lastHb = Number(lock.lastHeartbeat) || 0;
  if ((nowMs - lastHb) >= RADAR_LOCK_TTL_MS) return false;

  const dailyLimitMin = Number(lock.dailyLimitMinutes) || 0;
  if (dailyLimitMin > 0 && Number(lock.startedAt) > 0) {
    const usedTodayMs = computeActiveLockDailyUsedMs(lock, nowMs);
    if (usedTodayMs >= dailyLimitMin * 60000) {
      return false;
    }
  }
  return true;
}

function isSameMyActiveLock(lock) {
  if (!lock || !lock.active) return false;
  if (lock.clientId !== getRadarClientId()) return false;
  if (lock.sessionId && currentCloudSessionId && lock.sessionId !== currentCloudSessionId) return false;
  if (lock.tabId && lock.tabId !== getRadarTabId()) return false;
  return true;
}

async function fetchCoordinationState(options = {}) {
  const opName = getRadarOperatorName();
  const myKey = opName ? normalizeRadarUserKey(opName) : '';
  const bypassCache = !!options?.bypassCache;
  const isSelfActive = !!(typeof flashApartadorState !== 'undefined' && flashApartadorState.active);
  const lastLock = typeof radarGlobalTurnState !== 'undefined' ? radarGlobalTurnState?.activeLock : null;
  const isFast = isSelfActive || !!(lastLock && lastLock.active);
  const isHiddenIdle = !isSelfActive && typeof document !== 'undefined' && document.hidden;

  const fastTtl = bypassCache ? 0 : (isHiddenIdle ? 45000 : (isFast ? 3500 : 12000));
  const mediumTtl = bypassCache ? 0 : (isHiddenIdle ? 45000 : (isFast ? 3500 : 15000));
  const slowTtl = bypassCache ? 0 : (isSelfActive ? 20000 : 180000);

  const [lockRes, reqRes, cmdRes, cfgRes, bcastRes, ruleRes] = await Promise.all([
    firebaseReqEx('radar_hub/activeLock', 'GET', null, { useEtag: true, timeoutMs: 6500, cacheTtlMs: fastTtl, bypassCache }),
    firebaseReqEx('radar_hub/turnRequest', 'GET', null, { timeoutMs: 6500, cacheTtlMs: mediumTtl, bypassCache }),
    firebaseReqEx('radar_hub/adminCommand', 'GET', null, { timeoutMs: 6500, cacheTtlMs: mediumTtl, bypassCache }),
    firebaseReqEx('radar_hub/config', 'GET', null, { timeoutMs: 5500, cacheTtlMs: slowTtl, bypassCache }),
    firebaseReqEx('radar_hub/broadcast', 'GET', null, { timeoutMs: 5500, cacheTtlMs: slowTtl, bypassCache }),
    myKey
      ? firebaseReqEx(`radar_hub/rules/${myKey}`, 'GET', null, { timeoutMs: 5500, cacheTtlMs: slowTtl, bypassCache })
      : Promise.resolve({ ok: true, data: null, serverNowMs: 0 })
  ]);

  const serverNowMs = Math.max(
    lockRes.serverNowMs || 0,
    reqRes.serverNowMs || 0,
    cmdRes.serverNowMs || 0,
    cfgRes.serverNowMs || 0
  ) || Date.now();
  updateServerClockOffset(serverNowMs);

  const coord = {
    ok: !!(lockRes.ok && reqRes.ok && cmdRes.ok),
    lockOk: !!lockRes.ok,
    reqOk: !!reqRes.ok,
    error: lockRes.error || reqRes.error || cmdRes.error || null,
    serverNowMs,
    lockRes,
    activeLock: lockRes.ok ? (lockRes.data || {}) : null,
    lockEtag: lockRes.etag || null,
    turnReq: reqRes.ok ? (reqRes.data || null) : null,
    adminCmd: cmdRes.ok ? (cmdRes.data || null) : null,
    config: cfgRes.ok ? (cfgRes.data || null) : null,
    broadcast: bcastRes.ok ? (bcastRes.data || null) : null,
    userRule: ruleRes.ok ? (ruleRes.data || null) : null
  };

  try {
    if (typeof radarGlobalTurnState !== 'undefined') {
      radarGlobalTurnState.activeLock = coord.activeLock;
      radarGlobalTurnState.config = coord.config;
      radarGlobalTurnState.userRule = coord.userRule;
      radarGlobalTurnState.broadcast = coord.broadcast;
      radarGlobalTurnState.serverNowMs = coord.serverNowMs;
    }
    window.dispatchEvent(new CustomEvent('RADAR_TURN_STATE_UPDATED', { detail: coord }));
  } catch (e) {}

  return coord;
}

// Verificador Real de Permisos del Navegador para Pedir / Enviar / Recibir Solicitudes de Toma
async function verifyTurnBrowserPermissions(options = {}) {
  const interactive = !!options?.interactive;
  const skipNetworkPing = !!options?.skipNetworkPing;

  let webNotifPerm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  if (interactive && webNotifPerm === 'default' && typeof Notification?.requestPermission === 'function') {
    try {
      webNotifPerm = await Notification.requestPermission();
    } catch (e) {}
  }

  let audioState = 'unknown';
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (interactive && ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      audioState = ctx.state || 'unknown';
      try { await ctx.close(); } catch (e) {}
    }
  } catch (e) {}

  let bgReport = null;
  if (typeof isExtensionValid === 'function' && isExtensionValid() && chrome?.runtime?.sendMessage) {
    bgReport = await new Promise((resolve) => {
      const msgType = interactive ? 'RADAR_REQUEST_BROWSER_PERMISSIONS' : 'RADAR_CHECK_BROWSER_PERMISSIONS';
      chrome.runtime.sendMessage({ type: msgType, payload: { skipNetworkPing } }, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          resolve(null);
        } else {
          resolve(resp);
        }
      });
    });
  }

  // Si background reportó fallo de host/extensión o no respondió, verificar directo al menos Firebase
  if (!bgReport) {
    const t0 = Date.now();
    const directRes = skipNetworkPing
      ? { ok: true, status: 200 }
      : await firebaseReqEx('radar_hub/activeLock', 'GET', null, { directOnly: true, useEtag: true, timeoutMs: 5500 });
    const latency = Date.now() - t0;
    const issues = [];
    if (!directRes.ok) {
      issues.push(`No hay acceso al servidor de turnos (${directRes.error || `HTTP ${directRes.status}`}).`);
    }
    if (webNotifPerm !== 'granted') {
      issues.push(webNotifPerm === 'denied'
        ? 'Las notificaciones web de Respond.io están bloqueadas en el navegador.'
        : 'Falta autorizar notificaciones del navegador para recibir alertas de solicitud.');
    }
    return {
      ok: !!directRes.ok && webNotifPerm === 'granted',
      turnNetworkReady: !!directRes.ok,
      notificationsReady: webNotifPerm === 'granted',
      notificationLevel: webNotifPerm,
      webNotifPerm,
      audioState,
      firebaseReachable: !!directRes.ok,
      firebaseStatus: directRes.status || 0,
      firebaseLatencyMs: latency,
      firebaseError: directRes.error || null,
      permissions: { respondHost: true, firebaseHost: !!directRes.ok, notificationsApi: webNotifPerm === 'granted' },
      issues
    };
  }

  const combinedIssues = [...(bgReport.issues || [])];
  if (webNotifPerm === 'denied' && !combinedIssues.some(i => i.toLowerCase().includes('notific'))) {
    combinedIssues.push('Notificaciones del sitio app.respond.io bloqueadas en el navegador.');
  }

  return {
    ...bgReport,
    webNotifPerm,
    audioState,
    notificationsReady: !!(bgReport.notificationsReady || webNotifPerm === 'granted'),
    ok: !!(bgReport.turnNetworkReady && (bgReport.notificationsReady || webNotifPerm === 'granted')),
    issues: combinedIssues
  };
}

function showTurnPermissionsDiagnosticModal(initialReport = null, onReadyCallback = null) {
  document.getElementById('radar-permissions-modal')?.remove();

  const modal = document.createElement('div');
  modal.id = 'radar-permissions-modal';
  modal.className = 'radar-apartados-modal-overlay';

  const iconShield = window.RadarIcons?.render('shieldCheck', 16) || '';
  const iconClose = window.RadarIcons?.render('x', 14) || '&times;';
  const iconRefresh = window.RadarIcons?.render('refresh', 13) || '';
  const iconBell = window.RadarIcons?.render('bell', 13) || '';

  modal.innerHTML = `
    <div class="radar-apartados-modal-window" style="max-width: 470px;">
      <div class="radar-apartados-modal-header">
        <div class="radar-apartados-modal-title">
          ${iconShield}
          <span>Permisos del Navegador · Solicitudes de Toma</span>
        </div>
        <button type="button" class="radar-apartados-close-btn" id="radar-perm-close">${iconClose}</button>
      </div>
      <div style="padding: 16px 20px;" id="radar-perm-modal-body">
        <p style="margin: 0 0 12px; font-size: 12.5px; color: #cbd5e1; line-height: 1.45;">
          Para pedir, enviar y recibir alertas de toma de leads sin fallos, el navegador debe permitir conexión con turnos y notificaciones:
        </p>
        <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px;" id="radar-perm-rows"></div>
        <div id="radar-perm-help" style="display: none; padding: 9px 11px; border-radius: 8px; background: rgba(245, 158, 11, 0.13); border: 1px solid rgba(245, 158, 11, 0.38); color: #fde68a; font-size: 11.5px; line-height: 1.45;"></div>
      </div>
      <div class="radar-apartados-modal-footer" style="justify-content: flex-end; gap: 8px;">
        <button type="button" class="radar-apartados-btn-secondary" id="radar-perm-recheck-btn">${iconRefresh} <span>Volver a comprobar</span></button>
        <button type="button" class="radar-apartados-btn-primary" id="radar-perm-fix-btn">${iconBell} <span>Activar Permisos</span></button>
        <button type="button" class="radar-apartados-btn-secondary" id="radar-perm-close-btn">Cerrar</button>
      </div>
    </div>
  `;

  const close = () => modal.remove();
  modal.querySelector('#radar-perm-close')?.addEventListener('click', close);
  modal.querySelector('#radar-perm-close-btn')?.addEventListener('click', close);

  const renderReport = (rep) => {
    const rowsEl = modal.querySelector('#radar-perm-rows');
    const helpEl = modal.querySelector('#radar-perm-help');
    if (!rowsEl || !rep) return;

    const makeRow = (label, ok, statusText) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:8px;background:rgba(30,41,59,0.72);border:1px solid ${ok ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.4)'};font-size:12px;">
        <span style="color:#e2e8f0;font-weight:600;">${escapeHtml(label)}</span>
        <span style="font-weight:700;color:${ok ? '#34d399' : '#fca5a5'};">${ok ? '✅' : '⚠️'} ${escapeHtml(statusText)}</span>
      </div>
    `;

    const hostsOk = !!(rep.permissions?.respondHost && rep.permissions?.firebaseHost);
    const notifText = rep.notificationsReady ? 'Permitidas' : (rep.notificationLevel === 'denied' || rep.webNotifPerm === 'denied' ? 'Bloqueadas' : 'Pendientes');
    const fbText = rep.firebaseReachable ? `Conectado (${rep.firebaseLatencyMs || 0}ms)` : `Sin conexión (${rep.firebaseError || rep.firebaseStatus || 'red'})`;

    rowsEl.innerHTML =
      makeRow('Servidor de Turnos (Enviar / Recibir solicitudes)', !!rep.turnNetworkReady, fbText) +
      makeRow('Permisos de Sitio en Chrome (Respond.io & Turnos)', hostsOk, hostsOk ? 'Concedidos' : 'Restringidos') +
      makeRow('Notificaciones del Navegador (Alertas de Toma)', !!rep.notificationsReady, notifText);

    if (helpEl) {
      if (rep.ok) {
        helpEl.style.display = 'block';
        helpEl.style.background = 'rgba(16, 185, 129, 0.14)';
        helpEl.style.borderColor = 'rgba(16, 185, 129, 0.4)';
        helpEl.style.color = '#a7f3d0';
        helpEl.innerHTML = '<strong>¡Todo listo!</strong> Tu navegador tiene permisos completos para pedir, enviar y recibir solicitudes de toma.';
      } else {
        const steps = [];
        if (!rep.notificationsReady) {
          steps.push('• <strong>Notificaciones:</strong> Haz clic en el candado/icono junto a la URL de <code>app.respond.io</code> → <em>Permisos de sitios</em> → <strong>Notificaciones: Permitir</strong> (o abre <code>chrome://settings/content/notifications</code>).');
        }
        if (!hostsOk) {
          steps.push('• <strong>Permisos de extensión:</strong> Ve a <code>chrome://extensions</code> → <em>RespondRadar → Detalles → Acceso al sitio</em> → selecciona <strong>En todos los sitios</strong>.');
        }
        if (!rep.firebaseReachable) {
          steps.push('• <strong>Red / Bloqueador:</strong> Si usas Brave Shields, uBlock o VPN estricta, desactívalos en <code>app.respond.io</code> y recarga la extensión.');
        }
        helpEl.style.display = 'block';
        helpEl.style.background = 'rgba(245, 158, 11, 0.13)';
        helpEl.style.borderColor = 'rgba(245, 158, 11, 0.38)';
        helpEl.style.color = '#fde68a';
        helpEl.innerHTML = steps.join('<br/>');
      }
    }
  };

  modal.querySelector('#radar-perm-recheck-btn')?.addEventListener('click', async () => {
    const rep = await verifyTurnBrowserPermissions({ interactive: false });
    renderReport(rep);
    if (rep.turnNetworkReady && typeof onReadyCallback === 'function' && rep.ok) {
      close();
      onReadyCallback();
    }
  });

  modal.querySelector('#radar-perm-fix-btn')?.addEventListener('click', async () => {
    const rep = await verifyTurnBrowserPermissions({ interactive: true });
    renderReport(rep);
    if (rep.turnNetworkReady && typeof onReadyCallback === 'function' && rep.ok) {
      close();
      onReadyCallback();
    }
  });

  document.body.appendChild(modal);
  if (initialReport) {
    renderReport(initialReport);
  } else {
    verifyTurnBrowserPermissions({ interactive: false }).then(renderReport);
  }
}

function startTurnKeepalivePort(lease) {
  stopTurnKeepalivePort(lease?.sessionId, false);
  try {
    if (typeof isExtensionValid !== 'function' || !isExtensionValid() || !chrome?.runtime?.connect) return;
    const port = chrome.runtime.connect({ name: 'radar-turn-keepalive' });
    turnKeepalivePort = port;
    port.postMessage({ type: 'START_LEASE', lease });

    port.onMessage.addListener(async (msg) => {
      if (!msg || !flashApartadorState.active) return;
      if (msg.type === 'LEASE_LOST') {
        const lock = msg.activeLock;
        // Verificar 1 vez más antes de apagar para evitar falsos positivos transitorios
        const verify = await fetchCoordinationState();
        if (!verify.lockOk) return;
        const freshLock = verify.activeLock || {};
        if (freshLock.active && !isSameMyActiveLock(freshLock) && isLockAliveServerSide(freshLock, verify.serverNowMs)) {
          await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: true });
          showTransientRadarToast(`Turno activo transferido a ${freshLock.userName || lock?.userName || 'otro usuario'}`, 3400);
        } else if (freshLock.active === false && freshLock.releasedReason === 'daily_limit_reached') {
          await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: false, stopReason: 'daily_limit_reached' });
          showDailyLimitReachedModal({
            opName: getRadarOperatorName(),
            limitMinutes: flashApartadorState.dailyLimitMinutes || 0
          });
        } else if (freshLock.active === false && freshLock.releasedReason === 'admin_force_stop') {
          await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: true });
          showTransientRadarToast(`El Administrador detuvo tu Auto-Apartador`, 3200);
        }
      }
    });

    port.onDisconnect.addListener(() => {
      if (turnKeepalivePort === port) {
        turnKeepalivePort = null;
      }
    });
  } catch (e) {}
}

function stopTurnKeepalivePort(sessionId = null, sendStop = true) {
  try {
    if (turnKeepalivePort) {
      if (sendStop) {
        try { turnKeepalivePort.postMessage({ type: 'STOP_LEASE', sessionId }); } catch (e) {}
      }
      try { turnKeepalivePort.disconnect(); } catch (e) {}
      turnKeepalivePort = null;
    }
  } catch (e) {}
}

function updateTurnKeepaliveLeadCount(count) {
  try {
    if (turnKeepalivePort) {
      turnKeepalivePort.postMessage({ type: 'UPDATE_LEASE_COUNT', leadsCount: Number(count) || 0 });
    }
  } catch (e) {}
}

async function registerOperatorProfileInFirebase(opName) {
  const name = opName || getRadarOperatorName();
  if (!name) return;
  const uKey = normalizeRadarUserKey(name);
  const [existing, ruleRes, cfgRes] = await Promise.all([
    firebaseReq(`radar_hub/users/${uKey}`, 'GET'),
    firebaseReqEx(`radar_hub/rules/${uKey}`, 'GET', null, { timeoutMs: 5000 }),
    firebaseReqEx('radar_hub/config', 'GET', null, { timeoutMs: 5000 })
  ]);
  const srvNow = ruleRes.serverNowMs || cfgRes.serverNowMs || Date.now();
  const { dayKey } = getRadarServerDayInfo(srvNow);

  await firebaseReq(`radar_hub/users/${uKey}`, 'PATCH', {
    userKey: uKey,
    userName: name,
    clientId: getRadarClientId(),
    isAdmin: isRadarAdminEdition(),
    totalSessions: existing?.totalSessions || 0,
    totalLeads: existing?.totalLeads || 0,
    lastSeen: { '.sv': 'timestamp' }
  });

  if (!ruleRes.ok || !ruleRes.data) {
    await firebaseReq(`radar_hub/rules/${uKey}`, 'PATCH', {
      userKey: uKey,
      userName: name,
      dailyLimitMinutes: null,
      forcedMode: 'any',
      dailyUsageDate: dayKey,
      dailyUsedMs: 0,
      updatedAt: { '.sv': 'timestamp' }
    });
  }
}

async function flushMyDailyUsageToFirebase(userKey, srvNowMs = getEstimatedServerNowMs()) {
  if (!userKey || !flashApartadorState.sessionStartedServerMs) return;
  const { dayKey, dayStartServerMs } = getRadarServerDayInfo(srvNowMs);
  const effectiveStart = Math.max(Number(flashApartadorState.sessionStartedServerMs) || srvNowMs, dayStartServerMs);
  const prior = (flashApartadorState.dailyUsageDate === dayKey) ? (Number(flashApartadorState.dailyUsedBeforeSessionMs) || 0) : 0;
  const totalUsedTodayMs = prior + Math.max(0, srvNowMs - effectiveStart);

  await Promise.all([
    firebaseReq(`radar_hub/rules/${userKey}`, 'PATCH', {
      userKey,
      dailyUsageDate: dayKey,
      dailyUsedMs: totalUsedTodayMs,
      updatedAt: { '.sv': 'timestamp' }
    }),
    firebaseReq(`radar_hub/users/${userKey}`, 'PATCH', {
      dailyUsageDate: dayKey,
      dailyUsedMs: totalUsedTodayMs,
      lastSeen: { '.sv': 'timestamp' }
    })
  ]);
}

async function claimFirebaseTurnAndStartSession(opName, { bypassLockCheck = false, requestedMode = null } = {}) {
  const userKey = normalizeRadarUserKey(opName);
  const clientId = getRadarClientId();
  const tabId = getRadarTabId();
  const now = Date.now();
  const sessionId = `sess_${now}_${Math.random().toString(36).slice(2, 6)}`;

  // 1. Leer activeLock (con ETag), reglas del usuario y configuración global en paralelo sin caché
  const [lockGet, cfgRes, ruleRes] = await Promise.all([
    firebaseReqEx('radar_hub/activeLock', 'GET', null, { useEtag: true, bypassCache: true, timeoutMs: 7000 }),
    firebaseReqEx('radar_hub/config', 'GET', null, { bypassCache: true, timeoutMs: 6000 }),
    firebaseReqEx(`radar_hub/rules/${userKey}`, 'GET', null, { bypassCache: true, timeoutMs: 6000 })
  ]);

  if (!lockGet.ok) {
    const err = new Error(lockGet.error || 'No se pudo verificar el turno en Firebase');
    err.code = 'FIREBASE_UNREACHABLE';
    err.details = lockGet;
    throw err;
  }

  const srvNow = Math.max(lockGet.serverNowMs || 0, cfgRes.serverNowMs || 0, ruleRes.serverNowMs || 0) || Date.now();
  updateServerClockOffset(srvNow);
  const config = cfgRes.ok ? cfgRes.data : null;
  const userRule = ruleRes.ok ? ruleRes.data : null;

  if (typeof radarGlobalTurnState !== 'undefined') {
    radarGlobalTurnState.config = config;
    radarGlobalTurnState.userRule = userRule;
    radarGlobalTurnState.serverNowMs = srvNow;
  }

  // 1.1 Verificar límite diario acumulado de hoy
  const quota = resolveEffectiveDailyRules(config, userRule, srvNow);
  if (quota.limitMinutes > 0 && quota.remainingTodayMs <= 1000) {
    const err = new Error(`Alcanzaste tu límite diario de ${quota.limitMinutes} minutos hoy`);
    err.code = 'DAILY_LIMIT_REACHED';
    err.limitMinutes = quota.limitMinutes;
    err.usedMs = quota.usedBeforeTodayMs;
    throw err;
  }

  const currentLock = lockGet.data || {};
  if (!bypassLockCheck && isLockAliveServerSide(currentLock, srvNow) && !isSameMyActiveLock(currentLock)) {
    const err = new Error(`Bot ocupado por ${currentLock.userName}`);
    err.code = 'LOCK_BUSY';
    err.activeLock = currentLock;
    throw err;
  }

  // 1.2 Resolver modo efectivo (Flash vs Humano Ágil/Natural) respetando restricción del Admin
  const rawReqMode = requestedMode || getPreferredApartadorMode();
  const effectiveMode = resolvePermittedMode(rawReqMode, config, userRule);
  const modeMeta = typeof getRadarApartadorModeMeta === 'function'
    ? getRadarApartadorModeMeta(effectiveMode)
    : { id: effectiveMode, badgeText: effectiveMode };

  setPreferredApartadorModeLocal(effectiveMode, effectiveMode === rawReqMode);
  if (effectiveMode !== rawReqMode) {
    showTransientRadarToast(`🔒 Modo ajustado a ${modeMeta.badgeText} por regla del Administrador`, 3400);
  }

  const dailyBudgetAtStartMs = quota.limitMinutes > 0 ? quota.remainingTodayMs : 0;

  const lockPayload = {
    active: true,
    userKey,
    userName: opName,
    clientId,
    tabId,
    sessionId,
    mode: effectiveMode,
    modeLabel: modeMeta.badgeText,
    dailyLimitMinutes: quota.limitMinutes,
    dailyUsageDate: quota.dayKey,
    dailyUsedBeforeSessionMs: quota.usedBeforeTodayMs,
    dailyBudgetAtStartMs,
    startedAt: { '.sv': 'timestamp' },
    lastHeartbeat: { '.sv': 'timestamp' },
    leadsInSession: 0
  };

  // 2. Escritura atómica Compare-And-Swap con If-Match ETag (evita doble toma simultánea)
  const putLockRes = await firebaseReqEx('radar_hub/activeLock', 'PUT', lockPayload, {
    ifMatch: lockGet.etag,
    timeoutMs: 7000
  });

  if (putLockRes.status === 412) {
    const latestGet = await firebaseReqEx('radar_hub/activeLock', 'GET', null, { timeoutMs: 5000 });
    const err = new Error('Otro compañero tomó el turno en el mismo instante');
    err.code = 'LOCK_RACE_LOST';
    err.activeLock = latestGet.ok ? latestGet.data : null;
    throw err;
  }
  if (!putLockRes.ok) {
    const err = new Error(putLockRes.error || 'Error reclamando turno en Firebase');
    err.code = 'FIREBASE_CLAIM_FAILED';
    throw err;
  }

  currentCloudSessionId = sessionId;
  consecutiveLockLossCount = 0;

  flashApartadorState.mode = effectiveMode;
  flashApartadorState.dailyLimitMinutes = quota.limitMinutes;
  flashApartadorState.dailyUsageDate = quota.dayKey;
  flashApartadorState.dailyUsedBeforeSessionMs = quota.usedBeforeTodayMs;
  flashApartadorState.dailyBudgetAtStartMs = dailyBudgetAtStartMs;
  flashApartadorState.sessionStartedServerMs = srvNow;

  const userProfile = (await firebaseReq(`radar_hub/users/${userKey}`, 'GET')) || {};
  const nextTotalSessions = (Number(userProfile.totalSessions) || 0) + 1;

  const sessionPayload = {
    sessionId,
    userKey,
    userName: opName,
    clientId,
    tabId,
    mode: effectiveMode,
    modeLabel: modeMeta.badgeText,
    startedAt: { '.sv': 'timestamp' },
    lastUpdatedAt: { '.sv': 'timestamp' },
    endedAt: null,
    status: 'active',
    leadsCount: 0,
    leads: []
  };

  await Promise.all([
    firebaseReq(`radar_hub/users/${userKey}`, 'PATCH', {
      userKey,
      userName: opName,
      clientId,
      isAdmin: isRadarAdminEdition(),
      totalSessions: nextTotalSessions,
      totalLeads: Number(userProfile.totalLeads) || 0,
      isCurrentlyActive: true,
      activeMode: effectiveMode,
      currentSessionId: sessionId,
      dailyLimitMinutes: quota.usesDefaultLimit ? null : quota.limitMinutes,
      dailyUsageDate: quota.dayKey,
      dailyUsedMs: quota.usedBeforeTodayMs,
      lastSeen: { '.sv': 'timestamp' }
    }),
    firebaseReq(`radar_hub/rules/${userKey}`, 'PATCH', {
      userKey,
      userName: opName,
      dailyUsageDate: quota.dayKey,
      dailyUsedMs: quota.usedBeforeTodayMs,
      updatedAt: { '.sv': 'timestamp' }
    }),
    firebaseReq(`radar_hub/users/${userKey}/sessions/${sessionId}`, 'PUT', sessionPayload)
  ]);

  startTurnKeepalivePort({
    clientId,
    tabId,
    sessionId,
    userKey,
    userName: opName,
    mode: effectiveMode,
    dailyLimitMinutes: quota.limitMinutes,
    dailyUsageDate: quota.dayKey,
    dailyUsedBeforeSessionMs: quota.usedBeforeTodayMs,
    dailyBudgetAtStartMs,
    leadsCount: 0
  });
  startFirebaseHeartbeatLoop();
}

function startFirebaseHeartbeatLoop() {
  if (radarHeartbeatTimer) clearInterval(radarHeartbeatTimer);
  radarHeartbeatTimer = setInterval(async () => {
    if (!flashApartadorState.active || !currentCloudSessionId) {
      clearInterval(radarHeartbeatTimer);
      radarHeartbeatTimer = null;
      return;
    }
    // Evitar doble heartbeat si background.js ya mantiene la sesión vía Keepalive Port
    if (turnKeepalivePort) return;
    const opName = getRadarOperatorName() || 'Operador';
    const userKey = normalizeRadarUserKey(opName);
    const myClientId = getRadarClientId();
    const myTabId = getRadarTabId();

    try {
      const lockGet = await firebaseReqEx('radar_hub/activeLock', 'GET', null, { useEtag: true, timeoutMs: 6000 });
      if (!lockGet.ok) return;
      const srvNow = lockGet.serverNowMs || Date.now();
      updateServerClockOffset(srvNow);
      const curLock = lockGet.data;
      if (
        !curLock ||
        !curLock.active ||
        curLock.clientId !== myClientId ||
        curLock.sessionId !== currentCloudSessionId ||
        (curLock.tabId && curLock.tabId !== myTabId)
      ) {
        return; // No tocar candados que ya no nos pertenecen
      }

      if (curLock.startedAt && !flashApartadorState.sessionStartedServerMs) {
        flashApartadorState.sessionStartedServerMs = Number(curLock.startedAt);
      }

      const activeMode = getPreferredApartadorMode();
      const modeMeta = typeof getRadarApartadorModeMeta === 'function' ? getRadarApartadorModeMeta(activeMode) : { badgeText: activeMode };

      await firebaseReqEx('radar_hub/activeLock', 'PUT', {
        ...curLock,
        mode: activeMode,
        modeLabel: modeMeta.badgeText,
        lastHeartbeat: { '.sv': 'timestamp' },
        leadsInSession: flashApartadorState.apartadosCount || 0
      }, { ifMatch: lockGet.etag, timeoutMs: 6000 });

      await flushMyDailyUsageToFirebase(userKey, srvNow);

      await firebaseReq(`radar_hub/users/${userKey}/sessions/${currentCloudSessionId}`, 'PATCH', {
        lastUpdatedAt: { '.sv': 'timestamp' },
        mode: activeMode,
        leadsCount: flashApartadorState.apartadosCount || 0
      });
    } catch (e) {}
  }, RADAR_HEARTBEAT_INTERVAL_MS);
}

async function releaseFirebaseTurnAndCloseSession(reason = 'completed') {
  if (radarHeartbeatTimer) {
    clearInterval(radarHeartbeatTimer);
    radarHeartbeatTimer = null;
  }
  const opName = getRadarOperatorName();
  const userKey = opName ? normalizeRadarUserKey(opName) : null;
  const myClientId = getRadarClientId();
  const myTabId = getRadarTabId();
  const sessId = currentCloudSessionId;
  stopTurnKeepalivePort(sessId, true);
  currentCloudSessionId = null;

  try {
    const lockGet = await firebaseReqEx('radar_hub/activeLock', 'GET', null, { useEtag: true, timeoutMs: 5500 });
    const srvNow = lockGet.serverNowMs || Date.now();
    updateServerClockOffset(srvNow);
    const currentLock = lockGet.ok ? lockGet.data : null;

    if (userKey) {
      await flushMyDailyUsageToFirebase(userKey, srvNow);
    }

    if (
      currentLock &&
      currentLock.active &&
      currentLock.clientId === myClientId &&
      (!currentLock.sessionId || !sessId || currentLock.sessionId === sessId) &&
      (!currentLock.tabId || currentLock.tabId === myTabId)
    ) {
      await firebaseReqEx('radar_hub/activeLock', 'PUT', {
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
        releasedBy: opName || '',
        releasedReason: reason
      }, { ifMatch: lockGet.etag, timeoutMs: 5500 });
    }
    if (userKey) {
      await firebaseReq(`radar_hub/users/${userKey}`, 'PATCH', {
        isCurrentlyActive: false,
        activeMode: '',
        currentSessionId: null,
        lastSeen: { '.sv': 'timestamp' }
      });
      if (sessId) {
        await firebaseReq(`radar_hub/users/${userKey}/sessions/${sessId}`, 'PATCH', {
          endedAt: { '.sv': 'timestamp' },
          lastUpdatedAt: { '.sv': 'timestamp' },
          status: reason,
          leadsCount: flashApartadorState.apartadosCount || 0
        });
      }
    }
  } catch (e) { }
}

// Al cerrar la ventana/pestaña abruptamente, liberar únicamente nuestro sessionId exacto con keepalive
window.addEventListener('pagehide', () => {
  if (!flashApartadorState.active || !currentCloudSessionId) return;
  try {
    const opName = getRadarOperatorName() || '';
    const userKey = opName ? normalizeRadarUserKey(opName) : null;
    const sessId = currentCloudSessionId;
    if (userKey && sessId) {
      const estNow = getEstimatedServerNowMs();
      const { dayKey, dayStartServerMs } = getRadarServerDayInfo(estNow);
      const effStart = Math.max(Number(flashApartadorState.sessionStartedServerMs) || estNow, dayStartServerMs);
      const prior = (flashApartadorState.dailyUsageDate === dayKey) ? (Number(flashApartadorState.dailyUsedBeforeSessionMs) || 0) : 0;
      const totalToday = prior + Math.max(0, estNow - effStart);

      fetch(`${RADAR_FIREBASE_DB_URL}/radar_hub/rules/${userKey}.json`, {
        method: 'PATCH',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dailyUsageDate: dayKey, dailyUsedMs: totalToday, updatedAt: { '.sv': 'timestamp' } })
      }).catch(() => {});

      fetch(`${RADAR_FIREBASE_DB_URL}/radar_hub/users/${userKey}/sessions/${sessId}.json`, {
        method: 'PATCH',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endedAt: { '.sv': 'timestamp' },
          lastUpdatedAt: { '.sv': 'timestamp' },
          status: 'page_closed',
          leadsCount: flashApartadorState.apartadosCount || 0
        })
      }).catch(() => {});
    }
  } catch (e) {}
});

async function syncCapturedLeadToFirebase(record) {
  if (!record || !record.id) return;
  const opName = getRadarOperatorName() || (isRadarAdminEdition() ? 'Daniela (Admin)' : 'Operador');
  const userKey = normalizeRadarUserKey(opName);
  const myClientId = getRadarClientId();
  const myTabId = getRadarTabId();
  const now = Date.now();

  try {
    const userProfile = (await firebaseReq(`radar_hub/users/${userKey}`, 'GET')) || {};
    const nextTotalLeads = (Number(userProfile.totalLeads) || 0) + 1;
    const sessId = currentCloudSessionId || userProfile.currentSessionId || `sess_${now}`;
    if (!currentCloudSessionId) currentCloudSessionId = sessId;

    const compactList = (flashApartadorState.apartadosList || []).slice(-80).map(item => ({
      id: String(item.id),
      name: item.name || `Lead #${item.id}`,
      time: item.timeFormatted || '',
      source: item.source || 'Turbo API',
      ts: item.timestamp || now
    }));

    updateTurnKeepaliveLeadCount(compactList.length);

    await Promise.all([
      firebaseReq(`radar_hub/users/${userKey}`, 'PATCH', {
        userKey,
        userName: opName,
        totalLeads: nextTotalLeads,
        lastSeen: { '.sv': 'timestamp' }
      }),
      firebaseReq(`radar_hub/users/${userKey}/sessions/${sessId}`, 'PATCH', {
        sessionId: sessId,
        userKey,
        userName: opName,
        lastUpdatedAt: { '.sv': 'timestamp' },
        leadsCount: compactList.length,
        leads: compactList
      })
    ]);

    // Actualizar contador en activeLock solo si sigue perteneciendo a nuestra sesión exacta
    const lockGet = await firebaseReqEx('radar_hub/activeLock', 'GET', null, { useEtag: true, timeoutMs: 5000 });
    const curLock = lockGet.ok ? lockGet.data : null;
    if (curLock && curLock.active && curLock.clientId === myClientId && curLock.sessionId === sessId && (!curLock.tabId || curLock.tabId === myTabId)) {
      await firebaseReqEx('radar_hub/activeLock', 'PUT', {
        ...curLock,
        lastHeartbeat: { '.sv': 'timestamp' },
        leadsInSession: compactList.length
      }, { ifMatch: lockGet.etag, timeoutMs: 5000 });
    }
  } catch (e) { }
}

// -------------------------------------------------------------------------
// Modales de Identificación, Turno Ocupado, Solicitud y Panel Admin
// -------------------------------------------------------------------------

let radarTransientToastTimer = null;
function showTransientRadarToast(msg, durationMs = 3200) {
  if (typeof showCrawlProgressToast !== 'function') return;
  if (radarTransientToastTimer) {
    clearTimeout(radarTransientToastTimer);
    radarTransientToastTimer = null;
  }
  showCrawlProgressToast(msg);
  radarTransientToastTimer = setTimeout(() => {
    radarTransientToastTimer = null;
    if (typeof hideCrawlProgressToast === 'function') {
      hideCrawlProgressToast();
    } else {
      document.getElementById('radar-crawl-toast')?.remove();
    }
  }, durationMs);
}

function showRadarOperatorNameModal(onConfirmCallback = null, isEditing = false) {
  document.getElementById('radar-operator-name-modal')?.remove();
  const currentName = getRadarOperatorName() || (isRadarAdminEdition() ? 'Dey' : '');
  const modal = document.createElement('div');
  modal.id = 'radar-operator-name-modal';
  modal.className = 'radar-apartados-modal-overlay';

  const iconUser = window.RadarIcons?.render('user', 16) || '';
  const iconClose = window.RadarIcons?.render('x', 14) || '&times;';
  const iconZap = window.RadarIcons?.render('zap', 13) || '';

  modal.innerHTML = `
    <div class="radar-apartados-modal-window" style="max-width: 420px;">
      <div class="radar-apartados-modal-header">
        <div class="radar-apartados-modal-title">
          ${iconUser}
          <span>${isEditing ? 'Cambiar Nombre de Operador' : 'Identifícate para usar el Bot'}</span>
        </div>
        <button type="button" class="radar-apartados-close-btn" id="radar-opname-close">${iconClose}</button>
      </div>
      <div style="padding: 18px 20px;">
        <p style="margin: 0 0 12px; font-size: 13px; color: #cbd5e1; line-height: 1.5;">
          Ingresa tu nombre para mostrarlo en tus etiquetas de leads, sincronizar turnos en tiempo real y registrar tu sesión:
        </p>
        <input
          type="text"
          id="radar-opname-input"
          value="${escapeHtml(currentName)}"
          placeholder="Ej: Aracely, Dylan, Diego, Dey..."
          maxlength="32"
          style="width: 100%; box-sizing: border-box; padding: 10px 13px; border-radius: 9px; border: 1px solid rgba(56, 189, 248, 0.4); background: rgba(15, 23, 42, 0.85); color: #f8fafc; font-size: 14px; font-weight: 600; outline: none;"
        />
        <div id="radar-opname-error" style="display: none; color: #f87171; font-size: 12px; margin-top: 7px;">
          Por favor escribe un nombre válido (mínimo 2 letras).
        </div>
      </div>
      <div class="radar-apartados-modal-footer" style="justify-content: flex-end; gap: 8px;">
        <button type="button" class="radar-apartados-btn-secondary" id="radar-opname-cancel">Cancelar</button>
        <button type="button" class="radar-apartados-btn-primary" id="radar-opname-save">
          ${iconZap} <span>${isEditing ? 'Guardar Nombre' : 'Guardar e Iniciar'}</span>
        </button>
      </div>
    </div>
  `;

  const close = () => modal.remove();
  modal.querySelector('#radar-opname-close')?.addEventListener('click', close);
  modal.querySelector('#radar-opname-cancel')?.addEventListener('click', close);

  const inputEl = modal.querySelector('#radar-opname-input');
  const errEl = modal.querySelector('#radar-opname-error');

  const submit = () => {
    const val = (inputEl?.value || '').trim();
    if (val.length < 2) {
      if (errEl) errEl.style.display = 'block';
      inputEl?.focus();
      return;
    }
    setRadarOperatorName(val);
    close();
    if (typeof onConfirmCallback === 'function') {
      onConfirmCallback(val);
    }
  };

  modal.querySelector('#radar-opname-save')?.addEventListener('click', submit);
  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  });

  document.body.appendChild(modal);
  setTimeout(() => inputEl?.focus(), 40);
}

function renderGlobalLiveTurnIndicator(coord) {
  let pill = document.getElementById('radar-live-turn-pill');
  const activeLock = coord?.activeLock || {};
  const srvNow = coord?.serverNowMs || getEstimatedServerNowMs();
  const isAlive = isLockAliveServerSide(activeLock, srvNow);
  const mine = isSameMyActiveLock(activeLock);

  // Si está activo en esta pestaña propia, el HUD principal ya muestra el modo y reloj en vivo
  if (!isAlive || (flashApartadorState.active && mine)) {
    if (pill) pill.remove();
    return;
  }

  const holder = activeLock.userName || 'Compañero';
  const modeMeta = typeof getRadarApartadorModeMeta === 'function'
    ? getRadarApartadorModeMeta(activeLock.mode || 'flash')
    : { badgeText: activeLock.modeLabel || '⚡ Flash', isHuman: false };
  const dailyLimitMin = Number(activeLock.dailyLimitMinutes) || 0;
  let quotaSuffix = '';
  if (dailyLimitMin > 0 && Number(activeLock.startedAt) > 0) {
    const usedMs = computeActiveLockDailyUsedMs(activeLock, srvNow);
    const remMin = Math.max(0, Math.ceil((dailyLimitMin * 60000 - usedMs) / 60000));
    quotaSuffix = ` · ${remMin}m hoy`;
  }

  if (!pill) {
    pill = document.createElement('button');
    pill.type = 'button';
    pill.id = 'radar-live-turn-pill';
    pill.className = 'radar-live-turn-pill';
    pill.addEventListener('click', () => {
      const latest = radarGlobalTurnState || coord;
      if (isRadarAdminEdition()) {
        showRadarTurnBusyModal(latest.activeLock || activeLock, latest.turnReq || null, latest.serverNowMs || Date.now());
      } else {
        showRadarTurnBusyModal(latest.activeLock || activeLock, latest.turnReq || null, latest.serverNowMs || Date.now());
      }
    });
    document.body.appendChild(pill);
  }

  pill.classList.toggle('is-human', !!modeMeta.isHuman);
  pill.classList.toggle('is-flash', !modeMeta.isHuman);
  pill.title = `${holder} tiene el Auto-Apartador activo en ${modeMeta.badgeText}. Clic para solicitar turno.`;
  pill.innerHTML = `
    <span class="radar-live-dot"></span>
    <span class="radar-live-user">${escapeHtml(holder)}</span>
    <span class="radar-live-sep">·</span>
    <span class="radar-live-mode-tag">${escapeHtml(modeMeta.badgeText)}</span>
    ${quotaSuffix ? `<span class="radar-live-quota">${escapeHtml(quotaSuffix)}</span>` : ''}
  `;
}

function showDailyLimitReachedModal({ opName = '', limitMinutes = 0, usedMs = 0 } = {}) {
  document.getElementById('radar-daily-limit-modal')?.remove();
  const modal = document.createElement('div');
  modal.id = 'radar-daily-limit-modal';
  modal.className = 'radar-apartados-modal-overlay';

  const iconClock = window.RadarIcons?.render('clock', 16) || '';
  const iconClose = window.RadarIcons?.render('x', 14) || '&times;';
  const usedMin = Math.max(0, Math.round((Number(usedMs) || (limitMinutes * 60000)) / 60000));

  modal.innerHTML = `
    <div class="radar-apartados-modal-window" style="max-width: 440px;">
      <div class="radar-apartados-modal-header">
        <div class="radar-apartados-modal-title">
          ${iconClock}
          <span>Límite Diario Alcanzado</span>
        </div>
        <button type="button" class="radar-apartados-close-btn" id="radar-dlimit-close">${iconClose}</button>
      </div>
      <div style="padding: 18px 20px;">
        <div style="background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.42); border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; color: #fde68a; font-size: 13px; line-height: 1.5;">
          ⏳ <strong>${escapeHtml(opName || 'Tu usuario')}</strong> completó su límite diario de <strong>${escapeHtml(String(limitMinutes))} min</strong> por hoy (acumulado: ${usedMin}m).
        </div>
        <p style="margin: 0; font-size: 12.5px; color: #cbd5e1; line-height: 1.5;">
          El contador se reinicia automáticamente a las <strong>00:00</strong>, o el Administrador puede ampliarte / reiniciar el tiempo de hoy desde su Panel Admin.
        </p>
      </div>
      <div class="radar-apartados-modal-footer" style="justify-content: flex-end; gap: 8px;">
        ${isRadarAdminEdition() ? `<button type="button" class="radar-apartados-btn-secondary" id="radar-dlimit-admin">Abrir Panel Admin</button>` : ''}
        <button type="button" class="radar-apartados-btn-primary" id="radar-dlimit-ok">Entendido</button>
      </div>
    </div>
  `;

  const close = () => modal.remove();
  modal.querySelector('#radar-dlimit-close')?.addEventListener('click', close);
  modal.querySelector('#radar-dlimit-ok')?.addEventListener('click', close);
  modal.querySelector('#radar-dlimit-admin')?.addEventListener('click', () => {
    close();
    showRadarAdminControlModal();
  });
  document.body.appendChild(modal);
}

function showAdminBroadcastPopupModal(broadcast) {
  if (!broadcast || !broadcast.id || !broadcast.message) return;
  try {
    if (localStorage.getItem('__radar_seen_broadcast_id') === broadcast.id) return;
  } catch (e) {}

  const existing = document.getElementById('radar-admin-broadcast-modal');
  if (existing && existing.getAttribute('data-bcast-id') === broadcast.id) return;
  if (existing) existing.remove();

  const level = String(broadcast.level || 'info').toLowerCase();
  const palette = level === 'urgent'
    ? { bg: 'rgba(239, 68, 68, 0.16)', border: 'rgba(239, 68, 68, 0.55)', color: '#fecaca', badge: 'URGENTE', badgeBg: '#dc2626' }
    : (level === 'warning'
      ? { bg: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.5)', color: '#fde68a', badge: 'AVISO IMPORTANTE', badgeBg: '#d97706' }
      : { bg: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.45)', color: '#bae6fd', badge: 'MENSAJE DE ADMIN', badgeBg: '#0284c7' });

  const modal = document.createElement('div');
  modal.id = 'radar-admin-broadcast-modal';
  modal.setAttribute('data-bcast-id', broadcast.id);
  modal.className = 'radar-apartados-modal-overlay';

  const iconBell = window.RadarIcons?.render('bell', 16) || '';
  const iconCheck = window.RadarIcons?.render('check', 13) || '';
  const timeStr = broadcast.createdAt
    ? new Date(Number(broadcast.createdAt)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  modal.innerHTML = `
    <div class="radar-apartados-modal-window" style="max-width: 450px; border-color: ${palette.border};">
      <div class="radar-apartados-modal-header">
        <div class="radar-apartados-modal-title">
          ${iconBell}
          <span>Comunicado del Administrador</span>
          <span class="radar-apartados-badge" style="background:${palette.badgeBg}; color:#fff; border-color:transparent;">${palette.badge}</span>
        </div>
      </div>
      <div style="padding: 18px 20px;">
        <div style="background:${palette.bg}; border:1px solid ${palette.border}; border-radius:10px; padding:14px 15px; color:#f8fafc; font-size:13.5px; line-height:1.55; white-space:pre-wrap;">${escapeHtml(broadcast.message)}</div>
        <div style="margin-top: 9px; font-size: 11px; color: #94a3b8; display:flex; justify-content:space-between;">
          <span>Por: <strong>${escapeHtml(broadcast.senderName || 'Administrador')}</strong></span>
          <span>${escapeHtml(timeStr)}</span>
        </div>
      </div>
      <div class="radar-apartados-modal-footer" style="justify-content: flex-end;">
        <button type="button" class="radar-apartados-btn-primary" id="radar-bcast-ack-btn">
          ${iconCheck} <span>Entendido</span>
        </button>
      </div>
    </div>
  `;

  try { playSalesAlertSound(); } catch (e) {}
  if (level === 'urgent' || level === 'warning') {
    sendTurnDesktopNotification('admin_broadcast', `📢 Aviso de ${broadcast.senderName || 'Admin'}`, broadcast.message, broadcast.id);
  }

  modal.querySelector('#radar-bcast-ack-btn')?.addEventListener('click', async () => {
    try { localStorage.setItem('__radar_seen_broadcast_id', broadcast.id); } catch (e) {}
    modal.remove();
    const myName = getRadarOperatorName();
    if (myName) {
      const myKey = normalizeRadarUserKey(myName);
      await firebaseReq(`radar_hub/broadcastAcks/${myKey}`, 'PATCH', {
        userKey: myKey,
        userName: myName,
        ackAt: { '.sv': 'timestamp' }
      });
    }
  });

  document.body.appendChild(modal);
}

async function switchActiveApartadorMode(requestedMode, { silent = false } = {}) {
  const cfg = radarGlobalTurnState?.config || null;
  const usrRule = radarGlobalTurnState?.userRule || null;
  const forced = getEffectiveForcedMode(cfg, usrRule);
  const reqNorm = typeof normalizeRadarApartadorMode === 'function' ? normalizeRadarApartadorMode(requestedMode) : requestedMode;
  const resolved = resolvePermittedMode(reqNorm, cfg, usrRule);

  if (resolved !== reqNorm && !silent) {
    const forcedMeta = getRadarApartadorModeMeta(resolved);
    showTransientRadarToast(`🔒 Admin restringió a Modo Humano (${forcedMeta.badgeText})`, 3200);
  }

  setPreferredApartadorModeLocal(resolved, resolved === reqNorm);
  if (typeof updateWidgetUI === 'function') updateWidgetUI();

  const meta = typeof getRadarApartadorModeMeta === 'function'
    ? getRadarApartadorModeMeta(resolved)
    : { id: resolved, badgeText: resolved };

  if (flashApartadorState.active) {
    renderFlashApartadorHUD();
    const myClientId = getRadarClientId();
    const myTabId = getRadarTabId();
    const sessId = currentCloudSessionId;
    const opName = getRadarOperatorName();
    const uKey = opName ? normalizeRadarUserKey(opName) : '';

    try {
      const lockGet = await firebaseReqEx('radar_hub/activeLock', 'GET', null, { useEtag: true, timeoutMs: 5000 });
      const cur = lockGet.ok ? lockGet.data : null;
      if (cur && cur.active && cur.clientId === myClientId && (!sessId || cur.sessionId === sessId) && (!cur.tabId || cur.tabId === myTabId)) {
        await firebaseReqEx('radar_hub/activeLock', 'PUT', {
          ...cur,
          mode: resolved,
          modeLabel: meta.badgeText,
          lastHeartbeat: { '.sv': 'timestamp' }
        }, { ifMatch: lockGet.etag, timeoutMs: 5000 });
      }
      if (uKey) {
        await Promise.all([
          firebaseReq(`radar_hub/users/${uKey}`, 'PATCH', { activeMode: resolved, lastSeen: { '.sv': 'timestamp' } }),
          sessId ? firebaseReq(`radar_hub/users/${uKey}/sessions/${sessId}`, 'PATCH', { mode: resolved, modeLabel: meta.badgeText }) : Promise.resolve()
        ]);
      }
    } catch (e) {}
    if (!silent && forced === 'any') {
      showTransientRadarToast(`Modo cambiado a ${meta.badgeText}`, 2200);
    }
  } else if (!silent && forced === 'any') {
    showTransientRadarToast(`Modo seleccionado: ${meta.badgeText}`, 1800);
  }
  return resolved;
}

function showRadarTurnBusyModal(activeLock, existingRequest = null, serverNowMs = Date.now()) {
  document.getElementById('radar-turn-busy-modal')?.remove();

  const nowRef = serverNowMs || Date.now();
  const holderName = activeLock?.userName || 'Un compañero';
  const elapsedMs = activeLock?.startedAt ? Math.max(0, nowRef - Number(activeLock.startedAt)) : 0;
  const elapsedFormatted = formatFlashElapsedTime(elapsedMs);
  const leadsInSess = Number(activeLock?.leadsInSession) || 0;
  const myName = getRadarOperatorName() || 'Operador';
  const myClientId = getRadarClientId();
  const myTabId = getRadarTabId();
  const myKey = myName ? normalizeRadarUserKey(myName) : '';
  const isAdmin = isRadarAdminEdition();

  const modal = document.createElement('div');
  modal.id = 'radar-turn-busy-modal';
  modal.className = 'radar-apartados-modal-overlay';

  const iconLock = window.RadarIcons?.render('lock', 16) || '';
  const iconClose = window.RadarIcons?.render('x', 14) || '&times;';
  const iconBell = window.RadarIcons?.render('bell', 13) || '';
  const iconZap = window.RadarIcons?.render('zap', 13) || '';
  const iconCrown = window.RadarIcons?.render('crown', 13) || '';
  const iconStop = window.RadarIcons?.render('stopCircle', 13) || '';
  const iconClock = window.RadarIcons?.render('clock', 13) || '';
  const iconShield = window.RadarIcons?.render('shieldCheck', 12) || '';

  const isMyRequestPending = existingRequest && existingRequest.status === 'pending' &&
    existingRequest.requesterClientId === myClientId &&
    (!existingRequest.requesterTabId || existingRequest.requesterTabId === myTabId);
  const isOtherRequestPending = existingRequest && existingRequest.status === 'pending' &&
    !isMyRequestPending &&
    (nowRef - (Number(existingRequest.requestedAt) || 0) < 30000);
  const isMyRequestRejected = existingRequest && existingRequest.status === 'rejected' &&
    ((existingRequest.requesterClientId === myClientId) || (myKey && existingRequest.requesterKey === myKey)) &&
    (nowRef - (Number(existingRequest.handledAt) || 0) < 60000);

  let initialStatusDesc = `Para evitar que los bots choquen o se reasignen leads entre sí, solo 1 persona puede tenerlo encendido a la vez. Puedes solicitarle el turno a <strong>${escapeHtml(holderName)}</strong>:`;
  if (isMyRequestPending) {
    initialStatusDesc = `Ya enviaste una solicitud a <strong>${escapeHtml(holderName)}</strong>. Si no responde en 15 segundos, el Administrador recibirá la alerta para cederte el turno.`;
  } else if (isOtherRequestPending) {
    initialStatusDesc = `⏳ <strong>${escapeHtml(existingRequest.requesterName || 'Otro compañero')}</strong> ya tiene una solicitud activa esperando respuesta de <strong>${escapeHtml(holderName)}</strong>.`;
  } else if (isMyRequestRejected) {
    initialStatusDesc = `<span style="color: #fca5a5;">❌ <strong>${escapeHtml(existingRequest.handledBy || holderName)}</strong> seguirá ocupando el bot por ahora (solicitud rechazada).</span>`;
  }

  modal.innerHTML = `
    <div class="radar-apartados-modal-window" style="max-width: 470px;">
      <div class="radar-apartados-modal-header">
        <div class="radar-apartados-modal-title">
          ${iconLock}
          <span>Auto-Apartador en Uso</span>
          <span class="radar-apartados-badge" style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border-color: rgba(245, 158, 11, 0.35);">OCUPADO</span>
        </div>
        <button type="button" class="radar-apartados-close-btn" id="radar-busy-close">${iconClose}</button>
      </div>
      <div style="padding: 18px 20px;">
        <div style="background: rgba(30, 41, 59, 0.75); border: 1px solid rgba(245, 158, 11, 0.3); border-radius: 11px; padding: 14px 16px; margin-bottom: 12px;">
          <div style="font-size: 15px; font-weight: 700; color: #f8fafc; margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
            <span style="display:flex;align-items:center;gap:8px;">
              <span style="width: 9px; height: 9px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; display: inline-block; flex-shrink: 0;"></span>
              <span>${escapeHtml(holderName)} está corriendo el bot</span>
            </span>
            <span style="font-size:11px;padding:2px 8px;border-radius:99px;background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.35);color:#7dd3fc;">
              ${escapeHtml(activeLock?.modeLabel || (typeof getRadarApartadorModeMeta === 'function' ? getRadarApartadorModeMeta(activeLock?.mode || 'flash').badgeText : '⚡ Flash'))}
            </span>
          </div>
          <div style="font-size: 12.5px; color: #94a3b8; display: flex; gap: 16px; flex-wrap: wrap;">
            <span style="display: inline-flex; align-items: center; gap: 5px;">${iconClock} Tiempo activo: <strong style="color: #e2e8f0;">${elapsedFormatted}</strong></span>
            <span style="display: inline-flex; align-items: center; gap: 5px; color: #38bdf8;">${iconZap} <span style="color: #94a3b8;">Leads en su sesión:</span> <strong style="color: #38bdf8;">${leadsInSess} leads</strong></span>
          </div>
        </div>

        <!-- Verificador de Permisos del Navegador en Vivo -->
        <div id="radar-busy-perm-bar" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;border-radius:9px;background:rgba(15,23,42,0.7);border:1px solid rgba(148,163,184,0.22);margin-bottom:12px;font-size:11.5px;color:#94a3b8;">
          <span style="display:inline-flex;align-items:center;gap:6px;" id="radar-busy-perm-text">${iconShield} Verificando permisos del navegador...</span>
          <button type="button" id="radar-busy-perm-btn" class="radar-apartados-action-btn" style="font-size:10.5px;padding:3px 8px;">Permisos</button>
        </div>

        <p style="margin: 0 0 14px; font-size: 13px; color: #cbd5e1; line-height: 1.5;" id="radar-busy-status-desc">
          ${initialStatusDesc}
        </p>
        <div style="display: flex; flex-direction: column; gap: 9px;">
          <button type="button" class="radar-apartados-btn-primary" id="radar-busy-request-btn" style="width: 100%; justify-content: center; padding: 10px 14px;" ${isMyRequestPending ? 'disabled' : ''}>
            ${iconBell} <span>${isMyRequestPending ? `Esperando respuesta de ${escapeHtml(holderName)}...` : (isMyRequestRejected ? `Volver a solicitar a ${escapeHtml(holderName)}` : `Solicitar uso del bot a ${escapeHtml(holderName)}`)}</span>
          </button>
          ${isAdmin ? `
            <div style="margin-top: 6px; padding-top: 10px; border-top: 1px dashed rgba(148, 163, 184, 0.25); display: flex; flex-direction: column; gap: 8px;">
              <span style="font-size: 11px; font-weight: 700; color: #fbbf24; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">${iconCrown} Controles de Administrador</span>
              <div style="display: flex; gap: 8px;">
                <button type="button" class="radar-apartados-btn-primary" id="radar-busy-admin-takeover-btn" style="flex: 1; justify-content: center; background: linear-gradient(135deg, #f59e0b, #d97706); border-color: #f59e0b;">
                  ${iconZap} <span>Quitar Turno y Usar Yo</span>
                </button>
                <button type="button" class="radar-apartados-btn-secondary" id="radar-busy-admin-stop-btn" style="flex: 1; justify-content: center; color: #fca5a5; border-color: rgba(239, 68, 68, 0.4);">
                  ${iconStop} <span>Apagar a ${escapeHtml(holderName)}</span>
                </button>
              </div>
              <button type="button" class="radar-apartados-btn-secondary" id="radar-busy-open-admin-panel" style="width: 100%; justify-content: center;">
                ${iconCrown} <span>Abrir Panel de Administrador y Sesiones</span>
              </button>
            </div>
          ` : ''}
        </div>
      </div>
      <div class="radar-apartados-modal-footer">
        <button type="button" class="radar-apartados-btn-secondary" id="radar-busy-close-bottom">Cerrar</button>
      </div>
    </div>
  `;

  const close = () => modal.remove();
  modal.querySelector('#radar-busy-close')?.addEventListener('click', close);
  modal.querySelector('#radar-busy-close-bottom')?.addEventListener('click', close);

  const permBar = modal.querySelector('#radar-busy-perm-bar');
  const permText = modal.querySelector('#radar-busy-perm-text');
  const permBtn = modal.querySelector('#radar-busy-perm-btn');
  let latestPermReport = null;

  const refreshBusyPermUI = async (interactive = false) => {
    const rep = await verifyTurnBrowserPermissions({ interactive });
    latestPermReport = rep;
    if (!document.body.contains(modal) || !permBar || !permText) return rep;
    if (!rep.turnNetworkReady) {
      permBar.style.borderColor = 'rgba(239, 68, 68, 0.5)';
      permBar.style.background = 'rgba(239, 68, 68, 0.12)';
      permText.innerHTML = `${iconShield} <span style="color:#fca5a5;">Permiso/red bloqueada para enviar solicitudes</span>`;
      if (permBtn) permBtn.textContent = 'Revisar / Arreglar';
    } else if (!rep.notificationsReady) {
      permBar.style.borderColor = 'rgba(245, 158, 11, 0.45)';
      permBar.style.background = 'rgba(245, 158, 11, 0.1)';
      permText.innerHTML = `${iconBell} <span style="color:#fde68a;">Red OK · Notificaciones del navegador pendientes</span>`;
      if (permBtn) permBtn.textContent = 'Activar Alertas';
    } else {
      permBar.style.borderColor = 'rgba(16, 185, 129, 0.4)';
      permBar.style.background = 'rgba(16, 185, 129, 0.1)';
      permText.innerHTML = `${iconShield} <span style="color:#6ee7b7;">Permisos OK para pedir y recibir turnos</span>`;
      if (permBtn) permBtn.textContent = 'Diagnóstico';
    }
    return rep;
  };

  permBtn?.addEventListener('click', async () => {
    const rep = await refreshBusyPermUI(true);
    if (!rep.ok) {
      showTurnPermissionsDiagnosticModal(rep);
    } else {
      showTurnPermissionsDiagnosticModal(rep);
    }
  });
  refreshBusyPermUI(false);

  const reqBtn = modal.querySelector('#radar-busy-request-btn');
  const descEl = modal.querySelector('#radar-busy-status-desc');

  reqBtn?.addEventListener('click', async () => {
    reqBtn.disabled = true;
    reqBtn.innerHTML = `${iconClock} <span>Verificando permisos y enviando solicitud...</span>`;

    // 1. Verificar permisos reales del navegador antes de intentar enviar la solicitud
    const permReport = await refreshBusyPermUI(true);
    if (!permReport.turnNetworkReady) {
      reqBtn.disabled = false;
      reqBtn.innerHTML = `${iconBell} <span>Reintentar solicitar a ${escapeHtml(holderName)}</span>`;
      if (descEl) {
        descEl.innerHTML = `<span style="color:#fca5a5;">❌ <strong>No se pudo enviar la solicitud:</strong> ${escapeHtml(permReport.issues[0] || 'Faltan permisos del navegador para conectar con turnos.')}</span>`;
      }
      showTurnPermissionsDiagnosticModal(permReport);
      return;
    }

    // 2. Evitar pisar una solicitud activa de otro compañero de hace < 25s
    const curReqRes = await firebaseReqEx('radar_hub/turnRequest', 'GET', null, { useEtag: true, timeoutMs: 5500 });
    const existingReqNow = curReqRes.ok ? curReqRes.data : null;
    const srvNow = curReqRes.serverNowMs || Date.now();
    if (
      existingReqNow &&
      existingReqNow.status === 'pending' &&
      existingReqNow.requesterClientId !== myClientId &&
      (srvNow - (Number(existingReqNow.requestedAt) || 0) < 25000)
    ) {
      reqBtn.disabled = false;
      reqBtn.innerHTML = `${iconBell} <span>Solicitar uso del bot a ${escapeHtml(holderName)}</span>`;
      if (descEl) {
        descEl.innerHTML = `⏳ <strong>${escapeHtml(existingReqNow.requesterName || 'Otro compañero')}</strong> acaba de enviar una solicitud hace unos segundos. Espera un momento antes de volver a pedirlo.`;
      }
      return;
    }

    const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    pendingMyTurnRequestId = reqId;
    const payload = {
      id: reqId,
      requesterKey: normalizeRadarUserKey(myName),
      requesterName: myName,
      requesterClientId: myClientId,
      requesterTabId: myTabId,
      currentHolderName: holderName,
      currentHolderClientId: activeLock?.clientId || '',
      currentHolderSessionId: activeLock?.sessionId || '',
      requestedAt: { '.sv': 'timestamp' },
      status: 'pending',
      escalatedToAdmin: false,
      handledBy: null
    };

    const putRes = await firebaseReqEx('radar_hub/turnRequest', 'PUT', payload, { timeoutMs: 6500 });
    if (!putRes.ok) {
      pendingMyTurnRequestId = null;
      reqBtn.disabled = false;
      reqBtn.innerHTML = `${iconBell} <span>Reintentar solicitud a ${escapeHtml(holderName)}</span>`;
      if (descEl) {
        descEl.innerHTML = `<span style="color:#fca5a5;">❌ <strong>Error enviando solicitud (${escapeHtml(putRes.error || 'red')}):</strong> Verifica permisos del navegador e intenta de nuevo.</span>`;
      }
      return;
    }

    if (descEl) {
      descEl.innerHTML = `✅ Solicitud enviada a <strong>${escapeHtml(holderName)}</strong>. Si no responde en <strong>15 segundos</strong>, se notificará automáticamente al Administrador para que te ceda el turno.`;
    }
    reqBtn.innerHTML = `${iconClock} <span>Esperando respuesta de ${escapeHtml(holderName)} (15s)...</span>`;

    setTimeout(async () => {
      const checkRes = await firebaseReqEx('radar_hub/turnRequest', 'GET', null, { timeoutMs: 5500 });
      const checkReq = checkRes.ok ? checkRes.data : null;
      if (checkReq && checkReq.id === reqId && checkReq.status === 'pending' && !checkReq.escalatedToAdmin) {
        await firebaseReq('radar_hub/turnRequest', 'PATCH', {
          escalatedToAdmin: true,
          escalatedAt: { '.sv': 'timestamp' },
          escalationReason: 'no_response_15s'
        });
        if (descEl && document.body.contains(descEl)) {
          descEl.innerHTML = `<strong>${escapeHtml(holderName)}</strong> no respondió a tiempo. <strong>Ya se notificó al Administrador</strong> en su extensión para que te autorice el turno.`;
        }
        if (reqBtn && document.body.contains(reqBtn)) {
          reqBtn.innerHTML = `${iconCrown} <span>Notificado al Administrador · Esperando autorización...</span>`;
        }
      }
    }, RADAR_ESCALATE_TO_ADMIN_MS);
  });

  modal.querySelector('#radar-busy-admin-takeover-btn')?.addEventListener('click', async () => {
    close();
    await executeAdminGrantOrStop({
      action: 'GRANT_TURN',
      targetClientId: activeLock?.clientId || '',
      targetSessionId: activeLock?.sessionId || '',
      targetUserName: holderName,
      grantToClientId: myClientId,
      grantToTabId: myTabId,
      grantToUserName: myName
    });
    startFlashApartador(true);
  });

  modal.querySelector('#radar-busy-admin-stop-btn')?.addEventListener('click', async () => {
    await executeAdminGrantOrStop({
      action: 'FORCE_STOP',
      targetClientId: activeLock?.clientId || '',
      targetSessionId: activeLock?.sessionId || '',
      targetUserName: holderName
    });
    close();
    showTransientRadarToast(`Bot de ${holderName} apagado remotamente`, 3000);
  });

  modal.querySelector('#radar-busy-open-admin-panel')?.addEventListener('click', () => {
    close();
    showRadarAdminControlModal();
  });

  document.body.appendChild(modal);
}

// Banner en el HUD cuando alguien le pide el turno al operador activo
function renderIncomingTurnRequestOnOwnerHud(turnReq) {
  const slot = document.getElementById('radar-hud-turn-request-slot');
  let floatingBanner = document.getElementById('radar-owner-turn-req-banner');

  if (!turnReq || turnReq.status !== 'pending' || !flashApartadorState.active) {
    if (slot) slot.innerHTML = '';
    if (floatingBanner) floatingBanner.remove();
    return;
  }

  const requesterName = turnReq.requesterName || 'Un compañero';

  if (lastNotifiedTurnRequestId !== turnReq.id) {
    lastNotifiedTurnRequestId = turnReq.id;
    try { playSalesAlertSound(); } catch (e) { }
    sendTurnDesktopNotification(
      'incoming_request',
      `🔔 ${requesterName} solicita usar el bot`,
      'Haz clic para abrir Respond.io y decidir si ceder o continuar.',
      turnReq.id
    );
  }

  const iconBell = window.RadarIcons?.render('bell', 13) || '';
  const iconCheck = window.RadarIcons?.render('check', 12) || '';
  const iconX = window.RadarIcons?.render('x', 12) || '';

  const html = `
    <div class="radar-turn-req-alert" id="radar-owner-turn-req-banner">
      <div class="radar-turn-req-title" style="display: flex; align-items: center; gap: 6px;">
        <span style="color: #fbbf24; display: inline-flex;">${iconBell}</span>
        <span><strong>${escapeHtml(requesterName)}</strong> solicita usar el Auto-Apartador</span>
      </div>
      <div class="radar-turn-req-actions">
        <button type="button" class="radar-turn-btn-approve" id="radar-turn-approve-btn" style="display: inline-flex; align-items: center; justify-content: center; gap: 5px;">${iconCheck} <span>Ceder Turno</span></button>
        <button type="button" class="radar-turn-btn-reject" id="radar-turn-reject-btn" style="display: inline-flex; align-items: center; justify-content: center; gap: 5px;">${iconX} <span>Seguir ocupando (No ceder)</span></button>
      </div>
    </div>
  `;

  if (slot) {
    slot.innerHTML = html;
    slot.querySelector('#radar-turn-approve-btn')?.addEventListener('click', async () => {
      await approveTurnRequestAsOwner(turnReq);
    });
    slot.querySelector('#radar-turn-reject-btn')?.addEventListener('click', async () => {
      await rejectTurnRequestAsOwner(turnReq);
    });
  }
}

async function approveTurnRequestAsOwner(turnReq) {
  if (!turnReq) return;
  const myName = getRadarOperatorName() || 'Operador';
  await stopFlashApartador({ skipSummaryModal: false });
  await firebaseReq('radar_hub/turnRequest', 'PATCH', {
    status: 'approved',
    approvedForClientId: turnReq.requesterClientId,
    approvedForTabId: turnReq.requesterTabId || '',
    approvedForName: turnReq.requesterName,
    handledBy: myName,
    handledAt: { '.sv': 'timestamp' }
  });
  showTransientRadarToast(`Turno cedido a ${turnReq.requesterName}`, 3200);
}

async function rejectTurnRequestAsOwner(turnReq) {
  if (!turnReq) return;
  const myName = getRadarOperatorName() || 'Operador';
  await firebaseReq('radar_hub/turnRequest', 'PATCH', {
    status: 'rejected',
    handledBy: myName,
    handledAt: { '.sv': 'timestamp' },
    rejectionReason: `${myName} seguirá ocupando el bot por ahora`,
    escalatedToAdmin: true,
    escalationReason: `rejected_by_${myName}`
  });
  const slot = document.getElementById('radar-hud-turn-request-slot');
  if (slot) slot.innerHTML = '';
  showTransientRadarToast(`Solicitud rechazada. Continuarás ocupando el bot.`, 2800);
}

// Alerta Flotante Exclusiva para el Administrador cuando alguien pide turno o el activo no responde
function renderAdminEscalationBanner(turnReq, activeLock, serverNowMs = Date.now()) {
  let banner = document.getElementById('radar-admin-escalation-banner');
  if (!isRadarAdminEdition() || !turnReq || turnReq.status !== 'pending') {
    if (banner) banner.remove();
    return;
  }

  const nowRef = serverNowMs || Date.now();
  const ageMs = nowRef - (Number(turnReq.requestedAt) || nowRef);
  const shouldNotifyAdmin = turnReq.escalatedToAdmin || ageMs >= RADAR_ESCALATE_TO_ADMIN_MS;
  if (!shouldNotifyAdmin) {
    if (banner) banner.remove();
    return;
  }

  const reqName = turnReq.requesterName || 'Compañero';
  const holderName = activeLock?.active ? (activeLock.userName || turnReq.currentHolderName || 'Usuario') : 'Nadie';
  const reasonTxt = String(turnReq.escalationReason || '').startsWith('rejected')
    ? `${holderName} rechazó ceder el turno`
    : `${holderName} no ha respondido a la solicitud`;

  if (lastNotifiedAdminEscalationId !== turnReq.id) {
    lastNotifiedAdminEscalationId = turnReq.id;
    try { playSalesAlertSound(); } catch (e) { }
    sendTurnDesktopNotification(
      'escalation',
      `👑 Solicitud pendiente: ${reqName}`,
      `${reqName} pide turno (${reasonTxt}).`,
      turnReq.id
    );
  }

  const iconCrown = window.RadarIcons?.render('crown', 13) || '';
  const iconZap = window.RadarIcons?.render('zap', 12) || '';
  const iconStop = window.RadarIcons?.render('stopCircle', 12) || '';
  const iconChart = window.RadarIcons?.render('barChart', 12) || '';

  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'radar-admin-escalation-banner';
    banner.className = 'radar-admin-floating-alert';
    document.body.appendChild(banner);
  }

  banner.innerHTML = `
    <div class="radar-admin-alert-header">
      <span style="display: inline-flex; align-items: center; gap: 6px;">${iconCrown} <span>Control de Turnos (Admin)</span></span>
      <button type="button" class="radar-admin-alert-close" id="radar-admin-alert-dismiss">&times;</button>
    </div>
    <div class="radar-admin-alert-body">
      <strong>${escapeHtml(reqName)}</strong> solicita usar el Auto-Apartador (${escapeHtml(reasonTxt)}).
    </div>
    <div class="radar-admin-alert-actions">
      <button type="button" class="radar-admin-btn-grant" id="radar-admin-grant-req-btn" style="display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
        ${iconZap} <span>Ceder a ${escapeHtml(reqName)}</span>
      </button>
      <button type="button" class="radar-admin-btn-stop" id="radar-admin-stop-holder-btn" style="display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
        ${iconStop} <span>Apagar a ${escapeHtml(holderName)}</span>
      </button>
      <button type="button" class="radar-admin-btn-panel" id="radar-admin-open-panel-btn" style="display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
        ${iconChart} <span>Panel</span>
      </button>
    </div>
  `;

  banner.querySelector('#radar-admin-alert-dismiss')?.addEventListener('click', async () => {
    banner.remove();
    await firebaseReq('radar_hub/turnRequest', 'PATCH', { status: 'dismissed_by_admin' });
  });

  banner.querySelector('#radar-admin-grant-req-btn')?.addEventListener('click', async () => {
    banner.remove();
    await executeAdminGrantOrStop({
      action: 'GRANT_TURN',
      targetClientId: activeLock?.clientId || turnReq.currentHolderClientId || '',
      targetSessionId: activeLock?.sessionId || turnReq.currentHolderSessionId || '',
      targetUserName: holderName,
      grantToClientId: turnReq.requesterClientId,
      grantToTabId: turnReq.requesterTabId || '',
      grantToUserName: reqName,
      turnRequestId: turnReq.id
    });
    showTransientRadarToast(`Turno concedido a ${reqName} (se apagó a ${holderName})`, 3200);
  });

  banner.querySelector('#radar-admin-stop-holder-btn')?.addEventListener('click', async () => {
    banner.remove();
    await executeAdminGrantOrStop({
      action: 'FORCE_STOP',
      targetClientId: activeLock?.clientId || turnReq.currentHolderClientId || '',
      targetSessionId: activeLock?.sessionId || turnReq.currentHolderSessionId || '',
      targetUserName: holderName,
      turnRequestId: turnReq.id
    });
    showTransientRadarToast(`Bot de ${holderName} apagado por Admin`, 3200);
  });

  banner.querySelector('#radar-admin-open-panel-btn')?.addEventListener('click', () => {
    showRadarAdminControlModal();
  });
}

async function executeAdminGrantOrStop({ action, targetClientId, targetSessionId = '', targetUserName, grantToClientId = '', grantToTabId = '', grantToUserName = '', turnRequestId = null }) {
  const now = Date.now();
  const cmdId = `cmd_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const targetKey = targetUserName ? normalizeRadarUserKey(targetUserName) : '';

  if (flashApartadorState.active && targetClientId === getRadarClientId() && (!targetSessionId || targetSessionId === currentCloudSessionId)) {
    await stopFlashApartador({ skipSummaryModal: true });
  }

  await firebaseReq('radar_hub/adminCommand', 'PUT', {
    id: cmdId,
    type: action, // 'FORCE_STOP' | 'GRANT_TURN'
    targetClientId: targetClientId || '',
    targetSessionId: targetSessionId || '',
    targetUserName: targetUserName || '',
    targetUserKey: targetKey,
    grantToClientId: grantToClientId || '',
    grantToTabId: grantToTabId || '',
    grantToUserName: grantToUserName || '',
    issuedAt: { '.sv': 'timestamp' },
    clientIssuedAt: now
  });

  if (targetKey) {
    await firebaseReq(`radar_hub/users/${targetKey}`, 'PATCH', {
      isCurrentlyActive: false,
      lastSeen: { '.sv': 'timestamp' }
    });
  }

  if (action === 'FORCE_STOP') {
    await firebaseReq('radar_hub/activeLock', 'PUT', {
      active: false,
      userKey: '',
      userName: '',
      clientId: '',
      tabId: '',
      sessionId: '',
      startedAt: 0,
      lastHeartbeat: { '.sv': 'timestamp' },
      leadsInSession: 0,
      releasedBy: 'Admin',
      releasedReason: 'admin_force_stop'
    });
    if (turnRequestId) {
      await firebaseReq('radar_hub/turnRequest', 'PATCH', {
        status: 'closed_by_admin',
        handledBy: 'Admin',
        handledAt: { '.sv': 'timestamp' }
      });
    }
  } else if (action === 'GRANT_TURN' && grantToUserName) {
    const newKey = normalizeRadarUserKey(grantToUserName);
    await firebaseReq('radar_hub/activeLock', 'PUT', {
      active: true,
      userKey: newKey,
      userName: grantToUserName,
      clientId: grantToClientId || '',
      tabId: grantToTabId || '',
      sessionId: `sess_grant_${now}`,
      startedAt: { '.sv': 'timestamp' },
      lastHeartbeat: { '.sv': 'timestamp' },
      leadsInSession: 0
    });
    await firebaseReq('radar_hub/turnRequest', 'PUT', {
      id: turnRequestId || `req_${now}`,
      requesterKey: newKey,
      requesterName: grantToUserName,
      requesterClientId: grantToClientId || '',
      requesterTabId: grantToTabId || '',
      status: 'approved',
      approvedForClientId: grantToClientId || '',
      approvedForTabId: grantToTabId || '',
      approvedForName: grantToUserName,
      handledBy: 'Admin',
      handledAt: { '.sv': 'timestamp' }
    });
  }
}

// Panel Completo de Administrador: Control en Vivo + Historial de Sesiones y Leads por Usuario
async function showRadarAdminControlModal() {
  document.getElementById('radar-admin-control-modal')?.remove();

  const modal = document.createElement('div');
  modal.id = 'radar-admin-control-modal';
  modal.className = 'radar-apartados-modal-overlay';

  const iconCrown = window.RadarIcons?.render('crown', 16) || '';
  const iconClose = window.RadarIcons?.render('x', 14) || '&times;';
  const iconRefresh = window.RadarIcons?.render('refresh', 13) || '';
  const iconUser = window.RadarIcons?.render('user', 13) || '';
  const iconZap = window.RadarIcons?.render('zap', 13) || '';
  const iconStop = window.RadarIcons?.render('stopCircle', 13) || '';
  const iconClock = window.RadarIcons?.render('clock', 12) || '';
  const iconBell = window.RadarIcons?.render('bell', 13) || '';
  const iconCheck = window.RadarIcons?.render('check', 13) || '';
  const iconFolder = window.RadarIcons?.render('folder', 13) || '';
  const iconKey = window.RadarIcons?.render('key', 13) || '';
  const iconChart = window.RadarIcons?.render('barChart', 14) || '';
  const iconCalendar = window.RadarIcons?.render('calendar', 12) || '';

  modal.innerHTML = `
    <div class="radar-apartados-modal-window" style="max-width: 680px; width: 95%;">
      <div class="radar-apartados-modal-header">
        <div class="radar-apartados-modal-title">
          ${iconCrown}
          <span>Panel de Administrador · Control de Turnos y Sesiones</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <button type="button" class="radar-apartados-action-btn" id="radar-admin-refresh-btn" title="Refrescar datos de Firebase">
            ${iconRefresh} <span>Actualizar</span>
          </button>
          <button type="button" class="radar-apartados-close-btn" id="radar-admin-modal-close">${iconClose}</button>
        </div>
      </div>
      <div id="radar-admin-modal-content" style="padding: 16px 20px; max-height: 72vh; overflow-y: auto;">
        <div style="text-align: center; padding: 30px; color: #94a3b8; display: flex; align-items: center; justify-content: center; gap: 8px;">
          ${iconClock} <span>Cargando estado en tiempo real desde Firebase...</span>
        </div>
      </div>
      <div class="radar-apartados-modal-footer">
        <button type="button" class="radar-apartados-btn-secondary" id="radar-admin-change-my-name">
          ${iconUser} <span>Cambiar mi nombre (${escapeHtml(getRadarOperatorName() || 'Admin')})</span>
        </button>
        <button type="button" class="radar-apartados-btn-secondary" id="radar-admin-modal-close-bottom">Cerrar</button>
      </div>
    </div>
  `;

  const close = () => modal.remove();
  modal.querySelector('#radar-admin-modal-close')?.addEventListener('click', close);
  modal.querySelector('#radar-admin-modal-close-bottom')?.addEventListener('click', close);
  modal.querySelector('#radar-admin-change-my-name')?.addEventListener('click', () => {
    close();
    showRadarOperatorNameModal(() => showRadarAdminControlModal(), true);
  });

  const renderContent = async () => {
    const contentEl = modal.querySelector('#radar-admin-modal-content');
    if (!contentEl) return;
    const hubRes = await firebaseReqEx('radar_hub', 'GET', null, { bypassCache: true, timeoutMs: 8500 });
    const hub = (hubRes.ok && hubRes.data) ? hubRes.data : {};
    const activeLock = hub.activeLock || {};
    const turnReq = hub.turnRequest || null;
    const usersMap = hub.users || {};
    const rulesMap = hub.rules || {};
    const configObj = hub.config || {};
    const broadcastObj = hub.broadcast || null;
    const broadcastAcksObj = hub.broadcastAcks || broadcastObj?.acks || {};
    const now = hubRes.serverNowMs || Date.now();
    updateServerClockOffset(now);
    // Podar en segundo plano sesiones cerradas con más de 7 días para mantener ligera la RTDB
    if (now - _lastPrunedSessionsAtMs > 120000) {
      _lastPrunedSessionsAtMs = now;
      pruneOldFirebaseSessions(usersMap, now);
    }
    const { dayKey } = getRadarServerDayInfo(now);
    const isLockAlive = isLockAliveServerSide(activeLock, now);
    const myClientId = getRadarClientId();
    const myTabId = getRadarTabId();
    const myName = (typeof getRadarDisplayAdvisorName === 'function' ? getRadarDisplayAdvisorName() : getRadarOperatorName()) || 'Admin';

    // Combinar usuarios de /users y /rules por si alguno tiene regla previa
    const mergedUserKeys = Array.from(new Set([...Object.keys(usersMap), ...Object.keys(rulesMap)]));
    const usersList = mergedUserKeys.map(k => ({
      ...(rulesMap[k] || {}),
      ...(usersMap[k] || {}),
      userKey: k,
      userName: usersMap[k]?.userName || rulesMap[k]?.userName || k
    })).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));

    let activeBoxHtml = '';
    if (isLockAlive) {
      const elapsed = formatFlashElapsedTime(Math.max(0, now - (Number(activeLock.startedAt) || now)));
      const activeModeMeta = typeof getRadarApartadorModeMeta === 'function'
        ? getRadarApartadorModeMeta(activeLock.mode || 'flash')
        : { badgeText: activeLock.modeLabel || '⚡ Flash' };
      const actLimitMin = Number(activeLock.dailyLimitMinutes) || 0;
      const actUsedTodayMin = Math.round(computeActiveLockDailyUsedMs(activeLock, now) / 60000);
      activeBoxHtml = `
        <div style="background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 12px; padding: 14px 16px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #34d399; text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; gap: 7px;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; display: inline-block;"></span>
              <span>AUTO-APARTADOR EN USO AHORA MISMO</span>
            </div>
            <div style="font-size: 16px; font-weight: 700; color: #f8fafc; margin-top: 5px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="color: #38bdf8; display: inline-flex;">${iconUser}</span>
              <span>${escapeHtml(activeLock.userName)}</span>
              <span style="font-size: 11px; padding: 2px 9px; border-radius: 99px; background: rgba(56,189,248,0.16); border: 1px solid rgba(56,189,248,0.35); color: #7dd3fc;">${escapeHtml(activeModeMeta.badgeText)}</span>
            </div>
            <div style="font-size: 12px; color: #94a3b8; margin-top: 5px; display: flex; align-items: center; gap: 14px; flex-wrap: wrap;">
              <span style="display: inline-flex; align-items: center; gap: 4px;">${iconClock} Sesión: <strong style="color: #e2e8f0;">${elapsed}</strong></span>
              <span style="display: inline-flex; align-items: center; gap: 4px;">⏳ Hoy: <strong style="color: #fde68a;">${actUsedTodayMin}m${actLimitMin > 0 ? ` / ${actLimitMin}m` : ' (libre)'}</strong></span>
              <span style="display: inline-flex; align-items: center; gap: 4px; color: #38bdf8;">${iconZap} <span style="color: #94a3b8;">Leads:</span> <strong style="color: #38bdf8;">${Number(activeLock.leadsInSession) || 0}</strong></span>
            </div>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            ${activeLock.clientId !== myClientId ? `
              <button type="button" class="radar-apartados-btn-primary" id="radar-admin-take-for-me" style="background: linear-gradient(135deg, #f59e0b, #d97706); border-color: #f59e0b;">
                ${iconZap} <span>Quitar y Usar Yo</span>
              </button>
            ` : ''}
            <button type="button" class="radar-apartados-btn-secondary" id="radar-admin-force-stop-current" style="color: #fca5a5; border-color: rgba(239, 68, 68, 0.45);">
              ${iconStop} <span>Apagar Bot de ${escapeHtml(activeLock.userName)}</span>
            </button>
          </div>
        </div>
      `;
    } else {
      activeBoxHtml = `
        <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 12px; padding: 14px 16px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; gap: 7px;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #64748b; display: inline-block;"></span>
              <span>ESTADO DEL AUTO-APARTADOR</span>
            </div>
            <div style="font-size: 15px; font-weight: 700; color: #e2e8f0; margin-top: 4px;">Libre · Nadie lo tiene encendido ahora mismo</div>
          </div>
          <button type="button" class="radar-apartados-btn-primary" id="radar-admin-start-mine">
            ${iconZap} <span>Encender Mi Auto-Apartador</span>
          </button>
        </div>
      `;
    }

    const globalDefaultLimit = Math.max(0, Number(configObj.defaultDailyLimitMinutes) || 0);
    const globalForced = String(configObj.forcedMode || 'any');
    const globalCfgHtml = `
      <div style="background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(56, 189, 248, 0.28); border-radius: 11px; padding: 12px 14px; margin-bottom: 14px;">
        <div style="font-size: 11px; font-weight: 700; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 9px;">
          ⚙️ Reglas Globales (Aplican por defecto y a usuarios nuevos)
        </div>
        <div style="display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end;">
          <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;flex:1;min-width:155px;">
            <span>Límite diario por defecto (min, 0 = sin límite)</span>
            <input type="number" min="0" max="1440" id="radar-admin-default-limit" value="${globalDefaultLimit}" style="padding:6px 9px;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:12.5px;font-weight:600;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;flex:1.2;min-width:185px;">
            <span>Modo permitido global</span>
            <select id="radar-admin-global-forced" style="padding:6px 9px;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:12.5px;">
              <option value="any" ${globalForced === 'any' ? 'selected' : ''}>Libre (Flash o Ágil)</option>
              <option value="human_agile" ${globalForced === 'human_agile' || globalForced === 'human' || globalForced === 'human_natural' ? 'selected' : ''}>Solo Humano Ágil (1-2s)</option>
            </select>
          </label>
          <button type="button" class="radar-apartados-btn-primary" id="radar-admin-save-global-cfg" style="padding:7px 13px;">
            ${iconCheck} <span>Guardar Global</span>
          </button>
        </div>
      </div>
    `;

    const ackNames = Object.values(broadcastAcksObj).map(a => a?.userName || a?.userKey).filter(Boolean);
    const targetOptionsHtml = `<option value="all">Todo el equipo</option>` +
      usersList.map(u => `<option value="${escapeHtml(u.userKey)}">${escapeHtml(u.userName)}</option>`).join('');
    const bcastPanelHtml = `
      <div style="background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(168, 85, 247, 0.3); border-radius: 11px; padding: 12px 14px; margin-bottom: 14px;">
        <div style="font-size: 11px; font-weight: 700; color: #c084fc; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 9px;">
          ${iconBell} Enviar Pop-up / Aviso en Vivo al Equipo
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <select id="radar-admin-bcast-target" style="flex:1;min-width:140px;padding:6px 9px;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:12px;">
            ${targetOptionsHtml}
          </select>
          <select id="radar-admin-bcast-level" style="min-width:130px;padding:6px 9px;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:12px;">
            <option value="info">Informativo</option>
            <option value="warning" selected>Advertencia</option>
            <option value="urgent">Urgente</option>
          </select>
        </div>
        <div style="display:flex;gap:8px;align-items:flex-end;">
          <textarea id="radar-admin-bcast-msg" rows="2" placeholder="Ej: Chicos, activen Modo Humano Ágil unos minutos que el líder está revisando..." style="flex:1;resize:vertical;padding:7px 10px;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:12.5px;font-family:inherit;"></textarea>
          <button type="button" class="radar-apartados-btn-primary" id="radar-admin-bcast-send" style="padding:8px 13px;white-space:nowrap;">
            ${iconBell} <span>Enviar Pop-up</span>
          </button>
        </div>
        ${broadcastObj && broadcastObj.message ? `
          <div style="margin-top:8px;padding-top:7px;border-top:1px dashed rgba(148,163,184,0.2);font-size:11px;color:#94a3b8;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span>Último aviso (${escapeHtml(broadcastObj.targetUserKey === 'all' ? 'Todos' : broadcastObj.targetUserKey)}): "<em>${escapeHtml(String(broadcastObj.message).slice(0, 55))}${String(broadcastObj.message).length > 55 ? '...' : ''}</em>" · Leído por: <strong style="color:#cbd5e1;">${ackNames.length ? escapeHtml(ackNames.join(', ')) : 'Nadie aún'}</strong></span>
            <button type="button" class="radar-apartados-action-btn" id="radar-admin-bcast-clear" style="font-size:10.5px;padding:2px 7px;">Limpiar aviso</button>
          </div>
        ` : ''}
      </div>
    `;

    let pendingReqHtml = '';
    if (turnReq && turnReq.status === 'pending') {
      const waitSec = Math.max(0, Math.floor((now - (Number(turnReq.requestedAt) || now)) / 1000));
      pendingReqHtml = `
        <div style="background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.45); border-radius: 12px; padding: 12px 16px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #fbbf24; text-transform: uppercase; display: flex; align-items: center; gap: 6px;">
              ${iconBell} <span>SOLICITUD DE TURNO PENDIENTE (hace ${waitSec}s)</span>
            </div>
            <div style="font-size: 13.5px; color: #f8fafc; margin-top: 3px;">
              <strong>${escapeHtml(turnReq.requesterName)}</strong> solicita usar el bot (actual: <strong>${escapeHtml(turnReq.currentHolderName || 'Nadie')}</strong>)
            </div>
          </div>
          <div style="display: flex; gap: 8px;">
            <button type="button" class="radar-apartados-btn-primary" id="radar-admin-approve-req">
              ${iconCheck} <span>Ceder Turno a ${escapeHtml(turnReq.requesterName)}</span>
            </button>
            <button type="button" class="radar-apartados-btn-secondary" id="radar-admin-cancel-req">
              ${iconClose} <span>Descartar</span>
            </button>
          </div>
        </div>
      `;
    }

    const usersRowsHtml = usersList.length === 0
      ? `<div style="padding: 20px; text-align: center; color: #94a3b8;">Aún no hay usuarios registrados en la base de datos.</div>`
      : usersList.map(u => {
          const uKey = u.userKey || normalizeRadarUserKey(u.userName);
          const uRule = { ...u, ...(rulesMap[uKey] || {}) };
          const isThisUserActive = isLockAlive && (activeLock.userKey === uKey || activeLock.clientId === u.clientId);
          const sessionsObj = u.sessions || {};
          const sessionsArr = Object.values(sessionsObj).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
          const totalSessionsCount = Math.max(Number(u.totalSessions) || 0, sessionsArr.length);
          const totalLeadsSum = sessionsArr.reduce((acc, s) => acc + (Number(s.leadsCount) || (Array.isArray(s.leads) ? s.leads.length : 0)), 0);
          const totalLeadsCount = Math.max(Number(u.totalLeads) || 0, totalLeadsSum);
          const lastSeenStr = u.lastSeen ? new Date(u.lastSeen).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

          const quota = resolveEffectiveDailyRules(configObj, uRule, now);
          const liveUsedMs = isThisUserActive ? computeActiveLockDailyUsedMs(activeLock, now) : quota.usedBeforeTodayMs;
          const usedTodayMin = Math.round(liveUsedMs / 60000);
          const explicitLimitVal = (uRule.dailyLimitMinutes !== null && uRule.dailyLimitMinutes !== undefined && uRule.dailyLimitMinutes !== '') ? Number(uRule.dailyLimitMinutes) : '';
          const userForcedVal = String(uRule.forcedMode || 'default');
          const userActiveModeBadge = isThisUserActive
            ? (typeof getRadarApartadorModeMeta === 'function' ? getRadarApartadorModeMeta(activeLock.mode || 'flash').badgeText : '⚡ Flash')
            : '';

          const sessionsHtml = sessionsArr.length === 0
            ? `<div style="font-size: 12px; color: #64748b; padding: 6px 0;">Sin sesiones registradas aún.</div>`
            : sessionsArr.slice(0, 15).map((s, idx) => {
                const startStr = s.startedAt ? new Date(s.startedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
                const endMs = s.endedAt || s.lastUpdatedAt || s.startedAt || now;
                const durStr = s.startedAt ? formatFlashElapsedTime(Math.max(0, endMs - s.startedAt)) : '00:00';
                const lCount = Number(s.leadsCount) || (Array.isArray(s.leads) ? s.leads.length : 0);
                const sModeTag = s.modeLabel ? ` · ${s.modeLabel}` : '';
                const leadsChips = Array.isArray(s.leads) && s.leads.length > 0
                  ? `<div style="display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px;">` +
                    s.leads.map(ld => `<span style="font-size: 11px; background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(56, 189, 248, 0.25); color: #bae6fd; padding: 2px 7px; border-radius: 6px;">${escapeHtml(ld.name || ld.id)} (${escapeHtml(ld.time || '')})</span>`).join('') +
                    `</div>`
                  : '';
                return `
                  <div style="padding: 8px 10px; background: rgba(15, 23, 42, 0.55); border-radius: 8px; border: 1px solid rgba(148, 163, 184, 0.14); margin-bottom: 6px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #e2e8f0;">
                      <span style="display: inline-flex; align-items: center; gap: 6px;"><span style="color: #94a3b8; display: inline-flex;">${iconCalendar}</span> <strong>Sesión #${sessionsArr.length - idx}</strong> · ${escapeHtml(startStr)} (Duración: ${durStr}${escapeHtml(sModeTag)})</span>
                      <span style="color: #38bdf8; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;">${iconZap} <span>${lCount} leads tomados</span></span>
                    </div>
                    ${leadsChips}
                  </div>
                `;
              }).join('');

          return `
            <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid ${isThisUserActive ? 'rgba(16, 185, 129, 0.45)' : 'rgba(148, 163, 184, 0.18)'}; border-radius: 11px; padding: 12px 15px; margin-bottom: 10px;">
              <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                <div>
                  <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span style="font-size: 14.5px; font-weight: 700; color: #f8fafc;">${escapeHtml(u.userName || uKey)}</span>
                    ${isThisUserActive
                      ? `<span style="font-size: 10.5px; background: rgba(16, 185, 129, 0.2); color: #34d399; padding: 2px 8px; border-radius: 99px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px;"><span style="width: 6px; height: 6px; border-radius: 50%; background: #10b981; display: inline-block;"></span>USANDO · ${escapeHtml(userActiveModeBadge)}</span>`
                      : `<span style="font-size: 11px; color: #64748b;">Últ. actividad: ${escapeHtml(lastSeenStr)}</span>`}
                  </div>
                  <div style="display: flex; gap: 14px; margin-top: 6px; font-size: 12px; color: #cbd5e1; align-items: center; flex-wrap: wrap;">
                    <span style="display: inline-flex; align-items: center; gap: 5px;">⏳ Hoy: <strong style="color:${quota.limitMinutes > 0 && liveUsedMs >= quota.limitMinutes * 60000 ? '#fca5a5' : '#fde68a'};">${usedTodayMin}m</strong>${quota.limitMinutes > 0 ? ` / ${quota.limitMinutes}m` : ' · Libre'}</span>
                    <span style="display: inline-flex; align-items: center; gap: 5px;"><span style="color: #94a3b8; display: inline-flex;">${iconFolder}</span> Sesiones: <strong style="color: #f8fafc;">${totalSessionsCount}</strong></span>
                    <span style="display: inline-flex; align-items: center; gap: 5px;"><span style="color: #38bdf8; display: inline-flex;">${iconZap}</span> Leads: <strong style="color: #38bdf8;">${totalLeadsCount}</strong></span>
                  </div>
                </div>
                <div style="display: flex; gap: 7px;">
                  ${!isThisUserActive ? `
                    <button type="button" class="radar-apartados-action-btn btn-admin-grant-user" data-client="${escapeHtml(u.clientId || '')}" data-name="${escapeHtml(u.userName || uKey)}" title="Autorizar y encender el bot para este usuario">
                      <span style="color: #fbbf24; display: inline-flex;">${iconKey}</span> <span>Dar Turno</span>
                    </button>
                  ` : `
                    <button type="button" class="radar-apartados-action-btn btn-admin-stop-user" data-client="${escapeHtml(u.clientId || '')}" data-name="${escapeHtml(u.userName || uKey)}" style="color: #fca5a5; border-color: rgba(239,68,68,0.4);">
                      ${iconStop} <span>Apagar</span>
                    </button>
                  `}
                  <button type="button" class="radar-apartados-action-btn btn-toggle-sessions" data-target="sess-box-${escapeHtml(uKey)}">
                    <span style="color: #94a3b8; display: inline-flex;">${iconFolder}</span> <span>Sesiones (${sessionsArr.length})</span>
                  </button>
                </div>
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:9px;padding-top:9px;border-top:1px dashed rgba(148,163,184,0.16);font-size:11.5px;">
                <label style="display:inline-flex;align-items:center;gap:5px;color:#cbd5e1;">
                  <span>Límite diario (min):</span>
                  <input type="number" min="0" max="1440" placeholder="${globalDefaultLimit ? `${globalDefaultLimit} (def)` : 'Libre'}" value="${escapeHtml(String(explicitLimitVal))}" class="radar-user-limit-input" data-ukey="${escapeHtml(uKey)}" style="width:78px;padding:4px 7px;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:11.5px;" />
                </label>
                <label style="display:inline-flex;align-items:center;gap:5px;color:#cbd5e1;">
                  <span>Modo:</span>
                  <select class="radar-user-forced-select" data-ukey="${escapeHtml(uKey)}" style="padding:4px 7px;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:#0f172a;color:#f8fafc;font-size:11.5px;">
                    <option value="default" ${userForcedVal === 'default' || userForcedVal === 'any' ? 'selected' : ''}>Global / Libre</option>
                    <option value="human_agile" ${userForcedVal === 'human_agile' || userForcedVal === 'human' || userForcedVal === 'human_natural' ? 'selected' : ''}>Solo Humano Ágil</option>
                  </select>
                </label>
                <button type="button" class="radar-apartados-action-btn btn-admin-save-user-rule" data-ukey="${escapeHtml(uKey)}" data-uname="${escapeHtml(u.userName || uKey)}">
                  ${iconCheck} <span>Guardar Regla</span>
                </button>
                <button type="button" class="radar-apartados-action-btn btn-admin-reset-user-daily" data-ukey="${escapeHtml(uKey)}" data-uname="${escapeHtml(u.userName || uKey)}" title="Poner tiempo usado de hoy en 0 min">
                  ${iconRefresh} <span>Reiniciar Hoy</span>
                </button>
              </div>
              <div id="sess-box-${escapeHtml(uKey)}" style="display: none; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(148, 163, 184, 0.15);">
                ${sessionsHtml}
              </div>
            </div>
          `;
        }).join('');

    contentEl.innerHTML = `
      ${activeBoxHtml}
      ${pendingReqHtml}
      ${globalCfgHtml}
      ${bcastPanelHtml}
      <div style="font-size: 12px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 10px; display: flex; align-items: center; gap: 6px;">
        <span style="color: #38bdf8; display: inline-flex;">${iconChart}</span>
        <span>Usuarios, Cuota Diaria (${dayKey}) y Sesiones (${usersList.length} usuarios)</span>
      </div>
      <div>${usersRowsHtml}</div>
    `;

    contentEl.querySelector('#radar-admin-save-global-cfg')?.addEventListener('click', async () => {
      const defVal = Math.max(0, parseInt(contentEl.querySelector('#radar-admin-default-limit')?.value || '0', 10) || 0);
      const gForcedVal = contentEl.querySelector('#radar-admin-global-forced')?.value || 'any';
      await firebaseReq('radar_hub/config', 'PATCH', {
        defaultDailyLimitMinutes: defVal,
        forcedMode: gForcedVal,
        updatedAt: { '.sv': 'timestamp' }
      });
      showTransientRadarToast(`Reglas globales guardadas (Límite defecto: ${defVal ? defVal + 'm/día' : 'Libre'})`, 3000);
      await renderContent();
    });

    contentEl.querySelector('#radar-admin-bcast-send')?.addEventListener('click', async () => {
      const targetUserKey = contentEl.querySelector('#radar-admin-bcast-target')?.value || 'all';
      const level = contentEl.querySelector('#radar-admin-bcast-level')?.value || 'warning';
      const msgTxt = (contentEl.querySelector('#radar-admin-bcast-msg')?.value || '').trim();
      if (!msgTxt) {
        showTransientRadarToast('Escribe primero el mensaje para enviar el pop-up', 2500);
        return;
      }
      const bId = `bcast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await firebaseReq('radar_hub/broadcastAcks', 'PUT', null);
      await firebaseReq('radar_hub/broadcast', 'PUT', {
        id: bId,
        senderName: myName,
        targetUserKey,
        level,
        message: msgTxt,
        createdAt: { '.sv': 'timestamp' }
      });
      showTransientRadarToast(`Pop-up enviado a ${targetUserKey === 'all' ? 'todo el equipo' : targetUserKey}`, 3000);
      await renderContent();
    });

    contentEl.querySelector('#radar-admin-bcast-clear')?.addEventListener('click', async () => {
      await Promise.all([
        firebaseReq('radar_hub/broadcast', 'PUT', null),
        firebaseReq('radar_hub/broadcastAcks', 'PUT', null)
      ]);
      showTransientRadarToast('Aviso eliminado', 2200);
      await renderContent();
    });

    contentEl.querySelectorAll('.btn-admin-save-user-rule').forEach(btn => {
      btn.addEventListener('click', async () => {
        const uKey = btn.getAttribute('data-ukey');
        const uName = btn.getAttribute('data-uname') || uKey;
        const limitInput = contentEl.querySelector(`.radar-user-limit-input[data-ukey="${uKey}"]`);
        const forcedSel = contentEl.querySelector(`.radar-user-forced-select[data-ukey="${uKey}"]`);
        const rawLimit = (limitInput?.value || '').trim();
        const parsedLimit = rawLimit === '' ? null : Math.max(0, parseInt(rawLimit, 10) || 0);
        const selForced = forcedSel?.value || 'default';
        const storedForced = selForced === 'default' ? 'any' : selForced;

        await Promise.all([
          firebaseReq(`radar_hub/rules/${uKey}`, 'PATCH', {
            userKey: uKey,
            userName: uName,
            dailyLimitMinutes: parsedLimit,
            forcedMode: storedForced,
            updatedAt: { '.sv': 'timestamp' }
          }),
          firebaseReq(`radar_hub/users/${uKey}`, 'PATCH', {
            dailyLimitMinutes: parsedLimit,
            forcedMode: storedForced
          })
        ]);

        // Si el usuario está activo en este instante, reflejar nuevo límite en activeLock
        if (isLockAlive && activeLock.userKey === uKey) {
          const effLimit = parsedLimit === null ? globalDefaultLimit : parsedLimit;
          await firebaseReq('radar_hub/activeLock', 'PATCH', { dailyLimitMinutes: effLimit });
        }

        showTransientRadarToast(`Regla actualizada para ${uName}`, 2800);
        await renderContent();
      });
    });

    contentEl.querySelectorAll('.btn-admin-reset-user-daily').forEach(btn => {
      btn.addEventListener('click', async () => {
        const uKey = btn.getAttribute('data-ukey');
        const uName = btn.getAttribute('data-uname') || uKey;
        await Promise.all([
          firebaseReq(`radar_hub/rules/${uKey}`, 'PATCH', {
            userKey: uKey,
            userName: uName,
            dailyUsageDate: dayKey,
            dailyUsedMs: 0,
            updatedAt: { '.sv': 'timestamp' }
          }),
          firebaseReq(`radar_hub/users/${uKey}`, 'PATCH', {
            dailyUsageDate: dayKey,
            dailyUsedMs: 0
          })
        ]);
        if (isLockAlive && activeLock.userKey === uKey) {
          await firebaseReq('radar_hub/activeLock', 'PATCH', {
            dailyUsageDate: dayKey,
            dailyUsedBeforeSessionMs: 0,
            startedAt: { '.sv': 'timestamp' }
          });
        }
        showTransientRadarToast(`Tiempo diario de hoy reiniciado para ${uName}`, 2800);
        await renderContent();
      });
    });

    contentEl.querySelector('#radar-admin-force-stop-current')?.addEventListener('click', async () => {
      const targetNm = activeLock.userName || '';
      await executeAdminGrantOrStop({
        action: 'FORCE_STOP',
        targetClientId: activeLock.clientId || '',
        targetSessionId: activeLock.sessionId || '',
        targetUserName: targetNm
      });
      showTransientRadarToast(`Bot de ${targetNm || 'usuario'} apagado`, 2800);
      await renderContent();
    });

    contentEl.querySelector('#radar-admin-take-for-me')?.addEventListener('click', async () => {
      close();
      await executeAdminGrantOrStop({
        action: 'GRANT_TURN',
        targetClientId: activeLock.clientId || '',
        targetSessionId: activeLock.sessionId || '',
        targetUserName: activeLock.userName || '',
        grantToClientId: myClientId,
        grantToTabId: myTabId,
        grantToUserName: myName
      });
      startFlashApartador(true);
    });

    contentEl.querySelector('#radar-admin-start-mine')?.addEventListener('click', () => {
      close();
      startFlashApartador(true);
    });

    contentEl.querySelector('#radar-admin-approve-req')?.addEventListener('click', async () => {
      if (!turnReq) return;
      await executeAdminGrantOrStop({
        action: 'GRANT_TURN',
        targetClientId: activeLock.clientId || turnReq.currentHolderClientId || '',
        targetSessionId: activeLock.sessionId || turnReq.currentHolderSessionId || '',
        targetUserName: activeLock.userName || turnReq.currentHolderName || '',
        grantToClientId: turnReq.requesterClientId,
        grantToTabId: turnReq.requesterTabId || '',
        grantToUserName: turnReq.requesterName,
        turnRequestId: turnReq.id
      });
      await renderContent();
    });

    contentEl.querySelector('#radar-admin-cancel-req')?.addEventListener('click', async () => {
      await firebaseReq('radar_hub/turnRequest', 'PATCH', { status: 'cancelled_by_admin' });
      await renderContent();
    });

    contentEl.querySelectorAll('.btn-admin-grant-user').forEach(btn => {
      btn.addEventListener('click', async () => {
        const targetCli = btn.getAttribute('data-client') || '';
        const targetNm = btn.getAttribute('data-name') || '';
        await executeAdminGrantOrStop({
          action: 'GRANT_TURN',
          targetClientId: activeLock.clientId || '',
          targetSessionId: activeLock.sessionId || '',
          targetUserName: activeLock.userName || '',
          grantToClientId: targetCli,
          grantToUserName: targetNm
        });
        showTransientRadarToast(`Turno asignado a ${targetNm}`, 3000);
        await renderContent();
      });
    });

    contentEl.querySelectorAll('.btn-admin-stop-user').forEach(btn => {
      btn.addEventListener('click', async () => {
        const targetCli = btn.getAttribute('data-client') || '';
        const targetNm = btn.getAttribute('data-name') || '';
        await executeAdminGrantOrStop({
          action: 'FORCE_STOP',
          targetClientId: targetCli,
          targetSessionId: activeLock.clientId === targetCli ? (activeLock.sessionId || '') : '',
          targetUserName: targetNm
        });
        showTransientRadarToast(`Bot de ${targetNm} apagado`, 2800);
        await renderContent();
      });
    });

    contentEl.querySelectorAll('.btn-toggle-sessions').forEach(btn => {
      btn.addEventListener('click', () => {
        const boxId = btn.getAttribute('data-target');
        const box = boxId ? contentEl.querySelector(`#${boxId}`) : null;
        if (box) {
          box.style.display = box.style.display === 'none' ? 'block' : 'none';
        }
      });
    });
  };

  modal.querySelector('#radar-admin-refresh-btn')?.addEventListener('click', renderContent);
  document.body.appendChild(modal);
  renderContent();
}

// Bucle de sincronización en segundo plano con Firebase (solo lee nodos O(1) livianos)
async function pollFirebaseTurnHub() {
  try {
    const coord = await fetchCoordinationState();
    if (!coord || (!coord.lockOk && !coord.reqOk)) return;

    const myClientId = getRadarClientId();
    const myTabId = getRadarTabId();
    const myName = getRadarOperatorName();
    const myKey = myName ? normalizeRadarUserKey(myName) : '';
    const activeLock = coord.activeLock || {};
    const turnReq = coord.turnReq || null;
    const adminCmd = coord.adminCmd || null;
    const broadcast = coord.broadcast || null;
    const now = coord.serverNowMs || Date.now();

    // 0. Mostrar en vivo en Respond.io quién está usando el bot y en qué modo
    renderGlobalLiveTurnIndicator(coord);

    // 0.1 Mostrar Pop-up / Aviso enviado por el Admin si aún no ha sido leído
    if (broadcast && broadcast.id && broadcast.message) {
      const ageOk = !broadcast.createdAt || (now - Number(broadcast.createdAt) < 12 * 3600000);
      const bTarget = String(broadcast.targetUserKey || 'all').toLowerCase();
      const targetsMe = bTarget === 'all' || (myKey && bTarget === myKey);
      if (ageOk && targetsMe) {
        showAdminBroadcastPopupModal(broadcast);
      }
    }

    // 0.2 Aplicar en vivo cambios de límite diario / modo forzado si estoy corriendo el bot
    if (flashApartadorState.active) {
      const liveQuota = resolveEffectiveDailyRules(coord.config, coord.userRule, now);
      flashApartadorState.dailyLimitMinutes = liveQuota.limitMinutes;
      flashApartadorState.dailyUsageDate = liveQuota.dayKey;
      if (activeLock && isSameMyActiveLock(activeLock) && Number(activeLock.dailyUsedBeforeSessionMs) === 0 && flashApartadorState.dailyUsedBeforeSessionMs > 0) {
        flashApartadorState.dailyUsedBeforeSessionMs = 0;
        if (activeLock.startedAt) flashApartadorState.sessionStartedServerMs = Number(activeLock.startedAt);
      }

      const curPreferred = getPreferredApartadorMode();
      const enforcedMode = resolvePermittedMode(curPreferred, coord.config, coord.userRule);
      if (enforcedMode !== curPreferred) {
        await switchActiveApartadorMode(enforcedMode, { silent: true });
        const enfMeta = typeof getRadarApartadorModeMeta === 'function' ? getRadarApartadorModeMeta(enforcedMode) : { badgeText: enforcedMode };
        showTransientRadarToast(`🔒 Admin activó Solo Modo Humano · cambiado a ${enfMeta.badgeText}`, 3600);
      }

      if (liveQuota.limitMinutes > 0 && getCurrentSessionDailyRemainingMs() <= 0) {
        await stopFlashApartador({ skipSummaryModal: false, stopReason: 'daily_limit_reached' });
        showDailyLimitReachedModal({ opName: myName, limitMinutes: liveQuota.limitMinutes });
        return;
      }
    }

    // 1. Verificar comandos directos del Administrador (filtrados por sesión y timestamp posterior al inicio)
    const cmdIssuedMs = Number(adminCmd?.issuedAt || adminCmd?.clientIssuedAt || 0);
    const isFreshAdminCmd = !!(adminCmd && adminCmd.id && adminCmd.id !== lastProcessedAdminCmdId && (now - cmdIssuedMs < 30000));
    const cmdAppliesToActiveSession = !flashApartadorState.startTime || !cmdIssuedMs || (cmdIssuedMs >= flashApartadorState.startTime - 2500);

    if (isFreshAdminCmd) {
      const isTargetedAtMe =
        (adminCmd.targetSessionId && currentCloudSessionId && adminCmd.targetSessionId === currentCloudSessionId) ||
        (!adminCmd.targetSessionId && adminCmd.targetClientId && adminCmd.targetClientId === myClientId && cmdAppliesToActiveSession) ||
        (!adminCmd.targetSessionId && myKey && adminCmd.targetUserName && normalizeRadarUserKey(adminCmd.targetUserName) === myKey && cmdAppliesToActiveSession);

      const isGrantedToMe =
        (!adminCmd.grantToTabId || adminCmd.grantToTabId === myTabId) &&
        ((adminCmd.grantToClientId && adminCmd.grantToClientId === myClientId) ||
          (myKey && adminCmd.grantToUserName && normalizeRadarUserKey(adminCmd.grantToUserName) === myKey));

      if (isTargetedAtMe && flashApartadorState.active && !isGrantedToMe) {
        lastProcessedAdminCmdId = adminCmd.id;
        await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: true });
        const msg = adminCmd.type === 'GRANT_TURN' && adminCmd.grantToUserName
          ? `El Administrador transfirió el turno a ${adminCmd.grantToUserName}`
          : `El Administrador detuvo tu Auto-Apartador`;
        showTransientRadarToast(msg, 3200);
        return;
      } else if (
        adminCmd.type === 'GRANT_TURN' &&
        isGrantedToMe &&
        !flashApartadorState.active
      ) {
        lastProcessedAdminCmdId = adminCmd.id;
        document.getElementById('radar-turn-busy-modal')?.remove();
        pendingMyTurnRequestId = null;
        try { playSalesAlertSound(); } catch (e) { }
        sendTurnDesktopNotification(
          'turn_granted',
          '👑 ¡Turno concedido por Admin!',
          'El Administrador te autorizó el Auto-Apartador.',
          adminCmd.id
        );
        showTransientRadarToast(`¡El Administrador te concedió el turno! Iniciando Auto-Apartador...`, 3200);
        startFlashApartador(true);
        return;
      }
    }

    // 2. Si yo tengo el bot activo, verificar estado real del activeLock (sin cortes falsos en 1 solo poll ni por fallos transitorios)
    if (flashApartadorState.active && coord.lockOk && (Date.now() - (flashApartadorState.startTime || 0) > 6000)) {
      if (isSameMyActiveLock(activeLock)) {
        consecutiveLockLossCount = 0;
      } else if (
        activeLock.active &&
        !isSameMyActiveLock(activeLock) &&
        isLockAliveServerSide(activeLock, now)
      ) {
        consecutiveLockLossCount++;
        if (consecutiveLockLossCount >= 2 || (activeLock.sessionId && activeLock.sessionId !== currentCloudSessionId && Number(activeLock.startedAt || 0) > (flashApartadorState.startTime || 0))) {
          await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: true });
          showTransientRadarToast(`Turno activo transferido a ${activeLock.userName}`, 3200);
          return;
        }
      } else if (activeLock.active === false) {
        consecutiveLockLossCount++;
        if (activeLock.releasedReason === 'daily_limit_reached') {
          await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: false, stopReason: 'daily_limit_reached' });
          showDailyLimitReachedModal({ opName: myName, limitMinutes: flashApartadorState.dailyLimitMinutes || 0 });
          return;
        }
        if (activeLock.releasedReason === 'admin_force_stop' || consecutiveLockLossCount >= 2) {
          await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: true });
          const stopMsg = activeLock.releasedReason === 'admin_force_stop'
            ? 'El Administrador detuvo tu Auto-Apartador'
            : 'El turno activo fue liberado en el servidor';
          showTransientRadarToast(stopMsg, 3200);
          return;
        }
      }
    } else if (!flashApartadorState.active) {
      consecutiveLockLossCount = 0;
    }

    // 3. Si yo tengo el bot activo, mostrar si algún compañero me está pidiendo el turno
    if (flashApartadorState.active) {
      if (turnReq && turnReq.status === 'pending' && !(turnReq.requesterClientId === myClientId && (!turnReq.requesterTabId || turnReq.requesterTabId === myTabId))) {
        renderIncomingTurnRequestOnOwnerHud(turnReq);
        if (!turnReq.escalatedToAdmin && (now - (Number(turnReq.requestedAt) || 0) >= RADAR_ESCALATE_TO_ADMIN_MS)) {
          await firebaseReq('radar_hub/turnRequest', 'PATCH', {
            escalatedToAdmin: true,
            escalatedAt: { '.sv': 'timestamp' },
            escalationReason: 'owner_timeout_15s'
          });
        }
      } else {
        renderIncomingTurnRequestOnOwnerHud(null);
      }
    }

    // 4. Si yo solicité el turno y acaba de ser aprobado, arrancar únicamente en la pestaña solicitante
    if (
      !flashApartadorState.active &&
      turnReq &&
      turnReq.status === 'approved' &&
      (!turnReq.approvedForTabId || turnReq.approvedForTabId === myTabId) &&
      (turnReq.approvedForClientId === myClientId || (pendingMyTurnRequestId && turnReq.id === pendingMyTurnRequestId)) &&
      (now - (Number(turnReq.handledAt || turnReq.requestedAt) || 0) < 35000)
    ) {
      pendingMyTurnRequestId = null;
      await firebaseReq('radar_hub/turnRequest', 'PATCH', { status: 'claimed' });
      document.getElementById('radar-turn-busy-modal')?.remove();
      try { playSalesAlertSound(); } catch (e) { }
      sendTurnDesktopNotification(
        'turn_granted',
        `⚡ ¡${turnReq.handledBy || 'Compañero'} te cedió el turno!`,
        'El Auto-Apartador se inició en tu pestaña de Respond.io.',
        turnReq.id
      );
      showTransientRadarToast(`¡${turnReq.handledBy || 'El compañero'} te cedió el turno! Auto-Apartador ACTIVO`, 3200);
      startFlashApartador(true);
      return;
    }

    // 4b. Si yo solicité el turno y fue rechazado
    if (
      !flashApartadorState.active &&
      turnReq &&
      turnReq.status === 'rejected' &&
      (!turnReq.requesterTabId || turnReq.requesterTabId === myTabId) &&
      ((turnReq.requesterClientId && turnReq.requesterClientId === myClientId) ||
       (pendingMyTurnRequestId && turnReq.id === pendingMyTurnRequestId) ||
       (myKey && turnReq.requesterKey === myKey)) &&
      turnReq.id !== lastNotifiedRejectionId &&
      (now - (Number(turnReq.handledAt || turnReq.requestedAt) || 0) < 45000)
    ) {
      lastNotifiedRejectionId = turnReq.id;
      pendingMyTurnRequestId = null;
      const rejecter = turnReq.handledBy || turnReq.currentHolderName || 'El compañero';
      const msg = `❌ ${rejecter} seguirá ocupando el bot por ahora (solicitud rechazada).`;

      sendTurnDesktopNotification('turn_rejected', '❌ Solicitud rechazada', msg, turnReq.id);

      const modalDesc = document.getElementById('radar-busy-status-desc');
      const reqBtn = document.getElementById('radar-busy-request-btn');
      if (modalDesc) {
        modalDesc.innerHTML = `<span style="color: #f87171; font-weight: 600;">❌ <strong>${escapeHtml(rejecter)}</strong> seguirá ocupando el bot por ahora (solicitud rechazada).</span>`;
      }
      if (reqBtn) {
        reqBtn.disabled = true;
        reqBtn.innerHTML = `<span>Rechazado por ${escapeHtml(rejecter)}</span>`;
        setTimeout(() => {
          if (document.body.contains(reqBtn)) {
            reqBtn.disabled = false;
            const iconB = window.RadarIcons?.render('bell', 13) || '';
            reqBtn.innerHTML = `${iconB} <span>Volver a solicitar a ${escapeHtml(rejecter)}</span>`;
          }
        }, 8000);
      }

      showTransientRadarToast(msg, 4500);
    }

    // 5. Extensión del Administrador: vigilar solicitudes sin respuesta
    if (isRadarAdminEdition()) {
      renderAdminEscalationBanner(turnReq, activeLock, now);
    }
  } catch (e) { }
}

function pruneOldFirebaseSessions(usersMap, nowMs = Date.now()) {
  try {
    if (!usersMap || typeof usersMap !== 'object') return;
    const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
    for (const [uKey, uData] of Object.entries(usersMap)) {
      const sessMap = uData?.sessions;
      if (!sessMap || typeof sessMap !== 'object') continue;
      const entries = Object.entries(sessMap).sort((a, b) => {
        const ta = Number(a[1]?.lastUpdatedAt || a[1]?.endedAt || a[1]?.startedAt || 0);
        const tb = Number(b[1]?.lastUpdatedAt || b[1]?.endedAt || b[1]?.startedAt || 0);
        return tb - ta;
      });
      // Conservar al menos las últimas 8 sesiones por asesor; borrar terminadas > 7 días
      for (let i = 8; i < entries.length; i++) {
        const [sId, sObj] = entries[i];
        const ts = Number(sObj?.endedAt || sObj?.lastUpdatedAt || sObj?.startedAt || 0);
        if (sObj && sObj.status !== 'active' && ts > 0 && (nowMs - ts) > maxAgeMs) {
          firebaseReq(`radar_hub/users/${uKey}/sessions/${sId}`, 'DELETE').catch(() => {});
        }
      }
    }
  } catch (e) {}
}

function getAdaptiveHubPollDelayMs() {
  const isSelfActive = !!(typeof flashApartadorState !== 'undefined' && flashApartadorState.active);
  const lock = typeof radarGlobalTurnState !== 'undefined' ? radarGlobalTurnState?.activeLock : null;
  const isHidden = typeof document !== 'undefined' && document.hidden;
  if (isSelfActive) return RADAR_HUB_POLL_ACTIVE_MS;
  if (isHidden) return RADAR_HUB_POLL_HIDDEN_MS;
  if (lock && lock.active) return RADAR_HUB_POLL_ACTIVE_MS;
  return RADAR_HUB_POLL_IDLE_MS;
}

async function pollFirebaseTurnHubIfDue() {
  const minDelay = getAdaptiveHubPollDelayMs();
  if (Date.now() - _lastHubPollExecMs < minDelay - 250) return;
  _lastHubPollExecMs = Date.now();
  await pollFirebaseTurnHub();
}

if (!radarHubPollTimer) {
  radarHubPollTimer = setInterval(pollFirebaseTurnHubIfDue, RADAR_HUB_POLL_ACTIVE_MS);
  setTimeout(() => {
    const savedOp = getRadarOperatorName();
    if (savedOp) registerOperatorProfileInFirebase(savedOp);
    _lastHubPollExecMs = Date.now();
    pollFirebaseTurnHub();
  }, 1200);
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - _lastHubFocusRefreshMs > 4000) {
        _lastHubFocusRefreshMs = Date.now();
        _lastHubPollExecMs = Date.now();
        pollFirebaseTurnHub();
      }
    });
  }
}

// -------------------------------------------------------------------------
// Control de Ciclo de Vida: Iniciar, Detener y Alternar (Sincronizado con Firebase)
// -------------------------------------------------------------------------

async function startFlashApartador(bypassLockCheck = false, requestedModeOverride = null) {
  if (flashApartadorState.active || isStartingFlashLockCheck) return;

  if (requestedModeOverride) {
    setPreferredApartadorModeLocal(requestedModeOverride, true);
  }
  const desiredMode = getPreferredApartadorMode();

  // 1. Verificar que el usuario haya ingresado su nombre de operador
  let opName = getRadarOperatorName();
  if (!opName) {
    if (isRadarAdminEdition()) {
      opName = 'Dey';
      setRadarOperatorName(opName);
    } else {
      showRadarOperatorNameModal((enteredName) => {
        if (enteredName) startFlashApartador(bypassLockCheck, desiredMode);
      });
      return;
    }
  }

  // 2. Comprobar permisos del navegador y estado real en Firebase (fail-closed si no hay acceso)
  isStartingFlashLockCheck = true;
  try {
    const permCheck = await verifyTurnBrowserPermissions({ interactive: false, skipNetworkPing: true });
    if (!permCheck.permissions?.firebaseHost && !permCheck.turnNetworkReady) {
      isStartingFlashLockCheck = false;
      showTurnPermissionsDiagnosticModal(permCheck, () => startFlashApartador(bypassLockCheck, desiredMode));
      return;
    }

    if (!bypassLockCheck) {
      const coord = await fetchCoordinationState();
      if (!coord || !coord.lockOk) {
        isStartingFlashLockCheck = false;
        const fullDiag = await verifyTurnBrowserPermissions({ interactive: false });
        showTurnPermissionsDiagnosticModal(fullDiag, () => startFlashApartador(false, desiredMode));
        return;
      }

      const activeLock = coord.activeLock || {};
      const myClientId = getRadarClientId();
      if (
        isLockAliveServerSide(activeLock, coord.serverNowMs) &&
        !isSameMyActiveLock(activeLock) &&
        activeLock.clientId !== myClientId
      ) {
        isStartingFlashLockCheck = false;
        console.warn(`🔒 [RespondRadar Turnos] Bot en uso por "${activeLock.userName}". Mostrando modal de solicitud de turno.`);
        showRadarTurnBusyModal(activeLock, coord.turnReq || null, coord.serverNowMs);
        return;
      }
      // Si el lock dice nuestro clientId pero otra pestaña abierta aún está activa y viva
      if (
        isLockAliveServerSide(activeLock, coord.serverNowMs) &&
        activeLock.clientId === myClientId &&
        activeLock.tabId &&
        activeLock.tabId !== getRadarTabId()
      ) {
        isStartingFlashLockCheck = false;
        showRadarTurnBusyModal(activeLock, coord.turnReq || null, coord.serverNowMs);
        return;
      }
    }

    // 3. Reclamar el turno atómicamente con ETag en Firebase + validar cuota diaria + modo forzado
    await claimFirebaseTurnAndStartSession(opName, { bypassLockCheck, requestedMode: desiredMode });

    // Aviso suave no bloqueante si faltan notificaciones para recibir solicitudes cuando esté en otra pestaña
    if (!permCheck.notificationsReady) {
      showTransientRadarToast(`⚠️ Tip: Activa notificaciones del navegador en Ajustes para ver alertas si te piden turno.`, 4200);
    }
  } catch (e) {
    isStartingFlashLockCheck = false;
    if (e?.code === 'DAILY_LIMIT_REACHED') {
      showDailyLimitReachedModal({ opName, limitMinutes: e.limitMinutes || 0, usedMs: e.usedMs || 0 });
      return;
    }
    if ((e?.code === 'LOCK_BUSY' || e?.code === 'LOCK_RACE_LOST') && e.activeLock) {
      showRadarTurnBusyModal(e.activeLock, null, Date.now());
      return;
    }
    const diag = await verifyTurnBrowserPermissions({ interactive: false });
    showTurnPermissionsDiagnosticModal(diag, () => startFlashApartador(bypassLockCheck, desiredMode));
    return;
  } finally {
    isStartingFlashLockCheck = false;
  }

  const activeMode = getPreferredApartadorMode();
  const modeMeta = typeof getRadarApartadorModeMeta === 'function'
    ? getRadarApartadorModeMeta(activeMode)
    : { id: activeMode, shortLabel: 'Flash', badgeText: '⚡ Flash', isHuman: false };

  flashApartadorState.active = true;
  flashApartadorState.mode = activeMode;
  flashApartadorState.startTime = Date.now();
  consecutiveLockLossCount = 0;
  humanSocketQueue.length = 0;
  document.getElementById('radar-live-turn-pill')?.remove();

  window.__radarFlashActive = true;
  try {
    sessionStorage.setItem('__radar_flash_active', 'true');
    sessionStorage.setItem('__radar_apartador_mode', activeMode);
  } catch (e) { }
  window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_ACTIVE', { detail: { active: true, mode: activeMode } }));

  flashApartadorState.apartadosCount = 0;
  flashApartadorState.apartadosList = [];
  countedApartadosIds.clear();
  flashApartadorState.scannedCount = 0;
  flashApartadorState.skippedCount = 0;
  flashApartadorState.statusText = `Radar activo (${opName} · ${modeMeta.shortLabel}) · Esperando leads...`;
  flashApartadorState.processedIds.clear();
  flashApartadorState.isProcessingCandidate = false;

  renderFlashApartadorHUD();
  if (typeof updateWidgetUI === 'function') updateWidgetUI();

  if (flashHudTimerInterval) clearInterval(flashHudTimerInterval);
  flashHudTimerInterval = setInterval(() => {
    if (!flashApartadorState.active) return;
    const tEl = document.getElementById('radar-flash-timer');
    if (tEl && flashApartadorState.startTime) {
      tEl.textContent = formatFlashElapsedTime(Date.now() - flashApartadorState.startTime);
    }
    const dailyEl = document.getElementById('radar-hud-daily-left');
    if (dailyEl && Number(flashApartadorState.dailyLimitMinutes) > 0) {
      const remMs = getCurrentSessionDailyRemainingMs();
      dailyEl.textContent = `⏳ Hoy: ${formatFlashElapsedTime(remMs)} / ${flashApartadorState.dailyLimitMinutes}m`;
      dailyEl.classList.toggle('warn-low', remMs <= 120000 && remMs > 30000);
      dailyEl.classList.toggle('warn-critical', remMs <= 30000);
      if (remMs <= 0) {
        stopFlashApartador({ skipSummaryModal: false, stopReason: 'daily_limit_reached' });
        showDailyLimitReachedModal({ opName: getRadarOperatorName(), limitMinutes: flashApartadorState.dailyLimitMinutes });
      }
    }
  }, 1000);

  showTransientRadarToast(`Radar activo (${opName}) · ${modeMeta.badgeText}`, 2600);

  ensureTodosFolderActive(true);
  startFlashMutationObserver();
  flashApartadorState.timerId = setTimeout(runFlashApartadorStep, modeMeta.isHuman ? 250 : 50);
}

async function stopFlashApartador(options = {}) {
  if (!flashApartadorState.active) return;

  flashApartadorState.active = false;
  consecutiveLockLossCount = 0;
  humanSocketQueue.length = 0;
  window.__radarFlashActive = false;
  try { sessionStorage.setItem('__radar_flash_active', 'false'); } catch (e) { }
  window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_ACTIVE', { detail: { active: false, mode: getPreferredApartadorMode() } }));

  if (flashHudTimerInterval) {
    clearInterval(flashHudTimerInterval);
    flashHudTimerInterval = null;
  }

  stopFlashMutationObserver();
  if (flashApartadorState.timerId) {
    clearTimeout(flashApartadorState.timerId);
    flashApartadorState.timerId = null;
  }
  flashApartadorState.isProcessingCandidate = false;

  renderFlashApartadorHUD();
  document.getElementById('radar-flash-hud')?.remove();

  // Liberar el turno en Firebase y cerrar sesión
  const stopReason = options?.stopReason || 'completed';
  if (!options?.fromRemoteAdmin) {
    releaseFirebaseTurnAndCloseSession(stopReason);
  } else {
    if (radarHeartbeatTimer) {
      clearInterval(radarHeartbeatTimer);
      radarHeartbeatTimer = null;
    }
    const opName = getRadarOperatorName();
    const userKey = opName ? normalizeRadarUserKey(opName) : null;
    const sessId = currentCloudSessionId;
    stopTurnKeepalivePort(sessId, true);
    currentCloudSessionId = null;
    if (userKey && sessId) {
      firebaseReq(`radar_hub/users/${userKey}/sessions/${sessId}`, 'PATCH', {
        endedAt: { '.sv': 'timestamp' },
        lastUpdatedAt: { '.sv': 'timestamp' },
        status: 'stopped_by_admin',
        leadsCount: flashApartadorState.apartadosCount || 0
      });
    }
  }

  if (!options?.fromRemoteAdmin) {
    showTransientRadarToast(`Radar detenido · ${flashApartadorState.apartadosCount} leads capturados`, 3200);
  }

  // Desplegar automáticamente el resumen interactivo de los leads apartados
  if (!options?.skipSummaryModal) {
    showApartadosSummaryModal();
  }

  // Reanudar actualización de insignias y panel general tras detener el Auto-Apartador
  setTimeout(() => {
    if (typeof scanInboxSidebar === 'function') scanInboxSidebar();
    if (typeof updateWidgetUI === 'function') updateWidgetUI();
  }, 150);
}

function toggleFlashApartador(requestedModeOverride = null) {
  if (flashApartadorState.active) {
    stopFlashApartador();
  } else {
    startFlashApartador(false, requestedModeOverride);
  }
}

window.RespondRadarShowAdminPanel = showRadarAdminControlModal;
window.RespondRadarSetOperatorName = showRadarOperatorNameModal;
window.RespondRadarSwitchMode = switchActiveApartadorMode;
window.RespondRadarCheckPermissions = () => verifyTurnBrowserPermissions({ interactive: false }).then(r => showTurnPermissionsDiagnosticModal(r));

function trimRadarSetFifo(setObj, maxSize = 2500, targetSize = 1500) {
  if (!setObj || typeof setObj.size !== 'number' || setObj.size <= maxSize) return;
  const toRemove = setObj.size - targetSize;
  let removed = 0;
  for (const val of setObj) {
    setObj.delete(val);
    removed++;
    if (removed >= toRemove) break;
  }
}

function pruneFlashTrackerMemory() {
  trimRadarSetFifo(flashApartadorState.processedIds, 2500, 1500);
  trimRadarSetFifo(sentGreetingConversationIds, 2500, 1500);
  trimRadarSetFifo(countedApartadosIds, 1500, 800);
  trimRadarSetFifo(lockedTurboNames, 1500, 800);
  if (socketChannelMap && socketChannelMap.size > 1500) {
    const drop = socketChannelMap.size - 800;
    let i = 0;
    for (const k of socketChannelMap.keys()) {
      socketChannelMap.delete(k);
      i++;
      if (i >= drop) break;
    }
  }
}
setInterval(pruneFlashTrackerMemory, 60000);

// 🔒 Candado Inmediato de Modo Turbo (T = 0ms) para garantizar CERO mensajes dobles
window.addEventListener('RADAR_TURBO_LOCK_CONTACT', (e) => {
  const cId = String(e.detail?.conversationId || '');
  const rawName = String(e.detail?.name || '').trim();
  if (!cId) return;
  flashApartadorState.processedIds.add(cId);
  sentGreetingConversationIds.add(cId);
  if (rawName && !rawName.startsWith('Lead #')) {
    const tmpId = `tmp_${rawName.replace(/\s+/g, '_')}`;
    flashApartadorState.processedIds.add(tmpId);
    sentGreetingConversationIds.add(tmpId);
    lockedTurboNames.add(rawName.toLowerCase());
  }
  if (flashApartadorState.priorityCandidateId === cId) {
    flashApartadorState.priorityCandidateId = null;
  }
  console.log(`🔒 [FlashApartador] Candado Turbo Inmediato (0ms) activado para ${cId} (${rawName}). El DOM NUNCA enviará saludo.`);
});

// 🔓 Desbloquear contacto ÚNICAMENTE si Modo Turbo abortó en pre-verificación ANTES de enviar saludo
window.addEventListener('RADAR_TURBO_UNLOCK_CONTACT', (e) => {
  const cId = String(e.detail?.conversationId || '');
  const rawName = String(e.detail?.name || '').trim();
  if (!cId) return;
  if (e.detail?.allowRetryGreeting) {
    flashApartadorState.processedIds.delete(cId);
    sentGreetingConversationIds.delete(cId);
    if (rawName) {
      const tmpId = `tmp_${rawName.replace(/\s+/g, '_')}`;
      flashApartadorState.processedIds.delete(tmpId);
      sentGreetingConversationIds.delete(tmpId);
      lockedTurboNames.delete(rawName.toLowerCase());
    }
    console.log(`🔓 [FlashApartador] Candado liberado para ${cId}. Escáner DOM habilitado.`);
  }
});

// Escuchar alertas de nuevos mensajes King en tiempo real vía WebSocket desde page_bridge.js
window.addEventListener('RADAR_SOCKET_KING_DETECTED', (e) => {
  const detail = e.detail;
  if (!detail || !detail.contactId) return;
  const cId = String(detail.contactId);

  // Almacenar metadatos de canal del socket para envío API en <100ms
  if (detail.contactChannelId) {
    if (socketChannelMap.size > 1500) {
      const oldestKey = socketChannelMap.keys().next().value;
      if (oldestKey !== undefined) socketChannelMap.delete(oldestKey);
    }
    socketChannelMap.set(cId, {
      contactChannelId: detail.contactChannelId,
      channel: detail.channel
    });
  }

  // Si ya fue procesado o bloqueado por Turbo en RAM, JAMÁS mandar al DOM
  if (flashApartadorState.processedIds.has(cId) || sentGreetingConversationIds.has(cId)) return;

  // Si el apartador no está activo, ignorar
  if (!flashApartadorState.active) return;

  const modeMeta = typeof getRadarApartadorModeMeta === 'function'
    ? getRadarApartadorModeMeta(getPreferredApartadorMode())
    : { isHuman: false, shortLabel: 'Flash' };

  if (modeMeta.isHuman) {
    enqueueHumanSocketCandidate(cId);
    console.log(`🧑 [RespondRadar Socket] Candidato encolado en ${modeMeta.shortLabel} (${detail.name || cId}).`);
    if (!flashApartadorState.isProcessingCandidate) {
      flashApartadorState.statusText = `Nuevo lead detectado (${detail.name || cId})...`;
      renderFlashApartadorHUD();
      clearTimeout(flashApartadorState.timerId);
      flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 80);
    }
    return;
  }

  // Registrar como candidato prioritario para el DOM ÚNICAMENTE si es un contacto reciclado
  // (para que el DOM inspeccione el historial limpio) o si Turbo está inactivo
  flashApartadorState.priorityCandidateId = cId;

  console.log(`⚡ [RespondRadar Socket] Candidato detectado (${detail.name || cId}). Priorizando verificación en DOM...`);
  flashApartadorState.statusText = `Candidato detectado (${detail.name || cId}) · Verificando historial...`;
  renderFlashApartadorHUD();

  // Si el apartador no está ocupado procesando otro candidato, ejecutar ciclo de escaneo inmediato
  if (!flashApartadorState.isProcessingCandidate) {
    clearTimeout(flashApartadorState.timerId);
    flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 15);
  }
});

// Escuchar confirmación de victoria inmediata en Modo Turbo por API (25ms)
window.addEventListener('RADAR_TURBO_KING_APARTADO_SUCCESS', (e) => {
  const detail = e.detail;
  if (!detail || !detail.conversationId) return;
  const cId = String(detail.conversationId);
  const name = detail.name || `Lead #${cId}`;

  // Candado contra doble conteo: si ya fue contabilizado en esta sesión, evitar duplicar
  if (countedApartadosIds.has(cId) || (flashApartadorState.apartadosList && flashApartadorState.apartadosList.some(x => x.id === cId))) {
    console.log(`ℹ️ [FlashApartador] Lead ${cId} ya fue contabilizado previamente en esta sesión.`);
    return;
  }
  countedApartadosIds.add(cId);

  // Asegurar que quede registrado en processedIds, sentGreeting y lockedTurboNames para blindar contra envíos DOM
  flashApartadorState.processedIds.add(cId);
  sentGreetingConversationIds.add(cId);
  if (name && !name.startsWith('Lead #')) {
    const tmpId = `tmp_${name.trim().replace(/\s+/g, '_')}`;
    flashApartadorState.processedIds.add(tmpId);
    sentGreetingConversationIds.add(tmpId);
    lockedTurboNames.add(name.toLowerCase().trim());
  }

  const msText = detail.durationMs ? `${detail.durationMs}ms` : '20ms';
  flashApartadorState.apartadosCount++;
  flashApartadorState.lastDurationMs = msText;
  flashApartadorState.lastLeadName = name;
  flashApartadorState.statusText = `Capturado en ${msText} · ${name}`;
  renderFlashApartadorHUD();

  recordLeadApartado({
    id: cId,
    name: name,
    text: detail.text || 'King',
    channel: detail.channel?.source || 'instagram',
    source: `Turbo API (${msText})`,
    duration: msText
  });

  playSalesAlertSound();
  if (typeof showCrawlProgressToast === 'function') {
    showCrawlProgressToast(`${name} apartado en ${msText} (Total: ${flashApartadorState.apartadosCount})`);
  }

  // Sincronización visual sin mareos: abrir la tarjeta en la barra lateral
  try {
    const cur = parseCurrentUrl();
    if (!cur.conversationId || cur.conversationId !== cId) {
      const rawCards = Array.from(document.querySelectorAll('a.conversation-list--item, [data-pw="link-convo-item"]'));
      const card = rawCards.find(c => extractCardConversationId(c) === cId);
      if (card) {
        openInboxCard(card);
      }
    }
  } catch (err) { }

  // 🛡️ Guardián Anti-Workflow Activo para leads capturados en Turbo (7 segundos)
  // Si el bot de Respond.io ("Workflow fxking nuevos leads IA") termina después de la API Turbo
  // y reasigna a Sales agent o muestra Takeover en el chat abierto, lo neutralizamos de inmediato
  startDomAntiWorkflowWatchdog(cId);
});

// Actualización instantánea del nombre real del contacto cuando el disparo 0-RTT (Mejora #1)
// resuelve antes de que termine GET /contact en segundo plano
window.addEventListener('RADAR_TURBO_UPDATE_LEAD_NAME', (e) => {
  const detail = e.detail || {};
  const cId = String(detail.conversationId || '');
  const realName = (detail.name || '').trim();
  if (!cId || !realName || realName.startsWith('Lead #')) return;

  const tmpId = `tmp_${realName.replace(/\s+/g, '_')}`;
  flashApartadorState.processedIds.add(tmpId);
  sentGreetingConversationIds.add(tmpId);
  lockedTurboNames.add(realName.toLowerCase());

  let updated = false;
  if (Array.isArray(flashApartadorState.apartadosList)) {
    for (const item of flashApartadorState.apartadosList) {
      if (String(item.id) === cId && item.name !== realName) {
        item.name = realName;
        updated = true;
      }
    }
    if (updated) {
      try {
        localStorage.setItem('__radar_session_apartados', JSON.stringify(flashApartadorState.apartadosList.slice(0, 100)));
      } catch (err) { }
    }
  }

  if (flashApartadorState.lastLeadName === `Lead #${cId}` || updated) {
    flashApartadorState.lastLeadName = realName;
    if (flashApartadorState.lastDurationMs) {
      flashApartadorState.statusText = `Capturado en ${flashApartadorState.lastDurationMs} · ${realName}`;
    }
    renderFlashApartadorHUD();
    if (typeof showCrawlProgressToast === 'function' && flashApartadorState.lastDurationMs) {
      showCrawlProgressToast(`${realName} apartado en ${flashApartadorState.lastDurationMs} (Total: ${flashApartadorState.apartadosCount})`);
    }
  }
});

// -------------------------------------------------------------------------
// Modal Interactivo de Resumen de Leads Apartados
// -------------------------------------------------------------------------

function showApartadosSummaryModal() {
  document.getElementById('radar-apartados-summary-modal')?.remove();

  const list = flashApartadorState.apartadosList || [];
  console.log(`📋 [RespondRadar] Resumen de sesión: ${list.length} leads apartados:`);
  console.table(list.map(l => ({
    ID: l.id,
    Nombre: l.name,
    Hora: l.timeFormatted,
    Origen: l.source,
    URL: l.url
  })));

  const modal = document.createElement('div');
  modal.id = 'radar-apartados-summary-modal';
  modal.className = 'radar-apartados-modal-overlay';

  const iconList = window.RadarIcons?.render('list', 15) || '';
  const iconClose = window.RadarIcons?.render('x', 14) || '&times;';
  const iconExternal = window.RadarIcons?.render('externalLink', 12) || '';
  const iconShield = window.RadarIcons?.render('shieldCheck', 12) || '';
  const iconCopy = window.RadarIcons?.render('copy', 13) || '';
  const iconRefresh = window.RadarIcons?.render('refresh', 13) || '';
  const iconClock = window.RadarIcons?.render('clock', 11) || '';
  const iconZap = window.RadarIcons?.render('zap', 11) || '';
  const iconRadio = window.RadarIcons?.render('radio', 30) || '📡';

  if (list.length === 0) {
    modal.innerHTML = `
      <div class="radar-apartados-modal-window">
        <div class="radar-apartados-modal-header">
          <div class="radar-apartados-modal-title">
            ${iconList}
            <span>Leads Apartados en esta Sesión</span>
            <span class="radar-apartados-badge zero">0 leads</span>
          </div>
          <button type="button" class="radar-apartados-close-btn" id="radar-summary-close-btn" title="Cerrar">${iconClose}</button>
        </div>
        <div class="radar-apartados-empty-state">
          <div class="radar-empty-icon-box">${iconRadio}</div>
          <p class="radar-empty-title">No se capturaron nuevos leads durante esta sesión.</p>
          <span class="radar-empty-desc">Los nuevos prospectos que digan "King" aparecerán aquí en tiempo real en cuanto actives el Auto-Apartador.</span>
        </div>
        <div class="radar-apartados-modal-footer">
          <button type="button" class="radar-apartados-btn-secondary" id="radar-summary-close-btn-bottom">Cerrar</button>
        </div>
      </div>
    `;
  } else {
    const itemsHtml = list.map((lead, idx) => `
      <div class="radar-apartados-item" data-id="${escapeHtml(lead.id)}">
        <div class="radar-apartados-item-main">
          <div class="radar-apartados-avatar">${escapeHtml((lead.name || 'L').slice(0, 2).toUpperCase())}</div>
          <div class="radar-apartados-details">
            <div class="radar-apartados-lead-name">
              <span>${escapeHtml(lead.name || 'Lead sin nombre')}</span>
              <span class="radar-apartados-channel-tag ${(lead.channel || 'IG').toLowerCase()}">${escapeHtml(lead.channel || 'IG')}</span>
            </div>
            <div class="radar-apartados-meta">
              <span class="radar-meta-item">${iconClock} ${escapeHtml(lead.timeFormatted || '')}</span>
              <span class="radar-meta-sep">•</span>
              <span class="radar-meta-item">ID: ${escapeHtml(lead.id)}</span>
              <span class="radar-meta-sep">•</span>
              <span class="radar-apartados-source-tag">${iconZap} ${escapeHtml(lead.source || 'Turbo API')}</span>
            </div>
          </div>
        </div>
        <div class="radar-apartados-item-actions">
          <button type="button" class="radar-apartados-action-btn btn-open" data-url="${escapeHtml(lead.url)}" data-id="${escapeHtml(lead.id)}" title="Abrir chat en Respond.io">
            ${iconExternal} <span>Abrir Chat</span>
          </button>
          <button type="button" class="radar-apartados-action-btn btn-reassign" data-id="${escapeHtml(lead.id)}" title="Asegurar asignación a tu cuenta">
            ${iconShield} <span>Asegurar</span>
          </button>
        </div>
      </div>
    `).join('');

    modal.innerHTML = `
      <div class="radar-apartados-modal-window">
        <div class="radar-apartados-modal-header">
          <div class="radar-apartados-modal-title">
            ${iconList}
            <span>Leads de la Sesión</span>
            <span class="radar-apartados-badge">${list.length} leads</span>
          </div>
          <button type="button" class="radar-apartados-close-btn" id="radar-summary-close-btn" title="Cerrar">${iconClose}</button>
        </div>
        <div class="radar-apartados-modal-subtitle">
          <span class="radar-sub-user">${escapeHtml(typeof getRadarDisplayAdvisorName === 'function' ? getRadarDisplayAdvisorName() : (getRadarOperatorName() || 'Operador'))}</span>
          <span class="radar-meta-sep">·</span>
          <span class="radar-sub-status">${iconShield} Asignados a tu cuenta</span>
        </div>
        <div class="radar-apartados-list-container">
          ${itemsHtml}
        </div>
        <div class="radar-apartados-modal-footer">
          <button type="button" class="radar-apartados-btn-secondary" id="radar-summary-copy-btn">
            ${iconCopy} <span>Copiar Lista</span>
          </button>
          <button type="button" class="radar-apartados-btn-primary" id="radar-summary-reassign-all-btn">
            ${iconRefresh} <span>Reasignar Todos</span>
          </button>
          <button type="button" class="radar-apartados-btn-secondary" id="radar-summary-close-btn-bottom">Cerrar</button>
        </div>
      </div>
    `;
  }

  const closeModal = () => modal.remove();
  modal.querySelector('#radar-summary-close-btn')?.addEventListener('click', closeModal);
  modal.querySelector('#radar-summary-close-btn-bottom')?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Abrir chat
  modal.querySelectorAll('.btn-open').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const url = btn.getAttribute('data-url');
      if (id || url) {
        if (typeof performSmoothNavigation === 'function') {
          performSmoothNavigation(id, url);
        } else {
          const card = document.querySelector(`a[href*="/inbox/${id}"], [data-id="${id}"]`);
          if (card && typeof openInboxCard === 'function') {
            openInboxCard(card);
          } else if (url) {
            history.pushState(null, '', url);
            window.dispatchEvent(new PopStateEvent('popstate'));
          }
        }
      }
    });
  });

  // Asegurar individual
  modal.querySelectorAll('.btn-reassign').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      if (!id) return;
      btn.textContent = '⏳ Asegurando...';
      btn.disabled = true;
      window.dispatchEvent(new CustomEvent('RADAR_FORCE_REASSIGN', { detail: { conversationId: id } }));
      setTimeout(() => {
        btn.textContent = '✅ Asegurado';
        btn.classList.add('success');
      }, 500);
    });
  });

  // Asegurar TODOS a Daniela
  modal.querySelector('#radar-summary-reassign-all-btn')?.addEventListener('click', () => {
    const reassignBtn = modal.querySelector('#radar-summary-reassign-all-btn');
    if (reassignBtn) {
      reassignBtn.textContent = '⏳ Asegurando todos...';
      reassignBtn.disabled = true;
    }
    list.forEach(lead => {
      window.dispatchEvent(new CustomEvent('RADAR_FORCE_REASSIGN', { detail: { conversationId: lead.id } }));
    });
    setTimeout(() => {
      if (reassignBtn) {
        reassignBtn.textContent = '✅ ¡Todos Asegurados!';
      }
      modal.querySelectorAll('.btn-reassign').forEach(b => {
        b.textContent = '✅ Asegurado';
        b.classList.add('success');
      });
    }, 600);
  });

  // Copiar lista al portapapeles
  modal.querySelector('#radar-summary-copy-btn')?.addEventListener('click', () => {
    const spaceId = apiSessionState?.spaceId || '384258';
    const advLabel = typeof getRadarDisplayAdvisorName === 'function' ? getRadarDisplayAdvisorName() : (getRadarOperatorName() || 'Operador');
    const textLines = list.map((l, i) => `${i + 1}. ${l.name} (${l.timeFormatted}) - https://app.respond.io/space/${spaceId}/inbox/${l.id}`).join('\n');
    const header = `📋 Resumen de Leads Apartados ("King") - ${advLabel} (${list.length} leads):\n`;
    navigator.clipboard.writeText(header + textLines).then(() => {
      const copyBtn = modal.querySelector('#radar-summary-copy-btn');
      if (copyBtn) {
        copyBtn.textContent = '✅ ¡Copiado al Portapapeles!';
        setTimeout(() => { copyBtn.textContent = '📋 Copiar Lista (Texto)'; }, 2500);
      }
    });
  });

  document.body.appendChild(modal);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.isTrusted) {
    const summaryModal = document.getElementById('radar-apartados-summary-modal');
    if (summaryModal) {
      summaryModal.remove();
      return;
    }
    const adminModal = document.getElementById('radar-admin-control-modal');
    if (adminModal) {
      adminModal.remove();
      return;
    }
  }
});

window.RespondRadarStartFlashApartador = startFlashApartador;
window.RespondRadarStopFlashApartador = stopFlashApartador;
window.RespondRadarToggleFlashApartador = toggleFlashApartador;
window.RespondRadarShowApartadosSummary = showApartadosSummaryModal;


