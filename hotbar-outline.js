export function openHotbarOutline(obr, channelName, size, buildOutline) {
  const channel = new BroadcastChannel(channelName);
  let projection;
  let itemId;
  let point;
  let pending = false;
  let disposed = false;

  async function render(position) {
    if (!position) {
      if (itemId) {
        await obr.scene.local.deleteItems([itemId]);
        itemId = undefined;
      }
      projection = undefined;
      return;
    }
    if (!projection) {
      if (!await obr.scene.isReady()) return;
      const [zero, unit] = await Promise.all([
        obr.viewport.inverseTransformPoint({ x: 0, y: 0 }),
        obr.viewport.inverseTransformPoint({ x: 1, y: 1 }),
      ]);
      projection = { zero, x: unit.x - zero.x, y: unit.y - zero.y };
    }
    if (!point || disposed) return;
    const { zero, x, y } = projection;
    const world = { x: zero.x + point.left * x, y: zero.y + point.top * y };
    if (!itemId) {
      const outline = buildOutline(world, size.width * x, size.height * y, x * 2);
      await obr.scene.local.addItems([outline]);
      itemId = outline.id;
    } else {
      await obr.scene.local.updateItems([itemId], ([item]) => {
        if (item) item.position = world;
      }, true);
    }
  }

  function requestDraw(next) {
    point = next;
    if (pending) return;
    pending = true;
    void render(next).catch(console.error).finally(() => {
      pending = false;
      if (point !== next) requestDraw(point);
    });
  }

  channel.addEventListener("message", ({ data }) => {
    if (data === "clear") requestDraw(undefined);
    else if (Number.isFinite(data?.left) && Number.isFinite(data?.top)) requestDraw(data);
  });
  return () => {
    disposed = true;
    channel.close();
    requestDraw(undefined);
  };
}
