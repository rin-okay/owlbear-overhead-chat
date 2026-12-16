import { buildPath, Command } from "./obr.js";
import { fetchSpellTargets, genericTargetAt, genericTargets, nextTarget, reachableTargets, targetGeometry } from "./target-cycle.js?v=4.8.10";
import { areaSpell, spellAreaAt } from "./spell-area.js?v=4.8.10";

const report = (error) => console.warn("Overhead Chat target selection", error);
const validPoint = (point) => Number.isFinite(point?.x) && Number.isFinite(point?.y);

function forwardPoint(center, dpi, heading, square) {
  const angle = (square ? Math.round(heading / 45) * 45 : heading) * Math.PI / 180;
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  return { x: center.x + dpi * (square ? Math.round(x) : x), y: center.y + dpi * (square ? Math.round(y) : y) };
}

export function setupTargeting(obr, onChange) {
  let current;
  let markerWork = Promise.resolve();
  let areaWork = Promise.resolve();
  let paintRevision = 0;
  const overlays = new Map();
  let pulse, pulsing = false;

  async function previewGeometry(state) {
    const [geometry, role, fog, fogItems] = await Promise.all([
      targetGeometry(obr, state.tokenId), obr.player.getRole(), obr.scene.fog?.getFilled?.(),
      obr.scene.items.getItems(item => item.layer === "FOG" && item.visible !== false),
    ]);
    const selected = role !== "GM" && (fog || fogItems.length) ? new Set(await obr.player.getSelection()) : undefined;
    return { geometry, selected };
  }

  async function previewAt(state, point) {
    const snapshot = state.geometry ??= previewGeometry(state);
    const { geometry, selected } = await snapshot.catch(error => {
      if (state.geometry === snapshot) state.geometry = undefined;
      throw error;
    });
    const preview = spellAreaAt(geometry, state.pendingCast, state.tokenId, point);
    if (preview?.tokens && selected) preview.tokens = preview.tokens.filter(({ id }) => id === state.tokenId || selected.has(id));
    return preview;
  }

  function pulseTargets() {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduce || overlays.size < 2) {
      clearInterval(pulse);
      pulse = undefined;
    } else if (!pulse) {
      pulse = setInterval(() => {
        if (pulsing || !current?.editing || !current.pendingCast?.previewArea) return;
        const ids = [...overlays].filter(([key]) => key !== "area").map(([, entry]) => entry.id);
        if (!ids.length) return;
        const opacity = 0.33 + 0.19 * Math.sin(Date.now() / 180);
        pulsing = true;
        void obr.scene.local.updateItems(ids, items => {
          for (const item of items) item.style.fillOpacity = opacity;
        }).catch(report).finally(() => { pulsing = false; });
      }, 150);
    }
  }

  function drawArea(state) {
    const revision = ++paintRevision;
    const point = state?.point;
    const cast = state?.pendingCast;
    areaWork = areaWork.catch(report).then(async () => {
      if (revision !== paintRevision) return;
      const preview = point && cast?.previewArea ? await previewAt(state, point) : undefined;
      if (revision !== paintRevision) return;
      const shapes = new Map(preview?.area ? [["area", preview.area],
        ...preview.tokens.map(({ id, points }) => ["target:" + id, points])] : []);
      const obsolete = [...overlays].filter(([key]) => !shapes.has(key));
      if (obsolete.length) {
        await obr.scene.local.deleteItems(obsolete.map(([, { id }]) => id));
        for (const [key] of obsolete) overlays.delete(key);
      }
      if (revision !== paintRevision) return;
      const add = [], update = new Map();
      for (const [key, points] of shapes) {
        const signature = JSON.stringify(points);
        const before = overlays.get(key);
        if (before?.signature === signature) continue;
        const position = points[0];
        const commands = [[Command.MOVE, 0, 0], ...points.slice(1).map(point =>
          [Command.LINE, point.x - position.x, point.y - position.y]), [Command.LINE, 0, 0]];
        if (before) {
          update.set(before.id, { commands, position });
          before.signature = signature;
        } else {
          const area = key === "area";
          const color = area ? "#ffde54" : "#ff303e";
          const item = buildPath().name(area ? "Spell area preview" : "Affected spell target")
            .layer(area ? "DRAWING" : "ATTACHMENT").locked(true).disableHit(true).position(position).commands(commands)
            .fillColor(color).fillOpacity(area ? 0.29 : 0.33).strokeColor(color).strokeWidth(state.dpi * 0.025).build();
          add.push({ key, item, signature });
        }
      }
      if (update.size) await obr.scene.local.updateItems([...update.keys()], items => {
        for (const item of items) Object.assign(item, update.get(item.id));
      });
      if (revision !== paintRevision) return;
      if (add.length) {
        await obr.scene.local.addItems(add.map(({ item }) => item));
        for (const { key, item, signature } of add) overlays.set(key, { id: item.id, signature });
      }
      if (state && state.feedback !== preview?.error && cast?.previewArea && revision === paintRevision) {
        state.feedback = preview?.error;
        onChange();
      }
      pulseTargets();
    }).catch(report);
  }

  function draw(state, position) {
    markerWork = markerWork.catch(report).then(async () => {
      if (!position) {
        if (state.marker) await obr.scene.local.deleteItems([state.marker]);
        return;
      }
      if (current !== state) return;
      if (state.marker) {
        await obr.scene.local.updateItems([state.marker], ([item]) => {
          if (item) item.position = position;
        });
        return;
      }
      const arm = state.dpi * 0.28;
      const gap = arm / 3;
      const marker = buildPath().name("Spell target").layer("POINTER").position(position)
        .disableHit(true).locked(true).fillOpacity(0).strokeColor("#ecbaff").strokeWidth(state.dpi * 0.038)
        .commands([
          [Command.MOVE, -arm, 0], [Command.LINE, -gap, 0],
          [Command.MOVE, gap, 0], [Command.LINE, arm, 0],
          [Command.MOVE, 0, -arm], [Command.LINE, 0, -gap],
          [Command.MOVE, 0, gap], [Command.LINE, 0, arm],
        ]).build();
      await obr.scene.local.addItems([marker]);
      state.marker = marker.id;
    }).catch(report);
  }

  function clear() {
    const state = current;
    if (!state) return;
    current = undefined;
    clearInterval(pulse);
    pulse = undefined;
    onChange();
    draw(state);
    drawArea();
  }

  function enqueue(state, task) {
    state.work = state.work.then(async () => {
      if (current !== state || !state.editing) return;
      await task();
    }).catch(report);
    return state.work;
  }

  async function setPoint(state, point) {
    const snapped = await obr.scene.grid.snapPosition(point, 1, false, true);
    if (current !== state || !state.editing || !validPoint(snapped)) return;
    place(state, snapped);
  }

  function place(state, point, targetId) {
    state.point = point;
    state.targetId = targetId;
    state.feedback = undefined;
    draw(state, point);
    if (state.pendingCast?.previewArea) drawArea(state);
    onChange();
  }

  function cycle(direction) {
    const state = current;
    if (!state?.editing || state.consuming) return;
    const cast = state.pendingCast;
    void enqueue(state, async () => {
      if (state.pendingCast !== cast) return;
      try {
        if (cast?.generic) {
          await pickGeneric(state, direction);
          return;
        }
        if (!state.point) return;
        const [geometry, allowed] = await Promise.all([
          targetGeometry(obr, state.tokenId),
          cast ? fetchSpellTargets(obr, state.tokenId, cast) : undefined,
        ]);
        if (current !== state || !state.editing || state.pendingCast !== cast) return;
        const candidates = reachableTargets(geometry, state.tokenId)
          .filter(({ id }) => !allowed || allowed.has(id));
        const origin = state.cycleOrigin ?? state.point;
        const target = nextTarget(candidates, origin, state.snappedTarget, direction);
        if (!target) {
          state.feedback = "no reachable targets";
          onChange();
          return;
        }
        state.cycleOrigin = origin;
        state.snappedTarget = target.id;
        place(state, target.center, target.id);
      } catch (error) {
        if (current !== state || !state.editing || state.pendingCast !== cast) return;
        state.feedback = error.message || "couldn’t check reachable targets";
        onChange();
      }
    });
  }

  async function pickGeneric(state, direction) {
    const cast = state.pendingCast;
    const { source, targets } = await genericTargets(obr, state.tokenId);
    if (current !== state || !state.editing || state.pendingCast !== cast) return;
    const target = nextTarget(targets, source, state.snappedTarget, direction, state.tokenId);
    state.snappedTarget = target?.id;
    if (target) place(state, target.center);
    else {
      if (!state.point && validPoint(source)) place(state, source);
      state.feedback = cast.targetMode === "any" ? undefined : "No visible targets. With fog active, select a visible token first.";
      onChange();
    }
  }

  async function consumeGenericTarget(targetMode) {
    const state = current;
    const cast = state?.pendingCast;
    targetMode ??= cast?.generic ? (cast.targetMode ?? "target") : undefined;
    if (!state?.editing || !targetMode || state.consuming) return;
    state.consuming = true;
    try {
      await state.work;
      if (current !== state || state.pendingCast !== cast) return;
      const geometry = await genericTargets(obr, state.tokenId);
      if (current !== state || state.pendingCast !== cast) return;
      const target = genericTargetAt(geometry, state.point, state.snappedTarget);
      if (target) {
        clear();
        return { token: target.token };
      }
      if (targetMode === "any" && validPoint(state.point)) {
        const point = state.point;
        clear();
        return { point };
      }
      state.feedback = "Invalid target. Aim at a visible token.";
      onChange();
    } finally {
      state.consuming = false;
    }
  }

  async function confirm() {
    const state = current;
    if (!state?.editing || state.consuming) return;
    await state.work;
    if (current !== state || !state.editing || state.consuming || !state.point) return;
    state.editing = false;
    onChange();
  }

  async function consumeLocation(validateArea = false) {
    const state = current;
    if (!state?.editing || state.consuming) return;
    state.consuming = true;
    try {
      await state.work;
      if (current !== state || !state.editing) return;
      const point = state.point;
      if (validateArea && point && state.pendingCast?.previewArea) {
        const preview = await previewAt(state, point);
        if (current !== state || !preview?.area) return;
      }
      const aim = locationAim(state);
      clear();
      return aim;
    } finally { state.consuming = false; }
  }

  function locationAim(state) {
    return state.point ? { targetLocation: state.point, ...(state.targetId ? { targetId: state.targetId } : {}) } : undefined;
  }

  function start(tokenId, heading, pendingCast) {
    if (current) return;
    const state = { tokenId, editing: true, pendingCast, work: Promise.resolve() };
    current = state;
    onChange();
    void enqueue(state, async () => {
      try {
        const direction = typeof heading === "function" ? await heading() : heading;
        if (current !== state) return;
        const ahead = Number.isFinite(direction);
        const [dpi, bounds, gridType] = await Promise.all([
          obr.scene.grid.getDpi(), obr.scene.items.getItemBounds([tokenId]),
          ahead ? obr.scene.grid.getType() : undefined,
        ]);
        if (current !== state) return;
        if (!Number.isFinite(dpi) || dpi <= 0 || !validPoint(bounds?.center)) {
          throw Error("The scene grid or avatar is unavailable.");
        }
        state.dpi = dpi;
        if (pendingCast?.generic && pendingCast.targetMode !== "any") {
          await pickGeneric(state, 1);
          return;
        }
        if (!ahead || pendingCast?.previewArea && areaSpell(pendingCast.skill)?.areaOrigin === "caster") {
          await setPoint(state, bounds.center);
          return;
        }
        const center = await obr.scene.grid.snapPosition(bounds.center, 1, false, true);
        if (current !== state) return;
        if (!validPoint(center)) throw Error("Couldn’t find the avatar’s grid tile.");
        await setPoint(state, forwardPoint(center, dpi, direction, gridType === "SQUARE"));
      } catch (error) {
        report(error);
        if (current === state) clear();
      }
    });
  }

  function toggle(tokenId) {
    if (current) clear();
    else start(tokenId);
  }

  function aim(tokenId, heading, pendingCast) {
    if (current?.tokenId === tokenId && !current.consuming) {
      current.pendingCast = pendingCast;
      current.feedback = undefined;
      current.cycleOrigin = undefined;
      current.snappedTarget = undefined;
      current.editing = true;
      drawArea(current);
      onChange();
      return;
    }
    clear();
    start(tokenId, heading, pendingCast);
  }

  obr.scene.onReadyChange((ready) => { if (!ready) clear(); });
  const refreshArea = () => {
    if (!current?.editing || !current.pendingCast?.previewArea) return;
    current.geometry = undefined;
    drawArea(current);
  };
  obr.scene.items.onChange?.(refreshArea);
  obr.scene.fog?.onChange?.(refreshArea);
  obr.player?.onChange?.(refreshArea);
  window.addEventListener("pagehide", clear, { once: true });

  return {
    start, aim, toggle, clear, confirm, consumeLocation, consumeGenericTarget, cycle,
    active: () => Boolean(current),
    feedback: () => current?.feedback,
    editing: () => Boolean(current?.editing),
    pendingCast: () => current?.pendingCast,
    location: () => current && !current.editing ? locationAim(current) : undefined,
    move(offset) {
      const state = current;
      if (!state?.editing || state.consuming) return;
      const cast = state.pendingCast;
      void enqueue(state, async () => {
        if (state.pendingCast !== cast) return;
        if (!state.point) return;
        const point = {
          x: state.point.x + offset[0] * state.dpi,
          y: state.point.y + offset[1] * state.dpi,
        };
        if (cast?.generic) {
          state.snappedTarget = undefined;
          place(state, point);
        } else if (state.snappedTarget) place(state, point);
        else await setPoint(state, point);
      });
    },
  };
}
