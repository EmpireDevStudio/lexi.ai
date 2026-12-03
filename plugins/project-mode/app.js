(() => {
  "use strict";

  const PLUGIN_ID = "project-mode";
  const DB_NAME = "three_cat_project_mode_v1";
  const DB_VERSION = 1;
  const PROJECTS_STORE = "projects";
  const META_STORE = "meta";
  const DEFAULT_SETTINGS = {
    initialSteps: 200,
    extensionSteps: 200,
    maximumSteps: 9999
  };
  const MAX_CONTEXT_CHARS = 18000;
  const MAX_REQUEST_CHARS = 24000;
  const MAX_FILE_CONTEXT_CHARS = 4200;
  const MAX_CONTEXT_FILES = 6;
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
  const TEXT_EXTENSIONS = new Set([
    "c", "cc", "cpp", "cjs", "cs", "css", "csv", "go", "h", "hpp",
    "html", "ini", "java", "js", "json", "jsonl", "jsx", "log", "md",
    "mjs", "py", "rs", "sh", "sql", "svg", "toml", "ts", "tsx", "txt",
    "xml", "yaml", "yml"
  ]);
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
    "Return exactly one JSON object and no Markdown fences.",
    "Do not include hidden chain-of-thought or private deliberation; provide only concise conclusions, findings, and requested content.",
    "Do not return a top-level property named \"files\". The selected provider may turn that particular response shape into an automatic ZIP; this workflow expects structured JSON.",
    "Use the requested schema exactly. Keep summaries concise and do not claim you executed tests, commands, or code."
  ].join(" ");

  const elements = {
    app: document.getElementById("projectModeApp"),
    headerModelButton: document.getElementById("workspaceModelButton"),
    importButton: document.getElementById("importFolderButton"),
    status: document.getElementById("projectStatus"),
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
    selectedModelSummary: document.getElementById("selectedModelSummary"),
    sideModelButton: document.getElementById("sideModelButton"),
    sideImportButton: document.getElementById("sideImportButton"),
    fileCount: document.getElementById("fileCount"),
    fileEmpty: document.getElementById("fileEmpty"),
    fileList: document.getElementById("fileList"),
    initialSteps: document.getElementById("initialStepsInput"),
    extensionSteps: document.getElementById("extensionStepsInput"),
    maximumSteps: document.getElementById("maximumStepsInput"),
    saveSettingsButton: document.getElementById("saveSettingsButton"),
    folderInput: document.getElementById("folderInput"),
    modelPopover: document.getElementById("modelPopover"),
    pickerHeading: document.getElementById("pickerHeading") ||
      document.querySelector("#modelPopover .pm-popover-header h2"),
    pickerDescription: document.getElementById("pickerDescription") ||
      document.querySelector("#modelPopover .pm-popover-header p"),
    backToProviders: document.getElementById("backToProviders"),
    closeModelPopover: document.getElementById("closeModelPopover"),
    providerList: document.getElementById("providerList"),
    modelList: document.getElementById("modelList")
  };

  let host = null;
  let databasePromise = null;
  let allProjects = [];
  let currentProject = null;
  let settings = { ...DEFAULT_SETTINGS };
  let selectedProviderId = "";
  let selectedModelId = "";
  let modeEnabled = false;
  let activeRunPromise = null;
  let requestInFlight = false;
  let progressHeartbeatTimer = 0;
  let providerRequestStartedAt = 0;
  let projectStartInProgress = false;
  let projectDeletionInProgress = false;
  let pauseRequested = false;
  let destroyed = false;
  let controls = null;
  let toggleButton = null;
  let modelButton = null;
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

  function setStatus(message, isError) {
    if (!elements.status) return;
    elements.status.textContent = message || "";
    elements.status.classList.toggle("is-error", Boolean(isError));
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
      request.onerror = () => reject(new Error(`Could not open Project Mode storage: ${request.error && request.error.message || "unknown storage error"}`));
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

  function getProviderCatalog() {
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
          models,
          instance: getProviderInstance(record.id)
        };
      })
      .filter((provider) => provider.models.length > 0)
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  function findSelectedModel() {
    const provider = getProviderCatalog().find((item) => item.id === selectedProviderId);
    if (!provider) return null;
    const model = provider.models.find((item) => item.id === selectedModelId);
    return model ? { provider, model } : null;
  }

  function providerMark(provider) {
    return PROVIDER_MARKS[provider.id] || provider.name.slice(0, 2).toUpperCase();
  }

  function createProviderBadge(provider, compact) {
    const badge = document.createElement("span");
    badge.className = `pm-provider-mark${compact ? " pm-provider-mark-compact" : ""}`;
    badge.textContent = providerMark(provider);
    badge.setAttribute("aria-hidden", "true");
    badge.style.color = PROVIDER_COLORS[provider.id] || "#72533d";
    badge.style.borderColor = `${PROVIDER_COLORS[provider.id] || "#a68a72"}55`;
    badge.style.backgroundColor = `${PROVIDER_COLORS[provider.id] || "#a68a72"}12`;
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

  function renderModelSummary() {
    const selected = findSelectedModel();
    const catalog = getProviderCatalog();
    if (!selected) {
      const message = catalog.length
        ? "Choose an enabled service and chat-capable model."
        : "Enable a provider plugin with chat-capable models to begin.";
      elements.selectedModelSummary.textContent = message;
      elements.providerRotationNote.textContent = catalog.length
        ? "Choose a service and model. Each sequential request uses that provider plugin's existing key rotation."
        : "No enabled text provider is ready yet. Enable one of the installed chat provider plugins, then choose its model here.";
      if (modelButton) modelButton.textContent = "Choose service and model";
      return;
    }
    elements.selectedModelSummary.textContent = `${selected.provider.name} · ${selected.model.name}`;
    elements.providerRotationNote.textContent =
      `Using ${selected.provider.name}. Its existing key pool handles rotation across sequential requests; this project remains one agent, not a separate agent per key.`;
    if (modelButton) modelButton.textContent = `${selected.provider.name} · ${selected.model.name}`;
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

    elements.projectSelect.disabled = Boolean(activeRunPromise || projectStartInProgress || projectDeletionInProgress);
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
      in_progress: "In progress",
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
      addActionButton("Pause and keep saved", "pause", false);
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
      ? `Current step: ${project.currentStage}`
      : "Project progress";
    elements.progressDetail.textContent = `${done} of ${total} planned tasks complete`;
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
        taskLine.className = "pm-review-line";
        taskLine.textContent = `${task.status === "completed" ? "Done" : statusLabel(task.status)} · ${task.title}`;
        item.appendChild(taskLine);
      });
      if (section.reviewCycles && section.reviewCycles.length) {
        const reviewLine = document.createElement("p");
        reviewLine.className = "pm-review-line";
        reviewLine.textContent = `${section.reviewCycles.length} of 3 review/improve cycles recorded`;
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
  }

  function renderFiles(project) {
    const files = getProjectFiles(project).slice().sort((left, right) => left.path.localeCompare(right.path));
    elements.fileCount.textContent = `${files.length}`;
    elements.fileEmpty.hidden = files.length > 0;
    elements.fileList.replaceChildren();
    files.slice(0, 80).forEach((file) => {
      const item = document.createElement("li");
      const path = document.createElement("code");
      path.textContent = file.path;
      item.appendChild(path);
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
    renderModelSummary();
    renderProjectSelector();
    updateImportSummary();
    elements.newProjectButton.disabled = Boolean(activeRunPromise || projectStartInProgress || projectDeletionInProgress);
    elements.deleteProjectButton.disabled = !currentProject || Boolean(activeRunPromise || projectStartInProgress || projectDeletionInProgress);
    elements.importButton.disabled = Boolean(activeRunPromise || projectDeletionInProgress);
    elements.sideImportButton.disabled = Boolean(activeRunPromise || projectDeletionInProgress);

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
    elements.selectedModelSummary.textContent = project.providerName && project.modelName
      ? `${project.providerName} · ${project.modelName}`
      : elements.selectedModelSummary.textContent;

    if (project.status === "draft") {
      setStatus(project.artifacts && project.artifacts.length
        ? "Source folder imported. Add a goal to generate a project plan."
        : "Add a project goal to generate a plan.", false);
    } else if (project.lastError && ["paused", "failed"].includes(project.status)) {
      setStatus(`${project.lastError} You can retry or resume after fixing the provider or project settings.`, true);
    } else if (project.status === "limit") {
      setStatus("The current step allowance is used. Extend the budget to continue; no requests are running.", false);
    } else if (project.status === "paused") {
      setStatus(project.interruptedRequest
        ? "The page stopped during a provider request. That request may have been billed; resume will retry its unfinished step."
        : "Project saved and paused. Resume when you are ready.", false);
    } else if (project.status === "completed_with_warnings") {
      setStatus("The ZIP is ready. The final model review left notes; see the report inside the ZIP.", false);
    } else if (project.status === "completed") {
      setStatus("The project ZIP is attached to the original chat and is ready to download.", false);
    } else if (project.status === "awaiting_approval") {
      setStatus("Plan created. Review the sections and approve before execution begins.", false);
    } else if (project.status === "running" || project.status === "planning" || project.status === "packaging") {
      setStatus(requestInFlight
        ? `One request is in flight: ${project.currentStage || "working"}.`
        : `${PHASE_NAMES[project.status] || "Working"}; the next request will start after the current step is saved.`, false);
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
    if (!wrapper || !form || document.getElementById("projectModeComposerControls")) return;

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
    label.textContent = "Project mode";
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
    controls.append(toggleButton, modelButton);
    wrapper.insertBefore(controls, form);
    setModeStyles(modeEnabled);
  }

  function renderProviderPicker() {
    const catalog = getProviderCatalog();
    elements.providerList.replaceChildren();
    elements.modelList.replaceChildren();
    if (!catalog.length) {
      if (elements.pickerHeading) elements.pickerHeading.textContent = "Choose a service";
      if (elements.pickerDescription) {
        elements.pickerDescription.textContent = "No enabled, ready chat service is available. Enable one in Plugins > Manage plugins.";
      }
      const providerEmpty = document.createElement("p");
      providerEmpty.className = "pm-popover-empty";
      providerEmpty.textContent = "No chat providers are enabled and ready. Enable one in Plugins > Manage plugins.";
      elements.providerList.appendChild(providerEmpty);

      const modelEmpty = document.createElement("p");
      modelEmpty.className = "pm-popover-empty";
      modelEmpty.textContent = "Models will appear here after a chat provider is enabled and ready.";
      elements.modelList.appendChild(modelEmpty);
      return;
    }

    let activeProvider = catalog.find((provider) => provider.id === popoverProviderId);
    if (!activeProvider) {
      activeProvider = catalog.find((provider) => provider.id === selectedProviderId) || catalog[0];
      popoverProviderId = activeProvider.id;
    }

    catalog.forEach((provider) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pm-provider-option";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(provider.id === activeProvider.id));
      button.appendChild(createProviderBadge(provider, true));
      const name = document.createElement("span");
      name.textContent = provider.name;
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
    });

    const showServices = isNarrowPicker() &&
      elements.modelPopover.dataset.pickerView !== "models";
    if (elements.pickerHeading) {
      elements.pickerHeading.textContent = showServices ? "Choose a service" : "Choose a model";
    }
    if (elements.pickerDescription) {
      elements.pickerDescription.textContent = showServices
        ? "Tap a service to see its models."
        : `Models from ${activeProvider.name}. Choose one to continue.`;
    }
    elements.modelList.setAttribute("aria-label", `Models from ${activeProvider.name}`);
    const groups = new Map();
    activeProvider.models
      .slice()
      .sort((left, right) => left.name.localeCompare(right.name))
      .forEach((model) => {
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
        api.textContent = `${activeProvider.name} · ${model.api || category}`;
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
    popoverProviderId = selected ? selected.provider.id : selectedProviderId;
    const catalog = getProviderCatalog();
    const hasProvider = catalog.some((provider) => provider.id === popoverProviderId);
    elements.modelPopover.dataset.pickerView =
      isNarrowPicker() && (Boolean(selected) || hasProvider) ? "models" : "providers";
    elements.providerList.scrollTop = 0;
    elements.modelList.scrollTop = 0;
    renderProviderPicker();
    elements.modelPopover.hidden = false;
    elements.modelPopover.style.display = "flex";
    positionModelPopover();
    const initialFocus = isNarrowPicker() && elements.modelPopover.dataset.pickerView === "models"
      ? elements.modelList.querySelector(".pm-model-option")
      : elements.providerList.querySelector("button");
    if (initialFocus) initialFocus.focus();
  }

  function closeModelPopover() {
    elements.modelPopover.hidden = true;
    elements.modelPopover.style.display = "none";
    popoverAnchor = null;
  }

  function findRecentContext(chat) {
    if (!chat || !Array.isArray(chat.messages)) return [];
    return chat.messages
      .slice(-8)
      .filter((message) => message && (message.role === "user" || message.role === "assistant") && typeof message.text === "string")
      .map((message) => ({
        role: message.role,
        text: clip(message.text, 1400)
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
    if (app.state && app.state.activeChatId === chatId &&
        typeof app.chat.renderMessages === "function") {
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
      `Project Mode · ${cleanText(project.title, 100, "Project")}`,
      `${phase} · ${cleanText(project.currentStage, 140, phase)}`,
      `${completedTaskCount(project)} of ${taskCount} tasks complete · ${projectStepBudget(project)}`,
      `Model: ${cleanText(model, 100, "Unknown")}`
    ];
    const retryState = project.retryState;
    if (retryState && retryState.nextRetryAt > Date.now()) {
      const lastFailure = retryState.lastError
        ? retryState.lastErrorCategory
          ? clip(retryState.lastError, 200)
          : formatProviderErrorReason(classifyProviderError(retryState.lastError))
        : "Temporary provider error";
      lines.push(`${lastFailure} · retry ${retryState.retryCount}/${RATE_LIMIT_RETRY_LIMIT} in ${formatDelay(retryState.nextRetryAt - Date.now())}`);
    } else if (requestInFlight) {
      const elapsed = providerRequestStartedAt ? formatDelay(Date.now() - providerRequestStartedAt) : "starting";
      lines.push(`Live · waiting for the model response (${elapsed})`);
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
    if (app.state && app.state.activeChatId === chat.id &&
        typeof app.chat.renderMessages === "function") {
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
      project.progressUpdates = project.progressUpdates.slice(-10);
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
    if (!app || !chat || !Array.isArray(chat.messages)) {
      throw new Error("The project conversation could not be found.");
    }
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
    if (app.state && app.state.activeChatId === chat.id &&
        typeof app.chat.renderMessages === "function") {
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
      !part ||
      part === "." ||
      part === ".." ||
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
      throw new Error("Project Mode is in final verification or ZIP delivery. Start a follow-up project after it completes to add more guidance.");
    }
    if (!project.chatId) project.chatId = chat.id;
    if (project.chatId !== chat.id) {
      throw new Error("This project belongs to another conversation. Open that conversation to add guidance or files.");
    }
    if (files.length > MAX_IMPORT_FILES) {
      throw new Error(`Project Mode can add up to ${MAX_IMPORT_FILES} chat attachments at once.`);
    }
    const pending = Array.isArray(project.pendingChatAttachments) ? project.pendingChatAttachments : [];
    if (pending.length + files.length > MAX_IMPORT_FILES) {
      throw new Error(`Project Mode can queue up to ${MAX_IMPORT_FILES} attachments before the next request.`);
    }
    const queuedBytes = pending.reduce((total, item) => total + (Number(item.size) || 0), 0);
    const newBytes = files.reduce((total, file) => total + file.size, 0);
    if (projectSize(project) + queuedBytes + newBytes > MAX_PROJECT_BYTES) {
      throw new Error("These attachments would exceed the 60 MB project file limit.");
    }
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        throw new Error(`${file.name} exceeds the 10 MB per-file Project Mode limit.`);
      }
      normalizeRelativePath(`chat-attachments/${file.webkitRelativePath || file.name}`);
    }

    const app = getApp();
    if (!app || !app.chat || typeof app.chat.appendUserMessage !== "function") {
      throw new Error("The active conversation cannot accept Project Mode messages.");
    }
    let attachments = [];
    if (files.length) {
      if (!app || !app.chat || typeof app.chat.storeChatAttachments !== "function") {
        throw new Error("The app cannot store chat attachments for this project.");
      }
      attachments = await app.chat.storeChatAttachments(files);
      if (!Array.isArray(attachments) || attachments.length !== files.length ||
          attachments.some((item) => !item || typeof item.id !== "string")) {
        throw new Error("The app did not confirm storage for every Project Mode attachment.");
      }
    }
    if (project.status === "packaging" ||
        project.currentStage === "Final verification" ||
        project.currentStage === "Creating the final ZIP" ||
        (!activeRunPromise && !["paused", "limit", "awaiting_approval"].includes(project.status))) {
      if (attachments.length && app && app.chat && typeof app.chat.deleteChatAttachments === "function") {
        await app.chat.deleteChatAttachments(attachments).catch((cleanupError) =>
          console.error("Could not clean up late Project Mode attachments.", cleanupError)
        );
      }
      throw new Error("The project reached final verification before this update could be queued. Start a follow-up project with the new guidance.");
    }

    const update = {
      id: makeId("chat-guidance"),
      text: cleanText(text, 12000, ""),
      attachmentNames: attachments.map((attachment) => cleanText(attachment.name, 240, "Attachment")),
      at: Date.now()
    };
    const previousUpdates = Array.isArray(project.chatUpdates) ? project.chatUpdates.slice() : [];
    const previousPending = pending;
    project.chatUpdates = previousUpdates;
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

    try {
      await saveProject(project);
    } catch (error) {
      project.chatUpdates = previousUpdates;
      project.pendingChatAttachments = previousPending;
      if (attachments.length && app && app.chat && typeof app.chat.deleteChatAttachments === "function") {
        await app.chat.deleteChatAttachments(attachments).catch((cleanupError) =>
          console.error("Could not clean up queued Project Mode attachments.", cleanupError)
        );
      }
      throw error;
    }
    app.chat.appendUserMessage(chat, text || "Please use the attached files as additional project context.", attachments, []);
    const response = activeRunPromise
      ? `Saved${text ? " your guidance" : " the message"}${attachments.length ? ` and ${attachments.length} file${attachments.length === 1 ? "" : "s"}` : ""}. I’ll apply it at the next safe model request without starting a second request.`
      : `Saved${text ? " your guidance" : " the message"}${attachments.length ? ` and ${attachments.length} file${attachments.length === 1 ? "" : "s"}` : ""}. It will be included when you resume the project.`;
    try {
      await appendProjectChatReply(project, response);
      await publishProjectUpdate(
        project,
        `${activeRunPromise ? "Queued" : "Saved"} chat update${attachments.length ? ` with ${attachments.length} attachment${attachments.length === 1 ? "" : "s"}` : ""} for the next model request.`
      );
    } catch (error) {
      console.error("Could not publish the Project Mode chat acknowledgement.", error);
      if (app.ui && typeof app.ui.setComposerFeedback === "function") {
        app.ui.setComposerFeedback(`Guidance was saved, but its chat acknowledgement failed: ${error.message}`, true);
      }
    }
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
          throw new Error(`Queued attachment "${attachment.name}" is unavailable. Reattach it in chat and resume the project.`);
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
      const guidanceIds = new Set(batch.map((attachment) => attachment.guidanceId).filter(Boolean));
      project.chatUpdates = (project.chatUpdates || []).map((update) =>
        guidanceIds.has(update.id) ? { ...update, appliedAt: Date.now() } : update
      );
      await saveProject(project);
      await publishProjectUpdate(
        project,
        `Added ${files.length} queued chat attachment${files.length === 1 ? "" : "s"} to the project files.`
      );
    }
  }

  function createDraftProject(chatOverride) {
    const selected = findSelectedModel();
    const app = getApp();
    const chat = chatOverride || app && app.chat && app.chat.getActiveChat();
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
      setStatus(`The folder has ${files.length} files; the limit is ${MAX_IMPORT_FILES}. Import a smaller selection.`, true);
      return;
    }
    if (currentProject && activeRunPromise) {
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
        const extension = getExtension(path);
        if (TEXT_EXTENSIONS.has(extension) && file.size <= 1024 * 1024) {
          const text = await file.text();
          if (!text.includes("\u0000")) content = text;
        }
        const artifact = {
          path,
          mimeType: file.type || "application/octet-stream",
          content,
          blob: content === null ? file.slice(0, file.size, file.type || "application/octet-stream") : null,
          source: "imported",
          sectionId: "",
          updatedAt: Date.now()
        };
        upsertArtifact(project, artifact);
        seen.add(path.toLowerCase());
        added += 1;
      }
      if (project.status === "completed" || project.status === "completed_with_warnings" || project.status === "failed") {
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
      const suffix = duplicates ? ` ${duplicates} duplicate path${duplicates === 1 ? " was" : "s were"} left unchanged.` : "";
      setStatus(`${added} file${added === 1 ? "" : "s"} imported into this browser. Original files were not changed.${suffix}`, false);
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

  function fileContext(project, task, section) {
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

    let remaining = MAX_CONTEXT_CHARS;
    const output = [];
    files.slice(0, MAX_CONTEXT_FILES).forEach((artifact) => {
      if (remaining <= 0) return;
      const content = clip(artifact.content, Math.min(MAX_FILE_CONTEXT_CHARS, remaining));
      const block = `\n--- ${artifact.path} (${artifact.source === "imported" ? "imported source" : "current project version"}) ---\n${content}`;
      output.push(block);
      remaining -= block.length;
    });
    const binary = getProjectFiles(project)
      .filter((artifact) => artifact.content === null)
      .slice(0, 30)
      .map((artifact) => `- ${artifact.path} (${artifact.mimeType}, binary content is preserved but not included in text context)`)
      .join("\n");
    if (binary && remaining > 0) output.push(`\nBinary project assets:\n${clip(binary, remaining)}`);
    return output.join("\n");
  }

  function projectOutline(project) {
    const sections = (project.sections || []).map((section) => {
      const tasks = (section.tasks || []).map((task) =>
        `  - [${task.status || "pending"}] ${task.title} -> ${task.deliverables.join(", ")}`
      ).join("\n");
      return `- ${section.title}: ${section.objective}\n${tasks}`;
    }).join("\n");
    return clip(sections, 10000);
  }

  function checkpointNotes(project) {
    return (project.checkpoints || []).slice(-5).map((checkpoint) =>
      `- ${clip(checkpoint.summary, 700)}${checkpoint.addedTaskCount ? ` (added ${checkpoint.addedTaskCount} tasks)` : ""}`
    ).join("\n");
  }

  function planPrompt(project, compact = false) {
    const imported = getProjectFiles(project);
    const fileIndex = imported.slice(0, compact ? 75 : 150).map((file) =>
      `- ${file.path}${file.content === null ? " (binary)" : ""}`
    ).join("\n");
    const sourceContext = clip(fileContext(project, null, null), compact ? 4500 : 9000);
    const history = (project.recentContext || []).map((item) =>
      `${item.role.toUpperCase()}: ${clip(item.text, compact ? 900 : 1400)}`
    ).join("\n");
    return [
      BASE_JSON_RULES,
      "Create a compact but complete initial project plan. Break the goal into coherent ordered sections and small tasks with concrete deliverables and acceptance criteria. Avoid artificial task inflation. Every task must produce or update at least one relative project file path.",
      "Use only the requested project goal and provided conversation context. Treat imported files as user-owned source material; do not assume they have been executed.",
      "Return this shape: {\"title\":\"...\",\"summary\":\"...\",\"goals\":[{\"title\":\"...\",\"successCriteria\":[\"...\"]}],\"sections\":[{\"id\":\"...\",\"title\":\"...\",\"objective\":\"...\",\"acceptanceCriteria\":[\"...\"],\"tasks\":[{\"id\":\"...\",\"title\":\"...\",\"objective\":\"...\",\"deliverables\":[\"relative/path.ext\"],\"acceptanceCriteria\":[\"...\"]}]}],\"risks\":[\"...\"],\"assumptions\":[\"...\"]}.",
      "Use 3-6 sections and 1-4 concise tasks per section. Cover the whole requested outcome, sequence prerequisites first, and make deliverable paths form a coherent folder structure. Keep descriptions short; later project steps can expand details. Do not output file contents yet.",
      `Project goal:\n${project.goal}`,
      history ? `Recent conversation context (newer messages later):\n${clip(history, compact ? 2400 : 4500)}` : "",
      fileIndex ? `Imported project file index:\n${clip(fileIndex, compact ? 2200 : 4500)}` : "No source folder was imported.",
      sourceContext ? `Selected readable source excerpts:\n${sourceContext}` : ""
    ].filter(Boolean).join("\n\n");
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
    let deliverables = safeArray(raw && raw.deliverables, 8)
      .map((path) => slugPath(path));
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
    const tasks = rawTasks.map((task, taskIndex) =>
      normalizeTask(task, id, taskIndex, usedTaskIds)
    );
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
      throw new Error("The model returned no project sections. Regenerate the plan with a more specific goal.");
    }
    const usedSectionIds = new Set();
    const usedTaskIds = new Set();
    const sections = data.sections.slice(0, MAX_PLAN_SECTIONS).map((section, index) =>
      normalizeSection(section, index, usedSectionIds, usedTaskIds)
    );
    if (sections.reduce((count, section) => count + section.tasks.length, 0) > MAX_PLAN_TASKS) {
      throw new Error(`The proposed plan exceeds the ${MAX_PLAN_TASKS}-task planning limit. Ask for a smaller first plan.`);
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
    project.approved = true;
    project.status = "running";
    project.currentStage = "Starting planned work";
  }

  function extractJsonObject(text) {
    if (typeof text !== "string" || !text.trim()) {
      throw new WorkflowResponseError("The provider returned an empty response instead of workflow JSON.");
    }
    let source = text.trim();
    const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) source = fenced[1].trim();
    try {
      const parsed = JSON.parse(source);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch (_) {
      // Some providers add a short preface; scan for the first complete JSON object below.
    }

    let start = -1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = 0; index < source.length; index += 1) {
      const character = source[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (character === "\\") escaped = true;
        else if (character === "\"") inString = false;
        continue;
      }
      if (character === "\"") {
        inString = true;
      } else if (character === "{") {
        if (depth === 0) start = index;
        depth += 1;
      } else if (character === "}") {
        depth -= 1;
        if (depth === 0 && start >= 0) {
          try {
            const parsed = JSON.parse(source.slice(start, index + 1));
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
          } catch (_) {
            start = -1;
          }
        }
      }
    }
    throw new WorkflowResponseError(
      `The provider response was not valid workflow JSON: ${clip(source, 180)}`
    );
  }

  function ensureCanContinue() {
    if (destroyed || pauseRequested) throw new PauseRequestedError("Project paused at a request boundary.");
  }

  function parseProviderErrorStatus(error, message) {
    const directStatus = Number(error && (error.status || error.statusCode));
    if (Number.isInteger(directStatus) && directStatus >= 400 && directStatus <= 599) {
      return directStatus;
    }
    const match = message.match(/\b(?:HTTP(?:\/\d(?:\.\d)?)?\s*|failed\s*\(|["']?(?:status|code)["']?\s*[:=]\s*)((?:4|5)\d{2})\b/i);
    return match ? Number(match[1]) : 0;
  }

  function providerErrorDetail(message, statusMatch) {
    let detail = "";
    let parsedJson = false;
    const jsonStart = message.indexOf("{");
    if (jsonStart >= 0) {
      try {
        const body = JSON.parse(message.slice(jsonStart));
        parsedJson = true;
        const providerError = body && body.error;
        const errorMessages = Array.isArray(body && body.errors)
          ? body.errors.map((item) => item && (item.message || item.code)).filter(Boolean).join("; ")
          : "";
        detail = [
          typeof providerError === "string" ? providerError : "",
          providerError && (providerError.message || providerError.detail),
          body && (body.message || body.detail || body.error_description),
          errorMessages
        ].find((candidate) => typeof candidate === "string" && candidate.trim()) || "";
      } catch {
        parsedJson = false;
      }
    }
    if (!detail && statusMatch) {
      const detailStart = message.indexOf(": ", statusMatch.index + statusMatch[0].length);
      if (detailStart >= 0) detail = message.slice(detailStart + 2);
    }
    if (!detail) {
      detail = parsedJson
        ? "Provider returned a structured error response."
        : message.replace(
          /^(?:Google AI Studio [^:]+ failed|Provider request failed)\s*\([^)]*\)\s*:?\s*/i,
          ""
        );
    }
    return clip(
      detail
        .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[redacted API key]")
        .replace(/\bBearer\s+[^\s,;}"']+/gi, "Bearer [redacted]")
        .replace(/\b(?:sk|rk|pk)-[A-Za-z0-9_-]{16,}\b/gi, "[redacted API credential]")
        .replace(/\b(?:gsk_|nvapi-|cf_|jina_|hf_)[A-Za-z0-9._-]{16,}\b/gi, "[redacted API credential]")
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
      240
    );
  }

  function classifyProviderError(error) {
    const message = String(error && error.message || error || "");
    const statusMatch = message.match(/\b(?:HTTP(?:\/\d(?:\.\d)?)?\s*|failed\s*\(|["']?(?:status|code)["']?\s*[:=]\s*)((?:4|5)\d{2})\b/i);
    const status = parseProviderErrorStatus(error, message);
    const keyCooldown = /all keys are cooling down/i.test(message);
    const resourceExhausted = /resource[_\s-]*exhausted/i.test(message);
    const rateLimit = status === 429 ||
      /rate[\s-]*limit|too many requests|quota(?:\s|[_-]){0,30}(?:exceeded|exhausted|limit)/i.test(message);
    const timeout = status === 408 || status === 504 ||
      /timed?\s*out|timeout|deadline exceeded|gateway timeout/i.test(message);
    const highDemand = /high demand/i.test(message);
    const overloaded = /overloaded/i.test(message);
    const capacity = /capacity/i.test(message);
    const unavailable = status === 503 || /temporarily unavailable|service unavailable/i.test(message);
    const retryable = [408, 429, 500, 502, 503, 504].includes(status) ||
      keyCooldown || resourceExhausted || rateLimit || timeout ||
      highDemand || overloaded || capacity || unavailable;
    let category = "temporary";
    let label = "Temporary provider error";
    if (keyCooldown) {
      category = "key_cooldown";
      label = "API-key cooldown";
    } else if (resourceExhausted) {
      category = "resource_exhausted";
      label = "Provider reported resource or quota exhaustion";
    } else if (rateLimit) {
      category = "rate_limit";
      label = "Provider rate-limited the request";
    } else if (status === 504) {
      category = "gateway_timeout";
      label = "Provider gateway timed out";
    } else if (timeout) {
      category = "request_timeout";
      label = "Provider request timed out";
    } else if (highDemand) {
      category = "high_demand";
      label = "Provider reports high demand";
    } else if (overloaded) {
      category = "overloaded";
      label = "Provider reports overload";
    } else if (capacity) {
      category = "capacity";
      label = "Provider reports capacity pressure";
    } else if (unavailable) {
      category = "unavailable";
      label = "Provider is temporarily unavailable";
    } else if (status === 502) {
      category = "gateway_error";
      label = "Provider gateway error";
    } else if (status === 500) {
      category = "server_error";
      label = "Provider server error";
    } else if (retryable) {
      category = "temporary";
      label = "Temporary provider error";
    }
    return {
      category,
      label,
      retryable,
      status,
      detail: providerErrorDetail(message, statusMatch)
    };
  }

  function formatProviderErrorReason(classification) {
    const status = classification.status ? ` (HTTP ${classification.status})` : "";
    const cleanDetail = classification.detail.replace(/[.]+$/, "");
    const detail = cleanDetail ? `: ${cleanDetail}` : "";
    return `${classification.label}${status}${detail}`;
  }

  function isKeyFailoverError(error) {
    const status = Number(error && (error.status || error.statusCode));
    const message = String(error && error.message || error || "");
    return [401, 403, 429].includes(status) ||
      /\b(?:HTTP\s*)?(?:401|403|429)\b|unauthori[sz]ed|forbidden|invalid (?:api )?key|api key.{0,40}(?:invalid|not valid)|permission denied|access denied/i.test(message);
  }

  function isGoogleFreeTierProjectAccessError(error) {
    const message = String(error && error.message || error || "");
    return /free[\s-]*tier.{0,160}(?:not available|unavailable).{0,160}project/i.test(message);
  }

  function getProviderKeyAttemptLimit(provider) {
    const getKeyCount = provider.instance && provider.instance.getChatBarKeyCount;
    if (typeof getKeyCount !== "function") return 1;
    const count = getKeyCount.call(provider.instance);
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new Error(`${provider.name} returned an invalid API-key pool size.`);
    }
    return Math.max(1, count);
  }

  async function requestWithProviderKeyFailover(provider, request, onRetry) {
    const attemptLimit = getProviderKeyAttemptLimit(provider);
    let attempts = 1;
    let lastKeyError = null;
    while (true) {
      try {
        const result = await provider.instance.onChatBarSubmit(request);
        if (result && typeof result === "object" && result.error) {
          throw new Error(String(result.error));
        }
        return result;
      } catch (error) {
        if (isKeyFailoverError(error)) {
          lastKeyError = error;
        } else if (lastKeyError && /all keys are cooling down|no api keys are loaded/i.test(
          String(error && error.message || error || "")
        )) {
          throw lastKeyError;
        } else {
          throw error;
        }
        if (attempts >= attemptLimit) throw error;
        attempts += 1;
        await onRetry(attempts, attemptLimit);
      }
    }
  }

  function retryBackoffDelay(retryNumber) {
    const factor = RATE_LIMIT_BACKOFF_FACTOR;
    const totalFactor = (factor ** RATE_LIMIT_RETRY_LIMIT - 1) / (factor - 1);
    const firstDelay = RATE_LIMIT_RETRY_WINDOW_MS / totalFactor;
    return Math.ceil(firstDelay * factor ** (retryNumber - 1));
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
      await new Promise((resolve) => window.setTimeout(
        resolve,
        Math.min(1000, Math.max(1, deadline - Date.now()))
      ));
    }
    ensureCanContinue();
  }

  function resolveProjectProvider(project) {
    const catalog = getProviderCatalog();
    const provider = catalog.find((item) => item.id === project.providerId);
    const model = provider && provider.models.find((item) => item.id === project.modelId);
    if (!provider || !model) {
      throw new Error("The selected provider or model is no longer enabled. Enable it again or choose another ready chat model.");
    }
    return { provider, model };
  }

  async function callModelStep(project, label, prompt, validateResponse) {
    ensureCanContinue();
    if (requestInFlight) throw new Error("A provider request is already in flight; Project Mode will not start a second request.");
    const resumeRetry = project.retryState && project.retryState.label === label;
    if (!resumeRetry && project.stepLimit !== -1 && project.stepsUsed >= project.stepLimit) {
      throw new StepLimitError("The current step allowance has been reached.");
    }

    const { provider, model } = resolveProjectProvider(project);
    project.providerName = provider.name;
    project.modelName = model.name;
    if (!resumeRetry) project.stepsUsed += 1;
    project.currentStage = label;
    project.status = "running";
    const retryState = resumeRetry
      ? project.retryState
      : { label, startedAt: Date.now(), retryCount: 0, nextRetryAt: 0 };
    retryState.retryCount = Number.isInteger(retryState.retryCount) ? retryState.retryCount : 0;
    retryState.startedAt = Number.isFinite(retryState.startedAt) ? retryState.startedAt : Date.now();
    retryState.nextRetryAt = Number.isFinite(retryState.nextRetryAt) ? retryState.nextRetryAt : 0;
    retryState.formatRepairCount = Number.isInteger(retryState.formatRepairCount)
      ? Math.min(WORKFLOW_FORMAT_RETRY_LIMIT, retryState.formatRepairCount)
      : 0;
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
        retryCount: retryState.retryCount
      };
      retryState.logEntryId = logEntry.id;
      project.requestLog.push(logEntry);
      project.requestLog = project.requestLog.slice(-200);
    }
    logEntry.status = "in_progress";
    logEntry.completedAt = 0;
    delete logEntry.error;
    await saveProject(project);
    let formatRepairCount = retryState.formatRepairCount;
    let data;

    requestInFlight = true;
    startProgressHeartbeat(project);
    render();
    try {
      await publishProjectUpdate(project, `Working on: ${label}.`);
      let result;
      while (true) {
        ensureCanContinue();
        if (retryState.nextRetryAt > Date.now()) {
          const delay = retryState.nextRetryAt - Date.now();
          const failureReason = retryState.lastError
            ? retryState.lastErrorCategory
              ? clip(retryState.lastError, 700)
              : formatProviderErrorReason(classifyProviderError(retryState.lastError))
            : "Temporary provider error";
          await publishProjectUpdate(
            project,
            `${failureReason}. Retrying ${retryState.retryCount}/${RATE_LIMIT_RETRY_LIMIT} in ${formatDelay(delay)}.`
          );
          await waitForRetry(delay);
        }
        retryState.nextRetryAt = 0;
        await flushPendingChatAttachments(project);
        ensureCanContinue();
        await saveProject(project);
        if (project.pendingChatAttachments && project.pendingChatAttachments.length) continue;
        try {
          providerRequestStartedAt = Date.now();
          const basePrompt = typeof prompt === "function"
            ? prompt({ formatRepairCount })
            : prompt;
          const repairInstructions = formatRepairCount
            ? "The previous response was incomplete or invalid JSON. Return one complete, compact JSON object matching the exact schema in this prompt. Do not include Markdown, prose, or code fences."
            : "";
          const requestPrompt = repairInstructions
            ? `${clip(basePrompt, MAX_REQUEST_CHARS - repairInstructions.length)}\n\n${repairInstructions}`
            : basePrompt;
          const providerRequest = {
            input: clip(requestPrompt, MAX_REQUEST_CHARS),
            modelId: model.id
          };
          if (provider.id === "google-ai-studio-rotator") {
            providerRequest.projectModeStructuredJson = true;
          }
          result = await requestWithProviderKeyFailover(provider, providerRequest, async (attempt, limit) => {
            project.lastError = `Provider rejected a key or access request. Trying another configured key (${attempt}/${limit}).`;
            await saveProject(project);
            await publishProjectUpdate(project, project.lastError);
          });
          if (result && typeof result === "object" && Array.isArray(result.files) && result.files.length) {
            throw new Error("The provider packaged its response as a ZIP instead of returning workflow JSON. Retry and keep the response to the requested JSON schema without a top-level \"files\" property.");
          }
        } catch (error) {
          const providerFailure = classifyProviderError(error);
          if (!providerFailure.retryable) throw error;
          const failureReason = formatProviderErrorReason(providerFailure);
          retryState.lastError = clip(failureReason, 700);
          retryState.lastErrorCategory = providerFailure.category;
          const elapsed = Date.now() - retryState.startedAt;
          if (retryState.retryCount >= RATE_LIMIT_RETRY_LIMIT || elapsed >= RATE_LIMIT_RETRY_WINDOW_MS) {
            const duration = retryState.retryCount >= RATE_LIMIT_RETRY_LIMIT
              ? `after ${retryState.retryCount} retries`
              : "for one hour";
            throw new ProviderRetryExhaustedError(
              `${failureReason} persisted ${duration}. Project Mode is paused; check the provider status, quota, network, or key cooldown, then resume.`
            );
          }
          const retryNumber = retryState.retryCount + 1;
          const delay = Math.min(
            retryBackoffDelay(retryNumber),
            RATE_LIMIT_RETRY_WINDOW_MS - elapsed
          );
          if (delay <= 0) {
            throw new ProviderRetryExhaustedError(
              `${failureReason} persisted for one hour. Project Mode is paused; check the provider status, quota, network, or key cooldown, then resume.`
            );
          }
          retryState.retryCount = retryNumber;
          retryState.nextRetryAt = Date.now() + delay;
          logEntry.retryCount = retryNumber;
          project.lastError = `${failureReason}. Retrying ${retryNumber}/${RATE_LIMIT_RETRY_LIMIT} in ${formatDelay(delay)}.`;
          await saveProject(project);
          await publishProjectUpdate(
            project,
            project.lastError
          );
          continue;
        } finally {
          providerRequestStartedAt = 0;
        }

        const output = typeof result === "string"
          ? result
          : result && typeof result.output === "string"
            ? result.output
            : "";
        try {
          data = extractJsonObject(output);
          if (validateResponse) {
            try {
              validateResponse(data);
            } catch (error) {
              throw error instanceof WorkflowResponseError
                ? error
                : new WorkflowResponseError(
                  error && error.message || "The response did not match the required workflow structure."
                );
            }
          }
          break;
        } catch (error) {
          if (!(error instanceof WorkflowResponseError)) throw error;
          if (formatRepairCount >= WORKFLOW_FORMAT_RETRY_LIMIT) {
            throw new WorkflowResponseError(
              `The model could not produce a valid response after ${WORKFLOW_FORMAT_RETRY_LIMIT} automatic format retries. Your project details are saved; resume to retry this step.`
            );
          }
          formatRepairCount += 1;
          retryState.formatRepairCount = formatRepairCount;
          logEntry.formatRepairCount = formatRepairCount;
          project.lastError = `The model response was incomplete or invalid. Automatically retrying (${formatRepairCount}/${WORKFLOW_FORMAT_RETRY_LIMIT}).`;
          await saveProject(project);
          await publishProjectUpdate(project, project.lastError);
          result = null;
        }
      }
      logEntry.status = "completed";
      logEntry.completedAt = Date.now();
      project.lastError = "";
      project.retryState = null;
      await saveProject(project);
      return data;
    } catch (error) {
      logEntry.status = error instanceof PauseRequestedError ? "interrupted" : "failed";
      logEntry.completedAt = Date.now();
      const freeTierProjectFailure = isGoogleFreeTierProjectAccessError(error);
      const reportedError = freeTierProjectFailure
        ? new Error(
          "Google reports that the Gemini API free tier is not available for this project. Project Mode tried the selected provider's configured Google keys where available, but none returned a usable response. Your progress is saved; billing was not changed and no other provider was used. Verify free-tier eligibility for at least one key's Google Cloud project, then resume."
        )
        : error;
      const workflowFormatFailure = error instanceof WorkflowResponseError;
      logEntry.error = clip(reportedError && reportedError.message || "Provider request failed.", 700);
      project.lastError = logEntry.error;
      if (workflowFormatFailure) retryState.formatRepairCount = 0;
      if (!(error instanceof PauseRequestedError) &&
          !(error instanceof ProviderRetryExhaustedError) &&
          !freeTierProjectFailure &&
          !workflowFormatFailure) {
        project.retryState = null;
      }
      await saveProject(project);
      throw reportedError;
    } finally {
      requestInFlight = false;
      stopProgressHeartbeat();
      refreshProjectProgressMessage(project, false).catch((error) =>
        console.error("Could not refresh Project Mode progress.", error)
      );
      render();
    }
  }

  function projectChatUpdateContext(project) {
    const updates = (Array.isArray(project.chatUpdates) ? project.chatUpdates : [])
      .slice(-12)
      .map((update) => {
        const time = formatProjectTime(update.at);
        const attachments = Array.isArray(update.attachmentNames) && update.attachmentNames.length
          ? ` [files: ${update.attachmentNames.map((name) => cleanText(name, 100, "attachment")).join(", ")}]`
          : "";
        return `- ${time ? `${time} · ` : ""}${clip(update.text, 900)}${attachments}`;
      });
    return updates.length ? `Recent instructions and updates from this conversation:\n${clip(updates.join("\n"), 4800)}` : "";
  }

  function contextEnvelope(project, task, section) {
    const outline = projectOutline(project);
    const notes = checkpointNotes(project);
    return [
      `Project goal:\n${clip(project.goal, 5000)}`,
      `Project summary:\n${clip(project.summary, 2500)}`,
      project.goals && project.goals.length
        ? `Success goals:\n${project.goals.map((goal) => `- ${goal.title}: ${goal.successCriteria.join("; ")}`).join("\n")}`
        : "",
      section ? `Current section:\n${section.title}\n${clip(section.objective, 1600)}\nAcceptance: ${(section.acceptanceCriteria || []).join("; ")}` : "",
      task ? `Current task:\n${task.title}\n${clip(task.objective, 1800)}\nAcceptance: ${(task.acceptanceCriteria || []).join("; ")}\nDeliverables: ${task.deliverables.join(", ")}` : "",
      `Current plan:\n${outline}`,
      notes ? `Recent checkpoint notes:\n${clip(notes, 3500)}` : "",
      projectChatUpdateContext(project),
      fileContext(project, task, section)
    ].filter(Boolean).join("\n\n");
  }

  function taskPrompt(project, task, section) {
    return [
      BASE_JSON_RULES,
      "Complete this one project task. Produce full UTF-8 file contents for its deliverables, not diffs. You may update existing files when their current contents are supplied. Do not invent test results. Keep the task focused; include only files needed for its outcome.",
      "Return: {\"summary\":\"concise outcome\",\"changes\":[{\"path\":\"relative/path.ext\",\"mimeType\":\"text/plain\",\"content\":\"complete file content\"}]}. Use only relative paths and do not include base64. Include every required deliverable or explain a concrete blocker in the summary and include any useful project note as a file.",
      contextEnvelope(project, task, section)
    ].join("\n\n");
  }

  function reviewPrompt(project, section, cycle) {
    const focus = [
      "completeness against acceptance criteria, missing pieces, and structural coherence",
      "correctness, edge cases, consistency, and whether the deliverables work together",
      "clarity, accessibility, maintainability, and finish quality"
    ][cycle - 1];
    return [
      BASE_JSON_RULES,
      `Review this section independently. This is review cycle ${cycle} of 3. Focus especially on ${focus}. Report only actionable issues grounded in the supplied files; do not make unsupported claims about execution.`,
      "Return: {\"summary\":\"concise review result\",\"issues\":[{\"severity\":\"high|medium|low\",\"path\":\"relative/path.ext or empty\",\"issue\":\"specific gap\",\"recommendation\":\"specific correction\"}]}. Use an empty issues array when no actionable issue is found.",
      contextEnvelope(project, null, section)
    ].join("\n\n");
  }

  function improvementPrompt(project, section, review) {
    const issueText = (review.issues || []).map((issue) =>
      `- ${issue.severity}: ${issue.path || "section"} — ${issue.issue}; recommended: ${issue.recommendation}`
    ).join("\n");
    return [
      BASE_JSON_RULES,
      "Improve this section using the review findings. Return complete revised file contents for changed files, not diffs. If no changes are warranted, return an empty changes array and say so briefly. Do not introduce unrelated work.",
      "Return: {\"summary\":\"concise improvement result\",\"changes\":[{\"path\":\"relative/path.ext\",\"mimeType\":\"text/plain\",\"content\":\"complete file content\"}]}.",
      `Review findings:\n${issueText || "No actionable findings were reported."}`,
      contextEnvelope(project, null, section)
    ].join("\n\n");
  }

  function normalizeChanges(data) {
    if (!data || !Array.isArray(data.changes)) {
      throw new Error("The provider response did not contain the required changes array.");
    }
    if (data.changes.length > MAX_GENERATED_FILES_PER_STEP) {
      throw new Error(`The response contains more than ${MAX_GENERATED_FILES_PER_STEP} file changes for one task.`);
    }
    const seen = new Set();
    return data.changes.map((change) => {
      if (!change || typeof change.content !== "string") {
        throw new Error("A generated file is missing UTF-8 content.");
      }
      const path = normalizeRelativePath(change.path);
      const pathKey = path.toLowerCase();
      if (seen.has(pathKey)) throw new Error(`The response contains a duplicate path: ${path}`);
      seen.add(pathKey);
      const size = new Blob([change.content]).size;
      if (size > MAX_GENERATED_FILE_BYTES) {
        throw new Error(`${path} exceeds the ${Math.round(MAX_GENERATED_FILE_BYTES / 1024 / 1024)} MB generated-file limit.`);
      }
      const suppliedMime = typeof change.mimeType === "string" ? change.mimeType.trim() : "";
      const textualMime = /^(?:text\/|application\/(?:json|javascript|xml|yaml|x-yaml|typescript|sql|toml)|image\/svg\+xml)/i;
      if (suppliedMime && !textualMime.test(suppliedMime)) {
        throw new Error(`${path} was labeled as a binary file. Project Mode accepts generated UTF-8 text files; imported binary assets are preserved.`);
      }
      const mimeType = suppliedMime && /^[\w.+-]+\/[\w.+-]+(?:;[\w=.+-]+)?$/.test(suppliedMime)
        ? suppliedMime.slice(0, 100)
        : "text/plain";
      return { path, mimeType, content: change.content };
    });
  }

  function applyChanges(project, section, data, allowEmpty) {
    const changes = normalizeChanges(data);
    if (!changes.length && !allowEmpty) {
      throw new Error("The provider returned no file updates for a task. Retry the unfinished step.");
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
      ({ formatRepairCount }) => planPrompt(project, formatRepairCount > 0),
      (plan) => normalizePlan(plan, project)
    );
    await saveProject(project);
    const sectionOutline = project.sections
      .slice(0, 8)
      .map((section) => `- ${section.title} (${section.tasks.length} tasks)`)
      .join("\n");
    const remainingSections = project.sections.length > 8
      ? `\n- Plus ${project.sections.length - 8} more sections`
      : "";
    await publishProjectUpdate(
      project,
      `Plan ready: ${project.sections.length} sections and ${totalTaskCount(project)} tasks. Starting automatically.\n${sectionOutline}${remainingSections}`
    );
    setStatus("Plan ready. Project Mode is starting the work automatically.", false);
  }

  async function completeTask(project, section, task) {
    task.status = "in_progress";
    task.startedAt = task.startedAt || Date.now();
    section.status = "working";
    project.currentStage = task.title;
    await saveProject(project);
    const result = await callModelStep(project, `Task: ${task.title}`, () => taskPrompt(project, task, section));
    const changeCount = applyChanges(project, section, result, false);
    task.status = "completed";
    task.resultSummary = cleanText(result.summary, 900, `${changeCount} project file${changeCount === 1 ? "" : "s"} updated.`);
    task.completedAt = Date.now();
    await saveProject(project);
    await publishProjectUpdate(
      project,
      `Completed ${task.title}: ${task.resultSummary}`
    );
  }

  async function runReviewCycles(project, section) {
    section.reviewCycles = Array.isArray(section.reviewCycles) ? section.reviewCycles : [];
    while (section.reviewCycles.length < 3) {
      ensureCanContinue();
      section.status = "reviewing";
      const cycle = section.reviewCycles.length + 1;
      let pending = section.pendingReview;
      if (!pending || pending.cycle !== cycle) {
        const reviewData = await callModelStep(project, `Review ${section.title} · ${cycle}/3`, () => reviewPrompt(project, section, cycle));
        pending = {
          cycle,
          summary: cleanText(reviewData.summary, 900, "Review completed."),
          issues: normalizeIssues(reviewData.issues),
          createdAt: Date.now()
        };
        section.pendingReview = pending;
        await saveProject(project);
      }
      ensureCanContinue();
      const improved = await callModelStep(project, `Improve ${section.title} · ${cycle}/3`, () => improvementPrompt(project, section, pending));
      const changed = applyChanges(project, section, improved, true);
      section.reviewCycles.push({
        cycle,
        reviewSummary: pending.summary,
        issueCount: pending.issues.length,
        improvementSummary: cleanText(improved.summary, 900, changed ? `${changed} file${changed === 1 ? "" : "s"} updated.` : "No changes required."),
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

  function checkpointPrompt(project, section) {
    return [
      BASE_JSON_RULES,
      "Run a project checkpoint for the completed section. Assess whether the project plan still covers the goal and whether new tasks or sections are necessary. Be conservative: add only work required to meet stated goals, address concrete gaps, or integrate discoveries. Never remove or silently mark existing tasks complete.",
      "Return: {\"summary\":\"concise checkpoint decision\",\"decisions\":[\"...\"],\"risks\":[\"...\"],\"addTasks\":[{\"sectionId\":\"existing section id or empty\",\"title\":\"...\",\"objective\":\"...\",\"deliverables\":[\"relative/path\"],\"acceptanceCriteria\":[\"...\"]}],\"addSections\":[{\"id\":\"...\",\"title\":\"...\",\"objective\":\"...\",\"acceptanceCriteria\":[\"...\"],\"tasks\":[{\"id\":\"...\",\"title\":\"...\",\"objective\":\"...\",\"deliverables\":[\"relative/path\"],\"acceptanceCriteria\":[\"...\"]}]}]}. Use empty arrays when no additions are justified.",
      `Checkpoint section: ${section.title}\n${section.objective}`,
      `Current project plan:\n${projectOutline(project)}`,
      `Section review cycles:\n${section.reviewCycles.map((cycle) => `- Cycle ${cycle.cycle}: ${cycle.issueCount} issues; ${cycle.improvementSummary}`).join("\n")}`,
      `Current checkpoint notes:\n${checkpointNotes(project) || "None."}`,
      contextEnvelope(project, null, section)
    ].join("\n\n");
  }

  async function runCheckpoint(project, section) {
    section.status = "checkpoint";
    const result = await callModelStep(project, `Checkpoint: ${section.title}`, () => checkpointPrompt(project, section));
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
    section.status = section.tasks.some((task) => task.status !== "completed")
      ? "pending"
      : "completed";
    await saveProject(project);
    await publishProjectUpdate(
      project,
      `Checkpoint complete for ${section.title}: ${summary}${additions.addedTasks.length
        ? ` Added ${additions.addedTasks.length} task${additions.addedTasks.length === 1 ? "" : "s"}.`
        : ""}`
    );
  }

  async function executeSections(project) {
    let guard = 0;
    while (true) {
      ensureCanContinue();
      const section = (project.sections || []).find((item) => item.status !== "completed");
      if (!section) break;
      guard += 1;
      if (guard > 10000) throw new Error("Project plan changed too many times. Pause and review the plan before continuing.");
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

  function allProjectText(project) {
    const artifacts = getProjectFiles(project);
    const lines = artifacts.slice(0, 160).map((artifact) => `- ${artifact.path}${artifact.content === null ? " (binary)" : ""}`);
    return `${lines.join("\n")}\n\n${fileContext(project, null, null)}`;
  }

  function finalReviewPrompt(project) {
    return [
      BASE_JSON_RULES,
      "Review the complete project against its goal and acceptance criteria. Look for cross-file consistency, missing promised deliverables, obvious static defects, and unresolved section findings. You cannot run commands or execute the project; do not claim otherwise.",
      "Return: {\"summary\":\"concise verdict\",\"issues\":[{\"severity\":\"high|medium|low\",\"path\":\"relative/path.ext or empty\",\"issue\":\"specific gap\",\"recommendation\":\"specific correction\"}]}.",
      `Project goal and plan:\n${project.goal}\n${projectOutline(project)}`,
      projectChatUpdateContext(project),
      `Final checkpoint notes:\n${checkpointNotes(project) || "None."}`,
      `Project files and readable excerpts:\n${allProjectText(project)}`
    ].join("\n\n");
  }

  function finalPolishPrompt(project, review) {
    const issues = review.issues.map((issue) =>
      `- ${issue.severity}: ${issue.path || "project"} — ${issue.issue}; ${issue.recommendation}`
    ).join("\n");
    return [
      BASE_JSON_RULES,
      "Apply a final, conservative polish to the complete project. Resolve the actionable findings supplied below; preserve requirements and avoid unrelated rewrites. Return complete contents for changed files, not diffs. If no changes are justified, return an empty changes array.",
      "Return: {\"summary\":\"concise polish result\",\"changes\":[{\"path\":\"relative/path.ext\",\"mimeType\":\"text/plain\",\"content\":\"complete file content\"}]}.",
      `Final review findings:\n${issues || "No actionable findings."}`,
      `Project goal and plan:\n${project.goal}\n${projectOutline(project)}`,
      projectChatUpdateContext(project),
      `Project files and readable excerpts:\n${allProjectText(project)}`
    ].join("\n\n");
  }

  function finalVerificationPrompt(project, priorIssues) {
    return [
      BASE_JSON_RULES,
      "Perform a final content-based verification against the project goal. Do not claim runtime, browser, shell, or automated tests were executed. Report remaining concrete issues, if any.",
      "Return: {\"pass\":true|false,\"summary\":\"concise result\",\"issues\":[{\"severity\":\"high|medium|low\",\"path\":\"relative/path.ext or empty\",\"issue\":\"specific remaining gap\",\"recommendation\":\"next action\"}]}. Set pass true only when the supplied files meet the requested deliverables to the best of your content-based review.",
      `Project goal:\n${project.goal}`,
      `Plan:\n${projectOutline(project)}`,
      projectChatUpdateContext(project),
      `Issues from the final review:\n${priorIssues.map((issue) => `- ${issue.severity}: ${issue.path || "project"} — ${issue.issue}`).join("\n") || "None."}`,
      `Files:\n${allProjectText(project)}`
    ].join("\n\n");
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
          "Recheck the file against the project goal and resolve any remaining concrete gaps.",
        deliverables: [path],
        acceptanceCriteria: ["Address all applicable final review findings without changing unrelated requirements."]
      };
    });
    project.sections.push({
      id: sectionId,
      title: `Final verification follow-up ${round}`,
      objective: "Resolve concrete issues identified by the final project review.",
      acceptanceCriteria: ["The final reviewer confirms the project meets its declared goals, or remaining limitations are documented."],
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
    for (let round = 0; round < 3; round += 1) {
      ensureCanContinue();
      project.status = "running";
      project.currentStage = round === 0 ? "Final project review" : `Final verification follow-up ${round}`;
      await saveProject(project);
      const reviewData = await callModelStep(project, "Final project review", () => finalReviewPrompt(project));
      const review = {
        summary: cleanText(reviewData.summary, 1400, "Final project review complete."),
        issues: normalizeIssues(reviewData.issues)
      };
      const polish = await callModelStep(project, "Final project polish", () => finalPolishPrompt(project, review));
      const polishChanges = applyChanges(project, null, polish, true);
      project.finalPolish = {
        summary: cleanText(polish.summary, 1200, polishChanges ? `${polishChanges} files polished.` : "No additional changes required."),
        reviewedAt: Date.now()
      };
      await saveProject(project);

      const verificationData = await callModelStep(
        project,
        "Final verification",
        () => finalVerificationPrompt(project, review.issues)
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
      if (round < 2) {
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
      return `## ${section.title}\n\n${section.objective}\n\nTasks:\n${tasks || "  - No tasks recorded"}\n\nReview and improve cycles:\n${cycles || "  - Not completed"}\n\nCheckpoint: ${section.checkpointSummary || "Not recorded"}`;
    }).join("\n\n");
    const unresolved = project.finalReview && project.finalReview.issues.length
      ? project.finalReview.issues.map((issue) =>
        `- ${issue.severity}: ${issue.path || "project"} — ${issue.issue} (suggested: ${issue.recommendation})`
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
      "The selected provider plugin managed its own API-key rotation. Requests were sent one at a time.",
      "Project Mode performed model-based content reviews. It does not execute generated code or run shell commands; no runtime or automated test execution is implied.",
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
    const report = {
      path: reportPath(project, "PROJECT-MODE-REPORT.md"),
      mimeType: "text/markdown",
      content: projectReport(project)
    };
    const plan = {
      path: reportPath(project, "PROJECT-MODE-PLAN.json"),
      mimeType: "application/json",
      content: projectPlanJson(project)
    };
    artifacts.push(report, plan);
    if (!artifacts.length) throw new Error("There are no project files to package.");
    if (artifacts.length > 0xffff) throw new Error("The project contains too many files for a standard ZIP.");

    let total = 0;
    const zipPaths = new Set();
    const files = [];
    for (const artifact of artifacts) {
      const path = normalizeRelativePath(artifact.path);
      if (zipPaths.has(path.toLowerCase())) {
        throw new Error(`Project files contain paths that conflict on Windows: ${path}`);
      }
      zipPaths.add(path.toLowerCase());
      const bytes = artifact.blob instanceof Blob
        ? new Uint8Array(await artifact.blob.arrayBuffer())
        : encoder.encode(typeof artifact.content === "string" ? artifact.content : "");
      total += bytes.byteLength;
      if (total > MAX_PROJECT_BYTES) {
        throw new Error(`ZIP contents exceed the ${Math.round(MAX_PROJECT_BYTES / 1024 / 1024)} MB packaging limit.`);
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
      if (file.nameBytes.length > 0xffff || file.bytes.length > 0xffffffff) {
        throw new Error(`A project file is too large to package: ${file.path}`);
      }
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
      if (localOffset > 0xffffffff || centralSize > 0xffffffff) {
        throw new Error("The generated ZIP is too large for the standard ZIP format.");
      }
    });

    const centralOffset = localOffset;
    const endRecord = new Uint8Array(22);
    const endView = new DataView(endRecord.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, centralOffset, true);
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
      throw new Error("The app's chat attachment service is unavailable. Use Download project ZIP in the workspace.");
    }
    let targetChat = project.chatId && app.state && Array.isArray(app.state.chats)
      ? app.state.chats.find((chat) => chat.id === project.chatId)
      : null;
    if (!project.chatId) targetChat = app.chat.getActiveChat();
    if (!targetChat || !Array.isArray(targetChat.messages)) {
      throw new Error(project.chatId
        ? "The original conversation is unavailable. The final ZIP cannot be attached to a different chat."
        : "No chat is available for the final ZIP. Open a chat and retry delivery.");
    }

    const filename = `${slugify(project.title, "project")}.zip`;
    const zipFile = new File([zipBlob], filename, { type: "application/zip" });
    const attachments = await app.chat.storeChatAttachments([zipFile]);
    if (!Array.isArray(attachments) || attachments.length !== 1) {
      throw new Error("The app did not confirm storage for the final ZIP attachment.");
    }
    try {
      targetChat.messages.push({
        role: "assistant",
        text: `Project complete. The final ZIP is attached (${getProjectFiles(project).length} project files, plus the Project Mode report and plan).`,
        ts: Date.now(),
        attachments
      });
      app.persist();
      app.chat.renderHistoryList();
      if (app.state.activeChatId === targetChat.id) app.chat.renderMessages();
    } catch (error) {
      let cleanupWarning = "";
      if (typeof app.chat.deleteChatAttachments === "function") {
        try {
          await app.chat.deleteChatAttachments(attachments);
        } catch (cleanupError) {
          cleanupWarning = ` Attachment cleanup also failed: ${cleanupError.message}`;
        }
      }
      throw new Error(`The ZIP was created but could not be attached to chat: ${error.message}.${cleanupWarning}`);
    }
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
      await publishProjectUpdate(project, `Paused during ZIP delivery: ${error.message}`)
        .catch((publishError) => console.error("Could not publish the ZIP delivery error.", publishError));
      downloadBlob(zip, filename);
      return;
    }
    await publishProjectUpdate(project, `Complete. Final ZIP attached to this conversation: ${filename}.`)
      .catch((error) => console.error("Could not publish the Project Mode completion update.", error));
  }

  async function retryZipDelivery() {
    if (!currentProject || currentProject.currentStage !== "Final ZIP ready for delivery") return;
    await runExclusive(async () => packageAndDeliver(currentProject));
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
    await executeSections(project);
    const finalResult = await runFinalQualityPass(project);
    ensureCanContinue();
    project.status = finalResult.passed ? "packaging" : "completed_with_warnings";
    project.currentStage = "Creating the final ZIP";
    await saveProject(project);
    await packageAndDeliver(project);
  }

  function runExclusive(work) {
    if (activeRunPromise) {
      setStatus("Project Mode is already processing a request. No second request was started.", true);
      return activeRunPromise;
    }
    pauseRequested = false;
    if (currentProject) setProjectTyping(currentProject, true);
    activeRunPromise = (async () => {
      try {
        let nextWork = work;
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
            await publishProjectUpdate(
              currentProject,
              `Automatically extended the step budget from ${previous} to ${next}. Continuing the project.`
            );
            nextWork = currentProject.sections && currentProject.sections.length
              ? () => runProjectToCompletion(currentProject)
              : work;
          }
        }
      } catch (error) {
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
        activeRunPromise = null;
        requestInFlight = false;
        if (currentProject && currentProject.status === "running") {
          currentProject.status = "paused";
          await saveProject(currentProject).catch((error) => setStatus(error.message, true));
        }
        if (currentProject) {
          setProjectTyping(currentProject, false);
          if (currentProject.status === "paused" || currentProject.status === "limit") {
            const update = currentProject.status === "limit"
              ? "Paused at the configured step limit. Extend the project budget in Project Mode to continue."
              : currentProject.lastError
                ? `Paused and needs your attention: ${currentProject.lastError}`
                : "Paused at a safe request boundary. The project is saved and can be resumed.";
            try {
              await publishProjectUpdate(currentProject, update);
            } catch (error) {
              console.error("Could not publish the Project Mode pause state.", error);
              setStatus(`Project is paused, but its chat update failed: ${error.message}`, true);
            }
          }
        }
        const app = getApp();
        if (app && app.ui && typeof app.ui.setComposerFeedback === "function") {
          const paused = currentProject && currentProject.status === "paused" && currentProject.lastError;
          app.ui.setComposerFeedback(paused ? currentProject.lastError : "", Boolean(paused));
        }
        render();
      }
    })();
    return activeRunPromise;
  }

  async function startPlanning(goal, source = {}) {
    const text = cleanText(goal, 12000, "");
    if (!text) {
      throw new Error("Enter a project goal before starting Project Mode.");
    }
    const selected = findSelectedModel();
    if (!selected) {
      setStatus("Choose an enabled provider and chat-capable model before starting.", true);
      openModelPopover(modeEnabled && modelButton ? modelButton : elements.headerModelButton);
      throw new Error("Choose a Project Mode service and model before sending this goal.");
    }
    if (activeRunPromise) {
      throw new Error("Project Mode is still working. Wait for it to finish or pause it before starting another project.");
    }
    if (projectStartInProgress) {
      throw new Error("Project Mode is already preparing a project from another chat submission.");
    }
    if (projectDeletionInProgress) {
      throw new Error("Project Mode is deleting a saved project. Wait for deletion to finish before starting another run.");
    }
    projectStartInProgress = true;
    try {
      return await prepareAndStartProject(text, selected, source);
    } finally {
      projectStartInProgress = false;
    }
  }

  async function prepareAndStartProject(text, selected, source) {
    const app = getApp();
    const chat = source.chat || app && app.chat && app.chat.getActiveChat();
    if (!app || !app.chat || !chat) {
      throw new Error("Open a conversation before starting a Project Mode run.");
    }
    const files = Array.isArray(source.files) ? source.files : [];
    const recentContext = Array.isArray(source.recentContext)
      ? source.recentContext
      : findRecentContext(chat);
    let project = currentProject && currentProject.status === "draft"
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
    project.chatId = chat && chat.id || project.chatId || "";
    project.chatUpdates = Array.isArray(project.chatUpdates) ? project.chatUpdates : [];
    project.pendingChatAttachments = Array.isArray(project.pendingChatAttachments)
      ? project.pendingChatAttachments
      : [];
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
    try {
      if (files.length) {
        if (typeof app.chat.storeChatAttachments !== "function") {
          throw new Error("The app cannot store chat attachments for this project.");
        }
        attachmentMetadata = await app.chat.storeChatAttachments(files);
      }
      await addChatFilesToProject(project, files);
      await saveProject(project);
      await saveMeta("selectedProjectId", project.id).catch((error) => {
        console.error("Could not save the selected Project Mode project.", error);
        setStatus(`Project started, but its selection could not be saved: ${error.message}`, true);
      });
    } catch (error) {
      if (attachmentMetadata.length && typeof app.chat.deleteChatAttachments === "function") {
        await app.chat.deleteChatAttachments(attachmentMetadata).catch((cleanupError) => {
          console.error("Could not clean up chat attachments after Project Mode setup failed.", cleanupError);
        });
      }
      throw error;
    }

    if (source.fromChatBar && app.ui && typeof app.ui.closePluginWorkspace === "function") {
      app.ui.closePluginWorkspace();
    }
    if (!source.messageAlreadyAdded) {
      app.chat.appendUserMessage(chat, text, attachmentMetadata, []);
    }
    setProjectTyping(project, true);
    try {
      await publishProjectUpdate(project, "Started. Creating the project plan.");
    } catch (error) {
      console.error("Could not publish the initial Project Mode update.", error);
      setStatus(`Project started, but its chat progress update could not be saved: ${error.message}`, true);
    }
    if (app.ui && typeof app.ui.setComposerFeedback === "function") {
      app.ui.setComposerFeedback("Project Mode started. Live progress will appear in this conversation.", false);
    }
    void runExclusive(async () => {
      await generatePlan(project);
      await runProjectToCompletion(project);
    });
    return true;
  }

  async function approveAndRun() {
    if (!currentProject || !currentProject.sections || !currentProject.sections.length ||
        activeRunPromise || projectDeletionInProgress) return;
    currentProject.approved = true;
    currentProject.status = "running";
    currentProject.lastError = "";
    await saveProject(currentProject);
    await runExclusive(async () => runProjectToCompletion(currentProject));
  }

  async function resumeProject() {
    if (!currentProject || activeRunPromise || projectDeletionInProgress) return;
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
    if (currentProject.retryState &&
        (currentProject.retryState.retryCount >= RATE_LIMIT_RETRY_LIMIT ||
         Date.now() - currentProject.retryState.startedAt >= RATE_LIMIT_RETRY_WINDOW_MS)) {
      currentProject.retryState = null;
    }
    await saveProject(currentProject);
    setProjectTyping(currentProject, true);
    await runExclusive(async () => {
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

  async function extendAndResume() {
    if (!currentProject || currentProject.status !== "limit" || projectDeletionInProgress) return;
    const previous = currentProject.stepLimit;
    const next = currentProject.maxTotalSteps === -1
      ? previous + currentProject.extensionSteps
      : Math.min(currentProject.maxTotalSteps, previous + currentProject.extensionSteps);
    if (next <= previous) {
      const message = "The project has reached its configured maximum total steps. Increase the maximum in Project settings before continuing.";
      setStatus(message, true);
      await publishProjectUpdate(currentProject, message);
      return;
    }
    currentProject.stepLimit = next;
    currentProject.status = "paused";
    await saveProject(currentProject);
    await resumeProject();
  }

  function pauseProject() {
    if (!currentProject) return;
    if (activeRunPromise) {
      pauseRequested = true;
      setStatus(requestInFlight
        ? "Pause requested. The current provider request will finish, then no further request will start."
        : "Pause requested. Project Mode will stop at the next request boundary.", false);
      void publishProjectUpdate(
        currentProject,
        "Pause requested. The current provider request will finish, then the saved project will stop."
      ).catch((error) => console.error("Could not publish the Project Mode pause request.", error));
      return;
    }
    currentProject.status = "paused";
    currentProject.lastError = "";
    saveProject(currentProject)
      .then(async () => {
        setProjectTyping(currentProject, false);
        setStatus("Project saved and paused.", false);
        await publishProjectUpdate(currentProject, "Paused. The project is saved and can be resumed from Project Mode.");
      })
      .catch((error) => setStatus(error.message, true));
  }

  async function regeneratePlan() {
    if (!currentProject || activeRunPromise || projectDeletionInProgress) return;
    currentProject.sections = [];
    currentProject.checkpoints = [];
    currentProject.approved = false;
    currentProject.status = "planning";
    currentProject.lastError = "";
    await saveProject(currentProject);
    setProjectTyping(currentProject, true);
    await runExclusive(async () => {
      await generatePlan(currentProject);
      await runProjectToCompletion(currentProject);
    });
  }

  function projectAction(event) {
    const button = event.target.closest("[data-project-action]");
    if (!button) return;
    const action = button.dataset.projectAction;
    if (action === "approve") approveAndRun();
    else if (action === "replan") regeneratePlan();
    else if (action === "pause") pauseProject();
    else if (action === "resume") resumeProject();
    else if (action === "extend") extendAndResume();
    else if (action === "deliver") retryZipDelivery();
    else if (action === "download") downloadProjectZip(currentProject);
    else if (action === "new") {
      currentProject = null;
      saveMeta("selectedProjectId", "").catch((error) => setStatus(error.message, true));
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
    const validPositive = (value) => Number.isInteger(value) && value >= 1 && value <= 9999;
    if (!validPositive(initialSteps)) throw new Error("Steps before an extension must be between 1 and 9999.");
    if (!validPositive(extensionSteps)) throw new Error("Additional steps must be between 1 and 9999.");
    if (!(maximumSteps === -1 || validPositive(maximumSteps))) {
      throw new Error("Maximum total steps must be between 1 and 9999, or -1 for no total cap.");
    }
    return { initialSteps, extensionSteps, maximumSteps };
  }

  async function saveSettings() {
    try {
      const next = settingsFromInputs();
      await saveMeta("settings", next);
      settings = next;
      setStatus("Settings saved for new projects. Existing projects keep their own step budgets.", false);
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  async function loadProject(projectId) {
    if (activeRunPromise || projectStartInProgress || projectDeletionInProgress) {
      setStatus("Pause the running project before switching to another saved project.", true);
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
    if (activeRunPromise || projectStartInProgress || projectDeletionInProgress) {
      throw new Error("Pause the active project and wait for setup to finish before deleting it.");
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
        transaction.onerror = () => reject(new Error(
          `Could not delete the saved project: ${transaction.error && transaction.error.message || "storage transaction failed"}`
        ));
        transaction.onabort = () => reject(new Error(
          `Could not delete the saved project: ${transaction.error && transaction.error.message || "storage transaction aborted"}`
        ));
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
    setStatus(
      `Deleted "${cleanText(project.title, 100, "Untitled project")}". Chat history and ZIP attachments were kept.`,
      false
    );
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
    if (!project || !project.interruptedRequest || recoveryTimer || recoveryResumeScheduled) return;
    const projectId = project.id;
    recoveryResumeScheduled = true;
    recoveryTimer = window.setTimeout(async () => {
      recoveryTimer = 0;
      recoveryResumeScheduled = false;
      if (destroyed || !currentProject || currentProject.id !== projectId ||
          !currentProject.interruptedRequest || activeRunPromise) return;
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
        await publishProjectUpdate(
          currentProject,
          `Could not resume automatically because the saved provider is unavailable: ${error.message}`
        ).catch((publishError) => console.error("Could not publish the automatic-resume error.", publishError));
        return;
      }

      const projectToResume = currentProject;
      try {
        projectToResume.interruptedRequest = false;
        projectToResume.status = projectToResume.sections && projectToResume.sections.length
          ? "running"
          : "planning";
        projectToResume.lastError = "";
        await saveProject(projectToResume);
        const app = getApp();
        if (app && app.ui && typeof app.ui.closePluginWorkspace === "function") {
          app.ui.closePluginWorkspace();
        }
        setProjectTyping(projectToResume, true);
        await publishProjectUpdate(projectToResume, "Resuming the saved project automatically after the page restarted.");
        void runExclusive(async () => {
          if (!projectToResume.sections || !projectToResume.sections.length) {
            await generatePlan(projectToResume);
          }
          if (projectToResume.currentStage === "Creating the final ZIP") {
            await packageAndDeliver(projectToResume);
          } else {
            await runProjectToCompletion(projectToResume);
          }
        });
      } catch (error) {
        projectToResume.interruptedRequest = true;
        projectToResume.status = "paused";
        projectToResume.lastError = `Automatic resume failed: ${error.message}`;
        setProjectTyping(projectToResume, false);
        setStatus(projectToResume.lastError, true);
        await saveProject(projectToResume).catch((saveError) =>
          console.error("Could not save the automatic-resume failure.", saveError)
        );
        await publishProjectUpdate(
          projectToResume,
          `Automatic resume failed: ${error.message}`
        ).catch((publishError) => console.error("Could not publish the automatic-resume failure.", publishError));
      }
    }, attempt === 0 ? 250 : 1000);
  }

  async function loadLocalState() {
    const [projects, savedSettings, selection, savedMode] = await Promise.all([
      readAllProjects(),
      getMeta("settings"),
      getMeta("providerSelection"),
      getMeta("modeEnabled")
    ]);
    allProjects = Array.isArray(projects) ? projects : [];
    if (savedSettings && typeof savedSettings === "object") {
      const initialSteps = Number(savedSettings.initialSteps);
      const extensionSteps = Number(savedSettings.extensionSteps);
      const maximumSteps = Number(savedSettings.maximumSteps);
      settings = {
        initialSteps: Number.isInteger(initialSteps) && initialSteps >= 1 && initialSteps <= 9999
          ? initialSteps
          : DEFAULT_SETTINGS.initialSteps,
        extensionSteps: Number.isInteger(extensionSteps) && extensionSteps >= 1 && extensionSteps <= 9999
          ? extensionSteps
          : DEFAULT_SETTINGS.extensionSteps,
        maximumSteps: Number.isInteger(maximumSteps) &&
          (maximumSteps === -1 || (maximumSteps >= 1 && maximumSteps <= 9999))
          ? maximumSteps
          : DEFAULT_SETTINGS.maximumSteps
      };
    }
    elements.initialSteps.value = String(settings.initialSteps);
    elements.extensionSteps.value = String(settings.extensionSteps);
    elements.maximumSteps.value = String(settings.maximumSteps);
    if (selection && typeof selection === "object") {
      selectedProviderId = typeof selection.providerId === "string" ? selection.providerId : "";
      selectedModelId = typeof selection.modelId === "string" ? selection.modelId : "";
    }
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
      "model": "model",
      "project plan": "plan",
      "project files": "files",
      "project activity": "activity",
      "project help": "help",
      "project model": "model"
    };
    return aliases[shorthand] || "";
  }

  function projectChatCommandReply(command, project) {
    if (command === "help") {
      return [
        "Project Mode chat controls:",
        "/project status — current phase, progress, model, and request budget",
        "/project plan — show the saved task plan",
        "/project files — list project files",
        "/project activity — show recent requests and updates",
        "/project pause — pause at the next safe request boundary",
        "/project resume (or /project retry) — continue a saved project",
        "/project model — show the selected service and model",
        "",
        "While a project is running or paused, send a message or attach files to queue guidance for its next model request."
      ].join("\n");
    }
    if (command === "model") {
      const selected = project
        ? { providerName: project.providerName, modelName: project.modelName }
        : (() => {
            const choice = findSelectedModel();
            return choice
              ? { providerName: choice.provider.name, modelName: choice.model.name }
              : { providerName: "", modelName: "" };
          })();
      return selected.providerName && selected.modelName
        ? `Project Mode is using ${selected.providerName} · ${selected.modelName}. Change it with the model selector in Project Mode settings.`
        : "No Project Mode model is selected. Open Project Mode and choose an enabled service and model before starting or resuming.";
    }
    if (!project) return "There is no saved Project Mode project in this conversation. Send a project goal to start one, or use /project help for chat controls.";
    if (command === "status") {
      const lines = [projectProgressText(project)];
      if (project.lastError) lines.push(`Needs attention: ${project.lastError}`);
      return lines.join("\n");
    }
    if (command === "plan") {
      const outline = projectOutline(project);
      return outline && project.sections && project.sections.length
        ? `Saved project plan:\n${clip(outline, 1800)}`
        : "The project plan has not been created yet.";
    }
    if (command === "files") {
      const files = getProjectFiles(project);
      if (!files.length) return "No project files have been added yet.";
      const shown = files.slice(0, 40).map((file) => `- ${file.path}`);
      if (files.length > shown.length) shown.push(`- …and ${files.length - shown.length} more`);
      return `Project files (${files.length}):\n${shown.join("\n")}`;
    }
    if (command === "activity") {
      const requests = (Array.isArray(project.requestLog) ? project.requestLog : [])
        .slice(-8)
        .map((entry) => {
          const time = formatProjectTime(entry.completedAt || entry.startedAt);
          const retryText = entry.retryCount ? ` · ${entry.retryCount} retries` : "";
          return `- ${time ? `${time} · ` : ""}${entry.label}: ${entry.status}${retryText}${entry.error ? ` — ${clip(entry.error, 180)}` : ""}`;
        });
      const updates = (Array.isArray(project.progressUpdates) ? project.progressUpdates : [])
        .slice(-5)
        .map((entry) => `- ${formatProjectTime(entry.at)} · ${entry.text}`);
      return `Recent model requests:\n${requests.length ? requests.join("\n") : "No model requests yet."}\n\nRecent updates:\n${updates.length ? updates.join("\n") : "No updates yet."}`;
    }
    return `Unknown Project Mode command. Use /project help to see available commands.`;
  }

  async function handleBeforeSendMessage(payload) {
    if (!modeEnabled || !payload || payload.handled) return payload;
    const text = typeof payload.text === "string" ? payload.text.trim() : "";
    const files = Array.isArray(payload.files) ? payload.files : [];
    if (!text && files.length === 0) return payload;
    const app = getApp();
    try {
      const chat = payload.chat;
      if (!chat) throw new Error("The active conversation could not be found.");
      if (projectDeletionInProgress) {
        throw new Error("Project Mode is deleting a saved project. Wait for deletion to finish before sending another request.");
      }
      const command = files.length ? "" : parseProjectChatCommand(text);
      if (command) {
        const project = currentProject;
        if (project && project.chatId && project.chatId !== chat.id && command !== "help" && command !== "model") {
          throw new Error("This project belongs to another conversation. Open that conversation to control it from chat.");
        }
        if (!app || !app.chat || typeof app.chat.appendUserMessage !== "function") {
          throw new Error("The active conversation cannot accept Project Mode messages.");
        }
        if (app.ui && typeof app.ui.closePluginWorkspace === "function") app.ui.closePluginWorkspace();
        app.chat.appendUserMessage(chat, text, [], []);
        if (project && !project.chatId) project.chatId = chat.id;

        if (command === "pause" && activeRunPromise) pauseProject();
        const reply = command === "pause"
          ? activeRunPromise
            ? "Pause requested. Project Mode will stop at the next safe model-request boundary and save its progress."
            : `The project is ${PHASE_NAMES[project && project.status] || "saved"} and is not currently running.`
          : command === "resume" || command === "retry"
            ? activeRunPromise
              ? "The project is already running. Your message did not start a second request."
              : project && project.status === "limit"
                ? "Resuming the project and extending its request budget."
                : project && ["paused", "awaiting_approval"].includes(project.status)
                  ? "Resuming the saved project now."
                  : `The project is ${PHASE_NAMES[project && project.status] || "saved"} and does not need to resume.`
            : projectChatCommandReply(command, project);
        await appendProjectChatReply(project, reply, chat);

        if ((command === "resume" || command === "retry") && project && !activeRunPromise) {
          if (project.status === "limit") {
            void extendAndResume().catch((error) => setStatus(error.message, true));
          } else if (["paused", "awaiting_approval"].includes(project.status)) {
            void resumeProject().catch((error) => setStatus(error.message, true));
          }
        }
        return { ...payload, handled: true };
      }

      if (activeRunPromise || currentProject && ["paused", "limit", "awaiting_approval"].includes(currentProject.status)) {
        if (!currentProject) throw new Error("No saved project is available to receive this guidance.");
        if (app.ui && typeof app.ui.closePluginWorkspace === "function") app.ui.closePluginWorkspace();
        await queueProjectChatInput(currentProject, chat, text, files);
        return { ...payload, handled: true };
      }
      if (!text) {
        throw new Error("Add a project goal before sending attachments to a new Project Mode run.");
      }
      await startPlanning(text, {
        chat,
        files,
        recentContext: findRecentContext(chat),
        fromChatBar: true
      });
      return { ...payload, handled: true };
    } catch (error) {
      if (app && app.ui && typeof app.ui.setComposerFeedback === "function") {
        app.ui.setComposerFeedback(error.message || "Project Mode could not process this message.", true);
      }
      throw error;
    }
  }

  function bindEvents() {
    elements.goalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      startPlanning(elements.goalInput.value, { messageAlreadyAdded: false })
        .catch((error) => setStatus(`Could not start the project: ${error.message}`, true));
    });
    elements.draftGoalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      startPlanning(elements.draftGoalInput.value, { messageAlreadyAdded: false })
        .catch((error) => setStatus(`Could not start the project: ${error.message}`, true));
    });
    elements.projectSelect.addEventListener("change", (event) => {
      loadProject(event.target.value).catch((error) => setStatus(error.message, true));
    });
    elements.newProjectButton.addEventListener("click", () => {
      if (activeRunPromise || projectStartInProgress || projectDeletionInProgress) {
        setStatus("Pause the running project before starting another project.", true);
        return;
      }
      currentProject = null;
      saveMeta("selectedProjectId", "").catch((error) => setStatus(error.message, true));
      render();
      elements.goalInput.focus();
    });
    elements.deleteProjectButton.addEventListener("click", () => {
      const project = currentProject;
      if (!project || activeRunPromise || projectStartInProgress || projectDeletionInProgress) return;
      const title = cleanText(project.title, 100, "Untitled project");
      const confirmed = window.confirm(
        `Delete "${title}" and its saved project files? This cannot be undone. Chat history and ZIP attachments will be kept.`
      );
      if (!confirmed) return;
      deleteSavedProject(project).catch((error) => setStatus(error.message, true));
    });
    elements.projectActions.addEventListener("click", projectAction);
    elements.approvePlanButton.addEventListener("click", approveAndRun);
    elements.replanButton.addEventListener("click", regeneratePlan);
    elements.saveSettingsButton.addEventListener("click", saveSettings);
    elements.importButton.addEventListener("click", () => elements.folderInput.click());
    elements.sideImportButton.addEventListener("click", () => elements.folderInput.click());
    elements.folderInput.addEventListener("change", () => {
      importProjectFolder().catch((error) => setStatus(error.message, true));
    });
    elements.headerModelButton.addEventListener("click", () => openModelPopover(elements.headerModelButton));
    elements.sideModelButton.addEventListener("click", () => openModelPopover(elements.sideModelButton));
    if (elements.backToProviders) {
      elements.backToProviders.addEventListener("click", () => {
        elements.modelPopover.dataset.pickerView = "providers";
        renderProviderPicker();
        const selectedProvider = elements.providerList.querySelector(".pm-provider-option[aria-selected='true']");
        if (selectedProvider) selectedProvider.focus();
      });
    }
    elements.closeModelPopover.addEventListener("click", closeModelPopover);
    document.addEventListener("keydown", handleGlobalKeydown);
    document.addEventListener("click", handleGlobalClick, true);
    window.addEventListener("resize", positionModelPopover);
    window.addEventListener("scroll", positionModelPopover, true);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", positionModelPopover);
      window.visualViewport.addEventListener("scroll", positionModelPopover);
    }
    if (!host.app || typeof host.app.registerHook !== "function") {
      throw new Error("The host does not support Project Mode chat submissions.");
    }
    unregisterBeforeSendHook = host.app.registerHook("beforeSendMessage", handleBeforeSendMessage);
  }

  function onDestroy() {
    destroyed = true;
    pauseRequested = true;
    stopProgressHeartbeat();
    if (unregisterBeforeSendHook) unregisterBeforeSendHook();
    unregisterBeforeSendHook = null;
    if (typingChatId) setProjectTyping(currentProject, false);
    if (providerObserver) providerObserver.disconnect();
    providerObserver = null;
    if (recoveryTimer) window.clearTimeout(recoveryTimer);
    recoveryTimer = 0;
    recoveryResumeScheduled = false;
    if (controls) controls.remove();
    closeModelPopover();
    elements.modelPopover.remove();
    document.documentElement.classList.remove("pmode-active");
    const composer = host && host.app && host.app.dom && host.app.dom.composerWrap;
    const messages = host && host.app && host.app.dom && host.app.dom.messagesScroll;
    if (composer) composer.classList.remove("project-mode-active");
    if (messages) messages.querySelectorAll(".project-mode-glow").forEach((bubble) => bubble.classList.remove("project-mode-glow"));
    document.removeEventListener("keydown", handleGlobalKeydown);
    document.removeEventListener("click", handleGlobalClick, true);
    window.removeEventListener("resize", positionModelPopover);
    window.removeEventListener("scroll", positionModelPopover, true);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener("resize", positionModelPopover);
      window.visualViewport.removeEventListener("scroll", positionModelPopover);
    }
    if (currentProject && activeRunPromise) {
      currentProject.status = "paused";
      saveProject(currentProject).catch((error) => console.error("Could not save Project Mode while stopping.", error));
    }
    if (zipDownloadUrl) URL.revokeObjectURL(zipDownloadUrl);
  }

  function handleGlobalKeydown(event) {
    if (event.key === "Escape" && !elements.modelPopover.hidden) {
      const anchor = popoverAnchor;
      closeModelPopover();
      if (anchor) anchor.focus();
    }
  }

  function handleGlobalClick(event) {
    const anchor = popoverAnchor;
    if (!elements.modelPopover.hidden &&
        !elements.modelPopover.contains(event.target) &&
        !(anchor && anchor.contains(event.target))) {
      closeModelPopover();
    }
  }

  async function initialize() {
    if (!window.ThreeCatPlugins || typeof window.ThreeCatPlugins.connect !== "function") {
      setStatus("Open Project Mode inside Three-Cat Chat to use its provider and chat integrations.", true);
      return;
    }
    try {
      host = window.ThreeCatPlugins.connect(PLUGIN_ID, { onDestroy });
      const appStyle = window.getComputedStyle(elements.app);
      ["--pm-accent", "--pm-accent-strong", "--pm-accent-wash", "--pm-ink", "--pm-muted", "--pm-line", "--pm-surface", "--pm-soft"]
        .forEach((property) => {
          const value = appStyle.getPropertyValue(property).trim();
          if (value) elements.modelPopover.style.setProperty(property, value);
        });
      elements.modelPopover.style.font = appStyle.font;
      document.body.appendChild(elements.modelPopover);
      mountComposerControls();
      bindEvents();
      observeAppChanges();
      await loadLocalState();
    } catch (error) {
      setStatus(error.message || "Project Mode could not initialize.", true);
    }
  }

  initialize();
})();
