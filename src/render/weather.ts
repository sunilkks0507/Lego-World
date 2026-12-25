import * as THREE from 'three';
import type { WeatherId } from '../core/store';

const BOX = 64, HIGH = 34;

/** Rain, snow and a rainbow. Drops are moved on the graphics chip, so they cost very little. */
export class Weather {
  group = new THREE.Group();
  private rain: THREE.LineSegments;
  private snow: THREE.Points;
  private bow: THREE.Mesh;
  private time = { value: 0 };
  private at = { value: new THREE.Vector3() };

  constructor() {
    const uniforms = { t: this.time, at: this.at };
    // Each drop falls, wraps round to the top, and stays in a box around the player.
    const fall = `uniform float t; uniform vec3 at;
      vec3 drop(vec3 p, float speed) {
        p.xz = mod(p.xz - at.xz, ${BOX}.) - ${BOX / 2}. + at.xz;
        p.y = mod(p.y - t * speed, ${HIGH}.) - 2.;
        return p;
      }`;
    const n = 700, line = new Float32Array(n * 6), tail = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * BOX, y = Math.random() * HIGH, z = Math.random() * BOX;
      line.set([x, y, z, x, y, z], i * 6);
      tail.set([0, 1], i * 2);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(line, 3));
    rg.setAttribute('tail', new THREE.BufferAttribute(tail, 1));
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `${fall} attribute float tail; varying float a;
        void main() { vec3 p = drop(position, 26.); p.y += tail * 1.1; a = 1. - tail; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'varying float a; void main() { gl_FragColor = vec4(.86, .94, 1., .25 + a * .5); }',
    }));

    const m = 900, flakes = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) flakes.set([Math.random() * BOX, Math.random() * HIGH, Math.random() * BOX], i * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
    this.snow = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `${fall}
        void main() {
          vec3 p = position; p.x += sin(t * .8 + position.y * 3.) * 1.2; p.z += cos(t * .6 + position.x * 3.) * 1.2;
          vec4 v = viewMatrix * vec4(drop(p, 2.6), 1.);
          gl_Position = projectionMatrix * v;
          gl_PointSize = clamp(260. / -v.z, 2., 16.);
        }`,
      fragmentShader: 'void main() { float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(1., 1., 1., .92); }',
    }));

    const colors = ['#f0413a', '#ff8a1e', '#ffcb1f', '#2fa84f', '#4fb4f5', '#2b55c9', '#8a55e0'];
    const pos: number[] = [], col: number[] = [], c = new THREE.Color();
    // Wide, stepped bands, so it looks built from bricks.
    const seg = 44, inner = 6.5, band = 0.8;
    colors.forEach((hex, i) => {
      c.set(hex);
      const r1 = inner + (colors.length - i) * band, r0 = r1 - band;
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI, b = ((k + 0.93) / seg) * Math.PI;
        const q = [[r0, a], [r1, a], [r1, b], [r0, a], [r1, b], [r0, b]];
        for (const [r, t] of q) { pos.push(Math.cos(t) * r, Math.sin(t) * r, 0); col.push(c.r, c.g, c.b); }
      }
    });
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.bow = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    for (const o of [this.rain, this.snow, this.bow]) { o.frustumCulled = false; o.visible = false; this.group.add(o); }
  }

  set(id: WeatherId) {
    this.rain.visible = id === 'rain';
    this.snow.visible = id === 'snow';
    this.bow.visible = id === 'rainbow';
  }

  update(dt: number, target: THREE.Vector3, yaw: number) {
    this.time.value += dt;
    this.at.value.copy(target);
    // Like a real one, the rainbow is always on the far side from whoever is looking. It is kept small enough to fit on the screen.
    this.bow.position.set(target.x - Math.sin(yaw) * 22, -3, target.z - Math.cos(yaw) * 22);
    this.bow.rotation.y = yaw;
  }
}
