import { appendCalculation } from "./roll-display.js";
import { percentileLabel } from "./percentile.js";

const channel = new BroadcastChannel(`chat.overhead.dice-tray:${location.hash.slice(1)}`);
const canvas = document.querySelector("canvas");
const speaker = document.querySelector("#speaker");
const output = document.querySelector("output");
const faces = document.querySelector("#faces");

document.querySelector("button").addEventListener("click", () => channel.postMessage("close"));
channel.onmessage = async ({ data: { name, rolls, dice, count, frames, duration, colors, hidden, totals } }) => {
  channel.onmessage = null;
  speaker.textContent = `${name} is rolling…`;

  if (hidden) {
    const blank = document.querySelector("#blank-roll");
    blank.style.setProperty("--roll-duration", duration + "ms");
    blank.hidden = false;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await new Promise(resolve => setTimeout(resolve, duration));
    }
    speaker.textContent = `${name} rolled`;
    for (const total of totals) {
      const value = document.createElement("strong");
      value.textContent = total;
      output.append(value);
    }
    channel.postMessage("settled");
    return;
  }

  const started = performance.now();
  let animated = false;
  if (frames.length) {
    try {
      const { animateTray } = await import("./dice-render.js");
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
      chip.className = "dropped";
      chip.title = "Dropped";
    }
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
    const value = document.createElement("strong");
    value.textContent = total;
    appendCalculation(result, breakdown, notation);
    result.append(value);
    output.append(result);
  }
  channel.postMessage("settled");
};
channel.postMessage("ready");

