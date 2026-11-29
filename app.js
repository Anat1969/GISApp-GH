/* שכבות אשדוד: תישאול מידע מרחבי. בלי מסגרת, בלי התחברות, בלי מפתח API. */
(function () {
  'use strict';

  var DATA_URL = 'data/ashdod.geojson';
  var BOUNDARY_URL = 'data/ashdod-boundary.geojson';
  var CENTER = [31.8044, 34.6553]; // מרכז אשדוד, לתצוגה ראשונית בלבד

  var LAYERS = {
    schools:        { label: 'בתי ספר',         color: getCss('--c-school'),   tier: 'primary' },
    kindergartens:  { label: 'גני ילדים',       color: getCss('--c-kinder'),   tier: 'primary' },
    shelters:       { label: 'מקלטים',          color: getCss('--c-shelter'),  tier: 'primary' },
    tall_buildings: { label: 'מבנים 9 קומות ומעלה', color: getCss('--c-building'), tier: 'secondary' }
  };

  var state = { data: null, byLayer: {}, visible: {}, markers: {}, boundary: null, map: null, lastAnswer: null };

  function getCss(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#333';
  }

  function $(sel) { return document.querySelector(sel); }
  function text(el, t) { el.textContent = t; }

  /* ---------- ניווט בין עמודים ---------- */
  function showPage(id) {
    var pages = document.querySelectorAll('.page');
    pages.forEach(function (p) { p.classList.toggle('active', p.id === id); });
    document.querySelectorAll('.nav a').forEach(function (a) {
      a.setAttribute('aria-current', a.dataset.page === id ? 'page' : 'false');
    });
    if (id === 'tools' && state.map) setTimeout(function () { state.map.invalidateSize(); }, 50);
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
      Object.keys(LAYERS).forEach(function (k) { state.byLayer[k] = []; });
      gj.features.forEach(function (f) {
        var k = f.properties.layer;
        if (state.byLayer[k]) state.byLayer[k].push(f);
      });
      Object.keys(LAYERS).forEach(function (k) { state.visible[k] = LAYERS[k].tier === 'primary'; });
      text($('#status'), 'נטען: ' + gj.features.length + ' נקודות');
      return gj;
    });
  }
  function loadBoundary() {
    return fetch(BOUNDARY_URL).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (b) { state.boundary = b; }).catch(function () { state.boundary = null; });
  }

  /* ---------- מפה ---------- */
  function buildMap() {
    var map = L.map('map', { zoomControl: true }).setView(CENTER, 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);
    state.map = map;
    if (state.boundary) {
      L.geoJSON(state.boundary, {
        style: { color: getCss('--black'), weight: 1.5, fill: false, dashArray: '4 4' }
      }).addTo(map);
    }
    Object.keys(LAYERS).forEach(function (k) {
      var group = L.layerGroup();
      (state.byLayer[k] || []).forEach(function (f) {
        var ll = [f.geometry.coordinates[1], f.geometry.coordinates[0]];
        var m = L.circleMarker(ll, {
          radius: k === 'tall_buildings' ? 4 : 6,
          color: LAYERS[k].color, fillColor: LAYERS[k].color, fillOpacity: .85, weight: 1
        });
        m.bindTooltip(f.properties.name + ' (' + LAYERS[k].label + ')', { direction: 'top' });
        group.addLayer(m);
      });
      state.markers[k] = group;
      if (state.visible[k]) group.addTo(map);
    });
    renderLegend();
    setTimeout(function () { map.invalidateSize(); }, 100);
  }

  function setLayerVisible(k, on) {
    state.visible[k] = on;
    var g = state.markers[k];
    if (!g || !state.map) return;
    if (on) g.addTo(state.map); else state.map.removeLayer(g);
    renderLegend();
  }

  function renderLegend() {
    var el = $('#legend');
    el.innerHTML = '';
    Object.keys(LAYERS).forEach(function (k) {
      if (!state.visible[k]) return;
      var row = document.createElement('div');
      var dot = document.createElement('i');
      dot.style.background = LAYERS[k].color;
      var lbl = document.createElement('span');
      lbl.textContent = LAYERS[k].label;
      row.appendChild(dot); row.appendChild(lbl);
      el.appendChild(row);
    });
    if (!el.children.length) el.textContent = 'אין שכבות מוצגות';
  }

  /* ---------- רשימת שכבות ---------- */
  function renderLayerList() {
    var list = $('#layerList');
    list.innerHTML = '';
    Object.keys(LAYERS).forEach(function (k) {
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
      var sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = state.visible[k] ? LAYERS[k].color : '';
      var nm = document.createElement('span'); nm.textContent = LAYERS[k].label;
      var ct = document.createElement('span'); ct.className = 'layer-count';
      ct.textContent = (state.byLayer[k] || []).length;
      row.appendChild(cb); row.appendChild(sw); row.appendChild(nm); row.appendChild(ct);
      list.appendChild(row);
    });
  }

  /* ---------- שאלות ---------- */
  // שאלה נתמכת: "כמה X ברדיוס N מטר מ-Y" / "כמה X בני N קומות ומעלה" / ספירה פשוטה.
  var KEYWORDS = [
    { re: /מקלט/, key: 'shelters' },
    { re: /גן|גני ילדים|מעונ/, key: 'kindergartens' },
    { re: /בית[- ]?ספר|מוסד[ות]* חינוך|מוסדות/, key: 'schools' },
    { re: /מבנ(ה|ים)|בניין|בניינים|קומות/, key: 'tall_buildings' }
  ];

  // מחזיר את השכבות לפי סדר הופעתן בשאלה: הראשונה היא הנשאלת, השנייה היא העוגן.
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
    var answer = { title: '', count: 0, items: [], layerKey: null, source: 'OpenStreetMap, נתוני ליבה לשכבה: ', steps: [] };
    var subject = parsed.layers[0] || null;
    if (!subject) { answer.title = 'לא זיהיתי שכבה בשאלה'; answer.steps.push('נסו: מקלטים, בתי ספר, גני ילדים, מבנים 9 קומות ומעלה.'); return answer; }

    var items = (state.byLayer[subject] || []).slice();
    answer.steps.push('שכבה: ' + LAYERS[subject].label + ', ' + items.length + ' פריטים לפני סינון.');

    if (parsed.levels !== null && subject === 'tall_buildings') {
      items = items.filter(function (f) { return (f.properties.levels || 0) >= parsed.levels; });
      answer.steps.push('סינון: ' + parsed.levels + ' קומות ומעלה, נשארו ' + items.length + '.');
    }

    if (parsed.radius && parsed.nearTarget && parsed.nearTarget !== subject) {
      var anchors = state.byLayer[parsed.nearTarget] || [];
      items = items.filter(function (f) {
        return nearestDistance(f.geometry.coordinates, anchors) <= parsed.radius;
      });
      answer.steps.push('סינון: עד ' + parsed.radius + ' מטר מ' + LAYERS[parsed.nearTarget].label + ', נשארו ' + items.length + '.');
    }

    answer.title = 'נמצאו ' + items.length + ' ' + LAYERS[subject].label;
    answer.count = items.length;
    answer.items = items;
    answer.layerKey = subject;
    answer.source += LAYERS[subject].label + ' מתוך נתוני OSM שנשמרו ב-' + (state.data.meta && state.data.meta.retrieved || 'מועד לא ידוע') + '.';
    return answer;
  }

  /* שאלות מוכנות */
  var PRESETS = {
    shelters_count: function () {
      var s = state.byLayer.shelters || [];
      var sc = state.byLayer.schools || [];
      var kg = state.byLayer.kindergartens || [];
      return {
        title: 'יש ' + s.length + ' מקלטים בעיר (לפי OSM)',
        count: s.length, items: s, layerKey: 'shelters',
        steps: [
          'מקלטים: ' + s.length + '.',
          'בתי ספר בעיר: ' + sc.length + '.',
          'גני ילדים בעיר: ' + kg.length + '.',
          'הנתון מבוסס על תיוג OSM, לא על רשימה רשמית של העירייה.'
        ],
        source: 'OpenStreetMap, תיוג amenity=shelter ו-emergency=shelter.'
      };
    },
    schools_radius: function () {
      var sc = state.byLayer.schools || [];
      var sh = state.byLayer.shelters || [];
      var hits = sc.filter(function (f) { return nearestDistance(f.geometry.coordinates, sh) <= 500; });
      return {
        title: hits.length + ' בתי ספר ברדיוס 500 מ\' ממקלט',
        count: hits.length, items: hits, layerKey: 'schools',
        steps: ['בדיקה: לכל בית ספר, האם יש מקלט במרחק עד 500 מטר.', 'בתי ספר שנבדקו: ' + sc.length + ', מקלטים שנבדקו: ' + sh.length + '.'],
        source: 'OpenStreetMap, חישוב מרחק קו ישר (הברסין).'
      };
    },
    kinder_nearby: function () {
      var kg = state.byLayer.kindergartens || [];
      var sh = state.byLayer.shelters || [];
      var hits = kg.filter(function (f) { return nearestDistance(f.geometry.coordinates, sh) <= 300; });
      return {
        title: hits.length + ' גני ילדים ברדיוס 300 מ\' ממקלט',
        count: hits.length, items: hits, layerKey: 'kindergartens',
        steps: ['בדיקה: לכל גן ילדים, האם יש מקלט במרחק עד 300 מטר.', 'גנים שנבדקו: ' + kg.length + '.'],
        source: 'OpenStreetMap, חישוב מרחק קו ישר (הברסין).'
      };
    }
  };

  function renderAnswer(ans) {
    state.lastAnswer = ans;
    var box = $('#answer');
    box.innerHTML = '';
    var big = document.createElement('p'); big.className = 'big';
    big.textContent = ans.count;
    var t = document.createElement('p'); t.style.margin = '6px 0 10px'; t.style.fontWeight = '600';
    t.textContent = ans.title;
    box.appendChild(big); box.appendChild(t);
    var ol = document.createElement('ol');
    (ans.steps || []).forEach(function (s) { var li = document.createElement('li'); li.textContent = s; ol.appendChild(li); });
    box.appendChild(ol);
    $('#sourceLine').textContent = ans.source || 'OpenStreetMap.';
    highlightOnMap(ans);
  }

  function highlightOnMap(ans) {
    if (!state.map || !ans.layerKey) return;
    if (!state.visible[ans.layerKey]) setLayerVisible(ans.layerKey, true);
    if (state.hl) state.map.removeLayer(state.hl);
    state.hl = L.layerGroup();
    ans.items.slice(0, 500).forEach(function (f) {
      L.circleMarker([f.geometry.coordinates[1], f.geometry.coordinates[0]], {
        radius: 11, color: getCss('--black'), weight: 2, fill: false
      }).addTo(state.hl);
    });
    state.hl.addTo(state.map);
    if (ans.items.length) {
      var b = L.latLngBounds(ans.items.map(function (f) { return [f.geometry.coordinates[1], f.geometry.coordinates[0]]; }));
      state.map.fitBounds(b.pad(0.15), { maxZoom: 15 });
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
      if (!menu.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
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
        if (!fn || !state.data) return;
        var ans = fn();
        renderAnswer(ans);
      });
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
        state.map.setView([hit.lat, hit.lon], 17);
        if (state.addrMarker) state.map.removeLayer(state.addrMarker);
        state.addrMarker = L.marker([hit.lat, hit.lon]).addTo(state.map);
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
