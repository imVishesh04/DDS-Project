// Enhanced Dashboard with Real-time Features
let socket;
let attackMap;
let alertsManager;
let currentUserId;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;

// Initialize Dashboard
async function initializeDashboard() {
  if (!checkAuth()) {
    window.location.href = 'login.html';
    return;
  }
  
  try {
    initializeUserInfo();
    initializeSocket();
    initializeMap();
    initializeAlerts();
    await loadDashboardData();
    setupEventListeners();
    setupGlobalLogoutListener();
    resetLiveCounter();
    
    console.log('✅ Dashboard initialized successfully');
  } catch (error) {
    console.error('❌ Dashboard initialization error:', error);
    showError('Failed to initialize dashboard. Please refresh the page.');
  }
}

// Initialize User Info
function initializeUserInfo() {
  const user = getUserInfo();
  if (!user) return;
  
  currentUserId = user.id;
  
  const avatar = document.getElementById('userAvatar');
  if (avatar) avatar.textContent = user.name.charAt(0).toUpperCase();
  
  const userName = document.getElementById('userName');
  if (userName) userName.textContent = user.name;
  
  const userEmail = document.getElementById('userEmail');
  if (userEmail) userEmail.textContent = user.email;
}

// Initialize Socket.IO with reconnection logic
function initializeSocket() {
  const API_URL = 'http://localhost:5000';
  
  socket = io(API_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    reconnectionAttempts: MAX_RECONNECT_ATTEMPTS
  });
  
  socket.on('connect', () => {
    console.log('🔌 Connected to security server');
    showConnectionStatus(true);
    reconnectAttempts = 0;
    
    const token = getAuthToken();
    if (token) {
      socket.emit('register_user', { token });
    }
  });
  
  socket.on('disconnect', () => {
    console.log('🔌 Disconnected from security server');
    showConnectionStatus(false);
  });
  
  socket.on('reconnect_attempt', (attempt) => {
    reconnectAttempts = attempt;
    console.log(`🔄 Reconnection attempt ${attempt}/${MAX_RECONNECT_ATTEMPTS}`);
  });
  
  socket.on('reconnect_failed', () => {
    console.error('❌ Failed to reconnect to server');
    showError('Lost connection to security server. Please refresh the page.');
  });
  
  // Real-time event handlers
  socket.on('newLoginAlert', (data) => {
    console.log('🔔 NEW LOGIN ALERT:', data);
    handleNewLoginAlert(data);
  });
  
  socket.on('riskScoreUpdate', (data) => {
    console.log('📊 Risk Score Update received:', data);
    const user = getUserInfo();
    const userEmail = user?.email?.toLowerCase();
    const dataEmail = data?.email?.toLowerCase();
    if (userEmail && dataEmail && userEmail === dataEmail) {
      updateRiskScore(data.riskScore);
      updateAccountStatus(data.isLocked);
      const loginEl = document.getElementById('loginAttempts');
      if (loginEl) loginEl.textContent = data.loginAttempts;
      addTimelineEvent('📊 Risk score updated to ' + data.riskScore, data.isLocked ? 'critical' : 'info');
    }
  });

  socket.on('securityAlert', (data) => {
    console.log('🚨 Security Alert:', data);
    handleSecurityAlert(data);
    addTimelineEvent('🚨 ' + data.message, data.riskLevel || 'medium');
  });

  socket.on('newAttack', (attack) => {
    console.log('⚠️ New Attack:', attack);
    handleNewAttack(attack);
  });
  
  socket.on('accountLocked', (data) => {
    console.log('🔒 Account Locked:', data);
    handleAccountLocked(data);
    addTimelineEvent('🔒 Account locked — high risk detected', 'critical');
  });
  
  socket.on('force_logout', (data) => {
    console.log('🚨 FORCE LOGOUT RECEIVED:', data);
    handleForceLogout(data);
  });
  
  socket.on('panicActivated', (data) => {
    console.log('🚨 PANIC MODE ACTIVATED:', data);
  });
  
  socket.on('error', (error) => {
    console.error('⚠️ Socket error:', error);
  });
}

// Handle New Login Alert (Cross-Device Notification)
function handleNewLoginAlert(alert) {
  console.log('🔔 NEW LOGIN FROM ANOTHER DEVICE:', alert);
  
  const user = getUserInfo();
  if (user && alert.userId === user.id) {
    showCrossDeviceNotification(alert);
    
    if (alertsManager) {
      alertsManager.addAlert({
        message: alert.message,
        email: alert.email,
        ip: alert.ipAddress,
        location: alert.location,
        riskLevel: alert.riskLevel,
        timestamp: alert.timestamp
      });
    }
    
    showBrowserNotification({
      message: `🚨 ${alert.message}`,
      location: alert.location,
      riskLevel: alert.riskLevel
    });
    
    playAlertSound();
    
    // Update risk score if provided
    if (alert.riskScore !== undefined) {
      updateRiskScore(alert.riskScore);
    }
  }
}

// Show Cross-Device Notification
function showCrossDeviceNotification(alert) {
  const notification = document.createElement('div');
  notification.style.cssText = `
    position: fixed;
    top: 100px;
    right: 30px;
    background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
    color: white;
    padding: 1.5rem 2rem;
    border-radius: 16px;
    box-shadow: 0 8px 32px rgba(239, 68, 68, 0.6), 0 0 60px rgba(239, 68, 68, 0.4);
    z-index: 10000;
    min-width: 400px;
    max-width: 500px;
    animation: slideInRight 0.5s cubic-bezier(0.4, 0, 0.2, 1), shake 0.5s ease 0.5s;
    border: 2px solid rgba(255, 255, 255, 0.3);
  `;
  
  const reasons = alert.reasons && alert.reasons.length > 0 
    ? `<div style="margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px solid rgba(255, 255, 255, 0.2);">
         <div style="font-weight: 700; margin-bottom: 0.5rem;">⚠️ Risk Factors:</div>
         ${alert.reasons.map(r => `<div style="font-size: 0.85rem; margin-bottom: 0.25rem;">• ${r}</div>`).join('')}
       </div>`
    : '';
  
  notification.innerHTML = `
    <div style="display: flex; align-items: start; gap: 1rem;">
      <div style="font-size: 2.5rem; animation: pulse 1s infinite;">🚨</div>
      <div style="flex: 1;">
        <div style="font-weight: 900; font-size: 1.2rem; margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 1px;">
          ⚠️ NEW LOGIN DETECTED!
        </div>
        <div style="font-size: 0.95rem; margin-bottom: 0.75rem; opacity: 0.95;">
          ${alert.message}
        </div>
        <div style="display: flex; flex-direction: column; gap: 0.4rem; font-size: 0.9rem; opacity: 0.9;">
          <div>📍 <strong>Location:</strong> ${alert.location}</div>
          <div>🌐 <strong>IP:</strong> ${alert.ipAddress}</div>
          <div>💻 <strong>Device:</strong> ${alert.deviceInfo.substring(0, 50)}...</div>
          <div>⚠️ <strong>Risk:</strong> ${alert.riskLevel.toUpperCase()}</div>
          ${alert.riskScore !== undefined ? `<div>📊 <strong>Risk Score:</strong> ${alert.riskScore}/100</div>` : ''}
        </div>
        ${reasons}
        <div style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid rgba(255, 255, 255, 0.3);">
          <button onclick="activatePanicMode()" style="
            background: white;
            color: #dc2626;
            border: none;
            padding: 0.75rem 1.5rem;
            border-radius: 8px;
            font-weight: 800;
            cursor: pointer;
            width: 100%;
            font-size: 1rem;
            transition: all 0.3s ease;
          " onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
            🚨 ACTIVATE PANIC MODE
          </button>
        </div>
      </div>
      <button onclick="this.parentElement.parentElement.remove()" style="
        background: rgba(255, 255, 255, 0.2);
        border: none;
        color: white;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        cursor: pointer;
        font-size: 1.2rem;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s ease;
      " onmouseover="this.style.background='rgba(255, 255, 255, 0.3)'" onmouseout="this.style.background='rgba(255, 255, 255, 0.2)'">
        ×
      </button>
    </div>
  `;
  
  document.body.appendChild(notification);
  
  setTimeout(() => {
    if (notification.parentElement) {
      notification.style.animation = 'slideOutRight 0.5s ease';
      setTimeout(() => notification.remove(), 500);
    }
  }, 15000);
}

// Handle Account Locked
function handleAccountLocked(data) {
  const user = getUserInfo();
  if (user && data.userId === user.id) {
    updateAccountStatus(true);
    
    if (data.riskScore !== undefined) {
      updateRiskScore(data.riskScore);
    }
    
    showError('Your account has been locked due to suspicious activity. Please contact support.');
  }
}

// Play Alert Sound
function playAlertSound() {
  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = 800;
    oscillator.type = 'sine';
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.5);
  } catch (error) {
    console.log('Audio not supported');
  }
}

// Handle Force Logout (Global Panic System - EMAIL BASED)
function handleForceLogout(data) {
  console.log('🚨 FORCE LOGOUT RECEIVED:', data);
  
  const user = getUserInfo();
  
  if (user && (data.email === user.email || data.userId === user.id)) {
    console.log(`✅ Match: ${data.email} === ${user.email} - Logging out...`);
    
    showSecurityLockdownMessage(data);
    
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.clear();
    
    if (socket) socket.disconnect();
    
    const reason = data.reason === 'auto_lock' ? 'auto_lock' : 'security_lockdown';
    setTimeout(() => {
      window.location.href = `login.html?reason=${reason}`;
    }, 2500);
  }
}

// Show Security Lockdown Message
function showSecurityLockdownMessage(data) {
  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    background: rgba(0, 0, 0, 0.95); z-index: 99999;
    display: flex; align-items: center; justify-content: center;
    animation: fadeIn 0.3s ease;
  `;
  
  overlay.innerHTML = `
    <div style="background: white; padding: 3rem; border-radius: 20px; max-width: 500px; text-align: center; animation: scaleIn 0.5s ease;">
      <div style="font-size: 4rem; margin-bottom: 1rem;">🚨</div>
      <h2 style="color: #ef4444; font-size: 2rem; margin-bottom: 1rem;">SECURITY LOCKDOWN ACTIVATED</h2>
      <p style="color: #6b7280; font-size: 1.1rem; margin-bottom: 1.5rem;">
        ${data.message || 'Your session has been terminated for security reasons.'}
      </p>
      <div style="background: #fef2f2; padding: 1rem; border-radius: 10px; border-left: 4px solid #ef4444; margin-bottom: 1.5rem;">
        <p style="color: #991b1b; font-weight: 600; margin: 0;">All active sessions have been terminated.</p>
      </div>
      <p style="color: #9ca3af; font-size: 0.9rem;">Redirecting to login page...</p>
    </div>
  `;
  
  document.body.appendChild(overlay);
}

// Setup Global Logout Listener
function setupGlobalLogoutListener() {
  window.addEventListener('storage', (e) => {
    if (e.key === 'token' && !e.newValue) {
      window.location.href = 'login.html?reason=logged_out';
    }
  });
}

// Initialize Map
function initializeMap() {
  try {
    attackMap = new AttackMapManager('map');
    attackMap.initialize();
    window.attackMap = attackMap;
  } catch (error) {
    console.error('Error initializing map:', error);
  }
}

// Safe map add — waits if map not ready
function safeAddMarker(attack) {
  if (attackMap && attackMap.map) {
    attackMap.addAttackMarker(attack);
  } else {
    setTimeout(() => safeAddMarker(attack), 500);
  }
}

// Initialize Alerts
function initializeAlerts() {
  alertsManager = new AlertsManager('alertsContainer', 'alertsContainerFull');
}

// Load Dashboard Data
async function loadDashboardData() {
  showLoading(true);
  
  try {
    const API_URL = 'http://localhost:5000';
    const response = await authenticatedRequest(`${API_URL}/security/dashboard`);
    const data = await response.json();
    
    if (data.success) {
      updateDashboardStats(data);
      displayAttackLogs(data.attackLogs);
      displayRecentActivity(data.recentActivity);
      if (data.attackLogs && attackMap) {
        data.attackLogs.forEach(attack => safeAddMarker(attack));
      }
    } else if (data.locked) {
      // Account locked but still show what we can
      updateAccountStatus(true);
      showError('Account is locked. Risk score exceeded threshold.');
    } else {
      showError('Failed to load dashboard data');
    }
  } catch (error) {
    console.error('Error loading dashboard:', error);
    showError('Connection error. Please check if backend is running.');
  } finally {
    showLoading(false);
  }
}

// Refresh dashboard — fetches fresh data without page reload
async function refreshDashboard() {
  const btn = document.querySelector('[onclick="refreshDashboard()"]');
  if (btn) { btn.style.opacity = '0.5'; btn.style.pointerEvents = 'none'; }

  // Reset all stat displays
  ['totalAttacks','loginAttempts','criticalAttacks','trustedDevices'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '0';
  });
  const rsEl = document.getElementById('riskScore');
  if (rsEl) rsEl.textContent = '0';
  const riskFill = document.getElementById('riskFill');
  if (riskFill) { riskFill.style.transition = 'none'; riskFill.style.width = '0%'; }

  await loadDashboardData();

  if (btn) { btn.style.opacity = ''; btn.style.pointerEvents = ''; }
}

// Update Dashboard Stats
function updateDashboardStats(data) {
  const { user, stats } = data;
  
  updateRiskScore(user.riskScore || 0);
  updateAccountStatus(user.isLocked || false);
  
  const totalAttacksEl = document.getElementById('totalAttacks');
  if (totalAttacksEl) animateValue(totalAttacksEl, 0, stats.totalAttacks || 0, 1000);
  
  const loginAttemptsEl = document.getElementById('loginAttempts');
  if (loginAttemptsEl) animateValue(loginAttemptsEl, 0, user.loginAttempts || 0, 1000);
  
  const criticalAttacksEl = document.getElementById('criticalAttacks');
  if (criticalAttacksEl) animateValue(criticalAttacksEl, 0, stats.criticalAttacks || 0, 1000);
  
  const trustedDevicesEl = document.getElementById('trustedDevices');
  const deviceCount = Array.isArray(user.knownDevices) ? user.knownDevices.length : (user.knownDevices || 0);
  if (trustedDevicesEl) animateValue(trustedDevicesEl, 0, deviceCount, 1000);
}

// Update Risk Score
function updateRiskScore(score) {
  const riskScoreEl = document.getElementById('riskScore');
  if (riskScoreEl) animateValue(riskScoreEl, parseInt(riskScoreEl.textContent) || 0, score, 800);

  const riskFill = document.getElementById('riskFill');
  const riskLabel = document.getElementById('riskLabel');

  if (riskFill && riskLabel) {
    let level = 'low', label = 'LOW RISK';
    if (score >= 80)      { level = 'critical'; label = 'CRITICAL'; }
    else if (score >= 60) { level = 'high';     label = 'HIGH RISK'; }
    else if (score >= 40) { level = 'medium';   label = 'MEDIUM RISK'; }

    // Remove transition briefly so bar jumps to correct value instantly
    riskFill.style.transition = 'none';
    riskFill.style.width = '0%';
    riskFill.className = `risk-fill ${level}`;
    // Force reflow then re-enable transition and animate to target
    riskFill.getBoundingClientRect();
    riskFill.style.transition = '';
    riskFill.style.width = `${score}%`;

    riskLabel.className = `risk-label ${level}`;
    riskLabel.textContent = label;
  }
}

// Update Account Status
function updateAccountStatus(isLocked) {
  const statusEl = document.getElementById('accountStatus');
  if (!statusEl) return;
  
  if (isLocked) {
    statusEl.innerHTML = '<span class="status-dot locked"></span>LOCKED';
    statusEl.className = 'status-badge locked';
  } else {
    statusEl.innerHTML = '<span class="status-dot active"></span>ACTIVE';
    statusEl.className = 'status-badge active';
  }
}

// Display Attack Logs
function displayAttackLogs(logs) {
  const container = document.getElementById('logsContainer');
  if (!container) return;

  const countEl = document.getElementById('logsCount');

  if (!logs || logs.length === 0) {
    if (countEl) countEl.textContent = '0 entries';
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <div class="empty-state-title">No Attack Logs</div>
        <div class="empty-state-text">No suspicious activities detected yet.</div>
      </div>
    `;
    return;
  }

  if (countEl) countEl.textContent = `${logs.length} entries`;

  container.innerHTML = `
    <table class="logs-table">
      <thead>
        <tr>
          <th>Attack Type</th>
          <th>Email</th>
          <th>IP Address</th>
          <th>Location</th>
          <th>Time</th>
          <th>Risk</th>
        </tr>
      </thead>
      <tbody id="logsTableBody"></tbody>
    </table>
  `;

  const tbody = container.querySelector('#logsTableBody');
  logs.forEach(log => tbody.appendChild(createLogElement(log)));
}

// Create Log Element
function createLogElement(log) {
  const tr = document.createElement('tr');
  const timestamp = new Date(log.timestamp).toLocaleString();
  const location = log.location ? `${log.location.city}, ${log.location.country}` : 'Unknown';

  tr.innerHTML = `
    <td class="log-type">${log.attackType}</td>
    <td class="log-meta">${log.email}</td>
    <td class="log-meta">${log.ipAddress}</td>
    <td class="log-meta">${location}</td>
    <td class="log-meta">${timestamp}</td>
    <td><span class="log-badge ${log.riskLevel}">${log.riskLevel.toUpperCase()}</span></td>
  `;

  return tr;
}

// Display Recent Activity
function displayRecentActivity(activities) {
  console.log('Recent Activity:', activities);
}

// Handle Security Alert
function handleSecurityAlert(alert) {
  if (alertsManager) alertsManager.addAlert(alert);
  showBrowserNotification(alert);
}

// Handle New Attack
function handleNewAttack(attack) {
  safeAddMarker(attack);

  const container = document.getElementById('logsContainer');
  if (container) {
    const emptyState = container.querySelector('.empty-state');
    if (emptyState) {
      container.innerHTML = `
        <table class="logs-table">
          <thead><tr>
            <th>Attack Type</th><th>Email</th><th>IP Address</th>
            <th>Location</th><th>Time</th><th>Risk</th>
          </tr></thead>
          <tbody id="logsTableBody"></tbody>
        </table>`;
    }
    const tbody = container.querySelector('#logsTableBody');
    if (tbody) tbody.insertBefore(createLogElement(attack), tbody.firstChild);

    const countEl = document.getElementById('logsCount');
    if (countEl) {
      const rows = container.querySelectorAll('tbody tr').length;
      countEl.textContent = `${rows} entries`;
    }
  }

  const totalEl = document.getElementById('totalAttacks');
  if (totalEl) totalEl.textContent = (parseInt(totalEl.textContent) || 0) + 1;

  if (attack.riskLevel === 'critical') {
    const critEl = document.getElementById('criticalAttacks');
    if (critEl) critEl.textContent = (parseInt(critEl.textContent) || 0) + 1;
  }

  // Add to timeline
  const loc = attack.location ? `${attack.location.city}, ${attack.location.country}` : '';
  addTimelineEvent(`${attack.attackType}${loc ? ' — ' + loc : ''}`, attack.riskLevel);
  sessionEvents++;
  const evEl = document.getElementById('sessionEvents');
  if (evEl) evEl.textContent = sessionEvents;
  bumpLiveCounter();
}

async function refreshStats() {
  try {
    const token = getAuthToken();
    if (!token) return;
    const API_URL = 'http://localhost:5000';
    const response = await fetch(`${API_URL}/security/dashboard`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (response.status === 401) { clearInterval(statsInterval); return; }
    if (!response.ok) return;
    const data = await response.json();
    if (data.success) {
      updateRiskScore(data.user.riskScore || 0);
      updateAccountStatus(data.user.isLocked || false);
      const deviceCount = Array.isArray(data.user.knownDevices) ? data.user.knownDevices.length : (data.user.knownDevices || 0);
      document.getElementById('loginAttempts').textContent = data.user.loginAttempts || 0;
      document.getElementById('totalAttacks').textContent = data.stats.totalAttacks || 0;
      document.getElementById('criticalAttacks').textContent = data.stats.criticalAttacks || 0;
      document.getElementById('trustedDevices').textContent = deviceCount;
    }
  } catch (e) {}
}

// All domains to clear cookies from
const PANIC_DOMAINS = [
  'google.com','gmail.com','youtube.com','accounts.google.com',
  'live.com','outlook.com','microsoft.com','office.com',
  'yahoo.com','proton.me','protonmail.com',
  'facebook.com','instagram.com','twitter.com','x.com',
  'linkedin.com','snapchat.com','whatsapp.com','telegram.org',
  'discord.com','netflix.com','amazon.com','primevideo.com',
  'spotify.com','dropbox.com','github.com','gitlab.com',
  'stackoverflow.com','vercel.com','netlify.com'
];

// Clear cookies using extension
async function clearAllCookiesViaExtension() {
  return new Promise((resolve) => {
    // Check if DDS extension is installed
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      // Try to communicate with extension
      const extensionId = localStorage.getItem('dds_extension_id');
      if (extensionId) {
        chrome.runtime.sendMessage(extensionId, { action: 'panicLogout' }, (result) => {
          if (chrome.runtime.lastError) {
            resolve({ success: false, reason: 'extension_not_found' });
          } else {
            resolve({ success: true, ...result });
          }
        });
        return;
      }
    }
    resolve({ success: false, reason: 'no_extension' });
  });
}

// Activate Panic Mode (called from modal confirm button)
async function activatePanicMode() {
  const token = getAuthToken();
  if (!token) {
    showError('Please login again.');
    window.location.href = 'login.html';
    return;
  }

  const panicBtn = document.getElementById('panicBtn');
  if (panicBtn) { panicBtn.disabled = true; }

  try {
    const API_URL = 'http://localhost:5000';
    const response = await fetch(`${API_URL}/security/panic`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    });
    const data = await response.json();

    if (data.success) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = 'login.html?reason=panic_mode';
    } else {
      throw new Error(data.error || 'Server error');
    }
  } catch (error) {
    console.error('Panic mode error:', error);
    showError('Panic mode error: ' + error.message);
    if (panicBtn) { panicBtn.disabled = false; }
  }
}

// Setup Event Listeners
function setupEventListeners() {
  // panicBtn opens modal, NOT direct activatePanicMode
  // onclick="openPanicModal()" is already set in HTML - no JS binding needed here
  
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

  detectDDSExtension();
}

// Detect DDS Extension
function detectDDSExtension() {
  const saved = localStorage.getItem('dds_extension_id');
  if (saved) return; // Already saved

  // Known extension IDs to try (will be set after first install)
  // User can also set it manually via console: localStorage.setItem('dds_extension_id', 'YOUR_ID')
  const extId = localStorage.getItem('dds_extension_id');
  if (extId) {
    chrome.runtime.sendMessage(extId, { action: 'ping' }, (res) => {
      if (!chrome.runtime.lastError && res && res.success) {
        console.log('✅ DDS Extension connected:', extId);
      }
    });
  }
}

// Utility Functions
function showLoading(show) {
  const loader = document.getElementById('dashboardLoader');
  if (loader) loader.style.display = show ? 'flex' : 'none';
}

function showError(message) {
  console.error(message);
  const errorDiv = document.createElement('div');
  errorDiv.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #ef4444;
    color: white;
    padding: 1rem 1.5rem;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    z-index: 10000;
    animation: slideInRight 0.3s ease;
  `;
  errorDiv.textContent = message;
  document.body.appendChild(errorDiv);
  
  setTimeout(() => {
    errorDiv.style.animation = 'slideOutRight 0.3s ease';
    setTimeout(() => errorDiv.remove(), 300);
  }, 5000);
}

function showConnectionStatus(connected) {
  const statusEl = document.getElementById('connectionStatus');
  if (statusEl) {
    statusEl.className = connected ? 'connection-badge' : 'connection-badge offline';
    statusEl.innerHTML = connected
      ? '<span class="connection-dot"></span> Live'
      : '<span class="connection-dot"></span> Offline';
  }
}

function showBrowserNotification(alert) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('DDS Security Alert', {
      body: alert.message,
      icon: '/assets/logo.png',
      badge: '/assets/logo.png'
    });
  }
}

function incrementStat(statId) {
  const el = document.getElementById(statId);
  if (el) {
    const current = parseInt(el.textContent) || 0;
    animateValue(el, current, current + 1, 500);
  }
}

function animateValue(element, start, end, duration) {
  const range = end - start;
  const increment = range / (duration / 16);
  let current = start;
  
  const timer = setInterval(() => {
    current += increment;
    if ((increment > 0 && current >= end) || (increment < 0 && current <= end)) {
      current = end;
      clearInterval(timer);
    }
    element.textContent = Math.round(current);
  }, 16);
}

// ── Dark Mode ────────────────────────────────────────────────
function updateThemeBtn(isDark) {
  const label = document.getElementById('themeLabel');
  const icon = document.getElementById('themeIcon');
  if (label) label.textContent = isDark ? 'Light Mode' : 'Dark Mode';
  if (icon) {
    icon.innerHTML = isDark
      ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'
      : '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
  }
}

function applyDarkMode(isDark) {
  document.body.classList.toggle('dark-mode', isDark);
  document.documentElement.classList.toggle('dark-mode', isDark);
  document.body.setAttribute('data-theme', isDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  localStorage.setItem('dds_dark_mode', String(isDark));
  updateThemeBtn(isDark);
}

function toggleDarkMode() {
  const isDark = !(
    document.body.classList.contains('dark-mode') ||
    document.documentElement.classList.contains('dark-mode') ||
    document.body.getAttribute('data-theme') === 'dark'
  );
  applyDarkMode(isDark);
}

function initDarkMode() {
  const saved = localStorage.getItem('dds_dark_mode');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyDarkMode(saved === null ? prefersDark : saved === 'true');
}

// ── Live Attack Counter ───────────────────────────────────────
let sessionAttackCount = 0;

function resetLiveCounter() {
  sessionAttackCount = 0;
  const el = document.getElementById('liveAttackCount');
  if (el) el.textContent = '0';

  const wrap = document.getElementById('liveAttackCounter');
  if (wrap) wrap.classList.remove('bump');
}

function bumpLiveCounter() {
  sessionAttackCount++;
  const el = document.getElementById('liveAttackCount');
  const wrap = document.getElementById('liveAttackCounter');

  if (el) el.textContent = sessionAttackCount;
  if (wrap) {
    wrap.classList.remove('bump');
    void wrap.offsetWidth;
    wrap.classList.add('bump');
    window.clearTimeout(wrap._counterTimeout);
    wrap._counterTimeout = window.setTimeout(() => wrap.classList.remove('bump'), 400);
  }
}

// ── Activity Heatmap ─────────────────────────────────────────
function formatHeatmapDate(date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

function getHeatmapKey(date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}-${month}-${date.getFullYear()}`;
}

async function loadHeatmap() {
  const c = document.getElementById('heatmapContainer');
  if (!c) return;
  c.innerHTML = '<div class="loading-container"><div class="loading-spinner"></div><div class="loading-text">Building heatmap...</div></div>';

  try {
    const token = getAuthToken();
    const res = await fetch('http://localhost:5000/security/logs', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    const logs = Array.isArray(data.logs) ? data.logs : [];

    const dateMap = new Map();
    logs.forEach((log) => {
      const ts = new Date(log.timestamp);
      if (Number.isNaN(ts.getTime())) return;
      const key = getHeatmapKey(ts);
      dateMap.set(key, (dateMap.get(key) || 0) + 1);
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = [];
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = getHeatmapKey(d);
      days.push({ key, label: formatHeatmapDate(d), count: dateMap.get(key) || 0, date: d });
    }

    const maxCount = Math.max(...days.map((entry) => entry.count), 1);
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weeks = [];
    for (let w = 0; w < 12; w++) weeks.push(days.slice(w * 7, w * 7 + 7));

    const monthLabels = [];
    let lastMonthKey = '';
    weeks.forEach((week, weekIdx) => {
      const firstDate = week.find((day) => day)?.date;
      if (!firstDate) return;
      const monthKey = `${firstDate.getMonth()}-${firstDate.getFullYear()}`;
      if (monthKey !== lastMonthKey) {
        monthLabels.push({ idx: weekIdx, label: firstDate.toLocaleDateString('en-GB', { month: 'short' }) });
        lastMonthKey = monthKey;
      }
    });

    const totalAttacks = days.reduce((sum, entry) => sum + entry.count, 0);
    const activeDays = days.filter((entry) => entry.count > 0).length;
    const peakDay = days.reduce((best, current) => (current.count > best.count ? current : best), days[0]);

    const getColor = (count) => {
      if (count === 0) return 'var(--hm-0)';
      const pct = count / maxCount;
      if (pct < 0.25) return 'var(--hm-1)';
      if (pct < 0.5) return 'var(--hm-2)';
      if (pct < 0.75) return 'var(--hm-3)';
      return 'var(--hm-4)';
    };

    const monthRow = `<div style="display:flex;gap:3px;margin-bottom:6px;padding-left:28px;">${
      Array.from({ length: 12 }, (_, i) => {
        const month = monthLabels.find((item) => item.idx === i);
        return `<div style="width:14px;font-size:9px;color:var(--gray-1);text-align:center;flex-shrink:0;">${month ? month.label : ''}</div>`;
      }).join('')
    }</div>`;

    const gridRows = dayLabels.map((label, dayIdx) => {
      const cells = weeks.map(week => {
        const d = week[dayIdx];
        if (!d) return '<div style="width:14px;height:14px;"></div>';
        return `<div title="${d.key}: ${d.count} attack${d.count!==1?'s':''}" style="width:14px;height:14px;border-radius:3px;background:${getColor(d.count)};cursor:default;transition:transform 0.1s;" onmouseover="this.style.transform='scale(1.3)'" onmouseout="this.style.transform=''"></div>`;
      }).join('');
      const showLabel = dayIdx % 2 === 1;
      return `<div style="display:flex;align-items:center;gap:3px;">
        <div style="width:24px;font-size:9px;color:var(--gray-1);text-align:right;flex-shrink:0;">${showLabel ? label : ''}</div>
        ${cells}
      </div>`;
    }).join('');

    const legend = `<div style="display:flex;align-items:center;gap:6px;margin-top:1rem;font-size:11px;color:var(--gray-1);">
      <span>Less</span>
      <div style="width:14px;height:14px;border-radius:3px;background:var(--hm-0);"></div>
      <div style="width:14px;height:14px;border-radius:3px;background:var(--hm-1);"></div>
      <div style="width:14px;height:14px;border-radius:3px;background:var(--hm-2);"></div>
      <div style="width:14px;height:14px;border-radius:3px;background:var(--hm-3);"></div>
      <div style="width:14px;height:14px;border-radius:3px;background:var(--hm-4);"></div>
      <span>More</span>
    </div>`;

    const stats = `<div style="display:flex;gap:1.5rem;margin-bottom:1rem;flex-wrap:wrap;">
      <div><div style="font-size:1.35rem;font-weight:800;color:var(--dark);">${totalAttacks}</div><div style="font-size:0.75rem;color:var(--gray-1);">Total attacks (12w)</div></div>
      <div><div style="font-size:1.35rem;font-weight:800;color:var(--dark);">${activeDays}</div><div style="font-size:0.75rem;color:var(--gray-1);">Active days</div></div>
      <div><div style="font-size:1.35rem;font-weight:800;color:var(--danger);">${peakDay.count}</div><div style="font-size:0.75rem;color:var(--gray-1);">Peak day (${peakDay.label})</div></div>
    </div>`;

    c.innerHTML = `${stats}<div style="overflow-x:auto;padding-bottom:0.25rem;">${monthRow}<div style="display:flex;flex-direction:column;gap:3px;">${gridRows}</div>${legend}</div>`;
  } catch(e) {
    c.innerHTML = '<div class="empty-state"><div class="empty-state-title">Error</div><div class="empty-state-text">Could not load heatmap data.</div></div>';
  }
}

// ── FAB ──────────────────────────────────────────────────────
function toggleFab() {
  const wrap = document.getElementById('fabWrap');
  const actions = document.getElementById('fabActions');
  const iconOpen = document.querySelector('.fab-icon-open');
  const iconClose = document.querySelector('.fab-icon-close');
  const open = wrap.classList.toggle('open');
  actions.style.display = open ? 'flex' : 'none';
  iconOpen.style.display = open ? 'none' : 'block';
  iconClose.style.display = open ? 'block' : 'none';
}

// Close FAB on outside click
document.addEventListener('click', e => {
  const wrap = document.getElementById('fabWrap');
  if (wrap && !wrap.contains(e.target) && wrap.classList.contains('open')) toggleFab();
});

// ── Active Sessions ───────────────────────────────────────────
async function loadSessions() {
  const c = document.getElementById('sessionsContainer');
  if (!c) return;
  c.innerHTML = '<div class="loading-container"><div class="loading-spinner"></div><div class="loading-text">Loading...</div></div>';

  try {
    const token = getAuthToken();

    // Fetch profile (has activeSessions array) and attack logs in parallel
    const [profileRes, logsRes] = await Promise.all([
      fetch('http://localhost:5000/api/profile-full', { headers: { Authorization: `Bearer ${token}` } }),
      fetch('http://localhost:5000/security/user-logs',  { headers: { Authorization: `Bearer ${token}` } })
    ]);

    const profileData = await profileRes.json().catch(() => ({}));
    const logsData    = await logsRes.json().catch(() => ({}));

    const activeSessions = profileData.user?.activeSessions || [];
    const logs = logsData.logs || [];

    // Build IP map from attack logs
    const ipMap = {};
    logs.forEach(l => {
      if (!ipMap[l.ipAddress]) {
        ipMap[l.ipAddress] = { ip: l.ipAddress, device: l.deviceInfo || 'Unknown', location: l.location ? `${l.location.city}, ${l.location.country}` : 'Unknown', lastSeen: l.timestamp, count: 0 };
      }
      ipMap[l.ipAddress].count++;
      if (new Date(l.timestamp) > new Date(ipMap[l.ipAddress].lastSeen)) ipMap[l.ipAddress].lastSeen = l.timestamp;
    });

    // Merge activeSessions into ipMap
    activeSessions.forEach(s => {
      const ip = s.ipAddress || 'Unknown';
      if (!ipMap[ip]) {
        ipMap[ip] = { ip, device: s.deviceInfo || 'Unknown', location: 'Unknown', lastSeen: s.createdAt, count: 0 };
      }
      // Mark as currently active session
      ipMap[ip].active = true;
      if (new Date(s.createdAt) > new Date(ipMap[ip].lastSeen)) ipMap[ip].lastSeen = s.createdAt;
    });

    const sessions = Object.values(ipMap).sort((a, b) => new Date(b.lastSeen) - new Date(a.lastSeen));

    if (!sessions.length) {
      c.innerHTML = '<div class="empty-state"><div class="empty-state-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="20" height="14" rx="2"/></svg></div><div class="empty-state-title">No Sessions Found</div><div class="empty-state-text">No activity data available yet.</div></div>';
      return;
    }

    const rows = sessions.map(s => `
      <div style="display:flex;align-items:center;gap:1rem;padding:0.875rem 1rem;border:1px solid var(--gray-4);border-radius:var(--radius-md);background:var(--white);">
        <div style="width:38px;height:38px;border-radius:50%;background:var(--primary-subtle);color:var(--primary);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:0.8125rem;font-weight:600;color:var(--dark);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s.device.substring(0,65)}${s.device.length>65?'...':''}</div>
          <div style="font-size:0.75rem;color:var(--gray-1);margin-top:2px;display:flex;gap:1rem;flex-wrap:wrap;">
            <span>IP: <strong>${s.ip}</strong></span>
            <span>📍 ${s.location}</span>
            <span>🕒 ${new Date(s.lastSeen).toLocaleString()}</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;">
          <span style="font-size:0.6875rem;font-weight:700;padding:3px 10px;border-radius:99px;background:${s.active ? 'var(--success-subtle)' : 'var(--gray-5)'};color:${s.active ? 'var(--success)' : 'var(--gray-1)'};border:1px solid ${s.active ? 'var(--success-border)' : 'var(--gray-4)'}">${s.active ? 'Active' : 'Seen'}</span>
          ${s.count ? `<span style="font-size:0.6875rem;color:var(--gray-1);">${s.count} event${s.count!==1?'s':''}</span>` : ''}
        </div>
      </div>
    `).join('');

    c.innerHTML = `<div style="display:flex;flex-direction:column;gap:0.625rem;">${rows}</div>
      <div style="margin-top:1rem;padding:0.75rem 1rem;background:var(--gray-5);border-radius:var(--radius-md);font-size:0.75rem;color:var(--gray-1);">
        <strong>${activeSessions.length}</strong> active session(s) &bull; <strong>${sessions.length}</strong> unique IP(s) detected
      </div>`;
  } catch(e) {
    c.innerHTML = '<div class="empty-state"><div class="empty-state-title">Error</div><div class="empty-state-text">Could not load session data. Make sure backend is running.</div></div>';
    console.error('Sessions error:', e);
  }
}

// ── Geo Heatmap ───────────────────────────────────────────────
async function loadGeoHeat() {
  const c = document.getElementById('geoheatContainer');
  if (!c) return;
  c.innerHTML = '<div class="loading-container"><div class="loading-spinner"></div><div class="loading-text">Analyzing...</div></div>';

  try {
    const token = getAuthToken();
    const res = await fetch('http://localhost:5000/security/logs', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    const logs = data.logs || [];

    // Count by country
    const countryMap = {};
    logs.forEach(l => {
      const c2 = l.location?.country || 'Unknown';
      const code = l.location?.countryCode || '??';
      const key = `${c2}|${code}`;
      countryMap[key] = (countryMap[key] || 0) + 1;
    });

    const sorted = Object.entries(countryMap).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const max = sorted[0]?.[1] || 1;

    if (!sorted.length) {
      c.innerHTML = '<div class="empty-state"><div class="empty-state-title">No Data</div><div class="empty-state-text">No attack origin data yet.</div></div>';
      return;
    }

    const flagUrl = code => `https://flagcdn.com/24x18/${code.toLowerCase()}.png`;
    const riskColors = ['#ef4444','#f97316','#f59e0b','#eab308','#84cc16','#22c55e','#06b6d4','#6366f1'];

    const rows = sorted.map(([key, count], i) => {
      const [country, code] = key.split('|');
      const pct = Math.round((count / max) * 100);
      const color = riskColors[i] || '#6366f1';
      return `
        <div style="display:flex;align-items:center;gap:0.875rem;padding:0.75rem 0;border-bottom:1px solid var(--gray-4);">
          <span style="font-size:0.75rem;font-weight:700;color:var(--gray-1);width:18px;text-align:right;flex-shrink:0;">${i+1}</span>
          <img src="${flagUrl(code)}" width="24" height="18" style="border-radius:2px;flex-shrink:0;" onerror="this.style.display='none'">
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
              <span style="font-size:0.8125rem;font-weight:600;color:var(--dark);">${country}</span>
              <span style="font-size:0.75rem;font-weight:700;color:${color};">${count} attack${count>1?'s':''}</span>
            </div>
            <div style="height:5px;background:var(--gray-4);border-radius:99px;overflow:hidden;">
              <div style="height:100%;width:${pct}%;background:${color};border-radius:99px;transition:width 0.6s ease;"></div>
            </div>
          </div>
        </div>`;
    }).join('');

    c.innerHTML = `<div style="padding:0 0.25rem;">${rows}</div>
      <div style="margin-top:1rem;font-size:0.75rem;color:var(--gray-1);text-align:right;">Based on ${logs.length} total attack log(s)</div>`;
  } catch {
    c.innerHTML = '<div class="empty-state"><div class="empty-state-title">Error</div><div class="empty-state-text">Could not load geo data.</div></div>';
  }
}

// ── Notification Settings ─────────────────────────────────────
const notifDefaults = {
  browserNotif:  { label: 'Browser Notifications',    desc: 'Show OS-level alerts for threats',       key: 'dds_notif_browser',  val: true },
  alertSound:    { label: 'Alert Sound',               desc: 'Play sound on critical/high alerts',     key: 'dds_notif_sound',    val: true },
  criticalOnly:  { label: 'Critical Alerts Only',      desc: 'Only notify for critical risk events',   key: 'dds_notif_critical', val: false },
  loginAlert:    { label: 'Cross-Device Login Alert',  desc: 'Alert when account logs in elsewhere',   key: 'dds_notif_login',    val: true },
  panicAlert:    { label: 'Panic Mode Confirmation',   desc: 'Show confirmation before panic mode',    key: 'dds_notif_panic',    val: true },
};

function loadNotifSettings() {
  const c = document.getElementById('notifSettings');
  if (!c) return;
  c.innerHTML = '';

  Object.entries(notifDefaults).forEach(([id, cfg]) => {
    const saved = localStorage.getItem(cfg.key);
    const checked = saved !== null ? saved === 'true' : cfg.val;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:1rem 1.25rem;border:1px solid var(--gray-4);border-radius:var(--radius-md);background:var(--white);';
    row.innerHTML = `
      <div>
        <div style="font-size:0.875rem;font-weight:600;color:var(--dark);">${cfg.label}</div>
        <div style="font-size:0.75rem;color:var(--gray-1);margin-top:2px;">${cfg.desc}</div>
      </div>
      <label style="position:relative;display:inline-block;width:42px;height:24px;flex-shrink:0;">
        <input type="checkbox" ${checked ? 'checked' : ''} onchange="saveNotif('${cfg.key}',this.checked)" style="opacity:0;width:0;height:0;">
        <span style="position:absolute;cursor:pointer;inset:0;background:${checked?'var(--primary)':'var(--gray-3)'};border-radius:99px;transition:0.2s;" class="notif-track-${id}"></span>
        <span style="position:absolute;left:${checked?'20px':'2px'};top:2px;width:20px;height:20px;background:white;border-radius:50%;transition:0.2s;box-shadow:0 1px 3px rgba(0,0,0,0.2);" class="notif-thumb-${id}"></span>
      </label>`;
    c.appendChild(row);
  });

}

function saveNotif(key, val) {
  localStorage.setItem(key, val);
  loadNotifSettings(); // re-render to update toggle color
}

// ── Export Reports ────────────────────────────────────────────
async function loadExportPage() {
  const c = document.getElementById('exportContainer');
  if (!c) return;

  const cards = [
    { title: 'Attack Logs CSV',    desc: 'All attack events with IP, location, risk level', icon: '📊', color: '#2563eb', fn: 'exportCSV' },
    { title: 'Security Report TXT', desc: 'Full text summary of your security status',      icon: '📄', color: '#059669', fn: 'exportTXT' },
    { title: 'Critical Alerts CSV', desc: 'Only critical and high severity events',          icon: '🚨', color: '#dc2626', fn: 'exportCriticalCSV' },
    { title: 'Session Summary',     desc: 'Current session timeline and event count',        icon: '🕐', color: '#7c3aed', fn: 'exportSession' },
  ];

  c.innerHTML = cards.map(card => `
    <div style="border:1px solid var(--gray-4);border-radius:var(--radius-lg);padding:1.5rem;background:var(--white);display:flex;flex-direction:column;gap:1rem;">
      <div style="font-size:2rem;">${card.icon}</div>
      <div>
        <div style="font-size:0.9375rem;font-weight:700;color:var(--dark);margin-bottom:0.25rem;">${card.title}</div>
        <div style="font-size:0.8125rem;color:var(--gray-1);line-height:1.5;">${card.desc}</div>
      </div>
      <button onclick="${card.fn}()" style="padding:0.5625rem 1rem;background:${card.color};color:white;border:none;border-radius:var(--radius-md);font-size:0.8125rem;font-weight:700;cursor:pointer;font-family:inherit;display:flex;align-items:center;gap:0.5rem;justify-content:center;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        Download
      </button>
    </div>`).join('');
}

async function _fetchLogs() {
  const token = getAuthToken();
  const res = await fetch('http://localhost:5000/security/logs', { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  return data.logs || [];
}

function _download(content, filename, type = 'text/plain') {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([content], { type })),
    download: filename
  });
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
}

async function exportCSV() {
  const logs = await _fetchLogs();
  const header = 'Attack Type,Email,IP,City,Country,Risk Level,Timestamp\n';
  const rows = logs.map(l => `"${l.attackType}","${l.email}","${l.ipAddress}","${l.location?.city||''}","${l.location?.country||''}","${l.riskLevel}","${new Date(l.timestamp).toLocaleString()}"`).join('\n');
  _download(header + rows, `dds-attack-logs-${Date.now()}.csv`, 'text/csv');
}

async function exportCriticalCSV() {
  const logs = (await _fetchLogs()).filter(l => l.riskLevel === 'critical' || l.riskLevel === 'high');
  const header = 'Attack Type,Email,IP,City,Country,Risk Level,Timestamp\n';
  const rows = logs.map(l => `"${l.attackType}","${l.email}","${l.ipAddress}","${l.location?.city||''}","${l.location?.country||''}","${l.riskLevel}","${new Date(l.timestamp).toLocaleString()}"`).join('\n');
  _download(header + rows, `dds-critical-logs-${Date.now()}.csv`, 'text/csv');
}

async function exportTXT() {
  const logs = await _fetchLogs();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  let txt = `DDS Security Report\n${'='.repeat(50)}\nGenerated: ${new Date().toLocaleString()}\nAccount: ${user.email || 'N/A'}\nTotal Events: ${logs.length}\n\n`;
  logs.forEach(l => { txt += `[${new Date(l.timestamp).toLocaleString()}] ${l.riskLevel.toUpperCase()} — ${l.attackType} | ${l.email} | ${l.ipAddress} | ${l.location?.city}, ${l.location?.country}\n`; });
  _download(txt, `dds-report-${Date.now()}.txt`);
}

function exportSession() {
  const entries = document.querySelectorAll('#timelineContainer > div');
  let txt = `DDS Session Timeline\n${'='.repeat(50)}\nExported: ${new Date().toLocaleString()}\n\n`;
  entries.forEach(e => {
    const msg = e.querySelector('div > div:first-child')?.textContent || '';
    const time = e.querySelector('div > div:last-child')?.textContent || '';
    txt += `${time} — ${msg}\n`;
  });
  _download(txt, `dds-session-${Date.now()}.txt`);
}

// Initialize on page load
let statsInterval;
const sessionStart = Date.now();
let sessionEvents = 0;

// Timeline helper
function addTimelineEvent(message, level = 'info') {
  const container = document.getElementById('timelineContainer');
  if (!container) return;

  const empty = container.querySelector('.empty-state');
  if (empty) container.innerHTML = '';

  const colors = { critical: '#ef4444', high: '#f59e0b', medium: '#3b82f6', low: '#10b981', info: '#6366f1' };
  const color = colors[level] || colors.info;

  const el = document.createElement('div');
  el.style.cssText = 'display:flex;gap:0.875rem;padding:0.625rem 0;border-bottom:1px solid var(--gray-4,#e2e8f0);align-items:flex-start;';
  el.innerHTML = `
    <div style="width:8px;height:8px;border-radius:50%;background:${color};margin-top:5px;flex-shrink:0;"></div>
    <div style="flex:1;min-width:0;">
      <div style="font-size:0.8125rem;color:#0f172a;font-weight:500;">${message}</div>
      <div style="font-size:0.6875rem;color:#94a3b8;margin-top:2px;">${new Date().toLocaleTimeString()}</div>
    </div>
    <span style="font-size:0.625rem;font-weight:700;padding:2px 7px;border-radius:99px;background:${color}20;color:${color};text-transform:uppercase;flex-shrink:0;">${level}</span>
  `;
  container.insertBefore(el, container.firstChild);

  // Update threat level
  const threatEl = document.getElementById('threatLevel');
  if (threatEl) {
    const levels = ['low','medium','high','critical'];
    const current = threatEl.textContent.toLowerCase();
    if (levels.indexOf(level) > levels.indexOf(current)) {
      threatEl.textContent = level.toUpperCase();
      threatEl.style.color = color;
    }
  }
}

// Session duration ticker
function startSessionTimer() {
  setInterval(() => {
    const mins = Math.floor((Date.now() - sessionStart) / 60000);
    const el = document.getElementById('sessionDuration');
    if (el) el.textContent = mins < 60 ? `${mins}m` : `${Math.floor(mins/60)}h ${mins%60}m`;
  }, 10000);
}

document.addEventListener('DOMContentLoaded', () => {
  initDarkMode();
  initializeDashboard();
  startSessionTimer();
  addTimelineEvent('🛡️ Dashboard session started', 'info');
});

window.addEventListener('beforeunload', () => {
  if (socket) socket.disconnect();
});
