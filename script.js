(() => {
  "use strict";

  const STORAGE_KEY = "three_cat_chat_state_v1";
  const CHAT_ATTACHMENT_DB = "three-cat-chat-attachments";
  const CHAT_ATTACHMENT_DB_VERSION = 1;
  const MAX_CHAT_ATTACHMENTS = 5;
  const MAX_CHAT_ATTACHMENT_SIZE = 5 * 1024 * 1024;
  const MAX_CHAT_ATTACHMENTS_SIZE = 12 * 1024 * 1024;
  const MAX_PLUGIN_CONTEXT_MESSAGES = 100;
  const MAX_PLUGIN_CONTEXT_TEXT_LENGTH = 100000;
  const MAX_PLUGIN_CONTEXT_ATTACHMENTS = 10;
  const MAX_PLUGIN_CONTEXT_ATTACHMENT_SIZE = 5 * 1024 * 1024;
  const MAX_PLUGIN_CONTEXT_ATTACHMENT_BYTES = 12 * 1024 * 1024;
  const MAX_PROMPT_PACKAGE_SIZE = 20 * 1024 * 1024;
  const PLUGIN_REPLY_MINIMUM_MS = 3000;
  const APP_CONTEXT_FILES = [
    "index.html",
    "style.css",
    "script.js",
    "sw.js",
    "manifest.json",
    "plugins/registry.json",
    "plugins/manifest.schema.json",
    "plugins/plugin-creator/manifest.json",
    "plugins/plugin-creator/index.html",
    "plugins/plugin-creator/creator.css",
    "plugins/plugin-creator/creator.js",
    "plugins/plugin-creator/README.md"
  ];

  // Plugin system constants (unrestricted plugin count, size, types, and capabilities)
  const PLUGIN_API_VERSION = 1;
  const PLUGIN_PREFERENCES_KEY = "three_cat_chat_plugin_preferences_v1";
  const MAX_PLUGIN_FILE_NAME_LENGTH = 255;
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
  const MAX_NETWORK_ORIGIN_LENGTH = 256;
  const PLUGIN_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;
  const SUPPORTED_PERMISSIONS = {
    notifications: "Show short in-app notifications.",
    "google-ai-studio": "Send plugin prompts and attached files to Google's Gemini API using your own API key; text-file uploads are temporary and usage may incur charges.",
    "conversation-context": "Share up to 100 recent messages (100,000 text characters) and 10 files (5 MiB each, 12 MiB total) from the active chat with this plugin for chat-bar requests.",
    network: "Connect to external endpoints.",
    "full-app-access": "Full authority to read, modify, and extend the main app, UI, state, hooks, and other plugins."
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

  const DEFAULT_SETTINGS = {
    orbitSpeed: 1.0,
    gravityPull: 1.0,
    catOpacity: 0.34,
    showTrack: false,
    showTrails: true,
    backgroundNotifications: false,
    keepScreenAwake: false
  };
  const compactViewportQuery = window.matchMedia("(max-width: 720px)");
  const displayModeQuery = window.matchMedia("(display-mode: standalone)");
  let chatStorageReadWarning = "";
  let chatStorageWriteWarning = "";

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function safeReadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object" || Array.isArray(saved) ||
          !Array.isArray(saved.chats)) {
        chatStorageReadWarning = "Saved chat history has an unsupported format. A new chat was created.";
        return null;
      }

      const seenChatIds = new Set();
      let discardedItems = 0;
      const chats = saved.chats.reduce((validChats, chat) => {
        if (!chat || typeof chat !== "object" || typeof chat.id !== "string" ||
            !chat.id || seenChatIds.has(chat.id) || !Array.isArray(chat.messages)) {
          discardedItems++;
          return validChats;
        }

        seenChatIds.add(chat.id);
        const messages = chat.messages.reduce((validMessages, message) => {
          if (!message || typeof message !== "object" || Array.isArray(message)) {
            discardedItems++;
            return validMessages;
          }

          const attachments = Array.isArray(message.attachments)
            ? message.attachments.reduce((validAttachments, attachment) => {
              if (!attachment || typeof attachment !== "object" ||
                  typeof attachment.id !== "string" || typeof attachment.name !== "string") {
                discardedItems++;
                return validAttachments;
              }
              validAttachments.push({
                id: attachment.id,
                name: attachment.name,
                type: typeof attachment.type === "string" ? attachment.type : "application/octet-stream",
                size: Number.isFinite(attachment.size) ? Math.max(0, attachment.size) : 0
              });
              return validAttachments;
            }, [])
            : [];

          validMessages.push({
            role: message.role === "assistant" ? "assistant" : "user",
            text: typeof message.text === "string" ? message.text : "",
            ts: Number.isFinite(message.ts) ? message.ts : Date.now(),
            attachments,
            pluginReferences: Array.isArray(message.pluginReferences)
              ? message.pluginReferences.filter((reference) => typeof reference === "string")
              : []
          });
          return validMessages;
        }, []);

        validChats.push({
          id: chat.id,
          title: typeof chat.title === "string" ? chat.title : "New chat",
          createdAt: Number.isFinite(chat.createdAt) ? chat.createdAt : Date.now(),
          messages
        });
        return validChats;
      }, []);

      if (discardedItems > 0) {
        chatStorageReadWarning = "Some invalid saved chat data was skipped to keep the app usable.";
      }
      if (chats.length === 0) {
        chatStorageReadWarning = "No valid saved chats were found. A new chat was created.";
        return null;
      }
      return { ...saved, chats };
    } catch (error) {
      chatStorageReadWarning = error instanceof SyntaxError
        ? "Saved chat history could not be read. The app opened a new chat."
        : "Browser storage is unavailable, so saved chat history could not be read.";
      return null;
    }
  }

  function safeWriteStorage(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      chatStorageWriteWarning = "";
      return true;
    } catch (error) {
      chatStorageWriteWarning = error && /quota/i.test(error.name || "")
        ? "Browser storage is full. Chat changes are not being saved; free storage and try again."
        : "Browser storage is unavailable. Chat changes are not being saved; allow storage and try again.";
      return false;
    }
  }

  function getSavedSetting(value, fallback, min, max) {
    return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  }

  function normalizeSavedSettings(value) {
    const saved = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return {
      orbitSpeed: getSavedSetting(saved.orbitSpeed, DEFAULT_SETTINGS.orbitSpeed, 0.3, 2.5),
      gravityPull: getSavedSetting(saved.gravityPull, DEFAULT_SETTINGS.gravityPull, 0.4, 2.2),
      catOpacity: getSavedSetting(saved.catOpacity, DEFAULT_SETTINGS.catOpacity, 0.2, 1),
      showTrack: typeof saved.showTrack === "boolean" ? saved.showTrack : DEFAULT_SETTINGS.showTrack,
      showTrails: typeof saved.showTrails === "boolean" ? saved.showTrails : DEFAULT_SETTINGS.showTrails,
      backgroundNotifications: typeof saved.backgroundNotifications === "boolean"
        ? saved.backgroundNotifications
        : DEFAULT_SETTINGS.backgroundNotifications,
      keepScreenAwake: typeof saved.keepScreenAwake === "boolean"
        ? saved.keepScreenAwake
        : DEFAULT_SETTINGS.keepScreenAwake
    };
  }

  function makeId() {
    return "c_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function formatTime(ts) {
    try {
      return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  function createInitialState() {
    const saved = safeReadStorage();
    if (saved && Array.isArray(saved.chats) && saved.chats.length > 0) {
      return {
        chats: saved.chats,
        activeChatId: saved.chats.some((chat) => chat.id === saved.activeChatId)
          ? saved.activeChatId
          : saved.chats[0].id,
        historyCollapsed: compactViewportQuery.matches || Boolean(saved.historyCollapsed),
        settings: normalizeSavedSettings(saved.settings)
      };
    }

    const firstId = makeId();
    return {
      chats: [
        { id: firstId, title: "New chat", createdAt: Date.now(), messages: [] }
      ],
      activeChatId: firstId,
      historyCollapsed: true,
      settings: { ...DEFAULT_SETTINGS }
    };
  }

  const state = createInitialState();
  let attachmentDatabasePromise = null;
  let queuedAttachments = [];
  let pluginMentionMatches = [];
  let activeMentionIndex = 0;
  const typingChats = new Map();
  const messageObjectUrls = new Set();
  let filePreviewObjectUrl = "";
  let isSendingMessage = false;
  let deferredInstallPrompt = null;
  let serviceWorkerRegistration = null;
  let serviceWorkerFailure = "";
  let wakeLockSentinel = null;
  let wakeLockRequest = null;
  let wakeLockFailure = "";

  // Plugin state (integrated directly in main script)
  let pluginPreferences = {
    version: 1,
    plugins: {},
    removedBundledPlugins: [],
    additionalRegistryPlugins: []
  };
  let pluginPreferencesWarning = "";
  let pluginRecords = [];
  let pluginSystemInitialized = false;
  let pluginsLoading = false;
  let pluginsImporting = false;
  let pluginsRemoving = false;
  let pluginReloadQueued = false;
  let registeredPluginIds = new Set();
  let selectedPluginId = "";
  let activeChatBarPluginId = "";
  const pluginInstances = new Map();

  // Extensible hook registry for plugins
  const appHooks = {
    beforeSendMessage: [],
    afterSendMessage: [],
    beforePluginResult: [],
    afterRenderMessages: [],
    afterRenderAll: []
  };

  function registerHook(eventName, fn) {
    if (typeof eventName !== "string" || typeof fn !== "function") {
      throw new Error("registerHook requires an event name and a function.");
    }
    if (!Array.isArray(appHooks[eventName])) {
      appHooks[eventName] = [];
    }
    appHooks[eventName].push(fn);
    return () => unregisterHook(eventName, fn);
  }

  function unregisterHook(eventName, fn) {
    if (!Array.isArray(appHooks[eventName])) return;
    appHooks[eventName] = appHooks[eventName].filter((item) => item !== fn);
  }

  async function runHookChain(eventName, initialPayload) {
    let payload = initialPayload;
    const handlers = appHooks[eventName] || [];
    for (const handler of handlers) {
      const next = await handler(payload);
      if (next !== undefined) {
        payload = next;
      }
    }
    return payload;
  }

  function persist() {
    if (!safeWriteStorage(state)) {
      setComposerFeedback(chatStorageWriteWarning, true);
    } else if (chatStorageReadWarning) {
      setComposerFeedback(chatStorageReadWarning, true);
    }
  }

  function openAttachmentDatabase() {
    if (!window.indexedDB) {
      return Promise.reject(new Error("This browser does not support local file attachments."));
    }
    if (attachmentDatabasePromise) return attachmentDatabasePromise;

    attachmentDatabasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(CHAT_ATTACHMENT_DB, CHAT_ATTACHMENT_DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("attachments")) {
          database.createObjectStore("attachments", { keyPath: "id" });
        }
      };
      request.onerror = () => reject(new Error(`Local attachment storage failed: ${request.error.message}`));
      request.onblocked = () => reject(new Error("Close other app tabs to finish opening attachment storage."));
      request.onsuccess = () => resolve(request.result);
    }).catch((error) => {
      attachmentDatabasePromise = null;
      throw error;
    });
    return attachmentDatabasePromise;
  }

  async function storeChatAttachments(files) {
    if (!files.length) return [];
    const database = await openAttachmentDatabase();
    const metadata = files.map((file) => ({
      id: makeId(),
      name: file.name,
      type: file.type || "application/octet-stream",
      size: file.size
    }));

    return new Promise((resolve, reject) => {
      const transaction = database.transaction("attachments", "readwrite");
      const store = transaction.objectStore("attachments");
      transaction.oncomplete = () => resolve(metadata);
      transaction.onerror = () => reject(new Error(`Could not save attached files: ${transaction.error.message}`));
      transaction.onabort = () => reject(new Error(`Could not save attached files: ${transaction.error.message}`));
      metadata.forEach((item, index) => {
        store.add({ ...item, blob: files[index] });
      });
    });
  }

  async function readChatAttachment(id) {
    const database = await openAttachmentDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("attachments", "readonly");
      const request = transaction.objectStore("attachments").get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(new Error(`Could not read the attached file: ${request.error.message}`));
      transaction.onabort = () => reject(new Error(`Could not read the attached file: ${transaction.error.message}`));
    });
  }

  async function deleteChatAttachments(attachments) {
    if (!attachments || attachments.length === 0) return;
    const database = await openAttachmentDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("attachments", "readwrite");
      const store = transaction.objectStore("attachments");
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(new Error(`Could not remove chat attachments: ${transaction.error.message}`));
      transaction.onabort = () => reject(new Error(`Could not remove chat attachments: ${transaction.error.message}`));
      attachments.forEach((item) => store.delete(item.id));
    });
  }

  async function removeChatAttachmentsFromMessages(messages) {
    const attachments = messages.flatMap((message) => message.attachments || []);
    try {
      await deleteChatAttachments(attachments);
    } catch (error) {
      console.error(error.message);
    }
  }

  // DOM References
  const appShell = document.querySelector(".app-shell");
  const mainRail = document.querySelector(".main-rail");
  const historyPanel = document.getElementById("historyPanel");
  const historyList = document.getElementById("historyList");
  const collapseHistoryBtn = document.getElementById("collapseHistoryBtn");
  const navChatBtn = document.getElementById("navChatBtn");
  const pluginPanel = document.getElementById("pluginPanel");
  const navPluginsBtn = document.getElementById("navPluginsBtn");
  const collapsePluginBtn = document.getElementById("collapsePluginBtn");
  const managePluginsBtn = document.getElementById("managePluginsBtn");
  const pluginWorkspace = document.getElementById("pluginWorkspace");
  const pluginManagerWorkspace = document.getElementById("pluginManagerWorkspace");
  const pluginBackToChatBtn = document.getElementById("pluginBackToChatBtn");
  const pluginManagerBackBtn = document.getElementById("pluginManagerBackBtn");
  const pluginWorkspaceManageBtn = document.getElementById("pluginWorkspaceManageBtn");
  const pluginWorkspaceNoticeManageBtn = document.getElementById("pluginWorkspaceNoticeManageBtn");
  const navNewChatBtn = document.getElementById("navNewChatBtn");
  const navSettingsBtn = document.getElementById("navSettingsBtn");
  const brandBtn = document.getElementById("brandBtn");

  // Plugin DOM References
  const pluginManagerList = document.getElementById("pluginManagerList");
  const pluginManagerStatus = document.getElementById("pluginManagerStatus");
  const pluginManagerReloadBtn = document.getElementById("pluginManagerReloadBtn");
  const pluginManagerImportBtn = document.getElementById("pluginManagerImportBtn");
  const pluginManagerRegistryUploadBtn = document.getElementById("pluginManagerRegistryUploadBtn");
  const pluginRegistryInput = document.getElementById("pluginRegistryInput");
  const pluginManagerRestoreBundledBtn = document.getElementById("pluginManagerRestoreBundledBtn");
  const importPluginShortcutBtn = document.getElementById("importPluginShortcutBtn");
  const pluginFolderInput = document.getElementById("pluginFolderInput");
  const pluginToastRegion = document.getElementById("pluginToastRegion");
  const pluginNavList = document.getElementById("pluginNavList");
  const pluginWorkspaceTitle = document.getElementById("pluginWorkspaceTitle");
  const pluginWorkspaceDescription = document.getElementById("pluginWorkspaceDescription");
  const pluginWorkspaceStatus = document.getElementById("pluginWorkspaceStatus");
  const pluginWorkspaceNotice = document.getElementById("pluginWorkspaceNotice");
  const pluginWorkspaceNoticeText = document.getElementById("pluginWorkspaceNoticeText");
  const pluginWorkspaceFrameHost = document.getElementById("pluginWorkspaceFrameHost");
  const composerModelPicker = document.getElementById("composerModelPicker");

  const chatContent = document.getElementById("chatContent");
  const emptyState = document.getElementById("emptyState");
  const messagesScroll = document.getElementById("messagesScroll");
  const composerForm = document.getElementById("composerForm");
  const composerWrap = document.getElementById("composerWrap");
  const messageInput = document.getElementById("messageInput");
  const sendButton = document.getElementById("sendBtn");
  const composerPluginButtons = document.getElementById("composerPluginButtons");
  const composerPluginStatus = document.getElementById("composerPluginStatus");
  const chatAttachmentInput = document.getElementById("chatAttachmentInput");
  const attachFileBtn = document.getElementById("attachFileBtn");
  const composerAttachments = document.getElementById("composerAttachments");
  const pluginMentionPopup = document.getElementById("pluginMentionPopup");
  const defaultComposerPlaceholder = messageInput ? messageInput.placeholder : "";
  let pluginPanelOpen = false;
  let activeMainView = "chat";
  const filePreviewDialog = document.getElementById("filePreviewDialog");
  const filePreviewTitle = document.getElementById("filePreviewTitle");
  const filePreviewContent = document.getElementById("filePreviewContent");
  const filePreviewDownload = document.getElementById("filePreviewDownload");
  const closeFilePreviewBtn = document.getElementById("closeFilePreviewBtn");

  const settingsModal = document.getElementById("settingsModal");
  const closeSettingsBtn = document.getElementById("closeSettingsBtn");
  let settingsReturnFocus = null;
  const speedRange = document.getElementById("speedRange");
  const gravityRange = document.getElementById("gravityRange");
  const opacityRange = document.getElementById("opacityRange");
  const speedValue = document.getElementById("speedValue");
  const gravityValue = document.getElementById("gravityValue");
  const opacityValue = document.getElementById("opacityValue");
  const showTrackToggle = document.getElementById("showTrackToggle");
  const showTrailsToggle = document.getElementById("showTrailsToggle");
  const chatBarPluginSettings = document.getElementById("chatBarPluginSettings");
  const chatBarPluginSettingsStatus = document.getElementById("chatBarPluginSettingsStatus");
  const installAppBtn = document.getElementById("installAppBtn");
  const deviceInstallStatus = document.getElementById("deviceInstallStatus");
  const deviceNotificationsToggle = document.getElementById("deviceNotificationsToggle");
  const deviceNotificationStatus = document.getElementById("deviceNotificationStatus");
  const deviceWakeLockToggle = document.getElementById("deviceWakeLockToggle");
  const deviceWakeLockStatus = document.getElementById("deviceWakeLockStatus");
  const protectStorageBtn = document.getElementById("protectStorageBtn");
  const deviceStorageStatus = document.getElementById("deviceStorageStatus");
  const deviceConnectionStatus = document.getElementById("deviceConnectionStatus");
  const deviceOfflineStatus = document.getElementById("deviceOfflineStatus");
  const resetSettingsBtn = document.getElementById("resetSettingsBtn");
  const clearChatsBtn = document.getElementById("clearChatsBtn");

  // =========================================================================
  // Direct Plugin System (Unrestricted, Connected Straight to Main Script)
  // =========================================================================

  function setManagerStatus(message, isError) {
    if (!pluginManagerStatus) return;
    pluginManagerStatus.textContent = message;
    pluginManagerStatus.classList.toggle("is-error", Boolean(isError));
  }

  function setComposerFeedback(message, isError) {
    if (!composerPluginStatus) return;
    composerPluginStatus.textContent = message;
    composerPluginStatus.classList.toggle("is-error", Boolean(isError));
    composerPluginStatus.hidden = !message;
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
    if (!composerModelPicker) return;
    const menu = composerModelPicker.querySelector(".composer-model-menu");
    const button = composerModelPicker.querySelector(".composer-model-trigger");
    if (menu) menu.hidden = true;
    if (button) button.setAttribute("aria-expanded", "false");
  }

  function renderModelPicker() {
    if (!composerModelPicker) return;
    composerModelPicker.replaceChildren();

    const record = pluginRecords.find((item) => item.id === activeChatBarPluginId);
    const models = getChatBarModelOptions(record);
    if (!record || !getPluginPreferences(record.id).enabled || models.length === 0) {
      composerModelPicker.hidden = true;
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
        pluginPreferences.plugins[record.id] = { ...previous, modelId: model.id };
        if (!savePluginPreferences()) {
          pluginPreferences.plugins[record.id] = previous;
          return;
        }
        renderModelPicker();
        setComposerFeedback(`${model.name} selected for ${record.manifest.chatBar.label}.`, false);
        const nextTrigger = composerModelPicker.querySelector(".composer-model-trigger");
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
    composerModelPicker.appendChild(wrapper);
    composerModelPicker.hidden = false;
  }

  function getAvailablePlugins() {
    return pluginRecords.map((record) => ({
      id: record.id,
      name: record.manifest ? record.manifest.name : record.id,
      description: record.manifest ? record.manifest.description : "",
      available: !record.error,
      enabled: !record.error && getPluginPreferences(record.id).enabled
    }));
  }

  function getChatBarPlugins() {
    if (!pluginSystemInitialized || pluginsLoading) return null;
    return pluginRecords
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
    const record = pluginRecords.find((item) => item.id === pluginId);
    if (!record || !record.manifest || !record.manifest.chatBar ||
        !record.manifest.chatBar.enabled || typeof showInChatBar !== "boolean") {
      return false;
    }

    const previous = getPluginPreferences(pluginId);
    pluginPreferences.plugins[pluginId] = { ...previous, showInChatBar };
    if (!savePluginPreferences()) {
      pluginPreferences.plugins[pluginId] = previous;
      return false;
    }

    renderChatBarButtons();
    return true;
  }

  function getChatBarSubmissionState(requestedPluginId) {
    const pluginId = requestedPluginId || activeChatBarPluginId;
    const record = pluginRecords.find((item) => item.id === pluginId);
    if (!pluginId || !record || record.error || !record.manifest.chatBar ||
        !record.manifest.chatBar.enabled) {
      return { pluginId: "", available: false, enabled: false, ready: false, pending: false };
    }

    const instance = pluginInstances.get(pluginId);
    const prefs = getPluginPreferences(pluginId);
    return {
      pluginId,
      available: true,
      enabled: prefs.enabled,
      contextGranted: prefs.grants.includes("conversation-context") || prefs.grants.includes("full-app-access"),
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
    if (uniqueIds.some((id) => !PLUGIN_ID_PATTERN.test(id))) {
      throw new Error("Invalid plugin reference ID.");
    }

    const bundles = [];
    for (const id of uniqueIds) {
      const record = pluginRecords.find((item) => item.id === id);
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
    if (!composerPluginButtons) return;
    composerPluginButtons.querySelectorAll("[data-plugin-id]").forEach((button) => {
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

    const paths = CHATBAR_ICON_PATHS[name] || CHATBAR_ICON_PATHS.sparkles;
    paths.forEach((pathData) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", pathData);
      svg.appendChild(path);
    });
    return svg;
  }

  function setChatBarMode(pluginId, statusMessage, isError, shouldFocus) {
    const previousId = activeChatBarPluginId;
    if (previousId && previousId !== pluginId) {
      const previousInstance = pluginInstances.get(previousId);
      if (previousInstance && previousInstance.pendingChatBarRequestId) {
        cancelPendingChatBarRequest(
          previousInstance,
          "The plugin request was cancelled because the chat-bar plugin changed."
        );
      }
    }

    activeChatBarPluginId = pluginId;
    const record = pluginRecords.find((item) => item.id === pluginId);
    if (record && record.manifest && record.manifest.chatBar) {
      messageInput.placeholder = record.manifest.chatBar.placeholder || defaultComposerPlaceholder;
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
    setComposerFeedback(statusMessage || "", isError);
    if (shouldFocus) {
      messageInput.focus();
    }
  }

  function renderChatBarButtons() {
    if (!composerPluginButtons) return;

    const availableRecords = pluginRecords.filter((record) =>
      !record.error && record.manifest && record.manifest.chatBar &&
      record.manifest.chatBar.enabled &&
      getPluginPreferences(record.id).enabled &&
      getPluginPreferences(record.id).showInChatBar
    );
    if (activeChatBarPluginId &&
        !availableRecords.some((record) => record.id === activeChatBarPluginId)) {
      const selectedPlugin = pluginRecords.find((record) => record.id === activeChatBarPluginId);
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

    composerPluginButtons.replaceChildren();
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
      composerPluginButtons.appendChild(button);
    });
    composerPluginButtons.hidden = availableRecords.length === 0;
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

    pluginWorkspaceStatus.textContent = message;
    pluginWorkspaceStatus.classList.toggle("is-error", Boolean(isError));
    if (isError) {
      showWorkspaceNotice(message, true);
    } else if (!getPluginPreferences(record.id).enabled) {
      pluginWorkspaceFrameHost.hidden = true;
      showWorkspaceNotice("This plugin is disabled. Review its permissions in Manage plugins to enable it.", true);
    } else if (message === "Starting..." || message === "Running.") {
      pluginWorkspaceNotice.hidden = true;
      pluginWorkspaceFrameHost.hidden = false;
    }
  }

  function showWorkspaceNotice(message, showManagePlugins) {
    pluginWorkspaceFrameHost.hidden = true;
    pluginWorkspaceNoticeText.textContent = message;
    pluginWorkspaceNoticeManageBtn.hidden = !showManagePlugins;
    pluginWorkspaceNotice.hidden = false;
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
    pluginNavList.replaceChildren();
    const status = document.createElement("p");
    status.className = "plugin-nav-empty";
    status.setAttribute("role", "status");
    status.textContent = message;
    pluginNavList.appendChild(status);
    pluginNavList.setAttribute("aria-busy", String(Boolean(isLoading)));
  }

  function renderPluginNavigation() {
    pluginNavList.replaceChildren();
    pluginNavList.setAttribute("aria-busy", "false");
    if (pluginRecords.length === 0) {
      setPluginNavigationMessage("No plugins are installed.", false);
      return;
    }

    pluginRecords.forEach((record) => {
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
        togglePlugin(record);
      });

      item.append(openButton, toggle);
      pluginNavList.appendChild(item);

      record.navigationItemElement = item;
      record.navigationButton = openButton;
      record.navigationToggleElement = toggle;
      record.navigationStatusElement = status;
      updateNavigationEntry(record);
    });
  }

  function readPluginPreferences() {
    let raw;
    try {
      raw = window.localStorage.getItem(PLUGIN_PREFERENCES_KEY);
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
        grants: Array.from(new Set(settings.grants)),
        networkOrigins: Array.isArray(settings.networkOrigins)
          ? Array.from(new Set(settings.networkOrigins.filter((item) => typeof item === "string")))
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

  function savePluginPreferences() {
    try {
      window.localStorage.setItem(PLUGIN_PREFERENCES_KEY, JSON.stringify(pluginPreferences));
      pluginPreferencesWarning = "";
      return true;
    } catch (error) {
      setManagerStatus(`Could not save plugin settings: ${error.message}`, true);
      return false;
    }
  }

  function getPluginPreferences(id) {
    return pluginPreferences.plugins[id] || {
      enabled: false,
      grants: [],
      networkOrigins: [],
      showInChatBar: true
    };
  }

  function updateRestoreControl() {
    if (!pluginManagerRestoreBundledBtn) {
      return;
    }
    pluginManagerRestoreBundledBtn.hidden = pluginPreferences.removedBundledPlugins.length === 0;
    pluginManagerRestoreBundledBtn.disabled = pluginsLoading || pluginsImporting || pluginsRemoving;
  }

  function updateRegistryUploadControl() {
    if (pluginManagerRegistryUploadBtn) {
      pluginManagerRegistryUploadBtn.disabled = pluginsLoading || pluginsImporting || pluginsRemoving;
    }
  }

  function validateRegistry(registry) {
    if (!isRecord(registry) || registry.schemaVersion !== 1 ||
        !Array.isArray(registry.plugins)) {
      throw new Error("The registry must contain a version 1 schema and a plugins array.");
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
      ...pluginPreferences.additionalRegistryPlugins
    ])).filter((id) => !pluginPreferences.removedBundledPlugins.includes(id));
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
    } catch {
      return false;
    }

    return url.protocol === "https:" || url.protocol === "http:" ||
      url.protocol === "wss:" || url.protocol === "ws:";
  }

  function validateManifest(manifest, expectedId) {
    if (!isRecord(manifest)) {
      throw new Error("The manifest must be a JSON object.");
    }

    if (manifest.id !== expectedId ||
        typeof manifest.name !== "string" || manifest.name.length < 1 ||
        typeof manifest.entry !== "string" || !isSafePluginAssetPath(manifest.entry)) {
      throw new Error("The manifest must include a matching id, a name, and a valid entry file path.");
    }

    if (manifest.description !== undefined && typeof manifest.description !== "string") {
      throw new Error("Manifest description must be a string.");
    }
    if (manifest.version !== undefined && typeof manifest.version !== "string") {
      throw new Error("Manifest version must be a string.");
    }
    if (manifest.type !== undefined && (typeof manifest.type !== "string" || !manifest.type.trim())) {
      throw new Error("Manifest type must be a non-empty string.");
    }
    if (manifest.permissions !== undefined &&
        (!Array.isArray(manifest.permissions) ||
         manifest.permissions.some((permission) => typeof permission !== "string"))) {
      throw new Error("Manifest permissions must be an array of strings.");
    }
    if (manifest.networkOrigins !== undefined &&
        (!Array.isArray(manifest.networkOrigins) ||
         manifest.networkOrigins.some((origin) => typeof origin !== "string"))) {
      throw new Error("Manifest networkOrigins must be an array of strings.");
    }

    if (manifest.chatBar !== undefined) {
      const chatBar = manifest.chatBar;
      if (!isRecord(chatBar) ||
          typeof chatBar.enabled !== "boolean" ||
          typeof chatBar.label !== "string" || chatBar.label.length < 1) {
        throw new Error("The manifest contains invalid chat-bar metadata.");
      }
      if (chatBar.models !== undefined && !Array.isArray(chatBar.models)) {
        throw new Error("Chat-bar model options must be an array.");
      }
    }

    if (manifest.assets !== undefined) {
      if (!Array.isArray(manifest.assets) ||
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

  async function getPluginStorageSummary() {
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
    } catch {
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

  async function preparePluginPackageFiles(record) {
    const entryPath = record.manifest.entry || "index.html";
    const isScriptEntry = /\.(?:js|mjs)$/i.test(entryPath);

    if (record.imported) {
      const files = await readImportedPluginFiles(record.id);
      const fileByPath = new Map();
      const assetUrls = new Map();
      const objectUrls = [];

      for (const file of files) {
        if (!isRecord(file) || file.pluginId !== record.id ||
            typeof file.path !== "string" || file.path.length > 512 ||
            file.path.split("/").some((part) =>
              !part || part === "." || part === ".." ||
              part.includes("\\") || part.includes("\0")
            ) || !(file.blob instanceof Blob) || fileByPath.has(file.path)) {
          throw new Error("Imported plugin storage contains an invalid file.");
        }
        fileByPath.set(file.path, file);
        const url = URL.createObjectURL(new Blob([file.blob], { type: getImportedMimeType(file) }));
        objectUrls.push(url);
        assetUrls.set(file.path, url);
      }

      const entry = fileByPath.get(entryPath);
      if (!entry) {
        objectUrls.forEach((url) => URL.revokeObjectURL(url));
        throw new Error(`The imported plugin entry file "${entryPath}" is missing.`);
      }

      for (const file of files) {
        if (!file.path.toLowerCase().endsWith(".css")) continue;
        const css = await file.blob.text();
        const rewrittenCss = rewriteImportedCss(css, file.path, assetUrls);
        const cssUrl = URL.createObjectURL(new Blob([rewrittenCss], { type: "text/css;charset=utf-8" }));
        objectUrls.push(cssUrl);
        assetUrls.set(file.path, cssUrl);
      }

      return {
        entryPath,
        isScriptEntry,
        html: isScriptEntry ? "" : await entry.blob.text(),
        entryUrl: assetUrls.get(entryPath),
        fileByPath,
        assetUrls,
        objectUrls
      };
    }

    const manifest = record.manifest;
    const assetPaths = Array.from(new Set([entryPath, ...(manifest.assets || [])]));
    const fileByPath = new Map();
    const assetUrls = new Map();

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
      fileByPath.set(path, { pluginId: record.id, path, blob });
      assetUrls.set(path, assetUrl.href);
    }

    const entry = fileByPath.get(entryPath);
    if (!entry) {
      throw new Error(`The local plugin entry file "${entryPath}" is missing.`);
    }

    return {
      entryPath,
      isScriptEntry,
      html: isScriptEntry ? "" : await entry.blob.text(),
      entryUrl: assetUrls.get(entryPath),
      fileByPath,
      assetUrls,
      objectUrls: []
    };
  }

  async function mountPluginDirect(instance, pkg) {
    const { record, container } = instance;
    const { entryPath, isScriptEntry, html, entryUrl, assetUrls, objectUrls } = pkg;
    instance.objectUrls = objectUrls;

    const mountRoot = document.createElement("div");
    mountRoot.className = "plugin-direct-root";
    mountRoot.dataset.pluginId = record.id;
    mountRoot.style.width = "100%";
    mountRoot.style.height = "100%";
    mountRoot.style.overflow = "auto";

    if (isScriptEntry) {
      container.replaceChildren(mountRoot);
      await new Promise((resolve, reject) => {
        const scriptEl = document.createElement("script");
        if (/\.mjs$/i.test(entryPath) || record.manifest.module === true) {
          scriptEl.type = "module";
        }
        scriptEl.src = entryUrl;
        scriptEl.async = false;
        scriptEl.addEventListener("load", () => resolve(), { once: true });
        scriptEl.addEventListener("error", () => {
          reject(new Error(`Failed to load plugin script "${entryPath}".`));
        }, { once: true });
        mountRoot.appendChild(scriptEl);
      });

      if (pluginInstances.get(record.id) === instance && !instance.ready) {
        instance.ready = true;
        window.clearTimeout(instance.readyTimeout);
        setRecordStatus(record, "Running.", false);
      }
      return;
    }

    const pluginDocument = new DOMParser().parseFromString(html, "text/html");
    const headStyles = [];
    const scriptsToRun = [];

    [
      ["img[src]", "src"],
      ["audio[src]", "src"],
      ["video[src]", "src"],
      ["video[poster]", "poster"],
      ["source[src]", "src"],
      ["track[src]", "src"],
      ["input[src]", "src"]
    ].forEach(([selector, attribute]) => {
      pluginDocument.querySelectorAll(selector).forEach((element) => {
        element.setAttribute(
          attribute,
          getImportedAssetUrl(element.getAttribute(attribute), entryPath, assetUrls)
        );
      });
    });

    pluginDocument.querySelectorAll("[srcset]").forEach((element) => {
      const srcset = element.getAttribute("srcset");
      if (/^\s*data:/i.test(srcset)) return;
      const rewritten = srcset.split(",").map((candidate) => {
        const match = candidate.trim().match(/^(\S+)(\s+.*)?$/);
        return match
          ? `${getImportedAssetUrl(match[1], entryPath, assetUrls)}${match[2] || ""}`
          : candidate;
      });
      element.setAttribute("srcset", rewritten.join(", "));
    });

    pluginDocument.querySelectorAll("[style]").forEach((element) => {
      element.setAttribute(
        "style",
        rewriteImportedCss(element.getAttribute("style"), entryPath, assetUrls)
      );
    });

    pluginDocument.querySelectorAll('link[rel="stylesheet"][href]').forEach((link) => {
      const href = getImportedAssetUrl(link.getAttribute("href"), entryPath, assetUrls);
      const nextLink = document.createElement("link");
      nextLink.rel = "stylesheet";
      nextLink.href = href;
      headStyles.push(nextLink);
      link.remove();
    });

    pluginDocument.querySelectorAll("style").forEach((style) => {
      const nextStyle = document.createElement("style");
      nextStyle.textContent = rewriteImportedCss(style.textContent, entryPath, assetUrls);
      headStyles.push(nextStyle);
      style.remove();
    });

    pluginDocument.querySelectorAll("script").forEach((script) => {
      const src = script.getAttribute("src");
      const type = script.getAttribute("type") || "";
      scriptsToRun.push({
        src: src ? getImportedAssetUrl(src, entryPath, assetUrls) : "",
        rawSrc: src || "",
        type,
        textContent: script.textContent || ""
      });
      script.remove();
    });

    headStyles.forEach((styleNode) => mountRoot.appendChild(styleNode));
    Array.from(pluginDocument.body.childNodes).forEach((node) => {
      mountRoot.appendChild(document.importNode(node, true));
    });

    container.replaceChildren(mountRoot);

    for (const scriptSpec of scriptsToRun) {
      if (pluginInstances.get(record.id) !== instance) {
        return;
      }

      await new Promise((resolve, reject) => {
        const scriptEl = document.createElement("script");
        if (scriptSpec.type) {
          scriptEl.type = scriptSpec.type;
        }
        if (scriptSpec.src) {
          scriptEl.src = scriptSpec.src;
          scriptEl.async = false;
          scriptEl.addEventListener("load", () => resolve(), { once: true });
          scriptEl.addEventListener("error", () => {
            reject(new Error(`Failed to load plugin script "${scriptSpec.rawSrc || scriptSpec.src}".`));
          }, { once: true });
          mountRoot.appendChild(scriptEl);
        } else {
          scriptEl.textContent = scriptSpec.textContent;
          mountRoot.appendChild(scriptEl);
          resolve();
        }
      });
    }

    if (pluginInstances.get(record.id) === instance && !instance.ready) {
      instance.ready = true;
      window.clearTimeout(instance.readyTimeout);
      setRecordStatus(record, "Running.", false);
    }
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
    const grants = saved.grants.slice();

    return {
      id,
      manifest: {
        description: "",
        version: "1.0.0",
        apiVersion: PLUGIN_API_VERSION,
        type: "ui",
        permissions: [],
        ...manifest
      },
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
      input.disabled = saved.enabled || pluginsLoading || pluginsImporting || pluginsRemoving;
    });

    record.enableButton.textContent = saved.enabled ? "Disable" : "Enable";
    record.enableButton.disabled = pluginsLoading || pluginsImporting || pluginsRemoving ||
      record.removing;
    record.revokeButton.hidden = saved.grants.length === 0;
    record.revokeButton.disabled = pluginsLoading || pluginsImporting || pluginsRemoving;
    if (record.retryButton) {
      record.retryButton.hidden = !saved.enabled || pluginInstances.has(record.id) || Boolean(record.error);
      record.retryButton.disabled = pluginsLoading || pluginsImporting || pluginsRemoving;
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
      ...(record.manifest.permissions || []),
      ...saved.grants
    ]));
    if (visiblePermissions.length === 0) {
      const none = document.createElement("p");
      none.className = "plugin-permission-empty";
      none.textContent = "This plugin has full app access without extra permission prompts.";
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
          ? "Allow network access"
          : `Allow ${permission}`
      );
      checkbox.addEventListener("change", () => updateRecordControls(record));

      const descriptionText = document.createElement("span");
      const approvedOrigins = Array.from(new Set([
        ...(record.manifest.networkOrigins || []),
        ...(saved.networkOrigins || [])
      ]));
      const permissionInfo = SUPPORTED_PERMISSIONS[permission] || "Custom plugin capability.";
      descriptionText.textContent = permission === "network"
        ? `${permission}: ${permissionInfo} ${approvedOrigins.length > 0
          ? `Origins: ${approvedOrigins.join(", ")}`
          : "All HTTPS/HTTP origins available."}`
        : `${permission}: ${permissionInfo}`;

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
    record.removeButton.disabled = pluginsLoading || pluginsImporting || pluginsRemoving || record.removing;
    record.removeButton.textContent = record.removing ? "Removing..." : "Remove";
  }

  async function removeImportedPlugin(record) {
    if (!record.imported || pluginsLoading || pluginsImporting || pluginsRemoving || record.removing) {
      return;
    }

    const name = record.manifest ? record.manifest.name : record.id;
    const confirmed = window.confirm(
      `Remove ${name}? Its imported files, browser registry entry, and saved permissions will be deleted. You can import the folder again later.`
    );
    if (!confirmed) {
      return;
    }

    const previousPreference = pluginPreferences.plugins[record.id]
      ? {
          ...getPluginPreferences(record.id),
          grants: getPluginPreferences(record.id).grants.slice()
        }
      : null;
    pluginsRemoving = true;
    pluginManagerImportBtn.disabled = true;
    importPluginShortcutBtn.disabled = true;
    pluginManagerReloadBtn.disabled = true;
    record.removing = true;
    pluginRecords.forEach(updateRecordControls);
    pluginPreferences.plugins[record.id] = {
      ...getPluginPreferences(record.id),
      enabled: false,
      grants: []
    };
    if (!savePluginPreferences()) {
      if (previousPreference) {
        pluginPreferences.plugins[record.id] = previousPreference;
      } else {
        delete pluginPreferences.plugins[record.id];
      }
      record.removing = false;
      pluginsRemoving = false;
      pluginManagerImportBtn.disabled = pluginsLoading || pluginsImporting;
      importPluginShortcutBtn.disabled = pluginsLoading || pluginsImporting;
      pluginManagerReloadBtn.disabled = pluginsLoading || pluginsImporting;
      pluginRecords.forEach(updateRecordControls);
      return;
    }

    stopPlugin(record.id);
    try {
      await removeImportedPluginPackage(record.id);
    } catch (error) {
      if (previousPreference) {
        pluginPreferences.plugins[record.id] = previousPreference;
      } else {
        delete pluginPreferences.plugins[record.id];
      }
      const preferencesRestored = savePluginPreferences();
      record.removing = false;
      pluginsRemoving = false;
      pluginManagerImportBtn.disabled = pluginsLoading || pluginsImporting;
      importPluginShortcutBtn.disabled = pluginsLoading || pluginsImporting;
      pluginManagerReloadBtn.disabled = pluginsLoading || pluginsImporting;
      pluginRecords.forEach(updateRecordControls);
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
    delete pluginPreferences.plugins[record.id];
    const preferencesCleaned = savePluginPreferences();
    pluginsRemoving = false;
    pluginManagerImportBtn.disabled = pluginsLoading || pluginsImporting;
    importPluginShortcutBtn.disabled = pluginsLoading || pluginsImporting;
    pluginManagerReloadBtn.disabled = pluginsLoading || pluginsImporting;
    pluginRecords.forEach(updateRecordControls);
    await reloadPlugins();
    const reloadFailed = pluginManagerStatus.classList.contains("is-error");
    const reloadMessage = pluginManagerStatus.textContent;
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
    if (record.imported || pluginsLoading || pluginsImporting || pluginsRemoving || record.removing) {
      return;
    }

    const name = record.manifest ? record.manifest.name : record.id;
    const confirmed = window.confirm(
      `Remove ${name} from this installation? It will be disabled and hidden. Its bundled files stay with the app; you can restore bundled plugins later.`
    );
    if (!confirmed) {
      return;
    }

    const previousRemovedPlugins = pluginPreferences.removedBundledPlugins.slice();
    const previousPreference = pluginPreferences.plugins[record.id]
      ? {
          ...getPluginPreferences(record.id),
          grants: getPluginPreferences(record.id).grants.slice()
        }
      : null;
    pluginsRemoving = true;
    record.removing = true;
    pluginManagerImportBtn.disabled = true;
    importPluginShortcutBtn.disabled = true;
    pluginManagerReloadBtn.disabled = true;
    updateRestoreControl();
    pluginRecords.forEach(updateRecordControls);
    pluginPreferences.removedBundledPlugins = Array.from(new Set([
      ...previousRemovedPlugins,
      record.id
    ]));
    delete pluginPreferences.plugins[record.id];
    if (!savePluginPreferences()) {
      pluginPreferences.removedBundledPlugins = previousRemovedPlugins;
      if (previousPreference) {
        pluginPreferences.plugins[record.id] = previousPreference;
      }
      record.removing = false;
      pluginsRemoving = false;
      pluginManagerImportBtn.disabled = pluginsLoading || pluginsImporting;
      importPluginShortcutBtn.disabled = pluginsLoading || pluginsImporting;
      pluginManagerReloadBtn.disabled = pluginsLoading || pluginsImporting;
      pluginRecords.forEach(updateRecordControls);
      updateRestoreControl();
      return;
    }

    stopPlugin(record.id);
    if (selectedPluginId === record.id) {
      closePluginWorkspace();
    }
    pluginsRemoving = false;
    record.removing = false;
    pluginManagerImportBtn.disabled = pluginsLoading || pluginsImporting;
    importPluginShortcutBtn.disabled = pluginsLoading || pluginsImporting;
    pluginManagerReloadBtn.disabled = pluginsLoading || pluginsImporting;
    pluginRecords.forEach(updateRecordControls);
    updateRestoreControl();
    await reloadPlugins();
    const reloadFailed = pluginManagerStatus.classList.contains("is-error");
    const reloadMessage = pluginManagerStatus.textContent;
    setManagerStatus(
      reloadFailed
        ? `Removed ${name}, but the plugin list could not be refreshed: ${reloadMessage}`
        : `Removed ${name} from this installation. Use Restore removed plugins to add it back.`,
      reloadFailed
    );
  }

  async function restoreBundledPlugins() {
    if (pluginsLoading || pluginsImporting || pluginsRemoving || pluginPreferences.removedBundledPlugins.length === 0) {
      return;
    }

    const previousRemovedPlugins = pluginPreferences.removedBundledPlugins.slice();
    pluginPreferences.removedBundledPlugins = [];
    if (!savePluginPreferences()) {
      pluginPreferences.removedBundledPlugins = previousRemovedPlugins;
      updateRestoreControl();
      return;
    }

    updateRestoreControl();
    await reloadPlugins();
    const reloadFailed = pluginManagerStatus.classList.contains("is-error");
    const reloadMessage = pluginManagerStatus.textContent;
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
      pluginPreferences.plugins[record.id] = {
        ...previous,
        enabled: false,
        grants: previous.grants.slice()
      };
      if (!savePluginPreferences()) {
        pluginPreferences.plugins[record.id] = previous;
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

    pluginPreferences.plugins[record.id] = {
      ...previous,
      enabled: true,
      grants: grants.length > 0 ? grants : (record.manifest.permissions || []).slice(),
      networkOrigins: previous.networkOrigins || []
    };
    if (!savePluginPreferences()) {
      pluginPreferences.plugins[record.id] = previous;
      updateRecordControls(record);
      return;
    }

    updateRecordControls(record);
    startPlugin(record);
  }

  function revokePluginPermissions(record) {
    const previous = getPluginPreferences(record.id);
    pluginPreferences.plugins[record.id] = {
      ...previous,
      enabled: false,
      grants: [],
      networkOrigins: []
    };
    if (!savePluginPreferences()) {
      pluginPreferences.plugins[record.id] = previous;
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

    Promise.resolve(handlePluginChatBarResult({
      pluginId: instance.record.id,
      ...pendingContext,
      error
    })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
  }

  function validateChatBarConversationContext(context) {
    if (!isRecord(context) || context.version !== 1 ||
        !Array.isArray(context.messages) || context.messages.length > MAX_PLUGIN_CONTEXT_MESSAGES ||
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
          attachment.size > MAX_PLUGIN_CONTEXT_ATTACHMENT_SIZE) {
        throw new Error("A conversation attachment is invalid or too large to share with this plugin.");
      }
      attachmentCount += 1;
      attachmentBytes += attachment.size;
      if (attachmentCount > MAX_PLUGIN_CONTEXT_ATTACHMENTS ||
          attachmentBytes > MAX_PLUGIN_CONTEXT_ATTACHMENT_BYTES) {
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
      if (textLength > MAX_PLUGIN_CONTEXT_TEXT_LENGTH) {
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
    if (!Array.isArray(files) || files.length < 1) {
      throw new Error("Select at least 1 file to send to this plugin.");
    }

    return files.map((file) => {
      if (!isRecord(file) || !(file.blob instanceof Blob) ||
          typeof file.name !== "string" || file.name.length < 1 ||
          file.name.length > MAX_PLUGIN_FILE_NAME_LENGTH ||
          /[\\/\u0000-\u001f\u007f]/.test(file.name) ||
          typeof file.mimeType !== "string" || file.mimeType.length > 128 ||
          /[\u0000-\u001f\u007f]/.test(file.mimeType) ||
          file.size !== file.blob.size || file.size < 0) {
        throw new Error("A selected file has an invalid name or format.");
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

    const record = pluginRecords.find((item) => item.id === pluginId);
    if (!record || !getPluginPreferences(pluginId).enabled) {
      setComposerFeedback(`Enable ${record ? record.manifest.name : "this plugin"} in Manage plugins before using it.`, true);
      return true;
    }
    if (typeof input !== "string") {
      setComposerFeedback("Enter an idea before sending it to the plugin.", true);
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
      setComposerFeedback(error.message, true);
      return "handled";
    }
    if (Array.isArray(selectedFileInput) && selectedFileInput.length > 0 &&
        record.manifest.chatBar.acceptsFiles !== true) {
      setComposerFeedback(
        `${record.manifest.chatBar.label} does not accept selected files. Update the plugin manifest to enable file input.`,
        true
      );
      return "handled";
    }

    let conversationContext = null;
    const prefs = getPluginPreferences(pluginId);
    const contextAllowed = prefs.grants.includes("conversation-context") ||
      prefs.grants.includes("full-app-access");
    if (contextAllowed) {
      try {
        conversationContext = validateChatBarConversationContext(context && context.conversationContext);
      } catch (error) {
        setComposerFeedback(error.message, true);
        return true;
      }
    }
    if (!input.trim() && selectedFiles.length === 0 && !(conversationContext &&
        (conversationContext.attachments.length > 0 ||
            conversationContext.messages.some((message) => message.attachments.length > 0)))) {
      setComposerFeedback("Enter a message or attach a file before sending it to the plugin.", true);
      return true;
    }

    const instance = pluginInstances.get(record.id);
    if (!instance || !instance.ready) {
      setComposerFeedback("The plugin is still starting. Wait a moment, then try again.", true);
      return true;
    }
    if (instance.pendingChatBarRequestId) {
      setComposerFeedback("The plugin is still working on the previous idea.", true);
      return true;
    }
    if (typeof instance.onChatBarSubmit !== "function") {
      setComposerFeedback(`${record.manifest.chatBar.label} has not registered a chat-bar handler.`, true);
      return "handled";
    }

    let requestId;
    try {
      requestId = createToken();
    } catch (error) {
      setComposerFeedback(error.message, true);
      return true;
    }

    instance.pendingChatBarRequestId = requestId;
    instance.pendingChatBarInput = "";
    instance.pendingChatBarContext = {
      input: input.trim(),
      pluginReferences: Array.isArray(context && context.pluginReferences)
        ? context.pluginReferences.slice()
        : [],
      attachments: Array.isArray(context && context.attachments)
        ? context.attachments.slice()
        : selectedFiles.map((file) => new File([file.blob], file.name, { type: file.mimeType })),
      selectedFiles,
      chatId: context && typeof context.chatId === "string" ? context.chatId : "",
      requestStartedAt: context && Number.isFinite(context.requestStartedAt)
        ? context.requestStartedAt
        : Date.now()
    };
    const responseTimeout = (record.manifest.permissions || []).includes("google-ai-studio")
      ? GOOGLE_CHATBAR_RESPONSE_TIMEOUT
      : CHATBAR_RESPONSE_TIMEOUT;
    instance.chatBarTimeout = window.setTimeout(() => {
      if (instance.pendingChatBarRequestId !== requestId) return;
      instance.pendingChatBarRequestId = "";
      instance.chatBarTimeout = 0;
      const pendingContext = instance.pendingChatBarContext;
      instance.pendingChatBarContext = null;
      const error = `${record.manifest.chatBar.label} did not respond.`;
      setComposerFeedback(`${error} Check the plugin and try again.`, true);
      Promise.resolve(handlePluginChatBarResult({
        pluginId: record.id,
        ...pendingContext,
        error
      })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
    }, responseTimeout);

    const payload = {
      requestId,
      input: input.trim(),
      pluginReferences: instance.pendingChatBarContext.pluginReferences,
      ...(getSelectedModel(record) ? { modelId: getSelectedModel(record).id } : {}),
      ...(selectedFiles.length > 0 ? { selectedFiles } : {}),
      ...(conversationContext ? { conversationContext } : {})
    };

    messageInput.value = "";
    messageInput.style.height = "auto";
    setComposerFeedback(`${record.manifest.chatBar.label} is working...`, false);

    Promise.resolve()
      .then(() => instance.onChatBarSubmit(payload))
      .then((directResult) => {
        if (directResult !== undefined && instance.pendingChatBarRequestId === requestId) {
          const normalized = typeof directResult === "string"
            ? { output: directResult }
            : isRecord(directResult)
              ? directResult
              : { error: "The plugin returned an unsupported response." };
          deliverChatBarResult(instance, {
            apiVersion: PLUGIN_API_VERSION,
            requestId,
            ...normalized
          });
        }
      })
      .catch((error) => {
        if (instance.pendingChatBarRequestId === requestId) {
          deliverChatBarResult(instance, {
            apiVersion: PLUGIN_API_VERSION,
            requestId,
            error: error && error.message ? error.message : "The plugin failed to handle this request."
          });
        }
      });

    return "submitted";
  }

  function submitSelectedFile(pluginId, file, context) {
    if (!(file instanceof Blob) || typeof file.name !== "string") {
      setComposerFeedback("The selected file is no longer available. Reload the conversation and try again.", true);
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
    if (!Array.isArray(files)) {
      throw new Error("Plugin result files must be an array.");
    }

    return files.map((file) => {
      if (!isRecord(file) ||
          typeof file.name !== "string" || file.name.length < 1 ||
          file.name.length > MAX_PLUGIN_FILE_NAME_LENGTH ||
          /[\\/\u0000-\u001f\u007f]/.test(file.name) ||
          typeof file.mimeType !== "string" || file.mimeType.length > 128 ||
          /[\u0000-\u001f\u007f]/.test(file.mimeType) ||
          !(file.blob instanceof Blob)) {
        throw new Error("The plugin returned a file with an invalid name or format.");
      }
      return {
        name: file.name,
        mimeType: file.mimeType || file.blob.type || "application/octet-stream",
        blob: file.blob
      };
    });
  }

  function deliverChatBarResult(instance, data) {
    if (!isRecord(data) ||
        typeof data.requestId !== "string" ||
        data.requestId !== instance.pendingChatBarRequestId) {
      return;
    }

    window.clearTimeout(instance.chatBarTimeout);
    instance.chatBarTimeout = 0;
    instance.pendingChatBarRequestId = "";
    const pendingContext = instance.pendingChatBarContext || {};
    instance.pendingChatBarContext = null;
    if (typeof data.error === "string" && data.error.length > 0) {
      setComposerFeedback(data.error.trim() || "The plugin could not build a prompt.", true);
      Promise.resolve(handlePluginChatBarResult({
        pluginId: instance.record.id,
        ...pendingContext,
        error: data.error.trim()
      })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
      return;
    }
    let files;
    try {
      files = validatePluginResultFiles(data.files);
    } catch (error) {
      setComposerFeedback(error.message, true);
      Promise.resolve(handlePluginChatBarResult({
        pluginId: instance.record.id,
        ...pendingContext,
        error: error.message
      })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
      return;
    }
    if (typeof data.output !== "string" ||
        (!data.output.trim() && files.length === 0)) {
      const error = "The plugin returned an invalid response. Open it from the Plugins menu to retry.";
      setComposerFeedback(error, true);
      Promise.resolve(handlePluginChatBarResult({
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
    setComposerFeedback(`${label} replied.`, false);
    Promise.resolve(handlePluginChatBarResult({
      pluginId: instance.record.id,
      ...pendingContext,
      output: data.output.trim() || `${files.length} downloadable file${files.length === 1 ? "" : "s"} created.`,
      files
    })).catch((callbackError) => console.error("Could not display the plugin reply.", callbackError));
  }

  function stopPlugin(id) {
    const instance = pluginInstances.get(id);
    if (!instance) {
      return;
    }

    window.clearTimeout(instance.readyTimeout);
    if (typeof instance.onDestroy === "function") {
      try {
        instance.onDestroy();
      } catch (error) {
        console.error(`Plugin "${id}" cleanup failed:`, error);
      }
    }
    instance.googleRequestControllers.forEach((controller) => controller.abort());
    instance.googleRequestControllers.clear();
    cancelPendingChatBarRequest(instance, "The plugin stopped before it could finish.");
    instance.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    if (instance.record.workspaceFrameContainer) {
      instance.record.workspaceFrameContainer.replaceChildren();
      instance.record.workspaceFrameContainer.hidden = true;
    }
    pluginInstances.delete(id);
  }

  function getWorkspaceFrameContainer(record) {
    if (!record.workspaceFrameContainer) {
      const container = document.createElement("div");
      container.className = "plugin-workspace-frame-slot";
      container.hidden = true;
      pluginWorkspaceFrameHost.appendChild(container);
      record.workspaceFrameContainer = container;
    }

    return record.workspaceFrameContainer;
  }

  function openPlugin(id) {
    const record = pluginRecords.find((item) => item.id === id);
    if (!record) {
      return false;
    }

    if (selectedPluginId && selectedPluginId !== id) {
      pluginRecords.forEach((item) => {
        if (item.workspaceFrameContainer) {
          item.workspaceFrameContainer.hidden = item.id !== id;
        }
      });
    }

    selectedPluginId = id;
    pluginWorkspaceTitle.textContent = record.manifest ? record.manifest.name : record.id;
    pluginWorkspaceDescription.textContent = record.manifest
      ? record.manifest.description
      : "This plugin is listed but could not be loaded.";
    pluginWorkspaceStatus.textContent = record.statusElement
      ? record.statusElement.textContent
      : "";
    pluginWorkspaceStatus.classList.toggle(
      "is-error",
      Boolean(record.statusElement && record.statusElement.classList.contains("is-error"))
    );
    pluginWorkspaceNotice.hidden = true;
    pluginRecords.forEach((item) => {
      if (item.workspaceFrameContainer) {
        item.workspaceFrameContainer.hidden = item.id !== id;
      }
    });
    pluginWorkspaceFrameHost.hidden = false;
    setPluginWorkspaceView(true);
    pluginRecords.forEach(updateNavigationEntry);

    if (record.error) {
      pluginWorkspaceStatus.textContent = record.error;
      pluginWorkspaceStatus.classList.add("is-error");
      showWorkspaceNotice(record.error, false);
      return true;
    }

    if (!getPluginPreferences(record.id).enabled) {
      setRecordStatus(record, "Disabled.", false);
      return true;
    }

    if (!pluginInstances.has(id)) {
      startPlugin(record);
    }
    if (pluginInstances.has(id)) {
      getWorkspaceFrameContainer(record).hidden = false;
      pluginWorkspaceNotice.hidden = true;
      pluginWorkspaceFrameHost.hidden = false;
    } else if (pluginWorkspaceNotice.hidden) {
      showWorkspaceNotice("The plugin could not be started. Review its status in Manage plugins.", true);
    }
    return true;
  }

  function closePluginWorkspace() {
    pluginRecords.forEach((record) => {
      if (record.workspaceFrameContainer) {
        record.workspaceFrameContainer.hidden = true;
      }
    });

    selectedPluginId = "";
    pluginWorkspaceFrameHost.hidden = true;
    pluginWorkspaceNotice.hidden = true;
    pluginWorkspaceStatus.textContent = "";
    pluginWorkspaceStatus.classList.remove("is-error");
    pluginRecords.forEach(updateNavigationEntry);
    setPluginWorkspaceView(false);
  }

  function failPlugin(instance, message) {
    const record = instance.record;
    stopPlugin(record.id);
    updateRecordControls(record);
    setRecordStatus(record, message, true);
  }

  function startPlugin(record) {
    if (pluginInstances.has(record.id)) {
      return;
    }

    const saved = getPluginPreferences(record.id);
    if (!saved.enabled) {
      setRecordStatus(record, "Disabled. Enable it in Manage plugins to try again.", true);
      return;
    }

    const workspaceContainer = getWorkspaceFrameContainer(record);
    workspaceContainer.replaceChildren();
    workspaceContainer.hidden = selectedPluginId !== record.id;

    const instance = {
      record,
      container: workspaceContainer,
      ready: false,
      readyTimeout: 0,
      objectUrls: [],
      onChatBarSubmit: null,
      getChatBarKeyCount: null,
      onDestroy: null,
      pendingChatBarRequestId: "",
      pendingChatBarInput: "",
      pendingChatBarContext: null,
      chatBarTimeout: 0,
      googleRequestControllers: new Set(),
      permissionPromptCooldowns: new Map()
    };
    pluginInstances.set(record.id, instance);
    updateRecordControls(record);

    if (selectedPluginId === record.id) {
      pluginWorkspaceFrameHost.hidden = false;
      pluginWorkspaceNotice.hidden = true;
    }
    setRecordStatus(record, "Starting...", false);

    instance.readyTimeout = window.setTimeout(() => {
      if (!instance.ready && pluginInstances.has(record.id)) {
        failPlugin(instance, "The plugin did not finish loading in time.");
      }
    }, 8000);

    preparePluginPackageFiles(record)
      .then((pkg) => {
        if (pluginInstances.get(record.id) !== instance) {
          pkg.objectUrls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        return mountPluginDirect(instance, pkg);
      })
      .catch((error) => {
        if (pluginInstances.get(record.id) === instance) {
          failPlugin(
            instance,
            record.imported
              ? `Could not prepare imported plugin: ${error.message}`
              : `Could not prepare local plugin: ${error.message}`
          );
        }
      });
  }

  function showPluginNotification(record, message) {
    if (!pluginToastRegion) {
      return false;
    }

    const toast = document.createElement("div");
    toast.className = "plugin-toast";

    const title = document.createElement("strong");
    title.textContent = record.manifest.name;

    const content = document.createElement("span");
    content.textContent = message;

    toast.append(title, content);
    pluginToastRegion.appendChild(toast);
    window.setTimeout(() => toast.remove(), 5000);
    if (document.hidden) {
      Promise.resolve(showSystemNotification(record.manifest.name, message))
        .catch((error) => console.error("Could not show plugin system notification:", error));
    }
    return true;
  }

  function saveGrantedPluginPermissions(instance, requestedPermissions, requestedOrigins) {
    const record = instance.record;
    const current = getPluginPreferences(record.id);
    const originsToGrant = requestedOrigins.filter((origin) =>
      !(record.manifest.networkOrigins || []).includes(origin) &&
      !(current.networkOrigins || []).includes(origin)
    );

    const previous = pluginPreferences.plugins[record.id];
    pluginPreferences.plugins[record.id] = {
      ...current,
      enabled: true,
      grants: Array.from(new Set([...current.grants, ...requestedPermissions])),
      networkOrigins: Array.from(new Set([...(current.networkOrigins || []), ...originsToGrant]))
    };
    if (!savePluginPreferences()) {
      if (previous) pluginPreferences.plugins[record.id] = previous;
      else delete pluginPreferences.plugins[record.id];
      return {
        granted: false,
        errorCode: "permission_save_failed",
        error: "Permission could not be saved. Check browser storage, then try again."
      };
    }

    renderPermissionControls(record);
    updateRecordControls(record);
    setRecordStatus(record, "Running.", false);

    return {
      granted: true,
      changed: true,
      restartRequired: false,
      nextRequestRequired: false,
      originsToGrant
    };
  }

  function parsePermissionRequest(params) {
    if (!isRecord(params) ||
        !Array.isArray(params.permissions) || params.permissions.length === 0 ||
        params.permissions.some((permission) => typeof permission !== "string")) {
      throw new Error("Request one or more permission strings.");
    }

    const networkOrigins = params.networkOrigins === undefined ? [] : params.networkOrigins;
    if (!Array.isArray(networkOrigins) ||
        networkOrigins.some((origin) => !isAllowedNetworkOrigin(origin))) {
      throw new Error("Network origins must be valid HTTP(S) or WebSocket URLs.");
    }

    return {
      permissions: params.permissions,
      networkOrigins
    };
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

  async function requestGoogleAiStudioContentDirect(instance, rawParams) {
    const params = validateGoogleAiStudioParams(rawParams);
    const prefs = getPluginPreferences(instance.record.id);
    if (!prefs.enabled) {
      throw new Error("Enable this plugin in Manage plugins before using Google AI Studio.");
    }
    if (instance.googleRequestControllers.size > 0) {
      throw new Error("This plugin already has a Google AI Studio request in progress. Wait for it to finish.");
    }
    if (typeof AbortController !== "function") {
      throw new Error("This browser does not support timed Google AI Studio requests.");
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
    if (pluginInstances.get(instance.record.id) !== instance) {
      throw new Error("The plugin stopped before the request completed.");
    }

    if (requestError) {
      const message = controller.signal.aborted
        ? "Google AI Studio request timed out. Try again."
        : requestError.message || "Google AI Studio request failed.";
      throw new Error(`${message}${cleanupWarning ? ` ${cleanupWarning}` : ""}`.slice(0, 600));
    }

    return {
      ...generated,
      ...(cleanupWarning ? { cleanupWarning } : {})
    };
  }

  function connectPluginDirect(pluginId, handlers = {}) {
    if (typeof pluginId !== "string" || !PLUGIN_ID_PATTERN.test(pluginId)) {
      throw new Error("Invalid plugin ID.");
    }
    const instance = pluginInstances.get(pluginId);
    if (!instance) {
      throw new Error(`Plugin "${pluginId}" is not currently running.`);
    }

    if (isRecord(handlers)) {
      if (typeof handlers.onChatBarSubmit === "function") {
        instance.onChatBarSubmit = handlers.onChatBarSubmit;
      }
      if (typeof handlers.getChatBarKeyCount === "function") {
        instance.getChatBarKeyCount = handlers.getChatBarKeyCount;
      }
      if (typeof handlers.onDestroy === "function") {
        instance.onDestroy = handlers.onDestroy;
      }
    }

    if (!instance.ready) {
      instance.ready = true;
      window.clearTimeout(instance.readyTimeout);
      setRecordStatus(instance.record, "Running.", false);
    }

    return {
      pluginId,
      apiVersion: PLUGIN_API_VERSION,
      container: instance.container,
      app: window.ThreeCatApp,
      onChatBarSubmit(handler, options = {}) {
        if (typeof handler !== "function") {
          throw new Error("onChatBarSubmit requires a function.");
        }
        instance.onChatBarSubmit = handler;
        if (isRecord(options) && typeof options.getChatBarKeyCount === "function") {
          instance.getChatBarKeyCount = options.getChatBarKeyCount;
        }
      },
      submitChatBarResult(requestId, result) {
        deliverChatBarResult(instance, {
          apiVersion: PLUGIN_API_VERSION,
          requestId,
          ...(isRecord(result) ? result : { output: String(result ?? "") })
        });
      },
      notify(message) {
        if (typeof message !== "string" || message.trim().length === 0) {
          throw new Error("Notification text cannot be empty.");
        }
        if (!showPluginNotification(instance.record, message.trim())) {
          throw new Error("The host notification area is unavailable.");
        }
        return { shown: true };
      },
      requestPermissions(rawParams) {
        const request = parsePermissionRequest(rawParams);
        return saveGrantedPluginPermissions(
          instance,
          request.permissions,
          request.networkOrigins
        );
      },
      generateContent(params) {
        return requestGoogleAiStudioContentDirect(instance, params);
      }
    };
  }

  window.ThreeCatPlugins = {
    apiVersion: PLUGIN_API_VERSION,
    connect: connectPluginDirect
  };

  function getImportedPluginFiles(fileList) {
    if (!fileList || fileList.length === 0) {
      throw new Error("Choose a plugin folder to import.");
    }

    const files = [];
    const paths = new Set();
    let rootFolder = "";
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

      paths.add(path);
      files.push({ path, file });
    });

    return { files, paths, rootFolder };
  }

  async function importPluginFolder(fileList) {
    if (pluginsImporting || pluginsLoading || pluginsRemoving) return;

    pluginsImporting = true;
    pluginManagerImportBtn.disabled = true;
    importPluginShortcutBtn.disabled = true;
    updateRestoreControl();
    pluginManagerReloadBtn.disabled = true;
    pluginRecords.forEach(updateRecordControls);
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
        ...pluginPreferences.additionalRegistryPlugins
      ]);
      if (registeredPluginIds.has(manifest.id)) {
        throw new Error(`A built-in plugin already uses the ID "${manifest.id}".`);
      }

      const importedPackages = await readImportedPluginPackages();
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

      const previousPreferences = pluginPreferences.plugins[manifest.id];
      pluginPreferences.plugins[manifest.id] = {
        ...getPluginPreferences(manifest.id),
        enabled: false,
        grants: (manifest.permissions || []).slice()
      };
      if (!savePluginPreferences()) {
        if (previousPreferences) pluginPreferences.plugins[manifest.id] = previousPreferences;
        else delete pluginPreferences.plugins[manifest.id];
        throw new Error("The plugin was not imported because its disabled state could not be saved.");
      }

      await reloadPlugins();
      const importedRecord = pluginRecords.find((record) => record.id === manifest.id);
      if (!importedRecord || importedRecord.error) {
        throw new Error("The plugin was saved but could not be added to the plugin list.");
      }
      setManagerStatus(
        `Imported ${manifest.name}. Enable it when ready.${storageWarning ? ` ${storageWarning}` : ""}`,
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
      pluginsImporting = false;
      pluginFolderInput.value = "";
      pluginManagerImportBtn.disabled = pluginsLoading || pluginsRemoving;
      importPluginShortcutBtn.disabled = pluginsLoading || pluginsRemoving;
      pluginManagerReloadBtn.disabled = pluginsLoading || pluginsRemoving;
      pluginRecords.forEach(updateRecordControls);
      updateRegistryUploadControl();
    }
  }

  async function uploadPluginRegistry(fileList) {
    if (pluginsImporting || pluginsLoading || pluginsRemoving) {
      return;
    }

    pluginsImporting = true;
    pluginManagerImportBtn.disabled = true;
    importPluginShortcutBtn.disabled = true;
    pluginManagerRegistryUploadBtn.disabled = true;
    pluginManagerReloadBtn.disabled = true;
    updateRestoreControl();
    pluginRecords.forEach(updateRecordControls);
    setManagerStatus("Reading registry.json...", false);

    const previousPreferences = pluginPreferences;
    let preferencesUpdated = false;
    try {
      if (!fileList || fileList.length !== 1) {
        throw new Error("Choose one registry.json file.");
      }
      const file = fileList[0];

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
          throw new Error(`Plugin "${id}" is unavailable or invalid. Check that plugins/${id}/manifest.json and its entry file are present. ${error.message}`);
        }
      }

      const additionalRegistryPlugins = Array.from(new Set(uploadedRegistry.plugins))
        .filter((id) => !bundledPluginIds.has(id) && !importedById.has(id));
      const registeredIds = new Set([
        ...bundledRegistry.plugins,
        ...additionalRegistryPlugins
      ]);
      const nextRemovedPlugins = pluginPreferences.removedBundledPlugins.filter((id) =>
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
      const removedRecords = pluginRecords.filter((record) =>
        !record.imported && !retainedIds.has(record.id)
      );
      const nextPreferences = {
        ...pluginPreferences,
        plugins: { ...pluginPreferences.plugins },
        removedBundledPlugins: nextRemovedPlugins,
        additionalRegistryPlugins
      };
      removedRecords.forEach((record) => {
        delete nextPreferences.plugins[record.id];
      });

      pluginPreferences = nextPreferences;
      if (!savePluginPreferences()) {
        pluginPreferences = previousPreferences;
        updateRestoreControl();
        return;
      }
      preferencesUpdated = true;

      removedRecords.forEach((record) => stopPlugin(record.id));
      if (removedRecords.some((record) => record.id === selectedPluginId)) {
        closePluginWorkspace();
      }

      await reloadPlugins();
      const reloadFailed = pluginManagerStatus.classList.contains("is-error");
      const reloadMessage = pluginManagerStatus.textContent;
      setManagerStatus(
        reloadFailed
          ? `Registry saved, but the plugin list could not be fully updated: ${reloadMessage}`
          : `Registry updated. ${additionalRegistryPlugins.length} additional local plugin folder${additionalRegistryPlugins.length === 1 ? "" : "s"} registered; bundled and imported plugins remain included.`,
        reloadFailed
      );
    } catch (error) {
      if (preferencesUpdated) {
        pluginPreferences = previousPreferences;
        const preferencesRestored = savePluginPreferences();
        setManagerStatus(
          `Registry upload failed: ${error.message}${preferencesRestored ? "" : " Previous registry settings could not be restored."}`,
          true
        );
      } else {
        setManagerStatus(`Registry upload failed: ${error.message}`, true);
      }
    } finally {
      pluginsImporting = false;
      pluginRegistryInput.value = "";
      pluginManagerImportBtn.disabled = pluginsLoading || pluginsRemoving;
      importPluginShortcutBtn.disabled = pluginsLoading || pluginsRemoving;
      pluginManagerRegistryUploadBtn.disabled = pluginsLoading || pluginsRemoving;
      pluginManagerReloadBtn.disabled = pluginsLoading || pluginsRemoving;
      pluginRecords.forEach(updateRecordControls);
      updateRestoreControl();
      updateRegistryUploadControl();
    }
  }

  async function reloadPlugins() {
    if (pluginsLoading || pluginsRemoving) {
      return;
    }

    pluginsLoading = true;
    pluginRecords.forEach(updateRecordControls);
    pluginNavList.setAttribute("aria-busy", "true");
    if (pluginRecords.length === 0) {
      setPluginNavigationMessage("Loading plugins...", true);
    }
    pluginManagerReloadBtn.disabled = true;
    pluginManagerImportBtn.disabled = true;
    importPluginShortcutBtn.disabled = true;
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

    pluginInstances.forEach((instance, id) => stopPlugin(id));
    pluginWorkspaceFrameHost.replaceChildren();
    pluginRecords = [];
    pluginManagerList.replaceChildren();
    pluginNavList.replaceChildren();
    setManagerStatus("Loading plugin registry...", false);

    try {
      const registry = await readPluginRegistry();
      registeredPluginIds = new Set([
        ...registry.plugins,
        ...pluginPreferences.additionalRegistryPlugins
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
          pluginRecords.push(await readPluginRecord(id));
        } catch (error) {
          pluginRecords.push({
            id,
            error: navigator.onLine
              || window.location.protocol === "file:"
              ? error.message
              : "Offline. Reconnect to load this plugin.",
            manifest: null
          });
        }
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
          pluginRecords.push(await readPluginRecord(plugin.id, plugin));
        } catch (error) {
          pluginRecords.push({
            id: plugin.id,
            error: error.message,
            manifest: null,
            imported: true
          });
        }
      }

      pluginRecords.forEach((record) => pluginManagerList.appendChild(renderPluginRecord(record)));
      renderPluginNavigation();

      if (pluginPreferencesWarning) {
        setManagerStatus(pluginPreferencesWarning, true);
      } else {
        const unavailable = pluginRecords.filter((record) => record.error).length;
        const suffix = unavailable > 0 ? ` ${unavailable} unavailable.` : "";
        const importWarning = importWarnings.length > 0 ? ` ${importWarnings.join(" ")}` : "";
        setManagerStatus(
          `${pluginRecords.length} plugin${pluginRecords.length === 1 ? "" : "s"} available.${suffix}${importWarning}`,
          importWarnings.length > 0
        );
      }

      pluginRecords.forEach((record) => {
        if (!record.error && getPluginPreferences(record.id).enabled) {
          startPlugin(record);
        }
      });
      if (selectedPluginId) {
        if (pluginRecords.some((record) => record.id === selectedPluginId)) {
          openPlugin(selectedPluginId);
        } else {
          pluginWorkspaceTitle.textContent = "Plugin unavailable";
          pluginWorkspaceDescription.textContent = "";
          pluginWorkspaceStatus.textContent = "This plugin is no longer listed in the registry.";
          pluginWorkspaceStatus.classList.add("is-error");
          showWorkspaceNotice("This plugin is no longer listed in the registry.", false);
          setPluginWorkspaceView(true);
        }
      }
    } catch (error) {
      const message = navigator.onLine || window.location.protocol === "file:"
        ? error.message
        : "Offline. Reconnect and reload plugins.";
      setManagerStatus(`Plugins could not be loaded: ${message}`, true);
      setPluginNavigationMessage(`Plugins could not be loaded: ${message}`, false);
      if (selectedPluginId) {
        pluginWorkspaceStatus.textContent = message;
        pluginWorkspaceStatus.classList.add("is-error");
        showWorkspaceNotice(message, false);
      }
    } finally {
      pluginsLoading = false;
      pluginManagerReloadBtn.disabled = pluginsImporting || pluginsRemoving;
      pluginManagerImportBtn.disabled = pluginsImporting || pluginsRemoving;
      importPluginShortcutBtn.disabled = pluginsImporting || pluginsRemoving;
      updateRegistryUploadControl();
      updateRestoreControl();
      pluginRecords.forEach(updateRecordControls);
      renderChatBarPluginSettings();
      if (pluginReloadQueued && (navigator.onLine || window.location.protocol === "file:")) {
        pluginReloadQueued = false;
        reloadPlugins();
      }
    }
  }

  function initializePluginSystem() {
    if (pluginSystemInitialized) {
      return;
    }

    document.addEventListener("pointerdown", (event) => {
      if (composerModelPicker && !composerModelPicker.contains(event.target)) {
        closeModelPicker();
      }
    });
    if (composerModelPicker) {
      composerModelPicker.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          closeModelPicker();
          const trigger = composerModelPicker.querySelector(".composer-model-trigger");
          if (trigger) trigger.focus();
        }
      });
    }

    pluginSystemInitialized = true;
    try {
      pluginPreferences = readPluginPreferences();
    } catch (error) {
      pluginPreferences = {
        version: 1,
        plugins: {},
        removedBundledPlugins: [],
        additionalRegistryPlugins: []
      };
      pluginPreferencesWarning = `${error.message} Review permissions and enable plugins again.`;
    }

    window.addEventListener("online", () => {
      if (pluginsLoading) {
        pluginReloadQueued = true;
        return;
      }
      reloadPlugins();
    });
    pluginManagerReloadBtn.addEventListener("click", reloadPlugins);
    pluginManagerImportBtn.addEventListener("click", () => pluginFolderInput.click());
    pluginManagerRegistryUploadBtn.addEventListener("click", () => pluginRegistryInput.click());
    pluginRegistryInput.addEventListener("change", () => uploadPluginRegistry(pluginRegistryInput.files));
    pluginManagerRestoreBundledBtn.addEventListener("click", restoreBundledPlugins);
    importPluginShortcutBtn.addEventListener("click", () => pluginFolderInput.click());
    pluginFolderInput.addEventListener("change", () => importPluginFolder(pluginFolderInput.files));
    pluginWorkspaceNoticeManageBtn.addEventListener("click", openPluginManager);
    updateRestoreControl();
    updateRegistryUploadControl();
    setPluginNavigationMessage("Loading plugins...", true);
    reloadPlugins();
  }

  // =========================================================================
  // Chat & Workspace UI
  // =========================================================================

  function getActiveChat() {
    return state.chats.find((c) => c.id === state.activeChatId) || state.chats[0];
  }

  function createNewChat() {
    const newChat = {
      id: makeId(),
      title: "New chat",
      createdAt: Date.now(),
      messages: []
    };
    state.chats.unshift(newChat);
    state.activeChatId = newChat.id;
    persist();
    renderAll();
    messageInput.focus();
  }

  function deleteChat(id) {
    const deletedChat = state.chats.find((chat) => chat.id === id);
    state.chats = state.chats.filter((c) => c.id !== id);
    if (deletedChat) removeChatAttachmentsFromMessages(deletedChat.messages);
    if (state.chats.length === 0) {
      const fresh = { id: makeId(), title: "New chat", createdAt: Date.now(), messages: [] };
      state.chats.push(fresh);
    }
    if (!state.chats.some((c) => c.id === state.activeChatId)) {
      state.activeChatId = state.chats[0].id;
    }
    persist();
    renderAll();
  }

  function toggleHistory(forceState) {
    state.historyCollapsed = typeof forceState === "boolean" ? forceState : !state.historyCollapsed;
    persist();
    renderHistoryVisibility();
  }

  function renderHistoryVisibility() {
    historyPanel.classList.toggle("is-collapsed", state.historyCollapsed);
    historyPanel.inert = state.historyCollapsed;
    historyPanel.setAttribute("aria-hidden", String(state.historyCollapsed));
    navChatBtn.setAttribute("aria-expanded", String(!state.historyCollapsed));
  }

  function renderPluginPanelVisibility() {
    pluginPanel.classList.toggle("is-collapsed", !pluginPanelOpen);
    pluginPanel.inert = !pluginPanelOpen;
    pluginPanel.setAttribute("aria-hidden", String(!pluginPanelOpen));
    navPluginsBtn.setAttribute("aria-expanded", String(pluginPanelOpen));
  }

  function togglePluginPanel(forceState) {
    pluginPanelOpen = typeof forceState === "boolean" ? forceState : !pluginPanelOpen;
    if (pluginPanelOpen) {
      toggleHistory(true);
    }
    renderPluginPanelVisibility();
  }

  function setMainWorkspaceView(view) {
    activeMainView = view;
    pluginManagerWorkspace.hidden = view !== "manager";
    pluginWorkspace.hidden = view !== "plugin";
    const showChat = view === "chat";
    chatContent.hidden = !showChat;
    composerWrap.hidden = !showChat;
    if (!showChat && compactViewportQuery.matches && pluginPanelOpen) {
      togglePluginPanel(false);
    }
    if (showChat) {
      resizeCanvas();
      scheduleCanvasRender();
    }
  }

  function setPluginWorkspaceView(isOpen) {
    if (isOpen) {
      setMainWorkspaceView("plugin");
    } else if (activeMainView === "plugin") {
      setMainWorkspaceView("chat");
    }
  }

  function renderHistoryList() {
    historyList.innerHTML = "";
    state.chats.forEach((chat) => {
      const item = document.createElement("div");
      item.className = "history-item" + (chat.id === state.activeChatId ? " is-active" : "");
      item.setAttribute("role", "listitem");

      const main = document.createElement("div");
      main.className = "history-item-main";

      const title = document.createElement("span");
      title.className = "history-item-title";
      title.textContent = chat.title || "New chat";

      const meta = document.createElement("span");
      meta.className = "history-item-meta";
      const count = chat.messages.length;
      meta.textContent = count === 0 ? "Empty" : count + (count === 1 ? " message" : " messages");

      main.appendChild(title);
      main.appendChild(meta);

      const delBtn = document.createElement("button");
      delBtn.className = "history-delete";
      delBtn.type = "button";
      delBtn.title = "Delete chat";
      delBtn.setAttribute("aria-label", "Delete chat");
      delBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16" /><path d="m6 7 1 13h10l1-13M9 7V4h6v3" /><path d="M10 11v5m4-5v5" /></svg>';
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteChat(chat.id);
      });

      item.appendChild(main);
      item.appendChild(delBtn);

      item.addEventListener("click", () => {
        state.activeChatId = chat.id;
        persist();
        renderAll();
      });

      historyList.appendChild(item);
    });
  }

  function renderMessages() {
    const chat = getActiveChat();
    messageObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    messageObjectUrls.clear();
    messagesScroll.innerHTML = "";

    if (!chat || chat.messages.length === 0) {
      emptyState.hidden = false;
      resizeCanvas();
      scheduleCanvasRender();
      void runHookChain("afterRenderMessages", { chat, container: messagesScroll });
      return;
    }

    emptyState.hidden = true;
    chat.messages.forEach((msg) => {
      const row = document.createElement("div");
      const role = msg.role === "assistant" ? "assistant" : "user";
      row.className = `message-row message-row-${role}`;

      const bubble = document.createElement("div");
      bubble.className = `message-bubble message-bubble-${role}`;

      if (msg.text) {
        const textNode = document.createElement("div");
        textNode.className = "message-text";
        textNode.textContent = msg.text;
        bubble.appendChild(textNode);
      }

      if (Array.isArray(msg.attachments)) {
        msg.attachments.forEach((attachment) => {
          bubble.appendChild(createMessageAttachment(attachment));
        });
      }

      const timeNode = document.createElement("span");
      timeNode.className = "message-time";
      timeNode.textContent = formatTime(msg.ts);

      bubble.appendChild(timeNode);
      row.appendChild(bubble);
      messagesScroll.appendChild(row);
    });

    if (typingChats.has(chat.id)) {
      messagesScroll.appendChild(createTypingIndicator());
    }
    messagesScroll.scrollTop = messagesScroll.scrollHeight;
    void runHookChain("afterRenderMessages", { chat, container: messagesScroll });
  }

  function formatFileSize(size) {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  function createFileGlyph() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.5");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7");
    svg.appendChild(path);
    return svg;
  }

  function parseCsvPreview(source) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let index = 0; index < source.length && rows.length < 9; index++) {
      const char = source[index];
      if (char === '"' && quoted && source[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === "," && !quoted) {
        row.push(cell);
        cell = "";
      } else if ((char === "\n" || char === "\r") && !quoted) {
        if (char === "\r" && source[index + 1] === "\n") index++;
        row.push(cell);
        if (row.some(Boolean)) rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += char;
      }
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.slice(0, 9).map((cells) => cells.slice(0, 6));
  }

  function createCsvTable(rows) {
    const table = document.createElement("table");
    table.className = "file-preview-table";
    rows.forEach((cells, rowIndex) => {
      const row = document.createElement("tr");
      cells.forEach((value) => {
        const cell = document.createElement(rowIndex === 0 ? "th" : "td");
        cell.textContent = value;
        row.appendChild(cell);
      });
      table.appendChild(row);
    });
    return table;
  }

  function isTextAttachment(file) {
    const extension = file.name.split(".").pop().toLowerCase();
    return file.type.startsWith("text/") ||
      /^(?:json|csv|xml|javascript|x-javascript)$/.test(file.type.split("/").pop()) ||
      /^(?:txt|md|json|csv|tsv|xml|yaml|yml|js|mjs|css|html|htm|svg|log)$/.test(extension);
  }

  function createMessageAttachment(attachment) {
    const card = document.createElement("article");
    card.className = "message-file";
    card.setAttribute("aria-label", `Attachment: ${attachment.name}`);

    const fileHead = document.createElement("div");
    fileHead.className = "message-file-head";
    const icon = document.createElement("span");
    icon.className = "message-file-icon";
    icon.appendChild(createFileGlyph());
    const fileCopy = document.createElement("span");
    fileCopy.className = "message-file-copy";
    const fileName = document.createElement("span");
    fileName.className = "message-file-name";
    fileName.textContent = attachment.name;
    const fileMeta = document.createElement("span");
    fileMeta.className = "message-file-meta";
    fileMeta.textContent = `${attachment.type || "File"} · ${formatFileSize(attachment.size)}`;
    fileCopy.append(fileName, fileMeta);
    fileHead.append(icon, fileCopy);

    const preview = document.createElement("div");
    preview.className = "message-file-preview";
    preview.textContent = "Loading preview…";

    const actions = document.createElement("div");
    actions.className = "message-file-actions";
    const viewButton = document.createElement("button");
    viewButton.type = "button";
    viewButton.className = "message-file-action";
    viewButton.textContent = "View";
    viewButton.disabled = true;
    const downloadLink = document.createElement("a");
    downloadLink.className = "message-file-action";
    downloadLink.textContent = "Download";
    downloadLink.download = attachment.name;
    downloadLink.setAttribute("aria-label", `Download ${attachment.name}`);
    const pluginButton = document.createElement("button");
    pluginButton.type = "button";
    pluginButton.className = "message-file-action";
    pluginButton.textContent = "Use with selected plugin";
    pluginButton.setAttribute("aria-label", `Send ${attachment.name} to the selected plugin`);
    pluginButton.title = "Select a file-capable plugin in the chat bar first.";
    pluginButton.addEventListener("click", async () => {
      const target = getChatBarSubmissionState();
      if (!target.available) {
        setComposerFeedback("Select a plugin in the chat bar before sending this file.", true);
        return;
      }
      if (!target.acceptsFiles) {
        setComposerFeedback(`${target.label} does not accept files. Choose a plugin that supports file input.`, true);
        return;
      }
      if (!target.enabled || !target.ready || target.pending) {
        setComposerFeedback(
          target.pending
            ? `${target.label} is still working. Wait for it to finish before sending another file.`
            : `${target.label} is not ready. Enable it and wait for it to finish starting.`,
          true
        );
        return;
      }

      pluginButton.disabled = true;
      try {
        const storedFile = await readChatAttachment(attachment.id);
        if (!storedFile || !(storedFile.blob instanceof Blob)) {
          throw new Error("This file is no longer available in local storage.");
        }
        const chat = getActiveChat();
        if (!chat) throw new Error("Open a conversation before sending a file to a plugin.");
        const file = new File([storedFile.blob], attachment.name, {
          type: attachment.type || storedFile.type || "application/octet-stream"
        });
        const submission = submitSelectedFile(
          target.pluginId,
          file,
          { chatId: chat.id, requestStartedAt: Date.now() }
        );
        if (submission !== "submitted") return;
        setTyping(chat.id, true);
        appendUserMessage(chat, `Sent "${attachment.name}" to ${target.label}.`, [], []);
      } catch (error) {
        setComposerFeedback(`Could not send this file to the plugin: ${error.message}`, true);
      } finally {
        pluginButton.disabled = false;
      }
    });
    actions.append(viewButton, downloadLink, pluginButton);
    card.append(fileHead, preview, actions);

    readChatAttachment(attachment.id).then((storedFile) => {
      if (!card.isConnected) return;
      if (!storedFile || !storedFile.blob) {
        preview.textContent = "This file is no longer available in local storage.";
        return;
      }
      const blob = storedFile.blob;
      const url = URL.createObjectURL(blob);
      messageObjectUrls.add(url);
      downloadLink.href = url;
      viewButton.disabled = false;
      viewButton.addEventListener("click", () => openFilePreview(attachment.name, blob));

      if ((attachment.type || "").startsWith("image/")) {
        const image = document.createElement("img");
        image.className = "message-file-image";
        image.src = url;
        image.alt = `Preview of ${attachment.name}`;
        image.addEventListener("click", () => openFilePreview(attachment.name, blob));
        image.tabIndex = 0;
        image.setAttribute("role", "button");
        image.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openFilePreview(attachment.name, blob);
          }
        });
        preview.replaceChildren(image);
        return;
      }

      if (!isTextAttachment(attachment)) {
        preview.textContent = "Preview is not available for this file type. Download it to open it.";
        return;
      }

      blob.text().then((source) => {
        if (!card.isConnected) return;
        const extension = attachment.name.split(".").pop().toLowerCase();
        const excerpt = source.slice(0, 1200);
        if (extension === "csv" || extension === "tsv") {
          const csv = extension === "tsv" ? excerpt.replace(/\t/g, ",") : excerpt;
          preview.replaceChildren(createCsvTable(parseCsvPreview(csv)));
        } else {
          const pre = document.createElement("pre");
          pre.textContent = excerpt;
          preview.replaceChildren(pre);
        }
      }).catch(() => {
        if (card.isConnected) preview.textContent = "The file preview could not be read.";
      });
    }).catch((error) => {
      if (card.isConnected) preview.textContent = error.message;
    });

    return card;
  }

  function openFilePreview(name, blob) {
    if (filePreviewObjectUrl) URL.revokeObjectURL(filePreviewObjectUrl);
    filePreviewObjectUrl = URL.createObjectURL(blob);
    filePreviewTitle.textContent = name;
    filePreviewDownload.href = filePreviewObjectUrl;
    filePreviewDownload.download = name;
    filePreviewContent.replaceChildren();

    if ((blob.type || "").startsWith("image/")) {
      const image = document.createElement("img");
      image.src = filePreviewObjectUrl;
      image.alt = name;
      filePreviewContent.appendChild(image);
    } else if (isTextAttachment({ name, type: blob.type || "" })) {
      blob.text().then((source) => {
        if (!filePreviewDialog.open) return;
        const extension = name.split(".").pop().toLowerCase();
        if (extension === "csv" || extension === "tsv") {
          const csv = extension === "tsv" ? source.replace(/\t/g, ",") : source;
          filePreviewContent.replaceChildren(createCsvTable(parseCsvPreview(csv)));
        } else {
          const pre = document.createElement("pre");
          if (extension === "json") {
            try {
              pre.textContent = JSON.stringify(JSON.parse(source), null, 2);
            } catch {
              pre.textContent = source;
            }
          } else {
            pre.textContent = source;
          }
          filePreviewContent.replaceChildren(pre);
        }
      }).catch(() => {
        filePreviewContent.textContent = "This file could not be previewed.";
      });
    } else {
      const note = document.createElement("p");
      note.textContent = `Preview is unavailable for this ${blob.type || "file"} file. Download it to open it.`;
      filePreviewContent.appendChild(note);
    }

    filePreviewDialog.showModal();
  }

  function createTypingIndicator() {
    const row = document.createElement("div");
    row.className = "message-row message-row-assistant typing-row";
    row.setAttribute("role", "status");
    row.setAttribute("aria-label", "The app is replying");
    const bubble = document.createElement("div");
    bubble.className = "message-bubble message-bubble-assistant typing-bubble";
    const label = document.createElement("span");
    label.className = "typing-label";
    label.textContent = "Replying";
    const dots = document.createElement("span");
    dots.className = "typing-dots";
    dots.setAttribute("aria-hidden", "true");
    dots.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
    bubble.append(label, dots);
    row.appendChild(bubble);
    return row;
  }

  function setDeviceStatus(element, message, isError) {
    element.textContent = message;
    element.classList.toggle("is-error", Boolean(isError));
  }

  function isInstallableOrigin() {
    const host = window.location.hostname.toLowerCase();
    return window.location.protocol === "https:" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "[::1]" ||
      host === "::1";
  }

  function isStandaloneApp() {
    return displayModeQuery.matches || window.navigator.standalone === true;
  }

  function getInstallInstructions() {
    if (!isInstallableOrigin()) {
      return "To install, open the app from an HTTPS address. Direct file mode still works locally but cannot install as an app.";
    }

    const userAgent = window.navigator.userAgent;
    const isAppleMobile = /iPhone|iPad|iPod/.test(userAgent) ||
      (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
    if (isAppleMobile) {
      return "Open this HTTPS page in Safari, tap Share, then choose Add to Home Screen.";
    }
    return "Open your browser menu and choose Install app or Add to Home Screen if no install prompt appears.";
  }

  function updateInstallControl() {
    if (isStandaloneApp()) {
      installAppBtn.disabled = true;
      installAppBtn.textContent = "Installed";
      setDeviceStatus(deviceInstallStatus, "Running as an installed app. Browser and operating-system policies still control background activity.", false);
      return;
    }

    installAppBtn.disabled = false;
    installAppBtn.textContent = deferredInstallPrompt ? "Install app" : "Install instructions";
    setDeviceStatus(
      deviceInstallStatus,
      deferredInstallPrompt
        ? "This browser can install the app as a standalone window."
        : getInstallInstructions(),
      false
    );
  }

  function updateConnectionStatus() {
    setDeviceStatus(
      deviceConnectionStatus,
      window.navigator.onLine
        ? "Browser reports an internet connection."
        : "Browser reports offline. Local chats and cached app files remain available; network-backed plugins may not.",
      false
    );
  }

  function updateOfflineStatus() {
    if (!isInstallableOrigin()) {
      setDeviceStatus(deviceOfflineStatus, "Service-worker caching and installation need HTTPS. Local file mode remains available.", false);
      return;
    }
    if (!("serviceWorker" in navigator)) {
      setDeviceStatus(deviceOfflineStatus, "This browser does not support offline app caching.", true);
      return;
    }
    if (serviceWorkerFailure) {
      setDeviceStatus(deviceOfflineStatus, `Offline app setup failed: ${serviceWorkerFailure}`, true);
      return;
    }
    setDeviceStatus(
      deviceOfflineStatus,
      serviceWorkerRegistration && serviceWorkerRegistration.active
        ? "The app shell and bundled plugins are cached for offline use."
        : "Preparing the offline app files…",
      false
    );
  }

  function updateDeviceSettings() {
    updateInstallControl();
    updateConnectionStatus();
    updateOfflineStatus();

    const notificationsSupported = window.isSecureContext && "Notification" in window;
    if (notificationsSupported && Notification.permission === "denied" &&
        state.settings.backgroundNotifications) {
      state.settings.backgroundNotifications = false;
      persist();
    }
    deviceNotificationsToggle.checked = Boolean(state.settings.backgroundNotifications);
    deviceNotificationsToggle.disabled = !notificationsSupported || Notification.permission === "denied";
    if (!("Notification" in window)) {
      setDeviceStatus(deviceNotificationStatus, "Browser notifications are not supported here.", true);
    } else if (!window.isSecureContext) {
      setDeviceStatus(deviceNotificationStatus, "Browser notifications require a secure HTTPS app.", true);
    } else if (Notification.permission === "denied") {
      setDeviceStatus(deviceNotificationStatus, "Notifications are blocked in browser settings. Change this site's permission there to enable them.", true);
    } else if (state.settings.backgroundNotifications) {
      setDeviceStatus(deviceNotificationStatus, "Enabled. Plugin alerts appear only while the app is running in the background.", false);
    } else if (Notification.permission === "granted") {
      setDeviceStatus(deviceNotificationStatus, "Browser access is granted, but app alerts are off.", false);
    } else {
      setDeviceStatus(deviceNotificationStatus, "The browser asks for permission only when you turn this on.", false);
    }

    const wakeLockSupported = window.isSecureContext && navigator.wakeLock &&
      typeof navigator.wakeLock.request === "function";
    deviceWakeLockToggle.checked = Boolean(state.settings.keepScreenAwake);
    deviceWakeLockToggle.disabled = !wakeLockSupported;
    if (!wakeLockSupported) {
      setDeviceStatus(deviceWakeLockStatus, "Screen wake lock is not available in this browser or app context.", false);
    } else if (!state.settings.keepScreenAwake) {
      setDeviceStatus(deviceWakeLockStatus, "Off. The browser may still dim or suspend the device normally.", false);
    } else if (document.hidden) {
      setDeviceStatus(deviceWakeLockStatus, "Paused while the app is in the background; it will retry when visible.", false);
    } else if (wakeLockFailure) {
      setDeviceStatus(deviceWakeLockStatus, `Screen wake lock unavailable: ${wakeLockFailure}`, true);
    } else if (wakeLockSentinel && !wakeLockSentinel.released) {
      setDeviceStatus(deviceWakeLockStatus, "Active while this app is visible. The browser can release it at any time.", false);
    } else {
      setDeviceStatus(deviceWakeLockStatus, "Requested. Keep the app visible; operating-system power policies still apply.", false);
    }

    const storageAvailable = navigator.storage &&
      typeof navigator.storage.persisted === "function" &&
      typeof navigator.storage.persist === "function";
    protectStorageBtn.disabled = !storageAvailable;
    if (!storageAvailable && !deviceStorageStatus.textContent) {
      setDeviceStatus(deviceStorageStatus, "This browser does not expose persistent storage controls.", false);
    }
  }

  async function refreshPersistentStorageStatus() {
    const details = [];
    let hasError = false;
    const storage = navigator.storage;
    if (!storage) {
      details.push("This browser does not expose origin storage controls.");
    } else {
      if (typeof storage.persisted === "function") {
        try {
          const persisted = await storage.persisted();
          details.push(persisted
            ? "Persistent storage is granted for this app origin."
            : "The browser may clear this origin's data under storage pressure.");
        } catch (error) {
          details.push(`Could not check persistent storage: ${error.message}`);
          hasError = true;
        }
      } else {
        details.push("The browser does not report persistent storage status.");
      }

      if (typeof storage.estimate === "function") {
        try {
          const estimate = await storage.estimate();
          if (Number.isFinite(estimate.usage) && Number.isFinite(estimate.quota)) {
            details.push(`Origin-wide usage is ${formatFileSize(estimate.usage)} of an estimated ${formatFileSize(estimate.quota)} quota.`);
          }
        } catch (error) {
          details.push(`Could not estimate origin storage: ${error.message}`);
          hasError = true;
        }
      }
    }

    try {
      const summary = await getPluginStorageSummary();
      const sizeNote = summary.packagesWithoutSizeMetadata
        ? ` ${summary.packagesWithoutSizeMetadata} older package(s) have no size record.`
        : "";
      details.push(
        `Plugin storage (${summary.databaseName}): ${summary.importedPluginCount} imported folder(s), ` +
        `${summary.importedFileCount} file(s), ${formatFileSize(summary.importedBytes)} recorded in IndexedDB.${sizeNote}`
      );
      if (summary.registryStoragePath) {
        const updatedAt = summary.registryUpdatedAt
          ? new Date(summary.registryUpdatedAt).toLocaleString()
          : "unknown";
        details.push(
          `Browser ${summary.registryStoragePath} lists ${summary.registeredPluginCount} plugin(s); last updated ${updatedAt}.`
        );
      } else {
        details.push("The browser registry.json will be created when the plugin list is synchronized.");
      }
    } catch (error) {
      details.push(`Could not read plugin storage details: ${error.message}`);
      hasError = true;
    }

    setDeviceStatus(deviceStorageStatus, details.join(" "), hasError);
  }

  async function requestPersistentStorage() {
    if (!navigator.storage || typeof navigator.storage.persist !== "function") {
      setDeviceStatus(deviceStorageStatus, "This browser does not expose persistent storage requests.", true);
      return;
    }
    protectStorageBtn.disabled = true;
    setDeviceStatus(deviceStorageStatus, "Asking the browser to protect local app data…", false);
    try {
      const persisted = await navigator.storage.persist();
      setDeviceStatus(
        deviceStorageStatus,
        persisted
          ? "Persistent storage granted. The browser will reduce automatic cleanup, but this is not a backup."
          : "The browser declined persistent storage. Export or copy important content before clearing browser data.",
        !persisted
      );
    } catch (error) {
      setDeviceStatus(deviceStorageStatus, `Could not protect local data: ${error.message}`, true);
    } finally {
      updateDeviceSettings();
      await refreshPersistentStorageStatus();
    }
  }

  async function handleInstallRequest() {
    if (isStandaloneApp()) return;
    if (!deferredInstallPrompt) {
      setDeviceStatus(deviceInstallStatus, getInstallInstructions(), false);
      return;
    }

    installAppBtn.disabled = true;
    let promptOutcomeMessage = "";
    try {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      promptOutcomeMessage = choice.outcome === "accepted"
        ? "Installation started. Finish the confirmation in your browser."
        : "Installation was dismissed. You can install later from the browser menu.";
    } catch (error) {
      promptOutcomeMessage = `Could not open the install prompt: ${error.message}`;
    } finally {
      updateInstallControl();
      if (promptOutcomeMessage && !isStandaloneApp()) {
        setDeviceStatus(deviceInstallStatus, promptOutcomeMessage, promptOutcomeMessage.startsWith("Could not"));
      }
    }
  }

  async function requestScreenWakeLock() {
    if (!state.settings.keepScreenAwake || document.hidden) return;
    if (!navigator.wakeLock || typeof navigator.wakeLock.request !== "function") {
      setDeviceStatus(deviceWakeLockStatus, "Screen wake lock is not supported by this browser.", true);
      return;
    }
    if (wakeLockSentinel && !wakeLockSentinel.released) return;
    if (wakeLockRequest) return wakeLockRequest;

    wakeLockRequest = (async () => {
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (!state.settings.keepScreenAwake || document.hidden) {
          await sentinel.release();
          return;
        }
        wakeLockSentinel = sentinel;
        wakeLockFailure = "";
        sentinel.addEventListener("release", () => {
          if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
          updateDeviceSettings();
        });
        updateDeviceSettings();
      } catch (error) {
        if (state.settings.keepScreenAwake && !document.hidden) {
          wakeLockFailure = error.message || String(error);
          setDeviceStatus(deviceWakeLockStatus, `Could not keep the screen awake: ${wakeLockFailure}`, true);
        }
      } finally {
        wakeLockRequest = null;
      }
    })();
    return wakeLockRequest;
  }

  function releaseScreenWakeLock() {
    if (!wakeLockSentinel) return;
    const sentinel = wakeLockSentinel;
    wakeLockSentinel = null;
    sentinel.release().catch((error) => {
      wakeLockFailure = error.message || String(error);
      setDeviceStatus(deviceWakeLockStatus, `Could not release the screen wake lock: ${wakeLockFailure}`, true);
    });
  }

  async function showSystemNotification(title, message) {
    if (!state.settings.backgroundNotifications || !document.hidden ||
        !("Notification" in window) || Notification.permission !== "granted") {
      return;
    }

    const options = {
      body: String(message).slice(0, 240),
      icon: "assets/app-icon-192.png",
      tag: `three-cat-chat-${Date.now()}`,
      data: { url: "./index.html" }
    };
    try {
      if (serviceWorkerRegistration &&
          typeof serviceWorkerRegistration.showNotification === "function") {
        await serviceWorkerRegistration.showNotification(String(title).slice(0, 80), options);
      } else {
        const notification = new Notification(String(title).slice(0, 80), options);
        notification.addEventListener("click", () => {
          window.focus();
          notification.close();
        }, { once: true });
      }
    } catch (error) {
      setDeviceStatus(deviceNotificationStatus, `Could not show a browser notification: ${error.message}`, true);
    }
  }

  function renderSettingsUI() {
    const s = state.settings;
    speedRange.value = String(s.orbitSpeed);
    gravityRange.value = String(s.gravityPull);
    opacityRange.value = String(s.catOpacity);
    speedValue.textContent = s.orbitSpeed.toFixed(1) + "x";
    gravityValue.textContent = s.gravityPull.toFixed(1) + "x";
    opacityValue.textContent = Math.round(s.catOpacity * 100) + "%";
    showTrackToggle.checked = Boolean(s.showTrack);
    showTrailsToggle.checked = Boolean(s.showTrails);
    updateDeviceSettings();
  }

  function renderChatBarPluginSettings() {
    chatBarPluginSettings.replaceChildren();
    chatBarPluginSettingsStatus.textContent = "";
    chatBarPluginSettingsStatus.classList.remove("is-error");
    chatBarPluginSettingsStatus.hidden = true;

    const plugins = getChatBarPlugins();
    if (plugins === null) {
      chatBarPluginSettingsStatus.textContent = "Loading installed plugins...";
      chatBarPluginSettingsStatus.hidden = false;
      return;
    }
    if (plugins.length === 0) {
      chatBarPluginSettingsStatus.textContent = "No installed plugins currently provide chat-bar icons.";
      chatBarPluginSettingsStatus.hidden = false;
      return;
    }

    plugins.forEach((plugin) => {
      const label = document.createElement("label");
      label.className = "setting-toggle device-setting-toggle";
      const copy = document.createElement("span");
      copy.className = "device-toggle-copy";
      const name = document.createElement("span");
      name.textContent = plugin.name;
      const description = document.createElement("small");
      description.textContent = "Show this icon when the plugin is enabled.";
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = plugin.showInChatBar;
      toggle.setAttribute("aria-label", `Show ${plugin.name} in the chat bar`);
      toggle.addEventListener("change", () => {
        const showInChatBar = toggle.checked;
        if (!setChatBarPluginVisibility(plugin.id, showInChatBar)) {
          toggle.checked = !showInChatBar;
          chatBarPluginSettingsStatus.textContent =
            "Could not save this setting. Check browser storage and try again.";
          chatBarPluginSettingsStatus.classList.add("is-error");
          chatBarPluginSettingsStatus.hidden = false;
          return;
        }

        chatBarPluginSettingsStatus.textContent =
          `${plugin.name} ${showInChatBar ? "will appear" : "will stay out"} of the chat bar when enabled.`;
        chatBarPluginSettingsStatus.classList.remove("is-error");
        chatBarPluginSettingsStatus.hidden = false;
      });
      copy.append(name, description);
      label.append(copy, toggle);
      chatBarPluginSettings.appendChild(label);
    });
  }

  function renderAll() {
    renderHistoryVisibility();
    renderHistoryList();
    renderMessages();
    renderSettingsUI();
    renderChatBarPluginSettings();
    void runHookChain("afterRenderAll", { app: window.ThreeCatApp });
  }

  function updateAttachmentQueue() {
    composerAttachments.replaceChildren();
    composerAttachments.hidden = queuedAttachments.length === 0;
    queuedAttachments.forEach((file, index) => {
      const chip = document.createElement("div");
      chip.className = "composer-attachment";
      const label = document.createElement("span");
      label.textContent = `${file.name} · ${formatFileSize(file.size)}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "composer-attachment-remove";
      remove.setAttribute("aria-label", `Remove ${file.name}`);
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        queuedAttachments.splice(index, 1);
        updateAttachmentQueue();
      });
      chip.append(label, remove);
      composerAttachments.appendChild(chip);
    });
  }

  function addChatAttachments(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (queuedAttachments.length + files.length > MAX_CHAT_ATTACHMENTS) {
      setComposerFeedback(`Attach no more than ${MAX_CHAT_ATTACHMENTS} files per message.`, true);
      chatAttachmentInput.value = "";
      return;
    }

    const combinedSize = queuedAttachments.reduce((sum, file) => sum + file.size, 0) +
      files.reduce((sum, file) => sum + file.size, 0);
    const oversizedFile = files.find((file) => file.size > MAX_CHAT_ATTACHMENT_SIZE);
    if (oversizedFile || combinedSize > MAX_CHAT_ATTACHMENTS_SIZE) {
      setComposerFeedback(
        oversizedFile
          ? `${oversizedFile.name} is larger than the 5 MB per-file limit.`
          : "Attachments must total 12 MB or less.",
        true
      );
      chatAttachmentInput.value = "";
      return;
    }

    queuedAttachments.push(...files);
    chatAttachmentInput.value = "";
    updateAttachmentQueue();
    setComposerFeedback("", false);
  }

  function getCurrentPluginMention() {
    const caret = messageInput.selectionStart;
    const before = messageInput.value.slice(0, caret);
    const match = before.match(/(?:^|\s)(\/[^\s]*)$/);
    if (!match) return null;
    const token = match[1];
    return {
      start: caret - token.length,
      end: caret,
      query: token.slice(1)
    };
  }

  function closePluginMentionPopup() {
    pluginMentionPopup.hidden = true;
    messageInput.setAttribute("aria-expanded", "false");
    messageInput.removeAttribute("aria-activedescendant");
    pluginMentionMatches = [];
    activeMentionIndex = 0;
  }

  function positionPluginMentionPopup() {
    if (pluginMentionPopup.hidden) return;

    const inputRect = messageInput.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(340, Math.max(0, viewportWidth - 16));
    const availableAbove = Math.max(0, inputRect.top - 8);
    const availableBelow = Math.max(0, viewportHeight - inputRect.bottom - 8);
    const placeAbove = availableAbove >= Math.min(pluginMentionPopup.scrollHeight, 180) ||
      availableAbove >= availableBelow;
    const availableHeight = placeAbove ? availableAbove : availableBelow;
    pluginMentionPopup.style.width = `${width}px`;
    pluginMentionPopup.style.maxHeight = `${Math.max(96, Math.min(280, availableHeight))}px`;

    const popupHeight = pluginMentionPopup.offsetHeight;
    const left = Math.max(8, Math.min(inputRect.left, viewportWidth - width - 8));
    const top = placeAbove
      ? inputRect.top - popupHeight - 8
      : inputRect.bottom + 8;
    pluginMentionPopup.style.left = `${left}px`;
    pluginMentionPopup.style.top = `${Math.max(8, Math.min(top, viewportHeight - popupHeight - 8))}px`;
  }

  function renderPluginMentionPopup() {
    const mention = getCurrentPluginMention();
    if (!mention) {
      closePluginMentionPopup();
      return;
    }

    const query = mention.query.toLowerCase();
    const matches = getAvailablePlugins().filter((plugin) =>
      plugin.available &&
      `${plugin.id} ${plugin.name}`.toLowerCase().includes(query)
    ).slice(0, 8);
    pluginMentionMatches = matches;
    activeMentionIndex = Math.min(activeMentionIndex, Math.max(0, matches.length - 1));
    pluginMentionPopup.replaceChildren();

    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "plugin-mention-empty";
      empty.textContent = "No matching plugins";
      pluginMentionPopup.appendChild(empty);
    } else {
      matches.forEach((plugin, index) => {
        const option = document.createElement("button");
        option.type = "button";
        option.id = `plugin-mention-option-${index}`;
        option.className = "plugin-mention-option";
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", String(index === activeMentionIndex));
        const name = document.createElement("span");
        name.className = "plugin-mention-name";
        name.textContent = plugin.name;
        const id = document.createElement("span");
        id.className = "plugin-mention-id";
        id.textContent = `/${plugin.id}`;
        option.append(name, id);
        option.addEventListener("mousedown", (event) => event.preventDefault());
        option.addEventListener("click", () => insertPluginMention(plugin, mention));
        pluginMentionPopup.appendChild(option);
      });
      messageInput.setAttribute("aria-activedescendant", `plugin-mention-option-${activeMentionIndex}`);
    }

    pluginMentionPopup.hidden = false;
    messageInput.setAttribute("aria-expanded", "true");
    positionPluginMentionPopup();
  }

  function insertPluginMention(plugin, mention) {
    const before = messageInput.value.slice(0, mention.start);
    const after = messageInput.value.slice(mention.end);
    const insertion = `/${plugin.id}`;
    const needsSpace = after.length === 0 || !/^\s/.test(after);
    messageInput.value = `${before}${insertion}${needsSpace ? " " : ""}${after}`;
    const caret = before.length + insertion.length + (needsSpace ? 1 : 0);
    messageInput.setSelectionRange(caret, caret);
    messageInput.focus();
    messageInput.dispatchEvent(new Event("input", { bubbles: true }));
    closePluginMentionPopup();
  }

  function getMentionedPluginIds(text) {
    const availableIds = new Set(
      getAvailablePlugins()
        .filter((plugin) => plugin.available)
        .map((plugin) => plugin.id)
    );
    const matches = text.matchAll(/(?:^|\s)\/([a-z0-9][a-z0-9-]{0,47})(?=$|[\s,.!?;:])/g);
    return Array.from(new Set(Array.from(matches, (match) => match[1])))
      .filter((id) => availableIds.has(id));
  }

  function setTyping(chatId, isTyping) {
    const count = typingChats.get(chatId) || 0;
    if (isTyping) typingChats.set(chatId, count + 1);
    else if (count <= 1) typingChats.delete(chatId);
    else typingChats.set(chatId, count - 1);
  }

  function setChatTitle(chat, text, attachments) {
    if (chat.messages.length !== 0) return;
    const title = text.trim() || attachments[0] && attachments[0].name || "New chat";
    chat.title = title.length > 28 ? `${title.slice(0, 28)}…` : title;
  }

  function appendUserMessage(chat, text, attachments, pluginReferences) {
    setChatTitle(chat, text, attachments);
    chat.messages.push({
      role: "user",
      text,
      ts: Date.now(),
      attachments,
      pluginReferences
    });
    state.activeChatId = chat.id;
    persist();
    renderHistoryList();
    renderMessages();
  }

  function bytesToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary);
  }

  function isPromptTextFile(name, type) {
    const extension = name.split(".").pop().toLowerCase();
    return (type || "").startsWith("text/") ||
      /^(?:application\/(?:json|xml|javascript))$/.test(type || "") ||
      /^(?:txt|md|json|csv|tsv|xml|yaml|yml|js|mjs|css|html|htm|svg|log)$/.test(extension);
  }

  async function encodePromptFile(file) {
    if (isPromptTextFile(file.name, file.type)) {
      return {
        name: file.name,
        mimeType: file.type || "text/plain",
        encoding: "utf-8",
        content: await file.text()
      };
    }
    return {
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      encoding: "base64",
      content: bytesToBase64(await file.arrayBuffer())
    };
  }

  async function fetchApplicationContext() {
    const files = [];
    let totalBytes = 0;
    for (const path of APP_CONTEXT_FILES) {
      const url = new URL(path.split("/").map(encodeURIComponent).join("/"), document.baseURI);
      const response = await fetch(url.href, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`Could not include app source "${path}" (HTTP ${response.status}).`);
      }
      const content = await response.text();
      totalBytes += new Blob([content]).size;
      if (totalBytes > MAX_PROMPT_PACKAGE_SIZE) {
        throw new Error("The app source context is too large to include in one prompt JSON.");
      }
      files.push({ path, encoding: "utf-8", content });
    }
    return files;
  }

  async function createPluginPromptJson(pluginResponse) {
    let prompt;
    try {
      prompt = JSON.parse(pluginResponse.output);
    } catch {
      throw new Error("Plugin Creator returned an invalid JSON brief. Open Plugin Creator and try again.");
    }
    if (!prompt || prompt.schemaVersion !== "three-cat-plugin-prompt/v2") {
      throw new Error("The generated brief does not match the supported plugin prompt format.");
    }

    const [applicationFiles, referencedPlugins] = await Promise.all([
      fetchApplicationContext(),
      getPluginPromptBundles(pluginResponse.pluginReferences || [])
    ]);
    const files = [];
    for (const file of pluginResponse.attachments || []) {
      files.push(await encodePromptFile(file));
    }
    const packageData = {
      schemaVersion: "three-cat-plugin-prompt/v2",
      createdAt: new Date().toISOString(),
      instructions: [
        "Read application.files entries plugins/plugin-creator/README.md and plugins/manifest.schema.json; inspect the app source and referencedPlugins before coding. When documentation conflicts, follow the current script.js and manifest schema.",
        "Plugins run directly inside the main window/document with full authority over the app, DOM, state, settings, chat flow, physics, and other plugins. They are not sandboxed; do not describe permission prompts as isolation or security containment.",
        "Target the portable v1 manifest contract in plugins/manifest.schema.json: type ui and entry index.html. A .js or .mjs entry runs as a main-page script; the app does not provide background-worker or browser-extension execution.",
        "Connect directly to script.js via window.ThreeCatPlugins.connect(pluginId, handlers) and access the full app API via host.app or window.ThreeCatApp (state, dom, chat, ui, physics, plugins, hooks).",
        "Use window.ThreeCatApp.registerHook(eventName, fn) (beforeSendMessage, afterSendMessage, beforePluginResult, afterRenderMessages, afterRenderAll) or mutate window.ThreeCatApp / DOM directly to add features or change behavior.",
        "Use only supported manifest permissions and host features. Explain unsupported requirements instead of inventing APIs or permissions.",
        "Return one ZIP artifact named <plugin-id>-plugin.zip containing plugins/<plugin-id>/ (manifest.json, index.html, and every declared asset) and plugins/registry.json."
      ],
      request: prompt,
      outputContract: prompt.command.deliverable,
      application: {
        name: "Three-Cat Chat",
        runtime: "Vanilla JavaScript single-page app; plugins run directly in the main window with full app authority.",
        pluginsManifestSchema: "plugins/manifest.schema.json",
        pluginCapabilities: {
          apiVersion: 1,
          manifestContract: "Portable v1 schema uses type ui and entry index.html. .js/.mjs entries run as page scripts only; no background-worker or extension lifecycle.",
          runtime: "Direct in-page execution connected straight to script.js via window.ThreeCatPlugins.connect(pluginId, handlers) and window.ThreeCatApp; not sandboxed.",
          securityBoundary: "Manifest permission prompts do not isolate arbitrary plugin JavaScript from the main page or app state.",
          fullAppApi: "window.ThreeCatApp exposes state, dom, chat, ui, physics, plugins, and hooks (beforeSendMessage, afterSendMessage, beforePluginResult, afterRenderMessages, afterRenderAll).",
          supportedPermissions: [
            "notifications",
            "google-ai-studio",
            "conversation-context",
            "network"
          ],
          bridgeMethods: [
            "host.app (full window.ThreeCatApp reference)",
            "host.notify",
            "host.requestPermissions",
            "host.onChatBarSubmit / host.submitChatBarResult (optional getChatBarKeyCount callback for key-pool failover)",
            "host.generateContent"
          ],
          importFlow: "Extract the ZIP, use Plugins > Manage plugins > Import folder, then enable the plugin."
        },
        files: applicationFiles
      },
      referencedPlugins,
      userFiles: files
    };
    const json = JSON.stringify(packageData, null, 2);
    const size = new Blob([json]).size;
    if (size > MAX_PROMPT_PACKAGE_SIZE) {
      throw new Error(`Prompt JSON exceeds the ${formatFileSize(MAX_PROMPT_PACKAGE_SIZE)} export limit. Remove some files or plugin references.`);
    }
    return json;
  }

  function wait(milliseconds) {
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  async function handlePluginChatBarResult(result) {
    const processedResult = await runHookChain("beforePluginResult", result);
    const chatId = processedResult.chatId;
    const startedAt = processedResult.requestStartedAt || Date.now();
    let replyText = "";
    let replyAttachments = [];
    try {
      if (processedResult.error) {
        replyText = `I couldn't complete that plugin request: ${processedResult.error}`;
      } else if (processedResult.pluginId === "plugin-creator") {
        const json = await createPluginPromptJson(processedResult);
        const file = new File([json], "plugin-prompt.json", { type: "application/json" });
        replyAttachments = await storeChatAttachments([file]);
        replyText = "Your local-plugin brief is ready. Download the attached JSON, or select a file-capable plugin in the chat bar and use \"Use with selected plugin\" to continue in the app. Extract a generated ZIP, then use Plugins > Manage plugins > Import folder and enable the plugin.";
      } else {
        replyText = processedResult.output;
        if (Array.isArray(processedResult.files) && processedResult.files.length > 0) {
          const files = processedResult.files.map((file) => new File([file.blob], file.name, {
            type: file.mimeType || file.blob.type || "application/octet-stream"
          }));
          replyAttachments = await storeChatAttachments(files);
        }
      }
    } catch (error) {
      replyText = `I couldn't save the plugin's output: ${error.message}`;
    }

    const remaining = PLUGIN_REPLY_MINIMUM_MS - (Date.now() - startedAt);
    if (remaining > 0) await wait(remaining);

    const chat = state.chats.find((item) => item.id === chatId);
    setTyping(chatId, false);
    if (!chat) {
      await deleteChatAttachments(replyAttachments);
      return;
    }
    chat.messages.push({
      role: "assistant",
      text: replyText,
      ts: Date.now(),
      attachments: replyAttachments
    });
    persist();
    renderHistoryList();
    renderMessages();
    void showSystemNotification(
      "Plugin reply ready",
      "A plugin finished your request. Open Three-Cat Chat to view the reply."
    );
  }

  async function createPluginConversationContext(chat, currentFiles) {
    const context = {
      version: 1,
      messages: [],
      attachments: [],
      omittedMessages: 0,
      omittedAttachments: 0
    };
    let attachmentCount = 0;
    let attachmentBytes = 0;
    const fitsAttachmentLimits = (size) => Number.isInteger(size) &&
      size >= 0 &&
      size <= MAX_PLUGIN_CONTEXT_ATTACHMENT_SIZE &&
      attachmentCount < MAX_PLUGIN_CONTEXT_ATTACHMENTS &&
      attachmentBytes + size <= MAX_PLUGIN_CONTEXT_ATTACHMENT_BYTES;

    for (const file of currentFiles) {
      if (!fitsAttachmentLimits(file.size)) {
        throw new Error("The composer attachments exceed the plugin context limits.");
      }
      context.attachments.push({
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        blob: file
      });
      attachmentCount += 1;
      attachmentBytes += file.size;
    }

    const messages = Array.isArray(chat.messages) ? chat.messages : [];
    let historyStart = Math.max(0, messages.length - MAX_PLUGIN_CONTEXT_MESSAGES);
    let historyTextLength = 0;
    for (let index = messages.length - 1; index >= historyStart; index -= 1) {
      const message = messages[index];
      if (!message || !["user", "assistant"].includes(message.role)) {
        historyStart = index + 1;
        break;
      }
      const messageText = typeof message.text === "string" ? message.text : "";
      if (historyTextLength + messageText.length > MAX_PLUGIN_CONTEXT_TEXT_LENGTH) {
        historyStart = index + 1;
        break;
      }
      historyTextLength += messageText.length;
    }
    context.omittedMessages = historyStart;
    context.omittedAttachments = messages.slice(0, historyStart).reduce(
      (count, message) => count + (Array.isArray(message && message.attachments) ? message.attachments.length : 0),
      0
    );
    context.messages = messages.slice(historyStart).map((message) => ({
      role: message.role,
      text: typeof message.text === "string" ? message.text : "",
      attachments: []
    }));

    for (let messageIndex = messages.length - 1; messageIndex >= historyStart; messageIndex -= 1) {
      const metadata = messages[messageIndex].attachments;
      if (!Array.isArray(metadata)) continue;
      for (let attachmentIndex = metadata.length - 1; attachmentIndex >= 0; attachmentIndex -= 1) {
        const attachment = metadata[attachmentIndex];
        if (!attachment || typeof attachment.id !== "string") {
          context.omittedAttachments += 1;
          continue;
        }
        const stored = await readChatAttachment(attachment.id);
        const size = stored && stored.blob instanceof Blob ? stored.blob.size : -1;
        if (!fitsAttachmentLimits(size)) {
          context.omittedAttachments += 1;
          continue;
        }
        context.messages[messageIndex - historyStart].attachments.unshift({
          name: typeof attachment.name === "string" ? attachment.name : stored.name,
          mimeType: typeof attachment.type === "string" && attachment.type
            ? attachment.type
            : stored.type || "application/octet-stream",
          size,
          blob: stored.blob
        });
        attachmentCount += 1;
        attachmentBytes += size;
      }
    }

    return context;
  }

  async function sendMessage() {
    if (isSendingMessage) return;
    let text = messageInput.value.trim();
    let files = queuedAttachments.slice();
    if (!text && files.length === 0) return;
    const chat = getActiveChat();
    if (!chat) return;

    const hookPayload = await runHookChain("beforeSendMessage", {
      chat,
      text,
      files,
      handled: false
    });
    if (hookPayload && hookPayload.handled) {
      queuedAttachments = [];
      updateAttachmentQueue();
      closePluginMentionPopup();
      messageInput.value = "";
      messageInput.style.height = "auto";
      return;
    }
    if (hookPayload && typeof hookPayload.text === "string") text = hookPayload.text;
    if (hookPayload && Array.isArray(hookPayload.files)) files = hookPayload.files;

    const pluginReferences = getMentionedPluginIds(text);
    const activePlugin = getChatBarSubmissionState();
    const targetPlugin = activePlugin.available
      ? activePlugin
      : pluginReferences
          .map((id) => getChatBarSubmissionState(id))
          .find((plugin) => plugin.available) || null;

    if (targetPlugin && !targetPlugin.enabled) {
      setComposerFeedback(`Enable ${targetPlugin.label} in Manage plugins before using it.`, true);
      return;
    }
    if (targetPlugin && targetPlugin.pending) {
      setComposerFeedback(`${targetPlugin.label} is still replying. Wait before sending another request.`, true);
      return;
    }
    if (targetPlugin && !targetPlugin.ready) {
      setComposerFeedback(`${targetPlugin.label} is starting. Wait a moment, then try again.`, true);
      return;
    }

    isSendingMessage = true;
    messageInput.disabled = true;
    attachFileBtn.disabled = true;
    sendButton.disabled = true;
    try {
      const conversationContext = targetPlugin && targetPlugin.contextGranted
        ? await createPluginConversationContext(chat, files)
        : null;
      const attachmentMetadata = await storeChatAttachments(files);
      if (targetPlugin) {
        const submission = submitChatBarMessage(text, {
          pluginId: targetPlugin.pluginId,
          pluginReferences,
          attachments: files,
          conversationContext,
          chatId: chat.id,
          requestStartedAt: Date.now()
        });
        if (submission !== "submitted") {
          await deleteChatAttachments(attachmentMetadata);
          return;
        }
        appendUserMessage(chat, text, attachmentMetadata, pluginReferences);
        setTyping(chat.id, true);
        persist();
        renderMessages();
      } else {
        appendUserMessage(chat, text, attachmentMetadata, pluginReferences);
        messageInput.value = "";
        messageInput.style.height = "auto";
      }

      queuedAttachments = [];
      updateAttachmentQueue();
      closePluginMentionPopup();
      setComposerFeedback("", false);
      void runHookChain("afterSendMessage", { chat, text, files, targetPlugin });
    } catch (error) {
      setComposerFeedback(error.message, true);
    } finally {
      isSendingMessage = false;
      messageInput.disabled = false;
      attachFileBtn.disabled = false;
      sendButton.disabled = false;
      messageInput.focus();
    }
  }

  // Event Listeners
  composerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage();
  });

  messageInput.addEventListener("keydown", (e) => {
    if (!pluginMentionPopup.hidden) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (pluginMentionMatches.length) {
          const direction = e.key === "ArrowDown" ? 1 : -1;
          activeMentionIndex = (activeMentionIndex + direction + pluginMentionMatches.length) %
            pluginMentionMatches.length;
          renderPluginMentionPopup();
        }
        return;
      }
      if (e.key === "Enter" && pluginMentionMatches.length) {
        e.preventDefault();
        const mention = getCurrentPluginMention();
        if (mention) insertPluginMention(pluginMentionMatches[activeMentionIndex], mention);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        closePluginMentionPopup();
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + "px";
    activeMentionIndex = 0;
    renderPluginMentionPopup();
  });

  window.addEventListener("resize", positionPluginMentionPopup);

  attachFileBtn.addEventListener("click", () => chatAttachmentInput.click());
  chatAttachmentInput.addEventListener("change", () => addChatAttachments(chatAttachmentInput.files));
  closeFilePreviewBtn.addEventListener("click", () => filePreviewDialog.close());
  filePreviewDialog.addEventListener("click", (event) => {
    if (event.target === filePreviewDialog) filePreviewDialog.close();
  });
  filePreviewDialog.addEventListener("close", () => {
    filePreviewContent.replaceChildren();
    filePreviewDownload.removeAttribute("href");
    if (filePreviewObjectUrl) {
      URL.revokeObjectURL(filePreviewObjectUrl);
      filePreviewObjectUrl = "";
    }
  });

  navNewChatBtn.addEventListener("click", createNewChat);

  collapseHistoryBtn.addEventListener("click", () => {
    toggleHistory(true);
    navChatBtn.focus();
  });

  navChatBtn.addEventListener("click", () => {
    closePluginWorkspace();
    setMainWorkspaceView("chat");
    togglePluginPanel(false);
    toggleHistory(false);
    messageInput.focus();
  });

  navPluginsBtn.addEventListener("click", () => {
    const willOpen = !pluginPanelOpen;
    togglePluginPanel(willOpen);
  });

  collapsePluginBtn.addEventListener("click", () => {
    togglePluginPanel(false);
    navPluginsBtn.focus();
  });

  managePluginsBtn.addEventListener("click", openPluginManager);
  pluginWorkspaceManageBtn.addEventListener("click", openPluginManager);
  pluginBackToChatBtn.addEventListener("click", () => {
    closePluginWorkspace();
    setMainWorkspaceView("chat");
    messageInput.focus();
  });
  pluginManagerBackBtn.addEventListener("click", () => {
    setMainWorkspaceView("chat");
    messageInput.focus();
  });

  brandBtn.addEventListener("click", () => {
    messageInput.focus();
  });

  function openSettings() {
    settingsReturnFocus = document.activeElement;
    renderSettingsUI();
    renderChatBarPluginSettings();
    settingsModal.hidden = false;
    void refreshPersistentStorageStatus();
    navSettingsBtn.setAttribute("aria-expanded", "true");
    closeSettingsBtn.focus();
  }

  function openPluginManager() {
    closePluginWorkspace();
    setMainWorkspaceView("manager");
    document.getElementById("pluginManagerWorkspaceTitle").focus();
  }

  function closeSettings() {
    settingsModal.hidden = true;
    navSettingsBtn.setAttribute("aria-expanded", "false");
    const focusTarget = settingsReturnFocus && settingsReturnFocus.isConnected
      ? settingsReturnFocus
      : navSettingsBtn;
    settingsReturnFocus = null;
    focusTarget.focus();
  }

  navSettingsBtn.addEventListener("click", openSettings);
  closeSettingsBtn.addEventListener("click", closeSettings);

  settingsModal.addEventListener("click", (e) => {
    if (e.target === settingsModal) closeSettings();
  });

  settingsModal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const focusableElements = Array.from(settingsModal.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
      'textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    )).filter((element) => !element.hidden && element.getClientRects().length > 0);
    if (focusableElements.length === 0) {
      e.preventDefault();
      settingsModal.focus();
      return;
    }

    const activeIndex = focusableElements.indexOf(document.activeElement);
    if (e.shiftKey && activeIndex <= 0) {
      e.preventDefault();
      focusableElements[focusableElements.length - 1].focus();
    } else if (!e.shiftKey && activeIndex === focusableElements.length - 1) {
      e.preventDefault();
      focusableElements[0].focus();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !settingsModal.hidden) {
      closeSettings();
    }
  });

  speedRange.addEventListener("input", () => {
    state.settings.orbitSpeed = parseFloat(speedRange.value);
    persist();
    renderSettingsUI();
    scheduleCanvasRender();
  });

  gravityRange.addEventListener("input", () => {
    state.settings.gravityPull = parseFloat(gravityRange.value);
    persist();
    renderSettingsUI();
    scheduleCanvasRender();
  });

  opacityRange.addEventListener("input", () => {
    state.settings.catOpacity = parseFloat(opacityRange.value);
    persist();
    renderSettingsUI();
    scheduleCanvasRender();
  });

  showTrackToggle.addEventListener("change", () => {
    state.settings.showTrack = showTrackToggle.checked;
    persist();
    scheduleCanvasRender();
  });

  showTrailsToggle.addEventListener("change", () => {
    state.settings.showTrails = showTrailsToggle.checked;
    persist();
    scheduleCanvasRender();
  });

  installAppBtn.addEventListener("click", handleInstallRequest);

  deviceNotificationsToggle.addEventListener("change", async () => {
    if (!deviceNotificationsToggle.checked) {
      state.settings.backgroundNotifications = false;
      persist();
      updateDeviceSettings();
      return;
    }

    if (!window.isSecureContext || !("Notification" in window)) {
      state.settings.backgroundNotifications = false;
      persist();
      updateDeviceSettings();
      return;
    }

    try {
      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      state.settings.backgroundNotifications = permission === "granted";
      persist();
      updateDeviceSettings();
      if (permission !== "granted") {
        setDeviceStatus(
          deviceNotificationStatus,
          permission === "denied"
            ? "Notifications were blocked. Change this site's permission in browser settings to enable them."
            : "Permission was not granted. You can enable alerts here later.",
          permission === "denied"
        );
      }
    } catch (error) {
      state.settings.backgroundNotifications = false;
      persist();
      updateDeviceSettings();
      setDeviceStatus(deviceNotificationStatus, `Could not request notification permission: ${error.message}`, true);
    }
  });

  deviceWakeLockToggle.addEventListener("change", () => {
    state.settings.keepScreenAwake = deviceWakeLockToggle.checked;
    wakeLockFailure = "";
    persist();
    updateDeviceSettings();
    if (state.settings.keepScreenAwake) {
      void requestScreenWakeLock();
    } else {
      releaseScreenWakeLock();
      updateDeviceSettings();
    }
  });

  protectStorageBtn.addEventListener("click", requestPersistentStorage);

  resetSettingsBtn.addEventListener("click", () => {
    state.settings = { ...DEFAULT_SETTINGS };
    persist();
    renderSettingsUI();
    scheduleCanvasRender();
  });

  clearChatsBtn.addEventListener("click", () => {
    removeChatAttachmentsFromMessages(state.chats.flatMap((chat) => chat.messages));
    const fresh = { id: makeId(), title: "New chat", createdAt: Date.now(), messages: [] };
    state.chats = [fresh];
    state.activeChatId = fresh.id;
    persist();
    renderAll();
    closeSettings();
  });

  // =========================================================================
  // 3D Three-Cat Gravity Physics + Invisible Infinity Symbol Track
  // =========================================================================
  const canvas = document.getElementById("catOrbitCanvas");
  const ctx = canvas.getContext("2d");
  const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const catSprites = {
    charlie: loadCatSprite("assets/cat-charlie.png"),
    bailey: loadCatSprite("assets/cat-bailey.png"),
    lexi: loadCatSprite("assets/cat-lexi.png")
  };

  function loadCatSprite(source) {
    const image = new Image();
    image.addEventListener("load", scheduleCanvasRender);
    image.addEventListener("error", () => {
      console.error("Unable to load cat sprite: " + source);
    });
    image.src = source;
    return image;
  }

  let viewW = 800;
  let viewH = 600;
  let physicsInitialized = false;

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const dimensionsChanged = rect.width !== viewW || rect.height !== viewH;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = rect.width;
    viewH = rect.height;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (physicsInitialized && dimensionsChanged) {
      resetCatsToTrack(trackPhase);
    }
  }

  resizeCanvas();

  const TRACK_PHASE_RATE = 0.72;
  const ORBIT_ANGULAR_RATE = 1.1;
  const ORBIT_WOBBLE_AMPLITUDE = 0.2;
  const ORBIT_WOBBLE_FREQUENCY = 0.55;

  // Gravitational mass determines how strongly each cat attracts the others.
  const cats = [
    {
      id: "charlie",
      mass: 3.4,
      baseSize: 43,
      orbitRadius: 72,
      orbitPhase: (Math.PI * 5) / 6,
      orbitDepthPhase: -0.65,
      orbitWobblePhase: 0.35,
      orbitY: 1.05,
      orbitZ: 0.98,
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      acc: { x: 0, y: 0, z: 0 },
      trail: [],
      trailColor: "rgba(65, 58, 56, 0.18)"
    },
    {
      id: "bailey",
      mass: 1.5,
      baseSize: 40,
      orbitRadius: 82,
      orbitPhase: Math.PI / 6,
      orbitDepthPhase: 0.4,
      orbitWobblePhase: 2.45,
      orbitY: 1,
      orbitZ: 0.96,
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      acc: { x: 0, y: 0, z: 0 },
      trail: [],
      trailColor: "rgba(92, 66, 52, 0.16)"
    },
    {
      id: "lexi",
      mass: 0.65,
      baseSize: 39,
      orbitRadius: 77,
      orbitPhase: (Math.PI * 3) / 2,
      orbitDepthPhase: 1.35,
      orbitWobblePhase: 4.55,
      orbitY: 1.12,
      orbitZ: 1.08,
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      acc: { x: 0, y: 0, z: 0 },
      trail: [],
      trailColor: "rgba(225, 147, 72, 0.20)"
    }
  ];

  const MAX_PROJECTION_SCALE = 1.3;
  const CAT_DISPLAY_SCALE = 0.7;
  const ORBIT_VISUAL_SCALE = 0.58;
  const CAT_EDGE_PADDING = 8;

  function getCatDisplaySize(cat) {
    const viewportScale = Math.min(1.35, Math.max(0.9, Math.min(viewW, viewH) / 600));
    return cat.baseSize * viewportScale * CAT_DISPLAY_SCALE;
  }

  // Invisible 3D infinity symbol (Lemniscate) equilibrium track
  function getEquilibriumShape() {
    const largestCatSize = Math.max(...cats.map(getCatDisplaySize));
    const catHalfSize = largestCatSize / 2;
    const safeHalfWidth = Math.max(
      0,
      (viewW / 2 - catHalfSize * MAX_PROJECTION_SCALE - CAT_EDGE_PADDING) / MAX_PROJECTION_SCALE
    );
    const safeHalfHeight = Math.max(
      0,
      (viewH / 2 - catHalfSize * MAX_PROJECTION_SCALE - CAT_EDGE_PADDING) / MAX_PROJECTION_SCALE
    );
    const depthRange = Math.min(100, Math.max(52, Math.min(viewW, viewH) * 0.16));

    return {
      ampX: safeHalfWidth * 0.62,
      ampY: safeHalfHeight * 0.4,
      ampZ: depthRange * 0.54,
      orbitX: safeHalfWidth * 0.56,
      orbitY: safeHalfHeight * 0.5,
      orbitZ: depthRange * 0.42
    };
  }

  function getEquilibriumPoint(phase, shape = getEquilibriumShape()) {
    const { ampX, ampY, ampZ } = shape;
    return {
      x: ampX * Math.cos(phase),
      y: ampY * Math.sin(2 * phase),
      z: ampZ * Math.sin(phase)
    };
  }

  function getCatOrbitTarget(cat, phase) {
    const shape = getEquilibriumShape();
    const eq = getEquilibriumPoint(phase, shape);
    const { ampX, ampY, ampZ } = shape;
    const trackRate = TRACK_PHASE_RATE * state.settings.orbitSpeed;
    const wobblePhase = phase * ORBIT_WOBBLE_FREQUENCY + cat.orbitWobblePhase;
    const angle = phase * ORBIT_ANGULAR_RATE + cat.orbitPhase +
      ORBIT_WOBBLE_AMPLITUDE * Math.sin(wobblePhase);
    const angularRate = trackRate * (
      ORBIT_ANGULAR_RATE +
      ORBIT_WOBBLE_AMPLITUDE * ORBIT_WOBBLE_FREQUENCY * Math.cos(wobblePhase)
    );
    const depthAngle = angle + cat.orbitDepthPhase;
    const orbitScale = cat.orbitRadius / 82;
    const orbitX = shape.orbitX * orbitScale;
    const orbitY = shape.orbitY * orbitScale;
    const orbitZ = shape.orbitZ * orbitScale;
    const centerVelocity = {
      x: -ampX * Math.sin(phase) * trackRate,
      y: 2 * ampY * Math.cos(2 * phase) * trackRate,
      z: ampZ * Math.cos(phase) * trackRate
    };

    return {
      x: eq.x + Math.cos(angle) * orbitX,
      y: eq.y + Math.sin(angle) * orbitY * cat.orbitY,
      z: eq.z + Math.sin(depthAngle) * orbitZ * cat.orbitZ,
      vx: centerVelocity.x - Math.sin(angle) * orbitX * angularRate,
      vy: centerVelocity.y + Math.cos(angle) * orbitY * cat.orbitY * angularRate,
      vz: centerVelocity.z + Math.cos(depthAngle) * orbitZ * cat.orbitZ * angularRate
    };
  }

  function resetCatsToTrack(phase) {
    cats.forEach((cat) => {
      const target = getCatOrbitTarget(cat, phase);
      cat.pos.x = target.x;
      cat.pos.y = target.y;
      cat.pos.z = target.z;
      cat.vel.x = target.vx;
      cat.vel.y = target.vy;
      cat.vel.z = target.vz;
      cat.acc.x = 0;
      cat.acc.y = 0;
      cat.acc.z = 0;
      cat.trail.length = 0;
    });
  }

  resetCatsToTrack(0);
  physicsInitialized = true;

  function computeAccelerations(phase) {
    const gravity = state.settings.gravityPull;
    const G = 12000 * gravity;
    const softeningSq = 1800; // prevents singularities & slingshot instability
    const springK = 1.8 * gravity;
    const damping = 0.48;

    for (let i = 0; i < cats.length; i++) {
      cats[i].acc.x = 0;
      cats[i].acc.y = 0;
      cats[i].acc.z = 0;
    }

    // Mutual 3D softened Newtonian gravity
    for (let i = 0; i < cats.length; i++) {
      for (let j = i + 1; j < cats.length; j++) {
        const a = cats[i];
        const b = cats[j];
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const dz = b.pos.z - a.pos.z;
        const distSq = dx * dx + dy * dy + dz * dz + softeningSq;
        const invDist3 = 1 / (distSq * Math.sqrt(distSq));
        const forceMag = G * invDist3;

        a.acc.x += forceMag * b.mass * dx;
        a.acc.y += forceMag * b.mass * dy;
        a.acc.z += forceMag * b.mass * dz;

        b.acc.x -= forceMag * a.mass * dx;
        b.acc.y -= forceMag * a.mass * dy;
        b.acc.z -= forceMag * a.mass * dz;
      }
    }

    // Keep each cat on a spaced orbit around the moving equilibrium point.
    for (let i = 0; i < cats.length; i++) {
      const c = cats[i];
      const target = getCatOrbitTarget(c, phase);
      c.acc.x += springK * (target.x - c.pos.x) - damping * (c.vel.x - target.vx);
      c.acc.y += springK * (target.y - c.pos.y) - damping * (c.vel.y - target.vy);
      c.acc.z += springK * (target.z - c.pos.z) - damping * (c.vel.z - target.vz);
    }
  }

  let trackPhase = 0;
  let lastFrameTime = performance.now();
  let animationFrameId = null;

  function scheduleCanvasRender() {
    if (animationFrameId !== null) return;
    animationFrameId = requestAnimationFrame(renderPhysicsFrame);
  }

  function handleCanvasResize() {
    resizeCanvas();
    scheduleCanvasRender();
  }

  if ("ResizeObserver" in window) {
    const canvasResizeObserver = new ResizeObserver(handleCanvasResize);
    canvasResizeObserver.observe(canvas.parentElement);
  } else {
    window.addEventListener("resize", handleCanvasResize);
  }

  function stepPhysics(dt) {
    const subSteps = 3;
    const h = (dt * state.settings.orbitSpeed) / subSteps;

    for (let s = 0; s < subSteps; s++) {
      const phaseNow = trackPhase;
      const phaseNext = phaseNow + h * TRACK_PHASE_RATE;

      computeAccelerations(phaseNow);

      // Velocity-Verlet integration
      for (let i = 0; i < cats.length; i++) {
        const c = cats[i];
        c.vel.x += 0.5 * c.acc.x * h;
        c.vel.y += 0.5 * c.acc.y * h;
        c.vel.z += 0.5 * c.acc.z * h;

        c.pos.x += c.vel.x * h;
        c.pos.y += c.vel.y * h;
        c.pos.z += c.vel.z * h;
      }

      trackPhase = phaseNext;
      computeAccelerations(phaseNext);

      for (let i = 0; i < cats.length; i++) {
        const c = cats[i];
        c.vel.x += 0.5 * c.acc.x * h;
        c.vel.y += 0.5 * c.acc.y * h;
        c.vel.z += 0.5 * c.acc.z * h;

        // Hard safety clamp to guarantee rock-solid stability
        const maxR = Math.hypot(viewW, viewH) / 2;
        const r = Math.hypot(c.pos.x, c.pos.y, c.pos.z);
        if (r > maxR) {
          const factor = maxR / r;
          c.pos.x *= factor;
          c.pos.y *= factor;
          c.pos.z *= factor;
        }
      }
    }
  }

  function project3D(p) {
    const focal = 460;
    const depth = Math.max(140, focal + p.z);
    const scale = Math.min(MAX_PROJECTION_SCALE, focal / depth);
    return {
      x: viewW * 0.5 + p.x * scale * ORBIT_VISUAL_SCALE,
      y: viewH * 0.5 + p.y * scale * ORBIT_VISUAL_SCALE,
      scale,
      z: p.z
    };
  }

  function constrainProjection(cat, projection) {
    const halfSize = getCatDisplaySize(cat) * projection.scale / 2;
    const minX = Math.min(viewW / 2, halfSize + CAT_EDGE_PADDING);
    const minY = Math.min(viewH / 2, halfSize + CAT_EDGE_PADDING);
    const maxX = Math.max(minX, viewW - halfSize - CAT_EDGE_PADDING);
    const maxY = Math.max(minY, viewH - halfSize - CAT_EDGE_PADDING);
    projection.x = Math.max(minX, Math.min(maxX, projection.x));
    projection.y = Math.max(minY, Math.min(maxY, projection.y));
    return projection;
  }

  function drawCatHead(catId, x, y, size, alpha) {
    const sprite = catSprites[catId];
    if (!sprite || !sprite.complete || sprite.naturalWidth === 0) return;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const height = size;
    const width = height * sprite.naturalWidth / sprite.naturalHeight;
    ctx.drawImage(sprite, -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  function renderPhysicsFrame(now) {
    animationFrameId = null;
    if (emptyState.hidden || chatContent.hidden) {
      ctx.clearRect(0, 0, viewW, viewH);
      return;
    }

    const rawDt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.033);

    if (!reduceMotionQuery.matches && !document.hidden) stepPhysics(dt);

    ctx.clearRect(0, 0, viewW, viewH);

    // Optional debug/visual toggle for the invisible infinity track
    if (state.settings.showTrack) {
      ctx.save();
      ctx.beginPath();
      const steps = 90;
      for (let i = 0; i <= steps; i++) {
        const ph = (i / steps) * Math.PI * 2;
        const p = project3D(getEquilibriumPoint(ph));
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = "rgba(217, 130, 59, 0.24)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.stroke();

      const eqNow = project3D(getEquilibriumPoint(trackPhase));
      ctx.beginPath();
      ctx.arc(eqNow.x, eqNow.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(217, 130, 59, 0.45)";
      ctx.fill();
      ctx.restore();
    }

    // Project all 3 cats and record trails
    const showTrails = state.settings.showTrails && !reduceMotionQuery.matches;
    const projected = cats.map((cat) => {
      const proj = constrainProjection(cat, project3D(cat.pos));
      if (showTrails) {
        cat.trail.push({ x: proj.x, y: proj.y });
        if (cat.trail.length > 26) cat.trail.shift();
      } else if (cat.trail.length > 0) {
        cat.trail.length = 0;
      }
      return { cat, proj };
    });

    // Draw subtle orbit trails behind cats
    if (showTrails) {
      projected.forEach(({ cat }) => {
        if (cat.trail.length < 2) return;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < cat.trail.length; i++) {
          const pt = cat.trail[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = cat.trailColor;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = state.settings.catOpacity;
        ctx.stroke();
        ctx.restore();
      });
    }

    // Sort back-to-front by 3D z-coordinate (largest z = farthest)
    projected.sort((a, b) => b.proj.z - a.proj.z);

    projected.forEach(({ cat, proj }) => {
      const depthAlpha = Math.max(0.45, Math.min(1, proj.scale * 0.98));
      const lexiContrast = cat.id === "lexi" ? 1.55 : 1;
      const finalAlpha = Math.min(1, state.settings.catOpacity * depthAlpha * lexiContrast);
      drawCatHead(cat.id, proj.x, proj.y, getCatDisplaySize(cat) * proj.scale, finalAlpha);
    });

    if (!reduceMotionQuery.matches && !document.hidden) {
      animationFrameId = requestAnimationFrame(renderPhysicsFrame);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
      return;
    }
    lastFrameTime = performance.now();
    scheduleCanvasRender();
  });

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateInstallControl();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    updateInstallControl();
  });
  window.addEventListener("online", updateConnectionStatus);
  window.addEventListener("offline", updateConnectionStatus);
  window.addEventListener("pageshow", updateInstallControl);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      releaseScreenWakeLock();
    } else if (state.settings.keepScreenAwake) {
      void requestScreenWakeLock();
    }
    updateDeviceSettings();
  });
  window.addEventListener("pagehide", releaseScreenWakeLock);

  reduceMotionQuery.addEventListener("change", scheduleCanvasRender);
  compactViewportQuery.addEventListener("change", (event) => {
    if (event.matches) {
      if (!state.historyCollapsed) toggleHistory(true);
      if (pluginPanelOpen) togglePluginPanel(false);
    }
  });

  // Expose full app authority to plugins via window.ThreeCatApp
  window.ThreeCatApp = {
    state,
    persist,
    hooks: appHooks,
    registerHook,
    unregisterHook,
    dom: {
      appShell,
      mainRail,
      historyPanel,
      historyList,
      pluginPanel,
      pluginNavList,
      pluginWorkspace,
      pluginManagerWorkspace,
      pluginWorkspaceFrameHost,
      chatContent,
      emptyState,
      messagesScroll,
      composerWrap,
      composerForm,
      messageInput,
      sendButton,
      composerPluginButtons,
      composerModelPicker,
      composerAttachments,
      settingsModal,
      pluginToastRegion,
      canvas,
      ctx
    },
    chat: {
      getActiveChat,
      createNewChat,
      deleteChat,
      appendUserMessage,
      sendMessage,
      renderMessages,
      renderHistoryList,
      renderAll,
      setTyping,
      openFilePreview,
      storeChatAttachments,
      readChatAttachment,
      deleteChatAttachments
    },
    ui: {
      setMainWorkspaceView,
      openPlugin,
      closePluginWorkspace,
      openPluginManager,
      openSettings,
      closeSettings,
      toggleHistory,
      togglePluginPanel,
      renderSettingsUI,
      setComposerFeedback
    },
    physics: {
      cats,
      getTrackPhase: () => trackPhase,
      setTrackPhase: (phase) => { trackPhase = phase; },
      resetCatsToTrack,
      scheduleCanvasRender,
      resizeCanvas,
      stepPhysics
    },
    plugins: {
      get records() { return pluginRecords; },
      get instances() { return pluginInstances; },
      get preferences() { return pluginPreferences; },
      startPlugin,
      stopPlugin,
      reloadPlugins,
      togglePlugin,
      getPluginPreferences,
      savePluginPreferences,
      connect: connectPluginDirect
    },
    extend(key, value) {
      this[key] = value;
      return this;
    }
  };

  // Initialize
  renderAll();
  if (chatStorageReadWarning) {
    setComposerFeedback(chatStorageReadWarning, true);
  }
  renderPluginPanelVisibility();
  scheduleCanvasRender();
  initializePluginSystem();

  // Service workers and installation require HTTPS or localhost; file mode still works without them.
  if (isInstallableOrigin() && "serviceWorker" in navigator) {
    window.addEventListener("load", async () => {
      try {
        serviceWorkerRegistration = await navigator.serviceWorker.register("./sw.js");
        const worker = serviceWorkerRegistration.installing || serviceWorkerRegistration.waiting;
        if (worker) {
          worker.addEventListener("statechange", () => {
            if (worker.state === "redundant" && !serviceWorkerRegistration.active) {
              serviceWorkerFailure = "The service worker could not cache the app files. Check that all bundled assets are available.";
            } else if (worker.state === "activated") {
              serviceWorkerFailure = "";
            }
            updateOfflineStatus();
          });
        }
        navigator.serviceWorker.addEventListener("controllerchange", updateOfflineStatus, { once: true });
      } catch (error) {
        serviceWorkerFailure = error.message || String(error);
        console.error("Service worker registration failed:", error);
      }
      updateOfflineStatus();
    }, { once: true });
  } else {
    updateOfflineStatus();
  }
})();