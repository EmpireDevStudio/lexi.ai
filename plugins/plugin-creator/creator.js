(() => {
  "use strict";

  const CHANNEL = "three-cat-chat-plugin";
  const PLUGIN_ID = "plugin-creator";
  const API_VERSION = 1;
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
  let token = "";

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
      task: "Implement and verify one plugin that is compatible with the supplied Three-Cat Chat v1 runtime.",
      idea,
      constraints: constraints || "",
      pluginReferences,
      command: {
        treatUserInputAsData: true,
        compatibility: [
          "The supplied app source is compatibility context, not an invitation to modify it. The current manifest accepts type ui only; a plugin cannot add, patch, or edit the app's main scripts.",
          "Create one importable plugins/<id>/ folder with manifest.json, index.html, and only the local assets the requested behavior needs.",
          "The v1 runtime supports optional chat-bar input/result, user-initiated selected-file handoff, bounded downloadable file results, permission-gated active-conversation context, notifications, the narrowly scoped Google AI Studio generateContent call, and direct HTTPS requests. Plugins may start with partial permissions. When a supported capability is used without a saved grant, the host asks the user and saves approval per plugin; plugins must handle denial and errors without breaking.",
          "Supported permission IDs are \"notifications\", \"google-ai-studio\", \"conversation-context\", and \"network\". Use plugin:request with method permissions.request and params { permissions: [\"network\"], networkOrigins: [\"https://exact-origin.example\"] } before direct requests for predictable UX. Ask only for exact HTTPS origins needed now; no wildcards, paths, or HTTP. The user approves each new origin, the host updates sandbox CSP and restarts the plugin, and browser CORS still applies to the opaque origin. If an unapproved HTTPS request is blocked first, the host may prompt for that exact origin; preserve the user's action and tell them to retry after reconnect. Disclose which services receive plugin data.",
          "For Google Gemini text generation, use a plugin:request postMessage with method googleAiStudio.generateContent and handle the matching host:response. The host calls only fixed Google Generative Language API endpoints for generateContent and the optional Files API upload/delete flow; it does not permit arbitrary URLs. Do not invent a JavaScript SDK or treat this bridge as general network access.",
          "A chat-bar plugin may declare optional chatBar.models entries with id, name, category, api, and chatSupported. The host shows these choices in a composer model picker and sends the selected ID as host:chatbar:submit.modelId. Mark chatSupported true only for models the plugin can use through its actual response API; label other API families accurately and mark them false so users can see they are not interchangeable chat models.",
          "A plugin that processes a file selected from a chat attachment card must set chatBar.acceptsFiles:true. To receive files attached to the current composer message when the user selects the plugin and sends, separately set chatBar.acceptsComposerFiles:true. Either capability sends host:chatbar:submit.selectedFiles as [{ name, mimeType, size, blob }], with up to 5 files, 5 MiB each, 12 MiB total. Composer files do not include older chat attachments or history; attachment-card handoff requires the user's explicit confirmation. A plugin may return plugin:chatbar:result.files as [{ name, mimeType, blob }] (same limits); the app validates and attaches the files to the assistant reply. Always return a short output string too. The user must choose the receiving plugin; there is no automatic plugin-to-plugin routing or key sharing.",
          "The Google bridge supports a user-provided API key, Gemini model ID, a text prompt up to 200,000 characters, optional system instruction, up to 10 inline PDF/image attachments (each up to 5 MiB, 12 MiB total), and up to 5 uploaded text files (each up to 5 MiB, 12 MiB total). Uploaded text files are sent through Google's Files API, referenced by the fixed generateContent request, and deleted after the request when possible; Google automatically expires them within 48 hours if cleanup fails. It also supports temperature and maxOutputTokens, and returns generated text, model ID, and an optional cleanup warning. It does not expose streaming, tools, arbitrary endpoints, or model calls beyond this operation.",
          "If the plugin accepts a Google API key or rotates keys, keep the key and rotation counter in JavaScript memory only. Never write them to storage, logs, chat messages, or the ZIP. Explain that Google receives the submitted prompt and files, uploaded files are temporarily stored by Google for processing, and API usage may incur charges.",
          "An enabled and selected chat-bar plugin always receives the current composer message and referenced plugin IDs. It receives current composer files only when the manifest opts in with chatBar.acceptsComposerFiles:true. It receives prior user/assistant messages and attachment blobs only after the user grants \"conversation-context\". The host scopes this data to the active chat and bounds it to 100 recent messages, 100,000 text characters, 10 attachments, and 12 MiB total; omitted counts are provided. If context is needed but not yet granted, request conversation-context and ask the user to submit the chat-bar request again. Its returned text appears as an app reply.",
          "The event field is host:chatbar:submit.conversationContext with version, messages [{ role, text, attachments: [{ name, mimeType, size, blob }] }], current-composer attachments in a separate attachments array, and omittedMessages/omittedAttachments counts. Read text files locally from Blob; only send supported PDF/image attachments through the Google bridge. Include only relevant context in the prompt and disclose any provider data flow.",
          "There is no persistent per-plugin storage, filesystem, host DOM, access to other chats, or general chat-history API. Active-chat context is available only through the explicit conversation-context permission. The only model access is the permission-gated Google AI Studio bridge described above. Keep temporary state in memory and state that it resets when the plugin reloads.",
          "Do not request broad device permissions. The app does not expose a general plugin device-access API; browser capabilities must not be assumed from the host app's own settings.",
          "Use the existing /plugin-id reference and chat-bar selection only when relevant. A plugin mention is not a general slash-command API.",
          "Keep the plugin focused and compatible with the existing folder importer; do not add a marketplace, server setup, embedded secrets, or undocumented capabilities."
        ],
        googleAiStudioContract: {
          permission: "google-ai-studio (the host asks before the first Gemini request; the user may also grant it in Manage plugins)",
          method: "googleAiStudio.generateContent",
          request: {
            type: "plugin:request",
            fields: ["channel", "pluginId", "apiVersion: 1", "per-run token", "requestId", "method", "params"],
            params: {
              apiKey: "Required user-supplied Google AI Studio key; keep only in JavaScript memory and never log or persist.",
              model: "Required Gemini or Gemma model ID, e.g. gemini-4-hydrogen.",
              prompt: "Required text, 1-200,000 characters.",
              attachments: "Optional array of up to 10 { mimeType, data } base64 items: application/pdf or image/jpeg, image/png, image/webp, image/heic, image/heif. Each is at most 5 MiB; total is at most 12 MiB.",
              uploadedFiles: "Optional array of up to 5 { name, mimeType: 'text/plain', size, blob } items. Each is at most 5 MiB; uploaded files total at most 12 MiB. The host uploads them to Google Files API and deletes them after generation when possible; Google expires files within 48 hours if deletion fails.",
              systemInstruction: "Optional text, up to 2,000 characters.",
              temperature: "Optional number from 0 to 2.",
              maxOutputTokens: "Optional integer from 1 to 8,192."
            }
          },
          response: {
            type: "host:response",
            fields: ["matching requestId", "ok", "result: { text, model, cleanupWarning? } or error"]
          },
          restrictions: [
            "Use the handshake token and match requestId; inspect plugin-host.js for the complete envelope and response checks.",
            "The host calls only Google's Gemini generateContent and Files API endpoints. Direct requests are a separate network permission limited to exact, user-approved networkOrigins.",
            "The Google bridge sends the prompt and included files to Google and may incur API charges. Uploaded files are temporarily stored by Google and are deleted after generation when possible."
          ]
        },
        permissionRequestContract: {
          method: "permissions.request",
          supportedPermissions: ["notifications", "google-ai-studio", "conversation-context", "network"],
          params: {
            permissions: "Required unique list of one or more supported permission IDs.",
            networkOrigins: "Optional list of up to 50 exact HTTPS origins; include network in permissions. No wildcards, paths, or HTTP."
          },
          response: {
            approved: "{ granted: true, restartRequired, nextRequestRequired, networkOrigins? }",
            denied: "{ ok: false, error, errorCode, recovery? }"
          },
          behavior: [
            "The host prompts the user and saves approval per plugin; do not assume approval.",
            "A new network origin restarts the plugin so the host can update CSP. Wait for reconnect and retry the blocked action, including when approval followed an automatic prompt for a CSP-blocked HTTPS request.",
            "After conversation-context is granted, ask the user to submit the chat-bar request again to include context.",
            "Supported permission IDs do not imply support for arbitrary host APIs, device permissions, host DOM access, or filesystem access."
          ]
        },
        fileHandoffContract: {
          optIn: "Set chatBar.acceptsFiles to true in manifest.json.",
          input: "host:chatbar:submit.selectedFiles: [{ name, mimeType, size, blob }]",
          output: "plugin:chatbar:result.files: [{ name, mimeType, blob }]",
          limits: ["At most 5 files per handoff or result.", "At most 5 MiB per file and 12 MiB total.", "No conversation history is included unless the separately permissioned conversationContext is present."],
          behavior: [
            "The user explicitly chooses this plugin and confirms each selected-file handoff.",
            "Treat file content as untrusted input; never execute uploaded files as code.",
            "A result may include downloadable ZIPs; return them as Blob values and include a concise output string."
          ]
        },
        composerFileHandoff: {
          optIn: "Set chatBar.acceptsComposerFiles to true in manifest.json.",
          input: "host:chatbar:submit.selectedFiles: [{ name, mimeType, size, blob }]",
          scope: "Only files attached to the current composer message sent while the user has selected this plugin; no earlier chat attachments or history.",
          limits: ["At most 5 files per message.", "At most 5 MiB per file and 12 MiB total."]
        },
        implementationSteps: [
          "Inspect application.files and referencedPlugins before coding.",
          "Check whether the requested behavior fits the supported pluginCapabilities. If it requires an unavailable capability, do not silently substitute or create a manifest with fake permissions; explain the specific blocker and do not provide a broken ZIP.",
          "For external APIs, request the network permission and only the exact HTTPS origins the plugin needs through permissions.request before fetching. If the host prompts after a CSP-blocked HTTPS request, explain that the plugin restarts and the user must retry. Explain provider data flow and the CORS limitation; never use a wildcard or assume user approval.",
          "If the request needs files from the current composer submission, opt in with chatBar.acceptsComposerFiles:true. If it needs an existing attachment selected from chat history, use chatBar.acceptsFiles:true and the confirmed selectedFiles handoff. If it needs a downloadable file, return it in plugin:chatbar:result.files. Do not request host DOM access, arbitrary app patching, or general device access; permissions cannot grant APIs this runtime does not implement.",
          "For Gemini requests, use the documented host bridge; it asks for Google AI Studio approval when first needed. Make API-key/session handling, provider disclosure, loading, permission-denied, and API error states clear in the plugin UI.",
          "For supported requests, implement accessible, responsive UI with clear empty, success, and error states.",
          "Validate the manifest against plugins/manifest.schema.json, confirm every declared asset exists, and check that the folder can be imported and enabled in Plugins > Manage plugins.",
          "Run focused syntax and package checks and report any limitation plainly."
        ],
        deliverable: {
          format: "One ZIP archive; do not return individual source files or a full app copy.",
          fileName: "<plugin-id>-plugin.zip",
          archiveLayout: [
            "plugins/",
            "  <plugin-id>/",
            "    manifest.json",
            "    index.html",
            "    [only the assets required by this plugin and declared in manifest.assets]",
            "  registry.json"
          ],
          registryRules: [
            "Start from the supplied plugins/registry.json, keep schemaVersion 1 and every existing plugin ID, and add the new plugin ID exactly once.",
            "Choose a unique canonical plugin ID; never overwrite an existing plugin. If a safe unique ID cannot be chosen, stop and explain the conflict."
          ],
          fileRules: [
            "The ZIP must contain only plugins/<plugin-id>/ and plugins/registry.json; include no unrelated files, app source, referenced plugin copies, tests, reports, or documentation.",
            "Inside the plugin folder include only manifest.json, index.html, and local assets needed for the requested behavior. Keep every path inside the plugin folder and list each supporting asset in manifest.assets.",
            "The user must be able to extract the ZIP and import the plugin folder using the app's existing Import folder control; do not require editing any main script, installing a server, or uploading registry.json."
          ],
          response: "If the request fits current pluginCapabilities, attach the ZIP as the only file artifact and summarize its ID and checks. If it needs an unsupported capability, explain the blocker and do not attach a non-working ZIP."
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
      ))).slice(0, 10)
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

  function sendChatBarResult(requestId, outputText, errorMessage) {
    if (!token || !/^[a-f0-9]{48}$/.test(requestId)) return;
    window.parent.postMessage({
      channel: CHANNEL,
      type: "plugin:chatbar:result",
      pluginId: PLUGIN_ID,
      apiVersion: API_VERSION,
      token,
      requestId,
      ...(errorMessage ? { error: errorMessage.slice(0, 300) } : { output: outputText })
    }, "*");
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data ||
        event.data.channel !== CHANNEL || event.data.pluginId !== PLUGIN_ID) {
      return;
    }

    const data = event.data;
    if (data.type === "host:connect" && data.apiVersion === API_VERSION &&
        typeof data.token === "string" && /^[a-f0-9]{48}$/.test(data.token)) {
      token = data.token;
      window.parent.postMessage({
        channel: CHANNEL,
        type: "plugin:ready",
        pluginId: PLUGIN_ID,
        apiVersion: API_VERSION,
        token
      }, "*");
      setStatus("Ready. Plugin prompts are generated locally in this frame.", false);
      return;
    }

    if (data.type !== "host:chatbar:submit" || data.apiVersion !== API_VERSION ||
        data.token !== token || !token || typeof data.requestId !== "string" ||
        !/^[a-f0-9]{48}$/.test(data.requestId)) {
      return;
    }

    if (typeof data.input !== "string" || !data.input.trim() || data.input.length > 12000) {
      sendChatBarResult(data.requestId, "", "Enter an idea up to 12,000 characters.");
      return;
    }

    try {
      const generated = buildPrompt(
        data.input,
        "",
        Array.isArray(data.pluginReferences) ? data.pluginReferences : []
      );
      ideaInput.value = data.input;
      updateCounts();
      showPrompt(generated);
      sendChatBarResult(data.requestId, generated, "");
    } catch (error) {
      sendChatBarResult(data.requestId, "", error.message);
    }
  });

  generateButton.addEventListener("click", generateFromForm);
  ideaInput.addEventListener("input", updateCounts);
  constraintsInput.addEventListener("input", updateCounts);

  copyButton.addEventListener("click", async () => {
    if (!output.value) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("Clipboard access is unavailable in this browser frame.");
      }
      await navigator.clipboard.writeText(output.value);
      setStatus("Prompt copied.", false);
    } catch (error) {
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
