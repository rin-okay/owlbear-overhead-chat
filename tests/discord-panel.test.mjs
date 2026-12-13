import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { setupDiscordPanel } from "./gm-panel-fixture.mjs";
import { registerHooks } from "node:module";

test("the Host panel loads and updates the existing GM mirroring settings", async context => {
  const listener = registerHooks({
    resolve(specifier, options, next) {
      if (specifier.startsWith("./session.js?")) return {
        url: "data:text/javascript,export async function openSessionChannel() { return globalThis.testDiscordChannel; }",
        shortCircuit: true,
      };
      return next(specifier, options);
    },
  });
  const savedKey = JSON.stringify(["chat.overhead.discord.v1", "room", "gm"]);
  const url = "https://discord.com/api/webhooks/12345678901234567/" + "x".repeat(40);
  const storage = new Map([[savedKey, JSON.stringify({ url, enabled: true, otherTabs: true })]]);
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  } });
  globalThis.window = new EventTarget();
  globalThis.testDiscordChannel = { close() {} };
  context.after(() => {
    window.dispatchEvent(new Event("pagehide"));
    delete globalThis.window;
    delete globalThis.testDiscordChannel;
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
    listener.deregister();
  });
  const node = () => ({
    handlers: {},
    addEventListener(event, handler) { this.handlers[event] = handler; },
  });
  const fields = { webhook: node(), enabled: node(), otherTabs: node() };
  const form = { ...node(), elements: { namedItem: name => fields[name] } };
  const relayStatus = node();
  const remove = node();
  const elements = {
    form, "#discord-status": node(), "#discord-relay-status": relayStatus,
    "#discord-test": node(), "#discord-remove": remove,
  };
  const show = setupDiscordPanel({ querySelector: selector => elements[selector] });
  show();
  assert.equal(fields.webhook.value, "");
  assert.equal(fields.webhook.placeholder, "Webhook URL saved");
  assert.equal(fields.enabled.checked, true);
  assert.equal(fields.otherTabs.checked, true);
  fields.otherTabs.checked = false;
  await form.handlers.submit({ preventDefault() {} });
  assert.deepEqual(JSON.parse(storage.get(savedKey)), { url, enabled: true, otherTabs: false });
  await setImmediate();
  testDiscordChannel.onmessage({ data: { type: "discord-status", message: "Relay active" } });
  assert.equal(relayStatus.textContent, "Relay active");
  await remove.handlers.click();
  assert.equal(storage.has(savedKey), false);
});
