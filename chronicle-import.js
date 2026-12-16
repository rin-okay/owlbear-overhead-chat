import { chronicleTokenTag } from "./chronicle-source.js?v=4.8.36";
import { conditionCatalog, planConditionImport } from "./conditions.js?v=4.8.36";
import { detectChronicleEffect } from "./chronicle-effects.js?v=4.8.36";
import { CUSTOM_ID, DAMAGE_TYPES, customSkill, isWeapon, validCombatFormulas, parseCombatFormula, parseDamageDice } from "./combat-catalog.js?v=4.8.36";
import { catalogEntries, updateGrant } from "./gm-combat.js?v=4.8.36";
import { weaponDefinition } from "./melee-damage.js?v=4.8.36";
import { RANGED_WEAPONS, SKILLS, WEAPONS } from "./skills.js?v=4.8.36";
import { ABILITIES, SKILL_ABILITIES, abilityModifier, armorClassTotal, armorFields, readTokenStats, TOKEN_STATS, validArmorClass, validAbilityScore, validAbilitySave } from "./stats.js?v=4.8.36";

const abilities = Object.keys(ABILITIES);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const bounded = (n) => Number.isInteger(n) && Math.abs(n) <= 99;
const integer = (value) => /^[-+]?\d+$/.test(String(value).trim()) ? Number(value) : undefined;
function validExpression(value, allowDice = true) {
  const expression = typeof value === "string" && value.trim();
  try { if (expression) { parseCombatFormula(expression, allowDice); return expression; } }
  catch { /* Unsupported source expressions stay available for review. */ }
  return "";
}

const signed = value => value ? (value > 0 ? "+" : "") + value : "";
const normalized = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const damagePattern = new RegExp(String.raw`\b(${DAMAGE_TYPES.join("|")})\s+damage\b`, "gi");
const abilityNames = Object.values(ABILITIES).join("|");
const savePattern = new RegExp(String.raw`\b(${abilityNames})(?:\s+or\s+(${abilityNames}))?\s+saving throws?\b`, "gi");
const abilityKey = value => abilities.find(key => ABILITIES[key] === value || key === value);

function chronicleDamageType(explicit, description) {
  if (DAMAGE_TYPES.includes(explicit)) return explicit;
  if (explicit === "healing") return "";
  const types = new Set(Array.from(description.matchAll(damagePattern), ([, type]) => type.toLowerCase()));
  if (types.size <= 1) return [...types][0] ?? "";
  // A base damage type can precede a separate conditional rider.
  const [base, ...riders] = description.split(/(?<=[.!?])\s+(?=(?:when|while|if|at higher levels)\b)/i);
  if (riders.length) {
    const baseTypes = new Set(Array.from(base.matchAll(damagePattern), ([, type]) => type.toLowerCase()));
    if (baseTypes.size === 1) return [...baseTypes][0];
  }
  return "";
}

function chronicleSave(value, description) {
  const structured = /^([a-z]+)(?:\s*\/\s*half)?$/i.exec(String(value ?? "").trim());
  const explicit = structured && abilityKey(structured[1].toLowerCase());
  if (explicit) return explicit;
  if (validExpression(value, false)) return;
  const saves = new Set([...description.matchAll(savePattern)].flatMap(([, first, second]) =>
    [first, second].filter(Boolean).map(ability => abilityKey(ability.toLowerCase()))));
  if (saves.size === 1) return [...saves][0];
}

export function readChronicle(text) {
  let sheet;
  try { sheet = JSON.parse(text); } catch { throw Error("Choose a valid Chronicle JSON export."); }
  const spells = Array.isArray(sheet?.Spells) ? sheet.Spells : [];
  const actionRows = Array.isArray(sheet?.Action) ? sheet.Action : [];
  if (sheet?.System !== "DND5E" || !Array.isArray(sheet.Action) && !Array.isArray(sheet.Spells) ||
      actionRows.length + spells.length > 250) {
    throw Error("Choose a Chronicle D&D 5e character export with up to 250 actions.");
  }
  const scores = Object.fromEntries(abilities.flatMap((key, i) => {
    const value = integer(sheet[9 + i]);
    return validAbilityScore(value) ? [[key, value]] : [];
  }));
  const saves = Object.fromEntries(abilities.flatMap((key, i) => {
    const value = integer(sheet[15 + i]);
    return validAbilitySave(value) ? [[key, value]] : [];
  }));
  const level = integer(sheet[2]);
  const ac = integer(sheet[3]);
  const details = {
    ...(Number.isInteger(level) && level >= 1 && level <= 20 ? { level, proficiency: 2 + Math.floor((level - 1) / 4) } : {}),
    ...(Number.isSafeInteger(ac) && ac >= 0 ? { ac } : {}),
  };
  const proficiency = integer(sheet[49]);
  if (Number.isSafeInteger(proficiency) && proficiency >= 0) details.proficiency = proficiency;
  const skillBonuses = Object.fromEntries(Object.entries(SKILL_ABILITIES).flatMap(([key, ability], index) => {
    const bonus = integer(sheet[27 + index]);
    if (validAbilitySave(bonus)) return [[key, bonus]];
    const training = integer(sheet[62 + index]);
    if (![0, 1, 2].includes(training) || scores[ability] === undefined || training && details.proficiency === undefined) return [];
    const derived = abilityModifier(scores[ability]) + training * (details.proficiency ?? 0);
    return validAbilitySave(derived) ? [[key, derived]] : [];
  }));
  const ids = new Set();
  const actions = [...actionRows, ...spells].map((action, i) => {
    const spell = i >= actionRows.length;
    const name = typeof action?.Name === "string" ? action.Name.trim() : "";
    if (!name || name.length > 80) throw Error("Action " + (i + 1) + " needs a name of up to 80 characters.");
    const id = uuid.test(action.Id) ? action.Id.toLowerCase()
      : spell ? "spell/" + name + "/" + (i - actionRows.length) : name + "/" + i;
    if (ids.has(id)) throw Error("The Chronicle export has duplicate action IDs.");
    ids.add(id);
    const source = String(action.O5 ?? "").trim();
    const formula = /^(\d{0,2}d\d{1,2})\s*(?:([+-])\s*(\d{1,2}))?$/i.exec(source);
    const attribute = spell ? undefined : abilityKey(String(action.A4 ?? "").trim().toLowerCase());
    const modifier = attribute && Object.hasOwn(scores, attribute) ? abilityModifier(scores[attribute]) : 0;
    const hitBonus = integer(action.A9);
    const damageBonus = formula ? modifier + (formula[3] ? Number(formula[3]) * (formula[2] === "-" ? -1 : 1) : 0) : undefined;
    const rawType = String(action.O6 ?? "").trim().toLowerCase();
    const description = typeof action.O1 === "string" ? action.O1.slice(0, 2000) : "";
    const damageType = chronicleDamageType(rawType, description);
    const saveAbility = spell ? chronicleSave(action.A9, description) : undefined;
    const mode = String(action.A8 ?? "").toLowerCase();
    const ranged = mode.includes("ranged") || rawType.includes("ranged") || /^\s*\d+\s*\/\s*\d+/.test(action.O2 ?? "");
    const kind = ranged ? "ranged-weapon" : "weapon";
    let dice = "";
    if (formula) {
      try { parseDamageDice(formula[1]); dice = formula[1]; } catch { /* Leave unsupported dice for review. */ }
    }
    const toHit = saveAbility ? "" : bounded(hitBonus) ? String(hitBonus) : validExpression(action.A9, false);
    const expression = dice && bounded(damageBonus) ? dice + signed(damageBonus) : validExpression(source);
    const damageRows = expression ? [{ expression, type: damageType }] : [];
    const attack = !spell && Boolean(expression && toHit);
    const combat = { toHit, damageRows };
    const parsed = { id, name, kind, attack, dice, source, damageType, damageBonus, attribute, combat, hitBonus: bounded(hitBonus) ? hitBonus : undefined,
      description, spell, saveAbility };
    return { ...parsed, effect: detectChronicleEffect(parsed, action) };
  });
  const rage = actions.find(action => normalized(action.name) === "rage" && action.effect?.kind === "buff");
  const rageDamage = actions.find(action => normalized(action.name) === "ragedamage" && action.effect?.damage);
  if (rage && rageDamage && !rage.effect.damage) {
    rage.effect.damage = rageDamage.effect.damage;
    rageDamage.includedWith = rage.name;
  }
  return { scores, details, saves, skillBonuses, actions };
}

export function suggestChronicleMapping(action, entries) {
  if (action.includedWith) return "skip";
  const name = normalized(action.name);
  const effect = entries.find(entry => (entry.kind === "buff" || entry.kind === "debuff") && normalized(entry.name) === name);
  if (!action.spell && action.effect?.explicit) return effect?.kind === action.effect.kind ? effect.kind + ":" + effect.id : action.effect.kind;
  const spell = entries.find((entry) => entry.kind === "spell" && normalized(entry.name) === name);
  if (spell) return "spell:" + spell.id;
  if (action.forge?.suggested === "skill") return "skill";
  if (action.spell && (action.combat.toHit || action.combat.damageRows.length && action.damageType)) return "generic";
  if (action.attack && action.damageType) {
    const weapon = entries.find((entry) => entry.kind === action.kind && normalized(entry.name) === name);
    return weapon ? weapon.kind + ":" + weapon.id : action.kind;
  }
  if (effect) return effect.kind + ":" + effect.id;
  return action.effect?.kind ?? "skip";
}

export function chronicleDamageForSpell(id) {
  return id === "missile" || Boolean(SKILLS[id]?.damage);
}

export function isEffectMapping(mapping) {
  return /^(?:buff|debuff)(?::|$)/.test(mapping);
}

export function applyChronicle(config, token, sheet, mappings, stats) {
  const targets = new Map(catalogEntries(config).map(entry => [entry.kind + ":" + entry.id, entry]));
  const origin = sheet.source;
  const used = new Set();
  for (const row of mappings) {
    const { action, mapping, override, id } = row;
    const target = targets.get(mapping);
    const name = row.name ?? action.name;
    const renameWeapon = target && isWeapon(target.kind) && name !== action.name;
    if (mapping === "skip" || mapping === "generic" || isEffectMapping(mapping)) continue;
    const imported = config.catalog?.[id];
    if (imported && !imported.chronicleToken && CUSTOM_ID.test(id)) {
      config.catalog = { ...config.catalog, [id]: { ...imported, chronicleToken: chronicleTokenTag(token, origin) } };
    }
    try {
      if (!target && !isWeapon(mapping) && !(action.forge && mapping === "skill")) throw Error("The mapped action is unavailable.");
      if (renameWeapon && !override) {
        const base = weaponDefinition(config, target.kind, target.id);
        if (!base) throw Error("The mapped attack is unavailable.");
        config.catalog = { ...config.catalog, [id]: {
          ...base, kind: target.kind, name, chronicleToken: chronicleTokenTag(token, origin),
        } };
        updateGrant(config, token.id, { kind: target.kind, name, id }, true);
        continue;
      }
      if (target && (!override || target.kind === "spell")) {
        if (used.has(mapping)) throw Error("This action is already mapped on another row.");
        used.add(mapping);
        if (target.always) continue;
        updateGrant(config, token.id, target, true);
        if (target.kind === "spell" && override) {
          if (!chronicleDamageForSpell(target.id)) throw Error("This spell uses its built-in rules.");
          const bySpell = { ...config.spellParametersByToken?.[token.id] };
          const current = bySpell[target.id];
          const settings = { ...current };
          if (row.formulas) {
            if (!validCombatFormulas(row.formulas)) throw Error("Enter valid damage and to-hit formulas.");
            const previous = settings.combat ?? { toHit: "", damageRows: [] };
            settings.combat = {
              toHit: row.formulas.toHit || previous.toHit,
              damageRows: row.formulas.damageRows.length ? row.formulas.damageRows : previous.damageRows,
            };
          } else {
            if (row.dice?.trim()) settings.damage = readDamage(row);
            if (row.hitBonus?.trim()) settings.hitBonus = readHitBonus(row.hitBonus);
          }
          bySpell[target.id] = settings;
          config.spellParametersByToken = { ...config.spellParametersByToken, [token.id]: bySpell };
        }
        continue;
      }
      if (action.forge) {
        const kind = target?.kind ?? mapping;
        const { formulas, forgeRange, saveAbility, forgeSave, appliedEffect } = row;
        const base = target && weaponDefinition(config, kind, target.id);
        const fallback = kind === "weapon" ? "generic_slash" : "arrow.green";
        const visuals = kind === "weapon" ? WEAPONS : RANGED_WEAPONS;
        const matched = Object.entries(visuals).find(([, name]) => normalized(name) === normalized(action.name));
        const { toHit, damageRows } = formulas ?? action.forge;
        const definition = { name, kind, toHit, damageRows, chronicleToken: chronicleTokenTag(token, origin) };
        if (isWeapon(kind)) {
          if (!validCombatFormulas(definition, { required: true })) throw Error("Enter valid damage and to-hit formulas.");
          Object.assign(definition, { animation: base?.animation ?? matched?.[0] ?? fallback });
        } else {
          Object.assign(definition, { uses: "none", attackKind: action.forge.attackKind, range: forgeRange ?? action.forge.range,
            saveAbility: (saveAbility ?? forgeSave ?? (action.forge.saves.length === 1 ? action.forge.saves[0] : "")) || undefined,
            ...(appliedEffect ? { appliedEffect } : {}) });
          if (!customSkill(definition)) throw Error("Enter a valid range and include damage, a saving throw, or an applied condition.");
        }
        config.catalog = { ...config.catalog, [id]: definition };
        updateGrant(config, token.id, { kind, name: definition.name, id }, true);
        continue;
      }
      const kind = target?.kind ?? mapping;
      if (kind !== "weapon" && kind !== "ranged-weapon") throw Error("Only attacks and supported spells can use damage overrides.");
      const visuals = kind === "weapon" ? WEAPONS : RANGED_WEAPONS;
      const matched = Object.entries(visuals).find(([, name]) => normalized(name) === normalized(action.name));
      const fallback = kind === "weapon" ? "generic_slash" : /revolver|pistol|gun/i.test(action.name) ? "bullet.orange" : "dagger.throw";
      const base = target && weaponDefinition(config, kind, target.id);
      const definition = { ...base,
        kind, name, animation: base?.animation ?? matched?.[0] ?? fallback };
      if (row.formulas) {
        if (!validCombatFormulas(row.formulas, { required: !base })) throw Error("Enter valid damage and to-hit formulas.");
        if (row.formulas.damageRows.length) definition.damageRows = row.formulas.damageRows;
        if (!base || row.formulas.toHit) definition.toHit = row.formulas.toHit;
      } else if (!base || row.dice?.trim()) {
        const { modifier, type, count, sides } = readDamage(row);
        definition.damageRows = [{ expression: count + "d" + sides +
          (modifier ? (modifier > 0 ? "+" : "") + modifier : ""), type }];
      }
      if (!row.formulas && (!base || row.hitBonus?.trim())) definition.toHit = String(readHitBonus(row.hitBonus));
      if (action.attribute) definition.attackAbility = action.attribute;
      definition.chronicleToken = chronicleTokenTag(token, origin);
      config.catalog = { ...config.catalog, [id]: definition };
      updateGrant(config, token.id, { kind, name: definition.name, id }, true);
    } catch (error) {
      throw Error(action.name + ": " + error.message);
    }
  }
  if (!stats) return;
  const previous = readTokenStats(token);
  const saves = { ...previous.saves, ...sheet.saves };
  const skillBonuses = { ...previous.skillBonuses, ...sheet.skillBonuses };
  const scores = { ...previous.scores, ...sheet.scores };
  const details = { ...previous.details, ...sheet.details };
  const savedArmor = token.metadata?.[TOKEN_STATS]?.armorClass;
  const armorClass = sheet.details?.ac === undefined && validArmorClass(savedArmor, savedArmor?.dex ?? previous.armorClass.dex)
    ? armorFields(previous.armorClass) : undefined;
  if (armorClass) details.ac = armorClassTotal({ ...armorClass, dex: abilityModifier(scores.dex) });
  return { stats: { ...(Object.keys(saves).length ? { saves } : {}), ...(Object.keys(skillBonuses).length ? { skillBonuses } : {}),
    scores, details, ...(armorClass ? { armorClass } : {}),
    editable: previous.editable } };
}

export function planChronicleEffects(metadata, token, mappings, origin) {
  const effectRows = mappings.filter(row => isEffectMapping(row.mapping));
  if (!effectRows.length) return;
  const catalog = conditionCatalog(metadata, [token]);
  const entries = effectRows.map(({ action, id, mapping, definition, effectOverride }) => {
    const [kind, target] = mapping.split(":");
    const { duration, hasDuration, damage } = action.effect ?? {};
    const importedId = id?.replace(/^custom-/, "condition-");
    const previous = importedId === target ? catalog[target] : undefined;
    const tagged = target ? (previous && !previous.chronicleToken ? previous : undefined) : definition;
    return {
      id: target ?? importedId, kind, name: action.name,
      definition: tagged && { ...tagged, chronicleToken: chronicleTokenTag(token, origin) },
      settings: target && effectOverride ? { ...(hasDuration ? { duration } : {}), ...(damage ? { damage } : {}) } : undefined,
    };
  });
  return planConditionImport(metadata, token, entries);
}

function readDamage(row) {
  const dice = parseDamageDice(row.dice);
  const modifier = integer(row.damageBonus);
  if (!bounded(modifier) || !DAMAGE_TYPES.includes(row.damageType)) {
    throw Error("Choose a damage type and enter a whole damage bonus from −99 to 99.");
  }
  return { ...dice, type: row.damageType, modifier };
}

function readHitBonus(value) {
  const n = integer(value);
  if (!bounded(n)) throw Error("Enter a whole to-hit bonus from −99 to 99.");
  return n;
}

export async function chronicleDefinitionId(tokenId, actionId, source = "chronicle") {
  const input = new TextEncoder().encode(JSON.stringify([source, tokenId, actionId]));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", input)).slice(0, 16);
  const hex = Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return "custom-" + hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
