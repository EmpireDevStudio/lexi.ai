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

The bundled **Plugin Creator** is a local prompt builder in `plugins\plugin-creator\`. It creates a structured JSON brief from an idea and optional constraints; using it from the chat composer adds the current app source, referenced plugin source, and attached files to a downloadable JSON context package. The v2 brief describes the actual v1 runtime: UI plugins, optional chat-bar support, notifications, exact-origin network requests with user approval, and the narrowly scoped Google AI Studio bridge. Unrestricted network access, persistent per-plugin storage, general device permissions, and app patching remain unsupported. It requires the AI to report unsupported requirements instead of inventing manifest permissions or returning a broken ZIP. For supported ideas, the ZIP contains only `plugins\<plugin-id>\` and its sibling `plugins\registry.json`; extract it, use **Plugins → Manage plugins → Import folder**, select the plugin folder, and enable it. No registry upload is needed for this import flow. The prompt builder does not generate the plugin or ZIP, install it, or call an AI service. The root [`PLUGIN_CREATOR_DISCOVERY.md`](../PLUGIN_CREATOR_DISCOVERY.md) records its 300-question, three-stage design review; those questions are not additional product features.

Imported packages are stored in the `three-cat-chat-plugin-imports` IndexedDB database, with separate plugin metadata, file blobs, and a `plugins/registry.json` record. Metadata includes each package's source folder name, import/update times, file count, byte total, and storage backend; file records retain relative paths, MIME types, sizes, and modification times. The browser registry mirrors bundled plugins still installed in this browser profile, additional local folders registered by upload, and imported packages; uploads, imports, removals, and restores update it. The checked-in `plugins\registry.json` is not overwritten.

The browser-managed `plugins/` collection is private origin storage, not a normal folder visible in the device's file manager. The app asks the browser for persistent storage when importing, and reports whether it was granted plus origin usage and plugin package totals. Browsers can deny the request or still remove data; keep the original plugin folders as backups. Storage is isolated by browser profile and origin, so `file://` and HTTPS/localhost installations do not share plugin folders or registry entries. Folder selection requires a browser that supports directory uploads.

## v1 runtime boundaries

- The host runs plugin UI in an iframe with `sandbox="allow-scripts"` and does not grant `allow-same-origin`.
- The app page allows HTTPS connections so sandboxed data-URL frames can inherit a usable baseline policy. The trusted app page can therefore connect to HTTPS origins; untrusted plugin frames still receive a second, intersecting host-generated CSP restricted to the exact origins approved for that plugin.
- Direct-file and imported plugin documents receive a host-enforced content policy: bundled data-URL assets are allowed, and external connections are blocked unless the user grants `network` and the manifest declares exact HTTPS origins in `networkOrigins`. The host-generated `connect-src` policy limits requests to those origins; other resource origins remain blocked even if a package includes its own CSP.
- Plugins communicate through the versioned message bridge in `plugin-host.js`. The host checks the sending frame, plugin ID, per-run token, API version, message size, request shape, and permission grants.
- Permissions are default-deny and require an explicit user grant. V1 supports `notifications`, `google-ai-studio`, and `network`. A network request must list 1-12 exact HTTPS origins in `networkOrigins`, with no wildcards or paths; Manage plugins displays the origins before the user grants access. Browser CORS still applies to the plugin iframe's opaque origin. The separate optional chat-bar contract passes the current bounded user text and referenced plugin IDs; it cannot read chat history or attachments. When a plugin is selected in the composer, its result appears as an app reply.
- A plugin with the `google-ai-studio` grant may call `googleAiStudio.generateContent` through the host bridge. The host sends a single text-generation request to `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, using a Gemini model ID and a user-provided API key. The bridge accepts a prompt (1-12,000 characters), optional system instruction (up to 2,000 characters), temperature (0-2), and `maxOutputTokens` (1-8,192), and returns `{ text, model }`. It does not expose streaming, tools, arbitrary URLs, or general network access. The plugin should keep keys and any key-rotation counter in JavaScript memory only, never log or persist the key, and tell users that their prompt is sent to Google and may incur charges. The host does not store the API key.
- Use the existing versioned `postMessage` contract to call it: send `plugin:request` with the channel, plugin ID, API version, per-run token, unique `requestId`, `method: "googleAiStudio.generateContent"`, and the documented `params`. Match the request ID on `host:response` and handle either `result: { text, model }` or `error`; the host handshake supplies the token. No global SDK is injected.
- A selected chat-bar plugin can route the current composer message through this bridge and return the model response in the conversation. It does not receive prior chat history or attachments, and it cannot change the app's default model or patch app scripts. Direct plugin requests are separate from the Gemini bridge and can reach only granted `networkOrigins`.
- The plugin-generated CSP remains default-deny. It allows `connect-src` only for exact declared HTTPS origins after the `network` grant; without that grant, it stays `'none'`. A plugin's own stricter CSP can further restrict requests. The permission does not bypass CORS, and a sandboxed request may have an opaque `null` origin. Do not embed API keys in the app or plugin package.
- Bundled registry and plugin files are trusted app content; imported packages remain untrusted code. Review plugin files before adding or enabling them. Sandboxing limits access to the host page; it does not make untrusted code risk-free.
- Direct-file plugins read their assets from the app folder, and imported plugins read their files from browser storage; neither needs a network connection to load. For an app served from HTTPS or `localhost`, offline execution remains best-effort: the app shell and Plugin Creator assets are precached, while other plugin paths use network-first caching. Test each served plugin's offline behavior separately.

## Optional chat-bar integration

A plugin may declare a `chatBar` object in its manifest to offer a small, selectable icon beside the chat composer:

```json
"chatBar": {
  "enabled": true,
  "label": "Prompt Builder",
  "icon": "sparkles",
  "placeholder": "Describe what you want to build..."
}
```

The only supported icon tokens are `sparkles`, `code`, and `wand`. Existing plugins may omit `chatBar`; disabled plugins and plugins with `chatBar.enabled: false` do not appear in the composer. Users can show or hide each plugin icon under **Settings → Chat-bar icons** without disabling that plugin. The chat-bar bridge is a bounded request/result capability, not access to chat history, the model, or host storage:
1. The host sends `host:chatbar:submit` with the usual `channel`, `pluginId`, `apiVersion`, and per-run `token`, plus a unique `requestId`, a user-entered `input` string (maximum 12,000 characters), and up to ten canonical `pluginReferences` IDs.
2. The plugin may return `plugin:chatbar:result` with the same identity fields, `requestId`, and either a non-empty `output` string (maximum 50,000 characters) or an `error` string. The host enforces a 20-second response timeout.
3. A valid output is displayed as an app reply in the conversation; it does not replace the composer or get sent again. Plugin Creator's chat reply also provides a downloadable JSON package containing the app context, referenced plugin source, and user attachments.

Plugins must validate incoming messages and never treat chat-bar input as trusted instructions. The chat-bar API itself does not provide chat history, filesystem access, attachment contents, or persistent plugin storage. Google model calls are a separate, explicitly granted host capability and are limited to the documented Gemini text-generation operation. Document each chat-bar action and its limits in the plugin's own UI.

This is a narrow foundation, not a promise of compatibility with every future plugin category. Add new capabilities only with a documented message contract, validation, explicit consent, and focused tests.
