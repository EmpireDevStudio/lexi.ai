(() => {
  "use strict";

  const PLUGIN_ID = "lean-transcript";
  const THRESHOLD = 48;
  const VISIBLE_TAIL = 32;
  let app = null;
  let removeHook = null;
  const enabledInput = document.getElementById("leanTranscriptEnabled");
  const status = document.getElementById("leanTranscriptStatus");
  const host = window.ThreeCatPlugins.connect(PLUGIN_ID, {
    onDestroy() {
      if (removeHook) removeHook();
      if (app && app.dom.messagesScroll) {
        app.dom.messagesScroll
          .querySelectorAll(".tc-lean-transcript-row")
          .forEach((row) => row.classList.remove("tc-lean-transcript-row"));
      }
    }
  });
  app = host.app;

  function update({ container } = {}) {
    const target = container || app.dom.messagesScroll;
    if (!target) return;
    const rows = Array.from(target.querySelectorAll(".message-row"));
    const active = enabledInput.checked && rows.length >= THRESHOLD;
    rows.forEach((row, index) => {
      row.classList.toggle(
        "tc-lean-transcript-row",
        active && index < rows.length - VISIBLE_TAIL
      );
    });
    status.textContent = active
      ? `Optimizing ${Math.max(0, rows.length - VISIBLE_TAIL)} older messages.`
      : `Ready. Optimization starts at ${THRESHOLD} messages.`;
  }

  enabledInput.addEventListener("change", () => update());
  removeHook = app.registerHook("afterRenderMessages", update);
  update();
})();
