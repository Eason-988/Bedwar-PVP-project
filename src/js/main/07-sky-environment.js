/* ============================================================================
   5. SKY & ENVIRONMENT
   ========================================================================== */
function makeCloudTexture() {
  const S = 256; const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(S, S); const data = img.data;
  const rnd = mulberry32(4242);
  const OCT = [{ n: 3, a: 0.50 }, { n: 6, a: 0.27 }, { n: 12, a: 0.15 }, { n: 24, a: 0.08 }];
  for (const o of OCT) { o.arr = new Float32Array(o.n * o.n); for (let i = 0; i < o.arr.length; i++) o.arr[i] = rnd(); }
  const smooth = t => t * t * (3 - 2 * t);
  function sampleLattice(L, u, v) { const n = L.n; const x = u * n, y = v * n; const x0 = Math.floor(x), y0 = Math.floor(y); const fx = smooth(x - x0), fy = smooth(y - y0); const x0i = ((x0 % n) + n) % n, y0i = ((y0 % n) + n) % n; const x1i = (x0i + 1) % n, y1i = (y0i + 1) % n; const a = L.arr[y0i * n + x0i]; const b = L.arr[y0i * n + x1i]; const c = L.arr[y1i * n + x0i]; const d = L.arr[y1i * n + x1i]; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; }
  for (let y = 0; y < S; y++) { const vv = y / S; for (let x = 0; x < S; x++) { const u = x / S; let v = 0; for (const L of OCT) v += sampleLattice(L, u, vv) * L.a; const c = Math.max(0, Math.min(255, Math.round(v * 255))); const i = (y * S + x) * 4; data[i] = c; data[i + 1] = c; data[i + 2] = c; data[i + 3] = 255; } }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  return tex;
}
const cloudTex = makeCloudTexture();
const skyUniforms = { uSunDir: { value: SUN_DIR.clone() }, uTime: { value: 0 }, uHorizon: { value: new THREE.Color(SKY_HORIZON) }, uZenith: { value: new THREE.Color(0x4a86cf) }, uGround: { value: new THREE.Color(0x6f7d5c) }, uSunColor: { value: new THREE.Color(0xfff4d6) }, uClouds: { value: cloudTex } };
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader: `precision highp float;varying vec3 vDir;uniform vec3 uSunDir;uniform float uTime;uniform vec3 uHorizon;uniform vec3 uZenith;uniform vec3 uGround;uniform vec3 uSunColor;uniform sampler2D uClouds;void main(){vec3 dir=normalize(vDir);float h=clamp(dir.y,-1.0,1.0);float t=pow(clamp(h,0.0,1.0),0.42);vec3 col=mix(uHorizon,uZenith,t);float below=smoothstep(0.0,-0.28,h);col=mix(col,uGround,below*0.9);float sdRaw=dot(dir,uSunDir);float sd=max(sdRaw,0.0);float sdSafe=max(sdRaw,1.0e-3);float disc=smoothstep(0.99995,0.99998,sd);float glow=pow(sdSafe,3000.0)*1.60+pow(sdSafe,500.0)*0.18+pow(sdSafe,80.0)*0.03;col+=uSunColor*(disc*6.0+glow);float warm=smoothstep(0.0,0.45,1.0-abs(h))*pow(sdSafe,3.2);col=mix(col,vec3(1.0,0.84,0.62),warm*0.28);float above=smoothstep(0.02,0.22,h);if(above>0.001){vec2 uv=dir.xz/max(h,0.09);uv=uv*0.055+vec2(uTime*0.0035,uTime*0.0014);float n1=texture2D(uClouds,uv).r;float n2=texture2D(uClouds,uv*2.63+vec2(0.31,0.17)).r;float n=n1*0.72+n2*0.28;float cover=smoothstep(0.50,0.78,n)*above;float lit=clamp(n*1.35+sd*0.60+0.06,0.0,1.0);vec3 cloudCol=mix(vec3(0.55,0.62,0.74),vec3(1.0,0.99,0.97),lit);cloudCol+=uSunColor*pow(sdSafe,8.0)*0.75;col=mix(col,cloudCol,cover*0.92);}col=max(col,vec3(0.0));gl_FragColor=vec4(col,1.0);}`
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 12), skyMat);
/* Draw the sky last among opaque objects, not first: with depth testing the
   early-z test rejects every pixel the world already covered, so the sky
   shader only runs on visible sky instead of the whole screen (a pure fill-rate
   win at high resolutions, no visual difference). */
skyMesh.frustumCulled = false; skyMesh.renderOrder = 999; skyMesh.matrixAutoUpdate = true;
scene.add(skyMesh);
function makeSkyEnvTexture() {
  const W = 128, H = 64; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'); const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.00, '#3d78c8'); g.addColorStop(0.32, '#7fb4ea'); g.addColorStop(0.47, '#bcd9f2'); g.addColorStop(0.53, '#9aa886'); g.addColorStop(1.00, '#4e5738');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const sunU = (Math.atan2(SUN_DIR.z, SUN_DIR.x) / (Math.PI * 2)) + 0.5;
  const sunV = Math.acos(clamp(SUN_DIR.y, -1, 1)) / Math.PI;
  const sx = sunU * W, sy = sunV * H;
  const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 40);
  rg.addColorStop(0.00, 'rgba(255,255,245,1)'); rg.addColorStop(0.10, 'rgba(255,248,222,0.9)'); rg.addColorStop(0.35, 'rgba(255,238,200,0.35)'); rg.addColorStop(1.00, 'rgba(255,236,196,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(cv);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function buildEnvMap(rend) { const pmrem = new THREE.PMREMGenerator(rend); pmrem.compileEquirectangularShader(); const src = makeSkyEnvTexture(); const rt = pmrem.fromEquirectangular(src); pmrem.dispose(); src.dispose(); return rt.texture; }
scene.environment = buildEnvMap(renderer);

