// TumbleYard — renderer: sky, ground, parts, stress glow, particles.
// One job: everything the player sees on the canvas.

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.clouds = [];
    const rng = makeRng(7);
    for (let i = 0; i < 6; i++) {
      this.clouds.push({ x: rng() * 1280, y: 40 + rng() * 140, s: 0.6 + rng() * 0.9, v: 0.08 + rng() * 0.12 });
    }
  }

  draw(game) {
    const ctx = this.ctx;
    const W = CFG.viewWidth;
    const H = CFG.viewHeight;
    const C = CFG.colors;
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, C.skyTop);
    sky.addColorStop(1, C.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Sun.
    ctx.fillStyle = C.sun;
    ctx.beginPath();
    ctx.arc(1120, 90, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.35)';
    ctx.beginPath();
    ctx.arc(1120, 90, 58, 0, Math.PI * 2);
    ctx.fill();
    // Clouds drift.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of this.clouds) {
      c.x += c.v;
      if (c.x > W + 120) c.x = -120;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 56 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 34 * c.s, c.y + 6 * c.s, 40 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 36 * c.s, c.y + 8 * c.s, 36 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hills.
    ctx.fillStyle = C.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, CFG.groundY);
    ctx.quadraticCurveTo(300, 560, 640, CFG.groundY);
    ctx.quadraticCurveTo(980, 600, 1280, CFG.groundY);
    ctx.closePath();
    ctx.fill();
    // Ground: dirt + grass top, drawn from the physics segments.
    ctx.strokeStyle = C.ground;
    ctx.lineCap = 'round';
    for (const s of game.phys.ground) {
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1 + 13);
      ctx.lineTo(s.x2, s.y2 + 13);
      ctx.stroke();
      ctx.strokeStyle = C.groundTop;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.strokeStyle = C.ground;
    }
    // Flag and star markers.
    if (game.flag) this.drawFlag(ctx, game.flag.x, game.flag.y);
    if (game.star) this.drawStar(ctx, game.star.x, game.star.y, 26, '#ffd94d');
    this.drawParts(ctx, game);
    this.drawParticles(ctx, game);
  }

  drawFlag(ctx, x, y) {
    ctx.strokeStyle = '#5b4636';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 90);
    ctx.stroke();
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath();
    ctx.moveTo(x, y - 90);
    ctx.lineTo(x + 52, y - 76);
    ctx.lineTo(x, y - 62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('FINISH', x + 6, y - 70);
  }

  drawStar(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const px = x + Math.cos(ang) * rr;
      const py = y + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  drawParts(ctx, game) {
    const phys = game.phys;
    const C = CFG.colors;
    // Ropes first (behind everything).
    ctx.strokeStyle = C.rope;
    ctx.lineWidth = 3;
    for (const rope of phys.ropes) {
      ctx.beginPath();
      let started = false;
      for (const idx of rope.pts) {
        const p = phys.points[idx];
        if (p.dead) continue;
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    // Beams: wood and steel, glowing red as they near breaking.
    for (const b of phys.beams) {
      if (b.broken) continue;
      const pa = phys.points[b.a];
      const pb = phys.points[b.b];
      if (pa.dead || pb.dead) continue;
      const stress = clamp(b.strain / b.maxStrain, 0, 1);
      let base = b.material === 'steel' ? C.steel : b.material === 'crate' ? C.crateDark : C.wood;
      if (stress > 0.45) {
        base = this.mix(base, C.stress, (stress - 0.45) / 0.55);
      }
      ctx.strokeStyle = base;
      ctx.lineWidth = b.material === 'steel' ? 7 : 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      // Bolts at the joints.
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, 3, 0, Math.PI * 2);
      ctx.arc(pb.x, pb.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crates, balls, wheels, carts.
    for (const part of game.parts.list) {
      if (part.dead) continue;
      if (part.kind === 'crate') this.drawCrate(ctx, game, part);
      else if (part.kind === 'ball' || part.kind === 'wrecker') this.drawBall(ctx, game, part);
      else if (part.kind === 'wheel') this.drawWheel(ctx, game, part);
      else if (part.kind === 'car') this.drawCar(ctx, game, part);
    }
  }

  drawCrate(ctx, game, part) {
    const pts = part.pts.map((i) => game.phys.points[i]);
    if (pts.some((p) => p.dead)) return;
    const cx = (pts[0].x + pts[2].x) / 2;
    const cy = (pts[0].y + pts[2].y) / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x));
    const s = CFG.crateSize;
    ctx.fillStyle = CFG.colors.crate;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = CFG.colors.crateDark;
    ctx.lineWidth = 3;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.beginPath();
    ctx.moveTo(-s / 2, -s / 2);
    ctx.lineTo(s / 2, s / 2);
    ctx.moveTo(s / 2, -s / 2);
    ctx.lineTo(-s / 2, s / 2);
    ctx.stroke();
    ctx.restore();
  }

  drawBall(ctx, game, part) {
    const p = game.phys.points[part.pts[0]];
    if (!p || p.dead) return;
    const r = part.data.r || CFG.ballRadius;
    const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, '#ff8a5c');
    g.addColorStop(1, CFG.colors.ball);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawWheel(ctx, game, part) {
    const p = game.phys.points[part.pts[0]];
    if (!p || p.dead) return;
    const r = part.data.r || CFG.wheelRadius;
    ctx.fillStyle = CFG.colors.wheel;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d7dee8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b2f36';
    ctx.lineWidth = 3;
    const a = (game.frame * 0.15) % (Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * r * 0.8, p.y + Math.sin(a) * r * 0.8);
    ctx.stroke();
  }

  drawCar(ctx, game, part) {
    const pts = part.pts.map((i) => game.phys.points[i]);
    if (pts.some((p) => p.dead)) return;
    // Wheels first.
    this.drawWheel(ctx, game, { pts: [part.pts[2]], data: { r: CFG.wheelRadius } });
    this.drawWheel(ctx, game, { pts: [part.pts[3]], data: { r: CFG.wheelRadius } });
    // Chassis: a little truck body.
    const [a, b] = [pts[0], pts[1]];
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = '#3fa7d6';
    ctx.fillRect(-36, -34, 72, 28);
    ctx.fillStyle = '#2b7ea6';
    ctx.fillRect(-36, -34, 72, 8);
    ctx.fillStyle = '#bfe9ff';
    ctx.fillRect(8, -30, 20, 16);
    ctx.restore();
  }

  drawParticles(ctx, game) {
    for (const pt of game.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.s / 2, pt.y - pt.s / 2, pt.s, pt.s);
    }
    ctx.globalAlpha = 1;
  }

  mix(hexA, hexB, t) {
    const pa = [1, 3, 5].map((i) => parseInt(hexA.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(hexB.slice(i, i + 2), 16));
    const out = pa.map((v, i) => Math.round(lerp(v, pb[i], t)));
    return `rgb(${out[0]},${out[1]},${out[2]})`;
  }
}
