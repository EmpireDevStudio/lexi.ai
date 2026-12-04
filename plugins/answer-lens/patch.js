(() => {
  "use strict";

  const PLUGIN_ID = "answer-lens";
  const MAX_ANSWER_CHARACTERS = 7000;
  const MAX_QUESTION_CHARACTERS = 1500;
  let removeRenderHook = null;
  let app = null;
  const status = document.getElementById("answerLensStatus");
  const host = window.ThreeCatPlugins.connect(PLUGIN_ID, {
    onDestroy() {
      if (removeRenderHook) removeRenderHook();
      if (app) {
        app.dom.messagesScroll.removeEventListener("click", prepareInspection);
        app.dom.messagesScroll.querySelectorAll(".tc-answer-lens-action")
          .forEach((button) => button.remove());
      }
    }
  });
  app = host.app;

  function prepareInspection(event) {
    const button = event.target.closest(".tc-answer-lens-action");
    if (!button) return;
    const chat = app.chat.getActiveChat();
    const index = Number(button.dataset.messageIndex);
    const answer = chat && chat.messages[index];
    if (!answer || answer.role !== "assistant" || typeof answer.text !== "string") return;
    const question = chat.messages.slice(0, index).reverse()
      .find((message) => message.role === "user" && typeof message.text === "string");
    const questionText = question
      ? question.text.slice(0, MAX_QUESTION_CHARACTERS)
      : "(No preceding user prompt was found.)";
    const answerText = answer.text.slice(0, MAX_ANSWER_CHARACTERS);
    const truncated = answer.text.length > MAX_ANSWER_CHARACTERS;
    const prompt = [
      "Inspect the assistant response using only the supplied conversation context.",
      "Separate explicit facts, assumptions, and uncertain claims. Identify which claims are supported by the user's supplied context and which are not.",
      "Quote short excerpts as evidence. Do not claim external fact-checking or treat unsupported claims as verified.",
      "",
      "User prompt:",
      questionText,
      "",
      `Assistant response${truncated ? " (truncated for review)" : ""}:`,
      answerText
    ].join("\n");
    const input = app.dom.messageInput;
    input.value = prompt;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    status.textContent = "Inspection prompt is in the composer. Review it, select a model, and send only if you want to use a request.";
  }

  function render({ chat, container }) {
    if (!chat || !container) return;
    container.querySelectorAll(".message-row").forEach((row, index) => {
      const message = chat.messages[index];
      if (!message || message.role !== "assistant" || typeof message.text !== "string") return;
      if (row.querySelector(".tc-answer-lens-action")) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tc-answer-lens-action";
      button.dataset.messageIndex = String(index);
      button.textContent = "Inspect answer";
      button.setAttribute("aria-label", `Prepare an inspection prompt for answer ${index + 1}`);
      row.appendChild(button);
    });
  }

  app.dom.messagesScroll.addEventListener("click", prepareInspection);
  removeRenderHook = app.registerHook("afterRenderMessages", render);
  render({ chat: app.chat.getActiveChat(), container: app.dom.messagesScroll });
})();
