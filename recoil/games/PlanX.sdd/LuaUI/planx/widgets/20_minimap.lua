-- Minimap unten links: Engine-Minimap an feste Stelle setzen und einrahmen
local W = { name = "Minimap", layer = 20 }
local px = UI.px

function W:ViewResize()
  local r = UI.L.minimap
  local w, h = r[3] - r[1], r[4] - r[2]
  -- Geometrie: x, y von oben links, Breite, Höhe
  Spring.SendCommands(string.format("minimap geometry %d %d %d %d", r[1], UI.vsy - r[4], w, h))
  Spring.SendCommands("minimap minimize 0")
end

function W:DrawScreen()
  local f, r, t = UI.L.mmFrame, UI.L.minimap, UI.theme
  -- Rahmen in vier Streifen, damit die Karte selbst frei bleibt
  local function band(x1, y1, x2, y2) UI.Gradient(x1, y1, x2, y2, t.bg2, t.bg) end
  band(f[1], f[2], f[3], r[2])
  band(f[1], r[4], f[3], f[4])
  band(f[1], r[2], r[1], r[4])
  band(r[3], r[2], f[3], r[4])
  UI.Color(t.accentDim)
  gl.LineWidth(math.max(1, UI.s))
  gl.BeginEnd(GL.LINE_LOOP, function()
    gl.Vertex(f[1] + 0.5, f[2] + 0.5); gl.Vertex(f[3] - 0.5, f[2] + 0.5); gl.Vertex(f[3] - 0.5, f[4] - 0.5); gl.Vertex(f[1] + 0.5, f[4] - 0.5)
  end)
  UI.Color(t.accent)
  gl.BeginEnd(GL.LINE_LOOP, function()
    gl.Vertex(r[1] - 0.5, r[2] - 0.5); gl.Vertex(r[3] + 0.5, r[2] - 0.5); gl.Vertex(r[3] + 0.5, r[4] + 0.5); gl.Vertex(r[1] - 0.5, r[4] + 0.5)
  end)
  gl.LineWidth(1)
  -- Eckmarken
  local c = px(14)
  gl.Rect(f[1], f[4] - 2, f[1] + c, f[4]); gl.Rect(f[1], f[4] - c, f[1] + 2, f[4])
  gl.Rect(f[3] - c, f[2], f[3], f[2] + 2); gl.Rect(f[3] - 2, f[2], f[3], f[2] + c)
  UI.Text("LANDEZONE", f[1] + px(6), f[4] + px(4), px(11), "o", t.muted)
end

function W:IsAbove(x, y)
  -- Nur der Rahmen; die Karte selbst bedient die Engine
  return UI.Inside(x, y, UI.L.mmFrame) and not UI.Inside(x, y, UI.L.minimap)
end

function W:MousePress(x, y) return self:IsAbove(x, y) end

function W:Tooltip(x, y)
  if UI.Inside(x, y, UI.L.minimap) then
    return "Übersichtskarte", "Linksklick: Kamera springen. Rechtsklick: Befehl an die Auswahl."
  end
end

return W
