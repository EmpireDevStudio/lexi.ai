(() => {
  "use strict";

  const CHANNEL = "three-cat-chat-plugin";
  const PLUGIN_ID = "gemini-hydrogen-rotator";
  const API_VERSION = 1;
  const DEFAULT_MODEL = "gemini-4-hydrogen";
  const MODEL_PATTERN = /^(?:gemini|gemma)-[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
  const KEY_MIN_LEN = 20;
  const KEY_MAX_LEN = 256;
  const MAX_PROMPT_LEN = 12000;
  const MAX_SYSTEM_LEN = 2000;

  // In-memory state only (never written to storage, logs, or chat messages)
  let token = "";
  let hostReady = false;
  const keyPool = [];
  let nextKeyIndex = 0;
  let totalRequests = 0;
  let nextKeyId = 1;
  let requestInFlight = false;
  const pendingBridgeRequests = new Map();

  // DOM references
  const addKeyForm = document.getElementById("addKeyForm");
  const keyLabelInput = document.getElementById("keyLabelInput");
  const apiKeyInput = document.getElementById("apiKeyInput");
  const resetRotationBtn = document.getElementById("resetRotationBtn");
  const clearKeysBtn = document.getElementById("clearKeysBtn");
  const keyPoolEmpty = document.getElementById("keyPoolEmpty");
  const keyPoolWrap = document.getElementById("keyPoolWrap");
  const rotationSummary = document.getElementById("rotationSummary");
  const keyList = document.getElementById("keyList");

  const promptForm = document.getElementById("promptForm");
  const modelInput = document.getElementById("modelInput");
  const temperatureInput = document.getElementById("temperatureInput");
  const maxTokensInput = document.getElementById("maxTokensInput");
  const systemInstructionInput = document.getElementById("systemInstructionInput");
  const systemCount = document.getElementById("systemCount");
  const promptInput = document.getElementById("promptInput");
  const promptCount = document.getElementById("promptCount");
  const sendPromptBtn = document.getElementById("sendPromptBtn");

  const responseSection = document.getElementById("responseSection");
  const responseMeta = document.getElementById("responseMeta");
  const responseOutput = document.getElementById("responseOutput");
  const copyResponseBtn = document.getElementById("copyResponseBtn");
  const statusLine = document.getElementById("statusLine");

  function setStatus(message, isError) {
    statusLine.textContent = message;
    statusLine.classList.toggle("is-error", Boolean(isError));
  }

  function maskKey(key) {
    if (key.length <= 10) return "••••" + key.slice(-2);
    return `${key.slice(0, 4)}••••${key.slice(-4)}`;
  }

  function isValidApiKey(key) {
    return key.length >= KEY_MIN_LEN &&
      key.length <= KEY_MAX_LEN &&
      !/[^\x21-\x7e]/.test(key);
  }

  function createRequestId() {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function updateCounts() {
    systemCount.textContent = `${systemInstructionInput.value.length.toLocaleString()} / ${MAX_SYSTEM_LEN.toLocaleString()}`;
    promptCount.textContent = `${promptInput.value.length.toLocaleString()} / ${MAX_PROMPT_LEN.toLocaleString()}`;
  }

  function renderKeyPool() {
    const hasKeys = keyPool.length > 0;
    keyPoolEmpty.hidden = hasKeys;
    keyPoolWrap.hidden = !hasKeys;
    resetRotationBtn.disabled = !hasKeys || requestInFlight;
    clearKeysBtn.disabled = !hasKeys || requestInFlight;
    sendPromptBtn.disabled = requestInFlight;

    if (!hasKeys) {
      keyList.replaceChildren();
      rotationSummary.textContent = "";
      return;
    }

    if (nextKeyIndex >= keyPool.length) {
      nextKeyIndex = 0;
    }

    const nextEntry = keyPool[nextKeyIndex];
    rotationSummary.textContent =
      `${keyPool.length} key${keyPool.length === 1 ? "" : "s"} in rotation · ` +
      `${totalRequests} total request${totalRequests === 1 ? "" : "s"} · ` +
      `Next up: ${nextEntry.label} (${nextEntry.masked})`;

    keyList.replaceChildren();
    keyPool.forEach((entry, index) => {
      const li = document.createElement("li");
      li.className = "key-item" + (index === nextKeyIndex ? " is-next" : "");

      const info = document.createElement("div");
      info.className = "key-info";

      const titleRow = document.createElement("div");
      titleRow.className = "key-title-row";

      const labelEl = document.createElement("span");
      labelEl.className = "key-label";
      labelEl.textContent = entry.label;

      const maskedEl = document.createElement("span");
      maskedEl.className = "key-masked";
      maskedEl.textContent = entry.masked;

      titleRow.append(labelEl, maskedEl);

      if (index === nextKeyIndex) {
        const badge = document.createElement("span");
        badge.className = "next-badge";
        badge.textContent = "Next";
        titleRow.appendChild(badge);
      }

      const stats = document.createElement("span");
      stats.className = "key-stats" + (entry.lastError ? " has-error" : "");
      const statusSuffix = entry.lastError
        ? ` · Last error: ${entry.lastError}`
        : entry.successes > 0
          ? " · Last call succeeded"
          : "";
      stats.textContent =
        `Requests: ${entry.requests} (${entry.successes} ok, ${entry.errors} failed)${statusSuffix}`;

      info.append(titleRow, stats);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "danger-button";
      removeBtn.textContent = "Remove";
      removeBtn.disabled = requestInFlight;
      removeBtn.setAttribute("aria-label", `Remove ${entry.label}`);
      removeBtn.addEventListener("click", () => {
        if (requestInFlight) return;
        keyPool.splice(index, 1);
        if (keyPool.length === 0) {
          nextKeyIndex = 0;
        } else if (index < nextKeyIndex) {
          nextKeyIndex = Math.max(0, nextKeyIndex - 1);
        } else if (nextKeyIndex >= keyPool.length) {
          nextKeyIndex = 0;
        }
        renderKeyPool();
        setStatus(`Removed ${entry.label} from memory.`, false);
      });

      li.append(info, removeBtn);
      keyList.appendChild(li);
    });
  }

  function addKeysFromForm() {
    const raw = apiKeyInput.value;
    const lines = raw
      .split(/[\r\n]+/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setStatus("Paste at least one Google AI Studio API key.", true);
      apiKeyInput.focus();
      return;
    }

    const customLabel = keyLabelInput.value.trim();
    let added = 0;
    let duplicates = 0;
    const invalidLines = [];

    lines.forEach((candidate, idx) => {
      if (!isValidApiKey(candidate)) {
        invalidLines.push(idx + 1);
        return;
      }
      if (keyPool.some((item) => item.key === candidate)) {
        duplicates++;
        return;
      }
      const id = nextKeyId++;
      const label = lines.length === 1 && customLabel
        ? customLabel
        : `Key ${id}`;
      keyPool.push({
        id,
        label,
        key: candidate,
        masked: maskKey(candidate),
        requests: 0,
        successes: 0,
        errors: 0,
        lastError: ""
      });
      added++;
    });

    if (added > 0) {
      apiKeyInput.value = "";
      keyLabelInput.value = "";
    }
    renderKeyPool();

    const parts = [];
    if (added > 0) parts.push(`Added ${added} key${added === 1 ? "" : "s"} to rotation`);
    if (duplicates > 0) parts.push(`${duplicates} duplicate${duplicates === 1 ? "" : "s"} skipped`);
    if (invalidLines.length > 0) {
      parts.push(`line${invalidLines.length === 1 ? "" : "s"} ${invalidLines.join(", ")} invalid (must be 20–256 printable ASCII chars)`);
    }
    setStatus(parts.join("; ") + ".", added === 0);
  }

  function acquireNextKeyEntry() {
    if (keyPool.length === 0) {
      throw new Error("No API keys are loaded. Open Gemini Model Rotator in Plugins and add at least one Google AI Studio API key.");
    }
    const index = nextKeyIndex % keyPool.length;
    const entry = keyPool[index];
    nextKeyIndex = (index + 1) % keyPool.length;
    return entry;
  }

  function readGenerationOptions(requestedModel) {
    const model = requestedModel || modelInput.value.trim() || DEFAULT_MODEL;
    const isListedModel = Array.from(modelInput.options).some((option) => option.value === model);
    if (!MODEL_PATTERN.test(model) || !isListedModel) {
      throw new Error("Choose one of the listed text-response models.");
    }
    modelInput.value = model;

    const systemInstruction = systemInstructionInput.value.trim();
    if (systemInstruction.length > MAX_SYSTEM_LEN) {
      throw new Error(`System instruction must be ${MAX_SYSTEM_LEN.toLocaleString()} characters or fewer.`);
    }

    const rawTemp = temperatureInput.value.trim();
    let temperature;
    if (rawTemp !== "") {
      temperature = Number(rawTemp);
      if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
        throw new Error("Temperature must be a number between 0 and 2.");
      }
    }

    const rawMaxTokens = maxTokensInput.value.trim();
    let maxOutputTokens;
    if (rawMaxTokens !== "") {
      maxOutputTokens = Number(rawMaxTokens);
      if (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192) {
        throw new Error("Max output tokens must be an integer between 1 and 8192.");
      }
    }

    return {
      model,
      systemInstruction: systemInstruction || undefined,
      temperature,
      maxOutputTokens
    };
  }

  function callGoogleAiStudio(params) {
    if (!hostReady || !token) {
      return Promise.reject(new Error("Plugin host connection is not ready yet."));
    }
    if (requestInFlight) {
      return Promise.reject(new Error("Another request is already in progress. Wait for it to finish."));
    }

    const requestId = createRequestId();
    requestInFlight = true;
    renderKeyPool();

    return new Promise((resolve, reject) => {
      pendingBridgeRequests.set(requestId, { resolve, reject });
      window.parent.postMessage({
        channel: CHANNEL,
        type: "plugin:request",
        pluginId: PLUGIN_ID,
        apiVersion: API_VERSION,
        token,
        requestId,
        method: "googleAiStudio.generateContent",
        params
      }, "*");
    }).finally(() => {
      requestInFlight = false;
      renderKeyPool();
    });
  }

  async function runRotatedRequest(promptText, requestedModel) {
    const trimmedPrompt = typeof promptText === "string" ? promptText.trim() : "";
    if (!trimmedPrompt || trimmedPrompt.length > MAX_PROMPT_LEN) {
      throw new Error(`Prompt must be 1–${MAX_PROMPT_LEN.toLocaleString()} characters.`);
    }

    const options = readGenerationOptions(requestedModel);
    const entry = acquireNextKeyEntry();
    entry.requests += 1;
    totalRequests += 1;
    renderKeyPool();

    try {
      const result = await callGoogleAiStudio({
        apiKey: entry.key,
        model: options.model,
        prompt: trimmedPrompt,
        ...(options.systemInstruction !== undefined ? { systemInstruction: options.systemInstruction } : {}),
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options.maxOutputTokens !== undefined ? { maxOutputTokens: options.maxOutputTokens } : {})
      });
      entry.successes += 1;
      entry.lastError = "";
      renderKeyPool();
      return { result, entry };
    } catch (error) {
      entry.errors += 1;
      entry.lastError = (error && error.message ? error.message : "Request failed").slice(0, 120);
      renderKeyPool();
      throw error;
    }
  }

  function sendChatBarResult(requestId, outputText, errorMessage) {
    if (!token || typeof requestId !== "string") return;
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
      return;
    }

    if (data.type === "host:connected" && data.apiVersion === API_VERSION && data.token === token) {
      hostReady = true;
      setStatus("Ready. Add one or more Google AI Studio API keys to begin.", false);
      return;
    }

    if (data.type === "host:response" && data.apiVersion === API_VERSION && data.token === token) {
      const pending = pendingBridgeRequests.get(data.requestId);
      if (!pending) return;
      pendingBridgeRequests.delete(data.requestId);
      if (data.ok) {
        pending.resolve(data.result);
      } else {
        pending.reject(new Error(data.error || "Google AI Studio request failed."));
      }
      return;
    }

    if (data.type === "host:chatbar:submit" && data.apiVersion === API_VERSION &&
        data.token === token && token && typeof data.requestId === "string" &&
        /^[a-f0-9]{48}$/.test(data.requestId)) {
      const input = typeof data.input === "string" ? data.input.trim() : "";
      if (!input || input.length > MAX_PROMPT_LEN) {
        sendChatBarResult(data.requestId, "", `Enter a prompt of 1–${MAX_PROMPT_LEN.toLocaleString()} characters.`);
        return;
      }

      runRotatedRequest(input, data.modelId)
        .then(({ result, entry }) => {
          responseOutput.textContent = result.text;
          responseMeta.textContent = `Model: ${result.model} · Key used: ${entry.label} (${entry.masked}) · Chat-bar request`;
          responseSection.hidden = false;
          setStatus(`Completed chat-bar request using ${entry.label}.`, false);
          sendChatBarResult(data.requestId, result.text, "");
        })
        .catch((error) => {
          setStatus(error.message || "Chat-bar request failed.", true);
          sendChatBarResult(data.requestId, "", error.message || "Request failed.");
        });
    }
  });

  addKeyForm.addEventListener("submit", (event) => {
    event.preventDefault();
    addKeysFromForm();
  });

  resetRotationBtn.addEventListener("click", () => {
    if (requestInFlight || keyPool.length === 0) return;
    nextKeyIndex = 0;
    renderKeyPool();
    setStatus("Rotation pointer reset to the first key.", false);
  });

  clearKeysBtn.addEventListener("click", () => {
    if (requestInFlight || keyPool.length === 0) return;
    keyPool.length = 0;
    nextKeyIndex = 0;
    totalRequests = 0;
    renderKeyPool();
    setStatus("All API keys cleared from memory.", false);
  });

  promptForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (requestInFlight) return;
    setStatus("Sending request to Google AI Studio...", false);

    try {
      const { result, entry } = await runRotatedRequest(promptInput.value);
      responseOutput.textContent = result.text;
      responseMeta.textContent = `Model: ${result.model} · Key used: ${entry.label} (${entry.masked})`;
      responseSection.hidden = false;
      setStatus(`Response received using ${entry.label}.`, false);
    } catch (error) {
      setStatus(error.message || "Request failed.", true);
    }
  });

  copyResponseBtn.addEventListener("click", async () => {
    const text = responseOutput.textContent;
    if (!text) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(text);
      setStatus("Response copied to clipboard.", false);
    } catch {
      setStatus("Clipboard access was blocked in this frame. Select the response text to copy it manually.", true);
    }
  });

  systemInstructionInput.addEventListener("input", updateCounts);
  promptInput.addEventListener("input", updateCounts);

  updateCounts();
  renderKeyPool();
})();
