-- Bewegungsklassen. maxSlope in Recoil-Grad: Recoil multipliert intern mit 1,5
-- (24 entspricht 36° realer Neigung). Rampen der Karte sind höchstens etwa 32° steil,
-- Klippen mindestens etwa 50° (siehe recoil/maps/PlanX-Landezone.sdd/build-info.json).
return {
  { name = "planx_inf",   footprintX = 2, footprintZ = 2, maxSlope = 28, maxWaterDepth = 12, speedModClass = 1, crushStrength = 5 },
  { name = "planx_tank",  footprintX = 3, footprintZ = 3, maxSlope = 24, maxWaterDepth = 12, speedModClass = 0, crushStrength = 50 },
  { name = "planx_mech",  footprintX = 3, footprintZ = 3, maxSlope = 26, maxWaterDepth = 16, speedModClass = 1, crushStrength = 50 },
  { name = "planx_heavy", footprintX = 4, footprintZ = 4, maxSlope = 24, maxWaterDepth = 20, speedModClass = 1, crushStrength = 150 },
}
