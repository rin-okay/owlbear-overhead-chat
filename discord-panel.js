import OBR from "./obr.js";
import { discordSettings, normalizeWebhook, saveDiscordSettings, sendDiscord } from "./discord.js?v=4.8.22";

function isNewerRelease(published, running) {
  if (typeof published !== "string" || !/^\d+\.\d+\.\d+$/.test(published)) return false;
  const publishedParts = published.split(".").map(Number);
  const runningParts = running.split(".").map(Number);
  const firstChange = publishedParts.findIndex((part, index) => part !== runningParts[index]);
  return firstChange !== -1 && publishedParts[firstChange] > runningParts[firstChange];
}

export function setupGMTab(openChat, openGm, runningVersion) {
  const tab = document.querySelector("#gm-tab");
  const panel = document.querySelector("#gm-panel");
  const versionLabel = panel.querySelector("#extension-version");
  const runningLabel = `Running version ${runningVersion}`;
  versionLabel.textContent = runningLabel;
  versionLabel.hidden = false;
  let latestCheck = 0;
  function updateRole(role) {
    tab.hidden = role !== "GM";
    if (tab.hidden && !panel.hidden) openChat();
  }
  OBR.player.getRole().then(updateRole).catch(() => updateRole("PLAYER"));
  OBR.player.onChange(({ role }) => updateRole(role));
  tab.addEventListener("click", async () => {
    if (await OBR.player.getRole() !== "GM") return;
    openGm();
    const check = ++latestCheck;
    let published;
    try {
      const response = await fetch(new URL("./manifest.json", import.meta.url), { cache: "no-store" });
      if (response.ok) published = (await response.json())?.version;
    } catch {
      // Keep the running version visible if the update check fails.
    }
    if (check === latestCheck) {
      versionLabel.textContent = isNewerRelease(published, runningVersion)
        ? `${runningLabel} · Update available (${published})`
        : runningLabel;
    }
  });
}

export function setupDiscordPanel(discord) {
  const form = discord.querySelector("form");
  const field = form.elements.namedItem("webhook");
  const enabled = form.elements.namedItem("enabled");
  const otherTabs = form.elements.namedItem("otherTabs");
  const status = discord.querySelector("#discord-status");
  const relayStatus = discord.querySelector("#discord-relay-status");
  const test = discord.querySelector("#discord-test");
  let connection;
  let closed = false;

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

  OBR.player.onChange(({ role }) => {
    if (role === "GM") return;
    field.value = "";
    status.textContent = "";
    relayStatus.textContent = "";
  });
  window.addEventListener("pagehide", () => {
    closed = true;
    void connection?.then(channel => channel?.close());
  }, { once: true });
  return () => {
    load();
    status.textContent = "";
    connection ??= import("./session.js?v=4.8.22").then(({ openSessionChannel }) => openSessionChannel()).then(channel => {
      if (closed) {
        channel.close();
        return;
      }
      channel.onmessage = ({ data }) => {
        if (data?.type === "discord-status") relayStatus.textContent = data.message;
      };
      return channel;
    }).catch(error => {
      connection = undefined;
      console.error("Overhead Chat Discord status unavailable", error);
    });
  };
}
