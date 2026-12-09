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
}
