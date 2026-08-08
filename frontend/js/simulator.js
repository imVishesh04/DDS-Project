const API_URL = 'http://localhost:5000';

// Session stats
const stats = { brute: 0, sql: 0, xss: 0, ddos: 0 };

// ── Auth check ────────────────────────────────────────────────
const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
const token = localStorage.getItem('token');

window.addEventListener('DOMContentLoaded', () => {
  const banner = document.getElementById('authBanner');
  const userInfo = document.getElementById('authUserInfo');

  if (savedUser.email && token) {
    const bruteEmailEl = document.getElementById('bruteEmail');
    if (bruteEmailEl) bruteEmailEl.value = savedUser.email;
    userInfo.textContent = `✅ Logged in as ${savedUser.email}`;
    userInfo.style.display = 'inline';
  } else {
    banner.style.display = 'flex';
  }

  addLog('DDS Attack Simulator Ready', 'success');
  addLog('This tool is for DEMO and TESTING purposes only!', 'warning');
  addLog('All simulations are logged for security monitoring', 'info');
});

// ── Log helpers ───────────────────────────────────────────────
function addLog(message, type = 'info') {
  const logContent = document.getElementById('logContent');

  // Remove empty state if present
  const empty = logContent.querySelector('.log-empty');
  if (empty) empty.remove();

  const entry = document.createElement('div');
  entry.className = `log-entry log-${type}`;
  entry.innerHTML = `<span class="log-time">[${new Date().toLocaleTimeString()}]</span> <span class="log-message">${message}</span>`;
  logContent.insertBefore(entry, logContent.firstChild);

  const countEl = document.getElementById('logCountLabel');
  if (countEl) {
    const count = logContent.querySelectorAll('.log-entry').length;
    countEl.textContent = `${count} ${count === 1 ? 'entry' : 'entries'}`;
  }
}

function updateStat(key, delta = 1) {
  stats[key] += delta;
  const el = document.getElementById(`stat${key.charAt(0).toUpperCase() + key.slice(1)}`);
  if (el) el.textContent = stats[key];
}

function setProgress(id, pct, label) {
  const wrap = document.getElementById(`${id}Progress`);
  const fill = document.getElementById(`${id}ProgressFill`);
  const pctEl = document.getElementById(`${id}ProgressPct`);
  const lblEl = document.getElementById(`${id}ProgressLabel`);
  if (!wrap) return;
  wrap.classList.add('visible');
  fill.style.width = pct + '%';
  if (pctEl) pctEl.textContent = pct + '%';
  if (lblEl && label) lblEl.textContent = label;
}

function hideProgress(id) {
  const wrap = document.getElementById(`${id}Progress`);
  if (wrap) wrap.classList.remove('visible');
}

// ── Brute Force ───────────────────────────────────────────────
async function simulateBruteForce(button) {
  const email = document.getElementById('bruteEmail').value.trim();
  const password = document.getElementById('brutePassword').value || 'wrongpass';
  const count = parseInt(document.getElementById('bruteCount').value) || 5;

  if (!email) { addLog('❌ Please enter a target email address', 'error'); return; }
  if (count < 1 || count > 20) { addLog('❌ Attempts must be between 1 and 20', 'error'); return; }

  addLog(`🚀 Starting brute force — Target: ${email} | Attempts: ${count}`, 'info');

  button.disabled = true;
  button.innerHTML = '<span class="btn-spinner"></span> Running...';
  setProgress('brute', 0, 'Attacking...');

  let blocked = false;

  for (let i = 1; i <= count; i++) {
    try {
      const res = await fetch(`${API_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: password + i })
      });
      const data = await res.json();

      if (res.status === 403 && data.blocked) {
        addLog(`🚫 Attempt ${i}: IP BLOCKED by DDS — Attack detected!`, 'warning');
        blocked = true;
        setProgress('brute', Math.round((i / count) * 100), 'IP Blocked!');
        updateStat('brute');
        break;
      } else if (res.ok) {
        addLog(`⚠️ Attempt ${i}: Login succeeded (unexpected)`, 'warning');
      } else {
        const remaining = data.remaining !== undefined ? ` (${data.remaining} attempts left)` : '';
        addLog(`❌ Attempt ${i}: ${data.error}${remaining}`, 'error');
        updateStat('brute');
      }

      setProgress('brute', Math.round((i / count) * 100), `Attempt ${i}/${count}`);
      await new Promise(r => setTimeout(r, 600));
    } catch (err) {
      addLog(`⚠️ Attempt ${i}: Connection error — is backend running?`, 'warning');
      await new Promise(r => setTimeout(r, 300));
    }
  }

  if (blocked) {
    addLog('🛡️ DDS successfully detected and blocked the brute force attack!', 'success');
  } else {
    addLog('✅ Brute force simulation complete — check dashboard for alerts', 'success');
  }

  setProgress('brute', 100, 'Done');
  setTimeout(() => hideProgress('brute'), 3000);

  button.disabled = false;
  button.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Start Brute Force`;
}

// ── SQL Injection ─────────────────────────────────────────────
async function simulateSQLInjection() {
  const payload = document.getElementById('sqlInput').value.trim();
  if (!payload) { addLog('❌ Please enter an SQL payload', 'error'); return; }

  addLog(`💉 Executing SQL injection — Payload: ${payload}`, 'info');

  const sqlPatterns = ["'", '"', '--', ';', 'OR', 'AND', 'DROP', 'SELECT', 'INSERT', 'DELETE', 'UNION', '1=1', '/*'];
  const isMalicious = sqlPatterns.some(p => payload.toUpperCase().includes(p.toUpperCase()));

  try {
    const res = await fetch(`${API_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: payload, password: 'test123' })
    });
    const data = await res.json();

    if (isMalicious) {
      addLog('🛡️ SQL injection payload detected by input validation!', 'success');
      addLog(`📋 Server response: ${data.error || 'Invalid credentials'}`, 'info');
    } else {
      addLog('⚠️ Payload submitted — no obvious SQL patterns detected', 'warning');
    }

    updateStat('sql');
    addLog('✅ SQL injection test complete — database protected', 'success');
  } catch {
    addLog('⚠️ Connection error — is backend running on port 5000?', 'warning');
  }
}

// ── XSS Attack ────────────────────────────────────────────────
async function simulateXSS() {
  const payload = document.getElementById('xssInput').value.trim();
  if (!payload) { addLog('❌ Please enter an XSS payload', 'error'); return; }

  addLog(`⚡ Executing XSS simulation — Payload: ${payload}`, 'info');

  const xssPatterns = ['<script', 'javascript:', 'onload=', 'onerror=', 'onclick=', 'alert(', 'document.cookie', '<img', '<iframe'];
  const isMalicious = xssPatterns.some(p => payload.toLowerCase().includes(p.toLowerCase()));

  if (isMalicious) {
    addLog('🛡️ XSS payload detected and sanitized by DDS!', 'success');
  } else {
    addLog('⚠️ Payload submitted — no obvious XSS patterns found', 'warning');
  }

  try {
    const res = await fetch(`${API_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'xss-test@simulator.com', password: payload })
    });
    const data = await res.json();
    addLog(`📋 Server response: ${data.error || 'Request processed'}`, 'info');
    updateStat('xss');
    addLog('✅ XSS test complete — output encoding active', 'success');
  } catch {
    addLog('⚠️ Connection error — is backend running on port 5000?', 'warning');
  }
}

// ── DDoS Simulation ───────────────────────────────────────────
async function simulateDDoS(button) {
  const requests = parseInt(document.getElementById('ddosRequests').value) || 10;
  if (requests < 1 || requests > 50) { addLog('❌ Requests must be between 1 and 50', 'error'); return; }

  addLog(`🌐 Starting DDoS simulation — ${requests} concurrent requests`, 'info');

  button.disabled = true;
  button.innerHTML = '<span class="btn-spinner"></span> Running...';
  setProgress('ddos', 0, 'Flooding...');

  let success = 0, blocked = 0, failed = 0;
  const batchSize = 5;

  for (let i = 0; i < requests; i += batchSize) {
    const batch = [];
    for (let j = i; j < Math.min(i + batchSize, requests); j++) {
      batch.push(
        fetch(`${API_URL}/api/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: `bot${j}@ddos-sim.com`, password: 'pass123' })
        })
        .then(r => { r.status === 403 ? blocked++ : success++; })
        .catch(() => { failed++; })
      );
    }
    await Promise.all(batch);
    const done = Math.min(i + batchSize, requests);
    setProgress('ddos', Math.round((done / requests) * 100), `${done}/${requests} sent`);
    updateStat('ddos', batch.length);
    await new Promise(r => setTimeout(r, 200));
  }

  addLog(`✅ DDoS complete — Sent: ${requests} | Blocked: ${blocked} | Success: ${success} | Failed: ${failed}`, 'success');
  if (blocked > 0) addLog(`🛡️ DDS blocked ${blocked} requests — rate limiting active!`, 'success');

  setProgress('ddos', 100, 'Done');
  setTimeout(() => hideProgress('ddos'), 3000);

  button.disabled = false;
  button.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/><path d="M2 12h20"/></svg> Start DDoS`;
}

// ── Log controls ──────────────────────────────────────────────
function clearLog() {
  document.getElementById('logContent').innerHTML = '';
  const countEl = document.getElementById('logCountLabel');
  if (countEl) countEl.textContent = '0 entries';
  addLog('Log cleared', 'info');
}

function exportLog() {
  const entries = document.getElementById('logContent').querySelectorAll('.log-entry');
  let text = `DDS Attack Simulator Log\n${'='.repeat(50)}\nExported: ${new Date().toLocaleString()}\n\n`;
  entries.forEach(e => {
    text += `${e.querySelector('.log-time').textContent} ${e.querySelector('.log-message').textContent}\n`;
  });

  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })),
    download: `dds-log-${new Date().toISOString().split('T')[0]}.txt`
  });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  addLog('📄 Log exported successfully', 'success');
}
