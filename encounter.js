import { isPublicToken, PLAYER_CHARACTER_MARKER } from "./rules.js?v=4.9.11";
import { readTokenStats } from "./stats.js?v=4.9.11";
import { tokenProfile, isCharacter } from "./token-profile.js?v=4.9.11";
import { health } from "./combat-health.js?v=4.9.11";
import { activeConditions, conditionTiming, TOKEN_CONDITIONS } from "./conditions.js?v=4.9.11";

export const BATTLE = "chat.overhead.encounter.v1";
export const PLANS = BATTLE + "/plans";
export const SETTINGS = BATTLE + "/settings";
export const STYLE = BATTLE + "/style";
export const defaults = {
  pc: "number", ally: "bar", enemy: "hidden", pcColor: "#78d69d", allyColor: "#67bdfe", enemyColor: "#ef595f",
  position: "below", lastHit: true, hideFull: false, outside: "injured", thickness: 6, opacity: 90,
  skip: true, center: true, soundAll: false, playerHP: true, pulse: true, players: false, monsters: false
};
export function playerId(token) {
  const marker = token?.metadata?.[PLAYER_CHARACTER_MARKER];
  return marker?.kind !== "npc" && marker?.id;
}
export function roster(items, state = {}) {
  const included = new Set(state.ids), excluded = new Set(state.excluded), seen = new Set();
  const tokens = items.filter(isCharacter);
  for (const t of tokens) if (included.has(t.id)) seen.add(playerId(t));
  return tokens.filter(t => {
    if (excluded.has(t.id)) return false;
    if (included.has(t.id)) return true;
    const pc = playerId(t);
    if (state.profile || !t.visible || !pc || seen.has(pc)) return false;
    seen.add(pc);
    return true;
  });
}
export function ordered(items, state) {
  const rolls = state.rolls ?? {};
  const priority = new Map(state.order?.map((id,i) => [id,i]));
  return roster(items,state).map(token => ({ token, id: token.id, roll: rolls[token.id], dex: readTokenStats(token).scores.dex }))
    .sort((a,b) => (priority.get(a.id) ?? Infinity) - (priority.get(b.id) ?? Infinity) ||
      (b.roll ?? -Infinity) - (a.roll ?? -Infinity) || b.dex - a.dex || a.id.localeCompare(b.id));
}

export function combatSpeakers(items, state) {
  return ordered(items, state).map(({ token }) => token).filter(isPublicToken);
}

export function nextCombatSpeaker(speakers, currentId, direction) {
  const index = speakers.findIndex(token => token.id === currentId);
  if (index === -1) return direction < 0 ? speakers.at(-1) : speakers[0];
  return speakers[(index + direction + speakers.length) % speakers.length];
}

export function nextTalkAvatar(speakers, currentId, direction) {
  return nextCombatSpeaker(speakers.filter(token => !token.locked), currentId, direction);
}

export function talkListTabDirection(event) {
  if (event.defaultPrevented || event.key !== "Tab" || event.isComposing || event.keyCode === 229 ||
      event.ctrlKey || event.altKey || event.metaKey) return 0;
  return event.shiftKey ? -1 : 1;
}
export function setRoll(state, id, value) {
  if (!Number.isSafeInteger(value)) throw Error("Enter a whole initiative value.");
  state.rolls ??= {};
  const group = state.members?.[id]?.group;
  state.rolls[id] = value;
  if (group) for (const [other, member] of Object.entries(state.members)) {
    if (member.group === group) state.rolls[other] = value;
  }
  delete state.order;
}
export function include(state, ids, add) {
  const list = new Set(state.ids), excluded = new Set(state.excluded);
  for (const id of ids) {
    if (add) { list.add(id); excluded.delete(id); }
    else { list.delete(id); excluded.add(id); }
  }
  state.ids = [...list];
  state.excluded = [...excluded];
}
export function start(state, plan, items) {
  const name = plan?.name ?? state.profile ?? "";
  const resume = Boolean(state.profile === name && !state.active && state.started);
  if (!resume) {
    Object.assign(state,{ round: 1, turn: null, history: [], profile: name, started: true });
    delete state.order;
    if (plan || state.members) {
      state.members = plan ? structuredClone(plan.members) : undefined;
      state.ids = [];
      state.excluded = [];
      const groups = new Map();
      for (const [id,m] of Object.entries(plan?.members ?? {})) {
        if (!m.reserve) state.ids.push(id);
        if (m.group && m.fixed != null && groups.has(m.group) && groups.get(m.group) !== m.fixed)
          throw Error("Group " + m.group + " has conflicting initiatives.");
        if (m.group && m.fixed != null) groups.set(m.group,m.fixed);
        if (m.fixed != null) setRoll(state,id,m.fixed);
      }
      for (const [id,m] of Object.entries(plan?.members ?? {})) {
        if (m.group && !groups.has(m.group) && state.rolls?.[id] != null) setRoll(state,id,state.rolls[id]);
      }
    }
  }
  state.active = true;
  if (!resume) state.tracks = plan?.tracks ?? [];
  state.audio = { id: crypto.randomUUID(), tracks: state.tracks };
  return { resume, tokens: roster(items,state) };
}

function eligibleTurn({ token, roll }, settings) {
  return roll != null &&
    !(settings.skip && !playerId(token) && health(token).hp === 0);
}

function nextInitiativeTurn(rows, current, settings) {
  const eligible = row => eligibleTurn(row, settings);
  const index = rows.findIndex(row => row.id === current);
  const after = rows.find((row, i) => i > index && eligible(row));
  return { next: after ?? rows.find(eligible), wrapped: !after && Boolean(current) };
}

export function initiativeTurnPreview(items, state, settings, gm) {
  const rows = ordered(items, state);
  const current = rows.find(row => row.id === state.turn);
  const { next } = nextInitiativeTurn(rows, state.turn, settings);
  const name = row => row && (gm || isPublicToken(row.token)) ? row.token.name || "Character" : "";
  return { current: name(current), next: name(next) };
}

export function step(state, items, direction, settings) {
  if (!state.active) throw Error("Start combat first.");
  const rows = ordered(items,state);
  const old = state.turn;
  state.history ??= [];
  if (direction < 0) {
    const last = state.history.at(-1);
    let previous = last?.turn;
    if (!previous) {
      // A late roll or a round reset can leave an earlier combatant without a recorded turn.
      const index = rows.findIndex(row => row.id === old);
      if (index > 0) previous = rows.slice(0, index).findLast(row => eligibleTurn(row, settings))?.id;
    }
    if (!last && !previous) throw Error("Already at the first turn.");
    state.history.pop();
    state.turn = previous ?? null;
    if (last) state.round = last.round;
    return { restore: last?.changes ?? [], ...(last?.offerIds?.length ? { cancelOffers: last.offerIds } : {}) };
  }
  const { next, wrapped } = nextInitiativeTurn(rows, old, settings);
  if (!next) throw Error("Roll initiative or set a score first.");
  const changes = [], notices = [];
  state.history.push({ turn: old ?? null, round: state.round, changes });
  if (wrapped) state.round++;
  state.turn = next.id;
  for (const { token } of rows) {
    for (const effect of activeConditions(token)) {
      const timing = conditionTiming(effect);
      const tick = timing === "source" ? effect.source === old : timing === "start" ? token.id === next.id :
        timing === "end" && token.id === old;
      if (tick) {
        changes.push({ id: token.id, instance: effect.instance, n: effect.remaining,
          ...(effect.remaining === 1 ? { expired: effect } : {}) });
      }
      const remaining = effect.remaining - Number(tick);
      if (remaining === 1 && timing !== "manual" && (tick || (timing === "source" ? effect.source : token.id) === next.id))
        notices.push({ token: token.id, instance: effect.instance, text: token.name + "’s " + effect.definition.name + " is about to expire!" });
    }
  }
  const endedCasts = new Set(changes.flatMap(({ expired }) => expired?.id === "concentrating" && expired.castId ? [expired.castId] : []));
  if (endedCasts.size) for (const token of items) {
    for (const effect of activeConditions(token)) {
      if (effect.id !== "concentrating" && endedCasts.has(effect.castId)) {
        changes.push({ id: token.id, instance: effect.instance, n: effect.remaining, expired: effect, remove: true });
      }
    }
  }
  state.history = state.history.slice(-30);
  while (state.history.length > 1 && JSON.stringify(state.history).length > 6500) state.history.shift();
  return { changes, notices };
}
export function updateTimers(token, delta, undo) {
  let active = activeConditions(token);
  for (const change of delta.filter(c => c.id === token.id)) {
    const effect = active.find(e => e.instance === change.instance);
    if (undo && change.expired && !active.some(e => e.instance === change.instance || change.expired.id === "concentrating" && e.id === "concentrating")) active.push(change.expired);
    else if (!undo && change.remove) active = active.filter(entry => entry.instance !== change.instance);
    else if (effect && effect.remaining === change.n - Number(undo)) {
      effect.remaining += undo ? 1 : -1;
      if (!effect.remaining) active = active.filter(e => e !== effect);
    }
  }
  const expired = undo ? [] : delta.filter(c => c.id===token.id && c.expired).map(c => c.instance);
  token.metadata[TOKEN_CONDITIONS] = { ...token.metadata[TOKEN_CONDITIONS], active, expired };
}
export function allegiance(items) {
  const teams = new Set(items.filter(t => t.visible && playerId(t)).flatMap(t => tokenProfile(t).grants?.teams ?? []));
  return t => playerId(t) ? "pc" : tokenProfile(t).grants?.teams?.some(team => teams.has(team)) ? "ally" : "enemy";
}
export function appearance(token, side, settings, gm) {
  const custom = token.metadata?.[STYLE] ?? {};
  const mode = custom.mode || settings[side];
  return { mode: gm && mode !== "bar" ? "number" : mode, color: custom.color || settings[side + "Color"],
    position: custom.position || settings.position };
}
export function fraction(value, max, mode) {
  const ratio = Math.min(1, Math.max(0, value / max));
  return Number(mode) ? Math.ceil(ratio * Number(mode)) / Number(mode) : ratio;
}
