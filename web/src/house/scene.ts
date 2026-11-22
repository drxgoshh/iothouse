import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { HouseVisuals } from './visuals';

export type AnchorName = 'window' | 'roof' | 'door' | 'base';
export type ScreenPoint = { x: number; y: number; facing: boolean };
export type HouseScene = {
  update(v: HouseVisuals, warmth: number | null): void;
  project(name: AnchorName): ScreenPoint;
  onFrame(cb: () => void): void;
  dispose(): void;
};

// House proportions, read off the CAD render: long eave wall carries the door,
// the gable end carries the 8-pane window, roof overhangs on every side.
const L = 4.2; // along the ridge (x)
const W = 3.4; // gable width (z)
const H = 2.1; // wall height
const P = 1.25; // roof rise
const OVER = 0.45;
const THICK = 0.1;
const FIT_RADIUS = 4.1;
const RAIN_DROPS = 900;
const DUST_MOTES = 360;

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createHouseScene(canvas: HTMLCanvasElement): HouseScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x9b8d76, 0);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
  const target = new THREE.Vector3(0, 0.95, 0);

  // ---- lights
  scene.add(new THREE.HemisphereLight(0xdde6ea, 0x1b2224, 1.1));
  const key = new THREE.DirectionalLight(0xfff3e2, 2.6);
  key.position.set(-3.5, 7, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -6;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc2dd, 0.9);
  rim.position.set(5, 3, -6);
  scene.add(rim);

  // ---- materials
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f2ed, roughness: 0.88 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xe4e6e1, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.62, metalness: 0.05 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xb3bcbf, roughness: 0.18, emissive: new THREE.Color(0xaab4bb), emissiveIntensity: 0.28,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x232527, roughness: 0.5 });

  const house = new THREE.Group();
  scene.add(house);

  // ---- body: pentagon (gable) extruded along the ridge
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, 0);
  shape.lineTo(W / 2, 0);
  shape.lineTo(W / 2, H);
  shape.lineTo(0, H + P);
  shape.lineTo(-W / 2, H);
  shape.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false });
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.translate(L / 2, 0, 0);
  const body = new THREE.Mesh(bodyGeo, white);
  body.castShadow = true;
  body.receiveShadow = true;
  house.add(body);

  // ---- roof: two slabs with overhang, four screw holes on the front slope
  const half = W / 2;
  const slopeLen = Math.hypot(half, P);
  const downZ = half / slopeLen;
  const downY = -P / slopeLen;
  const upZ = P / slopeLen;
  const upY = half / slopeLen;
  const ridgeExt = 0.06;
  const alongSlope = slopeLen + OVER;
  const slabLen = alongSlope + ridgeExt;
  const mid = (alongSlope - ridgeExt) / 2;
  const slabGeo = new THREE.BoxGeometry(L + OVER * 2, THICK, slabLen);
  const slabs: THREE.Mesh[] = [];
  for (const sign of [1, -1] as const) {
    const slab = new THREE.Mesh(slabGeo, roofMat);
    slab.position.set(0, H + P + downY * mid + upY * (THICK / 2), sign * (downZ * mid + upZ * (THICK / 2)));
    slab.rotation.x = sign * Math.atan(P / half);
    slab.castShadow = true;
    slab.receiveShadow = true;
    house.add(slab);
    slabs.push(slab);
  }
  const front = slabs[0]!;
  const holeGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20);
  for (const sx of [-1, 1]) {
    for (const lz of [-slabLen / 2 + ridgeExt + 0.32, slabLen / 2 - 0.22]) {
      const hole = new THREE.Mesh(holeGeo, dark);
      hole.position.set(sx * (L / 2 + OVER - 0.24), THICK / 2 + 0.004, lz);
      front.add(hole);
    }
  }

  // ---- window: 8 panes (4 x 2) on the gable end facing -x
  const win = new THREE.Group();
  const fw = 1.6;
  const fh = 1.08;
  const ft = 0.07;
  const addBox = (g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  addBox(win, fw, ft, 0.06, 0, fh / 2 - ft / 2, 0.03, trim);
  addBox(win, fw, ft, 0.06, 0, -fh / 2 + ft / 2, 0.03, trim);
  addBox(win, ft, fh, 0.06, -fw / 2 + ft / 2, 0, 0.03, trim);
  addBox(win, ft, fh, 0.06, fw / 2 - ft / 2, 0, 0.03, trim);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(fw - ft * 2, fh - ft * 2), glassMat);
  glass.position.z = 0.012;
  win.add(glass);
  const innerW = fw - ft * 2;
  for (let i = 1; i < 4; i++) addBox(win, 0.035, fh - ft * 2, 0.05, -innerW / 2 + (innerW / 4) * i, 0, 0.03, trim);
  addBox(win, innerW, 0.045, 0.05, 0, 0, 0.03, trim);
  win.position.set(-L / 2 - 0.002, 1.12, 0);
  win.rotation.y = -Math.PI / 2;
  house.add(win);

  // ---- door: four raised panels, handle and a step, on the front wall (+z)
  const door = new THREE.Group();
  addBox(door, 0.98, 1.72, 0.04, 0, 0, 0.02, trim);
  addBox(door, 0.86, 1.6, 0.06, 0, 0, 0.045, white);
  for (const py of [0.44, -0.44]) {
    for (const px of [-0.2, 0.2]) {
      addBox(door, 0.3, 0.56, 0.03, px, py, 0.08, trim);
    }
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 14), dark);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0.36, -0.06, 0.1);
  door.add(handle);
  door.position.set(-L / 2 + 0.95, 0.86, W / 2);
  house.add(door);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.3), trim);
  step.position.set(-L / 2 + 0.95, 0.035, W / 2 + 0.15);
  step.castShadow = true;
  step.receiveShadow = true;
  house.add(step);

  // ---- base plate with feet
  const plate = new THREE.Mesh(new THREE.BoxGeometry(6, 0.14, 5.2), plateMat);
  plate.position.y = -0.07;
  plate.receiveShadow = true;
  plate.castShadow = true;
  house.add(plate);
  for (const fx of [-2.35, 2.35]) {
    for (const fz of [-2.05, 2.05]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.5), plateMat);
      foot.position.set(fx, -0.2, fz);
      house.add(foot);
    }
  }

  // ---- drafting ground: a thin plan ring with four ticks and a soft pool of light
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xe9ece7, transparent: true, opacity: 0.26, side: THREE.DoubleSide, fog: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.5, 4.52, 160), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.27;
  scene.add(ring);
  for (let i = 0; i < 4; i++) {
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.32), ringMat);
    tick.rotation.x = -Math.PI / 2;
    const a = (i * Math.PI) / 2;
    tick.rotation.z = a;
    tick.position.set(Math.sin(a) * 4.5, -0.27, Math.cos(a) * 4.5);
    scene.add(tick);
  }
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = poolCanvas.height = 256;
  const pctx = poolCanvas.getContext('2d')!;
  const grad = pctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(233,236,231,0.16)');
  grad.addColorStop(1, 'rgba(233,236,231,0)');
  pctx.fillStyle = grad;
  pctx.fillRect(0, 0, 256, 256);
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 11),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(poolCanvas), transparent: true, depthWrite: false, fog: false }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = -0.29;
  scene.add(pool);

  // ---- rain
  const rainPos = new Float32Array(RAIN_DROPS * 6);
  const dropX = new Float32Array(RAIN_DROPS);
  const dropY = new Float32Array(RAIN_DROPS);
  const dropZ = new Float32Array(RAIN_DROPS);
  const dropV = new Float32Array(RAIN_DROPS);
  for (let i = 0; i < RAIN_DROPS; i++) {
    dropX[i] = (Math.random() - 0.5) * 8.4;
    dropZ[i] = (Math.random() - 0.5) * 7.2;
    dropY[i] = Math.random() * 7;
    dropV[i] = 7 + Math.random() * 4;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0x9cc6e4, transparent: true, opacity: 0, fog: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  // ---- smoke / dust
  const dustBase = new Float32Array(DUST_MOTES * 3);
  const dustPos = new Float32Array(DUST_MOTES * 3);
  for (let i = 0; i < DUST_MOTES; i++) {
    const r = 3 + Math.random() * 3.5;
    const a = Math.random() * Math.PI * 2;
    dustBase[i * 3] = Math.cos(a) * r;
    dustBase[i * 3 + 1] = Math.random() * 4.2;
    dustBase[i * 3 + 2] = Math.sin(a) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0xcdb08a, size: 0.07, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  // ---- annotation anchors (world position + outward normal)
  const roofT = slopeLen * 0.55;
  const anchors: Record<AnchorName, { p: THREE.Vector3; n: THREE.Vector3 }> = {
    window: { p: new THREE.Vector3(-L / 2, 1.12, 0), n: new THREE.Vector3(-1, 0, 0) },
    roof: {
      p: new THREE.Vector3(1.1, H + P + downY * roofT + upY * THICK, downZ * roofT + upZ * THICK),
      n: new THREE.Vector3(0, upY, upZ),
    },
    door: { p: new THREE.Vector3(-L / 2 + 0.95, 0.86, W / 2 + 0.1), n: new THREE.Vector3(0, 0, 1) },
    base: { p: new THREE.Vector3(1.4, 0, 2.6), n: new THREE.Vector3(0, 1, 0) },
  };

  // ---- controls: horizontal drag orbits, vertical swipe still scrolls the page
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.75;
  controls.maxPolarAngle = 1.5;
  controls.minAzimuthAngle = -2.4;
  controls.maxAzimuthAngle = 0.9;
  canvas.style.touchAction = 'pan-y';

  const restDir = new THREE.Vector3(-0.72, 0.46, 0.9).normalize();
  let restDist = 20;
  const placeCamera = (flight: number) => {
    const spin = (1 - flight) * -0.55;
    const d = restDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spin);
    d.y += (1 - flight) * 0.25;
    camera.position.copy(target).addScaledVector(d.normalize(), restDist * (1 + (1 - flight) * 0.22));
  };
  const fit = () => {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const vf = (camera.fov * Math.PI) / 180;
    const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    restDist = FIT_RADIUS / Math.sin(Math.min(vf, hf) / 2);
    controls.minDistance = controls.maxDistance = restDist;
    camera.updateProjectionMatrix();
  };
  fit();
  const flightMs = reducedMotion() ? 0 : 1600;
  let flightStart = performance.now();
  placeCamera(flightMs ? 0 : 1);

  // ---- state eased toward targets
  let rainTarget = 0;
  let hazeTarget = 0;
  let rainNow = 0;
  let hazeNow = 0;
  const warm = new THREE.Color();
  const cold = new THREE.Color(0x7fa6cf);
  const hot = new THREE.Color(0xffb866);
  const neutral = new THREE.Color(0xaab4bb);
  let glassTarget = neutral.clone();

  const frameCbs: Array<() => void> = [];
  let visible = true;
  let raf = 0;
  let last = performance.now();
  const calm = reducedMotion();

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (!visible || document.hidden) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (flightMs && now - flightStart < flightMs) {
      const t = (now - flightStart) / flightMs;
      placeCamera(1 - Math.pow(1 - t, 4));
    } else if (flightMs && flightStart) {
      placeCamera(1);
      flightStart = 0;
    }

    const k = 1 - Math.exp(-dt * 2.2);
    rainNow += (rainTarget - rainNow) * k;
    hazeNow += (hazeTarget - hazeNow) * k;

    // rain
    const drops = Math.floor(RAIN_DROPS * rainNow);
    rainGeo.setDrawRange(0, drops * 2);
    rainMat.opacity = rainNow > 0.01 ? 0.12 + 0.3 * rainNow : 0;
    for (let i = 0; i < drops; i++) {
      if (!calm) {
        dropY[i] = dropY[i]! - dropV[i]! * dt;
        if (dropY[i]! < -0.2) dropY[i] = dropY[i]! + 7.2;
      }
      const o = i * 6;
      rainPos[o] = dropX[i]!;
      rainPos[o + 1] = dropY[i]!;
      rainPos[o + 2] = dropZ[i]!;
      rainPos[o + 3] = dropX[i]! - 0.05;
      rainPos[o + 4] = dropY[i]! - 0.36;
      rainPos[o + 5] = dropZ[i]!;
    }
    rainGeo.attributes.position!.needsUpdate = true;
    roofMat.roughness = 0.62 - 0.38 * rainNow;

    // smoke
    fog.density = 0.055 * hazeNow;
    dustMat.opacity = 0.75 * hazeNow;
    const t = now / 1000;
    for (let i = 0; i < DUST_MOTES; i++) {
      const o = i * 3;
      const sway = calm ? 0 : 1;
      dustPos[o] = dustBase[o]! + Math.sin(t * 0.25 + i) * 0.25 * sway;
      dustPos[o + 1] = dustBase[o + 1]! + Math.sin(t * 0.18 + i * 1.7) * 0.2 * sway;
      dustPos[o + 2] = dustBase[o + 2]! + Math.cos(t * 0.22 + i * 0.6) * 0.25 * sway;
    }
    dustGeo.attributes.position!.needsUpdate = true;

    // window glow follows temperature
    warm.copy(glassMat.emissive).lerp(glassTarget, k);
    glassMat.emissive.copy(warm);

    controls.update();
    renderer.render(scene, camera);
    for (const cb of frameCbs) cb();
  };
  raf = requestAnimationFrame(tick);

  const resizeObserver = new ResizeObserver(() => {
    fit();
    if (!flightStart) placeCamera(1);
  });
  resizeObserver.observe(canvas);
  const intersection = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
  });
  intersection.observe(canvas);

  return {
    update(v, warmth) {
      rainTarget = v.rain;
      hazeTarget = v.haze;
      if (warmth === null) glassTarget = neutral.clone();
      else glassTarget = cold.clone().lerp(hot, Math.min(1, Math.max(0, warmth)));
      glassMat.emissiveIntensity = warmth === null ? 0.28 : 0.55;
    },
    project(name) {
      const a = anchors[name];
      const v = a.p.clone().project(camera);
      const toCam = camera.position.clone().sub(a.p);
      return {
        x: (v.x * 0.5 + 0.5) * canvas.clientWidth,
        y: (-v.y * 0.5 + 0.5) * canvas.clientHeight,
        facing: toCam.dot(a.n) > 0.2,
      };
    },
    onFrame(cb) {
      frameCbs.push(cb);
    },
    dispose() {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersection.disconnect();
      controls.dispose();
      renderer.dispose();
    },
  };
}
