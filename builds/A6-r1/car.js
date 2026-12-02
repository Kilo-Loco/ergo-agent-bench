/*
 * 1994 Club Sport — a small voxel model, written as geometry rather than image assets.
 * Coordinates: x = across the car, y = front → back, z = ground → roof.
 * The volume is cut into 15 horizontal, top-down slices for the renderer.
 */
(function () {
  "use strict";

  const W = 24;
  const H = 43;
  const D = 15;

  const PALETTE = [
    null,       // 0: empty
    "#101522", // 1: ink / deepest shade
    "#171b29", // 2: tire
    "#252c3d", // 3: tire top
    "#343e52", // 4: dark rim
    "#8293a8", // 5: rim
    "#bcc9d2", // 6: rim highlight
    "#152c55", // 7: deep blue side
    "#1d4385", // 8: blue shade
    "#285aa6", // 9: body blue
    "#3474c6", // 10: body light
    "#4b88d4", // 11: body highlight
    "#e4ebf0", // 12: white stripe
    "#a5b7c8", // 13: stripe shade
    "#102941", // 14: dark glass
    "#163b56", // 15: glass
    "#20566c", // 16: glass light
    "#4b8d99", // 17: glass reflection
    "#e8d89a", // 18: headlight
    "#fff2c0", // 19: headlight highlight
    "#a83246", // 20: tail light
    "#ef5c5c", // 21: tail highlight
    "#283044", // 22: bumper / underbody
    "#3d4960"  // 23: underbody top
  ];

  const P = {
    AIR: 0,
    BODY: 1,
    UNDER: 2,
    GLASS: 3,
    ROOF: 4,
    TIRE: 5,
    RIM: 6,
    STRIPE: 7,
    HEADLIGHT: 8,
    TAILLIGHT: 9,
    BUMPER: 10
  };

  // One byte per voxel keeps the source model small and easy to inspect.
  const parts = Array.from({ length: D }, () => new Uint8Array(W * H));
  const at = (x, y) => y * W + x;
  const valid = (x, y, z) => x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D;

  function set(x, y, z, part) {
    if (valid(x, y, z)) parts[z][at(x, y)] = part;
  }

  function get(x, y, z) {
    return valid(x, y, z) ? parts[z][at(x, y)] : P.AIR;
  }

  // Half-width silhouette of the lower body, from the front bumper to the tail.
  const profile = Array(H).fill(null);
  function band(y0, y1, x0, x1) {
    for (let y = y0; y <= y1; y++) profile[y] = [x0, x1];
  }
  band(1, 1, 8, 15);
  band(2, 2, 7, 16);
  band(3, 3, 6, 17);
  band(4, 4, 5, 18);
  band(5, 6, 4, 19);
  band(7, 31, 3, 20);
  band(32, 35, 2, 21);
  band(36, 37, 3, 20);
  band(38, 39, 4, 19);
  band(40, 40, 5, 18);
  band(41, 41, 7, 16);

  function fillBodyRow(y, z, inset, part) {
    const span = profile[y];
    if (!span) return;
    for (let x = span[0] + inset; x <= span[1] - inset; x++) set(x, y, z, part);
  }

  // Chassis and floor pan. The ground layer is deliberately narrow.
  for (let y = 4; y <= 39; y++) fillBodyRow(y, 0, 3, P.UNDER);
  for (let y = 3; y <= 40; y++) fillBodyRow(y, 1, 2, P.UNDER);
  for (let y = 2; y <= 41; y++) fillBodyRow(y, 2, 1, P.UNDER);

  // Lower body and beltline. z=9 is the hood, trunk, and fender top.
  for (let y = 2; y <= 41; y++) fillBodyRow(y, 3, 1, P.BODY);
  for (let z = 4; z <= 9; z++) {
    for (let y = 1; y <= 41; y++) fillBodyRow(y, z, 0, P.BODY);
  }

  // Four rounded voxel tires, tucked into the corners of the body.
  const axles = [9, 33];
  const wheelCenters = [2.5, 20.5];
  for (const cy of axles) {
    for (const cx of wheelCenters) {
      const left = cx < 12;
      for (let z = 0; z <= 7; z++) {
        for (let y = cy - 5; y <= cy + 5; y++) {
          for (let x = Math.floor(cx - 3); x <= Math.ceil(cx + 3); x++) {
            const dx = (x - cx) / 2.65;
            const dy = (y - cy) / 4.35;
            const dz = (z - 3.5) / 3.8;
            if (dx * dx + dy * dy + dz * dz > 1) continue;

            let part = P.TIRE;
            const outerFace = left ? x <= 1 : x >= 22;
            const nearHub = Math.abs(y - cy) <= (z === 2 || z === 5 ? 1 : 2);
            if (outerFace && z >= 2 && z <= 5 && nearHub) part = P.RIM;
            set(x, y, z, part);
          }
        }
      }
    }
  }

  // Cabin: a tapered glasshouse with a body-colored frame.
  function cabinSpan(z, y) {
    if (z >= 7 && z <= 9) {
      if (y === 15 || y === 33) return [7, 16];
      if (y === 16 || y === 32) return [6, 17];
      if (y >= 17 && y <= 31) return [5, 18];
    } else if (z === 10) {
      if (y >= 17 && y <= 32) return [6, 17];
    } else if (z === 11) {
      if (y >= 18 && y <= 31) return [6, 17];
    } else if (z === 12) {
      if (y >= 19 && y <= 30) return [6, 17];
    } else if (z === 13) {
      if (y >= 21 && y <= 29) return [7, 16];
    } else if (z === 14) {
      if (y >= 22 && y <= 28) return [8, 15];
    }
    return null;
  }

  for (let z = 7; z <= 14; z++) {
    for (let y = 15; y <= 33; y++) {
      const span = cabinSpan(z, y);
      if (!span) continue;
      for (let x = span[0]; x <= span[1]; x++) {
        const edge = x === span[0] || x === span[1] || !cabinSpan(z, y - 1) || !cabinSpan(z, y + 1);
        let part;
        if (z <= 7) part = P.BODY;
        else if (z <= 11) part = edge ? P.BODY : P.GLASS;
        else if (z === 12 && (y === 19 || y === 30) && !edge) part = P.GLASS;
        else part = P.ROOF;
        set(x, y, z, part);
      }
    }
  }

  // Upper fender rails keep the middle of the car visually connected above the hood.
  for (let y = 8; y <= 36; y++) {
    const span = profile[y];
    if (!span) continue;
    for (const x of [span[0], span[0] + 1, span[1] - 1, span[1]]) set(x, y, 10, P.BODY);
  }

  // Mirrors and a small, period-correct rear wing.
  set(2, 19, 9, P.BODY);
  set(2, 19, 10, P.BODY);
  set(21, 19, 9, P.BODY);
  set(21, 19, 10, P.BODY);
  for (let x = 4; x <= 19; x++) {
    set(x, 38, 10, P.BODY);
    set(x, 39, 10, P.BODY);
  }
  for (let x = 5; x <= 18; x++) set(x, 38, 11, P.BODY);
  set(4, 38, 11, P.BODY);
  set(19, 38, 11, P.BODY);

  // Lights sit on real top-facing surfaces so they remain visible after slicing.
  for (const x of [6, 7, 8, 15, 16, 17]) set(x, 3, 9, P.HEADLIGHT);
  for (const x of [7, 8, 9, 14, 15, 16]) set(x, 2, 8, P.HEADLIGHT);
  for (const x of [5, 6, 7, 16, 17, 18]) set(x, 40, 9, P.TAILLIGHT);
  for (const x of [8, 9, 13, 14]) set(x, 41, 8, P.TAILLIGHT);

  // Dark lower trim, kept off the upper surfaces to avoid a contour on every slice.
  for (let x = 8; x <= 15; x++) {
    set(x, 2, 5, P.BUMPER);
    set(x, 3, 5, P.BUMPER);
    set(x, 41, 5, P.BUMPER);
  }

  // A two-pixel racing stripe follows only the highest surface of each column.
  // Painting it through every slice would make white dashes down the car's sides.
  for (let y = 1; y <= 41; y++) {
    for (const x of [11, 12]) {
      for (let z = D - 1; z >= 0; z--) {
        const part = get(x, y, z);
        if (part === P.AIR) continue;
        if (part === P.BODY || part === P.ROOF || part === P.GLASS) set(x, y, z, P.STRIPE);
        break;
      }
    }
  }

  // Shade the voxel volume once. Horizontal top surfaces are light; exposed sides are deep blue.
  const volume = Array.from({ length: D }, () => new Uint8Array(W * H));
  function isEdge(x, y, z) {
    return !get(x - 1, y, z) || !get(x + 1, y, z) || !get(x, y - 1, z) || !get(x, y + 1, z);
  }

  for (let z = 0; z < D; z++) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const part = get(x, y, z);
        if (part === P.AIR) continue;
        const top = z === D - 1 || !get(x, y, z + 1);
        const edge = isEdge(x, y, z);
        let color = 1;

        if (part === P.BODY) {
          if (top) color = edge ? 8 : (x < 12 ? 10 : 9);
          else color = edge ? (x < 12 ? 8 : 7) : 7;
        } else if (part === P.UNDER) {
          color = top ? 23 : 22;
        } else if (part === P.GLASS) {
          if (top) {
            const reflection = (x === 7 || x === 8) && y >= 17 && y <= 20 && z >= 9;
            color = edge ? 14 : reflection ? 17 : (z >= 10 ? 16 : 15);
          } else color = edge ? 14 : 15;
        } else if (part === P.ROOF) {
          color = top ? (edge ? 9 : 10) : 8;
        } else if (part === P.TIRE) {
          color = top ? 3 : (edge ? 2 : 1);
        } else if (part === P.RIM) {
          color = top ? 6 : (edge ? 4 : 5);
        } else if (part === P.STRIPE) {
          color = top ? 12 : 13;
        } else if (part === P.HEADLIGHT) {
          color = top ? 19 : 18;
        } else if (part === P.TAILLIGHT) {
          color = top ? 21 : 20;
        } else if (part === P.BUMPER) {
          color = top ? 23 : 22;
        }

        volume[z][at(x, y)] = color;
      }
    }
  }

  const rgb = PALETTE.map(hex => {
    if (!hex) return [0, 0, 0, 0];
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
      255
    ];
  });

  // These are the actual horizontal cuts consumed by app.js.
  const slices = [];
  let voxelCount = 0;
  for (let z = 0; z < D; z++) {
    const pixels = new Uint8Array(W * H);
    const rgba = new Uint8ClampedArray(W * H * 4);
    let count = 0;
    for (let i = 0; i < W * H; i++) {
      const color = volume[z][i];
      pixels[i] = color;
      if (!color) continue;
      count++;
      rgba.set(rgb[color], i * 4);
    }
    voxelCount += count;
    slices.push({ z, width: W, height: H, pixels, rgba, count });
  }

  window.CarModel = Object.freeze({
    name: "1994 Club Sport",
    width: W,
    height: H,
    depth: D,
    palette: PALETTE,
    volume,
    slices,
    voxelCount
  });
})();