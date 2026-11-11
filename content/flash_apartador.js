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
  const fullView = document.querySelector('[data-pw="conversation-view"], [class*="conversation-view"], main');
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

  // 8. CANDADO DE RESPUESTA SALIENTE: Si la tarjeta ya tiene respuesta saliente (↗) de cualquier asesor/compañero
  if (cardInfo?.isOutgoingArrow || cardText.includes('↗') || cardText.includes('tú:') || cardText.includes('you:')) {
    console.log('🛡️ [FlashApartador] Tarjeta omitida: Ya existe respuesta saliente previa (↗). ¡No tocar!');
    return false;
  }

  // 9. Detección Positiva Exclusiva de Sales Agent o Sin Asignar
  const hasHumanPhoto = !!assigneeEl?.querySelector('img[src*="googleusercontent"], img[src*="avatar"]');
  if (hasHumanPhoto && !assigneeAttrs.includes('sales') && !assigneeAttrs.includes('agent') && !assigneeAttrs.includes('bot')) {
    console.log('🛡️ [FlashApartador] Tarjeta omitida: Foto real de asesor humano en cesionario.');
    return false;
  }

  const hasSquareBotIcon = !!assigneeEl?.querySelector('.icon-custom-user-square-bold, [class*="custom-user"]');
  const hasEmojiInAssignee = /\p{Extended_Pictographic}/u.test(assigneeAttrs) || /\p{Extended_Pictographic}/u.test(assigneeEl?.innerText || '');
  const isSalesAgent = (
    hasSquareBotIcon ||
    hasEmojiInAssignee ||
    assigneeAttrs.includes('sales agent') ||
    assigneeAttrs.includes('sales_agent') ||
    (assigneeAttrs.includes('agent') && !hasHumanPhoto) ||
    cardText.includes('sales agent') ||
    (cardInfo && cardInfo.owner === 'Sales Agent')
  );
  const isUnassigned = (!assigneeEl || assigneeAttrs.includes('sin asignar') || assigneeAttrs.includes('unassigned') || (cardInfo && cardInfo.owner === 'Sin asignar')) && !hasHumanPhoto;

  // Solo es elegible si se confirma positivamente como Sales Agent o Sin Asignar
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


async function sendFlashKingGreeting(conversationId = null) {
  const GREETING = FLASH_GREETING_MESSAGE || (typeof DEFAULT_FLASH_GREETING !== 'undefined' ? DEFAULT_FLASH_GREETING : "Hola, cómo estás? De donde eres y qué edad tienes?");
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

  console.log('⚡⚡ [FlashApartador] Asegurando Takeover y preparando envío único...');

  // 2. Asegurar Takeover si el Sales Agent está presente y esperar a que el editor de chat esté listo
  const composer = await ensureTakeoverAndComposerReady(1800);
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
  composer.focus();
  await writeTextIntoComposer(composer, GREETING);

  // Espera breve de 80ms para estabilización del texto en el DOM
  await new Promise(r => setTimeout(r, 80));

  // 5. Disparar el envío físico de forma única y controlada
  sent = await triggerMessageSend(composer);

  if (sent && cIdStr) {
    sentGreetingConversationIds.add(cIdStr);
  }

  // 6. Asignar la conversación formalmente a Daniela Tacuri en el DOM
  assigned = await assignConversationToMe();

  const ok = sent;
  console.log(`🏁 [FlashApartador] Resultado final DOM: Sent=${sent}, Assigned=${assigned}, OK=${ok}`);
  return { ok, sent, assigned };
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

  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'radar-flash-hud';
    hud.className = 'radar-flash-hud';

    const iconRadio = window.RadarIcons?.render('radio', 13, 'radar-icon-pulse') || '';
    const iconList = window.RadarIcons?.render('list', 13) || '';
    const iconStop = window.RadarIcons?.render('stopCircle', 13) || '';
    const iconUser = window.RadarIcons?.render('user', 11) || '';
    const iconEdit = window.RadarIcons?.render('edit', 10) || '';
    const iconCrown = window.RadarIcons?.render('crown', 12) || '';
    const elapsedStr = formatFlashElapsedTime(flashApartadorState.startTime ? (Date.now() - flashApartadorState.startTime) : 0);
    const opName = (typeof getRadarOperatorName === 'function' && getRadarOperatorName()) || 'Operador';
    const isAdminVer = typeof isRadarAdminEdition === 'function' && isRadarAdminEdition();

    hud.innerHTML = `
      <div class="radar-flash-header">
        <div class="radar-flash-title-wrap">
          <span class="radar-flash-pulsing-dot"></span>
          <span class="radar-flash-title">${iconRadio} RespondRadar Flash</span>
        </div>
        <span class="radar-flash-running-badge">
          ACTIVO <span class="radar-flash-timer" id="radar-flash-timer">${elapsedStr}</span>
        </span>
      </div>
      <div class="radar-flash-operator-bar" id="radar-flash-operator-bar">
        <span class="radar-operator-chip" id="radar-hud-operator-chip" title="Clic para cambiar tu nombre de operador">
          ${iconUser} <span id="radar-hud-operator-name">${escapeHtml(opName)}</span> ${iconEdit}
        </span>
        ${isAdminVer ? `
          <button type="button" id="radar-hud-admin-btn" class="radar-hud-admin-pill" title="Abrir Panel de Administrador (Control de Turnos y Estadísticas)">
            ${iconCrown} <span>Admin</span>
          </button>
        ` : ''}
      </div>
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

    hud.querySelector('#radar-flash-view-list-btn')?.addEventListener('click', () => {
      showApartadosSummaryModal();
    });

    hud.querySelector('#radar-flash-stop-btn')?.addEventListener('click', () => {
      stopFlashApartador();
    });

    document.body.appendChild(hud);
  }

  // Actualizaciones in-place sin destruir el DOM ni causar reflows
  const statusEl = hud.querySelector('#radar-flash-status-msg');
  if (statusEl) {
    const rawText = flashApartadorState.statusText || 'Monitoreando leads en tiempo real';
    const isScanning = /escaneando|esperando/i.test(rawText);
    const isCandidate = /candidato|verificando/i.test(rawText);
    const isSuccess = /capturado|apartado|éxito/i.test(rawText);
    const isError = /error|falló/i.test(rawText);

    let iconName = 'radio';
    let iconClass = 'radar-status-icon-svg';
    if (isScanning) {
      iconName = 'eye';
      iconClass = 'radar-status-icon-svg icon-eye-pulse';
    } else if (isCandidate || isSuccess) {
      iconName = 'zap';
      iconClass = 'radar-status-icon-svg icon-zap-glow';
    } else if (isError) {
      iconName = 'alertCircle';
      iconClass = 'radar-status-icon-svg icon-error';
    }

    const iconSvg = window.RadarIcons?.render(iconName, 13, iconClass) || '';
    const cleanText = rawText.replace(/^[👁️⚡⚠️🛑\s]+/, '').replace(/[👁️⚡]/g, '').trim();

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
    const zapIcon = window.RadarIcons?.render('zap', 11, 'radar-icon-speed') || '';
    if (flashApartadorState.lastDurationMs) {
      const cleanMs = String(flashApartadorState.lastDurationMs).replace(/ms/gi, '');
      speedValEl.innerHTML = `${zapIcon} <span>${cleanMs}ms</span>`;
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
              console.log(`🚀 [FlashApartador TURBO] ¡Candidato prioritario de Socket ${pId} localizado en el DOM!`);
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
    // Si en el chat activo en pantalla el Sales Agent intenta tomar el control o aparece Takeover, neutralizar al bot
    // 🔒 REGLA ESTRICTA: JAMÁS pulsar Asumir si el chat abierto es una conversación cerrada previamente o auto-close
    const activeTakeoverBtn = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
    if (activeTakeoverBtn && (Date.now() - lastGlobalScanTakeoverClickTime > 1500)) {
      const cur = parseCurrentUrl();
      const cIdStr = cur.conversationId ? String(cur.conversationId) : null;
      if (isOpenChatClosedConversation()) {
        lastGlobalScanTakeoverClickTime = Date.now();
        if (cIdStr) flashApartadorState.processedIds.add(cIdStr);
        console.log(`🛡️ [FlashApartador Scan] Chat abierto ${cIdStr || ''} es conversación cerrada previa / auto-close. PROHIBIDO pulsar Asumir o asignar.`);
      } else if (cIdStr && (sentGreetingConversationIds.has(cIdStr) || countedApartadosIds.has(cIdStr) || isKingTriggerText(getActiveConversationLastLeadMessage() || ''))) {
        lastGlobalScanTakeoverClickTime = Date.now();
        console.log(`🛡️ [FlashApartador Scan] Botón Takeover detectado en chat abierto ${cIdStr}. Neutralizando bot...`);
        clickElementByCoordinates(activeTakeoverBtn);
        triggerRadixClick(activeTakeoverBtn);
        if (typeof activeTakeoverBtn.click === 'function') activeTakeoverBtn.click();
        window.dispatchEvent(new CustomEvent('RADAR_CLICK_TAKEOVER_MAIN'));
      }
    }

    if (targetCard && targetInfo) {
      let targetCId = String(targetInfo.conversationId);
      const targetNameLower = (targetInfo.name || '').toLowerCase().trim();

      // 🛡️ CANDADO ANTI-DOBLE: Si ya fue apartado por Modo Turbo API (por ID o por Nombre) o ya recibió saludo, JAMÁS procesar en DOM
      if (
        sentGreetingConversationIds.has(targetCId) ||
        flashApartadorState.processedIds.has(targetCId) ||
        (targetNameLower && lockedTurboNames.has(targetNameLower))
      ) {
        console.log(`🛡️ [FlashApartador Anti-Doble] Conversación ${targetCId} (${targetInfo.name}) ya fue apartada por Modo Turbo API. Ignorando escaneo DOM.`);
        flashApartadorState.priorityCandidateId = null;
        return;
      }

      flashApartadorState.priorityCandidateId = null;
      flashApartadorState.isProcessingCandidate = true;
      flashApartadorState.statusText = `Abriendo chat de ${targetInfo.name}...`;
      renderFlashApartadorHUD();

      console.log(`🎯 [FlashApartador TURBO] Candidato King detectado: "${targetInfo.name}" (${targetInfo.conversationId}).`);

      try {
        // 1. Abrir la tarjeta simultáneamente con simulación completa de eventos
        openInboxCard(targetCard);

        // 2. Esperar ultra-rápido a que Respond.io cambie la URL o monte el chat (tolerancia ampliada hasta 1200ms)
        let navigated = false;
        const targetName = (targetInfo.name || '').toLowerCase().trim();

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

        // Esperar a que el chat monte sus mensajes reactivamente en el DOM central (evitar evaluar chat anterior)
        for (let m = 0; m < 15; m++) {
          const pane = document.querySelector('[data-pw="conversation-messages-list"], [class*="conversation-view"] [class*="scroll"], [class*="chat-messages"], .v-virtual-scroll');
          if (pane) {
            const hasSkeletons = !!pane.querySelector('.v-skeleton-loader, [class*="skeleton"]');
            const items = pane.querySelectorAll('[id^="message-item-"], [class*="message-item"], [data-pw*="message-item"], [data-pw*="event"], [class*="event"], .messenger-event-row');
            if (!hasSkeletons && items.length > 0) {
              break;
            }
          }
          await new Promise(r => setTimeout(r, 25));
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
          console.log(`⏩ [FlashApartador] Omitido: Conversación cerrada previa, historial previo o compañero detectado en ${targetInfo.name}.`);
          lastOmissionTime = Date.now();
          flashApartadorState.skippedCount++;
          flashApartadorState.processedIds.add(targetCId);
          if (targetInfo.conversationId) flashApartadorState.processedIds.add(String(targetInfo.conversationId));
          flashApartadorState.statusText = `⏩ Omitido ${targetInfo.name} (cerrado / historial)`;
          renderFlashApartadorHUD();
          flashApartadorState.isProcessingCandidate = false;

          if (flashApartadorState.active) {
            flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 100);
          }
          return;
        }

        // 4.1 CANDADO DE SEGURIDAD ESTRICTO: Confirmar en el DOM del chat abierto que el mensaje ENTRANTE del lead es REALMENTE un King
        // (NUNCA evaluar chatPaneText completo para evitar falsos positivos con pitches salientes de compañeros que mencionen FXKING/hfm/oro)
        const chatLeadMsg = getActiveConversationLastLeadMessage() || '';
        const isKingInChat = isKingTriggerText(chatLeadMsg) ||
          (targetInfo.snippet && !targetInfo.isOutgoingArrow && isKingTriggerText(targetInfo.snippet));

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

        // 5. Pulsar "Asumir" si el Sales Agent está activo de inmediato
        const earlyAsumir = findAsumirButton();
        if (earlyAsumir) {
          clickElementByCoordinates(earlyAsumir);
          triggerRadixClick(earlyAsumir);
          triggerPointerClick(earlyAsumir);
          if (typeof earlyAsumir.click === 'function') earlyAsumir.click();
          window.dispatchEvent(new CustomEvent('RADAR_CLICK_TAKEOVER_MAIN'));
        }

        flashApartadorState.statusText = `🚀 Apartando y asignando a Daniela Tacuri...`;
        renderFlashApartadorHUD();

        // 🛡️ SEGUNDO CANDADO ANTI-DOBLE ENVÍO: Si el saludo ya fue enviado por Modo Turbo API en RAM mientras navegaba
        if (sentGreetingConversationIds.has(targetCId)) {
          console.log(`🛡️ [FlashApartador Anti-Doble] Conversación ${targetCId} ya recibió saludo por Turbo API. Abortando saludo doble en DOM.`);
          flashApartadorState.isProcessingCandidate = false;
          return;
        }

        // 6. Ejecución Mandatoria en DOM: Takeover de Sales Agent + Saludo Único en Editor Quill (Anti-Doble Envío)
        const tDomStart = performance.now();
        const domResult = await sendFlashKingGreeting(targetInfo.conversationId);
        const resultOk = domResult && domResult.ok && domResult.sent;
        const domMs = Math.round(performance.now() - tDomStart);
        const domMsText = `${domMs}ms`;

        // Refuerzo de asignación por API en segundo plano (SOLO asignación limpia, NUNCA enviar mensaje doble)
        try {
          window.dispatchEvent(new CustomEvent('RADAR_FORCE_REASSIGN', {
            detail: {
              conversationId: targetInfo.conversationId,
              spaceId: (typeof apiSessionState !== 'undefined' && apiSessionState?.spaceId) ? apiSessionState.spaceId : '384258'
            }
          }));
        } catch (e) { }

        if (resultOk) {
          if (!countedApartadosIds.has(targetCId)) {
            countedApartadosIds.add(targetCId);
            flashApartadorState.apartadosCount++;
          }
          flashApartadorState.lastDurationMs = domMsText;
          flashApartadorState.lastLeadName = targetInfo.name;
          flashApartadorState.statusText = `Apartado en ${domMsText} · ${targetInfo.name}`;
          recordLeadApartado({
            id: targetCId,
            name: targetInfo.name,
            text: targetInfo.snippet || 'King',
            channel: 'instagram',
            source: `DOM Takeover (${domMsText})`,
            duration: domMsText
          });
          renderFlashApartadorHUD();
          playSalesAlertSound();
          if (typeof showCrawlProgressToast === 'function') {
            showCrawlProgressToast(`${targetInfo.name} apartado en ${domMsText} (Total: ${flashApartadorState.apartadosCount})`);
          }

          // 🛡️ Guardián Anti-Workflow DOM Activo (4.5 segundos)
          // Si el bot de Respond.io ("Workflow fxking nuevos leads IA") termina después de nuestro saludo
          // y reasigna a Sales agent o hace aparecer "Asumir" / "Sales is typing", lo neutralizamos al instante
          startDomAntiWorkflowWatchdog(targetCId);
        } else {
          console.warn(`⚠️ [FlashApartador] No se pudo enviar el saludo a ${targetInfo.name}. Permitiendo reintento...`);
          // Remover de processedIds para permitir que el escáner reintente en el siguiente ciclo
          flashApartadorState.processedIds.delete(targetCId);
          flashApartadorState.statusText = `⚠️ No se pudo enviar saludo a ${targetInfo.name}`;
          renderFlashApartadorHUD();
        }
      } catch (err) {
        console.error('❌ [FlashApartador] Error crítico durante procesamiento de candidato:', err);
        flashApartadorState.statusText = `⚠️ Error en ${targetInfo.name}: ${err.message || 'desconocido'}`;
        renderFlashApartadorHUD();
      }

      await new Promise(r => setTimeout(r, 60));
      flashApartadorState.isProcessingCandidate = false;

      if (flashApartadorState.active) {
        flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 120);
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

      // 1. Si apareció el botón Asumir (Takeover), pulsarlo con debounce de 1500ms
      const takeoverBtn = typeof findAsumirButton === 'function' ? findAsumirButton() : null;
      if (takeoverBtn && (Date.now() - lastWatchdogTakeoverClickTime > 1500)) {
        lastWatchdogTakeoverClickTime = Date.now();
        console.log(`🛡️ [Anti-Workflow Watchdog] ¡Botón Asumir detectado (+${elapsed}ms)! Neutralizando bot...`);
        clickElementByCoordinates(takeoverBtn);
        triggerRadixClick(takeoverBtn);
        if (typeof takeoverBtn.click === 'function') takeoverBtn.click();
        window.dispatchEvent(new CustomEvent('RADAR_CLICK_TAKEOVER_MAIN'));
      }

      // 2. Si el cesionario en cabecera se convirtió en Sales Agent, re-afirmar silenciosamente por API con debounce de 2000ms
      const assignee = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
      if (assignee && assignee.isSalesAgent && (Date.now() - lastWatchdogReassignDispatch > 2000)) {
        lastWatchdogReassignDispatch = Date.now();
        console.log(`🛡️ [Anti-Workflow Watchdog] Sales Agent detectado en cesionario (+${elapsed}ms). Re-afirmando a Daniela vía API silenciosa...`);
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
// Sistema de Control de Turnos en Tiempo Real, Solicitudes y Panel Admin (Firebase)
// -------------------------------------------------------------------------

const RADAR_FIREBASE_DB_URL = 'https://respond-radar-default-rtdb.firebaseio.com';
const RADAR_HEARTBEAT_INTERVAL_MS = 7000;
const RADAR_HUB_POLL_INTERVAL_MS = 2800;
const RADAR_LOCK_TTL_MS = 24000; // Si un usuario se desconecta >24s sin heartbeat, el candado expira solo
const RADAR_ESCALATE_TO_ADMIN_MS = 15000; // Si el usuario activo no responde en 15s, se escala al Admin

let currentCloudSessionId = null;
let radarHeartbeatTimer = null;
let radarHubPollTimer = null;
let pendingMyTurnRequestId = null;
let lastNotifiedTurnRequestId = null;
let lastNotifiedAdminEscalationId = null;
let lastProcessedAdminCmdId = null;
let lastNotifiedRejectionId = null;
let isStartingFlashLockCheck = false;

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
    const saved = (localStorage.getItem('__radar_operator_name') || '').trim();
    if (saved) return saved;
  } catch (e) { }
  return '';
}

function setRadarOperatorName(newName) {
  const clean = String(newName || '').trim();
  if (!clean) return;
  try {
    localStorage.setItem('__radar_operator_name', clean);
    if (typeof safeStorageSet === 'function') {
      safeStorageSet({ radarOperatorName: clean });
    }
  } catch (e) { }
  const hudNameEl = document.getElementById('radar-hud-operator-name');
  if (hudNameEl) hudNameEl.textContent = clean;
  registerOperatorProfileInFirebase(clean);
}

async function firebaseReq(path, method = 'GET', bodyObj = null) {
  try {
    const cleanPath = String(path || '').replace(/^\/+/, '');
    const url = `${RADAR_FIREBASE_DB_URL}/${cleanPath}.json`;
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store'
    };
    if (bodyObj !== null && method !== 'GET' && method !== 'DELETE') {
      opts.body = JSON.stringify(bodyObj);
    }
    const res = await fetch(url, opts);
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    console.warn('⚠️ [RespondRadar Firebase] Error de red:', e.message);
    return null;
  }
}

async function registerOperatorProfileInFirebase(opName) {
  const name = opName || getRadarOperatorName();
  if (!name) return;
  const uKey = normalizeRadarUserKey(name);
  const existing = await firebaseReq(`radar_hub/users/${uKey}`, 'GET');
  const now = Date.now();
  await firebaseReq(`radar_hub/users/${uKey}`, 'PATCH', {
    userKey: uKey,
    userName: name,
    clientId: getRadarClientId(),
    isAdmin: isRadarAdminEdition(),
    totalSessions: existing?.totalSessions || 0,
    totalLeads: existing?.totalLeads || 0,
    lastSeen: now
  });
}

async function claimFirebaseTurnAndStartSession(opName) {
  const userKey = normalizeRadarUserKey(opName);
  const clientId = getRadarClientId();
  const now = Date.now();
  const sessionId = `sess_${now}_${Math.random().toString(36).slice(2, 6)}`;
  currentCloudSessionId = sessionId;

  const userProfile = (await firebaseReq(`radar_hub/users/${userKey}`, 'GET')) || {};
  const nextTotalSessions = (Number(userProfile.totalSessions) || 0) + 1;

  const lockPayload = {
    active: true,
    userKey,
    userName: opName,
    clientId,
    sessionId,
    startedAt: now,
    lastHeartbeat: now,
    leadsInSession: 0
  };

  const sessionPayload = {
    sessionId,
    userKey,
    userName: opName,
    startedAt: now,
    lastUpdatedAt: now,
    endedAt: null,
    status: 'active',
    leadsCount: 0,
    leads: []
  };

  await Promise.all([
    firebaseReq('radar_hub/activeLock', 'PUT', lockPayload),
    firebaseReq(`radar_hub/users/${userKey}`, 'PATCH', {
      userKey,
      userName: opName,
      clientId,
      isAdmin: isRadarAdminEdition(),
      totalSessions: nextTotalSessions,
      totalLeads: Number(userProfile.totalLeads) || 0,
      isCurrentlyActive: true,
      currentSessionId: sessionId,
      lastSeen: now
    }),
    firebaseReq(`radar_hub/users/${userKey}/sessions/${sessionId}`, 'PUT', sessionPayload)
  ]);

  startFirebaseHeartbeatLoop();
}

function startFirebaseHeartbeatLoop() {
  if (radarHeartbeatTimer) clearInterval(radarHeartbeatTimer);
  radarHeartbeatTimer = setInterval(async () => {
    if (!flashApartadorState.active) {
      clearInterval(radarHeartbeatTimer);
      radarHeartbeatTimer = null;
      return;
    }
    const opName = getRadarOperatorName() || 'Operador';
    const userKey = normalizeRadarUserKey(opName);
    const now = Date.now();
    await firebaseReq('radar_hub/activeLock', 'PATCH', {
      lastHeartbeat: now,
      leadsInSession: flashApartadorState.apartadosCount || 0
    });
    if (currentCloudSessionId) {
      await firebaseReq(`radar_hub/users/${userKey}/sessions/${currentCloudSessionId}`, 'PATCH', {
        lastUpdatedAt: now,
        leadsCount: flashApartadorState.apartadosCount || 0
      });
    }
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
  const now = Date.now();
  const sessId = currentCloudSessionId;
  currentCloudSessionId = null;

  try {
    const currentLock = await firebaseReq('radar_hub/activeLock', 'GET');
    if (currentLock && currentLock.clientId === myClientId) {
      await firebaseReq('radar_hub/activeLock', 'PUT', {
        active: false,
        userKey: '',
        userName: '',
        clientId: '',
        sessionId: '',
        startedAt: 0,
        lastHeartbeat: now,
        leadsInSession: 0
      });
    }
    if (userKey) {
      await firebaseReq(`radar_hub/users/${userKey}`, 'PATCH', {
        isCurrentlyActive: false,
        currentSessionId: null,
        lastSeen: now
      });
      if (sessId) {
        await firebaseReq(`radar_hub/users/${userKey}/sessions/${sessId}`, 'PATCH', {
          endedAt: now,
          lastUpdatedAt: now,
          status: reason,
          leadsCount: flashApartadorState.apartadosCount || 0
        });
      }
    }
  } catch (e) { }
}

async function syncCapturedLeadToFirebase(record) {
  if (!record || !record.id) return;
  const opName = getRadarOperatorName() || (isRadarAdminEdition() ? 'Daniela (Admin)' : 'Operador');
  const userKey = normalizeRadarUserKey(opName);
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

    await Promise.all([
      firebaseReq(`radar_hub/users/${userKey}`, 'PATCH', {
        userKey,
        userName: opName,
        totalLeads: nextTotalLeads,
        lastSeen: now
      }),
      firebaseReq(`radar_hub/users/${userKey}/sessions/${sessId}`, 'PATCH', {
        sessionId: sessId,
        userKey,
        userName: opName,
        lastUpdatedAt: now,
        leadsCount: compactList.length,
        leads: compactList
      }),
      firebaseReq('radar_hub/activeLock', 'PATCH', {
        lastHeartbeat: now,
        leadsInSession: compactList.length
      })
    ]);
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
  const currentName = getRadarOperatorName() || (isRadarAdminEdition() ? 'Daniela' : '');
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
          Ingresa tu nombre para sincronizar los turnos del equipo en tiempo real, evitar choques con compañeros y registrar tus leads de la sesión:
        </p>
        <input
          type="text"
          id="radar-opname-input"
          value="${escapeHtml(currentName)}"
          placeholder="Ej: Diego, Daniela, Carlos..."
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

function showRadarTurnBusyModal(activeLock, existingRequest = null) {
  document.getElementById('radar-turn-busy-modal')?.remove();

  const holderName = activeLock?.userName || 'Un compañero';
  const elapsedMs = activeLock?.startedAt ? Math.max(0, Date.now() - activeLock.startedAt) : 0;
  const elapsedFormatted = formatFlashElapsedTime(elapsedMs);
  const leadsInSess = Number(activeLock?.leadsInSession) || 0;
  const myName = getRadarOperatorName() || 'Operador';
  const myClientId = getRadarClientId();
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

  const isMyRequestPending = existingRequest && existingRequest.status === 'pending' && existingRequest.requesterClientId === myClientId;
  const isMyRequestRejected = existingRequest && existingRequest.status === 'rejected' && ((existingRequest.requesterClientId === myClientId) || (myKey && existingRequest.requesterKey === myKey)) && (Date.now() - (existingRequest.handledAt || 0) < 60000);

  let initialStatusDesc = `Para evitar que los bots choquen o se reasignen leads entre sí, solo 1 persona puede tenerlo encendido a la vez. Puedes solicitarle el turno a <strong>${escapeHtml(holderName)}</strong>:`;
  if (isMyRequestPending) {
    initialStatusDesc = `Ya enviaste una solicitud a <strong>${escapeHtml(holderName)}</strong>. Si no responde en 15 segundos, el Administrador recibirá la alerta para cederte el turno.`;
  } else if (isMyRequestRejected) {
    initialStatusDesc = `<span style="color: #fca5a5;">❌ <strong>${escapeHtml(existingRequest.handledBy || holderName)}</strong> seguirá ocupando el bot por ahora (solicitud rechazada).</span>`;
  }

  modal.innerHTML = `
    <div class="radar-apartados-modal-window" style="max-width: 460px;">
      <div class="radar-apartados-modal-header">
        <div class="radar-apartados-modal-title">
          ${iconLock}
          <span>Auto-Apartador en Uso</span>
          <span class="radar-apartados-badge" style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border-color: rgba(245, 158, 11, 0.35);">OCUPADO</span>
        </div>
        <button type="button" class="radar-apartados-close-btn" id="radar-busy-close">${iconClose}</button>
      </div>
      <div style="padding: 18px 20px;">
        <div style="background: rgba(30, 41, 59, 0.75); border: 1px solid rgba(245, 158, 11, 0.3); border-radius: 11px; padding: 14px 16px; margin-bottom: 14px;">
          <div style="font-size: 15px; font-weight: 700; color: #f8fafc; margin-bottom: 8px; display: flex; align-items: center; gap: 8px;">
            <span style="width: 9px; height: 9px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; display: inline-block; flex-shrink: 0;"></span>
            <span>${escapeHtml(holderName)} está corriendo el bot ahora mismo</span>
          </div>
          <div style="font-size: 12.5px; color: #94a3b8; display: flex; gap: 16px; flex-wrap: wrap;">
            <span style="display: inline-flex; align-items: center; gap: 5px;">${iconClock} Tiempo activo: <strong style="color: #e2e8f0;">${elapsedFormatted}</strong></span>
            <span style="display: inline-flex; align-items: center; gap: 5px; color: #38bdf8;">${iconZap} <span style="color: #94a3b8;">Leads en su sesión:</span> <strong style="color: #38bdf8;">${leadsInSess} leads</strong></span>
          </div>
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

  const reqBtn = modal.querySelector('#radar-busy-request-btn');
  const descEl = modal.querySelector('#radar-busy-status-desc');

  reqBtn?.addEventListener('click', async () => {
    reqBtn.disabled = true;
    reqBtn.innerHTML = `${iconClock} <span>Enviando solicitud a ${escapeHtml(holderName)}...</span>`;
    const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    pendingMyTurnRequestId = reqId;
    const payload = {
      id: reqId,
      requesterKey: normalizeRadarUserKey(myName),
      requesterName: myName,
      requesterClientId: myClientId,
      currentHolderName: holderName,
      currentHolderClientId: activeLock?.clientId || '',
      requestedAt: Date.now(),
      status: 'pending',
      escalatedToAdmin: false,
      handledBy: null
    };
    await firebaseReq('radar_hub/turnRequest', 'PUT', payload);
    if (descEl) {
      descEl.innerHTML = `Solicitud enviada a <strong>${escapeHtml(holderName)}</strong>. Si no responde en <strong>15 segundos</strong>, se notificará automáticamente al Administrador para que te ceda el turno.`;
    }
    reqBtn.innerHTML = `${iconClock} <span>Esperando respuesta de ${escapeHtml(holderName)} (15s)...</span>`;

    setTimeout(async () => {
      const checkReq = await firebaseReq('radar_hub/turnRequest', 'GET');
      if (checkReq && checkReq.id === reqId && checkReq.status === 'pending' && !checkReq.escalatedToAdmin) {
        await firebaseReq('radar_hub/turnRequest', 'PATCH', {
          escalatedToAdmin: true,
          escalatedAt: Date.now(),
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
      targetUserName: holderName,
      grantToClientId: myClientId,
      grantToUserName: myName
    });
    startFlashApartador(true);
  });

  modal.querySelector('#radar-busy-admin-stop-btn')?.addEventListener('click', async () => {
    await executeAdminGrantOrStop({
      action: 'FORCE_STOP',
      targetClientId: activeLock?.clientId || '',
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

  if (lastNotifiedTurnRequestId !== turnReq.id) {
    lastNotifiedTurnRequestId = turnReq.id;
    try { playSalesAlertSound(); } catch (e) { }
  }

  const iconBell = window.RadarIcons?.render('bell', 13) || '';
  const iconCheck = window.RadarIcons?.render('check', 12) || '';
  const iconX = window.RadarIcons?.render('x', 12) || '';

  const requesterName = turnReq.requesterName || 'Un compañero';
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
    approvedForName: turnReq.requesterName,
    handledBy: myName,
    handledAt: Date.now()
  });
  showTransientRadarToast(`Turno cedido a ${turnReq.requesterName}`, 3200);
}

async function rejectTurnRequestAsOwner(turnReq) {
  if (!turnReq) return;
  const myName = getRadarOperatorName() || 'Operador';
  // Si el operador decide seguir ocupándolo, se marca como rejected y se notifica al solicitante
  await firebaseReq('radar_hub/turnRequest', 'PATCH', {
    status: 'rejected',
    handledBy: myName,
    handledAt: Date.now(),
    rejectionReason: `${myName} seguirá ocupando el bot por ahora`,
    escalatedToAdmin: true,
    escalationReason: `rejected_by_${myName}`
  });
  const slot = document.getElementById('radar-hud-turn-request-slot');
  if (slot) slot.innerHTML = '';
  showTransientRadarToast(`Solicitud rechazada. Continuarás ocupando el bot.`, 2800);
}

// Alerta Flotante Exclusiva para el Administrador cuando alguien pide turno o el activo no responde
function renderAdminEscalationBanner(turnReq, activeLock) {
  let banner = document.getElementById('radar-admin-escalation-banner');
  if (!isRadarAdminEdition() || !turnReq || turnReq.status !== 'pending') {
    if (banner) banner.remove();
    return;
  }

  const ageMs = Date.now() - (turnReq.requestedAt || 0);
  const shouldNotifyAdmin = turnReq.escalatedToAdmin || ageMs >= RADAR_ESCALATE_TO_ADMIN_MS;
  if (!shouldNotifyAdmin) {
    if (banner) banner.remove();
    return;
  }

  if (lastNotifiedAdminEscalationId !== turnReq.id) {
    lastNotifiedAdminEscalationId = turnReq.id;
    try { playSalesAlertSound(); } catch (e) { }
  }

  const reqName = turnReq.requesterName || 'Compañero';
  const holderName = activeLock?.active ? (activeLock.userName || turnReq.currentHolderName || 'Usuario') : 'Nadie';
  const reasonTxt = String(turnReq.escalationReason || '').startsWith('rejected')
    ? `${holderName} rechazó ceder el turno`
    : `${holderName} no ha respondido a la solicitud`;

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
      targetUserName: holderName,
      grantToClientId: turnReq.requesterClientId,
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
      targetUserName: holderName,
      turnRequestId: turnReq.id
    });
    showTransientRadarToast(`Bot de ${holderName} apagado por Admin`, 3200);
  });

  banner.querySelector('#radar-admin-open-panel-btn')?.addEventListener('click', () => {
    showRadarAdminControlModal();
  });
}

async function executeAdminGrantOrStop({ action, targetClientId, targetUserName, grantToClientId = '', grantToUserName = '', turnRequestId = null }) {
  const now = Date.now();
  const cmdId = `cmd_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const targetKey = targetUserName ? normalizeRadarUserKey(targetUserName) : '';

  // Si nosotros mismos somos el que estaba corriendo el bot y se lo damos a otro, apagar el nuestro
  if (flashApartadorState.active && targetClientId === getRadarClientId()) {
    await stopFlashApartador({ skipSummaryModal: true });
  }

  await firebaseReq('radar_hub/adminCommand', 'PUT', {
    id: cmdId,
    type: action, // 'FORCE_STOP' | 'GRANT_TURN'
    targetClientId: targetClientId || '',
    targetUserName: targetUserName || '',
    targetUserKey: targetKey,
    grantToClientId: grantToClientId || '',
    grantToUserName: grantToUserName || '',
    issuedAt: now
  });

  if (targetKey) {
    await firebaseReq(`radar_hub/users/${targetKey}`, 'PATCH', {
      isCurrentlyActive: false,
      lastSeen: now
    });
  }

  if (action === 'FORCE_STOP') {
    await firebaseReq('radar_hub/activeLock', 'PUT', {
      active: false,
      userKey: '',
      userName: '',
      clientId: '',
      sessionId: '',
      startedAt: 0,
      lastHeartbeat: now,
      leadsInSession: 0
    });
    if (turnRequestId) {
      await firebaseReq('radar_hub/turnRequest', 'PATCH', {
        status: 'closed_by_admin',
        handledBy: 'Admin',
        handledAt: now
      });
    }
  } else if (action === 'GRANT_TURN' && grantToUserName) {
    const newKey = normalizeRadarUserKey(grantToUserName);
    await firebaseReq('radar_hub/activeLock', 'PUT', {
      active: true,
      userKey: newKey,
      userName: grantToUserName,
      clientId: grantToClientId || '',
      sessionId: `sess_${now}`,
      startedAt: now,
      lastHeartbeat: now,
      leadsInSession: 0
    });
    await firebaseReq('radar_hub/turnRequest', 'PUT', {
      id: turnRequestId || `req_${now}`,
      requesterKey: newKey,
      requesterName: grantToUserName,
      requesterClientId: grantToClientId || '',
      status: 'approved',
      approvedForClientId: grantToClientId || '',
      approvedForName: grantToUserName,
      handledBy: 'Admin',
      handledAt: now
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
    const hub = (await firebaseReq('radar_hub', 'GET')) || {};
    const activeLock = hub.activeLock || {};
    const turnReq = hub.turnRequest || null;
    const usersMap = hub.users || {};
    const now = Date.now();
    const isLockAlive = !!(activeLock.active && activeLock.userName && (now - (activeLock.lastHeartbeat || 0) < RADAR_LOCK_TTL_MS));
    const myClientId = getRadarClientId();
    const myName = getRadarOperatorName() || 'Daniela (Admin)';

    const usersList = Object.values(usersMap).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));

    let activeBoxHtml = '';
    if (isLockAlive) {
      const elapsed = formatFlashElapsedTime(Math.max(0, now - (activeLock.startedAt || now)));
      activeBoxHtml = `
        <div style="background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 12px; padding: 14px 16px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #34d399; text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; gap: 7px;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; display: inline-block;"></span>
              <span>AUTO-APARTADOR EN USO AHORA MISMO</span>
            </div>
            <div style="font-size: 16px; font-weight: 700; color: #f8fafc; margin-top: 5px; display: flex; align-items: center; gap: 6px;">
              <span style="color: #38bdf8; display: inline-flex;">${iconUser}</span>
              <span>${escapeHtml(activeLock.userName)}</span>
            </div>
            <div style="font-size: 12px; color: #94a3b8; margin-top: 5px; display: flex; align-items: center; gap: 14px; flex-wrap: wrap;">
              <span style="display: inline-flex; align-items: center; gap: 4px;">${iconClock} Tiempo encendido: <strong style="color: #e2e8f0;">${elapsed}</strong></span>
              <span style="display: inline-flex; align-items: center; gap: 4px; color: #38bdf8;">${iconZap} <span style="color: #94a3b8;">Leads en esta sesión:</span> <strong style="color: #38bdf8;">${Number(activeLock.leadsInSession) || 0}</strong></span>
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
        <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 12px; padding: 14px 16px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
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

    let pendingReqHtml = '';
    if (turnReq && turnReq.status === 'pending') {
      const waitSec = Math.max(0, Math.floor((now - (turnReq.requestedAt || now)) / 1000));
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
          const isThisUserActive = isLockAlive && (activeLock.userKey === uKey || activeLock.clientId === u.clientId);
          const sessionsObj = u.sessions || {};
          const sessionsArr = Object.values(sessionsObj).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
          const totalSessionsCount = Math.max(Number(u.totalSessions) || 0, sessionsArr.length);
          const totalLeadsSum = sessionsArr.reduce((acc, s) => acc + (Number(s.leadsCount) || (Array.isArray(s.leads) ? s.leads.length : 0)), 0);
          const totalLeadsCount = Math.max(Number(u.totalLeads) || 0, totalLeadsSum);
          const lastSeenStr = u.lastSeen ? new Date(u.lastSeen).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

          const sessionsHtml = sessionsArr.length === 0
            ? `<div style="font-size: 12px; color: #64748b; padding: 6px 0;">Sin sesiones registradas aún.</div>`
            : sessionsArr.slice(0, 15).map((s, idx) => {
                const startStr = s.startedAt ? new Date(s.startedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
                const endMs = s.endedAt || s.lastUpdatedAt || s.startedAt || now;
                const durStr = s.startedAt ? formatFlashElapsedTime(Math.max(0, endMs - s.startedAt)) : '00:00';
                const lCount = Number(s.leadsCount) || (Array.isArray(s.leads) ? s.leads.length : 0);
                const leadsChips = Array.isArray(s.leads) && s.leads.length > 0
                  ? `<div style="display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px;">` +
                    s.leads.map(ld => `<span style="font-size: 11px; background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(56, 189, 248, 0.25); color: #bae6fd; padding: 2px 7px; border-radius: 6px;">${escapeHtml(ld.name || ld.id)} (${escapeHtml(ld.time || '')})</span>`).join('') +
                    `</div>`
                  : '';
                return `
                  <div style="padding: 8px 10px; background: rgba(15, 23, 42, 0.55); border-radius: 8px; border: 1px solid rgba(148, 163, 184, 0.14); margin-bottom: 6px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #e2e8f0;">
                      <span style="display: inline-flex; align-items: center; gap: 6px;"><span style="color: #94a3b8; display: inline-flex;">${iconCalendar}</span> <strong>Sesión #${sessionsArr.length - idx}</strong> · ${escapeHtml(startStr)} (Duración: ${durStr})</span>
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
                  <div style="display: flex; align-items: center; gap: 8px;">
                    <span style="font-size: 14.5px; font-weight: 700; color: #f8fafc;">${escapeHtml(u.userName || uKey)}</span>
                    ${isThisUserActive
                      ? `<span style="font-size: 10.5px; background: rgba(16, 185, 129, 0.2); color: #34d399; padding: 2px 8px; border-radius: 99px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px;"><span style="width: 6px; height: 6px; border-radius: 50%; background: #10b981; display: inline-block;"></span>USANDO EL BOT</span>`
                      : `<span style="font-size: 11px; color: #64748b;">Últ. actividad: ${escapeHtml(lastSeenStr)}</span>`}
                  </div>
                  <div style="display: flex; gap: 18px; margin-top: 6px; font-size: 12.5px; color: #cbd5e1; align-items: center;">
                    <span style="display: inline-flex; align-items: center; gap: 5px;"><span style="color: #94a3b8; display: inline-flex;">${iconFolder}</span> Sesiones totales: <strong style="color: #f8fafc;">${totalSessionsCount}</strong></span>
                    <span style="display: inline-flex; align-items: center; gap: 5px;"><span style="color: #38bdf8; display: inline-flex;">${iconZap}</span> Total leads apartados: <strong style="color: #38bdf8;">${totalLeadsCount}</strong></span>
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
              <div id="sess-box-${escapeHtml(uKey)}" style="display: none; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(148, 163, 184, 0.15);">
                ${sessionsHtml}
              </div>
            </div>
          `;
        }).join('');

    contentEl.innerHTML = `
      ${activeBoxHtml}
      ${pendingReqHtml}
      <div style="font-size: 12px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 10px; display: flex; align-items: center; gap: 6px;">
        <span style="color: #38bdf8; display: inline-flex;">${iconChart}</span>
        <span>Historial de Usuarios, Sesiones y Leads Capturados (${usersList.length} usuarios)</span>
      </div>
      <div>${usersRowsHtml}</div>
    `;

    contentEl.querySelector('#radar-admin-force-stop-current')?.addEventListener('click', async () => {
      const targetNm = activeLock.userName || '';
      await executeAdminGrantOrStop({
        action: 'FORCE_STOP',
        targetClientId: activeLock.clientId || '',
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
        targetUserName: activeLock.userName || '',
        grantToClientId: myClientId,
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
        targetUserName: activeLock.userName || turnReq.currentHolderName || '',
        grantToClientId: turnReq.requesterClientId,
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

// Bucle de sincronización en segundo plano con Firebase (detecta solicitudes, cesiones de turno y órdenes del Admin)
async function pollFirebaseTurnHub() {
  try {
    const hub = await firebaseReq('radar_hub', 'GET');
    if (!hub) return;

    const myClientId = getRadarClientId();
    const myName = getRadarOperatorName();
    const myKey = myName ? normalizeRadarUserKey(myName) : '';
    const activeLock = hub.activeLock || {};
    const turnReq = hub.turnRequest || null;
    const adminCmd = hub.adminCommand || null;
    const now = Date.now();

    // 1. Verificar comandos directos del Administrador (Apagado forzoso o cesión remota de turno)
    if (adminCmd && adminCmd.id && adminCmd.id !== lastProcessedAdminCmdId && (now - (adminCmd.issuedAt || 0) < 25000)) {
      const isTargetedAtMe =
        (adminCmd.targetClientId && adminCmd.targetClientId === myClientId) ||
        (myKey && adminCmd.targetUserName && normalizeRadarUserKey(adminCmd.targetUserName) === myKey);
      const isGrantedToMe =
        (adminCmd.grantToClientId && adminCmd.grantToClientId === myClientId) ||
        (myKey && adminCmd.grantToUserName && normalizeRadarUserKey(adminCmd.grantToUserName) === myKey);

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
        showTransientRadarToast(`¡El Administrador te concedió el turno! Iniciando Auto-Apartador...`, 3200);
        startFlashApartador(true);
        return;
      }
    }

    // 2. Si yo tengo el bot activo pero en Firebase el activeLock fue liberado por Admin o pasó a otra persona -> detener el mío
    if (flashApartadorState.active && (now - (flashApartadorState.startTime || 0) > 4000)) {
      if (
        activeLock.active &&
        activeLock.clientId &&
        activeLock.clientId !== myClientId &&
        (now - (activeLock.lastHeartbeat || 0) < RADAR_LOCK_TTL_MS)
      ) {
        await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: true });
        showTransientRadarToast(`Turno activo transferido a ${activeLock.userName}`, 3200);
        return;
      } else if (activeLock.active === false) {
        await stopFlashApartador({ fromRemoteAdmin: true, skipSummaryModal: true });
        showTransientRadarToast(`El Administrador detuvo tu Auto-Apartador`, 3200);
        return;
      }
    }

    // 3. Si yo tengo el bot activo, mostrar si algún compañero me está pidiendo el turno
    if (flashApartadorState.active) {
      if (turnReq && turnReq.status === 'pending' && turnReq.requesterClientId !== myClientId) {
        renderIncomingTurnRequestOnOwnerHud(turnReq);
        // Si pasaron 15s sin que yo responda, marcar escalado al Admin automáticamente
        if (!turnReq.escalatedToAdmin && (now - (turnReq.requestedAt || 0) >= RADAR_ESCALATE_TO_ADMIN_MS)) {
          await firebaseReq('radar_hub/turnRequest', 'PATCH', {
            escalatedToAdmin: true,
            escalatedAt: now,
            escalationReason: 'owner_timeout_15s'
          });
        }
      } else {
        renderIncomingTurnRequestOnOwnerHud(null);
      }
    }

    // 4. Si yo solicité el turno y acaba de ser aprobado (por el compañero o por el Admin), arrancar automáticamente
    if (
      !flashApartadorState.active &&
      turnReq &&
      turnReq.status === 'approved' &&
      (turnReq.approvedForClientId === myClientId || (pendingMyTurnRequestId && turnReq.id === pendingMyTurnRequestId)) &&
      (now - (turnReq.handledAt || turnReq.requestedAt || 0) < 30000)
    ) {
      pendingMyTurnRequestId = null;
      await firebaseReq('radar_hub/turnRequest', 'PATCH', { status: 'claimed' });
      document.getElementById('radar-turn-busy-modal')?.remove();
      try { playSalesAlertSound(); } catch (e) { }
      showTransientRadarToast(`¡${turnReq.handledBy || 'El compañero'} te cedió el turno! Auto-Apartador ACTIVO`, 3200);
      startFlashApartador(true);
      return;
    }

    // 4b. Si yo solicité el turno y fue rechazado porque el compañero seguirá ocupándolo:
    if (
      !flashApartadorState.active &&
      turnReq &&
      turnReq.status === 'rejected' &&
      ((turnReq.requesterClientId && turnReq.requesterClientId === myClientId) ||
       (pendingMyTurnRequestId && turnReq.id === pendingMyTurnRequestId) ||
       (myKey && turnReq.requesterKey === myKey)) &&
      turnReq.id !== lastNotifiedRejectionId &&
      (now - (turnReq.handledAt || turnReq.requestedAt || 0) < 45000)
    ) {
      lastNotifiedRejectionId = turnReq.id;
      pendingMyTurnRequestId = null;
      const rejecter = turnReq.handledBy || turnReq.currentHolderName || 'El compañero';
      const msg = `❌ ${rejecter} seguirá ocupando el bot por ahora (solicitud rechazada).`;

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

    // 5. Si esta es la Extensión del Administrador, vigilar solicitudes sin respuesta para mostrar alerta de control
    if (isRadarAdminEdition()) {
      renderAdminEscalationBanner(turnReq, activeLock);
    }
  } catch (e) { }
}

if (!radarHubPollTimer) {
  radarHubPollTimer = setInterval(pollFirebaseTurnHub, RADAR_HUB_POLL_INTERVAL_MS);
  setTimeout(() => {
    const savedOp = getRadarOperatorName();
    if (savedOp) registerOperatorProfileInFirebase(savedOp);
    pollFirebaseTurnHub();
  }, 1200);
}

// -------------------------------------------------------------------------
// Control de Ciclo de Vida: Iniciar, Detener y Alternar (Sincronizado con Firebase)
// -------------------------------------------------------------------------

async function startFlashApartador(bypassLockCheck = false) {
  if (flashApartadorState.active || isStartingFlashLockCheck) return;

  // 1. Verificar que el usuario haya ingresado su nombre de operador
  let opName = getRadarOperatorName();
  if (!opName) {
    if (isRadarAdminEdition()) {
      opName = 'Daniela (Admin)';
      setRadarOperatorName(opName);
    } else {
      showRadarOperatorNameModal((enteredName) => {
        if (enteredName) startFlashApartador(bypassLockCheck);
      });
      return;
    }
  }

  // 2. Comprobar en Firebase si otro compañero ya tiene encendido el Auto-Apartador
  isStartingFlashLockCheck = true;
  try {
    if (!bypassLockCheck) {
      const hub = await firebaseReq('radar_hub', 'GET');
      const activeLock = hub?.activeLock;
      const myClientId = getRadarClientId();
      const now = Date.now();

      if (
        activeLock &&
        activeLock.active &&
        activeLock.clientId &&
        activeLock.clientId !== myClientId &&
        (now - (activeLock.lastHeartbeat || 0) < RADAR_LOCK_TTL_MS)
      ) {
        isStartingFlashLockCheck = false;
        console.warn(`🔒 [RespondRadar Turnos] Bot en uso por "${activeLock.userName}". Mostrando modal de solicitud de turno.`);
        showRadarTurnBusyModal(activeLock, hub?.turnRequest || null);
        return;
      }
    }

    // 3. Reclamar el turno en Firebase e iniciar sesión en la nube
    await claimFirebaseTurnAndStartSession(opName);
  } catch (e) {
    console.warn('⚠️ [RespondRadar Turnos] Error al verificar turno en Firebase, iniciando en modo local:', e);
  } finally {
    isStartingFlashLockCheck = false;
  }

  flashApartadorState.active = true;
  flashApartadorState.startTime = Date.now();
  window.__radarFlashActive = true;
  try { sessionStorage.setItem('__radar_flash_active', 'true'); } catch (e) { }
  window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_ACTIVE', { detail: { active: true } }));

  flashApartadorState.apartadosCount = 0;
  flashApartadorState.apartadosList = [];
  countedApartadosIds.clear();
  flashApartadorState.scannedCount = 0;
  flashApartadorState.skippedCount = 0;
  flashApartadorState.statusText = `Radar activo (${opName}) · Esperando leads...`;
  flashApartadorState.processedIds.clear();
  flashApartadorState.isProcessingCandidate = false;

  renderFlashApartadorHUD();

  if (flashHudTimerInterval) clearInterval(flashHudTimerInterval);
  flashHudTimerInterval = setInterval(() => {
    const tEl = document.getElementById('radar-flash-timer');
    if (tEl && flashApartadorState.startTime && flashApartadorState.active) {
      tEl.textContent = formatFlashElapsedTime(Date.now() - flashApartadorState.startTime);
    }
  }, 1000);

  showTransientRadarToast(`Radar activo (${opName}) · Modo Turbo 0ms`, 2500);

  ensureTodosFolderActive(true);
  startFlashMutationObserver();
  flashApartadorState.timerId = setTimeout(runFlashApartadorStep, 50);
}

async function stopFlashApartador(options = {}) {
  if (!flashApartadorState.active) return;

  flashApartadorState.active = false;
  window.__radarFlashActive = false;
  try { sessionStorage.setItem('__radar_flash_active', 'false'); } catch (e) { }
  window.dispatchEvent(new CustomEvent('RADAR_SET_FLASH_ACTIVE', { detail: { active: false } }));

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
  if (!options?.fromRemoteAdmin) {
    releaseFirebaseTurnAndCloseSession('completed');
  } else {
    if (radarHeartbeatTimer) {
      clearInterval(radarHeartbeatTimer);
      radarHeartbeatTimer = null;
    }
    const opName = getRadarOperatorName();
    const userKey = opName ? normalizeRadarUserKey(opName) : null;
    const sessId = currentCloudSessionId;
    currentCloudSessionId = null;
    if (userKey && sessId) {
      firebaseReq(`radar_hub/users/${userKey}/sessions/${sessId}`, 'PATCH', {
        endedAt: Date.now(),
        lastUpdatedAt: Date.now(),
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

function toggleFlashApartador() {
  if (flashApartadorState.active) {
    stopFlashApartador();
  } else {
    startFlashApartador();
  }
}

window.RespondRadarShowAdminPanel = showRadarAdminControlModal;
window.RespondRadarSetOperatorName = showRadarOperatorNameModal;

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
    socketChannelMap.set(cId, {
      contactChannelId: detail.contactChannelId,
      channel: detail.channel
    });
  }

  // Si ya fue procesado o bloqueado por Turbo en RAM, JAMÁS mandar al DOM
  if (flashApartadorState.processedIds.has(cId) || sentGreetingConversationIds.has(cId)) return;

  // Si el apartador no está activo, ignorar
  if (!flashApartadorState.active) return;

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
          <button type="button" class="radar-apartados-action-btn btn-reassign" data-id="${escapeHtml(lead.id)}" title="Asegurar asignación a Daniela Tacuri">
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
          <span class="radar-sub-user">Daniela Tacuri</span>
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
    const textLines = list.map((l, i) => `${i + 1}. ${l.name} (${l.timeFormatted}) - https://app.respond.io/space/${spaceId}/inbox/${l.id}`).join('\n');
    const header = `📋 Resumen de Leads Apartados ("King") - Daniela Tacuri (${list.length} leads):\n`;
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
  if (e.key === 'Escape') {
    const summaryModal = document.getElementById('radar-apartados-summary-modal');
    if (summaryModal) {
      summaryModal.remove();
      return;
    }
    if (flashApartadorState.active) {
      stopFlashApartador();
    }
  }
});

window.RespondRadarStartFlashApartador = startFlashApartador;
window.RespondRadarStopFlashApartador = stopFlashApartador;
window.RespondRadarToggleFlashApartador = toggleFlashApartador;
window.RespondRadarShowApartadosSummary = showApartadosSummaryModal;


