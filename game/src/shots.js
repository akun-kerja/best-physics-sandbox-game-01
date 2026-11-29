// TumbleYard — screenshot scenes: ?shot=bridge|tower|jump|yard builds a fixed
// scene with a seeded RNG, runs the physics a fixed number of steps, then
// freezes, so the screenshot is a real render of the game's own code.

class Shots {
  constructor(game) {
    this.game = game;
  }

  /** Run one named scene and freeze it. Returns the steps run. */
  run(name) {
    const game = this.game;
    const rng = makeRng(20261129);
    game.shotMode = true;
    game.paused = false;
    if (name === 'bridge') return this.bridge(rng);
    if (name === 'tower') return this.tower(rng);
    if (name === 'jump') return this.jump(rng);
    return this.yard(rng);
  }

  settle(steps) {
    const game = this.game;
    for (let i = 0; i < steps; i++) {
      game.phys.step();
      game.updateParticles();
    }
    game.render();
    game.paused = true;
    window.__shotReady = true;
    return steps;
  }

  bridge() {
    const game = this.game;
    game.levels.start('bridge');
    // A player-style truss bridge, mid-crossing, one beam stressed red.
    Presets.trussBridge(game.parts, 500, 780, CFG.groundY, 'wood');
    // The cart is already on the bridge, wheels on the deck.
    const cart = game.cart;
    const w = game.phys.points[cart.pts[2]];
    w.x = 620; w.y = CFG.groundY - 24; w.px = w.x - 1; w.py = w.y;
    const w2 = game.phys.points[cart.pts[3]];
    w2.x = 664; w2.y = CFG.groundY - 24; w2.px = w2.x - 1; w2.py = w2.y;
    const c1 = game.phys.points[cart.pts[0]];
    const c2 = game.phys.points[cart.pts[1]];
    c1.x = 608; c1.y = CFG.groundY - 52; c1.px = c1.x - 1; c1.py = c1.y;
    c2.x = 676; c2.y = CFG.groundY - 52; c2.px = c2.x - 1; c2.py = c2.y;
    // A few loose balls waiting on the left bank, for life.
    game.parts.makeBall(300, CFG.groundY - 60);
    game.parts.makeBall(360, CFG.groundY - 60);
    game.input.setTool('beamWood');
    return this.settle(18);
  }

  tower() {
    const game = this.game;
    game.levels.start('tower');
    // A ball already mid-flight toward the tower, crates starting to tip.
    const ball = game.slingBall;
    const p = game.phys.points[ball.pts[0]];
    p.x = 850; p.y = CFG.groundY - 280;
    p.px = p.x - 4.5; p.py = p.y + 1.5;
    // Tip the top row of the tower so the collapse reads instantly.
    const crates = game.parts.live('crate');
    const top = crates.slice(-3);
    for (const c of top) {
      const q = game.phys.points[c.pts[1]];
      q.x += 14;
      q.px = q.x;
    }
    game.input.setTool('ball');
    return this.settle(36);
  }

  jump() {
    const game = this.game;
    game.levels.start('jump');
    // The cart leaves the ramp at speed, caught high mid-air.
    const cart = game.cart;
    for (const idx of cart.pts) {
      const p = game.phys.points[idx];
      p.x += 300;
      p.y -= 190;
      p.px = p.x - 6;
      p.py = p.y + 4;
    }
    game.input.setTool('car');
    return this.settle(18);
  }

  yard() {
    const game = this.game;
    game.levels.start('free');
    Presets.yardCrane(game.parts, 300, CFG.groundY);
    Presets.crateTower(game.parts, 950, CFG.groundY, 3, 3);
    Presets.crateTower(game.parts, 1150, CFG.groundY, 2, 2);
    game.parts.makeBall(520, CFG.groundY - 100);
    game.parts.makeBall(580, CFG.groundY - 60);
    // A parked cart, clear of the crane's guy strut: its motor stays off,
    // or it drives straight into the crane.
    const yardCart = game.parts.makeCar(700, CFG.groundY - 40, 1);
    game.phys.points[yardCart.pts[2]].motor = 0;
    game.phys.points[yardCart.pts[3]].motor = 0;
    game.parts.makeWheel(820, CFG.groundY - 40);
    // The wrecker hangs still: even a gentle swing carries its heavy ball
    // back into the tower and knocks the crane down.
    game.input.setTool('grab');
    return this.settle(140);
  }
}
