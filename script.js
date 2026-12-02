(() => {
  "use strict";

  const STORAGE_KEY = "three_cat_chat_state_v1";

  const DEFAULT_SETTINGS = {
    orbitSpeed: 1.0,
    gravityPull: 1.0,
    catOpacity: 0.34,
    showTrack: false,
    showTrails: true
  };
  const compactViewportQuery = window.matchMedia("(max-width: 720px)");

  function safeReadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function safeWriteStorage(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage errors in restricted environments
    }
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
        activeChatId: saved.activeChatId || saved.chats[0].id,
        historyCollapsed: compactViewportQuery.matches || Boolean(saved.historyCollapsed),
        settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) }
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

  function persist() {
    safeWriteStorage(state);
  }

  // DOM References
  const historyPanel = document.getElementById("historyPanel");
  const historyList = document.getElementById("historyList");
  const collapseHistoryBtn = document.getElementById("collapseHistoryBtn");
  const navChatBtn = document.getElementById("navChatBtn");
  const pluginPanel = document.getElementById("pluginPanel");
  const navPluginsBtn = document.getElementById("navPluginsBtn");
  const collapsePluginBtn = document.getElementById("collapsePluginBtn");
  const managePluginsBtn = document.getElementById("managePluginsBtn");
  const pluginWorkspace = document.getElementById("pluginWorkspace");
  const pluginBackToChatBtn = document.getElementById("pluginBackToChatBtn");
  const pluginWorkspaceSettingsBtn = document.getElementById("pluginWorkspaceSettingsBtn");
  const pluginWorkspaceNoticeSettingsBtn = document.getElementById("pluginWorkspaceNoticeSettingsBtn");
  const navNewChatBtn = document.getElementById("navNewChatBtn");
  const navSettingsBtn = document.getElementById("navSettingsBtn");
  const brandBtn = document.getElementById("brandBtn");

  const chatContent = document.getElementById("chatContent");
  const emptyState = document.getElementById("emptyState");
  const messagesScroll = document.getElementById("messagesScroll");
  const composerForm = document.getElementById("composerForm");
  const composerWrap = document.getElementById("composerWrap");
  const messageInput = document.getElementById("messageInput");
  const sendButton = document.getElementById("sendBtn");
  const composerPluginButtons = document.getElementById("composerPluginButtons");
  const composerPluginStatus = document.getElementById("composerPluginStatus");
  let pluginPanelOpen = false;

  const settingsModal = document.getElementById("settingsModal");
  const closeSettingsBtn = document.getElementById("closeSettingsBtn");
  const speedRange = document.getElementById("speedRange");
  const gravityRange = document.getElementById("gravityRange");
  const opacityRange = document.getElementById("opacityRange");
  const speedValue = document.getElementById("speedValue");
  const gravityValue = document.getElementById("gravityValue");
  const opacityValue = document.getElementById("opacityValue");
  const showTrackToggle = document.getElementById("showTrackToggle");
  const showTrailsToggle = document.getElementById("showTrailsToggle");
  const resetSettingsBtn = document.getElementById("resetSettingsBtn");
  const clearChatsBtn = document.getElementById("clearChatsBtn");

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
    state.chats = state.chats.filter((c) => c.id !== id);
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

  function setPluginWorkspaceView(isOpen) {
    pluginWorkspace.hidden = !isOpen;
    if (isOpen && compactViewportQuery.matches && pluginPanelOpen) {
      togglePluginPanel(false);
    }
    chatContent.hidden = isOpen;
    composerWrap.hidden = isOpen;
    if (!isOpen) {
      resizeCanvas();
      scheduleCanvasRender();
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
    messagesScroll.innerHTML = "";

    if (!chat || chat.messages.length === 0) {
      emptyState.hidden = false;
      resizeCanvas();
      scheduleCanvasRender();
      return;
    }

    emptyState.hidden = true;
    chat.messages.forEach((msg) => {
      const row = document.createElement("div");
      row.className = "message-row";

      const bubble = document.createElement("div");
      bubble.className = "message-bubble";

      const textNode = document.createElement("div");
      textNode.textContent = msg.text;

      const timeNode = document.createElement("span");
      timeNode.className = "message-time";
      timeNode.textContent = formatTime(msg.ts);

      bubble.appendChild(textNode);
      bubble.appendChild(timeNode);
      row.appendChild(bubble);
      messagesScroll.appendChild(row);
    });

    messagesScroll.scrollTop = messagesScroll.scrollHeight;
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
  }

  function renderAll() {
    renderHistoryVisibility();
    renderHistoryList();
    renderMessages();
    renderSettingsUI();
  }

  function sendMessage() {
    const text = messageInput.value.trim();
    if (!text) return;

    if (window.ChatPluginHost && window.ChatPluginHost.submitChatBarMessage(text)) {
      return;
    }

    const chat = getActiveChat();
    if (!chat) return;

    if (chat.messages.length === 0) {
      chat.title = text.length > 28 ? text.slice(0, 28) + "…" : text;
    }
    chat.messages.push({ text, ts: Date.now() });

    messageInput.value = "";
    messageInput.style.height = "auto";
    persist();
    renderAll();
  }

  // Event Listeners
  composerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage();
  });

  messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + "px";
  });

  navNewChatBtn.addEventListener("click", createNewChat);

  collapseHistoryBtn.addEventListener("click", () => {
    toggleHistory(true);
    navChatBtn.focus();
  });

  navChatBtn.addEventListener("click", () => {
    if (window.ChatPluginHost) {
      window.ChatPluginHost.closePluginWorkspace();
    }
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

  managePluginsBtn.addEventListener("click", openSettings);
  pluginWorkspaceSettingsBtn.addEventListener("click", openSettings);
  pluginWorkspaceNoticeSettingsBtn.addEventListener("click", openSettings);
  pluginBackToChatBtn.addEventListener("click", () => {
    if (window.ChatPluginHost) {
      window.ChatPluginHost.closePluginWorkspace();
    }
    messageInput.focus();
  });

  brandBtn.addEventListener("click", () => {
    messageInput.focus();
  });

  function openSettings() {
    renderSettingsUI();
    settingsModal.hidden = false;
    navSettingsBtn.setAttribute("aria-expanded", "true");
  }

  function closeSettings() {
    settingsModal.hidden = true;
    navSettingsBtn.setAttribute("aria-expanded", "false");
  }

  navSettingsBtn.addEventListener("click", openSettings);
  closeSettingsBtn.addEventListener("click", closeSettings);

  settingsModal.addEventListener("click", (e) => {
    if (e.target === settingsModal) closeSettings();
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

  resetSettingsBtn.addEventListener("click", () => {
    state.settings = { ...DEFAULT_SETTINGS };
    persist();
    renderSettingsUI();
    scheduleCanvasRender();
  });

  clearChatsBtn.addEventListener("click", () => {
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

  reduceMotionQuery.addEventListener("change", scheduleCanvasRender);
  compactViewportQuery.addEventListener("change", (event) => {
    if (event.matches) {
      if (!state.historyCollapsed) toggleHistory(true);
      if (pluginPanelOpen) togglePluginPanel(false);
    }
  });

  // Initialize
  renderAll();
  renderPluginPanelVisibility();
  scheduleCanvasRender();

  if (window.ChatPluginHost) {
    window.ChatPluginHost.initialize({
      listElement: document.getElementById("pluginManagerList"),
      statusElement: document.getElementById("pluginManagerStatus"),
      reloadButton: document.getElementById("reloadPluginsBtn"),
      importButton: document.getElementById("importPluginBtn"),
      importInput: document.getElementById("pluginFolderInput"),
      notificationRegion: document.getElementById("pluginToastRegion"),
      navigationElement: document.getElementById("pluginNavList"),
      workspaceTitleElement: document.getElementById("pluginWorkspaceTitle"),
      workspaceDescriptionElement: document.getElementById("pluginWorkspaceDescription"),
      workspaceStatusElement: document.getElementById("pluginWorkspaceStatus"),
      workspaceNoticeElement: document.getElementById("pluginWorkspaceNotice"),
      workspaceNoticeTextElement: document.getElementById("pluginWorkspaceNoticeText"),
      workspaceNoticeSettingsButton: pluginWorkspaceNoticeSettingsBtn,
      workspaceFrameHost: document.getElementById("pluginWorkspaceFrameHost"),
      chatBarElement: composerPluginButtons,
      messageInput,
      sendButton,
      composerStatusElement: composerPluginStatus,
      onWorkspaceChange: setPluginWorkspaceView,
      onOpenSettings: openSettings
    });
  } else {
    const pluginStatus = document.getElementById("pluginManagerStatus");
    if (pluginStatus) {
      pluginStatus.textContent = "The plugin host failed to initialize.";
      pluginStatus.classList.add("is-error");
    }
    const pluginNavigation = document.getElementById("pluginNavList");
    if (pluginNavigation) {
      const pluginNavigationStatus = document.createElement("p");
      pluginNavigationStatus.className = "plugin-nav-empty";
      pluginNavigationStatus.setAttribute("role", "status");
      pluginNavigationStatus.textContent = "The plugin host failed to initialize.";
      pluginNavigation.replaceChildren(pluginNavigationStatus);
      pluginNavigation.setAttribute("aria-busy", "false");
    }
  }

  // Register the service worker only on a secure origin.
  if ("serviceWorker" in navigator) {
    const isSecureOrigin =
      window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (isSecureOrigin) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => {
          // Ignore registration errors in preview contexts
        });
      });
    }
  }
})();
