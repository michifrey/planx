-- Grosses Banner bei Spielende: Sieg, Niederlage oder (beim Zuschauen) wer gewonnen hat.
local W = { name = "Spielende", layer = 95 }
local px = UI.px
local result

function W:GameOver(winners)
  local myAlly = UI.myAlly
  local won = false
  for _, a in ipairs(winners or {}) do if a == myAlly then won = true end end
  if UI.spec then
    local names = {}
    for _, a in ipairs(winners or {}) do
      for _, team in ipairs(Spring.GetTeamList(a) or {}) do names[#names + 1] = UI.themes[UI.TeamSide(team)].name end
    end
    result = { title = #names > 0 and (table.concat(names, " & ") .. " gewinnen") or "Unentschieden", col = UI.theme.accent }
  else
    result = won and { title = "SIEG", sub = "Die Landezone gehört uns.", col = { 0.55, 1, 0.55 } }
      or { title = "NIEDERLAGE", sub = "Der Basiskern ist gefallen.", col = { 1, 0.45, 0.4 } }
  end
end

function W:DrawScreen()
  if not result then return end
  local cx, cy = UI.vsx / 2, UI.vsy * 0.62
  local w, h = px(560), px(120)
  UI.Panel(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, { chamfer = px(16), accent = result.col })
  UI.Text(result.title, cx, cy + px(6), px(40), "oc", result.col)
  if result.sub then UI.Text(result.sub, cx, cy - px(34), px(15), "oc", UI.theme.text) end
end

return W
