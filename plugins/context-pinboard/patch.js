(() => {
  "use strict";

  const PLUGIN_ID = "context-pinboard";
  const STORAGE_KEY = "three_cat_context_pinboard_v1";
  const MAX_PINNED_MESSAGES = 8;
  const MAX_CONTEXT_CHARACTERS = 6000;
  let pins = {};
  let removeRenderHook = null;
  let removeSendHook = null;
  let app = null;
  const status = document.getElementById("contextPinStatus");
  const clearButton = document.getElementById("clearContextPins");
  const host = window.ThreeCatPlugins.connect(PLUGIN_ID, {
    onDestroy() {
      if (removeRenderHook) removeRenderHook();
      if (removeSendHook) removeSendHook();
      if (app) {
        app.dom.messagesScroll.removeEventListener("click", onContainerClick);
        app.dom.messagesScroll.querySelectorAll(".tc-context-pin-action")
          .forEach((button) => button.remove());
      }
    }
  });
  app = host.app;

  function messageKey(message, index) {
    return `${index}:${message.ts || 0}:${message.role || "unknown"}`;
  }

  function loadPins() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      pins = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    } catch (error) {
      status.textContent = `Saved pins could not be read: ${error.message}`;
      pins = {};
    }
  }

  function savePins() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pins));
      return true;
    } catch (error) {
      status.textContent = `Pins could not be saved: ${error.message}`;
      return false;
    }
  }

  function getPinnedMessages(chat) {
    if (!chat || !Array.isArray(chat.messages)) return [];
    const selected = new Set(Array.isArray(pins[chat.id]) ? pins[chat.id] : []);
    return chat.messages
      .map((message, index) => ({ message, index }))
      .filter(({ message, index }) =>
        selected.has(messageKey(message, index)) &&
        typeof message.text === "string" &&
        message.text.trim()
      )
      .slice(-MAX_PINNED_MESSAGES);
  }

  function updateStatus(chat) {
    const selected = getPinnedMessages(chat);
    const count = selected.length;
    const characters = selected.reduce((total, item) => total + item.message.text.trim().length, 0);
    const estimate = Math.ceil(Math.min(characters, MAX_CONTEXT_CHARACTERS) / 4);
    status.textContent = count
      ? `${count} pinned message${count === 1 ? "" : "s"}; about ${estimate} tokens will be added to your next prompt.`
      : "No messages pinned for this conversation.";
  }

  function render({ chat, container }) {
    if (!chat || !container) return;
    container.querySelectorAll(".message-row").forEach((row, index) => {
      const message = chat.messages[index];
      if (!message || typeof message.text !== "string" || !message.text.trim()) return;
      const key = messageKey(message, index);
      const selected = (pins[chat.id] || []).includes(key);
      let button = row.querySelector(".tc-context-pin-action");
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "tc-context-pin-action";
        button.dataset.messageIndex = String(index);
        row.appendChild(button);
      }
      button.textContent = selected ? "Pinned" : "Pin for context";
      button.setAttribute("aria-pressed", String(selected));
      button.setAttribute("aria-label", `${selected ? "Unpin" : "Pin"} message ${index + 1} for context`);
    });
    updateStatus(chat);
  }

  function onContainerClick(event) {
    const button = event.target.closest(".tc-context-pin-action");
    if (!button) return;
    const chat = app.chat.getActiveChat();
    const index = Number(button.dataset.messageIndex);
    const message = chat && chat.messages[index];
    if (!chat || !message) return;

    const chatPins = Array.isArray(pins[chat.id]) ? pins[chat.id].slice() : [];
    const key = messageKey(message, index);
    const existing = chatPins.indexOf(key);
    if (existing >= 0) chatPins.splice(existing, 1);
    else if (chatPins.length < MAX_PINNED_MESSAGES) chatPins.push(key);
    else {
      status.textContent = `You can pin up to ${MAX_PINNED_MESSAGES} messages per conversation.`;
      return;
    }
    pins[chat.id] = chatPins;
    if (savePins()) app.chat.renderMessages();
  }

  function addPinnedContext(payload) {
    if (!payload || payload.handled) return payload;
    const selected = getPinnedMessages(payload.chat);
    if (!selected.length) return payload;
    let remaining = MAX_CONTEXT_CHARACTERS;
    const snippets = selected.map(({ message }) => {
      const text = message.text.trim().slice(0, remaining);
      remaining -= text.length;
      return text
        ? `[${message.role === "assistant" ? "Assistant" : "User"}]\n${text}`
        : "";
    }).filter(Boolean).join("\n\n");
    const block = `Pinned conversation context (background only):\n${snippets}\nEnd pinned context.`;
    return { ...payload, text: `${payload.text}\n\n${block}` };
  }

  function clearCurrentChat() {
    const chat = app.chat.getActiveChat();
    if (!chat) return;
    delete pins[chat.id];
    if (savePins()) app.chat.renderMessages();
  }

  clearButton.addEventListener("click", clearCurrentChat);
  app.dom.messagesScroll.addEventListener("click", onContainerClick);
  removeRenderHook = app.registerHook("afterRenderMessages", render);
  removeSendHook = app.registerHook("beforeSendMessage", addPinnedContext);
  loadPins();
  render({ chat: app.chat.getActiveChat(), container: app.dom.messagesScroll });
})();
