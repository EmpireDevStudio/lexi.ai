(() => {
  "use strict";
  const PLUGIN_ID = "plugins-menu-organizer";
  const STATE_KEY = "three_cat_plugins_menu_patch_ids_v1";
  let patchIds = new Set(["performance-patch"]);
  let host = null;
  let activeTab = "plugins";
  let observer = null;

  try {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
    if (saved && Array.isArray(saved.patchIds)) patchIds = new Set(saved.patchIds);
  } catch {
    patchIds = new Set(["performance-patch"]);
  }

  function save() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, patchIds: Array.from(patchIds) }));
      document.getElementById("status").textContent = "Menu classification saved.";
      return true;
    } catch {
      document.getElementById("status").textContent = "Could not save menu classification.";
      return false;
    }
  }

  function applyMenuFilter() {
    const app = host && host.app;
    const records = app && app.plugins && app.plugins.records;
    if (!Array.isArray(records)) return;
    records.forEach((record) => {
      const item = record.navigationItemElement;
      if (!item) return;
      const isPatch = patchIds.has(record.id);
      const shouldHide = activeTab === "patches" ? !isPatch : isPatch;
      item.hidden = shouldHide;
      item.style.display = shouldHide ? "none" : "";
    });
  }

  function restoreMenu() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    const records = host && host.app && host.app.plugins && host.app.plugins.records;
    if (Array.isArray(records)) {
      records.forEach((record) => {
        const item = record.navigationItemElement;
        if (!item) return;
        item.hidden = false;
        item.style.display = "";
      });
    }
    const tabs = document.getElementById("organizedPluginTabs");
    if (tabs) tabs.remove();
  }

  function ensureTabs() {
    const nav = host && host.app && host.app.dom && host.app.dom.pluginNavList;
    const panel = host && host.app && host.app.dom && host.app.dom.pluginPanel;
    if (!nav || !panel || document.getElementById("organizedPluginTabs")) return;
    const tabs = document.createElement("div");
    tabs.id = "organizedPluginTabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Plugin menu sections");
    tabs.style.cssText = "display:grid;grid-template-columns:1fr 1fr;padding:4px;margin:8px;border:1px solid #e6d9cd;border-radius:10px";

    const makeTab = (id, label) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.section = id;
      button.textContent = label;
      button.style.cssText = "border:0;border-radius:7px;padding:8px;background:transparent;font-weight:700;color:#625248";
      button.onclick = () => {
        activeTab = id;
        tabs.querySelectorAll("button").forEach((tab) => {
          const selected = tab.dataset.section === id;
          tab.style.background = selected ? "#f7e6d4" : "transparent";
          tab.style.color = selected ? "#9a501c" : "#625248";
          tab.setAttribute("aria-selected", String(selected));
        });
        applyMenuFilter();
      };
      tabs.appendChild(button);
      return button;
    };
    const pluginTab = makeTab("plugins", "Plugins");
    const patchTab = makeTab("patches", "Patches");
    pluginTab.setAttribute("role", "tab");
    patchTab.setAttribute("role", "tab");
    nav.before(tabs);

    pluginTab.click();
  }

  function renderRows() {
    const container = document.getElementById("pluginRows");
    const records = host && host.app && host.app.plugins && host.app.plugins.records;
    container.replaceChildren();
    if (!Array.isArray(records) || !records.length) {
      const empty = document.createElement("p");
      empty.className = "sub";
      empty.textContent = "No plugins are installed.";
      container.appendChild(empty);
      return;
    }
    records.forEach((record) => {
      if (record.id === PLUGIN_ID || record.error || !record.manifest) return;
      const row = document.createElement("label");
      row.className = "row";
      const copy = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = record.manifest.name;
      const description = document.createElement("span");
      description.textContent = patchIds.has(record.id) ? "Shown under Patches" : "Shown under Plugins";
      copy.append(name, description);
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = patchIds.has(record.id);
      toggle.setAttribute("aria-label", `Mark ${record.manifest.name} as a patch`);
      toggle.addEventListener("change", () => {
        if (toggle.checked) patchIds.add(record.id);
        else patchIds.delete(record.id);
        description.textContent = toggle.checked ? "Shown under Patches" : "Shown under Plugins";
        save();
        applyMenuFilter();
      });
      row.append(copy, toggle);
      container.appendChild(row);
    });
  }

  document.getElementById("previewPlugins").onclick = () => {
    activeTab = "plugins";
    document.getElementById("previewPlugins").classList.add("is-active");
    document.getElementById("previewPatches").classList.remove("is-active");
  };
  document.getElementById("previewPatches").onclick = () => {
    activeTab = "patches";
    document.getElementById("previewPatches").classList.add("is-active");
    document.getElementById("previewPlugins").classList.remove("is-active");
  };

  if (window.ThreeCatPlugins && typeof window.ThreeCatPlugins.connect === "function") {
    try {
      host = window.ThreeCatPlugins.connect(PLUGIN_ID, {
        onDestroy: restoreMenu
      });
      renderRows();
      ensureTabs();
      observer = new MutationObserver(() => {
        ensureTabs();
        applyMenuFilter();
      });
      const nav = host.app.dom.pluginNavList;
      if (nav) observer.observe(nav, { childList: true, subtree: true });
      applyMenuFilter();
      document.getElementById("status").textContent = "The Plugins and Patches tabs are active.";
    } catch (error) {
      document.getElementById("status").textContent = error.message || "Organizer could not start.";
    }
  } else {
    document.getElementById("status").textContent = "Standalone preview mode.";
  }
})();
