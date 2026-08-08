// ============================================
// Attack Map Manager - REAL IP & Geolocation
// ============================================

class AttackMapManager {
  constructor(mapElementId) {
    this.mapElementId = mapElementId;
    this.map = null;
    this.markers = [];
    this.markerCluster = null;
    this.heatmapLayer = null;
  }

  initialize() {
    try {
      const mapElement = document.getElementById(this.mapElementId);
      if (!mapElement) {
        console.error('❌ Map element not found');
        return;
      }

      // Initialize Leaflet map with better view
      this.map = L.map(this.mapElementId, {
        center: [20, 0],
        zoom: 2,
        minZoom: 2,
        maxZoom: 18,
        worldCopyJump: true,
        attributionControl: false
      });

      // Add multiple tile layers for better visualization
      const streetLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap © CartoDB',
        maxZoom: 18
      });

      const darkLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap © CartoDB',
        maxZoom: 18
      });

      const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: '© Esri',
        maxZoom: 18
      });

      // Add default layer
      streetLayer.addTo(this.map);

      // Add layer control
      const baseLayers = {
        'Light': streetLayer,
        'Dark Mode': darkLayer,
        'Satellite': satelliteLayer
      };

      L.control.layers(baseLayers).addTo(this.map);

      // Add scale control — positioned left so it doesn't clash with FAB
      L.control.scale({
        imperial: false,
        metric: true,
        position: 'bottomleft'
      }).addTo(this.map);

      console.log('✅ Attack map initialized with real geolocation');
    } catch (error) {
      console.error('❌ Error initializing map:', error);
    }
  }

  addAttackMarker(attack) {
    if (!this.map || !attack.location) {
      console.log('⚠️ Map or location not available');
      return;
    }

    try {
      const { lat, lon, city, country, region, isp, timezone } = attack.location;
      
      if (lat === undefined || lat === null || lon === undefined || lon === null) {
        console.log('⚠️ Invalid coordinates, skipping marker');
        return;
      }

      // Determine marker color and icon based on risk level
      let markerColor = '#10b981'; // green
      let riskIcon = '✓';
      let pulseClass = 'pulse-low';
      
      if (attack.riskLevel === 'critical') {
        markerColor = '#ef4444';
        riskIcon = '🚨';
        pulseClass = 'pulse-critical';
      } else if (attack.riskLevel === 'high') {
        markerColor = '#f59e0b';
        riskIcon = '⚠️';
        pulseClass = 'pulse-high';
      } else if (attack.riskLevel === 'medium') {
        markerColor = '#3b82f6';
        riskIcon = 'ℹ️';
        pulseClass = 'pulse-medium';
      }

      // Create custom animated icon
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `
          <div class="marker-container ${pulseClass}">
            <div class="marker-pulse" style="background: ${markerColor};"></div>
            <div class="marker-icon" style="background: ${markerColor}; border: 3px solid white; box-shadow: 0 4px 12px rgba(0,0,0,0.4);">
              <span style="font-size: 16px;">${riskIcon}</span>
            </div>
          </div>
        `,
        iconSize: [40, 40],
        iconAnchor: [20, 20]
      });

      // Create marker
      const marker = L.marker([lat, lon], { icon }).addTo(this.map);

      // Format timestamp
      const timestamp = new Date(attack.timestamp).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });

      // Create detailed popup with real data
      const safeDevice = (attack.deviceInfo || '').substring(0, 55);
      const popupContent = `
        <div style="font-family:'Inter',system-ui,sans-serif;width:260px;">
          <div style="background:${markerColor};color:white;padding:10px 12px;margin:-1px -1px 0 -1px;border-radius:8px 8px 0 0;">
            <div style="font-size:13px;font-weight:700;line-height:1.3;">${attack.attackType}</div>
          </div>
          <div style="padding:10px 12px;display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:12px;color:#374151;"><span style="color:#6b7280;font-weight:600;">Email</span><br>${attack.email}</div>
            <div style="font-size:12px;color:#374151;"><span style="color:#6b7280;font-weight:600;">IP</span><br><code style="background:#f3f4f6;padding:2px 6px;border-radius:4px;font-size:11px;">${attack.ipAddress}</code></div>
            <div style="font-size:12px;color:#374151;"><span style="color:#6b7280;font-weight:600;">Location</span><br>${city}, ${region}, ${country}${attack.location.countryCode ? ' (' + attack.location.countryCode + ')' : ''}</div>
            ${isp ? `<div style="font-size:12px;color:#374151;"><span style="color:#6b7280;font-weight:600;">ISP</span><br>${isp}</div>` : ''}
            ${timezone ? `<div style="font-size:12px;color:#374151;"><span style="color:#6b7280;font-weight:600;">Timezone</span> ${timezone}</div>` : ''}
            <div style="font-size:11px;color:#9ca3af;">${safeDevice}${attack.deviceInfo && attack.deviceInfo.length > 55 ? '...' : ''}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid #f3f4f6;">
              <span style="font-size:11px;color:#9ca3af;">${timestamp}</span>
              <span style="background:${markerColor};color:white;padding:2px 8px;border-radius:99px;font-size:10px;font-weight:700;text-transform:uppercase;">${attack.riskLevel}</span>
            </div>
            ${attack.blocked ? `<div style="background:#fef2f2;color:#991b1b;padding:5px 8px;border-radius:5px;font-size:11px;font-weight:700;text-align:center;">🚫 IP BLOCKED</div>` : ''}
          </div>
        </div>
      `;

      marker.bindPopup(popupContent, {
        maxWidth: 280,
        minWidth: 260,
        className: 'custom-popup'
      });

      // Store marker
      this.markers.push(marker);

      // Auto-open popup for critical attacks
      if (attack.riskLevel === 'critical') {
        marker.openPopup();
        this.map.setView([lat, lon], 6, {
          animate: true,
          duration: 1
        });
        
        // Add pulsing effect
        setTimeout(() => {
          marker.openPopup();
        }, 500);
      }

      // Add connecting line from previous attack (if exists)
      if (this.markers.length > 1) {
        const prevMarker = this.markers[this.markers.length - 2];
        const prevLatLng = prevMarker.getLatLng();
        const currentLatLng = marker.getLatLng();
        
        const polyline = L.polyline([prevLatLng, currentLatLng], {
          color: markerColor,
          weight: 2,
          opacity: 0.4,
          dashArray: '5, 10'
        }).addTo(this.map);
      }

      console.log(`✅ Marker added: ${city}, ${country} (${lat}, ${lon})`);
    } catch (error) {
      console.error('❌ Error adding marker:', error);
    }
  }

  clearMarkers() {
    this.markers.forEach(marker => this.map.removeLayer(marker));
    this.markers = [];
    console.log('🗑️ All markers cleared');
  }

  focusOnMarker(index) {
    if (this.markers[index]) {
      const marker = this.markers[index];
      this.map.setView(marker.getLatLng(), 8, {
        animate: true,
        duration: 1
      });
      marker.openPopup();
    }
  }

  fitAllMarkers() {
    if (this.markers.length > 0) {
      const group = L.featureGroup(this.markers);
      this.map.fitBounds(group.getBounds().pad(0.1));
    }
  }
}

// Add CSS for marker animations
const style = document.createElement('style');
style.textContent = `
  .marker-container {
    position: relative;
    width: 40px;
    height: 40px;
  }

  .marker-pulse {
    position: absolute;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    opacity: 0;
  }

  .pulse-critical .marker-pulse {
    animation: pulse-critical 2s ease-out infinite;
  }

  .pulse-high .marker-pulse {
    animation: pulse-high 2s ease-out infinite;
  }

  .pulse-medium .marker-pulse {
    animation: pulse-medium 2s ease-out infinite;
  }

  .pulse-low .marker-pulse {
    animation: pulse-low 2s ease-out infinite;
  }

  @keyframes pulse-critical {
    0% {
      transform: scale(0.5);
      opacity: 1;
    }
    100% {
      transform: scale(2);
      opacity: 0;
    }
  }

  @keyframes pulse-high {
    0% {
      transform: scale(0.5);
      opacity: 0.8;
    }
    100% {
      transform: scale(1.8);
      opacity: 0;
    }
  }

  @keyframes pulse-medium {
    0% {
      transform: scale(0.5);
      opacity: 0.6;
    }
    100% {
      transform: scale(1.5);
      opacity: 0;
    }
  }

  @keyframes pulse-low {
    0% {
      transform: scale(0.5);
      opacity: 0.4;
    }
    100% {
      transform: scale(1.3);
      opacity: 0;
    }
  }

  .marker-icon {
    position: absolute;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: transform 0.3s ease;
  }

  .marker-icon:hover {
    transform: scale(1.2);
  }

  .custom-popup .leaflet-popup-content-wrapper {
    border-radius: 8px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.18);
    padding: 0;
    overflow: hidden;
  }

  .custom-popup .leaflet-popup-content {
    margin: 0;
    width: auto !important;
  }

  .custom-popup .leaflet-popup-tip-container {
    display: none;
  }
`;
document.head.appendChild(style);
