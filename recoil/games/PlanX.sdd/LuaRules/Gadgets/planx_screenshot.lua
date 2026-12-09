-- Automatische Bildschirmfotos für die Dokumentation (Modoption planx_shots = "Minute:x:z:Abstand:Neigung|…").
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
  local minute, x, z, h, rx = item:match("([%d%.]+):(%d+):(%d+):(%d+):?([%d%.%-]*)")
  if minute then
    shots[#shots + 1] = { frame = math.floor(tonumber(minute) * 1800), x = tonumber(x), z = tonumber(z), h = tonumber(h), rx = tonumber(rx) or 0.85 }
  end
end
local idx, armed = 1, 0

function gadget:Initialize()
  Spring.SendCommands("hideinterface 0", "showhealthbars 1")
end

function gadget:GameFrame(f)
  local s = shots[idx]
  if not s then return end
  if armed == 0 and f >= s.frame - 45 then
    Spring.SetCameraState({ name = "spring", mode = 2, px = s.x, py = Spring.GetGroundHeight(s.x, s.z), pz = s.z,
      dist = s.h, rx = s.rx, ry = 0.0, rz = 0, fov = 45 }, 0)
    armed = 1
  elseif armed == 1 and f >= s.frame then
    Spring.SendCommands("screenshot png")
    Spring.Echo(string.format("PLANX_SHOT %d bei Minute %.1f", idx, f / 1800))
    idx, armed = idx + 1, 0
    if not shots[idx] then
      Spring.SendCommands("quitforce")
    end
  end
end
