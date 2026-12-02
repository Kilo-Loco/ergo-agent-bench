/* Canvas 2D sprite stacking renderer. The visible canvas is only an integer upscale. */
(function () {
  "use strict";

  const model = window.CarModel;
  const SW = 160;
  const SH = 140;
  const MAX_SCALE = 5;
  const GROUND = { x: 80, y: 84 };
  const SOURCE_CX = 12;
  const SOURCE_CY = 21;

  const canvas = document.getElementById("view");
  const ctx = canvas.getContext("2d", { alpha: false });
  const scene = document.createElement("canvas");
  scene.width = SW;
  scene.height = SH;
  const sceneCtx = scene.getContext("2d", { alpha: false });
  const frame = sceneCtx.createImageData(SW, SH);

  const angleValue = document.getElementById("angleValue");
  const scaleReadout = document.getElementById("scaleReadout");
  const tiltSlider = document.getElementById("tiltSlider");
  const tiltValue = document.getElementById("tiltValue");
  const autoButton = document.getElementById("autoButton");
  const autoState = document.getElementById("autoState");
  const explodeToggle = document.getElementById("explodeToggle");
  const spacingReadout = document.getElementById("spacingReadout");
  const layerDiagram = document.getElementById("layerDiagram");
  const dragHint = document.getElementById("dragHint");

  const state = {
    angle: 0,
    squash: 0.75,
    spacing: 1,
    targetSpacing: 1,
    auto: true,
    dragging: false,
    scale: 4
  };

  let dirty = true;
  let lastTime = performance.now();
  let spacingAnimation = null;

  // Deterministic pixel-art ground: grass above and below a well-used asphalt road.
  function buildBackground() {
    const data = new Uint8ClampedArray(SW * SH * 4);
    let seed = 0x51a7c3;
    const random = () => {
      seed |= 0;
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    const grass = [[62, 112, 70], [69, 121, 75], [75, 128, 79], [56, 103, 66]];
    const asphalt = [[43, 49, 61], [47, 53, 65], [50, 57, 69], [40, 46, 57]];

    function put(x, y, color) {
      const i = (y * SW + x) * 4;
      data[i] = color[0];
      data[i + 1] = color[1];
      data[i + 2] = color[2];
      data[i + 3] = 255;
    }

    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        const road = y >= 17 && y <= 122;
        const set = road ? asphalt : grass;
        const r = random();
        put(x, y, set[r < .58 ? 0 : r < .82 ? 1 : r < .94 ? 2 : 3]);
      }
    }

    // Two narrow concrete curbs make the ground plane readable at pixel scale.
    for (let x = 0; x < SW; x++) {
      put(x, 14, [112, 121, 116]);
      put(x, 15, [79, 91, 87]);
      put(x, 123, [71, 82, 81]);
      put(x, 124, [111, 119, 112]);
      if ((x >> 2) % 2 === 0) {
        put(x, 14, [128, 134, 126]);
        put(x, 124, [93, 104, 101]);
      }
    }

    // Sparse asphalt patches and a quiet dashed line, all on whole pixels.
    for (let y = 19; y < 121; y++) {
      for (let x = 0; x < SW; x++) {
        if (random() < .035) put(x, y, [62, 68, 77]);
        if (random() < .018) put(x, y, [31, 37, 48]);
      }
    }
    for (let x = 8; x < SW; x += 31) {
      for (let xx = x; xx < Math.min(x + 15, SW); xx++) {
        put(xx, 115, [151, 137, 84]);
        put(xx, 116, [115, 106, 72]);
      }
    }

    const tufts = [
      [10, 8], [26, 10], [48, 7], [74, 10], [108, 7], [142, 10],
      [17, 131], [43, 129], [69, 133], [119, 130], [148, 133]
    ];
    for (const [x, y] of tufts) {
      put(x, y, [40, 82, 57]);
      put(x - 1, y + 1, [89, 139, 79]);
      put(x + 1, y, [39, 77, 54]);
      if (y < 20) put(x, y - 1, [91, 141, 80]);
    }
    return data;
  }

  const background = buildBackground();

  function blendPixel(data, index, r, g, b, alpha) {
    data[index] = Math.round(data[index] * (1 - alpha) + r * alpha);
    data[index + 1] = Math.round(data[index + 1] * (1 - alpha) + g * alpha);
    data[index + 2] = Math.round(data[index + 2] * (1 - alpha) + b * alpha);
    data[index + 3] = 255;
  }

  // A hard-edged, two-tone pixel shadow; no blur filters are used anywhere.
  function drawShadowSlice(slice, spread, offsetX, offsetY, opacity) {
    const c = Math.cos(state.angle);
    const s = Math.sin(state.angle);
    const syScale = state.squash * spread;
    const corners = [
      [-SOURCE_CX, -SOURCE_CY], [SOURCE_CX, -SOURCE_CY],
      [-SOURCE_CX, SOURCE_CY + 1], [SOURCE_CX, SOURCE_CY + 1]
    ];
    let minX = SW, maxX = 0, minY = SH, maxY = 0;
    for (const [ox, oy] of corners) {
      const x = GROUND.x + offsetX + c * ox * spread - s * oy * spread;
      const y = GROUND.y + offsetY + state.squash * (s * ox * spread + c * oy * spread);
      minX = Math.min(minX, Math.floor(x));
      maxX = Math.max(maxX, Math.ceil(x));
      minY = Math.min(minY, Math.floor(y));
      maxY = Math.max(maxY, Math.ceil(y));
    }
    minX = Math.max(0, minX - 1);
    maxX = Math.min(SW - 1, maxX + 1);
    minY = Math.max(0, minY - 1);
    maxY = Math.min(SH - 1, maxY + 1);

    const data = frame.data;
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const rx = (px - GROUND.x - offsetX) / spread;
        const ry = (py - GROUND.y - offsetY) / syScale;
        const ox = c * rx + s * ry;
        const oy = -s * rx + c * ry;
        const sx = Math.floor(ox + SOURCE_CX);
        const sy = Math.floor(oy + SOURCE_CY);
        if (sx < 0 || sx >= model.width || sy < 0 || sy >= model.height) continue;
        if (!slice.rgba[(sy * model.width + sx) * 4 + 3]) continue;
        blendPixel(data, (py * SW + px) * 4, 10, 16, 24, opacity);
      }
    }
  }

  /*
   * Draw one horizontal slice by inverse nearest-neighbor sampling.
   * The transform is exactly: ground position → lift → camera squash → shared rotation.
   * Rasterizing into the same pixel buffer prevents the hairline cracks canvas drawImage
   * transforms can leave between adjacent slices.
   */
  function drawSlice(slice, z, target = frame.data, angle = state.angle,
    squash = state.squash, spacing = state.spacing) {
    const lift = Math.round(z * spacing);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const corners = [
      [-SOURCE_CX, -SOURCE_CY], [SOURCE_CX, -SOURCE_CY],
      [-SOURCE_CX, SOURCE_CY + 1], [SOURCE_CX, SOURCE_CY + 1]
    ];
    let minX = SW, maxX = 0, minY = SH, maxY = 0;
    for (const [ox, oy] of corners) {
      const x = GROUND.x + c * ox - s * oy;
      const y = GROUND.y - lift + squash * (s * ox + c * oy);
      minX = Math.min(minX, Math.floor(x));
      maxX = Math.max(maxX, Math.ceil(x));
      minY = Math.min(minY, Math.floor(y));
      maxY = Math.max(maxY, Math.ceil(y));
    }
    minX = Math.max(0, minX - 1);
    maxX = Math.min(SW - 1, maxX + 1);
    minY = Math.max(0, minY - 1);
    maxY = Math.min(SH - 1, maxY + 1);

    for (let py = minY; py <= maxY; py++) {
      const ry = (py - GROUND.y + lift) / squash;
      for (let px = minX; px <= maxX; px++) {
        const rx = px - GROUND.x;
        const ox = c * rx + s * ry;
        const oy = -s * rx + c * ry;
        const sx = Math.floor(ox + SOURCE_CX);
        const sy = Math.floor(oy + SOURCE_CY);
        if (sx < 0 || sx >= model.width || sy < 0 || sy >= model.height) continue;
        const sourceIndex = (sy * model.width + sx) * 4;
        if (!slice.rgba[sourceIndex + 3]) continue;
        const destIndex = (py * SW + px) * 4;
        target[destIndex] = slice.rgba[sourceIndex];
        target[destIndex + 1] = slice.rgba[sourceIndex + 1];
        target[destIndex + 2] = slice.rgba[sourceIndex + 2];
        target[destIndex + 3] = 255;
      }
    }
  }

  function render() {
    frame.data.set(background);
    drawShadowSlice(model.slices[3], 1.07, 4, 6, .23);
    drawShadowSlice(model.slices[1], 1.00, 1, 2, .28);
    for (let z = 0; z < model.depth; z++) drawSlice(model.slices[z], z);

    sceneCtx.putImageData(frame, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scene, 0, 0, canvas.width, canvas.height);
    dirty = false;
  }

  function normalizedAngle() {
    return (state.angle % 360 + 360) % 360;
  }

  function updateAngleReadout() {
    angleValue.textContent = String(Math.round(normalizedAngle()) % 360).padStart(3, "0");
  }

  function setAuto(value) {
    state.auto = value;
    autoButton.classList.toggle("is-active", value);
    autoButton.setAttribute("aria-pressed", String(value));
    autoState.textContent = value ? "On · one revolution / 40 sec" : "Paused · drag to inspect";
  }

  function setExploded(value) {
    state.targetSpacing = value ? 4 : 1;
    explodeToggle.checked = value;
    layerDiagram.classList.toggle("is-exploded", value);
    spacingReadout.textContent = value ? "4 px apart" : "1 px apart";
    spacingAnimation = {
      from: state.spacing,
      to: state.targetSpacing,
      start: performance.now(),
      duration: 420
    };
    dirty = true;
  }

  function resetView() {
    state.angle = 0;
    state.squash = .75;
    tiltSlider.value = "0.75";
    tiltValue.textContent = "75%";
    setExploded(false);
    setAuto(true);
    updateAngleReadout();
    dirty = true;
  }

  function fitCanvas() {
    const shell = document.getElementById("canvasShell");
    const availableWidth = Math.max(1, shell.clientWidth);
    const availableHeight = Math.max(SH, window.innerHeight - 198);
    const scale = Math.max(1, Math.min(MAX_SCALE,
      Math.floor(Math.min(availableWidth / SW, availableHeight / SH))));
    if (canvas.width !== SW * scale || canvas.height !== SH * scale) {
      canvas.width = SW * scale;
      canvas.height = SH * scale;
      canvas.style.width = `${SW * scale}px`;
      canvas.style.height = `${SH * scale}px`;
      state.scale = scale;
      scaleReadout.textContent = `${scale}× integer scale`;
      dirty = true;
    }
  }

  autoButton.addEventListener("click", () => setAuto(!state.auto));
  document.getElementById("resetButton").addEventListener("click", resetView);

  tiltSlider.addEventListener("input", () => {
    state.squash = Number(tiltSlider.value);
    tiltValue.textContent = `${Math.round(state.squash * 100)}%`;
    dirty = true;
  });

  explodeToggle.addEventListener("change", () => setExploded(explodeToggle.checked));

  let drag = null;
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, angle: state.angle };
    state.dragging = true;
    canvas.classList.add("is-dragging");
    dragHint.classList.add("is-hidden");
    event.preventDefault();
  });

  canvas.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId) return;
    state.angle = drag.angle + (event.clientX - drag.x) * .7;
    updateAngleReadout();
    dirty = true;
  });

  function endDrag(event) {
    if (!drag || (event.pointerId !== undefined && drag.id !== event.pointerId)) return;
    drag = null;
    state.dragging = false;
    canvas.classList.remove("is-dragging");
  }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  window.addEventListener("keydown", event => {
    const target = event.target;
    const tag = target.tagName;
    const key = event.key.toLowerCase();
    const type = target.type;
    const isSpace = event.key === " " || event.code === "Space";
    const isRange = tag === "INPUT" && type === "range";
    const isCheck = tag === "INPUT" && (type === "checkbox" || type === "radio");
    const isButton = tag === "BUTTON";

    if (target.isContentEditable || tag === "TEXTAREA" || tag === "SELECT") return;
    if (tag === "INPUT" && !isRange && !isCheck) return;
    // Keep native keyboard behavior for the control that currently has focus.
    if ((isButton || isCheck) && isSpace) return;
    if (isButton && key === "enter") return;
    if (isRange && (isSpace || key === "arrowleft" || key === "arrowright" || key === "arrowup" || key === "arrowdown")) return;

    if (key === "arrowleft" || key === "arrowright") {
      state.angle += key === "arrowleft" ? -5 : 5;
      updateAngleReadout();
      dirty = true;
      event.preventDefault();
    } else if (isSpace) {
      setAuto(!state.auto);
      event.preventDefault();
    } else if (key === "e") {
      setExploded(state.targetSpacing === 1);
    } else if (key === "r") {
      resetView();
    }
  });

  window.addEventListener("resize", fitCanvas);
  if ("ResizeObserver" in window) {
    new ResizeObserver(fitCanvas).observe(document.getElementById("canvasShell"));
  }

  for (let z = 0; z < model.depth; z++) {
    const line = document.createElement("i");
    line.style.setProperty("--i", z);
    layerDiagram.appendChild(line);
  }

  function tick(now) {
    const dt = Math.min(64, now - lastTime);
    lastTime = now;
    if (state.auto && !state.dragging) {
      state.angle = (state.angle + dt * .009) % 360;
      updateAngleReadout();
      dirty = true;
    }
    if (spacingAnimation) {
      const t = Math.min(1, (now - spacingAnimation.start) / spacingAnimation.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      state.spacing = spacingAnimation.from + (spacingAnimation.to - spacingAnimation.from) * eased;
      if (t === 1) {
        state.spacing = spacingAnimation.to;
        spacingAnimation = null;
      }
      dirty = true;
    }
    if (dirty) render();
    requestAnimationFrame(tick);
  }

  // Browser-run geometry checks: every neighboring pair of slices must touch at all angles.
  function validateStack(step = 5, squashes = [.55, .75, 1]) {
    const failures = [];
    let checks = 0;
    const masks = [];
    const oldAngle = state.angle;
    const oldSquash = state.squash;
    const oldSpacing = state.spacing;

    function maskFor(z, angle, squash) {
      const mask = new Uint8Array(SW * SH);
      const slice = model.slices[z];
      const c = Math.cos(angle), s = Math.sin(angle);
      for (let py = 0; py < SH; py++) {
        for (let px = 0; px < SW; px++) {
          const rx = px - GROUND.x;
          const ry = (py - GROUND.y + z) / squash;
          const sx = Math.floor(c * rx + s * ry + SOURCE_CX);
          const sy = Math.floor(-s * rx + c * ry + SOURCE_CY);
          if (sx >= 0 && sx < model.width && sy >= 0 && sy < model.height &&
            slice.rgba[(sy * model.width + sx) * 4 + 3]) mask[py * SW + px] = 1;
        }
      }
      return mask;
    }

    function touches(a, b) {
      for (let y = 0; y < SH; y++) {
        for (let x = 0; x < SW; x++) {
          if (!a[y * SW + x]) continue;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx, yy = y + dy;
              if (xx >= 0 && xx < SW && yy >= 0 && yy < SH && b[yy * SW + xx]) return true;
            }
          }
        }
      }
      return false;
    }

    for (const squash of squashes) {
      for (let degrees = 0; degrees < 360; degrees += step) {
        masks.length = 0;
        for (let z = 0; z < model.depth; z++) {
          const mask = maskFor(z, degrees * Math.PI / 180, squash);
          if (!mask.some(Boolean)) failures.push({ type: "empty", degrees, squash, z });
          masks.push(mask);
        }
        for (let z = 0; z < model.depth - 1; z++) {
          checks++;
          if (!touches(masks[z], masks[z + 1])) {
            failures.push({ type: "gap", degrees, squash, layers: [z, z + 1] });
          }
        }
      }
    }

    state.angle = oldAngle;
    state.squash = oldSquash;
    state.spacing = oldSpacing;
    return {
      ok: failures.length === 0 && model.width === 24 && model.height === 43 && model.depth === 15,
      dimensions: [model.width, model.height, model.depth],
      voxels: model.voxelCount,
      neighborChecks: checks,
      failures
    };
  }

  window.SpriteStack = {
    model,
    state,
    render,
    validateStack,
    setAngle(degrees) {
      state.angle = degrees;
      updateAngleReadout();
      dirty = true;
      render();
    },
    setTilt(value) {
      state.squash = value;
      tiltSlider.value = String(value);
      tiltValue.textContent = `${Math.round(value * 100)}%`;
      dirty = true;
      render();
    },
    setExploded(value) {
      state.targetSpacing = state.spacing = value ? 4 : 1;
      spacingAnimation = null;
      dirty = true;
      render();
    },
    canvas,
    scene
  };

  // Optional URL state makes exact views reproducible (and is handy for visual tests).
  const params = new URLSearchParams(location.search);
  if (params.has("angle")) state.angle = Number(params.get("angle")) || 0;
  if (params.has("tilt")) {
    state.squash = Math.max(.55, Math.min(1, Number(params.get("tilt")) || .75));
    tiltSlider.value = String(state.squash);
    tiltValue.textContent = `${Math.round(state.squash * 100)}%`;
  }
  if (params.has("paused")) setAuto(false);
  if (params.has("explode")) {
    state.spacing = state.targetSpacing = 4;
    explodeToggle.checked = true;
    layerDiagram.classList.add("is-exploded");
    spacingReadout.textContent = "4 px apart";
  }

  fitCanvas();
  updateAngleReadout();
  render();
  requestAnimationFrame(tick);

  if (params.has("test")) {
    const result = validateStack();
    const output = document.createElement("pre");
    output.id = "testResults";
    output.hidden = true;
    output.textContent = JSON.stringify(result);
    document.body.appendChild(output);
    document.title = result.ok ? "PASS — Sprite Stack" : "FAIL — Sprite Stack";
    console.log(result);
  }
})();