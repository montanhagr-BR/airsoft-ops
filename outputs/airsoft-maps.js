// Mapa tático com Leaflet (código aberto, sem Google).
// Fundo: satélite World Imagery da Esri (ArcGIS Location Platform) quando há chave; sem chave, grade escura.
// O organizador pode sobrepor uma imagem do próprio campo (foto de drone, croqui), encaixada por dois cantos.
(function () {
  const config = window.AIRSOFT_MAPS_CONFIG || {};
  const ESRI_IMAGERY = 'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=';
  const hasKey = () => Boolean(config.arcgisKey && !String(config.arcgisKey).includes('SUA_CHAVE'));

  function organizationColor(name) {
    const palette = ['#2979b8','#b64b3b','#4f8d52','#9a63b5','#cf8b2f','#2f9b91','#b44f7a','#7f9140','#4772c2','#b06f3e','#6f65bd','#3f9271'];
    let hash = 0;
    for (const char of String(name || 'Sem agremiação').toLowerCase()) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
    return palette[Math.abs(hash) % palette.length];
  }
  function areaColor(type) { return ({ objective:'#e4b83f', safe:'#3fa864', risk:'#dc703f', restricted:'#c94141' })[type] || '#d0b45c'; }
  function hasPosition(point) {
    return point && point.lat != null && point.lng != null && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng));
  }
  const ll = p => [Number(p.lat), Number(p.lng)];
  const escapeHtml = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

  function markerIcon(L, options) {
    const shape = options.shape || 'circle';
    const html = '<span class="amMarker amMarker--' + shape + '" style="background:' + options.color + ';color:' + (options.labelColor || '#fff') + '">' + escapeHtml(options.label) + '</span>';
    return L.divIcon({ className:'amMarkerWrap', html, iconSize:[26,26], iconAnchor:[13,13] });
  }

  function injectStyles() {
    if (document.getElementById('airsoftMapStyles')) return;
    const style = document.createElement('style');
    style.id = 'airsoftMapStyles';
    style.textContent = '.amMarkerWrap{background:none;border:0}.amMarker{display:grid;place-items:center;width:24px;height:24px;border:2px solid #fff;box-shadow:0 1px 4px #000a;font:900 10px/1 Arial,sans-serif;border-radius:50%}' +
      '.amMarker--square{border-radius:3px}.amMarker--diamond{border-radius:3px;transform:rotate(45deg)}.amMarker--diamond{font-size:0}' +
      '.googleMapActive.leaflet-container{background:#141812;background-image:linear-gradient(#ffffff0d 1px,transparent 1px),linear-gradient(90deg,#ffffff0d 1px,transparent 1px);background-size:32px 32px}' +
      '.amNotice{position:absolute;z-index:500;left:8px;bottom:8px;max-width:70%;padding:4px 8px;background:#000c;color:#e8dcc0;font:12px Arial,sans-serif;pointer-events:none}';
    document.head.appendChild(style);
  }

  async function create(element, options = {}) {
    const L = window.L;
    if (!L || !element) { if (element) element.dataset.mapFallback = 'true'; return null; }
    // Let the page finish its first (schematic) render, then take over the element.
    await new Promise(resolve => setTimeout(resolve, 0));
    injectStyles();
    element.innerHTML = '';
    element.classList.add('googleMapActive');
    const center = config.defaultCenter || { lat:-15.6014, lng:-56.0979 };
    const map = L.map(element, { center:[center.lat, center.lng], zoom:Number(config.defaultZoom || 17), maxZoom:21, zoomControl:true, attributionControl:true });
    map.attributionControl.setPrefix(false);
    const satellite = hasKey();
    if (satellite) {
      L.tileLayer(ESRI_IMAGERY + encodeURIComponent(config.arcgisKey), {
        maxNativeZoom:19, maxZoom:21, crossOrigin:true,
        attribution:'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> · Imagens: Esri, Maxar, Earthstar Geographics e comunidade GIS'
      }).addTo(map);
    } else {
      const note = document.createElement('div');
      note.className = 'amNotice';
      note.textContent = 'Sem imagem de satélite: use a imagem do campo ou a grade.';
      element.appendChild(note);
    }
    if (navigator.geolocation) {
      try { navigator.geolocation.getCurrentPosition(p => { if (!fitted) map.setView([p.coords.latitude, p.coords.longitude], map.getZoom()); }, () => {}, { timeout:6000, maximumAge:60000 }); } catch (_) {}
    }
    const vectors = L.layerGroup().addTo(map);
    let fieldImageLayer = null, fieldImageKey = '';
    let fitted = false, userMoved = false, lastSignature = '', lastBounds = null;
    map.on('dragstart', () => { userMoved = true; });
    map.on('zoomstart', e => { if (fitted && e && e.originalEvent) userMoved = true; });
    if (options.onClick) map.on('click', e => options.onClick({ lat:e.latlng.lat, lng:e.latlng.lng }));
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => map.invalidateSize()).observe(element);

    function signature(state, view) {
      const players = (state.players || []).map(p => [p.id, p.status, p.team, p.lat, p.lng, p.name, p.organization]);
      return JSON.stringify([view.team || null, view.filter || null, view.me || null, state.fieldBoundary || null, state.activeDrawingPoints || null,
        state.tacticalAreas || null, state.teamStartPositions || null, state.fieldArtifact || null, state.team1Name, state.team2Name,
        state.locatorArtifactLat, state.locatorArtifactLng, state.locatorArtifactName, state.fieldImage || null, players]);
    }
    function fitTo(points) {
      if (!points.length) return false;
      if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 17));
      else map.fitBounds(L.latLngBounds(points), { padding:[40,40], maxZoom:19 });
      return true;
    }
    function marker(point, opts) {
      return L.marker(ll(point), { icon:markerIcon(L, opts), title:opts.title, zIndexOffset:(opts.zIndex || 2) * 100, keyboard:false }).bindTooltip(escapeHtml(opts.title), { direction:'top', offset:[0,-12] });
    }
    function syncFieldImage(image) {
      const valid = image && image.url && Array.isArray(image.bounds) && image.bounds.length === 2;
      const key = valid ? JSON.stringify([image.url, image.bounds]) : '';
      if (key !== fieldImageKey) {
        if (fieldImageLayer) { fieldImageLayer.remove(); fieldImageLayer = null; }
        if (valid) fieldImageLayer = L.imageOverlay(image.url, image.bounds, { opacity:Number(image.opacity ?? .85), interactive:false, crossOrigin:true }).addTo(map).bringToBack();
        fieldImageKey = key;
      } else if (fieldImageLayer) fieldImageLayer.setOpacity(Number(image.opacity ?? .85));
    }

    const instance = {
      map,
      satellite,
      resize() { map.invalidateSize(); },
      centerOn(lat, lng, zoom) { userMoved = true; map.setView([lat, lng], zoom || map.getZoom()); },
      /** Re-frames the map on everything drawn ("Ver campo inteiro"). */
      fit() { userMoved = false; if (lastBounds) fitTo(lastBounds); },
      render(state, view = {}) {
        const nextSignature = signature(state, view);
        if (nextSignature === lastSignature) return;
        lastSignature = nextSignature;
        vectors.clearLayers();
        syncFieldImage(state.fieldImage);
        const team = view.team || null, filter = view.filter || null, points = [];
        const field = state.fieldBoundary || { points: [], closed: false };
        const fieldPath = (field.points || []).filter(hasPosition).map(ll);
        if (fieldPath.length) {
          const style = { color:'#ef6817', weight:3, interactive:false };
          (field.closed && fieldPath.length >= 3 ? L.polygon(fieldPath, { ...style, fillColor:'#ef6817', fillOpacity:.12 }) : L.polyline(fieldPath, style)).addTo(vectors);
          points.push(...fieldPath);
        }
        const draft = (state.activeDrawingPoints || []).filter(hasPosition).map(ll);
        if (draft.length) {
          L.polyline(draft, { color:'#e4b83f', weight:3, dashArray:'6 6', interactive:false }).addTo(vectors);
          draft.forEach(p => L.circleMarker(p, { radius:5, color:'#fff', weight:1, fillColor:'#e4b83f', fillOpacity:1, interactive:false }).addTo(vectors));
          points.push(...draft);
        }
        if (state.fieldImage && Array.isArray(state.fieldImage.bounds)) points.push(...state.fieldImage.bounds);
        if (!team && hasPosition(state.fieldArtifact)) {
          marker(state.fieldArtifact, { title:'Posição planejada do artefato', label:'A', color:'#c69b2b', shape:'diamond', zIndex:6 }).addTo(vectors);
          points.push(ll(state.fieldArtifact));
        }
        (state.tacticalAreas || []).filter(area => !team || area.visibility === 'all' || area.visibility === team).forEach(area => {
          const color = areaColor(area.type);
          const path = (area.points || []).filter(hasPosition).map(ll);
          if (path.length >= 3) {
            L.polygon(path, { color, weight:2, fillColor:color, fillOpacity:.28, interactive:false }).bindTooltip(escapeHtml(area.name), { permanent:true, direction:'center', className:'amAreaLabel' }).addTo(vectors);
            points.push(...path);
          } else if (hasPosition(area)) {
            L.circle(ll(area), { radius:Number(area.radiusMeters || 50), color, weight:2, fillColor:color, fillOpacity:.2, interactive:false }).addTo(vectors);
            points.push(ll(area));
          }
        });
        ['ct','terrorist'].forEach(teamId => {
          if (team && team !== teamId) return;
          const point = (state.teamStartPositions || {})[teamId];
          if (!hasPosition(point)) return;
          marker(point, { title:'Base de saída · ' + (teamId === 'ct' ? state.team1Name : state.team2Name), label:teamId === 'ct' ? 'B1' : 'B2',
            color:teamId === 'ct' ? '#2979b8' : '#b64b3b', shape:teamId === 'ct' ? 'circle' : 'square', zIndex:5 }).addTo(vectors);
          points.push(ll(point));
        });
        (state.players || []).filter(p => p.status === 'approved' && hasPosition(p) && (!team || p.team === team) && (!filter || p.team === filter)).forEach(player => {
          const isMe = view.me && player.id === view.me;
          marker(player, { title:(isMe ? 'Você · ' : '') + player.name + ' · ' + (player.organization || 'Sem agremiação'),
            label:isMe ? 'EU' : String(player.name || '?').slice(0,2).toUpperCase(), color:isMe ? '#f2f2f2' : organizationColor(player.organization),
            labelColor:isMe ? '#111' : null, shape:player.team === 'ct' ? 'circle' : 'square', zIndex:isMe ? 8 : 3 }).addTo(vectors);
          points.push(ll(player));
        });
        if (!team && hasPosition({ lat:state.locatorArtifactLat, lng:state.locatorArtifactLng })) {
          marker({ lat:state.locatorArtifactLat, lng:state.locatorArtifactLng }, { title:state.locatorArtifactName || 'Artefato', label:'A', color:'#c69b2b', shape:'diamond', zIndex:6 }).addTo(vectors);
          points.push([Number(state.locatorArtifactLat), Number(state.locatorArtifactLng)]);
        }
        lastBounds = points;
        // Frame the field once, never while the organizer is drawing (the map would jump between clicks).
        if (!fitted && !userMoved && view.autoFit !== false && points.length > 1 && fitTo(points)) fitted = true;
      }
    };
    (window.__airsoftMapInstances || (window.__airsoftMapInstances = [])).push(instance);
    return instance;
  }

  window.AirsoftMaps = { create, hasSatellite: hasKey };
})();
