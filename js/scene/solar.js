/* MARS Lab home scene: our Solar System (Sun + 8 planets) in front of a spiral galaxy.
   Left/right arrows, the on-screen buttons or a click on a planet zoom to it and
   show a short fact card; Esc or the close button zooms back out.
   Requires THREE, kit.js, core.js and the #planet-ui markup in index.html. */
(function () {
  'use strict';

  const NS = (window.MARS3D = window.MARS3D || {});
  const STACKED_MAX_WIDTH = 860;
  const WIDE_ASPECT = 1.6;
  const CLICK_SLOP_PX = 6;   // pointer travel that still counts as a click
  const ZOOM_EASE = 0.06;
  const SYSTEM_TILT = 0.42;  // radians: view the orbital plane from slightly above
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  /* Distances and sizes are compressed so everything fits on one screen. */
  const PLANETS = [
    { name: 'Mercury', type: 'Rocky planet', r: 0.07, orbit: 1.15, speed: 1.6, colors: ['#8c8580', '#b5aea6', '#6e6862'],
      facts: { Diameter: '4,879 km', 'From the Sun': '57.9 million km', Day: '59 Earth days', Year: '88 days', Moons: '0' },
      blurb: 'The smallest planet and the closest to the Sun. Days are hot enough to melt lead; nights drop to \u2212180 \u00b0C.' },
    { name: 'Venus', type: 'Rocky planet', r: 0.12, orbit: 1.55, speed: 1.17, colors: ['#e3bb76', '#f1d49a', '#c99a55'],
      facts: { Diameter: '12,104 km', 'From the Sun': '108 million km', Day: '243 Earth days', Year: '225 days', Moons: '0' },
      blurb: 'The hottest planet, wrapped in thick clouds of sulfuric acid. It spins backwards compared with most planets.' },
    { name: 'Earth', type: 'Rocky planet', r: 0.13, orbit: 2.0, speed: 1.0, colors: ['#2f6fd6', '#3f8f4e', '#e9eef5'], caps: 9, moon: true,
      facts: { Diameter: '12,742 km', 'From the Sun': '149.6 million km', Day: '24 hours', Year: '365.25 days', Moons: '1' },
      blurb: 'Our home \u2014 the only world known to have liquid water on its surface, and life.' },
    { name: 'Mars', type: 'Rocky planet', r: 0.095, orbit: 2.45, speed: 0.8, colors: ['#c1440e', '#e27b45', '#8a3410'], caps: 6,
      facts: { Diameter: '6,779 km', 'From the Sun': '228 million km', Day: '24 h 37 min', Year: '687 days', Moons: '2' },
      blurb: 'The Red Planet: home to Olympus Mons, the tallest volcano in the Solar System, and NASA\u2019s Perseverance rover.' },
    { name: 'Jupiter', type: 'Gas giant', r: 0.36, orbit: 3.3, speed: 0.43, colors: ['#d8ca9d', '#b07f53', '#efe3c6', '#a5603c'], bands: true, spot: true,
      facts: { Diameter: '139,820 km', 'From the Sun': '778 million km', Day: '9 h 56 min', Year: '11.9 years', Moons: '95' },
      blurb: 'The largest planet, more than twice the mass of all the others combined. Its Great Red Spot is a storm wider than Earth.' },
    { name: 'Saturn', type: 'Gas giant', r: 0.3, orbit: 4.15, speed: 0.32, colors: ['#e8d6a8', '#c9a86a', '#f3e7c8'], bands: true, ring: true,
      facts: { Diameter: '116,460 km', 'From the Sun': '1.43 billion km', Day: '10 h 34 min', Year: '29.4 years', Moons: '146' },
      blurb: 'Famous for its bright rings of ice and rock. It is less dense than water.' },
    { name: 'Uranus', type: 'Ice giant', r: 0.2, orbit: 4.85, speed: 0.23, colors: ['#9fe3ea', '#7cc9d6', '#c7f1f4'], bands: true, tilt: 1.7,
      facts: { Diameter: '50,724 km', 'From the Sun': '2.87 billion km', Day: '17 h 14 min', Year: '84 years', Moons: '28' },
      blurb: 'An ice giant that rolls around the Sun on its side, tipped over by about 98\u00b0.' },
    { name: 'Neptune', type: 'Ice giant', r: 0.19, orbit: 5.45, speed: 0.18, colors: ['#3f63d8', '#5b84ee', '#2a46a8'], bands: true,
      facts: { Diameter: '49,244 km', 'From the Sun': '4.5 billion km', Day: '16 h 6 min', Year: '165 years', Moons: '16' },
      blurb: 'The farthest planet, with the fastest winds in the Solar System \u2014 over 2,000 km/h.' }
  ];
  const SUN = {
    name: 'The Sun', type: 'Our star',
    facts: { Diameter: '1.39 million km', Age: '4.6 billion years', Surface: '5,500 \u00b0C', Planets: '8' },
    blurb: 'Holds 99.8% of the Solar System\u2019s mass. Use \u2190 \u2192 or click a planet to visit all eight.'
  };

  /* ---------- textures ---------- */
  const pickColor = (colors) => colors[1 + Math.floor(Math.random() * (colors.length - 1))];

  function planetTexture(p) {
    const w = 256, h = 128;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = p.colors[0];
    g.fillRect(0, 0, w, h);
    if (p.bands) {
      for (let y = 0; y < h; y += 2 + Math.random() * 6) {
        g.globalAlpha = 0.25 + Math.random() * 0.5;
        g.fillStyle = pickColor(p.colors);
        g.fillRect(0, y, w, 1 + Math.random() * 5);
      }
    } else {
      for (let i = 0; i < 260; i++) {
        g.globalAlpha = 0.15 + Math.random() * 0.4;
        g.fillStyle = pickColor(p.colors);
        const s = 2 + Math.random() * (p.moon ? 22 : 10);
        g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, s, s * 0.6, Math.random() * 3, 0, Math.PI * 2); g.fill();
      }
    }
    g.globalAlpha = 0.9;
    if (p.spot) { g.fillStyle = '#b5532f'; g.beginPath(); g.ellipse(170, 80, 16, 8, 0, 0, Math.PI * 2); g.fill(); }
    if (p.caps) { g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, w, p.caps); g.fillRect(0, h - p.caps, w, p.caps); }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function ringTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 1;
    const g = c.getContext('2d');
    for (let x = 0; x < 256; x++) {
      const gap = x > 150 && x < 162 ? 0.1 : 1; // Cassini division
      const a = (0.25 + 0.6 * Math.abs(Math.sin(x * 0.21) * Math.sin(x * 0.047))) * gap;
      g.fillStyle = 'rgba(226,208,165,' + a.toFixed(3) + ')';
      g.fillRect(x, 0, 1, 1);
    }
    return new THREE.CanvasTexture(c);
  }

  function glowSprite(color, size) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, color); grad.addColorStop(0.25, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
    }));
    sprite.scale.setScalar(size);
    return sprite;
  }

  /* ---------- builders ---------- */
  function createGalaxy(count) {
    const ARMS = 4;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const inner = new THREE.Color('#ffd2a1'), outer = new THREE.Color('#6f7dff'), mixed = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const radius = Math.pow(Math.random(), 1.6) * 22;
      const angle = ((i % ARMS) / ARMS) * Math.PI * 2 + radius * 0.32 + (Math.random() - 0.5) * 0.6;
      const spread = (Math.random() - 0.5) * (1.5 + radius * 0.12);
      pos[i * 3] = Math.cos(angle) * radius + spread;
      pos[i * 3 + 1] = (Math.random() - 0.5) * (1.6 - radius * 0.05);
      pos[i * 3 + 2] = Math.sin(angle) * radius + spread;
      mixed.copy(inner).lerp(outer, Math.min(1, radius / 18));
      col[i * 3] = mixed.r; col[i * 3 + 1] = mixed.g; col[i * 3 + 2] = mixed.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.09, map: NS.dotTexture(), vertexColors: true, transparent: true, opacity: 0.85,
      depthWrite: false, blending: THREE.AdditiveBlending
    }));
    const galaxy = new THREE.Group();
    galaxy.add(points, glowSprite('rgba(255,200,150,0.55)', 14));
    galaxy.position.set(-8, 6, -45);
    galaxy.rotation.set(1.05, 0, 0.5);
    return galaxy;
  }

  function createOrbitLine(radius) {
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x8fa4d8, transparent: true, opacity: 0.2 }));
  }

  function createSaturnRing(p) {
    const inner = p.r * 1.35, outer = p.r * 2.3;
    const geo = new THREE.RingGeometry(inner, outer, 96, 1);
    const uv = geo.attributes.uv, position = geo.attributes.position, v = new THREE.Vector3();
    for (let k = 0; k < uv.count; k++) { // radial UVs so the 1-px texture runs across the ring
      v.fromBufferAttribute(position, k);
      uv.setXY(k, (v.length() - inner) / (outer - inner), 0.5);
    }
    const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: ringTexture(), side: THREE.DoubleSide, transparent: true, depthWrite: false
    }));
    ring.rotation.x = -Math.PI / 2 + 0.45;
    return ring;
  }

  function createPlanet(p, index) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(p.r, 48, 32),
      new THREE.MeshStandardMaterial({ map: planetTexture(p), roughness: 0.9, metalness: 0 })
    );
    if (p.tilt) mesh.rotation.z = p.tilt;
    mesh.userData.planetIndex = index;
    const body = new THREE.Group(); // body orbits; mesh spins inside it
    body.add(mesh);
    if (p.ring) body.add(createSaturnRing(p));
    let moonPivot = null;
    if (p.moon) {
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshStandardMaterial({ color: 0xbdbdbd, roughness: 1 }));
      moon.position.x = 0.24;
      moonPivot = new THREE.Group();
      moonPivot.add(moon);
      body.add(moonPivot);
    }
    return { data: p, body, mesh, moonPivot, angle: index * 1.9 };
  }

  function createSun() {
    const group = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 48, 32), new THREE.MeshBasicMaterial({ color: 0xffa640, toneMapped: false }));
    core.userData.planetIndex = -1;
    const glows = [glowSprite('rgba(255,170,80,0.9)', 3.2), glowSprite('rgba(255,120,40,0.35)', 6)];
    group.add(core, ...glows);
    return { group, core, glows };
  }

  /* ---------- fact card ---------- */
  function createCard(onStep, onClose) {
    const root = document.getElementById('planet-ui');
    if (!root) return { show() {} };
    const card = root.querySelector('.planet-card');
    const field = (name) => root.querySelector('[data-planet-' + name + ']');
    const nameEl = field('name'), typeEl = field('type'), blurbEl = field('blurb'), factsEl = field('facts'), countEl = field('count');
    field('prev').addEventListener('click', () => onStep(-1));
    field('next').addEventListener('click', () => onStep(1));
    field('close').addEventListener('click', onClose);
    root.hidden = false;

    return {
      show(index) {
        const info = index < 0 ? SUN : PLANETS[index];
        nameEl.textContent = info.name;
        typeEl.textContent = info.type;
        blurbEl.textContent = info.blurb;
        factsEl.replaceChildren(...Object.entries(info.facts).map(([label, value]) => {
          const row = document.createElement('div');
          const dt = document.createElement('dt');
          const dd = document.createElement('dd');
          dt.textContent = label;
          dd.textContent = value;
          row.append(dt, dd);
          return row;
        }));
        countEl.textContent = index < 0 ? 'Solar System' : (index + 1) + ' / ' + PLANETS.length;
        field('close').hidden = index < 0;
        document.body.classList.toggle('planet-focus', index >= 0);
        card.classList.remove('is-swap');
        void card.offsetWidth; // restart the swap animation
        card.classList.add('is-swap');
      }
    };
  }

  /* ---------- input ---------- */
  function bindInput(stage, pickables, focusApi) {
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || stage.state.hero > 0.6) return;
      if (e.key === 'ArrowRight') { focusApi.step(1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { focusApi.step(-1); e.preventDefault(); }
      else if (e.key === 'Escape') focusApi.set(-1);
    });

    // A click (not a drag) on the Sun or a planet focuses it.
    const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let downX = 0, downY = 0;
    window.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
    window.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > CLICK_SLOP_PX) return;
      if (e.target.closest && e.target.closest('a, button, input, textarea, .planet-ui')) return;
      ndc.set((e.clientX / stage.state.width) * 2 - 1, -(e.clientY / stage.state.height) * 2 + 1);
      raycaster.setFromCamera(ndc, stage.camera);
      const hit = raycaster.intersectObjects(pickables, false)[0];
      if (hit) focusApi.set(hit.object.userData.planetIndex);
    });
  }

  /* ---------- scene ---------- */
  function home(stage) {
    stage.scene.add(createGalaxy(stage.state.isMobile ? 6000 : 14000));

    const zoomGroup = new THREE.Group(); // shifted and scaled so the focused body sits at the pivot
    const system = new THREE.Group();
    system.rotation.x = SYSTEM_TILT;
    zoomGroup.add(system);
    stage.pivot.add(zoomGroup);

    const sun = createSun();
    system.add(sun.group, new THREE.PointLight(0xfff1dd, 2.6, 0, 0.6));
    const planets = PLANETS.map((p, i) => {
      const planet = createPlanet(p, i);
      system.add(createOrbitLine(p.orbit), planet.body);
      return planet;
    });

    let focus = -1;
    const card = createCard((dir) => focusApi.step(dir), () => focusApi.set(-1));
    const focusApi = {
      set(index) { focus = clamp(index, -1, PLANETS.length - 1); card.show(focus); },
      step(dir) { // overview, then the 8 planets, wrapping around
        const n = PLANETS.length + 1;
        this.set((((focus + 1 + dir) % n) + n) % n - 1);
      }
    };
    focusApi.set(-1);
    bindInput(stage, [sun.core].concat(planets.map((pl) => pl.mesh)), focusApi);

    const halfFov = THREE.MathUtils.degToRad(stage.camera.fov / 2);
    const focusPoint = new THREE.Vector3(), wanted = new THREE.Vector3(), place = new THREE.Vector3();
    let placed = false;

    stage.onUpdate((s) => {
      planets.forEach((pl) => {
        pl.angle += s.delta * pl.data.speed * 0.12;
        pl.body.position.set(Math.cos(pl.angle) * pl.data.orbit, 0, Math.sin(pl.angle) * pl.data.orbit);
        pl.mesh.rotation.y += s.delta * 0.4;
        if (pl.moonPivot) pl.moonPivot.rotation.y += s.delta * 1.2;
      });
      sun.core.rotation.y += s.delta * 0.05;
      const glow = focus < 0 ? 1 : 0.12; // dim the Sun's halo while a planet is in close-up
      sun.glows.forEach((g) => { g.material.opacity += (glow - g.material.opacity) * (1 - Math.pow(0.94, s.steps)); });

      // Zoom: glide the focus point to the chosen body and scale it up to a readable size.
      const ease = placed ? 1 - Math.pow(1 - ZOOM_EASE, s.steps) : 1;
      if (focus >= 0) wanted.copy(planets[focus].body.position).applyEuler(system.rotation);
      else wanted.set(0, 0, 0);
      focusPoint.lerp(wanted, focus >= 0 && focusPoint.distanceTo(wanted) < 0.02 ? 1 : ease * 1.6);
      const zoom = focus < 0 ? 1 : clamp(0.55 / PLANETS[focus].r, 1.8, 6);
      zoomGroup.scale.setScalar(zoomGroup.scale.x + (zoom - zoomGroup.scale.x) * ease);
      zoomGroup.position.copy(focusPoint).multiplyScalar(-zoomGroup.scale.x);

      // Placement: right of the text on desktop, above it on phones; drifts away on scroll.
      const aspect = s.width / s.height;
      const stacked = s.width <= STACKED_MAX_WIDTH;
      const halfWidth = Math.tan(halfFov) * s.cameraZ * aspect;
      const fit = stacked ? 1 : clamp(aspect / WIDE_ASPECT, 0.55, 1);
      const h = easeInOut(s.hero);
      place.set(stacked ? 0 : (focus < 0 ? 0.5 : 0.12) * halfWidth, stacked ? 1.6 : 0, 0).add(wanted.set(h * 0.6, h * 2.4, h * -3.5));
      const scale = (stacked ? 0.36 : 0.6) * fit * (1 - h * 0.25);
      const layoutEase = placed ? 1 - Math.pow(1 - 0.07, s.steps) : 1;
      stage.pivot.position.lerp(place, layoutEase);
      stage.pivot.scale.setScalar(stage.pivot.scale.x + (scale - stage.pivot.scale.x) * layoutEase);
      placed = true;
    });
  }

  NS.scenes = NS.scenes || {};
  NS.scenes.home = home;
})();
