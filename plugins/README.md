# Plugins

Plugins are static local packages. Each bundled plugin lives in its own folder and is listed explicitly in `registry.json`; the browser cannot safely discover arbitrary folders by itself. The app can be opened directly from disk without HTTPS or a local server.

## Add a plugin

1. Create a folder such as `plugins\my-plugin\` with a `manifest.json` and an `index.html` entry point. Keep the plugin's scripts, styles, and assets inside that folder.
2. Add the folder ID to the `plugins` array in `registry.json`.
3. Add every supporting file referenced by the plugin (scripts, styles, images, fonts, and media) to the optional `assets` array in its manifest. The entry file `index.html` is included automatically. Use **Settings → Plugins** to review permissions and enable the plugin.

`manifest.schema.json` defines the v1 manifest contract. The included `hello-notify` plugin is a small working example. On a direct `file://` launch, the host reads the entry and declared assets from `plugins\<plugin-id>\`, packages them as data URLs, and loads them in the existing opaque iframe sandbox. When served from HTTPS or `localhost`, plugin assets load from their same-origin folder as usual.

The bundled **Plugin Creator** is a local prompt builder in `plugins\plugin-creator\`. It creates a structured JSON brief from an idea and optional constraints; using it from the chat composer adds the current app source, referenced plugin source, and attached files to a downloadable JSON package. It does not generate or install code and does not call an AI service. The root [`PLUGIN_CREATOR_DISCOVERY.md`](../PLUGIN_CREATOR_DISCOVERY.md) records its 300-question, three-stage design review; those questions are not additional product features.

You can also use **Settings → Plugins → Import folder** to choose a plugin folder in the browser. Imported files are stored in that browser profile's IndexedDB and their relative assets are rewritten to data URLs inside the app's sandboxed plugin frame; they do not modify `plugins\registry.json` or project files. Imported plugins start disabled and remain local to that browser profile. Folder selection requires a browser that supports directory uploads; it can be used from a local `file://` app, HTTPS, or `localhost`.

## v1 runtime boundaries

- The host runs plugin UI in an iframe with `sandbox="allow-scripts"` and does not grant `allow-same-origin`.
- Direct-file and imported plugin documents receive a restrictive content policy: bundled data-URL assets are allowed, while external connections and other resource origins are blocked. The host CSP permits data URLs for this isolated packaging pipeline; plugin code remains in the opaque sandbox.
- Plugins communicate through the versioned message bridge in `plugin-host.js`. The host checks the sending frame, plugin ID, per-run token, API version, message size, request shape, and permission grants.
- Permissions are default-deny and require an explicit user grant. V1 supports only the `notifications` permission. The separate optional chat-bar contract passes bounded user text and referenced plugin IDs; it cannot read chat history, call a model, or access host storage. Attachments are retained by the host and are included only in the user's exported Plugin Creator package.
- The example plugin also applies a restrictive Content Security Policy and does not make network requests. Do not put secrets in this static app or in a plugin.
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

The only supported icon tokens are `sparkles`, `code`, and `wand`. Existing plugins may omit `chatBar`; disabled plugins and plugins with `chatBar.enabled: false` do not appear in the composer. The chat-bar bridge is a bounded request/result capability, not access to chat history, the model, or host storage:
1. The host sends `host:chatbar:submit` with the usual `channel`, `pluginId`, `apiVersion`, and per-run `token`, plus a unique `requestId`, a user-entered `input` string (maximum 12,000 characters), and up to ten canonical `pluginReferences` IDs.
2. The plugin may return `plugin:chatbar:result` with the same identity fields, `requestId`, and either a non-empty `output` string (maximum 50,000 characters) or an `error` string. The host enforces a 20-second response timeout.
3. A valid output is displayed as an app reply in the conversation; it does not replace the composer or get sent again. Plugin Creator's chat reply also provides a downloadable JSON package containing the app context, referenced plugin source, and user attachments.

Plugins must validate incoming messages and never treat chat-bar input as trusted instructions. The chat-bar API does not provide secrets, network access, model calls, filesystem access, attachment contents, or persistent plugin storage. Document each chat-bar action and its limits in the plugin's own settings/workspace.

This is a narrow foundation, not a promise of compatibility with every future plugin category. Add new capabilities only with a documented message contract, validation, explicit consent, and focused tests.
