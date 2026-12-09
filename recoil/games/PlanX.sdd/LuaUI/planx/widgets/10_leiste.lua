-- Obere Leiste: Volk, Legierung (Metall), Energie, Einheitenzahl, Spielzeit, Tempo
local W = { name = "Leiste", layer = 10 }
local px = UI.px

local RES = {
  { key = "metal", label = "LEGIERUNG", tip = "Legierung (Metall)",
    text = "Gewonnen von Bergwerken auf Erzfeldern und vom Basiskern.\nBalken: Lagerstand. Grün: Ertrag pro Sekunde, Rot: Verbrauch." },
  { key = "energy", label = "ENERGIE", tip = "Energie",
    text = "Erzeugt von Generatoren und vom Basiskern.\nBauen verbraucht Legierung und Energie gleichzeitig." },
}
local boxes = {}
local stats = {}

function W:ViewResize()
  local L = UI.L.top
  local w = px(360)
  local x = math.floor(UI.vsx * 0.5 - w - px(10))
  boxes[1] = { x, L[2] + px(3), x + w, L[4] - px(3) }
  boxes[2] = { x + w + px(20), L[2] + px(3), x + 2 * w + px(20), L[4] - px(3) }
end

function W:Update()
  local team = UI.myTeam
  for i, r in ipairs(RES) do
    local cur, stor, pull, inc, exp = Spring.GetTeamResources(team, r.key)
    stats[i] = { cur = cur or 0, stor = stor or 1, inc = inc or 0, exp = exp or 0, pull = pull or 0 }
  end
end

local function drawRes(i)
  local r, b, st, t = RES[i], boxes[i], stats[i], UI.theme
  if not st then return end
  local col = i == 1 and t.metal or t.energy
  local h = b[4] - b[2]
  local fs = px(12)
  -- Symbol: Raute
  local cx, cy, d = b[1] + px(12), b[2] + h / 2, px(7)
  UI.Color(col)
  gl.BeginEnd(GL.QUADS, function() gl.Vertex(cx, cy - d); gl.Vertex(cx + d, cy); gl.Vertex(cx, cy + d); gl.Vertex(cx - d, cy) end)
  UI.Text(r.label, b[1] + px(26), b[2] + h / 2 + px(2), fs, "o", t.muted)
  local val = UI.Format(st.cur)
  UI.Text(val, b[1] + px(26), b[2] + px(4), px(15), "o", t.text)
  local vw = UI.TextWidth(val, px(15))
  UI.Text("/" .. UI.Format(st.stor), b[1] + px(28) + vw, b[2] + px(4), px(11), "o", t.muted)
  -- Lagerbalken
  local bx1, bx2 = b[1] + px(118), b[3] - px(92)
  local low = st.cur < st.stor * 0.08
  UI.Bar(bx1, b[2] + h / 2 - px(4), bx2, b[2] + h / 2 + px(4), st.cur / math.max(1, st.stor),
    low and { 1, 0.35, 0.25, 1 } or col)
  -- Ertrag und Verbrauch
  UI.Text(string.format("+%.1f", st.inc), b[3] - px(84), b[2] + h / 2 + px(1), px(13), "o", { 0.45, 1, 0.45 })
  UI.Text(string.format("-%.1f", st.exp), b[3] - px(84), b[2] + px(3), px(11), "o", { 1, 0.5, 0.45 })
  local net = st.inc - st.exp
  UI.Text(net >= 0 and "▲" or "▼", b[3] - px(22), b[2] + h / 2 - px(5), px(12), "o", net >= 0 and { 0.45, 1, 0.45 } or { 1, 0.45, 0.4 })
end

function W:DrawScreen()
  local L, t = UI.L.top, UI.theme
  -- Grund und Akzentlinie
  UI.Gradient(L[1], L[2], L[3], L[4], t.bg2, t.bg)
  UI.Color(t.accentDim, 0.9)
  gl.Rect(L[1], L[2], L[3], L[2] + 1)
  UI.Color(t.accent, 0.9)
  gl.Rect(L[1], L[2], L[1] + px(260), L[2] + px(2))
  gl.Rect(L[3] - px(260), L[2], L[3], L[2] + px(2))
  -- Volk
  local h = L[4] - L[2]
  local cx, cy, d = L[1] + px(22), L[2] + h / 2, px(10)
  UI.Color(t.accent)
  gl.BeginEnd(GL.QUADS, function() gl.Vertex(cx, cy - d); gl.Vertex(cx + d, cy); gl.Vertex(cx, cy + d); gl.Vertex(cx - d, cy) end)
  UI.Color(t.bg)
  local e = d * 0.45
  gl.BeginEnd(GL.QUADS, function() gl.Vertex(cx, cy - e); gl.Vertex(cx + e, cy); gl.Vertex(cx, cy + e); gl.Vertex(cx - e, cy) end)
  UI.Text(t.title, L[1] + px(40), L[2] + h / 2 + px(1), px(14), "o", t.text)
  local sub = UI.spec and "Beobachter · Ansicht Team " .. UI.myTeam or "PlanX · Landezone"
  UI.Text(sub, L[1] + px(40), L[2] + px(5), px(11), "o", t.muted)
  -- Ressourcen
  for i = 1, #RES do
    local b = boxes[i]
    gl.Color(0, 0, 0, 0.25)
    gl.Rect(b[1], b[2], b[3], b[4])
    drawRes(i)
  end
  -- Rechts: Einheiten, Zeit, Tempo
  local units = Spring.GetTeamUnitCount(UI.myTeam) or 0
  local _, speed, paused = Spring.GetGameSpeed()
  local clock = UI.Clock(Spring.GetGameSeconds())
  local right = string.format("%sEinheiten %s%d    %sZeit %s%s    %sTempo %s%.1f×%s",
    UI.Code(t.muted), UI.Code(t.text), units, UI.Code(t.muted), UI.Code(t.text), clock,
    UI.Code(t.muted), UI.Code(t.text), speed or 1, paused and (UI.Code({ 1, 0.5, 0.4 }) .. "  PAUSE") or "")
  gl.Text(right, L[3] - px(16), L[2] + h / 2 - px(6), px(13), "or")
end

function W:IsAbove(x, y) return y >= UI.L.top[2] end

function W:Tooltip(x, y)
  for i, b in ipairs(boxes) do
    if UI.Inside(x, y, b) then
      local st = stats[i]
      local extra = st and string.format("\nLager %d / %d, Ertrag %.1f/s, Verbrauch %.1f/s", st.cur, st.stor, st.inc, st.exp) or ""
      return RES[i].tip, RES[i].text .. extra
    end
  end
  if y >= UI.L.top[2] then return UI.theme.title, "Obere Leiste: Rohstoffe, Einheitenzahl, Spielzeit und Tempo." end
end

function W:MousePress(x, y) return y >= UI.L.top[2] end

return W
