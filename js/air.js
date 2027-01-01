/* Above the water: Rotorua from LINZ aerial photos and laser heights, under photographed skies. */
import * as T from '../assets/vendor/three.js';

const M = 12;          // metres to one unit across the ground
const UP = 8;          // metres to one unit of height: hills are drawn half as tall again as life, so they read from lake level
const SPAN = 26000;    // metres across the square of land
const HOME = [280 / 432, 200 / 432]; // the origin, out on the water east of Mokoia Island
const MOKOIA = [475 / 864, 413 / 864], ISLE = 2300;
const TURN = Math.atan2(390, 148) + Math.PI; // turns the view so Mokoia and Ngongotahā are straight ahead

/* Height of the sun over Rotorua in degrees. Good to about a degree. */
export function sunHeight(date) {
  const r = Math.PI / 180, lat = -38.136 * r, lon = 176.25, d = date.getTime() / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * r;
  const L = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const ha = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * r - ra;
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha)) / r;
}
export const skyFor = date => { const h = sunHeight(date); return h > 26 ? 'day' : h > 5 ? 'late' : h > -7 ? 'sunset' : 'night'; };

/* One entry per photographed sky. az is the sun's bearing from straight ahead, to the right. */
export const SKIES = {
  day:    { az: 150, el: 47, sun: '#fff1de', power: 2.5, amb: .95, haze: '#8f9fb4', deep: '#0b3038', land: 1.0, lake: '#2c6f76', day: 1, ibl: 1.15 },
  late:   { az: 36, el: 13, sun: '#ffdf9f', power: 2.5, amb: 1.0, haze: '#c3ccbe', deep: '#0d2f36', land: .92, lake: '#2b686a', day: .88, ibl: 1.1 },
  sunset: { az: 9, el: 5, sun: '#ffb169', power: 1.9, amb: .85, haze: '#cfa98a', deep: '#122934', land: .62, lake: '#2a5258', day: .58, ibl: .95, gain: .8 },
  night:  { az: -38, el: 42, sun: '#a9bcd8', power: .28, amb: .22, haze: '#1a2533', deep: '#03090e', land: .2, lake: '#0c2428', day: .13, ibl: 1.5, gain: .8 },
};
const bearing = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

const loader = new T.TextureLoader();
export const texture = (src, { srgb = true, repeat = true, aniso = 8 } = {}) => loader.loadAsync('assets/scene/' + src).then(t => {
  if (srgb) t.colorSpace = T.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso; return t;
});

/* Heights are stored as 16 bits over the red and green of a lossless picture. */
async function heights(src) {
  const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error(src)); img.src = 'assets/scene/' + src; });
  const c = document.createElement('canvas'), n = c.width = c.height = img.width, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, n, n).data, h = new Float32Array(n * n); for (let i = 0; i < h.length; i++) h[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 100 - 50; return { h, n };
}
/* A square sheet of ground from a height map. */
function sheet({ h, n }, step, size, ox, oz, lower) {
  const m = Math.floor((n - 1) / step) + 1, pos = new Float32Array(m * m * 3), uv = new Float32Array(m * m * 2), idx = new Uint32Array((m - 1) ** 2 * 6); let k = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const a = j * m + i, u = i * step / (n - 1), v = j * step / (n - 1), y = h[j * step * n + i * step];
    pos.set([(u - ox) * size / M, (lower && lower(u, v) ? -6 : y) / UP, (v - oz) * size / M], a * 3); uv.set([u, 1 - v], a * 2);
    if (i < m - 1 && j < m - 1) { idx.set([a, a + m, a + 1, a + 1, a + m, a + m + 1], k); k += 6; }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(idx, 1)); g.computeVertexNormals(); return g;
}

export const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`;

export async function air({ gl, small, waves }) {
  const [land, isle, landMap, isleMap] = await Promise.all([heights('land.webp'), heights('mokoia-h.webp'), texture(small ? 'land-2k.webp' : 'land-4k.webp', { repeat: false, aniso: 16 }), texture('mokoia.webp', { repeat: false, aniso: 16 })]);
  const scene = new T.Scene(), world = new T.Group(); world.rotation.y = TURN; scene.add(world); scene.fog = new T.Fog(0xffffff, 120, 2300);
  const sun = new T.DirectionalLight(0xffffff, 3), amb = new T.HemisphereLight(0xffffff, 0x3a4438, 1); scene.add(sun, sun.target, amb);
  sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 26, bottom: -12, near: 1, far: 160 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; sun.target.position.set(0, 2, -34);

  /* the land, with Mokoia cut out of it and put back from a sharper photo */
  const groundMat = map => {
    const m = new T.MeshLambertMaterial({ map }); m.onBeforeCompile = s => { // grain between the pixels of the photo, so slopes near the camera do not smear
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL; ${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
        float nearer=smoothstep(420.,40.,distance(cameraPosition,vL)); float tr=noise(vL.xz*1.35+vL.y*1.7)*.6+noise(vL.xz*3.7-vL.y*3.1)*.4; diffuseColor.rgb*=mix(1.,.45+tr*1.15,nearer*.75);`);
    }; return m;
  };
  const near = (u, v) => Math.hypot(u - MOKOIA[0] - .001, v - MOKOIA[1]) * SPAN < 1020, landGeo = sheet(land, small ? 3 : 2, SPAN, HOME[0], HOME[1], near), farGeo = sheet(land, 6, SPAN, HOME[0], HOME[1], near), landMat = groundMat(landMap), isleMat = groundMat(isleMap);
  const shore = new T.Mesh(landGeo, landMat), shoreMirror = new T.Mesh(farGeo, landMat); world.add(shore, shoreMirror); shoreMirror.visible = false;
  const place = [(MOKOIA[0] - HOME[0]) * SPAN / M, (MOKOIA[1] - HOME[1]) * SPAN / M], isleGeo = sheet(isle, small ? 4 : 2, ISLE, .5, .5); isleGeo.translate(place[0], 0, place[1]); world.add(new T.Mesh(isleGeo, isleMat));

  /* street lights where the photo shows the town */
  const pts = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26000; i++) {
    const u = rnd(), v = rnd(), x = Math.round(u * (land.n - 1)), y = Math.round(v * (land.n - 1)), h = land.h[y * land.n + x]; if (h < .5 || h > 75) continue;
    const town = Math.max(0, 1 - Math.hypot(u - .475, (v - .745) * 1.1) / .13) + Math.max(0, 1 - Math.hypot(u - .31, v - .5) / .05) * .7;
    if (rnd() < town * 1.3 + (h < 14 ? .03 : .004)) pts.push((u - HOME[0]) * SPAN / M, h / UP + .8, (v - HOME[1]) * SPAN / M);
  }
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const lampMat = new T.PointsMaterial({ color: new T.Color(2.6, 1.7, .75), size: 1.7, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }), lamps = new T.Points(lg, lampMat); world.add(lamps);

  /* sky: a sharp panel for the part the camera sees, a soft dome for the rest */
  const sky = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { panel: { value: null }, dome: { value: null }, sun: { value: new T.Vector3() }, glow: { value: new T.Color() }, disc: { value: 0 }, gain: { value: 1 }, haze: { value: new T.Color() } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `varying vec3 d; uniform sampler2D panel,dome; uniform vec3 sun,glow,haze; uniform float disc,gain;
      void main(){ vec3 v=normalize(d); float az=degrees(atan(v.x,-v.z)), el=degrees(asin(clamp(v.y,-1.,1.)));
        vec3 c=texture2D(dome,vec2(az/360.+.5,clamp(el/90.,.004,.996))).rgb; float k=smoothstep(61.,55.,abs(az))*smoothstep(51.,46.,el);
        if(k>0.) c=mix(c,texture2D(panel,vec2((az+62.)/124.,clamp((el+2.)/54.,.002,.998))).rgb,k);
        c*=gain; float s=max(dot(v,sun),0.); c+=glow*disc*(pow(s,900.)*1.6+pow(s,60.)*.16); c=mix(c,haze,smoothstep(5.5,-.5,el)*.55);
        gl_FragColor=vec4(c,1.); }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(2600, 48, 32), sky); dome.frustumCulled = false; scene.add(dome);

  /* the lake, mirroring everything above it */
  const mirror = new T.WebGLRenderTarget(small ? 512 : 1024, small ? 512 : 768, { type: T.HalfFloatType });
  const wet = new T.ShaderMaterial({
    uniforms: { mir: { value: mirror.texture }, wav: { value: waves }, mat: { value: new T.Matrix4() }, deep: { value: new T.Color() }, haze: { value: new T.Color() }, glow: { value: new T.Color() }, sun: sky.uniforms.sun, t: { value: 0 }, power: { value: 1 } },
    vertexShader: 'uniform mat4 mat; varying vec4 m; varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; m=mat*p; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `uniform sampler2D mir,wav; uniform vec3 deep,haze,glow,sun; uniform float t,power; varying vec4 m; varying vec3 w;
      vec2 W(vec2 p,vec2 s){ return texture2D(wav,p+s*t).rg-.5; }
      void main(){ vec3 V=cameraPosition-w; float d=length(V); V/=d; vec2 p=w.xz;
        vec2 fine=W(p*.095,vec2(.021,.013))+W(p.yx*.061+.3,vec2(-.013,.019)), mid=W(p*.019,vec2(.0052,.0031))+W(p.yx*.013,vec2(-.004,.0045)), big=W(p*.0031,vec2(.0009,.0007));
        float gust=.45+.9*smoothstep(-.12,.16,W(p*.0013+.4,vec2(.0006,.0004)).x);
        vec2 r=(fine*mix(.2,.03,smoothstep(8.,200.,d))+mid*mix(.2,.085,smoothstep(40.,500.,d))+big*.12)*gust; vec3 n=normalize(vec3(r.x,1.,r.y));
        float cosv=max(dot(n,V),0.02), F=.02+.98*pow(1.-cosv,5.);
        vec2 uv=m.xy/m.w; uv+=r*vec2(.16,.5)*mix(1.,.28,smoothstep(20.,400.,d)); vec3 R=texture2D(mir,clamp(uv,.003,.997)).rgb;
        R=mix(R,texture2D(mir,clamp(uv+vec2(0.,abs(r.y)*.35+.012),.003,.997)).rgb,.45); // wave faces smear the image upward
        vec3 c=deep*(.75+.5*max(dot(n,sun),0.)*power*.4)+deep*vec3(.5,1.1,.9)*pow(max(dot(-V,sun)*.5+.5,0.),4.)*.5;
        c=mix(c,R,clamp(F*1.04,0.,.97)); vec3 H=normalize(V+sun); float spec=pow(max(dot(n,H),0.),mix(900.,260.,smoothstep(10.,300.,d)));
        c+=glow*spec*power*mix(5.,2.,smoothstep(10.,400.,d)); c=mix(c,haze,smoothstep(300.,2200.,d)*.72); gl_FragColor=vec4(c,1.); }`,
  });
  const lake = new T.Mesh(new T.PlaneGeometry(5200, 5200), wet); lake.rotation.x = -Math.PI / 2; scene.add(lake);
  const mcam = new T.PerspectiveCamera(), bias = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), flip = new T.Matrix4().makeScale(1, -1, 1); mcam.matrixAutoUpdate = mcam.matrixWorldAutoUpdate = false;

  const pmrem = new T.PMREMGenerator(gl), cache = {};
  async function load(name) {
    if (cache[name]) return cache[name]; const k = SKIES[name], [panel, half] = await Promise.all([texture(`sky-${name}.webp`, { repeat: false }), texture(`dome-${name}.webp`)]); half.wrapT = T.ClampToEdgeWrapping;
    // Light from every direction: the sky above, the lake's own colour below.
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#' + new T.Color(k.deep).lerp(new T.Color(k.haze), .28).getHexString(); x.fillRect(0, 0, 1024, 512); x.drawImage(half.image, 0, 0, 1024, 256);
    const eq = new T.CanvasTexture(c); eq.colorSpace = T.SRGBColorSpace; eq.mapping = T.EquirectangularReflectionMapping; const env = pmrem.fromEquirectangular(eq).texture; eq.dispose();
    return cache[name] = { panel, half, env, ...k };
  }
  return {
    scene, sun, load,
    setSky(k) {
      const d = bearing(k.az, k.el), glow = new T.Color(k.sun), haze = new T.Color(k.haze); sky.uniforms.panel.value = k.panel; sky.uniforms.dome.value = k.half; sky.uniforms.sun.value.copy(d); sky.uniforms.glow.value.copy(glow); sky.uniforms.gain.value = k.gain || 1; sky.uniforms.disc.value = k.el < 20 ? .7 : 0; sky.uniforms.haze.value.copy(haze);
      scene.fog.color.copy(haze); scene.environment = k.env; scene.environmentIntensity = k.ibl; sun.position.copy(d).multiplyScalar(80).add(sun.target.position); sun.color.copy(glow); sun.intensity = k.power; amb.intensity = k.amb; amb.color.copy(haze).lerp(new T.Color(1, 1, 1), .4);
      wet.uniforms.deep.value.set(k.deep); wet.uniforms.haze.value.copy(haze); wet.uniforms.glow.value.copy(glow); wet.uniforms.power.value = k.el < 20 || k.day < .2 ? k.power : k.power * .5; landMat.color.setScalar(k.land); isleMat.color.setScalar(k.land); lamps.visible = k.day < .7; lampMat.opacity = k.day < .2 ? 1 : .55;
    },
    /* Draws the world upside down from under the lake, which is what the surface reflects. */
    reflect(gl, cam) {
      mcam.matrixWorld.copy(flip).multiply(cam.matrixWorld).multiply(flip); mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert();
      mcam.projectionMatrix.copy(flip).multiply(cam.projectionMatrix).multiply(flip); mcam.projectionMatrixInverse.copy(mcam.projectionMatrix).invert();
      wet.uniforms.mat.value.copy(bias).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse);
      lake.visible = shore.visible = false; shoreMirror.visible = true; const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(mirror); gl.clear(); gl.render(scene, mcam); gl.setRenderTarget(null); gl.shadowMap.autoUpdate = auto; lake.visible = shore.visible = true; shoreMirror.visible = false;
    },
    tick(t, cam) { wet.uniforms.t.value = t; dome.position.set(cam.position.x, 0, cam.position.z); lake.position.set(cam.position.x, 0, cam.position.z); },
  };
}
