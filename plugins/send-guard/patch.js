(() => {
  "use strict";

  const PLUGIN_ID = "send-guard";
  const STORAGE_KEY = "three_cat_send_guard_v1";
  const PREF_KEY = "three_cat_send_guard_enabled_v1";
  let drafts = {};
  let enabled = false;
  let removeRenderHook = null;
  let removeBeforeSendHook = null;
  let removeAfterSendHook = null;
  let lastRenderedChatId = "";
  let sendingChatId = "";
  let app = null;
  const enabledInput = document.getElementById("sendGuardEnabled");
  const clearButton = document.getElementById("clearSavedDraft");
  const status = document.getElementById("sendGuardStatus");
  let input = null;
  const host = window.ThreeCatPlugins.connect(PLUGIN_ID, {
    onDestroy() {
      if (removeRenderHook) removeRenderHook();
      if (removeBeforeSendHook) removeBeforeSendHook();
      if (removeAfterSendHook) removeAfterSendHook();
      enabledInput.removeEventListener("change", onPreferenceChange);
      clearButton.removeEventListener("click", clearDraft);
      if (input) input.removeEventListener("input", onInput);
    }
  });
  app = host.app;
  input = app.dom.messageInput;

  function loadState() {
    try {
      const savedDrafts = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      drafts = savedDrafts && typeof savedDrafts === "object" && !Array.isArray(savedDrafts)
        ? savedDrafts
        : {};
      enabled = localStorage.getItem(PREF_KEY) === "true";
    } catch (error) {
      drafts = {};
      enabled = false;
      status.textContent = `Draft storage is unavailable: ${error.message}`;
    }
    enabledInput.checked = enabled;
  }

  function writeDraft(chatId, text) {
    if (!chatId || typeof text !== "string") return;
    if (text) drafts[chatId] = text;
    else delete drafts[chatId];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
      return true;
    } catch (error) {
      status.textContent = `Draft could not be saved: ${error.message}`;
      return false;
    }
  }

  function currentChatId() {
    const chat = app.chat.getActiveChat();
    return chat && chat.id;
  }

  function updateStatus(chat) {
    if (!enabled) {
      status.textContent = "Draft saving is off. No composer text is stored.";
      return;
    }
    const text = chat && drafts[chat.id];
    status.textContent = text
      ? `A ${text.length.toLocaleString()}-character draft is saved for this conversation.`
      : "Draft saving is on. Empty drafts are not stored.";
  }

  function restoreDraft(chat) {
    if (!chat) return;
    if (enabled && !input.value) {
      const saved = drafts[chat.id];
      if (typeof saved === "string" && saved) {
        input.value = saved;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    updateStatus(chat);
  }

  function onInput() {
    if (!enabled) return;
    const chatId = currentChatId();
    if (writeDraft(chatId, input.value)) updateStatus(app.chat.getActiveChat());
  }

  function beforeSend(payload) {
    if (enabled && payload && payload.chat) {
      writeDraft(payload.chat.id, payload.text || "");
      sendingChatId = payload.chat.id;
      status.textContent = "Draft checkpoint saved. It will be cleared after the app accepts the message.";
    }
    return payload;
  }

  function afterSend(payload) {
    if (enabled && payload && payload.chat) {
      writeDraft(payload.chat.id, "");
      if (sendingChatId === payload.chat.id) sendingChatId = "";
      if (currentChatId() === payload.chat.id) {
        input.value = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      updateStatus(payload.chat);
    }
    return payload;
  }

  function onPreferenceChange() {
    enabled = enabledInput.checked;
    try {
      localStorage.setItem(PREF_KEY, String(enabled));
    } catch (error) {
      enabled = false;
      enabledInput.checked = false;
      status.textContent = `Draft preference could not be saved: ${error.message}`;
      return;
    }
    if (enabled) onInput();
    else status.textContent = "Draft saving is off. Existing saved drafts are unchanged.";
  }

  function clearDraft() {
    const chatId = currentChatId();
    if (chatId && writeDraft(chatId, "")) {
      updateStatus(app.chat.getActiveChat());
    }
  }

  function onRender({ chat }) {
    if (!chat || app.chat.getActiveChat()?.id !== chat.id) return;
    if (sendingChatId && sendingChatId !== chat.id) sendingChatId = "";
    if (chat.id === sendingChatId) {
      updateStatus(chat);
      return;
    }
    if (lastRenderedChatId && lastRenderedChatId !== chat.id && enabled && input.value) {
      writeDraft(lastRenderedChatId, input.value);
    }
    if (lastRenderedChatId !== chat.id) {
      lastRenderedChatId = chat.id;
      if (enabled) {
        input.value = typeof drafts[chat.id] === "string" ? drafts[chat.id] : "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    if (enabled) restoreDraft(chat);
    else updateStatus(chat);
  }

  enabledInput.addEventListener("change", onPreferenceChange);
  clearButton.addEventListener("click", clearDraft);
  input.addEventListener("input", onInput);
  removeRenderHook = app.registerHook("afterRenderMessages", onRender);
  removeBeforeSendHook = app.registerHook("beforeSendMessage", beforeSend);
  removeAfterSendHook = app.registerHook("afterSendMessage", afterSend);
  loadState();
  lastRenderedChatId = currentChatId() || "";
  restoreDraft(app.chat.getActiveChat());
})();
