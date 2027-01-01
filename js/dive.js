/* The home page: one camera move from the lake's surface, up to 120 m, then down to the bottom.
   The text is ordinary HTML in index-3d.html. This file only draws what is behind it, so the page
   still reads fine if 3D is switched off. */
import * as T from '../assets/vendor/three.js';
import { air, skyFor, SKIES, texture } from './air.js';
import { water, bed, DEEP } from './water.js';
import { drone, rov, bust, letters, inAir, WEATHER, ORANGE } from './models.js';

const $ = s => document.querySelector(s), root = document.documentElement;
const V = (x, y, z) => new T.Vector3(x, y, z), lerp = T.MathUtils.lerp, clamp = T.MathUtils.clamp, smooth = T.MathUtils.smoothstep;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Camera stops, one per section. `cam` and `at` are where the camera is and what it looks at.
   Stops with wet: true are measured from the point where the dive starts. */
const DIVE = V(-63, 0, -150);
/* A stop in front of something on the lake bed at (x, z): the camera backs off, the ROV hangs above and lights it. */
function beside(alt, x, z, top, side) {
  const y = bed(x, z);
  return { alt, wet: true, cam: V(x + side * 4, y + 7.2, z + 20), at: V(x + .6, y + top * .5 + 1.5, z), wetRov: [V(x + 3.7 + side * 1.1, y + top + 2.5, z + 3), .8], nose: -.42 };
}
const floor = bed(DEEP.x, DEEP.z - 24), ROV0 = [V(3.3, -4.3, -20), -2.3];
const STOPS = {
  start: { alt: 0, cam: V(0, .05, 0), at: V(0, .05, -36), drone: [V(-1.6, 8.1, -27), 2.75], rov: ROV0, nose: -.06, shift: 0 },
  about: { alt: 120, cam: V(-26, 58, 64), at: V(12, 9, -100), drone: [V(-20, 53.2, 46.5), .5], rov: ROV0 },
  videos: { alt: 60, cam: V(17, 19, -50), at: V(41, 11, -200), drone: [V(19.3, 17.9, -61.5), 2.5], rov: ROV0 },
  work: { alt: 15, cam: V(-63, 5, -126), at: V(-55, 7.5, -320), drone: [V(-60.4, 6.4, -141.5), -2.55], rov: ROV0 },
  dive: { alt: 0, cam: V(-63, .05, -150), at: V(-63, .05, -190), drone: [V(-58, 4, -166), 2.7], wetRov: [V(3.4, -4, -15), -2.4], shift: 0 },
  rov: { alt: -6, wet: true, cam: V(-1.5, -6, -13), at: V(0, -7, -25), wetRov: [V(0, -7, -25), -2.35] },
  tv: beside(-14, 3, -62, 6.6, -1), watch: beside(-20, -3, -100, 6.2, 1), server: beside(-27, 3, -138, 7.4, -1),
  laptop: beside(-33, -3, -176, 5.8, 1), floppy: { ...beside(-39, 3, -214, 8, -1), lamp: .4, key: .55 },
  lights: { alt: -45, wet: true, cam: V(0, floor + 11, DEEP.z + 14), at: V(0, floor + 7.4, DEEP.z - 24), wetRov: [V(-8.4, floor + 9.6, DEEP.z - 6), -.6], shift: 0 },
  contact: { alt: -45, wet: true, cam: V(-2.5, floor + 7.2, DEEP.z + 4), at: V(3.6, floor + 7.9, DEEP.z - 17), wetRov: [V(-4.6, floor + 16.2, DEEP.z - 13), -1.1], nose: -.5, lamp: .3, key: 1 },
};

function webgl() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }
if (webgl()) start().catch(err => { console.error(err); root.classList.remove('has-3d'); root.classList.add('ready'); });
else root.classList.add('ready');

async function start() {
  root.classList.add('has-3d');
  const small = Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 8) <= 4, query = new URLSearchParams(location.search);
  const get = (u, as) => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r[as](); });
  const canvas = $('#scene'), gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  gl.toneMapping = T.NoToneMapping; gl.outputColorSpace = T.LinearSRGBColorSpace; gl.info.autoReset = false; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; // tones and colour space are handled in the last pass
  const [waves, mascot, carving] = await Promise.all([texture('waves.webp', { srgb: false }), get('assets/scene/mascot.json', 'json'), texture('statue.webp', { srgb: false, repeat: false, aniso: 16 })]);
  const [A, U, hull, face, type] = await Promise.all([air({ gl, small, waves }), water({ gl, small, waves, mascot }), get('assets/scene/rov-hull.bin', 'arrayBuffer'), get('assets/scene/bust.bin', 'arrayBuffer'), get('assets/scene/letters.json', 'json'), Promise.race([document.fonts.load('800 40px Anybody'), new Promise(r => setTimeout(r, 1200))]).catch(() => {})]);
  const cam = new T.PerspectiveCamera(42, 1, .1, 5200), ucam = new T.PerspectiveCamera(42, 1, .1, 420);
  const wetLook = o => o.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial && !m.material.transparent) { m.castShadow = !m.noShadow; m.receiveShadow = true; if (!m.material.userData.done) { m.material.userData.done = true; U.lit(m.material); } } });

  /* the name stands in the water, so it is in both halves */
  const paint = (color, rough) => { const m = new T.MeshStandardMaterial({ color, roughness: rough }); m.userData.surface = WEATHER; return m; };
  const /* a floodlight on the name after dark */ flood = new T.SpotLight(0xffe0b0, 0, 90, .9, .8, 1.1), airMats = [inAir(paint(0xf3eee2, .5)), inAir(paint(0xe2430f, .45))], wetMats = [U.lit(paint(0xf3eee2, .6)), U.lit(paint(0xe2430f, .5))];
  const nameAir = new T.Group(), nameWet = new T.Group(); A.scene.add(nameAir); U.scene.add(nameWet); let nameW = 1;
  function buildName(kind) {
    nameAir.children.forEach(m => m.geometry.dispose()); nameAir.clear(); nameWet.clear(); const { geos, width } = letters(type[kind], 'ISHERVEER', 1); nameW = width;
    for (const g of geos) for (const [grp, mats] of [[nameAir, airMats], [nameWet, wetMats]]) { const m = new T.Mesh(g, mats); m.castShadow = m.receiveShadow = true; grp.add(m); }
  }

  flood.position.set(-4, 1.2, -14); flood.target.position.set(0, 4, -36); A.scene.add(flood, flood.target);
  const quad = drone(); quad.traverse(o => { if (o.isMesh) o.castShadow = !o.material.transparent; }); A.scene.add(quad);
  const bot = rov(hull), me = bust(face, carving); wetLook(bot); wetLook(me); U.scene.add(bot, me); me.scale.setScalar(.215); me.position.set(4.4, bed(4.4, DEEP.z - 17) + 6.6, DEEP.z - 17); me.rotation.set(0, -.3, 0);
  const spot = new T.SpotLight(0xffedcb, 0, 44, .42, .7, 1.35); spot.position.set(0, .7, -2.5); spot.target.position.set(0, -2.2, -14); spot.castShadow = !small; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.002; spot.shadow.normalBias = .05; spot.shadow.camera.near = .6; bot.add(spot, spot.target);
  const coneMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { k: { value: 1 }, t: { value: 0 } },
    vertexShader: 'varying float h,z; varying vec3 n,v,w; void main(){ h=uv.y; vec4 p=modelViewMatrix*vec4(position,1.); w=(modelMatrix*vec4(position,1.)).xyz; n=normalize(normalMatrix*normal); v=normalize(-p.xyz); z=-p.z; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying float h,z; varying vec3 n,v,w; uniform float k,t; void main(){ float e=pow(abs(dot(normalize(n),normalize(v))),2.6), m=.72+.28*sin(w.x*1.7+t*.6)*sin(w.y*2.1-t*.4)*sin(w.z*1.3); gl_FragColor=vec4(vec3(.95,1.,.86)*k*e*m*pow(max(h,0.),3.4)*.3*smoothstep(2.,9.,z),1.); }',
  });
  for (const f of bot.userData.lamps) { const c = new T.Mesh(new T.CylinderGeometry(.15, 3.3, 15, 72, 1, true), coneMat); c.geometry.translate(0, -7.5, 0); c.position.copy(f.position); c.rotation.x = Math.PI / 2 - .2; bot.add(c); }
  const amber = new T.Color(0xffe2b8), fill = new T.PointLight(0xcfe6e4, 0, 60, 1.2); U.scene.add(fill); // a soft fill from beside the camera, so the front of each thing is readable
  /* the orange tether back to the surface */
  const tetherMat = U.lit(new T.MeshStandardMaterial({ color: ORANGE, roughness: .5 })); let tether = null;
  function strand(p) {
    const s = p.clone().add(V(0, .5, 2).applyAxisAngle(V(0, 1, 0), bot.rotation.y)), c = new T.CatmullRomCurve3([s, s.clone().add(V(-.4, 1.4, 1.2)), s.clone().add(V(-1.4, 4, 3)), s.clone().add(V(-1, 9, 7)), s.clone().add(V(-2, Math.max(13, -s.y + 1), 14))]);
    const g = new T.TubeGeometry(c, 70, .05, 7); if (tether) { tether.geometry.dispose(); tether.geometry = g; } else { U.scene.add(tether = new T.Mesh(g, tetherMat)); tether.frustumCulled = false; }
  }

  /* each half is drawn to its own picture; they are joined along a wavy line, then finished like a photo */
  const rt = (w = 4, h = 4, samples = 0, depth = true) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples, depthBuffer: depth });
  const airRT = rt(4, 4, small ? 2 : 4), wetRT = rt(4, 4, small ? 2 : 4), both = rt(4, 4, 0, false), blooms = [0, 1, 2, 3].map(() => rt(4, 4, 0, false));
  const pass = (uniforms, fragmentShader) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 u;' + fragmentShader });
  const join = pass({ dry: { value: airRT.texture }, wet: { value: wetRT.texture }, line: { value: .5 }, t: { value: 0 }, asp: { value: 1 }, px: { value: .001 } },
    `uniform sampler2D dry,wet; uniform float line,t,asp,px;
      void main(){ float x=u.x*asp, w=line+.011*sin(x*2.3+t*.8)+.0065*sin(x*5.9-t*1.25)+.003*sin(x*13.+t*1.9)+.0014*sin(x*31.-t*2.7), d=u.y-w;
        vec3 a=texture2D(dry,vec2(u.x,u.y+.006*exp(-abs(d)*60.))).rgb; // the film of water on the lens bends both sides near the line
        vec2 q=u; float lens=exp(min(d,0.)*20.); q.y-=lens*.045; q.x+=lens*.005*sin(x*21.+t*1.6); vec3 c=texture2D(wet,clamp(q,.001,.999)).rgb; float thick=.0075+.0035*sin(x*4.1+t*.7)+.0015*sin(x*17.);
        vec3 under=mix(c,texture2D(wet,vec2(q.x,clamp(w-.1-abs(d)*.6,.001,.999))).rgb*1.35+a*.12,smoothstep(-.05,0.,d)*.6);
        float band=smoothstep(-thick,-thick*.35,d)*(1.-smoothstep(-.0012,px,d)); vec3 film=mix(texture2D(dry,vec2(u.x,clamp(w+.05+(d+thick)*6.,0.,.999))).rgb*.9+.05,under,.42); float edge=exp(-pow((d+thick*.55)/.0011,2.))*.35;
        vec3 o=mix(under,a,smoothstep(-px,px,d)); o=mix(o,film+edge*a,band*.85); gl_FragColor=vec4(o,1.); }`);
  const down = pass({ src: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } }, `uniform sampler2D src; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c=min(texture2D(src,u+o*px).rgb,vec3(14.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.82,1.7,l); } return c; }
      void main(){ gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.17+(s(vec2(0.,-2.))+s(vec2(0.,2.))+s(vec2(-2.,0.))+s(vec2(2.,0.)))*.08,1.); }`);
  const finish = pass({ src: { value: both.texture }, b0: { value: blooms[0].texture }, b1: { value: blooms[1].texture }, b2: { value: blooms[2].texture }, b3: { value: blooms[3].texture }, t: { value: 0 }, asp: { value: 1 }, wetness: { value: 0 } },
    `uniform sampler2D src,b0,b1,b2,b3; uniform float t,asp,wetness; float h(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
      vec3 tone(vec3 c){ c*=1.06; vec3 x=max(vec3(0.),c-.002); c=(x*(2.35*x+.06))/(x*(2.15*x+.52)+.13); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
      void main(){ vec2 c=u-.5; float r=dot(c*vec2(asp/1.6,1.),c*vec2(asp/1.6,1.)); vec2 ca=c*r*.006*(1.+wetness*2.);
        vec3 o=vec3(texture2D(src,u+ca).r,texture2D(src,u).g,texture2D(src,u-ca).b); vec3 b=texture2D(b0,u).rgb*.22+texture2D(b1,u).rgb*.24+texture2D(b2,u).rgb*.26+texture2D(b3,u).rgb*.28; o+=b*mix(.34,.75,wetness);
        o*=1.-r*mix(.55,.95,wetness); o=tone(o); float l=dot(o,vec3(.3,.59,.11)); o=mix(vec3(l),o,1.1); o+=(h(u*vec2(asp,1.)*917.+fract(t*7.3))-.5)*mix(.03,.045,wetness)*(1.-l*.6); gl_FragColor=vec4(o,1.); }`);
  const flat = new T.Scene(), ocam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), card = new T.Mesh(new T.PlaneGeometry(2, 2), join); card.frustumCulled = false; flat.add(card);
  const blit = (mat, to) => { card.material = mat; gl.setRenderTarget(to); gl.render(flat, ocam); };

  /* sky: the real time in Rotorua unless the visitor picks another */
  let sky = 'now', showing = ''; if (query.get('sky') in SKIES) sky = query.get('sky');
  async function setSky() {
    document.querySelectorAll('[data-sky]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sky === sky)));
    const want = sky === 'now' ? skyFor(new Date()) : sky; if (want === showing) return; const k = await A.load(want); showing = want; A.setSky(k); U.setSky(k); flood.intensity = k.day < .2 ? 95 : 0; dirty = true;
  }
  document.querySelectorAll('[data-sky]').forEach(b => b.addEventListener('click', () => { sky = b.dataset.sky; setSky(); }));
  setInterval(() => sky === 'now' && setSky(), 60000);

  /* projects-3d.html lists the projects. Whatever the sync action adds there becomes a light here. */
  get('projects-3d.html', 'text').then(t => {
    const cards = [...new DOMParser().parseFromString(t, 'text/html').querySelectorAll('.project-card')].map(c => ({
      title: c.querySelector('h4').textContent.trim(), category: c.dataset.category, repo: (c.querySelector('a[href*="github.com/codemastervy/"]')?.getAttribute('href') || '').split('/').pop(),
    }));
    U.setProjects(cards); warm(); document.querySelectorAll('[data-count]').forEach(e => { e.textContent = cards.length; }); dirty = true;
  }).catch(() => {});

  /* ---------- scroll to camera ---------- */
  const secs = [...document.querySelectorAll('[data-stop]')].map(el => ({ el, k: STOPS[el.dataset.stop], name: el.dataset.stop })); let quality = 1, dirty = true, marks = [], W = 1, H = 1, tall = false, kind = '';
  function measure() {
    W = canvas.clientWidth; H = canvas.clientHeight; tall = W / H < .85;
    const dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.6) * quality; gl.setPixelRatio(dpr); gl.setSize(W, H, false); const w = Math.round(W * dpr), h = Math.round(H * dpr);
    for (const x of [airRT, wetRT, both]) x.setSize(w, h); blooms.forEach((b, i) => b.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2)))); finish.uniforms.asp.value = W / H;
    cam.aspect = ucam.aspect = W / H; cam.fov = ucam.fov = tall ? 54 : 42;
    const want = tall ? 'narrow' : 'wide'; if (want !== kind) { kind = want; buildName(kind); }
    // The name fills the width of the screen whatever its shape.
    const dist = 36, seen = 2 * Math.tan(cam.fov * Math.PI / 360) * dist * cam.aspect, size = seen * (tall ? .9 : .84) / nameW, hi = tall ? Math.min(1, 17 / size) : 1;
    nameAir.scale.set(size, size * hi, size); nameAir.position.set(0, -size * hi * .2, -36); nameWet.scale.copy(nameAir.scale).multiplyScalar(1.05); nameWet.position.set(0, -size * hi * .2 * 1.05, -36);
    join.uniforms.asp.value = W / H; join.uniforms.px.value = 1 / H;
    const y = scrollY, vh = innerHeight; marks = secs.map(s => { const r = s.el.getBoundingClientRect(); return { top: r.top + y, mid: clamp(r.top + y + r.height / 2 - vh / 2, 0, Math.max(0, document.documentElement.scrollHeight - vh)) }; });
    dirty = true;
  }
  /* Builds the shaders and sends the pictures to the graphics card early, so nothing stutters on the way down. */
  async function warm() {
    gl.setRenderTarget(wetRT); const done = gl.compileAsync(U.scene, ucam); gl.setRenderTarget(null);
    U.scene.traverse(o => { const map = o.material?.map; if (map?.image?.width) gl.initTexture(map); for (const m of o.userData.maps || []) if (m.image?.width) gl.initTexture(m); }); await done;
  }
  let pos = 0, goal = 0;
  const where = () => { const y = scrollY; let i = 0; while (i < marks.length - 2 && y > marks[i + 1].mid) i++; const a = marks[i].mid, b = marks[i + 1].mid; return i + clamp((y - a) / Math.max(1, b - a), 0, 1); };
  addEventListener('scroll', () => { goal = where(); }, { passive: true });
  new ResizeObserver(() => { measure(); goal = where(); }).observe(document.body); addEventListener('resize', () => { measure(); goal = where(); });
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; } hover(e); }, { passive: true });

  /* ---------- lights you can point at ---------- */
  const tip = $('#light-name'); let hot = null;
  function hover(e) {
    if (pos < secs.length - 2.45 || e.target.closest?.('a,button')) return point(null);
    let best = null, bd = 34; const p = V(0, 0, 0);
    for (const l of U.lights) { p.copy(l.mesh.position).project(ucam); if (p.z > 1) continue; const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H, d = Math.hypot(x - e.clientX, y - e.clientY); if (d < bd) { bd = d; best = l; best.sx = x; best.sy = y; } }
    point(best);
  }
  function point(l) {
    if (hot !== l) { if (hot) hot.hot = false; hot = l; if (l) { l.hot = true; tip.textContent = l.title; } tip.hidden = !l; root.style.cursor = l ? 'pointer' : ''; dirty = true; }
    if (l) tip.style.transform = `translate(${clamp(l.sx, 70, W - 70)}px,${l.sy}px)`;
  }
  addEventListener('click', e => { if (e.target.closest?.('a,button')) return; hover(e); if (hot) location.href = 'projects-3d.html' + (hot.repo ? '#repo-' + hot.repo : ''); });

  /* ---------- draw ---------- */
  const ease = k => { k = clamp((k - .16) / .68, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); };
  const P = V(0, 0, 0), L = V(0, 0, 0), dir = V(0, 0, -1), lamp = V(0, 0, 0), q = new T.Quaternion(); let pace = .016, frames = 0, last = performance.now(), shiftX = 0, shown = '', rp = V(0, -6, -20);
  const abs = (v, k) => k.wet ? v.clone().add(DIVE) : v, turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  const altEl = $('#alt'), needle = $('#needle'), links = [...document.querySelectorAll('.depth a')];

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now; if (document.hidden) return;
    const before = pos; pos = calm ? goal : lerp(pos, goal, 1 - Math.exp(-dt * 5.5)); if (Math.abs(goal - pos) < .0004) pos = goal;
    if (calm && pos === before && !dirty) return; dirty = false; // nothing drifts on its own when reduced motion is on
    const t = calm ? 4 : now / 1000; draw(t, dt);
    // If this device cannot keep up, draw fewer pixels.
    pace = lerp(pace, dt, .04); if (++frames > 90 && pace > .026 && quality > .55 && !query.has('hq')) { quality *= .84; frames = 0; pace = .016; measure(); }
  }
  function draw(t, dt) {
    gl.info.reset();
    const i = Math.min(secs.length - 2, Math.floor(pos)), a = secs[i].k, b = secs[i + 1].k, k = ease(pos - i), near = i + Math.round(pos - i);
    P.copy(abs(a.cam, a)).lerp(abs(b.cam, b), k); L.copy(abs(a.at, a)).lerp(abs(b.at, b), k);
    if (tall) { // step back on phones so things fit the narrow view
      const back = k2 => k2.alt === 0 || k2 === STOPS.about ? 0 : .42; const f = lerp(back(a), back(b), k); const away = P.clone().sub(L).setY(0), d = away.length(); P.addScaledVector(away, Math.min(f, 8.4 * f / .42 / Math.max(d, 1)));
    }
    mouse.sx = lerp(mouse.sx, calm ? 0 : mouse.x, 1 - Math.exp(-dt * 3)); mouse.sy = lerp(mouse.sy, calm ? 0 : mouse.y, 1 - Math.exp(-dt * 3));
    const level = 1 - clamp(Math.abs(P.y) / 2, 0, 1), dist = P.distanceTo(L);
    P.x += mouse.sx * Math.min(1.2, dist * .03); if (level < .99) P.y -= mouse.sy * .35 * (1 - level);
    if (!calm) P.y += Math.sin(t * .8) * .035;
    cam.position.copy(P); cam.lookAt(L);
    const sh = k2 => k2.shift ?? 1, s = lerp(sh(a), sh(b), k); shiftX = tall ? 0 : -.19 * s * W; const shiftY = tall ? .17 * s * H : 0;
    cam.setViewOffset(W, H, shiftX, shiftY, W, H); cam.updateMatrixWorld();
    const afterDive = i >= 3 || (i === 2 && k > .5), O = afterDive ? DIVE : V(0, 0, 0);
    ucam.position.copy(P).sub(O); if (ucam.position.y > -.3) ucam.position.y = -.3; ucam.quaternion.copy(cam.quaternion); ucam.setViewOffset(W, H, shiftX, shiftY, W, H); ucam.updateMatrixWorld();

    /* drone */
    const da = a.drone || secs[4].k.drone, db = b.drone || secs[4].k.drone; quad.position.copy(da[0]).lerp(db[0], k); const climb = db[0].distanceTo(da[0]) > 3 ? Math.sin(k * Math.PI) : 0;
    quad.rotation.set(-.22 * climb + Math.sin(t * .9) * .025 - .03, turn(da[1], db[1], k) + mouse.sx * -.16 + Math.sin(t * .35) * .05, Math.sin(t * .7) * .04 - mouse.sx * .1, 'YXZ');
    if (!calm) quad.position.y += Math.sin(t * 1.3) * .14; quad.scale.setScalar(tall ? .8 : 1.15);
    if (tall && i === 0) quad.position.x = lerp(3.6, quad.position.x, k);
    for (const p of quad.userData.props) if (!calm) p.rotation.y += p.userData.dir * dt * 48;
    quad.userData.gimbal.rotation.set(-.2 - mouse.sy * .25, mouse.sx * .3, 0);

    /* rov */
    const ra = a.wetRov || (afterDive ? secs[4].k.wetRov : a.rov), rb = b.wetRov || (afterDive ? secs[4].k.wetRov : b.rov || a.rov); rp.copy(ra[0]).lerp(rb[0], k); const go = ra[0].distanceTo(rb[0]) > 3 ? Math.sin(k * Math.PI) : 0;
    if (tall && i === 0) { rp.x = .4; rp.y = -4.6; } if (!calm) rp.y += Math.sin(t * .9 + 1) * .16;
    bot.position.copy(rp); bot.rotation.set(lerp(a.nose || 0, b.nose || 0, k) - .12 * go + Math.sin(t * .6) * .03 - .04, turn(ra[1], rb[1], k) + Math.sin(t * .4) * .05 + (near === 5 ? mouse.sx * .5 : 0), Math.sin(t * .7) * .04, 'YXZ');
    bot.updateMatrixWorld(); for (const p of bot.userData.props) if (!calm) p.rotateZ(dt * (4 + go * 22));
    const depth = clamp(-ucam.position.y / 22, 0, 1), dim = SKIES[showing]?.day ?? 1, beam = Math.max(depth, 1 - dim); spot.intensity = lerp(190, 620, beam) * lerp(a.lamp || 1, b.lamp || 1, k); const key = lerp(a.key || 0, b.key || 0, k); fill.intensity = lerp(62, 82, key) * depth; fill.position.copy(ucam.position).add(V(3 - key * 4, 3 + key * 4.5, -5 - key * 4)); fill.color.set(0xcfe6e4).lerp(amber, key); coneMat.uniforms.k.value = lerp(.3, 1, beam); coneMat.uniforms.t.value = t;
    bot.getWorldQuaternion(q); dir.set(0, -.2, -1).normalize().applyQuaternion(q); lamp.copy(bot.position); nameWet.visible = !afterDive;

    /* the statue: the last thing you find. It looks where you point. */
    me.visible = pos > secs.length - 3.5;
    const look = me.userData.head; look.rotation.set((calm ? 0 : mouse.sy * .16 + Math.sin(t * .5) * .012) - .02, mouse.sx * .3 + (calm ? 0 : Math.sin(t * .31) * .05), Math.sin(t * .4) * .01);

    /* which halves are on screen */
    const line = clamp(.5 - P.y / .62 * .5, -.15, 1.2), dry = line < 1.04, wet = line > -.04;
    if (dry) { A.tick(t, cam); if (!A.sun.shadow.map) { gl.setRenderTarget(airRT); gl.render(A.scene, cam); } A.reflect(gl, cam); gl.setRenderTarget(airRT); gl.clear(); gl.render(A.scene, cam); }
    if (wet) { strand(bot.position); U.tick(t, ucam, lamp, dir, gl.getPixelRatio(), clamp(pos - (secs.length - 4), 0, 1)); gl.setRenderTarget(wetRT); gl.clear(); gl.render(U.scene, ucam); }
    join.uniforms.line.value = line; join.uniforms.t.value = t; blit(join, both);
    let from = both; blooms.forEach((b, i) => { down.uniforms.src.value = from.texture; down.uniforms.px.value.set(1 / from.width, 1 / from.height); down.uniforms.first.value = i ? 0 : 1; blit(down, b); from = b; });
    finish.uniforms.t.value = calm ? 0 : t; finish.uniforms.wetness.value = clamp(line, 0, 1) ** 2; blit(finish, null);

    /* gauge */
    const alt = lerp(a.alt, b.alt, k), label = Math.round(alt) + ' m'; if (label !== shown) { shown = label; altEl.textContent = label.replace('-', '−'); needle.style.top = gauge(alt) + '%'; }
    links.forEach(l => l.toggleAttribute('data-on', l.hash === '#' + secs[near].el.id)); root.dataset.at = secs[near].name;
  }
  /* 0 is a third of the way down the gauge: 120 m of air above it and 45 m of water, stretched, below. */
  const gauge = alt => alt > 0 ? 38 - alt / 120 * 38 : 38 + -alt / 45 * 62;
  links.forEach(l => { l.style.top = gauge(STOPS[l.hash.slice(1)].alt) + '%'; });

  measure(); await setSky(); goal = pos = where(); draw(0, .016);
  // Build the shaders and send the pictures to the graphics card now, so nothing stutters on the way down.
  await warm();
  root.classList.add('ready'); requestAnimationFrame(frame); for (const ms of [1200, 4000]) setTimeout(warm, ms); // again once the screens' pictures have arrived
  window.dive = { secs, jump(name) { goal = pos = secs.findIndex(s => s.name === name); draw(performance.now() / 1000, .016); }, gl, STOPS, U, A }; // for testing in the console
}
