// Custom canvas renderer: bright flat-colour scenery, pieces drawn by type,
// wrecking-ball chain, explosion flashes and the flipped-gravity hint.
(function (global) {
  'use strict';
  var CFG = global.ToppleCfg;
  var PAL = CFG.palette;

  function drawBody(ctx, body) {
    var pos = body.position;
    var angle = body.angle;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(angle);
    if (body.label === 'ball') {
      ctx.fillStyle = PAL.ball;
      ctx.beginPath(); ctx.arc(0, 0, CFG.ballR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(-6, -7, 5, 0, Math.PI * 2); ctx.fill();
    } else if (body.label === 'box') {
      var s = CFG.boxSize;
      ctx.fillStyle = PAL.box;
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.strokeStyle = PAL.boxEdge; ctx.lineWidth = 3; ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-s / 2, -s / 2); ctx.lineTo(s / 2, s / 2);
      ctx.moveTo(s / 2, -s / 2); ctx.lineTo(-s / 2, s / 2); ctx.stroke();
    } else if (body.label === 'plank') {
      ctx.fillStyle = PAL.plank;
      ctx.fillRect(-CFG.plankW / 2, -CFG.plankH / 2, CFG.plankW, CFG.plankH);
      ctx.strokeStyle = PAL.plankEdge; ctx.lineWidth = 2; ctx.strokeRect(-CFG.plankW / 2, -CFG.plankH / 2, CFG.plankW, CFG.plankH);
    } else if (body.label === 'wheel') {
      ctx.fillStyle = PAL.wheel;
      ctx.beginPath(); ctx.arc(0, 0, CFG.wheelR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.wheelHub; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-CFG.wheelR + 4, 0); ctx.lineTo(CFG.wheelR - 4, 0); ctx.stroke();
      ctx.fillStyle = PAL.wheelHub;
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    } else if (body.label === 'pin') {
      ctx.fillStyle = PAL.pin;
      ctx.beginPath(); ctx.arc(0, 0, CFG.pinR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    } else if (body.label === 'wreck') {
      ctx.fillStyle = PAL.wreck;
      ctx.beginPath(); ctx.arc(0, 0, CFG.wreckR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5b6472'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(-10, -11, 8, 0, Math.PI * 2); ctx.fill();
    } else if (body.label === 'anchor') {
      ctx.fillStyle = '#3a4152';
      ctx.fillRect(-14, -8, 28, 16);
    }
    ctx.restore();
  }

  function render(ctx, state, timeMs) {
    var W = CFG.width, H = CFG.height;
    // Sky.
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, PAL.skyTop); sky.addColorStop(1, PAL.skyBottom);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // Sun + drifting clouds.
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(1120, 66, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    var drift = (timeMs / 40) % 1400;
    for (var c = 0; c < 3; c++) {
      var cx = ((c * 430 + drift) % 1400) - 60;
      var cy = 70 + c * 34;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34, cy + 6, 40, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hills.
    ctx.fillStyle = PAL.hillFar;
    ctx.beginPath(); ctx.moveTo(0, 452); ctx.quadraticCurveTo(320, 360, 640, 452);
    ctx.quadraticCurveTo(960, 380, 1280, 452); ctx.lineTo(1280, 480); ctx.lineTo(0, 480); ctx.fill();
    ctx.fillStyle = PAL.hill;
    ctx.beginPath(); ctx.moveTo(0, 452); ctx.quadraticCurveTo(420, 400, 840, 452);
    ctx.quadraticCurveTo(1080, 420, 1280, 452); ctx.lineTo(1280, 480); ctx.lineTo(0, 480); ctx.fill();

    // Ground.
    ctx.fillStyle = PAL.ground;
    ctx.fillRect(0, CFG.groundY, W, H - CFG.groundY);
    ctx.fillStyle = PAL.groundTop;
    ctx.fillRect(0, CFG.groundY, W, 8);
    // Platform slab.
    var p = CFG.platform;
    ctx.fillStyle = PAL.platform;
    ctx.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
    ctx.fillStyle = PAL.platformEdge;
    ctx.fillRect(p.x - p.w / 2, p.y + p.h / 2 - 4, p.w, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, 3);
    // "Drop zone" hint arrows above the platform.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUILD HERE', p.x, p.y - p.h / 2 - 10);

    // Chains (constraints) first, then bodies.
    var M = window.Matter;
    var cons = M.Composite.allConstraints(state.world);
    for (var i = 0; i < cons.length; i++) {
      var con = cons[i];
      if (!con.bodyA || !con.bodyB) continue;
      ctx.strokeStyle = PAL.wreckChain; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(con.bodyA.position.x, con.bodyA.position.y);
      ctx.lineTo(con.bodyB.position.x, con.bodyB.position.y);
      ctx.stroke();
    }
    var bodies = M.Composite.allBodies(state.world);
    for (var j = 0; j < bodies.length; j++) {
      var b = bodies[j];
      if (b.label === 'ground' || b.label === 'platform' || b.label === 'wall') continue;
      drawBody(ctx, b);
    }
    // Explosion flashes.
    for (var f = 0; f < state.flashes.length; f++) {
      var fl = state.flashes[f];
      var r = (1 - fl.t) * CFG.bombR + 20;
      var grad = ctx.createRadialGradient(fl.x, fl.y, 4, fl.x, fl.y, r);
      grad.addColorStop(0, 'rgba(255,220,80,' + (0.9 * fl.t + 0.1) + ')');
      grad.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(fl.x, fl.y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Flipped gravity hint.
    if (state.gravityFlipped) {
      ctx.fillStyle = 'rgba(20,30,50,0.75)';
      ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText('GRAVITY FLIPPED — pieces fall up!', W / 2, 78);
    }
    // Wind hint.
    if (state.wind !== 0) {
      ctx.fillStyle = 'rgba(20,30,50,0.75)';
      ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(state.wind < 0 ? '<< WIND BLOWING LEFT <<' : '>> WIND BLOWING RIGHT >>', W / 2, 78);
    }
    // Pause veil.
    if (state.paused) {
      ctx.fillStyle = 'rgba(10,16,28,0.45)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.font = '900 40px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText('PAUSED', W / 2, H / 2);
    }
  }

  global.ToppleRender = { render: render };
})(window);
