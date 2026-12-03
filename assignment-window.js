export const ASSIGNMENT_MODAL = "chat.overhead.assignment.v1";
const MENU = ASSIGNMENT_MODAL + "/menu";
const TOOL = ASSIGNMENT_MODAL + "/shortcut";
const ASSIGN_SHORTCUT = "F8";

export async function openAssignment(obr, tokenId, { resume = false, reclaim = false } = {}) {
  if (await obr.player.getRole() !== "GM") return;
  const [width, height] = await Promise.all([obr.viewport.getWidth(), obr.viewport.getHeight()]);
  const url = new URL("./assignment.html?v=4.0.10", import.meta.url);
  if (tokenId) url.searchParams.set("token", tokenId);
  if (resume) url.searchParams.set("resume", "1");
  if (reclaim) { url.searchParams.set("host", "1"); url.searchParams.set("reclaim", "1"); }
  await obr.modal.open({
    id: ASSIGNMENT_MODAL, url: url.href, hidePaper: true,
    width: Math.max(1, Math.min(width - 32, 1040)),
    height: Math.max(1, Math.min(height - 32, 780)),
    fullScreen: width < 640 || height < 560,
  });
}

export function handleAssignmentShortcut(event, role, open) {
  if (role !== "GM" || (event.code !== ASSIGN_SHORTCUT && event.key !== ASSIGN_SHORTCUT) ||
      event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
      event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
      event.target?.closest?.("dialog")) return false;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) void open().catch(console.error);
  return true;
}

export async function openSelectedAssignment(obr) {
  if (await obr.player.getRole() !== "GM") return;
  const selection = await obr.player.getSelection();
  const [item] = selection?.length === 1 && await obr.scene.isReady()
    ? await obr.scene.items.getItems(selection) : [];
  await openAssignment(obr, item?.type === "IMAGE" && item.layer === "CHARACTER" ? item.id : undefined, { resume: true });
}

export function setupAssignmentMenu(obr) {
  const icon = new URL("./assignment.svg", import.meta.url).href;
  const entries = [
    {
      registered: false,
      create: () => obr.contextMenu.create({
        id: MENU,
        icons: [{
          icon, label: "Assign",
          filter: { min: 1, max: 1, every: [{ key: "type", value: "IMAGE" }, { key: "layer", value: "CHARACTER" }] },
        }],
        onClick: ({ items }) => openAssignment(obr, items[0]?.id).catch(console.error),
      }),
      remove: () => obr.contextMenu.remove(MENU),
    },
    {
      registered: false,
      create: () => obr.tool.create({
        id: TOOL, shortcut: ASSIGN_SHORTCUT,
        icons: [{ icon, label: "GM Assign (F8)" }],
        onClick() {
          void openSelectedAssignment(obr).catch(console.error);
          return false;
        },
      }),
      remove: () => obr.tool.remove(TOOL),
    },
  ];
  let observedRole;
  let queue = Promise.resolve();
  const sync = () => {
    queue = queue.then(async () => {
      const gm = await obr.player.getRole() === "GM";
      await Promise.all(entries.map(async (entry) => {
        if (gm === entry.registered) return;
        await (gm ? entry.create() : entry.remove());
        entry.registered = gm;
      }).map((work) => work.catch(console.error)));
    }).catch(console.error);
  };
  obr.player.onChange(({ role }) => {
    if (role === observedRole) return;
    observedRole = role;
    sync();
  });
  sync();
}
