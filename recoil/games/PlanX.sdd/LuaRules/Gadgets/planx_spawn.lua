-- Startaufstellung wie im Prototyp: Basiskern, Bautrupps und Eskorte je Team, Startvorräte.
function gadget:GetInfo()
  return {
    name = "PlanX Startaufstellung",
    desc = "Setzt Basiskern, Bautrupps und Eskorte und füllt die Startvorräte",
    author = "PLANX",
    license = "GNU GPL, v2 or later",
    layer = 0,
    enabled = true,
  }
end

if not gadgetHandler:IsSyncedCode() then
  return false
end

-- Werte aus prototyp/js/rules.js (R.START): 2 Bautrupps hier statt 4, da Recoil-Bautrupps schneller arbeiten
local START = {
  terraner =    { hq = "terraner_basiskern",    builder = "terraner_pioniere",  escort = "terraner_infanterie" },
  heliopathen = { hq = "heliopathen_basiskern", builder = "heliopathen_brutwart", escort = "heliopathen_krieger" },
}
local BUILDERS, ESCORTS = 2, 4
local START_METAL, START_ENERGY = 1160, 2540

local function factionOf(teamID)
  local side = select(5, Spring.GetTeamInfo(teamID, false))
  side = side and side:lower() or ""
  if side == "terraner" or side == "heliopathen" then return side end
  -- Ohne Seitenangabe: abwechselnd nach Teamnummer
  return (teamID % 2 == 0) and "terraner" or "heliopathen"
end

-- Blickrichtung zur Kartenmitte: 0 Süd, 1 Ost, 2 Nord, 3 West
local function facingToCenter(x, z)
  local dx, dz = Game.mapSizeX / 2 - x, Game.mapSizeZ / 2 - z
  if math.abs(dx) > math.abs(dz) then
    return dx > 0 and 1 or 3
  end
  return dz > 0 and 0 or 2
end
local FRONT = { [0] = { 0, 1 }, [1] = { 1, 0 }, [2] = { 0, -1 }, [3] = { -1, 0 } }

local function spawnTeam(teamID)
  local faction = factionOf(teamID)
  local s = START[faction]
  local x, _, z = Spring.GetTeamStartPosition(teamID)
  x, z = 16 * math.floor((x + 8) / 16), 16 * math.floor((z + 8) / 16)
  local facing = facingToCenter(x, z)
  local f = FRONT[facing]
  local side = { -f[2], f[1] }
  Spring.CreateUnit(s.hq, x, Spring.GetGroundHeight(x, z), z, facing, teamID)
  for i = 1, BUILDERS do
    local bx = x + f[1] * 150 + side[1] * (60 + i * 36)
    local bz = z + f[2] * 150 + side[2] * (60 + i * 36)
    Spring.CreateUnit(s.builder, bx, Spring.GetGroundHeight(bx, bz), bz, facing, teamID)
  end
  for i = 1, ESCORTS do
    local o = (i - 2.5) * 34
    local ex = x + f[1] * 200 + side[1] * o
    local ez = z + f[2] * 200 + side[2] * o
    Spring.CreateUnit(s.escort, ex, Spring.GetGroundHeight(ex, ez), ez, facing, teamID)
  end
  Spring.SetTeamResource(teamID, "ms", 1500)
  Spring.SetTeamResource(teamID, "es", 3000)
  Spring.SetTeamResource(teamID, "m", START_METAL)
  Spring.SetTeamResource(teamID, "e", START_ENERGY)
end

function gadget:GameStart()
  local gaia = Spring.GetGaiaTeamID()
  for _, teamID in ipairs(Spring.GetTeamList()) do
    if teamID ~= gaia then spawnTeam(teamID) end
  end
end
