// TumbleYard — challenges: ground layouts, setups, win/lose rules, scoring.
// Each challenge is a small state machine the main loop ticks.

class Levels {
  constructor(game) {
    this.game = game;
    this.current = 'free';
    this.state = 'playing'; // playing | won | lost
    this.message = '';
    this.score = 0;
    this.ballsLeft = 0;
    this.woodLeft = 0;
    this.steelLeft = 0;
    this.cratesLeft = 0;
    this.timer = 0;
  }

  /** Ground segments per challenge. The bridge gap is x 520..760. */
  groundFor(id) {
    const y = CFG.groundY;
    if (id === 'bridge') {
      return [
        [0, y, 520, y],
        [760, y, 1280, y],
        [0, y, 0, 800],
        [1280, y, 1280, 800],
      ];
    }
    if (id === 'tower') {
      return [
        [0, y, 1280, y],
        [860, y - 120, 1240, y - 120], // the tower platform
        [860, y - 120, 860, y],
        [1240, y - 120, 1240, y],
      ];
    }
    if (id === 'jump') {
      return [
        [0, y, 1280, y],
      ];
    }
    // free / stack: flat ground with a ramp hill at the right.
    return [
      [0, y, 980, y],
      [980, y, 1120, y - 120],
      [1120, y - 120, 1280, y - 120],
    ];
  }

  start(id) {
    const game = this.game;
    this.current = id;
    this.state = 'playing';
    this.message = '';
    this.timer = 0;
    game.phys = new Physics();
    game.parts = new Parts(game.phys);
    game.particles = [];
    game.phys.setGround(this.groundFor(id));
    const c = CFG.challenges[id];
    this.woodLeft = c.wood ?? 0;
    this.steelLeft = c.steel ?? 0;
    this.cratesLeft = c.crates ?? 0;
    this.ballsLeft = c.balls ?? 0;
    if (id === 'bridge') {
      game.cart = game.parts.makeCar(180, CFG.groundY - 40, 1);
      game.flag = { x: 1120, y: CFG.groundY };
    } else if (id === 'tower') {
      Presets.crateTower(game.parts, 1050, CFG.groundY - 120, 3, 4);
      game.flag = null;
      this.spawnTowerBall();
    } else if (id === 'stack') {
      game.star = { x: 640, y: 170 };
      game.flag = null;
    } else if (id === 'jump') {
      Presets.launchRamp(game.parts, 300, CFG.groundY);
      game.cart = game.parts.makeCar(140, CFG.groundY - 40, 1);
      game.flag = null;
    } else {
      game.flag = null;
    }
    game.updateHud();
  }

  /** Tower mode: one ball at a time, flung by dragging it. */
  spawnTowerBall() {
    if (this.ballsLeft <= 0) return;
    this.ballsLeft--;
    const ball = this.game.parts.makeBall(150, CFG.groundY - 200, 18);
    ball.data.sling = true;
    this.game.slingBall = ball;
    this.game.updateHud();
  }

  tick() {
    if (this.state !== 'playing') return;
    this.timer++;
    const game = this.game;
    if (this.current === 'bridge' && game.cart) {
      const wheel = game.phys.points[game.cart.pts[2]];
      const wheel2 = game.phys.points[game.cart.pts[3]];
      const cx = (wheel.x + wheel2.x) / 2;
      const cy = (wheel.y + wheel2.y) / 2;
      if (game.flag && cx > game.flag.x - 30) return this.win('The cart crossed! Bridge holds!');
      if (cy > CFG.groundY + 90) return this.lose('The cart fell into the gap. Rebuild the bridge!');
    }
    if (this.current === 'tower') {
      const knocked = game.parts.live('crate').filter((c) => {
        const p = game.phys.points[c.pts[0]];
        return p.y > CFG.groundY - 60 || p.x < 840 || p.x > 1260;
      }).length;
      const total = 12;
      game.knocked = knocked;
      if (knocked >= CFG.challenges.tower.target) return this.win(`Tower down! ${knocked} crates knocked off!`);
      // One ball at a time: once it settles (or its time runs out), next ball.
      const ball = game.slingBall;
      if (ball && !ball.dead) {
        const p = game.phys.points[ball.pts[0]];
        const speed = Math.abs(p.x - p.px) + Math.abs(p.y - p.py);
        this.ballTimer = (this.ballTimer || 0) + 1;
        if (speed < 0.6) this.ballRest = (this.ballRest || 0) + 1;
        else this.ballRest = 0;
        if ((this.ballRest > 45 && this.ballTimer > 90) || this.ballTimer > 420) {
          game.parts.removePart(ball);
          game.slingBall = null;
          this.ballTimer = 0;
          this.ballRest = 0;
          if (this.ballsLeft > 0) this.spawnTowerBall();
        }
      }
      if ((!game.slingBall || game.slingBall.dead) && this.ballsLeft === 0 && this.state === 'playing') {
        return this.lose(`Out of balls — only ${knocked} of ${CFG.challenges.tower.target} crates down.`);
      }
    }
    if (this.current === 'stack' && game.star) {
      for (const crate of game.parts.live('crate')) {
        const cx = game.phys.points[crate.pts[0]].x;
        const cy = game.phys.points[crate.pts[0]].y;
        if (Math.abs(cx - game.star.x) < 60 && Math.abs(cy - game.star.y) < 60) {
          return this.win('The stack touched the star!');
        }
      }
    }
  }

  win(text) {
    this.state = 'won';
    this.message = text;
    this.score += CFG.challenges[this.current].winScore;
    this.game.audio.win();
    this.game.updateHud();
  }

  lose(text) {
    this.state = 'lost';
    this.message = text;
    this.game.audio.lose();
    this.game.updateHud();
  }
}
