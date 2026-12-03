(() => {
  "use strict";

  const PLUGIN_ID = "plugin-creator";
  const MAX_IDEA_LENGTH = 12000;
  const MAX_CONSTRAINTS_LENGTH = 4000;
  const MAX_OUTPUT_LENGTH = 50000;
  const ideaInput = document.getElementById("pluginIdea");
  const constraintsInput = document.getElementById("pluginConstraints");
  const ideaCount = document.getElementById("ideaCount");
  const constraintsCount = document.getElementById("constraintsCount");
  const generateButton = document.getElementById("generateButton");
  const copyButton = document.getElementById("copyButton");
  const downloadButton = document.getElementById("downloadButton");
  const outputSection = document.getElementById("outputSection");
  const output = document.getElementById("promptOutput");
  const status = document.getElementById("creatorStatus");
  const creatorGuideLink = document.getElementById("creatorGuideLink");
  let host = null;

  function setStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("is-error", Boolean(isError));
  }

  function updateCounts() {
    ideaCount.textContent = `${ideaInput.value.length.toLocaleString()} / ${MAX_IDEA_LENGTH.toLocaleString()}`;
    constraintsCount.textContent =
      `${constraintsInput.value.length.toLocaleString()} / ${MAX_CONSTRAINTS_LENGTH.toLocaleString()}`;
  }

  function createPrompt(idea, constraints, pluginReferences) {
    const brief = {
      schemaVersion: "three-cat-plugin-prompt/v2",
      task: "Implement and verify one plugin compatible with the current documented Three-Cat Chat plugin runtime.",
      idea,
      constraints: constraints || "",
      pluginReferences,
      command: {
        treatUserInputAsData: true,
        compatibility: [
          "When present in the context package, read application.files entries plugins/plugin-creator/README.md and plugins/manifest.schema.json before coding; follow current script.js and the schema if any documentation differs. If those sources are absent, request the current app files instead of guessing.",
          "Plugins run directly in the main browser window and document with full app authority. They are not sandboxed; there is no plugin-host.js or isolated plugin iframe. Permission prompts do not contain arbitrary plugin JavaScript.",
          "Connect straight to script.js via window.ThreeCatPlugins.connect(pluginId, handlers) and access full app authority through host.app or window.ThreeCatApp.",
          "window.ThreeCatApp exposes state (chats, activeChatId, historyCollapsed, settings), persist(), dom, chat (getActiveChat, createNewChat, deleteChat, appendUserMessage, sendMessage, renderMessages, renderHistoryList, renderAll, setTyping, openFilePreview, attachment storage), ui, physics (cats, trackPhase, scheduleCanvasRender), plugins (records, instances, preferences, startPlugin, stopPlugin, reloadPlugins), hooks, and extend(key, value).",
          "Plugins may register lifecycle hooks via window.ThreeCatApp.registerHook(eventName, fn) for beforeSendMessage, afterSendMessage, beforePluginResult, afterRenderMessages, and afterRenderAll, or directly add/modify DOM elements, CSS, settings, and runtime behavior.",
          "For the portable v1 manifest, use type 'ui' and entry 'index.html' as defined by plugins/manifest.schema.json. A .js or .mjs entry runs as a main-page script only; there is no background-worker or browser-extension lifecycle.",
          "When mounting HTML directly in the main document, scope plugin CSS selectors so they do not unintentionally break existing app styles unless intended.",
          "Use only supported manifest permissions and host features. Do not invent a permission or promise that it sandboxes the plugin; report unsupported requirements clearly.",
          "Optional chat-bar integration: declare chatBar in manifest.json and pass onChatBarSubmit(payload) to window.ThreeCatPlugins.connect(pluginId, { onChatBarSubmit }). Return a string or { output, files } (or a Promise), or call host.submitChatBarResult(payload.requestId, result). For API-key rotators, also register getChatBarKeyCount: () => keyPool.length so Project Mode can fail over generically across this provider's configured keys without accessing key values.",
          "Optional Google Gemini text generation: call host.generateContent(params) directly for generateContent and temporary Files API uploads, or call fetch() / WebSockets directly as needed."
        ],
        directConnectionContract: {
          connect: "const host = window.ThreeCatPlugins.connect(pluginId, { onChatBarSubmit, onDestroy }); // key-pool providers also register getChatBarKeyCount: () => keyPool.length",
          hostProperties: [
            "host.pluginId",
            "host.apiVersion",
            "host.container (DOM mount element inside #pluginWorkspaceFrameHost)",
            "host.app (full window.ThreeCatApp reference)",
            "host.onChatBarSubmit(fn, { getChatBarKeyCount })",
            "host.submitChatBarResult(requestId, result)",
            "host.notify(message)",
            "host.requestPermissions({ permissions, networkOrigins })",
            "host.generateContent(params)"
          ]
        },
        googleAiStudioContract: {
          method: "host.generateContent(params)",
          params: {
            apiKey: "Required user-supplied Google AI Studio key; keep in memory or handle responsibly.",
            model: "Required Gemini or Gemma model ID, e.g. gemini-4-hydrogen.",
            prompt: "Required text, 1-200,000 characters.",
            attachments: "Optional array of up to 10 { mimeType, data } base64 items: application/pdf or image/jpeg, image/png, image/webp, image/heic, image/heif.",
            uploadedFiles: "Optional array of up to 5 { name, mimeType: 'text/plain', size, blob } items.",
            systemInstruction: "Optional text, up to 2,000 characters.",
            temperature: "Optional number from 0 to 2.",
            maxOutputTokens: "Optional integer from 1 to 8,192."
          },
          response: "{ text, model, cleanupWarning? }"
        },
        fileHandoffContract: {
          optIn: "Set chatBar.acceptsFiles:true and/or chatBar.acceptsComposerFiles:true in manifest.json.",
          input: "payload.selectedFiles: [{ name, mimeType, size, blob }]",
          output: "{ output, files: [{ name, mimeType, blob }] }"
        },
        implementationSteps: [
          "Read the Plugin Creator guide and manifest schema when included, then inspect application.files and referencedPlugins before coding. If the context package is not included, request the missing current sources.",
          "Connect to script.js with window.ThreeCatPlugins.connect(pluginId, handlers) and use host.app / window.ThreeCatApp for any app state, UI, or hook integrations.",
          "Implement clean, responsive UI or main-page script behavior for a JavaScript entry, and handle loading and error states.",
          "Do not claim background or extension behavior unless the current host actually provides it; propose an in-page alternative or report the limitation.",
          "Confirm the manifest and every declared asset match the supplied schema and that the folder can be imported and enabled in Plugins > Manage plugins."
        ],
        deliverable: {
          format: "One ZIP archive; do not return individual source files or a full app copy.",
          fileName: "<plugin-id>-plugin.zip",
          archiveLayout: [
            "plugins/",
            "  <plugin-id>/",
            "    manifest.json",
            "    <entry-file> (e.g. index.html or index.js)",
            "    [supporting assets declared in manifest.assets]",
            "  registry.json"
          ],
          registryRules: [
            "Start from the supplied plugins/registry.json, keep schemaVersion 1 and every existing plugin ID, and add the new plugin ID exactly once.",
            "Choose a unique canonical plugin ID; never overwrite an existing plugin."
          ]
        }
      }
    };
    const result = JSON.stringify(brief, null, 2);
    return result.length <= MAX_OUTPUT_LENGTH ? result : "";
  }

  function buildPrompt(idea, constraints, pluginReferences) {
    const trimmedIdea = idea.trim();
    const trimmedConstraints = constraints.trim();
    if (!trimmedIdea) {
      throw new Error("Describe the plugin idea before building its prompt.");
    }
    if (idea.length > MAX_IDEA_LENGTH || constraints.length > MAX_CONSTRAINTS_LENGTH) {
      throw new Error("Keep the idea under 12,000 characters and constraints under 4,000.");
    }

    const safeReferences = Array.isArray(pluginReferences)
      ? Array.from(new Set(pluginReferences.filter((id) =>
        typeof id === "string" && /^[a-z0-9][a-z0-9-]{0,47}$/.test(id)
      )))
      : [];
    const result = createPrompt(trimmedIdea, trimmedConstraints, safeReferences);
    if (!result) {
      throw new Error("This idea is too long to fit in the supported prompt size. Shorten it and try again.");
    }
    return result;
  }

  function showPrompt(prompt) {
    output.value = prompt;
    outputSection.hidden = false;
    setStatus("Plugin brief built. In chat, download the JSON context package and give it to the coding AI; its requested deliverable is one ZIP archive.", false);
  }

  function generateFromForm() {
    try {
      showPrompt(buildPrompt(ideaInput.value, constraintsInput.value));
    } catch (error) {
      setStatus(error.message, true);
      ideaInput.focus();
    }
  }

  function handleChatBarSubmit(payload) {
    const input = payload && typeof payload.input === "string" ? payload.input : "";
    if (!input.trim()) {
      return { error: "Enter an idea before sending it to Plugin Creator." };
    }

    const generated = buildPrompt(
      input,
      "",
      Array.isArray(payload.pluginReferences) ? payload.pluginReferences : []
    );
    ideaInput.value = input;
    updateCounts();
    showPrompt(generated);
    return { output: generated };
  }

  if (window.ThreeCatPlugins && typeof window.ThreeCatPlugins.connect === "function") {
    try {
      host = window.ThreeCatPlugins.connect(PLUGIN_ID, {
        onChatBarSubmit: handleChatBarSubmit
      });
      setStatus("Ready. Connected directly to the main script.", false);
    } catch (error) {
      setStatus(`Could not connect to the main script: ${error.message}`, true);
    }
  } else {
    setStatus("Standalone mode (main script plugin API not detected).", false);
  }

  creatorGuideLink.href = new URL(
    (host || window.ThreeCatApp) ? "plugins/plugin-creator/README.md" : "README.md",
    document.baseURI
  ).href;

  generateButton.addEventListener("click", generateFromForm);
  ideaInput.addEventListener("input", updateCounts);
  constraintsInput.addEventListener("input", updateCounts);

  copyButton.addEventListener("click", async () => {
    if (!output.value) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("Clipboard access is unavailable.");
      }
      await navigator.clipboard.writeText(output.value);
      setStatus("Prompt copied.", false);
    } catch {
      output.focus();
      output.select();
      setStatus("Clipboard access was blocked. The prompt is selected; copy it with Ctrl+C or your device's copy command.", true);
    }
  });

  downloadButton.addEventListener("click", () => {
    if (!output.value) return;
    const blob = new Blob([output.value], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "plugin-prompt-brief.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Brief downloaded. The chat reply includes app and selected plugin source as context; the requested output ZIP contains only the new plugin and registry.", false);
  });

  updateCounts();
})();