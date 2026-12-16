import { appendCalculation, dieFaceClass, rollResultClass } from "./roll-display.js?v=4.8.14";
import { percentileLabel } from "./percentile.js?v=4.8.14";
import { blankDiceLayout, readDiceSizes } from "./monster-rolls.js?v=4.8.14";
import { decodeReplay } from "./dice-replay.js?v=4.8.14";

const channel = new BroadcastChannel(`chat.overhead.dice-tray:${location.hash.slice(1)}`);
const canvas = document.querySelector("canvas");
const speaker = document.querySelector("#speaker");
const output = document.querySelector("output");
const faces = document.querySelector("#faces");

document.querySelector("button").addEventListener("click", () => channel.postMessage("close"));

function showBlankChips(groups, overlay, duration) {
  faces.replaceChildren();
  faces.hidden = !groups.length;
  faces.toggleAttribute("data-overlay", overlay);
  faces.style.setProperty("--roll-duration", duration + "ms");
  for (const [sides, count] of groups) {
    const chip = document.createElement("span");
    chip.className = "blank-chip";
    chip.textContent = count === 1 ? "d" + sides : count + " × d" + sides;
    faces.append(chip);
  }
}

async function playBlankDice(sizes, duration, colors) {
  const { dice, extras } = blankDiceLayout(sizes);
  if (dice.length) {
    try {
      const [{ simulateTray }, { animateTray }] = await Promise.all([
        import("./native-dice.js?v=4.8.14"), import("./dice-render.js?v=4.8.14"),
      ]);
      // Generate a cosmetic throw locally. A real replay’s final poses can reveal its face values.
      const { replay } = await simulateTray(dice.map(({ sides }) => sides));
      const frames = decodeReplay(replay, dice.length);
      if (!frames.length) throw new Error("Blank dice replay unavailable.");
      showBlankChips(extras, true, duration);
      canvas.hidden = false;
      await animateTray(canvas, dice, frames, duration, colors, { blank: true });
      return;
    } catch (error) {
      console.warn("Overhead Chat blank dice rendering unavailable", error);
      canvas.hidden = true;
    }
  }
  const groups = readDiceSizes(sizes);
  showBlankChips(groups, false, duration);
  if (groups.length && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    await new Promise(resolve => setTimeout(resolve, duration));
  }
}

channel.onmessage = async ({ data: { id, name, rolls, dice, count, frames, duration, colors, hidden, totals, diceSizes } }) => {
  if (!Number.isSafeInteger(id)) return;
  faces.replaceChildren();
  faces.hidden = true;
  faces.removeAttribute("data-overlay");
  output.replaceChildren();
  canvas.hidden = true;
  speaker.textContent = `${name} is rolling…`;

  if (hidden) {
    await playBlankDice(diceSizes, duration, colors);
    speaker.textContent = `${name} rolled`;
    for (const total of totals) {
      const value = document.createElement("span");
      value.className = "roll-total";
      value.textContent = total;
      output.append(value);
    }
    channel.postMessage({ type: "settled", id });
    return;
  }

  const started = performance.now();
  let animated = false;
  if (frames.length) {
    try {
      const { animateTray } = await import("./dice-render.js?v=4.8.14");
      canvas.hidden = false;
      await animateTray(canvas, dice.filter((die) => die.physical), frames, duration, colors);
      animated = true;
    } catch (error) {
      console.warn("Overhead Chat dice rendering unavailable", error);
      canvas.hidden = true;
    }
  }

  if (!animated && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const remaining = duration - (performance.now() - started);
    if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
  }

  speaker.textContent = `${name} rolled`;
  const chips = animated ? dice.filter((die) => !die.physical) : dice;
  for (const { sides, value, kept, percentile } of chips) {
    const chip = document.createElement("span");
    chip.textContent = percentile ? `d10 ${percentile} · ${percentileLabel(value, percentile)}` : `d${sides} · ${value}`;
    if (!kept) {
      chip.classList.add("dropped");
      chip.title = "Dropped";
    }
    const highlight = !percentile && dieFaceClass(value, sides);
    if (highlight) chip.classList.add(highlight);
    faces.append(chip);
  }
  if (count > dice.length) {
    const more = document.createElement("span");
    more.textContent = `+${count - dice.length} more`;
    faces.append(more);
  }
  if (faces.childElementCount) {
    faces.hidden = false;
    if (animated) faces.dataset.overlay = "";
  }
  for (const { notation, total, breakdown } of rolls) {
    const result = document.createElement("span");
    const value = document.createElement("span");
    value.className = ["roll-total", rollResultClass({ breakdown, notation })].filter(Boolean).join(" ");
    value.textContent = total;
    appendCalculation(result, breakdown, notation);
    result.append(value);
    output.append(result);
  }
  channel.postMessage({ type: "settled", id });
};
channel.postMessage("ready");

