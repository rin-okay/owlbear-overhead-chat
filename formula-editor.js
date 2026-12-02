import { DAMAGE_TYPES, MAX_DAMAGE_ROWS, parseCombatFormula } from "./combat-catalog.js?v=3.6.20";

export function setupFormulaEditor(root, { chooseType = false } = {}) {
  const hit = root.querySelector("[data-to-hit]");
  const list = root.querySelector("[data-damage-rows]");
  const add = root.querySelector("[data-add-damage]");
  let rows = [];
  let matchWeapon = false;

  function append({ expression = "", type = "" } = {}) {
    const row = document.createElement("div");
    row.className = "formula-row";
    const label = document.createElement("label");
    label.textContent = "Damage";
    const input = document.createElement("input");
    input.maxLength = 80;
    input.placeholder = "2d6+STR";
    input.value = expression;
    label.append(input);
    const typeLabel = document.createElement("label");
    typeLabel.textContent = "Damage type";
    const select = document.createElement("select");
    typeLabel.append(select);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      row.remove();
      rows = rows.filter(entry => entry.row !== row);
      add.disabled = false;
    });
    if (!rows.length) {
      row.append(hit.closest("label"));
      remove.hidden = true;
    }
    row.append(label, typeLabel, remove);
    rows.push({ row, input, select });
    list.append(row);
    types(select, type);
    add.disabled = rows.length >= MAX_DAMAGE_ROWS;
    return input;
  }

  function types(select, selected) {
    select.replaceChildren(...(matchWeapon ? [new Option("Equipped weapon", "")] : chooseType ? [new Option("Choose a type", "")] : []),
      ...DAMAGE_TYPES.map(type => new Option(type, type)));
    select.value = DAMAGE_TYPES.includes(selected) || matchWeapon ? selected : chooseType ? "" : "slashing";
  }

  add.addEventListener("click", () => append({ type: rows[0].select.value }).focus());

  const draft = () => ({ toHit: hit.value, damageRows: rows.map(({ input, select }) =>
    ({ expression: input.value, type: select.value })) });

  return {
    fill({ toHit = "", damageRows = [] } = {}, fallback = "slashing") {
      hit.value = toHit;
      rows = [];
      list.replaceChildren();
      for (const row of damageRows.length ? damageRows : [{ type: fallback }]) append(row);
    },
    matchWeapon(enabled) {
      matchWeapon = enabled;
      for (const { select } of rows) types(select, select.value);
    },
    draft,
    read(required) {
      const { toHit, damageRows } = draft();
      if (toHit.trim()) parseCombatFormula(toHit, false);
      const values = damageRows.filter((row, index) => row.expression.trim() || index > 0 || required);
      for (const { expression } of values) parseCombatFormula(expression);
      return { toHit: toHit.trim(), damageRows: values.map(({ expression, type }) => ({ expression: expression.trim(), type })) };
    },
  };
}
