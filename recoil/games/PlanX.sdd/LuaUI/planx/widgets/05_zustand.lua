-- Zustandsbalken über beschädigten Einheiten und Baufortschritt über Rohbauten (in der Spielwelt).
local W = { name = "Zustand", layer = 5 }
local px = UI.px

local list = {}
local acc = 1

function W:Update(dt)
  acc = acc + dt
  if acc < 0.15 then return end
  acc = 0
  list = {}
  local units = Spring.GetVisibleUnits(-1, 30, false) or {}
  for _, u in ipairs(units) do
    local hp, maxHp, _, _, build = Spring.GetUnitHealth(u)
    if hp and maxHp and (hp < maxHp * 0.995 or (build and build < 1)) then
      list[#list + 1] = { u = u, hp = hp / maxHp, build = build }
      if #list > 160 then break end
    end
  end
end

function W:DrawScreen()
  local t = UI.theme
  local cx, cy, cz = Spring.GetCameraPosition()
  for _, e in ipairs(list) do
    local x, y, z = Spring.GetUnitPosition(e.u)
    if x then
      local h = Spring.GetUnitHeight(e.u) or 20
      local sx, sy, sz = Spring.WorldToScreenCoords(x, y + h + 6, z)
      if sz and sz < 1 and sx > 0 and sx < UI.vsx and sy > 0 and sy < UI.vsy then
        local d = math.sqrt((cx - x) ^ 2 + (cy - y) ^ 2 + (cz - z) ^ 2)
        local r = Spring.GetUnitRadius(e.u) or 16
        local w = math.max(px(18), math.min(px(90), r * 2200 / math.max(200, d)))
        local bh = math.max(3, px(4))
        if e.build and e.build < 1 then
          UI.Bar(sx - w / 2, sy, sx + w / 2, sy + bh, e.build, t.accent)
          sy = sy + bh + 1
        end
        if e.hp < 0.995 then UI.Bar(sx - w / 2, sy, sx + w / 2, sy + bh, e.hp, UI.HealthColor(e.hp)) end
      end
    end
  end
end

return W
