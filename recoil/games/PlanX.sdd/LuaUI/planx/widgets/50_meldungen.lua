-- Meldungen oben links: Chat und Spielereignisse (fertig, verloren, angegriffen, untätig).
-- Die Konsole der Engine ist abgeschaltet; Systemmeldungen landen weiter im Protokoll (infolog.txt).
local W = { name = "Meldungen", layer = 50 }
local px = UI.px

local LIFE = 12
local last = {}
local function throttle(key, sec)
  local now = UI.Now()
  if last[key] and now - last[key] < sec then return false end
  last[key] = now
  return true
end

local function mine(team) return team == UI.myTeam end
local function name(d) return UI.DefName(UnitDefs[d]) end
local function isBuilding(d) local ud = UnitDefs[d]; return ud and (ud.isBuilding or ud.isFactory or (ud.speed or 0) == 0) end

local GOOD, BAD, WARN, INFO = { 0.55, 1, 0.55 }, { 1, 0.45, 0.4 }, { 1, 0.8, 0.35 }, nil

function W:AddConsoleLine(msg)
  -- Nur Chat anzeigen (Spielernachrichten beginnen mit <Name>)
  if msg:sub(1, 1) == "<" or msg:sub(1, 1) == "[" and msg:find("^%[[^%]]+%] <") then
    UI.Notify(msg, { 0.9, 0.9, 0.9 })
  end
end

function W:UnitFinished(u, d, team)
  if not mine(team) then return end
  if isBuilding(d) then
    UI.Notify(name(d) .. " ist fertig.", GOOD)
  elseif throttle("unit" .. d, 6) then
    UI.Notify("Neue Einheit: " .. name(d), INFO)
  end
end

function W:UnitDestroyed(u, d, team, attacker)
  if not mine(team) then return end
  if isBuilding(d) then
    UI.Notify(name(d) .. " zerstört!", BAD, 2)
  elseif throttle("lost", 8) then
    UI.Notify("Einheit verloren: " .. name(d), BAD)
  end
end

function W:UnitDamaged(u, d, team, damage, paralyzer, wd, proj, attacker, attackerDefID, attackerTeam)
  if not mine(team) or not attackerTeam or Spring.AreTeamsAllied(team, attackerTeam) then return end
  if isBuilding(d) then
    if throttle("base", 25) then UI.Notify("Die Basis wird angegriffen!", BAD, 2) end
  elseif throttle("fight", 40) then
    UI.Notify("Feindkontakt.", WARN)
  end
end

function W:UnitIdle(u, d, team)
  if not mine(team) or UI.spec then return end
  local ud = UnitDefs[d]
  if ud and ud.isBuilder and (ud.speed or 0) > 0 and throttle("idle", 20) then
    UI.Notify(name(d) .. " hat keinen Auftrag.", WARN)
  end
end

function W:GameStart()
  UI.Notify("Landung abgeschlossen. Erzfelder sichern, Bergwerke bauen.", { 0.7, 0.9, 1 })
end

function W:DrawScreen()
  local x, y = UI.L.messages[1], UI.L.messages[2]
  local now = UI.Now()
  local fs = px(13)
  local shown = 0
  for i = #UI.messages, 1, -1 do
    local m = UI.messages[i]
    local age = now - m.t
    if age < LIFE and shown < 7 then
      local a = age > LIFE - 2 and (LIFE - age) / 2 or 1
      y = y - fs - px(6)
      local w = UI.TextWidth(m.text, fs) + px(16)
      gl.Color(0, 0, 0, 0.45 * a)
      gl.Rect(x, y - px(4), x + w, y + fs + px(2))
      local c = m.col or UI.theme.text
      UI.Color(c, a)
      gl.Rect(x, y - px(4), x + px(3), y + fs + px(2))
      gl.Text(UI.Code(c) .. m.text, x + px(9), y, fs, "o")
      shown = shown + 1
    end
  end
end

return W
