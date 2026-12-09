-- Gemeinsames Einheitenskript (Lua Unit Script) für alle PlanX-Platzhaltermodelle.
-- Es arbeitet mit den Teilenamen, die recoil/tools/lib/models.js vergibt, und überspringt fehlende Teile.

local P = Spring.GetUnitPieceMap(unitID)
local base = piece("base")
local body = P.body or base
local turret = P.turret
local sleeve = P.sleeve
local spinner = P.spinner
local buildspot = P.buildspot

local function collect(names)
  local list = {}
  for _, n in ipairs(names) do
    if P[n] then list[#list + 1] = P[n] end
  end
  return list
end
local nanos = collect({ "nano", "nano1", "nano2", "nano3", "nano4" })
local flares = collect({ "flare", "flare1", "flare2" })
local barrels = collect({ "barrel1", "barrel2" })
local legs = collect({ "leg1", "leg2", "leg3", "leg4", "leg5", "leg6" })

local ud = UnitDefs[unitDefID]
local isFactory = ud.isFactory
local isBuilding = ud.isBuilding or ud.isFactory or (ud.speed == 0)

local SIG_AIM, SIG_WALK, SIG_RESTORE = 1, 2, 4
local flareIdx, nanoIdx = 1, 1
local rad = math.rad

function script.Create()
  if spinner then
    Spin(spinner, y_axis, rad(isFactory and 25 or 70), rad(10))
  end
end

-- Laufanimation für Beine: abwechselnd vor und zurück, Körper wippt
local function Walk()
  SetSignalMask(SIG_WALK)
  local swing, speed = rad(24), rad(150)
  while true do
    for i, leg in ipairs(legs) do Turn(leg, x_axis, (i % 2 == 0) and swing or -swing, speed) end
    if body ~= base then Move(body, y_axis, 0.8, 8) end
    Sleep(260)
    for i, leg in ipairs(legs) do Turn(leg, x_axis, (i % 2 == 0) and -swing or swing, speed) end
    if body ~= base then Move(body, y_axis, 0, 8) end
    Sleep(260)
  end
end

function script.StartMoving()
  if #legs > 0 then
    Signal(SIG_WALK)
    StartThread(Walk)
  end
end

function script.StopMoving()
  if #legs > 0 then
    Signal(SIG_WALK)
    for _, leg in ipairs(legs) do Turn(leg, x_axis, 0, rad(150)) end
    if body ~= base then Move(body, y_axis, 0, 8) end
  end
end

-- Waffen
local function RestoreAfterDelay()
  SetSignalMask(SIG_RESTORE)
  Sleep(3000)
  if turret then Turn(turret, y_axis, 0, rad(90)) end
  if sleeve then Turn(sleeve, x_axis, 0, rad(60)) end
end

function script.AimFromWeapon(num)
  return turret or body
end

function script.QueryWeapon(num)
  return flares[flareIdx] or turret or body
end

function script.AimWeapon(num, heading, pitch)
  Signal(SIG_AIM)
  SetSignalMask(SIG_AIM)
  if turret then Turn(turret, y_axis, heading, rad(240)) end
  if sleeve then Turn(sleeve, x_axis, -pitch, rad(160)) end
  if turret then WaitForTurn(turret, y_axis) end
  if sleeve then WaitForTurn(sleeve, x_axis) end
  Signal(SIG_RESTORE)
  StartThread(RestoreAfterDelay)
  return true
end

function script.FireWeapon(num)
  local barrel = barrels[flareIdx]
  if barrel then
    Move(barrel, z_axis, -2.5)
    Move(barrel, z_axis, 0, 6)
  end
  if #flares > 1 then flareIdx = flareIdx % #flares + 1 end
end

-- Bauen
function script.QueryNanoPiece()
  local p = nanos[nanoIdx] or body
  if #nanos > 1 then nanoIdx = nanoIdx % #nanos + 1 end
  return p
end

function script.StartBuilding(heading, pitch)
  if turret and not isBuilding then
    Turn(turret, y_axis, heading, rad(240))
    if sleeve then Turn(sleeve, x_axis, -pitch, rad(160)) end
  end
  SetUnitValue(COB.INBUILDSTANCE, 1)
end

function script.StopBuilding()
  SetUnitValue(COB.INBUILDSTANCE, 0)
  if turret and not isBuilding then
    Turn(turret, y_axis, 0, rad(120))
    if sleeve then Turn(sleeve, x_axis, 0, rad(120)) end
  end
end

-- Fabriken: Ausgang öffnen, solange aktiv
function script.QueryBuildInfo()
  return buildspot or base
end

function script.Activate()
  if isFactory then
    SetUnitValue(COB.YARD_OPEN, 1)
    SetUnitValue(COB.INBUILDSTANCE, 1)
    SetUnitValue(COB.BUGGER_OFF, 1)
  end
  return 1
end

function script.Deactivate()
  if isFactory then
    SetUnitValue(COB.YARD_OPEN, 0)
    SetUnitValue(COB.INBUILDSTANCE, 0)
    SetUnitValue(COB.BUGGER_OFF, 0)
  end
  return 0
end

function script.Killed(recentDamage, maxHealth)
  local severity = recentDamage / maxHealth
  if turret then Explode(turret, SFX.FALL + SFX.SMOKE + SFX.FIRE) end
  if sleeve and severity > 0.3 then Explode(sleeve, SFX.FALL + SFX.SMOKE) end
  if severity > 0.6 and body ~= base then Explode(body, SFX.SHATTER) end
  return 1
end
