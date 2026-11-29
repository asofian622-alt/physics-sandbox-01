// The physics world: engine, static scenery, spawners, scoring and cleanup.
// Built on matter-js (window.Matter). Every spawned piece is a "piece" body;
// statics (ground, platform, pins, crane anchors) never score.
(function (global) {
  'use strict';
  var M = window.Matter;
  var CFG = global.ToppleCfg;

  function makeWorld(seed) {
    var engine = M.Engine.create({ enableSleeping: false });
    engine.gravity.y = 1;
    var world = engine.world;
    var rnd = global.ToppleRng.mulberry32(seed || 1);

    var state = {
      engine: engine, world: world, rnd: rnd,
      score: 0, toppled: 0, pieces: 0,
      wind: 0, paused: false, gravityFlipped: false,
      scored: new Set(), flashes: [], // {x, y, t} explosion flashes
      crane: null, // {anchor, ball, chain} of the active wrecking ball
      banner: null
    };

    // Ground strip across the whole bottom, and the build platform.
    var ground = M.Bodies.rectangle(CFG.width / 2, CFG.groundY + 14, CFG.width + 40, 28,
      { isStatic: true, label: 'ground', friction: 0.9 });
    var platform = M.Bodies.rectangle(CFG.platform.x, CFG.platform.y, CFG.platform.w, CFG.platform.h,
      { isStatic: true, label: 'platform', friction: 0.8 });
    // Two low side walls keep the ground tidy but let pieces fly off the platform.
    var wallL = M.Bodies.rectangle(-20, CFG.height / 2, 40, CFG.height * 2, { isStatic: true, label: 'wall' });
    var wallR = M.Bodies.rectangle(CFG.width + 20, CFG.height / 2, 40, CFG.height * 2, { isStatic: true, label: 'wall' });
    M.Composite.add(world, [ground, platform, wallL, wallR]);
    state.ground = ground; state.platform = platform;

    // Collision sounds are wired by tools.js through this hook.
    M.Events.on(engine, 'collisionStart', function (ev) {
      for (var i = 0; i < ev.pairs.length; i++) {
        var pair = ev.pairs[i];
        var speed = pair.collision.depth * 40 + Math.abs(pair.bodyA.velocity.x - pair.bodyB.velocity.x);
        if (speed > 3 && global.ToppleSound) global.ToppleSound.thud(Math.min(1, speed / 14));
      }
    });
    return state;
  }

  function isPiece(body) {
    return body.label === 'box' || body.label === 'plank' || body.label === 'ball' ||
      body.label === 'wheel' || body.label === 'wreck';
  }

  function spawnBall(state, x, y) {
    var b = M.Bodies.circle(x, y, CFG.ballR,
      { label: 'ball', restitution: 0.75, friction: 0.05, density: 0.0012 });
    M.Composite.add(state.world, b); state.pieces++; return b;
  }
  function spawnBox(state, x, y) {
    var b = M.Bodies.rectangle(x, y, CFG.boxSize, CFG.boxSize,
      { label: 'box', friction: 0.6, density: 0.0016, chamfer: { radius: 4 } });
    M.Composite.add(state.world, b); state.pieces++; return b;
  }
  function spawnPlank(state, x, y, angle) {
    var b = M.Bodies.rectangle(x, y, CFG.plankW, CFG.plankH,
      { label: 'plank', friction: 0.55, density: 0.0011, angle: angle || 0, chamfer: { radius: 6 } });
    M.Composite.add(state.world, b); state.pieces++; return b;
  }
  function spawnWheel(state, x, y) {
    var b = M.Bodies.circle(x, y, CFG.wheelR,
      { label: 'wheel', restitution: 0.35, friction: 0.25, density: 0.0018 });
    M.Composite.add(state.world, b); state.pieces++; return b;
  }
  function spawnPin(state, x, y) {
    var b = M.Bodies.circle(x, y, CFG.pinR, { isStatic: true, label: 'pin', friction: 0.4 });
    M.Composite.add(state.world, b); return b;
  }
  // A wrecking ball hangs from a crane anchor at the top of the stage.
  function spawnWreck(state, x) {
    if (state.crane) {
      M.Composite.remove(state.world, state.crane.ball);
      M.Composite.remove(state.world, state.crane.chain);
      M.Composite.remove(state.world, state.crane.anchor);
    }
    var anchor = M.Bodies.circle(x, 26, 8, { isStatic: true, label: 'anchor' });
    var ball = M.Bodies.circle(x + 60, 190, CFG.wreckR,
      { label: 'wreck', restitution: 0.2, friction: 0.4, density: 0.012 });
    var chain = M.Constraint.create({
      bodyA: anchor, bodyB: ball, pointA: { x: 0, y: 0 },
      length: 170, stiffness: 0.9, damping: 0.02
    });
    M.Composite.add(state.world, [anchor, ball, chain]);
    state.crane = { anchor: anchor, ball: ball, chain: chain };
    state.pieces++;
    return ball;
  }
  // Radial blast: shove everything nearby away from (x, y) and flash.
  function explode(state, x, y) {
    var bodies = M.Composite.allBodies(state.world);
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (b.isStatic) continue;
      var dx = b.position.x - x, dy = b.position.y - y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < CFG.bombR * 1.6 && d > 1) {
        var f = CFG.bombPower * b.mass * (1 - d / (CFG.bombR * 1.6));
        M.Body.applyForce(b, b.position, { x: (dx / d) * f, y: (dy / d) * f - f * 0.35 });
      }
    }
    state.flashes.push({ x: x, y: y, t: 1 });
    if (global.ToppleSound) global.ToppleSound.boom();
  }

  function eraseAt(state, x, y) {
    var bodies = M.Query.point(M.Composite.allBodies(state.world), { x: x, y: y });
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (b.isStatic || !isPiece(b)) continue;
      M.Composite.remove(state.world, b);
      state.pieces = Math.max(0, state.pieces - 1);
      return true;
    }
    return false;
  }

  // A deterministic starter tower: alternating boxes and planks, slight jitter
  // from the seeded rng so every seed builds a visibly different tower.
  function buildTower(state, rows) {
    var rnd = state.rnd;
    var top = CFG.platform.y - CFG.platform.h / 2;
    var cx = CFG.platform.x;
    var y = top;
    var count = rows || 7;
    for (var r = 0; r < count; r++) {
      var jitter = global.ToppleRng.range(rnd, -7, 7);
      if (r % 2 === 0) {
        var n = 3 - Math.min(2, Math.floor(r / 3));
        for (var i = 0; i < n; i++) {
          var bx = cx + (i - (n - 1) / 2) * (CFG.boxSize + 2) + jitter;
          spawnBox(state, bx, y - CFG.boxSize / 2);
        }
        y -= CFG.boxSize;
      } else {
        spawnPlank(state, cx + jitter, y - CFG.plankH / 2, global.ToppleRng.range(rnd, -0.03, 0.03));
        y -= CFG.plankH;
      }
    }
    return y;
  }

  // A little rolling vehicle: two wheels joined to a plank chassis with a box load.
  function buildVehicle(state, x, y) {
    var wheelA = spawnWheel(state, x - 42, y);
    var wheelB = spawnWheel(state, x + 42, y);
    var chassis = spawnPlank(state, x, y - 34, 0);
    var load = spawnBox(state, x, y - 78);
    var c1 = M.Constraint.create({ bodyA: chassis, bodyB: wheelA, pointA: { x: -42, y: 0 }, pointB: { x: 0, y: 0 }, length: 34, stiffness: 0.7 });
    var c2 = M.Constraint.create({ bodyA: chassis, bodyB: wheelB, pointA: { x: 42, y: 0 }, pointB: { x: 0, y: 0 }, length: 34, stiffness: 0.7 });
    M.Composite.add(state.world, [c1, c2]);
    return { wheels: [wheelA, wheelB], chassis: chassis, load: load };
  }

  // One fixed physics step: wind, scoring, cleanup.
  function step(state) {
    var engine = state.engine;
    if (state.wind !== 0) {
      var bodies = M.Composite.allBodies(state.world);
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        if (!b.isStatic) M.Body.applyForce(b, b.position, { x: state.wind * CFG.windForce * b.mass, y: 0 });
      }
    }
    M.Engine.update(engine, CFG.stepMs);
    // Score pieces that fell off the platform, then sweep the fallen away.
    var all = M.Composite.allBodies(state.world);
    var gone = [];
    for (var j = 0; j < all.length; j++) {
      var body = all[j];
      if (!isPiece(body) || state.scored.has(body.id)) continue;
      var offSide = Math.abs(body.position.x - CFG.platform.x) > CFG.platform.w / 2 + 10;
      if (body.position.y > CFG.toppleY && offSide) {
        state.scored.add(body.id);
        state.score += CFG.scorePerBlock;
        state.toppled++;
      }
    }
    for (var k = 0; k < all.length; k++) {
      var b2 = all[k];
      if (isPiece(b2) && b2.position.y > CFG.removeY) gone.push(b2);
    }
    for (var m = 0; m < gone.length; m++) {
      M.Composite.remove(state.world, gone[m]);
      state.pieces = Math.max(0, state.pieces - 1);
    }
    for (var f = state.flashes.length - 1; f >= 0; f--) {
      state.flashes[f].t -= 0.08;
      if (state.flashes[f].t <= 0) state.flashes.splice(f, 1);
    }
  }

  function reset(state, seed) {
    var keep = [];
    var all = M.Composite.allBodies(state.world);
    for (var i = 0; i < all.length; i++) {
      if (isPiece(all[i]) || all[i].label === 'wreck') keep.push(all[i]);
    }
    for (var j = 0; j < keep.length; j++) M.Composite.remove(state.world, keep[j]);
    var cons = M.Composite.allConstraints(state.world);
    for (var k = 0; k < cons.length; k++) M.Composite.remove(state.world, cons[k]);
    state.crane = null;
    state.score = 0; state.toppled = 0; state.pieces = 0;
    state.scored = new Set(); state.flashes = []; state.banner = null;
    state.rnd = global.ToppleRng.mulberry32(seed || 1);
    buildTower(state, 7);
  }

  function clearPieces(state) {
    var all = M.Composite.allBodies(state.world);
    for (var i = 0; i < all.length; i++) {
      if (isPiece(all[i])) M.Composite.remove(state.world, all[i]);
    }
    var cons = M.Composite.allConstraints(state.world);
    for (var j = 0; j < cons.length; j++) M.Composite.remove(state.world, cons[j]);
    state.crane = null; state.pieces = 0; state.scored = new Set();
  }

  global.ToppleWorld = {
    makeWorld: makeWorld, isPiece: isPiece,
    spawnBall: spawnBall, spawnBox: spawnBox, spawnPlank: spawnPlank,
    spawnWheel: spawnWheel, spawnPin: spawnPin, spawnWreck: spawnWreck,
    explode: explode, eraseAt: eraseAt, buildTower: buildTower,
    buildVehicle: buildVehicle, step: step, reset: reset, clearPieces: clearPieces
  };
})(window);
