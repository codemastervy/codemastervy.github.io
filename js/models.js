/* Everything solid in the scene: the drone, the ROV and the things on the lake bed.
   All built from code except the ROV, which is the real print files made lighter. */
import * as T from '../assets/vendor/three.js';
import { NOISE } from './air.js';

export const ORANGE = 0xff5a1f;
const std = (color, roughness = .6, metalness = 0, extra = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); return m; };

/* A box with rounded corners, seen from the front (w × h), d deep. */
export function slab(w, h, d, r = .2, bevel = .06, curve = 6) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  const g = new T.ExtrudeGeometry(s, { depth: Math.max(.001, d - bevel * 2), bevelSize: bevel, bevelThickness: bevel, bevelSegments: curve > 6 ? 5 : 2, curveSegments: curve });
  g.translate(0, 0, -d / 2 + bevel);
  return g;
}

/* A flat rounded screen whose picture fills it edge to edge. */
function screenGeo(w, h, r = .1) {
  const g = new T.ShapeGeometry(roundRect(w, h, r), 6), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5);
  return g;
}
function roundRect(w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

const loader = new T.TextureLoader();
/* A picture cropped to fill a screen of the given shape. */
function picture(src, aspect) {
  const t = loader.load(src, tex => {
    const a = tex.image.width / tex.image.height;
    if (a > aspect) { tex.repeat.x = aspect / a; tex.offset.x = (1 - tex.repeat.x) / 2; }
    else { tex.repeat.y = a / aspect; tex.offset.y = 1 - tex.repeat.y; }
  });
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function drawn(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const lit = (map, strength = 1) => new T.MeshBasicMaterial({ map, color: new T.Color(strength, strength, strength), fog: true });

/* ---------- the name, standing in the lake ---------- */
export function letters(data, word, height) {
  const k = height / data.cap, geos = [];
  let x = 0;
  for (const ch of word) {
    const g = data[ch], path = new T.ShapePath();
    for (const [op, ...a] of g.d) {
      if (op === 'M') path.moveTo(a[0], a[1]);
      else if (op === 'L') path.lineTo(a[0], a[1]);
      else if (op === 'Q') path.quadraticCurveTo(...a);
      else if (op === 'C') path.bezierCurveTo(...a);
    }
    const geo = new T.ExtrudeGeometry(path.toShapes(), { depth: .16, bevelSize: .006, bevelThickness: .008, bevelSegments: 2, curveSegments: 8 });
    geo.translate(x, 0, 0); geos.push(geo); x += g.w;
  }
  return { geos: geos.map(g => g.translate(-x / 2, 0, -.08).scale(k, k, k)), width: x * k };
}

/* ---------- drone ---------- */
export function drone() {
  const g = new T.Group(), shell = std(0xc9cccc, .38), dark = std(0x14171a, .46), props = [];
  const hullGeo = slab(1.15, .5, 2.3, .24, .12, 22), hp = hullGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) { const k = (hp.getZ(i) + 1.15) / 2.3, w = 1 - .2 * k * k; hp.setX(i, hp.getX(i) * w); hp.setY(i, hp.getY(i) * (1 - .22 * k * k) + .04 * k); }
  hullGeo.computeVertexNormals(); g.add(mesh(hullGeo, shell));
  g.add(mesh(slab(.86, .2, 1.5, .1, .06), dark, 0, .25, .1));
  g.add(mesh(slab(.9, .3, .5, .12, .06), dark, 0, -.02, -1.02));
  g.add(mesh(slab(.66, .22, .3, .1, .04), dark, 0, .04, 1.1));
  for (let i = 0; i < 4; i++) g.add(mesh(new T.BoxGeometry(.06, .05, .03), new T.MeshBasicMaterial({ color: 0x7dffa8 }), -.15 + i * .1, .03, 1.25));
  for (const sx of [-1, 1]) g.add(mesh(new T.SphereGeometry(.09, 12, 10), std(0x07090a, .1, .2), sx * .28, .03, -1.27));
  g.add(mesh(slab(.5, .05, .05, .02, .01), new T.MeshBasicMaterial({ color: ORANGE }), 0, .28, 1.02));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const end = new T.Vector3(sx * 1.75, sz < 0 ? .12 : .3, sz * 1.5), from = new T.Vector3(sx * .5, 0, sz * .7);
    const arm = mesh(new T.CylinderGeometry(.085, .12, from.distanceTo(end), 10), shell);
    arm.position.copy(from).lerp(end, .5); arm.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.clone().sub(from).normalize());
    g.add(arm, mesh(new T.CylinderGeometry(.17, .19, .36, 18), dark, end.x, end.y + .06, end.z));
    g.add(mesh(new T.CylinderGeometry(.045, .03, .42, 8), dark, end.x, end.y - .3, end.z));
    const lamp = mesh(new T.SphereGeometry(.05, 8, 8), new T.MeshBasicMaterial({ color: sz < 0 ? 0xff2b1c : 0x3dff7c }), end.x, end.y - .15, end.z + sz * .17);
    g.add(lamp);
    const prop = new T.Group(); prop.position.set(end.x, end.y + .28, end.z);
    for (let b = 0; b < 2; b++) {
      const blade = mesh(slab(1.02, .1, .02, .04, .008), dark, b ? -.5 : .5, 0, 0);
      blade.rotation.x = -Math.PI / 2 + (b ? -.16 : .16); prop.add(blade);
    }
    const blur = mesh(new T.CircleGeometry(1.05, 40), new T.MeshBasicMaterial({ color: 0x15191c, transparent: true, opacity: .13, side: T.DoubleSide, depthWrite: false }));
    blur.rotation.x = -Math.PI / 2; prop.add(blur); prop.userData.dir = sx * sz;
    props.push(prop); g.add(prop);
  }
  const gimbal = new T.Group(); gimbal.position.set(0, -.34, -.95);
  gimbal.add(mesh(slab(.1, .34, .1, .03, .02), dark, .27, .06, .02), mesh(slab(.42, .36, .4, .09, .04), dark));
  const lens = mesh(new T.CylinderGeometry(.14, .14, .1, 24), std(0x0a0c0e, .15, .6), 0, 0, -.23); lens.rotation.x = Math.PI / 2;
  const glass = mesh(new T.CircleGeometry(.1, 24), std(0x27406a, .05, .9), 0, 0, -.285); glass.rotation.y = Math.PI;
  gimbal.add(lens, glass); g.add(gimbal);
  g.userData = { props, gimbal };
  return g;
}

/* 3D prints are made of stacked lines of plastic. This adds them: a fine ridge every layer, and the odd uneven one. */
export function printed(mat, per = 30, depth = .2) {
  mat.userData.surface = `{ float ly=vO.y*${per.toFixed(1)}; float fw=fwidth(ly); float id=floor(ly); float f=fract(ly)-.5; float keep=1.-smoothstep(.25,.85,fw); float odd=hash(vec2(id,3.))-.5;
    vec3 ax=normalize(vUp); vec3 tg=ax-normal*dot(ax,normal); normal=normalize(normal+tg*(f*1.5+odd*.25)*${depth.toFixed(2)}*keep); diffuseColor.rgb*=1.-.16*keep*smoothstep(.3,.5,abs(f))+odd*.05*keep; roughnessFactor=clamp(roughnessFactor+odd*.12*keep,.2,1.); }`;
  return mat;
}
/* The same for things above the water, which do not go through the lake's own shader. */
export function inAir(mat) {
  const key = 'air' + (mat.userData.surface || ''); mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vW,vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vO=position; vUp=normalMatrix*vec3(0.,1.,0.); vW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vW,vUp; ${NOISE}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${mat.userData.surface || ''}`);
  }; return mat;
}
/* Painted steel that has stood in a lake: streaks, chips, and a green line where the water laps. */
export const WEATHER = `{ float st=noise(vec2(vW.x*2.6,vW.y*.35))*.6+noise(vec2(vW.x*9.,vW.y*.9))*.4; float gr=noise(vW.xy*6.)*.5+noise(vW.xy*17.)*.5; float line=vW.y+.3*noise(vec2(vW.x*1.7,3.))-.15;
  diffuseColor.rgb*=.86+.2*gr-.16*smoothstep(.55,.95,st); float alg=smoothstep(1.05,.05,line+.5*(st-.5)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.075,.03)*(.6+gr),alg*.82);
  float chip=smoothstep(.80,.84,noise(vW.xy*3.1+40.)*.72+gr*.28+.1*alg); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.055,.03),chip*.8); roughnessFactor=mix(roughnessFactor,.95,max(alg,chip)); normal=normalize(normal+vec3(dFdx(gr),dFdy(gr),0.)*-.35); }`;
const foam = mat => { mat.userData.surface = '{ float g=noise(vO.xz*26.+vO.y*19.)+.6*noise(vO.zy*47.); diffuseColor.rgb*=.78+.26*g; normal=normalize(normal+vec3(dFdx(g),dFdy(g),0.)*-.5); }'; return mat; };

/* ---------- the bust: assets/scene/bust.bin, sculpted from my profile photo ---------- */
export function bust(buffer, carving) {
  const len = new DataView(buffer).getUint32(0, true), parts = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len))), base = 4 + len, g = new T.Group(), head = new T.Group(), made = {};
  for (const p of parts) {
    const geo = new T.BufferGeometry(), raw = new Int16Array(buffer.slice(base + p.p, base + p.p + p.verts * 6)); geo.setAttribute('position', new T.BufferAttribute(Float32Array.from(raw, v => v / 1000), 3));
    if (p.c !== undefined) { const c = new Uint8Array(buffer.slice(base + p.c, base + p.c + p.verts * 3)), lin = new Float32Array(c.length); for (let i = 0; i < c.length; i++) lin[i] = (c[i] / 255) ** 2.2; geo.setAttribute('color', new T.BufferAttribute(lin, 3)); }
    if (p.grids) { // rows of points wrapped round, with a point to close each end
      const idx = []; let o = 0; for (const [a, b] of p.grids) { const from = idx.length;
        for (let j = 0; j < a - 1; j++) for (let i = 0; i < b; i++) { const n = (i + 1) % b, A = o + j * b + i, B = o + j * b + n, C = A + b, D = B + b; idx.push(A, B, C, B, D, C); }
        for (let i = 0; i < b; i++) { const n = (i + 1) % b; idx.push(o + n, o + i, o + a * b, o + (a - 1) * b + i, o + (a - 1) * b + n, o + a * b + 1); } for (let i = from; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; o += a * b + 2;
      } geo.setIndex(idx);
    } else geo.setIndex(new T.BufferAttribute(new Uint16Array(buffer.slice(base + p.i, base + p.i + p.index * 2)), 1));
    geo.computeVertexNormals(); made[p.name] = geo;
  }
  // Marble that has been under water for a while. The fine carving comes from a picture of slopes (red, green) and hollows
  // (blue), laid over the front of the statue in the frame of the photo it was measured from.
  const marble = (carved, colors) => {
    const m = std(0xffffff, .58, 0, { vertexColors: colors, envMapIntensity: .9 }); m.userData.uniforms = { tS: { value: carving } }; m.userData.pars = 'uniform sampler2D tS;';
    m.userData.surface = `{ vec3 up=normalize(vUp), rt=normalize(vRt), fw=normalize(cross(rt,up)); vec2 q=vec2(262.+vO.x*10.,380.-vO.y*10.)/512.; float front=${carved ? 'smoothstep(.1,.5,dot(normal,fw))*smoothstep(.01,.2,q.x)*smoothstep(.99,.8,q.x)*step(q.y,.995)*step(0.,q.y)' : '0.'};
      vec3 s=texture2D(tS,vec2(q.x,1.-q.y)).rgb; vec2 sl=s.rg*2.-1.; vec3 cut=rt*sl.x+up*sl.y+fw*sqrt(max(.02,1.-dot(sl,sl))); normal=normalize(mix(normal,cut,front)); float hollow=mix(.5,1.-s.b,front);
      vec2 k=vec2(vO.x+vO.z*.7,vO.y-vO.z*.45); float a=noise(k*.33+4.)*.6+noise(k*.71)*.4, b=noise(k*1.7+9.)*.55+noise(k.yx*3.9)*.45, c=noise(k*8.3)*.6+noise(k.yx*17.)*.4; float vein=pow(1.-abs(noise(vO.xy*.42+vec2(b*.7,a*1.3)+vO.z*.3)*2.-1.),14.);
      vec3 st=vec3(.62,.605,.56)*(.9+.12*a+.1*c); st=mix(st,vec3(.36,.36,.34),vein*.3); st*=mix(.3,1.12,smoothstep(.2,.64,hollow));
      vec3 wn=inverseTransformDirection(normal,viewMatrix); float damp=smoothstep(.56,.95,a*.42+b*.38+(.5-hollow)*1.1+smoothstep(4.,-22.,vO.y)*.36); st=mix(st,vec3(.13,.16,.085)*(.75+.5*c),damp*.6);
      st=mix(st,vec3(.33,.31,.23),smoothstep(.62,1.,wn.y)*(.25+.5*b)*.6); diffuseColor.rgb=st; roughnessFactor=mix(.5,.95,clamp(damp+vein*.2,0.,1.)); }`;
    return m;
  };
  const stone = marble(true, false), pale = marble(false, false);
  const skin = stone, suit = stone;
  const glass = new T.MeshStandardMaterial({ color: 0x0c1416, roughness: .04, metalness: 0, transparent: true, opacity: .09, envMapIntensity: 1.6, side: T.DoubleSide, depthWrite: false });
  head.add(new T.Mesh(made.head, skin), Object.assign(new T.Mesh(made.glasses, std(0x08090a, .16, 0, { side: T.DoubleSide, envMapIntensity: 1.6 })), { noShadow: true }), new T.Mesh(made.lens, glass)); const body = new T.Mesh(made.body, suit);
  const pivot = new T.Group(); pivot.position.set(0, 4, -2); head.position.set(0, -4, 2); pivot.add(head); g.add(pivot, body); g.userData.head = pivot;
  // A turned foot and a square block to stand on.
  const foot = new T.LatheGeometry([[0, 0], [5.4, 0], [5.4, .8], [4.6, 1.2], [3.4, 2.4], [3.1, 3.6], [3.6, 4.6], [5.2, 5.4], [5.4, 6]].map(([x, y]) => new T.Vector2(x, y)), 48);
  g.add(mesh(foot, pale, 0, -18.2, .6), mesh(slab(14, 15, 12, .3, .25), pale, 0, -25.7, .6)); return g;
}

/* ---------- ROV: assets/scene/rov-hull.bin, made from the STL files in aquabots-rov-hull ---------- */
export function rov(buffer) {
  const len = new DataView(buffer).getUint32(0, true), parts = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len)));
  const mats = { frame: printed(std(0xf04a12, .46)), pods: printed(std(0x1b2329, .5)), skid: printed(std(0xdedbd0, .52)), noodle: foam(std(0xf2a200, .95)) };
  const g = new T.Group(), body = new T.Group(), base = 4 + len, size = 5.6 / 32200; // stored in 0.01 mm; 322 mm long
  for (const p of parts) {
    const geo = new T.BufferGeometry(), raw = new Int16Array(buffer.slice(base + p.p, base + p.p + p.verts * 6));
    geo.setAttribute('position', new T.BufferAttribute(Float32Array.from(raw), 3));
    geo.setAttribute('normal', new T.BufferAttribute(new Int8Array(buffer.slice(base + p.n, base + p.n + p.verts * 3)), 3, true));
    geo.setIndex(new T.BufferAttribute(new Uint16Array(buffer.slice(base + p.i, base + p.i + p.index * 2)), 1));
    geo.scale(size, size, size);
    body.add(new T.Mesh(geo, mats[p.name]));
  }
  g.add(body);
  const u = 100 * size, props = [];
  // A propeller inside each of the four motor holders (left, right: push; front, rear: lift).
  for (const [x, y, z, up] of [[90, 0, -100, 0], [-90, 0, -100, 0], [0, -98, 100, 1], [0, -98, -100, 1]]) {
    const p = new T.Group(); p.position.set(x * u, y * u, z * u);
    for (let i = 0; i < 3; i++) { const b = mesh(slab(.46, .17, .03, .06, .01), std(0xcfd6da, .4)); b.position.x = .25; b.rotation.x = .6; const h = new T.Group(); h.rotation.z = i * 2.094; h.add(b); p.add(h); }
    if (up) p.rotation.x = Math.PI / 2;
    props.push(p); g.add(p);
  }
  // Two lamps and a camera at the nose.
  const lamps = [], glow = new T.MeshBasicMaterial({ color: new T.Color(3, 2.8, 2.3) });
  for (const sx of [-1, 1]) {
    const can = mesh(new T.CylinderGeometry(.2, .16, .36, 18), std(0x1c2329, .35, .5), sx * .62, .62, -2.25); can.rotation.x = Math.PI / 2;
    const face = mesh(new T.CircleGeometry(.16, 20), glow, sx * .62, .62, -2.44); face.rotation.y = Math.PI;
    g.add(can, face); lamps.push(face);
  }
  g.userData = { props, lamps, glow };
  return g;
}

/* ---------- things on the lake bed ---------- */
export function television() {
  const g = new T.Group(), W = 9.6, H = 5.4;
  g.add(mesh(slab(W + .3, H + .3, .3, .1, .04), std(0x14181b, .35, .4), 0, H / 2 + .9, 0));
  const shots = ['tv-home.jpg', 'ha-tv-app.jpg', 'arc-volume.jpg', 'jellyfin-custom-tv.jpg'].map(f => picture('assets/thumbs/' + f, W / H));
  const screen = mesh(screenGeo(W, H, .05), lit(shots[0], 1.05), 0, H / 2 + .9, .17); g.add(screen);
  for (const sx of [-1, 1]) { const l = mesh(slab(.16, 1, 1.6, .05, .03), std(0x14181b, .4, .4), sx * 3.1, .42, .1); l.rotation.z = sx * .28; g.add(l); }
  g.add(mesh(slab(7.4, .55, .7, .2, .06), std(0x1c2125, .8), 0, .34, 1.5)); // the soundbar
  const bars = [];
  for (let i = 0; i < 5; i++) { const b = mesh(new T.BoxGeometry(.14, .07, .02), new T.MeshBasicMaterial({ color: ORANGE }), 2.5 + i * .22, .34, 1.87); bars.push(b); g.add(b); }
  g.rotation.z = .05;
  let now = 0;
  g.userData.tick = t => {
    const n = Math.floor(t / 3.2) % shots.length;
    if (n !== now && shots[n].image) { now = n; screen.material.map = shots[n]; }
    bars.forEach((b, i) => { b.visible = i <= 2 + Math.round(Math.sin(t * .9) * 2); });
  };
  return g;
}

export function watch() {
  const g = new T.Group(), strap = std(0x15191c, .8), metal = std(0x8d969b, .28, .9), black = new T.Color(0x000000);
  // Real screens: the watch ones are from the app's repo, the iPhone ones were drawn by the app's own code with sample data.
  const reel = (names, aspect) => { const maps = names.map(n => picture('assets/app/' + n + '.webp', aspect)); const mat = lit(maps[0], 1.15); let now = 0; return { mat, maps, tick(t, every, shift = 0) { const n = Math.floor(t / every + shift) % maps.length; if (n !== now && maps[n].image) { now = n; mat.map = maps[n]; } } }; };
  const onWatch = reel(['watch-home', 'watch-launchers', 'watch-face-rotor', 'watch-music', 'watch-face-nixie', 'watch-find'], 1), onPhone = reel(['iphone-watch', 'iphone-health', 'iphone-faces'], .46);
  const w = new T.Group();
  const can = mesh(new T.CylinderGeometry(1.7, 1.62, .62, 56), metal); can.rotation.x = Math.PI / 2; w.add(can);
  w.add(mesh(new T.TorusGeometry(1.56, .1, 12, 64), std(0x2a3136, .3, .8), 0, 0, .33));
  w.add(mesh(new T.CircleGeometry(1.5, 56), onWatch.mat, 0, 0, .34), mesh(new T.RingGeometry(1.47, 1.56, 64), new T.MeshBasicMaterial({ color: black }), 0, 0, .345));
  for (const y of [-.45, .45]) { const b = mesh(slab(.24, .5, .28, .08, .03), metal, 1.72, y, 0); w.add(b); }
  for (const s of [-1, 1]) { // the strap curves away behind the face
    const shape = new T.CatmullRomCurve3([[0, 1.5, -.05], [0, 2.3, -.35], [0, 3, -1.1], [0, 3.1, -2.1], [0, 2.5, -2.9]].map(([a, b, c]) => new T.Vector3(a, b * s, c)));
    const geo = new T.PlaneGeometry(1.9, 1, 1, 26), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const q = shape.getPoint(.5 - p.getY(i)); p.setXYZ(i, p.getX(i) * (1 - (.5 - p.getY(i)) * .22), q.y, q.z); }
    geo.computeVertexNormals(); const m = new T.Mesh(geo, strap.clone()); m.material.side = T.DoubleSide; w.add(m);
  }
  w.position.set(-2, 3.1, .6); w.rotation.set(-.12, .32, .1); g.add(w);
  const ph = new T.Group(), pw = 2.9, phh = 6;
  ph.add(mesh(slab(pw, phh, .32, .48, .07), std(0x37444d, .3, .7)));
  const glass = mesh(screenGeo(pw - .1, phh - .1, .44), std(0x000000, .08), 0, 0, .165), view = mesh(screenGeo(2.7, 5.87, .36), onPhone.mat, 0, 0, .172), island = mesh(slab(.66, .18, .01, .085, .002), new T.MeshBasicMaterial({ color: black }), 0, 2.72, .176);
  ph.add(glass, view, island); for (const [x, y, h] of [[-1.5, 1.5, .4], [-1.5, .85, .62], [1.5, 1.1, .9]]) ph.add(mesh(slab(.06, h, .12, .02, .01), metal, x, y, 0));
  ph.position.set(2.4, 3.05, -.4); ph.rotation.set(-.16, -.3, -.09); g.add(ph);
  // little pulses that run from the watch to the phone
  const dots = [], a = new T.Vector3(-.4, 3.7, 1), b = new T.Vector3(1.4, 3.9, .3);
  for (let i = 0; i < 4; i++) { const d = mesh(new T.SphereGeometry(.07, 10, 8), new T.MeshBasicMaterial({ color: ORANGE })); dots.push(d); g.add(d); }
  g.userData.maps = [...onWatch.maps, ...onPhone.maps]; g.userData.tick = t => { onWatch.tick(t, 2.6); onPhone.tick(t, 4.2); dots.forEach((d, i) => { const k = (t * .35 + i / 4) % 1; d.position.lerpVectors(a, b, k); d.position.y += Math.sin(k * Math.PI) * .7; d.scale.setScalar(Math.sin(k * Math.PI)); }); };
  return g;
}

/* 36 containers, so twelve drives with three green lights each. */
export function server() {
  const g = new T.Group(), W = 4.6, H = 7.4, D = 3.6, steel = std(0x2b343a, .5, .5), blink = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(slab(.26, H, .26, .04, .03), steel, sx * W / 2, H / 2, sz * D / 2));
  g.add(mesh(slab(W + .3, .2, D + .3, .05, .03), steel, 0, H, 0), mesh(slab(W + .3, .2, D + .3, .05, .03), steel, 0, .1, 0));
  const tray = slab(W - .2, .47, D - .3, .05, .03), handle = new T.BoxGeometry(.9, .07, .09);
  for (let i = 0; i < 12; i++) {
    const y = .52 + i * .565;
    g.add(mesh(tray, std(i % 3 ? 0x3d484f : 0x4a565e, .5, .35), 0, y, i === 7 ? .5 : 0), mesh(handle, std(0x8c989f, .3, .7), -1.45, y, D / 2 - .08 + (i === 7 ? .5 : 0)));
    const z = D / 2 - .1 + (i === 7 ? .5 : 0), act = mesh(new T.BoxGeometry(.5, .05, .05), new T.MeshBasicMaterial({ color: ORANGE }), .5, y, z); blink.push(act); g.add(act);
    for (const x of [1.15, 1.45, 1.75]) g.add(mesh(new T.BoxGeometry(.15, .11, .05), new T.MeshBasicMaterial({ color: 0x66ff9a }), x, y, z));
  }
  const cable = new T.CatmullRomCurve3([[2.2, 6.8, -1], [3.6, 6, -.4], [3.2, 3, .6], [4.2, .8, 1.4], [6.5, .1, 2.6]].map(p => new T.Vector3(...p)));
  g.add(new T.Mesh(new T.TubeGeometry(cable, 50, .08, 8), std(0x2f7fd0, .6)));
  g.rotation.set(0, -.42, .06);
  g.userData.tick = t => blink.forEach((l, i) => { l.visible = Math.sin(t * (5 + i * 1.4) + i * i * 4) > .1; });
  return g;
}

export function laptop() {
  const g = new T.Group(), metal = std(0xaab3b7, .32, .8), W = 7.6, D = 5;
  const base = mesh(slab(W, D, .28, .3, .06), metal, 0, .2, 0); base.rotation.x = -Math.PI / 2; g.add(base);
  const keys = new T.InstancedMesh(slab(.44, .36, .06, .06, .015), std(0x171c20, .7), 65), m = new T.Matrix4(), q = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)), one = new T.Vector3(1, 1, 1);
  for (let i = 0; i < 65; i++) keys.setMatrixAt(i, m.compose(new T.Vector3((i % 13 - 6) * .52, .36, Math.floor(i / 13) * .45 - 1.7), q, one));
  g.add(keys);
  const pad = mesh(new T.PlaneGeometry(2.5, 1.35), std(0x98a1a6, .25, .7), 0, .345, 1.45); pad.rotation.x = -Math.PI / 2; g.add(pad);
  const lid = new T.Group(); lid.position.set(0, .3, -D / 2); lid.rotation.x = -.3;
  lid.add(mesh(slab(W, D - .1, .18, .3, .05), metal, 0, D / 2, 0), mesh(screenGeo(W - .2, D - .3, .22), std(0x05070a, .2), 0, D / 2, .1));
  lid.add(mesh(screenGeo(W - .5, (W - .5) * .625, .08), lit(picture('assets/thumbs/liquid-os.png', 1.6), 1.05), 0, D / 2 + .02, .11)); g.add(lid);
  g.position.y = .75; g.rotation.set(.2, .3, -.04); const wrap = new T.Group(); wrap.add(g);
  return wrap;
}

/* The Floppy Run mascot, one cube for every pixel of the sprite from the game. */
let sprite = null; export const loadMascot = data => { sprite = data; };
export function floppy() {
  const g = new T.Group(), size = .158, parts = { body: [], left: [], right: [], legs: [] };
  for (const [x, y, k, disk] of sprite.cells) (disk ? parts.body : y < 15 && Math.abs(x) < 16 ? parts.legs : x < 0 ? parts.left : parts.right).push([x, y, k]);
  const colour = sprite.pal.map(([r, g, b]) => new T.Color().setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace)), cube = new T.BoxGeometry(1, 1, 1), m = new T.Matrix4(), joints = {};
  for (const [name, cells] of Object.entries(parts)) {
    const mat = std(0xffffff, name === 'body' ? .5 : .92), im = new T.InstancedMesh(cube, mat, cells.length), at = { body: [0, 0], legs: [0, 0], left: [-16, 28], right: [16, 27] }[name], joint = new T.Group();
    cells.forEach(([x, y, k], i) => {
      const [r, gr, b] = sprite.pal[k], dark = Math.max(r, gr, b) < 40, metal = Math.min(r, gr, b) > 150; let d = name === 'body' ? 8 : name === 'legs' ? (y < 7 ? 7.6 : 2) : 3.2, z = name === 'legs' && y < 7 ? 1 : 0;
      if (name === 'body') d += dark ? 1.5 : metal ? .9 : 0; // outline, eyes and smile stand proud, and so does the metal shutter
      im.setMatrixAt(i, m.makeScale(.985, .985, d).setPosition(x - at[0], y - at[1], z)); im.setColorAt(i, colour[k]);
    });
    joint.position.set(at[0] * size, at[1] * size, 0); joint.scale.setScalar(size); joint.add(im); g.add(joint); joints[name] = joint;
  }
  const wrap = new T.Group(); g.rotation.y = .2; wrap.add(g);
  wrap.userData.tick = t => { // he runs on the spot, slowly, the way you would under water
    const s = Math.sin(t * 2.1); joints.left.rotation.set(s * .5, 0, -.05 + .07 * Math.sin(t * 1.3)); joints.right.rotation.set(-s * .5, 0, .05 - .07 * Math.sin(t * 1.3)); joints.body.position.y = Math.abs(s) * .1; joints.left.position.y = 28 * size + joints.body.position.y; joints.right.position.y = 27 * size + joints.body.position.y; g.rotation.z = Math.sin(t * 1.05) * .035; g.rotation.y = .2 + Math.sin(t * .5) * .12;
  };
  return wrap;
}
