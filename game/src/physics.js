// TumbleYard — physics engine: verlet points, breakable beam constraints,
// circles, ropes and motor wheels. No library: this file is the whole engine.

class Physics {
  constructor() {
    this.points = []; // {x,y,px,py,inv,r,group,dead}
    this.beams = []; // {a,b,rest,stiff,maxStrain,material,broken}
    this.ropes = []; // {pts:[pointIdx...], rest}
    this.ground = []; // {x1,y1,x2,y2} static segments
    this.gravity = CFG.gravity;
    this.onBreak = null; // (beam, x, y) => void
    this.onImpact = null; // (x, y, strength) => void
    this.events = [];
  }

  addPoint(x, y, opts = {}) {
    const p = {
      x, y, px: x, py: y,
      inv: opts.inv ?? 1,
      r: opts.r ?? 0,
      group: opts.group ?? 0,
      motor: opts.motor ?? 0, // -1, 0, 1: wheel drive direction
      power: opts.power ?? 0,
      grounded: false,
      dead: false,
    };
    this.points.push(p);
    return this.points.length - 1;
  }

  addBeam(a, b, material) {
    const pa = this.points[a];
    const pb = this.points[b];
    const rest = Math.sqrt(dist2(pa.x, pa.y, pb.x, pb.y));
    const spec = CFG.beam[material] || CFG.beam.wood;
    const beam = {
      a, b, rest,
      stiff: spec.stiff,
      maxStrain: spec.maxStrain,
      material,
      broken: false,
      strain: 0,
    };
    this.beams.push(beam);
    return this.beams.length - 1;
  }

  /** A rope: a chain of points, each link only pulls (no push). */
  addRope(x1, y1, x2, y2, links) {
    const pts = [];
    for (let i = 0; i <= links; i++) {
      const t = i / links;
      pts.push(this.addPoint(lerp(x1, x2, t), lerp(y1, y2, t), { inv: 1, r: 2 }));
    }
    // First point is the anchor: pin it.
    this.points[pts[0]].inv = 0;
    const total = Math.sqrt(dist2(x1, y1, x2, y2));
    this.ropes.push({ pts, rest: total / links });
    return pts[pts.length - 1]; // the free end, for hanging things
  }

  setGround(segments) {
    this.ground = segments.map((s) => ({ x1: s[0], y1: s[1], x2: s[2], y2: s[3] }));
  }

  /** One fixed step (1/60 s), run as two half-steps: a fast point can never
   *  jump clean through the thin ground line in a single move. */
  step() {
    this.events.length = 0;
    for (let s = 0; s < 2; s++) {
      this.integrate(0.5);
      for (let pass = 0; pass < CFG.constraintPasses; pass++) {
        this.solveBeams();
        this.solveRopes();
        this.solveCircles();
        this.solveBeamContacts();
        this.solveGround();
      }
    }
    this.breakStrained();
  }

  /** Verlet integration for one half-step (gravity and motor drive halved). */
  integrate(scale) {
    const g = this.gravity * scale;
    for (const p of this.points) {
      if (p.dead || p.inv === 0) continue;
      const vx = (p.x - p.px) * CFG.damping;
      const vy = (p.y - p.py) * CFG.damping;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + g;
      // Motor wheels: while touching the ground, push along it — up to a
      // top speed of 5 px per step (2.5 per half-step), so a cart cruises
      // instead of accelerating until it flies off the world.
      if (p.motor !== 0 && p.grounded && vx * p.motor < 2.5) p.x += p.motor * p.power * scale;
      p.grounded = false;
    }
  }

  solveBeams() {
    for (const b of this.beams) {
      if (b.broken) continue;
      const pa = this.points[b.a];
      const pb = this.points[b.b];
      if (pa.dead || pb.dead) continue;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
      const diff = (d - b.rest) / d;
      const wSum = pa.inv + pb.inv;
      if (wSum === 0) continue;
      const k = b.stiff;
      pa.x += dx * diff * k * (pa.inv / wSum);
      pa.y += dy * diff * k * (pa.inv / wSum);
      pb.x -= dx * diff * k * (pb.inv / wSum);
      pb.y -= dy * diff * k * (pb.inv / wSum);
      b.strain = Math.abs(d - b.rest) / b.rest;
    }
  }

  solveRopes() {
    for (const rope of this.ropes) {
      for (let i = 0; i < rope.pts.length - 1; i++) {
        const pa = this.points[rope.pts[i]];
        const pb = this.points[rope.pts[i + 1]];
        if (pa.dead || pb.dead) continue;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
        if (d <= rope.rest) continue; // slack: a rope never pushes
        const diff = (d - rope.rest) / d;
        const wSum = pa.inv + pb.inv;
        if (wSum === 0) continue;
        pa.x += dx * diff * (pa.inv / wSum);
        pa.y += dy * diff * (pa.inv / wSum);
        pb.x -= dx * diff * (pb.inv / wSum);
        pb.y -= dy * diff * (pb.inv / wSum);
      }
    }
  }

  /** Circle-vs-circle: points with a radius push each other apart. */
  solveCircles() {
    const pts = this.points;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      if (a.dead || a.r <= 0) continue;
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        if (b.dead || b.r <= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const wSum = a.inv + b.inv;
        if (wSum === 0) continue;
        // A motor wheel touching anything counts as grounded: it can drive
        // on bridge beams, not only on the ground segments.
        if (a.motor !== 0) a.grounded = true;
        if (b.motor !== 0) b.grounded = true;
        const impact = Math.abs((a.x - a.px) - (b.x - b.px)) + Math.abs((a.y - a.py) - (b.y - b.py));
        a.x -= dx * push * (a.inv / wSum);
        a.y -= dy * push * (a.inv / wSum);
        b.x += dx * push * (b.inv / wSum);
        b.y += dy * push * (b.inv / wSum);
        if (impact > 3 && this.onImpact) this.events.push({ type: 'impact', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, s: impact });
      }
    }
  }

  /** Beam contact: a circle resting on a beam's span, not just its joints.
   *  Without this a wheel falls between two joints 47 px apart. Each beam is
   *  a capsule (segment + 5 px), and a motor wheel touching one is grounded.
   *  A point joined to either end of the beam by another beam is skipped:
   *  it belongs to the same assembly (a cart wheel under its own chassis
   *  beam), and pushing it out of that beam would fight the beam solver
   *  and pump energy into the cart until it flies off the world. */
  solveBeamContacts() {
    const radius = 5;
    const linked = new Set();
    for (const b of this.beams) {
      if (b.broken) continue;
      linked.add(b.a + ',' + b.b);
      linked.add(b.b + ',' + b.a);
    }
    for (const b of this.beams) {
      if (b.broken) continue;
      const a = this.points[b.a];
      const c = this.points[b.b];
      if (a.dead || c.dead) continue;
      const abx = c.x - a.x;
      const aby = c.y - a.y;
      const len2 = abx * abx + aby * aby;
      if (len2 < 1) continue;
      for (let pi = 0; pi < this.points.length; pi++) {
        const p = this.points[pi];
        if (p.dead || p.inv === 0 || p.r === 0) continue;
        if (pi === b.a || pi === b.b) continue;
        if (linked.has(pi + ',' + b.a) || linked.has(pi + ',' + b.b)) continue;
        let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
        t = Math.max(0, Math.min(1, t));
        const qx = a.x + abx * t;
        const qy = a.y + aby * t;
        const dx = p.x - qx;
        const dy = p.y - qy;
        const min = p.r + radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        p.x += dx * push;
        p.y += dy * push;
        if (p.motor !== 0) p.grounded = true;
      }
    }
  }

  /** Circles against the static ground segments. */
  solveGround() {
    for (const p of this.points) {
      if (p.dead) continue;
      for (const s of this.ground) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = clamp(t, 0, 1);
        const cx = s.x1 + dx * t;
        const cy = s.y1 + dy * t;
        const ox = p.x - cx;
        const oy = p.y - cy;
        const d = Math.sqrt(ox * ox + oy * oy);
        const min = p.r;
        if (d < min) {
          const push = min - d;
          const nx = d === 0 ? 0 : ox / d;
          const ny = d === 0 ? -1 : oy / d;
          p.x += nx * push;
          p.y += ny * push;
          // Friction: bleed off tangential slide.
          const vx = p.x - p.px;
          const vy = p.y - p.py;
          const tx = -ny;
          const ty = nx;
          const vt = vx * tx + vy * ty;
          p.px = p.x - (vx - tx * vt * 0.12);
          p.py = p.y - (vy - ty * vt * 0.12);
          p.grounded = true;
          if (Math.abs(vy) > 4 && this.onImpact) {
            this.events.push({ type: 'impact', x: p.x, y: p.y, s: Math.abs(vy) });
          }
        }
      }
    }
  }

  /** Snap every beam stretched past its limit. */
  breakStrained() {
    for (const b of this.beams) {
      if (b.broken || b.strain <= b.maxStrain) continue;
      b.broken = true;
      const pa = this.points[b.a];
      const pb = this.points[b.b];
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2;
      this.events.push({ type: 'break', x: mx, y: my, material: b.material });
      if (this.onBreak) this.onBreak(b, mx, my);
    }
  }

  /** Nearest live point within `radius` of (x, y), or -1. */
  nearestPoint(x, y, radius) {
    let best = -1;
    let bestD = radius * radius;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      if (p.dead) continue;
      const d = dist2(x, y, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Remove a point and every beam/rope touching it. */
  removePoint(idx) {
    const p = this.points[idx];
    if (!p || p.dead) return;
    p.dead = true;
    for (const b of this.beams) {
      if (!b.broken && (b.a === idx || b.b === idx)) b.broken = true;
    }
    for (const rope of this.ropes) {
      if (rope.pts.includes(idx)) rope.pts.forEach((i) => { this.points[i].dead = true; });
    }
  }

  /** Live beams only, for drawing and scoring. */
  liveBeams() {
    return this.beams.filter((b) => !b.broken);
  }
}
