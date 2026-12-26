import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SIZE, footprint, type Loose } from '../core/grid';
import { PART } from '../core/parts';
import type { ThemeId, WeatherId } from '../core/store';
import { looseMeshes } from './bricks';
import { softBox, stud } from './geometry';
import { Weather } from './weather';

interface Theme {
  name: string;
  ground: string;
  edge: string;
  sea: string;
  sea2: string;
  skyTop: string;
  skyLow: string;
  gravity: number;
  hills: string[];
}
export const THEMES: Record<ThemeId, Theme> = {
  meadow: { name: 'Meadow', ground: '#7fce52', edge: '#b9824f', sea: '#2f9fe0', sea2: '#5cc0f2', skyTop: '#3f9df0', skyLow: '#d3f0ff', gravity: 24, hills: ['#6fbf5a', '#8ed068', '#5aad62'] },
  beach: { name: 'Beach', ground: '#ffdc8f', edge: '#e2ab62', sea: '#13b0b8', sea2: '#4fd6d2', skyTop: '#28a4e8', skyLow: '#fff0d0', gravity: 24, hills: ['#ffcf7a', '#f2b56a', '#5fbf80'] },
  snow: { name: 'Snow', ground: '#f3f7ff', edge: '#9fb6d8', sea: '#6fa7dc', sea2: '#a4cdf0', skyTop: '#7db4ec', skyLow: '#f6f2ff', gravity: 24, hills: ['#ffffff', '#dfeafb', '#c3d6f0'] },
  moon: { name: 'Moon', ground: '#c9c4d8', edge: '#8b84a6', sea: '#2b2350', sea2: '#3b3070', skyTop: '#120c2e', skyLow: '#5a4596', gravity: 9, hills: ['#a59fc0', '#8d86ad', '#bdb7d2'] },
};

const MID = SIZE / 2;

/** Everything around the bricks: renderer, light, sky, sea and island. */
export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.3, 900);
  theme: ThemeId = 'meadow';
  night = false;
  weather = new Weather();
  private sun = new THREE.DirectionalLight('#fff4dc', 2.5);
  private sky: THREE.ShaderMaterial;
  private sea: THREE.ShaderMaterial;
  private hemi = new THREE.HemisphereLight('#dff1ff', '#9fae7a', 1.0);
  private ground: THREE.MeshStandardMaterial;
  private dots = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  private edge: THREE.MeshStandardMaterial;
  private hills = new THREE.Group();
  private clouds = new THREE.Group();
  private stars: THREE.Points;
  private halos: THREE.Points;
  private thumbs = new THREE.Scene();
  private quality = 0;
  private slow = 0;
  private w = 1;
  private h = 1;

  constructor(public canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;

    const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = env;
    this.thumbs.environment = env;
    this.thumbs.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight('#ffffff', 2.4);
    key.position.set(3, 6, 5);
    this.thumbs.add(key, new THREE.HemisphereLight('#ffffff', '#c9c4e0', 1.1));

    const sun = this.sun;
    sun.target.position.set(MID, 0, MID);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 10, far: 150 });
    sun.shadow.normalBias = 0.05;
    this.scene.add(sun, sun.target, this.hemi);

    this.sky = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform vec3 top, low; varying vec3 p;
        void main(){ float h = clamp(normalize(p).y * 2.2, 0., 1.); gl_FragColor = vec4(mix(low, top, pow(h, .7)), 1.);
        #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), this.sky);
    dome.position.set(MID, 0, MID);
    dome.renderOrder = -1;
    this.scene.add(dome);

    // The sea is made of big flat tiles that twinkle, like a floor of plates.
    this.sea = new THREE.ShaderMaterial({
      uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, far: { value: new THREE.Color() }, t: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ vec4 w = modelMatrix * vec4(position,1.); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 a, b, far; uniform float t; varying vec2 p;
        float rnd(vec2 c){ return fract(sin(dot(c, vec2(12.9, 78.2))) * 43758.5); }
        void main(){
          vec2 q = p / 4.; vec2 c = floor(q); vec2 f = abs(fract(q) - .5);
          float r = rnd(c);
          float wave = .5 + .5 * sin(t * .9 + r * 6.3 + c.x * .35 + c.y * .2);
          float d = length(p - vec2(${MID}.));
          float fade = smoothstep(60., 330., d);
          float seam = smoothstep(.44, .5, max(f.x, f.y)) * (1. - smoothstep(30., 120., d));
          vec3 col = mix(a, b, wave * .75);
          col = mix(col, a * .82, seam * .5);
          gl_FragColor = vec4(mix(col, far, fade), 1.);
          #include <colorspace_fragment>
        }`,
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(410, 48).rotateX(-Math.PI / 2), this.sea);
    water.position.set(MID, -2.2, MID);
    this.scene.add(water);

    this.ground = new THREE.MeshStandardMaterial({ roughness: 0.62 });
    this.edge = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    const top = new THREE.Mesh(softBox(SIZE + 0.6, 0.6, SIZE + 0.6, 0.12), this.ground);
    top.position.set(MID, -0.6, MID);
    top.receiveShadow = true;
    const base = new THREE.Mesh(softBox(SIZE - 1, 3, SIZE - 1, 0.3), this.edge);
    base.position.set(MID, -3.6, MID);
    const dots = new THREE.InstancedMesh(stud(true), this.dots, SIZE * SIZE);
    const m = new THREE.Matrix4();
    for (let i = 0; i < SIZE * SIZE; i++) dots.setMatrixAt(i, m.makeTranslation((i % SIZE) + 0.5, 0, Math.floor(i / SIZE) + 0.5));
    dots.receiveShadow = true;
    this.scene.add(top, base, dots, this.hills, this.clouds);

    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group();
      const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
      const puffs: [number, number, number, number, number, number][] = [[10, 3, 6, 0, 0, 0], [6, 3, 4, 1 + (i % 3) - 1, 2.6, 0], [5, 2, 4, 5.5, 0.3, 1]];
      for (const [w, h, d, x, y, z] of puffs) {
        const p = new THREE.Mesh(softBox(w, h, d, 0.4), white);
        p.position.set(x, y, z);
        c.add(p);
      }
      const a = (i / 9) * Math.PI * 2;
      c.position.set(MID + Math.cos(a) * (95 + (i % 3) * 28), 34 + (i % 4) * 9, MID + Math.sin(a) * (95 + (i % 3) * 28));
      c.rotation.y = -a + Math.PI / 2;
      c.scale.setScalar(1 + (i % 3) * 0.35);
      this.clouds.add(c);
    }

    const points = (n: number, size: number, color: string, map?: THREE.Texture) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      return new THREE.Points(g, new THREE.PointsMaterial({ size, color, map: map ?? null, transparent: true, depthWrite: false, sizeAttenuation: !!map, blending: map ? THREE.AdditiveBlending : THREE.NormalBlending }));
    };
    this.stars = points(260, 2.4, '#fff7d8');
    const sp = this.stars.geometry.attributes.position;
    for (let i = 0; i < 260; i++) {
      const a = i * 2.39996, y = 0.12 + 0.85 * ((i * 0.618) % 1), k = Math.sqrt(1 - y * y);
      sp.setXYZ(i, MID + Math.cos(a) * k * 400, y * 400, MID + Math.sin(a) * k * 400);
    }
    const glow = document.createElement('canvas');
    glow.width = glow.height = 64;
    const g2 = glow.getContext('2d')!;
    const grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,214,130,.75)');
    grad.addColorStop(0.4, 'rgba(255,190,90,.25)');
    grad.addColorStop(1, 'rgba(255,170,60,0)');
    g2.fillStyle = grad;
    g2.fillRect(0, 0, 64, 64);
    this.halos = points(120, 7, '#ffffff', new THREE.CanvasTexture(glow));
    this.halos.frustumCulled = this.stars.frustumCulled = false;
    this.scene.add(this.stars, this.halos, this.weather.group);

    this.setTheme('meadow', false);
    this.resize();
  }

  setTheme(id: ThemeId, night: boolean, weather: WeatherId = 'clear') {
    this.weather.set(weather);
    this.theme = id;
    this.night = night;
    const t = THEMES[id];
    const dark = night || id === 'moon';
    const shade = (hex: string, k: number, to = '#0b1238') => new THREE.Color(hex).lerp(new THREE.Color(to), night ? k : 0);
    this.ground.color.set(t.ground);
    this.dots.color.set(t.ground).lerp(new THREE.Color('#ffffff'), 0.16);
    this.edge.color.set(t.edge);
    this.sea.uniforms.a.value.copy(shade(t.sea, 0.72));
    this.sea.uniforms.b.value.copy(shade(t.sea2, 0.62));
    this.sky.uniforms.top.value.copy(night ? new THREE.Color('#0d1240') : new THREE.Color(t.skyTop));
    this.sky.uniforms.low.value.copy(night ? new THREE.Color('#4a4a9c') : new THREE.Color(t.skyLow));
    this.sea.uniforms.far.value.copy(this.sky.uniforms.low.value);
    this.sun.color.set(night ? '#a9bbff' : id === 'moon' ? '#fff1ff' : '#fff1d2');
    this.sun.intensity = night ? 0.9 : 2.15;
    this.sun.position.set(MID + 32, 62, MID + 26);
    this.hemi.color.set(night ? '#7f8fe0' : id === 'moon' ? '#cfc3ff' : '#e4f3ff');
    this.hemi.groundColor.set(night ? '#2c2f66' : t.ground);
    this.hemi.intensity = night ? 0.85 : 0.85;
    this.scene.environmentIntensity = night ? 0.16 : 0.34;
    if (weather === 'rain' || weather === 'snow') {
      // Cloud over, and let snow settle on the ground.
      const cloud = new THREE.Color(night ? '#20264f' : weather === 'rain' ? '#8fa3b8' : '#dfe8f4');
      for (const c of [this.sky.uniforms.top.value, this.sky.uniforms.low.value]) c.lerp(cloud, 0.6);
      this.sea.uniforms.far.value.copy(this.sky.uniforms.low.value);
      this.sun.intensity *= weather === 'rain' ? 0.62 : 0.85;
      if (weather === 'snow') for (const m of [this.ground, this.dots]) m.color.lerp(new THREE.Color('#ffffff'), 0.78);
    }
    this.stars.visible = dark;
    this.halos.visible = dark;
    this.clouds.visible = id !== 'moon';
    this.clouds.traverse((o) => {
      if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).color.set(night ? '#6c74b8' : '#ffffff');
    });

    this.hills.clear();
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.3;
      const far = 120 + ((i * 37) % 60);
      const mat = new THREE.MeshStandardMaterial({ color: shade(t.hills[i % 3], 0.35), roughness: 0.9 });
      let y = -3, s = 30 + ((i * 13) % 22);
      for (let k = 0; k < 2 + (i % 3); k++) {
        const h = 5 + ((i * 7 + k * 5) % 6);
        const hill = new THREE.Mesh(softBox(s, h, s * 0.8, 0.8), mat);
        hill.position.set(MID + Math.cos(a) * far + k * 2, y, MID + Math.sin(a) * far);
        this.hills.add(hill);
        y += h; s *= 0.62;
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Put a soft glow on lamps after dark. */
  setLamps(at: THREE.Vector3[]) {
    const p = this.halos.geometry.attributes.position as THREE.BufferAttribute;
    const n = Math.min(at.length, p.count);
    for (let i = 0; i < n; i++) p.setXYZ(i, at[i].x, at[i].y + 0.5, at[i].z);
    this.halos.geometry.setDrawRange(0, n);
    p.needsUpdate = true;
  }

  resize() {
    this.w = this.canvas.clientWidth || innerWidth;
    this.h = this.canvas.clientHeight || innerHeight;
    const cap = [2, 1.4, 1][Math.min(this.quality, 2)];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  /** Shift the picture up so the toy tray does not cover the middle of the world. */
  inset(bottom: number) {
    this.camera.setViewOffset(this.w, this.h, 0, Math.round(bottom / 2), this.w, this.h);
  }

  render(dt: number, shadows: boolean) {
    this.drift(dt, shadows);
    this.renderer.render(this.scene, this.camera);
    this.pace(dt);
  }

  /** Draw the world once for each half of the screen. */
  renderPair(dt: number, shadows: boolean, views: { cam: THREE.Camera; box: DOMRect }[]) {
    this.drift(dt, shadows);
    const r = this.renderer;
    r.setScissorTest(true);
    for (const { cam, box } of views) {
      const at = [box.left, this.h - box.bottom, box.width, box.height] as const;
      r.setViewport(...at);
      r.setScissor(...at);
      r.render(this.scene, cam);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, this.w, this.h);
    this.pace(dt);
  }

  private drift(dt: number, shadows: boolean) {
    this.sea.uniforms.t.value += dt;
    for (const c of this.clouds.children) c.position.x += dt * 0.35;
    if (shadows) this.renderer.shadowMap.needsUpdate = true;
  }

  /** Keep older phones smooth: lower the sharpness first, then switch shadows off. */
  private pace(dt: number) {
    if (dt > 0.034 && dt < 0.25) this.slow++; else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > 70 && this.quality < 3) {
      this.slow = 0;
      this.quality++;
      if (this.quality === 3) this.sun.castShadow = false;
      else this.resize();
    }
  }

  /** Paint a small picture of some pieces onto a 2D canvas. */
  picture(target: HTMLCanvasElement, items: Loose[], turn = 0.6) {
    const px = Math.min(target.width, this.canvas.width, this.canvas.height);
    const group = looseMeshes(items);
    this.thumbs.add(group);
    const cam = new THREE.OrthographicCamera();
    cam.position.set(Math.sin(turn) * 90, 47, Math.cos(turn) * 90);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    // Frame the pieces themselves, so long thin models fill the picture too.
    const box = new THREE.Box3(), p = new THREE.Vector3();
    for (const b of items) {
      const [w, d] = footprint(PART[b.p], b.r);
      for (const x of [b.x, b.x + w]) for (const y of [b.y / 2, (b.y + PART[b.p].h) / 2 + 0.15]) for (const z of [b.z, b.z + d])
        box.expandByPoint(p.set(x, y, z).applyMatrix4(cam.matrixWorldInverse));
    }
    box.getCenter(p);
    const half = (Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2) * 1.05;
    Object.assign(cam, { left: p.x - half, right: p.x + half, top: p.y + half, bottom: p.y - half, near: -box.max.z - 9, far: -box.min.z + 9 });
    cam.updateProjectionMatrix();
    this.stamp(target, cam, px);
    this.thumbs.remove(group);
  }

  /** Paint Nub, dressed up, or an animal friend, onto a 2D canvas. */
  portrait(target: HTMLCanvasElement, nub: THREE.Object3D, size = 1.05, middle = 0.98) {
    const home = nub.parent, was = nub.visible, pos = nub.position.clone(), turn = nub.rotation.y;
    nub.visible = true;
    nub.position.set(0, 0, 0);
    nub.rotation.y = 0;
    this.thumbs.add(nub);
    const cam = new THREE.OrthographicCamera(-size, size, size, -size, 0.1, 30);
    cam.position.set(3.2, 2.6, 7);
    cam.lookAt(0, middle, 0);
    cam.updateMatrixWorld();
    this.stamp(target, cam, Math.min(target.width, this.canvas.width, this.canvas.height));
    nub.visible = was;
    nub.position.copy(pos);
    nub.rotation.y = turn;
    if (home) home.add(nub); else this.thumbs.remove(nub);
  }

  /** Render the picture scene in a corner of the main canvas, then copy it out before it is seen. */
  private stamp(target: HTMLCanvasElement, cam: THREE.Camera, px: number) {
    const r = this.renderer, s = px / r.getPixelRatio();
    r.setViewport(0, 0, s, s);
    r.setScissor(0, 0, s, s);
    r.setScissorTest(true);
    r.setClearColor(0x000000, 0);
    r.render(this.thumbs, cam);
    const g = target.getContext('2d')!;
    g.clearRect(0, 0, target.width, target.height);
    g.drawImage(this.canvas, 0, this.canvas.height - px, px, px, 0, 0, target.width, target.height);
    r.setScissorTest(false);
    r.setViewport(0, 0, this.w, this.h);
  }
}
