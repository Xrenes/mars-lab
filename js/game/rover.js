/* MARS Lab "Rover Drive" mini-game for the research page.
   Drive Perseverance over procedural Mars terrain and collect sample tubes before
   the timer runs out. Arrow keys / WASD or the on-screen pad. The loop only runs
   while the game is on screen and the tab is visible.
   Requires THREE, kit.js (model loader, environment) and the #rover-game markup. */
(function () {
  'use strict';

  const NS = (window.MARS3D = window.MARS3D || {});
  const WORLD = 90;              // terrain size (units)
  const EDGE = WORLD / 2 - 4;    // drivable limit
  const ROUND_SECONDS = 60;
  const SAMPLE_COUNT = 7;
  const PICKUP_RADIUS = 2.5;
  const MAX_SPEED = 9, ACCEL = 10, BRAKE = 16, FRICTION = 3.2, TURN_RATE = 1.9;
  const BEST_KEY = 'marslab.rover.best';
  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

  /* Smooth rolling dunes plus a few craters; also gives the rover its height. */
  function heightAt(x, z) {
    let h = Math.sin(x * 0.11) * Math.cos(z * 0.09) * 1.4 + Math.sin(x * 0.27 + z * 0.19) * 0.45 + Math.cos(z * 0.33 - x * 0.07) * 0.3;
    const craters = [[14, -12, 7], [-18, 16, 9], [22, 20, 5]];
    for (const [cx, cz, r] of craters) {
      const d = Math.hypot(x - cx, z - cz) / r;
      if (d < 1) h -= 1.6 * (1 - d * d);
      else if (d < 1.4) h += 0.9 * Math.sin(((d - 1) / 0.4) * Math.PI);
    }
    return h;
  }

  function readBest() {
    try { return parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { return 0; }
  }
  function saveBest(value) {
    try { localStorage.setItem(BEST_KEY, String(value)); } catch (e) { /* storage blocked: best lasts this visit only */ }
  }

  /* Tileable Martian regolith: rusty sand with darker gravel and pale dust patches. */
  function groundTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#b4603a';
    g.fillRect(0, 0, size, size);
    const blot = (count, colors, min, max, alpha) => {
      for (let i = 0; i < count; i++) {
        g.globalAlpha = alpha * (0.4 + Math.random() * 0.6);
        g.fillStyle = colors[i % colors.length];
        const x = Math.random() * size, y = Math.random() * size, r = min + Math.random() * (max - min);
        for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { // draw wrapped copies so it tiles
          g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill();
        }
      }
    };
    blot(60, ['#c9764a', '#9a4a2b'], 12, 40, 0.35);
    blot(900, ['#7a3920', '#d89064', '#5e2c19'], 0.6, 2.2, 0.8);
    g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.anisotropy = 4;
    return tex;
  }

  function buildTerrain() {
    const geo = new THREE.PlaneGeometry(WORLD, WORLD, 140, 140);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1, metalness: 0 }));
  }

  function buildRocks(scene) {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x6b3a26, roughness: 1, flatShading: true });
    for (let i = 0; i < 70; i++) {
      const x = (Math.random() - 0.5) * WORLD * 0.92, z = (Math.random() - 0.5) * WORLD * 0.92;
      if (Math.hypot(x, z) < 6) continue; // keep the start clear
      const rock = new THREE.Mesh(geo, mat);
      const s = 0.2 + Math.random() * 0.7;
      rock.scale.set(s, s * (0.5 + Math.random() * 0.5), s);
      rock.position.set(x, heightAt(x, z) + s * 0.2, z);
      rock.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      scene.add(rock);
    }
  }

  function buildRover() {
    const rover = new THREE.Group();
    // Placeholder body that doubles as the model host; hidden once Perseverance loads.
    const host = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 2.2), new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.6 }));
    host.position.y = 0.7;
    rover.add(host);
    if (NS.attachModel) NS.attachModel(host, 'models/perseverance.glb', 2.6);
    return rover;
  }

  function buildSample() {
    const tube = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.9, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffa24a, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.3 })
    );
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.75, 32),
      new THREE.MeshBasicMaterial({ color: 0xffa24a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
    );
    halo.rotation.x = -Math.PI / 2;
    body.rotation.z = 0.4;
    tube.add(body, halo);
    return tube;
  }

  function placeSample(sample, rover) {
    let x, z;
    do {
      x = (Math.random() - 0.5) * EDGE * 1.8;
      z = (Math.random() - 0.5) * EDGE * 1.8;
    } while (Math.hypot(x - rover.position.x, z - rover.position.z) < 10);
    sample.position.set(x, heightAt(x, z) + 0.9, z);
  }

  function createWorld(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.outputEncoding = THREE.sRGBEncoding;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd8a27c);
    scene.fog = new THREE.Fog(0xd8a27c, 18, 60);
    const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xffe2c4, 0x5a2a18, 0.7));
    const sunLight = new THREE.DirectionalLight(0xfff0dc, 1.6);
    sunLight.position.set(20, 30, 10);
    scene.add(sunLight);
    if (NS.buildEnvironment) scene.environment = NS.buildEnvironment(renderer);
    scene.add(buildTerrain());
    buildRocks(scene);
    const rover = buildRover();
    scene.add(rover);
    const samples = Array.from({ length: SAMPLE_COUNT }, () => {
      const s = buildSample();
      scene.add(s);
      placeSample(s, rover);
      return s;
    });
    return { renderer, scene, camera, rover, samples };
  }

  function initGame(root) {
    const canvas = root.querySelector('canvas');
    const overlay = root.querySelector('[data-game-overlay]');
    const startBtn = root.querySelector('[data-game-start]');
    const titleEl = root.querySelector('[data-game-title]');
    const scoreEl = root.querySelector('[data-game-score]');
    const timeEl = root.querySelector('[data-game-time]');
    const bestEl = root.querySelector('[data-game-best]');
    const { renderer, scene, camera, rover, samples } = createWorld(canvas);

    const keys = { up: false, down: false, left: false, right: false };
    const game = { playing: false, speed: 0, heading: 0, score: 0, time: ROUND_SECONDS, best: readBest() };
    const camPos = new THREE.Vector3(0, 5, -9), lookAt = new THREE.Vector3(), back = new THREE.Vector3();
    let visible = false, running = false, last = 0, clock = 0;

    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    function updateHud() {
      scoreEl.textContent = game.score;
      timeEl.textContent = Math.ceil(game.time);
      bestEl.textContent = game.best;
    }

    function drive(dt) {
      const throttle = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
      if (throttle) {
        const braking = game.speed && Math.sign(throttle) !== Math.sign(game.speed);
        game.speed += throttle * (braking ? BRAKE : ACCEL) * dt;
      } else {
        game.speed -= Math.sign(game.speed) * Math.min(Math.abs(game.speed), FRICTION * dt);
      }
      game.speed = Math.max(-MAX_SPEED * 0.45, Math.min(MAX_SPEED, game.speed));
      const steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      game.heading += steer * TURN_RATE * dt * Math.min(1, Math.abs(game.speed) / 2.5) * (game.speed < 0 ? -1 : 1);

      const p = rover.position;
      p.x = Math.max(-EDGE, Math.min(EDGE, p.x + Math.sin(game.heading) * game.speed * dt));
      p.z = Math.max(-EDGE, Math.min(EDGE, p.z + Math.cos(game.heading) * game.speed * dt));
      p.y = heightAt(p.x, p.z);
      // Pitch and roll follow the slope under the rover.
      const ahead = heightAt(p.x + Math.sin(game.heading), p.z + Math.cos(game.heading)) - p.y;
      const side = heightAt(p.x + Math.cos(game.heading), p.z - Math.sin(game.heading)) - p.y;
      rover.rotation.set(-Math.atan(ahead), game.heading, Math.atan(side), 'YXZ');
    }

    function animateSamples() {
      samples.forEach((s, i) => {
        s.rotation.y += 0.03;
        s.position.y = heightAt(s.position.x, s.position.z) + 0.9 + Math.sin(clock * 3 + i) * 0.15;
        if (game.playing && Math.hypot(s.position.x - rover.position.x, s.position.z - rover.position.z) < PICKUP_RADIUS) {
          game.score += 1;
          placeSample(s, rover);
        }
      });
    }

    function followCamera(dt) {
      back.set(-Math.sin(game.heading) * 8, 4.2, -Math.cos(game.heading) * 8).add(rover.position);
      camPos.lerp(back, 1 - Math.pow(0.02, dt));
      camera.position.copy(camPos);
      lookAt.set(rover.position.x, rover.position.y + 1, rover.position.z);
      camera.lookAt(lookAt);
    }

    function endRound() {
      game.playing = false;
      if (game.score > game.best) { game.best = game.score; saveBest(game.best); }
      titleEl.textContent = 'Time! You collected ' + game.score + (game.score === 1 ? ' sample.' : ' samples.');
      startBtn.textContent = 'Drive again';
      overlay.hidden = false;
      startBtn.focus({ preventScroll: true });
    }

    function frame(now) {
      if (!running) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      clock += dt;
      if (game.playing) {
        game.time -= dt;
        drive(dt);
        if (game.time <= 0) { game.time = 0; endRound(); }
      }
      animateSamples();
      followCamera(dt);
      updateHud();
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }

    // Only animate while the game is on screen and the tab is visible.
    function syncLoop() {
      const shouldRun = visible && !document.hidden;
      if (shouldRun && !running) { running = true; last = 0; requestAnimationFrame(frame); }
      if (!shouldRun) { running = false; Object.keys(keys).forEach((k) => { keys[k] = false; }); }
    }
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; syncLoop(); }, { threshold: 0.15 }).observe(root);
    document.addEventListener('visibilitychange', syncLoop);

    startBtn.addEventListener('click', () => {
      Object.assign(game, { playing: true, speed: 0, heading: 0, score: 0, time: ROUND_SECONDS });
      rover.position.set(0, heightAt(0, 0), 0);
      samples.forEach((s) => placeSample(s, rover));
      overlay.hidden = true;
      root.focus({ preventScroll: true });
    });

    function setKey(e, down) {
      const action = KEYMAP[e.code] || KEYMAP[e.key];
      if (!action || !game.playing) return;
      keys[action] = down;
      e.preventDefault(); // stop arrows from scrolling the page while driving
    }
    window.addEventListener('keydown', (e) => { if (visible) setKey(e, true); });
    window.addEventListener('keyup', (e) => setKey(e, false));

    root.querySelectorAll('[data-pad]').forEach((btn) => {
      const action = btn.dataset.pad;
      const press = (down) => (e) => { e.preventDefault(); keys[action] = down && game.playing; };
      btn.addEventListener('pointerdown', press(true));
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => btn.addEventListener(type, press(false)));
    });

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize', resize);
    resize();
    updateHud();
    followCamera(1);
    renderer.render(scene, camera);
  }

  function boot() {
    const root = document.getElementById('rover-game');
    if (!root) return;
    if (!window.THREE) { root.classList.add('game-unavailable'); return; }
    try {
      initGame(root);
    } catch (err) {
      console.warn('Rover game could not start:', err);
      root.classList.add('game-unavailable');
    }
  }

  // Deferred scripts run before DOMContentLoaded, after the DOM is parsed.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
