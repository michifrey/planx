-- Spieloptionen (im Startskript unter [MODOPTIONS])
return {
  {
    key = "planx_selftest", name = "Selbsttest (Minuten)",
    desc = "0 = aus. Sonst: Protokoll je Minute, Spiel endet nach so vielen Minuten (für den Headless-Test).",
    type = "number", def = 0, min = 0, max = 120, step = 1,
  },
  {
    key = "planx_speed", name = "Spieltempo im Selbsttest",
    desc = "Gewünschtes Tempo (Vielfaches von Echtzeit) für den Headless-Test.",
    type = "number", def = 1, min = 1, max = 400, step = 1,
  },
  {
    key = "planx_autopilot", name = "Autopilot",
    desc = "Teams, die die KI zusätzlich steuert, z. B. \"0\" (für Vorführungen und Bildschirmfotos).",
    type = "string", def = "",
  },
  {
    key = "planx_shots", name = "Bildschirmfotos",
    desc = "Minute:x:z:Abstand:Neigung[:Auswahl]|… (für automatische Bilder der Oberfläche).",
    type = "string", def = "",
  },
  {
    key = "planx_shotspeed", name = "Tempo zwischen Bildschirmfotos",
    desc = "Vorspulen zwischen den Bildern; vor jedem Bild läuft das Spiel in Echtzeit.",
    type = "number", def = 1, min = 1, max = 100, step = 1,
  },
}
