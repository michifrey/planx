-- Selbsttest für Headless-Läufe (Modoption planx_selftest = Minuten). Schreibt je Minute eine
-- Zeile "PLANX_TEST" ins Protokoll und beendet die Partie bei Sieg oder Zeitablauf.
function gadget:GetInfo()
  return {
    name = "PlanX Selbsttest",
    desc = "Protokoll und Abbruch für automatische KI-gegen-KI-Partien",
    author = "PLANX",
    license = "GNU GPL, v2 or later",
    layer = 100,
    enabled = true,
  }
end

local opts = Spring.GetModOptions()
local MINUTES = tonumber(opts.planx_selftest) or 0
local SPEED = tonumber(opts.planx_speed) or 1
if MINUTES <= 0 then
  return false
end

if gadgetHandler:IsSyncedCode() then
  local kills = {}
  local lastFrame = 0

  local function summary(teamID)
    local counts = { mobile = 0, gebaeude = 0, bergwerk = 0, werkstatt = 0 }
    for _, u in ipairs(Spring.GetTeamUnits(teamID)) do
      local ud = UnitDefs[Spring.GetUnitDefID(u)]
      if ud.isBuilding or ud.isFactory or ud.speed == 0 then counts.gebaeude = counts.gebaeude + 1 else counts.mobile = counts.mobile + 1 end
      if ud.name:find("bergwerk") then
        counts.bergwerk = counts.bergwerk + 1
        counts.foerderung = (counts.foerderung or 0) + (Spring.GetUnitMetalExtraction(u) or 0)
      end
      if ud.name:find("werkstatt") then counts.werkstatt = counts.werkstatt + 1 end
    end
    local m, _, _, mInc = Spring.GetTeamResources(teamID, "metal")
    local e, _, _, eInc = Spring.GetTeamResources(teamID, "energy")
    local _, _, isDead, _, side = Spring.GetTeamInfo(teamID, false)
    return string.format("team=%d seite=%s tot=%s mobil=%d gebaeude=%d bergwerke=%d werkstaetten=%d metall=%d(+%.1f) energie=%d(+%.1f) abschuesse=%d foerderung=%.1f",
      teamID, side or "?", tostring(isDead), counts.mobile, counts.gebaeude, counts.bergwerk, counts.werkstatt, m, mInc, e, eInc, kills[teamID] or 0, counts.foerderung or 0)
  end

  local function report(tag)
    local minute = math.floor(Spring.GetGameFrame() / 1800)
    for _, t in ipairs(Spring.GetTeamList()) do
      if t ~= Spring.GetGaiaTeamID() then
        Spring.Echo(string.format("PLANX_TEST %s minute=%d %s", tag, minute, summary(t)))
      end
    end
  end

  function gadget:UnitDestroyed(unitID, unitDefID, unitTeam, attackerID, attackerDefID, attackerTeam)
    if attackerTeam and attackerTeam ~= unitTeam then kills[attackerTeam] = (kills[attackerTeam] or 0) + 1 end
  end

  function gadget:GameFrame(f)
    lastFrame = f
    if f % 1800 == 0 and f > 0 then report("STAND") end
    if f >= MINUTES * 1800 then
      report("ZEITLIMIT")
      SendToUnsynced("planx_quit")
    end
  end

  function gadget:GameOver(winners)
    report("ENDE")
    local w = {}
    for _, a in ipairs(winners or {}) do w[#w + 1] = tostring(a) end
    Spring.Echo(string.format("PLANX_TEST SIEG minute=%.1f allyteams=%s", lastFrame / 1800, table.concat(w, ",")))
    SendToUnsynced("planx_quit")
  end
else
  local quitting = false
  function gadget:Initialize()
    gadgetHandler:AddSyncAction("planx_quit", function()
      if not quitting then
        quitting = true
        Spring.Echo("PLANX_TEST BEENDET")
        Spring.SendCommands("quitforce")
      end
    end)
  end
  function gadget:GameStart()
    if SPEED > 1 then
      Spring.SendCommands("setmaxspeed " .. SPEED, "setminspeed " .. SPEED)
    end
  end
end
