// Minimal google.maps stand-in: records every overlay and draws them as SVG so layout can be checked offline.
(() => {
  const stats = { markers: 0, polygons: 0, polylines: 0, circles: 0, maps: [] };
  window.__gm = stats;
  const live = new Set();
  class LatLng { constructor(lat, lng) { this._lat = typeof lat === 'object' ? lat.lat : lat; this._lng = typeof lat === 'object' ? lat.lng : lng; } lat() { return this._lat; } lng() { return this._lng; } }
  const ll = p => p instanceof LatLng ? p : new LatLng(p);
  class LatLngBounds { constructor() { this.pts = []; } extend(p) { this.pts.push(ll(p)); return this; } isEmpty() { return !this.pts.length; } }
  class MVC { addListener(name, fn) { (this._l ||= {})[name] = [...(this._l[name] || []), fn]; return { remove() {} }; } _emit(name, arg) { (this._l?.[name] || []).forEach(fn => fn(arg)); } }
  class Map extends MVC {
    constructor(el, opts) { super(); this.el = el; this.center = ll(opts.center); this.zoom = opts.zoom; this.view = null; stats.maps.push(this); el.dataset.mockMap = 'true';
      this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('style', 'width:100%;height:100%;display:block;background:#2b3a26');
      el.appendChild(this.svg);
      el.addEventListener('click', e => { const r = el.getBoundingClientRect(); const p = this.unproject(e.clientX - r.left, e.clientY - r.top, r); this._emit('click', { latLng: new LatLng(p.lat, p.lng) }); });
    }
    setCenter(c) { this.center = ll(c); this.draw(); } setZoom(z) { this.zoom = z; this.draw(); }
    fitBounds(b) { const lats = b.pts.map(p => p.lat()), lngs = b.pts.map(p => p.lng()); const pad = 0.0004;
      this.view = { minLat: Math.min(...lats) - pad, maxLat: Math.max(...lats) + pad, minLng: Math.min(...lngs) - pad, maxLng: Math.max(...lngs) + pad }; stats.fitted = (stats.fitted || 0) + 1; this.draw(); }
    box() { if (this.view) return this.view; const s = 0.002; return { minLat: this.center.lat() - s, maxLat: this.center.lat() + s, minLng: this.center.lng() - s, maxLng: this.center.lng() + s }; }
    project(p, r) { const b = this.box(); return [((p.lng() - b.minLng) / (b.maxLng - b.minLng)) * r.width, ((b.maxLat - p.lat()) / (b.maxLat - b.minLat)) * r.height]; }
    unproject(x, y, r) { const b = this.box(); return { lat: b.maxLat - (y / r.height) * (b.maxLat - b.minLat), lng: b.minLng + (x / r.width) * (b.maxLng - b.minLng) }; }
    draw() { cancelAnimationFrame(this._raf); this._raf = requestAnimationFrame(() => {
      const r = this.el.getBoundingClientRect(); if (!r.width) return; let html = '';
      for (const o of live) if (o.map === this) html += o.svg(r);
      this.svg.innerHTML = html; }); }
  }
  class Overlay extends MVC { constructor(opts) { super(); this.opts = opts; this.map = null; this.setMap(opts.map || null); }
    setMap(m) { if (this.map) { live.delete(this); this.map.draw(); } this.map = m; if (m) { live.add(this); m.draw(); } } getMap() { return this.map; } }
  class Marker extends Overlay { constructor(o) { super(o); stats.markers++; } getPosition() { return ll(this.opts.position); }
    svg(r) { const [x, y] = this.map.project(this.getPosition(), r); const c = this.opts.icon?.fillColor || '#f00'; const label = this.opts.label?.text || '';
      return `<g data-title="${(this.opts.title || '').replace(/"/g, '')}"><circle cx="${x}" cy="${y}" r="11" fill="${c}" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y + 4}" fill="#fff" font-size="10" font-weight="900" text-anchor="middle">${label}</text></g>`; } }
  const pathOf = (m, pts, r) => pts.map(p => m.project(ll(p), r).join(',')).join(' ');
  class Polygon extends Overlay { constructor(o) { super(o); stats.polygons++; } svg(r) { return `<polygon points="${pathOf(this.map, this.opts.paths, r)}" fill="${this.opts.fillColor}" fill-opacity="${this.opts.fillOpacity}" stroke="${this.opts.strokeColor}" stroke-width="2"/>`; } }
  class Polyline extends Overlay { constructor(o) { super(o); stats.polylines++; } svg(r) { return `<polyline points="${pathOf(this.map, this.opts.path, r)}" fill="none" stroke="${this.opts.strokeColor}" stroke-width="3" data-kind="polyline"/>`; } }
  class Circle extends Overlay { constructor(o) { super(o); stats.circles++; } getCenter() { return ll(this.opts.center); } svg(r) { const [x, y] = this.map.project(this.getCenter(), r); return `<circle cx="${x}" cy="${y}" r="20" fill="${this.opts.fillColor}" fill-opacity=".3" stroke="${this.opts.strokeColor}"/>`; } }
  window.google = { maps: { Map, Marker, Polygon, Polyline, Circle, LatLng, LatLngBounds, SymbolPath: { CIRCLE: 0 }, event: { trigger() {} } } };
  window.__gmLive = () => [...live].map(o => ({ type: o.constructor.name, title: o.opts.title || '', color: o.opts.fillColor || o.opts.strokeColor, points: (o.opts.paths || o.opts.path || []).length }));
})();
