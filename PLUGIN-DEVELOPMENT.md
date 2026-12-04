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

Project Mode uses this provider-neutral callback to try the selected service's key pool after authentication, access, or per-key quota failures. It never reads or receives the key values. Providers registering `onChatBarSubmit` later can pass the same callback as the second argument: `host.onChatBarSubmit(handler, { getChatBarKeyCount: () => keyPool.length })`. This makes newly added keys available to failover without changing Project Mode.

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
