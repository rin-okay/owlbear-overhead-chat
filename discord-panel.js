import OBR from "./obr.js";
import { discordSettings, normalizeWebhook, saveDiscordSettings, sendDiscord } from "./discord.js?v=4.0.0";

export function setupDiscordPanel(openChat, openGm) {
  const tab = document.querySelector("#gm-tab");
  const panel = document.querySelector("#gm-panel");
  const discord = panel.querySelector("#discord-settings");
  const form = discord.querySelector("form");
  const field = form.elements.namedItem("webhook");
  const enabled = form.elements.namedItem("enabled");
  const otherTabs = form.elements.namedItem("otherTabs");
  const status = discord.querySelector("#discord-status");
  const test = discord.querySelector("#discord-test");
  const versionLabel = panel.querySelector("#extension-version");

  async function showVersion() {
    try {
      const response = await fetch(new URL("./manifest.json", import.meta.url), { cache: "no-store" });
      if (!response.ok) return;
      const manifest = await response.json();
      if (typeof manifest?.version !== "string" || !manifest.version) return;
      versionLabel.textContent = `version ${manifest.version}`;
      versionLabel.hidden = false;
    } catch {
      // Version lookup is optional and can be retried when the tab opens again.
    }
  }

  function load() {
    const saved = discordSettings();
    field.value = "";
    field.placeholder = saved.url ? "Webhook URL saved" : "Paste Discord webhook URL";
    enabled.checked = saved.enabled;
    otherTabs.checked = saved.otherTabs;
  }

  function draftUrl() {
    if (!field.value.trim()) return discordSettings().url;
    const url = normalizeWebhook(field.value);
    if (!url) throw new Error("Paste a Discord webhook URL from the channel’s Integrations settings.");
    return url;
  }

  function updateRole(role) {
    tab.hidden = role !== "GM";
    if (!tab.hidden || panel.hidden) return;
    field.value = "";
    status.textContent = "";
    openChat();
  }

  OBR.player.getRole().then(updateRole).catch(() => updateRole("PLAYER"));
  OBR.player.onChange(({ role }) => updateRole(role));
  tab.addEventListener("click", async () => {
    if (await OBR.player.getRole() !== "GM") return;
    load();
    status.textContent = "";
    openGm();
    await showVersion();
  });

  field.addEventListener("input", () => {
    if (!field.value.trim()) {
      status.textContent = "";
      return;
    }
    status.textContent = normalizeWebhook(field.value)
      ? "Webhook URL accepted. Save to use it."
      : "This doesn’t look like an incoming Discord webhook URL. Use Copy Webhook URL in the channel’s Integrations.";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (await OBR.player.getRole() !== "GM") return;
    try {
      const url = draftUrl();
      if (!url) throw new Error("Paste a webhook URL before saving.");
      saveDiscordSettings({ url, enabled: enabled.checked, otherTabs: otherTabs.checked });
      load();
      status.textContent = !enabled.checked ? "Saved. Mirroring is paused."
        : otherTabs.checked ? "Saved. All public chat tabs will be mirrored." : "Saved. Only General will be mirrored.";
    } catch (error) {
      status.textContent = error.name === "SecurityError" || error.name === "QuotaExceededError"
        ? "This browser blocked saving the webhook." : error.message;
    }
  });

  discord.querySelector("#discord-remove").addEventListener("click", async () => {
    if (await OBR.player.getRole() !== "GM") return;
    try {
      saveDiscordSettings({ url: "", enabled: false });
      load();
      status.textContent = "Webhook removed.";
    } catch {
      status.textContent = "This browser blocked removing the webhook.";
    }
  });

  test.addEventListener("click", async () => {
    if (await OBR.player.getRole() !== "GM") return;
    test.disabled = true;
    try {
      const url = draftUrl();
      if (!url) throw new Error("Paste a webhook URL before testing.");
      status.textContent = "Sending test message…";
      await sendDiscord(url, { name: "Overhead Chat", text: "Discord relay test from Owlbear Rodeo." });
      status.textContent = "Test message delivered.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      test.disabled = false;
    }
  });
}
