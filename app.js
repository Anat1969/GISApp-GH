/* שכבות אשדוד: תישאול מידע מרחבי. בלי התחברות, בלי מפתח API. */
(function () {
  'use strict';

  var DATA_URL = 'data/ashdod.geojson';
  var BOUNDARY_URL = 'data/ashdod-boundary.geojson';
  var CENTER = [34.6553, 31.8044]; // [lon, lat] של מרכז אשדוד

  /* ---------- שכבות: צבע מסמן סוג, אייקון מסמן את השכבה ---------- */
  var LAYERS = {
    schools:        { label: 'בתי ספר',              color: '#1f6fb2', icon: 'school',   tier: 'primary' },
    kindergartens:  { label: 'גני ילדים',            color: '#2e8b57', icon: 'kinder',   tier: 'primary' },
    shelters:       { label: 'מקלטים',               color: '#b23a1f', icon: 'shelter',  tier: 'primary' },
    tall_buildings: { label: 'מבנים 9 קומות ומעלה',  color: '#6b6b6b', icon: 'tower',    tier: 'secondary' },
    clinics:        { label: 'מרפאות',               color: '#7a3e9d', icon: 'clinic',   tier: 'secondary' },
    pharmacies:     { label: 'בתי מרקחת',            color: '#7a3e9d', icon: 'pharmacy', tier: 'secondary' },
    hospitals:      { label: 'בתי חולים',            color: '#b23a1f', icon: 'hospital', tier: 'secondary' },
    police:         { label: 'משטרה',                color: '#1c1c1c', icon: 'police',   tier: 'secondary' },
    parks:          { label: 'פארקים',               color: '#3c8d4f', icon: 'park',     tier: 'secondary' },
    playgrounds:    { label: 'מתקני משחק',           color: '#d08c1a', icon: 'play',     tier: 'secondary' },
    bus_stops:      { label: 'תחנות אוטובוס',        color: '#1f6fb2', icon: 'bus',      tier: 'secondary' }
  };
  var KEYS = Object.keys(LAYERS);

  /* אייקונים: SVG בסיסי, מצויר בצבע השכבה על רקע לבן */
  var ICON_PATHS = {
    school:   '<path d="M3 9l9-5 9 5-9 5-9-5z"/><path d="M7 11v5c2 2 3 2 5 2s3 0 5-2v-5"/>',
    kinder:   '<circle cx="12" cy="12" r="8"/><path d="M8.5 14c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2"/><circle cx="9.5" cy="10" r=".6"/><circle cx="14.5" cy="10" r=".6"/>',
    shelter:  '<path d="M12 3l7 3v5c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6z"/>',
    tower:    '<rect x="7" y="3" width="10" height="18"/><path d="M10 7h1M13 7h1M10 11h1M13 11h1M10 15h1M13 15h1"/>',
    clinic:   '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>',
    pharmacy: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 15l6-6M10 10l4 4" />',
    hospital: '<path d="M8 3h8v5h5v8h-5v5H8v-5H3V8h5z"/>',
    police:   '<path d="M12 3l8 4v5c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V7z"/><path d="M12 9v6M9 12h6"/>',
    park:     '<path d="M12 3l5 7h-3l4 5H6l4-5H7z"/><path d="M12 15v6"/>',
    play:     '<path d="M4 20h16"/><path d="M7 20V9h6l3 11"/><path d="M13 9h4"/>',
    bus:      '<rect x="5" y="4" width="14" height="13" rx="2"/><path d="M5 11h14M8 20v-3M16 20v-3"/><circle cx="8.5" cy="14" r=".8"/><circle cx="15.5" cy="14" r=".8"/>'
  };

  function iconSvg(key, color) {
    var p = ICON_PATHS[LAYERS[key].icon];
    return '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24">' +
      '<circle cx="12" cy="12" r="11" fill="#ffffff" stroke="' + color + '" stroke-width="1.6"/>' +
      '<g transform="translate(4 4) scale(.67)" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</g></svg>';
  }

  /* ---------- סגנונות מפה: לווין, טופוגרפית, מינימלית, תלת ממד ---------- */
  var BASEMAPS = {
    minimal: { label: 'מינימלי', tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Esri, HERE, Garmin, OpenStreetMap contributors', maxzoom: 16 },
    satellite: { label: 'לווין', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Esri, Maxar, Earthstar Geographics', maxzoom: 19 },
    topo: { label: 'טופוגרפית', tiles: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'],
      attribution: '&copy; OpenStreetMap, SRTM, OpenTopoMap', maxzoom: 17 },
    '3d': { label: 'תלת ממד', tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Esri, HERE, Garmin, OpenStreetMap contributors', maxzoom: 16, pitch: 60, bearing: -15 }
  };

  var state = { data: null, byLayer: {}, visible: {}, map: null, basemap: 'minimal', lastAnswer: null, addrMarker: null, ready: false };

  function $(sel) { return document.querySelector(sel); }
  function text(el, t) { el.textContent = t; }

  /* ---------- ניווט בין עמודים ---------- */
  function showPage(id) {
    document.querySelectorAll('.page').forEach(function (p) { p.classList.toggle('active', p.id === id); });
    document.querySelectorAll('.nav a').forEach(function (a) {
      a.setAttribute('aria-current', a.dataset.page === id ? 'page' : 'false');
    });
    if (id === 'tools' && state.map) setTimeout(function () { state.map.resize(); }, 50);
  }
  function currentHashPage() {
    var h = (location.hash || '#cover').slice(1).split('?')[0];
    return document.getElementById(h) ? h : 'cover';
  }

  /* ---------- מרחק ---------- */
  function haversine(a, b) {
    var R = 6371000, toRad = Math.PI / 180;
    var dLat = (b[1] - a[1]) * toRad, dLon = (b[0] - a[0]) * toRad;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }
  function nearestDistance(pt, list) {
    var best = Infinity;
    for (var i = 0; i < list.length; i++) {
      var d = haversine(pt, list[i].geometry.coordinates);
      if (d < best) best = d;
    }
    return best;
  }

  /* ---------- טעינה ---------- */
  function loadData() {
    return fetch(DATA_URL).then(function (r) {
      if (!r.ok) throw new Error('data ' + r.status);
      return r.json();
    }).then(function (gj) {
      state.data = gj;
      KEYS.forEach(function (k) { state.byLayer[k] = []; });
      gj.features.forEach(function (f) {
        var k = f.properties.layer;
        if (state.byLayer[k]) state.byLayer[k].push(f);
      });
      KEYS.forEach(function (k) { state.visible[k] = LAYERS[k].tier === 'primary'; });
      text($('#status'), 'נטען: ' + gj.features.length + ' נקודות');
      return gj;
    });
  }
  function loadBoundary() {
    return fetch(BOUNDARY_URL).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (b) { state.boundary = b; }).catch(function () { state.boundary = null; });
  }

  /* ---------- מפה (MapLibre GL) ---------- */
  function fc(list) { return { type: 'FeatureCollection', features: list }; }

  // כל מפות הבסיס נטענות יחד, והמעבר ביניהן הוא הצגה/הסתרה: בלי החלפת סגנון.
  function styleFor() {
    var sources = {}, layers = [];
    Object.keys(BASEMAPS).forEach(function (name) {
      var b = BASEMAPS[name];
      sources['base-' + name] = { type: 'raster', tiles: b.tiles, tileSize: 256, maxzoom: b.maxzoom, attribution: b.attribution };
      layers.push({ id: 'base-' + name, type: 'raster', source: 'base-' + name,
        layout: { visibility: name === state.basemap ? 'visible' : 'none' } });
    });
    return { version: 8, sources: sources, layers: layers };
  }

  function addDataLayers(map) {
    map.addSource('places', { type: 'geojson', data: fc(state.data.features) });
    KEYS.forEach(function (k) {
      if (k === 'tall_buildings') return; // מוצג כאייקון ב-2D, וכגוף תלת ממד במצב 3D
      map.addLayer({
        id: 'layer-' + k, type: 'symbol', source: 'places',
        filter: ['==', ['get', 'layer'], k],
        layout: {
          'icon-image': 'icon-' + k, 'icon-size': 1, 'icon-allow-overlap': true,
          visibility: state.visible[k] ? 'visible' : 'none'
        }
      });
    });
    // מבנים: אייקון ב-2D
    map.addLayer({
      id: 'layer-tall_buildings', type: 'symbol', source: 'places',
      filter: ['==', ['get', 'layer'], 'tall_buildings'],
      layout: { 'icon-image': 'icon-tall_buildings', 'icon-size': 1, 'icon-allow-overlap': true,
        visibility: state.visible.tall_buildings ? 'visible' : 'none' }
    });
    // מבנים בתלת ממד: גובה לפי מספר קומות בערך 3 מטר לקומה
    map.addLayer({
      id: 'extrude-tall', type: 'fill-extrusion', source: 'places',
      filter: ['==', ['get', 'layer'], 'tall_buildings'],
      paint: {
        'fill-extrusion-color': '#6b6b6b',
        'fill-extrusion-height': ['*', ['get', 'levels'], 3],
        'fill-extrusion-opacity': 0.85
      },
      layout: { visibility: 'none' }
    });
    map.addSource('hl', { type: 'geojson', data: fc([]) });
    map.addLayer({
      id: 'hl-ring', type: 'circle', source: 'hl',
      paint: { 'circle-radius': 14, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#111111', 'circle-stroke-width': 2 }
    });
  }

  function addIcons(map) {
    var jobs = KEYS.map(function (k) {
      return new Promise(function (resolve) {
        var img = new Image(28, 28);
        img.onload = function () { if (!map.hasImage('icon-' + k)) map.addImage('icon-' + k, img); resolve(); };
        img.onerror = resolve;
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSvg(k, LAYERS[k].color));
      });
    });
    return Promise.all(jobs);
  }

  function buildMap() {
    var map = new maplibregl.Map({
      container: 'map',
      style: styleFor(),
      center: CENTER, zoom: 12.6, pitch: 0, bearing: 0,
      attributionControl: { compact: true }
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');
    state.map = map;
    map.on('load', function () {
      addIcons(map).then(function () {
        if (state.boundary) {
          map.addSource('boundary', { type: 'geojson', data: state.boundary });
          map.addLayer({ id: 'boundary', type: 'line', source: 'boundary',
            paint: { 'line-color': '#111111', 'line-width': 1.5, 'line-dasharray': [2, 2] } });
        }
        addDataLayers(map);
        state.ready = true;
        renderLegend();
      });
    });
    map.on('click', 'layer-schools', onFeatureClick);
    KEYS.forEach(function (k) { map.on('click', 'layer-' + k, onFeatureClick); });
    map.on('mouseenter', 'layer-schools', function () { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'layer-schools', function () { map.getCanvas().style.cursor = ''; });
  }

  function onFeatureClick(e) {
    var f = e.features && e.features[0];
    if (!f) return;
    var layer = LAYERS[f.properties.layer];
    new maplibregl.Popup({ offset: 12 })
      .setLngLat(e.lngLat)
      .setHTML('<strong>' + escapeHtml(f.properties.name) + '</strong><br>' + (layer ? layer.label : '') +
        '<br><small>מקור: ' + escapeHtml(f.properties.source || 'OpenStreetMap') + '</small>')
      .addTo(state.map);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function setLayerVisible(k, on) {
    state.visible[k] = on;
    if (!state.ready) return renderLegend();
    var id = k === 'tall_buildings' ? 'layer-tall_buildings' : 'layer-' + k;
    var show = on && !(k === 'tall_buildings' && state.basemap === '3d');
    if (state.map.getLayer(id)) state.map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none');
    renderLegend();
  }

  /* מעבר בין מפות בסיס: מחליפים סגנון ומחזירים את השכבות */
  function setBasemap(name) {
    if (!BASEMAPS[name] || !state.ready) return;
    state.basemap = name;
    var b = BASEMAPS[name];
    Object.keys(BASEMAPS).forEach(function (n) {
      state.map.setLayoutProperty('base-' + n, 'visibility', n === name ? 'visible' : 'none');
    });
    state.map.easeTo({ pitch: b.pitch || 0, bearing: b.bearing || 0, duration: 600 });
    state.map.triggerRepaint();
    document.querySelectorAll('.basemap-btn').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.basemap === name));
    });
    setExtrusion(name === '3d');
  }

  function setVisibleOnMap(k, on) {
    var id = 'layer-' + k;
    if (state.map.getLayer(id)) state.map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  }
  function setExtrusion(on) {
    if (!state.map || !state.map.getLayer('extrude-tall') || !state.map.getLayer('layer-tall_buildings')) return;
    state.map.setLayoutProperty('extrude-tall', 'visibility', on ? 'visible' : 'none');
    state.map.setLayoutProperty('layer-tall_buildings', 'visibility', on ? 'none' : (state.visible.tall_buildings ? 'visible' : 'none'));
  }

  function renderLegend() {
    var el = $('#legend');
    el.innerHTML = '';
    KEYS.forEach(function (k) {
      if (!state.visible[k]) return;
      var row = document.createElement('div');
      var ic = document.createElement('span');
      ic.className = 'legend-icon';
      ic.innerHTML = iconSvg(k, LAYERS[k].color);
      var lbl = document.createElement('span');
      lbl.textContent = LAYERS[k].label;
      row.appendChild(ic); row.appendChild(lbl);
      el.appendChild(row);
    });
    if (!el.children.length) el.textContent = 'אין שכבות מוצגות';
  }

  /* ---------- רשימת שכבות ---------- */
  function renderLayerList() {
    var list = $('#layerList');
    list.innerHTML = '';
    KEYS.forEach(function (k) {
      var id = 'chk-' + k;
      var row = document.createElement('label');
      row.className = 'layer-item' + (state.visible[k] ? ' on' : '');
      row.htmlFor = id;
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.id = id; cb.checked = !!state.visible[k];
      cb.addEventListener('change', function () {
        setLayerVisible(k, cb.checked);
        row.classList.toggle('on', cb.checked);
      });
      var ic = document.createElement('span'); ic.className = 'legend-icon'; ic.innerHTML = iconSvg(k, LAYERS[k].color);
      var nm = document.createElement('span'); nm.textContent = LAYERS[k].label;
      var ct = document.createElement('span'); ct.className = 'layer-count';
      ct.textContent = (state.byLayer[k] || []).length;
      row.appendChild(cb); row.appendChild(ic); row.appendChild(nm); row.appendChild(ct);
      list.appendChild(row);
    });
  }

  /* ---------- שאלות ---------- */
  var KEYWORDS = [
    { re: /מקלט/, key: 'shelters' },
    { re: /גני ילדים|גן ילדים|גנים|גן\b|מעונ/, key: 'kindergartens' },
    { re: /בית[- ]?ספר|מוסד[ות]* חינוך|מוסדות חינוך|בתי ספר/, key: 'schools' },
    { re: /מבנ(ה|ים)|בניין|בניינים|קומות/, key: 'tall_buildings' },
    { re: /מרפאה|מרפאות|מרפאו|קופ[תה]/, key: 'clinics' },
    { re: /בית מרקחת|בתי מרקחת|בתי-מרקחת|רוקחת|רוקח|מרקחת|פארמ/, key: 'pharmacies' },
    { re: /בית חולים|בתי חולים/, key: 'hospitals' },
    { re: /משטרה|תחנת משטרה/, key: 'police' },
    { re: /פארק|פארקים/, key: 'parks' },
    { re: /מתקני משחק|מתקן משחק|שכבת משחק|משחק/, key: 'playgrounds' },
    { re: /תחנ(ה|ות) אוטובוס|אוטובוס|תחנות/, key: 'bus_stops' }
  ];

  // שכבות לפי סדר הופעתן בשאלה: הראשונה היא הנשאלת, השנייה היא העוגן.
  function detectLayers(q) {
    var hits = [];
    KEYWORDS.forEach(function (kw) {
      var m = kw.re.exec(q);
      if (m) hits.push({ key: kw.key, at: m.index });
    });
    hits.sort(function (a, b) { return a.at - b.at; });
    return hits.map(function (h) { return h.key; }).filter(function (k, i, arr) { return arr.indexOf(k) === i; });
  }

  function parseQuestion(raw) {
    var q = (raw || '').trim();
    if (!q) return null;
    var radiusMatch = q.match(/(\d{2,4})\s*מ'?ט?ר?/);
    var levelsMatch = q.match(/(\d{1,2})\s*קומות/);
    var layers = detectLayers(q);
    var nearTarget = null;
    if (/ברדיוס|ליד|בתוך|עד/.test(q) && radiusMatch) {
      var tail = q.slice(radiusMatch.index + radiusMatch[0].length);
      var t = detectLayers(tail);
      if (t.length) nearTarget = t[0];
    }
    return { raw: q, layers: layers, radius: radiusMatch ? parseInt(radiusMatch[1], 10) : null,
      levels: levelsMatch ? parseInt(levelsMatch[1], 10) : null, nearTarget: nearTarget };
  }

  function runQuery(parsed) {
    if (!parsed || !state.data) return null;
    var answer = { title: '', count: 0, items: [], layerKey: null, source: '', steps: [] };
    var subject = parsed.layers[0] || null;
    if (!subject) {
      answer.title = 'לא זיהיתי שכבה בשאלה';
      answer.steps.push('נסו: מקלטים, בתי ספר, גני ילדים, תחנות אוטובוס, פארקים, מבנים 9 קומות ומעלה.');
      return answer;
    }
    var items = (state.byLayer[subject] || []).slice();
    answer.steps.push('שכבה: ' + LAYERS[subject].label + ', ' + items.length + ' פריטים לפני סינון.');

    if (parsed.levels !== null && subject === 'tall_buildings') {
      items = items.filter(function (f) { return (f.properties.levels || 0) >= parsed.levels; });
      answer.steps.push('סינון: ' + parsed.levels + ' קומות ומעלה, נשארו ' + items.length + '.');
    }
    if (parsed.radius && parsed.nearTarget && parsed.nearTarget !== subject) {
      var anchors = state.byLayer[parsed.nearTarget] || [];
      items = items.filter(function (f) { return nearestDistance(f.geometry.coordinates, anchors) <= parsed.radius; });
      answer.steps.push('סינון: עד ' + parsed.radius + ' מטר מ' + LAYERS[parsed.nearTarget].label + ', נשארו ' + items.length + '.');
    }
    answer.title = 'נמצאו ' + items.length + ' ' + LAYERS[subject].label;
    answer.count = items.length;
    answer.items = items;
    answer.layerKey = subject;
    answer.source = 'OpenStreetMap, ' + LAYERS[subject].label + ', נשמר ב-' + ((state.data.meta && state.data.meta.retrieved) || 'מועד לא ידוע') + '.';
    return answer;
  }

  var PRESETS = {
    shelters_count: function () {
      var s = state.byLayer.shelters || [], sc = state.byLayer.schools || [], kg = state.byLayer.kindergartens || [];
      return {
        title: 'יש ' + s.length + ' מקלטים בעיר (לפי OSM)', count: s.length, items: s, layerKey: 'shelters',
        steps: ['מקלטים: ' + s.length + '.', 'בתי ספר בעיר: ' + sc.length + '.', 'גני ילדים בעיר: ' + kg.length + '.',
          'הנתון מבוסס על תיוג OSM, לא על רשימה רשמית של העירייה.'],
        source: 'OpenStreetMap, תיוג amenity=shelter ו-emergency=shelter.'
      };
    },
    schools_radius: function () {
      var sc = state.byLayer.schools || [], sh = state.byLayer.shelters || [];
      var hits = sc.filter(function (f) { return nearestDistance(f.geometry.coordinates, sh) <= 500; });
      return {
        title: hits.length + ' בתי ספר ברדיוס 500 מ\' ממקלט', count: hits.length, items: hits, layerKey: 'schools',
        steps: ['בדיקה: לכל בית ספר, האם יש מקלט במרחק עד 500 מטר.', 'בתי ספר שנבדקו: ' + sc.length + ', מקלטים שנבדקו: ' + sh.length + '.'],
        source: 'OpenStreetMap, חישוב מרחק קו ישר (הברסין).'
      };
    },
    kinder_nearby: function () {
      var kg = state.byLayer.kindergartens || [], sh = state.byLayer.shelters || [];
      var hits = kg.filter(function (f) { return nearestDistance(f.geometry.coordinates, sh) <= 300; });
      return {
        title: hits.length + ' גני ילדים ברדיוס 300 מ\' ממקלט', count: hits.length, items: hits, layerKey: 'kindergartens',
        steps: ['בדיקה: לכל גן ילדים, האם יש מקלט במרחק עד 300 מטר.', 'גנים שנבדקו: ' + kg.length + '.'],
        source: 'OpenStreetMap, חישוב מרחק קו ישר (הברסין).'
      };
    }
  };

  function renderAnswer(ans) {
    state.lastAnswer = ans;
    var box = $('#answer');
    box.innerHTML = '';
    var big = document.createElement('p'); big.className = 'big'; big.textContent = ans.count;
    var t = document.createElement('p'); t.style.margin = '6px 0 10px'; t.style.fontWeight = '600'; t.textContent = ans.title;
    box.appendChild(big); box.appendChild(t);
    var ol = document.createElement('ol');
    (ans.steps || []).forEach(function (s) { var li = document.createElement('li'); li.textContent = s; ol.appendChild(li); });
    box.appendChild(ol);
    $('#sourceLine').textContent = ans.source || 'OpenStreetMap.';
    highlightOnMap(ans);
  }

  function highlightOnMap(ans) {
    if (!state.ready || !ans.layerKey || !state.map.getSource('hl')) return;
    if (!state.visible[ans.layerKey]) setLayerVisible(ans.layerKey, true);
    var feats = ans.items.map(function (f) { return f; });
    state.map.getSource('hl').setData(fc(feats));
    if (feats.length) {
      var lons = feats.map(function (f) { return f.geometry.coordinates[0]; });
      var lats = feats.map(function (f) { return f.geometry.coordinates[1]; });
      state.map.fitBounds([[Math.min.apply(null, lons), Math.min.apply(null, lats)], [Math.max.apply(null, lons), Math.max.apply(null, lats)]],
        { padding: 60, maxZoom: 15, duration: 800 });
    }
  }

  function ask(raw) {
    var p = parseQuestion(raw);
    var ans = runQuery(p);
    if (!ans) return;
    renderAnswer(ans);
    history.replaceState(null, '', '#tools?q=' + encodeURIComponent(raw));
  }

  /* ---------- כתובת (Nominatim, חינמי) ---------- */
  function searchAddress(q) {
    var url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=il&q=' +
      encodeURIComponent(q + ', אשדוד');
    return fetch(url, { headers: { 'Accept-Language': 'he' } }).then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res.length) return null;
        return { lat: parseFloat(res[0].lat), lon: parseFloat(res[0].lon), name: res[0].display_name };
      });
  }

  /* ---------- תפריט לוגו ---------- */
  function setupMenu() {
    var btn = $('#aiMenuBtn'), menu = $('#aiMenu');
    btn.addEventListener('click', function () {
      var open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target) && !btn.contains(e.target)) {
        menu.hidden = true; btn.setAttribute('aria-expanded', 'false');
      }
    });
    menu.addEventListener('click', function (e) {
      var a = e.target.dataset.action;
      if (!a) return;
      menu.hidden = true;
      if (a === 'reset') { $('#answer').innerHTML = '<p class="muted">שאלה שתישאל תופיע כאן.</p>'; history.replaceState(null, '', '#tools'); }
      if (a === 'export') exportCsv();
      if (a === 'share') copyLink();
      if (a === 'about') location.hash = '#intro';
    });
  }

  function exportCsv() {
    var ans = state.lastAnswer;
    if (!ans || !ans.items.length) { alert('אין תוצאות לייצוא. שאלו שאלה תחילה.'); return; }
    var rows = [['שכבה', 'שם', 'אורך', 'רוחב', 'מקור']];
    ans.items.forEach(function (f) {
      rows.push([LAYERS[ans.layerKey].label, f.properties.name, f.geometry.coordinates[0], f.geometry.coordinates[1], f.properties.source]);
    });
    var csv = '﻿' + rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'ashdod-results.csv';
    a.click();
  }

  function copyLink() {
    var url = location.href;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { alert('הקישור הועתק'); });
    else prompt('העתיקו את הקישור', url);
  }

  /* ---------- אתחול ---------- */
  function init() {
    window.addEventListener('hashchange', function () { showPage(currentHashPage()); });
    showPage(currentHashPage());
    setupMenu();

    $('#queryForm').addEventListener('submit', function (e) {
      e.preventDefault();
      ask($('#queryInput').value);
    });
    document.querySelectorAll('.preset').forEach(function (b) {
      b.addEventListener('click', function () {
        var fn = PRESETS[b.dataset.q];
        if (fn && state.data) renderAnswer(fn());
      });
    });
    document.querySelectorAll('.basemap-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { setBasemap(btn.dataset.basemap); });
    });

    $('#addrForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var q = $('#addrInput').value.trim();
      var res = $('#addrResult');
      if (!q || !state.map) return;
      text(res, 'מחפש...');
      searchAddress(q).then(function (hit) {
        if (!hit) { text(res, 'לא נמצאה כתובת באשדוד'); return; }
        text(res, hit.name.split(',').slice(0, 3).join(','));
        state.map.flyTo({ center: [hit.lon, hit.lat], zoom: 17 });
        if (state.addrMarker) state.addrMarker.remove();
        state.addrMarker = new maplibregl.Marker({ color: '#111111' }).setLngLat([hit.lon, hit.lat]).addTo(state.map);
      }).catch(function () { text(res, 'החיפוש נכשל, נסו שוב'); });
    });

    Promise.all([loadData(), loadBoundary()]).then(function () {
      renderLayerList();
      buildMap();
      var m = (location.hash.match(/q=([^&]+)/) || [])[1];
      if (m) { $('#queryInput').value = decodeURIComponent(m); ask(decodeURIComponent(m)); }
    }).catch(function (err) {
      text($('#status'), 'שגיאה בטעינת הנתונים');
      console.error(err);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
