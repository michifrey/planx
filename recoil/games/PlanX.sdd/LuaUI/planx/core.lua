-- PlanX-Oberfläche: Widget-Rahmen, Thema und Zeichenhilfen.
-- Jedes Widget in LuaUI/planx/widgets/ gibt eine Tabelle zurück. Felder:
--   name, layer (kleiner = früher gezeichnet, Maus zuerst an hohe Ebenen)
--   Callins wie Initialize, Update(dt), DrawScreen, DrawWorld, ViewResize(vsx, vsy),
--   MousePress(x, y, b) -> true übernimmt die Maus, MouseMove, MouseRelease, MouseWheel(up, value),
--   IsAbove(x, y) -> true, wenn die Maus über dem Widget ist, Tooltip(x, y) -> Titel, Text,
--   CommandsChanged(commands), UnitFinished, UnitDamaged, UnitDestroyed, UnitIdle, GameFrame,
--   GameOver(winners), AddConsoleLine(msg, prio), KeyPress(key, mods)
-- Fehler in einem Widget schalten nur dieses Widget ab.

UI = {}
local widgets = {}
local byName = {}
local mouseOwner = nil

local spEcho = Spring.Echo

---------------------------------------------------------------------------
-- Thema je Volk
---------------------------------------------------------------------------
local THEMES = {
  Terraner = {
    name = "Terraner", title = "KONVENT DER TERRANER",
    bg = { 0.045, 0.07, 0.10, 0.90 }, bg2 = { 0.08, 0.12, 0.17, 0.92 },
    accent = { 0.36, 0.78, 1.0, 1 }, accentDim = { 0.20, 0.45, 0.62, 1 },
    text = { 0.86, 0.93, 1.0, 1 }, muted = { 0.55, 0.66, 0.76, 1 },
    metal = { 0.72, 0.80, 0.88, 1 }, energy = { 1.0, 0.86, 0.30, 1 },
  },
  Heliopathen = {
    name = "Heliopathen", title = "HELIOPATHEN",
    bg = { 0.10, 0.065, 0.045, 0.90 }, bg2 = { 0.16, 0.10, 0.07, 0.92 },
    accent = { 1.0, 0.68, 0.28, 1 }, accentDim = { 0.62, 0.38, 0.16, 1 },
    text = { 1.0, 0.93, 0.84, 1 }, muted = { 0.76, 0.62, 0.50, 1 },
    metal = { 0.86, 0.78, 0.68, 1 }, energy = { 1.0, 0.82, 0.36, 1 },
  },
}
UI.themes = THEMES

function UI.TeamSide(teamID)
  local _, _, _, _, side = Spring.GetTeamInfo(teamID, false)
  if side and THEMES[side] then return side end
  if side and side:lower():find("helio") then return "Heliopathen" end
  return (teamID % 2 == 1) and "Heliopathen" or "Terraner"
end

function UI.RefreshTheme()
  UI.myTeam = Spring.GetMyTeamID()
  UI.myAlly = Spring.GetMyAllyTeamID()
  UI.spec, UI.fullView = Spring.GetSpectatingState()
  UI.side = UI.TeamSide(UI.myTeam)
  UI.theme = THEMES[UI.side]
end

---------------------------------------------------------------------------
-- Masse
---------------------------------------------------------------------------
function UI.Resize(vsx, vsy)
  UI.vsx, UI.vsy = vsx, vsy
  UI.s = math.max(0.65, math.min(vsy / 1080, vsx / 1700))
  UI.Layout()
end
function UI.px(v) return math.floor(v * UI.s + 0.5) end

-- Gemeinsames Layout aller Bausteine (Rechtecke {x1, y1, x2, y2})
function UI.Layout()
  local px, vsx, vsy = UI.px, UI.vsx, UI.vsy
  local m = px(8)
  local L = {}
  L.top = { 0, vsy - px(40), vsx, vsy }
  local mmW = px(300)
  local mmH = math.floor(mmW * Game.mapSizeZ / Game.mapSizeX + 0.5)
  L.minimap = { m + px(7), m + px(7), m + px(7) + mmW, m + px(7) + mmH }
  L.mmFrame = { m, m, L.minimap[3] + px(7), L.minimap[4] + px(7) }
  local btn = px(64)
  L.btn = btn
  L.gap = px(5)
  local ordW = 5 * btn + 4 * L.gap + px(24)
  L.orders = { vsx - m - ordW, m, vsx - m, m + px(286) }
  L.sel = { L.mmFrame[3] + m, m, L.orders[1] - m, m + px(170) }
  L.messages = { m + px(4), L.top[2] - px(10) }
  UI.L = L
end

---------------------------------------------------------------------------
-- Zeichenhilfen (Bildschirmkoordinaten, Ursprung unten links)
---------------------------------------------------------------------------
local glColor, glRect, glTexRect, glTexture, glText = gl.Color, gl.Rect, gl.TexRect, gl.Texture, gl.Text
local glBeginEnd, glVertex = gl.BeginEnd, gl.Vertex

function UI.Color(c, a) glColor(c[1], c[2], c[3], a or c[4] or 1) end

-- Farbe als Textcode
function UI.Code(c)
  local function b(v) return string.char(math.max(1, math.min(255, math.floor(v * 255)))) end
  return "\255" .. b(c[1]) .. b(c[2]) .. b(c[3])
end

-- Senkrechter Verlauf
function UI.Gradient(x1, y1, x2, y2, cTop, cBottom)
  glBeginEnd(GL.QUADS, function()
    glColor(cBottom[1], cBottom[2], cBottom[3], cBottom[4] or 1)
    glVertex(x1, y1); glVertex(x2, y1)
    glColor(cTop[1], cTop[2], cTop[3], cTop[4] or 1)
    glVertex(x2, y2); glVertex(x1, y2)
  end)
end

-- Achteckiges Feld mit abgeschrägten Ecken
local function chamferPts(x1, y1, x2, y2, c)
  return {
    { x1 + c, y1 }, { x2 - c, y1 }, { x2, y1 + c }, { x2, y2 - c },
    { x2 - c, y2 }, { x1 + c, y2 }, { x1, y2 - c }, { x1, y1 + c },
  }
end

function UI.Panel(x1, y1, x2, y2, opt)
  opt = opt or {}
  local t = UI.theme
  local c = opt.chamfer or UI.px(10)
  local pts = chamferPts(x1, y1, x2, y2, c)
  local top, bot = opt.bg2 or t.bg2, opt.bg or t.bg
  local h = y2 - y1
  glBeginEnd(GL.TRIANGLE_FAN, function()
    local cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    glColor(top[1] * 0.5 + bot[1] * 0.5, top[2] * 0.5 + bot[2] * 0.5, top[3] * 0.5 + bot[3] * 0.5, bot[4])
    glVertex(cx, cy)
    for i = 1, #pts + 1 do
      local p = pts[(i - 1) % #pts + 1]
      local f = (p[2] - y1) / h
      glColor(bot[1] + (top[1] - bot[1]) * f, bot[2] + (top[2] - bot[2]) * f, bot[3] + (top[3] - bot[3]) * f, bot[4])
      glVertex(p[1], p[2])
    end
  end)
  local a = opt.accent or t.accentDim
  glColor(a[1], a[2], a[3], opt.borderAlpha or 0.85)
  gl.LineWidth(math.max(1, UI.s))
  glBeginEnd(GL.LINE_LOOP, function()
    for _, p in ipairs(pts) do glVertex(p[1] + 0.5, p[2] + 0.5) end
  end)
  gl.LineWidth(1)
  if opt.title then
    local fs = UI.px(13)
    UI.Color(t.accent)
    glRect(x1 + c + UI.px(4), y2 - UI.px(2), x1 + c + UI.px(40), y2)
    glText(UI.Code(t.muted) .. opt.title, x1 + c + UI.px(4), y2 - UI.px(6) - fs, fs, "o")
  end
end

-- Füllbalken mit Rahmen
function UI.Bar(x1, y1, x2, y2, frac, col, opt)
  opt = opt or {}
  frac = math.max(0, math.min(1, frac or 0))
  glColor(0, 0, 0, 0.55)
  glRect(x1, y1, x2, y2)
  local w = (x2 - x1 - 2) * frac
  if w > 0 then
    UI.Gradient(x1 + 1, y1 + 1, x1 + 1 + w, y2 - 1,
      { math.min(1, col[1] * 1.25), math.min(1, col[2] * 1.25), math.min(1, col[3] * 1.25), 1 },
      { col[1] * 0.7, col[2] * 0.7, col[3] * 0.7, 1 })
  end
  if opt.marker then
    glColor(1, 1, 1, 0.8)
    local mx = x1 + 1 + (x2 - x1 - 2) * math.max(0, math.min(1, opt.marker))
    glRect(mx - 1, y1, mx + 1, y2)
  end
  glColor(1, 1, 1, 0.18)
  glRect(x1, y2 - 1, x2, y2)
end

function UI.Text(s, x, y, size, opt, col)
  if col then s = UI.Code(col) .. s end
  glText(s, x, y, size, opt or "o")
end

function UI.TextWidth(s, size) return gl.GetTextWidth(s) * size end

function UI.Icon(tex, x1, y1, x2, y2, a)
  glColor(1, 1, 1, a or 1)
  glTexture(tex)
  glTexRect(x1, y1, x2, y2)
  glTexture(false)
end

function UI.Inside(x, y, r) return r and x >= r[1] and x <= r[3] and y >= r[2] and y <= r[4] end

-- Gesundheitsfarbe grün -> gelb -> rot
function UI.HealthColor(f)
  f = math.max(0, math.min(1, f))
  if f > 0.5 then return { (1 - f) * 2, 0.9, 0.25, 1 } end
  return { 1, f * 1.8, 0.2, 1 }
end

function UI.Format(n)
  if n >= 10000 then return string.format("%.1fk", n / 1000) end
  return string.format("%d", math.floor(n + 0.5))
end

function UI.Clock(sec)
  sec = math.floor(sec)
  return string.format("%d:%02d", math.floor(sec / 60), sec % 60)
end

-- Kurzname einer Einheitendefinition
function UI.DefName(ud) return ud.translatedHumanName or ud.humanName or ud.name end

---------------------------------------------------------------------------
-- Meldungen (von Widgets angezeigt, von allen aufrufbar)
---------------------------------------------------------------------------
local t0 = Spring.GetTimer()
-- Wanduhr in Sekunden seit Start der Oberfläche
function UI.Now() return Spring.DiffTimers(Spring.GetTimer(), t0) end

UI.messages = {}
function UI.Notify(text, col, prio)
  local m = UI.messages
  m[#m + 1] = { text = text, col = col, t = UI.Now(), prio = prio or 1 }
  if #m > 30 then table.remove(m, 1) end
end

---------------------------------------------------------------------------
-- Widget-Verwaltung
---------------------------------------------------------------------------
local function call(w, fname, ...)
  local f = w[fname]
  if not f then return nil end
  local ok, a, b, c = pcall(f, w, ...)
  if not ok then
    spEcho("[PlanX UI] Fehler in " .. (w.name or "?") .. "." .. fname .. ": " .. tostring(a))
    w.disabled = true
    return nil
  end
  return a, b, c
end

local function each(fname, ...)
  for i = 1, #widgets do
    local w = widgets[i]
    if not w.disabled then call(w, fname, ...) end
  end
end

-- Maus- und Tooltip-Abfragen gehen von der obersten Ebene nach unten
local function eachReverse(fname, ...)
  for i = #widgets, 1, -1 do
    local w = widgets[i]
    if not w.disabled and w[fname] then
      local a, b, c = call(w, fname, ...)
      if a then return w, a, b, c end
    end
  end
  return nil
end

function UI.Widget(name) return byName[name] end

-- Tooltip des obersten Widgets unter der Maus: Titel, Text
function UI.QueryTooltip(x, y)
  local w, title, text = eachReverse("Tooltip", x, y)
  if w then return title, text end
end

local function loadWidgets()
  local files = VFS.DirList("LuaUI/planx/widgets/", "*.lua", VFS.ZIP)
  table.sort(files)
  for _, file in ipairs(files) do
    local chunk, err = VFS.Include(file, setmetatable({}, { __index = _G }), VFS.ZIP)
    if type(chunk) == "table" then
      chunk.name = chunk.name or file
      chunk.layer = chunk.layer or 0
      widgets[#widgets + 1] = chunk
      byName[chunk.name] = chunk
    else
      spEcho("[PlanX UI] Widget nicht geladen: " .. file .. " " .. tostring(err))
    end
  end
  table.sort(widgets, function(a, b) return a.layer < b.layer end)
end

---------------------------------------------------------------------------
-- Engine-Callins
---------------------------------------------------------------------------
UI.commands = {}

-- Die Standard-Befehlsleiste der Engine bleibt leer; die Befehle zeichnet das Widget "Befehle".
function LayoutButtons(xIcons, yIcons, cmdCount, commands)
  local list = {}
  for i = 1, cmdCount do
    local c = commands[i]
    if c then list[#list + 1] = c end
  end
  UI.commands = list
  each("CommandsChanged", list)
  return "", xIcons, yIcons, {}, {}, {}, {}, {}, {}, {}, {}
end

function ConfigureLayout() end

function ViewResize(vsx, vsy)
  UI.Resize(vsx, vsy)
  each("ViewResize", vsx, vsy)
end

local lastTeam
function Update(dt)
  local team = Spring.GetMyTeamID()
  if team ~= lastTeam then
    lastTeam = team
    UI.RefreshTheme()
    each("TeamChanged", team)
  end
  each("Update", dt or Spring.GetLastUpdateSeconds())
end

function DrawScreen()
  each("DrawScreen")
end

function DrawWorld()
  each("DrawWorld")
end

function DrawInMiniMap(sx, sy)
  each("DrawInMiniMap", sx, sy)
end

function IsAbove(x, y)
  return eachReverse("IsAbove", x, y) ~= nil
end

function GetTooltip(x, y)
  local w, title, text = eachReverse("Tooltip", x, y)
  if w then
    UI.hoverTip = { title = title, text = text }
    return (title or "") .. "\n" .. (text or "")
  end
  return ""
end

function MousePress(x, y, button)
  local w = eachReverse("MousePress", x, y, button)
  mouseOwner = w
  return w ~= nil
end

function MouseMove(x, y, dx, dy, button)
  if mouseOwner and mouseOwner.MouseMove then call(mouseOwner, "MouseMove", x, y, dx, dy, button) end
end

function MouseRelease(x, y, button)
  if mouseOwner and mouseOwner.MouseRelease then call(mouseOwner, "MouseRelease", x, y, button) end
  mouseOwner = nil
  return -1
end

function MouseWheel(up, value)
  local x, y = Spring.GetMouseState()
  for i = #widgets, 1, -1 do
    local w = widgets[i]
    if not w.disabled and w.MouseWheel and w.IsAbove and call(w, "IsAbove", x, y) then
      return call(w, "MouseWheel", up, value) and true or false
    end
  end
  return false
end

function KeyPress(key, mods, isRepeat)
  return eachReverse("KeyPress", key, mods, isRepeat) ~= nil
end

function AddConsoleLine(msg, priority) each("AddConsoleLine", msg, priority) end
function GameFrame(f) each("GameFrame", f) end
function GameStart() each("GameStart") end
function GameOver(winners) each("GameOver", winners) end
function UnitCreated(u, ud, team, builder) each("UnitCreated", u, ud, team, builder) end
function UnitFinished(u, ud, team) each("UnitFinished", u, ud, team) end
function UnitFromFactory(u, ud, team, factID, factDefID) each("UnitFromFactory", u, ud, team, factID, factDefID) end
function UnitDestroyed(u, ud, team, attacker, attackerDefID, attackerTeam) each("UnitDestroyed", u, ud, team, attacker, attackerDefID, attackerTeam) end
function UnitDamaged(u, ud, team, damage, paralyzer, weaponDefID, projectileID, attacker, attackerDefID, attackerTeam)
  each("UnitDamaged", u, ud, team, damage, paralyzer, weaponDefID, projectileID, attacker, attackerDefID, attackerTeam)
end
function UnitIdle(u, ud, team) each("UnitIdle", u, ud, team) end
function Shutdown() each("Shutdown") end

---------------------------------------------------------------------------
-- Start
---------------------------------------------------------------------------
UI.Resize(Spring.GetViewGeometry())
UI.RefreshTheme()
lastTeam = UI.myTeam

-- Eingebaute Anzeigen der Engine abschalten, die eigene Oberfläche ersetzt sie
Spring.SendCommands("resbar 0", "tooltip 0", "console 0", "clock 0", "fps 0", "speed 0", "info 0")
Spring.SetDrawSelectionInfo(false)

loadWidgets()
each("Initialize")
each("ViewResize", UI.vsx, UI.vsy)
Spring.ForceLayoutUpdate()
spEcho("[PlanX UI] Oberfläche geladen (" .. #widgets .. " Bausteine, " .. UI.side .. ")")
