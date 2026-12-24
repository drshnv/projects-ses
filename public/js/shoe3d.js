import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * STRIDE Precision 3D Sneaker Engine (v2 — Anatomical Lofted Last + Procedural PBR Maps)
 * Built 100% locally with Three.js + RoomEnvironment studio reflections.
 */

function makeProceduralTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');

  if (kind === 'mesh') {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      for (let x = 0; x < 256; x += 8) {
        const off = (Math.floor(y / 8) % 2) * 4;
        ctx.fillStyle = '#383838';
        ctx.beginPath();
        ctx.arc((x + off) % 256, y + 3, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c8c8c8';
        ctx.fillRect(x, y, 8, 1);
      }
    }
  } else if (kind === 'leather') {
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * 256, y = Math.random() * 256;
      const v = 110 + Math.floor(Math.random() * 48);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
  } else if (kind === 'suede') {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * 256, y = Math.random() * 256;
      const v = 70 + Math.floor(Math.random() * 110);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  } else if (kind === 'knit') {
    ctx.fillStyle = '#787878';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 6) {
      ctx.strokeStyle = y % 12 === 0 ? '#b8b8b8' : '#4a4a4a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 8) {
        const dy = (x % 16 === 0) ? 2 : -2;
        if (x === 0) ctx.moveTo(x, y + dy);
        else ctx.lineTo(x, y + dy);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.needsUpdate = true;
  return tex;
}

function makeContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 64, 12, 128, 64, 118);
  g.addColorStop(0, 'rgba(0,0,0,0.58)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

/**
 * Smooth lofted anatomical sneaker geometry builder.
 * Generates organic cross-sections along length t ∈ [0 (heel) .. 1 (toe)].
 */
function buildLoftedMesh(slicesFn, segU = 40, segV = 28) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const pts = slicesFn(u, segV);
    for (let j = 0; j <= segV; j++) {
      const p = pts[j];
      positions.push(p[0], p[1], p[2]);
      uvs.push(u * 1.4, j / segV);
    }
  }

  const stride = segV + 1;
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Foot width profile (narrow heel -> pinched arch -> wide ball -> rounded toe tip)
function footHalfWidth(u, scale = 1) {
  const tip = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), 0.42);
  const heel = Math.exp(-Math.pow((u - 0.14) / 0.18, 2)) * 0.11;
  const arch = -Math.exp(-Math.pow((u - 0.44) / 0.12, 2)) * 0.065;
  const ball = Math.exp(-Math.pow((u - 0.72) / 0.18, 2)) * 0.15;
  return Math.max(0.02, (0.31 * tip + heel + arch + ball) * scale);
}

// Slight anatomical curve in Z (left/right shoe contour)
function footCenterZ(u) {
  return Math.sin(u * Math.PI) * 0.04 - Math.pow(u, 2.2) * 0.05;
}

// Rocker bottom height (slight toe spring + subtle heel bevel)
function soleBottomY(u, style) {
  const toeSpring = u > 0.7 ? Math.pow((u - 0.7) / 0.3, 2) * (style === 'runner' || style === 'trail' ? 0.17 : 0.08) : 0;
  const heelBevel = u < 0.12 ? Math.pow((0.12 - u) / 0.12, 2) * 0.055 : 0;
  return toeSpring + heelBevel;
}

function midsoleTopY(u, style) {
  const drop = style === 'low' ? 0.08 : style === 'boot' ? 0.14 : 0.22;
  const baseH = style === 'low' ? 0.22 : style === 'high' ? 0.23 : style === 'boot' ? 0.28 : 0.34;
  return soleBottomY(u, style) + baseH + (1 - u) * drop;
}

function upperTopY(u, style) {
  const base = midsoleTopY(u, style);
  const collarH = style === 'boot' ? 1.48 : style === 'high' ? 1.18 : style === 'trail' ? 0.68 : style === 'runner' ? 0.62 : 0.52;
  if (u < 0.06) return base + collarH * (0.45 + 0.55 * (u / 0.06));
  if (u < 0.24) return base + collarH * (0.98 - (u - 0.06) * 0.15);
  if (u < 0.38) {
    // Smooth ankle scoop dip
    const t = (u - 0.24) / 0.14;
    return base + collarH * (0.95 - t * 0.26);
  }
  if (u < 0.72) {
    // Instep / eyestay graceful slope down to forefoot
    const t = (u - 0.38) / 0.34;
    const hStart = collarH * 0.69;
    const hEnd = style === 'boot' ? 0.42 : 0.32;
    return base + hStart * (1 - t) + hEnd * t + Math.sin(t * Math.PI) * 0.04;
  }
  // Smooth rounded toe box drop
  const t = (u - 0.72) / 0.28;
  const hStart = style === 'boot' ? 0.42 : 0.32;
  return base + hStart * Math.pow(Math.max(0, 1 - Math.pow(t, 1.9)), 0.75);
}

const LENGTH = 3.25;
function uToX(u) { return -LENGTH / 2 + u * LENGTH; }

function createUpperGeometry(style) {
  return buildLoftedMesh((u, segV) => {
    const x = uToX(u);
    const cz = footCenterZ(u);
    const hw = footHalfWidth(u, style === 'boot' ? 1.04 : 0.96);
    const yBot = midsoleTopY(u, style) - 0.035;
    const yTop = upperTopY(u, style);
    const h = Math.max(0.03, yTop - yBot);

    const ring = [];
    for (let j = 0; j <= segV; j++) {
      const a = (j / segV) * Math.PI * 2;
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      // Flat bottom tucked into midsole, plump sculpted upper sides, narrower rounded crest
      let yNorm = (1 - cosA) * 0.5; // 0 bottom -> 1 top
      if (yNorm < 0.12) yNorm *= 0.35;
      const sidePinch = 1 - Math.pow(yNorm, 2.2) * (u > 0.4 ? 0.28 : 0.14);
      const z = cz + sinA * hw * sidePinch;
      const y = yBot + Math.pow(yNorm, 0.88) * h;
      ring.push([x, y, z]);
    }
    return ring;
  }, 44, 30);
}

function createMidsoleGeometry(style) {
  return buildLoftedMesh((u, segV) => {
    const flare = (style === 'runner' || style === 'trail') ? 1.13 + (1 - u) * 0.09 : 1.04;
    const x = uToX(u) - (u < 0.18 && (style === 'runner' || style === 'trail') ? (0.18 - u) * 0.55 : 0);
    const cz = footCenterZ(u);
    const hw = footHalfWidth(u, flare);
    const yBot = soleBottomY(u, style) + 0.035;
    const yTop = midsoleTopY(u, style) + 0.015;
    const h = Math.max(0.05, yTop - yBot);

    const ring = [];
    for (let j = 0; j <= segV; j++) {
      const a = (j / segV) * Math.PI * 2;
      const s = Math.sin(a);
      const c = Math.cos(a);
      // Crisp sculpted boxy-yet-rounded foam sidewall
      const sqS = Math.sign(s) * Math.pow(Math.abs(s), 0.72);
      const sqC = Math.sign(c) * Math.pow(Math.abs(c), 0.6);
      const sideTaper = sqC < 0 ? 0.94 : 1.02;
      const y = yBot + (1 - sqC) * 0.5 * h;
      const z = cz + sqS * hw * sideTaper;
      ring.push([x, y, z]);
    }
    return ring;
  }, 44, 24);
}

function createOutsoleGeometry(style) {
  return buildLoftedMesh((u, segV) => {
    const flare = (style === 'runner' || style === 'trail') ? 1.14 + (1 - u) * 0.09 : 1.05;
    const x = uToX(u) - (u < 0.18 && (style === 'runner' || style === 'trail') ? (0.18 - u) * 0.52 : 0);
    const cz = footCenterZ(u);
    const hw = footHalfWidth(u, flare);
    const yBot = soleBottomY(u, style) - 0.015;
    const yTop = yBot + (style === 'boot' ? 0.11 : 0.085);
    const h = yTop - yBot;

    const ring = [];
    for (let j = 0; j <= segV; j++) {
      const a = (j / segV) * Math.PI * 2;
      const sqS = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.65);
      const sqC = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.55);
      ring.push([x, yBot + (1 - sqC) * 0.5 * h, cz + sqS * hw]);
    }
    return ring;
  }, 40, 20);
}

function createSideSwooshShape(style) {
  const s = new THREE.Shape();
  if (style === 'low') {
    // Classic triple-inspired bold angled terrace slash
    s.moveTo(-0.55, 0.0);
    s.lineTo(0.45, 0.24);
    s.lineTo(0.48, 0.12);
    s.lineTo(-0.52, -0.10);
  } else {
    // Sleek sculpted aerodynamic swoosh / vector wave
    s.moveTo(-0.62, 0.22);
    s.quadraticCurveTo(-0.18, -0.06, 0.68, 0.14);
    s.quadraticCurveTo(-0.08, 0.08, -0.52, 0.30);
    s.quadraticCurveTo(-0.68, 0.38, -0.62, 0.22);
  }
  s.closePath();
  return s;
}

const MATERIAL_SPECS = {
  mesh:    { roughness: 0.72, metalness: 0.08, bumpScale: 0.018 },
  leather: { roughness: 0.30, metalness: 0.06, bumpScale: 0.008 },
  suede:   { roughness: 0.92, metalness: 0.00, bumpScale: 0.026 },
  knit:    { roughness: 0.86, metalness: 0.02, bumpScale: 0.022 }
};

export class Sneaker3DViewer {
  constructor(container, options = {}) {
    this.container = container;
    this.opts = {
      silhouette: options.silhouette || 'high',
      upper: options.upper || '#F4F3EF',
      midsole: options.midsole || '#FFFFFF',
      accent: options.accent || '#D8FF2A',
      outsole: options.outsole || '#141416',
      laces: options.laces || '#141416',
      material: options.material || 'suede',
      finish: options.finish || 'metallic',
      lighting: 'blueprint',
      autoRotate: options.autoRotate !== false,
      explode: options.explode || 0
    };
    this.destroyed = false;
    this.clock = new THREE.Clock();
    this.parts = {};
    this.targetExplode = this.opts.explode;
    this.currentExplode = 0;

    this.textures = {
      mesh: makeProceduralTexture('mesh'),
      leather: makeProceduralTexture('leather'),
      suede: makeProceduralTexture('suede'),
      knit: makeProceduralTexture('knit')
    };

    this.init();
    this.buildShoe(this.opts.silhouette);
    this.applyColorsAndMaterial();
    this.applyLighting(this.opts.lighting);
    this.animate();
  }

  init() {
    const w = this.container.clientWidth || 520;
    const h = this.container.clientHeight || 440;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(31, w / h, 0.1, 100);
    this.camera.position.set(2.9, 1.35, 3.85);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Real softbox studio reflections via RoomEnvironment!
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 7.4;
    this.controls.target.set(0, 0.56, 0);
    this.controls.autoRotate = this.opts.autoRotate;
    this.controls.autoRotateSpeed = 1.25;

    // Soft studio contact shadow underneath shoe
    const shadowGeo = new THREE.PlaneGeometry(4.4, 2.1);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: makeContactShadowTexture(), transparent: true, opacity: 0.72, depthWrite: false });
    const shadow = new THREE.Mesh(shadowGeo, this.shadowMat);
    shadow.position.y = -0.09;
    this.scene.add(shadow);

    // Sleek minimal studio turntable ring
    const pedGeo = new THREE.CylinderGeometry(2.15, 2.22, 0.045, 72);
    this.pedestalMat = new THREE.MeshStandardMaterial({ color: 0x18181c, roughness: 0.45, metalness: 0.25 });
    this.pedestal = new THREE.Mesh(pedGeo, this.pedestalMat);
    this.pedestal.position.y = -0.135;
    this.scene.add(this.pedestal);

    const ringGeo = new THREE.TorusGeometry(2.16, 0.014, 12, 96);
    ringGeo.rotateX(Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: this.opts.accent, transparent: true, opacity: 0.65 });
    const ring = new THREE.Mesh(ringGeo, this.ringMat);
    ring.position.y = -0.11;
    this.scene.add(ring);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // Crisp balanced lighting (neutral white key + subtle fills — NO muddy blue/green wash!)
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x3a3a40, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
    this.keyLight.position.set(4.5, 6.5, 5.2);
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xf1f5f9, 0.85);
    this.fillLight.position.set(-4.5, 3.0, 2.8);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xffffff, 1.15);
    this.rimLight.position.set(-2.5, 3.5, -5.0);
    this.scene.add(this.rimLight);

    this.resizeObs = new ResizeObserver(() => this.onResize());
    this.resizeObs.observe(this.container);
  }

  onResize() {
    if (this.destroyed) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  disposeGroup(g) {
    g.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    });
  }

  buildShoe(style) {
    this.opts.silhouette = style;
    while (this.rootGroup.children.length) {
      const c = this.rootGroup.children[0];
      this.rootGroup.remove(c);
      this.disposeGroup(c);
    }

    this.mats = {
      upper: new THREE.MeshStandardMaterial({ color: this.opts.upper }),
      midsole: new THREE.MeshStandardMaterial({ color: this.opts.midsole, roughness: 0.62, metalness: 0.02 }),
      accent: new THREE.MeshStandardMaterial({ color: this.opts.accent, roughness: 0.28, metalness: 0.35 }),
      outsole: new THREE.MeshStandardMaterial({ color: this.opts.outsole, roughness: 0.88, metalness: 0.04 }),
      laces: new THREE.MeshStandardMaterial({ color: this.opts.laces, roughness: 0.85, metalness: 0.02 }),
      lining: new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.94 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.22, metalness: 0.88 }),
      airWindow: new THREE.MeshPhysicalMaterial({ color: this.opts.accent, roughness: 0.12, metalness: 0.05, transmission: 0.55, thickness: 0.2, ior: 1.45 })
    };

    const gOutsole = new THREE.Group();
    const gMidsole = new THREE.Group();
    const gUpper = new THREE.Group();
    const gAccent = new THREE.Group();
    const gLaces = new THREE.Group();

    // 1. OUTSOLE + real tread bars
    gOutsole.add(new THREE.Mesh(createOutsoleGeometry(style), this.mats.outsole));
    const lugCount = style === 'trail' || style === 'boot' ? 12 : 8;
    for (let i = 0; i < lugCount; i++) {
      const u = 0.08 + (i / (lugCount - 1)) * 0.84;
      const hw = footHalfWidth(u, 0.96);
      const lug = new THREE.Mesh(
        new THREE.BoxGeometry(style === 'trail' || style === 'boot' ? 0.13 : 0.17, style === 'trail' || style === 'boot' ? 0.07 : 0.032, hw * 1.72),
        this.mats.outsole
      );
      lug.position.set(uToX(u), soleBottomY(u, style) - (style === 'trail' || style === 'boot' ? 0.03 : 0.015), footCenterZ(u));
      gOutsole.add(lug);
    }

    // 2. MIDSOLE + sculpted sidewall detail + Air pod window
    gMidsole.add(new THREE.Mesh(createMidsoleGeometry(style), this.mats.midsole));

    if (style === 'runner' || style === 'trail') {
      // Sculpted lateral stabilizer pods + heel visible Air window
      [1, -1].forEach(side => {
        const heelPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.42, 8, 16), this.mats.airWindow);
        heelPod.rotation.z = Math.PI / 2;
        heelPod.scale.set(1, 0.82, 0.55);
        heelPod.position.set(uToX(0.22), soleBottomY(0.22, style) + 0.24, footCenterZ(0.22) + side * footHalfWidth(0.22, 1.18));
        gMidsole.add(heelPod);

        const foreWave = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.54, 6, 12), this.mats.accent);
        foreWave.rotation.z = Math.PI / 2 + 0.12;
        foreWave.scale.set(1, 0.72, 0.4);
        foreWave.position.set(uToX(0.62), soleBottomY(0.62, style) + 0.21, footCenterZ(0.62) + side * footHalfWidth(0.62, 1.14));
        gMidsole.add(foreWave);
      });
    } else if (style === 'high' || style === 'low') {
      // Classic stitched sidewall groove accent line
      const grooveCurve = new THREE.CatmullRomCurve3(
        Array.from({ length: 12 }, (_, i) => {
          const u = 0.08 + (i / 11) * 0.84;
          return new THREE.Vector3(uToX(u), midsoleTopY(u, style) - 0.075, footCenterZ(u) + footHalfWidth(u, 1.045));
        })
      );
      gMidsole.add(new THREE.Mesh(new THREE.TubeGeometry(grooveCurve, 32, 0.011, 8, false), this.mats.accent));
      const grooveR = grooveCurve.clone();
      grooveR.points.forEach(pt => { pt.z = footCenterZ((pt.x + LENGTH / 2) / LENGTH) - Math.abs(pt.z - footCenterZ((pt.x + LENGTH / 2) / LENGTH)); });
      gMidsole.add(new THREE.Mesh(new THREE.TubeGeometry(grooveR, 32, 0.011, 8, false), this.mats.accent));
    }

    // 3. UPPER (anatomical loft)
    gUpper.add(new THREE.Mesh(createUpperGeometry(style), this.mats.upper));

    // Recessed dark ankle collar opening + plush collar lip
    const cY = upperTopY(0.20, style);
    const cX = uToX(0.21);
    const cZ = footCenterZ(0.21);
    const openingGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.14, 28);
    const opening = new THREE.Mesh(openingGeo, this.mats.lining);
    opening.position.set(cX, cY - 0.03, cZ);
    opening.scale.set(1.38, 1, 0.92);
    opening.rotation.z = -0.18;
    gUpper.add(opening);

    const lipGeo = new THREE.TorusGeometry(0.27, 0.068, 14, 32);
    lipGeo.rotateX(Math.PI / 2);
    const lip = new THREE.Mesh(lipGeo, style === 'boot' ? this.mats.accent : this.mats.upper);
    lip.position.set(cX, cY + 0.01, cZ);
    lip.scale.set(1.38, 1, 0.94);
    lip.rotation.z = -0.14;
    gUpper.add(lip);

    // Sculpted rounded tongue nestled inside collar
    const tongueGeo = new THREE.CapsuleGeometry(0.18, style === 'high' || style === 'boot' ? 0.52 : 0.28, 10, 18);
    tongueGeo.scale(0.32, 1, 1.05);
    const tongue = new THREE.Mesh(tongueGeo, this.mats.upper);
    tongue.position.set(uToX(0.36), upperTopY(0.36, style) + 0.02, footCenterZ(0.36));
    tongue.rotation.z = 0.58;
    gUpper.add(tongue);

    // Branded tongue label patch
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.20), this.mats.accent);
    patch.position.set(uToX(0.39), upperTopY(0.36, style) + 0.17, footCenterZ(0.36));
    patch.rotation.z = 0.58;
    gAccent.add(patch);

    // 4. ACCENT PANELS: Sculpted side logos + heel counter + toe mudguard cap
    const swooshShape = createSideSwooshShape(style);
    const swooshGeo = new THREE.ExtrudeGeometry(swooshShape, {
      depth: 0.036, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3
    });
    swooshGeo.center();
    [1, -1].forEach(side => {
      const sw = new THREE.Mesh(swooshGeo, this.mats.accent);
      const uMid = 0.48;
      sw.position.set(uToX(uMid), midsoleTopY(uMid, style) + 0.24, footCenterZ(uMid) + side * (footHalfWidth(uMid, 0.95) - 0.01));
      sw.rotation.y = side > 0 ? 0.06 : Math.PI - 0.06;
      sw.rotation.z = -0.04;
      sw.scale.set(style === 'low' ? 0.95 : 1.08, 0.92, 1);
      gAccent.add(sw);
    });

    // Sleek wrapped heel counter clip
    const heelClipGeo = new THREE.SphereGeometry(0.35, 24, 16, Math.PI * 0.55, Math.PI * 0.9, Math.PI * 0.18, Math.PI * 0.48);
    const heelClip = new THREE.Mesh(heelClipGeo, this.mats.accent);
    heelClip.position.set(uToX(0.11), midsoleTopY(0.10, style) + 0.12, footCenterZ(0.10));
    heelClip.scale.set(1.06, style === 'high' || style === 'boot' ? 1.5 : 0.95, 1.06);
    gAccent.add(heelClip);

    // Heel pull tab loop
    const tab = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 8, 18, Math.PI), this.mats.accent);
    tab.position.set(uToX(0.05), upperTopY(0.07, style) + 0.02, footCenterZ(0.07));
    tab.rotation.z = Math.PI * 0.35;
    gAccent.add(tab);

    // Subtle contoured toe bumper wrap
    const toeArc = new THREE.CatmullRomCurve3(
      Array.from({ length: 14 }, (_, i) => {
        const zAng = -Math.PI * 0.48 + (i / 13) * Math.PI * 0.96;
        const u = 0.80 + Math.cos(zAng) * 0.18;
        return new THREE.Vector3(uToX(u), midsoleTopY(u, style) + 0.06, footCenterZ(u) + Math.sin(zAng) * footHalfWidth(0.76, 0.96));
      })
    );
    gAccent.add(new THREE.Mesh(new THREE.TubeGeometry(toeArc, 28, 0.032, 10, false), this.mats.accent));

    // 5. METALLIC EYELETS + CRISS-CROSS FLAT LACES
    const laceCount = style === 'boot' || style === 'high' ? 7 : 6;
    for (let i = 0; i < laceCount; i++) {
      const t = i / (laceCount - 1);
      const u = 0.36 + t * 0.31;
      const ly = upperTopY(u, style) + 0.01;
      const lx = uToX(u);
      const cz = footCenterZ(u);
      const span = footHalfWidth(u, 0.56);

      // Eyelets
      [1, -1].forEach(side => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.009, 8, 16), this.mats.metal);
        ring.position.set(lx, ly, cz + side * span);
        ring.rotation.x = Math.PI / 2;
        ring.rotation.y = 0.32;
        gLaces.add(ring);
      });

      // Flat wide woven lace ribbon
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.018, span * 2.04), this.mats.laces);
      lace.position.set(lx, ly + 0.012, cz);
      lace.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.18;
      gLaces.add(lace);
    }

    if (style === 'trail') {
      const toggle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.08, 14), this.mats.accent);
      toggle.position.set(uToX(0.35), upperTopY(0.35, style) + 0.12, footCenterZ(0.35));
      gLaces.add(toggle);
    }

    this.parts = { outsole: gOutsole, midsole: gMidsole, upper: gUpper, accent: gAccent, laces: gLaces };
    Object.values(this.parts).forEach(g => this.rootGroup.add(g));
    this.applyColorsAndMaterial();
  }

  applyColorsAndMaterial() {
    if (!this.mats) return;
    const spec = MATERIAL_SPECS[this.opts.material] || MATERIAL_SPECS.mesh;
    const tex = this.textures[this.opts.material] || this.textures.mesh;
    const isGloss = this.opts.finish === 'gloss';
    const isMetallic = this.opts.finish === 'metallic';
    const wire = true;

    this.mats.upper.color.set(this.opts.upper);
    this.mats.upper.bumpMap = tex;
    this.mats.upper.bumpScale = isGloss ? spec.bumpScale * 0.35 : spec.bumpScale;
    this.mats.upper.roughness = isGloss ? 0.16 : isMetallic ? 0.34 : spec.roughness;
    this.mats.upper.metalness = isMetallic ? 0.48 : isGloss ? 0.12 : spec.metalness;
    this.mats.upper.wireframe = wire;
    this.mats.upper.needsUpdate = true;

    this.mats.midsole.color.set(this.opts.midsole);
    this.mats.midsole.wireframe = wire;
    this.mats.accent.color.set(this.opts.accent);
    this.mats.accent.roughness = isGloss ? 0.14 : 0.30;
    this.mats.accent.metalness = isMetallic ? 0.55 : 0.18;
    this.mats.accent.wireframe = wire;
    this.mats.airWindow.color.set(this.opts.accent);
    this.mats.airWindow.wireframe = wire;
    this.mats.outsole.color.set(this.opts.outsole);
    this.mats.outsole.wireframe = wire;
    this.mats.laces.color.set(this.opts.laces);
    this.mats.laces.wireframe = wire;
    if (this.mats.lining) this.mats.lining.wireframe = wire;
    if (this.ringMat) this.ringMat.color.set(this.opts.accent);
  }

  update(patch = {}) {
    const needRebuild = patch.silhouette && patch.silhouette !== this.opts.silhouette;
    Object.assign(this.opts, patch);
    if (needRebuild) this.buildShoe(this.opts.silhouette);
    else this.applyColorsAndMaterial();
    if (patch.lighting) this.applyLighting(patch.lighting);
    if (typeof patch.explode === 'number') this.targetExplode = patch.explode;
    if (typeof patch.autoRotate === 'boolean') this.controls.autoRotate = patch.autoRotate;
  }

  applyLighting() {
    this.opts.lighting = 'blueprint';
    this.keyLight.color.set(0x93c5fd); this.keyLight.intensity = 1.85;
    this.fillLight.color.set(0xd8ff2a); this.fillLight.intensity = 0.85;
    this.rimLight.color.set(0x60a5fa); this.rimLight.intensity = 1.35;
    this.hemiLight.intensity = 0.95;
    this.pedestalMat.color.set(0x0c172a);
    this.applyColorsAndMaterial();
  }

  setCameraPreset(name) {
    const map = {
      hero: [2.9, 1.35, 3.85],
      side: [0.0, 0.72, 4.75],
      top:  [0.1, 4.75, 0.9],
      heel: [-4.1, 1.25, 1.75],
      toe:  [4.1, 1.05, 1.75]
    };
    const pos = map[name] || map.hero;
    this.camera.position.set(...pos);
    this.controls.target.set(0, 0.56, 0);
    this.controls.update();
  }

  animate() {
    if (this.destroyed) return;
    requestAnimationFrame(() => this.animate());
    const t = this.clock.getElapsedTime();
    this.currentExplode += (this.targetExplode - this.currentExplode) * 0.08;

    this.rootGroup.position.y = 0.04 + Math.sin(t * 1.4) * 0.032;
    if (this.parts.outsole) this.parts.outsole.position.y = -this.currentExplode * 0.52;
    if (this.parts.midsole) this.parts.midsole.position.y = -this.currentExplode * 0.14;
    if (this.parts.upper) this.parts.upper.position.y = this.currentExplode * 0.34;
    if (this.parts.accent) {
      this.parts.accent.position.y = this.currentExplode * 0.62;
      this.parts.accent.position.z = this.currentExplode * 0.12;
    }
    if (this.parts.laces) this.parts.laces.position.y = this.currentExplode * 1.02;

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    this.destroyed = true;
    this.resizeObs?.disconnect();
    this.controls?.dispose();
    this.envTex?.dispose();
    this.pmrem?.dispose();
    Object.values(this.textures).forEach(t => t.dispose());
    this.renderer?.dispose();
  }
}
