/* MARS Lab 3D boot — starts the scene named by <body data-scene="...">.
   If WebGL or three.js is unavailable, the page falls back to a CSS planet. */
(function () {
  'use strict';

  const canvas = document.getElementById('scene');
  if (!canvas) return;
  const root = document.documentElement;

  function fail(reason) {
    root.classList.add('no-webgl');
    console.warn('[MARS Lab] 3D scene disabled:', reason);
  }

  const NS = window.MARS3D;
  if (!window.THREE || !NS || !NS.createStage || !NS.scenes) {
    fail('three.js or scene scripts did not load');
    return;
  }

  try {
    const stage = NS.createStage(canvas);
    const build = NS.scenes[document.body.dataset.scene] || NS.scenes.home;
    build(stage);
    stage.start();
    root.classList.add('has-webgl');
  } catch (err) {
    fail(err);
  }
})();
