export function insertActivity(list, row) {
  const time = Number(row.dataset.activityAt);
  if (!list.lastElementChild || Number(list.lastElementChild.dataset.activityAt) <= time) {
    list.append(row);
    return;
  }
  let low = 0;
  let high = list.children.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (Number(list.children[middle].dataset.activityAt) <= time) low = middle + 1;
    else high = middle;
  }
  list.insertBefore(row, list.children[low] ?? null);
}

export function mergeActivity(list, fragment) {
  const incoming = Array.from(fragment.children).sort((a, b) => Number(a.dataset.activityAt) - Number(b.dataset.activityAt));
  let next = list.firstElementChild;
  for (const row of incoming) {
    const time = Number(row.dataset.activityAt);
    while (next && Number(next.dataset.activityAt) <= time) next = next.nextElementSibling;
    list.insertBefore(row, next);
  }
}

export function visibleCombatEntry(entry, chatRows) {
  return !entry.saveRoll || !entry.id.startsWith("save:") || !chatRows.has(entry.id.slice(5));
}
