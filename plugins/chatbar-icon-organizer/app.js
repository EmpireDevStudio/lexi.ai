(() => {
  "use strict";

  const PLUGIN_ID = "chatbar-icon-organizer";
  const STORAGE_KEY = "three_cat_chatbar_icon_overrides_v1";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const ICONS = {
    sparkles: [
      "M12 3 14.1 9.9 21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1L12 3Z",
      "m19 3 .7 2.3L22 6l-2.3.7L19 9l-.7-2.3L16 6l2.3-.7L19 3Z"
    ],
    code: ["m8 7-5 5 5 5", "m16 7 5 5-5 5", "m14 4-4 16"],
    wand: [
      "m4 20 12-12",
      "m13 5 2-2 2 2-2 2",
      "m16 12 2-2 2 2-2 2",
      "m5 3 .7 2.3L8 6l-2.3.7L5 9l-.7-2.3L2 6l2.3-.7L5 3Z"
    ],
    message: ["M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"],
    bolt: ["m13 2-3 9h7l-6 11 2-9H6l7-11Z"],
    globe: [
      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
      "M2 12h20",
      "M12 2a15 15 0 0 1 0 20",
      "M12 2a15 15 0 0 0 0 20"
    ],
    layers: ["m12 3 9 5-9 5-9-5 9-5Z", "m3 12 9 5 9-5", "m3 16l9 5 9-5"],
    search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z", "m21 21-4.35-4.35"]
  };
  const ICON_LABELS = {
    sparkles: "Sparkles",
    code: "Code",
    wand: "Wand",
    message: "Message",
    bolt: "Bolt",
    globe: "Globe",
    layers: "Layers",
    search: "Search"
  };

  const pluginList = document.getElementById("pluginList");
  const emptyState = document.getElementById("emptyState");
  const summary = document.getElementById("summary");
  const status = document.getElementById("status");
  let host = null;
  let iconOverrides = {};
  let observer = null;
  let refreshFrame = 0;
  let startupError = "";

  function setStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("is-error", Boolean(isError));
  }

  function readIconOverrides() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return {};

    const parsed = JSON.parse(saved);
    if (!parsed || parsed.version !== 1 || !parsed.icons ||
        typeof parsed.icons !== "object" || Array.isArray(parsed.icons)) {
      throw new Error("Saved icon settings are not valid. Reset this plugin's saved settings to continue.");
    }

    const valid = {};
    for (const [pluginId, icon] of Object.entries(parsed.icons)) {
      if (icon === "default" || Object.prototype.hasOwnProperty.call(ICONS, icon)) {
        if (icon !== "default") valid[pluginId] = icon;
      } else {
        throw new Error(`Saved icon choice for ${pluginId} is not supported. Choose a new icon style to replace it.`);
      }
    }
    return valid;
  }

  function saveIconOverrides(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, icons: next }));
      iconOverrides = next;
      return true;
    } catch (error) {
      setStatus(`Could not save icon styles: ${error.message}`, true);
      return false;
    }
  }

  function createIcon(name, marker) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.6");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    if (marker) svg.dataset.organizerIcon = marker;

    (ICONS[name] || ICONS.sparkles).forEach((pathData) => {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", pathData);
      svg.appendChild(path);
    });
    return svg;
  }

  function getRecords() {
    const records = host && host.app && host.app.plugins && host.app.plugins.records;
    if (!Array.isArray(records)) return [];
    return records.filter((record) =>
      record.id !== PLUGIN_ID &&
      record.manifest &&
      record.manifest.chatBar &&
      record.manifest.chatBar.enabled
    );
  }

  function getPreferences(record) {
    return host.app.plugins.getPluginPreferences(record.id);
  }

  function applyChatBarIcons() {
    const container = host && host.app && host.app.dom && host.app.dom.composerPluginButtons;
    if (!container) return;

    container.querySelectorAll("[data-plugin-id]").forEach((button) => {
      const record = getRecords().find((item) => item.id === button.dataset.pluginId);
      if (!record) return;
      const config = record.manifest.chatBar;
      const override = iconOverrides[record.id];
      const iconName = override || config.icon || "sparkles";
      const marker = `${override || "default"}:${iconName}`;
      const current = button.querySelector("svg");
      if (current && current.dataset.organizerIcon === marker) return;
      const replacement = createIcon(iconName, marker);
      if (current) button.replaceChild(replacement, current);
      else button.prepend(replacement);
    });
  }

  function findNativeVisibilityControl(record) {
    const settingsModal = host && host.app && host.app.dom && host.app.dom.settingsModal;
    const settingsList = settingsModal && settingsModal.querySelector("#chatBarPluginSettings");
    if (!settingsList) return null;

    const settingsRecords = host.app.plugins.records.filter((item) =>
      item.manifest && item.manifest.chatBar && item.manifest.chatBar.enabled
    );
    const index = settingsRecords.findIndex((item) => item.id === record.id);
    if (index < 0) return null;
    const controls = settingsList.querySelectorAll('input[type="checkbox"]');
    const control = controls[index];
    if (!control || control.getAttribute("aria-label") !== `Show ${record.manifest.name} in the chat bar`) {
      return null;
    }
    return control;
  }

  function setVisibility(record, show) {
    const control = findNativeVisibilityControl(record);
    if (!control) {
      setStatus(`Could not find ${record.manifest.name}'s chat-bar setting. Reload plugins and try again.`, true);
      return false;
    }

    control.checked = show;
    control.dispatchEvent(new Event("change", { bubbles: true }));
    if (getPreferences(record).showInChatBar !== show) {
      control.checked = !show;
      setStatus(`Could not save ${record.manifest.name}'s chat-bar setting. Check browser storage and try again.`, true);
      return false;
    }
    setStatus(`${record.manifest.name} ${show ? "added to" : "removed from"} the chat bar.`, false);
    return true;
  }

  function createRow(record) {
    const config = record.manifest.chatBar;
    const preferences = getPreferences(record);
    const enabled = preferences.enabled && !record.error;
    const row = document.createElement("article");
    row.className = "plugin-row";
    row.setAttribute("role", "listitem");

    const info = document.createElement("div");
    info.className = "plugin-info";
    const preview = document.createElement("span");
    preview.className = "icon-preview";
    preview.setAttribute("aria-hidden", "true");
    const selectedIcon = iconOverrides[record.id] || "default";
    preview.appendChild(createIcon(selectedIcon === "default" ? config.icon : selectedIcon));
    const copy = document.createElement("span");
    copy.className = "plugin-copy";
    const name = document.createElement("span");
    name.className = "plugin-name";
    name.textContent = record.manifest.name;
    const state = document.createElement("span");
    state.className = "plugin-state";
    state.textContent = record.error
      ? "Unavailable - review in Manage plugins"
      : enabled ? "Enabled" : "Disabled in Manage plugins";
    copy.append(name, state);
    info.append(preview, copy);

    const visibilityLabel = document.createElement("label");
    visibilityLabel.className = "visibility-control";
    const visibility = document.createElement("input");
    visibility.type = "checkbox";
    visibility.checked = preferences.showInChatBar !== false;
    visibility.disabled = Boolean(record.error);
    visibility.setAttribute("aria-label", `Show ${record.manifest.name} in the chat bar`);
    const visibilityText = document.createElement("span");
    visibilityText.textContent = "Show";
    visibility.addEventListener("change", () => {
      const shouldShow = visibility.checked;
      if (!setVisibility(record, shouldShow)) visibility.checked = !shouldShow;
    });
    visibilityLabel.append(visibility, visibilityText);

    const iconSelect = document.createElement("select");
    iconSelect.className = "icon-select";
    iconSelect.setAttribute("aria-label", `Icon style for ${record.manifest.name}`);
    const defaultOption = document.createElement("option");
    defaultOption.value = "default";
    defaultOption.textContent = `Plugin default (${ICON_LABELS[config.icon] || "Default"})`;
    iconSelect.appendChild(defaultOption);
    Object.entries(ICON_LABELS).filter(([value]) => value !== config.icon).forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      iconSelect.appendChild(option);
    });
    iconSelect.value = selectedIcon;
    iconSelect.addEventListener("change", () => {
      const next = { ...iconOverrides };
      if (iconSelect.value === "default") delete next[record.id];
      else next[record.id] = iconSelect.value;
      if (!saveIconOverrides(next)) {
        iconSelect.value = iconOverrides[record.id] || "default";
        return;
      }
      const selected = iconSelect.value === "default" ? config.icon : iconSelect.value;
      preview.replaceChildren(createIcon(selected));
      applyChatBarIcons();
      setStatus(`${record.manifest.name}'s icon changed to ${ICON_LABELS[selected] || "the plugin default"}.`, false);
    });

    row.append(info, visibilityLabel, iconSelect);
    return row;
  }

  function renderRows() {
    const records = getRecords();
    pluginList.replaceChildren();
    emptyState.hidden = records.length > 0;
    pluginList.hidden = records.length === 0;
    summary.textContent = records.length
      ? `${records.length} ${records.length === 1 ? "plugin" : "plugins"} with chat-bar icons`
      : "No chat-bar plugins";
    records.forEach((record) => pluginList.appendChild(createRow(record)));
    applyChatBarIcons();
  }

  function scheduleRefresh() {
    if (refreshFrame) return;
    refreshFrame = window.requestAnimationFrame(() => {
      refreshFrame = 0;
      renderRows();
    });
  }

  function restorePluginIcons() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (refreshFrame) {
      window.cancelAnimationFrame(refreshFrame);
      refreshFrame = 0;
    }
    const container = host && host.app && host.app.dom && host.app.dom.composerPluginButtons;
    if (!container) return;
    container.querySelectorAll("[data-plugin-id]").forEach((button) => {
      const record = getRecords().find((item) => item.id === button.dataset.pluginId);
      if (!record) return;
      const current = button.querySelector("svg");
      if (current) button.replaceChild(createIcon(record.manifest.chatBar.icon), current);
    });
  }

  try {
    iconOverrides = readIconOverrides();
  } catch (error) {
    startupError = error.message;
    setStatus(error.message, true);
  }

  if (!window.ThreeCatPlugins || typeof window.ThreeCatPlugins.connect !== "function") {
    setStatus("Open this plugin inside Three-Cat Chat to manage chat-bar icons.", true);
    return;
  }

  try {
    host = window.ThreeCatPlugins.connect(PLUGIN_ID, { onDestroy: restorePluginIcons });
    renderRows();

    const buttons = host.app.dom.composerPluginButtons;
    if (buttons) {
      observer = new MutationObserver(scheduleRefresh);
      observer.observe(buttons, { childList: true, subtree: true });
    }
    const nav = host.app.dom.pluginNavList;
    if (nav) {
      if (!observer) observer = new MutationObserver(scheduleRefresh);
      observer.observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-checked"] });
    }
    if (!startupError) {
      setStatus("Chat-bar shortcuts are ready. Icons appear when the plugin is enabled and visibility is on.", false);
    }
  } catch (error) {
    setStatus(error.message || "Could not connect to the app's plugin controls.", true);
  }
})();
