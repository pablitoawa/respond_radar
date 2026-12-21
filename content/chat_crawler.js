// RespondRadar - Módulo 4: Rastreador de Chats, Análisis de Mensajes y Burbujas
// content/chat_crawler.js

// -------------------------------------------------------------------------
// Obtención y Análisis de Tarjetas del Sidebar Izquierdo
// -------------------------------------------------------------------------

function getInboxCards() {
  const selectors = [
    'a[href*="/inbox/"]',
    '[data-pw="link-convo-item"]',
    'a.conversation-list--item',
    '.v-virtual-scroll__item',
    '[class*="conversation-list-item"]'
  ];
  const candidates = Array.from(document.querySelectorAll(selectors.join(', ')));
  const validCards = [];
  const seenKeys = new Set();

  for (const el of candidates) {
    if (el.closest('#respond-radar-widget') || el.closest('#radar-dom-scan-modal') || el.closest('#radar-crawl-result-modal') || el.closest('#radar-inpage-sale-modal')) continue;

    const cardEl = el.matches('a[href*="/inbox/"], a.conversation-list--item, [data-pw="link-convo-item"]')
      ? el
      : (el.querySelector('a[href*="/inbox/"], [data-pw="link-convo-item"]') || el);

    const rect = cardEl.getBoundingClientRect();
    if (rect.width < 100 || rect.left > 480) continue;

    const convId = extractCardConversationId(cardEl);
    const name = getCardContactName(cardEl);

    if (!name || name === 'Desconocido' || name === 'Lead Seleccionado') continue;
    if (convId === 'inbox' || convId === 'space') continue;

    const key = convId || `name_${name.toLowerCase().trim()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    validCards.push(cardEl);
  }

  return validCards;
}

function analyzeInboxCard(card) {
  if (!card) return null;
  const text = (card.innerText || '').trim();
  let name = getCardContactName(card);
  let convId = extractCardConversationId(card);
  if (!convId) {
    const link = card.querySelector('a[href*="/inbox/"]') || card.closest('a[href*="/inbox/"]');
    if (link && link.href) {
      const m = link.href.match(/\/inbox\/([^/?#]+)/);
      if (m) convId = m[1];
    }
  }

  let unreadCount = 0;
  const badges = card.querySelectorAll('[class*="badge"], [class*="Badge"], [class*="counter"], [class*="unread"], [class*="rounded-full"], span, div');
  for (const b of badges) {
    if (b.classList?.contains('radar-chat-badge')) continue;
    const val = (b.textContent || '').trim();
    if (/^\d{1,3}$/.test(val) && b.children.length === 0) {
      const num = parseInt(val, 10);
      if (num > 0 && num < 100) {
        const parentText = (b.parentElement?.textContent || '').trim();
        if (!parentText.includes(':') && !/\b(?:oct|sep|ago|jul|jun|may|abr|mar|feb|ene)\b/i.test(parentText)) {
          unreadCount = num;
          break;
        }
      }
    }
  }

  let isOutgoingArrow = false;
  let isIncomingArrow = false;

  if (text.includes('↗') || text.includes('Tú:') || text.includes('You:')) {
    isOutgoingArrow = true;
  }
  if (text.includes('↙')) {
    isIncomingArrow = true;
  }

  const svgs = card.querySelectorAll('svg');
  svgs.forEach(svg => {
    if (svg.closest('[class*="channel"], [class*="avatar"]')) return;

    const elementsToCheck = [svg, svg.parentElement, ...Array.from(svg.querySelectorAll('*'))];
    elementsToCheck.forEach(el => {
      if (!el) return;
      const s = window.getComputedStyle(el);
      const str = `${s.color} ${s.fill} ${s.stroke} ${el.getAttribute('fill') || ''} ${el.getAttribute('stroke') || ''} ${el.getAttribute('class') || ''}`.toLowerCase();

      if (
        str.includes('rgb(0,') || str.includes('rgb(2,') || str.includes('rgb(14,') || str.includes('rgb(56,') ||
        str.includes('rgb(59,') || str.includes('rgb(96,') || str.includes('rgb(147,') || str.includes('rgb(37,') ||
        str.includes('#38bdf8') || str.includes('#60a5fa') || str.includes('#3b82f6') || str.includes('#2563eb') ||
        str.includes('blue') || str.includes('sky') || str.includes('primary')
      ) {
        isOutgoingArrow = true;
      }

      if (
        str.includes('rgb(245,') || str.includes('rgb(249,') || str.includes('rgb(251,') || str.includes('rgb(234,') ||
        str.includes('rgb(217,') || str.includes('rgb(255, 1') || str.includes('rgb(234, 88') ||
        str.includes('#f59e0b') || str.includes('#fb923c') || str.includes('#f97316') || str.includes('#ea580c') ||
        str.includes('amber') || str.includes('orange') || str.includes('warning')
      ) {
        isIncomingArrow = true;
      }

      const allAttrs = `${el.getAttribute('class') || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('data-pw') || ''}`.toLowerCase();
      if (allAttrs.includes('outgoing') || allAttrs.includes('sent') || allAttrs.includes('arrow-up-right') || allAttrs.includes('rotate-45')) {
        isOutgoingArrow = true;
      }
      if (allAttrs.includes('incoming') || allAttrs.includes('received') || allAttrs.includes('arrow-down-left') || allAttrs.includes('-rotate-45')) {
        isIncomingArrow = true;
      }

      const points = el.getAttribute('points') || '';
      const d = el.getAttribute('d') || '';
      if (points.includes('7 7 17 7 17 17') || d.includes('M7 17L17 7')) isOutgoingArrow = true;
      if (points.includes('17 17 7 17 7 7') || d.includes('M17 7L7 17')) isIncomingArrow = true;
    });
  });

  const timeStr = extractCardTime(text);

  let owner = 'Desconocido';

  // 1. Detección precisa en el contenedor de Cesionario de la tarjeta (Respond.io estándar)
  const assigneeEl = card.querySelector('[data-pw="messages-conversation-item-assignee"]');
  const assigneeAttrs = assigneeEl ? [
    assigneeEl.getAttribute('title') || '',
    assigneeEl.getAttribute('aria-label') || '',
    assigneeEl.getAttribute('data-tooltip') || '',
    assigneeEl.innerText || '',
    ...Array.from(assigneeEl.querySelectorAll('img[alt]')).map(i => i.alt || ''),
    ...Array.from(assigneeEl.querySelectorAll('[title]')).map(i => i.title || '')
  ].join(' ').toLowerCase() : '';

  const teammatesList = typeof TEAMMATE_NAMES !== 'undefined' ? TEAMMATE_NAMES : [];
  const crawlerSessionSeat = (typeof window !== 'undefined' && window.__radarSessionUserName ? window.__radarSessionUserName : '').trim().toLowerCase();
  const crawlerSelfRaw = (crawlerSessionSeat || (typeof radarOperatorName === 'string' ? radarOperatorName : '')).trim().toLowerCase();
  const crawlerSelfFirst = crawlerSelfRaw.split(/\s+/)[0] || '';
  const isCrawlerSelf = (s) => {
    if (!s || !crawlerSelfRaw || crawlerSelfRaw.length < 3 || crawlerSelfRaw.includes('diego')) return false;
    return s.includes(crawlerSelfRaw) || (
      crawlerSelfFirst.length >= 4 &&
      !crawlerSelfFirst.startsWith('diego') &&
      !crawlerSelfFirst.startsWith('admin') &&
      s.includes(crawlerSelfFirst) &&
      !(crawlerSelfFirst === 'daniela' && s.includes('moya'))
    );
  };

  if (assigneeEl) {
    const hasCardHumanImg = !!assigneeEl.querySelector('img[src*="googleusercontent"], img[src*="profile_avatar"], img[src*="avatar"]') &&
      !assigneeAttrs.includes('sales agent') && !assigneeAttrs.includes('ai agent') && !assigneeAttrs.includes('bot');
    const rawAssInner = (assigneeEl.innerText || '').trim();
    const hasCardInitials = !assigneeEl.querySelector('i, svg, img') && /^[a-zA-ZáéíóúÁÉÍÓÚñÑ]{1,3}$/.test(rawAssInner);
    if (
      assigneeEl.querySelector('.icon-custom-user-square-bold, [class*="custom-user"], [class*="robot"], [class*="ai-agent"], [data-id*="ai-agent"]') ||
      (!hasCardHumanImg && !hasCardInitials && !isCrawlerSelf(assigneeAttrs) && !assigneeAttrs.includes('diego') && !assigneeAttrs.includes('daniela') && !(assigneeAttrs && typeof isTeammateName === 'function' && isTeammateName(assigneeAttrs)) && !!assigneeEl.querySelector('i, svg'))
    ) {
      owner = 'Sales Agent'; // Icono de bot / IA / sin foto (se confirmará nombre real al abrir)
    } else if (!hasCardHumanImg || assigneeAttrs.includes('sales') || assigneeAttrs.includes('agent') || assigneeAttrs.includes('bot')) {
      if (
        isCrawlerSelf(assigneeAttrs) ||
        assigneeAttrs.includes('daniela tacuri') ||
        (assigneeAttrs.includes('daniela') && !assigneeAttrs.includes('moya'))
      ) {
        owner = 'Daniela (Mía)';
      } else if (
        assigneeAttrs.includes('diego tacuri') ||
        assigneeAttrs.includes('diego')
      ) {
        owner = 'Diego';
      } else if (
        assigneeAttrs.includes('sales agent') ||
        assigneeAttrs.includes('sales_agent') ||
        assigneeAttrs.includes('ai agent') ||
        assigneeAttrs.includes('agente ia') ||
        assigneeAttrs.includes('agente de ia') ||
        assigneeAttrs.includes('asistente ia') ||
        assigneeAttrs.includes('sales') ||
        assigneeAttrs.includes('agent') ||
        assigneeAttrs.includes('bot') ||
        /\p{Extended_Pictographic}/u.test(assigneeAttrs) ||
        /\p{Extended_Pictographic}/u.test(rawAssInner)
      ) {
        owner = 'Sales Agent';
      } else if (assigneeAttrs.includes('sin asignar') || assigneeAttrs.includes('unassigned')) {
        owner = 'Sin asignar';
      } else {
        for (const tm of teammatesList) {
          if (crawlerSelfRaw && (crawlerSelfRaw.includes(tm) || (tm.length >= 4 && tm === crawlerSelfFirst))) continue;
          if (assigneeAttrs.includes(tm)) {
            owner = tm;
            break;
          }
        }
      }
    } else {
      if (
        isCrawlerSelf(assigneeAttrs) ||
        assigneeAttrs.includes('daniela tacuri') ||
        (assigneeAttrs.includes('daniela') && !assigneeAttrs.includes('moya'))
      ) {
        owner = 'Daniela (Mía)';
      } else if (assigneeAttrs.includes('diego tacuri') || assigneeAttrs.includes('diego')) {
        owner = 'Diego';
      } else {
        for (const tm of teammatesList) {
          if (crawlerSelfRaw && (crawlerSelfRaw.includes(tm) || (tm.length >= 4 && tm === crawlerSelfFirst))) continue;
          if (assigneeAttrs.includes(tm)) {
            owner = tm;
            break;
          }
        }
      }
    }
  }

  // 2. Si aún es desconocido, buscar solo en menciones explícitas de asignación (NUNCA en el nombre del contacto)
  if (owner === 'Desconocido') {
    const textWithoutName = (card.innerText || '').replace(name, '').toLowerCase();
    if (
      textWithoutName.includes('sales agent') ||
      textWithoutName.includes('sales_agent') ||
      textWithoutName.includes('🤑') ||
      textWithoutName.includes('😎')
    ) {
      owner = 'Sales Agent';
    } else if (textWithoutName.includes('sin asignar') || textWithoutName.includes('unassigned')) {
      owner = 'Sin asignar';
    } else if (
      isCrawlerSelf(textWithoutName) ||
      textWithoutName.includes('daniela tacuri') ||
      (textWithoutName.includes('daniela') && !textWithoutName.includes('moya')) ||
      textWithoutName.includes('mía')
    ) {
      owner = 'Daniela (Mía)';
    } else if (
      textWithoutName.includes('diego tacuri') ||
      textWithoutName.includes('diego')
    ) {
      owner = 'Diego';
    } else {
      if (assigneeAttrs && typeof isTeammateName === 'function' && isTeammateName(assigneeAttrs)) {
        owner = assigneeAttrs;
      }
    }
  }

  let stage = 'Lead';
  if (text.includes('Customer')) stage = 'Customer';
  else if (text.includes('New Lead')) stage = 'New Lead';
  else if (text.includes('Assigned')) stage = 'Assigned';
  else if (text.includes('Process')) stage = 'Process';

  const isTrulyUnread = unreadCount > 0 && !isOutgoingArrow;

  let snippet = extractCardSnippet(card, name, timeStr);
  if (isDateString(snippet)) {
    snippet = '';
  }

  return {
    conversationId: convId || `tmp_${(name || 'chat').replace(/\s+/g, '_')}`,
    name: name || 'Desconocido',
    timeStr,
    unreadCount,
    isOutgoingArrow,
    isIncomingArrow,
    isTrulyUnread,
    owner,
    stage,
    snippet: snippet.slice(0, 120),
    url: convId ? `https://app.respond.io/space/${parseCurrentUrl().spaceId || '384258'}/inbox/${convId}` : ''
  };
}

function isFlashRunningNow() {
  return !!(window.__radarFlashActive || (typeof flashApartadorState !== 'undefined' && flashApartadorState.active));
}

function updateChatListBadges() {
  // Pausar mutación de insignias mientras corre el Auto-Apartador Flash para cero interferencia DOM
  if (isFlashRunningNow()) return;

  const cards = document.querySelectorAll('a.conversation-list--item, a[href*="/inbox/"], [data-pw="link-convo-item"]');
  if (!cards || cards.length === 0) return;

  isInternalDomUpdate = true;
  try {
    let storageChanged = false;
    let queueChanged = false;

    cards.forEach(card => {
      const cardConvId = extractCardConversationId(card);
      const titleEl = getCardTitleElement(card);
      if (!titleEl) return;

      let lead = cardConvId ? watchedLeads[cardConvId] : null;

      if (!lead && cardConvId && !dismissedLeads[cardConvId]) {
        const contactName = getCardContactName(card);
        if (contactName && Object.keys(autoAssignQueue).length > 0) {
          const now = Date.now();
          const isCardFresh = isCardActivityWithinWindow(card);

          for (const key in autoAssignQueue) {
            const item = autoAssignQueue[key];
            const age = now - (item.createdAt || item.assignedAt || 0);

            if (age > MAX_NAME_WINDOW_MS) {
              delete autoAssignQueue[key];
              queueChanged = true;
              continue;
            }

            if (!isCardFresh) {
              continue;
            }

            if (isContactNameMatch(contactName, item.leadName) || isContactNameMatch(contactName, key)) {
              delete autoAssignQueue[key];
              queueChanged = true;

              const prev = watchedLeads[cardConvId] || {};
              // 🔒 REGLA: Si ya tiene un dueño asignado (que no sea pending ni Sin asignar), mantener al primero que lo tomó!
              if (prev.owner && prev.owner !== 'pending' && prev.owner !== 'Sin asignar') {
                console.log(`🔒 [Radar] Contacto "${contactName}" ya pertenece a "${prev.owner}". Se conserva primer apartado, ignorando "${item.assignee}".`);
                lead = prev;
                break;
              }

              watchedLeads[cardConvId] = {
                ...prev,
                conversationId: cardConvId,
                spaceId: parseCurrentUrl().spaceId || prev.spaceId || '384258',
                name: contactName || prev.name,
                owner: item.assignee,
                targetPlan: item.plan || prev.targetPlan || 'Starter',
                addedAt: prev.addedAt || new Date().toISOString(),
                lastMessage: prev.lastMessage || '',
                lastMessageTime: prev.lastMessageTime || new Date().toISOString(),
                unreadCount: prev.unreadCount || 0
              };
              storageChanged = true;
              showAutoAssignToast(contactName, item.assignee, item.plan);
              lead = watchedLeads[cardConvId];
              break;
            }
          }
        }
      }

      // Buscar badge existente en toda la tarjeta
      let existingBadge = card.querySelector('.radar-chat-badge');

      if (lead) {
        const owner = lead.owner || 'mine';
        const isSold = lead.sale && lead.sale.isSold;

        let badgeClass = 'radar-chat-badge';
        let badgeText = '';

        if (owner === 'Danny') {
          badgeClass += ' team-danny';
          badgeText = '🔵 Danny';
        } else if (owner === 'Pz') {
          badgeClass += ' team-pz';
          badgeText = '🟣 Pz';
        } else if (owner === 'Diego') {
          badgeClass += ' team-diego';
          badgeText = '🟠 Diego';
        } else if (owner === 'Aracely') {
          badgeClass += ' team-aracely';
          badgeText = '🌸 Aracely';
        } else if (owner === 'Dylan') {
          badgeClass += ' team-dylan';
          badgeText = '🟢 Dylan';
        } else if (owner === 'Juan') {
          badgeClass += ' team-juan';
          badgeText = '🩵 Juan';
        } else if (owner === 'Yuquita') {
          badgeClass += ' team-yuquita';
          badgeText = '💛 Yuquita';
        } else if (owner === 'pending') {
          badgeClass += ' team-pending';
          badgeText = '⏳ Por asignarme';
        } else if (owner !== 'mine') {
          badgeClass += ' team-other';
          badgeText = `👤 ${owner}`;
        } else if (isSold) {
          badgeClass += ' team-sold';
          badgeText = (lead.sale && lead.sale.plan) ? `👑 Venta · ${lead.sale.plan}` : '👑 Venta';
        } else {
          const followUp = typeof getFollowUpStatus === 'function' ? getFollowUpStatus(lead.followUpDate) : null;
          const followUpSuffix = followUp ? ` · ${followUp.badge}` : '';
          const advisorLabel = typeof getRadarDisplayAdvisorName === 'function' ? getRadarDisplayAdvisorName() : 'Dey';

          if (lead.processStage) {
            const stageSlug = typeof getStageSlug === 'function' ? getStageSlug(lead.processStage) : '';
            badgeClass += ` team-mine stage-${stageSlug}`;
            if (followUp && (followUp.status === 'today' || followUp.status === 'overdue')) {
              badgeClass += ' has-urgent-followup';
            }
            badgeText = `⭐ ${advisorLabel} · ${lead.processStage}${followUpSuffix}`;
          } else {
            badgeClass += ' team-mine';
            if (followUp && (followUp.status === 'today' || followUp.status === 'overdue')) {
              badgeClass += ' has-urgent-followup';
            }
            const planText = (lead.targetPlan && lead.targetPlan !== 'Starter') ? ` · ${lead.targetPlan}` : '';
            badgeText = `⭐ ${advisorLabel}${planText}${followUpSuffix}`;
          }
        }

        if (existingBadge) {
          if (existingBadge.className !== badgeClass || existingBadge.textContent !== badgeText) {
            existingBadge.className = badgeClass;
            existingBadge.textContent = badgeText;
          }
        } else {
          existingBadge = document.createElement('span');
          existingBadge.className = badgeClass;
          existingBadge.textContent = badgeText;
        }

        // Limpiar cualquier badge previo que haya quedado dentro del título para que no se apriete con el nombre
        const titleBadges = titleEl.querySelectorAll('.radar-chat-badge');
        titleBadges.forEach(b => {
          if (b !== existingBadge) b.remove();
        });
        if (titleEl.classList.contains('radar-has-badge')) {
          titleEl.classList.remove('radar-has-badge');
        }

        // Posicionar el badge al lado del Lifecycle Stage ("New Lead", "Assigned", "Process", etc.)
        const stageEl = typeof getCardStageElement === 'function' ? getCardStageElement(card) : null;
        if (stageEl) {
          if (stageEl.classList.contains('v-chip') || stageEl.classList.contains('lifecycle-variant') || stageEl.matches('[class*="chip"], [class*="tag"]')) {
            const container = stageEl.parentElement;
            if (container) {
              container.style.display = 'flex';
              container.style.alignItems = 'center';
              container.style.flexWrap = 'nowrap';
            }
            if (existingBadge.previousElementSibling !== stageEl) {
              stageEl.insertAdjacentElement('afterend', existingBadge);
            }
          } else {
            if (existingBadge.parentElement !== stageEl) {
              stageEl.appendChild(existingBadge);
            }
          }
        } else {
          // Fallback a título si la tarjeta no tiene fila de lifecycle
          if (existingBadge.parentElement !== titleEl) {
            titleEl.appendChild(existingBadge);
          }
        }
      } else {
        if (existingBadge) {
          existingBadge.remove();
        }
        const titleBadges = titleEl.querySelectorAll('.radar-chat-badge');
        titleBadges.forEach(b => b.remove());
        if (titleEl.classList.contains('radar-has-badge')) {
          titleEl.classList.remove('radar-has-badge');
        }
      }
    });

    if (storageChanged || queueChanged) {
      safeStorageSet({
        ...(storageChanged ? { watchedLeads } : {}),
        ...(queueChanged ? { autoAssignQueue } : {})
      });
      if (storageChanged) {
        safeSendMessage({ type: 'UPDATE_BADGE' });
        updateWidgetUI();
      }
    }
  } finally {
    setTimeout(() => {
      isInternalDomUpdate = false;
    }, 50);
  }
}

const CRAWLER_START_TIME = Date.now();
const CRAWLER_WARMUP_MS = 4500; // 4.5s de gracia al cargar pestaña para evitar explosión de alertas
let lastGlobalAlertSoundTime = 0;
const lastSocketNotifyMap = new Map();

function scanInboxSidebar() {
  // Pausar rastreo de sidebar, frases y notificaciones de leads mientras corre el Auto-Apartador Flash
  if (isFlashRunningNow()) return;

  updateChatListBadges();

  const currentInfo = parseCurrentUrl();
  const chatCards = document.querySelectorAll('a[href*="/inbox/"], [role="listitem"], [class*="conversation-item"], [class*="chat-item"]');
  if (typeof scanMineCardsForSla === 'function') {
    scanMineCardsForSla(chatCards, currentInfo);
  }

  const hasPhrases = Array.isArray(customTrackingPhrases) && customTrackingPhrases.length > 0;
  if (Object.keys(watchedLeads).length === 0 && Object.keys(phraseTrackedLeads).length === 0 && !hasPhrases) return;

  const isAppFocused = document.hasFocus() && !document.hidden;
  const isWarmup = (Date.now() - CRAWLER_START_TIME) < CRAWLER_WARMUP_MS;

  let hasStorageChanges = false;
  let hasPhraseTrackedChanges = false;

  if (currentInfo.conversationId && !watchedLeads[currentInfo.conversationId]) {
    const activeName = getActiveContactName();
    if (activeName && activeName !== 'Lead Seleccionado') {
      for (const id in watchedLeads) {
        if (id.startsWith('log_') && isContactNameMatch(watchedLeads[id].name, activeName)) {
          const leadData = watchedLeads[id];
          delete watchedLeads[id];
          leadData.conversationId = currentInfo.conversationId;
          leadData.spaceId = currentInfo.spaceId || leadData.spaceId || '384258';
          leadData.url = window.location.href;
          watchedLeads[currentInfo.conversationId] = leadData;
          hasStorageChanges = true;
          break;
        }
      }
    }
  }

  chatCards.forEach(card => {
    const cardConvId = extractCardConversationId(card);
    if (!cardConvId) return;

    if (!watchedLeads[cardConvId]) {
      const cardName = getCardContactName(card);
      if (cardName) {
        for (const id in watchedLeads) {
          if (id.startsWith('log_') && isContactNameMatch(watchedLeads[id].name, cardName)) {
            const leadData = watchedLeads[id];
            delete watchedLeads[id];
            leadData.conversationId = cardConvId;
            leadData.spaceId = currentInfo.spaceId || '384258';
            leadData.url = `https://app.respond.io/space/${leadData.spaceId}/inbox/${cardConvId}`;
            watchedLeads[cardConvId] = leadData;
            hasStorageChanges = true;
            break;
          }
        }
      }
    }

    // Trackear silenciosamente (sin etiquetar como ⭐ Dey) si la tarjeta contiene la frase clave
    if (typeof matchesTrackingPhrase === 'function') {
      const cardRawText = card.innerText || '';
      if (matchesTrackingPhrase(cardRawText)) {
        // Si había quedado etiquetado como 'mine' por la versión anterior sin apartado manual, limpiarlo
        const existingWatched = watchedLeads[cardConvId];
        if (
          existingWatched &&
          existingWatched.owner === 'mine' &&
          !existingWatched.manuallyWatched &&
          !existingWatched.processStage &&
          !existingWatched.followUpDate &&
          !(existingWatched.sale && existingWatched.sale.isSold) &&
          !existingWatched.source
        ) {
          delete watchedLeads[cardConvId];
          hasStorageChanges = true;
        }

        if (!watchedLeads[cardConvId] && !phraseTrackedLeads[cardConvId]) {
          const cardName = getCardContactName(card) || `Lead #${cardConvId}`;
          phraseTrackedLeads[cardConvId] = {
            conversationId: cardConvId,
            spaceId: currentInfo.spaceId || '384258',
            name: cardName,
            trackedByPhrase: true,
            addedAt: new Date().toISOString(),
            lastMessage: '',
            lastMessageTime: new Date().toISOString(),
            unreadCount: 0
          };
          hasPhraseTrackedChanges = true;
        }
      }
    }

    const isWatched = !!watchedLeads[cardConvId];
    const isPhraseTracked = !isWatched && !!phraseTrackedLeads[cardConvId];
    if (!isWatched && !isPhraseTracked) return;

    const matchedLeadId = cardConvId;
    const lead = isWatched ? watchedLeads[matchedLeadId] : phraseTrackedLeads[matchedLeadId];
    const markLeadChanged = () => {
      if (isWatched) hasStorageChanges = true;
      else hasPhraseTrackedChanges = true;
    };

    const cardText = card.innerText || '';
    if (!cardText.trim()) return;

    let hasUnreadBadge = false;
    let unreadCountFound = 0;

    const badges = card.querySelectorAll('[class*="badge"], [class*="Badge"], [class*="counter"], [class*="unread"], span, div');
    for (const b of badges) {
      if (b.classList?.contains('radar-chat-badge')) continue;
      const val = b.innerText.trim();
      if (/^\d{1,3}$/.test(val) && b.children.length === 0) {
        const num = parseInt(val, 10);
        if (num > 0) {
          const rect = b.getBoundingClientRect();
          if (rect.width > 0 && rect.width < 45 && rect.height < 45) {
            hasUnreadBadge = true;
            unreadCountFound = num;
            break;
          }
        }
      }
    }

    const lines = cardText.split('\n').map(l => l.trim()).filter(Boolean);
    let snippet = '';
    if (lines.length >= 2) {
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!/^\d{1,2}:\d{2}/.test(line) && !line.includes('Lead') && line !== lead.name && !line.startsWith('🔵') && !line.startsWith('🟣') && !line.startsWith('🟠') && !line.startsWith('🌸') && !line.startsWith('🟢') && !line.startsWith('⏳') && !line.startsWith('⭐') && !line.startsWith('👑')) {
          snippet = line;
          break;
        }
      }
    }

    const isOutgoing = snippet.includes('↗') || snippet.startsWith('You:') || snippet.startsWith('Tú:') || cardText.includes('↗');

    if (isOutgoing) {
      lastDetectedSnippet[matchedLeadId] = snippet;
      if (lead.lastMessage !== snippet) {
        lead.lastMessage = snippet;
        markLeadChanged();
      }
      if (lead.unreadCount > 0 && !hasUnreadBadge) {
        lead.unreadCount = 0;
        markLeadChanged();
      }
      return;
    }

    const previousSnippet = lastDetectedSnippet[matchedLeadId] || lead.lastMessage;
    const isDifferentSnippet = snippet && snippet !== previousSnippet;
    const isCurrentActiveChat = currentInfo.conversationId === matchedLeadId && isAppFocused;

    if (hasUnreadBadge || (isDifferentSnippet && !isCurrentActiveChat)) {
      if (snippet) lastDetectedSnippet[matchedLeadId] = snippet;

      if (isDifferentSnippet || (unreadCountFound > (lead.unreadCount || 0))) {
        const newUnread = unreadCountFound || ((lead.unreadCount || 0) + 1);
        if (lead.lastMessage !== snippet || lead.unreadCount !== newUnread) {
          lead.lastMessage = snippet || 'Nuevo mensaje';
          lead.lastMessageTime = new Date().toISOString();
          lead.unreadCount = newUnread;
          if (lead.touchExcludedAt) {
            delete lead.touchExcludedAt;
            delete lead.touchExcludedMsgTime;
            delete lead.touchExcludedSnippet;
          }
          markLeadChanged();

          // Filtro inteligente de notificaciones:
          // 1. Descartar si el lead está silenciado manualmente (muted)
          const isMuted = !!lead.muted || (lead.mutedUntil && Date.now() < lead.mutedUntil);

          // 2. Descartar si el lead tiene fecha de promesa de pago futura (seguimiento pactado)
          const hasFutureFollowUp = (() => {
            if (!lead.followUpDate) return false;
            const now = new Date();
            const todayStr = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString().slice(0, 10);
            return lead.followUpDate > todayStr;
          })();

          // 3. Descartar si el mensaje es antiguo (Saturday, Tuesday, Yesterday, Oct 19, etc.)
          const timeEl = card.querySelector('time, [class*="time"], [data-pw*="time"], [class*="date"]');
          const timeText = (timeEl?.innerText || (typeof extractCardTime === 'function' ? extractCardTime(cardText) : '') || '').toLowerCase().trim();
          const isRecent = typeof isRecentMessageTimestamp === 'function' ? isRecentMessageTimestamp(timeText) : true;

          const shouldNotify = !isWarmup && (isPhraseTracked || !lead.owner || lead.owner === 'mine' || lead.owner === 'pending') && !isMuted && !hasFutureFollowUp && isRecent;
          if (shouldNotify) {
            const nowTime = Date.now();
            const lastNotify = lastSocketNotifyMap.get(matchedLeadId) || 0;
            if (nowTime - lastNotify >= 3000) {
              lastSocketNotifyMap.set(matchedLeadId, nowTime);
              if (nowTime - lastGlobalAlertSoundTime >= 3500) {
                lastGlobalAlertSoundTime = nowTime;
                playSalesAlertSound();
              }

              const isPending = lead.owner === 'pending';
              const stageTag = lead.processStage ? ` [${lead.processStage}]` : '';
              const payload = {
                contactName: isPending ? `${lead.name} [Por Asignar]` : `${lead.name}${stageTag}`,
                messageSnippet: lead.lastMessage,
                conversationId: matchedLeadId,
                spaceId: lead.spaceId || currentInfo.spaceId,
                fullUrl: `https://app.respond.io/space/${lead.spaceId || currentInfo.spaceId}/inbox/${matchedLeadId}`
              };

              if (isAppFocused) {
                showInPageToast(payload);
              } else {
                safeSendMessage({
                  type: 'NOTIFY_NEW_MESSAGE',
                  payload
                });
              }
            }
          }
        }
      }
    }

    if (isCurrentActiveChat && lead.unreadCount > 0) {
      lead.unreadCount = 0;
      markLeadChanged();
    }
  });

  if (hasStorageChanges) {
    safeStorageSet({ watchedLeads });
    safeSendMessage({ type: 'UPDATE_BADGE' });
    updateChatListBadges();
    if (typeof updateWidgetUI === 'function') updateWidgetUI();
  }
  if (hasPhraseTrackedChanges) {
    safeStorageSet({ phraseTrackedLeads });
  }
}

function bindAssignmentsToDom(assignments) {
  if (!Array.isArray(assignments) || assignments.length === 0) return;
  let hasChanges = false;
  let queueChanged = false;

  const activeUrl = parseCurrentUrl();
  const currentActiveConvId = activeUrl.conversationId;
  const currentActiveName = currentActiveConvId ? getActiveContactName() : null;
  const cards = document.querySelectorAll('a.conversation-list--item, a[href*="/inbox/"], [data-pw="link-convo-item"]');

  for (const item of assignments) {
    if (!item) continue;

    if (item.conversationId) {
      const prev = watchedLeads[item.conversationId] || {};
      if (prev.sale && prev.sale.isSold) continue;

      // 🔒 Si ya tiene dueño asignado (no pending ni Sin asignar), mantener al primero que lo tomó
      if (prev.owner && prev.owner !== 'pending' && prev.owner !== 'Sin asignar') {
        continue;
      }

      if (!watchedLeads[item.conversationId] || watchedLeads[item.conversationId].owner !== item.assignee) {
        watchedLeads[item.conversationId] = {
          ...prev,
          conversationId: item.conversationId,
          spaceId: item.spaceId || activeUrl.spaceId || prev.spaceId || '384258',
          name: item.leadName || prev.name || `Lead ${item.conversationId}`,
          owner: item.assignee,
          targetPlan: item.plan || prev.targetPlan || 'Starter',
          addedAt: prev.addedAt || new Date().toISOString(),
          lastMessage: prev.lastMessage || '',
          lastMessageTime: prev.lastMessageTime || new Date().toISOString(),
          unreadCount: prev.unreadCount || 0
        };
        hasChanges = true;
      }
      continue;
    }

    if (item.leadName) {
      const itemTime = item.createdAt || 0;
      const itemAge = itemTime ? (Date.now() - itemTime) : 0;
      const isSpecificName = /\d{6,}|[a-zA-ZáéíóúÁÉÍÓÚñÑ]{2,}\s+[a-zA-ZáéíóúÁÉÍÓÚñÑ]{2,}/.test(item.leadName);
      const allowedWindow = isSpecificName ? (12 * 60 * 60 * 1000) : (30 * 60 * 1000);
      if (itemAge > allowedWindow) {
        continue;
      }

      let matched = false;

      if (currentActiveConvId && !dismissedLeads[currentActiveConvId] && currentActiveName && currentActiveName !== 'Lead Seleccionado') {
        const activeCard = document.querySelector(`a[href*="/inbox/${currentActiveConvId}"]`)
          || document.querySelector('a.conversation-list--item[selected="true"], [data-pw="link-convo-item"][selected="true"]');
        const isLeadFresh = !activeCard || isCardActivityWithinWindow(activeCard);

        if (isLeadFresh && isContactNameMatch(currentActiveName, item.leadName)) {
          const prev = watchedLeads[currentActiveConvId] || {};
          if (prev.sale && prev.sale.isSold) {
            matched = true;
            continue;
          }

          // 🔒 Si ya tiene dueño asignado, respetar al primero que lo tomó y no cambiarlo
          if (prev.owner && prev.owner !== 'pending' && prev.owner !== 'Sin asignar') {
            matched = true;
            continue;
          }

          if (!watchedLeads[currentActiveConvId] || watchedLeads[currentActiveConvId].owner !== item.assignee) {
            watchedLeads[currentActiveConvId] = {
              ...prev,
              conversationId: currentActiveConvId,
              spaceId: activeUrl.spaceId || prev.spaceId || '384258',
              name: currentActiveName || prev.name,
              owner: item.assignee,
              targetPlan: item.plan || prev.targetPlan || 'Starter',
              addedAt: prev.addedAt || new Date().toISOString(),
              lastMessage: prev.lastMessage || '',
              lastMessageTime: prev.lastMessageTime || new Date().toISOString(),
              unreadCount: prev.unreadCount || 0
            };
            hasChanges = true;
            matched = true;
            showAutoAssignToast(currentActiveName, item.assignee, item.plan);
          }
        }
      }

      cards.forEach(card => {
        const cardConvId = extractCardConversationId(card);
        if (!cardConvId || dismissedLeads[cardConvId]) return;

        if (!isCardActivityWithinWindow(card)) return;

        const cardName = getCardContactName(card);
        if (cardName && isContactNameMatch(cardName, item.leadName)) {
          const prev = watchedLeads[cardConvId] || {};
          if (prev.sale && prev.sale.isSold) {
            matched = true;
            return;
          }

          // 🔒 Si ya tiene dueño asignado, respetar al primero que lo tomó
          if (prev.owner && prev.owner !== 'pending' && prev.owner !== 'Sin asignar') {
            matched = true;
            return;
          }

          if (!watchedLeads[cardConvId] || watchedLeads[cardConvId].owner !== item.assignee) {
            watchedLeads[cardConvId] = {
              ...prev,
              conversationId: cardConvId,
              spaceId: activeUrl.spaceId || prev.spaceId || '384258',
              name: cardName || prev.name,
              owner: item.assignee,
              targetPlan: item.plan || prev.targetPlan || 'Starter',
              addedAt: prev.addedAt || new Date().toISOString(),
              lastMessage: prev.lastMessage || '',
              lastMessageTime: prev.lastMessageTime || new Date().toISOString(),
              unreadCount: prev.unreadCount || 0
            };
            hasChanges = true;
            matched = true;
            showAutoAssignToast(cardName, item.assignee, item.plan);
          }
        }
      });

      const cleanKey = normalizeContactName(item.leadName);
      if (matched && autoAssignQueue[cleanKey]) {
        delete autoAssignQueue[cleanKey];
        queueChanged = true;
      }
    }
  }

  if (hasChanges) {
    safeStorageSet({ watchedLeads, ...(queueChanged ? { autoAssignQueue } : {}) });
    safeSendMessage({ type: 'UPDATE_BADGE' });
    updateWidgetUI();
    updateChatListBadges();
  } else if (queueChanged) {
    safeStorageSet({ autoAssignQueue });
  }
}

// -------------------------------------------------------------------------
// Rastrear en Tiempo Real Mensajes de Leads Apartados vía WebSocket (0ms)
// Funciona en cualquier pestaña de Respond.io ("Mine", "Unassigned", etc.) y en segundo plano
// -------------------------------------------------------------------------

window.addEventListener('RADAR_SOCKET_CHAT_ACTIVITY', async (e) => {
  // Pausar mientras el Auto-Apartador Flash está activo
  if (isFlashRunningNow()) return;

  const detail = e.detail;
  if (!detail || !detail.contactId) return;

  const conversationId = String(detail.contactId);
  const currentInfo = parseCurrentUrl();
  const isWatched = !!watchedLeads[conversationId];
  const isPhraseTracked = !isWatched && !!phraseTrackedLeads[conversationId];
  const lead = isWatched ? watchedLeads[conversationId] : phraseTrackedLeads[conversationId];

  // Actualizar reloj SLA en 0ms aunque el chat no esté apartado manualmente (solo del usuario activo)
  if (detail.accountUid && typeof syncSlaAccountOwnership === 'function') {
    syncSlaAccountOwnership(detail.accountUid);
  }
  if (detail.traffic === 'outgoing') {
    const outApiKind = typeof classifyAutomatedApiMessage === 'function' ? classifyAutomatedApiMessage(detail.text) : null;
    if (detail.isWaitApology || outApiKind === 'wait_apology') {
      if (detail.text && typeof rememberLearnedSlaApiSnippet === 'function') {
        rememberLearnedSlaApiSnippet(detail.text, 'wait_apology');
      }
    } else if (typeof clearSlaWaitingChat === 'function') {
      clearSlaWaitingChat(conversationId, { suppressBackfillMs: 90000 });
    }
  } else if (detail.traffic === 'incoming') {
    if (detail.isOtherHumanAssignee || detail.isUnassigned || (detail.hasExplicitAssignee && !detail.isMineAssignee)) {
      if (typeof clearSlaWaitingChat === 'function') {
        clearSlaWaitingChat(conversationId);
      }
    } else {
      const slaSelfNow = typeof getSlaSelfIdentity === 'function' ? getSlaSelfIdentity() : { uid: '' };
      if (slaSelfNow.uid) {
        const hasKnownOtherOwner = Boolean(
          !detail.isMineAssignee &&
          watchedLeads[conversationId]?.owner &&
          watchedLeads[conversationId].owner !== 'mine' &&
          watchedLeads[conversationId].owner !== 'pending'
        );
        const isMineDomVisible = !hasKnownOtherOwner && typeof isMineInboxSelected === 'function'
          && isMineInboxSelected()
          && Boolean(document.querySelector(`a[href*="/inbox/${conversationId}"]`));
        const canTrackSla = !hasKnownOtherOwner && Boolean(
          detail.isMineAssignee ||
          (!detail.hasExplicitAssignee && (isMineDomVisible || watchedLeads[conversationId]?.owner === 'mine'))
        );
        if (canTrackSla && !(watchedLeads[conversationId]?.sale?.isSold) && typeof upsertSlaWaitingChat === 'function') {
          const parsedMsgMs = detail.createdAt ? Date.parse(detail.createdAt) : NaN;
          const msgMs = Number.isFinite(parsedMsgMs) ? parsedMsgMs : Date.now();
          const sup = typeof _slaSuppressedUntilByChat !== 'undefined' ? _slaSuppressedUntilByChat.get(conversationId) : null;
          if (sup && msgMs > sup.clearedAtMs + 1000) {
            _slaSuppressedUntilByChat.delete(conversationId);
          }
          upsertSlaWaitingChat(conversationId, {
            spaceId: detail.spaceId || currentInfo.spaceId || '384258',
            name: detail.name || lead?.name || `Lead #${conversationId}`,
            waitingSinceMs: msgMs,
            lastIncomingMs: msgMs,
            source: detail.isMineAssignee ? 'socket' : 'socket_unverified',
            verifiedMineAt: detail.isMineAssignee ? Date.now() : 0,
            allowEarlier: false
          });
        }
      }
    }
  }

  // Si no es un lead apartado ni trackeado por frase clave, detener lógica legacy de watchedLeads
  if (!lead) return;

  const isAppFocused = typeof document !== 'undefined' && document.hasFocus() && !document.hidden;
  const isCurrentActiveChat = currentInfo.conversationId === conversationId && isAppFocused;

  // 1. Mensaje Saliente (enviado por Daniela/nosotros desde este u otro dispositivo)
  if (detail.traffic === 'outgoing') {
    const outSnippet = detail.text ? (detail.text.startsWith('Tú:') ? detail.text : `Tú: ${detail.text}`) : lead.lastMessage;
    lead.lastMessage = outSnippet.slice(0, 120);
    lead.lastMessageTime = detail.createdAt || new Date().toISOString();
    lead.unreadCount = 0;
    if (typeof lastDetectedSnippet !== 'undefined') {
      lastDetectedSnippet[conversationId] = lead.lastMessage;
    }
    if (isWatched) {
      await safeStorageSet({ watchedLeads });
      safeSendMessage({ type: 'UPDATE_BADGE' });
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
      if (typeof updateChatListBadges === 'function') updateChatListBadges();
    } else {
      await safeStorageSet({ phraseTrackedLeads });
    }
    return;
  }

  // 2. Mensaje Entrante del Lead Apartado o Trackeado por Frase
  if (detail.traffic === 'incoming') {
    const rawSnippet = (detail.text || 'Nuevo mensaje').trim();
    const snippet = rawSnippet.slice(0, 120);

    // Debounce de seguridad: evitar duplicar notificaciones en ráfagas de sockets idénticos (< 2.5s)
    const now = Date.now();
    const lastNotify = lastSocketNotifyMap.get(conversationId) || 0;
    const isDuplicateBurst = (lead.lastMessage === snippet && (now - lastNotify < 2500));

    // Si viene nombre nuevo desde el socket y el lead no tenía o tenía "tmp_", actualizar
    if (detail.name && (!lead.name || lead.name.startsWith('tmp_') || lead.name.startsWith('Lead #'))) {
      lead.name = detail.name;
    }

    lead.lastMessage = snippet;
    lead.lastMessageTime = detail.createdAt || new Date().toISOString();
    if (typeof lastDetectedSnippet !== 'undefined') {
      lastDetectedSnippet[conversationId] = snippet;
    }

    if (!isCurrentActiveChat) {
      if (!isDuplicateBurst) {
        lead.unreadCount = (lead.unreadCount || 0) + 1;
      }
    } else {
      lead.unreadCount = 0;
    }

    // Si el lead tenía "Follow hecho", reactivarlo en Tocar Hoy porque volvió a escribir
    if (lead.touchExcludedAt) {
      delete lead.touchExcludedAt;
      delete lead.touchExcludedMsgTime;
      delete lead.touchExcludedSnippet;
    }

    if (isWatched) {
      await safeStorageSet({ watchedLeads });
      safeSendMessage({ type: 'UPDATE_BADGE' });
      if (typeof updateWidgetUI === 'function') updateWidgetUI();
      if (typeof updateChatListBadges === 'function') updateChatListBadges();
    } else {
      await safeStorageSet({ phraseTrackedLeads });
    }

    if (isDuplicateBurst) return;
    lastSocketNotifyMap.set(conversationId, now);

    // Filtros inteligentes de notificación
    const isMuted = !!lead.muted || (lead.mutedUntil && Date.now() < lead.mutedUntil);
    const hasFutureFollowUp = (() => {
      if (!lead.followUpDate) return false;
      const nowDate = new Date();
      const todayStr = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).toISOString().slice(0, 10);
      return lead.followUpDate > todayStr;
    })();

    const shouldNotify = (isPhraseTracked || !lead.owner || lead.owner === 'mine' || lead.owner === 'pending') && !isMuted && !hasFutureFollowUp && !isCurrentActiveChat;

    if (shouldNotify) {
      const nowSound = Date.now();
      if (nowSound - lastGlobalAlertSoundTime >= 3500) {
        lastGlobalAlertSoundTime = nowSound;
        playSalesAlertSound();
      }

      const isPending = lead.owner === 'pending';
      const stageTag = lead.processStage ? ` [${lead.processStage}]` : '';
      const payload = {
        contactName: isPending ? `${lead.name} [Por Asignar]` : `${lead.name}${stageTag}`,
        messageSnippet: snippet,
        conversationId: conversationId,
        spaceId: lead.spaceId || currentInfo.spaceId || detail.spaceId || '384258',
        fullUrl: `https://app.respond.io/space/${lead.spaceId || currentInfo.spaceId || detail.spaceId || '384258'}/inbox/${conversationId}`
      };

      if (isAppFocused) {
        showInPageToast(payload);
      } else {
        safeSendMessage({
          type: 'NOTIFY_NEW_MESSAGE',
          payload
        });
      }
    }
  }
});

// -------------------------------------------------------------------------
// Rastreo Silencioso por Frase Clave (Sin etiquetar como ⭐ Dey)
// -------------------------------------------------------------------------

window.addEventListener('RADAR_PHRASE_MATCH_DETECTED', async (e) => {
  // Pausar mientras el Auto-Apartador Flash está activo
  if (isFlashRunningNow()) return;

  const detail = e.detail;
  if (!detail || !detail.conversationId) return;

  const conversationId = String(detail.conversationId);

  // Si ya lo tenemos apartado manualmente en watchedLeads, ya cuenta con seguimiento
  if (watchedLeads[conversationId]) return;

  const currentInfo = parseCurrentUrl();
  const existing = phraseTrackedLeads[conversationId] || {};
  const contactName = detail.name || existing.name || getActiveContactName() || `Lead #${conversationId}`;
  const outSnippet = detail.text ? (detail.text.startsWith('Tú:') ? detail.text : `Tú: ${detail.text}`).slice(0, 120) : (existing.lastMessage || '');

  phraseTrackedLeads[conversationId] = {
    ...existing,
    conversationId,
    spaceId: currentInfo.spaceId || existing.spaceId || '384258',
    name: contactName,
    trackedByPhrase: true,
    addedAt: existing.addedAt || new Date().toISOString(),
    lastMessage: outSnippet,
    lastMessageTime: new Date().toISOString(),
    unreadCount: 0
  };

  if (typeof lastDetectedSnippet !== 'undefined' && outSnippet) {
    lastDetectedSnippet[conversationId] = outSnippet;
  }

  await safeStorageSet({ phraseTrackedLeads });
});

// -------------------------------------------------------------------------
// Desplazamiento Virtual y Auto-Scroll Crawler de Historial
// -------------------------------------------------------------------------

async function advanceInboxScroll(container) {
  const cards = getInboxCards();
  const lastCard = cards.length > 0 ? cards[cards.length - 1] : null;

  if (lastCard) {
    try {
      lastCard.scrollIntoView({ block: 'end', inline: 'nearest', behavior: 'instant' });
      lastCard.focus?.();
    } catch (e) { }
  }

  let target = container;
  if (!target || target === document.documentElement || target.scrollHeight <= target.clientHeight) {
    target = findActiveScrollContainer();
  }

  let scrolled = false;
  if (target && target !== document.documentElement) {
    const before = target.scrollTop;
    target.scrollTop += 550;
    if (target.scrollTop > before) {
      scrolled = true;
      target.dispatchEvent(new Event('scroll', { bubbles: true }));
      target.dispatchEvent(new UIEvent('scroll', { bubbles: true }));
    }
  }

  if (lastCard) {
    let p = lastCard.parentElement;
    while (p && p !== document.body && p !== document.documentElement) {
      const before = p.scrollTop;
      p.scrollTop += 550;
      if (p.scrollTop > before) {
        scrolled = true;
        p.dispatchEvent(new Event('scroll', { bubbles: true }));
      }
      p = p.parentElement;
    }
  }

  if (lastCard) {
    try {
      lastCard.dispatchEvent(new WheelEvent('wheel', { deltaY: 800, bubbles: true }));
      lastCard.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', code: 'PageDown', keyCode: 34, bubbles: true }));
    } catch (e) { }
  }

  return scrolled;
}

function clickNativeUnrespondedToggle() {
  const allElements = Array.from(document.querySelectorAll('label, div, span, button, input'));
  const match = allElements.find(el => {
    const t = (el.innerText || el.textContent || '').trim().toLowerCase();
    return t === 'sin responder' || t.startsWith('sin responder');
  });
  if (match) {
    const toggle = match.querySelector('input[type="checkbox"], [role="switch"], .v-switch, .v-selection-control')
      || match.closest('label, button')
      || match;
    toggle.click();
    return true;
  }
  return false;
}

function showCrawlProgressToast(msg) {
  hideCrawlProgressToast();
  const t = document.createElement('div');
  t.id = 'radar-crawl-progress-toast';
  t.className = 'radar-progress-toast';

  const rawMsg = msg || '';
  let iconName = 'zap';
  let iconClass = 'toast-icon-zap';

  if (rawMsg.includes('🛑') || /detenido|parado/i.test(rawMsg)) {
    iconName = 'stopCircle';
    iconClass = 'toast-icon-stop';
  } else if (rawMsg.includes('⏳') || /cargando|subiendo|rastreando/i.test(rawMsg)) {
    iconName = 'clock';
    iconClass = 'toast-icon-clock';
  } else if (rawMsg.includes('🎉') || rawMsg.includes('✅') || /completado|felicidades/i.test(rawMsg)) {
    iconName = 'checkCircle';
    iconClass = 'toast-icon-success';
  } else if (rawMsg.includes('🧠') || /analizando|aprendiendo/i.test(rawMsg)) {
    iconName = 'sparkles';
    iconClass = 'toast-icon-ai';
  } else if (rawMsg.includes('⚠️') || /error/i.test(rawMsg)) {
    iconName = 'alertCircle';
    iconClass = 'toast-icon-alert';
  }

  const iconSvg = window.RadarIcons?.render(iconName, 14, `radar-toast-svg-icon ${iconClass}`) || '';
  // Limpiar emojis crudos al inicio para evitar duplicados en pantalla (ej: rayo doble ⚡ ⚡)
  const cleanMsg = rawMsg.replace(/^[⚡🛑⏳📜🧠🎉✅⚠️✨👉\s]+/, '').trim();

  t.innerHTML = `
    <span class="radar-toast-icon ${iconClass}">${iconSvg || ''}</span>
    <span class="radar-toast-text">${escapeHtml(cleanMsg)}</span>
  `;
  document.body.appendChild(t);
}

function hideCrawlProgressToast() {
  const existing = document.getElementById('radar-crawl-progress-toast');
  if (existing) existing.remove();
}

function showCrawlResultModal(report) {
  const existing = document.getElementById('radar-crawl-result-modal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'radar-crawl-result-modal';
  overlay.className = 'radar-scan-modal-overlay';

  const oldest = report.oldestUnreadBottomUp;
  const list = report.trulyUnreadList || [];

  overlay.innerHTML = `
    <div class="radar-scan-modal-box" style="max-width: 680px;">
      <div class="radar-scan-modal-header">
        <h3 class="radar-scan-modal-title">
          📜 Chats Sin Responder (Últimos ${report.targetDays} días)
        </h3>
        <button class="radar-scan-modal-close" id="crawl-modal-close-btn">✕</button>
      </div>

      <div class="radar-scan-modal-body">
        <div style="font-size: 12px; color: #94a3b8; display: flex; justify-content: space-between;">
          <span>Chats analizados: <strong>${report.totalChatsInspected}</strong></span>
          <span>Chats reales pendientes: <strong style="color: #34d399;">${report.totalTrulyUnread}</strong></span>
        </div>

        ${list.length > 0 ? `
          <div style="background: rgba(30, 41, 59, 0.6); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 8px; padding: 10px 12px; margin: 10px 0; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            <div style="font-size: 11.5px; color: #cbd5e1;">
              🎯 <strong>Atención Secuencial:</strong> Elige por dónde empezar a responder:
            </div>
            <div style="display: flex; gap: 6px;">
              <button type="button" class="radar-scan-btn-filter" id="btn-start-queue-oldest" style="background: #0284c7; border: 1px solid #38bdf8; color: #fff; padding: 5px 12px; border-radius: 6px; font-size: 11px; cursor: pointer; font-weight: bold;">
                ⬆️ Antiguos Primero
              </button>
              <button type="button" class="radar-scan-btn-filter" id="btn-start-queue-newest" style="background: rgba(16, 185, 129, 0.2); border: 1px solid #10b981; color: #6ee7b7; padding: 5px 12px; border-radius: 6px; font-size: 11px; cursor: pointer; font-weight: bold;">
                ⬇️ Recientes Primero
              </button>
            </div>
          </div>
        ` : ''}

        ${oldest ? `
          <div class="radar-crawl-highlight-card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span style="font-size: 13px; font-weight: 700; color: #34d399;">
                👉 Chat Más Antiguo Esperando Respuesta (De abajo hacia arriba):
              </span>
              <span class="radar-scan-badge success">${oldest.unreadCount} no leído(s)</span>
            </div>
            <div style="font-size: 14px; font-weight: 700; color: #f8fafc; margin-bottom: 4px;">
              👤 ${escapeHtml(oldest.name)}
              <span style="font-size: 11px; font-weight: normal; color: #94a3b8; margin-left: 8px;">${escapeHtml(oldest.timeStr)}</span>
            </div>
            <div style="font-size: 12px; color: #e2e8f0; margin-bottom: 12px; font-style: italic; background: rgba(0,0,0,0.3); padding: 8px; border-radius: 6px;">
              "${escapeHtml(oldest.snippet)}"
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span style="font-size: 11px; color: #94a3b8;">Asesor: <strong>${escapeHtml(oldest.owner)}</strong> · Etapa: <strong>${escapeHtml(oldest.stage)}</strong></span>
              ${oldest.url ? `
                <button type="button" class="radar-crawl-btn-go" data-url="${escapeHtml(oldest.url)}">
                  Ir al Chat ↗
                </button>
              ` : ''}
            </div>
          </div>
        ` : `
          <div class="radar-scan-card">
            <div style="color: #34d399; font-weight: 600; text-align: center; padding: 12px;">
              ✅ ¡Excelente! No hay chats pendientes con mensajes entrantes del lead en los últimos ${report.targetDays} días.
            </div>
          </div>
        `}

        ${list.length > 1 ? `
          <div style="margin-top: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span style="font-size: 12px; font-weight: 700; color: #cbd5e1;">
                Todos los chats pendientes detectados (${list.length}):
              </span>
              <input type="text" id="radar-crawl-search" placeholder="🔍 Buscar nombre o mensaje..." style="background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(56, 189, 248, 0.4); color: #f8fafc; font-size: 11px; padding: 4px 8px; border-radius: 4px; outline: none; width: 180px;">
            </div>
            <div id="radar-crawl-items-container" style="display: flex; flex-direction: column; gap: 6px; max-height: 240px; overflow-y: auto;">
              ${list.map(c => `
                <div class="radar-crawl-item-row" data-search="${escapeHtml((c.name + ' ' + (c.snippet || '') + ' ' + (c.timeStr || '') + ' ' + (c.owner || '')).toLowerCase())}">
                  <div>
                    <strong style="color: #f8fafc; font-size: 12.5px;">${escapeHtml(c.name)}</strong>
                    <span style="font-size: 10px; color: #94a3b8; margin-left: 6px;">${escapeHtml(c.timeStr)}</span>
                    <div style="font-size: 11px; color: #cbd5e1; max-width: 440px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      "${escapeHtml(c.snippet || '(Sin mensaje)')}"
                    </div>
                  </div>
                  ${c.url ? `
                    <button type="button" class="radar-crawl-btn-go" data-url="${escapeHtml(c.url)}" style="padding: 3px 8px; font-size: 10.5px;">
                      Abrir
                    </button>
                  ` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="radar-scan-modal-footer">
        <button type="button" class="radar-scan-btn-filter" id="btn-toggle-unresponded-filter" style="margin-right: auto; background: rgba(59, 130, 246, 0.2); border: 1px solid rgba(59, 130, 246, 0.5); color: #93c5fd; padding: 6px 12px; border-radius: 6px; font-size: 11px; cursor: pointer;">
          ⚡ Filtrar 'Sin responder' en Respond.io
        </button>
        <button type="button" class="radar-scan-btn-copy" id="btn-copy-crawl-json">
          📋 Copiar Reporte JSON
        </button>
        <button type="button" class="radar-modal-btn-save" id="btn-close-crawl-modal" style="padding: 6px 16px; font-size: 12px;">
          Entendido
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const searchInput = overlay.querySelector('#radar-crawl-search');
  const itemsContainer = overlay.querySelector('#radar-crawl-items-container');
  if (searchInput && itemsContainer) {
    searchInput.addEventListener('input', (e) => {
      const q = (e.target.value || '').toLowerCase().trim();
      const rows = itemsContainer.querySelectorAll('.radar-crawl-item-row');
      rows.forEach(r => {
        const val = r.getAttribute('data-search') || '';
        r.style.display = (!q || val.includes(q)) ? 'flex' : 'none';
      });
    });
  }

  overlay.querySelector('#crawl-modal-close-btn').addEventListener('click', () => overlay.remove());
  overlay.querySelector('#btn-close-crawl-modal').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  overlay.querySelector('#btn-start-queue-oldest')?.addEventListener('click', () => {
    overlay.remove();
    if (typeof startSequentialAttention === 'function') {
      startSequentialAttention(list, 'oldest');
    }
  });

  overlay.querySelector('#btn-start-queue-newest')?.addEventListener('click', () => {
    overlay.remove();
    if (typeof startSequentialAttention === 'function') {
      startSequentialAttention(list, 'newest');
    }
  });

  overlay.querySelector('#btn-toggle-unresponded-filter')?.addEventListener('click', () => {
    clickNativeUnrespondedToggle();
    overlay.remove();
    setTimeout(() => {
      crawlInboxHistory(report.targetDays || 3);
    }, 600);
  });

  overlay.querySelectorAll('.radar-crawl-btn-go').forEach(btn => {
    btn.addEventListener('click', () => {
      const url = btn.dataset.url;
      if (url) {
        overlay.remove();
        const cIdMatch = url.match(/\/inbox\/(\d+)/);
        const cId = cIdMatch ? cIdMatch[1] : null;
        if (typeof performSmoothNavigation === 'function') {
          performSmoothNavigation(cId, url);
        } else {
          window.location.href = url;
        }
      }
    });
  });

  overlay.querySelector('#btn-copy-crawl-json').addEventListener('click', () => {
    navigator.clipboard.writeText(JSON.stringify(report, null, 2)).then(() => {
      const b = overlay.querySelector('#btn-copy-crawl-json');
      b.innerText = '✅ ¡Copiado!';
      setTimeout(() => { b.innerText = '📋 Copiar Reporte JSON'; }, 2000);
    });
  });
}

async function crawlInboxHistory(targetDays = 5) {
  const listContainer = findActiveScrollContainer();
  const initialScrollTop = listContainer ? listContainer.scrollTop : 0;
  const discoveredMap = new Map();
  const maxScrollSteps = Math.max(targetDays * 25, 90);
  let step = 0;
  let idleRoundsAtBottom = 0;
  const maxIdleRounds = 14;
  let previousTotalCards = 0;

  showCrawlProgressToast(`⏳ Rastreando chats de los últimos ${targetDays} días...`);

  while (step < maxScrollSteps) {
    step++;
    const visibleCards = getInboxCards();

    visibleCards.forEach(card => {
      try {
        const info = analyzeInboxCard(card);
        if (info && info.conversationId && !discoveredMap.has(info.conversationId)) {
          discoveredMap.set(info.conversationId, info);
        }
      } catch (err) { }
    });

    const currentTotalCards = discoveredMap.size;
    showCrawlProgressToast(`⏳ Rastreando... ${currentTotalCards} chats cargados (Paso ${step})`);

    let maxAgeDays = 0;
    for (const c of discoveredMap.values()) {
      const age = estimateChatAgeDays(c.timeStr);
      if (age > maxAgeDays) maxAgeDays = age;
    }

    if (maxAgeDays >= targetDays && currentTotalCards >= 25 && step >= 10) {
      break;
    }

    await advanceInboxScroll(listContainer);
    await new Promise(res => setTimeout(res, 450));

    if (currentTotalCards === previousTotalCards) {
      idleRoundsAtBottom++;
      await advanceInboxScroll(listContainer);
      await new Promise(res => setTimeout(res, 850));

      if (idleRoundsAtBottom >= maxIdleRounds) {
        break;
      }
    } else {
      idleRoundsAtBottom = 0;
      previousTotalCards = currentTotalCards;
    }
  }

  if (listContainer) {
    try { listContainer.scrollTop = initialScrollTop; } catch (e) { }
  }

  const allCards = Array.from(discoveredMap.values());
  const trulyUnreadCards = allCards.filter(c => c.isTrulyUnread);
  const oldestUnread = trulyUnreadCards.length > 0 ? trulyUnreadCards[trulyUnreadCards.length - 1] : null;
  const newestUnread = trulyUnreadCards.length > 0 ? trulyUnreadCards[0] : null;

  const crawlReport = {
    crawledAt: new Date().toISOString(),
    targetDays,
    totalChatsInspected: allCards.length,
    totalTrulyUnread: trulyUnreadCards.length,
    oldestUnreadBottomUp: oldestUnread,
    newestUnreadTopDown: newestUnread,
    trulyUnreadList: trulyUnreadCards,
    allChatsSample: allCards.slice(0, 50)
  };

  try {
    fetch('http://127.0.0.1:4848/dom-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(crawlReport)
    }).catch(() => { });
  } catch (e) { }

  hideCrawlProgressToast();
  showCrawlResultModal(crawlReport);

  return crawlReport;
}

// -------------------------------------------------------------------------
// Extracción de Mensajes de Burbuja y Verificación de Historial Limpio
// -------------------------------------------------------------------------

function isSystemEventText(text) {
  if (!text) return true;
  const s = text.trim().toLowerCase();
  if (isDateString(s)) return true;

  const systemPatterns = [
    // Español
    /^conversaci[oó]n abierta/i,
    /^etapa de ciclo de vida/i,
    /^añadido$/i,
    /^añadida$/i,
    /^asignado a/i,
    /^cerrada por/i,
    /^contacto asignado/i,
    /^nota interna/i,
    /^etiqueta añadida/i,
    /^canal conectado/i,
    /^respondi[oó] a tu historia\s*king/i,
    /^respondi[oó] a tu historia/i,
    /^historia respondida/i,
    /^enlace de la historia/i,
    /^ver historia/i,
    /^envi[oó] un archivo/i,
    /^contacto creado/i,
    /^v[ií]a instagram/i,
    /^v[ií]a whatsapp/i,
    /^v[ií]a telegram/i,
    /^v[ií]a web/i,
    /est[aá]\s+escribiendo/i,
    /flujo\s+trabajo/i,
    /sales\s+agent\s+est[aá]\s+gestionando/i,
    /agente\s+de\s+ia\s+dejar[aá]\s+de\s+responder/i,
    // Inglés (Respond.io estándar en interfaz en inglés)
    /^conversation opened/i,
    /^lifecycle stage/i,
    /^workflow/i,
    /^assigned to/i,
    /^closed by/i,
    /^contact assigned/i,
    /^internal note/i,
    /^tag added/i,
    /^channel connected/i,
    /^replied to your story/i,
    /^story link/i,
    /^view story/i,
    /^sent a file/i,
    /^contact created/i,
    /^via instagram/i,
    /^via whatsapp/i,
    /^via telegram/i,
    /^via web/i,
    /is typing/i,
    /is managing/i,
    /ai agent will stop responding/i
  ];

  for (const pat of systemPatterns) {
    if (pat.test(s)) return true;
  }
  return false;
}

function parseMessageBubbleElement(item, contactName, scrollEl) {
  if (!item) return null;

  if (item.closest?.('[class*="event"], [class*="activity"], [data-pw*="activity"]') ||
    item.matches?.('[class*="event"], [class*="activity"]')) {
    return null;
  }

  const clone = item.cloneNode(true);
  clone.querySelectorAll('time, [class*="time"], [class*="status"], [class*="avatar"], svg, button, [class*="menu"], [class*="icon"], [class*="badge"], [data-pw="message-status"]').forEach(n => n.remove());

  clone.querySelectorAll('[class*="story"], [class*="header"], [class*="reply-to"]').forEach(n => {
    const txt = (n.innerText || '').toLowerCase();
    if (txt.includes('historia') || txt.includes('story')) {
      n.remove();
    }
  });

  let cleanText = (clone.innerText || '').trim();
  cleanText = cleanText
    .replace(/\b\d{1,2}:\d{2}(?:\s*(?:am|pm))?\b/gi, '')
    .replace(/\b(?:entregado|leído|enviado|failed|sending|delivered|read|sent)\b/gi, '')
    .replace(/^respondi[oó]\s+(?:a\s+tu\s+)?historia[:\s]*/i, '')
    .trim();

  if (!cleanText || cleanText.length < 1 || isSystemEventText(cleanText)) {
    return null;
  }

  const isKingLeadTrigger = (typeof isFlashTriggerMatch === 'function')
    ? isFlashTriggerMatch(cleanText)
    : /\b(?:k+i+n+g+[s]?|r+e+y+[e]?s?|s+e+c+r+e+t+o+[s]?)\b/i.test(cleanText);

  const rowCls = ((item.className || '') + ' ' + (item.parentElement?.className || '') + ' ' + (item.firstElementChild?.className || '')).toLowerCase();
  const isExplicitOutgoing = /\b(?:outgoing|message--sent|sender--me|justify-end|flex-row-reverse|items-end)\b/i.test(rowCls);
  const isExplicitIncoming = /\b(?:incoming|message--received|sender--them|justify-start|items-start)\b/i.test(rowCls);

  const hasDeliveryTicks = !!item.querySelector?.('[data-pw="message-status"], [class*="message-status"], [class*="status--sent"], [class*="status--delivered"], [class*="status--read"], .q-icon[name*="done"], .v-icon[class*="check"], svg[data-icon*="check"]');

  let isRightSide = false;
  let isLeftSide = false;
  const bubble = item.querySelector('[class*="bubble"], [class*="content"], [class*="text"], div:not([class*="row"]):not([class*="flex"])') || item;
  const bRect = bubble.getBoundingClientRect();

  let contRect = null;
  if (scrollEl && typeof scrollEl.getBoundingClientRect === 'function') {
    const sRect = scrollEl.getBoundingClientRect();
    if (sRect.left >= 280 && sRect.width > 200) {
      contRect = sRect;
    }
  }

  if (!contRect) {
    contRect = {
      left: 360,
      right: Math.min(window.innerWidth - 80, 1200),
      width: Math.min(window.innerWidth - 80, 1200) - 360
    };
  }

  if (contRect.width > 80 && bRect.width > 0) {
    const bubbleCenter = bRect.left + bRect.width / 2;
    const contCenter = contRect.left + contRect.width / 2;

    const distFromLeft = bRect.left - contRect.left;
    const distFromRight = contRect.right - bRect.right;

    if (distFromRight + 35 < distFromLeft || bubbleCenter > contCenter + 25) {
      isRightSide = true;
    } else if (distFromLeft + 35 < distFromRight || bubbleCenter < contCenter - 25) {
      isLeftSide = true;
    }
  }

  let isAdvisorColor = false;
  try {
    const bg = window.getComputedStyle(bubble).backgroundColor || '';
    if (bg.includes('rgb(0,') || bg.includes('rgb(3,') || bg.includes('rgb(14,') || bg.includes('rgb(59,') || bg.includes('rgb(37, 99, 235)')) {
      isAdvisorColor = true;
    }
  } catch (e) { }

  let isAdvisor = false;
  if (isKingLeadTrigger) {
    isAdvisor = false;
  } else if (hasDeliveryTicks) {
    isAdvisor = true;
  } else if (isExplicitOutgoing) {
    isAdvisor = true;
  } else if (isExplicitIncoming) {
    isAdvisor = false;
  } else if (isRightSide && !isLeftSide) {
    isAdvisor = true;
  } else if (isLeftSide && !isRightSide) {
    isAdvisor = false;
  } else if (isAdvisorColor) {
    isAdvisor = true;
  }

  return {
    sender: isAdvisor ? 'Asesor' : 'Lead',
    speakerLabel: isAdvisor ? 'Asesor' : `Lead (${contactName})`,
    text: cleanText
  };
}

function getActiveConversationHistory(limit = 20) {
  const contactName = getActiveContactName() || 'Lead';
  const scrollEl = findChatScrollContainer();

  let rawItems = [];
  if (scrollEl) {
    rawItems = Array.from(scrollEl.querySelectorAll('[id^="message-item-"], [class*="message-item"], [data-pw*="message-item"], .v-virtual-scroll__item'));
  }
  if (rawItems.length === 0) {
    const main = document.querySelector('main') || document.body;
    rawItems = Array.from(main.querySelectorAll('[id^="message-item-"], [class*="message-item"], [data-pw*="message-item"]'));
  }

  rawItems = rawItems.filter(el => {
    const r = el.getBoundingClientRect();
    if (r.left < 300 || r.width < 20 || r.height < 10) return false;
    return !el.closest('.v-virtual-scroll__item--avatar, .conversation-list, [class*="inbox-conversation-list"], [class*="conversation-list--item"], aside, nav');
  });

  const messages = [];
  if (rawItems.length > 0) {
    rawItems.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    for (const item of rawItems) {
      const parsed = parseMessageBubbleElement(item, contactName, scrollEl);
      if (parsed) {
        messages.push(parsed);
      }
    }
  }

  if (messages.length === 0) {
    const lastMsg = getActiveConversationLastLeadMessage();
    if (lastMsg) {
      messages.push({
        sender: 'Lead',
        speakerLabel: `Lead (${contactName})`,
        text: lastMsg
      });
    }
  }

  return messages.slice(-limit);
}

async function crawlAndExtractCompleteConversation(contactName = 'Lead') {
  let scrollEl = findChatScrollContainer();

  if (!scrollEl) {
    await new Promise(r => setTimeout(r, 600));
    scrollEl = findChatScrollContainer();
  }

  function getVisibleItems() {
    let items = [];
    if (scrollEl) {
      items = Array.from(scrollEl.querySelectorAll('[id^="message-item-"], [class*="message-item"], [data-pw*="message-item"], .v-virtual-scroll__item'));
    }
    if (items.length === 0) {
      const main = document.querySelector('main') || document.body;
      items = Array.from(main.querySelectorAll('[id^="message-item-"], [class*="message-item"], [data-pw*="message-item"]'));
    }
    return items.filter(el => {
      const r = el.getBoundingClientRect();
      if (r.left < 300 || r.width < 20 || r.height < 10) return false;
      return !el.closest('.v-virtual-scroll__item--avatar, .conversation-list, [class*="inbox-conversation-list"], [class*="conversation-list--item"], aside, nav');
    });
  }

  showCrawlProgressToast('📜 Subiendo al inicio del chat para cargar el 100% del historial...');

  if (scrollEl && typeof scrollEl.scrollTop !== 'undefined') {
    let prevH = 0;
    let unchanged = 0;
    for (let i = 0; i < 18; i++) {
      const items = getVisibleItems();
      if (items.length > 0) {
        try {
          items[0].scrollIntoView({ block: 'start', behavior: 'instant' });
        } catch (e) { }
      }

      scrollEl.scrollTop = 0;
      scrollEl.dispatchEvent(new Event('scroll', { bubbles: true }));
      scrollEl.dispatchEvent(new UIEvent('scroll'));

      const loadMoreBtn = scrollEl.querySelector('button[class*="load"], [class*="more-messages"], [data-pw*="load-more"]');
      if (loadMoreBtn && typeof loadMoreBtn.click === 'function') {
        loadMoreBtn.click();
      }

      await new Promise(r => setTimeout(r, 550));

      const newH = scrollEl.scrollHeight;
      if (newH === prevH && scrollEl.scrollTop === 0) {
        unchanged++;
        if (unchanged >= 3) break;
      } else {
        unchanged = 0;
        prevH = newH;
      }
    }
  }

  const collectedMap = new Map();

  function scanCurrentView() {
    const items = getVisibleItems();
    items.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);

    for (const el of items) {
      const parsed = parseMessageBubbleElement(el, contactName, scrollEl);
      if (parsed && parsed.text) {
        const msgId = el.id || el.getAttribute('data-id') || el.getAttribute('data-message-id') || '';
        const key = msgId ? `id::${msgId}` : `txt::${parsed.sender}::${parsed.text.slice(0, 80)}`;
        if (!collectedMap.has(key)) {
          collectedMap.set(key, parsed);
        }
      }
    }
  }

  scanCurrentView();

  showCrawlProgressToast(`📜 Extrayendo mensajes: ${collectedMap.size} capturados...`);

  if (scrollEl && typeof scrollEl.scrollTop !== 'undefined') {
    const clientH = scrollEl.clientHeight || 500;
    const step = Math.min(220, Math.floor(clientH * 0.42));
    let currentScroll = 0;
    let lastScrollTop = -1;
    let stuck = 0;
    const maxSteps = 120;

    for (let stepIdx = 0; stepIdx < maxSteps; stepIdx++) {
      const items = getVisibleItems();
      if (items.length > 0) {
        try {
          items[items.length - 1].scrollIntoView({ block: 'end', behavior: 'instant' });
        } catch (e) { }
      }

      currentScroll += step;
      scrollEl.scrollTop = currentScroll;
      scrollEl.dispatchEvent(new Event('scroll', { bubbles: true }));
      scrollEl.dispatchEvent(new UIEvent('scroll'));

      await new Promise(r => setTimeout(r, 260));
      scanCurrentView();

      showCrawlProgressToast(`📜 Extrayendo mensajes: ${collectedMap.size} capturados...`);

      const atBottom = scrollEl.scrollTop + clientH >= scrollEl.scrollHeight - 25;
      if (scrollEl.scrollTop === lastScrollTop) {
        stuck++;
        if (stuck >= 3 || atBottom) break;
      } else {
        stuck = 0;
        lastScrollTop = scrollEl.scrollTop;
      }

      if (atBottom) break;
    }

    scrollEl.scrollTop = scrollEl.scrollHeight;
    scrollEl.dispatchEvent(new Event('scroll', { bubbles: true }));
    await new Promise(r => setTimeout(r, 400));
    scanCurrentView();
  }

  const allMessages = Array.from(collectedMap.values());
  return allMessages;
}

function getActiveConversationLastLeadMessage() {
  const bubbles = Array.from(document.querySelectorAll('[id^="message-item-"], [class*="message-item"]'));
  const incomingTexts = [];
  for (let i = bubbles.length - 1; i >= 0 && incomingTexts.length < 5; i--) {
    const b = bubbles[i];
    if (b.closest?.('.messenger-event-row, [is-event="true"], [data-pw*="event"], #respond-radar-widget, #radar-flash-hud')) continue;
    const cls = (b.className || '') + ' ' + (b.firstElementChild?.className || '');
    if (!cls.includes('justify-end') && !cls.includes('items-end') && !cls.includes('flex-row-reverse') && !cls.includes('outgoing')) {
      const text = (b.innerText || '').trim();
      const lower = text.toLowerCase();
      if (
        !text || text.length <= 1 ||
        lower.includes('flujo trabajo') ||
        lower.includes('flujo de trabajo') ||
        lower.includes('etapa de ciclo') ||
        lower.includes('conversación abierta') ||
        lower.includes('actualizado a ')
      ) {
        continue;
      }
      incomingTexts.push(text);
      if (
        (typeof isKingTriggerText === 'function' && isKingTriggerText(text)) ||
        (typeof isFlashTriggerMatch === 'function' && isFlashTriggerMatch(text))
      ) {
        return text;
      }
    }
  }
  if (incomingTexts.length > 0) return incomingTexts[0];

  const selectedCard = document.querySelector('a.conversation-list--item[selected="true"], [data-pw="link-convo-item"][selected="true"]');
  if (selectedCard) {
    const cardInfo = analyzeInboxCard(selectedCard);
    if (cardInfo && cardInfo.snippet) return cardInfo.snippet;
  }

  return '';
}

async function checkChatHasCleanFreshHistory(targetConversationId = null, isSalesAgent = false) {
  const rejectWithReason = (reason, logMsg) => {
    try {
      if (typeof window !== 'undefined') window.__radarLastHistoryRejectReason = reason;
    } catch (e) {}
    if (logMsg) console.log(logMsg);
    return false;
  };
  try {
    if (typeof window !== 'undefined') window.__radarLastHistoryRejectReason = '';
  } catch (e) {}

  let scrollEl = findChatScrollContainer();
  let items = [];

  for (let attempt = 0; attempt < 10; attempt++) {
    scrollEl = findChatScrollContainer();
    if (scrollEl) {
      items = Array.from(scrollEl.querySelectorAll('[id^="message-item-"], [class*="message-item"], [data-pw*="message-item"]'));
      if (items.length > 0) break;
    }
    await new Promise(r => setTimeout(r, 25));
  }

  // Solo desplazar si realmente existe scroll bajado (>40px); no tocar contenedores cortos reverse="true"
  if (scrollEl && scrollEl.scrollTop > 40) {
    console.log(`📜 [FlashApartador] Historial previo detectado (scrollTop = ${scrollEl.scrollTop}). Desplazando arriba para inspeccionar eventos iniciales...`);
    scrollEl.scrollTop = 0;
    await new Promise(r => setTimeout(r, 60));
  }

  // Panel específico de mensajes de la conversación (NUNCA <main>, que incluye la lista izquierda de chats y carpetas)
  const fullConversationView = document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [data-pw="conversation-view"], [class*="conversation-view"]');
  const chatMessagesPane = scrollEl ||
    document.querySelector('[data-pw="messages-thread-scroll"], [data-pw="messenger-thread"], [data-pw="conversation-messages-list"], [class*="conversation-view"] [class*="scroll"], [class*="chat-messages"]') ||
    fullConversationView;

  if (!chatMessagesPane && !fullConversationView) {
    console.log('⚡ [FlashApartador] Sin historial previo montado en DOM (chat limpio).');
    return true;
  }

  const chatText = (
    (chatMessagesPane ? (chatMessagesPane.innerText || '') : '') + ' ' +
    (fullConversationView ? (fullConversationView.innerText || '') : '')
  ).toLowerCase();

  // 0. EXCLUSIÓN ESTRICTA: Diego Tacuri (Pertenece a Diego - PROHIBIDO TOCAR)
  if (
    chatText.includes('diego tacuri') ||
    chatText.includes('diego tacu') ||
    chatText.includes('assigned to diego') ||
    chatText.includes('asignado a diego') ||
    chatText.includes('dutandiego') ||
    chatText.includes('1073785')
  ) {
    return rejectWithReason('diego', '🛡️ [FlashApartador] OMITIDO: Chat contiene historial o asignación a Diego Tacuri. ¡Pertenece a Diego!');
  }

  // 0.05 EXCLUSIÓN ESTRICTA POR LIFECYCLE STAGE ("Process", "Assigned", "Customer", etc.) EN LA CABECERA DEL CHAT
  // Y DETECCIÓN DE WORKFLOW RECHAZADO ("Workflow fxking nuevos leads IA - CLONE ended" sin "Assigned to Sales agent"):
  // En el caso de Alexis Carrillo (de Gabriela Moya, cerrado por auto-close el Nov 6), la cabecera tiene "✅ Process"
  // y el Workflow termina sin asignar a Sales agent porque NO es un New Lead.
  const openHeaderEl = document.querySelector('[data-pw="conversation-header"], [class*="conversation-view"] header, [class*="chat-header"], [class*="conversation-header"]') ||
    document.querySelector('#messenger [data-pw="lbl-contact-name"]')?.closest?.('[class*="border-b"]') ||
    null;
  if (openHeaderEl) {
    const headerStageEls = openHeaderEl.querySelectorAll('.lifecycle-variant, [class*="lifecycle"], [data-pw*="lifecycle"], .v-chip, [class*="chip"], button');
    for (const hEl of headerStageEls) {
      const hStageTxt = (hEl.innerText || hEl.textContent || '').toLowerCase().trim();
      if (hStageTxt && hStageTxt.length <= 28 && !hStageTxt.includes('new lead') && !hStageTxt.includes('nuevo')) {
        if (/\b(?:process|proceso|assigned|asignado|customer|cliente|follow|seguimiento|offer|oferta|booked|agendado|lost|perdido|vip|fu|qualified|calificado)\b/i.test(hStageTxt)) {
          return rejectWithReason(`etapa ${hStageTxt}`, `🛡️ [FlashApartador] OMITIDO DEFINITIVO: El contacto está en Lifecycle Stage "${hStageTxt}" (no es New Lead). Pertenece a otro asesor / auto-close.`);
        }
      }
    }
  }
  if (
    (chatText.includes('workflow fxking nuevos leads ia - clone ended') || chatText.includes('workflow fxking nuevos leads ia ended')) &&
    !chatText.includes('assigned to sales agent by workflow') &&
    !chatText.includes('asignado a sales agent')
  ) {
    return rejectWithReason('workflow terminado sin ia', '🛡️ [FlashApartador] OMITIDO DEFINITIVO: El Workflow de Nuevos Leads terminó sin asignar a Sales Agent (Contacto antiguo en Process).');
  }

  const isRadarOverlayEl = (el) => Boolean(
    !el ||
    el.closest?.('#respond-radar-widget, #radar-flash-hud, #radar-live-turn-pill, #radar-sales-suggestion-box, #radar-dom-scan-modal, #radar-daily-limit-modal, #radar-admin-broadcast-modal, #radar-turn-busy-modal, #radar-permission-banner, .radar-toast, .radar-chat-badge')
  );

  // 0.1 EXCLUSIÓN ESTRICTA: Detección exhaustiva de eventos de conversación cerrada / auto-close
  // Busca únicamente dentro del panel de conversación (EXCLUYENDO widgets, mensajes entrantes y burbujas normales)
  const eventScopeRoot = chatMessagesPane || fullConversationView;
  const eventPills = eventScopeRoot ? Array.from(eventScopeRoot.querySelectorAll(
    '.messenger-event-row, [is-event="true"], [data-pw*="event"], [class*="event"], ' +
    '[class*="pill"], [class*="chip"], [class*="badge"], [class*="activity"], ' +
    '[class*="system-message"], [data-pw*="system"], [class*="conversation-closed"], ' +
    '.v-chip, [class*="v-chip"]'
  )).filter(el => {
    if (isRadarOverlayEl(el)) return false;
    if (el.closest?.('[data-pw="lbl-auto-close-at"], [data-pw="link-convo-item"], .conversations-list-wrapper')) return false;
    if (el.closest?.('[data-pw="incoming-message"]') && !el.matches?.('.messenger-event-row, [is-event="true"]') && !el.closest?.('.messenger-event-row, [is-event="true"]')) return false;
    const r = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    return !r || (r.left >= 280 && r.width > 20);
  }) : [];

  for (const el of eventPills) {
    const t = (el.innerText || el.textContent || '').toLowerCase().trim();
    if (!t) continue;

    // A. Detección inmediata de asignaciones a compañeros o Diego en píldoras de evento
    if (
      t.includes('meredith') ||
      t.includes('diego') ||
      (typeof isTeammateName === 'function' && isTeammateName(t)) ||
      (typeof TEAMMATE_NAMES !== 'undefined' && TEAMMATE_NAMES.some(tm => tm.length >= 3 && (t.includes(`assigned to ${tm}`) || t.includes(`asignado a ${tm}`) || t.includes(`assigned this person to ${tm}`) || t.includes(`assigned this contact to ${tm}`))))
    ) {
      return rejectWithReason(`evento: ${t.slice(0, 24)}`, `🛡️ [FlashApartador] OMITIDO: Pastilla de asignación a compañero detectada en evento ("${t}"). ¡PROHIBIDO!`);
    }

    if (
      t.includes('conversation closed') ||
      t.includes('conversación cerrada') ||
      t.includes('conversacion cerrada') ||
      t.includes('closed by auto-close') ||
      t.includes('closed by') ||
      t.includes('cerrada por') ||
      t.includes('cerrado por') ||
      t.includes('auto-close') ||
      t.includes('closed the conversation') ||
      t.includes('cerró la conversación') ||
      t.includes('cerro la conversacion') ||
      t.includes('cerrado por auto-close') ||
      t.includes('cerrada automáticamente') ||
      t.includes('cerrada automaticamente') ||
      t.includes('conversation reopened') ||
      t.includes('conversación reabierta') ||
      t.includes('reopened')
    ) {
      return rejectWithReason(`cerrado: ${t.slice(0, 24)}`, `🛡️ [FlashApartador] OMITIDO: Pastilla de conversación cerrada previa / auto-close detectada ("${t}"). Sigue perteneciendo al asesor original.`);
    }
  }

  if (
    chatText.includes('conversation closed') ||
    chatText.includes('conversación cerrada') ||
    chatText.includes('conversacion cerrada') ||
    chatText.includes('closed by auto-close') ||
    chatText.includes('closed by') ||
    chatText.includes('cerrada por') ||
    chatText.includes('cerrado por') ||
    chatText.includes('auto-close') ||
    chatText.includes('closed the conversation') ||
    chatText.includes('cerró la conversación') ||
    chatText.includes('cerro la conversacion') ||
    chatText.includes('cerrado por auto-close') ||
    chatText.includes('cerrada automáticamente') ||
    chatText.includes('cerrada automaticamente') ||
    chatText.includes('conversation reopened') ||
    chatText.includes('conversación reabierta')
  ) {
    return rejectWithReason('conversación cerrada', '🛡️ [FlashApartador] OMITIDO: El contacto tiene una conversación cerrada previamente en el texto del chat. Sigue perteneciendo al asesor original.');
  }

  // 1. REGLA ESTRICTA: Detección de contactos desasignados previamente por compañeros
  // (Si otro compañero lo desasignó, fue rechazado por residencia en USA, falta de documentos, etc.)
  if (
    chatText.includes('unassigned this person') ||
    chatText.includes('unassigned this contact') ||
    chatText.includes('desasignó a esta persona') ||
    chatText.includes('desasignó este contacto') ||
    chatText.includes('unassigned by') ||
    chatText.includes('desasignado por') ||
    (chatText.includes('desasignó') && !chatText.includes('desasignar'))
  ) {
    return rejectWithReason('desasignado previo', '⏩ [FlashApartador] OMITIDO: El contacto fue desasignado previamente (lead descartado por un asesor).');
  }

  const crawlerSelfSession = (typeof window !== 'undefined' && window.__radarSessionUserName ? window.__radarSessionUserName : '').trim().toLowerCase();
  const crawlerSelfFirstEv = crawlerSelfSession.split(/\s+/)[0] || '';

  // 2. Detección universal de asignaciones o desasignaciones de compañeros de la lista
  if (typeof TEAMMATE_NAMES !== 'undefined') {
    for (const tm of TEAMMATE_NAMES) {
      if (crawlerSelfSession && (crawlerSelfSession.includes(tm) || (tm.length >= 4 && tm === crawlerSelfFirstEv))) continue;
      if (tm.length >= 3) {
        if (
          chatText.includes(`asignado a ${tm}`) ||
          chatText.includes(`assigned to ${tm}`) ||
          chatText.includes(`assigned this person to ${tm}`) ||
          chatText.includes(`assigned this contact to ${tm}`) ||
          chatText.includes(`asignó a esta persona a ${tm}`) ||
          chatText.includes(`asignó este contacto a ${tm}`) ||
          chatText.includes(`${tm} assigned`) ||
          chatText.includes(`${tm} asignó`) ||
          chatText.includes(`${tm} unassigned`) ||
          chatText.includes(`${tm} desasignó`)
        ) {
          return rejectWithReason(`asignado a ${tm}`, `⏩ [FlashApartador] OMITIDO: Historial contiene interacción previa con compañero "${tm}".`);
        }
      }
    }
  }

  // 3. Detección universal de asignaciones a cualquier asesor que NO sea la cuenta activa ni Sales Agent
  // Captura formatos: "assigned to X", "assigned this person to X", "asignó a esta persona a X", etc.
  const assignRegex = /(?:assigned(?:\s+this\s+(?:person|contact|conversation))?\s+to|asignado\s+a|asignó(?:\s+a\s+esta\s+persona|\s+este\s+contacto)?\s+a)\s+([a-záéíóúñ]+(?:\s+[a-záéíóúñ]+){0,3})/gi;
  let assignMatch;
  while ((assignMatch = assignRegex.exec(chatText)) !== null) {
    const assignee = assignMatch[1].trim().toLowerCase();
    const isSelfEventAssignee = crawlerSelfSession && (
      assignee.includes(crawlerSelfSession) ||
      (crawlerSelfFirstEv.length >= 4 && assignee.includes(crawlerSelfFirstEv))
    );
    if (
      !isSelfEventAssignee &&
      !assignee.includes('daniela tacuri') &&
      !assignee.includes('sales agent') &&
      !assignee.includes('ai agent') &&
      !assignee.includes('agente ia') &&
      !assignee.includes('agente de ia') &&
      !assignee.includes('asistente ia') &&
      !assignee.includes('bot') &&
      !assignee.includes('you') &&
      !assignee.includes('ti') &&
      !assignee.includes('sin asignar')
    ) {
      return rejectWithReason(`asignado a ${assignee}`, `⏩ [FlashApartador] OMITIDO: Historial contiene asignación previa a compañero ("${assignee}").`);
    }
  }

  const hasAsumirNow = typeof findAsumirButton === 'function' && !!findAsumirButton();
  const isSalesAgentExclusive = !!isSalesAgent || hasAsumirNow;

  const isTrueOutgoingNode = (b) => {
    if (!b) return false;
    if (b.closest?.('.messenger-event-row, [is-event="true"], [data-pw*="event"], [data-pw="incoming-message"], .v-chip')) return false;
    if (b.matches?.('[data-pw="incoming-message"], .v-chip')) return false;
    if (b.querySelector?.('.messenger-event-row, [is-event="true"]')) return false;
    const bCls = typeof b.className === 'string' ? b.className : '';
    if (bCls.includes('justify-start') && !bCls.includes('justify-end')) return false;
    return true;
  };

  // 3.1 CANDADO DE CONVERSACIÓN ACTIVA: Detección de mensajes salientes previos de asesores humanos (burbujas azules)
  // NOTA: NO incluir [class*="items-end"] ni [class*="flex-row-reverse"] porque Respond.io los usa en [data-pw="incoming-message"] y v-chip
  const outgoingBubbles = Array.from(chatMessagesPane?.querySelectorAll(
    '[data-pw="outgoing-message"], [class*="justify-end"], ' +
    '[class*="message--sent"], [class*="traffic--outgoing"], [traffic="outgoing"], [data-pw*="outgoing"], [class*="bubble-outgoing"]'
  ) || []).filter(isTrueOutgoingNode);

  let activeSalesBotOutgoingCount = 0;
  for (const b of outgoingBubbles) {
    const text = (b.innerText || '').toLowerCase().trim();
    if (!text || text.length <= 1) continue;
    // Si está en curso SOLO con Sales Agent / Agente IA sin asignaciones humanas previas, tolerar respuestas automáticas del bot para poder hacer Asumir
    if (
      isSalesAgentExclusive &&
      activeSalesBotOutgoingCount < 3 &&
      !text.includes('vip') &&
      !text.includes('broker') &&
      !text.includes('hfm') &&
      !text.includes('150') &&
      !text.includes('señales')
    ) {
      activeSalesBotOutgoingCount++;
      continue;
    }
    // Si la burbuja contiene texto de pitch o explicación de un asesor (no el saludo inicial del bot)
    if (text.length > 50 || text.includes('vip') || text.includes('broker') || text.includes('hfm') || text.includes('150') || text.includes('señales') || text.includes('traders')) {
      if (!text.includes('¿qué edad tienes y en qué país vives') && !text.includes('de donde eres y qué edad')) {
        return rejectWithReason('mensaje saliente previo', `🛡️ [FlashApartador] OMITIDO: Chat contiene mensaje saliente previo de un asesor ("${text.slice(0, 40)}..."). ¡Ya está en conversación!`);
      }
    }
  }

  // 2. Detección de "Ayer" y fechas pasadas en separadores de fecha, pills y chips del sistema
  // (NUNCA en el texto del mensaje entrante del lead para no descartar frases como "ayer vi tu video")
  const months = {
    ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, oct: 9, nov: 10, dic: 11,
    jan: 0, apr: 3, aug: 7, dec: 11
  };
  const dateRegex = /\b(?:(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)[a-z]*\.?\s+(\d{1,2})|(\d{1,2})\s+(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)[a-z]*\.?)(?:[,\s]+(\d{4}))?\b/gi;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const dateScopeRoot = chatMessagesPane || fullConversationView;
  const isNonChatBubbleDateEl = (el) => {
    if (isRadarOverlayEl(el)) return false;
    if (el.closest?.('[data-pw="lbl-auto-close-at"], [data-pw="link-convo-item"], .conversations-list-wrapper')) return false;
    if (el.closest?.('[data-pw="incoming-message"]') && !el.matches?.('.messenger-event-row, [is-event="true"], time') && !el.closest?.('.messenger-event-row, [is-event="true"]')) return false;
    const r = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    return !r || r.left >= 280;
  };
  const systemDateDividers = dateScopeRoot ? Array.from(dateScopeRoot.querySelectorAll(
    '.date-divider, [class*="date-divider"], [class*="divider-text"], [data-pw*="date-divider"], ' +
    '.messenger-event-row, [is-event="true"], [data-pw*="event"], ' +
    '[class*="sticky"] .v-chip, [class*="sticky"] [class*="chip"], .feature-variant, [class*="rounded-modal"], ' +
    '[class*="date"], [class*="chip"], [class*="badge"], [class*="pill"], [class*="divider"], [class*="separator"], ' +
    'time, [data-pw*="time"]'
  )).filter(isNonChatBubbleDateEl) : [];

  const allShortPills = dateScopeRoot ? Array.from(dateScopeRoot.querySelectorAll('.messenger-event-row *, [data-pw*="event"] *, [class*="pill"], [class*="chip"], [class*="date-divider"] *')).filter(el => {
    if (!isNonChatBubbleDateEl(el)) return false;
    if (el.children && el.children.length > 2) return false;
    const t = (el.innerText || '').trim();
    return t.length >= 3 && t.length <= 40;
  }) : [];

  const elementsToCheckForDates = Array.from(new Set([...systemDateDividers, ...allShortPills]));

  for (const div of elementsToCheckForDates) {
    const divText = (div.innerText || '').toLowerCase().trim();
    if (!divText) continue;

    if (
      divText.includes('ayer') ||
      divText.includes('yesterday') ||
      divText.includes('hace 1 d') ||
      divText.includes('hace 2 d') ||
      divText.includes('hace 3 d') ||
      divText.includes('1 day ago') ||
      divText.includes('2 days ago') ||
      divText.includes('days ago') ||
      divText.includes('last week') ||
      divText.includes('semana pasada')
    ) {
      return rejectWithReason(`fecha ${divText.slice(0, 18)}`, `⏩ [FlashApartador] OMITIDO: Divisor de fecha pasada en el historial ("${divText}").`);
    }

    let dMatch;
    dateRegex.lastIndex = 0;
    while ((dMatch = dateRegex.exec(divText)) !== null) {
      const mStr = (dMatch[1] || dMatch[4] || '').slice(0, 3).toLowerCase();
      const dNum = parseInt(dMatch[2] || dMatch[3], 10);
      const yNum = dMatch[5] ? parseInt(dMatch[5], 10) : now.getFullYear();
      const mIdx = months[mStr];
      if (mIdx !== undefined && !isNaN(dNum)) {
        if (dNum === now.getDate() && mIdx === now.getMonth() && yNum === now.getFullYear()) {
          continue; // Es hoy, totalmente permitido
        }
        const targetD = new Date(yNum, mIdx, dNum);
        if (targetD < todayStart) {
          return rejectWithReason(`fecha ${dMatch[0]}`, `⏩ [FlashApartador] OMITIDO: Divisor con fecha pasada confirmada en el historial: "${dMatch[0]}"`);
        }
      }
    }
  }

  // 3. Detección de burbujas de mensajes salientes (enviados por asesores anteriormente)
  // NOTA CRÍTICA: Inspecciona SIEMPRE las burbujas salientes. Jamás saltar con isSalesAgent,
  // porque un lead reciclado que pertenecía a Rodolfo o Diego pudo haber activado un workflow hoy.
  const outgoingElements = Array.from(chatMessagesPane.querySelectorAll(
    '[data-pw="outgoing-message"], [class*="justify-end"], ' +
    '[class*="message--sent"], [class*="status--sent"], [class*="status--delivered"], [class*="status--read"], ' +
    '[data-pw*="outgoing"], [data-pw*="message-outgoing"], [class*="bubble-outgoing"]'
  )).filter(isTrueOutgoingNode);

    let salesBotRepliesAllowed = 0;
  for (const el of outgoingElements) {
    const t = (el.innerText || '').toLowerCase().trim();
    if (!t || t.length <= 1) continue;

    // Ignorar si es un texto meramente del bot, de workflow o de la automatización de comentarios de Instagram
    const isBotWorkflowNotice = (
      t.includes('flujo de trabajo') ||
      t.includes('flujo trabajo') ||
      t.includes('workflow') ||
      t.includes('conversation opened') ||
      t.includes('conversación abierta') ||
      t.includes('lifecycle') ||
      t.includes('etapa de ciclo') ||
      t.includes('sales agent') ||
      t.includes('sales is typing') ||
      t.includes('sales está escribiendo') ||
      t.includes('takeover') ||
      t.includes('asumir') ||
      t.includes('click \'takeover\'') ||
      t.includes('replied to your story') ||
      t.includes('respondió a tu historia') ||
      t.includes('vi tu comentario') ||
      t.includes('tu comentario') ||
      t.includes('responde a este mensaje') ||
      t.includes('responde con la palabra') ||
      t.includes('palabra king') ||
      t.includes('si realmente estás interesado') ||
      t.includes('assigned to sales agent') ||
      t.includes('assigned to you') ||
      t.includes('🤑') ||
      t.includes('😎') ||
      t.includes('today') ||
      t.includes('hoy') ||
      ((typeof isFlashTriggerMatch === 'function') ? isFlashTriggerMatch(t) : /\b(?:k+i+n+g+[s]?|r+e+y+[e]?s?|s+e+c+r+e+t+o+[s]?)\b/i.test(t))
    );

    if (isBotWorkflowNotice) continue;

    if (isSalesAgentExclusive && salesBotRepliesAllowed < 3 && !t.includes('vip') && !t.includes('broker') && !t.includes('hfm') && !t.includes('150')) {
      salesBotRepliesAllowed++;
      continue;
    }

    // Cualquier mensaje saliente real de asesor significa que el lead ya fue atendido
    return rejectWithReason(`saliente: ${t.slice(0, 20)}`, `⏩ [FlashApartador] OMITIDO: Mensaje saliente previo de asesor detectado en chat: "${t.slice(0, 50)}"`);
  }

  // 4. Exclusión de compañeros humanos asignados previamente en la cronología (con límite de palabra en eventos)
  const eventsOnlyText = eventPills.map(el => (el.innerText || el.textContent || '').toLowerCase()).join(' ');
  for (const banned of TEAMMATE_NAMES) {
    if (crawlerSelfSession && (crawlerSelfSession.includes(banned) || (banned.length >= 4 && banned === crawlerSelfFirstEv))) continue;
    if (banned.length >= 3) {
      const escBanned = banned.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const evTargetRe = new RegExp(`\\b(?:to|a)\\s+${escBanned}\\b`, 'i');
      if (
        chatText.includes(`asignado a ${banned}`) ||
        chatText.includes(`assigned to ${banned}`) ||
        chatText.includes(`assigned this person to ${banned}`) ||
        chatText.includes(`assigned this contact to ${banned}`) ||
        chatText.includes(`asignó a esta persona a ${banned}`) ||
        chatText.includes(`asignó este contacto a ${banned}`) ||
        chatText.includes(`${banned} assigned`) ||
        chatText.includes(`${banned} asignó`) ||
        chatText.includes(`${banned} unassigned`) ||
        chatText.includes(`${banned} desasignó`) ||
        (eventsOnlyText && evTargetRe.test(eventsOnlyText))
      ) {
        return rejectWithReason(`compañero ${banned}`, `⏩ [FlashApartador] OMITIDO: Asignación o interacción previa con compañero "${banned}".`);
      }
    }
  }

  // 5. Si el mensaje es una respuesta a historia de Instagram ("Replied to your story")
  const isStoryReply = chatText.includes('respondió a tu historia') || chatText.includes('replied to your story');

  // 6. Revisión exhaustiva de cada burbuja individual de mensaje
  let nonSystemBubbleCount = 0;
  for (const item of items) {
    if (item.closest?.('.messenger-event-row, [is-event="true"]') || item.querySelector?.('.messenger-event-row, [is-event="true"]')) {
      continue;
    }

    const itemText = (item.innerText || '').toLowerCase();
    if (
      itemText.includes('flujo trabajo') ||
      itemText.includes('flujo de trabajo') ||
      itemText.includes('workflow') ||
      itemText.includes('etapa de ciclo') ||
      itemText.includes('lifecycle') ||
      itemText.includes('conversación abierta') ||
      itemText.includes('conversation opened') ||
      itemText.includes('asignado a sales agent') ||
      itemText.includes('assigned to sales agent') ||
      itemText.includes('assigned to you') ||
      itemText.includes('sales está escribiendo') ||
      itemText.includes('sales is typing') ||
      itemText.includes('sales agent') ||
      itemText.includes('takeover') ||
      itemText.includes('asumir') ||
      itemText.includes('replied to your story') ||
      itemText.includes('respondió a tu historia') ||
      itemText.includes('vi tu comentario') ||
      itemText.includes('tu comentario') ||
      itemText.includes('responde a este mensaje') ||
      itemText.includes('palabra king') ||
      itemText.includes('si realmente estás interesado') ||
      itemText.includes('qué edad tienes y en qué país') ||
      itemText.includes('🤑') ||
      itemText.includes('😎')
    ) {
      continue;
    }

    nonSystemBubbleCount++;

    const parsed = parseMessageBubbleElement(item, 'Lead', scrollEl);
    if (parsed && parsed.sender === 'Asesor') {
      const pText = (parsed.text || '').toLowerCase();
      const isKnownBot = pText.includes('vi tu comentario') || pText.includes('responde a este mensaje') || pText.includes('palabra king') || pText.includes('qué edad tienes');
      if (!isKnownBot && !(isSalesAgentExclusive && !pText.includes('vip') && !pText.includes('broker') && !pText.includes('hfm') && !pText.includes('150') && nonSystemBubbleCount <= 5)) {
        return rejectWithReason('burbuja asesor', `⏩ [FlashApartador] OMITIDO: Burbuja saliente de asesor detectada: ${parsed.text}`);
      }
    }
  }

  if (isStoryReply) {
    console.log(`📸 [FlashApartador] Respuesta a historia de Instagram con King verificada (${nonSystemBubbleCount} mensajes). ¡PERMITIDO!`);
  }

  // En un lead King totalmente nuevo, no puede haber más de 5 burbujas reales acumuladas
  if (nonSystemBubbleCount >= 6) {
    return rejectWithReason(`${nonSystemBubbleCount} burbujas`, `⏩ [FlashApartador] OMITIDO: Conversación acumulada con ${nonSystemBubbleCount} mensajes (no es lead nuevo de primer contacto).`);
  }

  return true;
}

// -------------------------------------------------------------------------
// Aprendizaje Automatizado de Chats VIP
// -------------------------------------------------------------------------

function startVipChatsLearning(customIds = null) {
  const ids = Array.isArray(customIds) && customIds.length > 0 ? customIds : VIP_TARGET_CHAT_IDS;

  const state = {
    active: true,
    chatIds: ids,
    currentIndex: 0,
    learnedCount: 0,
    startTime: Date.now()
  };

  sessionStorage.setItem('radar_vip_crawler_state', JSON.stringify(state));
  showCrawlProgressToast(`🧠 Iniciando crawler de aprendizaje en ${ids.length} chats VIP...`);

  processNextVipChatStep();
}

async function processNextVipChatStep() {
  let state = null;
  try {
    const raw = sessionStorage.getItem('radar_vip_crawler_state');
    if (raw) state = JSON.parse(raw);
  } catch (e) { }

  if (!state || !state.active || !state.chatIds) return;

  const total = state.chatIds.length;
  const index = state.currentIndex;

  if (index >= total) {
    sessionStorage.removeItem('radar_vip_crawler_state');
    showCrawlProgressToast(`🎉 ¡Aprendizaje completado! Se analizaron los ${total} chats VIP y se incorporaron al Playbook de la IA.`);
    setTimeout(hideCrawlProgressToast, 6000);
    return;
  }

  const targetId = state.chatIds[index];
  const currentConvoId = parseCurrentUrl().conversationId;

  if (currentConvoId !== targetId) {
    showCrawlProgressToast(`🚀 Navegando a chat VIP (${index + 1}/${total}): ID ${targetId}...`);

    const targetUrl = `https://app.respond.io/space/384258/inbox/${targetId}`;
    if (typeof performSmoothNavigation === 'function') {
      performSmoothNavigation(targetId, targetUrl);
      setTimeout(processNextVipChatStep, 2500);
    } else {
      const link = document.querySelector(`a[href*="/inbox/${targetId}"]`);
      if (link) {
        link.click();
        setTimeout(processNextVipChatStep, 2500);
      } else {
        window.location.href = targetUrl;
      }
    }
    return;
  }

  showCrawlProgressToast(`🧠 Extrayendo mensajes del chat VIP (${index + 1}/${total}): ID ${targetId}...`);

  await new Promise(r => setTimeout(r, 2400));

  const contactName = getActiveContactName() || `Lead VIP ${targetId}`;
  const messages = await crawlAndExtractCompleteConversation(contactName);

  try {
    const resp = await fetch('http://127.0.0.1:4848/api/playbook/learn-conversation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: targetId,
        leadName: contactName,
        messages: messages,
        isClosedSale: true
      })
    });

    const data = await resp.json();
    const added = data.addedToPlaybook || 0;
    showCrawlProgressToast(`✅ Chat ${index + 1}/${total} aprendido (${contactName}): ${messages.length} msgs extraídos (+${added} guiones agregados).`);
  } catch (err) { }

  state.currentIndex = index + 1;
  state.learnedCount = (state.learnedCount || 0) + 1;
  sessionStorage.setItem('radar_vip_crawler_state', JSON.stringify(state));

  setTimeout(processNextVipChatStep, 1500);
}

async function learnCurrentActiveChat() {
  const currentConvoId = parseCurrentUrl().conversationId;
  const contactName = getActiveContactName() || 'Lead';

  showCrawlProgressToast(`🧠 Extrayendo conversación completa de ${contactName}...`);
  const messages = await crawlAndExtractCompleteConversation(contactName);

  if (!messages || messages.length === 0) {
    showCrawlProgressToast('⚠️ No se detectaron mensajes en este chat para analizar.');
    setTimeout(hideCrawlProgressToast, 2500);
    return;
  }

  showCrawlProgressToast(`🧠 Analizando con IA ${messages.length} mensajes de ${contactName}...`);

  try {
    const resp = await fetch('http://127.0.0.1:4848/api/playbook/learn-conversation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: currentConvoId || String(Date.now()),
        leadName: contactName,
        messages: messages,
        isClosedSale: true
      })
    });

    const data = await resp.json();
    if (data.ok) {
      const added = data.addedToPlaybook || 0;
      showCrawlProgressToast(`⭐ ¡Chat guardado y aprendido! Se capturaron ${messages.length} mensajes (+${added} guiones nuevos al Playbook).`);
      setTimeout(hideCrawlProgressToast, 3500);
    } else {
      throw new Error(data.error || 'Error desconocido');
    }
  } catch (err) {
    showCrawlProgressToast('⚠️ Error al analizar conversación: ' + err.message);
    setTimeout(hideCrawlProgressToast, 3000);
  }
}

// ==========================================
// SLA PRE-ALERTS: MONITOREO DE RESPUESTA & ANTI-FALSOS POSITIVOS (MULTI-CUENTA)
// ==========================================
const _slaPendingChecks = new Map();
const _slaLastAuditAtByChat = new Map();
const _slaSuppressedUntilByChat = new Map();
let _slaEvalInProgress = false;
let _slaPersistTimer = null;
var slaPreloadStats = {
  scannedCount: 0,
  auditedCount: 0,
  waitingCount: 0,
  pagesFetched: 0,
  lastSyncAt: 0,
  inProgress: false,
  source: ''
};
const _slaPendingPreloads = new Map();
let _slaLastFlashActiveState = false;
const _slaReportedOwnedIds = new Set();

function getSlaSelfIdentity() {
  let uid = '';
  let name = '';
  try {
    if (typeof window !== 'undefined') {
      if (window.__radarSessionVerifiedUserId) uid = String(window.__radarSessionVerifiedUserId).trim();
      if (window.__radarSessionVerifiedUserName) name = String(window.__radarSessionVerifiedUserName).trim();
    }
  } catch (e) {}

  if (!uid || !name) {
    try {
      const rawTraits = typeof localStorage !== 'undefined' ? localStorage.getItem('ajs_user_traits') : null;
      if (rawTraits) {
        const traits = JSON.parse(rawTraits);
        if (!uid && (traits?.userId || traits?.id)) {
          uid = String(traits.userId || traits.id).trim();
        }
        if (!name) {
          name = String(traits?.displayName || traits?.name || traits?.fullName || [traits?.firstName, traits?.lastName].filter(Boolean).join(' ')).trim();
        }
      }
      if (!uid && typeof localStorage !== 'undefined') {
        const ajsUidRaw = localStorage.getItem('ajs_user_id');
        if (ajsUidRaw) {
          const parsedUid = String(ajsUidRaw).replace(/^"|"$/g, '').trim();
          if (parsedUid && parsedUid !== 'null' && parsedUid !== 'undefined') uid = parsedUid;
        }
      }
      if ((!uid || !name) && typeof localStorage !== 'undefined' && typeof decodeJwtPayloadSafe === 'function') {
        const rawTok = localStorage.getItem('ID_TOKEN');
        const payload = rawTok ? decodeJwtPayloadSafe(rawTok) : null;
        if (payload) {
          const pUid = payload.userId || payload.user_id || payload.sub;
          if (!uid && pUid && !String(pUid).includes('|')) uid = String(pUid).trim();
          if (!name) {
            name = String(payload.name || [payload.given_name, payload.family_name].filter(Boolean).join(' ')).trim();
          }
        }
      }
    } catch (e) {}
  }

  return { uid, name };
}

function doesTextMatchSlaSelf(text, slaSelf = null) {
  if (!text) return false;
  const selfInfo = slaSelf || getSlaSelfIdentity();
  const s = String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const selfName = String(selfInfo?.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!selfName) return false;
  if (s === selfName || s.includes(selfName)) return true;
  const tokens = selfName.split(/\s+/).filter(Boolean);
  const first = tokens[0] || '';
  const last = tokens[tokens.length - 1] || '';
  if (first.length >= 4 && s.includes(first)) {
    if (tokens.length >= 2 && last.length >= 3) {
      const otherLast = /\b(moya|tacuri|montano|reynoso|sibaja|lamar|vega|acevedo|avivar|fogel|rojas|perez|lopez|garcia)\b/.exec(s);
      if (otherLast && otherLast[1] !== last) return false;
    }
    return true;
  }
  return false;
}

function syncSlaAccountOwnership(verifiedUid) {
  const cleanUid = String(verifiedUid || '').trim();
  if (!cleanUid) return;
  if (typeof slaOwnerUid === 'string' && slaOwnerUid && slaOwnerUid !== cleanUid) {
    slaWaitingChats = {};
    _slaLastAuditAtByChat.clear();
    _slaSuppressedUntilByChat.clear();
    _slaReportedOwnedIds.clear();
    slaPreloadStats.scannedCount = 0;
    slaPreloadStats.auditedCount = 0;
    slaPreloadStats.waitingCount = 0;
    slaPreloadStats.lastSyncAt = 0;
    slaOwnerUid = cleanUid;
    safeStorageSet({ slaWaitingChats: {}, slaOwnerUid });
    if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
    return;
  }
  if (!slaOwnerUid) {
    slaOwnerUid = cleanUid;
    safeStorageSet({ slaOwnerUid });
  }
}

function getOpenChatSlaAssigneeState() {
  const assignmentContainer = typeof document !== 'undefined' ? document.querySelector('[data-pendo="messages-assignment"]') : null;
  const slaSelf = getSlaSelfIdentity();
  if (assignmentContainer && (slaSelf.uid || slaSelf.name)) {
    const triggerEl = assignmentContainer.querySelector('[variant="trigger"][label], [label], button');
    const fullAssignText = [
      triggerEl?.getAttribute?.('label') || '',
      assignmentContainer.getAttribute?.('title') || '',
      assignmentContainer.getAttribute?.('aria-label') || '',
      assignmentContainer.innerText || '',
      ...Array.from(assignmentContainer.querySelectorAll('img[alt]')).map(i => i.alt || '')
    ].join(' ').toLowerCase().trim();

    if (slaSelf.uid) {
      const avatarImgs = Array.from(assignmentContainer.querySelectorAll('img[src]'));
      for (const img of avatarImgs) {
        const m = (img.getAttribute('src') || '').match(/\/avatar\/(\d+)\b/);
        if (m && m[1]) {
          const isMe = String(m[1]) === slaSelf.uid;
          return {
            isMine: isMe,
            isOtherHuman: !isMe,
            isUnassigned: false,
            isSalesAgent: false
          };
        }
      }
    }
    if (fullAssignText && doesTextMatchSlaSelf(fullAssignText, slaSelf)) {
      return { isMine: true, isOtherHuman: false, isUnassigned: false, isSalesAgent: false };
    }
  }
  return typeof getOpenChatAssigneeStatus === 'function' ? getOpenChatAssigneeStatus() : null;
}

function triggerSlaInboxWindowPreload(maxContacts = 350, force = false) {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (typeof slaPreAlertsEnabled !== 'undefined' && !slaPreAlertsEnabled) return Promise.resolve(null);
  if (!force && typeof isFlashRunningNow === 'function' && isFlashRunningNow()) return Promise.resolve(null);
  if (slaPreloadStats.inProgress) return Promise.resolve(null);

  const now = Date.now();
  if (!force && slaPreloadStats.lastSyncAt && (now - slaPreloadStats.lastSyncAt < 25000)) {
    return Promise.resolve(slaPreloadStats);
  }

  slaPreloadStats.inProgress = true;
  if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();

  return new Promise((resolve) => {
    const requestId = `sla_preload_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const timer = setTimeout(() => {
      if (_slaPendingPreloads.has(requestId)) {
        _slaPendingPreloads.delete(requestId);
        slaPreloadStats.inProgress = false;
        if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
        resolve(null);
      }
    }, 32000);

    _slaPendingPreloads.set(requestId, (res) => {
      clearTimeout(timer);
      slaPreloadStats.inProgress = false;
      if (res && res.ok) {
        if (res.accountUid) syncSlaAccountOwnership(res.accountUid);
        slaPreloadStats.scannedCount = Number(res.scannedCount) || slaPreloadStats.scannedCount;
        if (res.auditedCount !== undefined) slaPreloadStats.auditedCount = Number(res.auditedCount) || 0;
        slaPreloadStats.waitingCount = Number(res.waitingCount) || 0;
        slaPreloadStats.pagesFetched = Number(res.pagesFetched) || 0;
        slaPreloadStats.lastSyncAt = Number(res.syncedAt) || Date.now();
        slaPreloadStats.source = res.source || '';
      } else if (res && res.reason === 'auth_not_ready') {
        slaPreloadStats.lastSyncAt = 0;
      }
      if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
      resolve(res);
    });

    const curSpace = (typeof parseCurrentUrl === 'function' ? parseCurrentUrl().spaceId : null) || '384258';
    const collectedIds = new Set();
    if (typeof slaWaitingChats === 'object' && slaWaitingChats) {
      for (const k of Object.keys(slaWaitingChats)) {
        if (k && /^\d+$/.test(k)) collectedIds.add(k);
      }
    }
    for (const rid of _slaReportedOwnedIds) {
      if (rid && /^\d+$/.test(rid)) collectedIds.add(rid);
    }
    if (typeof document !== 'undefined') {
      const domCards = document.querySelectorAll('a[href*="/inbox/"]');
      for (const dc of domCards) {
        const dcId = typeof extractCardConversationId === 'function' ? extractCardConversationId(dc) : null;
        if (!dcId || !/^\d+$/.test(dcId)) continue;
        if (hasCardClosedSignal(dc)) continue;
        const dcTimeTxt = (dc.querySelector?.('time, [class*="time"], [data-pw*="time"], [class*="date"]')?.innerText || (typeof extractCardTime === 'function' ? extractCardTime(dc.innerText || '') : '') || '').toLowerCase().trim();
        const dcMins = typeof parseTimeMinutesAgo === 'function' ? parseTimeMinutesAgo(dcTimeTxt) : null;
        if (dcMins !== null && dcMins >= 5760) continue;
        const st = getCardSlaAssigneeState(dc, watchedLeads[dcId]);
        if (st === 'mine' || (st !== 'other' && isMineInboxSelected())) {
          collectedIds.add(dcId);
        }
      }
    }
    if (typeof watchedLeads === 'object' && watchedLeads) {
      const maxLookback = typeof SLA_MAX_HISTORY_LOOKBACK_MS === 'number' ? SLA_MAX_HISTORY_LOOKBACK_MS : (4 * 24 * 60 * 60 * 1000);
      for (const id of Object.keys(watchedLeads)) {
        const wl = watchedLeads[id];
        if (!id || !/^\d+$/.test(id) || wl?.owner !== 'mine' || wl?.sale?.isSold) continue;
        const wlRefMs = Number(wl.lastIncomingTime || wl.timestamp || wl.updatedAt || wl.createdAt || 0);
        if (!wlRefMs || (now - wlRefMs) >= maxLookback) continue;
        collectedIds.add(id);
      }
    }
    const watchedMineIds = Array.from(collectedIds).slice(0, 220);
    window.dispatchEvent(new CustomEvent('RADAR_PRELOAD_SLA_WINDOW', {
      detail: { requestId, maxContacts, spaceId: curSpace, force, watchedMineIds }
    }));
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('RADAR_PRELOAD_SLA_WINDOW_RESULT', (e) => {
    const detail = e.detail || {};
    if (detail.accountUid) syncSlaAccountOwnership(detail.accountUid);
    const reqId = detail.requestId;
    if (reqId && _slaPendingPreloads.has(reqId)) {
      const resolver = _slaPendingPreloads.get(reqId);
      _slaPendingPreloads.delete(reqId);
      resolver(detail);
    } else if (detail.ok) {
      slaPreloadStats.inProgress = false;
      slaPreloadStats.scannedCount = Math.max(slaPreloadStats.scannedCount, Number(detail.scannedCount) || 0);
      slaPreloadStats.lastSyncAt = Number(detail.syncedAt) || Date.now();
      slaPreloadStats.source = detail.source || slaPreloadStats.source;
      if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
    }
  });

  window.addEventListener('RADAR_SET_FLASH_ACTIVE', (e) => {
    const nextActive = Boolean(e.detail?.active);
    if (_slaLastFlashActiveState && !nextActive) {
      setTimeout(() => {
        triggerSlaInboxWindowPreload(350, false).then(() => {
          if (typeof evaluateSlaPreAlerts === 'function') evaluateSlaPreAlerts();
        }).catch(() => {});
      }, 2000);
    }
    _slaLastFlashActiveState = nextActive;
  });

  window.addEventListener('RADAR_SLA_LIVE_ACTIVITY', (e) => {
    if (typeof slaPreAlertsEnabled !== 'undefined' && !slaPreAlertsEnabled) return;
    const detail = e.detail || {};
    if (detail.accountUid) syncSlaAccountOwnership(detail.accountUid);
    const cId = String(detail.contactId || '').trim();
    if (!cId || detail.traffic !== 'incoming') return;
    if (detail.isOtherHumanAssignee || detail.isUnassigned || (detail.hasExplicitAssignee && !detail.isMineAssignee)) {
      clearSlaWaitingChat(cId);
      return;
    }
    const slaSelf = getSlaSelfIdentity();
    if (!slaSelf.uid && !detail.isMineAssignee) return;

    const hasKnownOtherOwner = Boolean(
      !detail.isMineAssignee &&
      watchedLeads[cId]?.owner &&
      watchedLeads[cId].owner !== 'mine' &&
      watchedLeads[cId].owner !== 'pending'
    );
    if (hasKnownOtherOwner || watchedLeads[cId]?.sale?.isSold) return;

    const isMineLive = Boolean(
      detail.isMineAssignee ||
      (!detail.hasExplicitAssignee && (
        (typeof isMineInboxSelected === 'function' && isMineInboxSelected() && Boolean(document.querySelector(`a[href*="/inbox/${cId}"]`))) ||
        watchedLeads[cId]?.owner === 'mine'
      ))
    );
    if (!isMineLive) return;

    const msgMs = Number(detail.msgMs) || (detail.createdAt ? Date.parse(detail.createdAt) : Date.now()) || Date.now();
    const sup = _slaSuppressedUntilByChat.get(cId);
    if (sup && msgMs > sup.clearedAtMs + 1000) {
      _slaSuppressedUntilByChat.delete(cId);
    }
    upsertSlaWaitingChat(cId, {
      spaceId: detail.spaceId || '384258',
      name: detail.name || watchedLeads[cId]?.name || phraseTrackedLeads[cId]?.name || `Lead #${cId}`,
      waitingSinceMs: msgMs,
      lastIncomingMs: msgMs,
      source: detail.isMineAssignee ? 'socket' : 'socket_unverified',
      verifiedMineAt: detail.isMineAssignee ? Date.now() : 0,
      allowEarlier: false
    });
  });

  window.addEventListener('RADAR_SLA_BATCH_SYNC', (e) => {
    if (typeof slaPreAlertsEnabled !== 'undefined' && !slaPreAlertsEnabled) return;
    const detail = e.detail || {};
    if (detail.accountUid) syncSlaAccountOwnership(detail.accountUid);
    const waitingItems = Array.isArray(detail.waitingItems) ? detail.waitingItems : [];
    const closedOrRepliedIds = Array.isArray(detail.closedOrRepliedIds) ? detail.closedOrRepliedIds : [];
    const now = Date.now();
    const autoPausaOn = typeof isAutoPausaTagEnabled === 'function' && isAutoPausaTagEnabled();

    for (const cidRaw of closedOrRepliedIds) {
      const cid = String(cidRaw || '').trim();
      if (cid && typeof slaWaitingChats !== 'undefined' && slaWaitingChats[cid]) {
        clearSlaWaitingChat(cid, { suppressBackfillMs: 45000 });
      }
    }

    for (const item of waitingItems) {
      const cid = String(item?.contactId || '').trim();
      if (!cid || watchedLeads[cid]?.sale?.isSold) continue;
      const waitMs = Number(item.waitingSinceMs);
      if (!Number.isFinite(waitMs) || waitMs <= 0) continue;
      const sup = _slaSuppressedUntilByChat.get(cid);
      if (sup && now < sup.untilMs && waitMs <= sup.clearedAtMs + 60000) continue;
      const incomingRefMs = Number(item.lastIncomingMs) || waitMs;
      if ((now - incomingRefMs) >= SLA_MAX_HISTORY_LOOKBACK_MS) {
        if (typeof slaWaitingChats !== 'undefined' && slaWaitingChats[cid]) {
          clearSlaWaitingChat(cid, { suppressBackfillMs: 12 * 3600000 });
        }
        continue;
      }

      const entry = upsertSlaWaitingChat(cid, {
        spaceId: item.spaceId || '384258',
        name: item.name || watchedLeads[cid]?.name || phraseTrackedLeads[cid]?.name || `Lead #${cid}`,
        waitingSinceMs: waitMs,
        lastIncomingMs: Number(item.lastIncomingMs) || waitMs,
        source: item.source || (item.isMineExplicit ? 'inbox_preload' : 'inbox_preload_inferred'),
        verifiedMineAt: item.isMineExplicit ? now : 0,
        allowEarlier: true
      });
      if (entry && item.hasPausaTag && !autoPausaOn) {
        entry.hasPausaTag = true;
        entry.pausedUntilMs = Math.max(entry.pausedUntilMs || 0, now + 2 * 60 * 60 * 1000);
        scheduleSlaPersist();
      }
    }

    if (Number(detail.scannedCount) > 0) {
      const keepMax = detail.source === 'fetch_passive' || detail.source === 'xhr_passive' || detail.source === 'deep_audit';
      slaPreloadStats.scannedCount = Math.max(keepMax ? slaPreloadStats.scannedCount : 0, Number(detail.scannedCount) || 0);
      if (detail.auditedCount !== undefined) {
        slaPreloadStats.auditedCount = Number(detail.auditedCount) || slaPreloadStats.auditedCount;
      }
      slaPreloadStats.lastSyncAt = Number(detail.syncedAt) || now;
      if (detail.source !== 'deep_audit') slaPreloadStats.source = detail.source || slaPreloadStats.source;
    }
    if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
  });

  window.addEventListener('RADAR_CHECK_CONTACT_SLA_RESULT', (e) => {
    const detail = e.detail || {};
    const reqId = detail.requestId;
    if (reqId && _slaPendingChecks.has(reqId)) {
      const resolver = _slaPendingChecks.get(reqId);
      _slaPendingChecks.delete(reqId);
      resolver(detail);
    }
  });

  window.addEventListener('RADAR_SLA_OUTGOING_SEEN', (e) => {
    const cId = String(e.detail?.contactId || '').trim();
    if (cId) clearSlaWaitingChat(cId, { suppressBackfillMs: 90000 });
  });

  window.addEventListener('RADAR_SLA_API_OUTGOING_SEEN', (e) => {
    const detail = e.detail || {};
    if (detail.accountUid) syncSlaAccountOwnership(detail.accountUid);
    const cId = String(detail.contactId || '').trim();
    if (detail.text && typeof rememberLearnedSlaApiSnippet === 'function') {
      rememberLearnedSlaApiSnippet(detail.text, detail.kind || 'api_learned');
    }
    if (detail.passiveLearnOnly || !cId || detail.isOtherHumanAssignee) return;
    if (typeof slaPreAlertsEnabled !== 'undefined' && !slaPreAlertsEnabled) return;
    const slaSelf = getSlaSelfIdentity();
    if (!slaSelf.uid && !detail.isMineAssignee) return;
    if (detail.kind === 'wait_apology' && !(watchedLeads[cId]?.sale?.isSold)) {
      const isMineDomVisible = typeof isMineInboxSelected === 'function'
        && isMineInboxSelected()
        && Boolean(document.querySelector(`a[href*="/inbox/${cId}"]`));
      const isOwnedBySelf = Boolean(
        detail.isMineAssignee ||
        (typeof slaWaitingChats !== 'undefined' && slaWaitingChats[cId]) ||
        watchedLeads[cId]?.owner === 'mine' ||
        phraseTrackedLeads[cId] ||
        isMineDomVisible
      );
      if (isOwnedBySelf && typeof slaWaitingChats !== 'undefined' && !slaWaitingChats[cId]) {
        const currentInfo = typeof parseCurrentUrl === 'function' ? parseCurrentUrl() : {};
        const estSinceMs = Date.now() - 120 * 60000;
        upsertSlaWaitingChat(cId, {
          spaceId: currentInfo.spaceId || watchedLeads[cId]?.spaceId || '384258',
          name: watchedLeads[cId]?.name || phraseTrackedLeads[cId]?.name || `Lead #${cId}`,
          waitingSinceMs: estSinceMs,
          lastIncomingMs: estSinceMs,
          source: 'api_apology',
          allowEarlier: false
        });
      }
    }
  });

  window.addEventListener('RADAR_SOCKET_CONV_CLOSED', (e) => {
    const cId = String(e.detail?.contactId || '').trim();
    if (cId) clearSlaWaitingChat(cId, { suppressBackfillMs: 120000 });
  });

  window.addEventListener('RADAR_SOCKET_CONV_REASSIGNED', (e) => {
    const detail = e.detail || {};
    if (detail.accountUid) syncSlaAccountOwnership(detail.accountUid);
    const cId = String(detail.contactId || '').trim();
    if (!cId) return;
    if (detail.isOtherHumanAssignee || (!detail.isMineAssignee && String(detail.actType || '').includes('unassign'))) {
      clearSlaWaitingChat(cId, { suppressBackfillMs: 60000 });
    }
  });

  window.addEventListener('RADAR_SLA_MENTION_DETECTED', async (e) => {
    if (typeof slaPreAlertsEnabled !== 'undefined' && !slaPreAlertsEnabled) return;
    if (isFlashRunningNow()) return;

    const detail = e.detail || {};
    if (detail.accountUid) syncSlaAccountOwnership(detail.accountUid);
    const mentionedList = Array.isArray(detail.mentionedLeads) && detail.mentionedLeads.length > 0
      ? detail.mentionedLeads
      : (detail.contactId ? [{
          contactId: String(detail.contactId).trim(),
          contactName: detail.contactName || `Lead #${detail.contactId}`,
          reportedMinutes: Number(detail.reportedMinutes) || 30
        }] : []);
    if (mentionedList.length === 0) return;

    const autoPausaOn = typeof isAutoPausaTagEnabled === 'function' && isAutoPausaTagEnabled();

    for (const item of mentionedList) {
      const cId = String(item.contactId || '').trim();
      if (!cId) continue;

      if (detail.isOtherHumanAssignee && !detail.isMentionForSelf) {
        clearSlaWaitingChat(cId);
        continue;
      }

      const isTrackedOwned = Boolean(
        detail.isMentionForSelf ||
        detail.isMineAssignee ||
        (typeof slaWaitingChats !== 'undefined' && slaWaitingChats[cId]) ||
        watchedLeads[cId]?.owner === 'mine'
      );
      if (!isTrackedOwned) continue;

      const audit = await verifyContactSlaViaBridge(cId, detail.spaceId);
      if (shouldClearSlaFromAudit(audit)) {
        clearSlaWaitingChat(cId, audit.isMessagingWindowClosed ? { suppressBackfillMs: 12 * 3600000 } : undefined);
        continue;
      }
      if (audit && audit.ok) {
        if (audit.hasPausaTag && !autoPausaOn) {
          const entry = slaWaitingChats[cId] || upsertSlaWaitingChat(cId, { name: audit.contactName || item.contactName, source: 'mention' });
          if (entry) {
            entry.hasPausaTag = true;
            entry.pausedUntilMs = Date.now() + 2 * 60 * 60 * 1000;
            scheduleSlaPersist();
            if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
          }
          continue;
        }
      }

      const repMin = Number(item.reportedMinutes) || Number(detail.reportedMinutes) || 30;
      const estWaitMs = repMin * 60000;
      const entry = upsertSlaWaitingChat(cId, {
        name: (audit && audit.contactName) || item.contactName || `Lead #${cId}`,
        waitingSinceMs: (audit && audit.lastIncomingMs && Number.isFinite(audit.lastIncomingMs))
          ? Math.min(audit.lastIncomingMs, Date.now() - estWaitMs)
          : (Date.now() - estWaitMs),
        lastIncomingMs: (audit && audit.lastIncomingMs) || (Date.now() - estWaitMs),
        source: 'mention',
        allowEarlier: true
      });
      if (!entry || (entry.pausedUntilMs && Date.now() < entry.pausedUntilMs) || (entry.hasPausaTag && !autoPausaOn)) continue;

      entry.lastTierAlerted = Math.max(entry.lastTierAlerted || 0, repMin >= 90 ? 4 : (repMin >= 60 ? 3 : 2));
      scheduleSlaPersist();

      const mentionTier = {
        tier: repMin >= 90 ? 4 : (repMin >= 60 ? 3 : 2),
        minMinutes: repMin,
        label: `${repMin}m (Mención Bot)`,
        targetLabel: repMin >= 90 ? '¡Reasignación a las 2h!' : '¡Aviso del Bot recibido!',
        badge: `Bot @ ${repMin}m`,
        urgent: true,
        isBotMention: true
      };
      fireSlaPreAlert(entry, mentionTier, computeSlaActiveWaitMs(entry.waitingSinceMs, Date.now()));
    }
  });

  setTimeout(() => {
    try {
      window.dispatchEvent(new CustomEvent('RADAR_SLA_CONSUMER_READY'));
    } catch (e) {}
  }, 150);
}

function isUnrepliedFilterActive() {
  if (typeof document === 'undefined') return false;
  const switchRoot = document.querySelector('[data-pendo="inbox-unreplied"]');
  if (!switchRoot) return false;
  const cb = switchRoot.querySelector('input[type="checkbox"]');
  if (cb) return Boolean(cb.checked || cb.getAttribute('aria-checked') === 'true');
  return Boolean(switchRoot.querySelector('[aria-checked="true"]') || switchRoot.getAttribute('aria-checked') === 'true');
}

function getCardSlaAssigneeState(card, watched) {
  const assigneeEl = card ? card.querySelector('[data-pw="messages-conversation-item-assignee"]') : null;
  if (!assigneeEl) {
    return watched?.owner && watched.owner !== 'mine' && watched.owner !== 'pending' ? 'other' : 'unknown';
  }

  const slaSelf = getSlaSelfIdentity();
  const selfUid = slaSelf.uid;
  const avatarUserIds = [];
  assigneeEl.querySelectorAll('img[src]').forEach((img) => {
    const src = img.getAttribute('src') || '';
    const match = src.match(/\/avatar\/(\d+)\b/);
    if (match && match[1]) avatarUserIds.push(String(match[1]));
  });
  if (selfUid && avatarUserIds.length > 0) {
    return avatarUserIds.some(uid => uid === selfUid) ? 'mine' : 'other';
  }

  const assigneeAttrs = [
    assigneeEl.getAttribute('title') || '',
    assigneeEl.getAttribute('aria-label') || '',
    assigneeEl.getAttribute('data-tooltip') || '',
    assigneeEl.innerText || '',
    ...Array.from(assigneeEl.querySelectorAll('img[alt]')).map(i => i.alt || ''),
    ...Array.from(assigneeEl.querySelectorAll('[title]')).map(i => i.title || '')
  ].join(' ').toLowerCase().trim();

  if (
    assigneeEl.querySelector('.icon-custom-user-square-bold, [class*="robot"], [class*="ai-agent"], [data-id*="ai-agent"], [class*="unassign"], [class*="user-off"], [class*="account-off"], [class*="user-remove"], [class*="user-plus"]') ||
    assigneeAttrs.includes('sales agent') ||
    assigneeAttrs.includes('sales_agent') ||
    assigneeAttrs.includes('ai agent') ||
    assigneeAttrs.includes('bot') ||
    assigneeAttrs.includes('sin asignar') ||
    assigneeAttrs.includes('unassigned')
  ) {
    return 'other';
  }

  if (assigneeAttrs && doesTextMatchSlaSelf(assigneeAttrs, slaSelf)) {
    return 'mine';
  }

  if (assigneeAttrs && typeof isTeammateName === 'function' && isTeammateName(assigneeAttrs)) {
    return 'other';
  }

  if (watched?.owner && watched.owner !== 'mine' && watched.owner !== 'pending') {
    return 'other';
  }

  const hasAnyImg = Boolean(assigneeEl.querySelector('img[src]'));
  if (!hasAnyImg && !isMineInboxSelected()) {
    return 'other';
  }

  return 'unknown';
}

function getCardPreviewSnippetText(card, cardName) {
  const previewEl = card?.querySelector ? card.querySelector('[data-pw="messages-conversation-item-preview"]') : null;
  const domPreview = String(previewEl?.innerText || previewEl?.textContent || '').trim();
  if (domPreview) return domPreview;

  const cardText = card?.innerText || '';
  const lines = cardText.split('\n').map(l => l.trim()).filter(Boolean);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (
      !/^\d{1,2}:\d{2}/.test(line) &&
      !/^\d+\s*(?:s|seg|m|min|mins|h|hr|hrs|d)\b/i.test(line) &&
      !/^(?:ayer|yesterday|hoy|today|ahora|now)$/i.test(line) &&
      !line.includes('Lead') &&
      line !== cardName &&
      !/^(?:🔵|🟣|🟠|🌸|🟢|⏳|⭐|👑)/.test(line)
    ) {
      return line;
    }
  }
  return '';
}

function hasCardOutgoingSignal(card, cardName = '') {
  if (!card) return false;
  const hasOutgoingDomIcon = Boolean(card.querySelector('[data-pw="ico-msg-outgoing"], .icon-mdi-arrow-top-right, [class*="arrow-top-right"], [class*="arrow-up-right"]'));
  if (hasOutgoingDomIcon) return true;
  const hasIncomingDomIcon = Boolean(card.querySelector('[data-pw="ico-msg-incoming"], .icon-mdi-arrow-bottom-left, [class*="arrow-bottom-left"], [class*="arrow-down-left"]'));
  if (hasIncomingDomIcon) return false;
  const cardText = card.innerText || '';
  const snippet = getCardPreviewSnippetText(card, cardName);
  return Boolean(snippet.includes('↗') || snippet.startsWith('You:') || snippet.startsWith('Tú:') || cardText.includes('↗'));
}

function hasCardClosedSignal(card) {
  if (!card) return false;
  const closedSelector = '[class*="icon-tick-circle"], [class*="tick-circle"], [class*="check-circle"], [class*="circle-check"], [data-pw*="closed"], [data-pw*="mark-done"], .dls\\:text-icon-success, .dls\\:fill-icon-success, [class*="text-icon-success"], [class*="fill-icon-success"], [class*="bg-icon-success"]';
  if (card.querySelectorAll) {
    const matches = Array.from(card.querySelectorAll(closedSelector));
    if (matches.some(el => !el.closest?.('.v-chip, .radar-chat-badge, [class*="lifecycle"]'))) {
      return true;
    }
  } else if (card.querySelector && card.querySelector(closedSelector)) {
    return true;
  }

  const assigneeEl = card.querySelector ? card.querySelector('[data-pw="messages-conversation-item-assignee"]') : null;
  const statusSlot = assigneeEl?.previousElementSibling;
  if (statusSlot) {
    const slotNodes = statusSlot.querySelectorAll ? Array.from(statusSlot.querySelectorAll('i, svg, span, div')) : [];
    for (const el of slotNodes) {
      if (el.closest?.('.v-chip, .radar-chat-badge, [class*="lifecycle"]')) continue;
      const cls = String(el.className?.baseVal ?? el.className ?? '').toLowerCase();
      const meta = [
        el.getAttribute?.('title') || '',
        el.getAttribute?.('aria-label') || '',
        el.getAttribute?.('data-tooltip') || ''
      ].join(' ').toLowerCase();
      if (/clock|timer|snooze/.test(`${cls} ${meta}`)) continue;
      if (/tick|check|done|close|cerrad|resolv|success/.test(`${cls} ${meta}`)) return true;
      if (typeof getComputedStyle === 'function' && (el.tagName === 'I' || el.tagName === 'i' || el.tagName === 'SVG' || el.tagName === 'svg' || el.tagName === 'SPAN' || el.tagName === 'span')) {
        try {
          const st = getComputedStyle(el);
          const colorMatch = `${st.color || ''} ${st.fill || ''} ${st.backgroundColor || ''}`.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
          if (colorMatch && Number(colorMatch[2]) > Number(colorMatch[1]) + 35 && Number(colorMatch[2]) >= 120) {
            return true;
          }
        } catch (e) {}
      }
    }
  }

  const cardTextLower = String(card.innerText || '').toLowerCase();
  return cardTextLower.includes('conversation closed') || cardTextLower.includes('conversación cerrada');
}

const SLA_CLOSED_WINDOW_BANNER_RE = /(?:\b(?:instagram|facebook|messenger|whatsapp)(?:'s)?\s+(?:24-?hour\s+)?messaging\s+window\s+closed\b|\bmessaging\s+window\s+(?:has\s+)?closed\b|\bmeta\s+does\s+not\s+allow\s+sending\s+messages\b|\byou\s+can\s+only\s+send\s+(?:whatsapp\s+)?templates?\b|\boutside\s+(?:the\s+)?(?:24-?hour|7-?day)\s+messaging\s+window\b|\bventana\s+de\s+mensaj(?:es|er[ií]a)\s+(?:cerrada|expirad[ao])\b|\bfuera\s+de\s+la\s+ventana\s+de\s+(?:24\s*horas|7\s*d[ií]as|mensajer[ií]a)\b)/i;

function isOpenChatMessagingWindowClosedInDom() {
  if (typeof document === 'undefined') return false;
  try {
    const candidateEls = document.querySelectorAll(
      '[class*="composer"], [data-pw*="composer"], [data-pendo*="composer"], [class*="messaging-window"], [class*="window-closed"], [role="alert"], .v-alert'
    );
    for (const el of candidateEls) {
      const txt = String(el?.innerText || el?.textContent || '').trim();
      if (txt && SLA_CLOSED_WINDOW_BANNER_RE.test(txt)) return true;
    }
    const mainEl = document.querySelector('main, [data-pendo="messages-page"], .messages-page');
    if (mainEl) {
      const tailTxt = String(mainEl.innerText || mainEl.textContent || '').slice(-1600);
      if (tailTxt && SLA_CLOSED_WINDOW_BANNER_RE.test(tailTxt)) return true;
    }
  } catch (e) {}
  return false;
}

function isOpenChatClosedInDom() {
  if (typeof document === 'undefined') return false;
  if (document.querySelector('[data-pendo*="reopen"]')) return true;
  const statusBtn = document.querySelector('[data-pendo="messages-close-conv"], [data-pw="btn-mark-done"], .contact-status--btn');
  if (statusBtn) {
    const txt = String(statusBtn.innerText || statusBtn.textContent || '').toLowerCase().trim();
    if (/\b(reopen|reabrir)\b/i.test(txt)) return true;
  }
  return false;
}

function isOutgoingBubbleFromApiOrBot(bubbleEl) {
  if (!bubbleEl) return false;
  const selfUid = getSlaSelfIdentity().uid;
  const hasSelfAvatar = Boolean(
    selfUid &&
    bubbleEl.querySelectorAll &&
    Array.from(bubbleEl.querySelectorAll('img[src]')).some(img => String(img.getAttribute('src') || '').includes(`/avatar/${selfUid}`))
  );

  const hasExplicitApiAttr = Boolean(
    bubbleEl.querySelector && bubbleEl.querySelector(
      '[class*="icon-api"], [class*="workflow"], [class*="robot"], [class*="automation"], [data-pw*="api"], [data-pw*="bot"], [title*="API" i], [title*="Workflow" i], [title*="Bot" i], [aria-label*="API" i]'
    )
  );
  let hasApiBadgeText = false;
  if (!hasExplicitApiAttr && bubbleEl.querySelectorAll) {
    const badges = Array.from(bubbleEl.querySelectorAll('span, div, button'));
    for (const b of badges) {
      if (b.children && b.children.length > 0) continue;
      const t = String(b.innerText || b.textContent || '').trim();
      if (t.length >= 2 && t.length <= 4 && /^(?:api|bot|ai)$/i.test(t)) {
        hasApiBadgeText = true;
        break;
      }
    }
  }

  const rawBubbleText = String(bubbleEl.innerText || bubbleEl.textContent || '')
    .replace(/\b(?:API|BOT|AI)\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\s*(?:AM|PM)?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const bubbleKind = !hasSelfAvatar && rawBubbleText && typeof classifyAutomatedApiMessage === 'function'
    ? classifyAutomatedApiMessage(rawBubbleText)
    : null;
  if (bubbleKind === 'wait_apology') {
    return true;
  }

  if ((hasExplicitApiAttr || hasApiBadgeText) && !hasSelfAvatar && rawBubbleText && typeof rememberLearnedSlaApiSnippet === 'function') {
    if (rememberLearnedSlaApiSnippet(rawBubbleText)) {
      return true;
    }
  }

  return false;
}

function shouldClearSlaFromAudit(audit) {
  if (!audit || !audit.ok) return false;
  const isWaitApology = Boolean(audit.lastIsWaitApology || audit.lastMsgApiKind === 'wait_apology');
  return Boolean(
    !audit.isOpen ||
    !audit.isMine ||
    audit.isUnassigned ||
    audit.isAssignedToOtherHuman ||
    audit.isAlreadyReplied ||
    audit.isMessagingWindowClosed ||
    (audit.lastTraffic === 'outgoing' && !isWaitApology)
  );
}

function inspectOpenChatThreadSla() {
  if (typeof document === 'undefined') return 'none';
  const nodes = Array.from(document.querySelectorAll('[data-pw="incoming-message"], [data-pw="outgoing-message"]'))
    .filter(el => !el.closest('[data-pw*="comment"], [class*="internal-comment"]'));
  if (nodes.length === 0) return 'none';

  const ordered = nodes.map((el, domOrder) => {
    const wrapper = el.closest('[data-index]');
    const idxAttr = wrapper ? Number(wrapper.getAttribute('data-index')) : NaN;
    const topVal = wrapper ? parseFloat(wrapper.style?.top || '') : NaN;
    return {
      el,
      idxScore: Number.isFinite(idxAttr) ? idxAttr : domOrder,
      topScore: Number.isFinite(topVal) ? topVal : domOrder,
      domOrder
    };
  }).sort((a, b) => (a.idxScore - b.idxScore) || (a.topScore - b.topScore) || (a.domOrder - b.domOrder));

  let sawApiOutgoing = false;
  for (let i = ordered.length - 1; i >= 0; i--) {
    const el = ordered[i].el;
    const pw = el?.getAttribute('data-pw');
    if (pw === 'outgoing-message') {
      if (isOutgoingBubbleFromApiOrBot(el)) {
        sawApiOutgoing = true;
        continue;
      }
      return 'human_outgoing';
    }
    if (pw === 'incoming-message') {
      return 'incoming_waiting';
    }
  }
  return sawApiOutgoing ? 'api_only' : 'none';
}

function isOpenChatLastMessageOutgoing() {
  return inspectOpenChatThreadSla() === 'human_outgoing';
}

function isMineInboxSelected() {
  const nativeMine = document.querySelector('[data-pendo="messages-mine-inbox"]') || document.querySelector('button[data-id="-2"]');
  if (nativeMine && (nativeMine.classList.contains('dls:bg-bg-navigation') || nativeMine.classList.contains('is-active'))) {
    return true;
  }
  const nativeAll = document.querySelector('[data-pendo="messages-all-inbox"]') || document.querySelector('button[data-id="-1"]');
  if (nativeAll && (nativeAll.classList.contains('dls:bg-bg-navigation') || nativeAll.classList.contains('is-active'))) {
    return false;
  }
  return typeof window !== 'undefined' && window.__radar_active_inbox_view === 'mine';
}

function scheduleSlaPersist() {
  if (_slaPersistTimer) return;
  _slaPersistTimer = setTimeout(() => {
    _slaPersistTimer = null;
    if (typeof slaWaitingChats !== 'undefined') {
      const keys = Object.keys(slaWaitingChats);
      if (keys.length > 150) {
        const sorted = keys
          .map(k => ({ k, ts: Number(slaWaitingChats[k]?.waitingSinceMs) || 0 }))
          .sort((a, b) => b.ts - a.ts);
        for (let i = 150; i < sorted.length; i++) {
          delete slaWaitingChats[sorted[i].k];
        }
      }
      safeStorageSet({ slaWaitingChats, slaOwnerUid: slaOwnerUid || '' });
    }
  }, 1200);
}

function upsertSlaWaitingChat(conversationId, opts = {}) {
  const cId = String(conversationId || '').trim();
  if (!cId || typeof slaWaitingChats === 'undefined') return null;

  const now = Date.now();
  const prev = slaWaitingChats[cId];
  const rawSince = Number(opts.waitingSinceMs);
  const rawLastIn = Number(opts.lastIncomingMs) || rawSince;
  if (Number.isFinite(rawLastIn) && rawLastIn > 0 && (now - rawLastIn) >= SLA_MAX_HISTORY_LOOKBACK_MS) {
    if (slaWaitingChats[cId]) clearSlaWaitingChat(cId, { suppressBackfillMs: 12 * 3600000 });
    return null;
  }
  const validSince = Number.isFinite(rawSince) && rawSince > 0 && (now - rawSince) < SLA_MAX_HISTORY_LOOKBACK_MS
    ? rawSince
    : (Number.isFinite(rawLastIn) && rawLastIn > 0 && (now - rawLastIn) < SLA_MAX_HISTORY_LOOKBACK_MS ? rawLastIn : now);
  const cleanName = String(opts.name || '').trim();

  if (prev) {
    if (opts.allowEarlier && Number.isFinite(Number(prev.waitingSinceMs))) {
      prev.waitingSinceMs = Math.min(Number(prev.waitingSinceMs), validSince);
    }
    prev.lastIncomingMs = Math.max(Number(prev.lastIncomingMs || 0), Number(opts.lastIncomingMs || validSince));
    if (cleanName && !cleanName.startsWith('Lead #')) {
      prev.name = cleanName;
    }
    if (opts.spaceId) prev.spaceId = String(opts.spaceId);
    if (opts.verifiedMineAt !== undefined) prev.verifiedMineAt = Number(opts.verifiedMineAt) || 0;
    prev.updatedAt = now;
  } else {
    slaWaitingChats[cId] = {
      conversationId: cId,
      spaceId: String(opts.spaceId || '384258'),
      name: cleanName || `Lead #${cId}`,
      waitingSinceMs: validSince,
      lastIncomingMs: Number(opts.lastIncomingMs || validSince),
      lastTierAlerted: Number(opts.lastTierAlerted || 0),
      pausedUntilMs: 0,
      hasPausaTag: false,
      verifiedMineAt: opts.verifiedMineAt !== undefined ? (Number(opts.verifiedMineAt) || 0) : (opts.source === 'read_verified' ? now : 0),
      source: opts.source || 'socket',
      updatedAt: now
    };
  }

  scheduleSlaPersist();
  if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
  return slaWaitingChats[cId];
}

function clearSlaWaitingChat(conversationId, opts = {}) {
  const cId = String(conversationId || '').trim();
  if (!cId) return false;
  const suppressMs = opts?.noSuppress ? 0 : (Number.isFinite(Number(opts?.suppressBackfillMs)) ? Number(opts?.suppressBackfillMs) : 60000);
  if (suppressMs > 0) {
    _slaSuppressedUntilByChat.set(cId, { untilMs: Date.now() + suppressMs, clearedAtMs: Date.now() });
  }
  _slaLastAuditAtByChat.delete(cId);
  if (typeof slaWaitingChats === 'undefined' || !slaWaitingChats[cId]) return false;
  delete slaWaitingChats[cId];
  scheduleSlaPersist();
  if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
  return true;
}

function pauseSlaAlertForChat(conversationId, hours = 2) {
  const cId = String(conversationId || '').trim();
  if (!cId || typeof slaWaitingChats === 'undefined' || !slaWaitingChats[cId]) return false;
  slaWaitingChats[cId].pausedUntilMs = Date.now() + (hours * 60 * 60 * 1000);
  slaWaitingChats[cId].updatedAt = Date.now();
  safeStorageSet({ slaWaitingChats, slaOwnerUid: slaOwnerUid || '' });
  if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
  return true;
}

const _slaReadCardVerifyAtMap = new Map();
let _slaReadVerifyInFlightCount = 0;

function verifyReadIncomingCardSlaAsync(cId, cardName, estSinceMs, spaceId, opts = {}) {
  const cleanId = String(cId || '').trim();
  if (!cleanId || typeof slaWaitingChats === 'undefined') return;
  if (!opts.forceCheck && slaWaitingChats[cleanId]) return;
  if (_slaReadVerifyInFlightCount >= 4) return;
  const now = Date.now();
  const lastCheck = _slaReadCardVerifyAtMap.get(cleanId) || 0;
  const cooldownMs = opts.forceCheck ? 45000 : 120000;
  if (now - lastCheck < cooldownMs) return;
  _slaReadCardVerifyAtMap.set(cleanId, now);
  if (_slaReadCardVerifyAtMap.size > 300) {
    const firstK = _slaReadCardVerifyAtMap.keys().next().value;
    if (firstK) _slaReadCardVerifyAtMap.delete(firstK);
  }

  _slaReadVerifyInFlightCount++;
  setTimeout(async () => {
    try {
      if (!slaPreAlertsEnabled || isFlashRunningNow()) return;
      if (!opts.forceCheck && slaWaitingChats[cleanId]) return;
      const sup = _slaSuppressedUntilByChat.get(cleanId);
      if (sup && Date.now() < sup.untilMs && estSinceMs <= sup.clearedAtMs + 60000) return;

      const audit = await verifyContactSlaViaBridge(cleanId, spaceId || '384258', { forceMessages: true });
      if (!audit || !audit.ok) return;
      if (audit.accountUid) syncSlaAccountOwnership(audit.accountUid);
      if (shouldClearSlaFromAudit(audit)) {
        if (audit.isMessagingWindowClosed) clearSlaWaitingChat(cleanId, { suppressBackfillMs: 12 * 3600000 });
        else clearSlaWaitingChat(cleanId);
        return;
      }
      const auditIsWaitApology = Boolean(audit.lastIsWaitApology || audit.lastMsgApiKind === 'wait_apology');
      if (!audit.lastDirectionConfirmed || (audit.lastTraffic !== 'incoming' && !auditIsWaitApology)) {
        return;
      }
      const autoPausaOn = typeof isAutoPausaTagEnabled === 'function' && isAutoPausaTagEnabled();
      const resolvedSince = (audit.lastIncomingMs && Number.isFinite(audit.lastIncomingMs) && audit.lastIncomingMs > 0)
        ? audit.lastIncomingMs
        : estSinceMs;
      if (!resolvedSince || !Number.isFinite(resolvedSince) || (Date.now() - resolvedSince) >= SLA_MAX_HISTORY_LOOKBACK_MS) {
        clearSlaWaitingChat(cleanId, { suppressBackfillMs: 12 * 3600000 });
        return;
      }
      const entry = upsertSlaWaitingChat(cleanId, {
        spaceId: spaceId || '384258',
        name: audit.contactName || cardName || `Lead #${cleanId}`,
        waitingSinceMs: resolvedSince,
        lastIncomingMs: resolvedSince,
        source: audit.fromMessageHistory ? 'api_verified' : 'read_verified',
        verifiedMineAt: Date.now(),
        allowEarlier: true
      });
      if (entry && audit.fromMessageHistory && audit.lastIncomingMs && Number.isFinite(audit.lastIncomingMs) && (Date.now() - audit.lastIncomingMs) < SLA_MAX_HISTORY_LOOKBACK_MS) {
        entry.waitingSinceMs = audit.lastIncomingMs;
        entry.lastIncomingMs = Math.max(Number(entry.lastIncomingMs || 0), audit.lastIncomingMs);
        scheduleSlaPersist();
      }
      if (entry && audit.hasPausaTag && !autoPausaOn) {
        entry.hasPausaTag = true;
        entry.pausedUntilMs = Date.now() + 2 * 60 * 60 * 1000;
        scheduleSlaPersist();
      }
    } catch (e) {
    } finally {
      _slaReadVerifyInFlightCount = Math.max(0, _slaReadVerifyInFlightCount - 1);
    }
  }, 150);
}

function verifyContactSlaViaBridge(conversationId, spaceId = '384258', opts = {}) {
  const cId = String(conversationId || '').trim();
  if (!cId || typeof window === 'undefined') return Promise.resolve(null);

  return new Promise((resolve) => {
    const requestId = `sla_${cId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const timer = setTimeout(() => {
      if (_slaPendingChecks.has(requestId)) {
        _slaPendingChecks.delete(requestId);
        resolve(null);
      }
    }, 5500);

    _slaPendingChecks.set(requestId, (result) => {
      clearTimeout(timer);
      resolve(result);
    });

    window.dispatchEvent(new CustomEvent('RADAR_CHECK_CONTACT_SLA', {
      detail: { requestId, conversationId: cId, spaceId, forceMessages: Boolean(opts.forceMessages) }
    }));
  });
}

function scanMineCardsForSla(chatCards, currentInfo) {
  if ((typeof slaPreAlertsEnabled !== 'undefined' && !slaPreAlertsEnabled) || !chatCards || chatCards.length === 0) return;
  const slaSelfNow = getSlaSelfIdentity();
  if (!slaSelfNow.uid && !slaSelfNow.name) return;

  const activeConvId = currentInfo?.conversationId ? String(currentInfo.conversationId) : '';
  const activeThreadState = activeConvId ? inspectOpenChatThreadSla() : 'none';
  const activeChatIsOutgoing = activeThreadState === 'human_outgoing';
  const activeChatIsIncomingWaiting = activeThreadState === 'incoming_waiting';
  const activeChatIsClosed = activeConvId ? isOpenChatClosedInDom() : false;
  const activeWindowClosed = activeConvId ? isOpenChatMessagingWindowClosedInDom() : false;
  if (activeConvId && activeWindowClosed) {
    clearSlaWaitingChat(activeConvId, { suppressBackfillMs: 24 * 3600000 });
    window.dispatchEvent(new CustomEvent('RADAR_SLA_MARK_WINDOW_CLOSED', {
      detail: { contactId: activeConvId, lastIncomingMs: Number(slaWaitingChats[activeConvId]?.lastIncomingMs || 0) }
    }));
  } else if ((activeChatIsOutgoing || activeChatIsClosed) && activeConvId) {
    clearSlaWaitingChat(activeConvId, { suppressBackfillMs: activeChatIsClosed ? 120000 : 60000 });
  } else if (activeConvId && activeChatIsIncomingWaiting && !activeChatIsClosed && !activeWindowClosed && !(watchedLeads[activeConvId]?.sale?.isSold)) {
    const openAssigneeSt = getOpenChatSlaAssigneeState();
    if (openAssigneeSt && (openAssigneeSt.isOtherHuman || openAssigneeSt.isUnassigned || openAssigneeSt.isSalesAgent || !openAssigneeSt.isMine)) {
      clearSlaWaitingChat(activeConvId);
    } else if (openAssigneeSt?.isMine && !slaWaitingChats[activeConvId]) {
      const supActive = _slaSuppressedUntilByChat.get(activeConvId);
      const nowActive = Date.now();
      if (!supActive || nowActive >= supActive.untilMs) {
        let estWaitMin = 15;
        try {
          const activeCardEl = document.querySelector(`a[href*="/inbox/${activeConvId}"]`);
          if (activeCardEl) {
            const cardTimeEl = activeCardEl.querySelector('time, [class*="time"], [data-pw*="time"], [class*="date"]');
            const cardTimeTxt = (cardTimeEl?.innerText || (typeof extractCardTime === 'function' ? extractCardTime(activeCardEl.innerText || '') : '') || '').toLowerCase().trim();
            const cardMins = typeof parseTimeMinutesAgo === 'function' ? parseTimeMinutesAgo(cardTimeTxt) : null;
            if (cardMins !== null && cardMins >= 1 && cardMins < 5760) {
              estWaitMin = cardMins;
            }
          }
          const openComments = Array.from(document.querySelectorAll('[data-pw*="comment"], [class*="comment"]'));
          for (const cm of openComments) {
            const cTxt = String(cm.innerText || cm.textContent || '');
            if (!/esperando\s+tu\s+respuesta/i.test(cTxt)) continue;
            const hrM = cTxt.match(/lleva\s+(\d+)\s*h(?:\s*(\d+)\s*m)?/i);
            const mnM = cTxt.match(/lleva\s+(\d+)\s*min/i) || cTxt.match(/,\s*(\d+)\s*min\b/i);
            if (hrM) estWaitMin = Math.max(estWaitMin, Number(hrM[1]) * 60 + (hrM[2] ? Number(hrM[2]) : 0));
            else if (mnM) estWaitMin = Math.max(estWaitMin, Number(mnM[1]));
          }
        } catch (e) {}
        const activeName = (typeof getActiveContactName === 'function' ? getActiveContactName() : '') || watchedLeads[activeConvId]?.name || `Lead #${activeConvId}`;
        const estSince = nowActive - estWaitMin * 60000;
        const activeSpaceId = currentInfo?.spaceId || watchedLeads[activeConvId]?.spaceId || '384258';
        upsertSlaWaitingChat(activeConvId, {
          spaceId: activeSpaceId,
          name: activeName,
          waitingSinceMs: estSince,
          lastIncomingMs: estSince,
          source: 'open_thread_api',
          allowEarlier: true
        });
        verifyReadIncomingCardSlaAsync(activeConvId, activeName, estSince, activeSpaceId, { forceCheck: true });
      }
    }
  }

  const mineSelected = isMineInboxSelected();
  const unrepliedFilterOn = isUnrepliedFilterActive();
  const now = Date.now();
  const newlySeenMineIds = [];

  chatCards.forEach((card) => {
    const cardConvId = extractCardConversationId(card);
    if (!cardConvId) return;

    const watched = watchedLeads[cardConvId];
    if (watched && watched.sale && watched.sale.isSold) {
      clearSlaWaitingChat(cardConvId);
      return;
    }

    if (hasCardClosedSignal(card) || (activeConvId && cardConvId === activeConvId && activeChatIsClosed)) {
      clearSlaWaitingChat(cardConvId, { suppressBackfillMs: 120000 });
      return;
    }

    const assigneeState = getCardSlaAssigneeState(card, watched);
    if (assigneeState === 'other') {
      clearSlaWaitingChat(cardConvId);
      return;
    }

    const isMineCard = Boolean(
      assigneeState === 'mine' ||
      (mineSelected && assigneeState !== 'other')
    );
    if (!isMineCard) return;

    if (!_slaReportedOwnedIds.has(cardConvId)) {
      _slaReportedOwnedIds.add(cardConvId);
      newlySeenMineIds.push(cardConvId);
    }

    const cardText = card.innerText || '';
    if (!cardText.trim()) return;

    const cardName = getCardContactName(card) || watched?.name || phraseTrackedLeads[cardConvId]?.name || `Lead #${cardConvId}`;
    const cardSnippet = getCardPreviewSnippetText(card, cardName);
    const cardApiKind = typeof classifyAutomatedApiMessage === 'function'
      ? (classifyAutomatedApiMessage(cardSnippet) || classifyAutomatedApiMessage(cardText))
      : null;
    const isOpenActiveOutgoing = Boolean(activeConvId && cardConvId === activeConvId && activeChatIsOutgoing);
    const isOpenActiveWaiting = Boolean(activeConvId && cardConvId === activeConvId && activeChatIsIncomingWaiting);
    const hasOutgoingCard = hasCardOutgoingSignal(card, cardName);

    if (isOpenActiveOutgoing) {
      clearSlaWaitingChat(cardConvId, { suppressBackfillMs: 60000 });
      return;
    }

    const timeEl = card.querySelector('time, [class*="time"], [data-pw*="time"], [class*="date"]');
    const timeText = (timeEl?.innerText || (typeof extractCardTime === 'function' ? extractCardTime(cardText) : '') || '').toLowerCase().trim();
    const minsAgo = typeof parseTimeMinutesAgo === 'function' ? parseTimeMinutesAgo(timeText) : null;

    if (cardApiKind === 'api_followup') {
      if (!isOpenActiveWaiting) {
        clearSlaWaitingChat(cardConvId, { suppressBackfillMs: 120000 });
      }
      return;
    }

    if (hasOutgoingCard && !cardApiKind) {
      const maybeWaitApologyCard = /(?:locura|perdona|disculpa|demora|espera|tardanza|calma)/i.test(cardSnippet || cardText);
      if (slaWaitingChats[cardConvId] || maybeWaitApologyCard) {
        const estOutSinceMs = now - Math.round((minsAgo !== null ? minsAgo : 120) * 60000);
        verifyReadIncomingCardSlaAsync(cardConvId, cardName, estOutSinceMs, currentInfo?.spaceId || watched?.spaceId || '384258', { forceCheck: true });
      }
      return;
    }

    if (cardApiKind) {
      if (!slaWaitingChats[cardConvId] && (cardApiKind === 'wait_apology' || isOpenActiveWaiting)) {
        const waitMins = cardApiKind === 'wait_apology'
          ? (minsAgo !== null && minsAgo < 1440 ? Math.max(120, minsAgo) : 120)
          : (minsAgo !== null && minsAgo >= 5 && minsAgo < 1440 ? minsAgo : 30);
        const estSinceMs = now - Math.round(waitMins * 60000);
        const sup = _slaSuppressedUntilByChat.get(cardConvId);
        if (!sup || now >= sup.untilMs || estSinceMs > sup.clearedAtMs + 60000) {
          upsertSlaWaitingChat(cardConvId, {
            spaceId: currentInfo?.spaceId || watched?.spaceId || '384258',
            name: cardName,
            waitingSinceMs: estSinceMs,
            lastIncomingMs: estSinceMs,
            source: cardApiKind === 'wait_apology' ? 'api_apology' : 'open_thread_api',
            allowEarlier: false
          });
        }
      }
      return;
    }

    const hasIncomingDomIcon = Boolean(card.querySelector('[data-pw="ico-msg-incoming"], .icon-mdi-arrow-bottom-left, [class*="arrow-bottom-left"], [class*="arrow-down-left"]'));
    const hasUnreadDomBadge = Boolean(card.querySelector('[data-pw="messages-conversation-item-unread"]'));
    const effectiveMinsAgo = minsAgo !== null ? minsAgo : (isOpenActiveWaiting ? 5 : null);

    if (!hasIncomingDomIcon && !cardText.includes('↙') && !hasUnreadDomBadge && !isOpenActiveWaiting) {
      return;
    }

    if (minsAgo !== null && minsAgo >= 5760) {
      if (slaWaitingChats[cardConvId]) {
        clearSlaWaitingChat(cardConvId, { suppressBackfillMs: 12 * 3600000 });
      }
      return;
    }

    if (!hasUnreadDomBadge && !unrepliedFilterOn && !isOpenActiveWaiting) {
      if ((effectiveMinsAgo === null || (effectiveMinsAgo >= 1 && effectiveMinsAgo < 5760)) && !slaWaitingChats[cardConvId]) {
        const estReadSinceMs = now - Math.round((effectiveMinsAgo !== null ? effectiveMinsAgo : 60) * 60000);
        verifyReadIncomingCardSlaAsync(cardConvId, cardName, estReadSinceMs, currentInfo?.spaceId || watched?.spaceId || '384258');
      }
      return;
    }

    if (effectiveMinsAgo !== null && effectiveMinsAgo >= 1 && effectiveMinsAgo < 5760 && !slaWaitingChats[cardConvId]) {
      const estSinceMs = now - Math.round(effectiveMinsAgo * 60000);
      const sup = _slaSuppressedUntilByChat.get(cardConvId);
      if (sup && now < sup.untilMs && estSinceMs <= sup.clearedAtMs + 60000) {
        return;
      }
      upsertSlaWaitingChat(cardConvId, {
        spaceId: currentInfo?.spaceId || watched?.spaceId || '384258',
        name: cardName,
        waitingSinceMs: estSinceMs,
        lastIncomingMs: estSinceMs,
        source: isOpenActiveWaiting ? 'open_thread_api' : 'mine_scan',
        allowEarlier: false
      });
    }
  });

  if (newlySeenMineIds.length > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('RADAR_SLA_REMEMBER_OWNED_IDS', {
      detail: { ids: newlySeenMineIds }
    }));
  }
}

function fireSlaPreAlert(entry, tierInfo, activeWaitMs) {
  if (!entry || !tierInfo) return;
  const nowSound = Date.now();
  if (nowSound - lastGlobalAlertSoundTime >= 3500) {
    lastGlobalAlertSoundTime = nowSound;
    playSalesAlertSound();
  }

  const waitLabel = typeof formatSlaDurationShort === 'function'
    ? formatSlaDurationShort(activeWaitMs)
    : `${Math.floor(activeWaitMs / 60000)}m`;

  if (typeof showSlaPreAlertToast === 'function') {
    showSlaPreAlertToast(entry, tierInfo, waitLabel);
  }

  const isAppFocused = typeof document !== 'undefined' && document.hasFocus() && !document.hidden;
  if (!isAppFocused) {
    const spaceId = entry.spaceId || parseCurrentUrl().spaceId || '384258';
    safeSendMessage({
      type: 'NOTIFY_SLA_PREALERT',
      payload: {
        contactName: entry.name || `Lead #${entry.conversationId}`,
        waitLabel,
        targetLabel: tierInfo.targetLabel,
        tier: tierInfo.tier,
        conversationId: entry.conversationId,
        spaceId,
        fullUrl: `https://app.respond.io/space/${spaceId}/inbox/${entry.conversationId}`
      }
    });
  }

  if (typeof updateSlaAlertPillUI === 'function') {
    updateSlaAlertPillUI();
  }
}

async function evaluateSlaPreAlerts() {
  if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
  if ((typeof slaPreAlertsEnabled !== 'undefined' && !slaPreAlertsEnabled) || isFlashRunningNow()) return;
  if (typeof slaWaitingChats === 'undefined') return;
  if (_slaEvalInProgress) return;

  const slaSelfNow = getSlaSelfIdentity();
  if (!slaSelfNow.uid && !slaSelfNow.name) return;

  const nowMs = Date.now();
  _slaEvalInProgress = true;
  try {
    const activeInfo = parseCurrentUrl();
    const activeConvId = activeInfo?.conversationId ? String(activeInfo.conversationId) : '';
    const activeIsClosedDom = activeConvId ? isOpenChatClosedInDom() : false;
    const activeWindowClosedDom = activeConvId ? isOpenChatMessagingWindowClosedInDom() : false;
    if (activeConvId && activeWindowClosedDom) {
      clearSlaWaitingChat(activeConvId, { suppressBackfillMs: 24 * 3600000 });
      window.dispatchEvent(new CustomEvent('RADAR_SLA_MARK_WINDOW_CLOSED', {
        detail: { contactId: activeConvId, lastIncomingMs: Number(slaWaitingChats[activeConvId]?.lastIncomingMs || 0) }
      }));
    } else if (activeConvId && (activeIsClosedDom || isOpenChatLastMessageOutgoing())) {
      clearSlaWaitingChat(activeConvId, { suppressBackfillMs: activeIsClosedDom ? 120000 : 60000 });
    }

    const rawAllEntries = Object.values(slaWaitingChats).filter(e => e && e.conversationId);
    for (const staleEntry of rawAllEntries) {
      const refMs = Number(staleEntry.lastIncomingMs || staleEntry.waitingSinceMs);
      if (!Number.isFinite(refMs) || (nowMs - refMs) >= SLA_MAX_HISTORY_LOOKBACK_MS) {
        clearSlaWaitingChat(staleEntry.conversationId, { suppressBackfillMs: 12 * 3600000 });
      }
    }
    const allEntries = Object.values(slaWaitingChats).filter(e => e && e.conversationId);
    const candidates = allEntries
      .filter((entry) => {
        if (entry.pausedUntilMs && nowMs < entry.pausedUntilMs) return false;
        const activeWaitMs = computeSlaActiveWaitMs(entry.waitingSinceMs, nowMs);
        const tierInfo = getSlaPreAlertTierInfo(activeWaitMs);
        return Boolean(tierInfo && (entry.lastTierAlerted || 0) < tierInfo.tier);
      })
      .sort((a, b) => a.waitingSinceMs - b.waitingSinceMs);

    const staleVerify = allEntries
      .filter(entry => {
        if (candidates.includes(entry)) return false;
        const isUnverified = !Number(entry.verifiedMineAt);
        const minAge = isUnverified ? 12000 : 45000;
        return (nowMs - (_slaLastAuditAtByChat.get(entry.conversationId) || 0)) >= minAge;
      })
      .sort((a, b) => (Number(a.verifiedMineAt || 0) - Number(b.verifiedMineAt || 0)) || ((_slaLastAuditAtByChat.get(a.conversationId) || 0) - (_slaLastAuditAtByChat.get(b.conversationId) || 0)))
      .slice(0, 12);

    for (const entry of [...candidates, ...staleVerify]) {
      if (isFlashRunningNow() || !slaPreAlertsEnabled) break;
      const cId = entry.conversationId;
      const cardEl = typeof document !== 'undefined' ? document.querySelector(`a[href*="/inbox/${cId}"]`) : null;
      if (
        (activeConvId && cId === activeConvId && (activeIsClosedDom || activeWindowClosedDom || isOpenChatLastMessageOutgoing())) ||
        (cardEl && (hasCardClosedSignal(cardEl) || getCardSlaAssigneeState(cardEl, watchedLeads[cId]) === 'other'))
      ) {
        clearSlaWaitingChat(cId, { suppressBackfillMs: (activeConvId && cId === activeConvId && activeWindowClosedDom) ? 24 * 3600000 : 120000 });
        continue;
      }

      const lastAudit = _slaLastAuditAtByChat.get(cId) || 0;
      const isEstimatedEntry = (
        !entry.verifiedMineAt ||
        entry.source === 'open_thread_api' ||
        entry.source === 'mine_scan' ||
        entry.source === 'api_apology' ||
        entry.source === 'read_verified' ||
        entry.source === 'inbox_preload_inferred' ||
        entry.source === 'socket_unverified'
      );
      if (nowMs - lastAudit < (isEstimatedEntry ? 6000 : 25000)) continue;
      _slaLastAuditAtByChat.set(cId, Date.now());

      const audit = await verifyContactSlaViaBridge(cId, entry.spaceId || '384258', { forceMessages: isEstimatedEntry });
      if (!audit || !audit.ok) continue;
      if (audit.accountUid) syncSlaAccountOwnership(audit.accountUid);

      if (audit.contactName && !audit.contactName.startsWith('Lead #')) {
        entry.name = audit.contactName;
      }

      if (shouldClearSlaFromAudit(audit)) {
        clearSlaWaitingChat(cId, audit.isMessagingWindowClosed ? { suppressBackfillMs: 12 * 3600000 } : undefined);
        continue;
      }

      entry.verifiedMineAt = Date.now();

      const autoPausaEnabledNow = typeof isAutoPausaTagEnabled === 'function' && isAutoPausaTagEnabled();
      if (audit.hasPausaTag && !autoPausaEnabledNow) {
        entry.hasPausaTag = true;
        entry.pausedUntilMs = Date.now() + 2 * 60 * 60 * 1000;
        scheduleSlaPersist();
        continue;
      } else if (entry.hasPausaTag && (!audit.hasPausaTag || autoPausaEnabledNow)) {
        entry.hasPausaTag = false;
        entry.pausedUntilMs = 0;
        scheduleSlaPersist();
      }

      if (audit.lastIncomingMs && Number.isFinite(audit.lastIncomingMs) && (Date.now() - audit.lastIncomingMs) < SLA_MAX_HISTORY_LOOKBACK_MS) {
        const prevSince = Number(entry.waitingSinceMs) || 0;
        const wasEstimate = (
          entry.source === 'open_thread_api' ||
          entry.source === 'mine_scan' ||
          entry.source === 'api_apology' ||
          entry.source === 'read_verified' ||
          entry.source === 'inbox_preload' ||
          entry.source === 'inbox_preload_inferred' ||
          entry.source === 'socket' ||
          entry.source === 'socket_unverified' ||
          entry.source === 'mention'
        );
        if (wasEstimate || audit.fromMessageHistory) {
          entry.waitingSinceMs = audit.lastIncomingMs;
        } else if (!prevSince || audit.lastIncomingMs < prevSince) {
          entry.waitingSinceMs = audit.lastIncomingMs;
        }
        entry.lastIncomingMs = Math.max(Number(entry.lastIncomingMs || 0), audit.lastIncomingMs);
        entry.source = audit.fromMessageHistory ? 'api_verified' : (entry.source || 'api_verified');
        if (Math.abs(entry.waitingSinceMs - prevSince) > 30000) {
          entry.updatedAt = Date.now();
          scheduleSlaPersist();
          if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
        }
      }

      const freshWaitMs = computeSlaActiveWaitMs(entry.waitingSinceMs, Date.now());
      const freshTier = getSlaPreAlertTierInfo(freshWaitMs);
      if (!freshTier || (entry.lastTierAlerted || 0) >= freshTier.tier) continue;

      entry.lastTierAlerted = freshTier.tier;
      entry.updatedAt = Date.now();
      scheduleSlaPersist();
      fireSlaPreAlert(entry, freshTier, freshWaitMs);
    }
  } finally {
    _slaEvalInProgress = false;
    if (typeof updateSlaAlertPillUI === 'function') updateSlaAlertPillUI();
  }
}

// =========================================================================
// Procesador de Acciones de Cuenta en Tiempo Real + Snapshot Offline
// =========================================================================
const _actSeenEventIds = new Set();
const _actSeenSynthKeys = new Map();
const _actContactStates = new Map();
const _actRecentClaims = new Map();
const _actRecentBotBounces = new Map();
const _actRecentCloses = new Map();

function _actPruneMaps() {
  const now = Date.now();
  for (const [k, v] of _actRecentClaims) if (now - v.at > 120000) _actRecentClaims.delete(k);
  for (const [k, v] of _actRecentBotBounces) if (now - v.at > 180000) _actRecentBotBounces.delete(k);
  for (const [k, ts] of _actRecentCloses) if (now - ts > 15000) _actRecentCloses.delete(k);
  for (const [k, ts] of _actSeenSynthKeys) if (now - ts > 8000) _actSeenSynthKeys.delete(k);
  if (_actContactStates.size > 1500) {
    const excess = _actContactStates.size - 1200;
    let i = 0;
    for (const k of _actContactStates.keys()) {
      _actContactStates.delete(k);
      if (++i >= excess) break;
    }
  }
}

function _actUpdateContactState(contactId, patch) {
  const prev = _actContactStates.get(contactId) || {};
  const next = { ...prev, ...patch, updatedAt: Date.now() };
  if (patch.assigneeId && !patch.assigneeIsBot) {
    next.lastHumanId = patch.assigneeId;
    next.lastHumanName = patch.assigneeName || prev.lastHumanName || '';
  }
  _actContactStates.set(contactId, next);
  return next;
}

function _actFormatActor(actorId, actorNombre, source, aiAgentName, workflowName) {
  if (actorNombre) return actorNombre;
  if (aiAgentName) return aiAgentName;
  if (workflowName) return `Flujo (${workflowName})`;
  if (source === 'workflow' || source === 'automation') return 'Flujo automático';
  if (source === 'bot' || source === 'ai_agent') return 'Bot / IA';
  if (source === 'api') return 'API / Sistema';
  if (source === 'auto_close') return 'Cierre automático';
  if (actorId) return `Usuario #${actorId}`;
  return 'Sistema';
}

function _actMatchesSelf(idVal, nameVal, acct) {
  const myId = String(acct?.id || '').trim();
  const idStr = String(idVal || '').trim();
  if (myId && idStr && idStr === myId) return true;
  if (typeof normActivityPersonName === 'function') {
    const myNorm = normActivityPersonName(acct?.name || '');
    const nNorm = normActivityPersonName(nameVal || '');
    if (myNorm && nNorm && nNorm === myNorm) return true;
  }
  return false;
}

function _actMatchesCollaborators(list, myId, myName, acct) {
  if (!Array.isArray(list)) return false;
  for (const c of list) {
    if (typeof c === 'string') {
      if (myId && c === myId) return true;
    } else if (c && _actMatchesSelf(c.id, c.name, acct)) {
      return true;
    }
  }
  return false;
}

function processIncomingAccountActivity(detail) {
  const ev = detail?.event;
  if (!ev || !ev.contactId) return;

  const rawAcct = detail?.account || {};
  if (rawAcct.id || rawAcct.name) {
    if (typeof setActiveActivityAccount === 'function') {
      setActiveActivityAccount(rawAcct.id, rawAcct.name, Boolean(rawAcct.verified !== false));
    }
  }
  const acct = typeof resolveCurrentActivityAccount === 'function'
    ? resolveCurrentActivityAccount()
    : { id: String(rawAcct.id || ''), name: String(rawAcct.name || ''), key: '' };
  if (!acct?.id && !acct?.name) return;

  _actPruneMaps();

  const cid = String(ev.contactId).trim();
  const sid = String(ev.spaceId || '384258');
  const et = String(ev.eventType || '').toLowerCase();
  const ts = Number(ev.ts) || Date.now();
  const contactName = String(ev.contactName || '').trim()
    || (typeof watchedLeads === 'object' && watchedLeads[cid]?.name)
    || `Lead #${cid}`;

  if (ev.actId) {
    if (_actSeenEventIds.has(ev.actId)) return;
    _actSeenEventIds.add(ev.actId);
    if (_actSeenEventIds.size > 800) {
      _actSeenEventIds.delete(_actSeenEventIds.values().next().value);
    }
  } else {
    const bucket = Math.floor(ts / 2000);
    const synthKey = `${cid}|${et}|${ev.tagId || ''}|${ev.contactFieldId || ''}|${bucket}`;
    if (_actSeenSynthKeys.has(synthKey)) return;
    _actSeenSynthKeys.set(synthKey, Date.now());
  }

  let cached = _actContactStates.get(cid) || {};
  if (ev.contactAssigneeId) {
    cached = _actUpdateContactState(cid, {
      assigneeId: ev.contactAssigneeId,
      assigneeName: ev.contactAssigneeNombre || '',
      assigneeIsBot: Boolean(ev.contactAssigneeIsBot)
    });
  }

  const actorId = ev.actorId ? String(ev.actorId) : null;
  const actorNombre = String(ev.actorNombre || '').trim();
  const actorIsMe = _actMatchesSelf(actorId, actorNombre, acct);
  const actorDisplay = _actFormatActor(actorId, actorNombre, ev.source, ev.aiAgentName, ev.workflowName);

  const emitLog = (fields) => {
    if (typeof appendAccountActivityLog !== 'function') return;
    appendAccountActivityLog(acct.id, acct.name, {
      id: `${ts}_${cid}_${Math.random().toString(36).slice(2, 7)}`,
      actId: ev.actId || '',
      contactId: cid,
      spaceId: sid,
      contactName,
      actorName: actorDisplay,
      ts,
      ...fields
    });
  };

  if (/^on_user_assigned(_|$)/.test(et)) {
    let prevId = ev.previoId || cached.assigneeId || null;
    let prevName = ev.previoNombre || cached.assigneeName || '';
    let prevIsBot = Boolean(ev.previoIsBot || cached.assigneeIsBot);

    const newId = ev.nuevoId || null;
    const newName = String(ev.nuevoNombre || '').trim();
    const newIsBot = Boolean(ev.nuevoIsBot);
    const isAutomated = Boolean(ev.auto || (ev.source && ev.source !== 'user'));

    if (newIsBot && isAutomated) {
      if (prevId && !prevIsBot) {
        _actRecentBotBounces.set(cid, { humanId: prevId, humanName: prevName, at: Date.now() });
      }
      _actContactStates.set(cid, { ...cached, assigneeId: newId, assigneeName: newName, assigneeIsBot: true, updatedAt: Date.now() });
      return;
    }

    if (!prevId || prevIsBot) {
      const bounce = _actRecentBotBounces.get(cid);
      if (bounce && Date.now() - bounce.at < 180000) {
        _actRecentBotBounces.delete(cid);
        if (newId === bounce.humanId) {
          _actUpdateContactState(cid, { assigneeId: newId, assigneeName: newName, assigneeIsBot: false });
          return;
        }
        prevId = bounce.humanId;
        prevName = bounce.humanName;
        prevIsBot = false;
      } else {
        _actRecentClaims.set(cid, { byId: newId, byName: newName, at: Date.now() });
        _actUpdateContactState(cid, { assigneeId: newId, assigneeName: newName, assigneeIsBot: newIsBot });
        return;
      }
    }

    if (prevId === newId) return;
    _actUpdateContactState(cid, { assigneeId: newId, assigneeName: newName, assigneeIsBot: newIsBot });

    const prevIsMe = _actMatchesSelf(prevId, prevName, acct);
    const newIsMe = _actMatchesSelf(newId, newName, acct);
    if (!prevIsMe && !newIsMe && !actorIsMe) return;

    const prevDisplay = prevName || (prevId ? `Usuario #${prevId}` : 'Sin asignar');
    const newDisplay = newName || (newId ? `Usuario #${newId}` : 'Sin asignar');

    if (prevIsMe && !newIsMe) {
      emitLog({
        type: 'reassign',
        category: 'taken',
        emoji: '🚨',
        badge: 'TE LO QUITARON',
        title: actorIsMe ? `Reasignaste a ${newDisplay}` : `Te quitaron este lead`,
        detail: `${prevDisplay} → ${newDisplay} · Por: ${actorDisplay}`
      });
    } else if (!prevIsMe && newIsMe) {
      emitLog({
        type: 'reassign',
        category: 'received',
        emoji: '📥',
        badge: 'RECIBIDO',
        title: `Recibiste lead de ${prevDisplay}`,
        detail: `${prevDisplay} → ${newDisplay} · Por: ${actorDisplay}`
      });
    } else {
      emitLog({
        type: 'reassign',
        category: 'mine',
        emoji: '🔁',
        badge: 'TRANSFERIDO',
        title: `Transferiste a ${newDisplay}`,
        detail: `${prevDisplay} → ${newDisplay}`
      });
    }
    return;
  }

  if (/^on_user_unassigned(_|$)/.test(et)) {
    const prevId = ev.previoId || cached.assigneeId || cached.lastHumanId || null;
    const prevName = ev.previoNombre || cached.assigneeName || cached.lastHumanName || '';
    const closedAt = _actRecentCloses.get(cid);

    _actContactStates.set(cid, { ...cached, assigneeId: null, assigneeName: '', assigneeIsBot: false, updatedAt: Date.now() });

    if ((closedAt && Date.now() - closedAt < 5000) || ev.source === 'closeConversation' || (ev.source === 'bot' && !actorId)) {
      return;
    }

    const prevIsMe = _actMatchesSelf(prevId, prevName, acct);
    if (!prevIsMe && !actorIsMe) return;

    const prevDisplay = prevName || (prevId ? `Usuario #${prevId}` : 'Sin asignar');
    emitLog({
      type: 'unassign',
      category: prevIsMe && !actorIsMe ? 'taken' : 'mine',
      emoji: '🔓',
      badge: 'DESASIGNADO',
      title: prevIsMe && !actorIsMe ? `Te desasignaron este lead` : `Lead desasignado`,
      detail: `${prevDisplay} → Sin asignar · Por: ${actorDisplay}`
    });
    return;
  }

  if (
    /^on_workflow_(started|ended|ejected)$/.test(et) ||
    /^on_channel_/.test(et) ||
    /^on_contact_created$/.test(et) ||
    /^on_survey_/.test(et) ||
    /^on_meta_conversion_api$/.test(et) ||
    /^on_send_tiktok_/.test(et) ||
    /^on_contact_imported_/.test(et)
  ) {
    return;
  }

  if (ev.activityType === 'comment') {
    const txt = ev.commentText || '';
    if (/esperando\s+tu\s+respuesta/i.test(txt) || (!actorId && (ev.source === 'api' || ev.source === 'bot' || ev.source === 'workflow'))) {
      return;
    }
  }

  if (et === 'on_conversation_opened' || /^on_contact_marked_pending(_|$)/.test(et)) {
    if (ev.source === 'contact' || (!actorId && ev.source !== 'workflow' && ev.source !== 'bot' && ev.source !== 'automation')) {
      return;
    }
  }

  const ownerId = ev.contactAssigneeId || cached.assigneeId || cached.lastHumanId || null;
  const ownerName = ev.contactAssigneeNombre || cached.assigneeName || cached.lastHumanName || '';
  const ownerIsMe = _actMatchesSelf(ownerId, ownerName, acct);
  const collabIsMe = _actMatchesCollaborators(ev.collaborators, acct.id, acct.name, acct)
    || _actMatchesCollaborators(ev.contactCollaborators, acct.id, acct.name, acct);

  if (!actorIsMe && !ownerIsMe && !collabIsMe) return;

  const isFreshClaim = (() => {
    const cl = _actRecentClaims.get(cid);
    return Boolean(cl && Date.now() - cl.at < 45000);
  })();
  const flashRunningNow = Boolean(ev.isFlashActiveNow || (typeof flashApartadorState !== 'undefined' && flashApartadorState.active));
  const catBase = actorIsMe ? 'mine' : 'team';

  if (et === 'on_conversation_closed' || /^on_contact_marked_done(_|$)/.test(et)) {
    _actRecentCloses.set(cid, Date.now());
    const isAutoClose = ev.source === 'auto_close';
    const motivoPart = ev.category ? `Motivo: ${ev.category} · ` : '';
    emitLog({
      type: 'close',
      category: catBase,
      emoji: isAutoClose ? '🤖' : '🔒',
      badge: isAutoClose ? 'AUTO-CIERRE' : 'CERRADO',
      title: isAutoClose ? 'Chat auto-cerrado' : 'Chat cerrado',
      detail: `${motivoPart}Por: ${actorDisplay}`
    });
    return;
  }

  if (et === 'on_conversation_opened' || /^on_contact_marked_pending(_|$)/.test(et)) {
    if (isFreshClaim) return;
    emitLog({
      type: 'reopen',
      category: catBase,
      emoji: '🔓',
      badge: 'REABIERTO',
      title: 'Chat reabierto',
      detail: `Por: ${actorDisplay}`
    });
    return;
  }

  if (et === 'on_contact_snoozed' || et === 'on_contact_unsnoozed') {
    const isSnooze = et === 'on_contact_snoozed';
    emitLog({
      type: 'snooze',
      category: catBase,
      emoji: isSnooze ? '⏰' : '🔔',
      badge: isSnooze ? 'POSPUESTO' : 'FIN SNOOZE',
      title: isSnooze ? 'Chat pospuesto' : 'Posponer finalizado',
      detail: `Por: ${actorDisplay}`
    });
    return;
  }

  if (et === 'on_contact_tag_added' || et === 'on_contact_tag_deleted') {
    const added = et === 'on_contact_tag_added';
    const tagLabel = ev.tagName || (ev.tagId ? `Etiqueta #${ev.tagId}` : 'Etiqueta');
    if (flashRunningNow && tagLabel.toLowerCase() === 'pausa') return;
    if (isFreshClaim && (tagLabel.toLowerCase() === 'pausa' || ev.source !== 'user')) return;
    emitLog({
      type: 'tag',
      category: catBase,
      emoji: '🏷️',
      badge: added ? '+ TAG' : '− TAG',
      title: added ? `Etiqueta añadida: ${tagLabel}` : `Etiqueta quitada: ${tagLabel}`,
      detail: `Por: ${actorDisplay}`
    });
    return;
  }

  if (/^on_contact_lifecycle_(created|updated|deleted)$/.test(et)) {
    if (et === 'on_contact_lifecycle_created' && (ev.source !== 'user' || isFreshClaim)) return;
    if (flashRunningNow && ev.source !== 'user') return;
    const newLc = et === 'on_contact_lifecycle_deleted' ? 'Sin etapa' : (ev.lifecycleName || (ev.lifecycleId ? `Etapa #${ev.lifecycleId}` : 'Etapa'));
    const prevLc = ev.prevLifecycleName || '';
    const lcLine = prevLc ? `${prevLc} → ${newLc}` : newLc;
    emitLog({
      type: 'lifecycle',
      category: catBase,
      emoji: '🔄',
      badge: 'ETAPA',
      title: `Etapa: ${lcLine}`,
      detail: `Por: ${actorDisplay}`
    });
    return;
  }

  if (et === 'on_collaborator_added' || et === 'on_collaborator_deleted') {
    const added = et === 'on_collaborator_added';
    const names = (ev.collaborators || []).map(c => c?.name || (c?.id ? `#${c.id}` : '')).filter(Boolean).join(', ') || 'Colaborador';
    emitLog({
      type: 'collab',
      category: catBase,
      emoji: '👥',
      badge: added ? '+ COLAB' : '− COLAB',
      title: added ? `Colaborador añadido: ${names}` : `Colaborador quitado: ${names}`,
      detail: `Por: ${actorDisplay}`
    });
    return;
  }

  if (/^on_bot_status_(on|off)(_|$)/.test(et)) {
    const isOff = et.startsWith('on_bot_status_off');
    if (flashRunningNow && isOff) return;
    if (isFreshClaim && isOff) return;
    emitLog({
      type: 'bot',
      category: catBase,
      emoji: '🤖',
      badge: isOff ? 'BOT OFF' : 'BOT ON',
      title: isOff ? 'Bot apagado en chat' : 'Bot encendido en chat',
      detail: `Por: ${actorDisplay}`
    });
    return;
  }

  if (ev.activityType === 'comment') {
    const preview = ev.commentText ? ev.commentText.slice(0, 90) : '(sin texto)';
    emitLog({
      type: 'comment',
      category: catBase,
      emoji: '📝',
      badge: 'NOTA',
      title: `Nota: "${preview}"`,
      detail: `Escrita por: ${actorDisplay}`
    });
    return;
  }

  if (et === 'on_contact_blocked' || et === 'on_contact_unblocked') {
    const blocked = et === 'on_contact_blocked';
    emitLog({
      type: 'block',
      category: catBase,
      emoji: blocked ? '🚫' : '✅',
      badge: blocked ? 'BLOQUEADO' : 'DESBLOQUEADO',
      title: blocked ? 'Contacto bloqueado' : 'Contacto desbloqueado',
      detail: `Por: ${actorDisplay}`
    });
    return;
  }

  if (et === 'on_contact_field_updated') {
    if (flashRunningNow) return;
    if (!actorId && ev.source !== 'user') return;
    const fld = ev.fieldName || 'Campo';
    emitLog({
      type: 'field',
      category: catBase,
      emoji: '✏️',
      badge: 'CAMPO',
      title: `${fld}: ${ev.fieldValue || '—'}`,
      detail: `Editado por: ${actorDisplay}`
    });
    return;
  }

  if (et === 'on_contact_merged' || et === 'on_contact_unmerged') {
    emitLog({
      type: 'merge',
      category: catBase,
      emoji: '🔗',
      badge: et === 'on_contact_merged' ? 'FUSIÓN' : 'DESFUSIÓN',
      title: et === 'on_contact_merged' ? 'Contacto fusionado' : 'Contacto desfusionado',
      detail: `Por: ${actorDisplay}`
    });
    return;
  }

  if (ev.tipo === 'llamada') {
    emitLog({
      type: 'call',
      category: catBase,
      emoji: '📞',
      badge: 'LLAMADA',
      title: `Llamada (${ev.callEventType || 'actividad'})`,
      detail: `Agente: ${actorDisplay}`
    });
  }
}

if (typeof window !== 'undefined' && !window.__radarAccountActivityListenersAttached) {
  window.__radarAccountActivityListenersAttached = true;

  window.addEventListener('RADAR_API_SESSION_UPDATED', (e) => {
    const d = e?.detail || {};
    const vUid = String(d.verifiedUserId || '').trim();
    const vName = String(d.verifiedUserName || '').trim();
    if (vUid && typeof syncSlaAccountOwnership === 'function') {
      syncSlaAccountOwnership(vUid);
    }
    if (vUid || vName) {
      const prevKey = typeof resolveCurrentActivityAccount === 'function' ? resolveCurrentActivityAccount().key : '';
      const updated = typeof setActiveActivityAccount === 'function'
        ? setActiveActivityAccount(vUid || d.userId, vName || d.userName, true)
        : null;
      if (updated?.key && updated.key !== prevKey && typeof triggerVpsActivitySync === 'function') {
        triggerVpsActivitySync(true);
      }
    }
  });

  let _snapPersistTimer = null;
  let _lastOfflineReconcileAt = 0;

  window.addEventListener('RADAR_ASSIGNED_SNAPSHOT_SYNC', (e) => {
    try {
      const detail = e?.detail || {};
      const list = Array.isArray(detail.contacts) ? detail.contacts : [];
      const rawAcct = detail.account || {};
      if (rawAcct.id || rawAcct.name) {
        if (typeof setActiveActivityAccount === 'function') {
          setActiveActivityAccount(rawAcct.id, rawAcct.name, Boolean(rawAcct.verified));
        }
      }
      const acct = typeof resolveCurrentActivityAccount === 'function' ? resolveCurrentActivityAccount() : null;
      if (!acct?.key) return;

      const now = Date.now();
      const prevSnap = radarAssignedSnapshotByAccount?.[acct.key] || { contacts: {}, updatedAt: 0 };
      const prevMap = (prevSnap.contacts && typeof prevSnap.contacts === 'object') ? prevSnap.contacts : {};
      const prevUpdatedAt = Number(prevSnap.updatedAt) || 0;
      const incomingIds = new Set(list.map(c => String(c?.contactId || '').trim()).filter(Boolean));

      const vpsState = typeof radarVpsSyncState === 'object' && radarVpsSyncState ? radarVpsSyncState : {};
      const beatAge = vpsState.lastBeatAt ? Math.max(0, now - Number(vpsState.lastBeatAt)) : Infinity;
      const vpsCoveredContinuously = Boolean(
        vpsState.status === 'online' &&
        beatAge < 150000 &&
        vpsState.startedAt &&
        prevUpdatedAt > 0 &&
        Number(vpsState.startedAt) <= (prevUpdatedAt + 120000)
      );

      if (detail.isMineBatch && list.length > 0 && prevUpdatedAt > 0 && !vpsCoveredContinuously && (now - _lastOfflineReconcileAt > 120000)) {
        const missingIds = [];
        for (const [cid, info] of Object.entries(prevMap)) {
          if (!cid || incomingIds.has(cid)) continue;
          const ageMs = now - (Number(info?.seenAt) || 0);
          if (ageMs <= 48 * 60 * 60 * 1000 && !_actRecentCloses.has(cid)) {
            missingIds.push(cid);
          }
        }
        if (missingIds.length > 0) {
          _lastOfflineReconcileAt = now;
          window.dispatchEvent(new CustomEvent('RADAR_AUDIT_MISSING_CONTACTS', {
            detail: { contactIds: missingIds.slice(0, 12), spaceId: detail.spaceId || '384258' }
          }));
        }
      }

      const nextMap = {};
      if (!detail.isMineBatch) {
        for (const [cid, info] of Object.entries(prevMap)) {
          if (cid && info && (now - (Number(info.seenAt) || 0)) <= 48 * 60 * 60 * 1000) {
            nextMap[cid] = info;
          }
        }
      }
      for (const c of list) {
        const cid = String(c?.contactId || '').trim();
        if (!cid) continue;
        nextMap[cid] = {
          name: String(c?.name || prevMap[cid]?.name || `Lead #${cid}`),
          seenAt: now
        };
      }
      const trimmedEntries = Object.entries(nextMap)
        .sort((a, b) => (Number(b[1]?.seenAt) || 0) - (Number(a[1]?.seenAt) || 0))
        .slice(0, 350);

      radarAssignedSnapshotByAccount[acct.key] = {
        contacts: Object.fromEntries(trimmedEntries),
        updatedAt: now
      };
      if (!_snapPersistTimer && typeof safeStorageSet === 'function') {
        _snapPersistTimer = setTimeout(() => {
          _snapPersistTimer = null;
          safeStorageSet({ radarAssignedSnapshotByAccount });
        }, 1200);
      }
    } catch (err) {}
  });

  window.addEventListener('RADAR_ACCOUNT_ACTIVITY_EVENT', (e) => {
    try {
      processIncomingAccountActivity(e?.detail);
    } catch (err) {
      console.warn('⚠️ [RespondRadar ActivityLog] Error procesando evento:', err);
    }
  });
}
