// Shattered Sky - The Tempest Colossus, boss of the Skyshards.
// Summon: use a Storm Sigil on the Tempest Altar at the centre of the Tempest Arena (1600, 140, 0).
// Phase 1 (100-50%): Lightning Lanes, Gale Gust, Stomp, Static Orbs.
// Phase 2 (50-0%):   the floor shatters into five platforms; the Colossus hovers behind a storm shield
//                    fed by three Storm Conduits. Destroy them and it crashes onto the centre platform for a
//                    12 s stagger (+50% damage taken), then rises and the shield returns with new conduits.
//                    Adds Chain Lightning and Gale Wisp adds.
// Enrage (<15%):     Eye of the Storm, lightning on every platform but the one marked in gold.
// One fight per world; the fight loop runs every 5 ticks only while a fight is active.

import { EntityDamageCause, ItemStack, system, world } from "@minecraft/server";
import { consumeMainhand, getMainhand, isCreative, randInt } from "../core/util.js";
import { grantMilestone } from "../lore/milestones.js";
import { SKYSHARDS, SKYSHARDS_ID } from "../realms/skyshards_layout.js";
import { PLATFORMS, platformAt, rebuildFloor, setArenaLocked, shatterCells, shatterFloor } from "../realms/tempest_arena.js";
import { hazeRedirects } from "../realms/skyshards.js";
import { wearsGrounded } from "../gear/storm_charges.js";
import { dropFor, playIntro, playersNear, scaleBoss, startBossAudio, stopBossAudio } from "./boss_base.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").Entity} Entity */
/** @typedef {import("@minecraft/server").Dimension} Dimension */
/** @typedef {import("@minecraft/server").Vector3} Vector3 */

const BOSS = "shsky:tempest_colossus";
const CONDUIT = "shsky:storm_conduit";
const ORB = "shsky:static_orb";
const A = SKYSHARDS.arena;
const CENTER = Object.freeze({ x: A.x + 0.5, y: A.y + 1, z: A.z + 0.5 });
/** Where the Colossus hovers behind its shield in phase 2, and where it lands when staggered (clear of the altar). */
const HOVER = Object.freeze({ x: CENTER.x, y: CENTER.y + 6, z: CENTER.z });
const STAGGER_SPOT = Object.freeze({ x: CENTER.x, y: CENTER.y, z: CENTER.z + 4 });
const CONFIG = Object.freeze({
  fightRadius: 48, summonRadius: 40, loopTicks: 5, emptyResetTicks: 600, music: "music.game.endboss", fog: "shsky:fog_tempest",
  attackGap: [70, 55, 45], staggerTicks: 240, wispTicks: 400, orbLifeTicks: 300, laneLength: 27,
});
const KILLS_PROP = "shsky:kills.tempest";

/**
 * @typedef {object} Fight
 * @property {Dimension} dim
 * @property {string} bossId
 * @property {Set<string>} participants
 * @property {number} phase
 * @property {boolean} enraged
 * @property {number} scaledFor
 * @property {boolean} shielded
 * @property {number} staggerUntil
 * @property {Set<string>} conduits
 * @property {Map<string, number>} orbs   orb id -> spawn tick
 * @property {number} nextAttackTick
 * @property {number} nextWispTick
 * @property {number} lastSeenTick
 * @property {boolean} busy               an attack is mid-telegraph
 */

/** @type {Fight | undefined} */
let fight;

// ------------------------------------------------------------------ helpers
const now = () => system.currentTick;
/** @param {string} id */
const entity = (id) => {
  const e = world.getEntity(id);
  return e?.isValid ? e : undefined;
};
/**
 * @param {Dimension} dim
 * @param {string} particle
 * @param {Vector3} p
 */
function fx(dim, particle, p) {
  try {
    dim.spawnParticle(particle, p);
  } catch {
    // Cosmetic only.
  }
}
/** @returns {Player[]} */
function partyPlayers() {
  if (!fight) return [];
  return [...fight.participants].map((id) => world.getEntity(id)).filter((p) => p?.isValid && p.dimension.id === SKYSHARDS_ID)
    .map((p) => /** @type {Player} */ (p));
}
/**
 * @param {Player[]} players
 * @param {string} key
 */
function announce(players, key) {
  for (const p of players) p.onScreenDisplay.setTitle({ text: " " }, { subtitle: { translate: key }, fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 15 });
}
/**
 * @param {Dimension} dim
 * @param {Vector3} p
 */
function lightning(dim, p) {
  try {
    dim.spawnEntity("minecraft:lightning_bolt", p);
  } catch {
    // Unloaded edge of the arena.
  }
}
/**
 * Boss damage. Always dealt as an attack by the Colossus, so armor applies and Grounded/Eye lightning
 * immunity does not erase the fight; storm attacks (`electric`) take 10% off for Grounded armor instead.
 * The real lightning bolts the fight spawns are cosmetic for participants (see initTempestColossus).
 * @param {Player} target
 * @param {number} amount
 * @param {boolean} [electric]
 */
function hurt(target, amount, electric = true) {
  const boss = fight ? entity(fight.bossId) : undefined;
  const dealt = electric && wearsGrounded(target) ? amount * 0.9 : amount;
  target.applyDamage(dealt, boss ? { cause: EntityDamageCause.entityAttack, damagingEntity: boss } : { cause: EntityDamageCause.magic });
}

/**
 * @param {Vector3} p
 * @returns {boolean}
 */
const inArena = (p) => Math.hypot(p.x - CENTER.x, p.z - CENTER.z) <= A.rimRadius + 4 && p.y > A.y - 40 && p.y < A.y + 40;

// ------------------------------------------------------------------ attacks
/** @param {Entity} boss */
function lightningLanes(boss) {
  if (!fight) return;
  const f = fight;
  const extra = Math.max(0, f.participants.size - 1);
  const count = 3 + (f.phase >= 2 ? 1 : 0) + Math.min(2, extra);
  const angles = Array.from({ length: count }, () => Math.random() * Math.PI * 2);
  boss.playAnimation("animation.shsky.tempest_colossus.lanes");
  const points = angles.map((a) => Array.from({ length: Math.floor(CONFIG.laneLength / 2) }, (_, i) => ({
    x: CENTER.x + Math.cos(a) * (2 + i * 2), y: CENTER.y + 0.2, z: CENTER.z + Math.sin(a) * (2 + i * 2) })));
  for (let t = 0; t < 30; t += 5) {
    system.runTimeout(() => points.flat().forEach((p) => fx(f.dim, "minecraft:blue_flame_particle", p)), t);
  }
  f.busy = true;
  system.runTimeout(() => {
    f.busy = false;
    if (fight !== f) return;
    angles.forEach((a, lane) => {
      points[lane].forEach((p, i) => i % 4 === 1 && lightning(f.dim, p));
      for (const player of partyPlayers()) {
        const dx = player.location.x - CENTER.x;
        const dz = player.location.z - CENTER.z;
        const along = dx * Math.cos(a) + dz * Math.sin(a);
        const across = Math.abs(-dx * Math.sin(a) + dz * Math.cos(a));
        if (along > 0 && along < CONFIG.laneLength + 1 && across < 1.6) hurt(player, 8);
      }
    });
  }, 30);
}

/** @param {Entity} boss */
function galeGust(boss) {
  if (!fight) return;
  const f = fight;
  boss.playAnimation("animation.shsky.tempest_colossus.gust");
  f.dim.playSound("mob.ravager.roar", boss.location, { volume: 2, pitch: 0.6 });
  f.busy = true;
  system.runTimeout(() => {
    f.busy = false;
    if (fight !== f || !boss.isValid) return;
    const view = boss.getViewDirection();
    const vl = Math.hypot(view.x, view.z) || 1;
    for (const p of partyPlayers()) {
      const dx = p.location.x - boss.location.x;
      const dz = p.location.z - boss.location.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d > 14 || (dx * view.x + dz * view.z) / (d * vl) < Math.cos((35 * Math.PI) / 180)) continue;
      p.applyKnockback({ x: (dx / d) * 3.2, z: (dz / d) * 3.2 }, 0.45);
      hurt(p, 4, false);
    }
    for (let i = 1; i < 8; i++) fx(f.dim, "minecraft:white_smoke_particle", { x: boss.location.x + (view.x / vl) * i * 2, y: boss.location.y + 2, z: boss.location.z + (view.z / vl) * i * 2 });
  }, 20);
}

/** @param {Entity} boss */
function stomp(boss) {
  if (!fight) return;
  const f = fight;
  boss.playAnimation("animation.shsky.tempest_colossus.stomp");
  for (let t = 0; t < 16; t += 4) {
    system.runTimeout(() => {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        fx(f.dim, "minecraft:critical_hit_emitter", { x: boss.location.x + Math.cos(a) * 3, y: boss.location.y + 0.2, z: boss.location.z + Math.sin(a) * 3 });
      }
    }, t);
  }
  f.busy = true;
  system.runTimeout(() => {
    f.busy = false;
    if (fight !== f || !boss.isValid) return;
    f.dim.playSound("random.explode", boss.location, { volume: 1.5, pitch: 0.5 });
    for (const p of playersNear(f.dim, boss.location, 8)) {
      if (!p.isOnGround) continue;
      hurt(p, 10, false);
      p.applyKnockback({ x: 0, z: 0 }, 0.6);
    }
  }, 16);
}

/** @param {Entity} boss */
function staticOrbs(boss) {
  if (!fight) return;
  const count = 2 + (fight.participants.size > 2 ? 1 : 0);
  const head = boss.getHeadLocation();
  for (let i = 0; i < count; i++) {
    const orb = fight.dim.spawnEntity(ORB, { x: head.x + (i - 1) * 2, y: head.y, z: head.z });
    fight.orbs.set(orb.id, now());
  }
}

function chainLightning() {
  if (!fight) return;
  const f = fight;
  const party = partyPlayers();
  if (party.length === 0) return;
  const first = party[Math.floor(Math.random() * party.length)];
  for (let t = 0; t < 20; t += 5) system.runTimeout(() => first.isValid && fx(f.dim, "minecraft:electric_spark_particle", { ...first.location, y: first.location.y + 2.3 }), t);
  f.dim.playSound("ambient.weather.thunder", first.location, { volume: 0.6, pitch: 1.4 });
  system.runTimeout(() => {
    if (fight !== f || !first.isValid) return;
    lightning(f.dim, first.location);
    hurt(first, 4);
    for (const p of playersNear(f.dim, first.location, 6)) {
      if (p.id === first.id) continue;
      hurt(p, 4);
      fx(f.dim, "minecraft:electric_spark_particle", p.location);
    }
  }, 20);
}

function eyeOfTheStorm() {
  if (!fight) return;
  const f = fight;
  const safe = Math.floor(Math.random() * PLATFORMS.length);
  const party = partyPlayers();
  announce(party, "shsky.boss.tempest.enrage");
  for (let t = 0; t < 40; t += 5) {
    system.runTimeout(() => {
      const s = PLATFORMS[safe];
      for (let k = 0; k < 8; k++) fx(f.dim, "minecraft:totem_particle", { x: s.x + Math.cos(k) * 3, y: s.y + 0.5, z: s.z + Math.sin(k) * 3 });
    }, t);
  }
  f.busy = true;
  system.runTimeout(() => {
    f.busy = false;
    if (fight !== f) return;
    PLATFORMS.forEach((p, i) => {
      if (i === safe) return;
      for (let k = 0; k < 3; k++) lightning(f.dim, { x: p.x + randInt(-3, 3), y: p.y, z: p.z + randInt(-3, 3) });
    });
    for (const p of partyPlayers()) if (platformAt(p.location) !== safe) hurt(p, 6);
  }, 40);
}

function spawnWisps() {
  if (!fight) return;
  const count = 2 + Math.max(0, fight.participants.size - 1);
  for (let i = 0; i < count; i++) {
    const p = PLATFORMS[1 + (i % 4)];
    fight.dim.spawnEntity("shsky:gale_wisp", { x: p.x, y: p.y + 3, z: p.z });
  }
}

function spawnConduits() {
  if (!fight) return;
  const outer = PLATFORMS.slice(1).sort(() => Math.random() - 0.5).slice(0, 3);
  for (const p of outer) {
    const c = fight.dim.spawnEntity(CONDUIT, { x: p.x, y: p.y, z: p.z });
    c.triggerEvent(`shsky:scale_${Math.min(5, fight.participants.size)}`);
    fight.conduits.add(c.id);
  }
}

/**
 * @param {Entity} boss
 * @param {boolean} on
 */
function setShield(boss, on) {
  if (!fight) return;
  fight.shielded = on;
  boss.triggerEvent(on ? "shsky:shield_on" : "shsky:shield_off");
}

/** @param {Entity} boss */
function enterPhaseTwo(boss) {
  if (!fight) return;
  const f = fight;
  f.phase = 2;
  announce(partyPlayers(), "shsky.boss.tempest.phase2");
  const cells = shatterCells();
  for (let t = 0; t < 60; t += 10) {
    system.runTimeout(() => {
      for (let i = 0; i < 40; i++) {
        const c = cells[Math.floor(Math.random() * cells.length)];
        fx(f.dim, "minecraft:basic_crit_particle", { x: A.x + c.dx + 0.5, y: A.y + 1.1, z: A.z + c.dz + 0.5 });
      }
    }, t);
  }
  system.runTimeout(() => {
    if (fight !== f) return;
    shatterFloor(f.dim);
    f.dim.playSound("random.explode", CENTER, { volume: 2, pitch: 0.4 });
  }, 60);
  boss.triggerEvent("shsky:hover");
  boss.teleport(HOVER);
  setShield(boss, true);
  spawnConduits();
  f.nextWispTick = now() + 200;
}

// ------------------------------------------------------------------ fight lifecycle
/**
 * @param {Dimension} dim
 * @param {Player} summoner
 */
async function startFight(dim, summoner) {
  const players = playersNear(dim, CENTER, CONFIG.summonRadius);
  if (!players.some((p) => p.id === summoner.id)) players.push(summoner);
  setArenaLocked(dim, true);
  const boss = dim.spawnEntity(BOSS, { x: CENTER.x, y: CENTER.y, z: CENTER.z + 10 });
  fight = {
    dim, bossId: boss.id, participants: new Set(players.map((p) => p.id)), phase: 1, enraged: false, scaledFor: players.length,
    shielded: false, staggerUntil: 0, conduits: new Set(), orbs: new Map(), nextAttackTick: Number.MAX_SAFE_INTEGER,
    nextWispTick: 0, lastSeenTick: now(), busy: false,
  };
  scaleBoss(boss, players.length);
  boss.playAnimation("animation.shsky.tempest_colossus.assemble");
  for (const p of players) startBossAudio(p, CONFIG.music, CONFIG.fog);
  await playIntro(players, {
    focus: { x: CENTER.x, y: CENTER.y + 5, z: CENTER.z + 10 },
    from: { x: CENTER.x - 6, y: CENTER.y + 2, z: CENTER.z - 6 },
    to: { x: CENTER.x + 10, y: CENTER.y + 14, z: CENTER.z - 10 },
    titleKey: "shsky.boss.tempest.title", subtitleKey: "shsky.boss.tempest.subtitle", ticks: 120,
  });
  if (fight) fight.nextAttackTick = now() + 40;
}

/** @param {boolean} rebuild */
function cleanup(rebuild) {
  if (!fight) return;
  const f = fight;
  for (const id of [...f.conduits, ...f.orbs.keys()]) entity(id)?.remove();
  for (const p of partyPlayers()) stopBossAudio(p);
  setArenaLocked(f.dim, false);
  if (rebuild) rebuildFloor(f.dim);
  fight = undefined;
}

/**
 * Gives back the Storm Sigil of a fight that did not finish, on the altar.
 * @param {Dimension} dim
 */
function returnSigil(dim) {
  try {
    dim.spawnItem(new ItemStack("shsky:storm_sigil", 1), { x: CENTER.x, y: CENTER.y + 1, z: CENTER.z });
  } catch {
    // Arena unloaded.
  }
}

/** @param {string} reasonKey */
function resetFight(reasonKey) {
  if (!fight) return;
  const f = fight;
  for (const p of partyPlayers()) p.onScreenDisplay.setActionBar({ translate: reasonKey });
  const boss = entity(f.bossId);
  if (boss) {
    boss.remove();
    returnSigil(f.dim);
  }
  // If the Colossus was unloaded, the entityLoad clean-up returns the sigil when the arena loads again.
  cleanup(true);
}

function victory() {
  if (!fight) return;
  const f = fight;
  const party = partyPlayers().filter((p) => p.location && Math.hypot(p.location.x - CENTER.x, p.location.z - CENTER.z) < 80);
  for (const p of party) {
    const kills = Number(p.getDynamicProperty(KILLS_PROP) ?? 0);
    p.setDynamicProperty(KILLS_PROP, kills + 1);
    const eye = kills === 0 || Math.random() < 0.2 ? 1 : 0;
    dropFor(p, [["shsky:storm_core", 1], ["shsky:stormglass_shard", randInt(4, 8)], ["shsky:aurium_block", randInt(1, 2)],
                ["shsky:eye_of_the_tempest", eye]]);
    grantMilestone(p, "the_tempest_falls");
    p.onScreenDisplay.setTitle({ text: " " }, { subtitle: { translate: "shsky.boss.tempest.defeated" }, fadeInDuration: 10, stayDuration: 80, fadeOutDuration: 30 });
  }
  world.setDynamicProperty("shsky:tempest_defeated", true);
  const dim = f.dim;
  cleanup(false);
  system.runTimeout(() => rebuildFloor(dim), 1200);
}

function loop() {
  if (!fight) return;
  const f = fight;
  const boss = entity(f.bossId);
  const near = playersNear(f.dim, CENTER, CONFIG.fightRadius);
  if (near.length === 0) {
    if (now() - f.lastSeenTick > CONFIG.emptyResetTicks) resetFight("shsky.boss.reset");
    return;
  }
  f.lastSeenTick = now();
  if (!boss) return;
  for (const p of near) {
    if (!f.participants.has(p.id)) {
      f.participants.add(p.id);
      startBossAudio(p, CONFIG.music, CONFIG.fog);
    }
  }
  // Players who died (respawned elsewhere), left the realm or walked away lose the fight music and fog.
  for (const id of [...f.participants]) {
    const p = /** @type {Player | undefined} */ (world.getEntity(id));
    if (!p?.isValid) continue; // offline: keeps their place in the party
    if (p.dimension.id !== SKYSHARDS_ID || Math.hypot(p.location.x - CENTER.x, p.location.z - CENTER.z) > 72) {
      stopBossAudio(p);
      f.participants.delete(id);
    }
  }
  if (near.length > f.scaledFor) {
    f.scaledFor = near.length;
    scaleBoss(boss, near.length);
  }
  const health = /** @type {import("@minecraft/server").EntityHealthComponent | undefined} */ (boss.getComponent("minecraft:health"));
  const fraction = health ? health.currentValue / health.effectiveMax : 1;
  if (f.phase === 1 && fraction <= 0.5) enterPhaseTwo(boss);
  if (f.phase >= 2 && !f.enraged && fraction <= 0.15) {
    f.enraged = true;
    boss.triggerEvent("shsky:enrage");
  }

  // Homing static orbs.
  for (const [id, born] of f.orbs) {
    const orb = entity(id);
    if (!orb || now() - born > CONFIG.orbLifeTicks) {
      orb?.remove();
      f.orbs.delete(id);
      continue;
    }
    const target = near.reduce((best, p) => (Math.hypot(p.location.x - orb.location.x, p.location.y - orb.location.y, p.location.z - orb.location.z)
      < Math.hypot(best.location.x - orb.location.x, best.location.y - orb.location.y, best.location.z - orb.location.z) ? p : best), near[0]);
    const dx = target.location.x - orb.location.x;
    const dy = target.location.y + 1 - orb.location.y;
    const dz = target.location.z - orb.location.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    if (d < 1.4) {
      hurt(target, 5);
      fx(f.dim, "minecraft:electric_spark_particle", orb.location);
      orb.remove();
      f.orbs.delete(id);
      continue;
    }
    orb.clearVelocity();
    orb.applyImpulse({ x: (dx / d) * 0.25, y: (dy / d) * 0.25, z: (dz / d) * 0.25 });
  }

  // Shield and conduits.
  if (f.phase >= 2) {
    for (const id of f.conduits) if (!entity(id)) f.conduits.delete(id);
    if (f.shielded && f.conduits.size === 0) {
      // Staggered: it crashes onto the centre platform, in melee reach, for 12 s.
      setShield(boss, false);
      f.staggerUntil = now() + CONFIG.staggerTicks;
      boss.teleport(STAGGER_SPOT);
      // The stagger animation loops, so stop it when the stagger ends.
      boss.playAnimation("animation.shsky.tempest_colossus.stagger", { stopExpression: `q.anim_time >= ${CONFIG.staggerTicks / 20}`, blendOutTime: 0.3 });
      f.dim.playSound("random.anvil_land", CENTER, { volume: 1.5, pitch: 0.5 });
      announce(partyPlayers(), "shsky.boss.tempest.shield_down");
    } else if (!f.shielded && now() > f.staggerUntil) {
      setShield(boss, true);
      boss.teleport(HOVER);
      spawnConduits();
    }
    if (now() >= f.nextWispTick) {
      f.nextWispTick = now() + CONFIG.wispTicks;
      spawnWisps();
    }
  }

  if (f.busy || now() < f.nextAttackTick || now() < f.staggerUntil) return; // no attacks while staggered
  const gap = CONFIG.attackGap[f.enraged ? 2 : f.phase === 2 ? 1 : 0];
  f.nextAttackTick = now() + gap;
  /** @type {(() => void)[]} */
  const pool = f.phase === 1
    ? [() => lightningLanes(boss), () => galeGust(boss), () => stomp(boss), () => staticOrbs(boss)]
    : [() => lightningLanes(boss), () => galeGust(boss), () => staticOrbs(boss), chainLightning];
  if (f.enraged && Math.random() < 0.4) eyeOfTheStorm();
  else pool[Math.floor(Math.random() * pool.length)]();
}

/** @type {import("@minecraft/server").BlockCustomComponent} */
export const TempestAltarComponent = {
  onPlayerInteract({ player, dimension }) {
    if (!player) return;
    if (fight) {
      player.onScreenDisplay.setActionBar({ translate: "shsky.boss.busy" });
      return;
    }
    if (getMainhand(player)?.typeId !== "shsky:storm_sigil") {
      player.onScreenDisplay.setActionBar({ translate: "shsky.boss.need_sigil" });
      return;
    }
    if (!isCreative(player)) consumeMainhand(player);
    system.run(() => void startFight(dimension, player));
  },
};

export function initTempestColossus() {
  system.runInterval(loop, CONFIG.loopTicks);

  world.beforeEvents.entityHurt.subscribe((event) => {
    if (!fight) return;
    const { hurtEntity, damageSource } = event;
    // The fight's lightning bolts and the fire they light are cosmetic for players in the arena.
    const cause = damageSource.cause;
    if (hurtEntity.typeId === "minecraft:player" && (cause === EntityDamageCause.lightning || cause === EntityDamageCause.fire
        || cause === EntityDamageCause.fireTick) && inArena(hurtEntity.location)) {
      event.cancel = true;
      system.run(() => hurtEntity.isValid && hurtEntity.extinguishFire(false));
      return;
    }
    if (hurtEntity.id !== fight.bossId) return;
    if (fight.shielded) {
      event.cancel = true;
      return;
    }
    if (now() < fight.staggerUntil) event.damage *= 1.5;
  });

  world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
    if (!fight) return;
    if (deadEntity.id === fight.bossId) victory();
    else if (deadEntity.typeId === CONDUIT) fight.conduits.delete(deadEntity.id);
  }, { entityTypes: [BOSS, CONDUIT] });

  // A Colossus that loads without a running fight (e.g. after a restart) is a leftover: tidy up.
  world.afterEvents.entityLoad.subscribe(({ entity: e }) => {
    if (e.typeId === BOSS && (!fight || fight.bossId !== e.id)) {
      const dim = e.dimension;
      e.remove();
      returnSigil(dim);
      setArenaLocked(dim, false);
      rebuildFloor(dim);
    } else if ((e.typeId === CONDUIT || e.typeId === ORB) && !fight) {
      e.remove();
    }
  });

  hazeRedirects.push((player) => (fight && fight.participants.has(player.id) ? PLATFORMS[0] : undefined));
}
