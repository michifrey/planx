// PLANX RTS-Prototyp — Start.
(function () {
  var PX = window.PX;
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  if (params.get('seed')) $('seed').value = params.get('seed');
  if (params.get('difficulty')) $('difficulty').value = params.get('difficulty');

  function start() {
    var seed = Math.max(1, Math.min(99999, parseInt($('seed').value, 10) || 1));
    $('overlay').classList.remove('show');
    var game = window.game = new PX.UI.Game({ seed: seed, difficulty: $('difficulty').value, flat: params.get('renderer') === '2d' });
    $('btn-pause').onclick = function () { game.paused = !game.paused; };
    $('btn-slow').onclick = function () { game.speed = Math.max(0.5, game.speed - 0.5); };
    $('btn-fast').onclick = function () { game.speed = Math.min(3, game.speed + 0.5); };
    $('btn-help').onclick = function () { game.toggleHelp(); };
  }
  $('start').onclick = start;
  if (params.get('autostart')) start();
})();
