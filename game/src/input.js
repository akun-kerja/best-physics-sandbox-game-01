// TumbleYard — input: toolbar tools, mouse placement, dragging, flinging.
// One job: turn pointer and keyboard events into game actions.

class Input {
  constructor(game, canvas) {
    this.game = game;
    this.canvas = canvas;
    this.tool = 'beamWood';
    this.down = false;
    this.startX = 0;
    this.startY = 0;
    this.curX = 0;
    this.curY = 0;
    this.grabbed = -1;
    this.grabDX = 0;
    this.grabDY = 0;
    this.sling = null; // {part, ax, ay} while aiming a tower ball
    this.dragBeam = null; // preview for beam tools
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointerleave', () => { this.down = false; this.dragBeam = null; });
    window.addEventListener('keydown', (e) => this.onKey(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (CFG.viewWidth / r.width), y: (e.clientY - r.top) * (CFG.viewHeight / r.height) };
  }

  snap(v) {
    return Math.round(v / 20) * 20;
  }

  onDown(e) {
    const game = this.game;
    if (game.shotMode) return;
    const { x, y } = this.pos(e);
    this.down = true;
    this.startX = x;
    this.startY = y;
    this.curX = x;
    this.curY = y;
    const tool = this.tool;
    if (tool === 'grab') {
      const idx = game.phys.nearestPoint(x, y, 40);
      if (idx >= 0) {
        this.grabbed = idx;
        this.grabDX = game.phys.points[idx].x - x;
        this.grabDY = game.phys.points[idx].y - y;
      }
    } else if (tool === 'beamWood' || tool === 'beamSteel') {
      this.dragBeam = { x1: this.snap(x), y1: this.snap(y), x2: this.snap(x), y2: this.snap(y) };
    } else if (tool === 'ball') {
      game.parts.makeBall(this.snap(x), this.snap(y));
      game.audio.pop();
    } else if (tool === 'crate') {
      if (game.levels.current === 'stack' && game.levels.cratesLeft <= 0) {
        game.flash('No crates left!');
        return;
      }
      game.parts.makeCrate(this.snap(x), this.snap(y));
      if (game.levels.current === 'stack') game.levels.cratesLeft--;
      game.audio.pop();
      game.updateHud();
    } else if (tool === 'wheel') {
      game.parts.makeWheel(x, y);
      game.audio.pop();
    } else if (tool === 'car') {
      game.parts.makeCar(x, y - 20, 1);
      game.audio.pop();
    } else if (tool === 'rope') {
      this.dragBeam = { x1: x, y1: y, x2: x, y2: y, rope: true };
    } else if (tool === 'erase') {
      const idx = game.phys.nearestPoint(x, y, 30);
      if (idx >= 0) game.eraseAt(idx);
    }
    // Tower mode: grabbing the sling ball aims a fling.
    if (game.levels.current === 'tower' && game.slingBall && !game.slingBall.dead) {
      const p = game.phys.points[game.slingBall.pts[0]];
      if (dist2(x, y, p.x, p.y) < 60 * 60) {
        this.sling = { part: game.slingBall, ax: p.x, ay: p.y };
        this.grabbed = game.slingBall.pts[0];
        this.grabDX = p.x - x;
        this.grabDY = p.y - y;
      }
    }
  }

  onMove(e) {
    const { x, y } = this.pos(e);
    this.curX = x;
    this.curY = y;
    if (!this.down) return;
    if (this.dragBeam) {
      this.dragBeam.x2 = this.tool === 'rope' ? x : this.snap(x);
      this.dragBeam.y2 = this.tool === 'rope' ? y : this.snap(y);
    }
    if (this.grabbed >= 0) {
      const p = this.game.phys.points[this.grabbed];
      if (p && !p.dead) {
        // Dragging: pull the point toward the pointer (strong spring).
        p.x = x + this.grabDX;
        p.y = y + this.grabDY;
        p.px = p.x;
        p.py = p.y;
      }
    }
  }

  onUp(e) {
    const game = this.game;
    const { x, y } = this.pos(e);
    this.down = false;
    // Release a flung tower ball: velocity from the pull.
    if (this.sling) {
      const p = game.phys.points[this.sling.part.pts[0]];
      const vx = (this.sling.ax - p.x) * 0.16;
      const vy = (this.sling.ay - p.y) * 0.16;
      p.px = p.x - vx;
      p.py = p.y - vy;
      this.sling.part.data.sling = false;
      game.audio.whoosh();
      this.sling = null;
      this.grabbed = -1;
      return;
    }
    this.grabbed = -1;
    if (this.dragBeam) {
      const d = this.dragBeam;
      this.dragBeam = null;
      const len = Math.sqrt(dist2(d.x1, d.y1, d.x2, d.y2));
      if (len < 24) return;
      if (d.rope) {
        game.parts.makeRope(d.x1, d.y1, d.x2, d.y2);
        game.audio.pop();
        return;
      }
      const material = this.tool === 'beamSteel' ? 'steel' : 'wood';
      const lvl = game.levels;
      if (lvl.current === 'bridge') {
        if (material === 'wood' && lvl.woodLeft <= 0) return game.flash('Out of wood beams!');
        if (material === 'steel' && lvl.steelLeft <= 0) return game.flash('Out of steel beams!');
        if (material === 'wood') lvl.woodLeft--;
        else lvl.steelLeft--;
        game.updateHud();
      }
      game.parts.makeBeam(d.x1, d.y1, d.x2, d.y2, material);
      game.audio.thock();
    }
  }

  onKey(e) {
    const game = this.game;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const tool = CFG.tools.find((t) => t.key === e.key);
    if (tool) {
      this.setTool(tool.id);
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      game.togglePause();
    } else if (e.key === 'g' || e.key === 'G') {
      game.flipGravity();
    } else if (e.key === 'c' || e.key === 'C') {
      game.clearParts();
    } else if (e.key === 'r' || e.key === 'R') {
      game.levels.start(game.levels.current);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      game.drive(e.key === 'ArrowRight' ? 1 : -1);
    }
  }

  setTool(id) {
    this.tool = id;
    this.dragBeam = null;
    document.querySelectorAll('#toolbar button').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === id);
    });
    const t = CFG.tools.find((x) => x.id === id);
    const hint = document.getElementById('tool-hint');
    if (hint && t) hint.textContent = `${t.name} — ${t.hint}`;
  }
}
