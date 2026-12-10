import Phaser from "phaser";
import { Actor, type Arena, WIDTH } from "./actors.ts";

export type EnemyKind = "drone" | "dart" | "turret" | "lancer";

type MoveBehavior = (sprite: Enemy, arena: Arena) => void;
type FireBehavior = (sprite: Enemy, arena: Arena) => void;

export interface EnemyStats {
  texture: string;
  hp: number;
  score: number;
  radius: number;
  dropChance: number;
  canShoot?: boolean;
  move: MoveBehavior;
  fire?: FireBehavior;
}

function aim(from: { x: number; y: number }, arena: Arena): number {
  return Math.atan2(arena.player.y - from.y, arena.player.x - from.x);
}

const droneMoveAndFire = {
  move: (sprite: Enemy, _arena: Arena) => {
    sprite.y += 1.5;
    sprite.x = sprite.homeX + Math.sin(sprite.age * 0.045) * 46 * sprite.side;
  },
  fire: (sprite: Enemy, arena: Arena) => {
    if (sprite.age % 100 !== 60 || !arena.rng.chance(0.35)) return;
    arena.fire(sprite.x, sprite.y, aim(sprite, arena), 2.4);
  },
};

const dartMoveAndFire = {
  move: (sprite: Enemy, arena: Arena) => {
    if (sprite.age < 50) {
      sprite.y += 1.2;
    } else {
      if (sprite.age === 50) {
        sprite.heading = Math.sign(arena.player.x - sprite.x) * 1.4;
      }
      sprite.y += 5.2;
      sprite.x += sprite.heading;
    }
  },
};

const turretMoveAndFire = {
  move: (sprite: Enemy, _arena: Arena) => {
    if (sprite.age < 70) sprite.y += 1.6;
    else if (sprite.age > 420) sprite.y += 1.2;
    sprite.rotation += 0.02;
  },
  fire: (sprite: Enemy, arena: Arena) => {
    const t = sprite.age - 80;
    if (t < 0 || sprite.age > 420 || t % 100 > 40 || t % 8 !== 0) return;
    arena.fire(sprite.x, sprite.y, aim(sprite, arena), 3.4);
  },
};

const lancerMoveAndFire = {
  move: (sprite: Enemy, _arena: Arena) => {
    sprite.x += 2.4 * sprite.side;
    sprite.y += 0.35;
  },
  fire: (sprite: Enemy, arena: Arena) => {
    if (sprite.age % 40 !== 20 || sprite.x < 20 || sprite.x > WIDTH - 20) {
      return;
    }
    for (const spread of [-0.25, 0, 0.25]) {
      arena.fire(sprite.x, sprite.y + 8, Math.PI / 2 + spread, 2.6);
    }
  },
};

export const ENEMY_KINDS: Record<EnemyKind, EnemyStats> = {
  drone: {
    texture: "drone",
    hp: 2,
    score: 100,
    radius: 13,
    dropChance: 0.015,
    canShoot: true,
    move: droneMoveAndFire.move,
    fire: droneMoveAndFire.fire,
  },
  dart: {
    texture: "dart",
    hp: 1,
    score: 150,
    radius: 12,
    dropChance: 0.015,
    canShoot: false,
    move: dartMoveAndFire.move,
  },
  turret: {
    texture: "turret",
    hp: 12,
    score: 400,
    radius: 19,
    dropChance: 0.3,
    canShoot: true,
    move: turretMoveAndFire.move,
    fire: turretMoveAndFire.fire,
  },
  lancer: {
    texture: "lancer",
    hp: 4,
    score: 250,
    radius: 15,
    dropChance: 0.06,
    canShoot: true,
    move: lancerMoveAndFire.move,
    fire: lancerMoveAndFire.fire,
  },
};

/**
 * Base class for enemies: things that move, shoot, take damage, and score points.
 */
export class Enemy extends Actor {
  maxHp: number;
  flash = 0;
  heading = 0;
  spin = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    public kind: EnemyKind | "boss",
    public hp: number,
    public score: number,
    radius: number,
    public dropChance: number,
    public homeX: number,
    public side: number,
  ) {
    super(
      scene,
      x,
      y,
      kind === "boss" ? kind : ENEMY_KINDS[kind].texture,
      radius,
    );
    this.maxHp = hp;
  }

  step(arena: Arena): void {
    if (this.kind === "boss") return;
    this.age++;
    const { x, y } = this;
    const stats = ENEMY_KINDS[this.kind];
    stats.move(this, arena);
    this.vx = this.x - x;
    this.vy = this.y - y;
    if (stats.fire) stats.fire(this, arena);
    this.flash = Math.max(0, this.flash - 1);
    if (this.flash > 0) {
      this.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else this.clearTint();
  }

  get fraction(): number {
    return this.hp / this.maxHp;
  }

  phase(): number {
    return 1;
  }

  /** Returns true when this hit destroys the enemy. */
  takeDamage(amount: number): boolean {
    this.hp -= amount;
    this.flash = 3;
    return this.hp <= 0;
  }
}

/** The Warden: a three-phase finale whose attacks escalate as it weakens. */
export class ShmupBoss extends Enemy {
  readonly core: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene) {
    super(
      scene,
      WIDTH / 2,
      -90,
      "boss",
      900,
      10000,
      46,
      0,
      WIDTH / 2,
      1,
    );
    this.core = scene.add.image(this.x, this.y, "boss-core").setBlendMode(
      Phaser.BlendModes.ADD,
    );
  }

  override phase(): number {
    return this.fraction > 2 / 3 ? 1 : this.fraction > 1 / 3 ? 2 : 3;
  }

  /** The Warden ignores damage until it has finished descending. */
  get arrived(): boolean {
    return this.age > 150;
  }

  override takeDamage(amount: number): boolean {
    return this.arrived ? super.takeDamage(amount) : false;
  }

  override step(arena: Arena): void {
    this.age++;
    const { x, y } = this;
    if (!this.arrived) {
      this.y += 1.4;
    } else {
      const sway = this.phase() === 3 ? 0.012 : 0.008;
      this.x = WIDTH / 2 + Math.sin((this.age - 150) * sway) * 140;
      this.attack(arena, this.age - 150);
    }
    this.vx = this.x - x;
    this.vy = this.y - y;
    this.flash = Math.max(0, this.flash - 1);
    if (this.flash > 0) {
      this.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else this.clearTint();
    this.core.setPosition(this.x, this.y + 6);
    this.core.setScale(1 + 0.15 * Math.sin(this.age * (0.08 * this.phase())));
  }

  private attack(arena: Arena, t: number): void {
    if (this.phase() === 1 && t % 55 === 0) this.fan(arena, 9, 1.1, 2.8);
    if (this.phase() === 2) {
      if (t % 80 === 0) this.fan(arena, 9, 1.2, 3);
      if (t % 80 === 40) {
        for (const d of [-0.12, 0, 0.12]) {
          arena.fire(this.x, this.y + 30, aim(this, arena) + d, 4.2, true);
        }
      }
      if (t % 360 === 180) {
        arena.summon("drone", this.x - 70, this.y);
        arena.summon("drone", this.x + 70, this.y);
      }
    }
    if (this.phase() === 3 && t % 6 === 0) {
      this.spin += 0.23;
      for (let arm = 0; arm < 4; arm++) {
        arena.fire(this.x, this.y + 6, this.spin + (arm * Math.PI) / 2, 2.6);
      }
      if (t % 48 === 0) {
        arena.fire(this.x, this.y + 30, aim(this, arena), 4.6, true);
      }
    }
  }

  private fan(arena: Arena, count: number, width: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.PI / 2 + (i / (count - 1) - 0.5) * width;
      arena.fire(this.x, this.y + 40, angle, speed);
    }
  }

  override destroy(fromScene?: boolean): void {
    this.core.destroy(fromScene);
    super.destroy(fromScene);
  }
}

/**
 * Power-ups: things that move, don't collide with damage, and can't be hurt.
 */
export class ShmupPowerUp extends Actor {
  constructor(scene: Phaser.Scene, x: number, y: number, public kind: string) {
    super(scene, x, y, kind, 14);
  }

  step(): void {
    this.age++;
    this.y += 1.1;
    this.rotation += 0.04;
    this.setScale(1 + 0.12 * Math.sin(this.age * 0.15));
  }
}

export type ShmupPrefabSprite = Enemy;
