# Plugin Studio and plugin development

This is the single guide for using Plugin Studio and building plugins for Three-Cat Chat. Plugin Studio combines Plugin Creator, Plugins & Patches Organizer, and Chat-bar Icon Organizer. Its coding-assistant context package includes the app source, bundled feature source, this guide, the manifest schema, selected imported plugins, and files explicitly handed to the Creator.

The Service Handler brings the bundled API provider settings together and adds local Ollama controls. It preserves provider key pools in their existing browser storage, offers provider home-page links, and exposes supported chat models through one chat-bar integration.

## What Plugin Creator does

Plugin Creator prepares a structured, app-specific handoff. It does not call an AI service, write plugin source code, create the finished plugin ZIP, or install a plugin.

- In the workspace, **Build plugin brief** creates a `three-cat-plugin-prompt/v2` JSON brief you can copy or download.
- In the chat bar, the reply is a downloadable `plugin-prompt.json` context package containing the brief, current app source, all bundled plugin source, selected imported plugin source, and files explicitly handed to the Creator. The package limit is 20 MiB.
- Give the brief or context package to a coding assistant. Ask it to implement and verify the plugin, then return one ZIP with the new plugin and registry file.

The Creator stops with an error if a required context file cannot be read or the complete package exceeds its limit. It does not resolve ambiguity by inventing requirements. Describe the user, goal, inputs, outputs, constraints, privacy boundaries, mobile/offline needs, storage, and external services. Ask the coding assistant to list unresolved decisions before implementation.

## Plugin runtime and trust boundary

Plugins execute directly in the app's main browser window and document. They are **not sandboxed**: plugin code can access and modify the app DOM, state, settings, chat, hooks, and other running plugins. There is no `plugin-host.js` or isolated plugin iframe. Only install code you trust.

Permission metadata and host API checks only gate selected host behaviors; they do not isolate arbitrary JavaScript from the page or restrict browser APIs. Do not treat permissions, a manifest, or an import warning as a security sandbox.

The standard plugin connection is:

```js
const host = window.ThreeCatPlugins.connect(pluginId, {
  onChatBarSubmit,
  onDestroy
});
```

For a chat provider that rotates API keys, register `getChatBarKeyCount` as a live count of its configured keys:

```js
const host = window.ThreeCatPlugins.connect(pluginId, {
  onChatBarSubmit,
  getChatBarKeyCount: () => keyPool.length
});
```

Project Mode uses this provider-neutral callback to try the selected service's key pool after authentication, access, or per-key quota failures. It never reads or receives the key values. Google Project Mode routes exhaust the distinct saved keys across the Gemini, enhanced Gemini, and Google AI Studio pools for one model before returning a model-level failure; 401/403 keys are temporarily cooled down, while 429 quota responses do not incorrectly cool a key shared by other models. Providers registering `onChatBarSubmit` later can pass the same callback as the second argument: `host.onChatBarSubmit(handler, { getChatBarKeyCount: () => keyPool.length })`.

Project Mode's model chooser lists configured chat-capable models with saved keys. **Test all configured chat models** sends one short live request to each model through its provider callback; this can incur provider charges. Recent hard model-access failures are temporarily excluded from automatic routing; credential failures are treated as key-pool health, not proof that a model is unavailable. Successful checks and validated project responses contribute to a bounded, browser-local reliability, schema-validity, and latency history, weighted toward recent results and matching local time windows. Automatic routing also considers known structured-output and tool capabilities. Provider requests are coordinated across tabs when the browser supports Web Locks, and retain in-tab single-flight behavior otherwise.

Project Mode requests are explicitly marked so Service Handler does not append generic chat history to Google, OpenAI-compatible, Cloudflare, or Ollama requests. Project Mode already supplies its own scoped conversation summary and live file fingerprints; older chat turns can contain obsolete fingerprints and cause otherwise valid edits to be rejected.

When an edit response contains a stale file fingerprint, Project Mode retries the same model once using a refreshed task prompt, then tries other eligible models with the same isolated context. If the file remains stale, the step stays active and retries automatically with capped backoff instead of pausing; users can still explicitly pause it. A saved project paused with this specific stale-fingerprint error automatically resumes when the updated app loads.

Project Mode automatic routing is restricted to eight registered Google text-generation routes: Gemini 4 Hydrogen, Gemini 3.8 Flash, Gemini 3.6 Flash, Gemini 3.5 Flash-Lite, Gemini 3.1 Flash-Lite, Gemini 3 Flash Preview (`gemini-3-flash-preview`), Gemma 4 26B A4B, and Gemma 4 31B. Gemini models are ranked by task fit, with the supplied quota snapshot's positive RPD limits used as a bounded preference; Gemma 4 models remain eligible for reasoning and coding tasks. Model availability and learned reliability can adjust ordering within those profiles, but cannot add unrelated catalog models. The RPD values are the user's account snapshot, not live quota reads.

The Gemini profiles support text output, structured JSON, and function/tool calling; the listed Gemini Flash and Hydrogen models have roughly 1M-token context and up to 65,536 output tokens. Gemma 4 26B A4B and 31B have a 256K context window and reasoning, coding, and function-calling capabilities; they use Project Mode's JSON-instructions-and-validation path rather than assuming Gemini's native structured-output mode. TTS models output audio, Live models require the stateful Live API, and Antigravity uses the Agents API, so none can safely serve Project Mode's current text/JSON `generateContent` workflow and they are deliberately excluded from automatic routing.

The supplied account snapshot reports RPD caps of 20 for Hydrogen, 3.8 Flash, 3.6 Flash, and Gemini 3 Flash; 500 for both Flash-Lite models; and 14,400 for each Gemma 4 model. Google rate limits are per project, not per API key, and RPD resets at midnight Pacific. Rotating keys is still useful for distinct projects or authentication failures, but cannot multiply the quota of one Google project. Project Mode preserves Google HTTP status, retry guidance, and quota IDs: it tries each configured key for the current model before moving down the ranked allowlist. Model/project 429s cool only the affected model until its provider retry time or quota reset; they do not mark a key bad or block sibling models. Short-term rate limits honor `Retry-After` (otherwise wait 60 seconds) and can make up to 20 full allowlist passes, while identified daily quota exhaustion waits for the next Pacific reset and allows one reset retry. If all eligible models are cooling down, Project Mode waits for the earliest model/probe cooldown to expire and resumes automatically; it distinguishes that condition from having no supported route with a saved key. The overall retry window is bounded to 26 hours.

Workflow responses use a bounded recovery ladder: extract complete objects from fenced or prose-wrapped output, safely remove trailing JSON commas, and unwrap single-key response envelopes before schema validation. Invalid responses receive up to five repair attempts per model; every retry reports the concrete validation issue and switches to compact context after the first failure. Once a manually selected model exhausts those attempts, Project Mode temporarily tries other eligible models using automatic ranking, while preserving the original manual selection. It restores that selection after a valid response or a final recoverable failure; invalid workflow data is never accepted. An exhausted failure retains its last validation issue so resume can continue with a compact repair prompt.

Capability references: [Gemini model catalog](https://aistudio.google.com/docs/models), [Gemini 4 Hydrogen](https://aistudio.google.com/docs/models/gemini-4-hydrogen), [Gemini 3.8 Flash](https://aistudio.google.com/docs/models/gemini-3.8-flash), [Gemini 3.6 Flash](https://aistudio.google.com/docs/models/gemini-3.6-flash), [Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite), [Gemini 3.1 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite), [Gemini 3 Flash Preview](https://aistudio.google.com/docs/models/gemini-3-flash-preview), [structured outputs](https://aistudio.google.com/docs/structured-output), [rate limits](https://aistudio.google.com/docs/rate-limits), and the [Gemma 4 model card](https://gemma.ai/models/gemma-4/model-card/).

The Project Mode settings include controls to pause learning, inspect model/provider health, export the bounded learning history, download sanitized diagnostics, or clear local history. They also let users export the selected project as a ZIP while retaining its nested file paths and including the Project Mode report and plan. Learning-history exports contain only model/service identifiers, task category, timestamps, aggregate health, sanitized failure categories, and outcomes; they exclude prompts, completions, raw provider error bodies, and credential values. The Service Handler model catalog refreshes on demand and periodically while online, and reports catalog-source status and detected capabilities. Availability probes use a cancellable 30-second Service Handler timeout; regular chat timeout limits remain unchanged. Successful checks and validated project responses continue to update bounded local reliability, schema-validity, latency, and time-window learning without persisting prompts or completions.

Project Mode also lets users configure 0–99,999 post-build stability and visual-refinement cycles (default one each). Saving stores defaults for new projects and applies the settings to the selected saved project; pause a running project first. If the in-memory selection is missing, Project Mode resolves the persisted selection or the project associated with the active chat before applying changes. Other saved projects keep their own values until selected and updated. The chat progress message records the active request budget and configured stability/visual cycle counts. The existing main build and final-review sequence remains first. After it, each cycle inventories readable text in resumable 6,000-character chunks with 250-character overlap, merges newly discovered elements into persistent stability and visual inventories, reviews every active element in a separately scoped pass, and saves progress after each chunk and element. Each inventory is bounded to 120 chunks and 60 retained elements per category; hitting either limit is reported as a review-coverage limitation. Findings from review passes are retained on the project notice board and included in its report. Stability cycles run before visual-only refinements, followed by a content-based final verification. Binary assets, truncated graph analysis, or bounded inventories are reported as review-coverage limitations rather than silently treated as inspected. Project checkpoints now run at each section and after every two newly completed tasks when more tasks remain; checkpoints use local dependency, DOM, CSS, event, state, API, and test-coverage graphs to create scoped integration-verification tasks. These remain static, model-driven checks; Project Mode does not execute generated code or automated tests.

Optional File System Access API sync writes project artifacts, graph JSON, and a local project-state index to the user-selected directory; IndexedDB remains the recovery source. Before changing an existing path, Project Mode compares its current fingerprint with the last version it synced, or with the imported source version on the first sync only. Paths changed or deleted outside Project Mode are skipped and reported for manual reconciliation; choosing a different folder resets that folder's sync baseline. Browser permission and API support vary by browser.

`host.app` and `window.ThreeCatApp` expose the app API. The host also provides notifications, permission requests, chat-bar result delivery, and generic plugin package export through `host.app.plugins.exportPackages(pluginIds)`. Provider-specific clients belong to Service Handler, not the generic plugin host.

The portable manifest format is API v1 with `type: "ui"` and `entry: "index.html"`. The runtime mounts HTML in the main document and can mount `.js` or `.mjs` entries as page scripts. These options do not provide background-worker, browser-extension, or isolated execution.

## Manifest and plugin requirements

Use the embedded `manifest.schema.json` and the current `script.js` checks as references. The schema requires `apiVersion: 1`, a semantic version, `type: "ui"`, `entry: "index.html"`, and a permissions array. The importer performs its own validation, so verify the manifest and every declared asset against both.

Plugin IDs must be unique, lowercase, and 1-48 characters: the first character is alphanumeric, and remaining characters may be alphanumeric or hyphens. The imported folder name and manifest ID must match. Use safe relative entry and asset paths.

Supported manifest permissions are:

- `notifications` - show short in-app notifications.
- `conversation-context` - share recent messages and files from the active chat with a chat-bar plugin.
- `network` - connect to external endpoints.

When `network` is declared, `networkOrigins` must contain exact HTTPS origins, without wildcards or paths. Declaring permissions does not sandbox plugin code.

## Chat bar, files, and provider services

A plugin may declare `chatBar` to appear beside the composer. `responseTimeoutMs` optionally sets the handler timeout from 5 to 180 seconds; otherwise the host uses 20 seconds. `acceptsFiles` opts into a user-selected attachment-card handoff. `acceptsComposerFiles` separately opts into files attached to the current composer message; Plugin Studio does not currently declare `acceptsComposerFiles`. Composer-file handoffs support up to five files, 5 MiB each and 12 MiB total. Plugins may return files with chat-bar replies; the host validates file names, MIME types, and blobs before storing them as downloadable chat attachments.

Plugin Creator's **Use with selected plugin** action is the file route it supports. It packages files explicitly handed to it along with the app context. Review the JSON before sharing it, especially if it contains private files or app source.

Service Handler owns the provider-specific chat clients, including Gemini, and exposes its supported models through its chat-bar integration. The generic plugin host does not provide a Google AI Studio bridge. Provider requests use the user's configured provider keys and may incur charges; the settings pages describe supported models and file types.

`conversation-context` controls whether the host includes recent messages and files in a plugin's chat-bar payload. It is not a security boundary: plugins run with full app authority and can access app state directly. Treat prompts, attachments, and conversation context as untrusted input, and only enable plugins you trust.

## Expected ZIP and installation

The coding assistant should implement and verify one plugin, then return one ZIP with this layout:

```text
<plugin-id>-plugin.zip
└── plugins/
    ├── <plugin-id>/
    │   ├── manifest.json
    │   ├── index.html
    │   └── declared assets
    └── registry.json
```

Keep every existing registry ID and add the new ID exactly once. Do not include a copy of the full app. Verify that the entry file and every declared asset exist and match the schema.

To install, extract the ZIP, open **Tools → Manage tools & add-ons → Import add-on folder**, and select the `plugins/<plugin-id>` folder itself, not the outer `plugins` folder. Import adds that folder disabled. Review its source and permissions before enabling it, then test its error states, mobile layout, and any network-dependent behavior.

The sibling `registry.json` is part of the ZIP deliverable; it is not separately uploaded during this folder-import flow. The app builds its browser registry from bundled, additional local, and imported plugins. Imported files are stored in browser-managed IndexedDB for the current browser profile and app origin, not as a normal device folder or cross-device sync. Keep the ZIP and extracted folder as backups because browser policy may deny or clear persistent storage.

## Privacy, offline use, and troubleshooting

Conversation history is not included in the Plugin Studio package; only files explicitly handed to it are included. The app can be opened from disk, but service-worker installation and PWA offline caching require HTTPS or `localhost`. Offline availability for network-dependent plugin features is not guaranteed. Browser support for folder selection and available storage varies by device.

- **Import fails:** select one plugin folder with `manifest.json` at its root; check its ID, entry, and safe relative asset paths.
- **Plugin is listed but will not start:** use **Retry** in Manage tools & add-ons, read the reported error, and verify that the entry and every referenced asset load.
- **Chat-bar request fails:** ensure the plugin is enabled and ready, the handoff fits the applicable limits, and its handler returns a string or `{ output, files }` before the host timeout.
- **Creator context packaging fails:** check that the app source and this guide are available from the current origin. The registry and manifest schema are embedded in `script.js`. Packaging stops with an error rather than silently omitting a required file.
- **Provider request fails:** check the selected model, saved key, supported file types, network access, and provider response.
