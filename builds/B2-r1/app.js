(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const BENCH = new URLSearchParams(location.search).has('bench');
  const canvas = $('gl');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance'
  });

  if (!gl) {
    $('fallback').hidden = false;
    return;
  }

  const floatExt = gl.getExtension('EXT_color_buffer_float');
  const HDR = !!floatExt;
  const TEX_INTERNAL = HDR ? gl.RGBA16F : gl.RGBA8;
  const TEX_TYPE = HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  function fail(msg) {
    const el = $('error');
    el.hidden = false;
    el.textContent = msg;
    console.error(msg);
  }

  window.addEventListener('error', (e) => fail(e.message || String(e)));

  // ---------------------------------------------------------------- shaders
  const FULLSCREEN_VS = `#version 300 es
  precision highp float;
  out vec2 vUv;
  void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    vUv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const SKY_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 outColor;
  uniform float uGrid;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }
  vec2 hash22(vec2 p) {
    float n = hash21(p);
    return vec2(n, hash21(p + n + 19.19));
  }
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
  float fbm3(vec3 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      s += a * noise3(p);
      p = p * 2.02 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return s;
  }

  vec3 starLayer(vec2 uv, vec2 grid, float threshold, float seed, float band) {
    vec2 g = uv * grid;
    vec2 id = floor(g);
    vec2 f = fract(g);
    vec3 col = vec3(0.0);
    float th = threshold - band * 0.012;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 offs = vec2(float(i), float(j));
        vec2 cell = id + offs;
        float h = hash21(cell + seed);
        if (h > th) {
          vec2 rnd = hash22(cell + seed + 7.7);
          vec2 sp = offs + 0.12 + 0.76 * rnd - f;
          float d = length(sp);
          float sz = hash21(cell * 1.31 + seed + 3.1);
          float radius = 0.12 + 0.66 * pow(sz, 4.0);
          float m = (h - th) / max(1.0 - th, 1e-4);
          float bright = pow(m, 2.0);
          float core = exp(-d * d / (radius * radius) * 5.0);
          float halo = exp(-d * d * 9.0) * 0.20 * bright;
          vec3 tint = mix(vec3(0.62, 0.76, 1.0), vec3(1.0, 0.78, 0.55), hash21(cell + 11.7));
          tint = mix(tint, vec3(1.0), 0.45);
          col += (core * 1.8 + halo) * (0.32 + 4.0 * bright) * tint;
        }
      }
    }
    return col;
  }

  void main() {
    float phi = (vUv.x - 0.5) * 6.28318530718;
    float theta = (vUv.y - 0.5) * 3.14159265359;
    float y = sin(theta);
    float r = cos(theta);
    vec3 dir = vec3(r * cos(phi), y, r * sin(phi));

    vec3 bandAxis = normalize(vec3(0.24, 1.0, 0.31));
    float band = exp(-abs(dot(dir, bandAxis)) * 3.6);
    float cloud = fbm3(dir * 3.7);
    float detail = fbm3(dir * 11.0 + 4.2);
    float dust = fbm3(dir * 21.0 - 8.0);

    vec3 col = vec3(0.006, 0.009, 0.020);
    col += band * (0.035 + 0.20 * cloud) * vec3(0.30, 0.27, 0.44);
    col += pow(detail, 3.0) * 0.10 * vec3(0.16, 0.24, 0.46);
    col *= 1.0 - 0.55 * band * smoothstep(0.45, 0.78, dust);

    float core = pow(max(dot(dir, normalize(vec3(1.0, 0.12, 0.28))), 0.0), 22.0);
    col += core * vec3(0.42, 0.25, 0.13) * (0.45 + 0.8 * cloud);

    col += starLayer(vUv, vec2(380.0, 190.0), 0.992, 4.4, band) * 0.85;
    col += starLayer(vUv, vec2(900.0, 450.0), 0.978, 1.7, band) * (0.65 + 0.7 * band);
    col += starLayer(vUv, vec2(1900.0, 950.0), 0.991, 9.2, band) * (0.55 + 0.6 * band);

    if (uGrid > 0.5) {
      float chk = mod(floor(vUv.x * 96.0) + floor(vUv.y * 48.0), 2.0);
      col = vec3(0.10 + 0.75 * chk);
    }
    outColor = vec4(col, 1.0);
  }`;

  const SCENE_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 outColor;

  uniform vec2 uRes;
  uniform vec3 uCamPos;
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform vec3 uCamForward;
  uniform float uFocal;
  uniform vec3 uDiskNormal;
  uniform vec3 uDiskBasisA;
  uniform vec3 uDiskBasisB;
  uniform float uDiskIn;
  uniform float uDiskOut;
  uniform float uDiskBrightness;
  uniform float uTime;
  uniform float uEscapeR;
  uniform sampler2D uSky;

  const int MAX_STEPS = 190;
  const float PI = 3.14159265359;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x),
               mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), f.x), f.y);
  }
  float fbm2(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      s += a * noise2(p);
      p = p * 2.03 + 17.1;
      a *= 0.5;
    }
    return s;
  }

  vec3 sky(vec3 d) {
    vec2 uv = vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5,
                   asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
    return texture(uSky, uv).rgb;
  }

  vec4 diskShade(vec3 hit, float rho, vec3 rayDir) {
    vec3 n = uDiskNormal;
    vec3 radial = normalize(hit - n * dot(hit, n));
    vec3 tangent = normalize(cross(n, radial));

    float phi = atan(dot(radial, uDiskBasisB), dot(radial, uDiskBasisA));
    float omega = sqrt(0.5 / (rho * rho * rho));
    float rot = phi - uTime * omega * 5.0;
    vec2 ang = vec2(cos(rot), sin(rot));
    float turb = fbm2(ang * 2.2 + vec2(rho * 1.3, -rho * 0.9));
    float fine = fbm2(ang * 5.0 + vec2(rho * 3.0, rho * 1.7));
    float streak = 0.5 + 0.5 * sin(rot * 7.0 + rho * 2.4 + turb * 5.0);
    float pattern = 0.42 + 0.62 * turb + 0.22 * fine + 0.10 * streak;

    float t = clamp(pow(uDiskIn / rho, 0.75) * 0.95, 0.0, 1.0);
    vec3 cool = vec3(1.0, 0.22, 0.03);
    vec3 mid = vec3(1.0, 0.68, 0.25);
    vec3 hot = vec3(0.72, 0.84, 1.0);
    vec3 base = t < 0.45 ? mix(cool, mid, t / 0.45) : mix(mid, hot, (t - 0.45) / 0.55);

    float vMag = min(sqrt(0.5 / rho), 0.8);
    float gamma = inversesqrt(max(1.0 - vMag * vMag, 0.05));
    vec3 toObs = normalize(-rayDir);
    float dop = 1.0 / (gamma * (1.0 - vMag * dot(tangent, toObs)));
    dop = clamp(dop, 0.3, 3.5);
    float grav = sqrt(max(0.05, 1.0 - 1.0 / rho));
    float boost = clamp(pow(dop, 3.0) * grav, 0.05, 8.0);

    vec3 tint = mix(vec3(1.15, 0.72, 0.45), vec3(0.78, 0.88, 1.25),
                    clamp((dop - 0.45) / 1.6, 0.0, 1.0));
    base *= tint;

    float lum = (0.25 + 2.2 * pow(t, 1.4)) * pattern * uDiskBrightness * boost;
    vec3 col = base * lum;

    float edge = smoothstep(uDiskIn, uDiskIn + 0.28, rho)
               * (1.0 - smoothstep(uDiskOut - 1.6, uDiskOut, rho));
    float alpha = 0.96 * edge * clamp(0.72 + 0.38 * turb, 0.0, 1.0);
    return vec4(col, alpha);
  }

  void main() {
    vec2 uv = (2.0 * gl_FragCoord.xy - uRes) / uRes.y;
    vec3 rd = normalize(uCamForward * uFocal + uCamRight * uv.x + uCamUp * uv.y);

    vec3 p = uCamPos;
    vec3 v = rd;
    vec3 hVec = cross(p, v);
    float h2 = dot(hVec, hVec);
    float b = sqrt(h2);
    float bWidth = fwidth(b) * 1.5 + 0.0005;

    vec3 col = vec3(0.0);
    float trans = 1.0;
    bool captured = false;
    bool escaped = false;

    for (int i = 0; i < MAX_STEPS; i++) {
      float r = length(p);
      if (r < 1.0) { captured = true; break; }
      if (r > uEscapeR && dot(p, v) > 0.0) { escaped = true; break; }

      float dt = clamp(0.06 * r, 0.018, 1.0);
      float invR5 = 1.0 / (r * r * r * r * r);
      vec3 a = p * (-1.5 * h2 * invR5);
      vec3 pN = p + v * dt + 0.5 * a * dt * dt;
      float rN = length(pN);
      vec3 aN = pN * (-1.5 * h2 / (rN * rN * rN * rN * rN));
      vec3 vN = normalize(v + 0.5 * (a + aN) * dt);

      float d0 = dot(p, uDiskNormal);
      float d1 = dot(pN, uDiskNormal);
      if (d0 * d1 < 0.0) {
        float t = d0 / (d0 - d1);
        vec3 hit = mix(p, pN, t);
        float rho = length(hit - uDiskNormal * dot(hit, uDiskNormal));
        if (rho > uDiskIn && rho < uDiskOut) {
          vec4 d = diskShade(hit, rho, normalize(mix(v, vN, t)));
          col += trans * d.a * d.rgb;
          trans *= 1.0 - d.a;
        }
      }

      p = pN;
      v = vN;
    }

    vec3 bg = vec3(0.0);
    if (escaped || (!captured && length(p) > 1.2)) bg = sky(normalize(v));

    const float BC = 2.598076211;
    float db = abs(b - BC);
    float ring = exp(-db / bWidth) * 0.7 + exp(-db / (bWidth * 6.0)) * 0.12;

    col += trans * bg;
    col += trans * ring * vec3(1.0, 0.72, 0.42);

    outColor = vec4(col, 1.0);
  }`;

  const BRIGHT_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 outColor;
  uniform sampler2D uTex;
  uniform vec2 uTexel;
  uniform float uThreshold;
  void main() {
    vec3 c = 0.25 * (
      texture(uTex, vUv + uTexel * vec2(-1.0, -1.0)).rgb +
      texture(uTex, vUv + uTexel * vec2( 1.0, -1.0)).rgb +
      texture(uTex, vUv + uTexel * vec2(-1.0,  1.0)).rgb +
      texture(uTex, vUv + uTexel * vec2( 1.0,  1.0)).rgb);
    float br = max(c.r, max(c.g, c.b));
    float knee = 0.5;
    float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
    outColor = vec4(c * contrib, 1.0);
  }`;

  const BLUR_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 outColor;
  uniform sampler2D uTex;
  uniform vec2 uDir;
  void main() {
    vec3 c = texture(uTex, vUv).rgb * 0.2270270270;
    vec2 o1 = uDir * 1.3846153846;
    vec2 o2 = uDir * 3.2307692308;
    c += (texture(uTex, vUv + o1).rgb + texture(uTex, vUv - o1).rgb) * 0.3162162162;
    c += (texture(uTex, vUv + o2).rgb + texture(uTex, vUv - o2).rgb) * 0.0702702703;
    outColor = vec4(c, 1.0);
  }`;

  const FINAL_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 outColor;
  uniform sampler2D uScene;
  uniform sampler2D uBloom;
  uniform float uExposure;
  uniform float uBloomStrength;
  uniform float uTime;

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }
  void main() {
    vec3 c = texture(uScene, vUv).rgb;
    c += texture(uBloom, vUv).rgb * uBloomStrength;
    c *= uExposure;
    vec2 q = vUv * (1.0 - vUv);
    float vig = pow(clamp(q.x * q.y * 16.0, 0.0, 1.0), 0.06);
    c *= mix(0.90, 1.0, vig);
    c = aces(c);
    c = pow(c, vec3(1.0 / 2.2));
    c += (hash21(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) / 255.0;
    outColor = vec4(c, 1.0);
  }`;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      fail(log + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
      throw new Error('shader compile failed');
    }
    return sh;
  }

  function makeProgram(fsSrc) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, FULLSCREEN_VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      fail(gl.getProgramInfoLog(prog));
      throw new Error('program link failed');
    }
    return prog;
  }

  function getUniforms(prog, names) {
    const u = {};
    for (const n of names) u[n] = gl.getUniformLocation(prog, n);
    return u;
  }

  const skyProg = makeProgram(SKY_FS);
  const sceneProg = makeProgram(SCENE_FS);
  const brightProg = makeProgram(BRIGHT_FS);
  const blurProg = makeProgram(BLUR_FS);
  const finalProg = makeProgram(FINAL_FS);

  const skyU = getUniforms(skyProg, ['uGrid']);
  const sceneU = getUniforms(sceneProg, [
    'uRes', 'uCamPos', 'uCamRight', 'uCamUp', 'uCamForward', 'uFocal',
    'uDiskNormal', 'uDiskBasisA', 'uDiskBasisB', 'uDiskIn', 'uDiskOut',
    'uDiskBrightness', 'uTime', 'uEscapeR', 'uSky'
  ]);
  const brightU = getUniforms(brightProg, ['uTex', 'uTexel', 'uThreshold']);
  const blurU = getUniforms(blurProg, ['uTex', 'uDir']);
  const finalU = getUniforms(finalProg, ['uScene', 'uBloom', 'uExposure', 'uBloomStrength', 'uTime']);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  // ------------------------------------------------------------ textures
  function createTexture(w, h, filter, wrap) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texImage2D(gl.TEXTURE_2D, 0, TEX_INTERNAL, w, h, 0, gl.RGBA, TEX_TYPE, null);
    return tex;
  }

  function createTarget(w, h, filter = gl.LINEAR) {
    const tex = createTexture(w, h, filter, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }

  function destroyTarget(t) {
    if (!t) return;
    gl.deleteTexture(t.tex);
    gl.deleteFramebuffer(t.fbo);
  }

  // Pre-render the deep sky once (stars + galactic band) into an equirect map.
  const SKY_W = 2048;
  const SKY_H = 1024;
  const skyTarget = createTarget(SKY_W, SKY_H, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, skyTarget.fbo);
  gl.viewport(0, 0, SKY_W, SKY_H);
  gl.useProgram(skyProg);
  gl.uniform1f(skyU.uGrid, new URLSearchParams(location.search).get('grid') === '1' ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindTexture(gl.TEXTURE_2D, skyTarget.tex);
  gl.generateMipmap(gl.TEXTURE_2D);

  let sceneTarget = null;
  let bloomA = null;
  let bloomB = null;

  function ensureTargets() {
    const w = canvas.width;
    const h = canvas.height;
    const bw = Math.max(1, w >> 1);
    const bh = Math.max(1, h >> 1);
    if (sceneTarget && sceneTarget.w === w && sceneTarget.h === h) return;
    destroyTarget(sceneTarget);
    destroyTarget(bloomA);
    destroyTarget(bloomB);
    sceneTarget = createTarget(w, h, gl.LINEAR);
    bloomA = createTarget(bw, bh, gl.LINEAR);
    bloomB = createTarget(bw, bh, gl.LINEAR);
  }

  // --------------------------------------------------------------- state
  function param(name, def) {
    const v = parseFloat(new URLSearchParams(location.search).get(name));
    return Number.isFinite(v) ? v : def;
  }

  const target = {
    yaw: param('yaw', 0),
    pitch: param('pitch', 0.0),
    dist: param('distance', 22),
    tilt: param('tilt', 87),
    brightness: param('brightness', 1.0),
    exposure: param('exposure', 1.05)
  };
  const cur = { ...target };

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const norm = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];

  function bindSlider(id, outId, key, fmt) {
    const el = $(id);
    const out = $(outId);
    el.value = target[key];
    out.textContent = fmt(target[key]);
    el.addEventListener('input', () => {
      target[key] = parseFloat(el.value);
      out.textContent = fmt(target[key]);
    });
    return el;
  }

  const tiltSlider = bindSlider('tilt', 'tiltOut', 'tilt', (v) => v.toFixed(0) + '°');
  const distSlider = bindSlider('distance', 'distanceOut', 'dist', (v) => v.toFixed(1) + ' r\u209b');
  bindSlider('brightness', 'brightnessOut', 'brightness', (v) => v.toFixed(2));
  bindSlider('exposure', 'exposureOut', 'exposure', (v) => v.toFixed(2));

  function syncDistanceSlider() {
    distSlider.value = target.dist;
    $('distanceOut').textContent = target.dist.toFixed(1) + ' r\u209b';
  }

  $('reset').addEventListener('click', () => {
    target.yaw = 0;
    target.pitch = 0.0;
    target.dist = 22;
    target.tilt = 87;
    syncDistanceSlider();
    tiltSlider.value = 87;
    $('tiltOut').textContent = '87°';
  });

  // -------------------------------------------------------------- camera
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const pointers = new Map();
  let pinchDist = 0;

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinchDist > 0 && d > 0) {
        target.dist = clamp(target.dist * pinchDist / d, 5, 50);
        syncDistanceSlider();
      }
      pinchDist = d;
      return;
    }
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    target.yaw -= dx * 0.005;
    target.pitch = clamp(target.pitch + dy * 0.005, -1.5, 1.5);
  });

  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (pointers.size === 1) {
      const [only] = [...pointers.values()];
      lastX = only[0];
      lastY = only[1];
    }
    if (pointers.size === 0) dragging = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    target.dist = clamp(target.dist * Math.exp(e.deltaY * 0.0011), 5, 50);
    syncDistanceSlider();
  }, { passive: false });

  // -------------------------------------------------------------- render
  let quality = 0.9;
  let dirty = true;
  let time = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.floor(window.innerWidth * dpr * quality));
    const h = Math.max(2, Math.floor(window.innerHeight * dpr * quality));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ensureTargets();
    dirty = false;
  }
  window.addEventListener('resize', () => { dirty = true; });

  function useTarget(prog, target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.w : canvas.width, target ? target.h : canvas.height);
    gl.useProgram(prog);
  }

  function drawFullscreen() {
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function render(now) {
    if (dirty) resize();

    const k = 1 - Math.exp(-currentDt * 11);
    cur.yaw += (target.yaw - cur.yaw) * k;
    cur.pitch += (target.pitch - cur.pitch) * k;
    cur.dist += (target.dist - cur.dist) * k;
    cur.tilt += (target.tilt - cur.tilt) * k;
    cur.brightness += (target.brightness - cur.brightness) * k;
    cur.exposure += (target.exposure - cur.exposure) * k;

    const cp = Math.cos(cur.pitch);
    const pos = [
      cur.dist * cp * Math.sin(cur.yaw),
      cur.dist * Math.sin(cur.pitch),
      cur.dist * cp * Math.cos(cur.yaw)
    ];
    const forward = norm([-pos[0], -pos[1], -pos[2]]);
    const right = norm(cross(forward, [0, 1, 0]));
    const up = cross(right, forward);

    const incl = cur.tilt * Math.PI / 180;
    const diskN = norm([0, Math.sin(incl), Math.cos(incl)]);
    const ref = Math.abs(diskN[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
    const diskA = norm(cross(diskN, ref));
    const diskB = cross(diskN, diskA);

    // Scene: backward raytrace through the Schwarzschild geometry.
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget.fbo);
    gl.viewport(0, 0, sceneTarget.w, sceneTarget.h);
    gl.useProgram(sceneProg);
    gl.uniform2f(sceneU.uRes, sceneTarget.w, sceneTarget.h);
    gl.uniform3fv(sceneU.uCamPos, pos);
    gl.uniform3fv(sceneU.uCamRight, right);
    gl.uniform3fv(sceneU.uCamUp, up);
    gl.uniform3fv(sceneU.uCamForward, forward);
    gl.uniform1f(sceneU.uFocal, 2.2);
    gl.uniform3fv(sceneU.uDiskNormal, diskN);
    gl.uniform3fv(sceneU.uDiskBasisA, diskA);
    gl.uniform3fv(sceneU.uDiskBasisB, diskB);
    gl.uniform1f(sceneU.uDiskIn, 3.0);
    gl.uniform1f(sceneU.uDiskOut, 11.0);
    gl.uniform1f(sceneU.uDiskBrightness, cur.brightness);
    gl.uniform1f(sceneU.uTime, time);
    gl.uniform1f(sceneU.uEscapeR, Math.max(cur.dist + 28, 42));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, skyTarget.tex);
    gl.uniform1i(sceneU.uSky, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Bright pass + downsample.
    useTarget(brightProg, bloomA);
    gl.uniform1i(brightU.uTex, 0);
    gl.uniform2f(brightU.uTexel, 1 / sceneTarget.w, 1 / sceneTarget.h);
    gl.uniform1f(brightU.uThreshold, HDR ? 1.0 : 0.55);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex);
    drawFullscreen();

    // Two separable Gaussian blur iterations.
    for (let i = 0; i < 2; i++) {
      useTarget(blurProg, bloomB);
      gl.uniform1i(blurU.uTex, 0);
      gl.uniform2f(blurU.uDir, 1 / bloomA.w, 0);
      gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
      drawFullscreen();

      useTarget(blurProg, bloomA);
      gl.uniform1i(blurU.uTex, 0);
      gl.uniform2f(blurU.uDir, 0, 1 / bloomB.h);
      gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
      drawFullscreen();
    }

    // Composite + tone map to screen.
    useTarget(finalProg, null);
    gl.uniform1i(finalU.uScene, 0);
    gl.uniform1i(finalU.uBloom, 1);
    gl.uniform1f(finalU.uExposure, cur.exposure);
    gl.uniform1f(finalU.uBloomStrength, 0.24);
    gl.uniform1f(finalU.uTime, now * 0.001);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
    drawFullscreen();
    gl.activeTexture(gl.TEXTURE0);
  }

  // ------------------------------------------------------------ main loop
  let last = performance.now();
  let currentDt = 0.016;
  let emaMs = 16.7;
  let qFrames = 0;
  let statFrames = 0;
  let statTime = last;

  function frame(now) {
    const rawMs = now - last;
    last = now;
    currentDt = Math.min(0.05, Math.max(0.0001, rawMs / 1000));
    emaMs = emaMs * 0.94 + rawMs * 0.06;
    time = (time + currentDt) % 3600;

    if ($('spin').checked && !dragging) target.yaw += currentDt * 0.10;

    render(now);

    qFrames++;
    if (qFrames >= 45) {
      qFrames = 0;
      if (emaMs > 23 && quality > 0.5) {
        quality = Math.max(0.5, quality - 0.1);
        dirty = true;
      } else if (emaMs < 17.5 && quality < 1) {
        quality = Math.min(1, quality + 0.05);
        dirty = true;
      }
    }

    statFrames++;
    if (now - statTime > 500) {
      const fps = Math.round(statFrames * 1000 / (now - statTime));
      $('stats').textContent = fps + ' fps · ' + canvas.width + '×' + canvas.height;
      if (BENCH) document.title = 'BENCH ' + fps + ' fps ' + canvas.width + 'x' + canvas.height;
      statFrames = 0;
      statTime = now;
    }

    requestAnimationFrame(frame);
  }

  resize();
  requestAnimationFrame(frame);
})();