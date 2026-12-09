-- Explosionen beim Zerstören von Einheiten und Gebäuden
return {
  planx_unit_death = {
    name = "Zerstörung (Einheit)", weaponType = "Cannon", areaOfEffect = 48, edgeEffectiveness = 0.5,
    damage = { default = 30 }, explosionSpeed = 4, impulseFactor = 0.2, craterMult = 0.3,
    soundHitVolume = 0,
  },
  planx_building_death = {
    name = "Zerstörung (Gebäude)", weaponType = "Cannon", areaOfEffect = 160, edgeEffectiveness = 0.4,
    damage = { default = 120 }, explosionSpeed = 6, impulseFactor = 0.3, craterMult = 0.6,
    soundHitVolume = 0,
  },
}
