(() => {
  "use strict";

  const CHANNEL = "three-cat-chat-plugin";
  const PLUGIN_ID = "hello-notify";
  const statusElement = document.getElementById("pluginStatus");
  const notifyButton = document.getElementById("notifyButton");
  const pendingRequests = new Map();
  let token = "";
  let nextRequestId = 0;

  function requestHost(method, params) {
    if (!token) {
      return Promise.reject(new Error("The plugin is not connected to its host."));
    }

    const requestId = `hello-${++nextRequestId}`;
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        pendingRequests.delete(requestId);
        reject(new Error("The host did not respond in time."));
      }, 5000);

      pendingRequests.set(requestId, { resolve, reject, timeout });
      window.parent.postMessage({
        channel: CHANNEL,
        type: "plugin:request",
        pluginId: PLUGIN_ID,
        token,
        requestId,
        method,
        params
      }, "*");
    });
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data ||
        event.data.channel !== CHANNEL || event.data.pluginId !== PLUGIN_ID) {
      return;
    }

    const data = event.data;
    if (data.type === "host:connect" && data.apiVersion === 1 && typeof data.token === "string") {
      token = data.token;
      window.parent.postMessage({
        channel: CHANNEL,
        type: "plugin:ready",
        pluginId: PLUGIN_ID,
        apiVersion: 1,
        token
      }, "*");
      return;
    }

    if (data.token !== token || data.type !== "host:response" ||
        typeof data.requestId !== "string") {
      return;
    }

    const pending = pendingRequests.get(data.requestId);
    if (!pending) {
      return;
    }

    window.clearTimeout(pending.timeout);
    pendingRequests.delete(data.requestId);
    if (data.ok) {
      pending.resolve(data.result);
    } else {
      pending.reject(new Error(typeof data.error === "string" ? data.error : "The host request failed."));
    }
  });

  notifyButton.addEventListener("click", async () => {
    notifyButton.disabled = true;
    statusElement.textContent = "Sending request…";
    try {
      await requestHost("notify", { message: "Hello from the example plugin." });
      statusElement.textContent = "Notification sent.";
    } catch (error) {
      statusElement.textContent = error.message;
    } finally {
      notifyButton.disabled = !token;
    }
  });

  window.addEventListener("message", (event) => {
    if (event.source === window.parent && event.data &&
        event.data.channel === CHANNEL && event.data.pluginId === PLUGIN_ID &&
        event.data.type === "host:connected" && event.data.token === token) {
      notifyButton.disabled = false;
      statusElement.textContent = "Connected. The notification permission is active.";
    }
  });
})();
