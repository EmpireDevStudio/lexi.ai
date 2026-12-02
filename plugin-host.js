(() => {
    "use strict";

    const API_VERSION = 1;
    const CHANNEL = "three-cat-chat-plugin";
    const PREFERENCES_KEY = "three_cat_chat_plugin_preferences_v1";
    const MAX_MESSAGE_LENGTH = 16384;
    const MAX_CHATBAR_INPUT_LENGTH = 12000;
    const MAX_CHATBAR_CONTEXT_MESSAGES = 100;
    const MAX_CHATBAR_CONTEXT_TEXT_LENGTH = 100000;
    const MAX_CHATBAR_CONTEXT_ATTACHMENTS = 10;
    const MAX_CHATBAR_CONTEXT_ATTACHMENT_BYTES = 12 * 1024 * 1024;
    const MAX_CHATBAR_CONTEXT_ATTACHMENT_SIZE = 5 * 1024 * 1024;
    const MAX_CHATBAR_OUTPUT_LENGTH = 50000;
    const MAX_PLUGIN_RESULT_FILES = 5;
    const MAX_PLUGIN_RESULT_FILE_SIZE = 5 * 1024 * 1024;
    const MAX_PLUGIN_RESULT_FILES_SIZE = 12 * 1024 * 1024;
    const MAX_PLUGIN_FILE_NAME_LENGTH = 255;
    const MAX_GOOGLE_REQUEST_MESSAGE_LENGTH = 18 * 1024 * 1024;
    const CHATBAR_RESPONSE_TIMEOUT = 20000;
    const GOOGLE_CHATBAR_RESPONSE_TIMEOUT = 105000;
    const GOOGLE_REQUEST_TIMEOUT = 90000;
    const MAX_GOOGLE_API_KEY_LENGTH = 256;
    const MAX_GOOGLE_PROMPT_LENGTH = 200000;
    const MAX_GOOGLE_SYSTEM_INSTRUCTION_LENGTH = 2000;
    const MAX_GOOGLE_INLINE_ATTACHMENT_COUNT = 10;
    const MAX_GOOGLE_INLINE_ATTACHMENT_SIZE = 5 * 1024 * 1024;
    const MAX_GOOGLE_INLINE_ATTACHMENT_BYTES = 12 * 1024 * 1024;
    const MAX_GOOGLE_FILE_UPLOAD_COUNT = 5;
    const MAX_GOOGLE_FILE_UPLOAD_SIZE = 5 * 1024 * 1024;
    const MAX_GOOGLE_FILE_UPLOAD_BYTES = 12 * 1024 * 1024;
    const MAX_GOOGLE_RESPONSE_SIZE = 1024 * 1024;
    const IMPORT_DATABASE_NAME = "three-cat-chat-plugin-imports";
    const IMPORT_DATABASE_VERSION = 2;
    const MAX_IMPORTED_PLUGINS = 50;
    const MAX_REGISTERED_PLUGINS = 100;
    const MAX_REGISTRY_FILE_SIZE = 64 * 1024;
    const MAX_IMPORTED_FILES = 500;
    const MAX_IMPORTED_FILE_SIZE = 10 * 1024 * 1024;
    const MAX_IMPORTED_PACKAGE_SIZE = 25 * 1024 * 1024;
    const MAX_NETWORK_ORIGINS = 50;
    const MAX_NETWORK_ORIGIN_LENGTH = 256;
    const PLUGIN_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;
    const SUPPORTED_PERMISSIONS = {
        notifications: "Show short in-app notifications.",
        "google-ai-studio": "Send plugin prompts and attached files to Google's Gemini API using your own API key; text-file uploads are temporary and usage may incur charges.",
        "conversation-context": "Share up to 100 recent messages (100,000 text characters) and 10 files (5 MiB each, 12 MiB total) from the active chat with this plugin for chat-bar requests. It may send this data to services allowed by its other permissions.",
        network: "Connect to exact HTTPS origins approved for this plugin. Browser CORS rules still apply."
    };
    const GOOGLE_INLINE_ATTACHMENT_TYPES = new Set([
        "application/pdf",
        "image/heic",
        "image/heif",
        "image/jpeg",
        "image/png",
        "image/webp"
    ]);
    const CHATBAR_ICON_PATHS = {
        sparkles: [
            "M12 3 14.1 9.9 21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1L12 3Z",
            "m19 3 .7 2.3L22 6l-2.3.7L19 9l-.7-2.3L16 6l2.3-.7L19 3Z"
        ],
        code: [
            "m8 7-5 5 5 5",
            "m16 7 5 5-5 5",
            "m14 4-4 16"
        ],
        wand: [
            "m4 20 12-12",
            "m13 5 2-2 2 2-2 2",
            "m16 12 2-2 2 2-2 2",
            "m5 3 .7 2.3L8 6l-2.3.7L5 9l-.7-2.3L2 6l2.3-.7L5 3Z"
        ]
    };

    let listElement = null;
    let statusElement = null;
    let reloadButton = null;
    let importButton = null;
    let registryUploadButton = null;
    let restoreBundledButton = null;
    let importShortcutButton = null;
    let importInput = null;
    let registryInput = null;
    let notificationRegion = null;
    let navigationElement = null;
    let workspaceTitleElement = null;
    let workspaceDescriptionElement = null;
    let workspaceStatusElement = null;
    let workspaceNoticeElement = null;
    let workspaceNoticeTextElement = null;
    let workspaceNoticeManageButton = null;
    let workspaceFrameHost = null;
    let chatBarElement = null;
    let modelPickerElement = null;
    let messageInput = null;
    let sendButton = null;
    let composerStatusElement = null;
    let defaultComposerPlaceholder = "";
    let onWorkspaceChange = null;
    let onManagePlugins = null;
    let onChatBarPluginsChanged = null;
    let onChatBarResult = null;
    let onSystemNotification = null;
    let preferences = {
        version: 1,
        plugins: {},
        removedBundledPlugins: [],
        additionalRegistryPlugins: []
    };
    let preferencesWarning = "";
    let records = [];
    let isInitialized = false;
    let isLoading = false;
    let isImporting = false;
    let isRemovingPlugin = false;
    let reloadQueued = false;
    let registeredPluginIds = new Set();
    let selectedPluginId = "";
    let activeChatBarPluginId = "";
    const instances = new Map();

    function isRecord(value) {
        return value !== null && typeof value === "object" && !Array.isArray(value);
    }

    function setManagerStatus(message, isError) {
        statusElement.textContent = message;
        statusElement.classList.toggle("is-error", Boolean(isError));
    }

    function setComposerStatus(message, isError) {
        composerStatusElement.textContent = message;
        composerStatusElement.classList.toggle("is-error", Boolean(isError));
        composerStatusElement.hidden = !message;
    }

    function getChatBarModelOptions(record) {
        return record && record.manifest && record.manifest.chatBar &&
            Array.isArray(record.manifest.chatBar.models)
            ? record.manifest.chatBar.models
            : [];
    }

    function getSelectedModel(record) {
        const models = getChatBarModelOptions(record);
        const savedModelId = getPluginPreferences(record.id).modelId;
        return models.find((model) => model.id === savedModelId && model.chatSupported) ||
            models.find((model) => model.chatSupported) ||
            null;
    }

    function closeModelPicker() {
        if (!modelPickerElement) return;
        const menu = modelPickerElement.querySelector(".composer-model-menu");
        const button = modelPickerElement.querySelector(".composer-model-trigger");
        if (menu) menu.hidden = true;
        if (button) button.setAttribute("aria-expanded", "false");
    }

    function renderModelPicker() {
        if (!modelPickerElement) return;
        modelPickerElement.replaceChildren();

        const record = records.find((item) => item.id === activeChatBarPluginId);
        const models = getChatBarModelOptions(record);
        if (!record || !getPluginPreferences(record.id).enabled || models.length === 0) {
            modelPickerElement.hidden = true;
            return;
        }

        const selected = getSelectedModel(record);
        const wrapper = document.createElement("div");
        wrapper.className = "composer-model-picker";

        const trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "composer-model-trigger";
        trigger.setAttribute("aria-haspopup", "listbox");
        trigger.setAttribute("aria-expanded", "false");
        trigger.setAttribute("aria-label", selected
            ? `Gemini model: ${selected.name}. Choose a model.`
            : "Choose a Gemini model");
        trigger.textContent = selected ? selected.name : "Choose model";

        const menu = document.createElement("div");
        menu.className = "composer-model-menu";
        menu.setAttribute("role", "listbox");
        menu.setAttribute("aria-label", "Gemini models");
        menu.hidden = true;

        const chatHeading = document.createElement("p");
        chatHeading.className = "composer-model-group";
        chatHeading.textContent = "Text response models";
        menu.appendChild(chatHeading);

        models.filter((model) => model.chatSupported).forEach((model) => {
            const option = document.createElement("button");
            option.type = "button";
            option.className = "composer-model-option";
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", String(Boolean(selected && model.id === selected.id)));
            option.textContent = model.name;
            option.title = `${model.name} · ${model.id}`;
            option.addEventListener("click", () => {
                const previous = getPluginPreferences(record.id);
                preferences.plugins[record.id] = { ...previous, modelId: model.id };
                if (!savePreferences()) {
                    preferences.plugins[record.id] = previous;
                    return;
                }
                renderModelPicker();
                setComposerStatus(`${model.name} selected for ${record.manifest.chatBar.label}.`, false);
                const nextTrigger = modelPickerElement.querySelector(".composer-model-trigger");
                if (nextTrigger) nextTrigger.focus();
            });
            menu.appendChild(option);
        });

        const otherModels = models.filter((model) => !model.chatSupported);
        if (otherModels.length > 0) {
            const otherHeading = document.createElement("p");
            otherHeading.className = "composer-model-group";
            otherHeading.textContent = "Other model APIs (not chat responses)";
            menu.appendChild(otherHeading);
            otherModels.forEach((model) => {
                const option = document.createElement("button");
                option.type = "button";
                option.className = "composer-model-option is-unavailable";
                option.disabled = true;
                option.setAttribute("role", "option");
                option.setAttribute("aria-disabled", "true");
                option.textContent = `${model.name} · ${model.category}`;
                option.title = `Requires a separate ${model.api} workflow.`;
                menu.appendChild(option);
            });
        }

        trigger.addEventListener("click", () => {
            const opening = menu.hidden;
            closeModelPicker();
            menu.hidden = !opening;
            trigger.setAttribute("aria-expanded", String(opening));
        });
        wrapper.append(trigger, menu);
        modelPickerElement.appendChild(wrapper);
        modelPickerElement.hidden = false;
    }

    function getAvailablePlugins() {
        return records.map((record) => ({
            id: record.id,
            name: record.manifest ? record.manifest.name : record.id,
            description: record.manifest ? record.manifest.description : "",
            available: !record.error,
            enabled: !record.error && getPluginPreferences(record.id).enabled
        }));
    }

    function getChatBarPlugins() {
        if (!isInitialized || isLoading) return null;
        return records
            .filter((record) =>
                record.manifest && record.manifest.chatBar && record.manifest.chatBar.enabled
            )
            .map((record) => ({
                id: record.id,
                name: record.manifest.name,
                label: record.manifest.chatBar.label,
                showInChatBar: getPluginPreferences(record.id).showInChatBar
            }));
    }

    function setChatBarPluginVisibility(pluginId, showInChatBar) {
        const record = records.find((item) => item.id === pluginId);
        if (!record || !record.manifest || !record.manifest.chatBar ||
            !record.manifest.chatBar.enabled || typeof showInChatBar !== "boolean") {
            return false;
        }

        const previous = getPluginPreferences(pluginId);
        preferences.plugins[pluginId] = { ...previous, showInChatBar };
        if (!savePreferences()) {
            preferences.plugins[pluginId] = previous;
            return false;
        }

        renderChatBarButtons();
        return true;
    }

    function getChatBarSubmissionState(requestedPluginId) {
        const pluginId = requestedPluginId || activeChatBarPluginId;
        const record = records.find((item) => item.id === pluginId);
        if (!pluginId || !record || record.error || !record.manifest.chatBar ||
            !record.manifest.chatBar.enabled) {
            return { pluginId: "", available: false, enabled: false, ready: false, pending: false };
        }

        const instance = instances.get(pluginId);
        const preferences = getPluginPreferences(pluginId);
        return {
            pluginId,
            available: true,
            enabled: preferences.enabled,
            contextGranted: preferences.grants.includes("conversation-context"),
            acceptsFiles: record.manifest.chatBar.acceptsFiles === true,
            acceptsComposerFiles: record.manifest.chatBar.acceptsComposerFiles === true,
            modelId: getSelectedModel(record) ? getSelectedModel(record).id : "",
            ready: Boolean(instance && instance.ready),
            pending: Boolean(instance && instance.pendingChatBarRequestId),
            label: record.manifest.chatBar.label
        };
    }

    async function getPluginPromptBundles(pluginIds) {
        if (!Array.isArray(pluginIds)) {
            throw new Error("Plugin references must be a list.");
        }
        const uniqueIds = Array.from(new Set(pluginIds));
        if (uniqueIds.length > 10 || uniqueIds.some((id) => !PLUGIN_ID_PATTERN.test(id))) {
            throw new Error("Choose no more than 10 valid plugin references for the prompt.");
        }

        const bundles = [];
        let totalBytes = 0;
        for (const id of uniqueIds) {
            const record = records.find((item) => item.id === id);
            if (!record || record.error || !record.manifest) {
                throw new Error(`The referenced plugin "${id}" is unavailable. Reload plugins and try again.`);
            }

            let files;
            if (record.imported) {
                files = await readImportedPluginFiles(id);
            } else {
                const assetPaths = Array.from(new Set([
                    "manifest.json",
                    record.manifest.entry,
                    ...(record.manifest.assets || [])
                ]));
                files = [];
                for (const path of assetPaths) {
                    if (path === "manifest.json") {
                        files.push({
                            path,
                            blob: new Blob([JSON.stringify(record.manifest, null, 2)], {
                                type: "application/json"
                            })
                        });
                        continue;
                    }

                    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
                    const url = new URL(
                        `plugins/${encodeURIComponent(id)}/${encodedPath}`,
                        document.baseURI
                    );
                    const response = await fetch(url.href, { cache: "no-cache" });
                    if (!response.ok) {
                        throw new Error(`Could not read ${id}/${path} (HTTP ${response.status}).`);
                    }
                    files.push({ path, blob: await response.blob() });
                }
            }

            const packagedFiles = [];
            for (const file of files) {
                totalBytes += file.blob.size;
                if (totalBytes > 10 * 1024 * 1024) {
                    throw new Error("Referenced plugin source exceeds the 10 MB prompt limit.");
                }
                const extension = file.path.split(".").pop().toLowerCase();
                if (/^(?:html?|css|js|mjs|json|md|txt|csv|xml|svg|ya?ml)$/.test(extension)) {
                    packagedFiles.push({
                        path: file.path,
                        encoding: "utf-8",
                        content: await file.blob.text()
                    });
                } else {
                    packagedFiles.push({
                        path: file.path,
                        encoding: "data-url",
                        content: await readBlobAsDataUrl(file.blob, getImportedMimeType(file))
                    });
                }
            }
            bundles.push({
                id,
                name: record.manifest.name,
                version: record.manifest.version,
                manifest: record.manifest,
                files: packagedFiles
            });
        }

        return bundles;
    }

    function updateChatBarButtonStates() {
        if (!chatBarElement) return;
        chatBarElement.querySelectorAll("[data-plugin-id]").forEach((button) => {
            const isActive = button.dataset.pluginId === activeChatBarPluginId;
            button.setAttribute("aria-pressed", String(isActive));
            button.classList.toggle("is-active", isActive);
        });
    }

    function createChatBarIcon(name) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.6");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");

        CHATBAR_ICON_PATHS[name].forEach((pathData) => {
            const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
            path.setAttribute("d", pathData);
            svg.appendChild(path);
        });
        return svg;
    }

    function setChatBarMode(pluginId, statusMessage, isError, shouldFocus) {
        const previousId = activeChatBarPluginId;
        if (previousId && previousId !== pluginId) {
            const previousInstance = instances.get(previousId);
            if (previousInstance && previousInstance.pendingChatBarRequestId) {
                cancelPendingChatBarRequest(
                    previousInstance,
                    "The plugin request was cancelled because the chat-bar plugin changed."
                );
            }
        }

        activeChatBarPluginId = pluginId;
        const record = records.find((item) => item.id === pluginId);
        if (record && record.manifest && record.manifest.chatBar) {
            messageInput.placeholder = record.manifest.chatBar.placeholder;
            messageInput.setAttribute("aria-label", `${record.manifest.chatBar.label} input`);
            sendButton.title = `Send to ${record.manifest.chatBar.label}`;
            sendButton.setAttribute("aria-label", `Send to ${record.manifest.chatBar.label}`);
        } else {
            messageInput.placeholder = defaultComposerPlaceholder;
            messageInput.setAttribute("aria-label", "Message input");
            sendButton.title = "Send message";
            sendButton.setAttribute("aria-label", "Send message");
        }

        updateChatBarButtonStates();
        renderModelPicker();
        setComposerStatus(statusMessage || "", isError);
        if (shouldFocus) {
            messageInput.focus();
        }
    }

    function renderChatBarButtons() {
        if (!chatBarElement) return;

        const availableRecords = records.filter((record) =>
            !record.error && record.manifest && record.manifest.chatBar &&
            record.manifest.chatBar.enabled &&
            getPluginPreferences(record.id).enabled &&
            getPluginPreferences(record.id).showInChatBar
        );
        if (activeChatBarPluginId &&
            !availableRecords.some((record) => record.id === activeChatBarPluginId)) {
            const selectedPlugin = records.find((record) => record.id === activeChatBarPluginId);
            const hiddenFromChatBar = selectedPlugin &&
                getPluginPreferences(selectedPlugin.id).showInChatBar === false;
            setChatBarMode(
                "",
                hiddenFromChatBar
                    ? "The selected plugin was hidden from the chat bar."
                    : "The selected plugin is no longer enabled.",
                !hiddenFromChatBar,
                false
            );
        }

        chatBarElement.replaceChildren();
        availableRecords.forEach((record) => {
            const config = record.manifest.chatBar;
            const button = document.createElement("button");
            button.type = "button";
            button.className = "composer-plugin-btn";
            button.dataset.pluginId = record.id;
            button.title = config.acceptsComposerFiles === true
                ? `Use ${config.label}; attached composer files will be sent to this plugin`
                : `Use ${config.label} in the chat bar`;
            button.setAttribute("aria-label", `Use ${config.label}`);
            button.setAttribute("aria-pressed", "false");
            button.appendChild(createChatBarIcon(config.icon));
            button.addEventListener("click", () => {
                const nextId = activeChatBarPluginId === record.id ? "" : record.id;
                const status = nextId
                    ? `${config.label} selected. Enter an idea and press Send.` +
                        (config.acceptsComposerFiles === true
                            ? " Files attached to this message will be sent to the plugin."
                            : "")
                    : "";
                setChatBarMode(nextId, status, false, true);
            });
            chatBarElement.appendChild(button);
        });
        chatBarElement.hidden = availableRecords.length === 0;
        updateChatBarButtonStates();
    }

    function setRecordStatus(record, message, isError) {
        if (record.statusElement) {
            record.statusElement.textContent = message;
            record.statusElement.classList.toggle("is-error", Boolean(isError));
        }

        updateNavigationEntry(record);
        if (selectedPluginId !== record.id) {
            return;
        }

        workspaceStatusElement.textContent = message;
        workspaceStatusElement.classList.toggle("is-error", Boolean(isError));
        if (isError) {
            showWorkspaceNotice(message, true);
        } else if (!getPluginPreferences(record.id).enabled) {
            workspaceFrameHost.hidden = true;
            showWorkspaceNotice("This plugin is disabled. Review its permissions in Manage plugins to enable it.", true);
        } else if (message === "Starting..." || message === "Running.") {
            workspaceNoticeElement.hidden = true;
            workspaceFrameHost.hidden = false;
        }
    }

    function showWorkspaceNotice(message, showManagePlugins) {
        workspaceFrameHost.hidden = true;
        workspaceNoticeTextElement.textContent = message;
        workspaceNoticeManageButton.hidden = !showManagePlugins;
        workspaceNoticeElement.hidden = false;
    }

    function getNavigationState(record) {
        if (record.error) {
            return "Unavailable";
        }
        return getPluginPreferences(record.id).enabled ? "Enabled" : "Not enabled";
    }

    function updateNavigationEntry(record) {
        if (!record.navigationStatusElement) {
            return;
        }
        record.navigationStatusElement.textContent = getNavigationState(record);
        const enabled = !record.error && getPluginPreferences(record.id).enabled;
        if (record.navigationToggleElement) {
            record.navigationToggleElement.setAttribute("aria-checked", String(enabled));
            record.navigationToggleElement.disabled = Boolean(record.error);
            record.navigationToggleElement.title = record.error
                ? "This plugin is unavailable."
                : `${enabled ? "Disable" : "Enable"} ${record.manifest ? record.manifest.name : record.id}`;
        }
        if (record.navigationItemElement) {
            record.navigationItemElement.classList.toggle(
                "is-current",
                selectedPluginId === record.id
            );
        }
        if (record.navigationButton) {
            if (selectedPluginId === record.id) {
                record.navigationButton.setAttribute("aria-current", "page");
            } else {
                record.navigationButton.removeAttribute("aria-current");
            }
        }
    }

    function setPluginNavigationMessage(message, isLoading) {
        navigationElement.replaceChildren();
        const status = document.createElement("p");
        status.className = "plugin-nav-empty";
        status.setAttribute("role", "status");
        status.textContent = message;
        navigationElement.appendChild(status);
        navigationElement.setAttribute("aria-busy", String(Boolean(isLoading)));
    }

    function renderPluginNavigation() {
        navigationElement.replaceChildren();
        navigationElement.setAttribute("aria-busy", "false");
        if (records.length === 0) {
            setPluginNavigationMessage("No plugins are installed.", false);
            return;
        }

        records.forEach((record) => {
            const item = document.createElement("div");
            item.className = "plugin-nav-item";

            const openButton = document.createElement("button");
            openButton.type = "button";
            openButton.className = "plugin-nav-open";

            const copy = document.createElement("span");
            copy.className = "plugin-nav-copy";

            const name = document.createElement("span");
            name.className = "plugin-nav-name";
            name.textContent = record.manifest ? record.manifest.name : record.id;

            const description = document.createElement("span");
            description.className = "plugin-nav-status";
            description.textContent = record.manifest
                ? record.manifest.description
                : "This plugin could not be loaded.";

            const status = document.createElement("span");
            status.className = "plugin-nav-state";

            copy.append(name, description, status);
            openButton.appendChild(copy);
            openButton.addEventListener("click", () => openPlugin(record.id));

            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "plugin-nav-toggle";
            toggle.setAttribute("role", "switch");
            toggle.setAttribute("aria-label", record.manifest
                ? record.manifest.name
                : `Enable ${record.id}`);
            toggle.disabled = Boolean(record.error);
            toggle.addEventListener("click", (event) => {
                event.stopPropagation();
                const wasEnabled = getPluginPreferences(record.id).enabled;
                const missingPermission = !wasEnabled && record.manifest &&
                    record.manifest.permissions.some((permission) =>
                        !record.permissionInputs.some((input) =>
                            input.value === permission && input.checked
                        )
                    );
                togglePlugin(record);
                if (missingPermission && !getPluginPreferences(record.id).enabled) {
                    onManagePlugins();
                }
            });

            item.append(openButton, toggle);
            navigationElement.appendChild(item);

            record.navigationItemElement = item;
            record.navigationButton = openButton;
            record.navigationToggleElement = toggle;
            record.navigationStatusElement = status;
            updateNavigationEntry(record);
        });
    }

    function readPreferences() {
        let raw;
        try {
            raw = window.localStorage.getItem(PREFERENCES_KEY);
        } catch (error) {
            throw new Error(`Browser storage is unavailable: ${error.message}`);
        }

        if (!raw) {
            return {
                version: 1,
                plugins: {},
                removedBundledPlugins: [],
                additionalRegistryPlugins: []
            };
        }

        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch (error) {
            throw new Error(`Saved plugin settings are invalid JSON: ${error.message}`);
        }

        if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.plugins)) {
            throw new Error("Saved plugin settings use an unsupported format. Plugins are starting disabled.");
        }

        const removedBundledPlugins = parsed.removedBundledPlugins === undefined
            ? []
            : parsed.removedBundledPlugins;
        if (!Array.isArray(removedBundledPlugins) ||
            removedBundledPlugins.some((id) => typeof id !== "string" || !PLUGIN_ID_PATTERN.test(id))) {
            throw new Error("Saved removed-plugin settings are malformed. Bundled plugins are starting normally.");
        }

        const additionalRegistryPlugins = parsed.additionalRegistryPlugins === undefined
            ? []
            : parsed.additionalRegistryPlugins;
        if (!Array.isArray(additionalRegistryPlugins) ||
            additionalRegistryPlugins.some((id) => typeof id !== "string" || !PLUGIN_ID_PATTERN.test(id))) {
            throw new Error("Saved additional registry settings are malformed. Upload a valid registry.json to restore them.");
        }

        const normalized = {
            version: 1,
            plugins: {},
            removedBundledPlugins: Array.from(new Set(removedBundledPlugins)),
            additionalRegistryPlugins: Array.from(new Set(additionalRegistryPlugins))
        };
        for (const [id, settings] of Object.entries(parsed.plugins)) {
            if (!PLUGIN_ID_PATTERN.test(id) || !isRecord(settings) ||
                typeof settings.enabled !== "boolean" || !Array.isArray(settings.grants) ||
                settings.grants.some((permission) => typeof permission !== "string")) {
                throw new Error("Saved plugin settings are malformed. Plugins are starting disabled.");
            }

            normalized.plugins[id] = {
                enabled: settings.enabled,
                grants: Array.from(new Set(settings.grants.filter((permission) =>
                    Object.prototype.hasOwnProperty.call(SUPPORTED_PERMISSIONS, permission)
                ))),
                networkOrigins: Array.isArray(settings.networkOrigins)
                    ? Array.from(new Set(settings.networkOrigins.filter(isAllowedNetworkOrigin)))
                        .slice(0, MAX_NETWORK_ORIGINS)
                    : [],
                ...(typeof settings.modelId === "string" &&
                    /^[a-z][a-z0-9.-]{1,127}$/.test(settings.modelId)
                    ? { modelId: settings.modelId }
                    : {}),
                showInChatBar: settings.showInChatBar !== false
            };
        }

        return normalized;
    }

    function savePreferences() {
        try {
            window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
            preferencesWarning = "";
            return true;
        } catch (error) {
            setManagerStatus(`Could not save plugin settings: ${error.message}`, true);
            return false;
        }
    }

    function getPluginPreferences(id) {
        return preferences.plugins[id] || {
            enabled: false,
            grants: [],
            networkOrigins: [],
            showInChatBar: true
        };
    }

    function updateRestoreControl() {
        if (!restoreBundledButton) {
            return;
        }
        restoreBundledButton.hidden = preferences.removedBundledPlugins.length === 0;
        restoreBundledButton.disabled = isLoading || isImporting || isRemovingPlugin;
    }

    function updateRegistryUploadControl() {
        if (registryUploadButton) {
            registryUploadButton.disabled = isLoading || isImporting || isRemovingPlugin;
        }
    }

    function validateRegistry(registry) {
        if (!isRecord(registry) || registry.schemaVersion !== 1 ||
            !Array.isArray(registry.plugins) || registry.plugins.length > MAX_REGISTERED_PLUGINS) {
            throw new Error(`The registry must contain a version 1 schema and up to ${MAX_REGISTERED_PLUGINS} plugin IDs.`);
        }

        const seen = new Set();
        for (const id of registry.plugins) {
            if (typeof id !== "string" || !PLUGIN_ID_PATTERN.test(id) || seen.has(id)) {
                throw new Error("The registry contains an invalid or duplicate plugin ID.");
            }
            seen.add(id);
        }
    }

    function isSafePluginAssetPath(path) {
        return typeof path === "string" && path.length > 0 && path.length <= 512 &&
            !path.startsWith("/") && !path.includes("\\") && !path.includes("\0") &&
            !/^[a-z][a-z0-9+.-]*:/i.test(path) &&
            path.split("/").every((part) => part && part !== "." && part !== "..");
    }

    async function readPluginRegistry() {
        const response = await fetch("plugins/registry.json", { cache: "no-cache" });
        if (!response.ok) {
            throw new Error(`Registry request failed with HTTP ${response.status}.`);
        }
        const registry = await response.json();
        validateRegistry(registry);
        return registry;
    }

    function getConfiguredPluginRegistry(registry) {
        const plugins = Array.from(new Set([
            ...registry.plugins,
            ...preferences.additionalRegistryPlugins
        ])).filter((id) => !preferences.removedBundledPlugins.includes(id));
        const configuredRegistry = { schemaVersion: registry.schemaVersion, plugins };
        validateRegistry(configuredRegistry);
        return configuredRegistry;
    }

    function buildBrowserPluginRegistry(bundledRegistry, importedPackages, additionalId) {
        const plugins = bundledRegistry.plugins.slice();
        const seen = new Set(plugins);
        importedPackages.forEach((plugin) => {
            if (!isRecord(plugin) || typeof plugin.id !== "string" ||
                !PLUGIN_ID_PATTERN.test(plugin.id) || seen.has(plugin.id)) {
                return;
            }
            plugins.push(plugin.id);
            seen.add(plugin.id);
        });
        if (additionalId && !seen.has(additionalId)) {
            plugins.push(additionalId);
        }

        const registry = { schemaVersion: 1, plugins };
        validateRegistry(registry);
        return registry;
    }

    function createBrowserRegistryRecord(registry, previousRecord) {
        const now = Date.now();
        return {
            id: "current",
            fileName: "registry.json",
            storagePath: "plugins/registry.json",
            schemaVersion: registry.schemaVersion,
            plugins: registry.plugins.slice(),
            json: `${JSON.stringify(registry, null, 2)}\n`,
            createdAt: previousRecord && previousRecord.createdAt || now,
            updatedAt: now
        };
    }

    async function synchronizeBrowserPluginRegistry(bundledRegistry, importedPackages) {
        const registry = buildBrowserPluginRegistry(bundledRegistry, importedPackages);
        const database = await openImportedPluginDatabase();
        return new Promise((resolve, reject) => {
            const transaction = database.transaction("registry", "readwrite");
            const store = transaction.objectStore("registry");
            const request = store.get("current");
            transaction.oncomplete = () => {
                database.close();
                resolve();
            };
            transaction.onerror = () => {
                database.close();
                reject(new Error(`Could not update browser registry.json: ${transaction.error.message}`));
            };
            transaction.onabort = () => {
                database.close();
                reject(new Error(`Could not update browser registry.json: ${transaction.error.message}`));
            };
            request.onsuccess = () => {
                const record = createBrowserRegistryRecord(registry, request.result);
                if (!request.result || request.result.json !== record.json) {
                    store.put(record);
                }
            };
        });
    }

    function isAllowedNetworkOrigin(origin) {
        if (typeof origin !== "string" || origin.length > MAX_NETWORK_ORIGIN_LENGTH) {
            return false;
        }

        let url;
        try {
            url = new URL(origin);
        } catch (error) {
            if (error instanceof TypeError) {
                return false;
            }
            throw error;
        }

        return url.protocol === "https:" &&
            !origin.includes("*") &&
            url.origin === origin &&
            url.username === "" &&
            url.password === "" &&
            url.pathname === "/" &&
            url.search === "" &&
            url.hash === "";
    }

    function validateManifest(manifest, expectedId) {
        const allowedKeys = new Set([
            "id", "name", "version", "apiVersion", "type", "description", "entry",
            "permissions", "networkOrigins", "chatBar", "assets"
        ]);
        if (!isRecord(manifest) || Object.keys(manifest).some((key) => !allowedKeys.has(key))) {
            throw new Error("The manifest has an invalid shape or unsupported fields.");
        }

        if (manifest.id !== expectedId ||
            typeof manifest.name !== "string" || manifest.name.length < 1 || manifest.name.length > 64 ||
            typeof manifest.description !== "string" || manifest.description.length > 240 ||
            typeof manifest.version !== "string" || !/^\d+\.\d+\.\d+$/.test(manifest.version) ||
            manifest.apiVersion !== API_VERSION || manifest.type !== "ui" ||
            manifest.entry !== "index.html" || !Array.isArray(manifest.permissions) ||
            manifest.permissions.length > 4) {
            throw new Error("The manifest does not match the supported plugin contract.");
        }

        const uniquePermissions = new Set();
        for (const permission of manifest.permissions) {
            if (typeof permission !== "string" ||
                !Object.prototype.hasOwnProperty.call(SUPPORTED_PERMISSIONS, permission) ||
                uniquePermissions.has(permission)) {
                throw new Error(
                    `Unsupported or duplicate permission "${permission}". ` +
                    `Plugin API v1 supports only: ${Object.keys(SUPPORTED_PERMISSIONS).join(", ")}. ` +
                    "Network access is limited to declared HTTPS origins and explicit user approval."
                );
            }
            uniquePermissions.add(permission);
        }

        if (uniquePermissions.has("network")) {
            if (!Array.isArray(manifest.networkOrigins) ||
                manifest.networkOrigins.length < 1 ||
                manifest.networkOrigins.length > MAX_NETWORK_ORIGINS ||
                new Set(manifest.networkOrigins).size !== manifest.networkOrigins.length ||
                manifest.networkOrigins.some((origin) => !isAllowedNetworkOrigin(origin))) {
                throw new Error(
                    `The network permission requires 1-${MAX_NETWORK_ORIGINS} unique, exact HTTPS origins in networkOrigins.`
                );
            }
        } else if (manifest.networkOrigins !== undefined) {
            throw new Error('Declare "networkOrigins" only when requesting the "network" permission.');
        }

        if (manifest.chatBar !== undefined) {
            const chatBar = manifest.chatBar;
            const chatBarKeys = new Set([
                "enabled", "label", "icon", "placeholder", "acceptsFiles",
                "acceptsComposerFiles", "models"
            ]);
            if (!isRecord(chatBar) || Object.keys(chatBar).some((key) => !chatBarKeys.has(key)) ||
                typeof chatBar.enabled !== "boolean" ||
                typeof chatBar.label !== "string" || chatBar.label.length < 1 || chatBar.label.length > 32 ||
                !Object.prototype.hasOwnProperty.call(CHATBAR_ICON_PATHS, chatBar.icon) ||
                typeof chatBar.placeholder !== "string" ||
                chatBar.placeholder.length < 1 || chatBar.placeholder.length > 120 ||
                (chatBar.acceptsFiles !== undefined && typeof chatBar.acceptsFiles !== "boolean") ||
                (chatBar.acceptsComposerFiles !== undefined &&
                    typeof chatBar.acceptsComposerFiles !== "boolean")) {
                throw new Error("The manifest contains invalid chat-bar metadata.");
            }
            if (chatBar.models !== undefined) {
                if (!Array.isArray(chatBar.models) || chatBar.models.length < 1 ||
                    chatBar.models.length > 50) {
                    throw new Error("Chat-bar model options must contain 1-50 entries.");
                }
                const modelIds = new Set();
                chatBar.models.forEach((model) => {
                    if (!isRecord(model) ||
                        Object.keys(model).some((key) =>
                            !["id", "name", "category", "api", "chatSupported"].includes(key)
                        ) ||
                        typeof model.id !== "string" ||
                        !/^[a-z][a-z0-9.-]{1,127}$/.test(model.id) ||
                        typeof model.name !== "string" || model.name.length < 1 || model.name.length > 64 ||
                        typeof model.category !== "string" || model.category.length < 1 || model.category.length > 48 ||
                        typeof model.api !== "string" || model.api.length < 1 || model.api.length > 48 ||
                        typeof model.chatSupported !== "boolean" || modelIds.has(model.id)) {
                        throw new Error("A chat-bar model option is invalid or duplicated.");
                    }
                    modelIds.add(model.id);
                });
                if (!chatBar.models.some((model) => model.chatSupported)) {
                    throw new Error("Chat-bar model options must include a text-response model.");
                }
            }
        }

        if (manifest.assets !== undefined) {
            if (!Array.isArray(manifest.assets) || manifest.assets.length >= MAX_IMPORTED_FILES ||
                new Set(manifest.assets).size !== manifest.assets.length ||
                manifest.assets.some((path) => !isSafePluginAssetPath(path))) {
                throw new Error("The manifest contains an invalid local asset list.");
            }
        }
    }

    function openImportedPluginDatabase() {
        if (!window.indexedDB) {
            throw new Error("This browser does not support local plugin storage.");
        }

        return new Promise((resolve, reject) => {
            const request = window.indexedDB.open(IMPORT_DATABASE_NAME, IMPORT_DATABASE_VERSION);
            let blocked = false;

            request.onupgradeneeded = () => {
                const database = request.result;
                if (!database.objectStoreNames.contains("plugins")) {
                    database.createObjectStore("plugins", { keyPath: "id" });
                }
                if (!database.objectStoreNames.contains("files")) {
                    const files = database.createObjectStore("files", { keyPath: "key" });
                    files.createIndex("byPluginId", "pluginId", { unique: false });
                }
                if (!database.objectStoreNames.contains("registry")) {
                    database.createObjectStore("registry", { keyPath: "id" });
                }
            };
            request.onblocked = () => {
                blocked = true;
                reject(new Error("Close other app tabs to finish opening local plugin storage."));
            };
            request.onerror = () => {
                reject(new Error(`Local plugin storage failed: ${request.error.message}`));
            };
            request.onsuccess = () => {
                if (blocked) {
                    request.result.close();
                    return;
                }
                resolve(request.result);
            };
        });
    }

    async function readImportedPluginPackages() {
        const database = await openImportedPluginDatabase();
        return new Promise((resolve, reject) => {
            const transaction = database.transaction("plugins", "readonly");
            const request = transaction.objectStore("plugins").getAll();
            request.onsuccess = () => {
                database.close();
                resolve(request.result || []);
            };
            request.onerror = () => {
                database.close();
                reject(new Error(`Imported plugin list failed: ${request.error.message}`));
            };
            transaction.onabort = () => {
                database.close();
                reject(new Error(`Imported plugin list failed: ${transaction.error.message}`));
            };
        });
    }

    async function readImportedPluginFiles(id) {
        const database = await openImportedPluginDatabase();
        return new Promise((resolve, reject) => {
            const transaction = database.transaction("files", "readonly");
            const request = transaction.objectStore("files").index("byPluginId").getAll(id);
            request.onsuccess = () => {
                database.close();
                resolve(request.result || []);
            };
            request.onerror = () => {
                database.close();
                reject(new Error(`Imported plugin files failed: ${request.error.message}`));
            };
            transaction.onabort = () => {
                database.close();
                reject(new Error(`Imported plugin files failed: ${transaction.error.message}`));
            };
        });
    }

    async function storeImportedPluginPackage(manifest, files, registry, sourceFolder) {
        const database = await openImportedPluginDatabase();
        return new Promise((resolve, reject) => {
            const transaction = database.transaction(["plugins", "files", "registry"], "readwrite");
            const fileStore = transaction.objectStore("files");
            const registryStore = transaction.objectStore("registry");
            transaction.oncomplete = () => {
                database.close();
                resolve();
            };
            transaction.onerror = () => {
                database.close();
                reject(new Error(`Could not save this plugin folder: ${transaction.error.message}`));
            };
            transaction.onabort = () => {
                database.close();
                reject(new Error(`Could not save this plugin folder: ${transaction.error.message}`));
            };

            try {
                const now = Date.now();
                const totalBytes = files.reduce((total, item) => total + item.file.size, 0);
                transaction.objectStore("plugins").add({
                    id: manifest.id,
                    manifest,
                    sourceFolder,
                    importedAt: now,
                    updatedAt: now,
                    fileCount: files.length,
                    totalBytes,
                    storageBackend: "IndexedDB"
                });
                files.forEach(({ path, file }) => {
                    fileStore.add({
                        key: `${manifest.id}/${path}`,
                        pluginId: manifest.id,
                        path,
                        size: file.size,
                        type: file.type || "application/octet-stream",
                        lastModified: file.lastModified || 0,
                        importedAt: now,
                        blob: file
                    });
                });
                const registryRequest = registryStore.get("current");
                registryRequest.onsuccess = () => {
                    registryStore.put(createBrowserRegistryRecord(registry, registryRequest.result));
                };
            } catch (error) {
                transaction.abort();
                database.close();
                reject(new Error(`Could not save this plugin folder: ${error.message}`));
            }
        });
    }

    async function removeImportedPluginPackage(id) {
        const database = await openImportedPluginDatabase();
        return new Promise((resolve, reject) => {
            const transaction = database.transaction(["plugins", "files", "registry"], "readwrite");
            const fileStore = transaction.objectStore("files");
            transaction.objectStore("plugins").delete(id);
            const request = fileStore.index("byPluginId").openKeyCursor(window.IDBKeyRange.only(id));
            request.onsuccess = () => {
                const cursor = request.result;
                if (cursor) {
                    fileStore.delete(cursor.primaryKey);
                    cursor.continue();
                }
            };
            const registryStore = transaction.objectStore("registry");
            const registryRequest = registryStore.get("current");
            registryRequest.onsuccess = () => {
                const previousRecord = registryRequest.result;
                if (!previousRecord || !Array.isArray(previousRecord.plugins)) return;
                const registry = {
                    schemaVersion: 1,
                    plugins: previousRecord.plugins.filter((pluginId) => pluginId !== id)
                };
                registryStore.put(createBrowserRegistryRecord(registry, previousRecord));
            };
            transaction.oncomplete = () => {
                database.close();
                resolve();
            };
            transaction.onerror = () => {
                database.close();
                reject(new Error(`Could not remove the failed import: ${transaction.error.message}`));
            };
            transaction.onabort = () => {
                database.close();
                reject(new Error(`Could not remove the failed import: ${transaction.error.message}`));
            };
        });
    }

    async function getStorageSummary() {
        const database = await openImportedPluginDatabase();
        return new Promise((resolve, reject) => {
            const transaction = database.transaction(["plugins", "registry"], "readonly");
            const pluginRequest = transaction.objectStore("plugins").getAll();
            const registryRequest = transaction.objectStore("registry").get("current");
            let packages = [];
            let registryRecord = null;
            pluginRequest.onsuccess = () => {
                packages = pluginRequest.result || [];
            };
            registryRequest.onsuccess = () => {
                registryRecord = registryRequest.result || null;
            };
            transaction.oncomplete = () => {
                database.close();
                const totalBytes = packages.reduce((total, plugin) =>
                    total + (plugin && Number.isFinite(plugin.totalBytes) ? plugin.totalBytes : 0), 0);
                const unknownSizeCount = packages.filter((plugin) =>
                    !plugin || !Number.isFinite(plugin.totalBytes)).length;
                const fileCount = packages.reduce((total, plugin) =>
                    total + (plugin && Number.isFinite(plugin.fileCount) ? plugin.fileCount : 0), 0);
                resolve({
                    databaseName: IMPORT_DATABASE_NAME,
                    importedPluginCount: packages.length,
                    importedFileCount: fileCount,
                    importedBytes: totalBytes,
                    packagesWithoutSizeMetadata: unknownSizeCount,
                    registeredPluginCount: registryRecord && Array.isArray(registryRecord.plugins)
                        ? registryRecord.plugins.length
                        : 0,
                    registryUpdatedAt: registryRecord ? registryRecord.updatedAt : null,
                    registryStoragePath: registryRecord ? registryRecord.storagePath : ""
                });
            };
            transaction.onerror = () => {
                database.close();
                reject(new Error(`Could not read browser storage details: ${transaction.error.message}`));
            };
            transaction.onabort = () => {
                database.close();
                reject(new Error(`Could not read browser storage details: ${transaction.error.message}`));
            };
        });
    }

    function resolveImportedAssetPath(reference, basePath) {
        const trimmed = reference.trim();
        if (!trimmed || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(trimmed)) {
            return null;
        }

        const match = trimmed.match(/^([^?#]*)([?#].*)?$/);
        let requestedPath = match[1];
        if (!requestedPath) return null;
        try {
            requestedPath = decodeURIComponent(requestedPath);
        } catch (error) {
            throw new Error(`A plugin asset has an invalid URL: ${reference}`);
        }
        if (requestedPath.includes("\\") || requestedPath.includes("\0")) {
            throw new Error(`A plugin asset has an unsafe URL: ${reference}`);
        }

        const pathParts = [];
        if (!requestedPath.startsWith("/")) {
            const baseDirectory = basePath.includes("/")
                ? basePath.slice(0, basePath.lastIndexOf("/") + 1)
                : "";
            baseDirectory.split("/").filter(Boolean).forEach((part) => pathParts.push(part));
        }
        requestedPath.replace(/^\/+/, "").split("/").forEach((part) => {
            if (!part || part === ".") return;
            if (part === "..") {
                if (pathParts.length === 0) {
                    throw new Error(`A plugin asset escapes its folder: ${reference}`);
                }
                pathParts.pop();
                return;
            }
            pathParts.push(part);
        });

        return {
            path: pathParts.join("/"),
            suffix: match[2] || ""
        };
    }

    function getImportedAssetUrl(reference, basePath, assetUrls) {
        const resolved = resolveImportedAssetPath(reference, basePath);
        if (!resolved) return reference;
        const assetUrl = assetUrls.get(resolved.path);
        if (!assetUrl) {
            throw new Error(`Plugin asset not found: ${resolved.path}`);
        }
        return `${assetUrl}${resolved.suffix}`;
    }

    function rewriteImportedCss(css, basePath, assetUrls) {
        const withUrlFunctions = css.replace(
            /url\(\s*(?:(["'])(.*?)\1|([^)]*?))\s*\)/gi,
            (match, quote, quotedValue, unquotedValue) => {
                const reference = (quotedValue || unquotedValue || "").trim();
                const rewritten = getImportedAssetUrl(reference, basePath, assetUrls);
                return `url("${rewritten.replace(/"/g, "%22")}")`;
            }
        );
        return withUrlFunctions.replace(
            /(@import\s+)(["'])([^"']+)\2/gi,
            (match, prefix, quote, reference) =>
                `${prefix}${quote}${getImportedAssetUrl(reference, basePath, assetUrls)}${quote}`
        );
    }

    function addDataSourcesToCsp(content) {
        const directives = content.split(";").map((directive) => directive.trim()).filter(Boolean);
        [
            "script-src",
            "script-src-elem",
            "style-src",
            "style-src-elem",
            "img-src",
            "font-src",
            "media-src"
        ].forEach((name) => {
            const index = directives.findIndex((directive) =>
                directive.split(/\s+/)[0].toLowerCase() === name
            );
            if (index === -1) {
                directives.push(`${name} data:`);
            } else if (!directives[index].split(/\s+/).includes("data:")) {
                directives[index] += " data:";
            }
        });
        return directives.join("; ");
    }

    function getImportedMimeType(file) {
        const type = file.blob.type.split(";")[0].trim();
        if (type && type !== "application/octet-stream") {
            return type;
        }

        const extension = file.path.includes(".") ? file.path.split(".").pop().toLowerCase() : "";
        const types = {
            aac: "audio/aac",
            avif: "image/avif",
            bmp: "image/bmp",
            eot: "application/vnd.ms-fontobject",
            css: "text/css",
            gif: "image/gif",
            htm: "text/html",
            html: "text/html",
            jpeg: "image/jpeg",
            jpg: "image/jpeg",
            js: "text/javascript",
            json: "application/json",
            mjs: "text/javascript",
            mp3: "audio/mpeg",
            mp4: "video/mp4",
            m4a: "audio/mp4",
            mov: "video/quicktime",
            ogv: "video/ogg",
            ogg: "audio/ogg",
            otf: "font/otf",
            png: "image/png",
            svg: "image/svg+xml",
            txt: "text/plain",
            ttf: "font/ttf",
            wav: "audio/wav",
            webm: "video/webm",
            webp: "image/webp",
            wasm: "application/wasm",
            woff: "font/woff",
            woff2: "font/woff2"
        };
        return types[extension] || "application/octet-stream";
    }

    function readBlobAsDataUrl(blob, mimeType) {
        const typedBlob = new Blob([blob], { type: mimeType });
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                if (typeof reader.result !== "string") {
                    reject(new Error("Could not encode an imported plugin asset."));
                    return;
                }
                resolve(reader.result);
            };
            reader.onerror = () => reject(reader.error || new Error("Could not read a plugin asset."));
            reader.onabort = () => reject(new Error("Reading a plugin asset was cancelled."));
            reader.readAsDataURL(typedBlob);
        });
    }

    async function createSandboxedPluginDocument(files, expectedPluginId, networkOrigins = []) {
        const fileByPath = new Map();
        const assetUrls = new Map();

        for (const file of files) {
            if (!isRecord(file) || (expectedPluginId && file.pluginId !== expectedPluginId) ||
                typeof file.path !== "string" || file.path.length > 512 ||
                file.path.split("/").some((part) =>
                    !part || part === "." || part === ".." ||
                    part.includes("\\") || part.includes("\0")
                ) || !(file.blob instanceof Blob) || fileByPath.has(file.path)) {
                throw new Error("Imported plugin storage contains an invalid file.");
            }

            fileByPath.set(file.path, file);
            assetUrls.set(file.path, await readBlobAsDataUrl(file.blob, getImportedMimeType(file)));
        }

        const entry = fileByPath.get("index.html");
        if (!entry) {
            throw new Error("The imported plugin entry file is missing.");
        }

        for (const file of files) {
            if (!file.path.toLowerCase().endsWith(".css")) continue;
            const css = await file.blob.text();
            const rewrittenCss = rewriteImportedCss(css, file.path, assetUrls);
            assetUrls.set(
                file.path,
                await readBlobAsDataUrl(
                    new Blob([rewrittenCss], { type: "text/css;charset=utf-8" }),
                    "text/css"
                )
            );
        }

        const html = await entry.blob.text();
        const pluginDocument = new DOMParser().parseFromString(html, "text/html");
        const cspMeta = Array.from(pluginDocument.querySelectorAll("meta[http-equiv]"))
            .find((meta) => meta.getAttribute("http-equiv").toLowerCase() === "content-security-policy");
        if (cspMeta) {
            cspMeta.setAttribute("content", addDataSourcesToCsp(cspMeta.getAttribute("content") || ""));
            pluginDocument.head.prepend(cspMeta);
        }
        const restrictiveCspMeta = pluginDocument.createElement("meta");
        restrictiveCspMeta.setAttribute("http-equiv", "Content-Security-Policy");
        const connectSource = networkOrigins.length > 0
            ? networkOrigins.join(" ")
            : "'none'";
        restrictiveCspMeta.setAttribute(
            "content",
            "default-src 'none'; script-src data:; style-src data: 'unsafe-inline'; " +
            "img-src data:; font-src data:; media-src data:; connect-src " + connectSource + "; " +
            "frame-src 'none'; child-src 'none'; worker-src 'none'; manifest-src 'none'; " +
            "object-src 'none'; base-uri 'none'; form-action 'none'"
        );
        pluginDocument.head.prepend(restrictiveCspMeta);
        pluginDocument.querySelectorAll("base").forEach((base) => base.remove());

        [
            ["script[src]", "src"],
            ["link[href]", "href"],
            ["img[src]", "src"],
            ["audio[src]", "src"],
            ["video[src]", "src"],
            ["video[poster]", "poster"],
            ["source[src]", "src"],
            ["track[src]", "src"],
            ["input[src]", "src"],
            ["object[data]", "data"],
            ["embed[src]", "src"]
        ].forEach(([selector, attribute]) => {
            pluginDocument.querySelectorAll(selector).forEach((element) => {
                element.setAttribute(
                    attribute,
                    getImportedAssetUrl(element.getAttribute(attribute), "index.html", assetUrls)
                );
            });
        });
        pluginDocument.querySelectorAll("[srcset]").forEach((element) => {
            const srcset = element.getAttribute("srcset");
            if (/^\s*data:/i.test(srcset)) return;
            const rewritten = srcset.split(",").map((candidate) => {
                const match = candidate.trim().match(/^(\S+)(\s+.*)?$/);
                return match
                    ? `${getImportedAssetUrl(match[1], "index.html", assetUrls)}${match[2] || ""}`
                    : candidate;
            });
            element.setAttribute("srcset", rewritten.join(", "));
        });
        pluginDocument.querySelectorAll("style").forEach((style) => {
            style.textContent = rewriteImportedCss(style.textContent, "index.html", assetUrls);
        });
        pluginDocument.querySelectorAll("[style]").forEach((element) => {
            element.setAttribute(
                "style",
                rewriteImportedCss(element.getAttribute("style"), "index.html", assetUrls)
            );
        });

        const formSubmitBridgeCode = [
            "(function () {",
            "  function isSubmitter(element) {",
            "    return element instanceof HTMLButtonElement",
            "      ? element.type === \"submit\"",
            "      : element instanceof HTMLInputElement && (element.type === \"submit\" || element.type === \"image\");",
            "  }",
            "  function dispatchSubmit(form, submitter) {",
            "    if (!form.noValidate && !(submitter && submitter.formNoValidate)) {",
            "      const valid = typeof form.reportValidity === \"function\" ? form.reportValidity() : form.checkValidity();",
            "      if (!valid) return;",
            "    }",
            "    const submitEvent = typeof SubmitEvent === \"function\"",
            "      ? new SubmitEvent(\"submit\", { bubbles: true, cancelable: true, submitter: submitter || null })",
            "      : new Event(\"submit\", { bubbles: true, cancelable: true });",
            "    form.dispatchEvent(submitEvent);",
            "  }",
            "  document.addEventListener(\"click\", function (event) {",
            "    const target = event.target;",
            "    if (!(target instanceof Element)) return;",
            "    const submitter = target.closest(\"button, input[type='submit'], input[type='image']\");",
            "    if (!isSubmitter(submitter) || submitter.disabled || !submitter.form) return;",
            "    event.preventDefault();",
            "    dispatchSubmit(submitter.form, submitter);",
            "  }, true);",
            "  document.addEventListener(\"keydown\", function (event) {",
            "    const target = event.target;",
            "    if (event.key !== \"Enter\" || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||",
            "        !(target instanceof HTMLInputElement) || !target.form ||",
            "        ![\"text\", \"search\", \"email\", \"url\", \"tel\", \"password\", \"number\"].includes(target.type)) return;",
            "    event.preventDefault();",
            "    const submitter = Array.from(target.form.elements).find((element) => isSubmitter(element) && !element.disabled) || null;",
            "    dispatchSubmit(target.form, submitter);",
            "  }, true);",
            "}());"
        ].join("\n");
        const formSubmitBridge = pluginDocument.createElement("script");
        formSubmitBridge.src = `data:text/javascript;base64,${btoa(formSubmitBridgeCode)}`;
        const firstPluginScript = pluginDocument.querySelector("script");
        if (firstPluginScript) {
            firstPluginScript.before(formSubmitBridge);
        } else {
            pluginDocument.head.append(formSubmitBridge);
        }

        const networkPermissionBridgeCode = [
            "(function () {",
            `  const channel = ${JSON.stringify(CHANNEL)};`,
            `  const pluginId = ${JSON.stringify(expectedPluginId)};`,
            "  let token = \"\";",
            "  const queuedOrigins = new Set();",
            "  function report(origin) {",
            "    if (!token) {",
            "      if (queuedOrigins.size < 10) queuedOrigins.add(origin);",
            "      return;",
            "    }",
            "    window.parent.postMessage({",
            "      channel, type: \"plugin:network:blocked\", pluginId, apiVersion: 1, token, origin",
            "    }, \"*\");",
            "  }",
            "  window.addEventListener(\"message\", function (event) {",
            "    const data = event.data;",
            "    if (event.source !== window.parent || !data || data.channel !== channel ||",
            "        data.pluginId !== pluginId || data.type !== \"host:connect\" ||",
            "        data.apiVersion !== 1 || typeof data.token !== \"string\" || !/^[a-f0-9]{48}$/.test(data.token)) return;",
            "    token = data.token;",
            "    queuedOrigins.forEach(report);",
            "    queuedOrigins.clear();",
            "  });",
            "  document.addEventListener(\"securitypolicyviolation\", function (event) {",
            "    if (!event.isTrusted || event.effectiveDirective !== \"connect-src\" ||",
            "        typeof event.blockedURI !== \"string\") return;",
            "    try {",
            "      const url = new URL(event.blockedURI);",
            "      if (url.protocol === \"https:\") report(url.origin);",
            "    } catch {",
            "      return;",
            "    }",
            "  });",
            "}());"
        ].join("\n");
        const networkPermissionBridge = pluginDocument.createElement("script");
        networkPermissionBridge.src = `data:text/javascript;base64,${btoa(networkPermissionBridgeCode)}`;
        const firstInjectedScript = pluginDocument.querySelector("script");
        if (firstInjectedScript) {
            firstInjectedScript.before(networkPermissionBridge);
        } else {
            pluginDocument.head.append(networkPermissionBridge);
        }

        const documentHtml = `<!doctype html>\n${pluginDocument.documentElement.outerHTML}`;
        const documentUrl = await readBlobAsDataUrl(
            new Blob([documentHtml], { type: "text/html;charset=utf-8" }),
            "text/html;charset=utf-8"
        );
        return { url: documentUrl, objectUrls: [] };
    }

    async function createImportedPluginDocument(id, networkOrigins = []) {
        return createSandboxedPluginDocument(await readImportedPluginFiles(id), id, networkOrigins);
    }

    async function createLocalPluginDocument(record, networkOrigins = []) {
        const manifest = record.manifest;
        const assetPaths = Array.from(new Set([manifest.entry, ...(manifest.assets || [])]));
        if (assetPaths.length > MAX_IMPORTED_FILES) {
            throw new Error(`The local plugin has more than ${MAX_IMPORTED_FILES} files.`);
        }

        const files = [];
        let packageSize = 0;
        for (const path of assetPaths) {
            if (!isSafePluginAssetPath(path)) {
                throw new Error(`The manifest has an unsafe local asset path: ${path}`);
            }

            const encodedPath = path.split("/").map(encodeURIComponent).join("/");
            const assetUrl = new URL(
                `plugins/${encodeURIComponent(record.id)}/${encodedPath}`,
                document.baseURI
            );
            const response = await fetch(assetUrl.href, { cache: "no-cache" });
            if (!response.ok) {
                throw new Error(`Local plugin asset "${path}" could not be read (HTTP ${response.status}).`);
            }
            const blob = await response.blob();
            if (blob.size > MAX_IMPORTED_FILE_SIZE) {
                throw new Error(`Local plugin asset "${path}" exceeds the ${MAX_IMPORTED_FILE_SIZE / (1024 * 1024)} MiB file limit.`);
            }
            packageSize += blob.size;
            if (packageSize > MAX_IMPORTED_PACKAGE_SIZE) {
                throw new Error(`The local plugin exceeds the ${MAX_IMPORTED_PACKAGE_SIZE / (1024 * 1024)} MiB package limit.`);
            }

            files.push({
                pluginId: record.id,
                path,
                blob
            });
        }

        return createSandboxedPluginDocument(files, record.id, networkOrigins);
    }

    async function readPluginRecord(id, importedPackage) {
        let manifest;
        let pluginFolderUrl;
        if (importedPackage) {
            manifest = importedPackage.manifest;
            pluginFolderUrl = new URL(`plugins/imported/${encodeURIComponent(id)}/`, document.baseURI);
        } else {
            const manifestUrl = new URL(`plugins/${id}/manifest.json`, document.baseURI);
            const response = await fetch(manifestUrl.href, { cache: "no-cache" });
            if (!response.ok) {
                throw new Error(`Manifest request failed with HTTP ${response.status}.`);
            }
            manifest = await response.json();
            pluginFolderUrl = new URL(`plugins/${id}/`, document.baseURI);
        }

        if (!isRecord(manifest) || typeof manifest.id !== "string" ||
            !PLUGIN_ID_PATTERN.test(manifest.id)) {
            throw new Error("The plugin manifest contains an invalid ID.");
        }
        validateManifest(manifest, id);

        const entryUrl = new URL(manifest.entry, pluginFolderUrl);
        if (entryUrl.origin !== window.location.origin ||
            !entryUrl.pathname.startsWith(pluginFolderUrl.pathname)) {
            throw new Error("The plugin entry must remain inside its own folder.");
        }

        const saved = getPluginPreferences(id);
        const grants = saved.grants.filter((permission) =>
            Object.prototype.hasOwnProperty.call(SUPPORTED_PERMISSIONS, permission)
        );

        return {
            id,
            manifest,
            entryUrl: entryUrl.href,
            imported: Boolean(importedPackage),
            saved: {
                enabled: saved.enabled,
                grants,
                networkOrigins: saved.networkOrigins || []
            },
            card: null,
            statusElement: null,
            workspaceFrameContainer: null,
            permissionContainer: null,
            permissionInputs: [],
            enableButton: null,
            retryButton: null,
            revokeButton: null,
            navigationButton: null,
            navigationStatusElement: null,
            navigationItemElement: null,
            navigationToggleElement: null,
            removeButton: null,
            removing: false
        };
    }

    function updateRecordControls(record) {
        updateRestoreControl();
        updateRegistryUploadControl();
        if (!record.enableButton || !record.revokeButton) {
            updateRemoveControl(record);
            updateNavigationEntry(record);
            renderChatBarButtons();
            return;
        }

        const saved = getPluginPreferences(record.id);
        record.permissionInputs.forEach((input) => {
            input.disabled = saved.enabled || isLoading || isImporting || isRemovingPlugin;
        });

        record.enableButton.textContent = saved.enabled ? "Disable" : "Enable";
        record.enableButton.disabled = isLoading || isImporting || isRemovingPlugin ||
            record.removing;
        record.revokeButton.hidden = saved.grants.length === 0;
        record.revokeButton.disabled = isLoading || isImporting || isRemovingPlugin;
        if (record.retryButton) {
            record.retryButton.hidden = !saved.enabled || instances.has(record.id) || Boolean(record.error);
            record.retryButton.disabled = isLoading || isImporting || isRemovingPlugin;
        }
        updateRemoveControl(record);
        updateNavigationEntry(record);
        renderChatBarButtons();
    }

    function renderPermissionControls(record) {
        const permissions = record.permissionContainer;
        if (!permissions) return;

        permissions.replaceChildren();
        record.permissionInputs = [];
        const saved = getPluginPreferences(record.id);
        const visiblePermissions = Array.from(new Set([
            ...record.manifest.permissions,
            ...saved.grants
        ]));
        if (visiblePermissions.length === 0) {
            const none = document.createElement("p");
            none.className = "plugin-permission-empty";
            none.textContent = "This plugin has not requested any permissions.";
            permissions.appendChild(none);
            return;
        }

        visiblePermissions.forEach((permission) => {
            const label = document.createElement("label");
            label.className = "plugin-permission";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.value = permission;
            checkbox.checked = saved.grants.includes(permission);
            checkbox.setAttribute(
                "aria-label",
                permission === "network"
                    ? `Allow network access to approved HTTPS origins`
                    : `Allow ${permission}`
            );
            checkbox.addEventListener("change", () => updateRecordControls(record));

            const descriptionText = document.createElement("span");
            const approvedOrigins = Array.from(new Set([
                ...(record.manifest.networkOrigins || []),
                ...(saved.networkOrigins || [])
            ]));
            descriptionText.textContent = permission === "network"
                ? `${permission}: ${SUPPORTED_PERMISSIONS[permission]} ${approvedOrigins.length > 0
                    ? `Approved origins: ${approvedOrigins.join(", ")}`
                    : "No origins approved yet; this plugin will ask before connecting."}`
                : `${permission}: ${SUPPORTED_PERMISSIONS[permission]}`;

            label.append(checkbox, descriptionText);
            permissions.appendChild(label);
            record.permissionInputs.push(checkbox);
        });
    }

    function renderPluginRecord(record) {
        const card = document.createElement("article");
        card.className = "plugin-card";
        record.card = card;

        const heading = document.createElement("h4");
        heading.className = "plugin-card-title";
        heading.textContent = record.manifest ? record.manifest.name : record.id;
        card.appendChild(heading);

        if (record.error) {
            const description = document.createElement("p");
            description.className = "plugin-card-description";
            description.textContent = "This plugin could not be loaded and will not run.";
            card.appendChild(description);

            record.statusElement = document.createElement("p");
            record.statusElement.className = "plugin-status is-error";
            record.statusElement.setAttribute("role", "status");
            record.statusElement.textContent = record.error;
            card.appendChild(record.statusElement);
            const actions = document.createElement("div");
            actions.className = "plugin-card-actions";
            appendRemoveAction(record, actions);
            card.appendChild(actions);
            return card;
        }

        const description = document.createElement("p");
        description.className = "plugin-card-description";
        description.textContent = record.manifest.description;
        card.appendChild(description);

        const permissionHeading = document.createElement("p");
        permissionHeading.className = "plugin-permissions-heading";
        permissionHeading.textContent = "Permissions";
        card.appendChild(permissionHeading);

        const permissions = document.createElement("div");
        permissions.className = "plugin-permissions";
        record.permissionContainer = permissions;
        record.permissionInputs = [];
        renderPermissionControls(record);
        card.appendChild(permissions);

        record.statusElement = document.createElement("p");
        record.statusElement.className = "plugin-status";
        record.statusElement.setAttribute("role", "status");
        record.statusElement.textContent = getPluginPreferences(record.id).enabled
            ? "Starting..."
            : "Disabled";
        card.appendChild(record.statusElement);

        const actions = document.createElement("div");
        actions.className = "plugin-card-actions";

        record.enableButton = document.createElement("button");
        record.enableButton.type = "button";
        record.enableButton.className = "plugin-action-btn";
        record.enableButton.addEventListener("click", () => togglePlugin(record));
        actions.appendChild(record.enableButton);

        record.retryButton = document.createElement("button");
        record.retryButton.type = "button";
        record.retryButton.className = "plugin-action-btn";
        record.retryButton.textContent = "Retry";
        record.retryButton.setAttribute("aria-label", `Retry ${record.manifest.name}`);
        record.retryButton.addEventListener("click", () => startPlugin(record));
        actions.appendChild(record.retryButton);

        record.revokeButton = document.createElement("button");
        record.revokeButton.type = "button";
        record.revokeButton.className = "plugin-action-btn plugin-revoke-btn";
        record.revokeButton.textContent = "Revoke permissions";
        record.revokeButton.addEventListener("click", () => revokePluginPermissions(record));
        actions.appendChild(record.revokeButton);
        appendRemoveAction(record, actions);
        card.appendChild(actions);

        updateRecordControls(record);
        return card;
    }

    function appendRemoveAction(record, actions) {
        record.removeButton = document.createElement("button");
        record.removeButton.type = "button";
        record.removeButton.className = "plugin-action-btn plugin-remove-btn";
        record.removeButton.textContent = "Remove";
        record.removeButton.setAttribute(
            "aria-label",
            `Remove ${record.manifest ? record.manifest.name : record.id}`
        );
        record.removeButton.addEventListener("click", () => {
            if (record.imported) {
                removeImportedPlugin(record);
            } else {
                removeBundledPlugin(record);
            }
        });
        actions.appendChild(record.removeButton);
        updateRemoveControl(record);
    }

    function updateRemoveControl(record) {
        if (!record.removeButton) {
            return;
        }
        record.removeButton.disabled = isLoading || isImporting || isRemovingPlugin || record.removing;
        record.removeButton.textContent = record.removing ? "Removing..." : "Remove";
    }

    async function removeImportedPlugin(record) {
        if (!record.imported || isLoading || isImporting || isRemovingPlugin || record.removing) {
            return;
        }

        const name = record.manifest ? record.manifest.name : record.id;
        const confirmed = window.confirm(
            `Remove ${name}? Its imported files, browser registry entry, and saved permissions will be deleted. You can import the folder again later.`
        );
        if (!confirmed) {
            return;
        }

        const previousPreference = preferences.plugins[record.id]
            ? {
                ...getPluginPreferences(record.id),
                grants: getPluginPreferences(record.id).grants.slice()
            }
            : null;
        isRemovingPlugin = true;
        importButton.disabled = true;
        importShortcutButton.disabled = true;
        reloadButton.disabled = true;
        record.removing = true;
        records.forEach(updateRecordControls);
        preferences.plugins[record.id] = {
            ...getPluginPreferences(record.id),
            enabled: false,
            grants: []
        };
        if (!savePreferences()) {
            if (previousPreference) {
                preferences.plugins[record.id] = previousPreference;
            } else {
                delete preferences.plugins[record.id];
            }
            record.removing = false;
            isRemovingPlugin = false;
            importButton.disabled = isLoading || isImporting;
            importShortcutButton.disabled = isLoading || isImporting;
            reloadButton.disabled = isLoading || isImporting;
            records.forEach(updateRecordControls);
            return;
        }

        stopPlugin(record.id);
        try {
            await removeImportedPluginPackage(record.id);
        } catch (error) {
            if (previousPreference) {
                preferences.plugins[record.id] = previousPreference;
            } else {
                delete preferences.plugins[record.id];
            }
            const preferencesRestored = savePreferences();
            record.removing = false;
            isRemovingPlugin = false;
            importButton.disabled = isLoading || isImporting;
            importShortcutButton.disabled = isLoading || isImporting;
            reloadButton.disabled = isLoading || isImporting;
            records.forEach(updateRecordControls);
            if (preferencesRestored && previousPreference && previousPreference.enabled && !record.error) {
                startPlugin(record);
            }
            setManagerStatus(
                `Could not remove ${name}: ${error.message}${preferencesRestored ? "" : " Plugin permissions could not be restored."}`,
                true
            );
            return;
        }

        if (selectedPluginId === record.id) {
            closePluginWorkspace();
        }
        delete preferences.plugins[record.id];
        const preferencesCleaned = savePreferences();
        isRemovingPlugin = false;
        importButton.disabled = isLoading || isImporting;
        importShortcutButton.disabled = isLoading || isImporting;
        reloadButton.disabled = isLoading || isImporting;
        records.forEach(updateRecordControls);
        await reloadPlugins();
        const reloadFailed = statusElement.classList.contains("is-error");
        const reloadMessage = statusElement.textContent;
        setManagerStatus(
            !preferencesCleaned
                ? `Removed ${name}, but saved permission settings could not be cleared.`
                : reloadFailed
                    ? `Removed ${name}, but the plugin list could not be refreshed: ${reloadMessage}`
                    : `Removed ${name}. Its imported files and registry entry were deleted.`,
            !preferencesCleaned || reloadFailed
        );
    }

    async function removeBundledPlugin(record) {
        if (record.imported || isLoading || isImporting || isRemovingPlugin || record.removing) {
            return;
        }

        const name = record.manifest ? record.manifest.name : record.id;
        const confirmed = window.confirm(
            `Remove ${name} from this installation? It will be disabled and hidden. Its bundled files stay with the app; you can restore bundled plugins later.`
        );
        if (!confirmed) {
            return;
        }

        const previousRemovedPlugins = preferences.removedBundledPlugins.slice();
        const previousPreference = preferences.plugins[record.id]
            ? {
                ...getPluginPreferences(record.id),
                grants: getPluginPreferences(record.id).grants.slice()
            }
            : null;
        isRemovingPlugin = true;
        record.removing = true;
        importButton.disabled = true;
        importShortcutButton.disabled = true;
        reloadButton.disabled = true;
        updateRestoreControl();
        records.forEach(updateRecordControls);
        preferences.removedBundledPlugins = Array.from(new Set([
            ...previousRemovedPlugins,
            record.id
        ]));
        delete preferences.plugins[record.id];
        if (!savePreferences()) {
            preferences.removedBundledPlugins = previousRemovedPlugins;
            if (previousPreference) {
                preferences.plugins[record.id] = previousPreference;
            }
            record.removing = false;
            isRemovingPlugin = false;
            importButton.disabled = isLoading || isImporting;
            importShortcutButton.disabled = isLoading || isImporting;
            reloadButton.disabled = isLoading || isImporting;
            records.forEach(updateRecordControls);
            updateRestoreControl();
            return;
        }

        stopPlugin(record.id);
        if (selectedPluginId === record.id) {
            closePluginWorkspace();
        }
        isRemovingPlugin = false;
        record.removing = false;
        importButton.disabled = isLoading || isImporting;
        importShortcutButton.disabled = isLoading || isImporting;
        reloadButton.disabled = isLoading || isImporting;
        records.forEach(updateRecordControls);
        updateRestoreControl();
        await reloadPlugins();
        const reloadFailed = statusElement.classList.contains("is-error");
        const reloadMessage = statusElement.textContent;
        setManagerStatus(
            reloadFailed
                ? `Removed ${name}, but the plugin list could not be refreshed: ${reloadMessage}`
                : `Removed ${name} from this installation. Use Restore removed plugins to add it back.`,
            reloadFailed
        );
    }

    async function restoreBundledPlugins() {
        if (isLoading || isImporting || isRemovingPlugin || preferences.removedBundledPlugins.length === 0) {
            return;
        }

        const previousRemovedPlugins = preferences.removedBundledPlugins.slice();
        preferences.removedBundledPlugins = [];
        if (!savePreferences()) {
            preferences.removedBundledPlugins = previousRemovedPlugins;
            updateRestoreControl();
            return;
        }

        updateRestoreControl();
        await reloadPlugins();
        const reloadFailed = statusElement.classList.contains("is-error");
        const reloadMessage = statusElement.textContent;
        setManagerStatus(
            reloadFailed
                ? `Bundled plugins were restored, but the list could not be refreshed: ${reloadMessage}`
                : "Bundled plugins restored. They are disabled until you enable them.",
            reloadFailed
        );
    }

    function togglePlugin(record) {
        const previous = getPluginPreferences(record.id);
        if (previous.enabled) {
            preferences.plugins[record.id] = {
                ...previous,
                enabled: false,
                grants: previous.grants.slice()
            };
            if (!savePreferences()) {
                preferences.plugins[record.id] = previous;
                return;
            }

            stopPlugin(record.id);
            updateRecordControls(record);
            setRecordStatus(record, "Disabled.", false);
            return;
        }

        const grants = record.permissionInputs
            .filter((input) => input.checked)
            .map((input) => input.value);

        preferences.plugins[record.id] = {
            ...previous,
            enabled: true,
            grants,
            networkOrigins: previous.networkOrigins || []
        };
        if (!savePreferences()) {
            preferences.plugins[record.id] = previous;
            updateRecordControls(record);
            return;
        }

        updateRecordControls(record);
        startPlugin(record);
    }

    function revokePluginPermissions(record) {
        const previous = getPluginPreferences(record.id);
        preferences.plugins[record.id] = {
            ...previous,
            enabled: false,
            grants: [],
            networkOrigins: []
        };
        if (!savePreferences()) {
            preferences.plugins[record.id] = previous;
            return;
        }

        stopPlugin(record.id);
        record.permissionInputs.forEach((input) => {
            input.checked = false;
        });
        updateRecordControls(record);
        setRecordStatus(record, "Permissions revoked. Plugin disabled.", false);
    }

    function createToken() {
        if (!window.crypto || typeof window.crypto.getRandomValues !== "function") {
            throw new Error("This browser cannot create a secure plugin session token.");
        }

        const bytes = new Uint8Array(24);
        window.crypto.getRandomValues(bytes);
        return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    }

    function sendToPlugin(instance, type, extra) {
        const target = instance.frame.contentWindow;
        if (!target) {
            return false;
        }

        target.postMessage({
            channel: CHANNEL,
            type,
            pluginId: instance.record.id,
            apiVersion: API_VERSION,
            token: instance.token,
            ...extra
        }, "*");
        return true;
    }

    function restoreChatBarInput(instance) {
        const pendingInput = instance.pendingChatBarInput;
        instance.pendingChatBarInput = "";
        if (!pendingInput || activeChatBarPluginId !== instance.record.id || messageInput.value) {
            return;
        }

        messageInput.value = pendingInput;
        messageInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    function cancelPendingChatBarRequest(instance, error) {
        if (!instance || !instance.pendingChatBarRequestId) return;

        window.clearTimeout(instance.chatBarTimeout);
        instance.chatBarTimeout = 0;
        const pendingContext = instance.pendingChatBarContext;
        instance.pendingChatBarRequestId = "";
        instance.pendingChatBarContext = null;
        restoreChatBarInput(instance);
        if (!pendingContext) return;

        Promise.resolve(onChatBarResult({
            pluginId: instance.record.id,
            ...pendingContext,
            error
        })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
    }

    function validateChatBarConversationContext(context) {
        if (!isRecord(context) || context.version !== 1 ||
            !Array.isArray(context.messages) || context.messages.length > MAX_CHATBAR_CONTEXT_MESSAGES ||
            !Array.isArray(context.attachments) ||
            !Number.isInteger(context.omittedMessages) || context.omittedMessages < 0 ||
            !Number.isInteger(context.omittedAttachments) || context.omittedAttachments < 0) {
            throw new Error("The active conversation context is invalid. Try sending the request again.");
        }

        let textLength = 0;
        let attachmentCount = 0;
        let attachmentBytes = 0;
        const validateAttachment = (attachment) => {
            if (!isRecord(attachment) || !(attachment.blob instanceof Blob) ||
                typeof attachment.name !== "string" || attachment.name.length > 512 ||
                typeof attachment.mimeType !== "string" || attachment.mimeType.length > 128 ||
                attachment.size !== attachment.blob.size ||
                attachment.size > MAX_CHATBAR_CONTEXT_ATTACHMENT_SIZE) {
                throw new Error("A conversation attachment is invalid or too large to share with this plugin.");
            }
            attachmentCount += 1;
            attachmentBytes += attachment.size;
            if (attachmentCount > MAX_CHATBAR_CONTEXT_ATTACHMENTS ||
                attachmentBytes > MAX_CHATBAR_CONTEXT_ATTACHMENT_BYTES) {
                throw new Error("The conversation contains more attachments than this plugin can receive.");
            }
            return {
                name: attachment.name,
                mimeType: attachment.mimeType,
                size: attachment.size,
                blob: attachment.blob
            };
        };
        const messages = context.messages.map((message) => {
            if (!isRecord(message) || !["user", "assistant"].includes(message.role) ||
                typeof message.text !== "string" || !Array.isArray(message.attachments)) {
                throw new Error("The active conversation contains an invalid message.");
            }
            textLength += message.text.length;
            if (textLength > MAX_CHATBAR_CONTEXT_TEXT_LENGTH) {
                throw new Error("The active conversation context is larger than this plugin can receive.");
            }
            return {
                role: message.role,
                text: message.text,
                attachments: message.attachments.map(validateAttachment)
            };
        });
        const attachments = context.attachments.map(validateAttachment);

        return {
            version: 1,
            messages,
            attachments,
            omittedMessages: context.omittedMessages,
            omittedAttachments: context.omittedAttachments
        };
    }

    function validateSelectedPluginFiles(files) {
        if (files === undefined) return [];
        if (!Array.isArray(files) || files.length < 1 || files.length > MAX_PLUGIN_RESULT_FILES) {
            throw new Error(`Select between 1 and ${MAX_PLUGIN_RESULT_FILES} files to send to this plugin.`);
        }

        let totalSize = 0;
        return files.map((file) => {
            if (!isRecord(file) || !(file.blob instanceof Blob) ||
                typeof file.name !== "string" || file.name.length < 1 ||
                file.name.length > MAX_PLUGIN_FILE_NAME_LENGTH ||
                /[\\/\u0000-\u001f\u007f]/.test(file.name) ||
                typeof file.mimeType !== "string" || file.mimeType.length > 128 ||
                /[\u0000-\u001f\u007f]/.test(file.mimeType) ||
                file.size !== file.blob.size || file.size < 0 ||
                file.size > MAX_PLUGIN_RESULT_FILE_SIZE) {
                throw new Error("A selected file has an invalid name or exceeds the 5 MiB limit.");
            }
            totalSize += file.size;
            if (totalSize > MAX_PLUGIN_RESULT_FILES_SIZE) {
                throw new Error("Selected plugin files cannot exceed 12 MiB total.");
            }
            return {
                name: file.name,
                mimeType: file.mimeType || file.blob.type || "application/octet-stream",
                size: file.size,
                blob: file.blob
            };
        });
    }

    function submitChatBarMessage(input, context) {
        const pluginId = context && context.pluginId ? context.pluginId : activeChatBarPluginId;
        if (!pluginId) return false;

        const record = records.find((item) => item.id === pluginId);
        if (!record || !getPluginPreferences(pluginId).enabled) {
            setComposerStatus(`Enable ${record ? record.manifest.name : "this plugin"} in Manage plugins before using it.`, true);
            return true;
        }
        if (typeof input !== "string") {
            setComposerStatus("Enter an idea before sending it to the plugin.", true);
            return true;
        }
        if (input.length > MAX_CHATBAR_INPUT_LENGTH) {
            setComposerStatus(
                `Keep the idea under ${MAX_CHATBAR_INPUT_LENGTH.toLocaleString()} characters.`,
                true
            );
            return true;
        }

        let selectedFiles;
        const selectedFileInput = context && context.selectedFiles;
        const acceptsComposerFiles = record.manifest.chatBar.acceptsComposerFiles === true;
        let composerFiles = [];
        if (acceptsComposerFiles && Array.isArray(context && context.attachments)) {
            composerFiles = context.attachments.map((file) => {
                if (!(file instanceof Blob) || typeof file.name !== "string") return file;
                return {
                    name: file.name,
                    mimeType: file.type || "application/octet-stream",
                    size: file.size,
                    blob: file
                };
            });
        }
        let selectedFileSource = selectedFileInput;
        if (composerFiles.length > 0) {
            if (selectedFileSource === undefined) {
                selectedFileSource = [];
            }
            if (Array.isArray(selectedFileSource)) {
                selectedFileSource = selectedFileSource.concat(composerFiles);
            }
        }
        try {
            selectedFiles = validateSelectedPluginFiles(selectedFileSource);
        } catch (error) {
            setComposerStatus(error.message, true);
            return "handled";
        }
        if (Array.isArray(selectedFileInput) && selectedFileInput.length > 0 &&
            record.manifest.chatBar.acceptsFiles !== true) {
            setComposerStatus(
                `${record.manifest.chatBar.label} does not accept selected files. Update the plugin manifest to enable file input.`,
                true
            );
            return "handled";
        }

        let conversationContext = null;
        const preferences = getPluginPreferences(pluginId);
        const contextAllowed = preferences.grants.includes("conversation-context");
        if (contextAllowed) {
            try {
                conversationContext = validateChatBarConversationContext(context && context.conversationContext);
            } catch (error) {
                setComposerStatus(error.message, true);
                return true;
            }
        }
        if (!input.trim() && selectedFiles.length === 0 && !(conversationContext &&
            (conversationContext.attachments.length > 0 ||
                conversationContext.messages.some((message) => message.attachments.length > 0)))) {
            setComposerStatus("Enter a message or attach a file before sending it to the plugin.", true);
            return true;
        }

        const instance = instances.get(record.id);
        if (!instance || !instance.ready) {
            setComposerStatus("The plugin is still starting. Wait a moment, then try again.", true);
            return true;
        }
        if (instance.pendingChatBarRequestId) {
            setComposerStatus("The plugin is still working on the previous idea.", true);
            return true;
        }

        let requestId;
        try {
            requestId = createToken();
        } catch (error) {
            setComposerStatus(error.message, true);
            return true;
        }

        instance.pendingChatBarRequestId = requestId;
        instance.pendingChatBarInput = "";
        instance.pendingChatBarContext = {
            input: input.trim(),
            pluginReferences: Array.isArray(context && context.pluginReferences)
                ? context.pluginReferences.slice(0, 10)
                : [],
            attachments: Array.isArray(context && context.attachments)
                ? context.attachments.slice(0, 5)
                : selectedFiles.map((file) => new File([file.blob], file.name, { type: file.mimeType })),
            selectedFiles,
            chatId: context && typeof context.chatId === "string" ? context.chatId : "",
            requestStartedAt: context && Number.isFinite(context.requestStartedAt)
                ? context.requestStartedAt
                : Date.now()
        };
        const responseTimeout = record.manifest.permissions.includes("google-ai-studio")
            ? GOOGLE_CHATBAR_RESPONSE_TIMEOUT
            : CHATBAR_RESPONSE_TIMEOUT;
        instance.chatBarTimeout = window.setTimeout(() => {
            if (instance.pendingChatBarRequestId !== requestId) return;
            instance.pendingChatBarRequestId = "";
            instance.chatBarTimeout = 0;
            const pendingContext = instance.pendingChatBarContext;
            instance.pendingChatBarContext = null;
            const error = `${record.manifest.chatBar.label} did not respond.`;
            setComposerStatus(`${error} Check the plugin and try again.`, true);
            Promise.resolve(onChatBarResult({
                pluginId: record.id,
                ...pendingContext,
                error
            })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
        }, responseTimeout);

        const pluginReferences = instance.pendingChatBarContext.pluginReferences;
        if (!sendToPlugin(instance, "host:chatbar:submit", {
            requestId,
            input: input.trim(),
            pluginReferences,
            ...(getSelectedModel(record) ? { modelId: getSelectedModel(record).id } : {}),
            ...(selectedFiles.length > 0 ? { selectedFiles } : {}),
            ...(conversationContext ? { conversationContext } : {})
        })) {
            window.clearTimeout(instance.chatBarTimeout);
            instance.chatBarTimeout = 0;
            instance.pendingChatBarRequestId = "";
            instance.pendingChatBarContext = null;
            setComposerStatus("The plugin could not be contacted. Try again.", true);
            return "handled";
        }

        messageInput.value = "";
        messageInput.style.height = "auto";
        setComposerStatus(`${record.manifest.chatBar.label} is working...`, false);
        return "submitted";
    }

    function submitSelectedFile(pluginId, file, context) {
        if (!(file instanceof Blob) || typeof file.name !== "string") {
            setComposerStatus("The selected file is no longer available. Reload the conversation and try again.", true);
            return "handled";
        }
        return submitChatBarMessage(
            `Process the selected file "${file.name}".`,
            {
                ...(isRecord(context) ? context : {}),
                pluginId,
                selectedFiles: [{
                    name: file.name,
                    mimeType: file.type || "application/octet-stream",
                    size: file.size,
                    blob: file
                }]
            }
        );
    }

    function validatePluginResultFiles(files) {
        if (files === undefined) return [];
        if (!Array.isArray(files) || files.length > MAX_PLUGIN_RESULT_FILES) {
            throw new Error(`A plugin may return up to ${MAX_PLUGIN_RESULT_FILES} files.`);
        }

        let totalSize = 0;
        return files.map((file) => {
            if (!isRecord(file) ||
                Object.keys(file).some((key) => !["name", "mimeType", "blob"].includes(key)) ||
                typeof file.name !== "string" || file.name.length < 1 ||
                file.name.length > MAX_PLUGIN_FILE_NAME_LENGTH ||
                /[\\/\u0000-\u001f\u007f]/.test(file.name) ||
                typeof file.mimeType !== "string" || file.mimeType.length > 128 ||
                /[\u0000-\u001f\u007f]/.test(file.mimeType) ||
                !(file.blob instanceof Blob) ||
                file.blob.size > MAX_PLUGIN_RESULT_FILE_SIZE) {
                throw new Error("The plugin returned a file with an invalid name or size.");
            }
            totalSize += file.blob.size;
            if (totalSize > MAX_PLUGIN_RESULT_FILES_SIZE) {
                throw new Error("The plugin returned files larger than the 12 MiB total limit.");
            }
            return {
                name: file.name,
                mimeType: file.mimeType || file.blob.type || "application/octet-stream",
                blob: file.blob
            };
        });
    }

    function handleChatBarResult(instance, data) {
        if (data.apiVersion !== API_VERSION || typeof data.requestId !== "string" ||
            data.requestId !== instance.pendingChatBarRequestId) {
            return;
        }

        window.clearTimeout(instance.chatBarTimeout);
        instance.chatBarTimeout = 0;
        instance.pendingChatBarRequestId = "";
        const pendingContext = instance.pendingChatBarContext || {};
        instance.pendingChatBarContext = null;
        if (typeof data.error === "string" && data.error.length > 0) {
            setComposerStatus(data.error.trim().slice(0, 300) || "The plugin could not build a prompt.", true);
            Promise.resolve(onChatBarResult({
                pluginId: instance.record.id,
                ...pendingContext,
                error: data.error.trim().slice(0, 300)
            })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
            return;
        }
        let files;
        try {
            files = validatePluginResultFiles(data.files);
        } catch (error) {
            setComposerStatus(error.message, true);
            Promise.resolve(onChatBarResult({
                pluginId: instance.record.id,
                ...pendingContext,
                error: error.message
            })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
            return;
        }
        if (typeof data.output !== "string" ||
            (!data.output.trim() && files.length === 0) ||
            data.output.length > MAX_CHATBAR_OUTPUT_LENGTH) {
            const error = "The plugin returned an invalid response. Open it from the Plugins menu to retry.";
            setComposerStatus(error, true);
            Promise.resolve(onChatBarResult({
                pluginId: instance.record.id,
                ...pendingContext,
                error
            })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
            return;
        }

        const label = instance.record.manifest.chatBar.label;
        if (activeChatBarPluginId === instance.record.id) {
            setChatBarMode("", "", false, false);
        }
        setComposerStatus(`${label} replied.`, false);
        Promise.resolve(onChatBarResult({
            pluginId: instance.record.id,
            ...pendingContext,
            output: data.output.trim() || `${files.length} downloadable file${files.length === 1 ? "" : "s"} created.`,
            files
        })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
    }

    function stopPlugin(id) {
        const instance = instances.get(id);
        if (!instance) {
            return;
        }

        window.clearTimeout(instance.readyTimeout);
        instance.googleRequestControllers.forEach((controller) => controller.abort());
        instance.googleRequestControllers.clear();
        cancelPendingChatBarRequest(instance, "The plugin stopped before it could finish.");
        instance.frame.remove();
        instance.objectUrls.forEach((url) => URL.revokeObjectURL(url));
        if (instance.record.workspaceFrameContainer) {
            instance.record.workspaceFrameContainer.replaceChildren();
            instance.record.workspaceFrameContainer.hidden = true;
        }
        instances.delete(id);
    }

    function getWorkspaceFrameContainer(record) {
        if (!record.workspaceFrameContainer) {
            const container = document.createElement("div");
            container.className = "plugin-workspace-frame-slot";
            container.hidden = true;
            workspaceFrameHost.appendChild(container);
            record.workspaceFrameContainer = container;
        }

        return record.workspaceFrameContainer;
    }

    function openPlugin(id) {
        const record = records.find((item) => item.id === id);
        if (!record) {
            return false;
        }

        if (selectedPluginId && selectedPluginId !== id) {
            records.forEach((item) => {
                if (item.workspaceFrameContainer) {
                    item.workspaceFrameContainer.hidden = item.id !== id;
                }
            });
        }

        selectedPluginId = id;
        workspaceTitleElement.textContent = record.manifest ? record.manifest.name : record.id;
        workspaceDescriptionElement.textContent = record.manifest
            ? record.manifest.description
            : "This plugin is listed but could not be loaded.";
        workspaceStatusElement.textContent = record.statusElement
            ? record.statusElement.textContent
            : "";
        workspaceStatusElement.classList.toggle(
            "is-error",
            Boolean(record.statusElement && record.statusElement.classList.contains("is-error"))
        );
        workspaceNoticeElement.hidden = true;
        records.forEach((item) => {
            if (item.workspaceFrameContainer) {
                item.workspaceFrameContainer.hidden = item.id !== id;
            }
        });
        workspaceFrameHost.hidden = false;
        onWorkspaceChange(true);
        records.forEach(updateNavigationEntry);

        if (record.error) {
            workspaceStatusElement.textContent = record.error;
            workspaceStatusElement.classList.add("is-error");
            showWorkspaceNotice(record.error, false);
            return true;
        }

        if (!getPluginPreferences(record.id).enabled) {
            setRecordStatus(record, "Disabled.", false);
            return true;
        }

        if (!instances.has(id)) {
            startPlugin(record);
        }
        if (instances.has(id)) {
            getWorkspaceFrameContainer(record).hidden = false;
            workspaceNoticeElement.hidden = true;
            workspaceFrameHost.hidden = false;
        } else if (workspaceNoticeElement.hidden) {
            showWorkspaceNotice("The plugin could not be started. Review its status in Manage plugins.", true);
        }
        return true;
    }

    function closePluginWorkspace() {
        records.forEach((record) => {
            if (record.workspaceFrameContainer) {
                record.workspaceFrameContainer.hidden = true;
            }
        });

        selectedPluginId = "";
        workspaceFrameHost.hidden = true;
        workspaceNoticeElement.hidden = true;
        workspaceStatusElement.textContent = "";
        workspaceStatusElement.classList.remove("is-error");
        records.forEach(updateNavigationEntry);
        onWorkspaceChange(false);
    }

    function failPlugin(instance, message) {
        const record = instance.record;
        stopPlugin(record.id);
        updateRecordControls(record);
        setRecordStatus(record, message, true);
    }

    function startPlugin(record) {
        if (instances.has(record.id)) {
            return;
        }

        if (!navigator.onLine && window.location.protocol !== "file:" && !record.imported) {
            setRecordStatus(record, "Offline. Reconnect to load this plugin.", true);
            return;
        }

        const saved = getPluginPreferences(record.id);
        if (!saved.enabled) {
            setRecordStatus(record, "Disabled. Enable it in Manage plugins to try again.", true);
            return;
        }

        const grantedNetworkOrigins = saved.grants.includes("network")
            ? Array.from(new Set([
                ...(record.manifest.networkOrigins || []),
                ...(saved.networkOrigins || [])
            ])).slice(0, MAX_NETWORK_ORIGINS)
            : [];

        let token;
        try {
            token = createToken();
        } catch (error) {
            setRecordStatus(record, error.message, true);
            return;
        }

        const frame = document.createElement("iframe");
        frame.className = "plugin-frame";
        frame.title = `${record.manifest.name} plugin`;
        frame.setAttribute("sandbox", "allow-scripts");
        frame.setAttribute("referrerpolicy", "no-referrer");

        const instance = {
            record,
            frame,
            token,
            connected: false,
            ready: false,
            sourceAssigned: false,
            readyTimeout: 0,
            objectUrls: [],
            pendingChatBarRequestId: "",
            pendingChatBarInput: "",
            pendingChatBarContext: null,
            chatBarTimeout: 0,
            googleRequestControllers: new Set(),
            permissionPromptCooldowns: new Map(),
            lastNetworkPermissionPromptAt: 0
        };
        instances.set(record.id, instance);
        updateRecordControls(record);

        frame.addEventListener("load", () => {
            if (!instance.sourceAssigned) {
                return;
            }
            if (instance.connected) {
                failPlugin(instance, "Plugin frame navigated unexpectedly and was stopped.");
                return;
            }

            instance.connected = true;
            if (!sendToPlugin(instance, "host:connect", {})) {
                failPlugin(instance, "The plugin frame could not be contacted.");
            }
        });
        frame.addEventListener("error", () => {
            failPlugin(instance, "The plugin frame failed to load.");
        });

        const workspaceContainer = getWorkspaceFrameContainer(record);
        workspaceContainer.replaceChildren(frame);
        workspaceContainer.hidden = selectedPluginId !== record.id;
        if (selectedPluginId === record.id) {
            workspaceFrameHost.hidden = false;
            workspaceNoticeElement.hidden = true;
        }
        setRecordStatus(record, "Starting...", false);

        const loadFrame = (source, objectUrls) => {
            if (!instances.has(record.id)) {
                objectUrls.forEach((url) => URL.revokeObjectURL(url));
                return;
            }
            instance.objectUrls = objectUrls;
            instance.sourceAssigned = true;
            frame.src = source;
            instance.readyTimeout = window.setTimeout(() => {
                if (!instance.ready && instances.has(record.id)) {
                    failPlugin(instance, "The plugin did not complete its handshake in time.");
                }
            }, 8000);
        };

        if (record.imported) {
            createImportedPluginDocument(record.id, grantedNetworkOrigins)
                .then(({ url, objectUrls }) => loadFrame(url, objectUrls))
                .catch((error) => failPlugin(instance, `Could not prepare imported plugin: ${error.message}`));
        } else {
            createLocalPluginDocument(record, grantedNetworkOrigins)
                .then(({ url, objectUrls }) => loadFrame(url, objectUrls))
                .catch((error) => failPlugin(
                    instance,
                    `Could not prepare local plugin: ${error.message} Add every referenced file to manifest.assets.`
                ));
        }
    }

    function showNotification(record, message) {
        if (!notificationRegion) {
            return false;
        }

        const toast = document.createElement("div");
        toast.className = "plugin-toast";

        const title = document.createElement("strong");
        title.textContent = record.manifest.name;

        const content = document.createElement("span");
        content.textContent = message;

        toast.append(title, content);
        notificationRegion.appendChild(toast);
        window.setTimeout(() => toast.remove(), 5000);
        if (document.hidden && typeof onSystemNotification === "function") {
            Promise.resolve(onSystemNotification(record.manifest.name, message))
                .catch((error) => console.error("Could not show plugin system notification:", error));
        }
        return true;
    }

    function respondToPlugin(instance, requestId, result, errorMessage, details) {
        sendToPlugin(instance, "host:response", {
            requestId,
            ok: !errorMessage,
            ...(errorMessage ? { error: errorMessage } : { result }),
            ...(isRecord(details) ? details : {})
        });
    }

    function saveGrantedPluginPermissions(instance, requestedPermissions, requestedOrigins) {
        const record = instance.record;
        const current = getPluginPreferences(record.id);
        const origins = Array.from(new Set([
            ...(record.manifest.networkOrigins || []),
            ...(current.networkOrigins || []),
            ...requestedOrigins
        ]));
        if (origins.length > MAX_NETWORK_ORIGINS) {
            return {
                granted: false,
                errorCode: "permission_limit",
                error: `A plugin can use at most ${MAX_NETWORK_ORIGINS} approved HTTPS origins. Remove an origin from the manifest or revoke network grants in Manage plugins before requesting another.`
            };
        }

        const permissionsToGrant = requestedPermissions.filter((permission) =>
            !current.grants.includes(permission)
        );
        const originsToGrant = requestedOrigins.filter((origin) =>
            !(record.manifest.networkOrigins || []).includes(origin) &&
            !(current.networkOrigins || []).includes(origin)
        );
        const networkGrantAdded = requestedPermissions.includes("network") &&
            !current.grants.includes("network");
        if (permissionsToGrant.length === 0 && originsToGrant.length === 0) {
            return { granted: true, changed: false, restartRequired: false };
        }

        const promptKey = [
            permissionsToGrant.slice().sort().join(","),
            originsToGrant.slice().sort().join(",")
        ].join("|");
        const retryAfter = instance.permissionPromptCooldowns.get(promptKey) || 0;
        if (retryAfter > Date.now()) {
            return {
                granted: false,
                errorCode: "permission_prompt_cooldown",
                error: "You already declined this permission request. Wait a few seconds or change permissions in Manage plugins before asking again."
            };
        }

        const explanation = [
            `${record.manifest.name} is asking to continue with these permissions:`,
            ...permissionsToGrant.map((permission) =>
                `- ${permission}: ${SUPPORTED_PERMISSIONS[permission]}`
            ),
            ...(requestedPermissions.includes("network") &&
                (networkGrantAdded || originsToGrant.length > 0)
                ? [
                    "Exact HTTPS sites this plugin may contact:",
                    ...Array.from(new Set([
                        ...(record.manifest.networkOrigins || []),
                        ...(current.networkOrigins || []),
                        ...requestedOrigins
                    ])).map((origin) => `- ${origin}`)
                ]
                : []),
            "",
            "If you allow this, the choice is saved for this plugin. You can revoke it later in Manage plugins. Only allow access you trust."
        ].join("\n");
        let accepted = false;
        try {
            accepted = window.confirm(explanation);
        } catch (error) {
            return {
                granted: false,
                errorCode: "permission_prompt_failed",
                error: `The permission prompt could not be shown: ${error.message}`
            };
        }
        if (!accepted) {
            instance.permissionPromptCooldowns.set(promptKey, Date.now() + 5000);
            return {
                granted: false,
                errorCode: "permission_denied",
                error: "Permission was not granted. You can approve it later in Manage plugins."
            };
        }
        instance.permissionPromptCooldowns.delete(promptKey);

        const previous = preferences.plugins[record.id];
        preferences.plugins[record.id] = {
            ...current,
            enabled: true,
            grants: Array.from(new Set([...current.grants, ...requestedPermissions])),
            networkOrigins: Array.from(new Set([...(current.networkOrigins || []), ...originsToGrant]))
        };
        if (!savePreferences()) {
            if (previous) preferences.plugins[record.id] = previous;
            else delete preferences.plugins[record.id];
            return {
                granted: false,
                errorCode: "permission_save_failed",
                error: "Permission could not be saved. Check browser storage, then try again."
            };
        }

        renderPermissionControls(record);
        updateRecordControls(record);
        const restartRequired = originsToGrant.length > 0 || networkGrantAdded;
        const nextRequestRequired = requestedPermissions.includes("conversation-context");
        setRecordStatus(record, restartRequired
            ? "Permission saved. Restarting so the plugin can use the approved network sites..."
            : nextRequestRequired
                ? "Permission saved. Send your request again to share active-chat context."
                : "Permission saved. The plugin can continue.", false);

        return {
            granted: true,
            changed: true,
            restartRequired,
            nextRequestRequired,
            originsToGrant
        };
    }

    function restartPluginForNetworkPermission(instance) {
        const record = instance.record;
        window.setTimeout(() => {
            if (instances.get(record.id) !== instance) return;
            if (!getPluginPreferences(record.id).enabled) return;
            stopPlugin(record.id);
            updateRecordControls(record);
            startPlugin(record);
        }, 500);
    }

    function parsePermissionRequest(params) {
        if (!isRecord(params) ||
            Object.keys(params).some((key) => key !== "permissions" && key !== "networkOrigins") ||
            !Array.isArray(params.permissions) || params.permissions.length === 0 ||
            params.permissions.length > Object.keys(SUPPORTED_PERMISSIONS).length ||
            params.permissions.some((permission) =>
                typeof permission !== "string" ||
                !Object.prototype.hasOwnProperty.call(SUPPORTED_PERMISSIONS, permission)
            ) ||
            new Set(params.permissions).size !== params.permissions.length) {
            throw new Error(
                `Request one or more supported permissions: ${Object.keys(SUPPORTED_PERMISSIONS).join(", ")}.`
            );
        }

        const networkOrigins = params.networkOrigins === undefined ? [] : params.networkOrigins;
        if (!Array.isArray(networkOrigins) ||
            networkOrigins.length > MAX_NETWORK_ORIGINS ||
            new Set(networkOrigins).size !== networkOrigins.length ||
            networkOrigins.some((origin) => !isAllowedNetworkOrigin(origin))) {
            throw new Error(
                `Network access needs up to ${MAX_NETWORK_ORIGINS} unique, exact HTTPS origins with no paths or wildcards.`
            );
        }
        if (networkOrigins.length > 0 && !params.permissions.includes("network")) {
            throw new Error('Include "network" in permissions when requesting networkOrigins.');
        }

        return {
            permissions: params.permissions,
            networkOrigins
        };
    }

    function requestPluginPermissions(instance, requestId, rawParams) {
        let request;
        try {
            request = parsePermissionRequest(rawParams);
        } catch (error) {
            respondToPlugin(instance, requestId, null, error.message, {
                errorCode: "invalid_permission_request"
            });
            return;
        }

        const result = saveGrantedPluginPermissions(
            instance,
            request.permissions,
            request.networkOrigins
        );
        if (!result.granted) {
            respondToPlugin(instance, requestId, null, result.error, {
                errorCode: result.errorCode,
                recovery: {
                    method: "permissions.request",
                    note: "The user can review or revoke saved grants in Manage plugins."
                }
            });
            return;
        }

        respondToPlugin(instance, requestId, {
            granted: true,
            restartRequired: result.restartRequired,
            nextRequestRequired: result.nextRequestRequired,
            ...(result.originsToGrant ? { networkOrigins: result.originsToGrant } : {})
        }, "");
        if (result.restartRequired) {
            restartPluginForNetworkPermission(instance);
        }
    }

    function validateGoogleAiStudioParams(params) {
        const allowedKeys = new Set([
            "apiKey", "model", "prompt", "systemInstruction", "temperature", "maxOutputTokens",
            "attachments", "uploadedFiles"
        ]);
        if (!isRecord(params) || Object.keys(params).some((key) => !allowedKeys.has(key))) {
            throw new Error("Google AI Studio request has an invalid shape.");
        }

        const apiKey = typeof params.apiKey === "string" ? params.apiKey.trim() : "";
        if (apiKey.length < 20 || apiKey.length > MAX_GOOGLE_API_KEY_LENGTH ||
            /[^\x21-\x7e]/.test(apiKey)) {
            throw new Error("Enter a valid Google AI Studio API key in the plugin.");
        }

        const model = typeof params.model === "string" ? params.model.trim() : "";
        if (!/^(?:gemini|gemma)-[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(model)) {
            throw new Error("Choose a supported Gemini or Gemma model ID.");
        }

        const prompt = typeof params.prompt === "string" ? params.prompt.trim() : "";
        if (!prompt || prompt.length > MAX_GOOGLE_PROMPT_LENGTH) {
            throw new Error(`The prompt must contain 1-${MAX_GOOGLE_PROMPT_LENGTH.toLocaleString()} characters.`);
        }

        const systemInstruction = params.systemInstruction === undefined
            ? ""
            : typeof params.systemInstruction === "string"
                ? params.systemInstruction.trim()
                : null;
        if (systemInstruction === null || systemInstruction.length > MAX_GOOGLE_SYSTEM_INSTRUCTION_LENGTH) {
            throw new Error(
                `The system instruction must be under ${MAX_GOOGLE_SYSTEM_INSTRUCTION_LENGTH.toLocaleString()} characters.`
            );
        }

        const temperature = params.temperature === undefined ? undefined : params.temperature;
        if (temperature !== undefined &&
            (typeof temperature !== "number" || !Number.isFinite(temperature) ||
                temperature < 0 || temperature > 2)) {
            throw new Error("Temperature must be a number from 0 to 2.");
        }

        const maxOutputTokens = params.maxOutputTokens === undefined ? undefined : params.maxOutputTokens;
        if (maxOutputTokens !== undefined &&
            (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192)) {
            throw new Error("Maximum output tokens must be an integer from 1 to 8192.");
        }

        const rawAttachments = params.attachments === undefined ? [] : params.attachments;
        if (!Array.isArray(rawAttachments) || rawAttachments.length > MAX_GOOGLE_INLINE_ATTACHMENT_COUNT) {
            throw new Error(`Include no more than ${MAX_GOOGLE_INLINE_ATTACHMENT_COUNT} supported attachments.`);
        }
        let attachmentBytes = 0;
        const attachments = rawAttachments.map((attachment) => {
            if (!isRecord(attachment) || Object.keys(attachment).some((key) => key !== "mimeType" && key !== "data") ||
                typeof attachment.mimeType !== "string" ||
                !GOOGLE_INLINE_ATTACHMENT_TYPES.has(attachment.mimeType) ||
                typeof attachment.data !== "string" ||
                attachment.data.length > Math.ceil(MAX_GOOGLE_INLINE_ATTACHMENT_SIZE / 3) * 4 ||
                attachment.data.length % 4 !== 0 ||
                !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(attachment.data)) {
                throw new Error("A Google attachment must be a supported image or PDF encoded as base64.");
            }
            const padding = attachment.data.endsWith("==") ? 2 : attachment.data.endsWith("=") ? 1 : 0;
            const size = attachment.data.length / 4 * 3 - padding;
            if (size < 1 || size > MAX_GOOGLE_INLINE_ATTACHMENT_SIZE) {
                throw new Error("Each Google attachment must be at most 5 MiB.");
            }
            attachmentBytes += size;
            if (attachmentBytes > MAX_GOOGLE_INLINE_ATTACHMENT_BYTES) {
                throw new Error("Google attachments must total no more than 12 MiB.");
            }
            return { mimeType: attachment.mimeType, data: attachment.data };
        });

        const rawUploadedFiles = params.uploadedFiles === undefined ? [] : params.uploadedFiles;
        if (!Array.isArray(rawUploadedFiles) || rawUploadedFiles.length > MAX_GOOGLE_FILE_UPLOAD_COUNT) {
            throw new Error(`Upload no more than ${MAX_GOOGLE_FILE_UPLOAD_COUNT} text files.`);
        }
        let uploadedFileBytes = 0;
        const uploadedFiles = rawUploadedFiles.map((file) => {
            if (!isRecord(file) ||
                Object.keys(file).some((key) => !["name", "mimeType", "size", "blob"].includes(key)) ||
                typeof file.name !== "string" || file.name.length < 1 ||
                file.name.length > MAX_PLUGIN_FILE_NAME_LENGTH ||
                /[\\/\u0000-\u001f\u007f]/.test(file.name) ||
                file.mimeType !== "text/plain" ||
                !(file.blob instanceof Blob) ||
                !Number.isInteger(file.size) || file.size !== file.blob.size ||
                file.size < 1 || file.size > MAX_GOOGLE_FILE_UPLOAD_SIZE) {
                throw new Error("An uploaded Google file must be a named text file no larger than 5 MiB.");
            }
            uploadedFileBytes += file.size;
            if (uploadedFileBytes > MAX_GOOGLE_FILE_UPLOAD_BYTES) {
                throw new Error("Uploaded Google files must total no more than 12 MiB.");
            }
            return {
                name: file.name,
                mimeType: file.mimeType,
                size: file.size,
                blob: file.blob
            };
        });
        if (uploadedFileBytes + attachmentBytes > MAX_GOOGLE_INLINE_ATTACHMENT_BYTES) {
            throw new Error("All Google attachments must total no more than 12 MiB.");
        }

        return {
            apiKey,
            model,
            prompt,
            systemInstruction,
            temperature,
            maxOutputTokens,
            attachments,
            uploadedFiles
        };
    }

    async function readGoogleApiResponse(response, apiKey, action) {
        const responseText = await response.text();
        if (responseText.length > MAX_GOOGLE_RESPONSE_SIZE) {
            throw new Error(`Google AI Studio returned an unexpectedly large ${action} response.`);
        }

        let responseBody;
        try {
            responseBody = responseText ? JSON.parse(responseText) : {};
        } catch {
            throw new Error(`Google AI Studio returned an invalid ${action} response (HTTP ${response.status}).`);
        }
        if (!response.ok) {
            const detail = isRecord(responseBody) && isRecord(responseBody.error) &&
                typeof responseBody.error.message === "string"
                ? responseBody.error.message.split(apiKey).join("[redacted]").slice(0, 400)
                : "Check the API key, model ID, and Google AI Studio quota.";
            throw new Error(`Google AI Studio ${action} failed (HTTP ${response.status}): ${detail}`);
        }
        return responseBody;
    }

    async function uploadGoogleAiStudioFile(apiKey, file, signal) {
        const uploadEndpoint = new URL("https://generativelanguage.googleapis.com/upload/v1beta/files");
        const startResponse = await fetch(uploadEndpoint.href, {
            method: "POST",
            mode: "cors",
            credentials: "omit",
            cache: "no-store",
            redirect: "error",
            referrerPolicy: "no-referrer",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
                "X-Goog-Upload-Protocol": "resumable",
                "X-Goog-Upload-Command": "start",
                "X-Goog-Upload-Header-Content-Length": String(file.size),
                "X-Goog-Upload-Header-Content-Type": file.mimeType
            },
            body: JSON.stringify({ file: { display_name: file.name } }),
            signal
        });
        await readGoogleApiResponse(startResponse, apiKey, "file upload setup");

        const uploadUrlValue = startResponse.headers.get("x-goog-upload-url");
        let uploadUrl;
        try {
            uploadUrl = new URL(uploadUrlValue);
        } catch {
            throw new Error("Google AI Studio did not provide a valid resumable upload URL.");
        }
        if (uploadUrl.protocol !== "https:" ||
            uploadUrl.origin !== "https://generativelanguage.googleapis.com" ||
            !uploadUrl.pathname.startsWith("/upload/v1beta/files") ||
            uploadUrl.username || uploadUrl.password || uploadUrl.hash) {
            throw new Error("Google AI Studio returned an unexpected file upload URL.");
        }

        const uploadResponse = await fetch(uploadUrl.href, {
            method: "POST",
            mode: "cors",
            credentials: "omit",
            cache: "no-store",
            redirect: "error",
            referrerPolicy: "no-referrer",
            headers: {
                "X-Goog-Upload-Offset": "0",
                "X-Goog-Upload-Command": "upload, finalize"
            },
            body: file.blob.slice(0, file.blob.size, file.mimeType),
            signal
        });
        const uploadBody = await readGoogleApiResponse(uploadResponse, apiKey, "file upload");
        const uploaded = isRecord(uploadBody) && isRecord(uploadBody.file) ? uploadBody.file : null;
        const name = uploaded && typeof uploaded.name === "string" ? uploaded.name : "";
        const fileUri = uploaded && typeof uploaded.uri === "string" ? uploaded.uri : "";
        const mimeType = uploaded && typeof uploaded.mimeType === "string" ? uploaded.mimeType : "";
        const uploadedFile = /^files\/[A-Za-z0-9_-]+$/.test(name) && mimeType
            ? { name, uri: fileUri, mimeType }
            : null;
        if (!uploadedFile) {
            throw new Error("Google AI Studio returned incomplete file upload details.");
        }

        try {
            const parsedFileUri = new URL(fileUri);
            if (parsedFileUri.protocol !== "https:" ||
                parsedFileUri.origin !== "https://generativelanguage.googleapis.com" ||
                parsedFileUri.pathname !== `/v1beta/${name}` ||
                parsedFileUri.username || parsedFileUri.password || parsedFileUri.search || parsedFileUri.hash) {
                throw new Error("Google AI Studio returned an unexpected uploaded file reference.");
            }
        } catch (error) {
            error.uploadedFile = uploadedFile;
            throw error;
        }

        return uploadedFile;
    }

    async function deleteGoogleAiStudioFile(apiKey, file) {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 15000);
        try {
            const endpoint = new URL(
                `https://generativelanguage.googleapis.com/v1beta/${file.name}`
            );
            const response = await fetch(endpoint.href, {
                method: "DELETE",
                mode: "cors",
                credentials: "omit",
                cache: "no-store",
                redirect: "error",
                referrerPolicy: "no-referrer",
                headers: { "x-goog-api-key": apiKey },
                signal: controller.signal
            });
            if (!response.ok) {
                const detail = response.status === 404
                    ? "The uploaded file was already removed."
                    : `Google returned HTTP ${response.status}.`;
                if (response.status !== 404) throw new Error(detail);
            }
        } finally {
            window.clearTimeout(timeout);
        }
    }

    async function requestGoogleAiStudioContent(instance, requestId, rawParams) {
        let params;
        try {
            params = validateGoogleAiStudioParams(rawParams);
        } catch (error) {
            respondToPlugin(instance, requestId, null, error.message, {
                errorCode: "invalid_request"
            });
            return;
        }

        const preferencesForPlugin = getPluginPreferences(instance.record.id);
        if (!preferencesForPlugin.enabled) {
            respondToPlugin(
                instance,
                requestId,
                null,
                "Enable this plugin in Manage plugins before using Google AI Studio.",
                { errorCode: "plugin_disabled" }
            );
            return;
        }
        if (!preferencesForPlugin.grants.includes("google-ai-studio")) {
            const permission = saveGrantedPluginPermissions(instance, ["google-ai-studio"], []);
            if (!permission.granted) {
                respondToPlugin(instance, requestId, null, permission.error, {
                    errorCode: permission.errorCode,
                    recovery: {
                        method: "permissions.request",
                        params: { permissions: ["google-ai-studio"] }
                    }
                });
                return;
            }
        }
        if (instance.googleRequestControllers.size > 0) {
            respondToPlugin(
                instance,
                requestId,
                null,
                "This plugin already has a Google AI Studio request in progress. Wait for it to finish.",
                { errorCode: "request_in_progress" }
            );
            return;
        }
        if (typeof AbortController !== "function") {
            respondToPlugin(
                instance,
                requestId,
                null,
                "This browser does not support timed Google AI Studio requests.",
                { errorCode: "unsupported_browser_feature" }
            );
            return;
        }

        const requestBody = {
            contents: [{
                role: "user",
                parts: [
                    { text: params.prompt },
                    ...params.attachments.map((attachment) => ({
                        inlineData: { mimeType: attachment.mimeType, data: attachment.data }
                    }))
                ]
            }],
            ...(params.systemInstruction
                ? { systemInstruction: { parts: [{ text: params.systemInstruction }] } }
                : {}),
            ...(params.temperature !== undefined || params.maxOutputTokens !== undefined
                ? {
                    generationConfig: {
                        ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
                        ...(params.maxOutputTokens !== undefined
                            ? { maxOutputTokens: params.maxOutputTokens }
                            : {})
                    }
                }
                : {})
        };
        const endpoint = new URL(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`
        );
        const controller = new AbortController();
        instance.googleRequestControllers.add(controller);
        const timeout = window.setTimeout(() => controller.abort(), GOOGLE_REQUEST_TIMEOUT);

        const uploadedFiles = [];
        let generated;
        let requestError;
        try {
            for (const file of params.uploadedFiles) {
                try {
                    uploadedFiles.push(await uploadGoogleAiStudioFile(params.apiKey, file, controller.signal));
                } catch (error) {
                    if (error.uploadedFile) uploadedFiles.push(error.uploadedFile);
                    throw error;
                }
            }
            requestBody.contents[0].parts.push(...uploadedFiles.map((file) => ({
                fileData: { mimeType: file.mimeType, fileUri: file.uri }
            })));

            const response = await fetch(endpoint.href, {
                method: "POST",
                mode: "cors",
                credentials: "omit",
                cache: "no-store",
                redirect: "error",
                referrerPolicy: "no-referrer",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": params.apiKey
                },
                body: JSON.stringify(requestBody),
                signal: controller.signal
            });
            const responseBody = await readGoogleApiResponse(response, params.apiKey, "request");

            const parts = isRecord(responseBody) && responseBody.candidates &&
                responseBody.candidates[0] &&
                responseBody.candidates[0].content &&
                responseBody.candidates[0].content.parts;
            const text = Array.isArray(parts)
                ? parts.filter((part) => isRecord(part) && typeof part.text === "string")
                    .map((part) => part.text).join("")
                : "";
            if (!text.trim()) {
                const blockReason = isRecord(responseBody) && isRecord(responseBody.promptFeedback) &&
                    typeof responseBody.promptFeedback.blockReason === "string"
                    ? ` (${responseBody.promptFeedback.blockReason})`
                    : "";
                throw new Error(`Google AI Studio returned no text${blockReason}.`);
            }
            if (text.length > MAX_CHATBAR_OUTPUT_LENGTH) {
                throw new Error("The generated reply is too long. Lower maxOutputTokens and try again.");
            }
            generated = { text, model: params.model };
        } catch (error) {
            requestError = error;
        } finally {
            window.clearTimeout(timeout);
        }

        const cleanupResults = await Promise.all(uploadedFiles.map(async (file) => {
            try {
                await deleteGoogleAiStudioFile(params.apiKey, file);
                return "";
            } catch {
                return file.name;
            }
        }));
        instance.googleRequestControllers.delete(controller);
        const cleanupWarning = cleanupResults.some(Boolean)
            ? "Google could not immediately delete an uploaded file. It will be automatically deleted within 48 hours."
            : "";
        if (instances.get(instance.record.id) !== instance) return;

        if (requestError) {
            const message = controller.signal.aborted
                ? "Google AI Studio request timed out. Try again."
                : requestError.message || "Google AI Studio request failed.";
            respondToPlugin(
                instance,
                requestId,
                null,
                `${message}${cleanupWarning ? ` ${cleanupWarning}` : ""}`.slice(0, 600),
                { errorCode: controller.signal.aborted ? "provider_timeout" : "provider_request_failed" }
            );
            return;
        }

        respondToPlugin(instance, requestId, {
            ...generated,
            ...(cleanupWarning ? { cleanupWarning } : {})
        }, "");
    }

    function handleBlockedNetworkRequest(instance, data) {
        if (data.apiVersion !== API_VERSION || !isAllowedNetworkOrigin(data.origin)) {
            return;
        }

        const record = instance.record;
        const saved = getPluginPreferences(record.id);
        const approvedOrigins = Array.from(new Set([
            ...(record.manifest.networkOrigins || []),
            ...(saved.networkOrigins || [])
        ]));
        if (saved.grants.includes("network") && approvedOrigins.includes(data.origin)) {
            const message = `The browser still blocked ${data.origin}, even though it is approved. Check the plugin's own content policy or another browser policy.`;
            setRecordStatus(record, message, false);
            if (activeChatBarPluginId === record.id) setComposerStatus(message, true);
            return;
        }

        if (Date.now() - instance.lastNetworkPermissionPromptAt < 1000) {
            return;
        }
        instance.lastNetworkPermissionPromptAt = Date.now();

        const permission = saveGrantedPluginPermissions(instance, ["network"], [data.origin]);
        if (!permission.granted) {
            const message = `Connection to ${data.origin} is blocked. ${permission.error}`;
            setRecordStatus(record, message, false);
            if (activeChatBarPluginId === record.id) setComposerStatus(message, true);
            return;
        }
        if (permission.restartRequired) {
            restartPluginForNetworkPermission(instance);
        }
    }

    function handlePluginRequest(instance, data) {
        if (typeof data.requestId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(data.requestId)) {
            return;
        }
        if (!instance.ready) {
            respondToPlugin(instance, data.requestId, null, "The plugin is not connected.");
            return;
        }
        if (data.apiVersion !== API_VERSION) {
            respondToPlugin(instance, data.requestId, null, "The plugin API version is not supported.");
            return;
        }
        if (data.method === "permissions.request") {
            requestPluginPermissions(instance, data.requestId, data.params);
            return;
        }
        if (data.method === "googleAiStudio.generateContent") {
            requestGoogleAiStudioContent(instance, data.requestId, data.params)
                .catch((error) => respondToPlugin(
                    instance,
                    data.requestId,
                    null,
                    error.message || "Google AI Studio request failed."
                ));
            return;
        }
        if (data.method !== "notify") {
            respondToPlugin(
                instance,
                data.requestId,
                null,
                `The host does not support "${String(data.method).slice(0, 80)}". Supported methods: permissions.request, notify, googleAiStudio.generateContent.`,
                {
                    errorCode: "unsupported_capability",
                    supportedMethods: [
                        "permissions.request",
                        "notify",
                        "googleAiStudio.generateContent"
                    ]
                }
            );
            return;
        }

        const saved = getPluginPreferences(instance.record.id);
        if (!saved.enabled) {
            respondToPlugin(
                instance,
                data.requestId,
                null,
                "Enable this plugin in Manage plugins before using notifications.",
                { errorCode: "plugin_disabled" }
            );
            return;
        }

        const params = isRecord(data.params) ? data.params : {};
        if (typeof params.message !== "string" || params.message.trim().length === 0 ||
            params.message.length > 240) {
            respondToPlugin(instance, data.requestId, null, "Notification text must be 1-240 characters.", {
                errorCode: "invalid_request"
            });
            return;
        }

        if (!saved.grants.includes("notifications")) {
            const permission = saveGrantedPluginPermissions(instance, ["notifications"], []);
            if (!permission.granted) {
                respondToPlugin(instance, data.requestId, null, permission.error, {
                    errorCode: permission.errorCode,
                    recovery: {
                        method: "permissions.request",
                        params: { permissions: ["notifications"] }
                    }
                });
                return;
            }
        }

        const shown = showNotification(instance.record, params.message.trim());
        if (!shown) {
            respondToPlugin(instance, data.requestId, null, "The host notification area is unavailable.", {
                errorCode: "host_unavailable"
            });
            return;
        }
        respondToPlugin(instance, data.requestId, { shown: true }, "");
    }

    function handlePluginMessage(event) {
        const instance = Array.from(instances.values())
            .find((candidate) => candidate.frame.contentWindow === event.source);
        if (!instance || !isRecord(event.data)) {
            return;
        }

        let serialized;
        try {
            serialized = JSON.stringify(event.data);
        } catch (error) {
            console.warn("Ignored an unserializable plugin message.", error);
            return;
        }
        const messageLimit = isRecord(event.data) && event.data.type === "plugin:chatbar:result"
            ? MAX_CHATBAR_OUTPUT_LENGTH + 2048
            : isRecord(event.data) && event.data.type === "plugin:request" &&
                event.data.method === "googleAiStudio.generateContent"
                ? MAX_GOOGLE_REQUEST_MESSAGE_LENGTH
                : MAX_MESSAGE_LENGTH;
        if (!serialized || serialized.length > messageLimit) {
            console.warn(`Ignored an oversized message from plugin "${instance.record.id}".`);
            return;
        }

        const data = event.data;
        if (data.channel !== CHANNEL || data.pluginId !== instance.record.id ||
            data.token !== instance.token) {
            return;
        }

        if (data.type === "plugin:ready") {
            if (instance.ready || data.apiVersion !== API_VERSION) {
                failPlugin(instance, "The plugin used an invalid or unsupported handshake.");
                return;
            }

            instance.ready = true;
            window.clearTimeout(instance.readyTimeout);
            sendToPlugin(instance, "host:connected", {});
            setRecordStatus(instance.record, "Running.", false);
            return;
        }

        if (data.type === "plugin:chatbar:result") {
            if (instance.ready) {
                handleChatBarResult(instance, data);
            }
            return;
        }

        if (data.type === "plugin:network:blocked") {
            handleBlockedNetworkRequest(instance, data);
            return;
        }

        if (data.type === "plugin:request") {
            handlePluginRequest(instance, data);
        }
    }

    function getImportedPluginFiles(fileList) {
        if (!fileList || fileList.length === 0) {
            throw new Error("Choose a plugin folder to import.");
        }
        if (fileList.length > MAX_IMPORTED_FILES) {
            throw new Error(`A plugin folder can contain at most ${MAX_IMPORTED_FILES} files.`);
        }

        const files = [];
        const paths = new Set();
        let rootFolder = "";
        let totalSize = 0;
        Array.from(fileList).forEach((file) => {
            const relativePath = file.webkitRelativePath;
            if (typeof relativePath !== "string" || relativePath.length === 0) {
                throw new Error("This browser cannot read folder paths. Use a current Chromium-based browser.");
            }

            const segments = relativePath.split("/");
            if (segments.length < 2 || !segments[0]) {
                throw new Error("Select the plugin folder itself, not individual files.");
            }
            if (!rootFolder) {
                rootFolder = segments[0];
            } else if (segments[0] !== rootFolder) {
                throw new Error("Select one plugin folder at a time.");
            }

            const pathSegments = segments.slice(1);
            if (pathSegments.some((segment) =>
                !segment || segment === "." || segment === ".." ||
                segment.includes("\\") || segment.includes("\0")
            )) {
                throw new Error("The plugin folder contains an unsafe file path.");
            }

            const path = pathSegments.join("/");
            if (path.length > 512 || paths.has(path)) {
                throw new Error("The plugin folder contains an invalid or duplicate file path.");
            }
            if (file.size > MAX_IMPORTED_FILE_SIZE) {
                throw new Error(`A plugin file exceeds the ${MAX_IMPORTED_FILE_SIZE / (1024 * 1024)} MB per-file limit.`);
            }

            totalSize += file.size;
            if (totalSize > MAX_IMPORTED_PACKAGE_SIZE) {
                throw new Error(`A plugin folder cannot exceed ${MAX_IMPORTED_PACKAGE_SIZE / (1024 * 1024)} MB.`);
            }

            paths.add(path);
            files.push({ path, file });
        });

        return { files, paths, rootFolder };
    }

    async function importPluginFolder(fileList) {
        if (isImporting || isLoading || isRemovingPlugin) return;

        isImporting = true;
        importButton.disabled = true;
        importShortcutButton.disabled = true;
        updateRestoreControl();
        reloadButton.disabled = true;
        records.forEach(updateRecordControls);
        setManagerStatus("Reading plugin folder...", false);
        let storedId = "";
        let storageWarning = "";

        try {
            try {
                if (!navigator.storage || typeof navigator.storage.persisted !== "function" ||
                    typeof navigator.storage.persist !== "function") {
                    storageWarning = "Browser persistent storage is unavailable; imported files may be cleared by browser policy.";
                } else if (!(await navigator.storage.persisted()) && !(await navigator.storage.persist())) {
                    storageWarning = "The browser declined persistent storage; imported files may be cleared under storage pressure.";
                }
            } catch (error) {
                storageWarning = `Persistent storage could not be confirmed (${error.message}); imported files may be cleared by browser policy.`;
            }

            const selected = getImportedPluginFiles(fileList);
            const manifestFile = selected.files.find((item) => item.path === "manifest.json");
            if (!manifestFile) {
                throw new Error("The selected folder must contain manifest.json at its root.");
            }

            let manifest;
            try {
                manifest = JSON.parse(await manifestFile.file.text());
            } catch (error) {
                throw new Error(`manifest.json is not valid JSON: ${error.message}`);
            }
            if (!isRecord(manifest) || typeof manifest.id !== "string" ||
                !PLUGIN_ID_PATTERN.test(manifest.id)) {
                throw new Error("The plugin manifest must contain a valid lowercase plugin ID.");
            }
            validateManifest(manifest, manifest.id);
            if (!selected.paths.has(manifest.entry)) {
                throw new Error(`The plugin entry file "${manifest.entry}" is missing.`);
            }

            const registry = await readPluginRegistry();
            registeredPluginIds = new Set([
                ...registry.plugins,
                ...preferences.additionalRegistryPlugins
            ]);
            if (registeredPluginIds.has(manifest.id)) {
                throw new Error(`A built-in plugin already uses the ID "${manifest.id}".`);
            }

            const importedPackages = await readImportedPluginPackages();
            if (importedPackages.length >= MAX_IMPORTED_PLUGINS) {
                throw new Error(`You can import up to ${MAX_IMPORTED_PLUGINS} plugin folders.`);
            }
            if (importedPackages.some((plugin) => plugin && plugin.id === manifest.id)) {
                throw new Error(`A plugin with the ID "${manifest.id}" is already imported.`);
            }

            const browserRegistry = buildBrowserPluginRegistry(
                getConfiguredPluginRegistry(registry),
                importedPackages,
                manifest.id
            );
            await storeImportedPluginPackage(
                manifest,
                selected.files,
                browserRegistry,
                selected.rootFolder
            );
            storedId = manifest.id;

            const preparedDocument = await createImportedPluginDocument(manifest.id);
            preparedDocument.objectUrls.forEach((url) => URL.revokeObjectURL(url));

            const previousPreferences = preferences.plugins[manifest.id];
            preferences.plugins[manifest.id] = {
                ...getPluginPreferences(manifest.id),
                enabled: false,
                grants: []
            };
            if (!savePreferences()) {
                if (previousPreferences) preferences.plugins[manifest.id] = previousPreferences;
                else delete preferences.plugins[manifest.id];
                throw new Error("The plugin was not imported because its disabled state could not be saved.");
            }

            await reloadPlugins();
            const importedRecord = records.find((record) => record.id === manifest.id);
            if (!importedRecord || importedRecord.error) {
                throw new Error("The plugin was saved but could not be added to the plugin list.");
            }
            setManagerStatus(
                `Imported ${manifest.name}. It is disabled until you review its permissions.${storageWarning ? ` ${storageWarning}` : ""}`,
                Boolean(storageWarning)
            );
        } catch (error) {
            if (storedId) {
                try {
                    await removeImportedPluginPackage(storedId);
                } catch (cleanupError) {
                    error = new Error(`${error.message} Cleanup failed: ${cleanupError.message}`);
                }
            }
            setManagerStatus(`Import failed: ${error.message}`, true);
        } finally {
            isImporting = false;
            importInput.value = "";
            importButton.disabled = isLoading || isRemovingPlugin;
            importShortcutButton.disabled = isLoading || isRemovingPlugin;
            reloadButton.disabled = isLoading || isRemovingPlugin;
            records.forEach(updateRecordControls);
            updateRegistryUploadControl();
        }
    }

    async function uploadPluginRegistry(fileList) {
        if (isImporting || isLoading || isRemovingPlugin) {
            return;
        }

        isImporting = true;
        importButton.disabled = true;
        importShortcutButton.disabled = true;
        registryUploadButton.disabled = true;
        reloadButton.disabled = true;
        updateRestoreControl();
        records.forEach(updateRecordControls);
        setManagerStatus("Reading registry.json...", false);

        const previousPreferences = preferences;
        let preferencesUpdated = false;
        try {
            if (!fileList || fileList.length !== 1) {
                throw new Error("Choose one registry.json file.");
            }
            const file = fileList[0];
            if (file.size > MAX_REGISTRY_FILE_SIZE) {
                throw new Error(`registry.json cannot exceed ${MAX_REGISTRY_FILE_SIZE / 1024} KB.`);
            }

            let uploadedRegistry;
            try {
                uploadedRegistry = JSON.parse(await file.text());
            } catch (error) {
                throw new Error(`registry.json is not valid JSON: ${error.message}`);
            }
            validateRegistry(uploadedRegistry);

            const bundledRegistry = await readPluginRegistry();
            const importedPackages = await readImportedPluginPackages();
            const importedById = new Map(
                importedPackages
                    .filter((plugin) => isRecord(plugin) && typeof plugin.id === "string")
                    .map((plugin) => [plugin.id, plugin])
            );
            const bundledPluginIds = new Set(bundledRegistry.plugins);

            for (const id of uploadedRegistry.plugins) {
                try {
                    await readPluginRecord(id, bundledPluginIds.has(id) ? null : importedById.get(id));
                } catch (error) {
                    throw new Error(`Plugin "${id}" is unavailable or invalid. Check that plugins/${id}/manifest.json and its entry file are present and match the v1 plugin format. ${error.message}`);
                }
            }

            const additionalRegistryPlugins = Array.from(new Set(uploadedRegistry.plugins))
                .filter((id) => !bundledPluginIds.has(id) && !importedById.has(id));
            const registeredIds = new Set([
                ...bundledRegistry.plugins,
                ...additionalRegistryPlugins
            ]);
            const nextRemovedPlugins = preferences.removedBundledPlugins.filter((id) =>
                registeredIds.has(id)
            );
            const nextRegistry = {
                schemaVersion: bundledRegistry.schemaVersion,
                plugins: Array.from(registeredIds)
                    .filter((id) => !nextRemovedPlugins.includes(id))
            };
            buildBrowserPluginRegistry(nextRegistry, importedPackages);

            const retainedIds = new Set([
                ...nextRegistry.plugins,
                ...importedById.keys()
            ]);
            const removedRecords = records.filter((record) =>
                !record.imported && !retainedIds.has(record.id)
            );
            const nextPreferences = {
                ...preferences,
                plugins: { ...preferences.plugins },
                removedBundledPlugins: nextRemovedPlugins,
                additionalRegistryPlugins
            };
            removedRecords.forEach((record) => {
                delete nextPreferences.plugins[record.id];
            });

            preferences = nextPreferences;
            if (!savePreferences()) {
                preferences = previousPreferences;
                updateRestoreControl();
                return;
            }
            preferencesUpdated = true;

            removedRecords.forEach((record) => stopPlugin(record.id));
            if (removedRecords.some((record) => record.id === selectedPluginId)) {
                closePluginWorkspace();
            }

            await reloadPlugins();
            const reloadFailed = statusElement.classList.contains("is-error");
            const reloadMessage = statusElement.textContent;
            setManagerStatus(
                reloadFailed
                    ? `Registry saved, but the plugin list could not be fully updated: ${reloadMessage}`
                    : `Registry updated. ${additionalRegistryPlugins.length} additional local plugin folder${additionalRegistryPlugins.length === 1 ? "" : "s"} registered; bundled and imported plugins remain included.`,
                reloadFailed
            );
        } catch (error) {
            if (preferencesUpdated) {
                preferences = previousPreferences;
                const preferencesRestored = savePreferences();
                setManagerStatus(
                    `Registry upload failed: ${error.message}${preferencesRestored ? "" : " Previous registry settings could not be restored."}`,
                    true
                );
            } else {
                setManagerStatus(`Registry upload failed: ${error.message}`, true);
            }
        } finally {
            isImporting = false;
            registryInput.value = "";
            importButton.disabled = isLoading || isRemovingPlugin;
            importShortcutButton.disabled = isLoading || isRemovingPlugin;
            registryUploadButton.disabled = isLoading || isRemovingPlugin;
            reloadButton.disabled = isLoading || isRemovingPlugin;
            records.forEach(updateRecordControls);
            updateRestoreControl();
            updateRegistryUploadControl();
        }
    }

    async function reloadPlugins() {
        if (isLoading || isRemovingPlugin) {
            return;
        }

        isLoading = true;
        records.forEach(updateRecordControls);
        navigationElement.setAttribute("aria-busy", "true");
        if (records.length === 0) {
            setPluginNavigationMessage("Loading plugins...", true);
        }
        reloadButton.disabled = true;
        importButton.disabled = true;
        importShortcutButton.disabled = true;
        updateRegistryUploadControl();
        let importedPackages = [];
        let importedStorageAvailable = true;
        const importWarnings = [];
        try {
            importedPackages = await readImportedPluginPackages();
        } catch (error) {
            importedStorageAvailable = false;
            importWarnings.push(`Imported plugin storage is unavailable: ${error.message}`);
        }

        instances.forEach((instance, id) => stopPlugin(id));
        workspaceFrameHost.replaceChildren();
        records = [];
        listElement.replaceChildren();
        navigationElement.replaceChildren();
        setManagerStatus("Loading plugin registry...", false);

        try {
            const registry = await readPluginRegistry();
            registeredPluginIds = new Set([
                ...registry.plugins,
                ...preferences.additionalRegistryPlugins
            ]);
            const installedBundledRegistry = getConfiguredPluginRegistry(registry);
            const importedIds = new Set(importedPackages
                .filter((plugin) => isRecord(plugin) && typeof plugin.id === "string")
                .map((plugin) => plugin.id));
            if (importedStorageAvailable) {
                try {
                    await synchronizeBrowserPluginRegistry(installedBundledRegistry, importedPackages);
                } catch (error) {
                    importWarnings.push(`Browser registry.json could not be updated: ${error.message}`);
                }
            }

            for (const id of installedBundledRegistry.plugins) {
                if (!registry.plugins.includes(id) && importedIds.has(id)) {
                    importWarnings.push(`Additional plugin "${id}" conflicts with an imported plugin and was skipped.`);
                    continue;
                }
                try {
                    records.push(await readPluginRecord(id));
                } catch (error) {
                    records.push({
                        id,
                        error: navigator.onLine
                            || window.location.protocol === "file:"
                            ? error.message
                            : "Offline. Reconnect to load this plugin.",
                        manifest: null
                    });
                }
            }

            if (importedPackages.length > MAX_IMPORTED_PLUGINS) {
                importWarnings.push(`Only the first ${MAX_IMPORTED_PLUGINS} imported plugins can be loaded.`);
                importedPackages = importedPackages.slice(0, MAX_IMPORTED_PLUGINS);
            }
            for (const plugin of importedPackages) {
                if (!isRecord(plugin) || typeof plugin.id !== "string" ||
                    !PLUGIN_ID_PATTERN.test(plugin.id)) {
                    importWarnings.push("An imported plugin has invalid local metadata and was skipped.");
                    continue;
                }
                if (registeredPluginIds.has(plugin.id)) {
                    importWarnings.push(`Imported plugin "${plugin.id}" conflicts with a built-in plugin and was skipped.`);
                    continue;
                }
                try {
                    records.push(await readPluginRecord(plugin.id, plugin));
                } catch (error) {
                    records.push({
                        id: plugin.id,
                        error: error.message,
                        manifest: null,
                        imported: true
                    });
                }
            }

            records.forEach((record) => listElement.appendChild(renderPluginRecord(record)));
            renderPluginNavigation();

            if (preferencesWarning) {
                setManagerStatus(preferencesWarning, true);
            } else {
                const unavailable = records.filter((record) => record.error).length;
                const suffix = unavailable > 0 ? ` ${unavailable} unavailable.` : "";
                const importWarning = importWarnings.length > 0 ? ` ${importWarnings.join(" ")}` : "";
                setManagerStatus(
                    `${records.length} plugin${records.length === 1 ? "" : "s"} available.${suffix}${importWarning}`,
                    importWarnings.length > 0
                );
            }

            records.forEach((record) => {
                if (!record.error && getPluginPreferences(record.id).enabled) {
                    startPlugin(record);
                }
            });
            if (selectedPluginId) {
                if (records.some((record) => record.id === selectedPluginId)) {
                    openPlugin(selectedPluginId);
                } else {
                    workspaceTitleElement.textContent = "Plugin unavailable";
                    workspaceDescriptionElement.textContent = "";
                    workspaceStatusElement.textContent = "This plugin is no longer listed in the registry.";
                    workspaceStatusElement.classList.add("is-error");
                    showWorkspaceNotice("This plugin is no longer listed in the registry.", false);
                    onWorkspaceChange(true);
                }
            }
        } catch (error) {
            const message = navigator.onLine || window.location.protocol === "file:"
                ? error.message
                : "Offline. Reconnect and reload plugins.";
            setManagerStatus(`Plugins could not be loaded: ${message}`, true);
            setPluginNavigationMessage(`Plugins could not be loaded: ${message}`, false);
            if (selectedPluginId) {
                workspaceStatusElement.textContent = message;
                workspaceStatusElement.classList.add("is-error");
                showWorkspaceNotice(message, false);
            }
        } finally {
            isLoading = false;
            reloadButton.disabled = isImporting || isRemovingPlugin;
            importButton.disabled = isImporting || isRemovingPlugin;
            importShortcutButton.disabled = isImporting || isRemovingPlugin;
            updateRegistryUploadControl();
            updateRestoreControl();
            records.forEach(updateRecordControls);
            if (typeof onChatBarPluginsChanged === "function") {
                onChatBarPluginsChanged();
            }
            if (reloadQueued && (navigator.onLine || window.location.protocol === "file:")) {
                reloadQueued = false;
                reloadPlugins();
            }
        }
    }

    function handleOnline() {
        if (isLoading) {
            reloadQueued = true;
            return;
        }

        reloadPlugins();
    }

    function initialize(options) {
        if (isInitialized) {
            return;
        }

        listElement = options.listElement;
        statusElement = options.statusElement;
        reloadButton = options.reloadButton;
        importButton = options.importButton;
        registryUploadButton = options.registryUploadButton;
        restoreBundledButton = options.restoreBundledButton;
        importShortcutButton = options.importShortcutButton;
        importInput = options.importInput;
        registryInput = options.registryInput;
        notificationRegion = options.notificationRegion;
        navigationElement = options.navigationElement;
        workspaceTitleElement = options.workspaceTitleElement;
        workspaceDescriptionElement = options.workspaceDescriptionElement;
        workspaceStatusElement = options.workspaceStatusElement;
        workspaceNoticeElement = options.workspaceNoticeElement;
        workspaceNoticeTextElement = options.workspaceNoticeTextElement;
        workspaceNoticeManageButton = options.workspaceNoticeManageButton;
        workspaceFrameHost = options.workspaceFrameHost;
        chatBarElement = options.chatBarElement;
        modelPickerElement = options.modelPickerElement;
        messageInput = options.messageInput;
        sendButton = options.sendButton;
        composerStatusElement = options.composerStatusElement;
        defaultComposerPlaceholder = messageInput ? messageInput.placeholder : "";
        document.addEventListener("pointerdown", (event) => {
            if (modelPickerElement && !modelPickerElement.contains(event.target)) {
                closeModelPicker();
            }
        });
        modelPickerElement.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                closeModelPicker();
                const trigger = modelPickerElement.querySelector(".composer-model-trigger");
                if (trigger) trigger.focus();
            }
        });
        onWorkspaceChange = options.onWorkspaceChange;
        onManagePlugins = options.onManagePlugins;
        onChatBarPluginsChanged = options.onChatBarPluginsChanged || null;
        onChatBarResult = options.onChatBarResult;
        onSystemNotification = options.onSystemNotification || null;

        const missingElements = [
            ["plugin list", listElement],
            ["plugin status", statusElement],
            ["reload button", reloadButton],
            ["plugin manager import button", importButton],
            ["registry upload button", registryUploadButton],
            ["registry file input", registryInput],
            ["restore bundled plugins button", restoreBundledButton],
            ["sidebar import button", importShortcutButton],
            ["folder input", importInput],
            ["plugin navigation", navigationElement],
            ["workspace title", workspaceTitleElement],
            ["workspace description", workspaceDescriptionElement],
            ["workspace status", workspaceStatusElement],
            ["workspace notice", workspaceNoticeElement],
            ["workspace notice text", workspaceNoticeTextElement],
            ["workspace manage button", workspaceNoticeManageButton],
            ["workspace frame host", workspaceFrameHost],
            ["chat-bar buttons", chatBarElement],
            ["composer model picker", modelPickerElement],
            ["message input", messageInput],
            ["send button", sendButton],
            ["composer status", composerStatusElement]
        ].filter(([, element]) => !element).map(([name]) => name);
        const invalidCallbacks = [
            ["workspace change", onWorkspaceChange],
            ["manage plugins", onManagePlugins],
            ["chat-bar result", onChatBarResult]
        ].filter(([, callback]) => typeof callback !== "function").map(([name]) => name);
        if (missingElements.length || invalidCallbacks.length) {
            const details = [];
            if (missingElements.length) details.push(`missing elements: ${missingElements.join(", ")}`);
            if (invalidCallbacks.length) details.push(`invalid callbacks: ${invalidCallbacks.join(", ")}`);
            throw new Error(`Plugin manager initialization failed (${details.join("; ")}).`);
        }

        isInitialized = true;
        try {
            preferences = readPreferences();
        } catch (error) {
            preferences = {
                version: 1,
                plugins: {},
                removedBundledPlugins: [],
                additionalRegistryPlugins: []
            };
            preferencesWarning = `${error.message} Review permissions and enable plugins again.`;
        }

        window.addEventListener("message", handlePluginMessage);
        window.addEventListener("online", handleOnline);
        reloadButton.addEventListener("click", reloadPlugins);
        importButton.addEventListener("click", () => importInput.click());
        registryUploadButton.addEventListener("click", () => registryInput.click());
        registryInput.addEventListener("change", () => uploadPluginRegistry(registryInput.files));
        restoreBundledButton.addEventListener("click", restoreBundledPlugins);
        importShortcutButton.addEventListener("click", () => importInput.click());
        importInput.addEventListener("change", () => importPluginFolder(importInput.files));
        workspaceNoticeManageButton.addEventListener("click", onManagePlugins);
        updateRestoreControl();
        updateRegistryUploadControl();
        setPluginNavigationMessage("Loading plugins...", true);
        reloadPlugins();
    }

    window.ChatPluginHost = Object.freeze({
        initialize,
        closePluginWorkspace,
        submitChatBarMessage,
        submitSelectedFile,
        getAvailablePlugins,
        getChatBarPlugins,
        setChatBarPluginVisibility,
        getChatBarSubmissionState,
        getPluginPromptBundles,
        getStorageSummary
    });
})();
