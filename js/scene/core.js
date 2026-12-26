/* MARS Lab 3D stage — renderer, camera, render loop, scroll + pointer state and
   the drag interaction: grab an object to pull it (it springs back), or drag
   empty space to spin the whole scene. Requires THREE (r149) and kit.js.
   Motion is frame-rate independent: per-frame factors are scaled by state.steps
   (elapsed time in 60 fps frames). */
(function () {
  'use strict';

  const NS = (window.MARS3D = window.MARS3D || {});
  const MAX_PIXEL_RATIO = 1.75;
  const SPRING = 0.075;        // pull of a released object back to its home (per 60 fps frame)
  const DAMPING = 0.84;        // velocity kept per 60 fps frame while springing
  const ROTATE_SPEED = 0.006;  // radians per dragged pixel
  const INERTIA = 0.93;        // spin kept per 60 fps frame after letting go
  const MAX_TILT = 0.9;
  const CAMERA_Z = 10;
  const HOVER_RECHECK_FRAMES = 8;
  const HOLD_DEPTH = 2.2;      // how far in front of the scene centre a held object floats
  const MAX_DT = 0.05;
  const NO_DRAG = 'a, button, input, textarea, select, label, p, h1, h2, h3, h4, li, .card, .glass, .flip, .no-drag';

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function createRenderer(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    return renderer;
  }

  function addLights(scene) {
    scene.add(new THREE.AmbientLight(0xffffff, 0.18));
    const key = new THREE.DirectionalLight(0xfff0e0, 2.4);
    key.position.set(-6, 4, 6);
    const rim = new THREE.DirectionalLight(0x6f8cff, 1.6);
    rim.position.set(6, -2, -5);
    scene.add(key, rim);
  }

  NS.createStage = function (canvas) {
    const renderer = createRenderer(canvas);
    const scene = new THREE.Scene();
    scene.environment = NS.buildEnvironment(renderer);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    camera.position.set(0, 0, CAMERA_Z);
    addLights(scene);

    const state = {
      time: 0, delta: 0, steps: 1, scroll: 0, hero: 0, width: 1, height: 1, isMobile: false,
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      pointer: new THREE.Vector2(), parallax: new THREE.Vector2(), cameraZ: CAMERA_Z
    };
    // fraction of the way to move toward a target this frame, for a per-60fps-frame factor k
    const ease = (k) => 1 - Math.pow(1 - k, state.steps);

    const stars = NS.createStars(window.innerWidth < 768 ? 900 : 2200);
    const pivot = new THREE.Group();
    scene.add(stars, pivot);

    const updaters = [];
    const draggables = [];
    const draggableSet = new Set();
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const plane = new THREE.Plane();
    const hit = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const pivotPos = new THREE.Vector3();
    const drag = { mode: null, pointerId: null, target: null, world: new THREE.Vector3(), lastX: 0, lastY: 0 };
    const spin = { x: 0, y: 0, vx: 0, vy: 0 };
    const hover = { x: 0, y: 0, dirty: false, allowed: false };
    let hovered = null;

    /* ----- layout + scroll: size from the canvas itself so the buffer, the
       aspect ratio and picking always match what is on screen ----- */
    function resize() {
      state.width = canvas.clientWidth || window.innerWidth;
      state.height = canvas.clientHeight || window.innerHeight;
      state.isMobile = state.width < 768;
      camera.aspect = state.width / state.height;
      camera.updateProjectionMatrix();
      renderer.setSize(state.width, state.height, false);
    }

    function readScroll() {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      state.scroll = window.scrollY / max;
      state.hero = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
    }

    /* ----- picking ----- */
    function setNdc(x, y) {
      ndc.set((x / state.width) * 2 - 1, -(y / state.height) * 2 + 1);
    }

    function resolve(object) {
      let node = object;
      while (node && !draggableSet.has(node)) node = node.parent;
      return node || null;
    }

    function pick(x, y) {
      if (!draggables.length) return null;
      setNdc(x, y);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(draggables, true);
      return hits.length ? hits[0] : null;
    }

    /* ----- pointer handlers (one active pointer at a time) ----- */
    // The drag plane faces the camera and sits in front of the scene's centre,
    // so a held object is lifted toward the viewer and never sinks into the planet.
    function startObjectDrag(result) {
      const obj = resolve(result.object);
      camera.getWorldDirection(forward);
      pivot.getWorldPosition(pivotPos);
      const hitDepth = tmp.copy(result.point).sub(camera.position).dot(forward);
      const frontDepth = tmp.copy(pivotPos).sub(camera.position).dot(forward) - HOLD_DEPTH * pivot.scale.x;
      tmp.copy(camera.position).addScaledVector(forward, Math.min(hitDepth, frontDepth));
      plane.setFromNormalAndCoplanarPoint(normal.copy(forward).negate(), tmp);
      drag.world.copy(result.point);
      if (raycaster.ray.intersectPlane(plane, hit)) drag.world.copy(hit); // ray is still the one pick() cast
      drag.mode = 'object';
      drag.target = obj;
      obj.userData.dragging = true;
    }

    function onDown(e) {
      if (drag.mode || e.button !== 0 || !e.target.closest || e.target.closest(NO_DRAG)) return;
      const result = pick(e.clientX, e.clientY);
      if (result) startObjectDrag(result);
      else if (e.pointerType !== 'touch') drag.mode = 'rotate';
      else return;
      drag.pointerId = e.pointerId;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      if (e.pointerType === 'mouse') e.preventDefault();
      document.documentElement.classList.add('is-dragging');
    }

    function onMove(e) {
      if (drag.mode && e.pointerId !== drag.pointerId) return;
      state.pointer.set((e.clientX / state.width) * 2 - 1, -(e.clientY / state.height) * 2 + 1);
      if (drag.mode === 'object') {
        setNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(ndc, camera);
        if (raycaster.ray.intersectPlane(plane, hit)) drag.world.copy(hit);
      } else if (drag.mode === 'rotate') {
        spin.vx = (e.clientX - drag.lastX) * ROTATE_SPEED;
        spin.vy = (e.clientY - drag.lastY) * ROTATE_SPEED;
        spin.y += spin.vx;
        spin.x = clamp(spin.x + spin.vy, -MAX_TILT, MAX_TILT);
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
      } else {
        hover.x = e.clientX;
        hover.y = e.clientY;
        hover.allowed = Boolean(e.target.closest) && !e.target.closest(NO_DRAG);
        hover.dirty = true;
      }
    }

    function onUp(e) {
      if (!drag.mode || e.pointerId !== drag.pointerId) return;
      if (drag.target) drag.target.userData.dragging = false;
      drag.mode = null;
      drag.pointerId = null;
      drag.target = null;
      document.documentElement.classList.remove('is-dragging');
      // re-check hover where the pointer was released (the object may have sprung away)
      hover.x = e.clientX;
      hover.y = e.clientY;
      hover.allowed = Boolean(e.target && e.target.closest) && !e.target.closest(NO_DRAG);
      hover.dirty = true;
    }

    /* ----- per-frame updates ----- */
    // Objects keep moving under a still pointer, so re-check every frame while one
    // is hovered and every few frames otherwise.
    let hoverTick = 0;
    function checkHover() {
      hoverTick = (hoverTick + 1) % HOVER_RECHECK_FRAMES;
      const due = hover.dirty || hovered || (hover.allowed && hoverTick === 0);
      if (!due || drag.mode) return;
      hover.dirty = false;
      const result = hover.allowed ? pick(hover.x, hover.y) : null;
      const next = result ? resolve(result.object) : null;
      if (next !== hovered) {
        hovered = next;
        document.documentElement.classList.toggle('is-grab', Boolean(hovered));
      }
    }

    function updateSpin() {
      if (drag.mode !== 'rotate') {
        const keep = Math.pow(INERTIA, state.steps);
        spin.vx *= keep;
        spin.vy *= keep;
        spin.y += spin.vx * state.steps;
        spin.x = clamp(spin.x + spin.vy * state.steps, -MAX_TILT, MAX_TILT);
      }
      const k = ease(0.15);
      pivot.rotation.y += (spin.y - pivot.rotation.y) * k;
      pivot.rotation.x += (spin.x - pivot.rotation.x) * k;
    }

    function updateDraggables() {
      const keep = Math.pow(DAMPING, state.steps);
      const grow = ease(0.15);
      for (const obj of draggables) {
        const u = obj.userData;
        if (u.dragging) {
          tmp.copy(drag.world);
          obj.parent.worldToLocal(tmp);
          u.offset.copy(tmp).sub(u.home);
          u.velocity.set(0, 0, 0);
        } else {
          u.velocity.addScaledVector(u.offset, -SPRING * state.steps).multiplyScalar(keep);
          u.offset.addScaledVector(u.velocity, state.steps);
        }
        obj.position.copy(u.home).add(u.offset);
        const goal = u.baseScale * (u.dragging ? 1.3 : obj === hovered ? 1.15 : 1);
        obj.scale.setScalar(obj.scale.x + (goal - obj.scale.x) * grow);
      }
    }

    function updateCamera() {
      state.parallax.lerp(state.pointer, ease(0.04));
      const follow = ease(0.08);
      camera.position.x += (state.parallax.x * 0.45 - camera.position.x) * follow;
      camera.position.y += (state.parallax.y * 0.3 - camera.position.y) * follow;
      camera.position.z += (state.cameraZ - camera.position.z) * ease(0.06);
      camera.lookAt(0, 0, 0);
      stars.rotation.y = state.time * 0.004 + state.scroll * 0.6;
    }

    const clock = new THREE.Clock();
    function frame() {
      const dt = Math.min(clock.getDelta(), MAX_DT);
      state.steps = dt * 60;
      state.delta = state.reduced ? dt * 0.3 : dt;
      state.time += state.delta;
      checkHover();
      for (const fn of updaters) fn(state);
      updateSpin();
      updateDraggables();
      updateCamera();
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize', resize);
    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('touchmove', (e) => { if (drag.mode === 'object') e.preventDefault(); }, { passive: false });
    resize();
    readScroll();

    return {
      scene, camera, renderer, pivot, state,
      onUpdate(fn) { updaters.push(fn); },
      makeDraggable(object) {
        object.userData.home = object.position.clone();
        object.userData.offset = new THREE.Vector3();
        object.userData.velocity = new THREE.Vector3();
        object.userData.baseScale = object.scale.x;
        draggables.push(object);
        draggableSet.add(object);
        return object;
      },
      start() { requestAnimationFrame(frame); }
    };
  };
})();
