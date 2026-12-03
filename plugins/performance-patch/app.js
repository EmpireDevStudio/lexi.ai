(() => {
  "use strict";
  const PLUGIN_ID = "performance-patch";
  const STATE_KEY = "three_cat_performance_patch_v1";
  let enabled = true;
  let host = null;
  let observer = null;
  let resizeFrame = 0;
  let navFrame = 0;
  let hookRegistered = false;

  try {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
    if (saved && typeof saved.enabled === "boolean") enabled = saved.enabled;
  } catch {
    enabled = true;
  }

  const checkbox = document.getElementById("enabled");
  checkbox.checked = enabled;

  function updateStatus() {
    document.getElementById("patchStatus").textContent = enabled ? "Enabled" : "Disabled";
    document.getElementById("patchDetail").textContent = enabled
      ? "Render work will be batched safely."
      : "Native app behavior is unchanged.";
  }

  function applyPatch() {
    const nav = host && host.app && host.app.dom && host.app.dom.pluginNavList;
    if (!nav) return;
    observer = observer || new MutationObserver(() => {
      if (!enabled) return;
      if (navFrame) cancelAnimationFrame(navFrame);
      navFrame = requestAnimationFrame(() => {
        navFrame = 0;
        nav.setAttribute("aria-busy", "false");
      });
    });
    observer.observe(nav, { childList: true, subtree: true });

    if (!hookRegistered && host.app.registerHook) {
      host.app.registerHook("afterRenderAll", () => {
        if (!enabled) return;
        if (navFrame) cancelAnimationFrame(navFrame);
        navFrame = requestAnimationFrame(() => {
          navFrame = 0;
          nav.setAttribute("aria-busy", "false");
        });
      });
      hookRegistered = true;
    }

    window.addEventListener("resize", onResize, { passive: true });
  }

  function removePatch() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (navFrame) cancelAnimationFrame(navFrame);
    navFrame = 0;
    window.removeEventListener("resize", onResize);
  }

  function onResize() {
    if (!enabled) return;
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      const nav = host && host.app && host.app.dom && host.app.dom.pluginNavList;
      if (nav) nav.classList.toggle("performance-settled", true);
    });
  }

  checkbox.addEventListener("change", () => {
    enabled = checkbox.checked;
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ version: 1, enabled }));
      document.getElementById("statusLine").textContent = enabled
        ? "Performance patch enabled."
        : "Performance patch disabled.";
    } catch {
      document.getElementById("statusLine").textContent = "Could not save patch setting.";
    }
    updateStatus();
    if (enabled) applyPatch();
    else removePatch();
  });

  updateStatus();
  if (window.ThreeCatPlugins && typeof window.ThreeCatPlugins.connect === "function") {
    try {
      host = window.ThreeCatPlugins.connect(PLUGIN_ID, {
        onDestroy: () => removePatch()
      });
      if (enabled) applyPatch();
      document.getElementById("statusLine").textContent = enabled
        ? "Performance patch is active."
        : "Performance patch is inactive.";
    } catch (error) {
      document.getElementById("statusLine").textContent = error.message || "Patch could not start.";
    }
  } else {
    document.getElementById("statusLine").textContent = "Standalone preview mode.";
  }
})();
