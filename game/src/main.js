// Bootstrap: build the world, wire the toolbar, run the loop — or, with
// ?shot=<name>&seed=<n>, stage one deterministic scene and render once.
(function (global) {
  'use strict';
  var CFG = global.ToppleCfg;
  var W = global.ToppleWorld;

  window.addEventListener('error', function (e) {
    var el = document.getElementById('errlog');
    if (el) el.textContent = 'ERROR: ' + (e.message || e.error);
  });

  var params = new URLSearchParams(window.location.search);
  var shotName = params.get('shot');
  var seed = parseInt(params.get('seed') || '7', 10) || 7;

  var canvas = document.getElementById('cv');
  var ctx = canvas.getContext('2d');
  var state = W.makeWorld(seed);
  state.seed = seed;

  var elements = {
    gravBtn: document.getElementById('gravBtn'),
    windBtn: document.getElementById('windBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    resetBtn: document.getElementById('resetBtn'),
    clearBtn: document.getElementById('clearBtn'),
    score: document.getElementById('score'),
    toppled: document.getElementById('toppled'),
    pieces: document.getElementById('pieces')
  };
  var tools = global.ToppleTools.wireTools(state, canvas, elements);
  var bannerEl = document.getElementById('banner');

  function showBanner(banner) {
    if (!banner) { bannerEl.style.display = 'none'; return; }
    bannerEl.innerHTML = '';
    var title = document.createElement('div');
    title.textContent = banner.title;
    bannerEl.appendChild(title);
    if (banner.sub) {
      var sub = document.createElement('small');
      sub.textContent = banner.sub;
      bannerEl.appendChild(sub);
    }
    bannerEl.style.display = 'block';
  }

  function draw(timeMs) {
    global.ToppleRender.render(ctx, state, timeMs);
    tools.updateHud();
  }

  if (shotName) {
    // Deterministic screenshot mode: no animation loop, one frozen frame.
    // Scenes build their own sets from a clean world.
    W.clearPieces(state);
    var result = global.ToppleShots.stageShot(shotName, state);
    showBanner(result.banner);
    draw(1200); // fixed cloud positions for a repeatable frame
    document.title = 'Topple Tower — shot ' + shotName;
  } else {
    // Interactive mode: starter tower, then the real-time loop.
    W.buildTower(state, 7);
    var last = performance.now();
    var acc = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      var dt = now - last;
      last = now;
      if (dt > 250) dt = 250;
      if (!state.paused) {
        acc += dt;
        while (acc >= CFG.stepMs) { W.step(state); acc -= CFG.stepMs; }
      }
      draw(now);
    }
    requestAnimationFrame(frame);
  }
})(window);
