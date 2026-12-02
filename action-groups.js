export const ACTION_GROUPS = ["Spells", "Attacks", "Buffs", "Other"];

export function groupedActions(container) {
  const collapsed = new Set();
  return (actions, renderButton, emptyMessage) => {
    for (const group of container.querySelectorAll("details[data-group]")) {
      if (group.open) collapsed.delete(group.dataset.group);
      else collapsed.add(group.dataset.group);
    }
    const sections = ACTION_GROUPS.flatMap(group => {
      const members = actions.filter(action => action.group === group);
      if (!members.length) return [];
      const section = document.createElement("details");
      section.className = "action-group";
      section.dataset.group = group;
      section.open = !collapsed.has(group);
      const summary = document.createElement("summary");
      summary.textContent = group;
      const rows = document.createElement("div");
      rows.className = "action-group-rows";
      rows.append(...members.map(renderButton));
      section.append(summary, rows);
      return [section];
    });
    if (!sections.length && emptyMessage) {
      const empty = document.createElement("p");
      empty.textContent = emptyMessage;
      sections.push(empty);
    }
    container.replaceChildren(...sections);
  };
}

export function setActionLabel(button, label) {
  const name = document.createElement("span");
  name.className = "action-label";
  name.textContent = label;
  button.replaceChildren(name);
  button.title = label;
}
