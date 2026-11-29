// Player input: toolbar tools, mouse spawn/drag/erase, keyboard shortcuts,
// wind + gravity controls, HUD updates and tiny WebAudio thuds.
(function (global) {
  'use strict';
  var M = window.Matter;
  var CFG = global.ToppleCfg;
  var W = global.ToppleWorld;

  // --- tiny sound kit (oscillator only, no assets) ---
  var audioCtx = null;
  var lastThud = 0;
  function ctx() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
    }
    return audioCtx;
  }
  function blip(freq, dur, vol, type) {
    var ac = ctx(); if (!ac) return;
    try {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* audio is optional */ }
  }
  global.ToppleSound = {
    thud: function (v) {
      var now = Date.now();
      if (now - lastThud < 90) return;
      lastThud = now;
      blip(90 + v * 60, 0.09, 0.12 * v, 'triangle');
    },
    boom: function () { blip(55, 0.5, 0.3, 'sawtooth'); blip(38, 0.7, 0.25, 'sine'); },
    pop: function () { blip(520, 0.08, 0.12, 'square'); }
  };

  function wireTools(state, canvas, elements) {
    var current = 'ball';
    var mouseDown = false;
    var dragStart = null;
    var mouseConstraint = null;

    function setTool(name) {
      current = name;
      var btns = document.querySelectorAll('.tbtn.tool');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-tool') === name);
      }
      if (mouseConstraint) { M.World.remove(state.world, mouseConstraint); mouseConstraint = null; }
      if (name === 'grab') {
        var mouse = M.Mouse.create(canvas);
        mouseConstraint = M.MouseConstraint.create(state.engine, {
          mouse: mouse,
          constraint: { stiffness: 0.2, render: { visible: false } }
        });
        M.Composite.add(state.world, mouseConstraint);
      }
      updateStatus('Tool: ' + name);
    }

    function toGame(e) {
      var r = canvas.getBoundingClientRect();
      var scaleX = CFG.width / r.width, scaleY = CFG.height / r.height;
      return { x: (e.clientX - r.left) * scaleX, y: (e.clientY - r.top) * scaleY };
    }

    function placeAt(p) {
      if (p.y < 46) return; // keep the toolbar clear
      if (current === 'ball') { W.spawnBall(state, p.x, p.y); global.ToppleSound.pop(); }
      else if (current === 'box') { W.spawnBox(state, p.x, p.y); global.ToppleSound.pop(); }
      else if (current === 'plank') { W.spawnPlank(state, p.x, p.y, 0); global.ToppleSound.pop(); }
      else if (current === 'wheel') { W.spawnWheel(state, p.x, p.y); global.ToppleSound.pop(); }
      else if (current === 'pin') { W.spawnPin(state, p.x, p.y); global.ToppleSound.pop(); }
      else if (current === 'wreck') { W.spawnWreck(state, p.x); global.ToppleSound.pop(); }
      else if (current === 'bomb') { W.explode(state, p.x, p.y); }
      else if (current === 'erase') { W.eraseAt(state, p.x, p.y); }
      updateHud();
    }

    canvas.addEventListener('mousedown', function (e) {
      mouseDown = true; dragStart = toGame(e);
      if (current === 'grab') return; // MouseConstraint handles the drag
      placeAt(dragStart);
    });
    canvas.addEventListener('mousemove', function (e) {
      if (!mouseDown || !dragStart) return;
      if (current === 'plank') return;
      var p = toGame(e);
      // Hold to rain pieces: spawn along the drag path.
      if (current === 'ball' || current === 'box' || current === 'wheel') {
        var dx = p.x - dragStart.x, dy = p.y - dragStart.y;
        if (dx * dx + dy * dy > 48 * 48) { placeAt(p); dragStart = p; }
      } else if (current === 'erase') {
        W.eraseAt(state, p.x, p.y);
      }
    });
    window.addEventListener('mouseup', function () { mouseDown = false; dragStart = null; });

    // Toolbar buttons.
    var btns = document.querySelectorAll('.tbtn.tool');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () { setTool(this.getAttribute('data-tool')); });
    }
    // Control buttons.
    elements.gravBtn.addEventListener('click', function () {
      state.gravityFlipped = !state.gravityFlipped;
      state.engine.gravity.y = state.gravityFlipped ? -1 : 1;
      elements.gravBtn.textContent = state.gravityFlipped ? '↕ Gravity: Flipped' : '↕ Gravity';
      updateStatus(state.gravityFlipped ? 'Gravity flipped — pieces fall up!' : 'Gravity normal');
    });
    var winds = [0, -1, 1];
    var windIdx = 0;
    elements.windBtn.addEventListener('click', function () {
      windIdx = (windIdx + 1) % winds.length;
      state.wind = winds[windIdx];
      elements.windBtn.textContent = state.wind === 0 ? '🌬 Wind: Off' : (state.wind < 0 ? '🌬 Wind: Left' : '🌬 Wind: Right');
      updateStatus(state.wind === 0 ? 'Wind off' : 'Wind blowing');
    });
    elements.pauseBtn.addEventListener('click', togglePause);
    elements.resetBtn.addEventListener('click', function () {
      W.reset(state, state.seed || 1); updateHud(); updateStatus('Tower rebuilt');
    });
    elements.clearBtn.addEventListener('click', function () {
      W.clearPieces(state); updateHud(); updateStatus('Cleared — empty stage');
    });

    function togglePause() {
      state.paused = !state.paused;
      elements.pauseBtn.textContent = state.paused ? '▶ Resume' : '❚❚ Pause';
      updateStatus(state.paused ? 'Paused' : 'Playing');
    }

    // Keyboard shortcuts.
    var keys = { b: 'ball', x: 'box', p: 'plank', w: 'wheel', n: 'pin', r: 'wreck', o: 'bomb', e: 'erase', g: 'grab' };
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space') { e.preventDefault(); togglePause(); return; }
      var t = keys[(e.key || '').toLowerCase()];
      if (t) setTool(t);
    });

    function updateHud() {
      elements.score.textContent = String(state.score);
      elements.toppled.textContent = String(state.toppled);
      elements.pieces.textContent = String(state.pieces);
    }
    function updateStatus(msg) {
      var el = document.getElementById('status');
      if (el) el.textContent = msg;
    }
    return { setTool: setTool, updateHud: updateHud, updateStatus: updateStatus, togglePause: togglePause };
  }

  global.ToppleTools = { wireTools: wireTools };
})(window);
