-- Befehle und Bauen unten rechts.
-- Oben eine Reihe Befehle (Bewegen, Angriff …) und Zustände (Feuerbefehl, Bewegungsverhalten, Wiederholen),
-- darunter das Baumenü mit Vorschaubildern, Kosten und Warteschlange.
-- Linksklick: Befehl wählen bzw. einmal in Auftrag geben (Umschalt ×5, Strg ×20).
-- Rechtsklick auf ein Bauvorhaben: aus der Warteschlange nehmen.
local W = { name = "Befehle", layer = 40 }
local px = UI.px

-- Sichtbare Befehle mit deutscher Bezeichnung und Taste der Standardbelegung
local ORDERS = {
  [CMD.MOVE] = { "Bewegen", "M", 1 },
  [CMD.ATTACK] = { "Angriff", "A", 2 },
  [CMD.FIGHT] = { "Kampfzug", "F", 3 },
  [CMD.PATROL] = { "Patrouille", "P", 4 },
  [CMD.GUARD] = { "Bewachen", "G", 5 },
  [CMD.REPAIR] = { "Reparieren", "R", 6 },
  [CMD.RECLAIM] = { "Abbauen", "E", 7 },
  [CMD.STOP] = { "Halt", "S", 8 },
  [CMD.WAIT] = { "Warten", "W", 9 },
}
local MODES = {
  [CMD.FIRE_STATE] = { "Feuer", { "Feuer halten", "Erwidern", "Feuer frei" } },
  [CMD.MOVE_STATE] = { "Verhalten", { "Stellung halten", "Manövrieren", "Verfolgen" } },
  [CMD.REPEAT] = { "Schleife", { "Einmal", "Wiederholen" } },
  [CMD.ONOFF] = { "Betrieb", { "Aus", "An" } },
}
local ORDER_TIPS = {
  [CMD.MOVE] = "Zu einem Punkt fahren.",
  [CMD.ATTACK] = "Ein Ziel oder einen Punkt angreifen.",
  [CMD.FIGHT] = "Vorrücken und unterwegs jeden Gegner bekämpfen.",
  [CMD.PATROL] = "Zwischen Punkten hin und her ziehen und dabei kämpfen.",
  [CMD.GUARD] = "Einer Einheit folgen und sie schützen bzw. ihr beim Bauen helfen.",
  [CMD.REPAIR] = "Beschädigte Einheiten oder Gebäude instand setzen.",
  [CMD.RECLAIM] = "Wracks und Gebäude abbauen und Rohstoffe zurückgewinnen.",
  [CMD.STOP] = "Alle Befehle abbrechen.",
  [CMD.WAIT] = "Befehlsfolge anhalten, bis erneut Warten gegeben wird.",
}

local orders, modes, builds = {}, {}, {}
local buttons = {}
local hover
local page, pages = 1, 1

function W:CommandsChanged(list)
  orders, modes, builds = {}, {}, {}
  for _, c in ipairs(list) do
    if c.id < 0 then
      builds[#builds + 1] = c
    elseif ORDERS[c.id] and not c.hidden then
      orders[#orders + 1] = c
    elseif MODES[c.id] and not c.hidden then
      modes[#modes + 1] = c
    end
  end
  table.sort(orders, function(a, b) return ORDERS[a.id][3] < ORDERS[b.id][3] end)
  table.sort(builds, function(a, b)
    local ua, ub = UnitDefs[-a.id], UnitDefs[-b.id]
    local fa, fb = (ua.speed or 0) > 0 and 0 or 1, (ub.speed or 0) > 0 and 0 or 1
    if fa ~= fb then return fa < fb end
    return (ua.metalCost or 0) < (ub.metalCost or 0)
  end)
  pages = math.max(1, math.ceil(#builds / 15))
  if page > pages then page = 1 end
end

local COLS = 4
-- Höhe richtet sich nach dem Inhalt (Kopf, Befehlsreihen, Zustände, Baumenü)
local function panelRect()
  local r = UI.L.orders
  if #orders == 0 and #modes == 0 and #builds == 0 then return { r[1], r[2], r[3], r[2] + px(46) } end
  local gap, btn, oh = UI.L.gap, UI.L.btn, px(26)
  local h = px(30) + math.ceil(#orders / COLS) * (oh + gap)
  if #modes > 0 then h = h + oh + gap end
  if #builds > 0 then
    h = h + math.min(3, math.ceil(#builds / 5)) * (btn + gap) + px(4)
    if pages > 1 then h = h + px(24) end
  end
  return { r[1], r[2], r[3], r[2] + h + px(10) }
end

local function activeCmd()
  local _, id = Spring.GetActiveCommand()
  return id
end

local function costLine(ud)
  return string.format("%s%d %sLegierung  %s%d %sEnergie  %s%ds",
    UI.Code(UI.theme.metal), ud.metalCost or 0, UI.Code(UI.theme.muted),
    UI.Code(UI.theme.energy), ud.energyCost or 0, UI.Code(UI.theme.muted),
    UI.Code(UI.theme.text), math.floor((ud.buildTime or 0) / 100 + 0.5))
end

local function drawButton(b, active)
  local t = UI.theme
  local hot = hover == b
  local x1, y1, x2, y2 = b[1], b[2], b[3], b[4]
  UI.Gradient(x1, y1, x2, y2,
    active and { t.accent[1] * 0.45, t.accent[2] * 0.45, t.accent[3] * 0.45, 0.95 } or (hot and t.bg2 or { t.bg2[1] * 0.8, t.bg2[2] * 0.8, t.bg2[3] * 0.8, 0.95 }),
    { t.bg[1] * 0.7, t.bg[2] * 0.7, t.bg[3] * 0.7, 0.95 })
  UI.Color((active or hot) and t.accent or t.accentDim)
  gl.BeginEnd(GL.LINE_LOOP, function() gl.Vertex(x1 + 0.5, y1 + 0.5); gl.Vertex(x2 - 0.5, y1 + 0.5); gl.Vertex(x2 - 0.5, y2 - 0.5); gl.Vertex(x1 + 0.5, y2 - 0.5) end)
end

function W:DrawScreen()
  local r = panelRect()
  local t = UI.theme
  buttons = {}
  if #orders == 0 and #modes == 0 and #builds == 0 then
    UI.Panel(r[1], r[2], r[3], r[4], { title = "BEFEHLE" })
    UI.Text(UI.spec and "Zuschauen: keine Befehle." or "Einheit wählen, um Befehle zu geben.", r[1] + px(14), r[2] + px(16), px(12), "o", t.muted)
    return
  end
  UI.Panel(r[1], r[2], r[3], r[4], { title = #builds > 0 and "BAUEN & BEFEHLE" or "BEFEHLE" })
  local pad, gap, btn = px(12), UI.L.gap, UI.L.btn
  local act = activeCmd()
  -- Befehlsreihe (bis zu 9 kleine Knöpfe), darunter Zustände
  local ow = math.floor((r[3] - r[1] - 2 * pad - (COLS - 1) * gap) / COLS)
  local oh = px(26)
  local y2 = r[4] - px(28)
  for i, c in ipairs(orders) do
    local col = (i - 1) % COLS
    local row = math.floor((i - 1) / COLS)
    local x1 = r[1] + pad + col * (ow + gap)
    local yy2 = y2 - row * (oh + gap)
    local b = { x1, yy2 - oh, x1 + ow, yy2, cmd = c, kind = "order" }
    buttons[#buttons + 1] = b
    drawButton(b, act == c.id)
    local o = ORDERS[c.id]
    UI.Text(o[1], x1 + px(6), yy2 - oh + px(8), px(11), "o", c.disabled and t.muted or t.text)
    UI.Text(o[2], x1 + ow - px(5), yy2 - oh + px(8), px(10), "or", t.accent)
  end
  local rows = math.ceil(#orders / COLS)
  local ym = y2 - rows * (oh + gap)
  for i, c in ipairs(modes) do
    local x1 = r[1] + pad + (i - 1) * (ow + gap)
    if i > COLS then break end
    local b = { x1, ym - oh, x1 + ow, ym, cmd = c, kind = "mode" }
    buttons[#buttons + 1] = b
    drawButton(b, false)
    local m = MODES[c.id]
    local state = tonumber(c.params and c.params[1]) or 0
    local label = m[2][state + 1] or tostring(state)
    UI.Text(label, x1 + ow / 2, ym - oh + px(8), px(10), "oc", t.text)
    -- Zustandspunkte
    for k = 1, #m[2] do
      gl.Color(1, 1, 1, 0.25)
      if k == state + 1 then UI.Color(t.accent) end
      local dx = x1 + ow / 2 + (k - (#m[2] + 1) / 2) * px(7)
      gl.Rect(dx - px(2), ym - px(5), dx + px(2), ym - px(2))
    end
  end
  if #modes > 0 then ym = ym - oh - gap end
  -- Baumenü
  if #builds > 0 then
    local first = (page - 1) * 15 + 1
    local gy2 = ym - px(4)
    for n = first, math.min(#builds, first + 14) do
      local i = n - first
      local col, row = i % 5, math.floor(i / 5)
      local x1 = r[1] + pad + col * (btn + gap)
      local by2 = gy2 - row * (btn + gap)
      local by1 = by2 - btn
      if by1 < r[2] + pad - px(4) then break end
      local c = builds[n]
      local d = -c.id
      local b = { x1, by1, x1 + btn, by2, cmd = c, kind = "build" }
      buttons[#buttons + 1] = b
      drawButton(b, act == c.id)
      UI.Icon("#" .. d, x1 + 2, by1 + 2, x1 + btn - 2, by2 - 2, c.disabled and 0.35 or 1)
      if hover == b or act == c.id then
        UI.Color(t.accent)
        gl.BeginEnd(GL.LINE_LOOP, function() gl.Vertex(x1 + 1, by1 + 1); gl.Vertex(x1 + btn - 1, by1 + 1); gl.Vertex(x1 + btn - 1, by2 - 1); gl.Vertex(x1 + 1, by2 - 1) end)
      end
      local ud = UnitDefs[d]
      gl.Color(0, 0, 0, 0.55)
      gl.Rect(x1 + 2, by1 + 2, x1 + btn - 2, by1 + px(15))
      UI.Text(tostring(ud.metalCost or 0), x1 + px(5), by1 + px(4), px(10), "o", t.metal)
      local q = tonumber(c.params and c.params[1])
      if q and q > 0 then
        UI.Text(tostring(q), x1 + btn - px(5), by2 - px(17), px(15), "or", { 1, 1, 1 })
      end
    end
    if pages > 1 then
      local b = { r[3] - pad - px(60), r[2] + px(6), r[3] - pad, r[2] + px(24), kind = "page" }
      buttons[#buttons + 1] = b
      drawButton(b, false)
      UI.Text(string.format("Seite %d/%d", page, pages), (b[1] + b[3]) / 2, b[2] + px(5), px(10), "oc", t.text)
    end
  end
end

function W:IsAbove(x, y) return UI.Inside(x, y, panelRect()) end

local function find(x, y)
  for _, b in ipairs(buttons) do if UI.Inside(x, y, b) then return b end end
end

function W:MousePress(x, y, button)
  if not UI.Inside(x, y, panelRect()) then return false end
  local b = find(x, y)
  if not b then return true end
  if b.kind == "page" then page = page % pages + 1; return true end
  local c = b.cmd
  if c.disabled then return true end
  local idx = Spring.GetCmdDescIndex(c.id)
  if not idx then return true end
  local alt, ctrl, meta, shift = Spring.GetModKeyState()
  local left, right = button == 1, button == 3
  if b.kind == "build" then
    Spring.SetActiveCommand(idx, button, left, right, alt, ctrl, meta, shift)
  elseif b.kind == "mode" then
    Spring.SetActiveCommand(idx, button, left, right, alt, ctrl, meta, shift)
  else
    Spring.SetActiveCommand(idx, 1, true, false, alt, ctrl, meta, shift)
  end
  return true
end

function W:Tooltip(x, y)
  hover = nil
  if not UI.Inside(x, y, panelRect()) then return nil end
  local b = find(x, y)
  hover = b
  if not b then return nil end
  if b.kind == "page" then return "Weitere Bauoptionen", "Zur nächsten Seite blättern." end
  local c = b.cmd
  if b.kind == "build" then
    local ud = UnitDefs[-c.id]
    local text = (ud.tooltip or "") .. "\n" .. costLine(ud) ..
      string.format("\n%sZustand %d", UI.Code(UI.theme.muted), ud.health or 0) ..
      "\n" .. UI.Code(UI.theme.muted) .. "Linksklick: in Auftrag geben (Umschalt ×5, Strg ×20). Rechtsklick: entfernen."
    return UI.DefName(ud), text
  elseif b.kind == "mode" then
    local m = MODES[c.id]
    return m[1], "Zustand: " .. (m[2][(tonumber(c.params and c.params[1]) or 0) + 1] or "") .. "\nKlick: umschalten."
  end
  local o = ORDERS[c.id]
  return o[1] .. "  [" .. o[2] .. "]", ORDER_TIPS[c.id] or c.tooltip or ""
end

return W
