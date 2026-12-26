/* MARS Lab 3D kit — shared helpers: reflection environment, stars, dot sprite,
   procedural Mars texture, atmosphere glow and glossy materials.
   Requires the global THREE (three.js r149). Nothing here runs until called. */
(function () {
  'use strict';

  const NS = (window.MARS3D = window.MARS3D || {});
  const TAU = Math.PI * 2;
  let cachedDot = null;

  /* ---------- 3D value noise + fBm (used to paint the planet) ---------- */
  function hash(x, y, z) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  const smooth = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = smooth(x - xi), v = smooth(y - yi), w = smooth(z - zi);
    const a = lerp(hash(xi, yi, zi), hash(xi + 1, yi, zi), u);
    const b = lerp(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u);
    const c = lerp(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u);
    const d = lerp(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u);
    return lerp(lerp(a, b, v), lerp(c, d, v), w);
  }

  function fbm(x, y, z, octaves) {
    let value = 0, amp = 0.5, freq = 1, norm = 0;
    for (let i = 0; i < octaves; i++) {
      value += amp * noise3(x * freq, y * freq, z * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2.07;
    }
    return value / norm;
  }

  /* ---------- procedural Mars (colour + bump), sampled on the sphere so it has no seam ---------- */
  const MARS_DARK = [84, 30, 16];
  const MARS_MID = [176, 76, 36];
  const MARS_LIGHT = [232, 146, 88];
  const MARS_ICE = [242, 230, 220];
  const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  function marsPixel(px, py, pz, sinLat) {
    const base = fbm(px * 1.8 + 11.3, py * 1.8 + 4.1, pz * 1.8, 5);
    const detail = fbm(px * 6 + 2.7, py * 6, pz * 6 + 8.5, 3);
    const t = clamp01((base - 0.32) / 0.36);
    const ground = t < 0.5 ? mixRgb(MARS_DARK, MARS_MID, t * 2) : mixRgb(MARS_MID, MARS_LIGHT, (t - 0.5) * 2);
    const shade = 0.82 + detail * 0.36;
    const shaded = [ground[0] * shade, ground[1] * shade, ground[2] * shade];
    const cap = clamp01((Math.abs(sinLat) - 0.92 + detail * 0.06) / 0.05);
    return { rgb: mixRgb(shaded, MARS_ICE, cap), height: clamp01(base * 0.75 + detail * 0.35) * 255 };
  }

  NS.createMarsTextures = function (width, height) {
    const colorCanvas = document.createElement('canvas');
    const bumpCanvas = document.createElement('canvas');
    colorCanvas.width = bumpCanvas.width = width;
    colorCanvas.height = bumpCanvas.height = height;
    const cctx = colorCanvas.getContext('2d');
    const bctx = bumpCanvas.getContext('2d');
    const cimg = cctx.createImageData(width, height);
    const bimg = bctx.createImageData(width, height);

    for (let y = 0; y < height; y++) {
      const lat = (0.5 - y / (height - 1)) * Math.PI;
      const cosLat = Math.cos(lat), sinLat = Math.sin(lat);
      for (let x = 0; x < width; x++) {
        const lon = (x / width) * TAU;
        const p = marsPixel(cosLat * Math.cos(lon), sinLat, cosLat * Math.sin(lon), sinLat);
        const i = (y * width + x) * 4;
        cimg.data[i] = p.rgb[0];
        cimg.data[i + 1] = p.rgb[1];
        cimg.data[i + 2] = p.rgb[2];
        cimg.data[i + 3] = 255;
        bimg.data[i] = bimg.data[i + 1] = bimg.data[i + 2] = p.height;
        bimg.data[i + 3] = 255;
      }
    }
    cctx.putImageData(cimg, 0, 0);
    bctx.putImageData(bimg, 0, 0);

    const map = new THREE.CanvasTexture(colorCanvas);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 4;
    return { map, bumpMap: new THREE.CanvasTexture(bumpCanvas) };
  };

  /* ---------- soft round sprite for all point clouds ---------- */
  NS.dotTexture = function () {
    if (cachedDot) return cachedDot;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    cachedDot = new THREE.CanvasTexture(c);
    return cachedDot;
  };

  function points(positions, options) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (options.colors) geometry.setAttribute('color', new THREE.BufferAttribute(options.colors, 3));
    const material = new THREE.PointsMaterial({
      size: options.size,
      color: options.color === undefined ? 0xffffff : options.color,
      vertexColors: Boolean(options.colors),
      map: NS.dotTexture(),
      transparent: true,
      opacity: options.opacity || 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    return new THREE.Points(geometry, material);
  }

  NS.createStars = function (count) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [new THREE.Color(0xffffff), new THREE.Color(0xffd2b0), new THREE.Color(0xb4c8ff)];
    for (let i = 0; i < count; i++) {
      const radius = 30 + Math.random() * 70;
      const theta = Math.random() * TAU;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      const tint = palette[i % palette.length];
      const k = 0.4 + Math.random() * 0.6;
      colors[i * 3] = tint.r * k;
      colors[i * 3 + 1] = tint.g * k;
      colors[i * 3 + 2] = tint.b * k;
    }
    return points(positions, { size: 0.35, colors });
  };

  NS.createRing = function (inner, outer, count, color) {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = inner + Math.pow(Math.random(), 1.6) * (outer - inner);
      const a = Math.random() * TAU;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 0.06;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }
    return points(positions, { size: 0.05, color, opacity: 0.85 });
  };

  NS.createDotSphere = function (radius, count, color) {
    const positions = new Float32Array(count * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      positions[i * 3] = Math.cos(golden * i) * r * radius;
      positions[i * 3 + 1] = y * radius;
      positions[i * 3 + 2] = Math.sin(golden * i) * r * radius;
    }
    return points(positions, { size: 0.07, color, opacity: 0.9 });
  };

  /* ---------- glow: rim=false gives an outer halo, rim=true a thin bright limb ---------- */
  NS.createAtmosphere = function (radius, color, intensity, rim) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uIntensity: { value: intensity },
        uRim: { value: rim ? 1 : 0 }
      },
      vertexShader: [
        'varying vec3 vNormal;',
        'varying vec3 vView;',
        'void main() {',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  vNormal = normalize(normalMatrix * normal);',
        '  vView = normalize(-mv.xyz);',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor;',
        'uniform float uIntensity;',
        'uniform float uRim;',
        'varying vec3 vNormal;',
        'varying vec3 vView;',
        'void main() {',
        '  float facing = dot(vNormal, vView);',
        '  float halo = pow(clamp(-facing, 0.0, 1.0), 1.6);',
        '  float limb = pow(1.0 - clamp(facing, 0.0, 1.0), 3.0);',
        '  float glow = mix(halo, limb, uRim) * uIntensity;',
        '  gl_FragColor = vec4(uColor * glow, glow);',
        '}'
      ].join('\n'),
      side: rim ? THREE.FrontSide : THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), material);
  };

  /* ---------- glossy "gem" material; options override the defaults ---------- */
  NS.glossy = function (color, options) {
    const defaults = {
      color,
      metalness: 0.35,
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
      flatShading: true
    };
    return new THREE.MeshPhysicalMaterial(Object.assign({}, defaults, options || {}));
  };

  /* ---------- reflection environment rendered once from a tiny gradient scene ---------- */
  NS.buildEnvironment = function (renderer) {
    const envScene = new THREE.Scene();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'varying vec3 vP;',
          'void main() {',
          '  vec3 low = vec3(0.02, 0.02, 0.05);',
          '  vec3 mid = vec3(1.0, 0.42, 0.18);',
          '  vec3 top = vec3(0.10, 0.12, 0.24);',
          '  vec3 c = mix(low, mid, smoothstep(-0.6, 0.05, vP.y));',
          '  c = mix(c, top, smoothstep(0.05, 0.8, vP.y));',
          '  gl_FragColor = vec4(c, 1.0);',
          '}'
        ].join('\n')
      })
    );
    envScene.add(sky);
    [[0xffffff, 4, 5, 3, 4], [0x8fb4ff, -6, 1, -2, 3], [0xff7a3d, 2, -3, -6, 3]].forEach(([color, x, y, z, size]) => {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      panel.position.set(x, y, z);
      panel.lookAt(0, 0, 0);
      envScene.add(panel);
    });
    const pmrem = new THREE.PMREMGenerator(renderer);
    const texture = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    return texture;
  };

  /* ---------- NASA glTF models (needs http(s); file:// keeps the placeholder) ---------- */
  const DRACO_PATH = 'vendor/three/draco/';
  let gltfLoader = null;
  function getLoader() {
    if (gltfLoader || !THREE.GLTFLoader) return gltfLoader;
    gltfLoader = new THREE.GLTFLoader();
    if (THREE.DRACOLoader) {
      const draco = new THREE.DRACOLoader();
      draco.setDecoderPath(DRACO_PATH);
      gltfLoader.setDRACOLoader(draco);
    }
    return gltfLoader;
  }

  /**
   * Load a model and place it inside `host`, centred and scaled so its largest side is `size`.
   * The host's own material is hidden but still used as the grab/hit proxy.
   * @param {THREE.Mesh} host @param {string} url @param {number} size
   */
  NS.attachModel = function (host, url, size) {
    const loader = getLoader();
    if (!loader || location.protocol === 'file:') return;
    loader.load(url, (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const dims = box.getSize(new THREE.Vector3());
      const scale = size / Math.max(dims.x, dims.y, dims.z, 1e-6);
      const center = box.getCenter(new THREE.Vector3());
      model.scale.setScalar(scale);
      model.position.copy(center).multiplyScalar(-scale);
      const wrap = new THREE.Group();
      wrap.add(model);
      host.material.visible = false;
      host.add(wrap);
    }, undefined, (err) => {
      console.warn('Model failed, keeping placeholder:', url, err);
    });
  };
})();
