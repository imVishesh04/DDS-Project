// Enhanced Alerts Manager with Real-time Notifications
class AlertsManager {
  constructor(containerId, secondaryContainerId) {
    this.container = document.getElementById(containerId);
    this.secondary = secondaryContainerId ? document.getElementById(secondaryContainerId) : null;
    this.alerts = [];
    this.maxAlerts = 50;
  }

  addAlert(alert) {
    const alertElement = this.createAlertElement(alert);
    this._insertInto(this.container, alertElement);
    if (this.secondary) this._insertInto(this.secondary, this.createAlertElement(alert));

    this.alerts.unshift(alert);
    if (this.alerts.length > this.maxAlerts) this.alerts.pop();

    if (alert.riskLevel === 'critical' || alert.riskLevel === 'high') this.playAlertSound();
  }

  _insertInto(container, el) {
    if (!container) return;
    const empty = container.querySelector('.empty-state');
    if (empty) container.innerHTML = '';
    container.insertBefore(el, container.firstChild);
    const all = container.querySelectorAll('.alert-item');
    if (all.length > this.maxAlerts) all[all.length - 1].remove();
  }

  createAlertElement(alert) {
    const div = document.createElement('div');
    div.className = `alert-item ${alert.riskLevel || 'medium'}`;

    const timestamp = new Date(alert.timestamp).toLocaleString();
    const location = alert.location || 'Unknown';

    div.innerHTML = `
      <div class="alert-header">
        <div class="alert-title">${alert.message}</div>
        <div class="alert-time">${timestamp}</div>
      </div>
      <div class="alert-details">${alert.email || ''} &bull; ${alert.ip || ''} &bull; ${location}</div>
    `;

    return div;
  }

  getRiskIcon(riskLevel) {
    const icons = {
      critical: '🚨',
      high: '⚠️',
      medium: '⚡',
      low: 'ℹ️'
    };
    return icons[riskLevel] || '🔔';
  }

  playAlertSound() {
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

  clear() {
    if (this.container) {
      this.container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🔔</div>
          <div class="empty-state-title">No Alerts</div>
          <div class="empty-state-text">All clear! No security alerts at this time.</div>
        </div>
      `;
    }
    this.alerts = [];
  }

  getAlerts() {
    return this.alerts;
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AlertsManager;
}
