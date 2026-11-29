// TumbleYard — main: the game object, the fixed-step loop, particles, HUD.
// One job: hold the whole game together and run it.

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.phys = new Physics();
    this.parts = new Parts(this.phys);
    this.levels = new Levels(this);
    this.renderer = new Renderer(canvas);
    this.audio = new AudioFX();
    this.input = new Input(this, canvas);
    this.shots = new Shots(this);
    this.particles = [];
    this.frame = 0;
    this.paused = false;
    this.shotMode = false;
    this.cart = null;
    this.flag = null;
    this.star = null;
    this.slingBall = null;
    this.knocked = 0;
    this.flashText = '';
    this.flashUntil = 0;
    this.phys.onBreak = (beam, x, y) => this.onBeamBreak(beam, x, y);
    this.phys.onImpact = null;
    this.buildToolbar();
    this.buildChallengeButtons();
    this.levels.start('bridge');
    this.updateHud();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  loop(t) {
    requestAnimationFrame((nt) => this.loop(nt));
    if (this.paused) return;
    const dt = Math.min(100, t - this.last);
    this.last = t;
    this.acc = (this.acc || 0) + dt;
    let steps = 0;
    while (this.acc >= 1000 / 60 && steps < 4) {
      this.phys.step();
      this.updateParticles();
      this.levels.tick();
      this.frame++;
      this.acc -= 1000 / 60;
      steps++;
    }
    this.render();
  }

  render() {
    this.renderer.draw(this);
    this.drawOverlay();
  }

  drawOverlay() {
    const ctx = this.renderer.ctx;
    // Beam-drag preview.
    const drag = this.input.dragBeam;
    if (drag) {
      ctx.strokeStyle = this.input.tool === 'beamSteel' ? CFG.colors.steel : CFG.colors.wood;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(drag.x1, drag.y1);
      ctx.lineTo(drag.x2, drag.y2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Sling aim line for the tower ball.
    if (this.input.sling) {
      const p = this.phys.points[this.input.sling.part.pts[0]];
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.input.sling.ax, this.input.sling.ay);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Flash message.
    if (this.flashText && performance.now() < this.flashUntil) {
      ctx.fillStyle = 'rgba(20,20,30,0.75)';
      ctx.fillRect(340, 30, 600, 40);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.flashText, 640, 56);
      ctx.textAlign = 'left';
    }
  }

  onBeamBreak(beam, x, y) {
    this.audio.snap();
    const rng = makeRng((Math.random() * 1e9) | 0);
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x: x + (rng() - 0.5) * 30,
        y: y + (rng() - 0.5) * 10,
        vx: (rng() - 0.5) * 4,
        vy: -rng() * 3,
        s: 3 + rng() * 4,
        color: beam.material === 'steel' ? '#9aa7b5' : '#b07a3e',
        life: 40,
        max: 40,
      });
    }
  }

  updateParticles() {
    for (const pt of this.particles) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.15;
      pt.life--;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  flash(text) {
    this.flashText = text;
    this.flashUntil = performance.now() + 2200;
  }

  togglePause() {
    this.paused = !this.paused;
    this.updateHud();
  }

  flipGravity() {
    this.phys.gravity = -this.phys.gravity;
    this.flash(this.phys.gravity < 0 ? 'Gravity flipped! Everything floats up!' : 'Gravity restored.');
  }

  clearParts() {
    for (const part of this.parts.list) {
      if (!part.dead && (part.kind === 'beam' || part.kind === 'ball' || part.kind === 'crate' || part.kind === 'wheel' || part.kind === 'car' || part.kind === 'rope')) {
        this.parts.removePart(part);
      }
    }
    this.flash('Yard cleared.');
  }

  eraseAt(idx) {
    for (const part of this.parts.list) {
      if (!part.dead && part.pts.includes(idx)) {
        this.parts.removePart(part);
        this.audio.thud();
        return;
      }
    }
    this.phys.removePoint(idx);
  }

  drive(dir) {
    for (const car of this.parts.live('car')) {
      for (const idx of car.pts) {
        const p = this.phys.points[idx];
        if (p.motor !== 0) p.motor = dir;
      }
    }
    for (const wheel of this.parts.live('wheel')) {
      this.phys.points[wheel.pts[0]].motor = dir;
    }
  }

  buildToolbar() {
    const bar = document.getElementById('toolbar');
    for (const t of CFG.tools) {
      const b = document.createElement('button');
      b.dataset.tool = t.id;
      b.textContent = `${t.name} [${t.key}]`;
      b.title = t.hint;
      b.addEventListener('click', () => this.input.setTool(t.id));
      bar.appendChild(b);
    }
    const pause = document.createElement('button');
    pause.id = 'pause-btn';
    pause.textContent = 'Pause [Space]';
    pause.addEventListener('click', () => this.togglePause());
    bar.appendChild(pause);
    const grav = document.createElement('button');
    grav.textContent = 'Flip gravity [G]';
    grav.addEventListener('click', () => this.flipGravity());
    bar.appendChild(grav);
    const clear = document.createElement('button');
    clear.textContent = 'Clear [C]';
    clear.addEventListener('click', () => this.clearParts());
    bar.appendChild(clear);
    const mute = document.createElement('button');
    mute.textContent = 'Sound: on';
    mute.addEventListener('click', () => {
      this.audio.muted = !this.audio.muted;
      mute.textContent = this.audio.muted ? 'Sound: off' : 'Sound: on';
    });
    bar.appendChild(mute);
    this.input.setTool('beamWood');
  }

  buildChallengeButtons() {
    const bar = document.getElementById('challenges');
    const defs = [
      ['bridge', '1 · Bridge the Gap'],
      ['tower', '2 · Tower Topple'],
      ['stack', '3 · Stack to the Star'],
      ['free', 'Free Play'],
    ];
    for (const [id, label] of defs) {
      const b = document.createElement('button');
      b.dataset.level = id;
      b.textContent = label;
      b.addEventListener('click', () => {
        this.levels.start(id);
        document.querySelectorAll('#challenges button').forEach((x) => x.classList.toggle('active', x.dataset.level === id));
      });
      bar.appendChild(b);
    }
    document.querySelector('#challenges button').classList.add('active');
  }

  updateHud() {
    const lvl = this.levels;
    const c = CFG.challenges[lvl.current];
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set('hud-title', `${c.name} — ${lvl.state === 'won' ? 'CLEARED!' : lvl.state === 'lost' ? 'Failed' : this.paused ? 'Paused' : 'Playing'}`);
    set('hud-goal', c.goal);
    set('hud-score', `Score: ${lvl.score}`);
    const bits = [];
    if (lvl.current === 'bridge') bits.push(`Wood: ${lvl.woodLeft} · Steel: ${lvl.steelLeft}`);
    if (lvl.current === 'tower') bits.push(`Balls left: ${lvl.ballsLeft} · Knocked: ${this.knocked}/12`);
    if (lvl.current === 'stack') bits.push(`Crates left: ${lvl.cratesLeft}`);
    set('hud-budget', bits.join('   '));
    set('hud-message', lvl.message);
    const retry = document.getElementById('retry-btn');
    if (retry) retry.style.display = lvl.state === 'playing' ? 'none' : 'inline-block';
  }
}

// Boot: the page loads the classic scripts in order, then this runs.
window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game');
  const game = new Game(canvas);
  window.tumbleyard = game;
  document.getElementById('retry-btn').addEventListener('click', () => {
    game.levels.start(game.levels.current);
    document.querySelectorAll('#challenges button').forEach((x) => x.classList.toggle('active', x.dataset.level === game.levels.current));
  });
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) {
    // Screenshot mode: build the scene, freeze it, signal readiness.
    game.shots.run(shot);
  }
});
