/* ================================================
   MONEYBRAIN — main.js
   AnythingLLM API integration + UI logic
   ================================================ */

const BASE = 'http://localhost:3001';
let apiKey   = localStorage.getItem('mb_key') || '';
let workspace = localStorage.getItem('mb_ws') || 'my-workspace';
let connected = false;
let busy = false;

document.addEventListener('DOMContentLoaded', () => {
  const keyEl = document.getElementById('apiKeyInput');
  const wsEl  = document.getElementById('workspaceInput');
  if (keyEl) keyEl.value = apiKey;
  if (wsEl)  wsEl.value  = workspace;

  document.getElementById('connectBtn')?.addEventListener('click', handleConnect);
  document.getElementById('sendBtn')?.addEventListener('click', sendMessage);
  document.getElementById('clearBtn')?.addEventListener('click', clearChat);

  const ta = document.getElementById('chatInput');
  if (ta) {
    ta.addEventListener('input', () => {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
    });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
  }

  document.querySelectorAll('.qp').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = document.getElementById('chatInput');
      if (t) { t.value = btn.dataset.prompt; t.focus(); }
    });
  });

  // Docs sidebar active link on scroll
  initDocsSidebar();

  if (document.getElementById('connStatus') && apiKey) checkConnection();
  else if (document.getElementById('connStatus')) setStatus('idle', 'Not connected');

  initScrollAnim();
});

async function handleConnect() {
  const key = document.getElementById('apiKeyInput')?.value.trim();
  const ws  = document.getElementById('workspaceInput')?.value.trim();
  if (!key) { setStatus('err', 'Enter an API key first'); return; }
  apiKey = key; workspace = ws || 'my-workspace';
  localStorage.setItem('mb_key', apiKey);
  localStorage.setItem('mb_ws', workspace);
  setStatus('checking', 'Connecting...');
  await checkConnection();
}

async function checkConnection() {
  try {
    const r = await fetch(`${BASE}/api/v1/auth`, {
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    connected = r.ok;
    setStatus(r.ok ? 'ok' : 'err', r.ok ? 'Connected' : 'Auth failed — check API key');
  } catch {
    connected = false;
    setStatus('err', 'Cannot reach AnythingLLM');
  }
}

function setStatus(s, t) {
  const dot = document.getElementById('connDot');
  const lbl = document.getElementById('connText');
  if (!dot || !lbl) return;
  dot.className = 'conn-dot' + (s === 'ok' ? ' ok' : s === 'err' ? ' err' : '');
  lbl.textContent = t;
}

async function sendMessage() {
  if (busy) return;
  const ta  = document.getElementById('chatInput');
  const msg = ta?.value.trim();
  if (!msg) return;
  if (!connected) {
    appendAI('⚠️ Not connected. Enter your API key and workspace slug in the sidebar, then click Connect.', true);
    return;
  }
  ta.value = ''; ta.style.height = 'auto';
  appendUser(msg);
  const lid = appendLoading();
  busy = true;
  document.getElementById('sendBtn').disabled = true;

  try {
    const r = await fetch(`${BASE}/api/v1/workspace/${workspace}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg, mode: 'chat' })
    });
    removeLoading(lid);
    if (!r.ok) { const e = await r.json().catch(()=>({})); throw new Error(e.message || `HTTP ${r.status}`); }
    const d = await r.json();
    appendAI(d.textResponse || d.response || 'No response.', false, d.sources || []);
  } catch(e) {
    removeLoading(lid);
    appendAI(`Error: ${e.message}. Check AnythingLLM is running and workspace "${workspace}" exists.`, true);
  } finally {
    busy = false;
    document.getElementById('sendBtn').disabled = false;
    ta?.focus();
  }
}

function appendUser(text) {
  const box = document.getElementById('chatMessages');
  const row = el('div', 'msg user-msg-wrap');
  row.innerHTML = `
    <div class="msg-avi user-avi-el">U</div>
    <div class="msg-content"><div class="bubble user-bubble-el">${esc(text)}</div></div>
  `;
  box.appendChild(row); scrollBot();
}

function appendAI(text, isErr=false, sources=[]) {
  const box = document.getElementById('chatMessages');
  const row = el('div', 'msg ai-msg');
  let srcs = '';
  if (sources.length) {
    srcs = `<div class="msg-sources">Sources: ${sources.map(s=>`<span class="src-tag">📄 ${esc(s.title||s.name||'Document')}</span>`).join('')}</div>`;
  }
  row.innerHTML = `
    <div class="msg-avi ai-avi">M</div>
    <div class="msg-content">
      <div class="msg-name">MoneyBrain</div>
      <div class="bubble ${isErr?'err-bubble':'ai-bubble'}">${fmt(text)}${srcs}</div>
    </div>
  `;
  box.appendChild(row); scrollBot();
}

function appendLoading() {
  const box = document.getElementById('chatMessages');
  const id  = 'ld-' + Date.now();
  const row = el('div', 'msg ai-msg'); row.id = id;
  row.innerHTML = `<div class="msg-avi ai-avi">M</div><div class="msg-content"><div class="msg-name">MoneyBrain</div><div class="bubble ai-bubble"><div class="loading-dots"><span></span><span></span><span></span></div></div></div>`;
  box.appendChild(row); scrollBot(); return id;
}
function removeLoading(id) { document.getElementById(id)?.remove(); }

function clearChat() {
  document.getElementById('chatMessages').innerHTML = `
    <div class="msg ai-msg">
      <div class="msg-avi ai-avi">M</div>
      <div class="msg-content"><div class="msg-name">MoneyBrain</div><div class="bubble ai-bubble"><p>Chat cleared. Ask me anything about your uploaded financial documents!</p></div></div>
    </div>`;
}

function scrollBot() { const b = document.getElementById('chatMessages'); if(b) b.scrollTop = b.scrollHeight; }
function el(tag, cls) { const e = document.createElement(tag); e.className = cls; return e; }
function esc(s) { const d = document.createElement('div'); d.appendChild(document.createTextNode(s)); return d.innerHTML; }
function fmt(raw) {
  let h = esc(raw);
  h = h.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
  h = h.replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>');
  h = h.replace(/(<li>[\s\S]*?<\/li>)/g, '<ol>$1</ol>');
  h = h.replace(/^[-•]\s+(.+)$/gm, '<li>$1</li>');
  h = h.replace(/\n\n+/g,'</p><p>').replace(/\n/g,'<br/>');
  return `<p>${h}</p>`;
}

function initDocsSidebar() {
  const links = document.querySelectorAll('.docs-link[href^="#"]');
  if (!links.length) return;
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        links.forEach(l => l.classList.toggle('active', l.getAttribute('href') === '#' + e.target.id));
      }
    });
  }, { rootMargin: '-20% 0px -70% 0px' });
  links.forEach(l => { const t = document.querySelector(l.getAttribute('href')); if(t) obs.observe(t); });
}

function initScrollAnim() {
  const els = document.querySelectorAll('.del-card,.assist-card,.ethics-card,.feat-card,.tl-item,.challenge-card,.metric-card,.strat-card,.p-card,.tb-card,.rec-card');
  if (!els.length) return;
  const obs = new IntersectionObserver(entries => {
    entries.forEach((e, i) => {
      if (e.isIntersecting) {
        e.target.style.opacity = '0';
        e.target.style.transform = 'translateY(14px)';
        e.target.style.transition = `opacity .4s ease ${i*.04}s,transform .4s ease ${i*.04}s`;
        requestAnimationFrame(() => { e.target.style.opacity='1'; e.target.style.transform='translateY(0)'; });
        obs.unobserve(e.target);
      }
    });
  }, { threshold: .08 });
  els.forEach(e => obs.observe(e));
}
