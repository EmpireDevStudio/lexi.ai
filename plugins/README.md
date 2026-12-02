# Plugins

Plugins are local packages. Bundled plugins live in their own app folders and are listed in the checked-in `registry.json`; imported plugins are tracked in a browser-managed registry and stored in IndexedDB. The app can be opened directly from disk without HTTPS or a local server.

## Install and device support

For browser installation and service-worker offline caching, serve the app from HTTPS or `localhost`; opening `index.html` from disk remains supported but cannot install as a PWA or register a service worker. After the first successful online load, the service worker caches the app shell and bundled plugin files. Browser storage is origin-specific, so an installed HTTPS copy does not automatically share or migrate data from the `file://` copy, and there is no cross-device sync.

The **Settings → App & device** controls expose browser-supported capabilities without promising that the operating system will keep the app running:

- The install button uses the browser install prompt when available; otherwise it shows platform guidance. On iPhone and iPad, use Safari's Share → Add to Home Screen flow.
- Background plugin alerts require the user to enable the app setting and grant browser notification permission. They are emitted only while the app page is still running in the background. There is no push server, so alerts are not delivered after the app is closed or suspended.
- The screen wake lock is requested only while the visible app is open. Browsers and operating systems may release it or suspend the app.
- Persistent storage is requested explicitly and remains subject to browser policy; it is not a backup. The app does not request camera, microphone, location, or other unrelated device permissions.
- Network and offline status report browser state and service-worker setup. They cannot guarantee that network-dependent plugins will work offline.

## Add a plugin

1. Create a folder such as `plugins\my-plugin\` with a `manifest.json` and an `index.html` entry point. Keep the plugin's scripts, styles, and assets inside that folder.
2. Add every supporting file referenced by the plugin (scripts, styles, images, fonts, and media) to the optional `assets` array in its manifest. The entry file `index.html` is included automatically.
3. Open **Plugins → Manage plugins** or use the upload icon beside **Manage plugins**. Select one plugin folder. The app validates it, saves it disabled, and adds its ID to the browser-managed registry; review its permissions before enabling it.

The **Manage plugins** workspace is separate from app settings. It lets you review and grant permissions, enable or disable plugins, reload the registry, upload a registry, and remove plugins. Removing an imported plugin deletes its browser-stored files, registry entry, and saved permissions; its original source folder is not changed. Removing a bundled or additional local plugin disables and hides it from this installation and the browser-managed registry; packaged files remain untouched. Use **Restore removed plugins** to add removed local plugins back, disabled until enabled again.

Upload a `registry.json` with the v1 shape `{ "schemaVersion": 1, "plugins": ["plugin-id"] }` to register additional local plugin folders already present under `plugins\<plugin-id>\`. Uploading a registry does not install plugin files; use **Import folder** for plugins that are not already in the app. Each listed ID must resolve to a valid local plugin manifest and entry file. A new upload replaces the previous additional registrations; app-bundled and imported plugins remain included. An empty `plugins` array clears the additional registrations. The browser-managed registry is regenerated from the bundled plugins, uploaded local entries, and imported packages; the checked-in `plugins\registry.json` is not overwritten.

`manifest.schema.json` defines the v1 manifest contract. The current registry bundles Plugin Creator; it does not include a separate `hello-notify` example. On a direct `file://` launch, the host reads bundled entry files and declared assets from `plugins\<plugin-id>\`, packages them as data URLs, and loads them in the existing opaque iframe sandbox. Imported plugin assets are loaded from browser storage. When served from HTTPS or `localhost`, bundled plugin assets load from their same-origin folder as usual.

The bundled **Plugin Creator** is a local prompt builder in `plugins\plugin-creator\`. It creates a structured JSON brief from an idea and optional constraints; using it from the chat composer adds the current app source, referenced plugin source, and attached files to a downloadable JSON context package. The v2 brief describes the actual v1 runtime: UI plugins, optional chat-bar support, user-initiated selected-file handoff and downloadable file results, notifications, exact-origin network requests with user approval, and the narrowly scoped Google AI Studio bridge. Unrestricted network access, persistent per-plugin storage, general device permissions, direct plugin-to-plugin calls or key sharing, and app patching remain unsupported. It requires the AI to report unsupported requirements instead of inventing manifest permissions or returning a broken ZIP. For supported ideas, the ZIP contains only `plugins\<plugin-id>\` and its sibling `plugins\registry.json`; extract it, use **Plugins → Manage plugins → Import folder**, select the plugin folder, and enable it. No registry upload is needed for this import flow. The prompt builder does not generate the plugin or ZIP, install it, or call an AI service. The root [`PLUGIN_CREATOR_DISCOVERY.md`](../PLUGIN_CREATOR_DISCOVERY.md) records its 300-question, three-stage design review; those questions are not additional product features.

Imported packages are stored in the `three-cat-chat-plugin-imports` IndexedDB database, with separate plugin metadata, file blobs, and a `plugins/registry.json` record. Metadata includes each package's source folder name, import/update times, file count, byte total, and storage backend; file records retain relative paths, MIME types, sizes, and modification times. The browser registry mirrors bundled plugins still installed in this browser profile, additional local folders registered by upload, and imported packages; uploads, imports, removals, and restores update it. The checked-in `plugins\registry.json` is not overwritten.

The browser-managed `plugins/` collection is private origin storage, not a normal folder visible in the device's file manager. The app asks the browser for persistent storage when importing, and reports whether it was granted plus origin usage and plugin package totals. Browsers can deny the request or still remove data; keep the original plugin folders as backups. Storage is isolated by browser profile and origin, so `file://` and HTTPS/localhost installations do not share plugin folders or registry entries. Folder selection requires a browser that supports directory uploads.

## v1 runtime boundaries

- The host runs plugin UI in an iframe with `sandbox="allow-scripts"` and does not grant `allow-same-origin`.
- Native form navigation stays blocked. Submit-button clicks and Enter in single-line inputs are converted to cancelable `submit` events inside the plugin frame so form handlers work without granting native form submission.
- The app page allows HTTPS connections so sandboxed data-URL frames can inherit a usable baseline policy. The trusted app page can therefore connect to HTTPS origins; untrusted plugin frames still receive a second, intersecting host-generated CSP restricted to the exact origins approved for that plugin.
- Direct-file and imported plugin documents receive a host-enforced content policy: bundled data-URL assets are allowed, and external connections are blocked until the user grants `network`. The host-generated `connect-src` policy allows only exact HTTPS origins declared in `networkOrigins` or individually approved through `permissions.request`. The host also detects blocked HTTPS `connect-src` attempts and can ask the user to approve that exact origin. Approval updates CSP by restarting the plugin, so retry the action after reconnecting. Other resource origins remain blocked even if a package includes its own CSP.
- Plugins communicate through the versioned message bridge in `plugin-host.js`. The host checks the sending frame, plugin ID, per-run token, API version, message size, request shape, and permission grants.
- Permissions are default-deny and require explicit user consent, either in Manage plugins or when a supported feature is first used. Plugins may run with partial grants; approvals are remembered per plugin and can be revoked in Manage plugins. V1 supports `notifications`, `google-ai-studio`, `conversation-context`, and `network`. A plugin may list up to 50 exact HTTPS origins in `networkOrigins`, with no wildcards or paths; it can also request additional exact origins one at a time at runtime. Browser CORS still applies to the plugin iframe's opaque origin. When a plugin is selected in the composer, its result appears as an app reply.
- A plugin may use `permissions.request` to ask the user for any supported permission and exact HTTPS origins. The host shows the plugin name, requested capability, and origin list, saves approvals per plugin, and lets the user revoke them in Manage plugins. Google AI Studio and notifications also prompt automatically when first used. Request network permission and origins before calling `fetch` for the smoothest retry; if CSP blocks an unapproved HTTPS connection, the host can still ask to approve that exact origin.
- Plugins can be enabled with partial grants. If a capability is unavailable, the host returns an actionable error; `unsupported_capability` means no permission can enable it in this runtime. Failed plugins stay enabled and show a **Retry** action in Manage plugins rather than silently switching themselves off.
- A plugin with the `google-ai-studio` grant may call `googleAiStudio.generateContent` through the host bridge. The host sends a single Gemini generateContent request to `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, using a Gemini model ID and a user-provided API key. The bridge accepts a prompt (1-200,000 characters), optional system instruction (up to 2,000 characters), up to 10 inline PDF/image attachments (each up to 5 MiB, 12 MiB total), temperature (0-2), and `maxOutputTokens` (1-8,192), and returns `{ text, model }`. It does not expose streaming, tools, arbitrary URLs, or general network access. The plugin should keep keys and any key-rotation counter in JavaScript memory only, never log or persist the key, and tell users that their prompt and attached files are sent to Google and may incur charges. The host does not store the API key.
- Use the existing versioned `postMessage` contract to call it: send `plugin:request` with the channel, plugin ID, API version, per-run token, unique `requestId`, `method: "googleAiStudio.generateContent"`, and the documented `params`. Match the request ID on `host:response` and handle either `result: { text, model }` or `error`; the host handshake supplies the token. No global SDK is injected.
- A selected chat-bar plugin can route the current composer message through this bridge and return the model response in the conversation. With the separately declared and granted `conversation-context` permission, it may also receive the active chat's bounded history and attachment blobs; the host asks before sending context if the permission has not yet been granted. It cannot change the app's default model or patch app scripts. Direct plugin requests are separate from the Gemini bridge and can reach only user-approved exact origins.
- The plugin-generated CSP remains default-deny. It allows `connect-src` only for exact declared or individually approved HTTPS origins after the `network` grant; without that grant, it stays `'none'`. A plugin's own stricter CSP can further restrict requests. The permission does not bypass CORS, and a sandboxed request may have an opaque `null` origin. Do not embed API keys in the app or plugin package.
- Bundled registry and plugin files are trusted app content; imported packages remain untrusted code. Review plugin files before adding or enabling them. Sandboxing limits access to the host page; it does not make untrusted code risk-free.
- Direct-file plugins read their assets from the app folder, and imported plugins read their files from browser storage; neither needs a network connection to load. For an app served from HTTPS or `localhost`, offline execution remains best-effort: the app shell and Plugin Creator assets are precached, while other plugin paths use network-first caching. Test each served plugin's offline behavior separately.

## Optional chat-bar integration

A plugin may declare a `chatBar` object in its manifest to offer a small, selectable icon beside the chat composer:

```json
"chatBar": {
  "enabled": true,
  "label": "Prompt Builder",
  "icon": "sparkles",
  "placeholder": "Describe what you want to build...",
  "acceptsFiles": true,
  "models": [
    {
      "id": "gemini-4-hydrogen",
      "name": "Gemini 4 Hydrogen",
      "category": "Text-out models",
      "api": "Generate Content",
      "chatSupported": true
    },
    {
      "id": "gemini-4-live",
      "name": "Gemini 4 Live",
      "category": "Live API",
      "api": "Live",
      "chatSupported": false
    }
  ]
}
```

The only supported icon tokens are `sparkles`, `code`, and `wand`. Set `acceptsFiles` only when the plugin handles the selected-file message field; it defaults to `false`. `models` is optional; when present, the host displays a model tab for the selected chat-bar plugin and includes the chosen model ID as `modelId` in `host:chatbar:submit`. Mark `chatSupported` true only for models the plugin can call through its current response API. Other model families remain visible but disabled and need their own API workflow; the `api` and `category` labels explain that distinction. Existing plugins may omit `chatBar`; disabled plugins and plugins with `chatBar.enabled: false` do not appear in the composer. Users can show or hide each plugin icon under **Settings → Chat-bar icons** without disabling that plugin. By default, the chat-bar bridge receives only the current message and references. The host includes active-conversation context only after the user grants `conversation-context`, either in Manage plugins or through `permissions.request`:
1. The host sends `host:chatbar:submit` with the usual `channel`, `pluginId`, `apiVersion`, and per-run `token`, plus a unique `requestId`, a user-entered `input` string (maximum 12,000 characters), up to ten canonical `pluginReferences` IDs, and optional `modelId` when the manifest declares model choices. With the `conversation-context` grant, it also sends `conversationContext`: up to 100 recent user/assistant messages, 100,000 message-text characters, and 10 attachment blobs (each up to 5 MiB, 12 MiB total). The host includes `omittedMessages` and `omittedAttachments` counts when older or oversized context is left out. This is limited to the active chat; no other conversation is exposed.
2. The plugin may return `plugin:chatbar:result` with the same identity fields and `requestId`, a non-empty `output` string (maximum 50,000 characters), and optionally `files: [{ name, mimeType, blob }]`; it may instead return an `error` string. The host enforces a 20-second response timeout.
3. A valid output is displayed as an app reply in the conversation; it does not replace the composer or get sent again. Plugin Creator's chat reply also provides a downloadable JSON package containing the app context, referenced plugin source, and user attachments.

### Selected files and downloadable results

A chat-bar plugin may opt into one-file attachment actions with `"acceptsFiles": true` in its `chatBar` manifest object. On an attachment card, the user selects the plugin in the chat bar and chooses **Use with selected plugin**; the app confirms the plugin and filename, then sends only that file as `host:chatbar:submit.selectedFiles: [{ name, mimeType, size, blob }]`. This explicit handoff does not include conversation history. The receiving plugin must be enabled, ready, and opted in. Files are limited to 5 MiB each and 12 MiB total per handoff.

A plugin may return files with `plugin:chatbar:result.files: [{ name, mimeType, blob }]` alongside a short `output` string. The host accepts up to five files, 5 MiB each and 12 MiB total, validates their names and sizes, and the app stores them as downloadable attachments on the plugin reply. This supports ZIP artifacts without exposing the host DOM or filesystem. To route a file between plugins, the user chooses the receiving plugin for that action; plugins cannot invoke one another or share credentials directly. Provider/network permissions remain separately consented and scoped, and plugin/CORS/provider limits still apply.

The `conversationContext` shape is `{ version: 1, messages: [{ role, text, attachments: [{ name, mimeType, size, blob }] }], attachments: [{ name, mimeType, size, blob }], omittedMessages, omittedAttachments }`. The top-level `attachments` are files currently queued in the composer; message attachments belong to their corresponding earlier messages. Treat all conversation text and files as untrusted input. The blobs are available to the plugin, but are never sent to Google unless the plugin includes supported files in a `googleAiStudio.generateContent` request. The Google bridge accepts base64 PDF and JPEG/PNG/WebP/HEIC/HEIF image data, with a 5 MiB per-file and 12 MiB aggregate limit. A plugin should include only relevant context in the prompt and clearly disclose which content is sent to Google or any other service.

Without `conversation-context`, plugins do not receive history or attachment contents. The capability does not expose filesystem access, other chats, or persistent plugin storage. Google model calls remain a separate, explicitly granted host capability. `permissions.request` accepts `{ permissions: ["notifications"|"google-ai-studio"|"conversation-context"|"network"], networkOrigins?: ["https://exact-origin.example"] }`. Network permission is effective only for approved origins; when new origins are approved the host restarts the plugin to update CSP. Handle the response, especially `restartRequired` and `nextRequestRequired`, and retry the interrupted action after reconnecting or resubmitting. Document each chat-bar action, permission, and provider data flow in the plugin's own UI.

This is a narrow foundation, not a promise of compatibility with every future plugin category. Add new capabilities only with a documented message contract, validation, explicit consent, and focused tests.
