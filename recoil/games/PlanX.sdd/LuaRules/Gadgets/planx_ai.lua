-- PlanX KI: einfache Gegner-KI für den Recoil-Versuch (nach dem Muster von prototyp/js/ai.js).
-- Wirtschaft: Bautrupps bauen Generatoren, Förderstationen auf Erzfeldern und eine Werkstatt.
-- Militär: Werkstätten produzieren laufend, Einheiten sammeln sich vor der Basis und greifen in
-- wachsenden Wellen den gegnerischen Startplatz an. Angegriffene Gebäude werden verteidigt.
function gadget:GetInfo()
  return {
    name = "PlanX KI",
    desc = "Lua-KI für Teams mit ShortName \"PlanX KI\"",
    author = "PLANX",
    license = "GNU GPL, v2 or later",
    layer = 10,
    enabled = true,
  }
end

if not gadgetHandler:IsSyncedCode() then
  return false
end

local AI_NAME = "PlanX KI"
local THINK_EVERY = 30 -- Frames (1 s)

local CMD_MOVE, CMD_FIGHT, CMD_GUARD, CMD_REPEAT = CMD.MOVE, CMD.FIGHT, CMD.GUARD, CMD.REPEAT
local GetUnitDefID, GetUnitPosition = Spring.GetUnitDefID, Spring.GetUnitPosition

local teams = {}
local spots = nil -- Erzfelder: { x, z }

-- ---------- Einheitentypen je Volk ----------
local ROLE = {} -- unitDefID -> role
local KIND = {} -- faction -> { builder=, generator=, bergwerk=, werkstatt=, army = {...} }
local ARMY_MIX = {
  terraner = { "terraner_infanterie", "terraner_infanterie", "terraner_angriffspanzer", "terraner_scout", "terraner_infanterie", "terraner_siege", "terraner_angriffspanzer" },
  heliopathen = { "heliopathen_krieger", "heliopathen_sonnenspeer", "heliopathen_krieger", "heliopathen_exolaufer", "heliopathen_sonnenspeer", "heliopathen_krieger" },
}

local function defID(name) return UnitDefNames[name] and UnitDefNames[name].id end

for _, faction in ipairs({ "terraner", "heliopathen" }) do
  local k = {
    hq = defID(faction .. "_basiskern"),
    builder = defID(faction == "terraner" and "terraner_pioniere" or "heliopathen_brutwart"),
    generator = defID(faction .. "_generator"),
    bergwerk = defID(faction .. "_bergwerk"),
    werkstatt = defID(faction .. "_werkstatt"),
    army = {},
  }
  for _, n in ipairs(ARMY_MIX[faction]) do k.army[#k.army + 1] = defID(n) end
  KIND[faction] = k
  ROLE[k.hq] = "hq"; ROLE[k.builder] = "builder"; ROLE[k.generator] = "generator"
  ROLE[k.bergwerk] = "bergwerk"; ROLE[k.werkstatt] = "werkstatt"
  for _, id in ipairs(k.army) do ROLE[id] = "army" end
end

-- ---------- Erzfelder aus der Metallkarte ----------
local function findSpots()
  local list = {}
  local mx, mz = Spring.GetMetalMapSize() -- 16-Elmo-Quadrate
  local cell = 4 -- 64 Elmos = ein Prototypfeld
  local cells = {}
  for cz = 0, math.floor(mz / cell) - 1 do
    for cx = 0, math.floor(mx / cell) - 1 do
      local n = 0
      for z = cz * cell, cz * cell + cell - 1 do
        for x = cx * cell, cx * cell + cell - 1 do
          if Spring.GetMetalAmount(x, z) > 0 then n = n + 1 end
        end
      end
      if n >= 3 then cells[#cells + 1] = { x = (cx + 0.5) * 64, z = (cz + 0.5) * 64, n = n } end
    end
  end
  -- Gierig: Zelle mit dem meisten Erz im Umkreis wählen, Umgebung sperren
  local used = {}
  while true do
    local best, bestScore = nil, 0
    for i, c in ipairs(cells) do
      if not used[i] then
        local score = 0
        for j, d in ipairs(cells) do
          if not used[j] and (c.x - d.x) ^ 2 + (c.z - d.z) ^ 2 <= 100 * 100 then score = score + d.n end
        end
        if score > bestScore then best, bestScore = i, score end
      end
    end
    if not best or bestScore < 8 then break end
    local c = cells[best]
    list[#list + 1] = { x = c.x, z = c.z }
    for j, d in ipairs(cells) do
      if (c.x - d.x) ^ 2 + (c.z - d.z) ^ 2 <= 150 * 150 then used[j] = true end
    end
  end
  return list
end

-- ---------- Hilfen ----------
local function dist2(ax, az, bx, bz) return (ax - bx) ^ 2 + (az - bz) ^ 2 end

local function enemyStart(teamID)
  local _, _, _, _, _, myAlly = Spring.GetTeamInfo(teamID, false)
  local bx, bz, best = nil, nil, -1
  local mx, _, mz = Spring.GetTeamStartPosition(teamID)
  for _, t in ipairs(Spring.GetTeamList()) do
    local _, _, isDead, _, _, ally = Spring.GetTeamInfo(t, false)
    if ally ~= myAlly and t ~= Spring.GetGaiaTeamID() and not isDead then
      local x, _, z = Spring.GetTeamStartPosition(t)
      local d = dist2(mx, mz, x, z)
      if d > best then bx, bz, best = x, z, d end
    end
  end
  return bx, bz
end

local function spotFree(spot)
  local units = Spring.GetUnitsInCylinder(spot.x, spot.z, 70)
  for _, u in ipairs(units) do
    if ROLE[GetUnitDefID(u)] == "bergwerk" then return false end
  end
  return true
end

local function nearSpot(x, z)
  for _, s in ipairs(spots) do
    if dist2(x, z, s.x, s.z) < 150 * 150 then return true end
  end
  return false
end

-- Blickrichtung (0 Süd, 1 Ost, 2 Nord, 3 West) als Vektor
local FRONT = { [0] = { 0, 1 }, [1] = { 1, 0 }, [2] = { 0, -1 }, [3] = { -1, 0 } }

local function halfSize(udid)
  local ud = UnitDefs[udid]
  return math.max(ud.xsize, ud.zsize) * 4 -- xsize in 8-Elmo-Quadraten
end

local function isStatic(ud)
  return ud and (ud.isBuilding or ud.isFactory or ud.speed == 0)
end

-- Ausfahrt vor einer Fabrik (Basiskern, Werkstatt): dort darf nichts gebaut werden
local function exitPoint(x, z, facing, half)
  local f = FRONT[facing or 0]
  return x + f[1] * (half + 70), z + f[2] * (half + 70)
end

-- Prüft, ob ein Gebäude mit Halbgrösse half bei (x, z) genug Abstand zu allen Gebäuden und Ausfahrten hält
local function siteClear(x, z, half, facing, isFactory)
  local ex, ez
  if isFactory then ex, ez = exitPoint(x, z, facing, half) end
  for _, u in ipairs(Spring.GetUnitsInCylinder(x, z, half + 420)) do
    local udid = GetUnitDefID(u)
    local ud = UnitDefs[udid]
    if isStatic(ud) then
      local ux, _, uz = GetUnitPosition(u)
      local h = halfSize(udid)
      if math.max(math.abs(ux - x), math.abs(uz - z)) < half + h + 40 then return false end
      if ud.isFactory then
        local ox, oz = exitPoint(ux, uz, Spring.GetUnitBuildFacing(u), h)
        if math.max(math.abs(ox - x), math.abs(oz - z)) < half + 70 then return false end
      end
      if ex and math.max(math.abs(ux - ex), math.abs(uz - ez)) < h + 70 then return false end
    end
  end
  return true
end

-- Bauplatz in Ringen um die Basis suchen (nicht auf Erzfeldern, nicht am Sammelpunkt,
-- mit Abstand zu anderen Gebäuden und freien Fabrikausfahrten)
local function findBuildSite(st, udid)
  local hx, hz = st.hx, st.hz
  local half = halfSize(udid)
  local isFactory = UnitDefs[udid].isFactory
  for ring = 1, 16 do
    local r = 180 + ring * 56
    local steps = 10 + ring * 3
    for i = 0, steps - 1 do
      local a = st.angleSeed + i * (2 * math.pi / steps)
      local x = hx + math.cos(a) * r
      local z = hz + math.sin(a) * r
      x, z = 16 * math.floor(x / 16 + 0.5), 16 * math.floor(z / 16 + 0.5)
      local m = half + 64
      if x > m and z > m and x < Game.mapSizeX - m and z < Game.mapSizeZ - m
        and dist2(x, z, st.rallyX, st.rallyZ) > (half + 200) ^ 2 and not nearSpot(x, z) then
        local y = Spring.GetGroundHeight(x, z)
        if Spring.TestBuildOrder(udid, x, y, z, st.facing) > 0 and siteClear(x, z, half, st.facing, isFactory) then
          if not isFactory then return x, y, z end
          -- Fabriken: Ausfahrt muss befahrbar sein
          local ex, ez = exitPoint(x, z, st.facing, half)
          local _, ny = Spring.GetGroundNormal(ex, ez)
          if ny > 0.85 then return x, y, z end
        end
      end
    end
  end
  return nil
end

local function bergwerkSite(st, udid)
  local best, bestD = nil, math.huge
  for _, s in ipairs(spots) do
    local reserved = st.reserved[s] and st.reserved[s] > st.frame
    if not reserved and spotFree(s) then
      local d = dist2(s.x, s.z, st.hx, st.hz)
      -- Weit entfernte Felder erst später
      if d < bestD and (d < 1800 * 1800 or st.frame > 30 * 60 * 4) then best, bestD = s, d end
    end
  end
  if not best then return nil end
  for _, o in ipairs({ { 0, 0 }, { 16, 0 }, { -16, 0 }, { 0, 16 }, { 0, -16 }, { 32, 32 }, { -32, -32 }, { 32, -32 }, { -32, 32 } }) do
    local x, z = best.x + o[1], best.z + o[2]
    local y = Spring.GetGroundHeight(x, z)
    if Spring.TestBuildOrder(udid, x, y, z, 0) > 0 then return x, y, z, best end
  end
  st.reserved[best] = st.frame + 30 * 120 -- nicht bebaubar: zwei Minuten ignorieren
  return nil
end

local function isIdle(u)
  return Spring.GetUnitCommandCount(u) == 0
end

-- ---------- Denken ----------
local function think(teamID, st)
  local k = st.kind
  local units = Spring.GetTeamUnits(teamID)
  local byRole = { hq = {}, builder = {}, generator = {}, bergwerk = {}, werkstatt = {}, army = {} }
  local building = { generator = 0, bergwerk = 0, werkstatt = 0 }
  for _, u in ipairs(units) do
    local role = ROLE[GetUnitDefID(u)]
    if role then
      local _, _, _, _, buildProgress = Spring.GetUnitHealth(u)
      if buildProgress and buildProgress < 1 then
        if building[role] then building[role] = building[role] + 1 end
      else
        byRole[role][#byRole[role] + 1] = u
      end
    end
  end
  if #byRole.hq > 0 then
    local x, _, z = GetUnitPosition(byRole.hq[1])
    st.hx, st.hz = x, z
  end

  local m, mStor, _, mInc = Spring.GetTeamResources(teamID, "metal")
  local e, eStor, _, eInc, eExp = Spring.GetTeamResources(teamID, "energy")

  -- Basiskern: Bautrupps nachbauen
  local wantBuilders = 3 + math.min(2, math.floor(#byRole.bergwerk / 3))
  if #byRole.hq > 0 and #byRole.builder < wantBuilders and Spring.GetFactoryCommandCount(byRole.hq[1]) == 0 then
    Spring.GiveOrderToUnit(byRole.hq[1], -k.builder, {}, {})
  end

  -- Bautrupps
  for _, b in ipairs(byRole.builder) do
    if isIdle(b) then
      local plan
      local werkstaetten = #byRole.werkstatt + building.werkstatt
      local energyLow = (e < eStor * 0.25) or (eInc < eExp * 1.05)
      if werkstaetten == 0 and (#byRole.bergwerk >= 2 or m >= 330) then
        plan = "werkstatt"
      elseif energyLow and building.generator == 0 then
        plan = "generator"
      elseif #byRole.bergwerk + building.bergwerk < 14 then
        plan = "bergwerk"
      elseif werkstaetten < 2 and m > 500 then
        plan = "werkstatt"
      elseif building.generator == 0 and #byRole.generator < 10 then
        plan = "generator"
      end
      local ok = false
      if plan == "bergwerk" then
        local x, y, z, spot = bergwerkSite(st, k.bergwerk)
        if x then
          st.reserved[spot] = st.frame + 30 * 60
          Spring.GiveOrderToUnit(b, -k.bergwerk, { x, y, z, 0 }, {})
          building.bergwerk = building.bergwerk + 1
          ok = true
        elseif energyLow then
          plan = "generator"
        end
      end
      if not ok and (plan == "generator" or plan == "werkstatt") then
        local udid = k[plan]
        local x, y, z = findBuildSite(st, udid)
        if x then
          Spring.GiveOrderToUnit(b, -udid, { x, y, z, st.facing }, {})
          building[plan] = building[plan] + 1
          ok = true
        end
      end
      if not ok and #byRole.werkstatt > 0 then
        Spring.GiveOrderToUnit(b, CMD_GUARD, { byRole.werkstatt[1] }, {})
      end
    end
  end

  -- Werkstätten: laufend produzieren (Mischung je Volk)
  for _, f in ipairs(byRole.werkstatt) do
    if Spring.GetFactoryCommandCount(f) < 2 then
      st.mixIdx = st.mixIdx % #k.army + 1
      Spring.GiveOrderToUnit(f, -k.army[st.mixIdx], {}, {})
      if #byRole.builder < 2 then Spring.GiveOrderToUnit(f, -k.builder, {}, {}) end
    end
  end

  -- Armee: sammeln, Wellen, Verteidigung
  local army = byRole.army
  local ex, ez = enemyStart(teamID)
  if st.defendUntil > st.frame and st.defendX then
    for _, u in ipairs(army) do
      if not st.attacking[u] then Spring.GiveOrderToUnit(u, CMD_FIGHT, { st.defendX, 0, st.defendZ }, {}) end
    end
  else
    local idleHome = 0
    for _, u in ipairs(army) do
      if not st.attacking[u] then
        idleHome = idleHome + 1
        if isIdle(u) then
          local x, _, z = GetUnitPosition(u)
          if dist2(x, z, st.rallyX, st.rallyZ) > 200 * 200 then
            Spring.GiveOrderToUnit(u, CMD_MOVE, { st.rallyX + math.random(-90, 90), 0, st.rallyZ + math.random(-90, 90) }, {})
          end
        end
      end
    end
    if ex and (idleHome >= st.waveSize or (st.frame > 30 * 60 * 14 and idleHome >= 4)) then
      for _, u in ipairs(army) do
        if not st.attacking[u] then
          st.attacking[u] = true
          Spring.GiveOrderToUnit(u, CMD_FIGHT, { ex + math.random(-120, 120), 0, ez + math.random(-120, 120) }, {})
        end
      end
      st.waves = st.waves + 1
      st.waveSize = st.waveSize + 3
      Spring.Echo(string.format("[PlanX KI] Team %d: Angriffswelle %d mit %d Einheiten", teamID, st.waves, idleHome))
    end
  end
  -- Angreifer ohne Befehl: nächsten Gegner suchen
  for u in pairs(st.attacking) do
    if Spring.ValidUnitID(u) and not Spring.GetUnitIsDead(u) then
      if isIdle(u) then
        local enemy = Spring.GetUnitNearestEnemy(u, 9000, false)
        local x, z = ex, ez
        if enemy then
          local px, _, pz = GetUnitPosition(enemy)
          x, z = px, pz
        end
        if x then Spring.GiveOrderToUnit(u, CMD_FIGHT, { x, 0, z }, {}) end
      end
    else
      st.attacking[u] = nil
    end
  end
end

-- ---------- Engine-Aufrufe ----------
function gadget:Initialize()
  -- Spieloption planx_autopilot: Liste von Teams (z. B. "0"), die die KI zusätzlich steuert,
  -- etwa für Vorführungen mit einem menschlichen Spieler im Team
  local auto = {}
  for id in tostring((Spring.GetModOptions() or {}).planx_autopilot or ""):gmatch("%d+") do auto[tonumber(id)] = true end
  for _, t in ipairs(Spring.GetTeamList()) do
    if Spring.GetTeamLuaAI(t) == AI_NAME or auto[t] then
      teams[t] = { frame = 0, mixIdx = 0, reserved = {}, attacking = {}, waves = 0, waveSize = 8, defendUntil = -1 }
    end
  end
  if next(teams) == nil then
    gadgetHandler:RemoveGadget(self)
  end
end

local function setupTeam(teamID, st)
  local x, _, z = Spring.GetTeamStartPosition(teamID)
  st.hx, st.hz = x, z
  local dx, dz = Game.mapSizeX / 2 - x, Game.mapSizeZ / 2 - z
  if math.abs(dx) > math.abs(dz) then st.facing = dx > 0 and 1 or 3 else st.facing = dz > 0 and 0 or 2 end
  local len = math.sqrt(dx * dx + dz * dz)
  st.frontX, st.frontZ = x + dx / len * 160, z + dz / len * 160
  st.rallyX, st.rallyZ = x + dx / len * 520, z + dz / len * 520
  st.angleSeed = math.atan2(-dz, -dx) -- zuerst hinter der Basis bauen
  local units = Spring.GetTeamUnits(teamID)
  for _, u in ipairs(units) do
    local ud = UnitDefs[GetUnitDefID(u)]
    local faction = ud.customParams and ud.customParams.faction
    if faction then st.kind = KIND[faction]; break end
  end
  st.kind = st.kind or KIND.terraner
end

function gadget:GameFrame(f)
  if f < 3 then return end
  if not spots then
    spots = findSpots()
    Spring.Echo(string.format("[PlanX KI] %d Erzfelder gefunden", #spots))
  end
  for teamID, st in pairs(teams) do
    if not st.kind then setupTeam(teamID, st) end
    if (f + teamID * 7) % THINK_EVERY == 0 then
      st.frame = f
      local _, _, isDead = Spring.GetTeamInfo(teamID, false)
      if not isDead then think(teamID, st) end
    end
  end
end

function gadget:UnitDamaged(unitID, unitDefID, unitTeam, damage, paralyzer, weaponDefID, projectileID, attackerID)
  local st = teams[unitTeam]
  if not st or not attackerID then return end
  local ud = UnitDefs[unitDefID]
  if ud.isBuilding or ud.isFactory or ud.speed == 0 or ROLE[unitDefID] == "builder" then
    local x, _, z = GetUnitPosition(attackerID)
    if x then
      st.defendX, st.defendZ = x, z
      st.defendUntil = (st.frame or 0) + 30 * 20
    end
  end
end

function gadget:UnitDestroyed(unitID, unitDefID, unitTeam)
  local st = teams[unitTeam]
  if st then st.attacking[unitID] = nil end
end
