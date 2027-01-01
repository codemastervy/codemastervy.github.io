/* Below the water: a slope from the shallows to 45 m, with my projects sitting on it. */
import * as T from '../assets/vendor/three.js';
import { NOISE, texture } from './air.js';
import { television, watch, server, laptop, floppy, loadMascot } from './models.js';

/* Water takes the red out of light first, and scatters more of it toward you when you look up.
   This replaces three.js's own fog for everything drawn with FogExp2, which is only this scene. */
const C = T.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n #ifdef FOG_EXP2\n varying vec3 vFogRay;\n #endif\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogDepth=-mvPosition.z;\n #ifdef FOG_EXP2\n vFogRay=mvPosition.xyz*mat3(viewMatrix);\n #endif\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth;\n #ifdef FOG_EXP2\n uniform float fogDensity; varying vec3 vFogRay;
  vec3 murk(vec3 c){ float d=length(vFogRay); vec3 tr=exp(-d*fogDensity*vec3(1.42,.98,.98)); float up=vFogRay.y/max(d,.001); return c*tr+fogColor*(.5+1.05*smoothstep(-.55,.75,up))*(1.-tr); }
 #else\n uniform float fogNear,fogFar;\n #endif\n#endif`;
C.fog_fragment = `#ifdef USE_FOG\n #ifdef FOG_EXP2\n gl_FragColor.rgb=murk(gl_FragColor.rgb);\n #else\n float fogFactor=smoothstep(fogNear,fogFar,vFogDepth); gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor*.86);\n #endif\n#endif`;

const SLOPE = [[40, -10], [0, -11.5], [-30, -13], [-62, -17], [-100, -24], [-138, -31], [-176, -39], [-214, -47], [-262, -60], [-420, -66]];
function slope(z) {
  for (let i = 1; i < SLOPE.length; i++) if (z >= SLOPE[i][0]) { const [a, ya] = SLOPE[i - 1], [b, yb] = SLOPE[i], k = (z - a) / (b - a); return ya + (yb - ya) * (k * k * (3 - 2 * k) * .5 + k * .5); }
  return SLOPE[SLOPE.length - 1][1];
}
export const bed = (x, z) => slope(Math.min(40, z)) + Math.sin(x * .16 + z * .07) * .45 + Math.sin(x * .41 - z * .23) * .16 + Math.max(0, Math.abs(x) - 13) ** 1.35 * .13 * (.7 + .3 * Math.sin(z * .09 + x * .05));

const PLACES = { tv: [3, -62, television], watch: [-3, -100, watch], server: [3, -138, server], laptop: [-3, -176, laptop], floppy: [3, -214, floppy] };
export const DEEP = { x: 0, z: -262 };

export async function water({ gl, small, waves, mascot }) {
  loadMascot(mascot);
  const [caus, stones, stonesN, mud, mudN, rockMap] = await Promise.all([texture('caustics.webp', { srgb: false }), texture('bed-stones.webp'), texture('bed-stones-n.webp', { srgb: false }), texture('bed-mud.webp'), texture('bed-mud-n.webp', { srgb: false }), texture('rock.webp')]);
  const scene = new T.Scene(), fog = new T.FogExp2(0x2b6a63, .03); scene.fog = fog;
  const hemi = new T.HemisphereLight(0xffffff, 0x1b3a3a, 1), down = new T.DirectionalLight(0xffffff, 2); scene.add(hemi, down, down.target);
  down.castShadow = true; down.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); Object.assign(down.shadow.camera, { left: -24, right: 24, top: 26, bottom: -22, near: 1, far: 90 }); down.shadow.bias = -.0008; down.shadow.normalBias = .06; down.shadow.radius = 5;
  const U = { cT: { value: 0 }, cP: { value: 1 }, cTex: { value: caus } };

  /* Sunlight focused by the waves, falling on anything that faces up. */
  function lit(mat, extra) {
    // three.js shares shaders between materials that look alike to it, so say what makes this one different.
    const key = 'lit' + (mat.userData.surface || '') + Object.values(extra || {}).filter(x => typeof x === 'string').join('|'); mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, extra?.uniforms, mat.userData.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vO,vUp,vRt;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vO=position; vUp=normalMatrix*vec3(0.,1.,0.); vRt=normalMatrix*vec3(1.,0.,0.); ${extra?.vertex || ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wp=vec4(transformed,1.);\n #ifdef USE_INSTANCING\n wp=instanceMatrix*wp; vO=wp.xyz;\n #endif\n vW=(modelMatrix*wp).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW,vO,vUp,vRt; uniform float cT,cP; uniform sampler2D cTex; ${NOISE} ${mat.userData.pars || ''} ${extra?.pars || ''}
        float caustics(vec3 p){ vec2 q=p.xz*.062+p.y*vec2(.014,.009); vec2 o=vec2(.016,.011)*cT; float a=texture2D(cTex,q+o).r, b=texture2D(cTex,q*1.13-o.yx+.37).g; float c=min(a,b); return c*c*c*7.; }`)
        .replace('#include <map_fragment>', extra?.color ? extra.color : '#include <map_fragment>')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${mat.userData.surface || ''} ${extra?.normal || ''}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n float upness=max(0.,dot(inverseTransformDirection(normal,viewMatrix),vec3(.18,.95,.2))); reflectedLight.directDiffuse+=diffuseColor.rgb*caustics(vW)*cP*exp(min(0.,vW.y)*.05)*upness*vec3(1.,1.06,.9);`);
      extra?.more?.(s);
    };
    return mat;
  }

  /* lake bed: stones in the shallows giving way to mud */
  const W = 130, L = 400, geo = new T.PlaneGeometry(W, L, small ? 70 : 130, small ? 200 : 400); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -L / 2 + 40);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, bed(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const ground = lit(new T.MeshStandardMaterial({ roughness: .97, envMapIntensity: .5 }), {
    uniforms: { sA: { value: stones }, sN: { value: stonesN }, mA: { value: mud }, mN: { value: mudN } },
    pars: `uniform sampler2D sA,sN,mA,mN; float bm; vec2 bu; `,
    color: `bu=vW.xz*.115; float pat=noise(vW.xz*.13)*.7+noise(vW.xz*.41)*.3; bm=smoothstep(.28,.72,pat*.75+smoothstep(-16.,-46.,vW.y)*.72-.04);
      vec2 b2=mat2(.8,-.6,.6,.8)*bu*.43+.3; vec3 st=mix(texture2D(sA,bu).rgb,texture2D(sA,b2).rgb,.35), mu=mix(texture2D(mA,bu*.8).rgb,texture2D(mA,b2).rgb,.45);
      vec3 silt=vec3(.30,.27,.19); float dust=smoothstep(.35,.8,noise(vW.xz*.7+9.)); diffuseColor.rgb=mix(mix(st*1.25,silt,.25+.3*dust),mix(mu*1.5,silt*.9,.42+.2*dust),bm);`,
    normal: `vec3 tn=mix(texture2D(sN,bu).xyz,texture2D(mN,bu*.8).xyz,bm)*2.-1.; tn.xy*=1.15; normal=normalize((viewMatrix*vec4(normalize(vec3(tn.x,0.,-tn.y)*.9+inverseTransformDirection(normal,viewMatrix)*max(tn.z,.3)),0.)).xyz);`,
  });
  const floorMesh = new T.Mesh(geo, ground); floorMesh.receiveShadow = true; scene.add(floorMesh);

  /* boulders, coloured from a scanned rock on all sides and dusted with silt on top */
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s3 = new T.Vector3();
  const rockMat = lit(new T.MeshStandardMaterial({ roughness: .95, envMapIntensity: .5 }), {
    uniforms: { rA: { value: rockMap } },
    pars: `uniform sampler2D rA; vec3 tri(vec3 p,vec3 n){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(rA,p.zy).rgb*w.x+texture2D(rA,p.xz).rgb*w.y+texture2D(rA,p.xy).rgb*w.z; } float rh;`,
    color: `vec3 gn=normalize(cross(dFdx(vW),dFdy(vW))); vec3 rc=tri(vO*.11,gn); rh=dot(rc,vec3(.33)); float top=smoothstep(.35,.95,gn.y+.35*(noise(vO.xz*2.)-.5)); diffuseColor.rgb=mix(rc*vec3(.62,.6,.5),vec3(.25,.24,.16)*(.7+.5*noise(vO.xz*9.)),top*.72); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.15,.06),smoothstep(.55,.85,noise(vO.xy*1.3+vO.z))*.6);`,
    normal: `vec3 dp1=dFdx(-vViewPosition),dp2=dFdy(-vViewPosition); vec3 r1=cross(dp2,normal),r2=cross(normal,dp1); float dt=dot(dp1,r1); vec3 gr=sign(dt)*(dFdx(rh)*r1+dFdy(rh)*r2)*.42; normal=normalize(abs(dt)*normal-gr);`,
  });
  const kinds = [0, 1, 2].map(k => {
    const g = new T.SphereGeometry(1, 26, 18), r = g.attributes.position;
    for (let i = 0; i < r.count; i++) { v.fromBufferAttribute(r, i); const a = v.x * 2.1 + k * 3, b = v.y * 2.6 - k, c = v.z * 2.3 + k * 5; let d = .84 + .17 * Math.sin(a + b * .6) * Math.cos(c - b * .5) + .07 * Math.sin(a * 2.7 + c * 1.9) + .035 * Math.sin(b * 5.1 - a * 3.3) * Math.cos(c * 4.2); const cut = Math.sin(k * 2 + 1) * v.x + .6 * v.y + Math.cos(k * 2 + 1) * v.z; if (cut > .55) d *= 1 - (cut - .55) * .42; r.setXYZ(i, v.x * d, v.y * d * .78, v.z * d); }
    g.computeVertexNormals(); const im = new T.InstancedMesh(g, rockMat, 90); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im;
  });
  for (let i = 0; i < 270; i++) {
    const side = rnd() < .5 ? -1 : 1, big = rnd() < .28, x = side * (big ? 10 + rnd() * 22 : 5 + rnd() * 24), z = 16 - rnd() * 340, r = big ? 1.2 + rnd() * 3 : .14 + rnd() ** 2 * .8;
    kinds[i % 3].setMatrixAt(Math.floor(i / 3), m.compose(v.set(x, bed(x, z) + r * .12, z), q.setFromEuler(e.set(rnd() * .8, rnd() * 6, rnd() * .6)), s3.set(r, r * (.65 + rnd() * .5), r * (.8 + rnd() * .5))));
  }

  /* lake weed: narrow curling ribbons in clumps */
  const blade = new T.PlaneGeometry(.13, 1, 2, 12); blade.translate(0, .5, 0);
  const weedMat = lit(new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide, roughness: .7, envMapIntensity: .4 }), {
    color: `float wy=vH; diffuseColor.rgb=mix(vec3(.05,.07,.02),mix(vec3(.16,.24,.06),vec3(.30,.27,.09),noise(vW.xz*3.)),wy);`, pars: 'varying float vH;',
    vertex: `vec3 root=instanceMatrix[3].xyz; float h=position.y; vH=h; float ph=root.x*1.7+root.z*2.3; transformed.x*=(1.-h*h*.9)*(1.+.3*sin(h*9.+ph)); float b=h*h;
      transformed.x+=b*(.34*sin(cT*.7+ph*.3+h*1.6)+.3*sin(ph)); transformed.z+=b*(.3*cos(cT*.55+ph*.4+h*2.1)+.3*cos(ph*1.7)); transformed.x+=.05*sin(h*14.+ph); transformed.y-=b*.14*abs(sin(ph));`,
    more: s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH; uniform float cT;'); },
  });
  const count = small ? 1400 : 4200, weed = new T.InstancedMesh(blade, weedMat, count); weed.frustumCulled = false;
  for (let i = 0; i < count; i++) {
    const c = Math.floor(i / 42), a = Math.abs(Math.sin(c * 91.7) * 1e4) % 1, b = Math.abs(Math.sin(c * 47.3) * 1e4) % 1, R = 1.3 * Math.sqrt(rnd()), th = rnd() * 6.3;
    const x = (a < .5 ? -1 : 1) * (6.5 + Math.abs(a - .5) * 38) + Math.cos(th) * R * 1.5, z = 12 - b * b * 150 + Math.sin(th) * R, h = (.9 + rnd() * 2.5) * (1 - b * .45) * (1.15 - R * .4);
    weed.setMatrixAt(i, m.compose(v.set(x, bed(x, z) - .08, z), q.setFromEuler(e.set((rnd() - .5) * .3, rnd() * 6.3, (rnd() - .5) * .5)), s3.set(.8 + rnd() * .7, h, 1)));
  }
  scene.add(weed);

  /* the surface from underneath: the sky squeezed into a circle, a mirror everywhere else */
  const top = new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { ...U, wav: { value: waves }, sky: { value: new T.Color() }, deep: { value: new T.Color() }, dens: { value: .03 }, fogC: { value: new T.Color() }, sunD: { value: new T.Vector3(.2, .95, .2).normalize() } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `varying vec3 w; uniform float cT,cP,dens; uniform sampler2D wav,cTex; uniform vec3 sky,deep,fogC,sunD;
      void main(){ vec3 v=w-cameraPosition; float d=length(v); v/=d; vec2 p=w.xz; vec2 r=(texture2D(wav,p*.05+cT*vec2(.011,.007)).rg-.5)*.75+(texture2D(wav,p.yx*.017-cT*vec2(.004,.006)).rg-.5)*.9+(texture2D(wav,p*.15-cT*vec2(.02,.03)).rg-.5)*.3;
        vec3 n=normalize(vec3(r.x,-1.,r.y)); float c=max(dot(-v,n),0.), s2=1.33*1.33*(1.-c*c); float win=1.-smoothstep(.86,1.02,s2); float ct=sqrt(max(0.,1.-s2)); float fr=.02+.98*pow(1.-ct,5.);
        vec3 tdir=normalize(1.33*v+n*(1.33*c-ct)); float spark=pow(max(dot(tdir,sunD),0.),160.)*win;
        vec3 col=mix(deep*(.75+.9*abs(r.x)),sky*(1.15+.4*tdir.y),win*(1.-fr)); col+=sky*spark*7.*cP;
        vec3 tr=exp(-d*dens*vec3(1.4,.8,.8)); gl_FragColor=vec4(col*tr+fogC*(.5+1.05*smoothstep(-.55,.75,v.y))*(1.-tr),1.); }`,
  });
  const lid = new T.Mesh(new T.PlaneGeometry(900, 900), top); lid.rotation.x = Math.PI / 2; scene.add(lid);
  const abyss = new T.Mesh(new T.SphereGeometry(320, 24, 16), new T.MeshBasicMaterial({ color: 0, side: T.BackSide })); abyss.frustumCulled = false; scene.add(abyss);

  /* shafts of light: the same wave pattern, drawn out along the sun's direction */
  const shaftMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { ...U, col: { value: new T.Color() }, dens: { value: .03 } },
    vertexShader: 'varying vec3 w; varying float vd; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; vec4 mv=viewMatrix*p; vd=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `varying vec3 w; varying float vd; uniform sampler2D cTex; uniform float cT,dens; uniform vec3 col;
      void main(){ vec2 o=w.xz-w.y*vec2(.34,.1); float a=texture2D(cTex,vec2(o.x*.034+cT*.0022,o.y*.05+cT*.004)).b, b=texture2D(cTex,vec2(o.x*.009-cT*.0016,o.y*.03+.5)).g; float k=smoothstep(.3,1.05,a*.62+b*.6); k*=k;
        float fade=exp(w.y*.085)*smoothstep(0.,-1.2,w.y)*smoothstep(3.,14.,vd)*exp(-vd*dens*.8); gl_FragColor=vec4(col*k*fade*.2,1.); }`,
  });
  const shafts = new T.Group(); for (let i = 0; i < (small ? 5 : 9); i++) { const pl = new T.Mesh(new T.PlaneGeometry(130, 44), shaftMat); pl.position.set(0, -22, -7 - i * 5.2); pl.frustumCulled = false; shafts.add(pl); } scene.add(shafts);

  /* specks in the water, soft and large when close, bright inside the headlights */
  const sp = new Float32Array((small ? 900 : 2600) * 3); for (let i = 0; i < sp.length; i++) sp[i] = rnd() * 26;
  const spg = new T.BufferGeometry(); spg.setAttribute('position', new T.BufferAttribute(sp, 3));
  const specks = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...U, cam: { value: new T.Vector3() }, lamp: { value: new T.Vector3() }, dir: { value: new T.Vector3(0, 0, -1) }, amb: { value: .3 }, px: { value: 1 }, tint: { value: new T.Color() } },
    vertexShader: `uniform float cT,px,amb; uniform vec3 cam,lamp,dir; varying float a; void main(){ float s=fract(position.x*7.3+position.y*3.1); vec3 p=position+vec3(sin(cT*.17+position.y)*.4+cT*.07,-cT*(.05+.09*s),cos(cT*.13+position.x)*.4);
      p=mod(p-cam,26.)-13.+cam; vec3 l=p-lamp; float d=length(l), beam=smoothstep(.9,.985,dot(l/d,dir))*smoothstep(20.,1.,d); vec4 m=viewMatrix*vec4(p,1.); float z=-m.z; gl_Position=projectionMatrix*m;
      float r=.5+2.2*s*s, blur=abs(1./max(z,.3)-1./12.)*9.; gl_PointSize=px*clamp(r*9./max(z,.5)+blur*2.2,1.1,26.); float spread=1./(1.+blur*blur*.9); a=(amb*.34+beam*1.5)*spread*smoothstep(13.,8.,length(p-cam))*smoothstep(.4,1.4,z)*step(p.y,-.1); }`,
    fragmentShader: 'varying float a; uniform vec3 tint; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(tint*a*smoothstep(.5,.22,d),1.); }',
  });
  const dust = new T.Points(spg, specks); dust.frustumCulled = false; scene.add(dust);

  const things = {};
  for (const [name, [x, z, make]] of Object.entries(PLACES)) {
    const g = make(); g.position.set(x, bed(x, z) - .16, z); g.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.castShadow = o.receiveShadow = true; silt(o.material); } }); scene.add(g); things[name] = g;
  }
  /* A thin layer of silt on whatever faces up, so nothing looks freshly placed. */
  function silt(mat) { if (mat.userData.silt) return; mat.userData.silt = true; lit(mat, { color: '#include <map_fragment>', normal: 'float sl=smoothstep(.45,1.,inverseTransformDirection(normal,viewMatrix).y)*(.35+.5*noise(vW.xz*3.)+.3*noise(vW.xz*11.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.25,.17),clamp(sl,0.,.85)); roughnessFactor=mix(roughnessFactor,1.,clamp(sl,0.,.9)); metalnessFactor*=1.-clamp(sl,0.,.9);' }); }

  /* one moored light per project */
  const field = new T.Group(); scene.add(field); let lights = []; const bulb = new T.SphereGeometry(.2, 20, 14), halo = glowTex(), COLORS = { 'app-dev': 0xffa23c, systems: 0x54cfff, media: 0xff5f86, leadership: 0xa9ee66 };
  const clear = (x, z) => z > DEEP.z - 21 && x > -6 && x < 10 ? [x + (x < 2 ? -9 : 9), z - 6] : [x, z]; // keep lights from hanging in front of the statue
  function setProjects(list) {
    field.clear(); lights = []; const line = [];
    list.forEach((pr, i) => {
      const a = i * 2.39996, r = 4 + Math.sqrt(i / list.length) * 17, [x, z] = clear(Math.cos(a) * r * 1.05, DEEP.z - 24 + Math.sin(a) * r * .8), g = bed(x, z), y = g + 2.2 + ((i * 7.31) % 1) * 9 + ((i * 3) % 5) * .9, col = new T.Color(COLORS[pr.category] || 0xffffff);
      const b = new T.Mesh(bulb, new T.MeshBasicMaterial({ color: col.clone().lerp(new T.Color(1, 1, 1), .45).multiplyScalar(5), fog: false })); b.position.set(x, y, z);
      const h = new T.Sprite(new T.SpriteMaterial({ map: halo, color: col, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); b.add(h);
      field.add(b); line.push(x, g, z, x, y - .2, z); lights.push({ ...pr, mesh: b, halo: h, y, k: i });
    });
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(line, 3)); field.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x39505a })));
  }

  /* light from all around: bright above, murk to the sides, dark below */
  const pmrem = new T.PMREMGenerator(gl), ec = document.createElement('canvas'); ec.width = 256; ec.height = 128; const ex = ec.getContext('2d'), eg = ex.createLinearGradient(0, 0, 0, 128); [[0, '#f2fff6'], [.2, '#bfe6d6'], [.3, '#4f8f85'], [.55, '#22504d'], [1, '#0b1a18']].forEach(([o, c]) => eg.addColorStop(o, c)); ex.fillStyle = eg; ex.fillRect(0, 0, 256, 128);
  const et = new T.CanvasTexture(ec); et.colorSpace = T.SRGBColorSpace; et.mapping = T.EquirectangularReflectionMapping; scene.environment = pmrem.fromEquirectangular(et).texture;

  const shallow = new T.Color(), mid = new T.Color('#0b3840'), dark = new T.Color('#02090f'), sky = new T.Color(), white = new T.Color('#fff8e6'); let day = 1;
  return {
    scene, things, setProjects, lit, get lights() { return lights; },
    setSky(k) { day = k.day; shallow.set(k.lake); sky.set(k.haze).lerp(new T.Color(k.sun), .5).multiplyScalar(k.day < .2 ? .5 : 1.15); down.position.set(7, 30, 9); },
    tick(t, cam, lamp, dir, px, near) {
      const y = Math.min(0, cam.position.y), k = 1 - Math.exp(y * .055), sun = Math.exp(y * .052) * day, c = fog.color.copy(shallow).multiplyScalar(.62).lerp(mid, Math.min(1, k * 1.2)).lerp(dark, Math.max(0, k - .36) * 1.5); if (day < .2) c.multiplyScalar(.45);
      fog.density = .034 + k * .006; hemi.color.copy(c).lerp(white, .35); hemi.groundColor.copy(c).multiplyScalar(.35); hemi.intensity = .12 + .75 * sun; scene.environmentIntensity = .05 + .8 * sun; down.color.copy(sky).lerp(white, .6); down.intensity = .05 + 3.4 * sun;
      down.target.position.set(cam.position.x + dirv(cam).x * 16, cam.position.y - 3, cam.position.z + dirv(cam).z * 16); down.position.copy(down.target.position).add(new T.Vector3(7, 24, 19));
      U.cT.value = t; U.cP.value = 3.1 * day; shaftMat.uniforms.col.value.copy(c).lerp(sky, .42).multiplyScalar(day * 1.5); shaftMat.uniforms.dens.value = top.uniforms.dens.value = fog.density; shafts.position.set(cam.position.x, 0, cam.position.z); shafts.visible = k < .85;
      top.uniforms.sky.value.copy(sky); top.uniforms.deep.value.copy(c).multiplyScalar(1.3); top.uniforms.fogC.value.copy(c); lid.position.set(cam.position.x, 0, cam.position.z); lid.visible = y > -45; abyss.position.copy(cam.position);
      specks.uniforms.cam.value.copy(cam.position); specks.uniforms.lamp.value.copy(lamp); specks.uniforms.dir.value.copy(dir); specks.uniforms.amb.value = .16 + .6 * sun; specks.uniforms.px.value = px; specks.uniforms.tint.value.copy(c).lerp(white, .6);
      for (const n in things) { const o = things[n]; o.visible = Math.abs(o.position.z - cam.position.z) < 62 && cam.position.z - o.position.z > -8; if (o.visible) o.userData.tick?.(t); }
      weed.visible = cam.position.z > -190; field.visible = near > 0;
      if (near > 0) for (const l of lights) { l.mesh.position.y = l.y + Math.sin(t * .6 + l.k) * .22; const d = l.mesh.position.distanceTo(cam.position), dim = Math.exp(-d * .022); l.halo.scale.setScalar((l.hot ? 10 : 5.5) * (1 + .06 * Math.sin(t * 1.7 + l.k * 2))); l.halo.material.opacity = (l.hot ? 1 : .8) * near * dim; l.mesh.scale.setScalar(l.hot ? 1.7 : near); }
    },
  };
}
const tmp = new T.Vector3(), dirv = cam => tmp.set(0, 0, -1).applyQuaternion(cam.quaternion);
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, `rgba(255,255,255,${(.6 * (1 - i / 16) ** 4.5).toFixed(4)})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
}
