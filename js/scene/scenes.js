/* MARS Lab 3D scenes — one per page, picked by <body data-scene="...">.
   (home: the Solar System lives in solar.js)
   research: Mars with passing comets   team: draggable node network
   contact: dotted globe with orbiting satellites
   Requires THREE (r149), kit.js and core.js. */
(function () {
  'use strict';

  const NS = (window.MARS3D = window.MARS3D || {});
  const STACKED_MAX_WIDTH = 860;   // same breakpoint as the CSS: text below, 3D on top
  const WIDE_ASPECT = 1.6;         // screens squarer than this get a smaller scene
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /* Moves the scene to its responsive spot (right of the text on desktop, above
     it on small screens) and lets it drift up and away as the hero scrolls out. */
  function followLayout(stage, opts) {
    const target = new THREE.Vector3();
    const halfFov = THREE.MathUtils.degToRad(stage.camera.fov / 2);
    let placed = false; // first frame snaps into place; later frames ease
    return function (s) {
      const aspect = s.width / s.height;
      const stacked = s.width <= STACKED_MAX_WIDTH;
      const base = stacked ? opts.mobile : opts.desktop;
      const fit = stacked ? 1 : clamp(aspect / WIDE_ASPECT, 0.55, 1);
      const halfWidth = Math.tan(halfFov) * s.cameraZ * aspect;
      const k = easeInOut(s.hero);
      target.set(base.x * halfWidth + k * opts.drift.x, base.y + k * opts.drift.y, k * opts.drift.z);
      const scale = base.s * fit * (1 - k * 0.25);
      const ease = placed ? 1 - Math.pow(1 - 0.07, s.steps) : 1;
      placed = true;
      stage.pivot.position.lerp(target, ease);
      stage.pivot.scale.setScalar(stage.pivot.scale.x + (scale - stage.pivot.scale.x) * ease);
    };
  }

  function spinMesh(mesh, s, speed) {
    mesh.rotation.x += s.delta * 0.6 * speed;
    mesh.rotation.y += s.delta * 0.8 * speed;
  }

  /* ---------------- research: Mars with passing comets ---------------- */
  const COMET_TRAIL = 70; // trail points per comet

  function createComet(color) {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const positions = new Float32Array(COMET_TRAIL * 3);
    const colors = new Float32Array(COMET_TRAIL * 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < COMET_TRAIL; i++) { // bright at the head, fading to nothing
      const fade = Math.pow(1 - i / COMET_TRAIL, 1.8);
      colors[i * 3] = tint.r * fade; colors[i * 3 + 1] = tint.g * fade; colors[i * 3 + 2] = tint.b * fade;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const tail = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.16, map: NS.dotTexture(), vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending
    }));
    tail.frustumCulled = false;
    return { head, tail, filled: false };
  }

  function research(stage) {
    const R = 1.5;
    const small = stage.state.isMobile;
    const tex = NS.createMarsTextures(small ? 320 : 512, small ? 160 : 256);
    const group = new THREE.Group();
    group.rotation.set(0.2, 0, 0.3);
    stage.pivot.add(group);

    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(R, 96, 64),
      new THREE.MeshStandardMaterial({ map: tex.map, bumpMap: tex.bumpMap, bumpScale: 0.035, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 })
    );
    group.add(planet, NS.createAtmosphere(R * 1.012, 0xffa070, 0.9, true));
    stage.pivot.add(NS.createAtmosphere(R * 1.28, 0xff5a2b, 1.5, false));

    // Elliptical, tilted orbits: a = semi-major axis, e = eccentricity.
    const comets = [
      { a: 3.1, e: 0.45, tilt: [0.5, 0, 0.2], speed: 0.55, phase: 0, color: 0x9ad0ff },
      { a: 2.7, e: 0.3, tilt: [-0.7, 0.4, 0], speed: -0.7, phase: 2.2, color: 0xffd2a1 },
      { a: 3.5, e: 0.55, tilt: [1.2, -0.3, 0.5], speed: 0.42, phase: 4.1, color: 0xbfe8ff },
      { a: 2.4, e: 0.2, tilt: [0.1, 0.9, -0.9], speed: 0.85, phase: 1.1, color: 0xffb27a }
    ].map((cfg) => {
      const holder = new THREE.Group();
      holder.rotation.set(cfg.tilt[0], cfg.tilt[1], cfg.tilt[2]);
      const comet = createComet(cfg.color);
      holder.add(comet.tail, comet.head);
      group.add(holder);
      return Object.assign(comet, { cfg });
    });

    const layout = followLayout(stage, {
      desktop: { x: 0.55, y: 0, s: 0.95 },
      mobile: { x: 0, y: 1.2, s: 0.58 },
      drift: { x: 0.4, y: 2.2, z: -3 }
    });

    stage.onUpdate((s) => {
      planet.rotation.y += s.delta * 0.08;
      comets.forEach((c) => {
        const t = c.cfg.phase + s.time * c.cfg.speed;
        const b = c.cfg.a * Math.sqrt(1 - c.cfg.e * c.cfg.e);
        c.head.position.set(Math.cos(t) * c.cfg.a - c.cfg.a * c.cfg.e, 0, Math.sin(t) * b);
        const pos = c.tail.geometry.attributes.position;
        if (!c.filled) { for (let i = 0; i < COMET_TRAIL; i++) pos.setXYZ(i, c.head.position.x, 0, c.head.position.z); c.filled = true; }
        pos.array.copyWithin(3, 0, (COMET_TRAIL - 1) * 3); // shift the trail back one slot
        pos.setXYZ(0, c.head.position.x, c.head.position.y, c.head.position.z);
        pos.needsUpdate = true;
      });
      layout(s);
    });
  }

  /* ---------------- team: connected node network ---------------- */
  function buildNodes(stage, group, count) {
    const geometry = new THREE.SphereGeometry(0.11, 20, 14);
    const materials = [
      NS.glossy(0xff6a3d, { flatShading: false, emissive: 0x501405 }),
      NS.glossy(0x8fb4ff, { flatShading: false, emissive: 0x0b1a40 }),
      NS.glossy(0xf3eee8, { flatShading: false })
    ];
    const golden = Math.PI * (3 - Math.sqrt(5));
    const nodes = [];
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const radius = 1.6 + (((i * 7919) % 100) / 100) * 1.1;
      const mesh = new THREE.Mesh(geometry, materials[i % materials.length]);
      mesh.position.set(Math.cos(golden * i) * r * radius, y * radius * 0.9, Math.sin(golden * i) * r * radius);
      if (i % 5 === 0) mesh.scale.setScalar(1.8);
      group.add(mesh);
      stage.makeDraggable(mesh);
      nodes.push({ mesh, base: mesh.position.clone(), phase: i * 0.7 });
    }
    return nodes;
  }

  function buildLinks(group, nodes, maxDistance) {
    const pairs = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (nodes[i].base.distanceTo(nodes[j].base) < maxDistance) pairs.push([i, j]);
      }
    }
    const positions = new Float32Array(pairs.length * 6);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: 0xffb27a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    lines.frustumCulled = false;
    group.add(lines);
    return { pairs, positions, geometry };
  }

  function team(stage) {
    const group = new THREE.Group();
    stage.pivot.add(group);
    const nodes = buildNodes(stage, group, stage.state.isMobile ? 22 : 34);
    const links = buildLinks(group, nodes, 1.6);
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.7, 1),
      new THREE.MeshBasicMaterial({ color: 0xff8a50, wireframe: true, transparent: true, opacity: 0.35 })
    );
    const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), NS.glossy(0xff6a3d));
    group.add(core, heart, NS.createAtmosphere(0.9, 0xff5a2b, 1.2, false));
    stage.makeDraggable(heart);

    const layout = followLayout(stage, {
      desktop: { x: 0.55, y: 0, s: 0.95 },
      mobile: { x: 0, y: 1.2, s: 0.55 },
      drift: { x: 0.4, y: 2.2, z: -3 }
    });

    stage.onUpdate((s) => {
      group.rotation.y += s.delta * 0.06;
      core.rotation.x -= s.delta * 0.2;
      core.rotation.y += s.delta * 0.25;
      spinMesh(heart, s, 0.8);
      nodes.forEach((n) => {
        n.mesh.userData.home.set(n.base.x, n.base.y + Math.sin(s.time * 0.8 + n.phase) * 0.12, n.base.z + Math.cos(s.time * 0.6 + n.phase) * 0.1);
      });
      links.pairs.forEach(([a, b], k) => {
        const pa = nodes[a].mesh.position, pb = nodes[b].mesh.position;
        links.positions.set([pa.x, pa.y, pa.z, pb.x, pb.y, pb.z], k * 6);
      });
      links.geometry.attributes.position.needsUpdate = true;
      layout(s);
    });
  }

  /* ---------------- contact: dotted globe + satellites ---------------- */
  function contact(stage) {
    const R = 1.7;
    const group = new THREE.Group();
    stage.pivot.add(group);
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.985, 64, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b0b16, roughness: 0.7, metalness: 0.2 })
    );
    const dots = NS.createDotSphere(R, stage.state.isMobile ? 900 : 1800, 0x9ec0ff);
    group.add(body, dots, NS.createAtmosphere(R * 1.012, 0x8fb4ff, 0.9, true));
    stage.pivot.add(NS.createAtmosphere(R * 1.3, 0x4f7dff, 1.3, false));

    const orbits = [
      { r: 2.5, tilt: [1.2, 0, 0.3], speed: 0.5, color: 0xff6a3d, geo: new THREE.IcosahedronGeometry(0.24, 0) },
      { r: 3.0, tilt: [1.0, 0, -0.6], speed: -0.35, color: 0xffc06a, geo: new THREE.OctahedronGeometry(0.22, 0) }
    ].map((cfg) => {
      const holder = new THREE.Group();
      holder.rotation.set(cfg.tilt[0], cfg.tilt[1], cfg.tilt[2]);
      group.add(holder);
      holder.add(new THREE.Mesh(
        new THREE.TorusGeometry(cfg.r, 0.008, 8, 240),
        new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.55 })
      ));
      const sat = new THREE.Mesh(cfg.geo, NS.glossy(cfg.color));
      holder.add(sat);
      stage.makeDraggable(sat);
      NS.attachModel(sat, 'models/cubesat.glb', 0.5);
      return { sat, cfg };
    });

    const layout = followLayout(stage, {
      desktop: { x: 0.55, y: 0, s: 0.95 },
      mobile: { x: 0, y: 1.2, s: 0.55 },
      drift: { x: 0.4, y: 2.2, z: -3 }
    });

    stage.onUpdate((s) => {
      group.rotation.y += s.delta * 0.08;
      orbits.forEach(({ sat, cfg }, i) => {
        const a = s.time * cfg.speed + i * 2;
        sat.userData.home.set(Math.cos(a) * cfg.r, Math.sin(a) * cfg.r, 0);
        spinMesh(sat, s, 1.2);
      });
      layout(s);
    });
  }

  NS.scenes = Object.assign(NS.scenes || {}, { research, team, contact });
})();
