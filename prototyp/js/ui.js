// PLANX RTS-Prototyp — Oberfläche, Eingabe und Spielschleife.
var PX = window.PX = window.PX || {};

PX.UI = (function () {
  var R = PX.RULES, S = PX.Sim;
  var RES_LABEL = { legierungen: 'Legierungen', bauteile: 'Bauteile', erze: 'Erze', resonanzkristalle: 'Kristalle', heliokeramik: 'Heliokeramik' };
  var CAT_LABEL = { Infanterie: 'Infanterie', 'Unterstützung': 'Unterstützung', Fahrzeug: 'Fahrzeug', Mech: 'Mech', Luft: 'Luft' };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmtTime(t) { var m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }
  function costHtml(cost, p) {
    return Object.keys(cost).map(function (k) {
      var lack = p && (p.stock[k] || 0) < cost[k];
      return '<span class="cost ' + k + (lack ? ' lack' : '') + '">' + cost[k] + ' ' + RES_LABEL[k] + '</span>';
    }).join(' ');
  }

  function Game(opts) {
    var self = this;
    this.pid = 0;
    this.game = S.createGame({ seed: opts.seed, difficulty: opts.difficulty, aiIncome: true });
    this.game.players[1].ai = PX.AI.create(this.game, 1);
    this.canvas = $('view');
    this.renderer = null;
    // 3D-Darstellung (Babylon.js), sonst die isometrische 2D-Darstellung als Rückfall
    if (!opts.flat && PX.Render3D && PX.Render3D.supported()) {
      try { this.renderer = new PX.Render3D.Renderer(this.canvas, $('minimap'), this.game); } catch (err) { console.warn('3D nicht verfügbar, nutze 2D', err); this.renderer = null; }
    }
    if (!this.renderer) {
      // ein Canvas mit WebGL-Kontext kann keinen 2D-Kontext mehr liefern: frisch ersetzen
      var fresh = this.canvas.cloneNode(false);
      this.canvas.parentNode.replaceChild(fresh, this.canvas);
      this.canvas = fresh;
      this.renderer = new PX.Render.Renderer(this.canvas, $('minimap'), this.game);
    }
    this.selection = []; this.groups = {};
    this.placing = null; this.buildMenu = false; this.attackArmed = false;
    this.drag = null; this.mouse = null; this.hover = null; this.pings = []; this.keys = {};
    this.speed = 1; this.paused = false; this.lastMsg = 0; this.lastAlert = null;
    this.acc = 0; this.last = performance.now(); this.cardKey = ''; this.infoKey = ''; this.fogTimer = 0;
    this.resize();
    this.renderer.cam.zoom = 1;
    var start = this.game.starts[this.pid];
    this.renderer.centerOn(start.x + 3, start.y - 2);
    this.bind();
    this.updateTop();
    this.log('Landung auf Boreas (Haven-System) abgeschlossen. Basiskern steht, die Pioniere warten auf Bauaufträge.', 'good');
    this.log('Erster Schritt: Pioniere wählen → Bauen (B) → Energieanlage (E).', 'info');
    requestAnimationFrame(function loop(now) { self.frame(now); if (!self.dead) requestAnimationFrame(loop); });
  }

  Game.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(200, Math.floor(r.width));
    this.canvas.height = Math.max(200, Math.floor(r.height));
    this.renderer.clampCam();
  };

  // ---------- Schleife ----------
  Game.prototype.frame = function (now) {
    var dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    var g = this.game;
    this.scroll(dt);
    if (!this.paused && g.winner == null) {
      this.acc += dt * this.speed;
      var stepDt = 1 / 30, n = 0;
      while (this.acc >= stepDt && n++ < 8) { S.step(g, stepDt); this.acc -= stepDt; }
      if (n >= 8) this.acc = 0;
    }
    this.selection = this.selection.filter(function (e) { return e.hp > 0 && g.byId.has(e.id); });
    this.pings.forEach(function (p) { p.life -= dt; });
    this.pings = this.pings.filter(function (p) { return p.life > 0; });
    this.fogTimer -= dt;
    if (this.fogTimer <= 0) { this.fogTimer = 0.1; this.renderer.updateFog(this.pid); }
    this.readMessages();
    this.renderer.render(this);
    this.renderer.renderMinimap(this.pid, this.pings.filter(function (p) { return p.mini; }));
    this.updateTop();
    this.updatePanels();
    if (g.winner != null && !this.ended) this.end();
  };

  Game.prototype.scroll = function (dt) {
    var sp = 900 * dt, k = this.keys, m = this.mouse, dx = 0, dy = 0;
    var edge = 14;
    if (k.ArrowLeft || (m && m.inside && m.x < edge)) dx -= sp;
    if (k.ArrowRight || (m && m.inside && m.x > this.canvas.width - edge)) dx += sp;
    if (k.ArrowUp || (m && m.inside && m.y < edge)) dy -= sp;
    if (k.ArrowDown || (m && m.inside && m.y > this.canvas.height - edge)) dy += sp;
    if (dx || dy) this.renderer.panBy(dx, dy);
  };

  Game.prototype.readMessages = function () {
    var g = this.game, self = this;
    while (this.lastMsg < g.messages.length) {
      var m = g.messages[this.lastMsg++];
      if (m.owner !== this.pid) continue;
      this.log(m.text, m.kind, m.x, m.y);
      if (m.kind === 'danger' && m.x != null) {
        this.lastAlert = { x: m.x, y: m.y };
        this.pings.push({ x: m.x, y: m.y, life: 3, max: 3, color: '#ff6b6b', mini: true });
      }
    }
    // Zeiger zurücksetzen, wenn die Simulation alte Meldungen verworfen hat
    if (this.lastMsg > g.messages.length) this.lastMsg = g.messages.length;
    void self;
  };

  Game.prototype.log = function (text, kind, x, y) {
    var box = $('log'), self = this;
    var row = el('div', 'msg ' + (kind || 'info'), esc(text));
    if (x != null) { row.classList.add('link'); row.title = 'Klicken: Kamera springt zum Ort'; row.onclick = function () { self.renderer.centerOn(x, y); }; }
    box.appendChild(row);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(function () { row.classList.add('old'); }, 7000);
    setTimeout(function () { if (row.parentNode) row.parentNode.removeChild(row); }, 20000);
  };

  // ---------- Kopfzeile ----------
  Game.prototype.updateTop = function () {
    var p = this.game.players[this.pid];
    var keys = ['legierungen', 'bauteile', 'erze', 'resonanzkristalle'];
    if (p.faction === 'heliopathen') keys.push('heliokeramik');
    var html = keys.map(function (k) {
      var r = p.rate[k] || 0, full = p.stock[k] >= p.cap - 0.5;
      return '<div class="res ' + k + (full ? ' full' : '') + '" title="' + RES_LABEL[k] + ': Bestand / Lagergrenze ' + p.cap + ' · Änderung pro Minute"><b>' + Math.floor(p.stock[k]) + '</b><span>' + RES_LABEL[k] + (full ? ' · voll' : '') + '</span><i>' + (r >= 0 ? '+' : '') + Math.round(r) + '/min</i></div>';
    }).join('');
    var deficit = p.energyDemand > p.energyProd;
    html += '<div class="res energy' + (deficit ? ' bad' : '') + '" title="Energie: Erzeugung / Bedarf der angeschlossenen Gebäude. Landereaktor liefert 10."><b>' + p.energyProd + ' / ' + p.energyDemand + '</b><span>Energie' + (deficit ? ' · ' + Math.round(p.eff * 100) + ' %' : '') + '</span><i>frei ' + (p.energyProd - p.energyDemand) + '</i></div>';
    var sfull = p.supplyUsed >= p.supplyCap;
    html += '<div class="res supply' + (sfull ? ' bad' : '') + '" title="Versorgung: belegt / verfügbar. Habitatversorgung erhöht die Grenze."><b>' + p.supplyUsed + ' / ' + p.supplyCap + '</b><span>Versorgung</span><i>Stufe ' + p.tech + '</i></div>';
    var drop = Math.ceil(p.dropTimer);
    html += '<div class="res" title="Nächster orbitaler Nachschub"><b>' + fmtTime(drop) + '</b><span>Nachschub</span><i>Orbit</i></div>';
    if (this.topHtml !== html) { $('resources').innerHTML = html; this.topHtml = html; }
    $('clock').textContent = fmtTime(this.game.t) + (this.paused ? ' · Pause' : this.speed !== 1 ? ' · ' + this.speed + '×' : '');
  };

  // ---------- Auswahl und Panels ----------
  Game.prototype.myUnits = function () { var pid = this.pid; return this.selection.filter(function (e) { return e.kind === 'unit' && e.owner === pid; }); };
  Game.prototype.select = function (list, add) {
    if (add) { var ids = new Set(this.selection.map(function (e) { return e.id; })); list.forEach(function (e) { if (!ids.has(e.id)) this.selection.push(e); }, this); }
    else this.selection = list.slice();
    this.buildMenu = false; this.placing = null; this.attackArmed = false;
    this.cardKey = '';
  };

  Game.prototype.updatePanels = function () {
    var sel = this.selection, g = this.game, p = g.players[this.pid];
    // Inhalt nur neu aufbauen, wenn sich etwas Sichtbares geändert hat
    var key = sel.map(function (e) {
      return e.id + ':' + Math.ceil(e.hp / e.maxHp * 50) + ':' + (e.state || '') + ':' + (e.block || '') + ':' + (e.queue ? e.queue.map(function (q) { return q.unit + Math.floor(q.t / q.total * 20); }).join(',') : '') + ':' + (e.research ? Math.floor(e.research.t) : '') + ':' + (e.order ? e.order.type : '') + ':' + (e.progress ? Math.floor(e.progress * 40) : '');
    }).join('|') + '#' + p.tech;
    if (key !== this.infoKey) { this.infoKey = key; this.renderInfo(); }
    var ck = sel.map(function (e) { return e.id + (e.state || ''); }).join(',') + '|' + this.buildMenu + '|' + p.tech + '|' + Math.floor(p.stock.legierungen / 10) + Math.floor(p.stock.bauteile / 10) + Math.floor(p.stock.resonanzkristalle / 10) + '|' + g.entities.filter(function (e) { return e.kind === 'building' && e.owner === p.id && e.state === 'betrieb'; }).length + '|' + sel.map(function (e) { return e.queue ? e.queue.length : ''; }).join('') + '|' + sel.map(function (e) { return e.research ? 1 : 0; }).join('');
    if (ck !== this.cardKey) { this.cardKey = ck; this.renderCard(); }
  };

  Game.prototype.renderInfo = function () {
    var box = $('info'), sel = this.selection, g = this.game, self = this, pid = this.pid;
    box.innerHTML = '';
    if (!sel.length) {
      box.innerHTML = '<div class="hint"><b>Nichts ausgewählt.</b><br>Linksklick wählt, Ziehen wählt mehrere, Rechtsklick befiehlt.<br>F1 zeigt alle Tasten.</div>';
      return;
    }
    if (sel.length > 1) {
      var counts = {};
      sel.forEach(function (e) { var k = e.kind === 'unit' ? e.type : e.type; counts[k] = counts[k] || { n: 0, e: e }; counts[k].n++; });
      var wrap = el('div', 'multi');
      Object.keys(counts).forEach(function (k) {
        var c = counts[k], e = c.e;
        var nm = e.kind === 'unit' ? e.def.name : S.bName(g, e.owner, e.type);
        var hp = sel.filter(function (x) { return x.type === k; }).reduce(function (s, x) { return s + x.hp / x.maxHp; }, 0) / c.n;
        var b = el('button', 'chip', '<b>' + c.n + '×</b> ' + esc(nm) + '<span class="bar"><span style="width:' + Math.round(hp * 100) + '%"></span></span>');
        b.title = 'Nur diese Art auswählen';
        b.onclick = function () { self.select(sel.filter(function (x) { return x.type === k; })); };
        wrap.appendChild(b);
      });
      box.appendChild(el('div', 'title', sel.length + ' ausgewählt'));
      box.appendChild(wrap);
      return;
    }
    var e = sel[0], own = e.owner === pid, pl = g.players[e.owner];
    var head = el('div', 'title');
    if (e.kind === 'unit') {
      var d = e.def;
      head.innerHTML = esc(d.name) + ' <small style="color:' + pl.color + '">' + esc(pl.name) + '</small>';
      box.appendChild(head);
      box.appendChild(el('div', 'sub', esc(CAT_LABEL[d.category] || d.category) + ' · Stufe ' + d.tier + ' · ' + esc(d.role)));
      box.appendChild(hpBar(e));
      var stats = [['Struktur', Math.ceil(e.hp) + ' / ' + e.maxHp]];
      if (d.dps) stats.push(['Schaden', d.dps + '/s'], ['Reichweite', d.range], ['Ziele', d.hits === 'beide' ? 'Boden und Luft' : d.hits === 'luft' ? 'Luft' : 'Boden']);
      stats.push(['Tempo', d.speed], ['Sicht', d.sight], ['Versorgung', d.supply]);
      if (d.aura) stats.push(['Führung', '+' + Math.round((d.aura.damage - 1) * 100) + ' % Schaden im Umkreis ' + d.aura.radius]);
      if (d.splash) stats.push(['Flächenwirkung', d.splash]);
      box.appendChild(statGrid(stats));
      if (own) box.appendChild(el('div', 'state', 'Auftrag: ' + orderLabel(e, g)));
      box.appendChild(el('p', 'desc', esc(d.description)));
      var ab = el('div', 'abilities');
      d.abilities.forEach(function (a) { ab.appendChild(el('div', 'ability', '<b>' + esc(a.name) + '</b> ' + esc(a.effect) + ' <em>(Fähigkeit im Prototyp noch nicht aktiv)</em>')); });
      box.appendChild(ab);
    } else {
      var bd = e.def;
      head.innerHTML = esc(S.bName(g, e.owner, e.type)) + ' <small style="color:' + pl.color + '">' + esc(pl.name) + '</small>';
      box.appendChild(head);
      box.appendChild(el('div', 'sub', esc(bd.name) + ' · Stufe ' + bd.tier + ' · ' + esc(bd.role)));
      box.appendChild(hpBar(e));
      if (own) {
        var steps = ['bauplatz', 'fundament', 'montage', 'anschluss', 'betrieb'];
        var cur = steps.indexOf(e.state);
        var st = el('div', 'steps');
        steps.forEach(function (s, i) { st.appendChild(el('span', i < cur ? 'done' : i === cur ? 'cur' : '', S.STATE_LABEL[s])); });
        box.appendChild(st);
        if (e.block) box.appendChild(el('div', 'block', '⚠ ' + esc(e.block)));
        var stats2 = [['Struktur', Math.ceil(e.hp) + ' / ' + e.maxHp], ['Energie', bd.energy < 0 ? '+' + (-bd.energy) + ' Erzeugung' : bd.energy + ' Bedarf']];
        if (bd.supply) stats2.push(['Versorgung', '+' + bd.supply]);
        if (bd.storage) stats2.push(['Lager', '+' + bd.storage]);
        if (bd.extractRate) {
          var left = e.deposits.reduce(function (s, i) { return s + g.amount[i]; }, 0);
          stats2.push(['Förderung', bd.extractRate + ' Erze/s bzw. ' + (bd.extractRate * R.CRYSTAL_RATE).toFixed(1) + ' Kristalle/s'], ['Vorrat in Reichweite', Math.round(left)]);
        }
        if (bd.smeltRate) stats2.push(['Verhüttung', '2 Erze → 1 Legierung, ' + bd.smeltRate + '/s']);
        if (bd.partsRate) stats2.push(['Bauteile', 'im Leerlauf 2 Legierungen → 1 Bauteil bis ' + R.PARTS_BUFFER]);
        if (e.state !== 'betrieb') stats2.push(['Bauzeit', bd.buildTime + ' s mit einem Trupp']);
        box.appendChild(statGrid(stats2));
        if (e.queue.length) {
          var q = el('div', 'queue');
          e.queue.forEach(function (it, i) {
            var u = S.unitDefs[it.unit];
            var b = el('button', 'qitem', esc(u.name) + (i === 0 ? ' <span class="bar"><span style="width:' + Math.round(it.t / it.total * 100) + '%"></span></span>' : ''));
            b.title = 'Klicken: Auftrag abbrechen, Kosten zurück';
            b.onclick = function () { S.cancelQueue(g, e, i); self.infoKey = ''; };
            q.appendChild(b);
          });
          box.appendChild(q);
        }
        if (e.research) box.appendChild(el('div', 'state', 'Forschung: ' + R.TECH[e.research.level].name + ' · ' + Math.floor(e.research.t / e.research.total * 100) + ' %'));
      }
      box.appendChild(el('p', 'desc', esc(bd.role) + '.'));
    }
  };
  function hpBar(e) {
    var f = Math.max(0, e.hp / e.maxHp);
    return el('div', 'hp', '<span style="width:' + Math.round(f * 100) + '%;background:' + (f > 0.6 ? '#62e07e' : f > 0.3 ? '#f3d35a' : '#ff5d5d') + '"></span>');
  }
  function statGrid(rows) { return el('dl', 'stats', rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('')); }
  function orderLabel(u, g) {
    var o = u.order;
    if (o.type === 'build') { var b = g.byId.get(o.target); return b ? (b.state === 'betrieb' ? 'Repariert ' : 'Baut ') + S.bName(g, b.owner, b.type) : 'Bauauftrag'; }
    if (u.target) return 'Kämpft';
    return { idle: 'Bereit', move: 'Bewegt sich', amove: 'Angriffsbewegung', attack: 'Greift an', hold: 'Hält Position' }[o.type] || o.type;
  }

  // ---------- Befehlskarte ----------
  Game.prototype.cardButtons = function () {
    var sel = this.selection, g = this.game, pid = this.pid, p = g.players[pid], self = this, out = [];
    var mine = sel.filter(function (e) { return e.owner === pid; });
    if (!mine.length) return out;
    var units = mine.filter(function (e) { return e.kind === 'unit'; });
    var builders = units.filter(function (u) { return u.def.build; });
    if (units.length) {
      if (this.buildMenu && builders.length) {
        R.BUILD_MENU.forEach(function (id) {
          var def = S.buildingDefs[id], miss = S.missingRequirements(g, pid, id);
          var afford = Object.keys(def.cost).every(function (k) { return p.stock[k] >= def.cost[k]; });
          out.push({
            key: R.BUILD_HOTKEYS[id], label: S.bName(g, pid, id), cost: def.cost,
            disabled: miss.length ? 'Benötigt: ' + miss.join(', ') : !afford ? 'Nicht genug Material' : '',
            tip: '<b>' + esc(S.bName(g, pid, id)) + '</b> <small>(' + esc(def.name) + ')</small><br>' + esc(def.role) + '<br>' + costHtml(def.cost, p) +
              '<br>Energie: ' + (def.energy < 0 ? '+' + (-def.energy) : def.energy) + ' · Bauzeit ' + def.buildTime + ' s' +
              (def.needs === 'ice' ? '<br>Muss höchstens 5 Felder neben Eis stehen.' : def.needs === 'deposit' ? '<br>Muss an einer Erz- oder Kristallader stehen.' : '') +
              (miss.length ? '<br><span class="lack">Benötigt: ' + esc(miss.join(', ')) + '</span>' : ''),
            act: function () { self.placing = id; self.buildMenu = true; self.cardKey = ''; }
          });
        });
        out.push({ key: 'Escape', label: 'Zurück', act: function () { self.buildMenu = false; self.placing = null; self.cardKey = ''; } });
        return out;
      }
      if (builders.length) out.push({ key: 'B', label: 'Bauen …', tip: 'Gebäude der Basiskette planen', act: function () { self.buildMenu = true; self.cardKey = ''; } });
      if (units.some(function (u) { return u.def.dps; })) out.push({ key: 'A', label: 'Angriff', tip: 'Angriffsbewegung: Ziel anklicken. Einheiten bekämpfen alles auf dem Weg.', act: function () { self.attackArmed = true; } });
      out.push({ key: 'S', label: 'Stopp', tip: 'Aktuellen Auftrag beenden', act: function () { S.orderStop(g, self.myUnits()); } });
      out.push({ key: 'H', label: 'Halten', tip: 'Position halten und nur in Reichweite feuern', act: function () { S.orderHold(g, self.myUnits()); } });
      return out;
    }
    var b = mine[0];
    if (mine.length === 1 && b.state !== 'betrieb' && b.state !== 'anschluss') {
      out.push({ key: 'X', label: 'Abbrechen', tip: b.progress === 0 ? 'Bauauftrag abbrechen: volle Rückerstattung' : 'Bau abbrechen: die Hälfte des Materials wird geborgen', act: function () { S.cancelBuilding(g, b); self.selection = []; } });
      return out;
    }
    var opts = S.trainOptions(g, b);
    opts.forEach(function (id, i) {
      var d = S.unitDefs[id], why = S.trainBlock(g, b, id);
      out.push({
        key: R.UNIT_HOTKEYS[i], label: d.name, cost: d.cost, disabled: why,
        tip: '<b>' + esc(d.name) + '</b> · ' + esc(CAT_LABEL[d.category] || d.category) + ' · Stufe ' + d.tier + '<br>' + esc(d.role) + '<br>' + costHtml(d.cost, p) + ' · Versorgung ' + d.supply + ' · ' + d.trainTime + ' s<br><i>Stärke:</i> ' + esc(d.strengths) + '<br><i>Schwäche:</i> ' + esc(d.weaknesses) + (why ? '<br><span class="lack">' + esc(why) + '</span>' : ''),
        act: function () {
          mine.filter(function (x) { return x.type === b.type; }).sort(function (x, y) { return x.queue.length - y.queue.length; }).slice(0, 1).forEach(function (x) {
            var r = S.queueUnit(g, x, id); if (!r.ok) self.log(r.reason, 'warn');
          });
        }
      });
    });
    if (b.def.research) {
      var lvl = p.tech + 1, tech = R.TECH[lvl], why = S.researchBlock(g, b);
      if (tech) out.push({
        key: 'Q', label: tech.name, cost: tech.cost, disabled: why,
        tip: '<b>' + tech.name + '</b><br>Schaltet Einheiten der Stufe ' + lvl + ' frei.<br>' + costHtml(tech.cost, p) + ' · ' + tech.seconds + ' s' + (why ? '<br><span class="lack">' + esc(why) + '</span>' : ''),
        act: function () { var r = S.startResearch(g, b); if (!r.ok) self.log(r.reason, 'warn'); }
      });
      else out.push({ key: '', label: 'Alle Stufen erforscht', disabled: 'Stufe 4 und 5 folgen mit Raumhafen und Werft', act: function () {} });
    }
    return out;
  };

  Game.prototype.renderCard = function () {
    var box = $('commands'), self = this;
    box.innerHTML = '';
    this.card = this.cardButtons();
    this.card.forEach(function (c) {
      var b = el('button', 'cmd' + (c.disabled ? ' disabled' : ''));
      b.innerHTML = '<span class="label">' + esc(c.label) + '</span>' + (c.key ? '<kbd>' + (c.key === 'Escape' ? 'Esc' : c.key) + '</kbd>' : '') +
        (c.cost ? '<span class="mini">' + Object.keys(c.cost).map(function (k) { return '<i class="' + k + '">' + c.cost[k] + '</i>'; }).join('') + '</span>' : '');
      b.onclick = function () { if (c.disabled) { self.log(c.disabled, 'warn'); return; } c.act(); self.cardKey = ''; self.infoKey = ''; };
      b.onmouseenter = function (ev) { if (c.tip || c.disabled) self.showTip(c.tip || esc(c.disabled), ev); };
      b.onmouseleave = function () { self.hideTip(); };
      box.appendChild(b);
    });
  };
  Game.prototype.showTip = function (html, ev) {
    var t = $('tooltip'); t.innerHTML = html; t.style.display = 'block';
    var r = ev.currentTarget.getBoundingClientRect();
    t.style.left = Math.min(window.innerWidth - 330, r.left) + 'px';
    t.style.top = (r.top - t.offsetHeight - 8) + 'px';
  };
  Game.prototype.hideTip = function () { $('tooltip').style.display = 'none'; };

  // ---------- Eingabe ----------
  Game.prototype.entityAt = function (wx, wy) {
    var g = this.game, pid = this.pid, best = null, bd = Infinity;
    g.entities.forEach(function (e) {
      if (e.kind === 'unit') {
        if (e.owner !== pid && !S.visibleTo(g, pid, e)) return;
        var oy = e.def.air ? -0.25 : 0;
        var d = S.dist(wx, wy, e.x, e.y + oy);
        if (d < e.def.radius + 0.35 && d < bd) { bd = d; best = e; }
      } else {
        if (e.owner !== pid && !e.seenBy[pid]) return;
        if (wx >= e.tx && wx <= e.tx + e.size && wy >= e.ty && wy <= e.ty + e.size && bd > 1) { bd = 1; best = best || e; }
      }
    });
    return best;
  };

  Game.prototype.bind = function () {
    var self = this, cv = this.canvas, g = this.game;
    window.addEventListener('resize', function () { self.resize(); });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cv.addEventListener('mousemove', function (e) {
      var r = cv.getBoundingClientRect();
      self.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, inside: true };
      self.hover = self.renderer.screenToWorld(self.mouse.x, self.mouse.y);
      if (self.drag) {
        self.drag.x1 = self.mouse.x; self.drag.y1 = self.mouse.y;
        if (Math.abs(self.drag.x1 - self.drag.x0) + Math.abs(self.drag.y1 - self.drag.y0) > 6) self.drag.active = true;
      }
      if (self.pan) {
        self.renderer.panBy(self.pan.x - e.clientX, self.pan.y - e.clientY);
        self.pan.x = e.clientX; self.pan.y = e.clientY;
      }
    });
    cv.addEventListener('mouseleave', function () { if (self.mouse) self.mouse.inside = false; });
    cv.addEventListener('mousedown', function (e) {
      var r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
      var w = self.renderer.screenToWorld(sx, sy);
      if (e.button === 1) { e.preventDefault(); self.pan = { x: e.clientX, y: e.clientY }; return; }
      if (e.button === 2) {
        if (self.placing) { self.placing = null; self.cardKey = ''; return; }
        if (self.attackArmed) { self.attackArmed = false; return; }
        self.command(w, e.shiftKey, self.renderer.pick(sx, sy, self.pid));
        return;
      }
      if (e.button !== 0) return;
      if (self.placing) { self.place(e.shiftKey); return; }
      if (self.attackArmed) {
        var units = self.myUnits(), tgt = self.renderer.pick(sx, sy, self.pid);
        if (tgt && tgt.owner !== self.pid) S.orderAttack(g, units, tgt);
        else S.orderMove(g, units, w.x, w.y, true);
        self.pings.push({ x: w.x, y: w.y, life: 0.6, max: 0.6, color: '#ff6b6b' });
        if (!e.shiftKey) self.attackArmed = false;
        return;
      }
      self.drag = { x0: sx, y0: sy, x1: sx, y1: sy, active: false, shift: e.shiftKey };
    });
    window.addEventListener('mouseup', function (e) {
      if (e.button === 1) { self.pan = null; return; }
      if (e.button !== 0 || !self.drag) return;
      var d = self.drag; self.drag = null;
      if (d.active) {
        var x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
        var inside = function (e) { var p = self.renderer.screenPos(e); return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; };
        var inBox = g.entities.filter(function (e) { return e.kind === 'unit' && e.owner === self.pid && inside(e); });
        if (!inBox.length) inBox = g.entities.filter(function (e) { return e.kind === 'building' && e.owner === self.pid && inside(e); }).slice(0, 1);
        // Kampfeinheiten bevorzugen, wenn gemischt
        var combat = inBox.filter(function (u) { return u.kind === 'unit' && !u.def.build; });
        if (combat.length && combat.length < inBox.length && !e.altKey) inBox = combat;
        self.select(inBox, d.shift);
      } else {
        var hit = self.renderer.pick(d.x0, d.y0, self.pid);
        var now = performance.now();
        if (hit && self.lastClick && self.lastClick.id === hit.id && now - self.lastClick.t < 350 && hit.owner === self.pid) {
          self.select(g.entities.filter(function (e) { if (e.type !== hit.type || e.owner !== self.pid) return false; var p = self.renderer.screenPos(e); return p.x >= 0 && p.x <= cv.width && p.y >= 0 && p.y <= cv.height; }));
        } else if (hit) {
          if (d.shift && hit.owner === self.pid) {
            var i = self.selection.indexOf(hit);
            if (i >= 0) { self.selection.splice(i, 1); self.cardKey = ''; } else self.select([hit], true);
          } else self.select([hit]);
        } else if (!d.shift) self.select([]);
        self.lastClick = hit ? { id: hit.id, t: now } : null;
      }
    });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = cv.getBoundingClientRect();
      self.renderer.zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });

    var mm = $('minimap');
    function miniWorld(e) { var r = mm.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * R.MAP_W, y: (e.clientY - r.top) / r.height * R.MAP_H }; }
    mm.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    mm.addEventListener('mousedown', function (e) {
      var w = miniWorld(e);
      if (e.button === 2) { self.command(w, e.shiftKey); return; }
      self.renderer.centerOn(w.x, w.y); self.miniDrag = true;
    });
    mm.addEventListener('mousemove', function (e) { if (self.miniDrag) { var w = miniWorld(e); self.renderer.centerOn(w.x, w.y); } });
    window.addEventListener('mouseup', function () { self.miniDrag = false; });

    window.addEventListener('keydown', function (e) { self.key(e); });
    window.addEventListener('keyup', function (e) { self.keys[e.key] = false; });
    window.addEventListener('blur', function () { self.keys = {}; });
  };

  Game.prototype.command = function (w, shift, picked) {
    var g = this.game, pid = this.pid, sel = this.selection.filter(function (e) { return e.owner === pid; });
    if (!sel.length) return;
    var target = picked !== undefined ? picked : this.entityAt(w.x, w.y);
    var units = sel.filter(function (e) { return e.kind === 'unit'; });
    if (units.length) {
      if (target && target.owner !== pid) {
        S.orderAttack(g, units.filter(function (u) { return u.def.dps; }), target);
        var nonCombat = units.filter(function (u) { return !u.def.dps; });
        if (nonCombat.length) S.orderMove(g, nonCombat, w.x, w.y, false);
        this.pings.push({ x: target.x, y: target.y, life: 0.6, max: 0.6, color: '#ff6b6b' });
      } else if (target && target.owner === pid && target.kind === 'building' && (target.state !== 'betrieb' || target.hp < target.maxHp)) {
        var b = units.filter(function (u) { return u.def.build; });
        if (b.length) S.orderAssist(g, b, target);
        var rest = units.filter(function (u) { return !u.def.build; });
        if (rest.length) S.orderMove(g, rest, w.x, w.y, false);
        this.pings.push({ x: target.x, y: target.y, life: 0.6, max: 0.6, color: '#f3d35a' });
      } else {
        S.orderMove(g, units, w.x, w.y, false);
        this.pings.push({ x: w.x, y: w.y, life: 0.6, max: 0.6, color: '#7dff9a' });
      }
      void shift;
      this.infoKey = '';
      return;
    }
    // Sammelpunkt für Produktionsgebäude
    sel.forEach(function (b) {
      if (b.kind === 'building' && (b.def.trains)) b.rally = { x: w.x, y: w.y, target: target && target.owner === pid && target.kind === 'building' ? target.id : 0 };
    });
    this.pings.push({ x: w.x, y: w.y, life: 0.6, max: 0.6, color: '#8cffaa' });
  };

  Game.prototype.place = function (keep) {
    var g = this.game, chk = this.placeCheck;
    if (!chk) return;
    if (!chk.ok) { this.log(chk.reason, 'warn'); return; }
    var builders = this.myUnits().filter(function (u) { return u.def.build; });
    if (!keep) {
      // nächster Bautrupp übernimmt, alle anderen bleiben bei ihrer Arbeit
      var tx = chk.tx, ty = chk.ty;
      builders.sort(function (a, b) { return S.dist(a.x, a.y, tx, ty) - S.dist(b.x, b.y, tx, ty); });
      builders = builders.length > 2 ? builders.slice(0, 2) : builders;
    }
    var res = S.orderBuild(g, this.pid, this.placing, chk.tx, chk.ty, builders);
    if (!res.ok) { this.log(res.reason, 'warn'); return; }
    this.pings.push({ x: res.building.x, y: res.building.y, life: 0.6, max: 0.6, color: '#f3d35a' });
    if (!keep) { this.placing = null; this.buildMenu = false; }
    this.cardKey = '';
  };

  Game.prototype.key = function (e) {
    var g = this.game, k = e.key, self = this;
    if ($('overlay').classList.contains('show') && k !== 'F1' && k !== 'Escape') return;
    if (k.indexOf('Arrow') === 0) { this.keys[k] = true; e.preventDefault(); return; }
    if (k === 'F1' || k === '?') { e.preventDefault(); this.toggleHelp(); return; }
    if (k === 'Escape') {
      if ($('overlay').classList.contains('show') && this.helpOpen) { this.toggleHelp(); return; }
      if (this.placing) { this.placing = null; this.cardKey = ''; return; }
      if (this.attackArmed) { this.attackArmed = false; return; }
      if (this.buildMenu) { this.buildMenu = false; this.cardKey = ''; return; }
      this.select([]); return;
    }
    if (k === 'p' || k === 'P' || k === 'Pause') { this.paused = !this.paused; return; }
    if (k === '+' || k === '=') { this.speed = Math.min(3, this.speed + 0.5); return; }
    if (k === '-') { this.speed = Math.max(0.5, this.speed - 0.5); return; }
    if (k === ' ') {
      e.preventDefault();
      if (this.lastAlert) this.renderer.centerOn(this.lastAlert.x, this.lastAlert.y);
      return;
    }
    if (/^[0-9]$/.test(k)) {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.groups[k] = this.selection.filter(function (x) { return x.owner === self.pid; }).map(function (x) { return x.id; }); this.log('Gruppe ' + k + ' gespeichert', 'info'); return; }
      var ids = this.groups[k] || [];
      var list = ids.map(function (id) { return g.byId.get(id); }).filter(Boolean);
      if (list.length) {
        if (this.lastGroup === k && performance.now() - this.lastGroupT < 400) {
          var cx = list.reduce(function (s, u) { return s + u.x; }, 0) / list.length, cy = list.reduce(function (s, u) { return s + u.y; }, 0) / list.length;
          this.renderer.centerOn(cx, cy);
        }
        this.select(list); this.lastGroup = k; this.lastGroupT = performance.now();
      }
      return;
    }
    if (k === 'F2') { e.preventDefault(); this.select(g.entities.filter(function (x) { return x.kind === 'unit' && x.owner === self.pid && !x.def.build; })); return; }
    if (k === 'F3') {
      e.preventDefault();
      var idle = g.entities.filter(function (x) { return x.kind === 'unit' && x.owner === self.pid && x.def.build && x.order.type === 'idle'; });
      if (idle.length) { this.select([idle[0]]); this.renderer.centerOn(idle[0].x, idle[0].y); } else this.log('Kein untätiger Bautrupp', 'info');
      return;
    }
    if (k === 'Home') { var core = S.buildingsOf(g, this.pid, 'basiskern')[0]; if (core) { this.select([core]); this.renderer.centerOn(core.x, core.y); } return; }
    this.updatePanels(); // Befehlskarte aktuell halten, auch bei sehr schnellen Eingaben
    var up = k.length === 1 ? k.toUpperCase() : k;
    var c = (this.card || []).find(function (b) { return b.key === up; });
    if (c) {
      e.preventDefault();
      if (c.disabled) { this.log(c.disabled, 'warn'); return; }
      c.act(); this.cardKey = ''; this.infoKey = '';
    }
  };

  Game.prototype.toggleHelp = function () {
    var o = $('overlay');
    if (this.helpOpen) { o.classList.remove('show'); this.helpOpen = false; this.paused = this.wasPaused; return; }
    this.helpOpen = true; this.wasPaused = this.paused; this.paused = true;
    o.innerHTML = $('help-template').innerHTML;
    o.classList.add('show');
    o.querySelector('[data-close]').onclick = this.toggleHelp.bind(this);
  };

  Game.prototype.end = function () {
    this.ended = true;
    var g = this.game, won = g.winner === this.pid, p = g.players[this.pid], foe = g.players[1 - this.pid];
    var o = $('overlay');
    o.innerHTML = '<div class="card"><h1>' + (won ? 'Boreas gesichert' : 'Expedition gescheitert') + '</h1>' +
      '<p>' + (won ? 'Die letzte Einrichtung der ' + esc(foe.name) + ' ist gefallen. Die Landezone gehört vorerst dem Konvent.' : 'Alle Einrichtungen des Konvents auf Boreas sind verloren.') + '</p>' +
      '<dl class="stats"><dt>Spielzeit</dt><dd>' + fmtTime(g.t) + '</dd><dt>Technologiestufe</dt><dd>' + p.tech + '</dd><dt>Abschüsse</dt><dd>' + p.killed + '</dd><dt>Verluste</dt><dd>' + p.lost + '</dd></dl>' +
      '<p><button id="again" class="primary">Neue Partie</button></p></div>';
    o.classList.add('show');
    $('again').onclick = function () { location.reload(); };
  };

  return { Game: Game };
})();
