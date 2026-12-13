import { ABOVE_FOG, COMBINE_COMBAT_CHAT, HABBO_MODE, HIDE_MONSTER_ROLLS, REQUIRE_HIT_CONFIRM, ROLL_DAMAGE_FROM_COMBAT_LOG, hitConfirmMode, normalizeHabboScale, roomToggle } from "../rules.js";
import { availableSkills } from "../skills.js";
import { catalogSnapshot } from "../assignment-backup.js";
import assert from "node:assert/strict";
import test from "node:test";

test("an unconfigured room uses the new defaults and explicit settings take precedence", () => {
  for (const key of [ABOVE_FOG, COMBINE_COMBAT_CHAT, ROLL_DAMAGE_FROM_COMBAT_LOG]) {
    assert.equal(roomToggle({}, key), true);
    assert.equal(roomToggle({ [key]: false }, key), false);
  }
  assert.equal(roomToggle({}, HABBO_MODE), false);
  assert.equal(roomToggle({ [HABBO_MODE]: true }, HABBO_MODE), true);
  assert.equal(roomToggle({}, HIDE_MONSTER_ROLLS), false);
  assert.equal(hitConfirmMode({}), "automatic");
  assert.equal(hitConfirmMode({ [REQUIRE_HIT_CONFIRM]: "never" }), "never");
  assert.equal(normalizeHabboScale(), 3);
  assert.equal(normalizeHabboScale(2), 2);

  assert.deepEqual(availableSkills({}, "token"), ["spear", "sleep"]);
  assert.deepEqual(availableSkills({ enabled: false }, "token"), ["sleep"]);
  assert.equal(catalogSnapshot({}).enabled, true);
  assert.equal(catalogSnapshot({ enabled: false }).enabled, false);
});
