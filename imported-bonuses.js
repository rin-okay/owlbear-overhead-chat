import { validAbilitySave } from "./stats.js?v=4.8.32";

export function readNamedBonuses(value, names) {
  if (typeof value !== "string") return {};
  const text = value.replace(/<[^>]*>/g, " ").replaceAll("&nbsp;", " ").replace(/[−–]/gu, "-").replace(/\s+/gu, " ");
  const pattern = new RegExp(
    String.raw`\b(${Object.keys(names).join("|")})\b\s*:?\s*[\[(]?\s*(?:1?d20\s*)?([+-]?\s*\d{1,2})(?![\w.])`,
    "gi",
  );
  return Object.fromEntries([...text.matchAll(pattern)].flatMap(([, name, modifier]) => {
    const bonus = Number(modifier.replace(/\s+/gu, ""));
    return validAbilitySave(bonus) ? [[names[name.toLowerCase()], bonus]] : [];
  }));
}
