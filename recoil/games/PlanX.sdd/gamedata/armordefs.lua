-- Rüstungsklassen aus customParams.armor der Einheitendefinitionen (leicht, fahrzeug, mech, luft, struktur).
-- Waffen geben in damage = { default = …, mech = … } den Schaden je Klasse an.
local classes = { leicht = {}, fahrzeug = {}, mech = {}, luft = {}, struktur = {} }
for name, ud in pairs(DEFS.unitDefs) do
  local cp = ud.customparams or ud.customParams
  local armor = cp and cp.armor
  if armor and classes[armor] then
    classes[armor][#classes[armor] + 1] = name
  end
end
return classes
