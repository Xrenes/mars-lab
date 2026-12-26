/* MARS Lab 3D scenes — one per page, picked by <body data-scene="...">.
   home: Mars with a particle ring and draggable orbiters
   research: floating glossy crystals   team: draggable node network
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

  /* ---------------- home: Mars ---------------- */
  function home(stage) {
    const R = 1.6;
    const small = stage.state.isMobile;
    const tex = NS.createMarsTextures(small ? 320 : 512, small ? 160 : 256);
    const tilt = new THREE.Group();
    tilt.rotation.set(0.28, 0, 0.42);
    stage.pivot.add(tilt);

    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(R, 96, 64),
      new THREE.MeshStandardMaterial({ map: tex.map, bumpMap: tex.bumpMap, bumpScale: 0.035, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 })
    );
    const ring = NS.createRing(R * 1.5, R * 2.25, small ? 1400 : 3200, 0xffb27a);
    tilt.add(planet, ring, NS.createAtmosphere(R * 1.012, 0xffa070, 0.9, true));
    stage.pivot.add(NS.createAtmosphere(R * 1.28, 0xff5a2b, 1.5, false));

    const orbiters = [
      { geo: new THREE.IcosahedronGeometry(0.34, 0), color: 0xff6a3d, r: 2.7, speed: 0.32, phase: 0.2, lift: 0.35, model: 'mro', size: 0.9 },
      { geo: new THREE.OctahedronGeometry(0.3, 0), color: 0x8fb4ff, r: 3.1, speed: -0.24, phase: 2.1, lift: -0.5, model: 'ingenuity', size: 0.7 },
      { geo: new THREE.TorusGeometry(0.24, 0.09, 24, 64), color: 0xffc06a, r: 2.4, speed: 0.4, phase: 4.0, lift: 0.6, smooth: true },
      { geo: new THREE.DodecahedronGeometry(0.28, 0), color: 0xf3eee8, r: 3.4, speed: 0.18, phase: 5.2, lift: -0.25, model: 'cubesat', size: 0.45 }
    ].map((o) => {
      const material = NS.glossy(o.color, o.smooth ? { flatShading: false, metalness: 0.8, roughness: 0.2 } : null);
      const mesh = new THREE.Mesh(o.geo, material);
      tilt.add(mesh);
      stage.makeDraggable(mesh);
      if (o.model) NS.attachModel(mesh, 'models/' + o.model + '.glb', o.size);
      return { mesh, o };
    });

    const layout = followLayout(stage, {
      desktop: { x: 0.55, y: 0, s: 1 },
      mobile: { x: 0, y: 1.3, s: 0.62 },
      drift: { x: 0.6, y: 2.4, z: -3.5 }
    });

    stage.onUpdate((s) => {
      planet.rotation.y += s.delta * 0.07;
      ring.rotation.y -= s.delta * 0.025;
      orbiters.forEach(({ mesh, o }) => {
        const a = o.phase + s.time * o.speed;
        mesh.userData.home.set(Math.cos(a) * o.r, Math.sin(a) * o.r * o.lift * 0.35, Math.sin(a) * o.r);
        spinMesh(mesh, s, 1);
      });
      layout(s);
    });
  }

  /* ---------------- research: floating crystals ---------------- */
  function research(stage) {
    const group = new THREE.Group();
    stage.pivot.add(group);
    const cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.6, 1),
      new THREE.MeshBasicMaterial({ color: 0x8fb4ff, wireframe: true, transparent: true, opacity: 0.09 })
    );
    group.add(cage, NS.createAtmosphere(0.95, 0xff5a2b, 0.9, false));

    const specs = [
      { geo: new THREE.TorusKnotGeometry(0.5, 0.17, 180, 24), color: 0xff6a3d, pos: [0, 0.2, 0.6], smooth: true, model: 'perseverance', size: 1.9, calm: true },
      { geo: new THREE.IcosahedronGeometry(0.55, 0), color: 0xffc06a, pos: [-1.6, 1.2, -0.4] },
      { geo: new THREE.OctahedronGeometry(0.5, 0), color: 0x8fb4ff, pos: [1.6, 1.1, -0.2] },
      { geo: new THREE.DodecahedronGeometry(0.45, 0), color: 0xf3eee8, pos: [-1.3, -1.3, 0.3] },
      { geo: new THREE.TorusGeometry(0.42, 0.15, 32, 96), color: 0xff8a50, pos: [1.4, -1.2, 0.5], smooth: true },
      { geo: new THREE.CapsuleGeometry(0.25, 0.5, 8, 24), color: 0x9ad0ff, pos: [0.1, -2.0, -0.8], smooth: true },
      { geo: new THREE.TetrahedronGeometry(0.42, 0), color: 0xffd9b8, pos: [0.2, 2.1, -0.6] }
    ];
    const items = specs.map((spec, i) => {
      const material = NS.glossy(spec.color, spec.smooth ? { flatShading: false, metalness: 0.6, roughness: 0.22 } : null);
      const mesh = new THREE.Mesh(spec.geo, material);
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      group.add(mesh);
      stage.makeDraggable(mesh);
      if (spec.model) NS.attachModel(mesh, 'models/' + spec.model + '.glb', spec.size);
      return { mesh, calm: spec.calm, base: mesh.position.clone(), phase: i * 1.3, speed: 0.6 + (i % 3) * 0.25 };
    });

    const layout = followLayout(stage, {
      desktop: { x: 0.55, y: 0, s: 0.95 },
      mobile: { x: 0, y: 1.2, s: 0.55 },
      drift: { x: 0.4, y: 2.2, z: -3 }
    });

    stage.onUpdate((s) => {
      cage.rotation.y += s.delta * 0.05;
      cage.rotation.x += s.delta * 0.03;
      group.rotation.y = Math.sin(s.time * 0.15) * 0.35;
      items.forEach((it) => {
        it.mesh.userData.home.set(
          it.base.x + Math.sin(s.time * 0.4 + it.phase) * 0.12,
          it.base.y + Math.sin(s.time * it.speed + it.phase) * 0.18,
          it.base.z
        );
        if (it.calm) it.mesh.rotation.y += s.delta * 0.35;
        else spinMesh(it.mesh, s, it.speed * 0.6);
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

  NS.scenes = { home, research, team, contact };
})();
