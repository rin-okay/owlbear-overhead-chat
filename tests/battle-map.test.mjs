import assert from "node:assert/strict";
import test from "node:test";
import { setupBattleMap } from "../battle-map.js";
import { BATTLE, SETTINGS } from "../encounter.js";
import { LAST_HIT } from "../combat-health.js";
import { TOKEN_STATS } from "../stats.js";

test("the battle map centers the health track on the artwork and anchors its fill on the left", async () => {
  let notify, updateSettings, nextId = 0, lookups = 0;
  const token = {
    id: "shifted", type: "IMAGE", layer: "CHARACTER", visible: true,
    position: { x: 200, y: 50 }, rotation: 0, image: { width: 150, height: 150 }, grid: { dpi: 150, offset: { x: 115, y: 45 } },
    metadata: { [LAST_HIT]: { hp: 5, previous: 8 }, [TOKEN_STATS]: { details: { currentHP: 5, maxHP: 10 } } },
  };
  let bounds = { center: { x: 160, y: 80 }, min: { x: 85, y: 5 }, max: { x: 235, y: 155 } };
  const shapes = new Map();
  const shape = () => {
    const item = { id: ++nextId };
    const builder = { build: () => item };
    for (const name of ["shapeType", "width", "height", "commands", "name", "position", "layer", "attachedTo",
      "fillColor", "fillOpacity", "strokeColor", "strokeWidth", "strokeOpacity", "locked", "disableHit"]) {
      builder[name] = value => { item[name] = value; return builder; };
    }
    return builder;
  };
  const noop = () => {};
  const obr = {
    player: { getConnectionId: async () => "player", getRole: async () => "PLAYER", onChange: noop },
    broadcast: { onMessage: noop },
    scene: {
      isReady: async () => true, onReadyChange: noop, onMetadataChange: fn => { updateSettings = fn; },
      getMetadata: async () => ({ [BATTLE]: { active: true }, [SETTINGS]: { enemy: "bar", pulse: false } }),
      grid: { getDpi: async () => 150, onChange: noop },
      items: { getItems: async () => [token], onChange: fn => { notify = fn; },
        getItemBounds: async () => { lookups++; return bounds; } },
      local: {
        addItems: async items => { for (const item of items) shapes.set(item.id, item); },
        deleteItems: async ids => { for (const id of ids) shapes.delete(id); },
      },
    },
  };
  setupBattleMap(obr, shape, shape, { MOVE: 0, LINE: 1, CLOSE: 5 }, noop);
  const settled = () => new Promise(resolve => setImmediate(resolve));
  const find = name => [...shapes.values()].find(item => item.name === name);
  await settled();
  assert.equal(find("HP track").position.x, 160);
  assert.deepEqual(find("HP").position, find("HP track").position);
  assert.deepEqual(find("Last hit").position, find("HP track").position);
  const horizontal = name => find(name).commands.slice(0, 2).map(([, x]) => x);
  assert.deepEqual(horizontal("HP"), [-63, 0]);
  assert.deepEqual(horizontal("Last hit"), [0, 126 * .8 - 63]);
  const [left, right] = horizontal("HP track");
  assert.equal(left, -right);
  assert.ok(left < -63);
  assert.ok(find("HP track").position.y + find("HP track").commands[0][2] > 155);
  assert.equal(find("HP track").attachedTo, token.id);
  assert.ok(find("HP track").disableAttachmentBehavior.includes("ROTATION"));

  const initialTrack = find("HP track");
  token.position.x += 40;
  notify([token]);
  await settled();
  assert.equal(find("HP track"), initialTrack);
  assert.equal(lookups, 0);

  bounds = { center: { x: 210, y: 90 }, min: { x: 104, y: -16 }, max: { x: 316, y: 196 } };
  token.rotation = 45;
  token.scale = { x: -1, y: 1 };
  notify([token]);
  await settled();
  assert.equal(find("HP track"), initialTrack);
  assert.equal(lookups, 0);

  updateSettings({ [BATTLE]: { active: true, turn: token.id }, [SETTINGS]: { enemy: "bar", pulse: false } });
  await settled();
  assert.deepEqual(find("Current turn").position, bounds.center);
  assert.deepEqual(find("HP track").position, { x: 200, y: 80 });
  assert.deepEqual(find("HP track").commands, initialTrack.commands);
  assert.equal(lookups, 1);

  token.metadata[TOKEN_STATS].details.currentHP = 0;
  token.metadata[TOKEN_STATS].details.tempHP = 3;
  token.metadata[LAST_HIT] = { hp: 0, previous: 5 };
  notify([token]);
  for (const lastHit of [true, false]) {
    updateSettings({ [BATTLE]: { active: true }, [SETTINGS]: { enemy: "bar", pulse: false, lastHit } });
    await settled();
    assert.equal(find("HP track").fillColor, "#000000");
    assert.equal(find("Last hit"), undefined);
    assert.equal(find("HP boundary"), undefined);
    assert.equal(find("Temporary HP"), undefined);
    const down = find("Down");
    assert.equal(down.strokeColor, "#ef3038");
    assert.equal(down.strokeOpacity, 1);
    assert.deepEqual(down.commands, [[0, -45, -45], [1, 45, 45], [0, -45, 45], [1, 45, -45]]);
    assert.deepEqual(down.position, bounds.center);
  }

  token.metadata[TOKEN_STATS].details.currentHP = 1;
  notify([token]);
  await settled();
  assert.equal(find("Down"), undefined);
  assert.ok(find("HP"));
});
