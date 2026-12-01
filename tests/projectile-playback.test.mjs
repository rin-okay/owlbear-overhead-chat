import assert from "node:assert/strict";
import test from "node:test";
import { PROJECTILE_PLAYBACK, projectileFlight, setupProjectilePlayback } from "../projectile-playback.js";

const source = { x: 100, y: 200 };
const target = { x: 690, y: 200 };
const second = { x: 340, y: 560 };
const instruction = (id, destination, { copies = 1, delay = 0 } = {}) => ({
  id, delay, effectProperties: { source, destination, copies },
});
const missile = (destinations) => projectileFlight(destinations.map((destination, index) =>
  instruction("magic_missile", destination, { delay: 200 * index })), 100);
const blast = (...paths) => projectileFlight(paths.map(([destination, copies]) =>
  instruction("eldritch_blast", destination, { copies })), 100);
const flush = async () => {
  for (let index = 0; index < 8; index++) await Promise.resolve();
};

function harness(context) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let receive;
  let sceneChange;
  let id = 0;
  const added = [];
  const active = new Map();
  const sdk = {
    player: { id: "guest", async getConnectionId() { return "guest-connection"; }, async getRole() { return "PLAYER"; } },
    party: { async getPlayers() { return [{ id: "gm", connectionId: "gm-connection", role: "GM" }]; } },
    scene: {
      async isReady() { return true; },
      onReadyChange(callback) { sceneChange = callback; },
      local: {
        async addItems(items) {
          for (const item of items) {
            assert.ok(!Array.from(active.values()).some((other) => other.image.url === item.image.url),
              "simultaneous projectiles must use different video URLs");
            added.push(item);
            active.set(item.id, item);
          }
        },
        async deleteItems(ids) { for (const id of ids) active.delete(id); },
      },
    },
    broadcast: { onMessage(channel, callback) { assert.equal(channel, PROJECTILE_PLAYBACK); receive = callback; } },
  };
  const build = (image, grid) => {
    const item = { id: ++id, image, grid };
    const builder = { build: () => item };
    for (const key of ["position", "rotation", "scale", "layer", "disableHit", "locked"]) {
      builder[key] = (value) => { item[key] = value; return builder; };
    }
    return builder;
  };
  setupProjectilePlayback(sdk, build);
  return {
    added, active,
    send(data, connectionId = "gm-connection") { return receive({ connectionId, data }); },
    async advance(ms) { context.mock.timers.tick(ms); await flush(); },
    changeScene() { active.clear(); sceneChange(false); sceneChange(true); },
  };
}

test("Magic Missile preserves each original delay and each split target", () => {
  const data = missile([target, target, second]);
  assert.deepEqual(data.shots, [
    { source, destination: target, delay: 0 },
    { source, destination: target, delay: 200 },
    { source, destination: second, delay: 400 },
  ]);
  assert.equal(missile(Array(11).fill(target)).shots.length, 11);
  assert.equal(projectileFlight([instruction("fire_bolt", target)], 100), undefined);
});

test("Eldritch Blast separates same-path copies and keeps distinct paths simultaneous", () => {
  assert.deepEqual(blast([target, 3], [second, 1]).shots, [
    { source, destination: target, delay: 0 },
    { source, destination: target, delay: 150 },
    { source, destination: target, delay: 300 },
    { source, destination: second, delay: 0 },
  ]);
});

test("first cast after load has three independent slots with matching artwork and geometry", async (context) => {
  const { added, active, send, advance } = harness(context);
  const done = send(missile([target, target, target]));
  await flush();
  assert.equal(added.length, 1);
  await advance(200);
  await advance(200);
  assert.deepEqual(added.map(({ image }) => image.url.split("=").at(-1)), ["0", "1", "2"]);
  assert.ok(added.every(({ image }) => image.url.includes("MagicMissile_01_Regular_Purple_30ft_01_1600x400")));
  assert.equal(added[0].rotation, 0);
  assert.equal(added[0].scale.x, 1180 / 1200);
  assert.deepEqual(added[0].position, source);
  assert.deepEqual(added[0].grid, { dpi: 200, offset: { x: 200, y: 200 } });
  assert.equal(added[0].locked, true);
  assert.equal(added[0].disableHit, true);
  await advance(1870);
  await done;
  assert.equal(active.size, 0);
});

test("overlapping casts reuse only slots whose earlier animations finished", async (context) => {
  const { added, send, advance, active } = harness(context);
  const first = send(missile([target, target, target]));
  await flush();
  await advance(200);
  await advance(200);
  await advance(1300);
  const secondCast = send(missile([target, target, target]));
  await flush();
  await advance(170);
  await advance(30);
  await advance(170);
  await advance(30);
  assert.deepEqual(added.map(({ image }) => image.url.split("=").at(-1)), ["0", "1", "2", "3", "0", "1"]);
  await advance(1870);
  await Promise.all([first, secondCast]);
  assert.equal(active.size, 0);
});

test("Eldritch Blast instances play separately and use the original clip duration", async (context) => {
  const { added, send, advance, active } = harness(context);
  const done = send(blast([second, 3]));
  await flush();
  await advance(150);
  await advance(150);
  assert.equal(active.size, 3);
  assert.equal(new Set(added.map(({ image }) => image.url)).size, 3);
  assert.ok(added.every(({ image }) => image.url.includes("EldritchBlast_01_Regular_Purple_15ft_1000x400")));
  assert.deepEqual(added[0].position, source);
  assert.deepEqual(added[0].grid, { dpi: 200, offset: { x: 200, y: 200 } });
  assert.equal(added[0].rotation, Math.atan2(second.y - source.y, second.x - source.x) * 180 / Math.PI);
  await advance(4070);
  assert.equal(active.size, 2);
  await advance(300);
  await done;
  assert.equal(active.size, 0);
});

test("ignores non-GM and invalid messages and cancels delayed shots from an old scene", async (context) => {
  const { added, send, advance, changeScene } = harness(context);
  const plan = missile([target, target, target]);
  await send(plan, "guest-connection");
  await send({ ...plan, shots: [{ ...plan.shots[0], delay: -5 }] });
  assert.equal(added.length, 0);
  const pending = send(plan);
  await flush();
  assert.equal(added.length, 1);
  changeScene();
  await advance(1870);
  await pending;
  assert.equal(added.length, 1);
  const next = send(missile([target]));
  await flush();
  assert.equal(added[1].image.url, added[0].image.url);
  await advance(1870);
  await next;
});
