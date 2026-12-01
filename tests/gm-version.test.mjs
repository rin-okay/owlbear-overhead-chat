import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./obr.js") {
      return {
        url: "data:text/javascript,export default { player: { getRole: async () => 'GM', onChange() {} } }",
        shortCircuit: true,
      };
    }
    return next(specifier, context);
  },
});
const { setupDiscordPanel } = await import("../discord-panel.js");
hook.deregister();

test("the GM footer rechecks the manifest on each open and can recover from a failed request", async (context) => {
  const footer = { hidden: true };
  let openTab;
  let opens = 0;
  let version;
  const input = () => ({ addEventListener() {} });
  const form = { ...input(), elements: { namedItem: input } };
  const discord = { querySelector: (selector) => selector === "form" ? form : input() };
  const panel = { querySelector: (selector) => selector === "#extension-version" ? footer : discord };
  const tab = { addEventListener(_event, listener) { openTab = listener; } };
  globalThis.document = { querySelector: (selector) => selector === "#gm-tab" ? tab : panel };
  context.after(() => { delete globalThis.document; });
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.href, new URL("../manifest.json", import.meta.url).href);
    assert.equal(options.cache, "no-store");
    if (!version) throw Error("Offline");
    return new Response(JSON.stringify({ version }));
  });

  setupDiscordPanel(() => {}, () => { opens++; });
  await openTab();
  assert.equal(footer.hidden, true);
  version = "3.3.3";
  await openTab();
  assert.equal(footer.hidden, false);
  assert.equal(footer.textContent, "version 3.3.3");
  version = "3.3.4";
  await openTab();
  assert.equal(footer.textContent, "version 3.3.4");
  assert.equal(opens, 3);
});
