// RespondRadar - Módulo 2: Interacciones con el DOM, Selectores y Eventos
// content/dom_utils.js

// -------------------------------------------------------------------------
// Disparadores de Eventos del Ratón, Teclado y Coordenadas
// -------------------------------------------------------------------------

// Disparar clics de puntero completos para asegurar que frameworks reactivos capturen el evento
function triggerPointerClick(el) {
  if (!el) return;
  try {
    const opts = { bubbles: true, cancelable: true, view: window };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new PointerEvent('pointerup', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.dispatchEvent(new MouseEvent('click', opts));
    if (typeof el.click === 'function') el.click();
  } catch (e) {
    if (typeof el.click === 'function') el.click();
  }
}

// Disparar atajo de teclado nativo de Respond.io: Ctrl + M (Cesionario)
function triggerCtrlMShortcut() {
  const init = {
    key: 'm',
    code: 'KeyM',
    keyCode: 77,
    which: 77,
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window
  };
  document.dispatchEvent(new KeyboardEvent('keydown', init));
  window.dispatchEvent(new KeyboardEvent('keydown', init));
}

// Disparar click compatible con Radix Vue y frameworks reactivos
function triggerRadixClick(el) {
  if (!el) return;
  const opts = {
    bubbles: true,
    cancelable: true,
    view: window,
    button: 0,
    buttons: 1,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true
  };
  try {
    el.focus?.();
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new PointerEvent('pointerup', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.dispatchEvent(new MouseEvent('click', opts));
    if (typeof el.click === 'function') el.click();
  } catch (e) {
    if (typeof el.click === 'function') el.click();
  }
}

// Calcular coordenadas exactas de un elemento y disparar secuencia completa de eventos de puntero/ratón
function clickElementByCoordinates(el) {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;

  const cx = Math.round(rect.left + rect.width / 2);
  const cy = Math.round(rect.top + rect.height / 2);

  const eventInit = {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX: cx,
    clientY: cy,
    screenX: window.screenX + cx,
    screenY: window.screenY + cy,
    pageX: window.scrollX + cx,
    pageY: window.scrollY + cy,
    button: 0,
    buttons: 1,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true
  };

  const atPoint = document.elementFromPoint(cx, cy);
  // BLINDAJE ESTRICTO: Solo aceptar atPoint si pertenece al propio elemento objetivo o es hijo de él.
  // Si atPoint es un elemento externo solapado (como el header o el switch de 'Sin responder'), NUNCA tocarlo.
  const isAtPointValid = atPoint && (atPoint === el || el.contains(atPoint));
  const safeAtPoint = isAtPointValid ? atPoint : null;
  const icon = el.querySelector('i, svg');

  const targets = [safeAtPoint, el, icon].filter(Boolean);
  const uniqueTargets = Array.from(new Set(targets));

  for (const t of uniqueTargets) {
    try {
      t.focus?.();
      t.dispatchEvent(new PointerEvent('pointerdown', eventInit));
      t.dispatchEvent(new MouseEvent('mousedown', eventInit));
      t.dispatchEvent(new PointerEvent('pointerup', eventInit));
      t.dispatchEvent(new MouseEvent('mouseup', eventInit));
      t.dispatchEvent(new MouseEvent('click', eventInit));
      if (typeof t.click === 'function') t.click();
    } catch (e) { }
  }

  return true;
}

// -------------------------------------------------------------------------
// Inspección y Selectores del DOM
// -------------------------------------------------------------------------

function buildUniqueSelector(el) {
  if (!el || el.nodeType !== Node.ELEMENT_NODE) return '';
  if (el.id) return `#${el.id}`;

  const pw = el.getAttribute('data-pw');
  if (pw) return `[data-pw="${pw}"]`;
  const testId = el.getAttribute('data-testid');
  if (testId) return `[data-testid="${testId}"]`;

  const tag = el.tagName.toLowerCase();
  const classes = Array.from(el.classList || []).filter(c => !c.startsWith('radar-') && !c.includes('active') && !c.includes('hover') && !c.includes('focus'));
  if (classes.length > 0) {
    const classSelector = `${tag}.${classes.slice(0, 2).join('.')}`;
    try {
      if (document.querySelectorAll(classSelector).length === 1) {
        return classSelector;
      }
    } catch (e) { }
  }

  const aria = el.getAttribute('aria-label');
  if (aria) return `${tag}[aria-label="${aria}"]`;

  if (el.parentElement) {
    const parentSel = buildUniqueSelector(el.parentElement);
    if (parentSel) {
      const idx = Array.from(el.parentElement.children).indexOf(el) + 1;
      return `${parentSel} > ${tag}:nth-child(${idx})`;
    }
  }

  return tag;
}

function isElementVisible(el) {
  if (!el) return false;
  try {
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0' && (el.offsetWidth > 0 || el.offsetHeight > 0);
  } catch (e) {
    return false;
  }
}

// Extraer Space ID y Conversation ID de la URL actual
function parseCurrentUrl() {
  const match = window.location.pathname.match(/\/space\/([^/]+)\/inbox\/([^/]+)/);
  if (match) {
    return {
      spaceId: match[1],
      conversationId: match[2]
    };
  }
  const spaceOnlyMatch = window.location.pathname.match(/\/space\/([^/]+)/);
  return {
    spaceId: spaceOnlyMatch ? spaceOnlyMatch[1] : null,
    conversationId: null
  };
}

// Helper: Selector ultra-robusto para el elemento de título de la tarjeta
function getCardTitleElement(card) {
  if (!card) return null;
  return card.querySelector('h6, [data-pw="conversation-name"], .conversation-list-item--title, [class*="convo-name"]')
    || card.querySelector('.dls-truncate')
    || card.querySelector('h5, h4');
}

// Helper: Selector para encontrar el chip o contenedor del Lifecycle Stage en la tarjeta
// (ej: "New Lead", "Assigned", "Process", "Follow-up", "Offer", "Booked", "Lost", "FU", etc.)
function getCardStageElement(card) {
  if (!card) return null;

  // 1. Chip específico de Lifecycle Stage en Respond.io (clase oficial)
  const lifecycleChip = card.querySelector('.lifecycle-variant, [class*="lifecycle-variant"], [class*="tag-lifecycle"], [class*="lifecycle"]');
  if (lifecycleChip) return lifecycleChip;

  // 2. Chip con etiqueta reconocida de Lifecycle Stage (flexible para cualquier etapa)
  const chips = card.querySelectorAll('.v-chip, [class*="v-chip"], [class*="chip"], [class*="tag"]');
  for (const chip of chips) {
    const text = (chip.textContent || '').trim().toLowerCase();
    if (
      text.includes('lead') ||
      text.includes('assigned') ||
      text.includes('process') ||
      text.includes('follow') ||
      text.includes('offer') ||
      text.includes('booked') ||
      text.includes('lost') ||
      text.includes('fu') ||
      text.includes('customer') ||
      text.includes('nuevo') ||
      text.includes('etapa') ||
      text.includes('stage')
    ) {
      return chip;
    }
  }

  // 3. Contenedor de la fila inferior de la tarjeta (donde se renderiza el stage y el avatar)
  const bottomRow = card.querySelector('[class*="pt-4"], [class*="justify-between"]:last-child, .dls\\:pt-4');
  if (bottomRow) {
    const anyChip = bottomRow.querySelector('.v-chip, [class*="v-chip"], [class*="chip"]');
    if (anyChip) return anyChip;
    const leftCol = bottomRow.querySelector('.dls\\:flex, [class*="flex"]:first-child');
    if (leftCol) return leftCol;
    return bottomRow;
  }

  return null;
}

// Helper: Extraer el nombre real y limpio del contacto de una tarjeta
function getCardContactName(card) {
  if (!card) return '';

  const titleEl = getCardTitleElement(card);
  if (titleEl) {
    const clone = titleEl.cloneNode(true);
    const badges = clone.querySelectorAll('.radar-chat-badge, [class*="chip"], [class*="badge"], [class*="assignee"]');
    badges.forEach(b => b.remove());
    let txt = clone.textContent.trim();
    txt = txt.replace(/\s*[🟢🔵🟣🟠🌸🩵💛⭐👤⏳👑\s]+(?:Dylan|Danny|Juan|Pz|Diego|Aracely|Yuquita|Yusabeth|Mío|Mine|Mio|Sales Agent).*$/i, '').trim();
    if (txt && !isDateString(txt) && !isTagOrRoleLine(txt)) {
      return txt;
    }
  }

  const avatarImg = card.querySelector('[class*="avatar"]:first-child img[alt], img[alt]');
  if (avatarImg && avatarImg.alt) {
    const alt = avatarImg.alt.trim();
    const isTeammate = /^(Dylan|Danny|Juan|Pz|Diego|Diego Tacuri|Daniela|Daniela Tacuri|Aracely|Yuquita|Yusabeth|Sales Agent)$/i.test(alt);
    const isService = /^(instagram|whatsapp|facebook|telegram|channel|avatar|icon)$/i.test(alt);
    if (alt.length > 1 && !isService && !isTeammate) {
      return alt;
    }
  }

  return '';
}

// Extraer el nombre del contacto activo del header, tarjeta seleccionada o document.title
function getActiveContactName() {
  const selectedCard = document.querySelector('a.conversation-list--item[selected="true"], [data-pw="link-convo-item"][selected="true"], .conversation-list--item[aria-selected="true"], a.conversation-list--item.dls-bg-bg-gray');
  if (selectedCard) {
    const name = getCardContactName(selectedCard);
    if (name && name !== 'Lead Seleccionado') {
      return name;
    }
  }

  const mainPane = document.querySelector('main, [class*="chat-pane"], [class*="conversation-view"]');
  if (mainPane) {
    const chatAvatars = mainPane.querySelectorAll('header img[alt], [class*="header"] img[alt], [data-pw*="contact"] img[alt]');
    for (const img of chatAvatars) {
      const alt = img.alt ? img.alt.trim() : '';
      if (alt.length > 1 && !/^(instagram|whatsapp|facebook|telegram|channel|avatar|icon)$/i.test(alt)) {
        if (!/daniela|diego|dylan|danny|aracely|juan|yuquita|yusabeth|pz|mizu/i.test(alt)) {
          return alt;
        }
      }
    }
  }

  const title = document.title || '';
  if (title.includes(' - ')) {
    const parts = title.split(' - ');
    const cand = parts[0].trim();
    if (cand.length > 1 && !cand.toLowerCase().includes('inbox') && !cand.toLowerCase().includes('respond')) {
      return cand;
    }
  }

  const detailsName = document.querySelector('[data-pw="contact-name"], [class*="contact-details"] h5, [class*="contact-details"] h6, [class*="contact-details"] [class*="name"]');
  if (detailsName && detailsName.innerText.trim()) {
    return detailsName.innerText.trim();
  }

  return 'Lead Seleccionado';
}

// Extraer ID único de conversación de la tarjeta o enlaces
function extractCardConversationId(card) {
  if (!card) return null;
  const dataId = card.getAttribute('data-id') || (card.dataset && card.dataset.id);
  if (dataId) return dataId;

  if (card.tagName === 'A' && card.href) {
    const match = card.href.match(/\/inbox\/([^/?#]+)/);
    if (match) return match[1];
  }

  const link = card.querySelector ? card.querySelector('a[href*="/inbox/"]') : null;
  if (link && link.href) {
    const match = link.href.match(/\/inbox\/([^/?#]+)/);
    if (match) return match[1];
  }
  const parent = card.closest ? card.closest('a[href*="/inbox/"], [data-id]') : null;
  if (parent) {
    return parent.getAttribute('data-id') || (parent.dataset && parent.dataset.id) || parent.href?.match(/\/inbox\/([^/?#]+)/)?.[1];
  }

  return null;
}

// Helper: Extraer hora o fecha formateada del texto de la tarjeta
function extractCardTime(text) {
  if (!text) return '';
  const dayMatch = text.match(/\b(?:domingo|s[aá]bado|sabado|viernes|jueves|mi[eé]rcoles|miercoles|martes|lunes|sunday|saturday|friday|thursday|wednesday|tuesday|monday)(?:\s*,?\s*\d{1,2}:\d{2}(?:\s*(?:AM|PM|am|pm))?)?\b/i);
  if (dayMatch) return dayMatch[0];

  const timeMatch = text.match(/\b\d{1,2}:\d{2}(?:\s*(?:AM|PM|am|pm))?\b/);
  if (timeMatch) return timeMatch[0];

  const relMatch = text.match(/\b(?:Ayer|Yesterday|Hoy|Today)(?:\s*,?\s*\d{1,2}:\d{2}(?:\s*(?:AM|PM|am|pm))?)?\b/i);
  if (relMatch) return relMatch[0];

  const calMatch = text.match(/\b(?:\d{1,2}\s+(?:oct|nov|dic|sep|ago|jul|jun|may|abr|mar|feb|ene)|(?:oct|nov|dic|sep|ago|jul|jun|may|abr|mar|feb|ene)\s+\d{1,2})\b/i);
  if (calMatch) return calMatch[0];

  const agoMatch = text.match(/\bhace\s*\d+\s*(?:d|días|dias|h|horas|m|min)\b/i);
  if (agoMatch) return agoMatch[0];

  return '';
}

/**
 * Determina si el timestamp de una tarjeta corresponde a un mensaje en tiempo real (< 15 minutos)
 * o si es de horas o días anteriores (Saturday, Yesterday, Tuesday, Oct 19, etc.) para evitar spam de notificaciones.
 * @param {string} timeText - Texto de tiempo de la tarjeta (ej: "Saturday", "10:25 AM", "Yesterday", "5m")
 * @returns {boolean} true si es reciente (< 15 min), false si es antiguo
 */
function isRecentMessageTimestamp(timeText) {
  if (!timeText) return false;
  const s = String(timeText).toLowerCase().trim();

  // 1. Fechas pasadas: ayer, semanas, días, meses o días de la semana
  if (
    s.includes('ayer') || s.includes('yesterday') ||
    (s.includes('hace') && (s.includes('d') || s.includes('sem'))) ||
    /\b\d+[dw]\b/.test(s) ||
    /\b(?:oct|nov|dic|ene|feb|mar|abr|may|jun|jul|ago|sep)\b/.test(s) ||
    /\b(?:lunes|martes|mi[eé]rcoles|miercoles|jueves|viernes|s[aá]bado|sabado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(s)
  ) {
    return false;
  }

  // 2. Horas relativas ("1h", "2h", "3 horas", etc.) -> Antiguo
  const hourMatch = s.match(/\b(\d+)\s*(?:h|horas?|hrs?)\b/);
  if (hourMatch) {
    return false;
  }

  // 3. Minutos relativos ("5m", "12 min")
  const minMatch = s.match(/\b(\d+)\s*(?:m|min|mins|minutos?)\b/);
  if (minMatch) {
    const m = parseInt(minMatch[1], 10);
    return m <= 15;
  }

  // 4. "Ahora", "just now", "hace un momento"
  if (s.includes('ahora') || s.includes('now') || s.includes('momento')) {
    return true;
  }

  // 5. Hora del día ("11:30 AM", "10:15", "14:20")
  const clockMatch = s.match(/\b(\d{1,2}):(\d{2})(?:\s*(am|pm))?\b/i);
  if (clockMatch) {
    let hour = parseInt(clockMatch[1], 10);
    const minute = parseInt(clockMatch[2], 10);
    const ampm = (clockMatch[3] || '').toLowerCase();

    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;

    const now = new Date();
    const msgDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0);

    const diffMinutes = (now.getTime() - msgDate.getTime()) / (1000 * 60);

    // Solo es reciente si ocurrió en los últimos 15 minutos de HOY
    return diffMinutes >= -1 && diffMinutes <= 15;
  }

  return false;
}

// Helper: Extraer el snippet real del mensaje (descartando nombres, fechas, tags y badges)
function extractCardSnippet(card, contactName, timeStr) {
  if (!card) return '';

  const directSelectors = [
    '[data-pw*="snippet"]',
    '[data-pw*="preview"]',
    '[data-pw*="message"]',
    '.conversation-list-item--message',
    '.conversation-list-item--snippet',
    '[class*="snippet"]',
    '[class*="convo-preview"]',
    '[class*="message-preview"]',
    '[class*="preview-text"]',
    '[class*="message-body"]'
  ];

  for (const sel of directSelectors) {
    const el = card.querySelector(sel);
    if (el) {
      const t = (el.innerText || el.textContent || '').replace(/^[↙↗\s]+/, '').trim();
      if (t && t.length > 1 && !isDateString(t) && !isTagOrRoleLine(t) && !isNameMatch(t, contactName)) {
        return t.slice(0, 120);
      }
    }
  }

  try {
    const clone = card.cloneNode(true);
    clone.querySelectorAll('h6, h5, h4, [data-pw="conversation-name"], .conversation-list-item--title, [class*="convo-name"]').forEach(e => e.remove());
    clone.querySelectorAll('time, [class*="time"], [class*="Time"], [data-pw*="time"], [class*="timestamp"]').forEach(e => e.remove());
    clone.querySelectorAll('[class*="badge"], [class*="Badge"], [class*="counter"], [class*="unread"], [class*="rounded-full"], .radar-chat-badge').forEach(e => e.remove());
    clone.querySelectorAll('[class*="chip"], [class*="tag"], [class*="status"], [class*="assignee"], [class*="user"]').forEach(e => e.remove());
    clone.querySelectorAll('img, svg, [class*="avatar"], [class*="channel"]').forEach(e => e.remove());

    const remainingLines = (clone.innerText || '').split('\n').map(l => l.trim()).filter(Boolean);
    for (const l of remainingLines) {
      const clean = l.replace(/^[↙↗\s]+/, '').trim();
      if (!clean || clean.length <= 1) continue;
      if (isDateString(clean) || isDateString(l)) continue;
      if (timeStr && (clean.toLowerCase() === timeStr.toLowerCase() || clean.toLowerCase().includes(timeStr.toLowerCase()) || timeStr.toLowerCase().includes(clean.toLowerCase()))) continue;
      if (isTagOrRoleLine(clean) || isTagOrRoleLine(l)) continue;
      if (/^\d{1,3}$/.test(clean)) continue;
      if (isNameMatch(clean, contactName)) continue;

      return clean.slice(0, 120);
    }
  } catch (e) { }

  const text = (card.innerText || '').trim();
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  for (const l of lines) {
    const cleanL = l.replace(/^[↙↗\s]+/, '').trim();
    if (!cleanL || cleanL.length <= 1) continue;

    if (isNameMatch(cleanL, contactName)) continue;
    if (isDateString(cleanL) || isDateString(l)) continue;
    if (timeStr && (cleanL.toLowerCase() === timeStr.toLowerCase() || cleanL.toLowerCase().includes(timeStr.toLowerCase()) || timeStr.toLowerCase().includes(cleanL.toLowerCase()))) continue;
    if (isTagOrRoleLine(cleanL) || isTagOrRoleLine(l)) continue;
    if (/^\d{1,3}$/.test(cleanL)) continue;

    return cleanL.slice(0, 120);
  }

  return '';
}

// Helper: Comprobar si la actividad/mensaje de un lead está dentro de la ventana de la jornada (12h)
function isCardActivityWithinWindow(card, maxMinutes = 720) {
  if (!card) return false;

  const timeEl = card.querySelector('time, [class*="time"], [class*="Time"], [data-pw*="time"], [class*="timestamp"]');
  if (timeEl) {
    const dt = timeEl.getAttribute('datetime') || timeEl.getAttribute('title') || timeEl.textContent || '';
    const mins = parseTimeMinutesAgo(dt);
    if (mins !== null) {
      return mins <= maxMinutes;
    }
  }

  const fullText = (card.textContent || '') + ' ' + (card.innerText || '');
  const mins = parseTimeMinutesAgo(fullText);
  if (mins !== null) {
    return mins <= maxMinutes;
  }

  const parent = card.parentElement;
  if (parent && parent.children) {
    const siblings = Array.from(parent.children);
    const idx = siblings.indexOf(card);
    if (idx >= 0 && idx < 2) {
      return true;
    }
  }

  return false;
}

// -------------------------------------------------------------------------
// Contenedores de Scroll de Chats y Bandeja
// -------------------------------------------------------------------------

// Localizador ultra-robusto del contenedor de scroll real de la lista de chats
function findActiveScrollContainer() {
  const cards = typeof getInboxCards === 'function' ? getInboxCards() : [];
  if (cards.length > 0) {
    const card = cards[Math.min(2, cards.length - 1)];
    let curr = card.parentElement;
    while (curr && curr !== document.body && curr !== document.documentElement) {
      const prev = curr.scrollTop;
      curr.scrollTop = prev + 5;
      if (curr.scrollTop > prev) {
        curr.scrollTop = prev;
        return curr;
      }
      const s = window.getComputedStyle(curr);
      if (/auto|scroll|overlay/.test(s.overflowY + s.overflow) && curr.clientHeight > 180) {
        return curr;
      }
      curr = curr.parentElement;
    }
  }

  const candidates = Array.from(document.querySelectorAll('*')).filter(el => {
    if (el.closest('#respond-radar-widget') || el.closest('#radar-dom-scan-modal') || el.closest('#radar-crawl-result-modal') || el.closest('#radar-inpage-sale-modal')) return false;
    const r = el.getBoundingClientRect();
    if (r.left < 0 || r.left > 480 || r.width < 180 || r.height < 200) return false;
    const s = window.getComputedStyle(el);
    const hasScrollStyle = /auto|scroll|overlay/.test(s.overflowY || '') || /auto|scroll|overlay/.test(s.overflow || '');
    return hasScrollStyle && el.scrollHeight > el.clientHeight;
  });

  if (candidates.length > 0) {
    candidates.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
    return candidates[0];
  }

  return document.querySelector('.v-virtual-scroll, [class*="inbox-conversation-list"], [class*="conversation-list"]') || document.documentElement;
}

// Encontrar el contenedor con scroll activo de la conversación central
function findChatScrollContainer() {
  // 0. Selector directo oficial de Respond.io (respond_dump_live.html): excluye sidebar y lista izquierda
  const directThreadScroll = document.querySelector('[data-pw="messages-thread-scroll"]');
  if (directThreadScroll) return directThreadScroll;

  const centerMessageCandidates = Array.from(document.querySelectorAll('[id^="message-item-"], [class*="message-item"], [data-pw*="message-item"], [class*="chat-message"]'))
    .filter(el => {
      const r = el.getBoundingClientRect();
      return r.left >= 300 && r.width > 20 && r.height > 10;
    });

  if (centerMessageCandidates.length > 0) {
    const sampleMsg = centerMessageCandidates[0];
    let curr = sampleMsg.parentElement;
    while (curr && curr !== document.body && curr !== document.documentElement) {
      const r = curr.getBoundingClientRect();
      if (r.left >= 280) {
        if (curr.classList.contains('v-virtual-scroll')) {
          return curr;
        }
        const style = window.getComputedStyle(curr);
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && curr.clientHeight > 180) {
          return curr;
        }
      }
      curr = curr.parentElement;
    }
  }

  const scrollers = Array.from(document.querySelectorAll('.v-virtual-scroll, [data-pw="conversation-messages-list"], [class*="chat-history"], [class*="conversation-view"] [class*="scroll"], main [class*="scroll"]'))
    .filter(el => {
      const r = el.getBoundingClientRect();
      return r.left >= 320 && r.width >= 250 && r.height >= 180;
    });

  for (const s of scrollers) {
    if (s.scrollHeight > s.clientHeight || s.classList.contains('v-virtual-scroll')) {
      return s;
    }
  }

  const allDivs = Array.from(document.querySelectorAll('main div, [class*="conversation-view"] div, [class*="chat-pane"] div'));
  for (const div of allDivs) {
    const r = div.getBoundingClientRect();
    if (r.left < 320 || r.width < 250 || r.height < 180) continue;
    if (div.closest('.inbox-conversation-list, [class*="contact-list"], [class*="conversation-list"], aside, nav')) continue;
    const style = window.getComputedStyle(div);
    if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && div.scrollHeight > div.clientHeight + 20) {
      return div;
    }
  }

  return scrollers[0] || null;
}

// -------------------------------------------------------------------------
// Resolución de Identidad Propia de la Sesión Respond.io + Editor / Composer
// -------------------------------------------------------------------------

function decodeDomJwtPayloadSafe(tokenStr) {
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

function doesDomSelfCandidateMatch(fullLower, candidateRaw) {
  if (typeof doesTextMatchSelfCandidate === 'function') {
    return doesTextMatchSelfCandidate(fullLower, candidateRaw);
  }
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

function resolveDomSelfIdentity() {
  if (typeof getRespondSelfIdentity === 'function') {
    return getRespondSelfIdentity();
  }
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
          if (!detectedUserId && (traits.id || traits.userId)) detectedUserId = String(traits.id || traits.userId);
        }
      }
      const rawIdToken = localStorage.getItem('ID_TOKEN');
      if (rawIdToken) {
        const payload = decodeDomJwtPayloadSafe(rawIdToken);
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
      const isProt = typeof isStaticProtectedTeammateLabel === 'function' ? isStaticProtectedTeammateLabel(claimedLower) : false;
      if (claimedLower.length >= 3 && !claimedLower.includes('diego') && !isProt) {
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

function rememberDomSelfAssignedLabel(rawLabel) {
  try {
    const clean = String(rawLabel || '').replace(/\s+/g, ' ').trim();
    const lower = clean.toLowerCase();
    if (!clean || lower.length < 3) return '';
    if (
      lower.includes('diego') ||
      lower.includes('asignar') ||
      lower.includes('unassigned') ||
      lower.includes('sin asignar') ||
      lower.includes('assign') ||
      isKnownAiAgentLabelOrAttr(lower)
    ) {
      return '';
    }
    const isProtected = typeof isStaticProtectedTeammateLabel === 'function'
      ? isStaticProtectedTeammateLabel(lower)
      : (typeof TEAMMATE_NAMES !== 'undefined' && TEAMMATE_NAMES.some(n => lower.includes(n))) ||
        (typeof TEAMMATE_SHORT_REGEX !== 'undefined' && TEAMMATE_SHORT_REGEX.some(re => re.test(lower)));
    if (isProtected) return '';
    const identity = resolveDomSelfIdentity();
    if (identity.isCustomRespondSeat && lower.includes('daniela') && !lower.includes('moya')) {
      return '';
    }
    if (typeof window !== 'undefined') {
      window.__radarLastSelfAssignedLabel = clean;
    }
    return clean;
  } catch (e) {
    return '';
  }
}

// Localizar el editor de texto de mensajes de Respond.io con máxima robustez
function findChatComposer() {
  const isExcludedComposerEl = (el) => {
    if (!el) return true;
    if (el.closest('#respond-radar-widget, #radar-dom-scan-modal, #radar-flash-hud, #radar-sales-suggestion-box')) return true;
    if (el.closest('[class*="comment"], [data-pendo*="comment"]')) return true;
    const ph = (el.getAttribute('data-placeholder') || el.getAttribute('placeholder') || '').toLowerCase();
    if (ph.includes('@')) return true;
    return false;
  };

  // 1. Selector directo 100% verificado en el DOM de Respond.io (respond_dump.html)
  const exactPendo = document.querySelector('[data-pendo="messages-composer-input"] .ql-editor[contenteditable="true"], [data-pendo="messages-composer-input"] [contenteditable="true"]');
  if (exactPendo && !isExcludedComposerEl(exactPendo) && isElementVisible(exactPendo)) return exactPendo;

  const byQuillCandidates = Array.from(document.querySelectorAll('.respond-text-area.ql-container .ql-editor[contenteditable="true"], .composer-input .ql-editor[contenteditable="true"], .ql-editor[contenteditable="true"]:not([data-placeholder*="@"])'));
  for (const cand of byQuillCandidates) {
    if (!isExcludedComposerEl(cand) && isElementVisible(cand)) return cand;
  }

  const byAttr = Array.from(document.querySelectorAll('[placeholder*="fragmentos"], [data-placeholder*="fragmentos"], [placeholder*="variables"], [data-placeholder*="variables"], [placeholder*="emoji"], [placeholder*="emoji"], [data-placeholder*="snippets"]'));
  for (const el of byAttr) {
    if (isExcludedComposerEl(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.top > 200 && r.left > 260) {
      return el;
    }
  }

  const allTexts = Array.from(document.querySelectorAll('span, p, div, label')).filter(el => {
    if (el.children.length > 0) return false;
    const t = (el.innerText || el.textContent || '').trim().toLowerCase();
    return t.includes('fragmentos') || t.includes('variables') || t.includes('snippets');
  });
  for (const t of allTexts) {
    const parentContainer = t.closest('.composer-input, [class*="composer"], #mention, [contenteditable="true"]') || t.parentElement;
    if (parentContainer) {
      const ed = parentContainer.querySelector('[contenteditable="true"], textarea') || (parentContainer.isContentEditable ? parentContainer : null);
      if (ed && !isExcludedComposerEl(ed)) return ed;
    }
  }

  const byClass = Array.from(document.querySelectorAll('.composer-input [contenteditable="true"], .ql-editor[contenteditable="true"], .ProseMirror[contenteditable="true"], .tiptap[contenteditable="true"], #mention [contenteditable="true"], [data-pw*="composer"] [contenteditable="true"], [class*="composer"] [contenteditable="true"]'));
  const validByClass = byClass.filter(el => {
    if (isExcludedComposerEl(el)) return false;
    const r = el.getBoundingClientRect();
    return r.top > 250 && r.left > 260 && r.height >= 18;
  });
  if (validByClass.length > 0) {
    return validByClass[0];
  }

  const allEditables = Array.from(document.querySelectorAll('[contenteditable="true"], textarea, [role="textbox"]')).filter(el => {
    if (isExcludedComposerEl(el)) return false;
    const r = el.getBoundingClientRect();
    return r.top > 250 && r.left > 260 && r.width >= 120 && r.height >= 18;
  });

  if (allEditables.length > 0) {
    allEditables.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    return allEditables[0];
  }

  return null;
}

// Comprobar si el mensaje de saludo ya fue enviado previamente en la conversación abierta (Anti-Duplicados Estricto)
function hasGreetingAlreadyBeenSent(greetingText) {
  try {
    const targetPhrase = (greetingText || FLASH_GREETING_MESSAGE || "Hola, cómo estás").toLowerCase().slice(0, 20).trim();

    // Contenedor principal de mensajes
    const chatPane = findChatScrollContainer() ||
      document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [class*="chat-history"], [class*="conversation-view"], [class*="chat-messages"]');

    if (!chatPane) return false;

    // Buscar en burbujas salientes del chat (EXCLUYENDO mensajes entrantes del lead o respuestas automáticas de historia)
    const bubbles = Array.from(chatPane.querySelectorAll(
      '[data-pw="outgoing-message"], ' +
      '[class*="justify-end"], [class*="items-end"], [class*="flex-row-reverse"], ' +
      '[class*="message--sent"], [class*="status--sent"], [class*="status--delivered"], [class*="status--read"], ' +
      '[class*="message-bubble"]:not([data-pw="incoming-message"]), ' +
      '[id^="message-item-"]:not([data-pw="incoming-message"])'
    ));

    for (const b of bubbles) {
      if (b.closest('.messenger-event-row, [is-event="true"], [data-pw*="event"]')) continue;
      if (b.matches?.('[data-pw="incoming-message"]') || b.closest?.('[data-pw="incoming-message"]')) continue;
      if (b.querySelector?.('[class*="justify-start"]') && !b.querySelector?.('[class*="justify-end"], [data-pw="outgoing-message"]')) continue;
      const text = (b.innerText || b.textContent || '').toLowerCase().trim();
      if (!text) continue;

      if (
        text.includes(targetPhrase) ||
        text.includes('hola, cómo estás') ||
        text.includes('de donde eres y qué edad') ||
        text.includes('cómo funciona nuestro vip') ||
        text.includes('comunidad fxking') ||
        text.includes('traders profesionales') ||
        text.includes('$150 usd') ||
        (text.length > 50 && (text.includes('broker') || text.includes('vip') || text.includes('hfm')))
      ) {
        console.log(`🛡️ [Anti-Doble Envío] Saludo o pitch previo ya detectado en burbuja saliente: "${text.slice(0, 50)}..."`);
        return true;
      }
    }
  } catch (err) {
    console.warn('⚠️ [Anti-Doble Envío] Error comprobando saludo en historial:', err);
  }
  return false;
}

// Inyectar el texto en el editor de Respond.io garantizando reactividad total de Quill y Vue (SOLO INSERCIÓN, SIN DISPARO)
async function writeTextIntoComposer(composer, text) {
  if (!composer) return false;

  let activeComp = composer;
  const normComposerTxt = (val) => String(val || '').replace(/\u200B/g, '').replace(/\s+/g, ' ').trim();
  const expectedNorm = normComposerTxt(text);
  const expectedPrefix = expectedNorm.slice(0, Math.min(18, expectedNorm.length)).toLowerCase();
  const hasInsertedText = () => {
    const el = (activeComp && activeComp.isConnected !== false) ? activeComp : (findChatComposer() || activeComp);
    if (!el) return false;
    activeComp = el;
    const cur = normComposerTxt(el.innerText || el.textContent || el.value || '').toLowerCase();
    return expectedPrefix ? cur.includes(expectedPrefix) : cur.length > 0;
  };

  // 1. Cerrar menú Radix visible y liberar foco del dropdown de asignación antes de enfocar el editor
  try {
    const openListbox = Array.from(document.querySelectorAll('[role="listbox"]')).find(lb => isElementVisible(lb));
    if (openListbox) {
      openListbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: false, cancelable: true }));
    }
    const activeEl = document.activeElement;
    if (activeEl && activeEl !== activeComp && activeEl.closest('[data-pendo="messages-assignment"], [role="listbox"], [role="option"], [aria-haspopup="listbox"]')) {
      if (typeof activeEl.blur === 'function') activeEl.blur();
    }
  } catch (e) {}

  activeComp.focus();
  await new Promise(r => setTimeout(r, 18));
  if (activeComp.isConnected === false) {
    activeComp = findChatComposer() || activeComp;
  }
  if (document.activeElement !== activeComp) {
    try { activeComp.focus(); } catch (e) {}
  }
  try {
    if (activeComp.dataset) activeComp.dataset.radarVueSync = '0';
  } catch (e) {}

  // 2. Inyección directa en la instancia nativa de Quill en MAIN world (sin clic de envío)
  window.dispatchEvent(new CustomEvent('RADAR_PAGE_INSERT_TEXT', {
    detail: { text }
  }));
  await new Promise(r => setTimeout(r, 20));

  if (activeComp.isConnected === false) {
    activeComp = findChatComposer() || activeComp;
  }
  const sendBtnBeforeFallback = findChatSendButton(activeComp);
  const isSendDisabledBeforeFallback = Boolean(
    sendBtnBeforeFallback &&
    (
      sendBtnBeforeFallback.disabled === true ||
      sendBtnBeforeFallback.getAttribute('data-disabled') === 'true' ||
      sendBtnBeforeFallback.hasAttribute('disabled')
    )
  );
  const mainVueSynced = activeComp.dataset?.radarVueSync === '1';

  // 3. Inserción nativa / fallback DOM si MAIN world no insertó o Vue aún mantiene el botón Send deshabilitado
  if (!hasInsertedText() || (!mainVueSynced && isSendDisabledBeforeFallback)) {
    activeComp.focus();
    let p = activeComp.querySelector('p');
    if (!p) {
      p = document.createElement('p');
      p.style.margin = '0px';
      activeComp.appendChild(p);
    }

    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(p);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (e) { }

    let execSuccess = false;
    try {
      execSuccess = document.execCommand('insertText', false, text);
    } catch (e) { }

    if (!execSuccess || !hasInsertedText()) {
      p.textContent = text;
      activeComp.classList?.remove?.('ql-blank');
    }

    // 4. Disparar eventos nativos de input para despertar los observadores reactivos de Vue
    try {
      activeComp.dispatchEvent(new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        composed: true,
        inputType: 'insertText',
        data: text
      }));
      activeComp.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        composed: true,
        inputType: 'insertText',
        data: text
      }));
    } catch (e) { }

    activeComp.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    activeComp.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  // Habilitar el botón de envío tras confirmar que Vue/DOM recibió el texto
  const sendBtn = findChatSendButton(activeComp);
  if (sendBtn) {
    try {
      sendBtn.removeAttribute('disabled');
      sendBtn.setAttribute('data-disabled', 'false');
      sendBtn.disabled = false;
      sendBtn.style.pointerEvents = 'auto';
    } catch (e) { }
  }

  await new Promise(r => setTimeout(r, 12));

  return hasInsertedText();
}

// Inyectar texto fluidamente en el editor de mensajes (utilizado por el copiloto y sugerencias)
function insertTextIntoComposer(text) {
  let composer = document.querySelector('[data-pendo="messages-composer-input"] .ql-editor[contenteditable="true"], .composer-input [contenteditable="true"], .ql-editor[contenteditable="true"], .ProseMirror[contenteditable="true"], .tiptap[contenteditable="true"], #mention [contenteditable="true"], [contenteditable="true"], textarea');
  if (!composer) return false;
  if (!composer.isContentEditable && composer.querySelector('.ql-editor, [contenteditable="true"]')) {
    composer = composer.querySelector('.ql-editor, [contenteditable="true"]');
  }

  composer.focus();

  if (composer.isContentEditable) {
    document.execCommand('selectAll', false, null);
    document.execCommand('insertText', false, text);
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    composer.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    composer.value = text;
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    composer.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return true;
}

// Localizar y calcular la posición exacta del botón de envío de Respond.io con máxima cobertura
function findChatSendButton(composer) {
  // 1. Selector directo 100% exacto verificado en respond_dump.html:
  const directPendo = document.querySelector('button[data-pendo="messages-message-composer-send"], [data-pendo="messages-message-composer-send"]');
  if (directPendo && isElementVisible(directPendo)) return directPendo;

  // 2. Selector alternativo por atributo data-pendo
  const pendoCandidates = Array.from(document.querySelectorAll('button[data-pendo="messages-message-composer-send"], [data-pendo*="composer-send"]')).filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top > 150;
  });
  if (pendoCandidates.length > 0) {
    pendoCandidates.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
    return pendoCandidates[0];
  }

  // 3. Contenedor directo del compositor activo
  if (composer) {
    const composerRoot = composer.closest('.dls-rounded-rectangular-8, [class*="rounded-rectangular"], [data-v-78048c2d], [class*="composer"], div.dls-flex-col') ||
      composer.parentElement?.parentElement?.parentElement?.parentElement;
    if (composerRoot) {
      const rootPendo = composerRoot.querySelector('button[data-pendo="messages-message-composer-send"]');
      if (rootPendo) return rootPendo;

      const rootIcon = composerRoot.querySelector('i.icon-send-bold, i.icon-send, [class*="icon-send"], [class*="icon-paper-plane"], svg[class*="send"]');
      if (rootIcon) {
        const b = rootIcon.closest('button, [role="button"], div[class*="cursor-pointer"]');
        if (b) return b;
      }

      const rootPrimary = composerRoot.querySelector('button[data-color="primary"][data-variant="primary"], button.dls-bg-button-primary, button[data-variant="primary"]');
      if (rootPrimary) return rootPrimary;

      // Buscar todos los botones en la barra de herramientas del compositor y elegir el botón derecho (enviar)
      const allBoxButtons = Array.from(composerRoot.querySelectorAll('button, [role="button"]')).filter(b => {
        if (b.closest('#respond-radar-widget, #radar-dom-scan-modal, #radar-flash-hud')) return false;
        const r = b.getBoundingClientRect();
        return r.width > 12 && r.height > 12 && r.top >= composer.getBoundingClientRect().top;
      });

      for (const b of allBoxButtons) {
        const txt = (b.innerText || b.getAttribute('aria-label') || b.getAttribute('title') || '').toLowerCase();
        if (txt.includes('enviar') || txt.includes('send')) return b;
      }

      if (allBoxButtons.length > 0) {
        allBoxButtons.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
        return allBoxButtons[0];
      }
    }
  }

  // 4. Icono de FontIcon icon-send-bold o icon-send global
  const iconCandidates = Array.from(document.querySelectorAll('i.icon-send-bold, i.icon-send, [class*="icon-send"], [class*="icon-paper-plane"]')).filter(i => {
    const r = i.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top > 150;
  });
  for (const ic of iconCandidates) {
    const b = ic.closest('button, [role="button"], div');
    if (b && !b.id?.includes('radar')) return b;
  }

  // 5. Botones con etiqueta o título explícito "Enviar" o "Send"
  const ariaCandidates = Array.from(document.querySelectorAll('button[aria-label*="enviar" i], button[title*="enviar" i], button[aria-label*="send" i], button[title*="send" i]')).filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top > 150;
  });
  if (ariaCandidates.length > 0) return ariaCandidates[0];

  return null;
}

// Disparar envío único controlado del mensaje y verificar que se envíe (Anti-Doble Disparo)
async function triggerMessageSend(composer) {
  if (!composer) return false;

  const getLiveComposer = () => (composer && composer.isConnected !== false) ? composer : (findChatComposer() || composer);
  const readLiveText = () => {
    const el = getLiveComposer();
    return (el?.innerText || el?.textContent || el?.value || '').trim();
  };

  const initialText = readLiveText();
  if (!initialText || initialText.length === 0) {
    console.warn('⚠️ [FlashApartador] No se puede enviar porque el compositor está vacío antes de iniciar.');
    return false;
  }

  // 1. Localizar el botón de envío y dar un respiro breve a Vue/Quill si acaba de insertarse el texto
  let sendBtn = findChatSendButton(getLiveComposer());
  if (sendBtn) {
    const isBtnDisabled = (b) => Boolean(
      b && (b.disabled === true || b.hasAttribute?.('disabled') || b.getAttribute?.('data-disabled') === 'true')
    );
    if (isBtnDisabled(sendBtn)) {
      for (let w = 0; w < 10; w++) {
        await new Promise(r => setTimeout(r, 15));
        const liveCompWait = getLiveComposer();
        sendBtn = findChatSendButton(liveCompWait) || sendBtn;
        if (!isBtnDisabled(sendBtn)) break;
        if (w === 3 && liveCompWait) {
          try {
            liveCompWait.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
          } catch (e) {}
        }
      }
    }
    try {
      sendBtn.removeAttribute('disabled');
      sendBtn.setAttribute('data-disabled', 'false');
      sendBtn.disabled = false;
      sendBtn.style.pointerEvents = 'auto';
    } catch (e) { }

    // Intentar disparo nativo por clic simple (UNA SOLA VEZ)
    console.log('⚡ [FlashApartador] Disparando envío por clic en sendBtn...');
    if (typeof sendBtn.click === 'function') {
      sendBtn.click();
    } else {
      triggerPointerClick(sendBtn);
    }
  } else {
    // 2. Si no hay botón, intentar disparo nativo en MAIN world
    console.log('⚡ [FlashApartador] Disparando envío vía MAIN world...');
    window.dispatchEvent(new CustomEvent('RADAR_PAGE_CLICK_SEND'));
  }

  // Esperar 150ms a que Vue/Quill procese el despacho y limpie el compositor
  await new Promise(r => setTimeout(r, 150));

  let remainingText = readLiveText();
  if (!remainingText || remainingText === '' || remainingText === '\n') {
    console.log('🚀 [FlashApartador] ¡Mensaje confirmado enviado con éxito (caja vacía tras clic)!');
    return true;
  }

  // Si tras 150ms el texto sigue intacto, probar Enter simulado en MAIN world y content script
  console.log('🔄 [FlashApartador] El texto aún sigue en la caja. Intentando envío con Enter...');
  window.dispatchEvent(new CustomEvent('RADAR_PAGE_PRESS_ENTER'));
  const enterOpts = {
    key: 'Enter',
    code: 'Enter',
    keyCode: 13,
    which: 13,
    bubbles: true,
    cancelable: true,
    composed: true
  };

  const activeCompForEnter = getLiveComposer();
  if (activeCompForEnter) {
    activeCompForEnter.focus();
    activeCompForEnter.dispatchEvent(new KeyboardEvent('keydown', enterOpts));
    activeCompForEnter.dispatchEvent(new KeyboardEvent('keyup', enterOpts));
  }

  // Esperar otros 180ms
  await new Promise(r => setTimeout(r, 180));

  remainingText = readLiveText();
  if (!remainingText || remainingText === '' || remainingText === '\n') {
    console.log('🚀 [FlashApartador] ¡Mensaje confirmado enviado con éxito (caja vacía tras Enter)!');
    return true;
  }

  // Si aún persiste, intentar último disparo en MAIN world
  console.log('🔄 [FlashApartador] Último intento de clic en MAIN world...');
  window.dispatchEvent(new CustomEvent('RADAR_PAGE_CLICK_SEND'));
  await new Promise(r => setTimeout(r, 200));

  remainingText = readLiveText();
  if (!remainingText || remainingText === '' || remainingText === '\n') {
    console.log('🚀 [FlashApartador] ¡Mensaje confirmado enviado con éxito (caja vacía tras MAIN world)!');
    return true;
  }

  // Si el texto original ya no está o cambió en la caja tras disparar envío
  const initialPrefix = initialText.slice(0, Math.min(10, initialText.length)).toLowerCase();
  if (initialPrefix && !remainingText.toLowerCase().includes(initialPrefix)) {
    return true;
  }

  return false;
}

function isKnownAiAgentLabelOrAttr(text) {
  if (!text) return false;
  const s = String(text).toLowerCase().trim();
  if (!s) return false;
  if (
    s.includes('sales agent') ||
    s.includes('sales_agent') ||
    s.includes('ai agent') ||
    s.includes('ai_agent') ||
    s.includes('agente ia') ||
    s.includes('agente de ia') ||
    s.includes('asistente ia') ||
    s.includes('closer ia') ||
    s.includes('🤑') ||
    s.includes('😎') ||
    s.includes('🤖')
  ) {
    return true;
  }
  return /\b(?:sales|agent|agente|bot|ia|ai)\b/i.test(s) && !/\b(?:diego|daniela|danny|dylan|aracely|meredith|claudia|sole|dorian|gabriela|juan|yuquita|yusabeth|nico)\b/i.test(s);
}

// Localizar el botón de "Asumir" / "Takeover" si el Sales Agent / IA está en control (frena al bot de inmediato)
function findAsumirButton() {
  const isIgnoredUi = (el) => Boolean(
    !el ||
    el.closest?.('#respond-radar-widget, #radar-dom-scan-modal, #radar-flash-hud, #radar-live-turn-pill, [data-pendo*="ai-assist"]')
  );
  const checkVis = (el) => typeof el?.getBoundingClientRect !== 'function' || isElementVisible(el);

  // 1. FAST-PATH: Coincidencia directa por selectores específicos o texto en botones visibles
  const directCandidates = Array.from(document.querySelectorAll(
    'button, [role="button"], a.v-btn, a[class*="btn"], [data-pw*="takeover"], [data-pw*="asumir"], [data-testid*="takeover"], [data-pendo*="takeover"], [class*="takeover"]'
  ));

  for (const b of directCandidates) {
    if (isIgnoredUi(b) || !checkVis(b)) continue;
    const txt = (b.innerText || b.textContent || b.getAttribute('aria-label') || '').trim().toLowerCase();
    if (txt === 'asistente ia' || txt === 'ai assist' || txt.includes('asistente de escritura')) continue;
    if (
      txt === 'takeover' ||
      txt === 'asumir' ||
      txt.startsWith('takeover') ||
      txt.startsWith('asumir') ||
      txt.includes('takeover') ||
      txt.includes('asumir') ||
      txt === 'take over' ||
      txt === 'take-over' ||
      txt.includes('tomar control') ||
      txt.includes('tomar el control') ||
      txt.includes('hacerse cargo') ||
      txt.includes('intervenir') ||
      txt.includes('stop workflow') ||
      txt.includes('detener flujo') ||
      txt.includes('stop bot') ||
      txt.includes('pause bot') ||
      txt.includes('detener bot') ||
      txt.includes('pausar bot') ||
      txt.includes('detener ia') ||
      txt.includes('pausar ia') ||
      txt.includes('detener agente') ||
      txt.includes('pausar agente') ||
      txt.includes('responder manualmente')
    ) {
      return b;
    }
    const aria = (b.getAttribute('aria-label') || '').toLowerCase();
    const dataPw = (b.getAttribute('data-pw') || '').toLowerCase();
    const dataTest = (b.getAttribute('data-testid') || '').toLowerCase();
    if (aria.includes('asumir') || dataPw.includes('asumir') || aria.includes('takeover') || dataPw.includes('takeover') || dataTest.includes('takeover') || aria.includes('tomar el control')) {
      return b;
    }
  }

  // 2. Coincidencia en Banners, Alertas o Notificaciones de Sales Agent, Agente IA o Workflows
  const bannerContainers = Array.from(document.querySelectorAll(
    '[class*="banner"], [class*="alert"], [class*="callout"], [role="alert"], [class*="notice"], [class*="notification"], [class*="handling"], [data-pw*="alert"]'
  ));
  for (const el of bannerContainers) {
    if (isIgnoredUi(el) || !checkVis(el)) continue;
    const t = (el.innerText || el.textContent || '').toLowerCase();
    if (
      t.includes('sales agent') ||
      t.includes('sales is typing') ||
      t.includes('sales está escribiendo') ||
      t.includes('handling') ||
      t.includes('gestionando') ||
      t.includes('atendiendo') ||
      t.includes('workflow') ||
      t.includes('flujo de trabajo') ||
      t.includes('ai agent') ||
      t.includes('agente ia') ||
      t.includes('agente de ia') ||
      t.includes('toma el control') ||
      t.includes('dejar de responder') ||
      t.includes('stop responding')
    ) {
      const bannerBtns = Array.from(el.querySelectorAll('button, [role="button"], a'));
      const btnInBanner = bannerBtns.find(ab => {
        if (isIgnoredUi(ab) || !checkVis(ab)) return false;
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
      if (btnInBanner) return btnInBanner;
    }
  }

  // 3. Búsqueda profunda en elementos individuales (hojas del DOM)
  const allLeafs = Array.from(document.querySelectorAll('span, div, a')).filter(el => {
    if (isIgnoredUi(el) || !checkVis(el)) return false;
    if (el.children.length > 0) return false;
    const s = (el.innerText || el.textContent || '').trim().toLowerCase();
    return s === 'takeover' || s === 'asumir' || s === 'take over' || s === 'take-over' || s === 'tomar el control' || s === 'hacerse cargo';
  });
  if (allLeafs.length > 0) {
    return allLeafs[0].closest('button, [role="button"], a') || allLeafs[0];
  }

  return null;
}

// Ejecutar Takeover activamente si está presente y esperar a que el compositor esté montado y disponible
async function ensureTakeoverAndComposerReady(maxWaitMs = 1800) {
  const startTime = Date.now();
  let takeoverExecuted = false;

  while (Date.now() - startTime < maxWaitMs) {
    const takeoverBtn = findAsumirButton();
    if (takeoverBtn && isElementVisible(takeoverBtn)) {
      console.log('🤖 [FlashApartador] Botón Takeover / Asumir detectado. Pulsando para detener al Sales Agent...');
      clickElementByCoordinates(takeoverBtn);
      triggerRadixClick(takeoverBtn);
      triggerPointerClick(takeoverBtn);
      if (typeof takeoverBtn.click === 'function') takeoverBtn.click();

      // Notificar también a MAIN world para disparo nativo
      window.dispatchEvent(new CustomEvent('RADAR_CLICK_TAKEOVER_MAIN'));
      takeoverExecuted = true;

      // Esperar brevemente a que Respond.io procese el cambio de estado y desmonte el bot
      await new Promise(r => setTimeout(r, 140));
    }

    // Comprobar si el compositor de chat de cliente ya está montado y visible
    const composer = findChatComposer();
    if (composer && isElementVisible(composer)) {
      // Si el cesionario sigue indicando Sales Agent, reintentar pulsar takeover hasta 200ms adicionales
      const status = typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
      if (status && status.isSalesAgent && !takeoverExecuted && (Date.now() - startTime < 800)) {
        await new Promise(r => setTimeout(r, 80));
        continue;
      }
      return composer;
    }

    await new Promise(r => setTimeout(r, 35));
  }

  return findChatComposer();
}

// -------------------------------------------------------------------------
// Control Directo del Bot de Respond.io (Bot Status ON / OFF vía PUT Oficial)
// -------------------------------------------------------------------------
async function executeSetContactBotStatus(conversationId, botStatus = false, spaceId) {
  if (!conversationId) {
    const info = typeof parseCurrentUrl === 'function' ? parseCurrentUrl() : {};
    conversationId = info.conversationId;
    spaceId = info.spaceId;
  }
  if (!conversationId) {
    if (typeof showApartadoStatusToast === 'function') {
      showApartadoStatusToast('⚠️ Abre un chat para apagar el bot', 2500);
    }
    return false;
  }

  const cIdStr = String(conversationId);
  const isOff = !botStatus;
  const targetLabel = isOff ? 'Apagando bot (Bot OFF)...' : 'Activando bot (Bot ON)...';
  const successLabel = isOff ? '🛑 Bot APAGADO para este chat (Bot OFF)' : '🟢 Bot ENCENDIDO para este chat (Bot ON)';

  if (typeof showApartadoStatusToast === 'function') {
    showApartadoStatusToast(`⏳ ${targetLabel}`, 1500);
  }

  // Despachar evento al bridge del MAIN world para ejecutar el PUT oficial /api/v2/contact/bot-status
  window.dispatchEvent(new CustomEvent('RADAR_EXEC_SET_BOT_STATUS', {
    detail: { conversationId: cIdStr, botStatus: Boolean(botStatus), spaceId: spaceId || '384258' }
  }));

  // Confirmación visual
  setTimeout(() => {
    if (typeof showApartadoStatusToast === 'function') {
      showApartadoStatusToast(successLabel, 3000);
    }
    if (typeof playSoundNotification === 'function') {
      playSoundNotification();
    }
  }, 350);

  return true;
}

// Retrocompatibilidad con nombres anteriores
const executeDeactivateSalesAgentAi = (conversationId, spaceId) => executeSetContactBotStatus(conversationId, false, spaceId);

window.RespondRadarSetBotStatus = executeSetContactBotStatus;
window.RespondRadarBotOff = (cId) => executeSetContactBotStatus(cId, false);
window.RespondRadarBotOn = (cId) => executeSetContactBotStatus(cId, true);
window.RespondRadarDeactivateSalesAgent = executeDeactivateSalesAgentAi;

// -------------------------------------------------------------------------
// Navegación Rápida entre Chats con Teclado (Blindaje Anti-Saltos por Reordenamiento)
// -------------------------------------------------------------------------
let isNavigatingChat = false;

// Memoria de anclaje de posición: guarda quién estaba inmediatamente abajo/arriba
// para no perder el hilo si al responder el chat salta al tope (index 0) o desaparece ("Sin responder")
let chatNavAnchor = {
  currentId: null,
  belowId: null,
  aboveId: null,
  visualIndex: -1,
  lastActionTime: 0
};

function getSortedVisibleChatCards() {
  // Selector robusto de Respond.io: cada elemento de chat tiene data-pw="link-convo-item" o clase conversation-list-item
  let candidateEls = Array.from(document.querySelectorAll('[data-pw="link-convo-item"]'));
  if (candidateEls.length === 0) {
    candidateEls = Array.from(document.querySelectorAll('.conversation-list-item, a.conversation-list--item'));
  }

  const seenIds = new Set();
  const validCards = [];

  for (const el of candidateEls) {
    const visualEl = el.matches('[data-pw="link-convo-item"], .conversation-list-item')
      ? el
      : (el.querySelector('[data-pw="link-convo-item"], .conversation-list-item') || el);

    const linkEl = el.closest('a.conversation-list--item, a[href*="/inbox/"]') || visualEl.closest('a') || visualEl;
    const convId = extractCardConversationId(visualEl) || extractCardConversationId(linkEl);

    if (!convId || seenIds.has(String(convId))) continue;

    // Medir la posición de visualEl (la caja real con 98px de alto y translate)
    const rect = visualEl.getBoundingClientRect();

    // Solo elementos en la barra lateral izquierda (< 680px) y que estén en el viewport
    if (rect.left < 680 && rect.bottom > 0) {
      seenIds.add(String(convId));

      const isSelected = (
        visualEl.classList.contains('dls-bg-bg-blue') ||
        visualEl.classList.contains('dls:bg-bg-blue') ||
        visualEl.getAttribute('selected') === 'true' ||
        visualEl.getAttribute('aria-selected') === 'true' ||
        linkEl.getAttribute('selected') === 'true' ||
        linkEl.getAttribute('aria-selected') === 'true' ||
        linkEl.classList.contains('router-link-exact-active') ||
        linkEl.classList.contains('router-link-active')
      );

      // Coordenada visual pura: extraer de translateY si existe en style, o rect.top
      let visualTop = rect.top;
      const transMatch = visualEl.style.transform ? visualEl.style.transform.match(/translateY\((\d+(?:\.\d+)?)px\)/) : null;
      if (transMatch) {
        visualTop = parseFloat(transMatch[1]);
      }

      validCards.push({
        el: linkEl || visualEl,
        visualEl: visualEl,
        id: String(convId),
        top: visualTop,
        rectTop: rect.top,
        isSelected
      });
    }
  }

  // Ordenar verticalmente de arriba a abajo de forma 100% matemática y visual
  validCards.sort((a, b) => a.top - b.top);
  return validCards;
}

function updateChatNavAnchorFromCurrent() {
  const currentInfo = typeof parseCurrentUrl === 'function' ? parseCurrentUrl() : {};
  const currentId = currentInfo.conversationId ? String(currentInfo.conversationId) : null;
  if (!currentId) return;

  const validCards = getSortedVisibleChatCards();
  if (validCards.length === 0) return;

  const idx = validCards.findIndex(c => c.id === currentId);
  if (idx !== -1) {
    // Si el chat está en el puesto 0, pero ANTES teníamos registrado que estaba en visualIndex > 0,
    // significa que acaba de responder y saltó al tope. ¡NO sobreescribir el ancla de partida!
    if (idx === 0 && chatNavAnchor.currentId === currentId && chatNavAnchor.visualIndex > 0) {
      return;
    }

    chatNavAnchor = {
      currentId: currentId,
      belowId: validCards[idx + 1]?.id ? String(validCards[idx + 1].id) : null,
      aboveId: validCards[idx - 1]?.id ? String(validCards[idx - 1].id) : null,
      visualIndex: idx,
      lastActionTime: Date.now()
    };
  }
}

// Sincronizar el anclaje cuando el usuario hace clic manual con el ratón en la lista
document.addEventListener('click', (e) => {
  const clickedCard = e.target.closest('[data-pw="link-convo-item"], a.conversation-list--item, .conversation-list-item, a[href*="/inbox/"]');
  if (clickedCard) {
    setTimeout(updateChatNavAnchorFromCurrent, 80);
  }
}, true);

function navigateChatList(direction = 'down') {
  if (isNavigatingChat) return;
  isNavigatingChat = true;
  setTimeout(() => { isNavigatingChat = false; }, 180);

  const validCards = getSortedVisibleChatCards();
  if (validCards.length === 0) {
    console.warn('⚠️ [RespondRadar Nav] No se encontraron tarjetas de chat visibles');
    return;
  }

  const currentInfo = typeof parseCurrentUrl === 'function' ? parseCurrentUrl() : {};
  const currentId = currentInfo.conversationId ? String(currentInfo.conversationId) : null;

  // Encontrar el índice de la tarjeta activa actualmente en el listado ordenado
  let currentIdx = -1;
  if (currentId) {
    currentIdx = validCards.findIndex(c => c.id === currentId);
  }
  if (currentIdx === -1) {
    currentIdx = validCards.findIndex(c => c.isSelected);
  }

  let targetIndex = -1;

  // CASO A: El chat recién respondido saltó al tope (posición 0), pero antes estaba más abajo
  const didJumpToTop = (currentIdx === 0 && chatNavAnchor.visualIndex > 0 && chatNavAnchor.currentId === currentId);

  // CASO B: El chat desapareció de la lista (por ejemplo con filtro "Sin responder")
  const didDisappear = (currentIdx === -1 && chatNavAnchor.visualIndex !== -1);

  if (didJumpToTop || didDisappear) {
    // Hubo reordenamiento por mensaje enviado:
    if (direction === 'down') {
      // Queremos ir al que estaba ABAJO antes de responder:
      if (chatNavAnchor.belowId) {
        targetIndex = validCards.findIndex(c => c.id === String(chatNavAnchor.belowId));
      }
      if (targetIndex === -1 && chatNavAnchor.visualIndex !== -1) {
        targetIndex = Math.min(chatNavAnchor.visualIndex, validCards.length - 1);
      }
    } else {
      // Queremos ir al que estaba ARRIBA antes de responder:
      if (chatNavAnchor.aboveId) {
        targetIndex = validCards.findIndex(c => c.id === String(chatNavAnchor.aboveId));
      }
      if (targetIndex === -1 && chatNavAnchor.visualIndex !== -1) {
        targetIndex = Math.max(chatNavAnchor.visualIndex - 1, 0);
      }
    }
  } else {
    // CASO C: NAVEGACIÓN NORMAL (El usuario está explorando 1 a 1 de forma estricta)
    if (direction === 'down') {
      targetIndex = (currentIdx !== -1) ? currentIdx + 1 : 0;
    } else {
      targetIndex = (currentIdx !== -1) ? currentIdx - 1 : 0;
    }
  }

  // Asegurar límites dentro del rango visible de la lista
  if (targetIndex < 0) targetIndex = 0;
  if (targetIndex >= validCards.length) targetIndex = validCards.length - 1;

  // Si ya estamos exactamente en ese chat y es el extremo, no hacer nada
  if (targetIndex === currentIdx && currentIdx !== -1 && !didJumpToTop && !didDisappear) {
    return;
  }

  const target = validCards[targetIndex];
  if (!target || (!target.el && !target.visualEl)) return;

  // Guardar el ancla EXACTA de este nuevo chat y sus vecinos inmediatos reales en el DOM
  chatNavAnchor = {
    currentId: String(target.id),
    belowId: validCards[targetIndex + 1]?.id ? String(validCards[targetIndex + 1].id) : null,
    aboveId: validCards[targetIndex - 1]?.id ? String(validCards[targetIndex - 1].id) : null,
    visualIndex: targetIndex,
    lastActionTime: Date.now()
  };

  // Scroll suave al chat objetivo y ajuste del contenedor si llega a los extremos
  try {
    const container = document.querySelector('.conversations-list-wrapper');
    if (targetIndex === 0 && container) {
      container.scrollTop = 0;
    } else if (targetIndex >= validCards.length - 1 && container) {
      container.scrollBy({ top: 98, behavior: 'smooth' });
    }
    const elToScroll = target.visualEl || target.el;
    if (elToScroll && typeof elToScroll.scrollIntoView === 'function') {
      elToScroll.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  } catch (e) {}

  // Abrir el chat de forma segura y directa (100% aislado del header y switches externos)
  const targetCardEl = target.el || target.visualEl;
  if (typeof openInboxCard === 'function') {
    openInboxCard(targetCardEl);
  } else {
    triggerPointerClick(targetCardEl);
    if (typeof targetCardEl.click === 'function') targetCardEl.click();
  }

  // Auto-focus en el editor de texto del nuevo chat con reintentos para dar tiempo a la vista
  [60, 180, 380].forEach((delay) => {
    setTimeout(() => {
      const composer = findChatComposer();
      if (composer && typeof composer.focus === 'function') {
        composer.focus();
        try {
          const range = document.createRange();
          const sel = window.getSelection();
          range.selectNodeContents(composer);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        } catch (err) {}
      }
    }, delay);
  });
}

window.RespondRadarNavigateChat = navigateChatList;
window.RespondRadarUpdateNavAnchor = updateChatNavAnchorFromCurrent;

// Asegurar que la bandeja "Todos" del Buzón esté activa (con throttle de 10s para cero congelamiento visual)
let lastTodosCheckTime = 0;
function ensureTodosFolderActive(force = false) {
  try {
    const now = Date.now();
    if (!force && now - lastTodosCheckTime < 10000) {
      return true;
    }
    lastTodosCheckTime = now;

    const navRoot = document.querySelector('nav, aside, [class*="folder"], [class*="drawer"], [class*="sidebar"]') || document.body;
    const candidates = Array.from(navRoot.querySelectorAll('a, button, [role="button"], [role="listitem"], .v-list-item'));
    const todosEl = candidates.find(el => {
      const t = (el.innerText || el.textContent || '').trim();
      return /^(?:todos|all)(?:\s|$|\n)/i.test(t);
    });

    if (todosEl) {
      const clickable = todosEl.closest('a, button, [role="button"], .v-list-item') || todosEl;
      const isActive = clickable.classList.contains('v-list-item--active') ||
        clickable.classList.contains('active') ||
        clickable.classList.contains('selected') ||
        clickable.getAttribute('aria-selected') === 'true' ||
        clickable.getAttribute('selected') === 'true';
      if (!isActive) {
        console.log('⚡ [FlashApartador] Activando carpeta "Todos/All"...');
        clickable.click();
        return true;
      }
      return true;
    }
  } catch (e) { }
  return false;
}

// -------------------------------------------------------------------------
// Cesionario, Detección de Asignaciones y Reglas Anti-Compañeros
// -------------------------------------------------------------------------

function findHeaderAssigneeElements() {
  const candidates = [];

  // 1. Selector directo 100% verificado en el DOM de Respond.io (respond_dump.html):
  const assignmentBtn = document.querySelector('[data-pendo="messages-assignment"] button[role="combobox"], [data-pendo="messages-assignment"] button, button[data-pendo="messages-assignment"]');
  if (assignmentBtn && isElementVisible(assignmentBtn)) {
    candidates.push(assignmentBtn);
  }

  // 2. Elementos con atributos relacionados a cesionario (EXCLUYENDO ESTRICTAMENTE COLABORADORES)
  const allCandidates = Array.from(document.querySelectorAll('*')).filter(el => {
    if (el.closest('#respond-radar-widget, #radar-dom-scan-modal, #radar-flash-hud')) return false;
    if (el.closest('[data-pw="btn-collaborators"], [data-pendo*="collaborat"], [aria-label*="colabora"]')) return false;
    if (el.classList?.contains('icon-people') || el.querySelector?.('.icon-people')) return false;

    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.top > 120 || r.left < 150) return false;
    if (r.width > 280 || r.height > 65 || r.height < 15) return false;

    const t = (el.innerText || el.textContent || '').trim().toLowerCase();
    const aria = (el.getAttribute('aria-label') || '').toLowerCase();
    const title = (el.getAttribute('title') || '').toLowerCase();
    const pendo = (el.getAttribute('data-pendo') || '').toLowerCase();

    return (
      pendo.includes('messages-assignment') ||
      t === 'sin asignar' ||
      t.startsWith('sin asignar') ||
      t === 'sales agent' ||
      t.startsWith('sales agent') ||
      t === 'desasignar' ||
      t === 'unassigned' ||
      aria.includes('cesionario') ||
      aria.includes('assignee') ||
      title.includes('cesionario')
    );
  });

  for (const c of allCandidates) {
    if (!candidates.includes(c)) candidates.push(c);
  }

  return candidates;
}

async function openAssigneeMenu() {
  if (findAsignarAMiMenuItem()) return true;

  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }

  // 1. Selector directo Respond.io (esperar hasta ~110ms a que Radix monte el listbox antes de re-clickear)
  const primaryTrigger = document.querySelector('[data-pendo="messages-assignment"] button[role="combobox"], [data-pendo="messages-assignment"] button, button[data-pendo="messages-assignment"]');
  if (primaryTrigger) {
    clickElementByCoordinates(primaryTrigger);
    triggerRadixClick(primaryTrigger);
    if (typeof primaryTrigger.click === 'function') primaryTrigger.click();
    for (let t = 0; t < 6; t++) {
      await new Promise(r => setTimeout(r, 18));
      if (findAsignarAMiMenuItem()) return true;
    }
  }

  // 2. Elementos detectados en findHeaderAssigneeElements (que NUNCA tocan colaboradores)
  const candidates = findHeaderAssigneeElements();

  for (const el of candidates) {
    if (el === primaryTrigger) continue;
    clickElementByCoordinates(el);
    triggerRadixClick(el);
    const clickable = el.closest('button, [role="button"], [data-state], div') || el;
    clickElementByCoordinates(clickable);
    triggerRadixClick(clickable);

    await new Promise(r => setTimeout(r, 24));
    if (findAsignarAMiMenuItem()) return true;
  }

  // 3. Fallback: buscar botones combobox en la cabecera (EXCLUYENDO ESTRICTAMENTE BOTONES DE COLABORADORES)
  const dropdownTriggers = Array.from(document.querySelectorAll('button[role="combobox"], [data-pendo*="assignment"] button')).filter(b => {
    if (b === primaryTrigger) return false;
    if (b.closest('[data-pw="btn-collaborators"], [data-pendo*="collaborat"], [aria-label*="colabora"]')) return false;
    if (b.querySelector('.icon-people, .icon-user-add')) return false;
    const r = b.getBoundingClientRect();
    return r.top < 100 && r.left > 150 && r.left < 850;
  });

  for (const trigger of dropdownTriggers) {
    clickElementByCoordinates(trigger);
    triggerRadixClick(trigger);
    await new Promise(r => setTimeout(r, 24));
    if (findAsignarAMiMenuItem()) return true;
  }

  triggerCtrlMShortcut();
  await new Promise(r => setTimeout(r, 28));
  if (findAsignarAMiMenuItem()) return true;

  return false;
}

function findAsignarAMiMenuItem() {
  const selfIdentity = resolveDomSelfIdentity();
  const domIsCustomSeat = selfIdentity.isCustomRespondSeat;

  // 1. Selector exacto directo basado en el DOM de Radix Vue de Respond.io (verificado en respond_dump.html y logs)
  const directSelf = document.querySelector('[role="option"][label="Asignar a mí"], [role="option"][label*="Asignar a m" i], [role="option"][label*="Assign to me" i], [data-radix-vue-collection-item][label="Asignar a mí"]');
  if (directSelf && isElementVisible(directSelf)) return directSelf;
  if (!domIsCustomSeat) {
    const directDaniela = document.querySelector('[role="option"][label*="Daniela Tacuri" i]');
    if (directDaniela && isElementVisible(directDaniela)) return directDaniela;
  }

  // 2. Buscar opciones dentro del menú desplegable de Radix / Reka (EXCLUYENDO MENÚS AJENOS)
  const options = Array.from(document.querySelectorAll('[role="option"], [data-radix-vue-collection-item], [role="listbox"] div'));

  for (const opt of options) {
    if (!isElementVisible(opt)) continue;
    const lbl = (opt.getAttribute('label') || '').toLowerCase().trim();
    const txt = (opt.innerText || opt.textContent || '').toLowerCase().trim();
    const matchesDomSelf = selfIdentity.allSelfNames.some(c =>
      doesDomSelfCandidateMatch(lbl, c) || doesDomSelfCandidateMatch(txt, c)
    );

    if (
      lbl === 'asignar a mí' ||
      lbl === 'asignar a mi' ||
      lbl.startsWith('asignar a mí') ||
      lbl.startsWith('asignar a mi') ||
      lbl === 'assign to me' ||
      lbl.startsWith('assign to me') ||
      matchesDomSelf ||
      (!domIsCustomSeat && (
        lbl.includes('daniela tacuri') ||
        (lbl.includes('daniela') && !lbl.includes('moya'))
      )) ||
      txt === 'asignar a mí' ||
      txt === 'asignar a mi' ||
      txt.startsWith('asignar a mí') ||
      txt.startsWith('asignar a mi') ||
      txt === 'assign to me' ||
      txt.startsWith('assign to me') ||
      (!domIsCustomSeat && (
        txt.includes('daniela tacuri') ||
        (txt.includes('daniela') && !txt.includes('moya'))
      ))
    ) {
      return opt.closest('[role="option"], [data-radix-vue-collection-item]') || opt;
    }
  }

  return null;
}

// Ejecutar asignación automática flash de la conversación al usuario ("Asignar a mí")
async function assignConversationToMe() {
  // 1. Si ya está la opción montada, clickearla inmediatamente
  let item = findAsignarAMiMenuItem();
  if (item) {
    clickElementByCoordinates(item);
    triggerRadixClick(item);
    if (typeof item.click === 'function') item.click();
    return true;
  }

  // 2. Abrir menú de Cesionario
  await openAssigneeMenu();

  // 3. Esperar ultra-rápido a que monte el dropdown si hiciera falta (polling cada 12ms con yield)
  for (let attempt = 0; attempt < 35; attempt++) {
    item = findAsignarAMiMenuItem();
    if (item) {
      clickElementByCoordinates(item);
      triggerRadixClick(item);
      if (typeof item.click === 'function') item.click();
      return true;
    }
    if (attempt === 12 && !document.querySelector('[role="listbox"]')) {
      await openAssigneeMenu();
    }
    await new Promise(r => setTimeout(r, 15));
  }

  // Si quedó el menú Radix abierto y no hubo coincidencia, cerrarlo directo sobre el listbox sin propagar Escape global a window
  try {
    const openListbox = Array.from(document.querySelectorAll('[role="listbox"]')).find(lb => isElementVisible(lb));
    if (openListbox) {
      openListbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: false, cancelable: true }));
    }
  } catch (e) { }

  return false;
}

function getOpenChatAssigneeStatus() {
  // 1. Localizar el contenedor oficial de asignación de la conversación activa
  const assignmentContainer = document.querySelector('[data-pendo="messages-assignment"]');
  const triggerEl = assignmentContainer ? (
    assignmentContainer.querySelector('[variant="trigger"][label]') ||
    assignmentContainer.querySelector('[label]') ||
    assignmentContainer.querySelector('button')
  ) : null;
  const label = (triggerEl?.getAttribute('label') || '').trim();
  const truncText = (assignmentContainer?.querySelector('.dls\\:truncate, [class*="truncate"]')?.innerText || '').trim();
  const rawAssignText = (assignmentContainer?.innerText || '').trim();
  const fullAssigneeText = `${label} ${truncText} ${rawAssignText}`.toLowerCase();

  // Selector específico del encabezado de la conversación activa (NUNCA main header para evitar leer las pestañas del navegador)
  const chatHeader = document.querySelector('[data-pw="conversation-header"], [class*="conversation-view"] header, [class*="chat-header"], [class*="conversation-header"]') ||
    document.querySelector('#messenger [data-pw="lbl-contact-name"]')?.closest?.('[class*="border-b"]') ||
    null;
  const chatHeaderText = (chatHeader?.innerText || '').toLowerCase();

  // Vista de chat central EXCLUSIVA del hilo activo (NUNCA <main>, que incluye la lista lateral de todos los chats)
  const fullConversationView = document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [data-pw="conversation-view"], [class*="conversation-view"]');
  const chatPaneText = (fullConversationView?.innerText || '').toLowerCase();

  // -------------------------------------------------------------------------
  // PASO 0 (MÁXIMA PRIORIDAD ABSOLUTA - INFRANQUEABLE):
  // FILTRO DE SEGURIDAD ESTRICTA EN LIFECYCLE STAGE ("PROCESS"), COMPAÑEROS HUMANOS Y DIEGO TACURI.
  // Se evalúa ANTES de cualquier botón "Asumir", "Sales Agent" o "Unassigned".
  // NINGÚN BOTÓN NI BOT ICON PUEDE INVALIDAR LA ETAPA "PROCESS" O LA ASIGNACIÓN A UN COMPAÑERO.
  // -------------------------------------------------------------------------

  // 0.A CANDADO DE LIFECYCLE STAGE EN CABECERA DEL CHAT ABIERTO (Ej. "✅ Process" de Alexis Carrillo / Gabriela Moya)
  if (chatHeader) {
    const headerChips = chatHeader.querySelectorAll('.lifecycle-variant, [class*="lifecycle"], [data-pw*="lifecycle"], .v-chip, [class*="chip"], button');
    for (const hChip of headerChips) {
      const hTxt = (hChip.innerText || hChip.textContent || '').toLowerCase().trim();
      if (hTxt && hTxt.length <= 28 && !hTxt.includes('new lead') && !hTxt.includes('nuevo')) {
        if (/\b(?:process|proceso|assigned|asignado|customer|cliente|follow|seguimiento|offer|oferta|booked|agendado|lost|perdido|vip|fu|qualified|calificado)\b/i.test(hTxt)) {
          console.log(`🛡️ [FlashApartador] BLOQUEO ESTRICTO: Cabecera del chat muestra Lifecycle Stage "${hTxt}" (NO es New Lead). Pertenece a compañero previo / auto-close. RECHAZADO.`);
          return { isAllowed: false, isMine: false, isOtherHuman: true, isSalesAgent: false, isUnassigned: false, name: `Etapa ${hTxt}` };
        }
      }
    }
  }

  // 0.B CANDADO DE WORKFLOW RECHAZADO ("Workflow fxking nuevos leads IA - CLONE ended" SIN "Assigned to Sales agent"):
  // Cuando un lead reciclado de un compañero (en etapa Process) da clic en un anuncio y dice "SECRETO",
  // el Workflow fxking nuevos leads IA empieza e INMEDIATAMENTE termina ("ended") sin asignarlo a Sales agent.
  if (
    (chatPaneText.includes('workflow fxking nuevos leads ia - clone ended') || chatPaneText.includes('workflow fxking nuevos leads ia ended')) &&
    !chatPaneText.includes('assigned to sales agent by workflow') &&
    !chatPaneText.includes('asignado a sales agent')
  ) {
    console.log('🛡️ [FlashApartador] BLOQUEO ESTRICTO: El Workflow de Nuevos Leads terminó sin asignar a Sales Agent (Lead antiguo/en Process de un compañero). RECHAZADO.');
    return { isAllowed: false, isMine: false, isOtherHuman: true, isSalesAgent: false, isUnassigned: false, name: 'Rechazado por Workflow (Lead Antiguo)' };
  }

  // A. Diego Tacuri (Pertenece a Diego - ESTRICTAMENTE PROHIBIDO TOCAR)
  if (
    fullAssigneeText.includes('diego tacuri') ||
    fullAssigneeText.includes('diego tacu') ||
    fullAssigneeText.includes('dutandiego') ||
    fullAssigneeText.includes('1073785') ||
    /\bdiego\b/i.test(fullAssigneeText) ||
    /\bdiego\b/i.test(chatHeaderText) ||
    chatPaneText.includes('assigned to diego') ||
    chatPaneText.includes('asignado a diego')
  ) {
    console.log('🛡️ [FlashApartador] Chat asignado a Diego Tacuri detectado. Pertenece a Diego, NO TOCAR.');
    return { isAllowed: false, isMine: false, isOtherHuman: true, isSalesAgent: false, isUnassigned: false, name: 'Diego Tacuri' };
  }

  // B. Operador activo / sesión Respond.io / Daniela Tacuri / último evento "Asignado a ti" (Ya nos pertenece en esta cuenta)
  const selfIdentity = resolveDomSelfIdentity();
  const isLoggedSelfAssignee = selfIdentity.allSelfNames.some(c => doesDomSelfCandidateMatch(fullAssigneeText, c));
  const matchesLegacyDaniela = !selfIdentity.isCustomRespondSeat && (
    fullAssigneeText.includes('daniela tacuri') ||
    (fullAssigneeText.includes('daniela') && !fullAssigneeText.includes('moya'))
  );
  const latestThreadAssignTarget = (() => {
    if (!chatPaneText) return '';
    const evRe = /(?:asignado\s+a|assigned(?:\s+this\s+(?:person|contact|conversation))?\s+to|asign[oó](?:\s+a\s+esta\s+persona|\s+este\s+contacto)?\s+a)\s+([^\n.,;]+)/gi;
    let lastTarget = '';
    let m;
    while ((m = evRe.exec(chatPaneText)) !== null) {
      lastTarget = String(m[1] || '').trim().toLowerCase();
    }
    return lastTarget;
  })();
  const isLatestThreadAssignToSalesAgent = Boolean(
    latestThreadAssignTarget &&
    (
      latestThreadAssignTarget.startsWith('sales agent') ||
      latestThreadAssignTarget.startsWith('sales_agent') ||
      latestThreadAssignTarget.startsWith('ai agent') ||
      latestThreadAssignTarget.startsWith('agente ia') ||
      latestThreadAssignTarget.startsWith('agente de ia')
    )
  );
  const isLatestThreadAssignToMe = (() => {
    if (!/^(?:ti|you)\b/.test(latestThreadAssignTarget)) return false;
    const hdrLow = fullAssigneeText.trim();
    if (
      !hdrLow ||
      hdrLow === 'asignar' ||
      hdrLow === 'assign' ||
      hdrLow.includes('sin asignar') ||
      hdrLow.includes('unassigned') ||
      isKnownAiAgentLabelOrAttr(hdrLow)
    ) {
      return false;
    }
    const isStaticTm = typeof isStaticProtectedTeammateLabel === 'function'
      ? isStaticProtectedTeammateLabel(hdrLow)
      : (typeof TEAMMATE_NAMES !== 'undefined' && TEAMMATE_NAMES.some(n => hdrLow.includes(n))) ||
        (typeof TEAMMATE_SHORT_REGEX !== 'undefined' && TEAMMATE_SHORT_REGEX.some(re => re.test(hdrLow)));
    return !isStaticTm;
  })();
  if (isLoggedSelfAssignee || matchesLegacyDaniela || isLatestThreadAssignToMe) {
    if (isLatestThreadAssignToMe) {
      const cleanHdr = (label || truncText || '').trim();
      if (cleanHdr && cleanHdr.length >= 3 && !cleanHdr.toLowerCase().includes('diego')) {
        try {
          if (typeof window !== 'undefined') {
            window.__radarLastSelfAssignedLabel = cleanHdr;
            if (!cleanHdr.includes('...')) window.__radarSessionUserName = cleanHdr;
          }
        } catch (e) {}
      }
    }
    return { isAllowed: false, isMine: true, isOtherHuman: false, isSalesAgent: false, isUnassigned: false, name: label || selfIdentity.primaryName || 'Daniela Tacuri' };
  }

  // B2. Si el evento MÁS RECIENTE del hilo es literalmente "Asignado a Sales agent" (ej. el workflow reasignó a la IA
  // justo después de "Asignado a ti" mientras la cabecera aún tarda ~150ms en cambiar de nombre a Sales agent):
  if (isLatestThreadAssignToSalesAgent) {
    return { isAllowed: true, isSalesAgent: true, isUnassigned: false, isOtherHuman: false, name: 'Sales agent' };
  }

  // C. Compañeros del equipo humano (Meredith, Claudia, Sole, Dorian, etc.)
  if (
    (typeof isTeammateName === 'function' && (isTeammateName(fullAssigneeText) || isTeammateName(chatHeaderText))) ||
    fullAssigneeText.includes('meredith') ||
    chatHeaderText.includes('meredith')
  ) {
    const tmName = fullAssigneeText.includes('meredith') ? 'Meredith' : fullAssigneeText;
    console.log(`🛡️ [FlashApartador] Chat asignado a compañero ("${tmName}") detectado en cesionario/cabecera. RECHAZADO.`);
    return { isAllowed: false, isOtherHuman: true, isUnassigned: false, isSalesAgent: false, name: tmName };
  }

  // D. Detección en eventos del chat de asignación a compañero ("Assigned to Meredith", etc.)
  if (typeof TEAMMATE_NAMES !== 'undefined') {
    for (const tm of TEAMMATE_NAMES) {
      if (selfIdentity.allSelfNames.some(c => doesDomSelfCandidateMatch(tm, c) || doesDomSelfCandidateMatch(c, tm))) continue;
      if (tm.length >= 3) {
        if (
          chatPaneText.includes(`assigned to ${tm}`) ||
          chatPaneText.includes(`asignado a ${tm}`) ||
          chatPaneText.includes(`assigned this person to ${tm}`) ||
          chatPaneText.includes(`assigned this contact to ${tm}`) ||
          chatPaneText.includes(`asignó a esta persona a ${tm}`) ||
          chatPaneText.includes(`asignó este contacto a ${tm}`)
        ) {
          console.log(`🛡️ [FlashApartador] Evento en chat indica asignación activa a compañero "${tm}". RECHAZADO.`);
          return { isAllowed: false, isOtherHuman: true, isUnassigned: false, isSalesAgent: false, name: tm };
        }
      }
    }
  }

  // E / PASO 1: Distinguir Agente IA / Sales Agent / Sin asignar vs Asesor Humano
  const lowerLbl = label.toLowerCase();
  const truncLower = truncText.toLowerCase();
  const rawLower = rawAssignText.toLowerCase();
  const hasBotIcon = !!assignmentContainer?.querySelector(
    '.icon-custom-user-square-bold, [class*="custom-user"], [class*="robot"], [class*="ai-agent"], [data-id*="ai-agent"]'
  );
  const hasHumanAvatarImg = !!assignmentContainer?.querySelector('img[src*="avatar"], img[src*="googleusercontent"]');
  const earlyTakeover = findAsumirButton();
  const isLabelBotEmoji = /^[\p{Extended_Pictographic}\s]+$/u.test(label) || lowerLbl.includes('🤑') || lowerLbl.includes('😎') || lowerLbl.includes('🤖');
  const isAiOrBotLabel = (
    isLabelBotEmoji ||
    isKnownAiAgentLabelOrAttr(label) ||
    isKnownAiAgentLabelOrAttr(truncLower) ||
    !!assignmentContainer?.querySelector('[data-id*="ai-agent"]') ||
    (hasBotIcon && (!label || isKnownAiAgentLabelOrAttr(label)))
  );

  // B-pre. Si hay botón "Asumir", evento más reciente "Asignado a Sales agent" o Agente IA / Sales Agent activo (SOLO IA)
  if (
    earlyTakeover ||
    isLatestThreadAssignToSalesAgent ||
    (
      !hasHumanAvatarImg &&
      (
        isAiOrBotLabel ||
        fullAssigneeText.includes('sales agent') ||
        fullAssigneeText.includes('sales_agent') ||
        fullAssigneeText.includes('ai agent') ||
        fullAssigneeText.includes('agente ia') ||
        fullAssigneeText.includes('agente de ia') ||
        (hasBotIcon && fullAssigneeText.includes('agent')) ||
        fullAssigneeText.includes('🤑') ||
        fullAssigneeText.includes('😎') ||
        fullAssigneeText.includes('🤖')
      )
    )
  ) {
    return { isAllowed: true, isSalesAgent: true, isUnassigned: false, isOtherHuman: false, name: label || truncText || 'Sales agent' };
  }

  // A. Sin Asignar explícito (en inglés o español, incluido botón "Asignar" vacío)
  const isPlaceholderAssign = (lowerLbl === 'asignar' || lowerLbl === 'assign' || truncLower === 'asignar' || truncLower === 'assign' || (!label && rawLower === 'asignar'));
  const isEmptyAssignTriggerWithIcon = Boolean(
    assignmentContainer &&
    !hasHumanAvatarImg &&
    !label &&
    !truncLower &&
    !rawLower &&
    assignmentContainer.querySelector('i, svg')
  );
  if (
    fullAssigneeText.includes('sin asignar') ||
    fullAssigneeText.includes('unassigned') ||
    fullAssigneeText.includes('desasignar') ||
    isPlaceholderAssign ||
    isEmptyAssignTriggerWithIcon ||
    (chatHeaderText.includes('unassigned') && !chatHeaderText.includes('assigned to')) ||
    (hasBotIcon && !label)
  ) {
    return { isAllowed: true, isUnassigned: true, isSalesAgent: false, isOtherHuman: false, name: 'Sin asignar' };
  }

  // E. Asesor humano con nombre en el label (después de descartar IA / Sin asignar)
  if (
    label.length >= 2 &&
    !lowerLbl.includes('asignar') &&
    !lowerLbl.includes('unassigned')
  ) {
    console.log(`🛡️ [FlashApartador] Chat asignado a asesor humano "${label}". RECHAZADO.`);
    return { isAllowed: false, isOtherHuman: true, isUnassigned: false, isSalesAgent: false, name: label };
  }

  // F. Avatar humano en el contenedor de asignación
  if (hasHumanAvatarImg) {
    console.log('🛡️ [FlashApartador] Avatar humano de compañero detectado en asignación. RECHAZADO.');
    return { isAllowed: false, isOtherHuman: true, isUnassigned: false, isSalesAgent: false, name: 'Asesor Humano' };
  }

  // Menú desplegable abierto con selección de compañero
  const checkedOption = document.querySelector('[role="option"][aria-selected="true"], [role="option"][data-state="checked"]');
  if (checkedOption) {
    const optLabel = (checkedOption.getAttribute('label') || checkedOption.innerText || '').toLowerCase().trim();
    if (optLabel && !optLabel.includes('sin asignar') && !optLabel.includes('desasignar') && !optLabel.includes('unassigned') && !optLabel.includes('sales agent') && !optLabel.includes('sales')) {
      console.log(`🛡️ [FlashApartador] Asesor seleccionado actualmente en menú: "${optLabel}". RECHAZADO.`);
      return { isAllowed: false, isOtherHuman: true, isUnassigned: false, name: optLabel };
    }
  }

  // -------------------------------------------------------------------------
  // PASO 3: DEFAULT DE MÁXIMA SEGURIDAD (FAIL-SAFE)
  // -------------------------------------------------------------------------
  console.log('🛡️ [FlashApartador] Cabecera no confirmada como "Sin asignar" ni "Sales agent". Omitido por seguridad.');
  return { isAllowed: false, isOtherHuman: true, isUnassigned: false, name: 'Asignado a tercero' };
}

// -------------------------------------------------------------------------
// Apertura y Navegación Suave SPA (Sin Recargar la Página)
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

  // 2. Click nativo directo sobre la tarjeta y el link (sin depender de coordenadas en pantalla)
  if (typeof innerClickable.click === 'function') innerClickable.click();
  if (linkEl && typeof linkEl.click === 'function') linkEl.click();

  return true;
}

async function performSmoothNavigation(conversationId, targetUrl) {
  const cIdStr = String(conversationId || '');
  console.log(`🚀 [RespondRadar] Solicitud de navegación suave SPA: ${cIdStr || targetUrl}`);

  // 1. Primer intento: Si la tarjeta ya existe en el DOM del inbox (barra lateral izquierda)
  if (cIdStr) {
    const rawCards = Array.from(document.querySelectorAll('a.conversation-list--item, [data-pw="link-convo-item"], a[href*="/inbox/"]'));
    const card = rawCards.find(c => {
      const href = c.getAttribute('href') || '';
      return href.endsWith(`/${cIdStr}`) || href.includes(`/${cIdStr}?`) || href.includes(`/${cIdStr}/`);
    });

    if (card) {
      console.log(`✨ [RespondRadar] Tarjeta encontrada en lista lateral. Abriendo directamente en 0ms.`);
      openInboxCard(card);
      return true;
    }
  }

  // 2. Segundo intento: Disparar evento a page_bridge.js (MAIN WORLD) para navegar vía Vue Router
  const bridgePromise = new Promise((resolve) => {
    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        window.removeEventListener('RADAR_SPA_NAVIGATE_RESULT', onResult);
        resolve(false);
      }
    }, 1200);

    const onResult = (e) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        window.removeEventListener('RADAR_SPA_NAVIGATE_RESULT', onResult);
        resolve(e.detail?.success || false);
      }
    };

    window.addEventListener('RADAR_SPA_NAVIGATE_RESULT', onResult);
    window.dispatchEvent(new CustomEvent('RADAR_SPA_NAVIGATE', {
      detail: { conversationId: cIdStr, url: targetUrl }
    }));
  });

  const bridgeOk = await bridgePromise;
  if (bridgeOk) {
    console.log(`✨ [RespondRadar] Navegación completada vía Bridge Vue Router.`);
    // Opcional: verificar si la tarjeta apareció tras 150ms para seleccionarla en el sidebar
    setTimeout(() => {
      if (cIdStr) {
        const rawCards = Array.from(document.querySelectorAll('a.conversation-list--item, [data-pw="link-convo-item"], a[href*="/inbox/"]'));
        const card = rawCards.find(c => {
          const href = c.getAttribute('href') || '';
          return href.endsWith(`/${cIdStr}`) || href.includes(`/${cIdStr}?`) || href.includes(`/${cIdStr}/`);
        });
        if (card) openInboxCard(card);
      }
    }, 150);
    return true;
  }

  // 3. Tercer intento: History API en el content script como respaldo
  try {
    const path = targetUrl && targetUrl.startsWith('http') ? new URL(targetUrl).pathname : targetUrl;
    if (path && window.location.pathname !== path) {
      window.history.pushState(window.history.state || {}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
      return true;
    }
  } catch (err) { }

  return false;
}

