-- Hinweisfenster an der Maus: für Knöpfe und Felder der Oberfläche sowie für Einheiten in der Welt.
local W = { name = "Hinweis", layer = 90 }
local px = UI.px

local function unitTip(u)
  local d = Spring.GetUnitDefID(u)
  if not d then return nil end
  local ud = UnitDefs[d]
  local hp, maxHp, _, _, build = Spring.GetUnitHealth(u)
  local team = Spring.GetUnitTeam(u)
  local who = team and UI.themes[UI.TeamSide(team)].name or ""
  local own = team and Spring.AreTeamsAllied(team, UI.myTeam) and "verbündet" or "feindlich"
  local text = string.format("%s, %s", who, own)
  if hp then text = text .. string.format("\nZustand %d / %d", hp, maxHp) end
  if build and build < 1 then text = text .. string.format("  ·  im Bau %d%%", build * 100) end
  return UI.DefName(ud), text
end

function W:DrawScreen()
  local x, y = Spring.GetMouseState()
  local title, text = UI.QueryTooltip(x, y)
  if not title and not IsAbove(x, y) then
    local kind, id = Spring.TraceScreenRay(x, y)
    if kind == "unit" then title, text = unitTip(id) end
  end
  if not title then return end
  local t = UI.theme
  local fs, fs2 = px(14), px(12)
  local lines = {}
  for line in tostring(text or ""):gmatch("[^\n]+") do lines[#lines + 1] = line end
  local w = UI.TextWidth(title, fs)
  for _, l in ipairs(lines) do w = math.max(w, UI.TextWidth(l, fs2)) end
  w = w + px(24)
  local h = px(14) + fs + #lines * (fs2 + px(4)) + px(8)
  local bx, by = x + px(18), y + px(14)
  if bx + w > UI.vsx - px(6) then bx = x - w - px(10) end
  if by + h > UI.L.top[2] - px(4) then by = y - h - px(14) end
  UI.Panel(bx, by, bx + w, by + h, { chamfer = px(6), accent = t.accent, borderAlpha = 0.9 })
  UI.Text(title, bx + px(12), by + h - px(10) - fs, fs, "o", t.accent)
  local ly = by + h - px(14) - fs - fs2
  for _, l in ipairs(lines) do
    UI.Text(l, bx + px(12), ly, fs2, "o", t.text)
    ly = ly - fs2 - px(4)
  end
end

return W
