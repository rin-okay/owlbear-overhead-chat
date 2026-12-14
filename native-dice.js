import { parseDice, randomFace, scoreDice } from "./dice.js?v=4.7.20";
import { isPhysicalDie, MAX_DICE_SHOWN } from "./dice-replay.js?v=4.7.20";

const workerUrl = new URL("./dice-worker.js?v=4.7.20", import.meta.url);
let worker;
let requestId = 0;
const pending = new Map();

function stopWorker(error) {
  worker?.terminate();
  worker = undefined;
  for (const { timeout, reject } of pending.values()) {
    clearTimeout(timeout);
    reject(error);
  }
  pending.clear();
}

function getWorker() {
  if (worker) return worker;
  const current = new Worker(workerUrl, { type: "module" });
  worker = current;
  current.onmessage = ({ data: { id, result, error } }) => {
    if (current !== worker) return;
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    clearTimeout(request.timeout);
    if (error) request.reject(new Error(error));
    else request.resolve(result);
  };
  current.onerror = (event) => {
    if (current === worker) stopWorker(new Error(event.message));
  };
  return current;
}

if (typeof window !== "undefined") window.addEventListener("pagehide", () => {
  stopWorker(new Error("The dice panel closed."));
}, { once: true });

function simulateDice(sides) {
  return new Promise((resolve, reject) => {
    const current = getWorker();
    const id = ++requestId;
    const timeout = setTimeout(() => stopWorker(new Error("Dice physics timed out.")), 5500);
    pending.set(id, { timeout, resolve, reject });
    try { current.postMessage({ id, sides }); }
    catch (error) { stopWorker(error); }
  });
}

export async function simulateTray(sizes) {
  try {
    return await simulateDice(sizes);
  } catch {
    const { simulate } = await import("./dice-physics.js?v=4.7.20");
    return simulate(sizes);
  }
}

export async function rollWithNativeDice(spans, critical = false) {
  const expressions = spans.map(({ notation }) => parseDice(notation, critical));
  const dice = [];
  const shown = [];
  let count = 0;
  for (const { sides, count: amount } of expressions.flat()) {
    if (!amount) continue;
    const slots = sides === 100 ? 2 : 1;
    if (count === dice.length) {
      for (let index = 0; index < amount && dice.length + slots <= MAX_DICE_SHOWN; index++) {
        const faces = slots === 2
          ? ["tens", "ones"].map((percentile) => ({ sides: 10, percentile, physical: true }))
          : [{ sides, physical: isPhysicalDie(sides) }];
        dice.push(...faces);
        shown.push(faces);
      }
    }
    count += amount * slots;
  }

  const physical = dice.filter((die) => die.physical);
  let simulation;
  if (physical.length) {
    try {
      const sizes = physical.map((die) => die.percentile === "tens" ? "10tens" : die.sides);
      simulation = await simulateTray(sizes);
      physical.forEach((die, index) => { die.value = simulation.values[index]; });
    } catch (error) {
      console.warn("Overhead Chat dice physics unavailable", error);
      physical.forEach((die) => { die.physical = false; });
    }
  }

  let index = 0;
  const rolls = expressions.map((terms) => scoreDice(terms, (sides) => {
    const faces = shown[index++];
    if (!faces) return randomFace(sides);
    for (const die of faces) die.value ??= randomFace(die.sides);
    if (faces.length === 1) return faces[0];
    const [tens, ones] = faces;
    return {
      value: (tens.value % 10 * 10 + ones.value % 10) || 100,
      set kept(keep) { tens.kept = ones.kept = keep; },
    };
  }));
  return { rolls, tray: { dice, count, replay: simulation?.replay, duration: simulation?.duration } };
}
