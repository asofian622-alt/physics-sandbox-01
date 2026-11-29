// Deterministic screenshot scenes behind ?shot=<name>&seed=<n>.
// Each scene builds from a fresh world with a seeded rng, plays the real
// physics forward a fixed number of 60 Hz steps, then freezes: the same
// seed always gives the same frame. Names: collapse, tower, bridge, score.
(function (global) {
  'use strict';
  var CFG = global.ToppleCfg;
  var W = global.ToppleWorld;

  function runSteps(state, seconds) {
    var n = Math.round(seconds * 60);
    for (var i = 0; i < n; i++) W.step(state);
  }

  // 1 — cover: a tall tower with a wrecking ball swung into it, mid-collapse.
  // The crane hangs close to the tower and the ball is hurled hard so the
  // top rows are already tumbling when the frame freezes.
  function sceneCollapse(state) {
    W.buildTower(state, 8);
    W.spawnWreck(state, 460);
    var ball = state.crane.ball;
    global.Matter.Body.setVelocity(ball, { x: 16, y: 0 });
    runSteps(state, 0.8);
    global.Matter.Body.setVelocity(ball, { x: 10, y: 1 });
    runSteps(state, 0.7);
    W.spawnBall(state, 900, 90);
    W.spawnBall(state, 1010, 60);
    runSteps(state, 0.4);
    return { banner: null };
  }

  // 2 — a proud intact tower with balls raining onto it.
  function sceneTower(state) {
    W.buildTower(state, 8);
    W.spawnBall(state, 560, 70);
    W.spawnBall(state, 720, 40);
    W.spawnBall(state, 640, 20);
    W.spawnBox(state, 300, 80);
    W.spawnBox(state, 990, 80);
    runSteps(state, 0.9);
    return { banner: null };
  }

  // 3 — a plank bridge + rolling vehicle mid-flight over a gap.
  function sceneBridge(state) {
    // Two mini-stacks as bridge pillars, planks spanning between them.
    var plat = CFG.platform;
    var top = plat.y - plat.h / 2;
    W.spawnBox(state, 460, top - 22);
    W.spawnBox(state, 460, top - 66);
    W.spawnBox(state, 820, top - 22);
    W.spawnBox(state, 820, top - 66);
    W.spawnPlank(state, 560, top - 100, 0.04);
    W.spawnPlank(state, 700, top - 104, -0.04);
    var v = W.buildVehicle(state, 1080, CFG.groundY - 26);
    global.Matter.Body.setVelocity(v.chassis, { x: -7, y: -3 });
    global.Matter.Body.setVelocity(v.wheels[0], { x: -7, y: -2 });
    global.Matter.Body.setVelocity(v.wheels[1], { x: -7, y: -2 });
    runSteps(state, 1.5);
    return { banner: null };
  }

  // 4 — the aftermath: tower toppled, blocks scattered, score banner up.
  function sceneScore(state) {
    W.buildTower(state, 8);
    W.spawnWreck(state, 330);
    var ball = state.crane.ball;
    global.Matter.Body.setVelocity(ball, { x: 15, y: 0 });
    runSteps(state, 1.2);
    W.explode(state, 640, 240);
    runSteps(state, 2.6);
    var s = state.score;
    return { banner: { title: 'TOWER TOPPLED!', sub: 'Score ' + s + '  ·  ' + state.toppled + ' blocks knocked off' } };
  }

  var SCENES = { collapse: sceneCollapse, tower: sceneTower, bridge: sceneBridge, score: sceneScore };

  function stageShot(name, state) {
    var fn = SCENES[name] || sceneCollapse;
    return fn(state);
  }

  global.ToppleShots = { stageShot: stageShot, scenes: Object.keys(SCENES) };
})(window);
