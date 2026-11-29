// Shared constants for Topple Tower: field size, physics tuning and palette.
(function (global) {
  'use strict';
  var CFG = {
    width: 1280,
    height: 480,
    stepMs: 1000 / 60,
    // The platform the player builds on: a stone slab floating above the ground.
    platform: { x: 640, y: 372, w: 560, h: 22 },
    groundY: 452,
    // A body counts as "toppled" once it drops below the platform top and clear
    // of the platform's sides; it is removed once it falls below this line.
    toppleY: 392,
    removeY: 560,
    scorePerBlock: 10,
    // Spawn sizes.
    ballR: 20,
    boxSize: 44,
    plankW: 120,
    plankH: 16,
    wheelR: 26,
    pinR: 9,
    wreckR: 34,
    bombR: 150,
    bombPower: 0.055,
    windForce: 0.00035,
    palette: {
      skyTop: '#7ec3ee', skyBottom: '#cfeeff', hill: '#8fc97e', hillFar: '#a8d89a',
      ground: '#7a5230', groundTop: '#9c6b3f', platform: '#8d99ae', platformEdge: '#6c7a92',
      box: '#e07a2f', boxEdge: '#a34d12', plank: '#d9a441', plankEdge: '#9c6b1d',
      ball: '#e84a5f', wheel: '#2f4858', wheelHub: '#ffd23e', pin: '#5b5f6b',
      wreck: '#333a45', wreckChain: '#22262e', bomb: '#222222', spark: '#ffcf3d',
      text: '#ffffff', accent: '#ffd23e'
    }
  };
  global.ToppleCfg = CFG;
})(window);
