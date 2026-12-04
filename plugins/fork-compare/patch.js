(() => {
  "use strict";

  const PLUGIN_ID = "fork-compare";
  const STORAGE_KEY = "three_cat_fork_compare_v1";
  let branches = [];
  let removeRenderHook = null;
  let app = null;
  const status = document.getElementById("forkCompareStatus");
  const results = document.getElementById("forkCompareResults");
  const host = window.ThreeCatPlugins.connect(PLUGIN_ID, {
    onDestroy() {
      if (removeRenderHook) removeRenderHook();
      if (app) {
        app.dom.messagesScroll.removeEventListener("click", forkFromMessage);
        app.dom.messagesScroll.querySelectorAll(".tc-fork-action")
          .forEach((button) => button.remove());
      }
    }
  });
  app = host.app;

  function loadBranches() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      branches = Array.isArray(saved)
        ? saved.filter((item) =>
          item && typeof item.chatId === "string" &&
          typeof item.groupKey === "string" &&
          typeof item.label === "string"
        )
        : [];
    } catch (error) {
      status.textContent = `Branch list could not be read: ${error.message}`;
      branches = [];
    }
  }

  function saveBranches() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(branches));
      return true;
    } catch (error) {
      status.textContent = `Branch list could not be saved: ${error.message}`;
      return false;
    }
  }

  function latestAssistant(chat) {
    if (!chat || !Array.isArray(chat.messages)) return null;
    for (let index = chat.messages.length - 1; index >= 0; index -= 1) {
      const message = chat.messages[index];
      if (message.role === "assistant" && typeof message.text === "string" && message.text.trim()) {
        return message.text;
      }
    }
    return null;
  }

  function renderComparisons() {
    const chatsById = new Map(app.state.chats.map((chat) => [chat.id, chat]));
    branches = branches.filter((branch) => chatsById.has(branch.chatId));
    const groups = new Map();
    branches.forEach((branch) => {
      const chat = chatsById.get(branch.chatId);
      const answer = latestAssistant(chat);
      if (!answer) return;
      const group = groups.get(branch.groupKey) || [];
      group.push({ branch, answer });
      groups.set(branch.groupKey, group);
    });

    results.replaceChildren();
    let comparisonCount = 0;
    groups.forEach((entries) => {
      if (entries.length < 2) return;
      comparisonCount += 1;
      const section = document.createElement("section");
      section.className = "tc-fork-compare-group";
      const heading = document.createElement("h2");
      heading.textContent = entries[0].branch.label;
      const grid = document.createElement("div");
      grid.className = "tc-fork-compare-grid";
      entries.slice(-2).forEach(({ branch, answer }, index) => {
        const article = document.createElement("article");
        const title = document.createElement("h3");
        title.textContent = `${branch.branchName || `Branch ${index + 1}`}`;
        const text = document.createElement("p");
        text.className = "tc-fork-compare-answer";
        text.textContent = answer;
        article.append(title, text);
        grid.appendChild(article);
      });
      section.append(heading, grid);
      results.appendChild(section);
    });
    status.textContent = comparisonCount
      ? `${comparisonCount} prompt${comparisonCount === 1 ? "" : "s"} have comparable branch replies.`
      : "Fork the same prompt more than once; replies appear here when available.";
  }

  function forkFromMessage(event) {
    const button = event.target.closest(".tc-fork-action");
    if (!button) return;
    const source = app.chat.getActiveChat();
    const index = Number(button.dataset.messageIndex);
    const prompt = source && source.messages[index];
    if (!source || !prompt || prompt.role !== "user" || !prompt.text) return;

    const groupKey = `${source.id}:${index}`;
    const label = prompt.text.trim().slice(0, 100) || "Prompt comparison";
    const priorMessages = source.messages.slice(0, index).map((message) => ({
      role: message.role,
      text: typeof message.text === "string" ? message.text : "",
      ts: message.ts
    }));

    app.chat.createNewChat();
    const branchChat = app.chat.getActiveChat();
    branchChat.title = `Branch: ${label.slice(0, 48)}`;
    branchChat.messages = priorMessages;
    branches.push({
      chatId: branchChat.id,
      groupKey,
      label,
      branchName: `Branch ${branches.filter((item) => item.groupKey === groupKey).length + 1}`
    });
    saveBranches();
    app.persist();
    app.chat.renderAll();

    const input = app.dom.messageInput;
    input.value = prompt.text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    status.textContent = "Branch created. Reattach any needed files, choose a model, then send the prefilled prompt.";
    renderComparisons();
  }

  function render({ chat, container }) {
    if (!chat || !container) return;
    container.querySelectorAll(".message-row").forEach((row, index) => {
      const message = chat.messages[index];
      if (!message || message.role !== "user" || !message.text) return;
      if (row.querySelector(".tc-fork-action")) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tc-fork-action";
      button.dataset.messageIndex = String(index);
      button.textContent = "Fork this prompt";
      button.setAttribute("aria-label", `Fork conversation from prompt ${index + 1}`);
      row.appendChild(button);
    });
    renderComparisons();
  }

  app.dom.messagesScroll.addEventListener("click", forkFromMessage);
  removeRenderHook = app.registerHook("afterRenderMessages", render);
  loadBranches();
  render({ chat: app.chat.getActiveChat(), container: app.dom.messagesScroll });
})();
