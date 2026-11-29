// TumbleYard — parts: every thing the player can build or spawn, and the
// preset structures the challenges and the screenshot scenes use.
// A "part" groups physics points so the game can draw, count and erase it.

class Parts {
  constructor(phys) {
    this.phys = phys;
    this.list = []; // {kind, pts, beams, data, dead}
  }

  register(kind, pts, beams, data = {}) {
    const part = { kind, pts, beams, data, dead: false };
    this.list.push(part);
    return part;
  }

  /** A beam between two points (snapped to existing joints when close). */
  makeBeam(x1, y1, x2, y2, material) {
    const a = this.findJoint(x1, y1) ?? this.phys.addPoint(x1, y1, { r: 3 });
    const b = this.findJoint(x2, y2) ?? this.phys.addPoint(x2, y2, { r: 3 });
    const beam = this.phys.addBeam(a, b, material);
    return this.register('beam', [a, b], [beam], { material });
  }

  /** A joint is an existing beam endpoint within snap range: beams connect. */
  findJoint(x, y) {
    for (const part of this.list) {
      if (part.dead || part.kind !== 'beam') continue;
      for (const idx of part.pts) {
        const p = this.phys.points[idx];
        if (!p.dead && dist2(x, y, p.x, p.y) < 14 * 14) return idx;
      }
    }
    return null;
  }

  makeBall(x, y, r = CFG.ballRadius) {
    const idx = this.phys.addPoint(x, y, { r, inv: 1 / CFG.ballMass });
    return this.register('ball', [idx], [], { r });
  }

  makeCrate(x, y) {
    // A crate is four corner points held square by beams + diagonals.
    const h = CFG.crateSize / 2;
    const corners = [
      this.phys.addPoint(x - h, y - h, { r: 4 }),
      this.phys.addPoint(x + h, y - h, { r: 4 }),
      this.phys.addPoint(x + h, y + h, { r: 4 }),
      this.phys.addPoint(x - h, y + h, { r: 4 }),
    ];
    const beams = [];
    const stiff = { maxStrain: 0.5, stiff: 1.0 };
    const link = (a, b) => {
      const pa = this.phys.points[a];
      const pb = this.phys.points[b];
      const rest = Math.sqrt(dist2(pa.x, pa.y, pb.x, pb.y));
      this.phys.beams.push({ a, b, rest, stiff: stiff.stiff, maxStrain: stiff.maxStrain, material: 'crate', broken: false, strain: 0 });
      beams.push(this.phys.beams.length - 1);
    };
    link(corners[0], corners[1]);
    link(corners[1], corners[2]);
    link(corners[2], corners[3]);
    link(corners[3], corners[0]);
    link(corners[0], corners[2]);
    link(corners[1], corners[3]);
    return this.register('crate', corners, beams, { size: CFG.crateSize });
  }

  makeWheel(x, y) {
    const idx = this.phys.addPoint(x, y, { r: CFG.wheelRadius, motor: 0, power: 0.9 });
    return this.register('wheel', [idx], [], { r: CFG.wheelRadius });
  }

  /** A motor cart: chassis beam + two driven wheels on springy struts. */
  makeCar(x, y, drive = 1) {
    const chassisA = this.phys.addPoint(x - 34, y - 8, { r: 4 });
    const chassisB = this.phys.addPoint(x + 34, y - 8, { r: 4 });
    const wheelA = this.phys.addPoint(x - 22, y + 16, { r: CFG.wheelRadius, motor: drive, power: 0.85 });
    const wheelB = this.phys.addPoint(x + 22, y + 16, { r: CFG.wheelRadius, motor: drive, power: 0.85 });
    const beams = [];
    const link = (a, b, mat) => beams.push(this.phys.addBeam(a, b, mat));
    link(chassisA, chassisB, 'steel');
    link(chassisA, wheelA, 'steel');
    link(chassisB, wheelB, 'steel');
    link(chassisA, wheelB, 'steel');
    link(chassisB, wheelA, 'steel');
    return this.register('car', [chassisA, chassisB, wheelA, wheelB], beams, { drive });
  }

  /** A hanging rope from a fixed anchor; returns the free-end point index. */
  makeRope(x1, y1, x2, y2) {
    const links = Math.max(4, Math.round(Math.sqrt(dist2(x1, y1, x2, y2)) / 22));
    const end = this.phys.addRope(x1, y1, x2, y2, links);
    return this.register('rope', [end], [], { links });
  }

  /** A wrecking ball: rope + heavy ball at its end. */
  makeWrecker(x, y, len) {
    const end = this.phys.addRope(x, y, x, y + len, 8);
    const p = this.phys.points[end];
    p.r = CFG.ballRadius + 8;
    p.inv = 1 / 2.2;
    return this.register('wrecker', [end], [], { r: p.r });
  }

  removePart(part) {
    if (!part || part.dead) return;
    part.dead = true;
    for (const idx of part.pts) this.phys.removePoint(idx);
  }

  live(kind) {
    return this.list.filter((p) => !p.dead && (!kind || p.kind === kind));
  }

  count(kind) {
    return this.live(kind).length;
  }
}

/** Preset structures, shared by the challenges and the screenshot scenes. */
const Presets = {
  /** A truss bridge: the roadway (deck) on top, the truss hanging below it.
   *  The bracing must stay below the deck — a diagonal rising through the
   *  roadway blocks the cart's wheels, and a wheel that drops between the
   *  deck joints wedges in the X-bracing instead of rolling across. */
  trussBridge(parts, x1, x2, y, material) {
    const n = 6;
    const step = (x2 - x1) / n;
    const deck = [];
    const bottom = [];
    for (let i = 0; i <= n; i++) {
      deck.push([x1 + i * step, y]);
      bottom.push([x1 + i * step, y + 40]);
    }
    const made = [];
    for (let i = 0; i < n; i++) {
      made.push(parts.makeBeam(deck[i][0], deck[i][1], deck[i + 1][0], deck[i + 1][1], material));
      made.push(parts.makeBeam(bottom[i][0], bottom[i][1], bottom[i + 1][0], bottom[i + 1][1], material));
      made.push(parts.makeBeam(deck[i][0], deck[i][1], bottom[i][0], bottom[i][1], material));
      made.push(parts.makeBeam(deck[i][0], deck[i][1], bottom[i + 1][0], bottom[i + 1][1], material));
    }
    // The ends sit on the banks: pin the two end deck joints to the ground.
    const endA = parts.phys.nearestPoint(x1, y, 8);
    const endB = parts.phys.nearestPoint(x2, y, 8);
    if (endA >= 0) parts.phys.points[endA].inv = 0;
    if (endB >= 0) parts.phys.points[endB].inv = 0;
    return made;
  },

  /** A crate tower: rows of crates stacked on a platform. */
  crateTower(parts, x, baseY, cols, rows) {
    const made = [];
    const s = CFG.crateSize + 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ox = (c - (cols - 1) / 2) * s;
        made.push(parts.makeCrate(x + ox, baseY - s / 2 - r * s));
      }
    }
    return made;
  },

  /** A launch ramp: a rigid triangle — sloped deck, back post, base along
   *  the ground — so every beam shares the same three joints and the ramp
   *  cannot fall apart. The base joints are pinned to the ground: the
   *  triangle's weight is all on the high end, so unpinned it tips over,
   *  gains speed, tunnels through the thin ground line and falls away. */
  launchRamp(parts, x, y) {
    const made = [];
    made.push(parts.makeBeam(x, y, x + 150, y - 90, 'wood'));
    made.push(parts.makeBeam(x + 150, y - 90, x + 150, y, 'wood'));
    made.push(parts.makeBeam(x, y, x + 150, y, 'wood'));
    const baseA = parts.phys.nearestPoint(x, y, 8);
    const baseB = parts.phys.nearestPoint(x + 150, y, 8);
    if (baseA >= 0) parts.phys.points[baseA].inv = 0;
    if (baseB >= 0) parts.phys.points[baseB].inv = 0;
    return made;
  },

  /** A yard crane: a short wide tower, short jib, counter-jib and a hanging
   *  wrecker. Short and wide on purpose: a tall narrow tower folds under
   *  the jib's torque (the beams stretch within their limit and the tower
   *  pancakes to the ground without a single beam breaking). */
  yardCrane(parts, x, baseY) {
    const made = [];
    const half = 40;
    const levels = 3;
    const top = baseY - levels * 60;
    // Tower: two columns with cross braces, base bolted to the ground.
    for (let i = 0; i < levels; i++) {
      const y0 = baseY - i * 60;
      const y1 = baseY - (i + 1) * 60;
      made.push(parts.makeBeam(x - half, y0, x - half, y1, 'steel'));
      made.push(parts.makeBeam(x + half, y0, x + half, y1, 'steel'));
      made.push(parts.makeBeam(x - half, y0, x + half, y1, 'steel'));
      made.push(parts.makeBeam(x + half, y0, x - half, y1, 'steel'));
    }
    const baseA = parts.phys.nearestPoint(x - half, baseY, 8);
    const baseB = parts.phys.nearestPoint(x + half, baseY, 8);
    if (baseA >= 0) parts.phys.points[baseA].inv = 0;
    if (baseB >= 0) parts.phys.points[baseB].inv = 0;
    // Short jib (right) and counter-jib (left), mast up from the tower top.
    made.push(parts.makeBeam(x, top, x + 110, top - 26, 'steel'));
    made.push(parts.makeBeam(x, top, x - 70, top - 10, 'steel'));
    made.push(parts.makeBeam(x, top, x, top - 60, 'steel'));
    made.push(parts.makeBeam(x, top - 60, x + 110, top - 26, 'steel'));
    // Guy struts from the mast top to the ground on both sides.
    made.push(parts.makeBeam(x, top - 60, x - 160, baseY, 'steel'));
    made.push(parts.makeBeam(x, top - 60, x + 170, baseY, 'steel'));
    const guyA = parts.phys.nearestPoint(x - 160, baseY, 8);
    const guyB = parts.phys.nearestPoint(x + 170, baseY, 8);
    if (guyA >= 0) parts.phys.points[guyA].inv = 0;
    if (guyB >= 0) parts.phys.points[guyB].inv = 0;
    parts.makeWrecker(x + 100, top - 30, 130);
    return made;
  },
};
