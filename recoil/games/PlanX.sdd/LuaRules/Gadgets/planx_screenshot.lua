-- Automatische Bildschirmfotos für die Dokumentation
-- (Modoption planx_shots = "Minute:x:z:Abstand:Neigung[:Auswahl]|…", Auswahl: hq, bau, werk, armee, keine).
-- x = z = 0 richtet die Kamera auf die dichteste Gruppe der Auswahl aus und folgt ihr bis zum Bild.
-- Nur aktiv, wenn die Option gesetzt ist. Nach dem letzten Bild wird das Spiel beendet.
function gadget:GetInfo()
  return {
    name = "PlanX Bildschirmfotos",
    desc = "Kamerafahrten und Screenshots für automatische Läufe",
    author = "PLANX",
    license = "GNU GPL, v2 or later",
    layer = 200,
    enabled = true,
  }
end

if gadgetHandler:IsSyncedCode() then
  return false
end

local spec = Spring.GetModOptions().planx_shots
if not spec or spec == "" then
  return false
end

local shots = {}
for item in spec:gmatch("[^|]+") do
  local minute, x, z, h, rx, sel = item:match("([%d%.]+):(%d+):(%d+):(%d+):?([%d%.%-]*):?(%a*)")
  if minute then
    shots[#shots + 1] = { frame = math.floor(tonumber(minute) * 1800), x = tonumber(x), z = tonumber(z), h = tonumber(h),
      rx = tonumber(rx) or 0.85, sel = sel ~= "" and sel or nil }
  end
end
local idx, armed = 1, 0
-- Zwischen den Bildern schnell vorspulen (planx_shotspeed), vor jedem Bild auf Echtzeit bremsen
local FAST = tonumber(Spring.GetModOptions().planx_shotspeed) or 1
local function setSpeed(v) Spring.SendCommands("setmaxspeed " .. v, "setminspeed " .. v) end

-- Einheiten des eigenen Teams für die Auswahl-Demo der Oberfläche
local function pick(kind)
  local out = {}
  for _, u in ipairs(Spring.GetTeamUnits(Spring.GetMyTeamID()) or {}) do
    local ud = UnitDefs[Spring.GetUnitDefID(u)]
    local mobile = (ud.speed or 0) > 0
    local role = ud.customParams and ud.customParams.role
    local ok = (kind == "hq" and role == "hq") or (kind == "werk" and role == "factory")
      or (kind == "bau" and mobile and ud.isBuilder) or (kind == "armee" and mobile and not ud.isBuilder)
    if ok then out[#out + 1] = u end
  end
  if kind ~= "armee" then out = { out[1] } end
  return out
end

-- Kamera auf den Schuss ausrichten; bei x = z = 0 auf die Mitte der gewählten Einheiten
local function aim(s, units)
  local x, z = s.x, s.z
  if x == 0 and z == 0 and units and #units > 0 then
    -- Mitte der dichtesten Gruppe: Einheit mit den meisten Nachbarn im Umkreis, dann deren Umgebung mitteln
    local pos = {}
    for _, u in ipairs(units) do
      local ux, _, uz = Spring.GetUnitPosition(u)
      if ux then pos[#pos + 1] = { ux, uz } end
    end
    local best, bestN = nil, -1
    for _, a in ipairs(pos) do
      local n = 0
      for _, b in ipairs(pos) do if (a[1] - b[1]) ^ 2 + (a[2] - b[2]) ^ 2 < 300 ^ 2 then n = n + 1 end end
      if n > bestN then best, bestN = a, n end
    end
    if best then
      local sx, sz, n = 0, 0, 0
      for _, b in ipairs(pos) do
        if (best[1] - b[1]) ^ 2 + (best[2] - b[2]) ^ 2 < 300 ^ 2 then sx, sz, n = sx + b[1], sz + b[2], n + 1 end
      end
      x, z = sx / n, sz / n
    end
  end
  Spring.SetCameraState({ name = "spring", mode = 2, px = x, py = Spring.GetGroundHeight(x, z), pz = z,
    dist = s.h, rx = s.rx, ry = 0.0, rz = 0, fov = 45 }, 0)
end

function gadget:Initialize()
  Spring.SendCommands("hideinterface 0")
end

function gadget:GameFrame(f)
  local s = shots[idx]
  if not s then return end
  if f == 1 and FAST > 1 then setSpeed(FAST) end
  if armed == 0 and f >= s.frame - 90 then
    if FAST > 1 then setSpeed(1) end
    armed = 1
    s.units = s.sel and (s.sel == "keine" and {} or pick(s.sel)) or nil
    if s.units then Spring.SelectUnitArray(s.units) end
    aim(s, s.units)
  elseif armed == 1 and f < s.frame then
    if s.x == 0 and s.z == 0 then aim(s, s.units) end
  elseif armed == 1 and f >= s.frame then
    Spring.SendCommands("screenshot png")
    Spring.Echo(string.format("PLANX_SHOT %d bei Minute %.1f", idx, f / 1800))
    idx, armed = idx + 1, 0
    if not shots[idx] then
      Spring.SendCommands("quitforce")
    elseif FAST > 1 then
      setSpeed(FAST)
    end
  end
end
