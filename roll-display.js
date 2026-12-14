import { percentileTerms } from "./percentile.js?v=4.7.13";
import { parseDice } from "./dice.js?v=4.7.13";

export function dieFaceClass(value, sides) {
  if (!Number.isInteger(value) || !Number.isInteger(sides) || sides < 2) return "";
  if (Math.abs(value) === sides) return "die-maximum";
  if (Math.abs(value) === 1) return "die-minimum";
  return "";
}

function breakdownFaces(notation, breakdown) {
  if (!breakdown?.length || typeof notation !== "string") return [];
  try {
    const sides = parseDice(notation).flatMap(term => term.constant === undefined
      ? Array(term.count).fill(term.sides) : [undefined]);
    return sides.length === breakdown.length ? sides : [];
  } catch {
    return [];
  }
}

function decodedTerm(encoded) {
  const dropped = typeof encoded === "string" && encoded.startsWith("~");
  const term = dropped ? encoded.slice(1) : encoded;
  const percentile = typeof term === "string" && term.startsWith("p");
  return { dropped, percentile, value: Number(percentile ? term.slice(1) : term) };
}

function detailParts(text) {
  return text.split("\n").map(line => {
    const group = /^([+-]?\d*d(\d+|%)(?:(?:kh|kl|dh|dl)\d+)? → \[)(.*)\]$/i.exec(line);
    if (!group) return { text: line };
    const sides = group[2] === "%" ? 100 : Number(group[2]);
    const faces = group[3].split(", ").map(face => {
      const dropped = face.endsWith(" dropped");
      const display = dropped ? face.slice(0, -8) : face;
      const percentile = sides === 100 && /^(\d{2}) \+ (\d)(?: → 100)?$/.exec(display);
      const value = percentile ? Number(percentile[1]) + Number(percentile[2]) || 100
        : /^\d+$/.test(display) ? Number(display) : NaN;
      return { display, value, sides, dropped };
    });
    return faces.every(face => face.value >= 1 && face.value <= sides) ? { label: group[1], faces } : { text: line };
  });
}

export function rollResultClass({ notation, breakdown, detail = "" }) {
  const sides = breakdownFaces(notation, breakdown);
  const faces = sides.length ? breakdown.flatMap((encoded, index) => {
    const { dropped, value } = decodedTerm(encoded);
    return sides[index] && !dropped ? [{ value, sides: sides[index] }] : [];
  }) : detailParts(detail).flatMap(line => line.faces?.filter(face => !face.dropped) ?? []);
  return faces.length === 1 ? dieFaceClass(faces[0].value, faces[0].sides) : "";
}

export function appendDieFace(parent, text, value, sides, dropped = false) {
  const highlight = dieFaceClass(value, sides);
  if (!highlight && !dropped) {
    parent.append(text);
    return;
  }
  const face = document.createElement(dropped ? "s" : "span");
  if (dropped) face.title = "Dropped";
  if (highlight) face.className = highlight;
  face.textContent = text;
  parent.append(face);
}

export function appendRollDetails(parent, text, roll) {
  const lines = detailParts(text);
  for (const [index, line] of lines.entries()) {
    if (index) parent.append("\n");
    if (!line.faces) { parent.append(line.text); continue; }
    parent.append(line.label);
    for (const [faceIndex, face] of line.faces.entries()) {
      if (faceIndex) parent.append(", ");
      appendDieFace(parent, face.display, face.value, face.sides, face.dropped);
      if (face.dropped) parent.append(" dropped");
    }
    parent.append("]");
  }
  if (roll && !lines.some(line => line.faces) && breakdownFaces(roll.notation, roll.breakdown).length) {
    parent.append("\n");
    appendCalculation(parent, roll.breakdown, roll.notation);
    parent.append(String(roll.total));
  }
}

export function appendCalculation(result, breakdown, notation) {
  if (!breakdown?.length) {
    result.append(`${notation} = `);
    return;
  }

  const faceSides = breakdownFaces(notation, breakdown);
  for (const [index, encoded] of breakdown.entries()) {
    const { dropped, percentile, value } = decodedTerm(encoded);
    if (index) result.append(value < 0 ? " − " : " + ");
    else if (value < 0) result.append("−");
    let digits = String(Math.abs(value));
    if (percentile) {
      digits = percentileTerms(value);
      if (Math.abs(value) === 100 && breakdown.length > 1) digits = `${digits} → 100`;
      if (value < 0 || (Math.abs(value) === 100 && breakdown.length > 1)) digits = `(${digits})`;
    }
    appendDieFace(result, digits, value, faceSides[index], dropped);
  }
  result.append(" = ");
}
