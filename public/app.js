const chatArea = document.getElementById('chatArea');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const modeSelect = document.getElementById('mode');
const memoryToggleCheck = document.getElementById('memoryToggleCheck');
const recentMemBtn = document.getElementById('recentMemBtn');
const directRoastModeCheck = document.getElementById('directRoastMode');
const directRoastLevelSelect = document.getElementById('directRoastLevel');
const roastSettings = document.getElementById('roastSettings');
const roastActiveChip = document.getElementById('roastActiveChip');
const turnOffRoastSettings = document.getElementById('turnOffRoastSettings');
const turnOffRoastChip = document.getElementById('turnOffRoastChip');
const menuToggle = document.getElementById('menuToggle');
const menuPanel = document.getElementById('menuPanel');
const menuBackdrop = document.getElementById('menuBackdrop');
const menuClose = document.getElementById('menuClose');

let history = [];
let lastReply = null;

function getAdminToken() {
  return localStorage.getItem('iraqi_admin_token') || '';
}

function showMemoryEvents() {
  const val = localStorage.getItem('showMemoryEvents');
  if (val === null) return true;
  return val !== 'false';
}

function initMemoryToggle() {
  memoryToggleCheck.checked = showMemoryEvents();
  memoryToggleCheck.addEventListener('change', () => {
    localStorage.setItem('showMemoryEvents', memoryToggleCheck.checked);
  });
}

function getRoastSettings() {
  return {
    directRoastMode: localStorage.getItem('directRoastMode') === 'true',
    directRoastLevel: Number(localStorage.getItem('directRoastLevel') || '2'),
  };
}

function setRoastSettings({ directRoastMode, directRoastLevel }) {
  localStorage.setItem('directRoastMode', directRoastMode ? 'true' : 'false');
  localStorage.setItem('directRoastLevel', String(directRoastLevel || 2));
  syncRoastUi();
}

function syncRoastUi() {
  const settings = getRoastSettings();
  directRoastModeCheck.checked = settings.directRoastMode;
  directRoastLevelSelect.value = String(settings.directRoastLevel || 2);
  directRoastLevelSelect.disabled = !settings.directRoastMode;
  roastSettings.classList.toggle('active', settings.directRoastMode);
  roastActiveChip.classList.toggle('hidden', !settings.directRoastMode);
}

function initRoastSettings() {
  syncRoastUi();
  directRoastModeCheck.addEventListener('change', () => {
    setRoastSettings({
      directRoastMode: directRoastModeCheck.checked,
      directRoastLevel: Number(directRoastLevelSelect.value || '2'),
    });
  });
  directRoastLevelSelect.addEventListener('change', () => {
    setRoastSettings({
      directRoastMode: directRoastModeCheck.checked,
      directRoastLevel: Number(directRoastLevelSelect.value || '2'),
    });
  });
  const turnOff = () => setRoastSettings({ directRoastMode: false, directRoastLevel: Number(directRoastLevelSelect.value || '2') });
  turnOffRoastSettings.addEventListener('click', turnOff);
  turnOffRoastChip.addEventListener('click', turnOff);
}

function isAdmin() {
  return !!getAdminToken();
}

function setMenuOpen(open) {
  menuPanel.classList.toggle('hidden', !open);
  menuToggle.classList.toggle('active', open);
  menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function initMenu() {
  menuToggle.addEventListener('click', () => {
    setMenuOpen(menuPanel.classList.contains('hidden'));
  });
  menuClose.addEventListener('click', () => setMenuOpen(false));
  menuBackdrop.addEventListener('click', () => setMenuOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setMenuOpen(false);
  });
}

if (isAdmin()) {
  recentMemBtn.classList.remove('hidden');
}

recentMemBtn.addEventListener('click', openRecentMemories);

/* ---- Message Rendering ---- */

function addMessage(text, role) {
  const div = document.createElement('div');
  div.className = `message ${role}`;

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;

  div.appendChild(bubble);
  chatArea.appendChild(div);
  chatArea.scrollTop = chatArea.scrollHeight;

  return div;
}

function addBotMessage(text) {
  const div = document.createElement('div');
  div.className = 'message bot';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;

  div.appendChild(bubble);

  const token = getAdminToken();
  if (token) {
    const btnGroup = document.createElement('div');
    btnGroup.className = 'bot-btn-group';

    const badBtn = document.createElement('button');
    badBtn.className = 'bad-reply-btn';
    badBtn.textContent = 'Bad reply';
    badBtn.setAttribute('aria-label', 'Mark this reply as bad');
    badBtn.addEventListener('click', () => {
      const userMsg = history.length >= 2 ? history[history.length - 2].content : '';
      const msg = prompt('What should the bot have said instead?\nLeave blank to skip.', '');
      if (msg === null) return;
      if (msg.trim()) {
        saveCorrection(userMsg, text, msg.trim());
      } else {
        saveCorrection(userMsg, text, '');
      }
    });
    btnGroup.appendChild(badBtn);

    const wordBtn = document.createElement('button');
    wordBtn.className = 'bad-reply-btn word-btn';
    wordBtn.textContent = 'Correct word/phrase';
    wordBtn.setAttribute('aria-label', 'Correct a word or phrase');
    wordBtn.addEventListener('click', () => {
      openWordForm(text);
    });
    btnGroup.appendChild(wordBtn);

    div.appendChild(btnGroup);
  }

  chatArea.appendChild(div);
  chatArea.scrollTop = chatArea.scrollHeight;
  lastReply = text;

  return div;
}

/* ---- Memory Chip ---- */

function renderMemoryChip(memory) {
  const show = showMemoryEvents();

  const div = document.createElement('div');
  div.className = `message bot`;
  div.style.maxWidth = '100%';

  const chip = document.createElement('div');
  chip.className = `memory-chip ${memory.status}`;

  const iconMap = {
    saved: '🧠',
    updated: '🧠',
    skipped: '—',
    failed: '⚠️',
    'needs_confirmation': '🧠',
  };
  const icon = document.createElement('span');
  icon.className = 'chip-icon';
  icon.textContent = iconMap[memory.status] || '🧠';
  chip.appendChild(icon);

  if (memory.status === 'needs_confirmation') {
    const label = document.createElement('span');
    label.className = 'chip-label';
    label.textContent = 'Save this memory?';
    chip.appendChild(label);

    chip.addEventListener('click', () => {
      const confirms = (memory.items || []).filter((i) => i.action === 'needs_confirmation');
      if (confirms.length) showMemoryConfirm(confirms);
    });

    if (show) {
      div.appendChild(chip);
      chatArea.appendChild(div);
      chatArea.scrollTop = chatArea.scrollHeight;
    }
    return;
  }

  if (memory.status === 'skipped' && !show) {
    return;
  }

  if (memory.status === 'failed') {
    const label = document.createElement('span');
    label.className = 'chip-label';
    label.textContent = 'Memory save failed. Chat still worked.';
    chip.appendChild(label);
    div.appendChild(chip);
    chatArea.appendChild(div);
    chatArea.scrollTop = chatArea.scrollHeight;
    return;
  }

  const label = document.createElement('span');
  label.className = 'chip-label';
  label.textContent = memory.message || 'Memory event';
  chip.appendChild(label);

  const savedItems = (memory.items || []).filter((i) => i.action === 'saved' || i.action === 'updated' || i.action === 'deleted');
  if (savedItems.length === 1) {
    const detail = document.createElement('span');
    detail.className = 'chip-detail';
    detail.textContent = `${savedItems[0].title} — ${savedItems[0].summary}`;
    chip.appendChild(detail);
  } else if (savedItems.length > 1) {
    const detail = document.createElement('span');
    detail.className = 'chip-detail';
    detail.textContent = `${savedItems.length} items`;
    chip.appendChild(detail);
  }

  div.appendChild(chip);
  chatArea.appendChild(div);
  chatArea.scrollTop = chatArea.scrollHeight;
}

/* ---- Toast ---- */

function showToast(msg) {
  const t = document.createElement('div');
  t.className = 'toast-notification';
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2500);
}

/* ---- Word Correction Form ---- */

function openWordForm(botReply) {
  const existing = document.getElementById('wordModal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'wordModal';

  const modal = document.createElement('div');
  modal.className = 'word-modal';

  modal.innerHTML = `
    <h3>Correct Word/Phrase</h3>
    <label>Bad Expression <small>(found in bot reply)</small></label>
    <input type="text" id="wf-bad" class="wf-input" value="${botReply.replace(/"/g, '&quot;').slice(0, 120)}" />
    <label>Better Iraqi Expression</label>
    <input type="text" id="wf-better" class="wf-input" placeholder="e.g. شلونك؟" />
    <label>Context <small>(when to use this)</small></label>
    <input type="text" id="wf-context" class="wf-input" placeholder="e.g. greeting, farewell, reaction" />
    <label>Notes <small>(optional)</small></label>
    <textarea id="wf-notes" class="wf-textarea" placeholder="Why is the original wrong?"></textarea>
    <div class="word-modal-actions">
      <button class="wf-cancel" id="wfCancel">Cancel</button>
      <button class="wf-save" id="wfSave">Save to R2</button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  document.getElementById('wfCancel').addEventListener('click', () => overlay.remove());
  document.getElementById('wfSave').addEventListener('click', async () => {
    const badExpression = document.getElementById('wf-bad').value.trim();
    const betterExpression = document.getElementById('wf-better').value.trim();
    const context = document.getElementById('wf-context').value.trim();
    const notes = document.getElementById('wf-notes').value.trim();

    if (!badExpression || !betterExpression) {
      showToast('Bad expression and better expression required');
      return;
    }

    await saveWordCorrection(badExpression, betterExpression, context, notes);
    overlay.remove();
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  document.getElementById('wf-better').focus();
}

async function saveWordCorrection(badExpression, betterExpression, context, notes) {
  const token = getAdminToken();
  if (!token) return;
  try {
    const res = await fetch('/admin/learning/word', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ badExpression, betterExpression, context, notes }),
    });
    if (res.ok) {
      showToast('Word correction saved to R2');
    } else {
      const data = await res.json();
      showToast('Error: ' + (data.error || 'save failed'));
    }
  } catch (_) {
    showToast('Network error saving word correction');
  }
}

async function saveCorrection(userMessage, badReply, betterReply) {
  const token = getAdminToken();
  if (!token) return;
  try {
    const res = await fetch('/admin/learning/md', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userMessage: userMessage || '(unknown)',
        badReply,
        betterReply: betterReply || '(skipped)',
        whyBad: 'User flagged via Bad Reply button',
        tags: ['user_flagged'],
      }),
    });
    if (res.ok) {
      showToast('Correction saved to R2 memory');
    }
  } catch (_) {}
}

/* ---- Typing Indicator ---- */

function showTyping() {
  const div = document.createElement('div');
  div.className = 'message bot';

  const bubble = document.createElement('div');
  bubble.className = 'bubble typing-indicator';

  for (let i = 0; i < 3; i++) {
    const dot = document.createElement('span');
    dot.className = 'dot';
    bubble.appendChild(dot);
  }

  div.appendChild(bubble);
  chatArea.appendChild(div);
  chatArea.scrollTop = chatArea.scrollHeight;

  return div;
}

/* ---- Send Message ---- */

async function sendMessage() {
  const message = messageInput.value.trim();
  if (!message) return;

  addMessage(message, 'user');
  messageInput.value = '';

  const typingEl = showTyping();
  sendBtn.disabled = true;

  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        history,
        mode: modeSelect.value,
        strength: 3,
        directRoastMode: getRoastSettings().directRoastMode,
        directRoastLevel: getRoastSettings().directRoastLevel,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Server error');
    }

    typingEl.remove();
    addBotMessage(data.reply);

    history.push({ role: 'user', content: message });
    history.push({ role: 'assistant', content: data.reply });

    /* Handle memory metadata */
    if (data.memory) {
      renderMemoryChip(data.memory);
    }
  } catch (err) {
    typingEl.remove();
    addMessage(`Error: ${err.message}. Try again later.`, 'bot');
  } finally {
    sendBtn.disabled = false;
    messageInput.focus();
  }
}

/* ---- Memory Confirm Modal ---- */

function showMemoryConfirm(candidates) {
  const existing = document.getElementById('memConfirmModal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'memConfirmModal';

  const modal = document.createElement('div');
  modal.className = 'word-modal';
  modal.style.maxWidth = '500px';

  let items = '';
  candidates.forEach((c, i) => {
    items += `
      <div style="padding: 8px 0; border-bottom: 1px solid var(--border-dim);">
        <label style="display:flex; gap:8px; align-items:flex-start; cursor:pointer;">
          <input type="checkbox" id="mem-cb-${i}" checked data-id="${c.id}" data-type="${c.type}" data-title="${(c.title || '').replace(/"/g, '&quot;')}" data-summary="${(c.summary || '').replace(/"/g, '&quot;')}" />
          <div>
            <strong style="color:var(--accent); font-size:13px;">${c.type}:</strong>
            <span style="font-size:13px;">${c.title}</span>
            <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">${c.summary}</div>
          </div>
        </label>
      </div>`;
  });

  modal.innerHTML = `
    <h3>Save to memory?</h3>
    <p style="font-size:13px; color:var(--text-secondary); margin-bottom:12px;">Select what you want the bot to remember:</p>
    ${items}
    <div style="display:flex; gap:8px; margin-top:16px; justify-content:flex-end;">
      <button class="wf-cancel" id="memConfirmSkip">Skip All</button>
      <button class="wf-save" id="memConfirmSave">Save Selected</button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  document.getElementById('memConfirmSkip').addEventListener('click', () => {
    candidates.forEach((c) => {
      fetch('/memory/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, confirmed: false }),
      }).catch(() => {});
    });
    overlay.remove();
  });

  document.getElementById('memConfirmSave').addEventListener('click', async () => {
    for (let i = 0; i < candidates.length; i++) {
      const cb = document.getElementById(`mem-cb-${i}`);
      if (cb && cb.checked) {
        await fetch('/memory/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: candidates[i].id,
            title: candidates[i].title,
            summary: candidates[i].summary,
            type: candidates[i].type,
            confirmed: true,
          }),
        }).catch(() => {});
      }
    }
    overlay.remove();
    showToast('Memories saved');
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });
}

/* ---- Recent Memories ---- */

async function openRecentMemories() {
  const existing = document.getElementById('recentModal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'recentModal';

  const modal = document.createElement('div');
  modal.className = 'recent-modal';

  modal.innerHTML = `<h3>Recent Memories</h3><div style="color:var(--text-muted);text-align:center;padding:24px;">Loading...</div>`;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  try {
    const res = await fetch('/memory/recent?limit=10');
    const data = await res.json();
    const items = data.items || [];

    if (!items.length) {
      modal.innerHTML = `<h3>Recent Memories</h3><div class="recent-empty">No memories saved yet.</div>`;
      return;
    }

    modal.innerHTML = `
      <h3>Recent Memories</h3>
      ${items.map((m) => `
        <div class="recent-item">
          <div><span class="recent-type">${m.type}</span> <span class="recent-title">${m.title}</span></div>
          <div class="recent-summary">${m.summary}</div>
          <div class="recent-time">${m.updated ? new Date(m.updated).toLocaleString() : ''}</div>
        </div>
      `).join('')}
    `;
  } catch (_) {
    modal.innerHTML = `<h3>Recent Memories</h3><div class="recent-empty">Failed to load memories.</div>`;
  }
}

/* ---- Init ---- */

initMemoryToggle();
initRoastSettings();
initMenu();

sendBtn.addEventListener('click', sendMessage);

messageInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendMessage();
});

messageInput.focus();
