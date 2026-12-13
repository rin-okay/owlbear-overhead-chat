import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { setupGMTab } from "./gm-panel-fixture.mjs";
import { readFileSync } from "node:fs";

test("the GM footer reports the running release and only flags newer published releases", async (context) => {
  const footer = { hidden: true };
  let openTab;
  let opens = 0;
  let version;
  const panel = { querySelector: (selector) => selector === "#extension-version" ? footer : null };
  const tab = { addEventListener(_event, listener) { openTab = listener; } };
  globalThis.document = { querySelector: (selector) => selector === "#gm-tab" ? tab : panel };
  context.after(() => { delete globalThis.document; });
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.href, new URL("../manifest.json", import.meta.url).href);
    assert.equal(options.cache, "no-store");
    if (!version) throw Error("Offline");
    return new Response(JSON.stringify({ version }));
  });

  setupGMTab(() => {}, () => { opens++; }, "4.4.9");
  assert.equal(footer.hidden, false);
  assert.equal(footer.textContent, "Running version 4.4.9");
  for (const published of [undefined, "4.4.8", "4.4.9", "unknown"]) {
    version = published;
    await openTab();
    assert.equal(footer.textContent, "Running version 4.4.9");
  }
  version = "4.4.10";
  await openTab();
  assert.equal(footer.textContent, "Running version 4.4.9 · Update available (4.4.10)");
  version = "4.3.100";
  await openTab();
  assert.equal(footer.textContent, "Running version 4.4.9");
  assert.equal(opens, 6);
});

test("the chat entry point embeds the version of the release manifest", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  const chat = readFileSync(new URL("../chat.js", import.meta.url), "utf8");
  const version = chat.match(/^const RUNNING_VERSION = "([\d.]+)";$/m)?.[1];
  assert.equal(version, manifest.version);
});
