import assert from "node:assert/strict";
import test from "node:test";
import { importCatalog } from "../assignment-backup.js";
import { configuredSkill, SKILLS, SPELLS } from "../skills.js";
import { spellTemplate } from "../spell-template.js";

const variant = "custom-00000000-0000-4000-8000-000000000047";

test("a spell clone snapshots the selected token overrides while leaving the stock spell isolated", () => {
  const config = {
    spellSounds: { "eldritch-blast": {
      combat: { toHit: "3", damageRows: [{ expression: "2d10", type: "force" }] },
      castSound: "room-cue",
    } },
    spellParametersByToken: { wizard: { "eldritch-blast": { combat: {
      toHit: "+CHA+PROF", damageRows: [{ expression: "1d8+CHA", type: "cold" }],
    } } } },
  };
  const clone = spellTemplate(config, "wizard", "eldritch-blast");
  assert.equal(clone.toHit, "+CHA+PROF");
  assert.deepEqual(clone.damageRows, [{ expression: "1d8+CHA", type: "cold" }]);
  assert.equal(clone.castSound, "room-cue");
  clone.damageRows[0].expression = "2d8";
  assert.equal(config.spellParametersByToken.wizard["eldritch-blast"].combat.damageRows[0].expression, "1d8+CHA");
  assert.equal(spellTemplate(config, "other", "eldritch-blast").toHit, "3");
  const catalog = { [variant]: { ...clone, name: "Frozen Blast", range: 12 } };
  const settings = {};
  importCatalog(settings, { enabled: true, friendlyFire: "disabled", catalog, spellSounds: {} });
  assert.equal(configuredSkill(settings, variant).nativeSpell, "eldritch-blast");
  assert.equal(configuredSkill(settings, variant).range, 12);
  assert.equal(configuredSkill(settings, "eldritch-blast"), SKILLS["eldritch-blast"]);
  assert.equal(configuredSkill(settings, "eldritch-blast").range, 24);
  catalog[variant] = { ...catalog[variant], targeting: "area", areaOrigin: "target", radius: 2 };
  const area = configuredSkill({ catalog }, variant);
  assert.equal(area.nativeSpell, undefined);
  assert.equal(area.location, "area");
  assert.equal(area.radius, 2);
});

test("every built-in spell except Sleep AFK has a valid clone, including linked effects and native targeting", () => {
  for (const id of SPELLS) {
    const copy = spellTemplate({}, "wizard", id);
    if (id === "sleep") {
      assert.equal(copy, undefined);
      continue;
    }
    const config = { catalog: { [variant]: copy } };
    const skill = configuredSkill(config, variant);
    assert.equal(skill.nativeSpell, id);
    assert.equal(skill.spellLevel, SKILLS[id].spellLevel ?? 0);
    assert.equal(skill.effect, SKILLS[id].effect);
    if (id === "bless") {
      assert.deepEqual(copy.appliedEffect, { id: "bless", target: "hit" });
      assert.equal(copy.autoApplyEffect, true);
      assert.equal(skill.spellTargets, 3);
    }
  }
});
