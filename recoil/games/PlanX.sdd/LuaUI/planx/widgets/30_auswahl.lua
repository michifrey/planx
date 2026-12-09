-- Auswahlfeld unten in der Mitte.
-- Eine Einheit: Bild, Name, Rolle, Zustand, Bau- oder Produktionsfortschritt, Werte, Wirtschaft.
-- Mehrere Einheiten: Gruppen nach Typ mit Anzahl. Klick wählt nur diesen Typ, Umschalt+Klick entfernt ihn.
local W = { name = "Auswahl", layer = 30 }
local px = UI.px

local sel, groups, cells = {}, {}, {}
local hoverCell

local function regroup()
  sel = Spring.GetSelectedUnits() or {}
  local byDef, order = {}, {}
  for _, u in ipairs(sel) do
    local d = Spring.GetUnitDefID(u)
    if d then
      if not byDef[d] then byDef[d] = { def = d, units = {} }; order[#order + 1] = byDef[d] end
      local g = byDef[d]
      g.units[#g.units + 1] = u
    end
  end
  table.sort(order, function(a, b) return #a.units > #b.units end)
  groups = order
end

local acc = 0
function W:Update(dt)
  acc = acc + dt
  if acc > 0.1 then acc = 0; regroup() end
end

local function weaponLine(ud)
  local w = ud.weapons and ud.weapons[1]
  if not w then return nil end
  local wd = WeaponDefs[w.weaponDef]
  if not wd then return nil end
  local dmg = wd.damages and wd.damages[0] or 0
  local dps = dmg * (wd.salvoSize or 1) / math.max(0.05, wd.reload or 1)
  return string.format("Schaden %d  ·  %d/s  ·  Reichweite %d", dmg, dps, wd.range or 0)
end

local function drawSingle(r, u)
  local t = UI.theme
  local d = Spring.GetUnitDefID(u)
  local ud = d and UnitDefs[d]
  if not ud then return end
  local pad = px(12)
  local top = r[4] - px(26)
  local ih = top - r[2] - pad
  local ix1, iy1 = r[1] + pad, r[2] + pad
  UI.Icon("#" .. d, ix1, iy1, ix1 + ih, iy1 + ih)
  UI.Color(t.accentDim)
  gl.BeginEnd(GL.LINE_LOOP, function() gl.Vertex(ix1, iy1); gl.Vertex(ix1 + ih, iy1); gl.Vertex(ix1 + ih, iy1 + ih); gl.Vertex(ix1, iy1 + ih) end)
  local x = ix1 + ih + px(14)
  local y = top - px(16)
  UI.Text(UI.DefName(ud), x, y, px(17), "o", t.text)
  local desc = ud.tooltip or ""
  UI.Text(desc, x, y - px(18), px(12), "o", t.muted)
  -- Zustand
  local hp, maxHp, _, _, build = Spring.GetUnitHealth(u)
  hp, maxHp = hp or 0, maxHp or 1
  local bw = math.min(px(340), r[3] - x - pad)
  local by = y - px(42)
  UI.Bar(x, by, x + bw, by + px(12), hp / maxHp, UI.HealthColor(hp / maxHp))
  UI.Text(string.format("%d / %d", hp, maxHp), x + bw + px(8), by, px(12), "o", t.text)
  by = by - px(22)
  if build and build < 1 then
    UI.Bar(x, by, x + bw, by + px(10), build, t.accent)
    UI.Text(string.format("Im Bau %d%%", build * 100), x + bw + px(8), by - 1, px(12), "o", t.accent)
    by = by - px(22)
  end
  -- Was baut sie gerade?
  local target = Spring.GetUnitIsBuilding(u)
  if target then
    local td = Spring.GetUnitDefID(target)
    local _, _, _, _, tb = Spring.GetUnitHealth(target)
    if td then
      UI.Icon("#" .. td, x, by - px(4), x + px(20), by + px(16))
      UI.Bar(x + px(26), by, x + bw, by + px(10), tb or 0, t.accent)
      UI.Text(string.format("%s %d%%", UI.DefName(UnitDefs[td]), (tb or 0) * 100), x + bw + px(8), by - 1, px(12), "o", t.accent)
      by = by - px(24)
    end
  end
  -- Werte und Wirtschaft
  local line = weaponLine(ud)
  if line then UI.Text(line, x, by, px(12), "o", t.muted); by = by - px(17) end
  local mm, mu, em, eu = Spring.GetUnitResources(u)
  if (mm or 0) > 0.01 or (em or 0) > 0.01 or (mu or 0) > 0.01 or (eu or 0) > 0.01 then
    local s = string.format("%sLegierung %s+%.1f %s-%.1f   %sEnergie %s+%.1f %s-%.1f",
      UI.Code(t.muted), UI.Code({ 0.45, 1, 0.45 }), mm or 0, UI.Code({ 1, 0.5, 0.45 }), mu or 0,
      UI.Code(t.muted), UI.Code({ 0.45, 1, 0.45 }), em or 0, UI.Code({ 1, 0.5, 0.45 }), eu or 0)
    gl.Text(s, x, by, px(12), "o")
    by = by - px(17)
  end
  if ud.speed and ud.speed > 0 then
    local xp = Spring.GetUnitExperience(u) or 0
    UI.Text(string.format("Tempo %d  ·  Sicht %d  ·  Erfahrung %.2f", ud.speed, ud.sightDistance or ud.losRadius or 0, xp), x, by, px(12), "o", t.muted)
  end
end

local function drawGroups(r)
  local t = UI.theme
  local pad, size, gap = px(12), px(54), px(6)
  local cols = math.max(1, math.floor((r[3] - r[1] - 2 * pad + gap) / (size + gap)))
  cells = {}
  UI.Text(string.format("%d Einheiten ausgewählt", #sel), r[1] + pad + px(80), r[4] - px(19), px(13), "o", t.text)
  for i, g in ipairs(groups) do
    local c = (i - 1) % cols
    local row = math.floor((i - 1) / cols)
    local x1 = r[1] + pad + c * (size + gap)
    local y2 = r[4] - px(30) - row * (size + gap)
    local y1 = y2 - size
    if y1 < r[2] + pad - px(2) then break end
    local cell = { x1, y1, x1 + size, y2, group = g }
    cells[#cells + 1] = cell
    UI.Icon("#" .. g.def, x1, y1, x1 + size, y2, hoverCell == i and 1 or 0.9)
    -- Durchschnittlicher Zustand
    local sum = 0
    for _, u in ipairs(g.units) do
      local hp, mx = Spring.GetUnitHealth(u)
      sum = sum + (hp or 0) / math.max(1, mx or 1)
    end
    local f = sum / #g.units
    UI.Bar(x1, y1, x1 + size, y1 + px(5), f, UI.HealthColor(f))
    UI.Color(hoverCell == i and t.accent or t.accentDim)
    gl.BeginEnd(GL.LINE_LOOP, function() gl.Vertex(x1, y1); gl.Vertex(x1 + size, y1); gl.Vertex(x1 + size, y2); gl.Vertex(x1, y2) end)
    if #g.units > 1 then UI.Text(tostring(#g.units), x1 + size - px(3), y2 - px(15), px(13), "or", t.text) end
  end
end

function W:DrawScreen()
  local r = UI.L.sel
  if #sel == 0 then
    UI.Panel(r[1], r[2], r[3], r[2] + px(46), { title = "AUSWAHL" })
    UI.Text("Nichts ausgewählt. Einheiten mit der linken Maustaste wählen oder einen Rahmen ziehen.",
      r[1] + px(14), r[2] + px(16), px(12), "o", UI.theme.muted)
    return
  end
  UI.Panel(r[1], r[2], r[3], r[4], { title = #sel == 1 and "EINHEIT" or "GRUPPE" })
  if #groups == 1 and #sel == 1 then
    cells = {}
    drawSingle(r, sel[1])
  else
    drawGroups(r)
  end
end

local function activeRect()
  local r = UI.L.sel
  if #sel == 0 then return { r[1], r[2], r[3], r[2] + px(46) } end
  return r
end

function W:IsAbove(x, y) return UI.Inside(x, y, activeRect()) end

function W:MousePress(x, y, button)
  if not UI.Inside(x, y, activeRect()) then return false end
  for _, c in ipairs(cells) do
    if UI.Inside(x, y, c) then
      local _, ctrl, _, shift = Spring.GetModKeyState()
      if shift or button == 3 then
        -- Typ aus der Auswahl entfernen
        local keep = {}
        local drop = {}
        for _, u in ipairs(c.group.units) do drop[u] = true end
        for _, u in ipairs(sel) do if not drop[u] then keep[#keep + 1] = u end end
        Spring.SelectUnitArray(keep)
      elseif ctrl then
        Spring.SelectUnitArray({ c.group.units[1] })
      else
        Spring.SelectUnitArray(c.group.units)
      end
      regroup()
      return true
    end
  end
  return true
end

function W:Tooltip(x, y)
  hoverCell = nil
  for i, c in ipairs(cells) do
    if UI.Inside(x, y, c) then
      hoverCell = i
      local ud = UnitDefs[c.group.def]
      return string.format("%s (%d)", UI.DefName(ud), #c.group.units),
        "Klick: nur diesen Typ wählen. Strg+Klick: eine Einheit. Umschalt+Klick oder Rechtsklick: Typ abwählen."
    end
  end
  if UI.Inside(x, y, activeRect()) and #sel == 1 then
    local d = Spring.GetUnitDefID(sel[1])
    if d then return UI.DefName(UnitDefs[d]), UnitDefs[d].tooltip end
  end
end

return W
