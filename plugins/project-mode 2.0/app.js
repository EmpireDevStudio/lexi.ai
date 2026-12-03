(() => {
  "use strict";

  const PLUGIN_ID = "project-mode2";
  const DB_NAME = "three_cat_project_mode_v1";
  const DB_VERSION = 1;
  const PROJECTS_STORE = "projects";
  const META_STORE = "meta";

  const DEFAULT_SETTINGS = {
    initialSteps: 200,
    extensionSteps: 200,
    maximumSteps: 9999,
    requestDelayMs: 1200,
    reviewCycles: 1,
    maxPromptChars: 18000,
    autoApprove: true
  };

  const MAX_CONTEXT_FILES = 6;
  const MAX_FILE_CONTEXT_CHARS = 3800;
  const MAX_IMPORT_FILES = 500;
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const MAX_PROJECT_BYTES = 60 * 1024 * 1024;
  const MAX_GENERATED_FILE_BYTES = 2 * 1024 * 1024;
  const MAX_GENERATED_FILES_PER_STEP = 40;
  const MAX_PLAN_SECTIONS = 40;
  const MAX_PLAN_TASKS = 300;
  const MAX_DYNAMIC_TASKS = 1500;
  const WORKFLOW_FORMAT_RETRY_LIMIT = 2;
  const RATE_LIMIT_RETRY_LIMIT = 20;
  const RATE_LIMIT_RETRY_WINDOW_MS = 60 * 60 * 1000;
  const RATE_LIMIT_BACKOFF_FACTOR = 1.2;
  const DIRECT_REQUEST_TIMEOUT_MS = 120000;
  const PLUGIN_PROVIDER_TIMEOUT_MS = 120000;
  const MIN_KEY_COOLDOWN_MS = 15000;
  const MAX_KEY_COOLDOWN_MS = 300000;

  const TEXT_EXTENSIONS = new Set([
    "c", "cc", "cpp", "cjs", "cs", "css", "csv", "go", "h", "hpp",
    "html", "ini", "java", "js", "json", "jsonl", "jsx", "log", "md",
    "mjs", "py", "rs", "sh", "sql", "svg", "toml", "ts", "tsx", "txt",
    "xml", "yaml", "yml"
  ]);

  const DIRECT_PROVIDERS = [
    {
      id: "direct:google-gemini",
      name: "Google Gemini (Direct Key Pool)",
      shortMark: "G",
      color: "#4b63c6",
      kind: "gemini",
      endpoint: "https://generativelanguage.googleapis.com/v1beta",
      models: [
        { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash", category: "Recommended" },
        { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro", category: "Reasoning" },
        { id: "gemini-2.5-flash-lite", name: "Gemini 2.5 Flash-Lite", category: "Fast" },
        { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash", category: "Standard" }
      ]
    },
    {
      id: "direct:groq",
      name: "GroqCloud (Direct Key Pool)",
      shortMark: "GQ",
      color: "#a44418",
      kind: "openai",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      models: [
        { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B Versatile", category: "Recommended" },
        { id: "llama-3.1-8b-instant", name: "Llama 3.1 8B Instant", category: "Fast" },
        { id: "qwen/qwen3-32b", name: "Qwen 3 32B", category: "Reasoning" },
        { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B", category: "Standard" }
      ]
    },
    {
      id: "direct:openrouter",
      name: "OpenRouter (Direct Key Pool)",
      shortMark: "OR",
      color: "#7651a5",
      kind: "openai",
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      models: [
        { id: "google/gemini-2.5-flash", name: "Gemini 2.5 Flash", category: "Recommended" },
        { id: "anthropic/claude-sonnet-4", name: "Claude Sonnet 4", category: "Flagship" },
        { id: "openai/gpt-4.1-mini", name: "GPT-4.1 Mini", category: "Fast" },
        { id: "deepseek/deepseek-chat-v3-0324", name: "DeepSeek V3", category: "Coding" }
      ]
    },
    {
      id: "direct:nvidia-nim",
      name: "NVIDIA NIM (Direct Key Pool)",
      shortMark: "NV",
      color: "#4b771d",
      kind: "openai",
      endpoint: "https://integrate.api.nvidia.com/v1/chat/completions",
      models: [
        { id: "meta/llama-3.3-70b-instruct", name: "Llama 3.3 70B Instruct", category: "Recommended" },
        { id: "qwen/qwen2.5-coder-32b-instruct", name: "Qwen 2.5 Coder 32B", category: "Coding" },
        { id: "deepseek-ai/deepseek-r1", name: "DeepSeek R1", category: "Reasoning" }
      ]
    },
    {
      id: "direct:mistral",
      name: "Mistral AI (Direct Key Pool)",
      shortMark: "MI",
      color: "#c0522d",
      kind: "openai",
      endpoint: "https://api.mistral.ai/v1/chat/completions",
      models: [
        { id: "mistral-large-latest", name: "Mistral Large", category: "Flagship" },
        { id: "codestral-latest", name: "Codestral", category: "Coding" },
        { id: "mistral-small-latest", name: "Mistral Small", category: "Fast" }
      ]
    },
    {
      id: "direct:custom",
      name: "Custom OpenAI-Compatible",
      shortMark: "API",
      color: "#5f4b3b",
      kind: "openai",
      endpoint: "",
      models: [
        { id: "gpt-4o-mini", name: "Default Model (or enter custom ID below)", category: "Custom" }
      ]
    }
  ];

  const PROVIDER_MARKS = {
    "gemini-hydrogen-rotator": "G",
    "gemini-enhanced-rotator": "G",
    "google-ai-studio-rotator": "AI",
    "groqcloud-rotator": "GQ",
    "nvidia-nim-rotator": "NV",
    "openrouter-rotator": "OR",
    "mistral-studio-rotator": "MI",
    "cloudflare-workers-ai-rotator": "CF"
  };

  const PROVIDER_COLORS = {
    "gemini-hydrogen-rotator": "#4b63c6",
    "gemini-enhanced-rotator": "#4b63c6",
    "google-ai-studio-rotator": "#3772a8",
    "groqcloud-rotator": "#a44418",
    "nvidia-nim-rotator": "#4b771d",
    "openrouter-rotator": "#7651a5",
    "mistral-studio-rotator": "#c0522d",
    "cloudflare-workers-ai-rotator": "#a45b11"
  };

  const PHASE_NAMES = {
    planning: "Planning",
    awaiting_approval: "Plan ready",
    running: "Working",
    paused: "Paused",
    limit: "Step limit reached",
    packaging: "Packaging ZIP",
    completed: "Complete",
    completed_with_warnings: "Complete with review notes",
    failed: "Needs attention",
    draft: "Draft"
  };

  const BASE_JSON_RULES = [
    "Do not include <think> tags or private deliberation; output only the requested final result.",
    "Do not return a top-level JSON property named \"files\".",
    "Never claim you executed code, shell commands, or runtime tests."
  ].join(" ");

  const elements = {
    app: document.getElementById("projectModeApp"),
    headerModelButton: document.getElementById("workspaceModelButton"),
    manageKeysButton: document.getElementById("manageKeysButton"),
    importButton: document.getElementById("importFolderButton"),
    status: document.getElementById("projectStatus"),
    queueIndicator: document.getElementById("queueIndicator"),
    startView: document.getElementById("startView"),
    workspaceView: document.getElementById("workspaceView"),
    goalForm: document.getElementById("goalForm"),
    goalInput: document.getElementById("goalInput"),
    createProjectButton: document.getElementById("createProjectButton"),
    importSummary: document.getElementById("importSummary"),
    providerRotationNote: document.getElementById("providerRotationNote"),
    projectSelect: document.getElementById("projectSelect"),
    newProjectButton: document.getElementById("newProjectButton"),
    deleteProjectButton: document.getElementById("deleteProjectButton"),
    draftPanel: document.getElementById("draftPanel"),
    draftGoalForm: document.getElementById("draftGoalForm"),
    draftGoalInput: document.getElementById("draftGoalInput"),
    projectTitle: document.getElementById("projectTitle"),
    projectSubtitle: document.getElementById("projectSubtitle"),
    projectState: document.getElementById("projectState"),
    projectSummary: document.getElementById("projectSummary"),
    planPanel: document.getElementById("planPanel"),
    planTaskCount: document.getElementById("planTaskCount"),
    planList: document.getElementById("planList"),
    approvePlanButton: document.getElementById("approvePlanButton"),
    replanButton: document.getElementById("replanButton"),
    progressPanel: document.getElementById("progressPanel"),
    progressHeading: document.getElementById("progressHeading"),
    progressDetail: document.getElementById("progressDetail"),
    stepCount: document.getElementById("stepCount"),
    progressBar: document.getElementById("projectProgressBar"),
    progressFill: document.getElementById("projectProgressFill"),
    projectActions: document.getElementById("projectActions"),
    sectionList: document.getElementById("sectionList"),
    requestLogList: document.getElementById("requestLogList"),
    requestLogCount: document.getElementById("requestLogCount"),
    selectedModelSummary: document.getElementById("selectedModelSummary"),
    keyPoolSummary: document.getElementById("keyPoolSummary"),
    sideModelButton: document.getElementById("sideModelButton"),
    sideKeysButton: document.getElementById("sideKeysButton"),
    sideImportButton: document.getElementById("sideImportButton"),
    fileCount: document.getElementById("fileCount"),
    fileEmpty: document.getElementById("fileEmpty"),
    fileList: document.getElementById("fileList"),
    initialSteps: document.getElementById("initialStepsInput"),
    extensionSteps: document.getElementById("extensionStepsInput"),
    maximumSteps: document.getElementById("maximumStepsInput"),
    requestDelay: document.getElementById("requestDelayInput"),
    reviewCycles: document.getElementById("reviewCyclesInput"),
    maxPromptChars: document.getElementById("maxPromptCharsInput"),
    autoApprove: document.getElementById("autoApproveInput"),
    saveSettingsButton: document.getElementById("saveSettingsButton"),
    folderInput: document.getElementById("folderInput"),
    modelPopover: document.getElementById("modelPopover"),
    pickerHeading: document.getElementById("pickerHeading"),
    pickerDescription: document.getElementById("pickerDescription"),
    backToProviders: document.getElementById("backToProviders"),
    closeModelPopover: document.getElementById("closeModelPopover"),
    providerList: document.getElementById("providerList"),
    modelList: document.getElementById("modelList"),
    keyManagerModal: document.getElementById("keyManagerModal"),
    closeKeyManagerButton: document.getElementById("closeKeyManagerButton"),
    keyProviderSelect: document.getElementById("keyProviderSelect"),
    customEndpointRow: document.getElementById("customEndpointRow"),
    customEndpointInput: document.getElementById("customEndpointInput"),
    bulkKeysInput: document.getElementById("bulkKeysInput"),
    addKeysButton: document.getElementById("addKeysButton"),
    resetKeyCooldownsButton: document.getElementById("resetKeyCooldownsButton"),
    keyPoolStatus: document.getElementById("keyPoolStatus"),
    keyPoolList: document.getElementById("keyPoolList"),
    filePreviewModal: document.getElementById("filePreviewModal"),
    filePreviewTitle: document.getElementById("filePreviewTitle"),
    filePreviewBody: document.getElementById("filePreviewBody"),
    closeFilePreviewButton: document.getElementById("closeFilePreviewButton")
  };

  let host = null;
  let databasePromise = null;
  let allProjects = [];
  let currentProject = null;
  let settings = { ...DEFAULT_SETTINGS };
  let selectedProviderId = "";
  let selectedModelId = "";
  let directKeys = [];
  let customModelsByProvider = {};
  let customEndpointUrl = "";
  let keyRotationCursors = {};
  let modeEnabled = false;

  // Synchronous single-flight lock prevents any overlapping or parallel runs
  let runLocked = false;
  let activeRunPromise = null;
  let requestInFlight = false;
  let activeFetchController = null;
  let lastRequestCompletedAt = 0;
  let progressHeartbeatTimer = 0;
  let providerRequestStartedAt = 0;
  let projectDeletionInProgress = false;
  let pauseRequested = false;
  let destroyed = false;

  let controls = null;
  let toggleButton = null;
  let modelButton = null;
  let keysShortcutButton = null;
  let providerObserver = null;
  let popoverAnchor = null;
  let popoverProviderId = "";
  let zipDownloadUrl = "";
  let unregisterBeforeSendHook = null;
  let typingChatId = "";
  let recoveryTimer = 0;
  let recoveryResumeScheduled = false;

  class StepLimitError extends Error {}
  class PauseRequestedError extends Error {}
  class ProviderRetryExhaustedError extends Error {}
  class WorkflowResponseError extends Error {}
  class KeyPoolFatalError extends Error {}
  class PayloadTooLargeError extends Error {}

  function setStatus(message, isError) {
    if (!elements.status) return;
    elements.status.textContent = message || "";
    elements.status.classList.toggle("is-error", Boolean(isError));
  }

  function setKeyPoolStatus(message, isError) {
    if (!elements.keyPoolStatus) return;
    elements.keyPoolStatus.textContent = message || "";
    elements.keyPoolStatus.classList.toggle("is-error", Boolean(isError));
  }

  function clip(value, limit) {
    const text = typeof value === "string" ? value : String(value ?? "");
    return text.length > limit ? `${text.slice(0, limit)}\n[truncated]` : text;
  }

  function cleanText(value, limit, fallback) {
    const text = typeof value === "string" ? value.trim() : "";
    return clip(text || fallback || "", limit);
  }

  function safeArray(value, limit) {
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => typeof item === "string" && item.trim())
      .map((item) => clip(item.trim(), 600))
      .slice(0, limit);
  }

  function makeId(prefix) {
    const random = window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID().replace(/-/g, "").slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
    return `${prefix}-${random}`;
  }

  function slugify(value, fallback) {
    const slug = String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);
    return slug || fallback || "project";
  }

  function maskSecret(secret) {
    const trimmed = String(secret || "").trim();
    if (trimmed.length <= 10) return "****";
    return `${trimmed.slice(0, 6)}…${trimmed.slice(-4)}`;
  }

  function redactSecrets(text) {
    return String(text || "")
      .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[redacted API key]")
      .replace(/\bBearer\s+[^\s,;}"']+/gi, "Bearer [redacted]")
      .replace(/\b(?:sk|rk|pk)-[A-Za-z0-9_-]{16,}\b/gi, "[redacted API credential]")
      .replace(/\b(?:gsk_|nvapi-|cf_|jina_|hf_)[A-Za-z0-9._-]{16,}\b/gi, "[redacted API credential]")
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function sleepMs(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, Math.max(0, ms)));
  }

  function formatDelay(milliseconds) {
    const seconds = Math.max(1, Math.ceil(milliseconds / 1000));
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return minutes ? `${minutes}m ${remainder}s` : `${seconds}s`;
  }

  async function waitForRetry(milliseconds) {
    const deadline = Date.now() + milliseconds;
    while (Date.now() < deadline) {
      ensureCanContinue();
      await sleepMs(Math.min(1000, Math.max(1, deadline - Date.now())));
    }
    ensureCanContinue();
  }

  function openDatabase() {
    if (databasePromise) return databasePromise;
    if (!window.indexedDB) {
      return Promise.reject(new Error("This browser does not support local project storage."));
    }

    databasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(PROJECTS_STORE)) {
          database.createObjectStore(PROJECTS_STORE, { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains(META_STORE)) {
          database.createObjectStore(META_STORE, { keyPath: "key" });
        }
      };
      request.onerror = () => reject(new Error(
        `Could not open Project Mode storage: ${request.error && request.error.message || "unknown storage error"}`
      ));
      request.onblocked = () => reject(new Error("Close other app tabs to finish opening Project Mode storage."));
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });
    return databasePromise;
  }

  function requestValue(request, label) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error(`${label}: ${request.error && request.error.message || "storage request failed"}`));
    });
  }

  async function getMeta(key) {
    const database = await openDatabase();
    const transaction = database.transaction(META_STORE, "readonly");
    const result = await requestValue(transaction.objectStore(META_STORE).get(key), "Could not read Project Mode settings");
    return result ? result.value : undefined;
  }

  async function saveMeta(key, value) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(META_STORE, "readwrite");
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(new Error(`Could not save Project Mode settings: ${transaction.error && transaction.error.message || "storage transaction failed"}`));
      transaction.onabort = () => reject(new Error(`Could not save Project Mode settings: ${transaction.error && transaction.error.message || "storage transaction aborted"}`));
      transaction.objectStore(META_STORE).put({ key, value });
    });
  }

  async function readAllProjects() {
    const database = await openDatabase();
    const transaction = database.transaction(PROJECTS_STORE, "readonly");
    return requestValue(transaction.objectStore(PROJECTS_STORE).getAll(), "Could not read saved projects");
  }

  async function saveProject(project) {
    project.updatedAt = Date.now();
    const database = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(PROJECTS_STORE, "readwrite");
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(new Error(`Could not save project locally: ${transaction.error && transaction.error.message || "storage transaction failed"}`));
      transaction.onabort = () => reject(new Error(`Could not save project locally: ${transaction.error && transaction.error.message || "storage transaction aborted"}`));
      transaction.objectStore(PROJECTS_STORE).put(project);
    });

    const index = allProjects.findIndex((item) => item.id === project.id);
    if (index >= 0) allProjects[index] = project;
    else allProjects.push(project);
    if (currentProject && currentProject.id === project.id) currentProject = project;
    render();
  }

  function getApp() {
    return host && host.app ? host.app : null;
  }

  function getProviderInstance(providerId) {
    const app = getApp();
    const instances = app && app.plugins && app.plugins.instances;
    if (instances && typeof instances.get === "function") return instances.get(providerId) || null;
    return instances && instances[providerId] || null;
  }

  function isDirectProviderId(providerId) {
    return typeof providerId === "string" && providerId.startsWith("direct:");
  }

  function getKeysForProvider(providerId) {
    const now = Date.now();
    let changed = false;
    const list = directKeys.filter((item) => item.providerId === providerId);
    list.forEach((key) => {
      if (key.status === "cooling" && key.cooldownUntil > 0 && key.cooldownUntil <= now) {
        key.status = "ready";
        key.cooldownUntil = 0;
        changed = true;
      }
    });
    if (changed) {
      saveMeta("directKeys", directKeys).catch((error) => console.error(error));
    }
    return list;
  }

  function getInstalledPluginCatalog() {
    const app = getApp();
    const records = app && app.plugins && app.plugins.records;
    if (!Array.isArray(records)) return [];
    return records
      .filter((record) => {
        const manifest = record && record.manifest;
        const instance = record && getProviderInstance(record.id);
        return record.id !== PLUGIN_ID &&
          manifest &&
          manifest.chatBar &&
          manifest.chatBar.enabled === true &&
          Array.isArray(manifest.chatBar.models) &&
          instance &&
          instance.ready === true &&
          typeof instance.onChatBarSubmit === "function";
      })
      .map((record) => {
        const models = record.manifest.chatBar.models.filter((model) =>
          model &&
          model.chatSupported === true &&
          typeof model.id === "string" &&
          typeof model.name === "string" &&
          !/carbon/i.test(`${model.id} ${model.name}`)
        );
        return {
          id: record.id,
          name: record.manifest.name || record.manifest.chatBar.label,
          pluginName: record.manifest.name,
          isDirect: false,
          models,
          instance: getProviderInstance(record.id)
        };
      })
      .filter((provider) => provider.models.length > 0)
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  function getDirectProviderCatalog() {
    return DIRECT_PROVIDERS.map((provider) => {
      const customId = customModelsByProvider[provider.id];
      const baseModels = provider.models.map((m) => ({
        id: m.id,
        name: m.name,
        category: m.category,
        api: provider.kind === "gemini" ? "Gemini REST" : "OpenAI Chat"
      }));
      if (customId && !baseModels.some((m) => m.id === customId)) {
        baseModels.unshift({
          id: customId,
          name: `${customId} (Custom)`,
          category: "Custom",
          api: provider.kind === "gemini" ? "Gemini REST" : "OpenAI Chat"
        });
      }
      return {
        id: provider.id,
        name: provider.name,
        shortMark: provider.shortMark,
        color: provider.color,
        kind: provider.kind,
        endpoint: provider.id === "direct:custom" ? customEndpointUrl : provider.endpoint,
        isDirect: true,
        models: baseModels
      };
    });
  }

  function getProviderCatalog() {
    return [...getDirectProviderCatalog(), ...getInstalledPluginCatalog()];
  }

  function findSelectedModel() {
    const provider = getProviderCatalog().find((item) => item.id === selectedProviderId);
    if (!provider) return null;
    let model = provider.models.find((item) => item.id === selectedModelId);
    if (!model && provider.isDirect && selectedModelId) {
      model = {
        id: selectedModelId,
        name: selectedModelId,
        category: "Custom",
        api: provider.kind === "gemini" ? "Gemini REST" : "OpenAI Chat"
      };
    }
    return model ? { provider, model } : null;
  }

  function providerMark(provider) {
    if (provider.shortMark) return provider.shortMark;
    return PROVIDER_MARKS[provider.id] || provider.name.slice(0, 2).toUpperCase();
  }

  function createProviderBadge(provider, compact) {
    const badge = document.createElement("span");
    badge.className = `pm-provider-mark${compact ? " pm-provider-mark-compact" : ""}`;
    badge.textContent = providerMark(provider);
    badge.setAttribute("aria-hidden", "true");
    const color = provider.color || PROVIDER_COLORS[provider.id] || "#72533d";
    badge.style.color = color;
    badge.style.borderColor = `${color}55`;
    badge.style.backgroundColor = `${color}12`;
    return badge;
  }

  function totalTaskCount(project) {
    return (project.sections || []).reduce((count, section) => count + (section.tasks || []).length, 0);
  }

  function completedTaskCount(project) {
    return (project.sections || []).reduce((count, section) =>
      count + (section.tasks || []).filter((task) => task.status === "completed").length, 0);
  }

  function getProjectFiles(project) {
    return Array.isArray(project && project.artifacts) ? project.artifacts : [];
  }

  function updateImportSummary() {
    const imported = currentProject
      ? getProjectFiles(currentProject).filter((file) => file.source === "imported").length
      : 0;
    elements.importSummary.textContent = imported
      ? `${imported} source file${imported === 1 ? "" : "s"} ready`
      : "No project folder imported";
  }

  function renderKeyPoolSummaryText(providerId) {
    if (!providerId) return "Choose a model or add API keys.";
    if (!isDirectProviderId(providerId)) {
      const instance = getProviderInstance(providerId);
      let count = 0;
      if (instance && typeof instance.getChatBarKeyCount === "function") {
        try {
          count = instance.getChatBarKeyCount();
        } catch (_) {
          count = 0;
        }
      }
      return count > 0
        ? `Using installed plugin key pool (${count} key${count === 1 ? "" : "s"} reported).`
        : "Using installed provider plugin's key pool.";
    }
    const keys = getKeysForProvider(providerId);
    if (!keys.length) return "No direct API keys added yet for this provider.";
    const ready = keys.filter((k) => k.status === "ready").length;
    const cooling = keys.filter((k) => k.status === "cooling").length;
    const disabled = keys.filter((k) => k.status === "invalid" || k.status === "exhausted").length;
    const parts = [`${ready} ready`];
    if (cooling) parts.push(`${cooling} cooling`);
    if (disabled) parts.push(`${disabled} disabled`);
    return `Direct key pool (${keys.length} total): ${parts.join(", ")}. One key active at a time.`;
  }

  function renderModelSummary() {
    const selected = findSelectedModel();
    const installedCount = getInstalledPluginCatalog().length;
    if (!selected) {
      elements.selectedModelSummary.textContent = "Choose a direct key-pool model or installed provider plugin.";
      elements.keyPoolSummary.textContent = renderKeyPoolSummaryText("");
      elements.providerRotationNote.textContent = installedCount
        ? "Use Project Mode's built-in Direct API Key Pool (recommended) or select one of your enabled provider plugins."
        : "Add your API keys in API Keys and choose a Direct Provider model to start linear one-key-at-a-time execution.";
      if (modelButton) modelButton.textContent = "Choose service and model";
      return;
    }
    elements.selectedModelSummary.textContent = `${selected.provider.name} · ${selected.model.name}`;
    elements.keyPoolSummary.textContent = renderKeyPoolSummaryText(selected.provider.id);
    elements.providerRotationNote.textContent = selected.provider.isDirect
      ? `Using ${selected.provider.name}. ${renderKeyPoolSummaryText(selected.provider.id)}`
      : `Using ${selected.provider.name}. Requests run strictly one at a time in linear order.`;
    if (modelButton) modelButton.textContent = `${selected.provider.name} · ${selected.model.name}`;
  }

  function renderQueueBadge() {
    if (!elements.queueIndicator) return;
    if (requestInFlight) {
      elements.queueIndicator.textContent = "1 request active · Linear stack";
      elements.queueIndicator.classList.add("is-busy");
    } else if (runLocked || activeRunPromise) {
      elements.queueIndicator.textContent = "Running queue · Single-flight";
      elements.queueIndicator.classList.add("is-busy");
    } else {
      elements.queueIndicator.textContent = "Idle · Linear queue";
      elements.queueIndicator.classList.remove("is-busy");
    }
  }

  function renderProjectSelector() {
    const sorted = allProjects.slice().sort((left, right) => right.updatedAt - left.updatedAt);
    elements.projectSelect.replaceChildren();
    const prompt = document.createElement("option");
    prompt.value = "";
    prompt.textContent = sorted.length ? "Choose a saved project" : "No saved projects";
    prompt.selected = !currentProject;
    elements.projectSelect.appendChild(prompt);
    if (!sorted.length) {
      elements.projectSelect.disabled = true;
      return;
    }

    elements.projectSelect.disabled = Boolean(runLocked || activeRunPromise || projectDeletionInProgress);
    sorted.forEach((project) => {
      const option = document.createElement("option");
      option.value = project.id;
      option.textContent = `${cleanText(project.title, 64, "Untitled project")} · ${PHASE_NAMES[project.status] || "Saved"}`;
      option.selected = Boolean(currentProject && currentProject.id === project.id);
      elements.projectSelect.appendChild(option);
    });
  }

  function renderPlan(project) {
    const sections = Array.isArray(project.sections) ? project.sections : [];
    const count = totalTaskCount(project);
    elements.planTaskCount.textContent = `${count} task${count === 1 ? "" : "s"}`;
    elements.planList.replaceChildren();

    sections.forEach((section) => {
      const sectionEl = document.createElement("article");
      sectionEl.className = "pm-plan-section";
      const heading = document.createElement("h4");
      heading.textContent = section.title;
      const objective = document.createElement("p");
      objective.textContent = section.objective;
      sectionEl.append(heading, objective);

      const taskList = document.createElement("ol");
      taskList.className = "pm-task-list";
      (section.tasks || []).forEach((task) => {
        const item = document.createElement("li");
        const dot = document.createElement("span");
        dot.className = "pm-task-dot";
        dot.setAttribute("aria-hidden", "true");
        const text = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = task.title;
        const detail = document.createElement("small");
        detail.textContent = task.deliverables.join(", ");
        text.append(title, detail);
        item.append(dot, text);
        taskList.appendChild(item);
      });
      sectionEl.appendChild(taskList);
      elements.planList.appendChild(sectionEl);
    });
  }

  function statusLabel(status) {
    const labels = {
      pending: "Queued",
      in_progress: "Active",
      working: "Active",
      completed: "Done",
      reviewing: "Reviewing",
      checkpoint: "Checkpoint",
      paused: "Paused"
    };
    return labels[status] || "Queued";
  }

  function addActionButton(label, action, primary) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `pm-button ${primary ? "pm-button-primary" : "pm-button-secondary"}`;
    button.textContent = label;
    button.dataset.projectAction = action;
    elements.projectActions.appendChild(button);
  }

  function renderActions(project) {
    elements.projectActions.replaceChildren();
    if (project.status === "awaiting_approval") {
      addActionButton("Approve plan and start", "approve", true);
      addActionButton("Regenerate plan", "replan", false);
    } else if (project.status === "running" || project.status === "planning" || project.status === "packaging") {
      addActionButton(requestInFlight ? "Pause after this request" : "Pause project", "pause", false);
      if (requestInFlight && activeFetchController) {
        addActionButton("Abort active request", "abort", false);
      }
    } else if (project.status === "paused" && project.currentStage === "Final ZIP ready for delivery") {
      addActionButton("Retry ZIP delivery", "deliver", true);
      addActionButton("Download project ZIP", "download", false);
    } else if (project.status === "limit") {
      const next = project.maxTotalSteps === -1
        ? project.stepLimit + project.extensionSteps
        : Math.min(project.maxTotalSteps, project.stepLimit + project.extensionSteps);
      if (next > project.stepLimit) addActionButton(`Add ${next - project.stepLimit} steps and resume`, "extend", true);
      else addActionButton("Maximum step allowance reached", "limit", false);
    } else if (project.status === "paused" && !project.approved) {
      if (project.sections && project.sections.length) {
        addActionButton("Approve plan and start", "approve", true);
      } else {
        addActionButton("Retry planning", "replan", true);
      }
    } else if (project.status === "paused" && project.approved) {
      addActionButton("Resume project", "resume", true);
    } else if (project.status === "completed" || project.status === "completed_with_warnings") {
      addActionButton("Download project ZIP", "download", true);
      addActionButton("New project", "new", false);
    } else if (project.status === "failed") {
      addActionButton("Retry project", "resume", true);
    }
    elements.projectActions.querySelectorAll("button").forEach((button) => {
      button.disabled = projectDeletionInProgress;
    });
  }

  function renderRequestLog(project) {
    if (!elements.requestLogList || !elements.requestLogCount) return;
    const logs = Array.isArray(project.requestLog) ? project.requestLog.slice().reverse().slice(0, 40) : [];
    elements.requestLogCount.textContent = `${project.requestLog ? project.requestLog.length : 0} requests`;
    elements.requestLogList.replaceChildren();
    logs.forEach((entry) => {
      const item = document.createElement("li");
      if (entry.status === "failed" || entry.error) item.classList.add("is-error");
      const when = formatProjectTime(entry.completedAt || entry.startedAt);
      const keyTag = entry.keyLabel ? ` · ${entry.keyLabel}` : "";
      const retryTag = entry.retryCount ? ` · ${entry.retryCount} retries` : "";
      const summary = `${when ? `${when} · ` : ""}${entry.label}${keyTag} — ${entry.status}${retryTag}`;
      const line = document.createElement("div");
      line.textContent = summary;
      item.appendChild(line);
      if (entry.error) {
        const err = document.createElement("div");
        err.className = "pm-muted";
        err.textContent = entry.error;
        item.appendChild(err);
      }
      elements.requestLogList.appendChild(item);
    });
  }

  function renderProgress(project) {
    const total = totalTaskCount(project);
    const done = completedTaskCount(project);
    const percent = total ? Math.round((done / total) * 100) : 0;
    elements.progressFill.style.width = `${percent}%`;
    elements.progressBar.setAttribute("aria-valuemin", "0");
    elements.progressBar.setAttribute("aria-valuemax", "100");
    elements.progressBar.setAttribute("aria-valuenow", String(percent));
    elements.stepCount.textContent = `${project.stepsUsed || 0} / ${project.stepLimit === -1 ? "unlimited" : project.stepLimit} steps`;
    elements.progressHeading.textContent = project.currentStage
      ? `Active stack step: ${project.currentStage}`
      : "Project task stack";
    elements.progressDetail.textContent = `${done} of ${total} stacked tasks complete`;
    elements.sectionList.replaceChildren();

    (project.sections || []).forEach((section) => {
      const item = document.createElement("li");
      item.className = "pm-section-item";
      const heading = document.createElement("div");
      heading.className = "pm-section-item-header";
      const title = document.createElement("h4");
      title.textContent = section.title;
      const state = document.createElement("span");
      state.className = "pm-section-status";
      state.textContent = statusLabel(section.status);
      heading.append(title, state);
      item.appendChild(heading);

      (section.tasks || []).forEach((task) => {
        const taskLine = document.createElement("p");
        taskLine.className = "pm-task-stack-item";
        const pill = document.createElement("span");
        pill.className = `pm-task-pill${task.status === "completed" ? " is-done" : task.status === "in_progress" ? " is-active" : ""}`;
        pill.textContent = task.status === "completed" ? "Done" : statusLabel(task.status);
        const label = document.createElement("span");
        label.textContent = task.title;
        taskLine.append(pill, label);
        item.appendChild(taskLine);
      });
      if (section.reviewCycles && section.reviewCycles.length) {
        const reviewLine = document.createElement("p");
        reviewLine.className = "pm-review-line";
        reviewLine.textContent = `${section.reviewCycles.length} review cycle(s) recorded`;
        item.appendChild(reviewLine);
      }
      if (section.checkpointSummary) {
        const checkpointLine = document.createElement("p");
        checkpointLine.className = "pm-review-line";
        checkpointLine.textContent = `Checkpoint: ${section.checkpointSummary}`;
        item.appendChild(checkpointLine);
      }
      elements.sectionList.appendChild(item);
    });
    renderActions(project);
    renderRequestLog(project);
  }

  function openFilePreviewModal(artifact) {
    if (!artifact || typeof artifact.content !== "string") return;
    elements.filePreviewTitle.textContent = artifact.path;
    elements.filePreviewBody.textContent = artifact.content;
    elements.filePreviewModal.hidden = false;
  }

  function renderFiles(project) {
    const files = getProjectFiles(project).slice().sort((left, right) => left.path.localeCompare(right.path));
    elements.fileCount.textContent = `${files.length}`;
    elements.fileEmpty.hidden = files.length > 0;
    elements.fileList.replaceChildren();
    files.slice(0, 80).forEach((file) => {
      const item = document.createElement("li");
      if (typeof file.content === "string") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pm-file-preview-btn";
        button.textContent = file.path;
        button.addEventListener("click", () => openFilePreviewModal(file));
        item.appendChild(button);
      } else {
        const path = document.createElement("code");
        path.textContent = `${file.path} (binary)`;
        item.appendChild(path);
      }
      elements.fileList.appendChild(item);
    });
    if (files.length > 80) {
      const item = document.createElement("li");
      item.textContent = `and ${files.length - 80} more`;
      elements.fileList.appendChild(item);
    }
  }

  function render() {
    if (!host) return;
    renderQueueBadge();
    renderModelSummary();
    renderProjectSelector();
    updateImportSummary();
    elements.newProjectButton.disabled = Boolean(runLocked || activeRunPromise || projectDeletionInProgress);
    elements.deleteProjectButton.disabled = !currentProject || Boolean(runLocked || activeRunPromise || projectDeletionInProgress);
    elements.importButton.disabled = Boolean(runLocked || activeRunPromise || projectDeletionInProgress);
    elements.sideImportButton.disabled = Boolean(runLocked || activeRunPromise || projectDeletionInProgress);

    const hasProject = Boolean(currentProject);
    elements.startView.hidden = hasProject;
    elements.workspaceView.hidden = !hasProject;
    if (!currentProject) return;

    const project = currentProject;
    elements.draftPanel.hidden = project.status !== "draft";
    elements.projectTitle.textContent = cleanText(project.title, 100, "Untitled project");
    elements.projectSubtitle.textContent = project.createdAt
      ? `Created ${new Date(project.createdAt).toLocaleString()}`
      : "";
    elements.projectState.textContent = PHASE_NAMES[project.status] || "Saved";
    elements.projectState.dataset.state = project.status;
    elements.projectSummary.textContent = project.summary || project.goal || "Plan in progress.";
    elements.planPanel.hidden = !(project.sections && project.sections.length) ||
      project.approved === true ||
      ["running", "limit", "paused", "packaging", "completed", "completed_with_warnings"].includes(project.status);
    elements.progressPanel.hidden = project.status === "draft" ||
      project.status === "planning" ||
      project.status === "awaiting_approval" ||
      !project.sections ||
      project.sections.length === 0;
    elements.approvePlanButton.hidden = project.status !== "awaiting_approval";
    elements.replanButton.hidden = project.status !== "awaiting_approval";
    renderPlan(project);
    renderProgress(project);
    renderFiles(project);

    if (project.providerName && project.modelName) {
      elements.selectedModelSummary.textContent = `${project.providerName} · ${project.modelName}`;
      elements.keyPoolSummary.textContent = renderKeyPoolSummaryText(project.providerId);
    }

    if (project.status === "draft") {
      setStatus(project.artifacts && project.artifacts.length
        ? "Source folder imported. Add a goal to generate a project plan."
        : "Add a project goal to generate a plan.", false);
    } else if (project.lastError && ["paused", "failed"].includes(project.status)) {
      setStatus(`${project.lastError} You can retry or resume after checking your API keys or settings.`, true);
    } else if (project.status === "limit") {
      setStatus("The current step allowance is used. Extend the budget to continue; no requests are running.", false);
    } else if (project.status === "paused") {
      setStatus(project.interruptedRequest
        ? "The page stopped during a request. Resume will linearly retry the unfinished step."
        : "Project saved and paused. Resume when you are ready.", false);
    } else if (project.status === "completed_with_warnings") {
      setStatus("The ZIP is ready. The final model review left notes; see the report inside the ZIP.", false);
    } else if (project.status === "completed") {
      setStatus("The project ZIP is attached to the original chat and is ready to download.", false);
    } else if (project.status === "awaiting_approval") {
      setStatus("Plan created. Review the task stack and click Approve plan and start.", false);
    } else if (project.status === "running" || project.status === "planning" || project.status === "packaging") {
      setStatus(requestInFlight
        ? `One request in flight: ${project.currentStage || "working"}.`
        : `${PHASE_NAMES[project.status] || "Working"}; pacing next stacked request.`, false);
    } else {
      setStatus("", false);
    }
  }

  function setModeStyles(enabled) {
    document.documentElement.classList.toggle("pmode-active", enabled);
    const composer = host && host.app && host.app.dom && host.app.dom.composerWrap;
    const messages = host && host.app && host.app.dom && host.app.dom.messagesScroll;
    if (composer) composer.classList.toggle("project-mode-active", enabled);
    if (messages) {
      messages.querySelectorAll(".message-bubble").forEach((bubble) => {
        bubble.classList.toggle("project-mode-glow", enabled);
      });
    }
    if (toggleButton) {
      toggleButton.setAttribute("aria-pressed", String(enabled));
      toggleButton.title = enabled ? "Turn Project Mode off" : "Turn Project Mode on";
    }
    if (modelButton) modelButton.hidden = !enabled;
    if (keysShortcutButton) keysShortcutButton.hidden = !enabled;
  }

  function observeAppChanges() {
    if (!host || !host.app || typeof MutationObserver !== "function") return;
    providerObserver = new MutationObserver(() => {
      if (modeEnabled) setModeStyles(true);
      renderModelSummary();
      if (elements.modelPopover && !elements.modelPopover.hidden) renderProviderPicker();
    });
    if (host.app.dom.pluginNavList) {
      providerObserver.observe(host.app.dom.pluginNavList, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "aria-checked"]
      });
    }
    if (host.app.dom.composerPluginButtons) {
      providerObserver.observe(host.app.dom.composerPluginButtons, { childList: true, subtree: true });
    }
    if (host.app.dom.messagesScroll) {
      providerObserver.observe(host.app.dom.messagesScroll, { childList: true, subtree: true });
    }
  }

  function mountComposerControls() {
    const app = getApp();
    const wrapper = app && app.dom && app.dom.composerWrap;
    const form = app && app.dom && app.dom.composerForm;
    if (!wrapper || !form) return;
    const stale = document.getElementById("projectModeComposerControls");
    if (stale) stale.remove();

    controls = document.createElement("div");
    controls.id = "projectModeComposerControls";
    controls.className = "pm-mode-controls";
    controls.setAttribute("aria-label", "Project Mode controls");

    toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "pm-mode-toggle";
    toggleButton.setAttribute("aria-pressed", "false");
    const dot = document.createElement("span");
    dot.className = "pm-toggle-dot";
    dot.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = "Project mode 2.0";
    toggleButton.append(dot, label);
    toggleButton.addEventListener("click", () => {
      modeEnabled = !modeEnabled;
      setModeStyles(modeEnabled);
      saveMeta("modeEnabled", modeEnabled).catch((error) => setStatus(error.message, true));
      if (modeEnabled && !findSelectedModel()) openModelPopover(toggleButton);
      else if (!modeEnabled) closeModelPopover();
    });

    modelButton = document.createElement("button");
    modelButton.type = "button";
    modelButton.className = "pm-model-trigger";
    modelButton.textContent = "Choose service and model";
    modelButton.hidden = true;
    modelButton.addEventListener("click", () => openModelPopover(modelButton));

    keysShortcutButton = document.createElement("button");
    keysShortcutButton.type = "button";
    keysShortcutButton.className = "pm-model-trigger";
    keysShortcutButton.textContent = "API keys";
    keysShortcutButton.hidden = true;
    keysShortcutButton.addEventListener("click", () => openKeyManager(selectedProviderId));

    controls.append(toggleButton, modelButton, keysShortcutButton);
    wrapper.insertBefore(controls, form);
    setModeStyles(modeEnabled);
  }

  function renderProviderPicker() {
    const directProviders = getDirectProviderCatalog();
    const installedProviders = getInstalledPluginCatalog();
    const catalog = [...directProviders, ...installedProviders];

    elements.providerList.replaceChildren();
    elements.modelList.replaceChildren();

    let activeProvider = catalog.find((provider) => provider.id === popoverProviderId);
    if (!activeProvider) {
      activeProvider = catalog.find((provider) => provider.id === selectedProviderId) || catalog[0];
      popoverProviderId = activeProvider.id;
    }

    const addGroupLabel = (text) => {
      const lbl = document.createElement("div");
      lbl.className = "pm-provider-group-label";
      lbl.textContent = text;
      elements.providerList.appendChild(lbl);
    };

    const addProviderButton = (provider) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pm-provider-option";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(provider.id === activeProvider.id));
      button.appendChild(createProviderBadge(provider, true));
      const name = document.createElement("span");
      if (provider.isDirect) {
        const count = getKeysForProvider(provider.id).filter((k) => k.status === "ready" || k.status === "cooling").length;
        const baseName = provider.name.replace(" (Direct Key Pool)", "");
        name.textContent = count > 0 ? `${baseName} (${count})` : baseName;
      } else {
        name.textContent = provider.name;
      }
      button.appendChild(name);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        popoverProviderId = provider.id;
        if (isNarrowPicker()) {
          elements.modelPopover.dataset.pickerView = "models";
          elements.modelList.scrollTop = 0;
        }
        renderProviderPicker();
        const firstModel = elements.modelList.querySelector(".pm-model-option");
        if (firstModel) firstModel.focus();
      });
      elements.providerList.appendChild(button);
    };

    addGroupLabel("Direct Key Pool (2.0)");
    directProviders.forEach(addProviderButton);
    if (installedProviders.length) {
      addGroupLabel("Installed Plugins");
      installedProviders.forEach(addProviderButton);
    }

    const showServices = isNarrowPicker() && elements.modelPopover.dataset.pickerView !== "models";
    if (elements.pickerHeading) {
      elements.pickerHeading.textContent = showServices ? "Choose a service" : "Choose a model";
    }
    if (elements.pickerDescription) {
      elements.pickerDescription.textContent = showServices
        ? "Tap a service to see its models."
        : `Models for ${activeProvider.name}.`;
    }
    elements.modelList.setAttribute("aria-label", `Models from ${activeProvider.name}`);

    if (activeProvider.isDirect) {
      const box = document.createElement("div");
      box.className = "pm-custom-model-box";
      const info = document.createElement("div");
      info.className = "pm-muted";
      info.style.fontSize = "12px";
      info.textContent = renderKeyPoolSummaryText(activeProvider.id);
      const manageLink = document.createElement("button");
      manageLink.type = "button";
      manageLink.className = "pm-text-button";
      manageLink.style.justifySelf = "start";
      manageLink.textContent = "Add or manage keys for this provider";
      manageLink.addEventListener("click", () => {
        closeModelPopover();
        openKeyManager(activeProvider.id);
      });

      const customLabel = document.createElement("label");
      customLabel.textContent = "Or enter any custom model ID";
      const customRow = document.createElement("div");
      customRow.className = "pm-custom-model-row";
      const customInput = document.createElement("input");
      customInput.type = "text";
      customInput.placeholder = "e.g. gemini-2.5-pro or qwen/qwen3-coder";
      customInput.value = customModelsByProvider[activeProvider.id] || "";
      const useCustomBtn = document.createElement("button");
      useCustomBtn.type = "button";
      useCustomBtn.className = "pm-button pm-button-secondary pm-button-small";
      useCustomBtn.textContent = "Use model";
      useCustomBtn.addEventListener("click", async () => {
        const modelId = customInput.value.trim();
        if (!modelId) return;
        customModelsByProvider[activeProvider.id] = modelId;
        selectedProviderId = activeProvider.id;
        selectedModelId = modelId;
        await saveMeta("customModelsByProvider", customModelsByProvider);
        await saveMeta("providerSelection", { providerId: selectedProviderId, modelId: selectedModelId });
        closeModelPopover();
        render();
        setStatus(`Selected ${activeProvider.name} · ${modelId}.`, false);
      });
      customRow.append(customInput, useCustomBtn);
      box.append(info, manageLink, customLabel, customRow);
      elements.modelList.appendChild(box);
    }

    const groups = new Map();
    activeProvider.models.forEach((model) => {
      const category = cleanText(model.category, 48, "Models");
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(model);
    });

    groups.forEach((models, category) => {
      const group = document.createElement("section");
      group.className = "pm-model-group";
      const heading = document.createElement("h3");
      heading.textContent = category;
      group.appendChild(heading);
      models.forEach((model) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pm-model-option";
        button.setAttribute("role", "option");
        button.setAttribute("aria-selected", String(
          selectedProviderId === activeProvider.id && selectedModelId === model.id
        ));
        button.appendChild(createProviderBadge(activeProvider, true));
        const description = document.createElement("span");
        const name = document.createElement("strong");
        name.textContent = model.name;
        const api = document.createElement("small");
        api.textContent = `${model.id} · ${model.api || category}`;
        description.append(name, api);
        button.appendChild(description);
        button.addEventListener("click", () => {
          selectedProviderId = activeProvider.id;
          selectedModelId = model.id;
          saveMeta("providerSelection", { providerId: selectedProviderId, modelId: selectedModelId })
            .then(() => {
              closeModelPopover();
              render();
              setStatus(`Selected ${activeProvider.name} · ${model.name}.`, false);
              if (activeProvider.isDirect && getKeysForProvider(activeProvider.id).length === 0) {
                openKeyManager(activeProvider.id);
              }
            })
            .catch((error) => setStatus(error.message, true));
        });
        group.appendChild(button);
      });
      elements.modelList.appendChild(group);
    });
  }

  function isNarrowPicker() {
    return typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 460px)").matches;
  }

  function positionModelPopover() {
    if (!popoverAnchor || elements.modelPopover.hidden) return;
    const anchorRect = popoverAnchor.getBoundingClientRect();
    const panelRect = elements.modelPopover.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const maxLeft = Math.max(12, viewportWidth - panelRect.width - 12);
    const left = Math.max(12, Math.min(maxLeft, anchorRect.left));
    let top = anchorRect.bottom + 8;
    if (top + panelRect.height > viewportHeight - 10) {
      top = anchorRect.top - panelRect.height - 8;
    }
    const maxTop = Math.max(10, viewportHeight - panelRect.height - 10);
    top = Math.max(10, Math.min(maxTop, top));
    elements.modelPopover.style.left = `${left}px`;
    elements.modelPopover.style.right = "auto";
    elements.modelPopover.style.top = `${top}px`;
  }

  function openModelPopover(anchor) {
    if (!anchor) return;
    popoverAnchor = anchor;
    const selected = findSelectedModel();
    popoverProviderId = selected ? selected.provider.id : (selectedProviderId || DIRECT_PROVIDERS[0].id);
    elements.modelPopover.dataset.pickerView =
      isNarrowPicker() && Boolean(selected) ? "models" : "providers";
    elements.providerList.scrollTop = 0;
    elements.modelList.scrollTop = 0;
    renderProviderPicker();
    elements.modelPopover.hidden = false;
    elements.modelPopover.style.display = "flex";
    positionModelPopover();
  }

  function closeModelPopover() {
    elements.modelPopover.hidden = true;
    elements.modelPopover.style.display = "none";
    popoverAnchor = null;
  }

  function renderKeyManager() {
    const providerId = elements.keyProviderSelect.value || DIRECT_PROVIDERS[0].id;
    elements.customEndpointRow.hidden = providerId !== "direct:custom";
    if (providerId === "direct:custom") {
      elements.customEndpointInput.value = customEndpointUrl || "";
    }

    const keys = getKeysForProvider(providerId);
    elements.keyPoolList.replaceChildren();
    if (!keys.length) {
      const empty = document.createElement("li");
      empty.className = "pm-muted";
      empty.textContent = "No keys added for this provider yet. Paste one or more keys above.";
      elements.keyPoolList.appendChild(empty);
      return;
    }

    const now = Date.now();
    keys.forEach((key) => {
      const item = document.createElement("li");
      item.className = "pm-key-item";
      const head = document.createElement("div");
      head.className = "pm-key-item-head";

      const left = document.createElement("strong");
      left.textContent = `${key.label} (${maskSecret(key.secret)})`;

      const right = document.createElement("div");
      right.style.display = "flex";
      right.style.gap = "6px";
      right.style.alignItems = "center";

      const badge = document.createElement("span");
      const coolingRemaining = key.status === "cooling" && key.cooldownUntil > now
        ? formatDelay(key.cooldownUntil - now)
        : "";
      badge.className = `pm-key-badge ${
        key.status === "ready"
          ? "is-ready"
          : key.status === "cooling"
            ? "is-cooling"
            : "is-invalid"
      }`;
      badge.textContent = key.status === "cooling" && coolingRemaining
        ? `Cooling ${coolingRemaining}`
        : key.status === "ready"
          ? "Ready"
          : key.status === "exhausted"
            ? "Quota exhausted"
            : "Invalid / Disabled";

      const enableBtn = document.createElement("button");
      enableBtn.type = "button";
      enableBtn.className = "pm-button pm-button-secondary pm-button-small";
      enableBtn.textContent = "Reset";
      enableBtn.hidden = key.status === "ready";
      enableBtn.addEventListener("click", async () => {
        key.status = "ready";
        key.cooldownUntil = 0;
        key.consecutiveRateLimits = 0;
        key.lastError = "";
        await saveMeta("directKeys", directKeys);
        renderKeyManager();
        render();
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "pm-button pm-button-secondary pm-button-small";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", async () => {
        directKeys = directKeys.filter((item) => item.id !== key.id);
        await saveMeta("directKeys", directKeys);
        renderKeyManager();
        render();
      });

      right.append(badge, enableBtn, removeBtn);
      head.append(left, right);

      const meta = document.createElement("div");
      meta.className = "pm-key-item-meta";
      meta.textContent = `Requests: ${key.successCount || 0} ok · ${key.errorCount || 0} errors${
        key.lastError ? ` · Last: ${clip(key.lastError, 140)}` : ""
      }`;

      item.append(head, meta);
      elements.keyPoolList.appendChild(item);
    });
  }

  function openKeyManager(preferredProviderId) {
    elements.keyProviderSelect.replaceChildren();
    DIRECT_PROVIDERS.forEach((provider) => {
      const option = document.createElement("option");
      option.value = provider.id;
      const count = directKeys.filter((k) => k.providerId === provider.id).length;
      option.textContent = `${provider.name}${count ? ` (${count} keys)` : ""}`;
      elements.keyProviderSelect.appendChild(option);
    });
    if (isDirectProviderId(preferredProviderId)) {
      elements.keyProviderSelect.value = preferredProviderId;
    } else if (isDirectProviderId(selectedProviderId)) {
      elements.keyProviderSelect.value = selectedProviderId;
    }
    setKeyPoolStatus("", false);
    renderKeyManager();
    elements.keyManagerModal.hidden = false;
  }

  function closeKeyManager() {
    elements.keyManagerModal.hidden = true;
  }

  async function addBulkKeys() {
    const providerId = elements.keyProviderSelect.value;
    if (providerId === "direct:custom") {
      customEndpointUrl = elements.customEndpointInput.value.trim();
      await saveMeta("customEndpointUrl", customEndpointUrl);
    }
    const rawLines = elements.bulkKeysInput.value
      .split(/[\r\n,;]+/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!rawLines.length) {
      setKeyPoolStatus("Paste at least one API key first.", true);
      return;
    }

    const existingSecrets = new Set(
      directKeys.filter((k) => k.providerId === providerId).map((k) => k.secret)
    );
    let added = 0;
    let skipped = 0;
    let nextNumber = directKeys.filter((k) => k.providerId === providerId).length + 1;
    rawLines.forEach((secret) => {
      if (existingSecrets.has(secret) || secret.length < 8) {
        skipped += 1;
        return;
      }
      existingSecrets.add(secret);
      directKeys.push({
        id: makeId("key"),
        providerId,
        label: `Key ${nextNumber++}`,
        secret,
        status: "ready",
        cooldownUntil: 0,
        consecutiveRateLimits: 0,
        lastError: "",
        successCount: 0,
        errorCount: 0,
        lastUsedAt: 0
      });
      added += 1;
    });

    await saveMeta("directKeys", directKeys);
    elements.bulkKeysInput.value = "";
    setKeyPoolStatus(
      `Added ${added} key${added === 1 ? "" : "s"}${skipped ? ` (${skipped} duplicate or too short skipped)` : ""}.`,
      added === 0
    );
    renderKeyManager();
    render();
  }

  function findRecentContext(chat) {
    if (!chat || !Array.isArray(chat.messages)) return [];
    return chat.messages
      .slice(-8)
      .filter((message) => message && (message.role === "user" || message.role === "assistant") && typeof message.text === "string")
      .map((message) => ({
        role: message.role,
        text: clip(message.text, 1200)
      }));
  }

  function getProjectChat(project) {
    const app = getApp();
    if (!app || !app.chat) return null;
    const chats = app.state && Array.isArray(app.state.chats) ? app.state.chats : [];
    if (project.chatId) {
      return chats.find((chat) => chat.id === project.chatId) || null;
    }
    const activeChat = app.chat.getActiveChat();
    if (activeChat) project.chatId = activeChat.id;
    return activeChat;
  }

  function setProjectTyping(project, enabled) {
    const app = getApp();
    if (!app || !app.chat || typeof app.chat.setTyping !== "function") return;
    const chatId = project && project.chatId || typingChatId;
    if (enabled && chatId) {
      if (typingChatId && typingChatId !== chatId) app.chat.setTyping(typingChatId, false);
      if (typingChatId !== chatId) app.chat.setTyping(chatId, true);
      typingChatId = chatId;
    } else if (!enabled && typingChatId) {
      app.chat.setTyping(typingChatId, false);
      typingChatId = "";
    }
    if (app.state && app.state.activeChatId === chatId && typeof app.chat.renderMessages === "function") {
      app.chat.renderMessages();
    }
  }

  function formatProjectTime(timestamp) {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return "";
    return new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function projectStepBudget(project) {
    return project.stepLimit === -1
      ? `${project.stepsUsed || 0} requests · no cap`
      : `${project.stepsUsed || 0}/${project.stepLimit || 0} requests`;
  }

  function projectProgressText(project) {
    const taskCount = totalTaskCount(project);
    const model = project.modelName || project.modelId || "No model selected";
    const phase = PHASE_NAMES[project.status] || "Working";
    const lines = [
      `Project Mode 2.0 · ${cleanText(project.title, 100, "Project")}`,
      `${phase} · ${cleanText(project.currentStage, 140, phase)}`,
      `${completedTaskCount(project)} of ${taskCount} stacked tasks complete · ${projectStepBudget(project)}`,
      `Model: ${cleanText(model, 100, "Unknown")}`
    ];
    const retryState = project.retryState;
    if (retryState && retryState.nextRetryAt > Date.now()) {
      const lastFailure = retryState.lastError
        ? clip(retryState.lastError, 200)
        : "Waiting for key/provider cooldown";
      lines.push(`${lastFailure} · next attempt in ${formatDelay(retryState.nextRetryAt - Date.now())}`);
    } else if (requestInFlight) {
      const elapsed = providerRequestStartedAt ? formatDelay(Date.now() - providerRequestStartedAt) : "starting";
      lines.push(`Active request in flight (${elapsed})`);
    }

    const updates = Array.isArray(project.progressUpdates) ? project.progressUpdates : [];
    if (updates.length) {
      lines.push("Recent activity:");
      updates.slice(-8).forEach((item) => {
        const time = formatProjectTime(item.at);
        lines.push(`- ${time ? `${time} · ` : ""}${item.text}`);
      });
    }
    return lines.join("\n");
  }

  async function refreshProjectProgressMessage(project, persistProject) {
    const app = getApp();
    const chat = getProjectChat(project);
    if (!app || !chat || !Array.isArray(chat.messages)) {
      setStatus("Project progress could not be published because its conversation is unavailable.", true);
      return false;
    }
    if (!project.chatId) project.chatId = chat.id;

    let message = chat.messages.find((item) => item && item.id === project.progressMessageId);
    if (!message) {
      message = {
        id: makeId("project-progress"),
        role: "assistant",
        text: "",
        ts: Date.now(),
        attachments: [],
        pluginReferences: []
      };
      project.progressMessageId = message.id;
      chat.messages.push(message);
    }
    message.text = projectProgressText(project);
    message.ts = Date.now();
    app.persist();
    if (app.chat.renderHistoryList) app.chat.renderHistoryList();
    if (app.state && app.state.activeChatId === chat.id && typeof app.chat.renderMessages === "function") {
      app.chat.renderMessages();
    }
    if (persistProject) await saveProject(project);
    return true;
  }

  async function publishProjectUpdate(project, text) {
    const update = cleanText(text, 900, "");
    if (!update) return false;
    project.progressUpdates = Array.isArray(project.progressUpdates) ? project.progressUpdates : [];
    const lastUpdate = project.progressUpdates[project.progressUpdates.length - 1];
    if (!lastUpdate || lastUpdate.text !== update) {
      project.progressUpdates.push({ text: update, at: Date.now() });
      project.progressUpdates = project.progressUpdates.slice(-12);
    }
    return refreshProjectProgressMessage(project, true);
  }

  function stopProgressHeartbeat() {
    if (progressHeartbeatTimer) window.clearTimeout(progressHeartbeatTimer);
    progressHeartbeatTimer = 0;
    providerRequestStartedAt = 0;
  }

  function startProgressHeartbeat(project) {
    stopProgressHeartbeat();
    const tick = () => {
      progressHeartbeatTimer = 0;
      if (destroyed || !requestInFlight || !currentProject || currentProject.id !== project.id) return;
      refreshProjectProgressMessage(project, false).catch((error) =>
        console.error("Could not refresh Project Mode progress.", error)
      );
      progressHeartbeatTimer = window.setTimeout(tick, 10000);
    };
    progressHeartbeatTimer = window.setTimeout(tick, 10000);
  }

  async function appendProjectChatReply(project, text, chatOverride) {
    const app = getApp();
    const chat = chatOverride || getProjectChat(project);
    if (!app || !chat || !Array.isArray(chat.messages)) return false;
    const reply = cleanText(text, 2000, "");
    if (!reply) return false;
    chat.messages.push({
      id: makeId("project-reply"),
      role: "assistant",
      text: reply,
      ts: Date.now(),
      attachments: [],
      pluginReferences: []
    });
    app.persist();
    if (app.chat.renderHistoryList) app.chat.renderHistoryList();
    if (app.state && app.state.activeChatId === chat.id && typeof app.chat.renderMessages === "function") {
      app.chat.renderMessages();
    }
    return true;
  }

  function normalizeRelativePath(value) {
    if (typeof value !== "string") throw new Error("A project file path must be text.");
    const raw = value.trim().replace(/\\/g, "/").replace(/^\.\/+/, "");
    if (!raw || raw.length > 512 || raw.startsWith("/") || /^[a-zA-Z]:/.test(raw)) {
      throw new Error(`Unsafe or empty project path: ${clip(value, 120)}`);
    }
    const segments = raw.split("/");
    if (segments.some((part) =>
      !part || part === "." || part === ".." ||
      /[\u0000-\u001f<>:"|?*]/.test(part) ||
      /[. ]$/.test(part) ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)
    )) {
      throw new Error(`Unsafe project path: ${clip(value, 120)}`);
    }
    return segments.join("/");
  }

  function getExtension(path) {
    const name = path.split("/").pop() || "";
    const dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  }

  function artifactSize(artifact) {
    if (artifact.blob instanceof Blob) return artifact.blob.size;
    return new Blob([artifact.content || ""]).size;
  }

  function projectSize(project) {
    return getProjectFiles(project).reduce((total, artifact) => total + artifactSize(artifact), 0);
  }

  function upsertArtifact(project, artifact) {
    const artifacts = getProjectFiles(project);
    const existing = artifacts.findIndex((item) => item.path.toLowerCase() === artifact.path.toLowerCase());
    const previous = existing >= 0 ? artifacts[existing] : null;
    if (existing >= 0) artifacts[existing] = artifact;
    else artifacts.push(artifact);
    project.artifacts = artifacts;
    if (projectSize(project) > MAX_PROJECT_BYTES) {
      if (existing >= 0) artifacts.splice(existing, 1, previous);
      else artifacts.pop();
      throw new Error(`Project files exceed the ${Math.round(MAX_PROJECT_BYTES / 1024 / 1024)} MB local storage limit.`);
    }
  }

  function uniqueArtifactPath(path, seen) {
    if (!seen.has(path.toLowerCase())) return path;
    const slash = path.lastIndexOf("/");
    const directory = slash >= 0 ? path.slice(0, slash + 1) : "";
    const filename = slash >= 0 ? path.slice(slash + 1) : path;
    const dot = filename.lastIndexOf(".");
    const stem = dot > 0 ? filename.slice(0, dot) : filename;
    const extension = dot > 0 ? filename.slice(dot) : "";
    let suffix = 2;
    let candidate = `${directory}${stem}-${suffix}${extension}`;
    while (seen.has(candidate.toLowerCase())) {
      suffix += 1;
      candidate = `${directory}${stem}-${suffix}${extension}`;
    }
    return candidate;
  }

  async function addChatFilesToProject(project, files) {
    if (!files.length) return;
    if (files.length > MAX_IMPORT_FILES) {
      throw new Error(`Project Mode can add up to ${MAX_IMPORT_FILES} chat attachments at once.`);
    }
    let totalBytes = projectSize(project);
    const seen = new Set(getProjectFiles(project).map((artifact) => artifact.path.toLowerCase()));
    for (const file of files) {
      const sourceAttachmentId = file.projectAttachmentId || "";
      const existingAttachment = sourceAttachmentId &&
        getProjectFiles(project).find((artifact) => artifact.sourceAttachmentId === sourceAttachmentId);
      if (existingAttachment) continue;
      if (file.size > MAX_FILE_BYTES) {
        throw new Error(`${file.name} exceeds the 10 MB per-file Project Mode limit.`);
      }
      totalBytes += file.size;
      if (totalBytes > MAX_PROJECT_BYTES) {
        throw new Error("Chat attachments would exceed the 60 MB project file limit.");
      }
      const sourcePath = file.webkitRelativePath || file.name;
      const normalizedPath = normalizeRelativePath(`chat-attachments/${sourcePath}`);
      const path = uniqueArtifactPath(normalizedPath, seen);
      let content = null;
      if (TEXT_EXTENSIONS.has(getExtension(path)) && file.size <= 1024 * 1024) {
        const text = await file.text();
        if (!text.includes("\u0000")) content = text;
      }
      upsertArtifact(project, {
        path,
        mimeType: file.type || "application/octet-stream",
        content,
        blob: content === null ? file.slice(0, file.size, file.type || "application/octet-stream") : null,
        source: "imported",
        sourceAttachmentId,
        sectionId: "",
        updatedAt: Date.now()
      });
      seen.add(path.toLowerCase());
    }
  }

  async function queueProjectChatInput(project, chat, text, files) {
    if (project.status === "packaging" ||
        project.currentStage === "Final verification" ||
        project.currentStage === "Creating the final ZIP") {
      throw new Error("Project Mode is in final verification or ZIP delivery. Start a follow-up project after it completes.");
    }
    if (!project.chatId) project.chatId = chat.id;
    if (project.chatId !== chat.id) {
      throw new Error("This project belongs to another conversation. Open that conversation to add guidance or files.");
    }
    if (files.length > MAX_IMPORT_FILES) {
      throw new Error(`Project Mode can add up to ${MAX_IMPORT_FILES} chat attachments at once.`);
    }
    const pending = Array.isArray(project.pendingChatAttachments) ? project.pendingChatAttachments : [];
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        throw new Error(`${file.name} exceeds the 10 MB per-file Project Mode limit.`);
      }
      normalizeRelativePath(`chat-attachments/${file.webkitRelativePath || file.name}`);
    }

    const app = getApp();
    let attachments = [];
    if (files.length) {
      attachments = await app.chat.storeChatAttachments(files);
    }

    const update = {
      id: makeId("chat-guidance"),
      text: cleanText(text, 12000, ""),
      attachmentNames: attachments.map((attachment) => cleanText(attachment.name, 240, "Attachment")),
      at: Date.now()
    };
    project.chatUpdates = Array.isArray(project.chatUpdates) ? project.chatUpdates.slice() : [];
    if (update.text || attachments.length) {
      project.chatUpdates.push(update);
      project.chatUpdates = project.chatUpdates.slice(-20);
    }
    project.pendingChatAttachments = pending.concat(attachments.map((attachment) => ({
      id: attachment.id,
      name: attachment.name,
      type: attachment.type || "application/octet-stream",
      size: Number(attachment.size) || 0,
      guidanceId: update.id
    })));
    await saveProject(project);
    app.chat.appendUserMessage(chat, text || "Please use the attached files as additional project context.", attachments, []);
    const response = runLocked
      ? `Saved${text ? " your guidance" : " the message"}${attachments.length ? ` and ${attachments.length} file(s)` : ""}. Queued linearly for the next stacked request.`
      : `Saved${text ? " your guidance" : " the message"}${attachments.length ? ` and ${attachments.length} file(s)` : ""}. It will be included when you resume.`;
    await appendProjectChatReply(project, response);
    await publishProjectUpdate(project, "Queued user guidance for next sequential request.");
  }

  async function flushPendingChatAttachments(project) {
    while (Array.isArray(project.pendingChatAttachments) && project.pendingChatAttachments.length) {
      ensureCanContinue();
      const app = getApp();
      if (!app || !app.chat || typeof app.chat.readChatAttachment !== "function") {
        throw new Error("The app cannot read queued chat attachments for this project.");
      }
      const batch = project.pendingChatAttachments.slice(0, MAX_IMPORT_FILES);
      const files = [];
      for (const attachment of batch) {
        const stored = await app.chat.readChatAttachment(attachment.id);
        if (!stored || !(stored.blob instanceof Blob)) {
          throw new Error(`Queued attachment "${attachment.name}" is unavailable.`);
        }
        const file = new File([stored.blob], stored.name || attachment.name, {
          type: stored.type || attachment.type || "application/octet-stream"
        });
        file.projectAttachmentId = attachment.id;
        files.push(file);
      }
      await addChatFilesToProject(project, files);
      const batchIds = new Set(batch.map((attachment) => attachment.id));
      project.pendingChatAttachments = project.pendingChatAttachments.filter((attachment) => !batchIds.has(attachment.id));
      await saveProject(project);
    }
  }

  function createDraftProject(chatOverride) {
    const selected = findSelectedModel();
    const app = getApp();
    const chat = chatOverride || (app && app.chat && app.chat.getActiveChat());
    return {
      id: makeId("project"),
      title: "Imported project",
      goal: "",
      summary: "",
      status: "draft",
      approved: false,
      providerId: selected ? selected.provider.id : "",
      providerName: selected ? selected.provider.name : "",
      modelId: selected ? selected.model.id : "",
      modelName: selected ? selected.model.name : "",
      chatId: chat && chat.id || "",
      recentContext: [],
      chatUpdates: [],
      pendingChatAttachments: [],
      sections: [],
      artifacts: [],
      checkpoints: [],
      requestLog: [],
      stepsUsed: 0,
      stepLimit: settings.maximumSteps === -1
        ? -1
        : Math.min(settings.initialSteps, settings.maximumSteps),
      extensionSteps: settings.extensionSteps,
      maxTotalSteps: settings.maximumSteps,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }

  async function importProjectFolder() {
    if (!elements.folderInput.files || elements.folderInput.files.length === 0) return;
    const files = Array.from(elements.folderInput.files);
    elements.folderInput.value = "";
    if (files.length > MAX_IMPORT_FILES) {
      setStatus(`The folder has ${files.length} files; the limit is ${MAX_IMPORT_FILES}.`, true);
      return;
    }
    if (runLocked || activeRunPromise) {
      setStatus("Pause the current project before importing more files.", true);
      return;
    }

    let totalBytes = 0;
    files.forEach((file) => {
      if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} exceeds the 10 MB per-file import limit.`);
      totalBytes += file.size;
    });
    if (totalBytes > MAX_PROJECT_BYTES) {
      setStatus("The selected folder exceeds the 60 MB project import limit.", true);
      return;
    }

    try {
      const project = currentProject && !["completed", "completed_with_warnings", "failed"].includes(currentProject.status)
        ? currentProject
        : createDraftProject();
      const seen = new Set(getProjectFiles(project).map((artifact) => artifact.path.toLowerCase()));
      let added = 0;
      let duplicates = 0;
      for (const file of files) {
        const relative = file.webkitRelativePath
          ? file.webkitRelativePath.split("/").slice(1).join("/")
          : file.name;
        const path = normalizeRelativePath(relative || file.name);
        if (seen.has(path.toLowerCase())) {
          duplicates += 1;
          continue;
        }
        let content = null;
        if (TEXT_EXTENSIONS.has(getExtension(path)) && file.size <= 1024 * 1024) {
          const text = await file.text();
          if (!text.includes("\u0000")) content = text;
        }
        upsertArtifact(project, {
          path,
          mimeType: file.type || "application/octet-stream",
          content,
          blob: content === null ? file.slice(0, file.size, file.type || "application/octet-stream") : null,
          source: "imported",
          sectionId: "",
          updatedAt: Date.now()
        });
        seen.add(path.toLowerCase());
        added += 1;
      }
      if (["completed", "completed_with_warnings", "failed"].includes(project.status)) {
        project.status = "draft";
        project.approved = false;
        project.sections = [];
        project.checkpoints = [];
        project.requestLog = [];
        project.stepsUsed = 0;
        project.goal = "";
      }
      currentProject = project;
      await saveProject(project);
      await saveMeta("selectedProjectId", project.id);
      const suffix = duplicates ? ` ${duplicates} duplicate path(s) left unchanged.` : "";
      setStatus(`${added} file(s) imported into this browser.${suffix}`, false);
      focusProjectWorkspace();
    } catch (error) {
      setStatus(`Could not import the folder: ${error.message}`, true);
    }
  }

  function focusProjectWorkspace() {
    const app = getApp();
    if (app && app.ui && typeof app.ui.openPlugin === "function") {
      app.ui.openPlugin(PLUGIN_ID);
    }
  }

  // Budget-aware prompt assembly: core instructions and task definition are NEVER truncated
  function buildBudgetedPrompt(parts, maxChars) {
    const limit = Math.max(4000, maxChars || settings.maxPromptChars || DEFAULT_SETTINGS.maxPromptChars);
    const fixed = parts.filter((p) => p.fixed).map((p) => p.text).filter(Boolean);
    const fixedLen = fixed.join("\n\n").length;
    let remaining = Math.max(800, limit - fixedLen);

    const optional = parts.filter((p) => !p.fixed && p.text);
    const builtOptional = [];
    for (const part of optional) {
      if (remaining <= 120) break;
      const chunk = part.text.length > remaining ? clip(part.text, remaining - 20) : part.text;
      builtOptional.push(chunk);
      remaining -= chunk.length + 2;
    }

    return [...fixed, ...builtOptional].join("\n\n");
  }

  function fileContext(project, task, section, budgetChars) {
    const files = getProjectFiles(project).filter((artifact) => typeof artifact.content === "string");
    const selectedPaths = new Set([
      ...(task && task.deliverables || []),
      ...(section && section.tasks || []).flatMap((item) => item.deliverables || [])
    ]);
    files.sort((left, right) => {
      const leftMatch = selectedPaths.has(left.path) ? 0 : 1;
      const rightMatch = selectedPaths.has(right.path) ? 0 : 1;
      return leftMatch - rightMatch || left.path.localeCompare(right.path);
    });

    let remaining = Math.max(600, budgetChars || 7000);
    const output = [];
    files.slice(0, MAX_CONTEXT_FILES).forEach((artifact) => {
      if (remaining <= 120) return;
      const content = clip(artifact.content, Math.min(MAX_FILE_CONTEXT_CHARS, remaining - 90));
      const block = `--- ${artifact.path} (${artifact.source === "imported" ? "imported" : "current"}) ---\n${content}`;
      output.push(block);
      remaining -= block.length + 2;
    });
    const binary = getProjectFiles(project)
      .filter((artifact) => artifact.content === null)
      .slice(0, 20)
      .map((artifact) => `- ${artifact.path} (${artifact.mimeType}, binary preserved)`)
      .join("\n");
    if (binary && remaining > 120) output.push(`Binary assets:\n${clip(binary, remaining - 20)}`);
    return output.join("\n\n");
  }

  function projectOutline(project) {
    const sections = (project.sections || []).map((section) => {
      const tasks = (section.tasks || []).map((task) =>
        `  - [${task.status || "pending"}] ${task.title} -> ${task.deliverables.join(", ")}`
      ).join("\n");
      return `- ${section.title}: ${section.objective}\n${tasks}`;
    }).join("\n");
    return clip(sections, 5000);
  }

  function checkpointNotes(project) {
    return (project.checkpoints || []).slice(-4).map((checkpoint) =>
      `- ${clip(checkpoint.summary, 400)}`
    ).join("\n");
  }

  function projectChatUpdateContext(project) {
    const updates = (Array.isArray(project.chatUpdates) ? project.chatUpdates : [])
      .slice(-8)
      .map((update) => {
        const time = formatProjectTime(update.at);
        const attachments = Array.isArray(update.attachmentNames) && update.attachmentNames.length
          ? ` [files: ${update.attachmentNames.map((name) => cleanText(name, 80, "attachment")).join(", ")}]`
          : "";
        return `- ${time ? `${time} · ` : ""}${clip(update.text, 500)}${attachments}`;
      });
    return updates.length ? `User guidance from chat:\n${updates.join("\n")}` : "";
  }

  function planPrompt(project, compact = false) {
    const budget = compact ? Math.min(9000, settings.maxPromptChars) : settings.maxPromptChars;
    const imported = getProjectFiles(project);
    const fileIndex = imported.slice(0, compact ? 50 : 120).map((file) =>
      `- ${file.path}${file.content === null ? " (binary)" : ""}`
    ).join("\n");
    const history = (project.recentContext || []).map((item) =>
      `${item.role.toUpperCase()}: ${clip(item.text, compact ? 500 : 900)}`
    ).join("\n");

    return buildBudgetedPrompt([
      {
        fixed: true,
        text: [
          BASE_JSON_RULES,
          "Return EXACTLY ONE valid JSON object (no Markdown fences, no extra prose) for the project plan.",
          "Schema: {\"title\":\"...\",\"summary\":\"...\",\"goals\":[{\"title\":\"...\",\"successCriteria\":[\"...\"]}],\"sections\":[{\"id\":\"...\",\"title\":\"...\",\"objective\":\"...\",\"acceptanceCriteria\":[\"...\"],\"tasks\":[{\"id\":\"...\",\"title\":\"...\",\"objective\":\"...\",\"deliverables\":[\"relative/path.ext\"],\"acceptanceCriteria\":[\"...\"]}]}],\"risks\":[\"...\"],\"assumptions\":[\"...\"]}.",
          "Use 3-5 sections and 1-4 tasks per section. Every task must list concrete relative deliverable file paths. Keep descriptions concise."
        ].join("\n")
      },
      { fixed: true, text: `Project goal:\n${clip(project.goal, 4000)}` },
      { fixed: false, text: history ? `Recent conversation:\n${history}` : "" },
      { fixed: false, text: fileIndex ? `Imported files:\n${fileIndex}` : "" },
      { fixed: false, text: fileContext(project, null, null, compact ? 2500 : 5000) }
    ], budget);
  }

  function contextEnvelopeParts(project, task, section, compact = false) {
    return [
      { fixed: true, text: `Project goal:\n${clip(project.goal, 3000)}` },
      {
        fixed: true,
        text: section
          ? `Current section: ${section.title}\n${clip(section.objective, 900)}`
          : ""
      },
      {
        fixed: true,
        text: task
          ? `Current task: ${task.title}\n${clip(task.objective, 1200)}\nRequired deliverables: ${task.deliverables.join(", ")}\nAcceptance: ${(task.acceptanceCriteria || []).join("; ")}`
          : ""
      },
      { fixed: false, text: project.summary ? `Project summary: ${clip(project.summary, 1200)}` : "" },
      { fixed: false, text: projectChatUpdateContext(project) },
      { fixed: false, text: `Current plan:\n${projectOutline(project)}` },
      { fixed: false, text: checkpointNotes(project) ? `Checkpoints:\n${checkpointNotes(project)}` : "" },
      { fixed: false, text: fileContext(project, task, section, compact ? 3000 : 7500) }
    ];
  }

  function taskPrompt(project, task, section, compact = false) {
    const budget = compact ? Math.min(10000, settings.maxPromptChars) : settings.maxPromptChars;
    return buildBudgetedPrompt([
      {
        fixed: true,
        text: [
          BASE_JSON_RULES,
          "Complete this ONE stacked project task. Provide complete file contents (not diffs).",
          "PREFERRED OUTPUT FORMAT (cleanest for code & avoids JSON escaping errors):",
          "First line: {\"summary\":\"one concise sentence describing what was created/updated\"}",
          "Then for each deliverable file:",
          "<<<FILE path=\"relative/path.ext\" mime=\"text/plain\">>>",
          "...complete UTF-8 file content...",
          "<<<END_FILE>>>",
          "(Alternatively, a single JSON object {\"summary\":\"...\",\"changes\":[{\"path\":\"...\",\"mimeType\":\"text/plain\",\"content\":\"...\"}]} is also accepted.)"
        ].join("\n")
      },
      ...contextEnvelopeParts(project, task, section, compact)
    ], budget);
  }

  function reviewPrompt(project, section, cycle, compact = false) {
    const focus = [
      "completeness against acceptance criteria, missing pieces, and structural coherence",
      "correctness, edge cases, consistency, and cross-file integration",
      "clarity, accessibility, maintainability, and finish quality"
    ][cycle - 1] || "completeness and correctness";
    const budget = compact ? Math.min(10000, settings.maxPromptChars) : settings.maxPromptChars;
    return buildBudgetedPrompt([
      {
        fixed: true,
        text: [
          BASE_JSON_RULES,
          `Review section "${section.title}" (cycle ${cycle}). Focus on ${focus}.`,
          "Return EXACTLY ONE JSON object: {\"summary\":\"...\",\"issues\":[{\"severity\":\"high|medium|low\",\"path\":\"relative/path.ext\",\"issue\":\"...\",\"recommendation\":\"...\"}]}. Return an empty issues array [] if no actionable gaps exist."
        ].join("\n")
      },
      ...contextEnvelopeParts(project, null, section, compact)
    ], budget);
  }

  function improvementPrompt(project, section, review, compact = false) {
    const issueText = (review.issues || []).map((issue) =>
      `- ${issue.severity}: ${issue.path || "section"} — ${issue.issue}; recommended: ${issue.recommendation}`
    ).join("\n");
    const budget = compact ? Math.min(10000, settings.maxPromptChars) : settings.maxPromptChars;
    return buildBudgetedPrompt([
      {
        fixed: true,
        text: [
          BASE_JSON_RULES,
          "Resolve the review findings below using complete file contents.",
          "PREFERRED OUTPUT FORMAT:",
          "{\"summary\":\"concise improvement summary\"}",
          "<<<FILE path=\"relative/path.ext\" mime=\"text/plain\">>>",
          "...complete updated file content...",
          "<<<END_FILE>>>",
          "(Or JSON {\"summary\":\"...\",\"changes\":[...]})."
        ].join("\n")
      },
      { fixed: true, text: `Review findings:\n${issueText}` },
      ...contextEnvelopeParts(project, null, section, compact)
    ], budget);
  }

  function checkpointPrompt(project, section, compact = false) {
    const budget = compact ? Math.min(10000, settings.maxPromptChars) : settings.maxPromptChars;
    return buildBudgetedPrompt([
      {
        fixed: true,
        text: [
          BASE_JSON_RULES,
          `Run a checkpoint after section "${section.title}". Return EXACTLY ONE JSON object:`,
          "{\"summary\":\"...\",\"decisions\":[\"...\"],\"risks\":[\"...\"],\"addTasks\":[],\"addSections\":[]}.",
          "Use empty arrays unless a critical missing task is genuinely needed."
        ].join("\n")
      },
      ...contextEnvelopeParts(project, null, section, compact)
    ], budget);
  }

  function finalReviewPrompt(project, compact = false) {
    const budget = compact ? Math.min(10000, settings.maxPromptChars) : settings.maxPromptChars;
    return buildBudgetedPrompt([
      {
        fixed: true,
        text: [
          BASE_JSON_RULES,
          "Perform final project review against the goal. Return EXACTLY ONE JSON object:",
          "{\"summary\":\"...\",\"issues\":[{\"severity\":\"high|medium|low\",\"path\":\"relative/path.ext\",\"issue\":\"...\",\"recommendation\":\"...\"}]}. Return [] if ready."
        ].join("\n")
      },
      ...contextEnvelopeParts(project, null, null, compact)
    ], budget);
  }

  function finalPolishPrompt(project, review, compact = false) {
    const issues = review.issues.map((issue) =>
      `- ${issue.severity}: ${issue.path || "project"} — ${issue.issue}; ${issue.recommendation}`
    ).join("\n");
    const budget = compact ? Math.min(10000, settings.maxPromptChars) : settings.maxPromptChars;
    return buildBudgetedPrompt([
      {
        fixed: true,
        text: [
          BASE_JSON_RULES,
          "Apply final conservative polish for the findings below. Output {\"summary\":\"...\"} followed by <<<FILE path=\"...\">>> blocks (or JSON changes).",
          `Final findings:\n${issues}`
        ].join("\n")
      },
      ...contextEnvelopeParts(project, null, null, compact)
    ], budget);
  }

  function finalVerificationPrompt(project, priorIssues, compact = false) {
    const budget = compact ? Math.min(10000, settings.maxPromptChars) : settings.maxPromptChars;
    return buildBudgetedPrompt([
      {
        fixed: true,
        text: [
          BASE_JSON_RULES,
          "Perform final verification. Return EXACTLY ONE JSON object:",
          "{\"pass\":true|false,\"summary\":\"...\",\"issues\":[{\"severity\":\"high|medium|low\",\"path\":\"...\",\"issue\":\"...\",\"recommendation\":\"...\"}]}.",
          `Prior issues checked:\n${priorIssues.map((i) => `- ${i.path || "project"}: ${i.issue}`).join("\n") || "None."}`
        ].join("\n")
      },
      ...contextEnvelopeParts(project, null, null, compact)
    ], budget);
  }

  function stripWrapperNoise(raw) {
    let text = String(raw || "").trim();
    text = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    text = text.replace(/<think>[\s\S]*$/gi, "").trim();
    return text;
  }

  function repairJsonText(source) {
    let out = "";
    let inString = false;
    let escaped = false;
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      if (inString) {
        if (escaped) {
          out += ch;
          escaped = false;
        } else if (ch === "\\") {
          out += ch;
          escaped = true;
        } else if (ch === "\"") {
          out += ch;
          inString = false;
        } else if (ch === "\n") {
          out += "\\n";
        } else if (ch === "\r") {
          out += "\\r";
        } else if (ch === "\t") {
          out += "\\t";
        } else {
          out += ch;
        }
      } else {
        if (ch === "\"") inString = true;
        out += ch;
      }
    }
    return out.replace(/,\s*([}\]])/g, "$1");
  }

  function extractJsonObject(rawText) {
    const cleaned = stripWrapperNoise(rawText);
    if (!cleaned) {
      throw new WorkflowResponseError("The provider returned an empty response instead of workflow JSON.");
    }

    const candidates = [];
    const fencedMatches = [...cleaned.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
    fencedMatches.forEach((m) => candidates.push(m[1].trim()));
    candidates.push(cleaned);

    for (const source of candidates) {
      for (const variant of [source, repairJsonText(source)]) {
        try {
          const parsed = JSON.parse(variant);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
        } catch (_) {
          // Scan balanced braces below
        }

        let start = -1;
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let index = 0; index < variant.length; index += 1) {
          const ch = variant[index];
          if (inString) {
            if (escaped) escaped = false;
            else if (ch === "\\") escaped = true;
            else if (ch === "\"") inString = false;
            continue;
          }
          if (ch === "\"") inString = true;
          else if (ch === "{") {
            if (depth === 0) start = index;
            depth += 1;
          } else if (ch === "}") {
            depth -= 1;
            if (depth === 0 && start >= 0) {
              const slice = variant.slice(start, index + 1);
              try {
                const parsed = JSON.parse(slice);
                if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
              } catch (_) {
                start = -1;
              }
            }
          }
        }
      }
    }

    throw new WorkflowResponseError(
      `The provider response was not valid workflow JSON: ${clip(cleaned, 180)}`
    );
  }

  function parseFileBlocks(rawText) {
    const cleaned = stripWrapperNoise(rawText);
    const blocks = [];
    const regex = /<<<FILE\s+([^>]+)>>>\r?\n([\s\S]*?)<<<END_FILE>>>/g;
    let match;
    while ((match = regex.exec(cleaned)) !== null) {
      const attrText = match[1];
      const content = match[2].replace(/\r?\n$/, "");
      const pathMatch = attrText.match(/path\s*=\s*"([^"]+)"/i) || attrText.match(/path\s*=\s*'([^']+)'/i);
      const mimeMatch = attrText.match(/mime\s*=\s*"([^"]+)"/i) || attrText.match(/mime\s*=\s*'([^']+)'/i);
      if (pathMatch && pathMatch[1]) {
        blocks.push({
          path: pathMatch[1].trim(),
          mimeType: mimeMatch && mimeMatch[1] ? mimeMatch[1].trim() : "text/plain",
          content
        });
      }
    }
    return blocks;
  }

  function parseChangesResponse(rawText) {
    const fileBlocks = parseFileBlocks(rawText);
    const cleaned = stripWrapperNoise(rawText);
    let meta = {};
    try {
      const beforeBlocks = cleaned.split(/<<<FILE\s+/)[0].trim();
      meta = extractJsonObject(beforeBlocks || cleaned);
    } catch (_) {
      meta = { summary: clip(cleaned.split(/<<<FILE\s+/)[0].trim(), 400) || "Completed task deliverables." };
    }

    if (fileBlocks.length > 0) {
      return {
        summary: cleanText(meta.summary, 900, `${fileBlocks.length} file(s) generated.`),
        changes: fileBlocks
      };
    }

    const rawChanges = meta.changes || meta.updates || meta.artifacts ||
      (Array.isArray(meta.files) ? meta.files : null);
    if (Array.isArray(rawChanges)) {
      return {
        summary: cleanText(meta.summary, 900, `${rawChanges.length} file(s) updated.`),
        changes: rawChanges
      };
    }

    if (typeof meta.summary === "string" && meta.summary.trim()) {
      return {
        summary: cleanText(meta.summary, 900, "Completed."),
        changes: []
      };
    }

    throw new WorkflowResponseError("The response did not include any file blocks or structured changes.");
  }

  function slugPath(path) {
    return normalizeRelativePath(path);
  }

  function normalizeTask(raw, sectionId, index, usedIds) {
    const title = cleanText(raw && raw.title, 180, `Project task ${index + 1}`);
    const rawId = slugify(raw && raw.id, `task-${index + 1}`);
    let id = rawId;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${rawId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);
    let deliverables = safeArray(raw && raw.deliverables, 8).map((path) => slugPath(path));
    if (!deliverables.length) deliverables = [`deliverables/${slugify(title, id)}.md`];
    return {
      id,
      sectionId,
      title,
      objective: cleanText(raw && raw.objective, 1200, title),
      acceptanceCriteria: safeArray(raw && raw.acceptanceCriteria, 10),
      deliverables: Array.from(new Set(deliverables)),
      status: "pending",
      resultSummary: "",
      startedAt: 0,
      completedAt: 0
    };
  }

  function normalizeSection(raw, index, usedSectionIds, usedTaskIds) {
    const title = cleanText(raw && raw.title, 180, `Project section ${index + 1}`);
    const rawId = slugify(raw && raw.id, `section-${index + 1}`);
    let id = rawId;
    let suffix = 2;
    while (usedSectionIds.has(id)) {
      id = `${rawId}-${suffix}`;
      suffix += 1;
    }
    usedSectionIds.add(id);
    const rawTasks = Array.isArray(raw && raw.tasks) ? raw.tasks.slice(0, MAX_PLAN_TASKS) : [];
    const tasks = rawTasks.map((task, taskIndex) => normalizeTask(task, id, taskIndex, usedTaskIds));
    if (!tasks.length) {
      tasks.push(normalizeTask({
        title: `Deliver ${title}`,
        objective: cleanText(raw && raw.objective, 1200, title),
        deliverables: [`deliverables/${slugify(title, id)}.md`]
      }, id, 0, usedTaskIds));
    }
    return {
      id,
      title,
      objective: cleanText(raw && raw.objective, 1600, title),
      acceptanceCriteria: safeArray(raw && raw.acceptanceCriteria, 12),
      tasks,
      status: "pending",
      reviewCycles: [],
      pendingReview: null,
      checkpointSummary: ""
    };
  }

  function normalizePlan(data, project) {
    if (!data || !Array.isArray(data.sections) || !data.sections.length) {
      throw new WorkflowResponseError("The model returned no project sections.");
    }
    const usedSectionIds = new Set();
    const usedTaskIds = new Set();
    const sections = data.sections.slice(0, MAX_PLAN_SECTIONS).map((section, index) =>
      normalizeSection(section, index, usedSectionIds, usedTaskIds)
    );
    if (sections.reduce((count, section) => count + section.tasks.length, 0) > MAX_PLAN_TASKS) {
      throw new WorkflowResponseError(`The proposed plan exceeds the ${MAX_PLAN_TASKS}-task limit.`);
    }
    project.title = cleanText(data.title, 100, project.title || slugify(project.goal, "Project"));
    project.summary = cleanText(data.summary, 4000, project.goal);
    project.goals = Array.isArray(data.goals) ? data.goals.slice(0, 12).map((goal, index) => ({
      title: cleanText(goal && goal.title, 180, `Goal ${index + 1}`),
      successCriteria: safeArray(goal && goal.successCriteria, 10)
    })) : [];
    project.risks = safeArray(data.risks, 16);
    project.assumptions = safeArray(data.assumptions, 16);
    project.sections = sections;
    project.approved = settings.autoApprove !== false;
    project.status = project.approved ? "running" : "awaiting_approval";
    project.currentStage = project.approved ? "Starting planned work" : "Awaiting plan approval";
  }

  function ensureCanContinue() {
    if (destroyed || pauseRequested) throw new PauseRequestedError("Project paused at a request boundary.");
  }

  function parseCooldownFromHeadersAndBody(headers, message, consecutiveRateLimits) {
    if (headers && typeof headers.get === "function") {
      const retryAfter = headers.get("retry-after");
      if (retryAfter) {
        const seconds = Number(retryAfter);
        if (Number.isFinite(seconds) && seconds > 0) {
          return Math.min(MAX_KEY_COOLDOWN_MS, Math.ceil(seconds * 1000) + 1000);
        }
        const dateMs = Date.parse(retryAfter) - Date.now();
        if (Number.isFinite(dateMs) && dateMs > 0) {
          return Math.min(MAX_KEY_COOLDOWN_MS, Math.ceil(dateMs) + 1000);
        }
      }
      const resetReq = headers.get("x-ratelimit-reset-requests") || headers.get("x-ratelimit-reset-tokens");
      if (resetReq) {
        const minMatch = resetReq.match(/(\d+(?:\.\d+)?)m/);
        const secMatch = resetReq.match(/(\d+(?:\.\d+)?)s/);
        const msMatch = resetReq.match(/(\d+(?:\.\d+)?)ms/);
        const total = (minMatch ? Number(minMatch[1]) * 60000 : 0) +
          (secMatch ? Number(secMatch[1]) * 1000 : 0) +
          (msMatch ? Number(msMatch[1]) : 0);
        if (total > 0) return Math.min(MAX_KEY_COOLDOWN_MS, Math.ceil(total) + 1000);
      }
    }

    const bodyMatch = String(message || "").match(/(?:retry|try again|wait)\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*(ms|millisecond|s|sec|second|m|min|minute)/i);
    if (bodyMatch) {
      const val = Number(bodyMatch[1]);
      const unit = bodyMatch[2].toLowerCase();
      const mult = unit.startsWith("ms") ? 1 : unit.startsWith("m") ? 60000 : 1000;
      return Math.min(MAX_KEY_COOLDOWN_MS, Math.ceil(val * mult) + 1000);
    }

    return Math.min(MAX_KEY_COOLDOWN_MS, MIN_KEY_COOLDOWN_MS * (2 ** Math.min(4, consecutiveRateLimits || 0)));
  }

  function classifyDirectHttpFailure(status, bodyText, headers, keyObj) {
    const cleanBody = redactSecrets(bodyText).slice(0, 320);
    const lower = cleanBody.toLowerCase();

    const isInvalidKey = status === 401 || status === 403 ||
      (status === 400 && /api[_\s-]*key|invalid.*key|key.*expired|permission_denied|unauthenticated/i.test(lower));
    if (isInvalidKey) {
      return {
        kind: "key_invalid",
        message: `HTTP ${status}: ${cleanBody || "Invalid or unauthorized API key."}`
      };
    }

    const isExhausted = status === 402 ||
      /insufficient[_\s-]*(?:quota|credits|balance)|billing|exceeded your current quota|free[\s-]*tier.{0,80}(?:not available|unavailable)/i.test(lower);
    if (isExhausted) {
      return {
        kind: "key_exhausted",
        message: `HTTP ${status}: ${cleanBody || "Key quota or credits exhausted."}`
      };
    }

    if (status === 413 || /context[_\s-]*length|token[_\s-]*limit|request too large|too many tokens|maximum context/i.test(lower)) {
      return {
        kind: "payload_too_large",
        message: `HTTP ${status}: ${cleanBody || "Prompt exceeded model token limit."}`
      };
    }

    if (status === 404 || (status === 400 && /model.*not found|does not exist|unsupported model/i.test(lower))) {
      return {
        kind: "fatal_model",
        message: `HTTP ${status}: ${cleanBody || "Model ID is invalid or unsupported by this provider."}`
      };
    }

    if (status === 429 || status === 503 || /rate[_\s-]*limit|resource[_\s-]*exhausted|too many requests|overloaded|high demand|capacity/i.test(lower)) {
      return {
        kind: "key_cooling",
        cooldownMs: parseCooldownFromHeadersAndBody(headers, cleanBody, keyObj.consecutiveRateLimits),
        message: `HTTP ${status}: ${cleanBody || "Rate limited or temporarily overloaded."}`
      };
    }

    if ([408, 500, 502, 504].includes(status)) {
      return {
        kind: "transient",
        message: `HTTP ${status}: ${cleanBody || "Temporary provider server error."}`
      };
    }

    return {
      kind: "fatal",
      message: `HTTP ${status}: ${cleanBody || "Provider rejected the request."}`
    };
  }

  async function selectLinearDirectKey(project, provider) {
    const keys = getKeysForProvider(provider.id);
    if (!keys.length) {
      throw new KeyPoolFatalError(`No API keys configured for ${provider.name}. Open "API keys" to add at least one key.`);
    }

    const usable = keys.filter((k) => k.status !== "invalid" && k.status !== "exhausted");
    if (!usable.length) {
      throw new KeyPoolFatalError(
        `All ${keys.length} key(s) for ${provider.name} are marked invalid or quota-exhausted. Open "API keys" to inspect or reset them.`
      );
    }

    let ready = usable.filter((k) => k.status === "ready");
    if (!ready.length) {
      const soonest = usable.reduce((min, k) => (k.cooldownUntil < min.cooldownUntil ? k : min), usable[0]);
      const waitMs = Math.max(1000, soonest.cooldownUntil - Date.now());
      project.retryState = {
        ...project.retryState,
        nextRetryAt: Date.now() + waitMs,
        lastError: `All ${usable.length} active key(s) are cooling down.`
      };
      await saveProject(project);
      await publishProjectUpdate(
        project,
        `All ${usable.length} active key(s) cooling down. Waiting ${formatDelay(waitMs)} for ${soonest.label}…`
      );
      await waitForRetry(waitMs);
      project.retryState.nextRetryAt = 0;
      soonest.status = "ready";
      soonest.cooldownUntil = 0;
      ready = [soonest];
    }

    const cursor = Number(keyRotationCursors[provider.id] || 0);
    const chosen = ready[cursor % ready.length];
    keyRotationCursors[provider.id] = (cursor + 1) % ready.length;
    await saveMeta("keyRotationCursors", keyRotationCursors).catch(() => {});
    return chosen;
  }

  async function executeDirectProviderRequest(provider, model, keyObj, promptText) {
    const controller = new AbortController();
    activeFetchController = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), DIRECT_REQUEST_TIMEOUT_MS);

    try {
      if (provider.kind === "gemini") {
        const url = `${provider.endpoint}/models/${encodeURIComponent(model.id)}:generateContent`;
        const response = await fetch(url, {
          method: "POST",
          mode: "cors",
          credentials: "omit",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": keyObj.secret
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: promptText }] }],
            generationConfig: { temperature: 0.25 }
          }),
          signal: controller.signal
        });
        const rawText = await response.text();
        if (!response.ok) {
          throw { isDirectHttpError: true, status: response.status, body: rawText, headers: response.headers };
        }
        const json = JSON.parse(rawText);
        const parts = json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts;
        if (!Array.isArray(parts)) throw new Error("Gemini returned no content parts.");
        const nonThought = parts.filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("");
        const text = nonThought.trim()
          ? nonThought
          : parts.filter((p) => typeof p.text === "string").map((p) => p.text).join("");
        if (!text.trim()) throw new Error("Gemini returned an empty text response.");
        return text;
      }

      const endpoint = provider.endpoint || customEndpointUrl;
      if (!endpoint || !/^https?:\/\//i.test(endpoint)) {
        throw new KeyPoolFatalError("Custom OpenAI-compatible provider is missing a valid http(s) endpoint URL. Set it in API keys.");
      }

      const response = await fetch(endpoint, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${keyObj.secret}`
        },
        body: JSON.stringify({
          model: model.id,
          messages: [{ role: "user", content: promptText }],
          temperature: 0.25
        }),
        signal: controller.signal
      });
      const rawText = await response.text();
      if (!response.ok) {
        throw { isDirectHttpError: true, status: response.status, body: rawText, headers: response.headers };
      }
      const json = JSON.parse(rawText);
      const choice = json && json.choices && json.choices[0] && json.choices[0].message;
      let text = "";
      if (choice && typeof choice.content === "string") {
        text = choice.content;
      } else if (choice && Array.isArray(choice.content)) {
        text = choice.content.map((part) => part && part.text || "").join("");
      }
      if (!text.trim()) throw new Error(`${provider.name} returned an empty message.`);
      return text;
    } catch (error) {
      if (controller.signal.aborted) {
        if (pauseRequested || destroyed) throw new PauseRequestedError("Request aborted by user.");
        throw new Error(`${provider.name} request timed out after ${Math.round(DIRECT_REQUEST_TIMEOUT_MS / 1000)}s.`);
      }
      throw error;
    } finally {
      window.clearTimeout(timeoutId);
      if (activeFetchController === controller) activeFetchController = null;
    }
  }

  async function callDirectProviderWithPool(project, provider, model, buildPromptFn, logEntry) {
    let transientRetries = 0;
    let compactMode = false;

    while (true) {
      ensureCanContinue();
      const keyObj = await selectLinearDirectKey(project, provider);
      logEntry.keyLabel = `${keyObj.label} (${maskSecret(keyObj.secret)})`;

      const promptText = buildPromptFn(compactMode);
      try {
        const text = await executeDirectProviderRequest(provider, model, keyObj, promptText);
        keyObj.status = "ready";
        keyObj.cooldownUntil = 0;
        keyObj.consecutiveRateLimits = 0;
        keyObj.lastError = "";
        keyObj.successCount = (keyObj.successCount || 0) + 1;
        keyObj.lastUsedAt = Date.now();
        await saveMeta("directKeys", directKeys);
        return text;
      } catch (error) {
        if (error instanceof PauseRequestedError || error instanceof KeyPoolFatalError) {
          throw error;
        }

        if (error && error.isDirectHttpError) {
          const failure = classifyDirectHttpFailure(error.status, error.body, error.headers, keyObj);

          if (failure.kind === "payload_too_large") {
            if (!compactMode) {
              compactMode = true;
              await publishProjectUpdate(project, `${failure.message} Retrying with compact prompt context…`);
              continue;
            }
            throw new PayloadTooLargeError(failure.message);
          }

          if (failure.kind === "fatal_model" || failure.kind === "fatal") {
            throw new KeyPoolFatalError(failure.message);
          }

          keyObj.errorCount = (keyObj.errorCount || 0) + 1;
          keyObj.lastError = failure.message;
          keyObj.lastUsedAt = Date.now();

          if (failure.kind === "key_invalid") {
            keyObj.status = "invalid";
            keyObj.cooldownUntil = 0;
            await saveMeta("directKeys", directKeys);
            await publishProjectUpdate(project, `${keyObj.label} marked invalid (${failure.message}). Rotating to next key…`);
            await waitForRetry(500);
            continue;
          }

          if (failure.kind === "key_exhausted") {
            keyObj.status = "exhausted";
            keyObj.cooldownUntil = 0;
            await saveMeta("directKeys", directKeys);
            await publishProjectUpdate(project, `${keyObj.label} quota exhausted (${failure.message}). Rotating to next key…`);
            await waitForRetry(500);
            continue;
          }

          if (failure.kind === "key_cooling") {
            keyObj.status = "cooling";
            keyObj.cooldownUntil = Date.now() + failure.cooldownMs;
            keyObj.consecutiveRateLimits = (keyObj.consecutiveRateLimits || 0) + 1;
            await saveMeta("directKeys", directKeys);
            await publishProjectUpdate(
              project,
              `${keyObj.label} rate-limited (${formatDelay(failure.cooldownMs)} cooldown). Switching to next ready key…`
            );
            await waitForRetry(600);
            continue;
          }

          // transient 5xx / 408
          transientRetries += 1;
          await saveMeta("directKeys", directKeys);
          if (transientRetries > 5) {
            throw new ProviderRetryExhaustedError(`${failure.message} persisted after ${transientRetries} retries.`);
          }
          const delayMs = Math.min(30000, 3000 * transientRetries);
          await publishProjectUpdate(project, `${failure.message}. Retrying in ${formatDelay(delayMs)}…`);
          await waitForRetry(delayMs);
          continue;
        }

        // Network error or timeout
        const msg = redactSecrets(error && error.message || String(error));
        const isNetwork = /failed to fetch|networkerror|load failed|timed out|econnreset|etimedout|fetch/i.test(msg);
        if (isNetwork) {
          transientRetries += 1;
          keyObj.errorCount = (keyObj.errorCount || 0) + 1;
          keyObj.lastError = msg;
          await saveMeta("directKeys", directKeys);
          if (transientRetries > 5) {
            throw new ProviderRetryExhaustedError(`Network/timeout failure persisted: ${msg}`);
          }
          const delayMs = Math.min(30000, 4000 * transientRetries);
          await publishProjectUpdate(project, `Network error (${msg}). Retrying in ${formatDelay(delayMs)}…`);
          await waitForRetry(delayMs);
          continue;
        }

        throw error;
      }
    }
  }

  function isPluginKeyFailoverError(error) {
    const status = Number(error && (error.status || error.statusCode));
    const message = String(error && error.message || error || "");
    return [400, 401, 402, 403, 429].includes(status) ||
      /\b(?:HTTP\s*)?(?:400|401|402|403|429)\b|unauthori[sz]ed|forbidden|invalid (?:api )?key|api[_\s-]*key|insufficient|credit|quota|billing|resource[_\s-]*exhausted|permission denied|access denied/i.test(message);
  }

  function classifyInstalledPluginError(error) {
    const message = redactSecrets(error && error.message || String(error || ""));
    const lower = message.toLowerCase();
    const statusMatch = message.match(/\b(?:HTTP(?:\/\d(?:\.\d)?)?\s*|failed\s*\(|["']?(?:status|code)["']?\s*[:=]\s*)((?:4|5)\d{2})\b/i);
    const status = Number(error && (error.status || error.statusCode)) || (statusMatch ? Number(statusMatch[1]) : 0);

    if (status === 413 || /context[_\s-]*length|token[_\s-]*limit|request too large|too many tokens/i.test(lower)) {
      return { retryable: false, payloadTooLarge: true, label: "Prompt too large", message };
    }
    if (/failed to fetch|networkerror|load failed|econnreset|etimedout|socket|offline/i.test(lower)) {
      return { retryable: true, label: "Network error", message };
    }
    const retryable = [408, 429, 500, 502, 503, 504].includes(status) ||
      /all keys are cooling down|resource[_\s-]*exhausted|rate[\s-]*limit|too many requests|quota|timed?\s*out|timeout|high demand|overloaded|capacity|unavailable/i.test(lower);
    return {
      retryable,
      payloadTooLarge: false,
      label: retryable ? "Temporary provider limit/error" : "Provider error",
      message
    };
  }

  async function waitForInstalledProviderIdle(provider) {
    const deadline = Date.now() + 60000;
    while (provider.instance && provider.instance.pendingChatBarRequestId) {
      ensureCanContinue();
      if (Date.now() > deadline) {
        throw new Error(`${provider.name} is still busy with another chat request.`);
      }
      await sleepMs(400);
    }
  }

  function getProviderKeyAttemptLimit(provider) {
    const getKeyCount = provider.instance && provider.instance.getChatBarKeyCount;
    if (typeof getKeyCount !== "function") return 1;
    try {
      const count = getKeyCount.call(provider.instance);
      return Number.isSafeInteger(count) && count > 1 ? count : 1;
    } catch (_) {
      return 1;
    }
  }

  function extractPluginOutputText(result) {
    if (typeof result === "string") return result;
    if (!result || typeof result !== "object") return "";
    if (result.error) throw new Error(String(result.error));
    if (Array.isArray(result.files) && result.files.length) {
      throw new Error("Provider returned a ZIP instead of workflow text.");
    }
    return [result.output, result.text, result.content, result.message]
      .find((val) => typeof val === "string" && val.trim()) || "";
  }

  async function callInstalledPluginWithPool(project, provider, model, buildPromptFn, logEntry) {
    let compactMode = false;
    let retryCount = 0;
    const retryStartedAt = Date.now();

    while (true) {
      ensureCanContinue();
      await waitForInstalledProviderIdle(provider);
      const attemptLimit = getProviderKeyAttemptLimit(provider);
      let attempts = 1;
      let lastKeyError = null;

      while (true) {
        ensureCanContinue();
        const promptText = buildPromptFn(compactMode);
        const request = {
          requestId: makeId("pm-req"),
          input: promptText,
          pluginReferences: [],
          modelId: model.id
        };
        if (provider.id === "google-ai-studio-rotator") {
          request.projectModeStructuredJson = true;
        }
        logEntry.keyLabel = `${provider.name} (key attempt ${attempts}/${attemptLimit})`;

        try {
          const rawPromise = Promise.resolve(provider.instance.onChatBarSubmit(request));
          const timeoutPromise = new Promise((_, reject) =>
            window.setTimeout(() => reject(new Error(`${provider.name} timed out after ${Math.round(PLUGIN_PROVIDER_TIMEOUT_MS / 1000)}s.`)), PLUGIN_PROVIDER_TIMEOUT_MS)
          );
          const result = await Promise.race([rawPromise, timeoutPromise]);
          const text = extractPluginOutputText(result);
          if (!text.trim()) throw new WorkflowResponseError(`${provider.name} returned an empty response.`);
          return text;
        } catch (error) {
          if (error instanceof WorkflowResponseError) throw error;
          if (isPluginKeyFailoverError(error)) {
            lastKeyError = error;
          } else if (lastKeyError && /all keys are cooling down|no api keys are loaded/i.test(String(error && error.message || error))) {
            throw lastKeyError;
          } else {
            const classified = classifyInstalledPluginError(error);
            if (classified.payloadTooLarge && !compactMode) {
              compactMode = true;
              break;
            }
            if (!classified.retryable) throw error;
          }

          if (attempts < attemptLimit && isPluginKeyFailoverError(error)) {
            attempts += 1;
            await publishProjectUpdate(project, `${provider.name}: trying next key (${attempts}/${attemptLimit})…`);
            await waitForRetry(800);
            continue;
          }

          const classified = classifyInstalledPluginError(error);
          if (!classified.retryable) throw error;
          const elapsed = Date.now() - retryStartedAt;
          if (retryCount >= RATE_LIMIT_RETRY_LIMIT || elapsed >= RATE_LIMIT_RETRY_WINDOW_MS) {
            throw new ProviderRetryExhaustedError(`${classified.label} persisted (${classified.message}).`);
          }
          retryCount += 1;
          const totalFactor = (RATE_LIMIT_BACKOFF_FACTOR ** RATE_LIMIT_RETRY_LIMIT - 1) / (RATE_LIMIT_BACKOFF_FACTOR - 1);
          const firstDelay = RATE_LIMIT_RETRY_WINDOW_MS / totalFactor;
          const delayMs = Math.min(Math.ceil(firstDelay * (RATE_LIMIT_BACKOFF_FACTOR ** (retryCount - 1))), RATE_LIMIT_RETRY_WINDOW_MS - elapsed);
          project.retryState = {
            ...project.retryState,
            retryCount,
            nextRetryAt: Date.now() + delayMs,
            lastError: classified.message
          };
          logEntry.retryCount = retryCount;
          await saveProject(project);
          await publishProjectUpdate(project, `${classified.label}: ${classified.message}. Retrying ${retryCount}/${RATE_LIMIT_RETRY_LIMIT} in ${formatDelay(delayMs)}…`);
          await waitForRetry(delayMs);
          project.retryState.nextRetryAt = 0;
          break;
        }
      }
    }
  }

  function resolveProjectProvider(project) {
    const catalog = getProviderCatalog();
    const provider = catalog.find((item) => item.id === project.providerId);
    if (!provider) {
      throw new Error("The selected provider is unavailable. Open Choose service and model to pick one.");
    }
    let model = provider.models.find((item) => item.id === project.modelId);
    if (!model && provider.isDirect && project.modelId) {
      model = { id: project.modelId, name: project.modelId, category: "Custom" };
    }
    if (!model) {
      throw new Error("The selected model is no longer available. Pick a valid model first.");
    }
    return { provider, model };
  }

  async function callModelStep(project, label, promptBuilder, parserFn) {
    ensureCanContinue();
    if (requestInFlight) {
      throw new Error("A provider request is already active; Project Mode enforces single-flight linearity.");
    }
    const resumeRetry = project.retryState && project.retryState.label === label;
    if (!resumeRetry && project.stepLimit !== -1 && project.stepsUsed >= project.stepLimit) {
      throw new StepLimitError("The current step allowance has been reached.");
    }

    // Enforce pacing cooldown between sequential requests
    if (lastRequestCompletedAt > 0 && settings.requestDelayMs > 0) {
      const elapsedSinceLast = Date.now() - lastRequestCompletedAt;
      if (elapsedSinceLast < settings.requestDelayMs) {
        await waitForRetry(settings.requestDelayMs - elapsedSinceLast);
      }
    }

    const { provider, model } = resolveProjectProvider(project);
    project.providerName = provider.name;
    project.modelName = model.name;
    if (!resumeRetry) project.stepsUsed += 1;
    project.currentStage = label;
    project.status = "running";

    const retryState = resumeRetry
      ? project.retryState
      : { label, startedAt: Date.now(), retryCount: 0, nextRetryAt: 0, formatRepairCount: 0 };
    project.retryState = retryState;

    project.requestLog = Array.isArray(project.requestLog) ? project.requestLog : [];
    let logEntry = retryState.logEntryId
      ? project.requestLog.find((entry) => entry.id === retryState.logEntryId)
      : null;
    if (!logEntry) {
      logEntry = {
        id: makeId("request"),
        label: clip(label, 120),
        startedAt: Date.now(),
        status: "in_progress",
        retryCount: retryState.retryCount || 0,
        keyLabel: ""
      };
      retryState.logEntryId = logEntry.id;
      project.requestLog.push(logEntry);
      project.requestLog = project.requestLog.slice(-200);
    }
    logEntry.status = "in_progress";
    logEntry.completedAt = 0;
    delete logEntry.error;
    await saveProject(project);

    let formatRepairCount = Number.isInteger(retryState.formatRepairCount) ? retryState.formatRepairCount : 0;
    requestInFlight = true;
    providerRequestStartedAt = Date.now();
    startProgressHeartbeat(project);
    render();

    try {
      await publishProjectUpdate(project, `Executing stack step: ${label}.`);

      while (true) {
        ensureCanContinue();
        await flushPendingChatAttachments(project);

        const buildPrompt = (compactMode) => {
          const base = typeof promptBuilder === "function" ? promptBuilder(compactMode) : String(promptBuilder);
          if (!formatRepairCount) return base;
          return `${base}\n\nIMPORTANT FORMAT REPAIR (${formatRepairCount}/${WORKFLOW_FORMAT_RETRY_LIMIT}): Your previous response could not be parsed. Follow the exact requested output format with no extra commentary or unescaped syntax.`;
        };

        const rawOutput = provider.isDirect
          ? await callDirectProviderWithPool(project, provider, model, buildPrompt, logEntry)
          : await callInstalledPluginWithPool(project, provider, model, buildPrompt, logEntry);

        try {
          const parsed = parserFn ? parserFn(rawOutput) : extractJsonObject(rawOutput);
          logEntry.status = "completed";
          logEntry.completedAt = Date.now();
          project.lastError = "";
          project.retryState = null;
          await saveProject(project);
          return parsed;
        } catch (error) {
          if (!(error instanceof WorkflowResponseError)) throw error;
          if (formatRepairCount >= WORKFLOW_FORMAT_RETRY_LIMIT) {
            throw new WorkflowResponseError(
              `The model could not produce valid output after ${WORKFLOW_FORMAT_RETRY_LIMIT} format retries: ${error.message}`
            );
          }
          formatRepairCount += 1;
          retryState.formatRepairCount = formatRepairCount;
          await saveProject(project);
          await publishProjectUpdate(project, `Output format needs repair; retrying (${formatRepairCount}/${WORKFLOW_FORMAT_RETRY_LIMIT})…`);
        }
      }
    } catch (error) {
      logEntry.status = error instanceof PauseRequestedError ? "interrupted" : "failed";
      logEntry.completedAt = Date.now();
      logEntry.error = clip(error && error.message || "Request failed.", 700);
      project.lastError = logEntry.error;
      if (!(error instanceof PauseRequestedError) && !(error instanceof ProviderRetryExhaustedError)) {
        retryState.formatRepairCount = 0;
      }
      await saveProject(project);
      throw error;
    } finally {
      requestInFlight = false;
      lastRequestCompletedAt = Date.now();
      stopProgressHeartbeat();
      refreshProjectProgressMessage(project, false).catch((err) => console.error(err));
      render();
    }
  }

  function normalizeChanges(data) {
    if (!data || !Array.isArray(data.changes)) {
      throw new WorkflowResponseError("The response did not contain file changes.");
    }
    if (data.changes.length > MAX_GENERATED_FILES_PER_STEP) {
      throw new WorkflowResponseError(`More than ${MAX_GENERATED_FILES_PER_STEP} file changes in one task.`);
    }
    const seen = new Set();
    return data.changes.map((change) => {
      if (!change || typeof change.content !== "string") {
        throw new WorkflowResponseError("A generated file is missing UTF-8 content.");
      }
      const path = normalizeRelativePath(change.path);
      const pathKey = path.toLowerCase();
      if (seen.has(pathKey)) throw new WorkflowResponseError(`Duplicate path in response: ${path}`);
      seen.add(pathKey);
      const size = new Blob([change.content]).size;
      if (size > MAX_GENERATED_FILE_BYTES) {
        throw new WorkflowResponseError(`${path} exceeds the 2 MB generated-file limit.`);
      }
      const suppliedMime = typeof change.mimeType === "string" ? change.mimeType.trim() : "";
      const mimeType = suppliedMime && /^[\w.+-]+\/[\w.+-]+(?:;[\w=.+-]+)?$/.test(suppliedMime)
        ? suppliedMime.slice(0, 100)
        : "text/plain";
      return { path, mimeType, content: change.content };
    });
  }

  function applyChanges(project, section, data, allowEmpty, fallbackTask) {
    const changes = normalizeChanges(data);
    if (!changes.length && !allowEmpty) {
      // Synthesize deliverable note instead of crashing if the model only returned a valid summary
      if (fallbackTask && fallbackTask.deliverables && fallbackTask.deliverables.length && data.summary) {
        const fallbackPath = normalizeRelativePath(fallbackTask.deliverables[0]);
        upsertArtifact(project, {
          path: fallbackPath,
          mimeType: "text/markdown",
          content: `# ${fallbackTask.title}\n\n${data.summary}\n`,
          blob: null,
          source: "generated",
          sectionId: section ? section.id : "project-polish",
          updatedAt: Date.now()
        });
        return 1;
      }
      throw new WorkflowResponseError("No file updates returned for this task.");
    }
    changes.forEach((change) => {
      upsertArtifact(project, {
        path: change.path,
        mimeType: change.mimeType,
        content: change.content,
        blob: null,
        source: "generated",
        sectionId: section ? section.id : "project-polish",
        updatedAt: Date.now()
      });
    });
    return changes.length;
  }

  function normalizeIssues(rawIssues) {
    if (!Array.isArray(rawIssues)) return [];
    return rawIssues.slice(0, 16).map((item) => {
      let path = "";
      if (typeof item.path === "string" && item.path.trim()) {
        try {
          path = normalizeRelativePath(item.path);
        } catch (_) {
          path = "";
        }
      }
      const severity = ["high", "medium", "low"].includes(String(item.severity).toLowerCase())
        ? String(item.severity).toLowerCase()
        : "medium";
      return {
        severity,
        path,
        issue: cleanText(item.issue, 700, "Unspecified review finding"),
        recommendation: cleanText(item.recommendation, 700, "Review and address the finding")
      };
    });
  }

  async function generatePlan(project) {
    project.status = "planning";
    project.currentStage = "Creating the project plan";
    project.lastError = "";
    await saveProject(project);
    await callModelStep(
      project,
      "Create project plan",
      (compact) => planPrompt(project, compact),
      (raw) => {
        const plan = extractJsonObject(raw);
        normalizePlan(plan, project);
        return plan;
      }
    );
    await saveProject(project);
    const sectionOutline = project.sections
      .slice(0, 8)
      .map((section) => `- ${section.title} (${section.tasks.length} tasks)`)
      .join("\n");
    await publishProjectUpdate(
      project,
      `Plan ready: ${project.sections.length} sections, ${totalTaskCount(project)} stacked tasks.\n${sectionOutline}`
    );
  }

  async function completeTask(project, section, task) {
    task.status = "in_progress";
    task.startedAt = task.startedAt || Date.now();
    section.status = "working";
    project.currentStage = task.title;
    await saveProject(project);

    const result = await callModelStep(
      project,
      `Task: ${task.title}`,
      (compact) => taskPrompt(project, task, section, compact),
      (raw) => parseChangesResponse(raw)
    );
    const changeCount = applyChanges(project, section, result, false, task);
    task.status = "completed";
    task.resultSummary = cleanText(result.summary, 900, `${changeCount} project file(s) updated.`);
    task.completedAt = Date.now();
    await saveProject(project);
    await publishProjectUpdate(project, `Completed "${task.title}": ${task.resultSummary}`);
  }

  async function runReviewCycles(project, section) {
    const targetCycles = Math.max(0, Math.min(3, Number(settings.reviewCycles ?? 1)));
    section.reviewCycles = Array.isArray(section.reviewCycles) ? section.reviewCycles : [];
    while (section.reviewCycles.length < targetCycles) {
      ensureCanContinue();
      section.status = "reviewing";
      const cycle = section.reviewCycles.length + 1;
      let pending = section.pendingReview;
      if (!pending || pending.cycle !== cycle) {
        const reviewData = await callModelStep(
          project,
          `Review ${section.title} · ${cycle}/${targetCycles}`,
          (compact) => reviewPrompt(project, section, cycle, compact),
          (raw) => extractJsonObject(raw)
        );
        pending = {
          cycle,
          summary: cleanText(reviewData.summary, 900, "Review completed."),
          issues: normalizeIssues(reviewData.issues),
          createdAt: Date.now()
        };
        section.pendingReview = pending;
        await saveProject(project);
      }

      if (pending.issues.length === 0) {
        section.reviewCycles.push({
          cycle,
          reviewSummary: pending.summary,
          issueCount: 0,
          improvementSummary: "No issues found; skipped improvement request.",
          changedFiles: 0,
          at: Date.now()
        });
        section.pendingReview = null;
        await saveProject(project);
        break;
      }

      ensureCanContinue();
      const improved = await callModelStep(
        project,
        `Improve ${section.title} · ${cycle}/${targetCycles}`,
        (compact) => improvementPrompt(project, section, pending, compact),
        (raw) => parseChangesResponse(raw)
      );
      const changed = applyChanges(project, section, improved, true, null);
      section.reviewCycles.push({
        cycle,
        reviewSummary: pending.summary,
        issueCount: pending.issues.length,
        improvementSummary: cleanText(improved.summary, 900, changed ? `${changed} file(s) updated.` : "No changes required."),
        changedFiles: changed,
        at: Date.now()
      });
      section.pendingReview = null;
      await saveProject(project);
    }
  }

  function existingTaskFingerprints(project) {
    const fingerprints = new Set();
    (project.sections || []).forEach((section) => {
      (section.tasks || []).forEach((task) => {
        fingerprints.add(`${section.id}|${task.title.toLowerCase()}|${task.deliverables.join("|").toLowerCase()}`);
      });
    });
    return fingerprints;
  }

  function addDynamicTask(project, raw, section, usedIds, fingerprints) {
    if (!raw || totalTaskCount(project) >= MAX_DYNAMIC_TASKS) return false;
    const task = normalizeTask(raw, section.id, section.tasks.length, usedIds);
    const fingerprint = `${section.id}|${task.title.toLowerCase()}|${task.deliverables.join("|").toLowerCase()}`;
    if (fingerprints.has(fingerprint)) return false;
    fingerprints.add(fingerprint);
    section.tasks.push(task);
    section.status = "pending";
    section.reviewCycles = [];
    section.pendingReview = null;
    return true;
  }

  function normalizeCheckpointAdditions(project, data, currentSection) {
    const usedTaskIds = new Set();
    const usedSectionIds = new Set((project.sections || []).map((section) => section.id));
    (project.sections || []).forEach((section) => (section.tasks || []).forEach((task) => usedTaskIds.add(task.id)));
    const fingerprints = existingTaskFingerprints(project);
    const addedSections = [];
    const addedTasks = [];
    const newSections = Array.isArray(data.addSections) ? data.addSections.slice(0, 4) : [];
    newSections.forEach((rawSection, index) => {
      if (project.sections.length >= MAX_PLAN_SECTIONS) return;
      const section = normalizeSection(rawSection, project.sections.length + index, usedSectionIds, usedTaskIds);
      project.sections.push(section);
      addedSections.push(section.id);
      section.tasks.forEach((task) => addedTasks.push(task.id));
      section.tasks.forEach((task) => fingerprints.add(`${section.id}|${task.title.toLowerCase()}|${task.deliverables.join("|").toLowerCase()}`));
    });

    const tasksToAdd = Array.isArray(data.addTasks) ? data.addTasks.slice(0, 12) : [];
    tasksToAdd.forEach((rawTask) => {
      const target = project.sections.find((section) => section.id === rawTask.sectionId) || currentSection;
      if (addDynamicTask(project, rawTask, target, usedTaskIds, fingerprints)) {
        addedTasks.push(target.tasks[target.tasks.length - 1].id);
      }
    });
    return { addedSections, addedTasks };
  }

  async function runCheckpoint(project, section) {
    section.status = "checkpoint";
    const result = await callModelStep(
      project,
      `Checkpoint: ${section.title}`,
      (compact) => checkpointPrompt(project, section, compact),
      (raw) => extractJsonObject(raw)
    );
    const additions = normalizeCheckpointAdditions(project, result, section);
    const summary = cleanText(result.summary, 1400, "Checkpoint complete; no plan change required.");
    section.checkpointSummary = summary;
    project.checkpoints = Array.isArray(project.checkpoints) ? project.checkpoints : [];
    project.checkpoints.push({
      id: makeId("checkpoint"),
      sectionId: section.id,
      summary,
      decisions: safeArray(result.decisions, 12),
      risks: safeArray(result.risks, 12),
      addedTaskCount: additions.addedTasks.length,
      addedSectionCount: additions.addedSections.length,
      at: Date.now()
    });
    section.status = section.tasks.some((task) => task.status !== "completed") ? "pending" : "completed";
    await saveProject(project);
    await publishProjectUpdate(project, `Checkpoint "${section.title}": ${summary}`);
  }

  async function executeSections(project) {
    let guard = 0;
    while (true) {
      ensureCanContinue();
      const section = (project.sections || []).find((item) => item.status !== "completed");
      if (!section) break;
      guard += 1;
      if (guard > 10000) throw new Error("Project plan changed too many times.");
      section.status = "working";
      await saveProject(project);

      for (const task of section.tasks) {
        if (task.status === "completed") continue;
        ensureCanContinue();
        await completeTask(project, section, task);
      }
      await runReviewCycles(project, section);
      ensureCanContinue();
      await runCheckpoint(project, section);
    }
  }

  function createVerificationSection(project, issues, round) {
    const uniquePaths = Array.from(new Set(issues.map((issue) => issue.path).filter(Boolean)));
    const paths = uniquePaths.length
      ? uniquePaths.slice(0, 8)
      : getProjectFiles(project).filter((file) => file.content !== null).slice(0, 5).map((file) => file.path);
    if (!paths.length) paths.push(`project-notes/final-review-follow-up-${round}.md`);
    const sectionId = `final-review-follow-up-${round}`;
    const tasks = paths.map((path, index) => {
      const related = issues.filter((issue) => !issue.path || issue.path === path);
      return {
        id: `${sectionId}-task-${index + 1}`,
        title: `Resolve final review findings for ${path}`,
        objective: related.map((issue) => `${issue.issue} Recommended: ${issue.recommendation}`).join(" ") ||
          "Recheck the file against the project goal.",
        deliverables: [path],
        acceptanceCriteria: ["Address all applicable final review findings."]
      };
    });
    project.sections.push({
      id: sectionId,
      title: `Final verification follow-up ${round}`,
      objective: "Resolve concrete issues identified by the final project review.",
      acceptanceCriteria: ["Final review passes or documents remaining limitations."],
      tasks: tasks.map((task, index) => normalizeTask(task, sectionId, index, new Set(
        project.sections.flatMap((section) => section.tasks.map((item) => item.id))
      ))),
      status: "pending",
      reviewCycles: [],
      pendingReview: null,
      checkpointSummary: ""
    });
  }

  async function runFinalQualityPass(project) {
    let lastIssues = [];
    let passed = false;
    for (let round = 0; round < 2; round += 1) {
      ensureCanContinue();
      project.status = "running";
      project.currentStage = round === 0 ? "Final project review" : `Final verification follow-up ${round}`;
      await saveProject(project);

      const reviewData = await callModelStep(
        project,
        "Final project review",
        (compact) => finalReviewPrompt(project, compact),
        (raw) => extractJsonObject(raw)
      );
      const review = {
        summary: cleanText(reviewData.summary, 1400, "Final project review complete."),
        issues: normalizeIssues(reviewData.issues)
      };

      if (review.issues.length === 0) {
        project.finalPolish = { summary: "No actionable findings; skipped extra polish call.", reviewedAt: Date.now() };
        project.finalReview = { passed: true, summary: review.summary, issues: [], at: Date.now() };
        await saveProject(project);
        return { passed: true, issues: [] };
      }

      const polish = await callModelStep(
        project,
        "Final project polish",
        (compact) => finalPolishPrompt(project, review, compact),
        (raw) => parseChangesResponse(raw)
      );
      const polishChanges = applyChanges(project, null, polish, true, null);
      project.finalPolish = {
        summary: cleanText(polish.summary, 1200, polishChanges ? `${polishChanges} file(s) polished.` : "No changes required."),
        reviewedAt: Date.now()
      };
      await saveProject(project);

      const verificationData = await callModelStep(
        project,
        "Final verification",
        (compact) => finalVerificationPrompt(project, review.issues, compact),
        (raw) => extractJsonObject(raw)
      );
      lastIssues = normalizeIssues(verificationData.issues);
      passed = verificationData.pass === true && lastIssues.filter((issue) => issue.severity === "high").length === 0;
      project.finalReview = {
        passed,
        summary: cleanText(verificationData.summary, 1400, passed ? "Final review passed." : "Final review notes remain."),
        issues: lastIssues,
        at: Date.now()
      };
      await saveProject(project);
      if (passed || !lastIssues.length) break;
      if (round < 1) {
        createVerificationSection(project, lastIssues, round + 1);
        await saveProject(project);
        await executeSections(project);
      }
    }
    return { passed, issues: lastIssues };
  }

  function reportPath(project, base) {
    const paths = new Set(getProjectFiles(project).map((item) => item.path.toLowerCase()));
    if (!paths.has(base.toLowerCase())) return base;
    let index = 2;
    const extensionIndex = base.lastIndexOf(".");
    const stem = extensionIndex > 0 ? base.slice(0, extensionIndex) : base;
    const extension = extensionIndex > 0 ? base.slice(extensionIndex) : "";
    while (paths.has(`${stem}-${index}${extension}`.toLowerCase())) index += 1;
    return `${stem}-${index}${extension}`;
  }

  function projectReport(project) {
    const goals = (project.goals || []).map((goal) =>
      `- ${goal.title}${goal.successCriteria.length ? `: ${goal.successCriteria.join("; ")}` : ""}`
    ).join("\n");
    const sections = (project.sections || []).map((section) => {
      const tasks = (section.tasks || []).map((task) =>
        `  - ${task.status === "completed" ? "Done" : "Not complete"}: ${task.title} (${task.deliverables.join(", ")})`
      ).join("\n");
      const cycles = (section.reviewCycles || []).map((cycle) =>
        `  - Cycle ${cycle.cycle}: ${cycle.issueCount} finding(s); ${cycle.improvementSummary}`
      ).join("\n");
      return `## ${section.title}\n\n${section.objective}\n\nTasks:\n${tasks || "  - No tasks recorded"}\n\nReviews:\n${cycles || "  - None"}\n\nCheckpoint: ${section.checkpointSummary || "Not recorded"}`;
    }).join("\n\n");
    const unresolved = project.finalReview && project.finalReview.issues.length
      ? project.finalReview.issues.map((issue) =>
        `- ${issue.severity}: ${issue.path || "project"} — ${issue.issue} (${issue.recommendation})`
      ).join("\n")
      : "None reported by the final model review.";
    return [
      `# ${project.title}`,
      "",
      "## Goal",
      project.goal,
      "",
      "## Outcome",
      project.summary || project.goal,
      "",
      "## Success goals",
      goals || "No separate goal list was returned.",
      "",
      sections,
      "",
      "## Final review",
      project.finalReview ? project.finalReview.summary : "No final review was recorded.",
      "",
      "Unresolved review notes:",
      unresolved,
      "",
      "## Provider and execution",
      `Provider: ${project.providerName || "Unknown"}`,
      `Model: ${project.modelName || "Unknown"}`,
      `Sequential model requests: ${project.stepsUsed || 0}`,
      "Executed linearly one task and one key at a time by Project Mode 2.0.",
      ""
    ].join("\n");
  }

  function projectPlanJson(project) {
    return JSON.stringify({
      title: project.title,
      goal: project.goal,
      summary: project.summary,
      goals: project.goals || [],
      sections: (project.sections || []).map((section) => ({
        id: section.id,
        title: section.title,
        objective: section.objective,
        acceptanceCriteria: section.acceptanceCriteria,
        status: section.status,
        tasks: (section.tasks || []).map((task) => ({
          id: task.id,
          title: task.title,
          objective: task.objective,
          acceptanceCriteria: task.acceptanceCriteria,
          deliverables: task.deliverables,
          status: task.status,
          resultSummary: task.resultSummary
        }))
      })),
      checkpoints: project.checkpoints || [],
      finalReview: project.finalReview || null
    }, null, 2);
  }

  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let value = n;
      for (let bit = 0; bit < 8; bit += 1) {
        value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
      }
      table[n] = value >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let index = 0; index < bytes.length; index += 1) {
      crc = crcTable[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  async function createZipBlob(project) {
    const encoder = new TextEncoder();
    const artifacts = getProjectFiles(project).slice();
    artifacts.push(
      { path: reportPath(project, "PROJECT-MODE-REPORT.md"), mimeType: "text/markdown", content: projectReport(project) },
      { path: reportPath(project, "PROJECT-MODE-PLAN.json"), mimeType: "application/json", content: projectPlanJson(project) }
    );
    if (!artifacts.length) throw new Error("There are no project files to package.");

    let total = 0;
    const zipPaths = new Set();
    const files = [];
    for (const artifact of artifacts) {
      const path = normalizeRelativePath(artifact.path);
      if (zipPaths.has(path.toLowerCase())) {
        throw new Error(`Conflicting ZIP file path: ${path}`);
      }
      zipPaths.add(path.toLowerCase());
      const bytes = artifact.blob instanceof Blob
        ? new Uint8Array(await artifact.blob.arrayBuffer())
        : encoder.encode(typeof artifact.content === "string" ? artifact.content : "");
      total += bytes.byteLength;
      if (total > MAX_PROJECT_BYTES) {
        throw new Error(`ZIP contents exceed the ${Math.round(MAX_PROJECT_BYTES / 1024 / 1024)} MB limit.`);
      }
      files.push({ path, nameBytes: encoder.encode(path), bytes });
    }

    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate = (Math.max(1980, now.getFullYear()) - 1980) * 512 + (now.getMonth() + 1) * 32 + now.getDate();
    const localParts = [];
    const centralParts = [];
    let localOffset = 0;
    let centralSize = 0;

    files.forEach((file) => {
      const checksum = crc32(file.bytes);
      const localHeader = new Uint8Array(30 + file.nameBytes.length);
      const localView = new DataView(localHeader.buffer);
      localView.setUint32(0, 0x04034b50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, dosTime, true);
      localView.setUint16(12, dosDate, true);
      localView.setUint32(14, checksum, true);
      localView.setUint32(18, file.bytes.length, true);
      localView.setUint32(22, file.bytes.length, true);
      localView.setUint16(26, file.nameBytes.length, true);
      localView.setUint16(28, 0, true);
      localHeader.set(file.nameBytes, 30);
      localParts.push(localHeader, file.bytes);

      const centralHeader = new Uint8Array(46 + file.nameBytes.length);
      const centralView = new DataView(centralHeader.buffer);
      centralView.setUint32(0, 0x02014b50, true);
      centralView.setUint16(4, 20, true);
      centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0x0800, true);
      centralView.setUint16(10, 0, true);
      centralView.setUint16(12, dosTime, true);
      centralView.setUint16(14, dosDate, true);
      centralView.setUint32(16, checksum, true);
      centralView.setUint32(20, file.bytes.length, true);
      centralView.setUint32(24, file.bytes.length, true);
      centralView.setUint16(28, file.nameBytes.length, true);
      centralView.setUint16(30, 0, true);
      centralView.setUint16(32, 0, true);
      centralView.setUint16(34, 0, true);
      centralView.setUint16(36, 0, true);
      centralView.setUint32(38, 0, true);
      centralView.setUint32(42, localOffset, true);
      centralHeader.set(file.nameBytes, 46);
      centralParts.push(centralHeader);

      localOffset += localHeader.length + file.bytes.length;
      centralSize += centralHeader.length;
    });

    const endRecord = new Uint8Array(22);
    const endView = new DataView(endRecord.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, localOffset, true);
    endView.setUint16(20, 0, true);
    return new Blob([...localParts, ...centralParts, endRecord], { type: "application/zip" });
  }

  function downloadBlob(blob, filename) {
    if (zipDownloadUrl) URL.revokeObjectURL(zipDownloadUrl);
    zipDownloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = zipDownloadUrl;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => {
      if (zipDownloadUrl) {
        URL.revokeObjectURL(zipDownloadUrl);
        zipDownloadUrl = "";
      }
    }, 30000);
  }

  async function deliverZipToChat(project, zipBlob) {
    const app = getApp();
    if (!app || !app.chat || typeof app.chat.storeChatAttachments !== "function") {
      throw new Error("Chat attachment service unavailable. Use Download project ZIP.");
    }
    let targetChat = project.chatId && app.state && Array.isArray(app.state.chats)
      ? app.state.chats.find((chat) => chat.id === project.chatId)
      : null;
    if (!project.chatId) targetChat = app.chat.getActiveChat();
    if (!targetChat || !Array.isArray(targetChat.messages)) {
      throw new Error("Original conversation unavailable for ZIP attachment.");
    }

    const filename = `${slugify(project.title, "project")}.zip`;
    const zipFile = new File([zipBlob], filename, { type: "application/zip" });
    const attachments = await app.chat.storeChatAttachments([zipFile]);
    targetChat.messages.push({
      role: "assistant",
      text: `Project complete. The final ZIP is attached (${getProjectFiles(project).length} project files, plus report and plan).`,
      ts: Date.now(),
      attachments
    });
    app.persist();
    app.chat.renderHistoryList();
    if (app.state.activeChatId === targetChat.id) app.chat.renderMessages();
    return filename;
  }

  async function packageAndDeliver(project) {
    project.status = "packaging";
    project.currentStage = "Creating the final ZIP";
    await saveProject(project);
    const zip = await createZipBlob(project);
    const filename = `${slugify(project.title, "project")}.zip`;
    try {
      await deliverZipToChat(project, zip);
      project.status = project.finalReview && !project.finalReview.passed
        ? "completed_with_warnings"
        : "completed";
      project.finalZipName = filename;
      project.completedAt = Date.now();
      project.lastError = "";
      project.currentStage = "";
      await saveProject(project);
      setStatus(`Final ZIP attached to chat: ${filename}`, false);
    } catch (error) {
      project.status = "paused";
      project.lastError = error.message;
      project.currentStage = "Final ZIP ready for delivery";
      await saveProject(project);
      setStatus(`${error.message} Download the ZIP from this workspace or retry delivery.`, true);
      await publishProjectUpdate(project, `Paused during ZIP delivery: ${error.message}`).catch(() => {});
      downloadBlob(zip, filename);
      return;
    }
    await publishProjectUpdate(project, `Complete. Final ZIP attached to this conversation: ${filename}.`).catch(() => {});
  }

  async function downloadProjectZip(project) {
    try {
      setStatus("Preparing the project ZIP for download…", false);
      const zip = await createZipBlob(project);
      downloadBlob(zip, `${slugify(project.title, "project")}.zip`);
      setStatus("Project ZIP downloaded.", false);
    } catch (error) {
      setStatus(`Could not create the ZIP: ${error.message}`, true);
    }
  }

  async function runProjectToCompletion(project) {
    if (!project.approved) return;
    await executeSections(project);
    const finalResult = await runFinalQualityPass(project);
    ensureCanContinue();
    project.status = finalResult.passed ? "packaging" : "completed_with_warnings";
    project.currentStage = "Creating the final ZIP";
    await saveProject(project);
    await packageAndDeliver(project);
  }

  // Synchronous mutex guarantees strictly linear, non-overlapping runs
  function runExclusiveAction(workFn) {
    if (runLocked || activeRunPromise) {
      setStatus("Project Mode is already executing a linear task. Parallel runs are disabled.", true);
      return activeRunPromise || Promise.resolve();
    }
    runLocked = true;
    pauseRequested = false;
    if (currentProject) setProjectTyping(currentProject, true);
    render();

    activeRunPromise = (async () => {
      try {
        let nextWork = workFn;
        while (true) {
          try {
            await nextWork();
            break;
          } catch (error) {
            if (!(error instanceof StepLimitError)) throw error;
            const previous = currentProject.stepLimit;
            const next = currentProject.maxTotalSteps === -1
              ? previous + currentProject.extensionSteps
              : Math.min(currentProject.maxTotalSteps, previous + currentProject.extensionSteps);
            if (next <= previous) throw error;
            currentProject.stepLimit = next;
            currentProject.status = "running";
            currentProject.lastError = "";
            await saveProject(currentProject);
            await publishProjectUpdate(currentProject, `Extended step budget from ${previous} to ${next}. Continuing linearly.`);
            nextWork = currentProject.sections && currentProject.sections.length
              ? () => runProjectToCompletion(currentProject)
              : workFn;
          }
        }
      } catch (error) {
        if (!currentProject) return;
        if (error instanceof StepLimitError) {
          currentProject.status = "limit";
          currentProject.lastError = "";
        } else if (error instanceof PauseRequestedError || pauseRequested || destroyed) {
          currentProject.status = "paused";
          currentProject.lastError = "";
        } else {
          currentProject.status = "paused";
          currentProject.lastError = clip(error && error.message || "Project Mode stopped unexpectedly.", 900);
        }
        currentProject.currentStage = "";
        await saveProject(currentProject).catch((saveError) => {
          setStatus(`Project stopped, and its latest state could not be saved: ${saveError.message}`, true);
        });
      } finally {
        runLocked = false;
        activeRunPromise = null;
        requestInFlight = false;
        if (currentProject && currentProject.status === "running") {
          currentProject.status = "paused";
          await saveProject(currentProject).catch(() => {});
        }
        if (currentProject) {
          setProjectTyping(currentProject, false);
          if (currentProject.status === "paused" || currentProject.status === "limit") {
            const update = currentProject.status === "limit"
              ? "Paused at step limit. Extend the project budget to continue."
              : currentProject.lastError
                ? `Paused: ${currentProject.lastError}`
                : "Paused cleanly. Progress is saved.";
            await publishProjectUpdate(currentProject, update).catch(() => {});
          }
        }
        const app = getApp();
        if (app && app.ui && typeof app.ui.setComposerFeedback === "function") {
          const pausedErr = currentProject && currentProject.status === "paused" && currentProject.lastError;
          app.ui.setComposerFeedback(pausedErr ? currentProject.lastError : "", Boolean(pausedErr));
        }
        render();
      }
    })();

    return activeRunPromise;
  }

  async function startPlanning(goal, source = {}) {
    if (runLocked || activeRunPromise) {
      throw new Error("Project Mode is currently running. Pause it before starting a new project.");
    }
    if (projectDeletionInProgress) {
      throw new Error("Wait for project deletion to finish.");
    }
    const text = cleanText(goal, 12000, "");
    if (!text) {
      throw new Error("Enter a project goal before starting Project Mode.");
    }
    const selected = findSelectedModel();
    if (!selected) {
      setStatus("Choose a service and model before starting.", true);
      openModelPopover(modeEnabled && modelButton ? modelButton : elements.headerModelButton);
      throw new Error("Choose a Project Mode service and model first.");
    }
    if (selected.provider.isDirect && getKeysForProvider(selected.provider.id).length === 0) {
      openKeyManager(selected.provider.id);
      throw new Error(`Add at least one API key for ${selected.provider.name} first.`);
    }

    const app = getApp();
    const chat = source.chat || (app && app.chat && app.chat.getActiveChat());
    if (!app || !app.chat || !chat) {
      throw new Error("Open a conversation before starting a Project Mode run.");
    }
    const files = Array.isArray(source.files) ? source.files : [];
    const recentContext = Array.isArray(source.recentContext) ? source.recentContext : findRecentContext(chat);

    const project = currentProject && currentProject.status === "draft"
      ? currentProject
      : createDraftProject(chat);
    project.goal = text;
    project.title = cleanText(project.title, 100, slugify(text, "Project"));
    project.status = "planning";
    project.approved = false;
    project.providerId = selected.provider.id;
    project.providerName = selected.provider.name;
    project.modelId = selected.model.id;
    project.modelName = selected.model.name;
    project.recentContext = recentContext;
    project.chatId = chat.id;
    project.chatUpdates = Array.isArray(project.chatUpdates) ? project.chatUpdates : [];
    project.pendingChatAttachments = Array.isArray(project.pendingChatAttachments) ? project.pendingChatAttachments : [];
    project.initialSteps = settings.initialSteps;
    project.extensionSteps = settings.extensionSteps;
    project.maxTotalSteps = settings.maximumSteps;
    project.stepLimit = settings.maximumSteps === -1
      ? -1
      : Math.min(settings.initialSteps, settings.maximumSteps);
    project.stepsUsed = project.stepsUsed || 0;
    project.sections = [];
    project.checkpoints = [];
    project.requestLog = project.requestLog || [];
    project.risks = [];
    project.assumptions = [];
    project.finalReview = null;
    project.lastError = "";
    project.retryState = null;
    project.interruptedRequest = false;
    project.progressMessageId = "";
    project.progressUpdates = [];
    currentProject = project;

    let attachmentMetadata = [];
    if (files.length) attachmentMetadata = await app.chat.storeChatAttachments(files);
    await addChatFilesToProject(project, files);
    await saveProject(project);
    await saveMeta("selectedProjectId", project.id).catch(() => {});

    if (source.fromChatBar && app.ui && typeof app.ui.closePluginWorkspace === "function") {
      app.ui.closePluginWorkspace();
    }
    if (!source.messageAlreadyAdded) {
      app.chat.appendUserMessage(chat, text, attachmentMetadata, []);
    }
    await publishProjectUpdate(project, "Started. Building the stacked linear project plan.");
    if (app.ui && typeof app.ui.setComposerFeedback === "function") {
      app.ui.setComposerFeedback("Project Mode 2.0 started. Sequential progress will update in chat.", false);
    }

    void runExclusiveAction(async () => {
      await generatePlan(project);
      if (project.approved) {
        await runProjectToCompletion(project);
      } else {
        await publishProjectUpdate(project, "Plan ready for your approval inside Project Mode.");
      }
    });
    return true;
  }

  function approveAndRun() {
    if (!currentProject || runLocked || activeRunPromise || projectDeletionInProgress) return;
    if (!currentProject.sections || !currentProject.sections.length) return;
    void runExclusiveAction(async () => {
      currentProject.approved = true;
      currentProject.status = "running";
      currentProject.lastError = "";
      await saveProject(currentProject);
      await runProjectToCompletion(currentProject);
    });
  }

  function resumeProject() {
    if (!currentProject || runLocked || activeRunPromise || projectDeletionInProgress) return;
    void runExclusiveAction(async () => {
      const selected = findSelectedModel();
      if (selected &&
          (currentProject.providerId !== selected.provider.id || currentProject.modelId !== selected.model.id)) {
        currentProject.providerId = selected.provider.id;
        currentProject.providerName = selected.provider.name;
        currentProject.modelId = selected.model.id;
        currentProject.modelName = selected.model.name;
        currentProject.retryState = null;
      }
      if (!currentProject.approved && currentProject.sections && currentProject.sections.length) {
        currentProject.approved = true;
      }
      currentProject.status = "running";
      currentProject.lastError = "";
      currentProject.interruptedRequest = false;
      if (currentProject.retryState) {
        currentProject.retryState.nextRetryAt = 0;
        currentProject.retryState.retryCount = 0;
      }
      await saveProject(currentProject);
      if (!currentProject.sections || !currentProject.sections.length) {
        await generatePlan(currentProject);
      }
      if (currentProject.currentStage === "Creating the final ZIP") {
        await packageAndDeliver(currentProject);
      } else {
        await runProjectToCompletion(currentProject);
      }
    });
  }

  function extendAndResume() {
    if (!currentProject || currentProject.status !== "limit" || runLocked || activeRunPromise || projectDeletionInProgress) return;
    const previous = currentProject.stepLimit;
    const next = currentProject.maxTotalSteps === -1
      ? previous + currentProject.extensionSteps
      : Math.min(currentProject.maxTotalSteps, previous + currentProject.extensionSteps);
    if (next <= previous) {
      setStatus("Maximum total steps reached. Increase it in Project settings.", true);
      return;
    }
    currentProject.stepLimit = next;
    currentProject.status = "paused";
    resumeProject();
  }

  function pauseProject() {
    if (!currentProject) return;
    if (runLocked || activeRunPromise) {
      pauseRequested = true;
      setStatus(requestInFlight
        ? "Pause requested. The active request will finish, then the queue will stop cleanly."
        : "Pause requested. Stopping at the next request boundary.", false);
      void publishProjectUpdate(currentProject, "Pause requested at next safe request boundary.").catch(() => {});
      return;
    }
    currentProject.status = "paused";
    currentProject.lastError = "";
    saveProject(currentProject)
      .then(async () => {
        setProjectTyping(currentProject, false);
        setStatus("Project saved and paused.", false);
        await publishProjectUpdate(currentProject, "Paused cleanly.");
      })
      .catch((error) => setStatus(error.message, true));
  }

  function abortActiveRequest() {
    if (!requestInFlight || !activeFetchController) return;
    pauseRequested = true;
    activeFetchController.abort();
    setStatus("Aborting active request and pausing project…", false);
  }

  function regeneratePlan() {
    if (!currentProject || runLocked || activeRunPromise || projectDeletionInProgress) return;
    void runExclusiveAction(async () => {
      currentProject.sections = [];
      currentProject.checkpoints = [];
      currentProject.approved = false;
      currentProject.status = "planning";
      currentProject.lastError = "";
      await saveProject(currentProject);
      await generatePlan(currentProject);
      if (currentProject.approved) {
        await runProjectToCompletion(currentProject);
      }
    });
  }

  function retryZipDelivery() {
    if (!currentProject || currentProject.currentStage !== "Final ZIP ready for delivery" || runLocked || activeRunPromise) return;
    void runExclusiveAction(async () => packageAndDeliver(currentProject));
  }

  function projectAction(event) {
    const button = event.target.closest("[data-project-action]");
    if (!button) return;
    const action = button.dataset.projectAction;
    if (action === "approve") approveAndRun();
    else if (action === "replan") regeneratePlan();
    else if (action === "pause") pauseProject();
    else if (action === "abort") abortActiveRequest();
    else if (action === "resume") resumeProject();
    else if (action === "extend") extendAndResume();
    else if (action === "deliver") retryZipDelivery();
    else if (action === "download") downloadProjectZip(currentProject);
    else if (action === "new") {
      if (runLocked || activeRunPromise) return;
      currentProject = null;
      saveMeta("selectedProjectId", "").catch(() => {});
      render();
      elements.goalInput.focus();
    } else if (action === "limit") {
      setStatus("Raise the maximum total steps in Project settings to allow another extension.", true);
    }
  }

  function settingsFromInputs() {
    const initialSteps = Number(elements.initialSteps.value);
    const extensionSteps = Number(elements.extensionSteps.value);
    const maximumSteps = Number(elements.maximumSteps.value);
    const requestDelayMs = Number(elements.requestDelay.value);
    const reviewCycles = Number(elements.reviewCycles.value);
    const maxPromptChars = Number(elements.maxPromptChars.value);
    const autoApprove = Boolean(elements.autoApprove.checked);

    const validPositive = (value) => Number.isInteger(value) && value >= 1 && value <= 9999;
    if (!validPositive(initialSteps)) throw new Error("Steps before an extension must be between 1 and 9999.");
    if (!validPositive(extensionSteps)) throw new Error("Additional steps must be between 1 and 9999.");
    if (!(maximumSteps === -1 || validPositive(maximumSteps))) {
      throw new Error("Maximum total steps must be between 1 and 9999, or -1 for no cap.");
    }
    if (!Number.isInteger(requestDelayMs) || requestDelayMs < 0 || requestDelayMs > 60000) {
      throw new Error("Pacing delay must be between 0 and 60000 ms.");
    }
    if (!Number.isInteger(reviewCycles) || reviewCycles < 0 || reviewCycles > 3) {
      throw new Error("Review cycles must be between 0 and 3.");
    }
    if (!Number.isInteger(maxPromptChars) || maxPromptChars < 4000 || maxPromptChars > 60000) {
      throw new Error("Max prompt size must be between 4000 and 60000 characters.");
    }
    return { initialSteps, extensionSteps, maximumSteps, requestDelayMs, reviewCycles, maxPromptChars, autoApprove };
  }

  async function saveSettings() {
    try {
      const next = settingsFromInputs();
      await saveMeta("settings", next);
      settings = next;
      setStatus("Settings saved.", false);
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  async function loadProject(projectId) {
    if (runLocked || activeRunPromise || projectDeletionInProgress) {
      setStatus("Pause the running project before switching.", true);
      renderProjectSelector();
      return;
    }
    if (!projectId) {
      currentProject = null;
      render();
      return;
    }
    currentProject = allProjects.find((project) => project.id === projectId) || null;
    if (currentProject) {
      await saveMeta("selectedProjectId", currentProject.id);
      render();
    } else {
      setStatus("That saved project could not be found.", true);
    }
  }

  async function deleteSavedProject(project) {
    if (!project || !project.id) throw new Error("Choose a saved project before deleting.");
    if (runLocked || activeRunPromise || projectDeletionInProgress) {
      throw new Error("Pause the active project before deleting it.");
    }

    const remaining = allProjects
      .filter((item) => item.id !== project.id)
      .sort((left, right) => right.updatedAt - left.updatedAt);
    const nextProject = remaining[0] || null;
    projectDeletionInProgress = true;
    render();
    try {
      const database = await openDatabase();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction([PROJECTS_STORE, META_STORE], "readwrite");
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(new Error("Could not delete project."));
        transaction.objectStore(PROJECTS_STORE).delete(project.id);
        transaction.objectStore(META_STORE).put({
          key: "selectedProjectId",
          value: nextProject ? nextProject.id : ""
        });
      });
      if (typingChatId && typingChatId === project.chatId) setProjectTyping(project, false);
      allProjects = remaining;
      currentProject = nextProject;
    } finally {
      projectDeletionInProgress = false;
      render();
    }
    setStatus(`Deleted "${cleanText(project.title, 100, "Untitled project")}".`, false);
  }

  function normalizeRecoveredProject(project) {
    let changed = false;
    if (!Array.isArray(project.chatUpdates)) {
      project.chatUpdates = [];
      changed = true;
    }
    if (!Array.isArray(project.pendingChatAttachments)) {
      project.pendingChatAttachments = [];
      changed = true;
    }
    if (["running", "planning", "packaging"].includes(project.status)) {
      project.status = "paused";
      project.interruptedRequest = true;
      project.lastError = "";
      const activeRequest = Array.isArray(project.requestLog)
        ? project.requestLog.slice().reverse().find((entry) => entry.status === "in_progress")
        : null;
      if (activeRequest) {
        activeRequest.status = "interrupted";
        activeRequest.completedAt = Date.now();
      }
      changed = true;
      (project.sections || []).forEach((section) => {
        (section.tasks || []).forEach((task) => {
          if (task.status === "in_progress") task.status = "pending";
        });
      });
    }
    return changed;
  }

  function scheduleAutoResume(project, attempt) {
    if (!project || !project.interruptedRequest || recoveryTimer || recoveryResumeScheduled || runLocked) return;
    const projectId = project.id;
    recoveryResumeScheduled = true;
    recoveryTimer = window.setTimeout(async () => {
      recoveryTimer = 0;
      recoveryResumeScheduled = false;
      if (destroyed || !currentProject || currentProject.id !== projectId ||
          !currentProject.interruptedRequest || runLocked || activeRunPromise) return;
      try {
        resolveProjectProvider(currentProject);
      } catch (error) {
        if (attempt < 10) {
          scheduleAutoResume(currentProject, attempt + 1);
          return;
        }
        currentProject.lastError = `Could not resume after reload: ${error.message}`;
        setStatus(currentProject.lastError, true);
        await saveProject(currentProject);
        return;
      }

      resumeProject();
    }, attempt === 0 ? 300 : 1000);
  }

  async function loadLocalState() {
    const [
      projects,
      savedSettings,
      selection,
      savedMode,
      savedKeys,
      savedCustomModels,
      savedCustomEndpoint,
      savedCursors
    ] = await Promise.all([
      readAllProjects(),
      getMeta("settings"),
      getMeta("providerSelection"),
      getMeta("modeEnabled"),
      getMeta("directKeys"),
      getMeta("customModelsByProvider"),
      getMeta("customEndpointUrl"),
      getMeta("keyRotationCursors")
    ]);

    allProjects = Array.isArray(projects) ? projects : [];
    if (savedSettings && typeof savedSettings === "object") {
      settings = { ...DEFAULT_SETTINGS, ...savedSettings };
    }
    elements.initialSteps.value = String(settings.initialSteps);
    elements.extensionSteps.value = String(settings.extensionSteps);
    elements.maximumSteps.value = String(settings.maximumSteps);
    elements.requestDelay.value = String(settings.requestDelayMs);
    elements.reviewCycles.value = String(settings.reviewCycles);
    elements.maxPromptChars.value = String(settings.maxPromptChars);
    elements.autoApprove.checked = settings.autoApprove !== false;

    if (selection && typeof selection === "object") {
      selectedProviderId = typeof selection.providerId === "string" ? selection.providerId : "";
      selectedModelId = typeof selection.modelId === "string" ? selection.modelId : "";
    }
    directKeys = Array.isArray(savedKeys) ? savedKeys : [];
    customModelsByProvider = savedCustomModels && typeof savedCustomModels === "object" ? savedCustomModels : {};
    customEndpointUrl = typeof savedCustomEndpoint === "string" ? savedCustomEndpoint : "";
    keyRotationCursors = savedCursors && typeof savedCursors === "object" ? savedCursors : {};
    modeEnabled = savedMode === true;

    let recovered = false;
    allProjects.forEach((project) => {
      if (normalizeRecoveredProject(project)) recovered = true;
    });
    if (recovered) {
      for (const project of allProjects) {
        if (project.interruptedRequest) await saveProject(project);
      }
    }

    const selectedId = await getMeta("selectedProjectId");
    currentProject = allProjects.find((project) => project.id === selectedId) || null;
    if (!currentProject) {
      currentProject = allProjects.slice().sort((left, right) => right.updatedAt - left.updatedAt)[0] || null;
    }
    setModeStyles(modeEnabled);
    render();
    if (currentProject && currentProject.interruptedRequest) {
      scheduleAutoResume(currentProject, 0);
    }
  }

  function parseProjectChatCommand(text) {
    const source = text.trim().replace(/[.!?]+$/, "").trim();
    const slashCommand = source.match(/^\/project(?:\s+([a-z-]+))?(?:\s+[\s\S]*)?$/i);
    if (slashCommand) return (slashCommand[1] || "help").toLowerCase();
    const shorthand = source.toLowerCase();
    const aliases = {
      "pause": "pause",
      "pause project": "pause",
      "stop project": "pause",
      "resume": "resume",
      "resume project": "resume",
      "continue": "resume",
      "continue project": "resume",
      "retry": "retry",
      "retry project": "retry",
      "status": "status",
      "project status": "status",
      "help": "help",
      "plan": "plan",
      "files": "files",
      "activity": "activity",
      "model": "model"
    };
    return aliases[shorthand] || "";
  }

  function projectChatCommandReply(command, project) {
    if (command === "help") {
      return [
        "Project Mode 2.0 chat controls:",
        "/project status — phase, stacked progress, key/request budget",
        "/project plan — show stacked task plan",
        "/project files — list generated/imported files",
        "/project activity — show sequential request & key log",
        "/project pause — pause cleanly at the next request boundary",
        "/project resume (or /project retry) — continue saved project",
        "/project model — show active provider, model & key pool"
      ].join("\n");
    }
    if (command === "model") {
      const selected = findSelectedModel();
      return selected
        ? `Model: ${selected.provider.name} · ${selected.model.name}\n${renderKeyPoolSummaryText(selected.provider.id)}`
        : "No Project Mode model selected.";
    }
    if (!project) return "No Project Mode project in this conversation. Send a goal to start one.";
    if (command === "status") {
      const lines = [projectProgressText(project)];
      if (project.lastError) lines.push(`Needs attention: ${project.lastError}`);
      return lines.join("\n");
    }
    if (command === "plan") {
      const outline = projectOutline(project);
      return outline && project.sections && project.sections.length
        ? `Stacked plan:\n${clip(outline, 1800)}`
        : "The project plan has not been created yet.";
    }
    if (command === "files") {
      const files = getProjectFiles(project);
      if (!files.length) return "No project files yet.";
      const shown = files.slice(0, 40).map((file) => `- ${file.path}`);
      if (files.length > shown.length) shown.push(`- …and ${files.length - shown.length} more`);
      return `Project files (${files.length}):\n${shown.join("\n")}`;
    }
    if (command === "activity") {
      const requests = (Array.isArray(project.requestLog) ? project.requestLog : [])
        .slice(-8)
        .map((entry) => `- ${formatProjectTime(entry.completedAt || entry.startedAt)} · ${entry.label}${entry.keyLabel ? ` [${entry.keyLabel}]` : ""}: ${entry.status}`);
      return `Recent sequential requests:\n${requests.length ? requests.join("\n") : "None yet."}`;
    }
    return "Unknown Project Mode command. Use /project help.";
  }

  async function handleBeforeSendMessage(payload) {
    if (!modeEnabled || !payload || payload.handled) return payload;
    const text = typeof payload.text === "string" ? payload.text.trim() : "";
    const files = Array.isArray(payload.files) ? payload.files : [];
    if (!text && files.length === 0) return payload;
    const app = getApp();

    // Never re-throw into script.js sendMessage()
    try {
      const chat = payload.chat;
      if (!chat) throw new Error("Active conversation unavailable.");
      const command = files.length ? "" : parseProjectChatCommand(text);
      if (command) {
        const project = currentProject;
        if (app.ui && typeof app.ui.closePluginWorkspace === "function") app.ui.closePluginWorkspace();
        app.chat.appendUserMessage(chat, text, [], []);
        if (project && !project.chatId) project.chatId = chat.id;

        if (command === "pause" && (runLocked || activeRunPromise)) pauseProject();
        const reply = command === "pause"
          ? (runLocked || activeRunPromise)
            ? "Pause requested at the next safe request boundary."
            : "The project is not currently running."
          : (command === "resume" || command === "retry")
            ? (runLocked || activeRunPromise)
              ? "The project is already running linearly."
              : project && project.status === "limit"
                ? "Extending step budget and resuming."
                : project && ["paused", "awaiting_approval"].includes(project.status)
                  ? "Resuming the saved project."
                  : "Project does not need to resume."
            : projectChatCommandReply(command, project);
        await appendProjectChatReply(project, reply, chat);

        if ((command === "resume" || command === "retry") && project && !runLocked && !activeRunPromise) {
          if (project.status === "limit") extendAndResume();
          else if (["paused", "awaiting_approval"].includes(project.status)) resumeProject();
        }
        return { ...payload, handled: true };
      }

      if (runLocked || activeRunPromise || (currentProject && ["paused", "limit", "awaiting_approval"].includes(currentProject.status))) {
        if (!currentProject) throw new Error("No saved project available for guidance.");
        if (app.ui && typeof app.ui.closePluginWorkspace === "function") app.ui.closePluginWorkspace();
        await queueProjectChatInput(currentProject, chat, text, files);
        return { ...payload, handled: true };
      }

      if (!text) throw new Error("Add a project goal before starting a new Project Mode run.");
      await startPlanning(text, {
        chat,
        files,
        recentContext: findRecentContext(chat),
        fromChatBar: true
      });
      return { ...payload, handled: true };
    } catch (error) {
      if (app && app.ui && typeof app.ui.setComposerFeedback === "function") {
        app.ui.setComposerFeedback(error.message || "Project Mode could not handle this message.", true);
      }
      return { ...payload, handled: true };
    }
  }

  let eventsBound = false;
  let onDocumentClick = null;
  let onDocumentKeydown = null;
  let onWindowResize = null;

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    elements.goalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      startPlanning(elements.goalInput.value, { messageAlreadyAdded: false })
        .then(() => {
          elements.goalInput.value = "";
        })
        .catch((error) => setStatus(`Could not start project: ${error.message}`, true));
    });

    elements.draftGoalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      startPlanning(elements.draftGoalInput.value, { messageAlreadyAdded: false })
        .then(() => {
          elements.draftGoalInput.value = "";
        })
        .catch((error) => setStatus(`Could not start project: ${error.message}`, true));
    });

    elements.headerModelButton.addEventListener("click", () => {
      openModelPopover(elements.headerModelButton);
    });

    elements.sideModelButton.addEventListener("click", () => {
      openModelPopover(elements.sideModelButton);
    });

    elements.manageKeysButton.addEventListener("click", () => {
      openKeyManager(selectedProviderId);
    });

    elements.sideKeysButton.addEventListener("click", () => {
      openKeyManager(selectedProviderId);
    });

    elements.importButton.addEventListener("click", () => {
      elements.folderInput.click();
    });

    elements.sideImportButton.addEventListener("click", () => {
      elements.folderInput.click();
    });

    elements.folderInput.addEventListener("change", () => {
      importProjectFolder();
    });

    elements.projectSelect.addEventListener("change", () => {
      loadProject(elements.projectSelect.value).catch((error) => setStatus(error.message, true));
    });

    elements.newProjectButton.addEventListener("click", () => {
      if (runLocked || activeRunPromise || projectDeletionInProgress) return;
      currentProject = null;
      saveMeta("selectedProjectId", "").catch(() => {});
      render();
      elements.goalInput.focus();
    });

    elements.deleteProjectButton.addEventListener("click", () => {
      deleteSavedProject(currentProject).catch((error) => setStatus(error.message, true));
    });

    elements.approvePlanButton.addEventListener("click", () => {
      approveAndRun();
    });

    elements.replanButton.addEventListener("click", () => {
      regeneratePlan();
    });

    elements.projectActions.addEventListener("click", projectAction);

    elements.saveSettingsButton.addEventListener("click", () => {
      saveSettings();
    });

    elements.backToProviders.addEventListener("click", (event) => {
      event.stopPropagation();
      elements.modelPopover.dataset.pickerView = "providers";
      renderProviderPicker();
    });

    elements.closeModelPopover.addEventListener("click", () => {
      closeModelPopover();
    });

    elements.closeKeyManagerButton.addEventListener("click", () => {
      closeKeyManager();
    });

    elements.keyManagerModal.addEventListener("click", (event) => {
      if (event.target === elements.keyManagerModal) closeKeyManager();
    });

    elements.keyProviderSelect.addEventListener("change", () => {
      setKeyPoolStatus("", false);
      renderKeyManager();
    });

    elements.customEndpointInput.addEventListener("change", () => {
      customEndpointUrl = elements.customEndpointInput.value.trim();
      saveMeta("customEndpointUrl", customEndpointUrl)
        .then(() => setKeyPoolStatus("Custom endpoint URL saved.", false))
        .catch((error) => setKeyPoolStatus(error.message, true));
    });

    elements.addKeysButton.addEventListener("click", () => {
      addBulkKeys().catch((error) => setKeyPoolStatus(error.message, true));
    });

    elements.resetKeyCooldownsButton.addEventListener("click", async () => {
      const providerId = elements.keyProviderSelect.value;
      const keys = directKeys.filter((item) => item.providerId === providerId);
      if (!keys.length) {
        setKeyPoolStatus("No keys configured for this provider.", true);
        return;
      }
      keys.forEach((key) => {
        key.status = "ready";
        key.cooldownUntil = 0;
        key.consecutiveRateLimits = 0;
        key.lastError = "";
      });
      try {
        await saveMeta("directKeys", directKeys);
        renderKeyManager();
        render();
        setKeyPoolStatus(`Reset cooldowns and retry flags for ${keys.length} key(s).`, false);
      } catch (error) {
        setKeyPoolStatus(error.message, true);
      }
    });

    elements.closeFilePreviewButton.addEventListener("click", () => {
      elements.filePreviewModal.hidden = true;
    });

    elements.filePreviewModal.addEventListener("click", (event) => {
      if (event.target === elements.filePreviewModal) elements.filePreviewModal.hidden = true;
    });

    onDocumentClick = (event) => {
      if (!elements.modelPopover.hidden) {
        const insidePopover = elements.modelPopover.contains(event.target);
        const insideAnchor = popoverAnchor && popoverAnchor.contains(event.target);
        if (!insidePopover && !insideAnchor) closeModelPopover();
      }
    };
    document.addEventListener("click", onDocumentClick);

    onDocumentKeydown = (event) => {
      if (event.key !== "Escape") return;
      if (!elements.filePreviewModal.hidden) {
        elements.filePreviewModal.hidden = true;
      } else if (!elements.keyManagerModal.hidden) {
        closeKeyManager();
      } else if (!elements.modelPopover.hidden) {
        closeModelPopover();
      }
    };
    document.addEventListener("keydown", onDocumentKeydown);

    onWindowResize = () => {
      positionModelPopover();
    };
    window.addEventListener("resize", onWindowResize);
  }

  function unbindGlobalEvents() {
    if (onDocumentClick) {
      document.removeEventListener("click", onDocumentClick);
      onDocumentClick = null;
    }
    if (onDocumentKeydown) {
      document.removeEventListener("keydown", onDocumentKeydown);
      onDocumentKeydown = null;
    }
    if (onWindowResize) {
      window.removeEventListener("resize", onWindowResize);
      onWindowResize = null;
    }
  }

  async function init(pluginHost) {
    host = pluginHost || null;
    destroyed = false;
    pauseRequested = false;

    bindEvents();
    mountComposerControls();
    observeAppChanges();

    if (typeof unregisterBeforeSendHook === "function") {
      unregisterBeforeSendHook();
      unregisterBeforeSendHook = null;
    }

    if (host && typeof host.registerHook === "function") {
      unregisterBeforeSendHook = host.registerHook("beforeSendMessage", handleBeforeSendMessage);
    } else if (host && host.app && host.app.hooks && typeof host.app.hooks.register === "function") {
      unregisterBeforeSendHook = host.app.hooks.register("beforeSendMessage", handleBeforeSendMessage);
    }

    await loadLocalState();
  }

  function destroy() {
    destroyed = true;
    pauseRequested = true;

    if (activeFetchController) {
      try {
        activeFetchController.abort();
      } catch (_) {
        // Ignore abort errors during teardown
      }
      activeFetchController = null;
    }

    stopProgressHeartbeat();
    if (recoveryTimer) {
      window.clearTimeout(recoveryTimer);
      recoveryTimer = 0;
    }
    recoveryResumeScheduled = false;

    if (providerObserver) {
      providerObserver.disconnect();
      providerObserver = null;
    }

    if (typeof unregisterBeforeSendHook === "function") {
      unregisterBeforeSendHook();
      unregisterBeforeSendHook = null;
    }

    unbindGlobalEvents();

    if (controls) {
      controls.remove();
      controls = null;
    }
    toggleButton = null;
    modelButton = null;
    keysShortcutButton = null;

    if (zipDownloadUrl) {
      URL.revokeObjectURL(zipDownloadUrl);
      zipDownloadUrl = "";
    }

    setProjectTyping(currentProject, false);
    setModeStyles(false);
    host = null;
  }

  const pluginApi = {
    id: PLUGIN_ID,
    init,
    mount: init,
    destroy,
    unmount: destroy
  };

  if (window.ThreeCatPlugins && typeof window.ThreeCatPlugins.register === "function") {
    window.ThreeCatPlugins.register(pluginApi);
  } else if (typeof window.registerPlugin === "function") {
    window.registerPlugin(PLUGIN_ID, pluginApi);
  } else {
    window.__THREE_CAT_PENDING_PLUGINS__ = window.__THREE_CAT_PENDING_PLUGINS__ || {};
    window.__THREE_CAT_PENDING_PLUGINS__[PLUGIN_ID] = pluginApi;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => {
        if (!host) init({ app: window.ThreeCatApp || window.app || null }).catch((err) => console.error(err));
      }, { once: true });
    } else if (!host && (window.ThreeCatApp || window.app)) {
      init({ app: window.ThreeCatApp || window.app }).catch((err) => console.error(err));
    }
  }
})();