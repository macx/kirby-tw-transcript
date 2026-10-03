// src/podlove-player.ts
var PODLOVE_SCRIPT_SELECTOR = "script[data-podlove-embed]";
var IFRAME_THEME_STYLE_ID = "twz-podlove-theme";
var REQUEST_PLAYTIME = "PLAYER_REQUEST_PLAYTIME";
var REQUEST_PLAY = "PLAYER_REQUEST_PLAY";
var PODLOVE_STATE_PATHS = [
  ["playtime"],
  ["playtimeMs"],
  ["runtime", "playtime"],
  ["runtime", "playtimeMs"],
  ["player", "playtime"],
  ["player", "playtimeMs"],
  ["position"],
  ["runtime", "position"],
  ["player", "position"],
  ["currentTime"],
  ["runtime", "currentTime"],
  ["player", "currentTime"],
  ["timepiece", "playtime"],
  ["timepiece", "position"],
  ["time"],
  ["runtime", "time"]
];
var transcriptSyncedStores = /* @__PURE__ */ new WeakSet();
var MAX_AUTO_FOLLOW_JUMP_MS = 18e4;
var lastActiveTranscriptPlaytime = null;
var lastAutoFollowAt = 0;
var AUTO_FOLLOW_MIN_INTERVAL_MS = 700;
var MANUAL_SEEK_GLITCH_GUARD_MS = 2e4;
var MANUAL_SEEK_NEAR_START_MS = 3e4;
var END_OF_TRACK_TOLERANCE_MS = 1500;
var END_OF_TRACK_GLITCH_RATIO = 0.85;
var END_OF_TRACK_GLITCH_MIN_JUMP_MS = 45e3;
var lastManualTranscriptSeekAt = 0;
var lastManualTranscriptSeekPlaytime = null;
var DEFAULT_VISIBLE_COMPONENTS = [
  "poster",
  "showTitle",
  "episodeTitle",
  "progressbar",
  "controlSteppers",
  "controlChapters",
  "controlVolume",
  "chapters"
];
var parseJson = (value) => {
  if (!value) {
    return null;
  }
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};
var getEpisodeDateLabel = (episode) => {
  const dateCandidates = [episode.publicationDate, episode.date, episode.published, episode.updated];
  for (const candidate of dateCandidates) {
    if (typeof candidate !== "string" || candidate.trim() === "") {
      continue;
    }
    const parsedDate = new Date(candidate);
    if (Number.isNaN(parsedDate.getTime())) {
      continue;
    }
    return new Intl.DateTimeFormat("de-DE").format(parsedDate);
  }
  return "";
};
var getEpisodeSubtitleLabel = (episode) => {
  const subtitleCandidates = [episode.subtitle, episode.episodeSubtitle];
  for (const candidate of subtitleCandidates) {
    if (typeof candidate === "string" && candidate.trim() !== "") {
      return candidate.trim();
    }
  }
  return "";
};
var applyShowTitleOverride = (episode) => {
  if (!episode || typeof episode !== "object" || Array.isArray(episode)) {
    return episode;
  }
  const episodeRecord = episode;
  const showValue = episodeRecord.show;
  if (!showValue || typeof showValue !== "object" || Array.isArray(showValue)) {
    return episode;
  }
  const showRecord = showValue;
  const subtitle = getEpisodeSubtitleLabel(episodeRecord);
  if (subtitle === "") {
    return episode;
  }
  const dateLabel = getEpisodeDateLabel(episodeRecord);
  const title = dateLabel !== "" ? `${subtitle} vom ${dateLabel}` : subtitle;
  return {
    ...episodeRecord,
    show: {
      ...showRecord,
      title
    }
  };
};
var getActiveColorMode = () => {
  const mode = document.documentElement.getAttribute("mode");
  if (mode === "light" || mode === "dark") {
    return mode;
  }
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  return prefersDark ? "dark" : "light";
};
var getThemeTokens = (mode) => {
  if (mode === "dark") {
    return {
      brand: "#c6a3ff",
      brandDark: "#c6a3ff",
      brandDarkest: "#c6a3ff",
      brandLightest: "hsl(30 9% 22%)",
      shadeBase: "hsl(30 9% 22%)",
      shadeDark: "rgba(255, 255, 255, 0.1)",
      contrast: "#ffffff",
      alt: "#ffffff"
    };
  }
  return {
    brand: "#6e33cc",
    brandDark: "#6e33cc",
    brandDarkest: "#6e33cc",
    brandLightest: "#fffcd1",
    shadeBase: "#fff894",
    shadeDark: "rgba(0, 0, 0, 0.1)",
    contrast: "#2e2e2e",
    alt: "#2e2e2e"
  };
};
var applyThemeTokensFromCss = (config) => {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return config;
  }
  const podloveConfig = config;
  if (!podloveConfig.theme || typeof podloveConfig.theme !== "object" || Array.isArray(podloveConfig.theme)) {
    podloveConfig.theme = {};
  }
  const existingTokens = podloveConfig.theme.tokens && typeof podloveConfig.theme.tokens === "object" ? podloveConfig.theme.tokens : {};
  podloveConfig.theme.tokens = {
    ...existingTokens,
    ...getThemeTokens(getActiveColorMode())
  };
  return podloveConfig;
};
var loadPodloveScript = (win, embedSrc) => {
  if (win.podlovePlayer) {
    return Promise.resolve();
  }
  const state = win.__twzPodloveState;
  if (!state) {
    return Promise.resolve();
  }
  if (state.scriptPromise) {
    return state.scriptPromise;
  }
  const existingScript = document.querySelector(PODLOVE_SCRIPT_SELECTOR);
  const src = embedSrc?.trim() ?? "";
  if (!existingScript && src === "") {
    return Promise.reject(
      new Error(
        "Podlove embed.js URL missing: set data-podlove-embed-src on the player element or include <script data-podlove-embed>."
      )
    );
  }
  state.scriptPromise = new Promise((resolve, reject) => {
    let script = existingScript;
    if (!script) {
      script = document.createElement("script");
      script.src = src;
      script.dataset.podloveEmbed = "1";
      document.head.appendChild(script);
    }
    if (win.podlovePlayer) {
      resolve();
      return;
    }
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("Podlove embed.js failed to load")), {
      once: true
    });
  });
  return state.scriptPromise;
};
var getIframeThemeStyle = (mode) => {
  const background = mode === "dark" ? "hsl(30 9% 22%)" : "#fffcd1";
  const contrast = mode === "dark" ? "#ffffff" : "#2e2e2e";
  const divider = mode === "dark" ? "rgba(255, 255, 255, 0.2)" : "rgba(0, 0, 0, 0.2)";
  return `
    #app,
    #app.loaded,
    #App,
    #App.loaded {
      opacity: 1 !important;
      transition: none !important;
      animation: none !important;
      background-color: ${background} !important;
      color: ${contrast} !important;
    }

    root {
      background-color: ${background} !important;
      color: ${contrast} !important;
    }

    divider {
      background-color: ${divider} !important;
    }

    .play-button,
    .play-button > div {
      min-width: 32px !important;
      width: 32px !important;
      height: 32px !important;
      min-height: 32px !important;
    }

    .show-title,
    show-title,
    [data-test='show-title'] {
      font-weight: 400 !important;
      color: ${contrast} !important;
    }

    [data-test='show-title-link'] {
      color: ${contrast} !important;
    }

    [data-test='poster'] .image {
      outline: 1px solid ${mode === "dark" ? "rgba(255, 255, 255, 0.15)" : "rgba(0, 0, 0, 0.18)"};
      box-shadow: 0 4px 12px -2px rgba(0, 0, 0, ${mode === "dark" ? "0.4" : "0.15"});
    }
  `;
};
var patchIframeTheme = (iframe, mode) => {
  let doc = null;
  try {
    doc = iframe.contentDocument;
  } catch {
    return false;
  }
  if (!doc) {
    return false;
  }
  const root = doc.head ?? doc.documentElement;
  if (!root) {
    return false;
  }
  let style = doc.getElementById(IFRAME_THEME_STYLE_ID);
  if (!style) {
    style = doc.createElement("style");
    style.id = IFRAME_THEME_STYLE_ID;
    root.appendChild(style);
  }
  style.textContent = getIframeThemeStyle(mode);
  const app = doc.getElementById("app") ?? doc.getElementById("App");
  if (app) {
    app.classList.add("loaded");
    app.style.opacity = "1";
    app.style.transition = "none";
    app.style.animation = "none";
    app.style.backgroundColor = mode === "dark" ? "hsl(30 9% 22%)" : "#fffcd1";
  }
  const dividerColor = mode === "dark" ? "rgba(255, 255, 255, 0.2)" : "rgba(0, 0, 0, 0.2)";
  for (const divider of doc.querySelectorAll("divider")) {
    divider.style.backgroundColor = dividerColor;
  }
  return true;
};
var applyIframeTheme = (element, mode) => {
  const patchIframe = (iframe) => {
    const runPatch = () => {
      let attempts = 0;
      const maxAttempts = 180;
      const tick = () => {
        attempts += 1;
        if (patchIframeTheme(iframe, mode) || attempts >= maxAttempts) {
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (iframe.dataset.twzThemeListener !== "1") {
      iframe.dataset.twzThemeListener = "1";
      iframe.addEventListener("load", () => runPatch());
    }
    runPatch();
  };
  for (const iframe of element.querySelectorAll("iframe")) {
    patchIframe(iframe);
  }
  if (element.dataset.twzIframeObserver !== "1") {
    element.dataset.twzIframeObserver = "1";
    const observer = new MutationObserver(() => {
      const currentMode = getActiveColorMode();
      for (const iframe of element.querySelectorAll("iframe")) {
        patchIframe(iframe);
        patchIframeTheme(iframe, currentMode);
      }
    });
    observer.observe(element, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), 5e3);
  }
};
var resetMountedPlayer = (element) => {
  element.removeAttribute("data-podlove-mounted");
  element.removeAttribute("data-twz-iframe-observer");
  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
};
var remountPlayersForTheme = (win) => {
  const state = win.__twzPodloveState;
  if (!state) {
    return;
  }
  for (const [element, payload] of state.payloads.entries()) {
    if (!document.contains(element)) {
      state.payloads.delete(element);
      continue;
    }
    const refreshedPayload = {
      ...payload,
      config: applyThemeTokensFromCss(parseJson(element.dataset.podloveConfig))
    };
    state.payloads.set(element, refreshedPayload);
    if (element.dataset.podloveMounted === "1") {
      resetMountedPlayer(element);
      mountPlayer(refreshedPayload);
    }
  }
};
var getPrimaryPlayerStore = () => {
  const state = window.__twzPodloveState;
  if (!state || state.stores.size === 0) {
    return null;
  }
  const firstEntry = state.stores.values().next();
  return firstEntry.done ? null : firstEntry.value;
};
var getPrimaryPlayerHost = () => {
  return document.querySelector("[data-podlove-player]");
};
var waitForPlayerReady = (store) => {
  const currentLifecycle = store.getState?.().lifecycle;
  if (currentLifecycle === "ready" || typeof store.subscribe !== "function") {
    return Promise.resolve(store);
  }
  return new Promise((resolve) => {
    const unsubscribe = store.subscribe?.(() => {
      if (store.getState?.().lifecycle !== "ready") {
        return;
      }
      unsubscribe?.();
      resolve(store);
    });
  });
};
var nextAnimationFrame = () => {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
};
var settlePlayerAfterReady = async (store) => {
  await Promise.resolve();
  await nextAnimationFrame();
  return store;
};
var requestPlayerSeek = (store, playtime) => {
  store.dispatch({ type: REQUEST_PLAYTIME, payload: playtime });
};
var isSyncableTranscriptButton = (button) => {
  const segment = button.closest(".twt-segment");
  if (!segment) {
    return false;
  }
  const content = segment.querySelector(".twt-content");
  return (content?.textContent ?? "").trim() !== "";
};
var getTranscriptTimestampPoints = (syncableOnly = false) => {
  const points = [];
  for (const button of document.querySelectorAll(".twt-timestamp[data-timestamp]")) {
    if (syncableOnly && !isSyncableTranscriptButton(button)) {
      continue;
    }
    const playtime = Number(button.dataset.timestamp);
    if (!Number.isFinite(playtime) || playtime < 0) {
      continue;
    }
    points.push({ button, playtime });
  }
  points.sort((a, b) => a.playtime - b.playtime);
  return points;
};
var getValueAtPath = (source, path) => {
  let current = source;
  for (const segment of path) {
    if (!current || typeof current !== "object") {
      return void 0;
    }
    if (typeof current.get === "function") {
      current = current.get(segment);
      continue;
    }
    if (Array.isArray(current)) {
      return void 0;
    }
    current = current[segment];
  }
  return current;
};
var normalizePlaytimeToMilliseconds = (playtime, points) => {
  const maxTimestamp = points.length > 0 ? points[points.length - 1].playtime : 0;
  if (maxTimestamp >= 6e4 && playtime > 0 && playtime < maxTimestamp / 20) {
    return playtime * 1e3;
  }
  return playtime;
};
var getStorePlaytime = (store) => {
  const rawState = store.getState?.();
  if (!rawState || typeof rawState !== "object") {
    return null;
  }
  const state = typeof rawState.toJS === "function" ? rawState.toJS() : rawState;
  const points = getTranscriptTimestampPoints(true);
  const fallbackPoints = points.length > 0 ? points : getTranscriptTimestampPoints(false);
  const maxTimestamp = fallbackPoints[fallbackPoints.length - 1]?.playtime ?? 0;
  for (const path of PODLOVE_STATE_PATHS) {
    const value = getValueAtPath(state, path);
    if (typeof value !== "number" || Number.isFinite(value) !== true || value < 0) {
      continue;
    }
    const normalized = normalizePlaytimeToMilliseconds(value, fallbackPoints);
    if (maxTimestamp > 0 && normalized > maxTimestamp + 3e4) {
      continue;
    }
    return normalized;
  }
  return null;
};
var hasTranscriptTimestamps = () => document.querySelector(".twt-timestamp[data-timestamp]") !== null;
var updateStickyPlayerAvailability = () => {
  const stickyPlayers = document.querySelectorAll(".episode-player-sticky");
  const enableSticky = hasTranscriptTimestamps();
  for (const stickyPlayer of stickyPlayers) {
    stickyPlayer.classList.toggle("is-sticky-enabled", enableSticky);
  }
};
var getStickyHeaderOffset = () => {
  const rootStyles = window.getComputedStyle(document.documentElement);
  const header = Number.parseFloat(rootStyles.getPropertyValue("--header-size")) || 0;
  const content = Number.parseFloat(rootStyles.getPropertyValue("--sp-content")) || 0;
  return Math.max(0, header + content);
};
var getStickyPlayerBottomOffset = () => {
  const headerOffset = getStickyHeaderOffset();
  const stickyPlayer = document.querySelector(
    ".episode-player-sticky.is-sticky-enabled"
  );
  if (!stickyPlayer) {
    return headerOffset;
  }
  const rect = stickyPlayer.getBoundingClientRect();
  const stickyTop = Number.parseFloat(
    window.getComputedStyle(stickyPlayer).getPropertyValue("top") || "0"
  );
  if (Math.abs(rect.top - stickyTop) > 2 || rect.bottom <= headerOffset) {
    return headerOffset;
  }
  const cappedBottom = Math.min(rect.bottom, window.innerHeight * 0.55);
  return Math.max(headerOffset, cappedBottom);
};
var getTranscriptFollowOffset = () => getStickyPlayerBottomOffset() + 16;
var shouldAutoFollowTranscript = (button) => {
  const transcriptRoot = button.closest(".tw-transcript");
  if (!transcriptRoot) {
    return false;
  }
  const rect = transcriptRoot.getBoundingClientRect();
  const viewportTop = getTranscriptFollowOffset();
  return rect.bottom > viewportTop && rect.top < window.innerHeight;
};
var followActiveTranscriptEntry = (button) => {
  if (!shouldAutoFollowTranscript(button)) {
    return;
  }
  const now = Date.now();
  if (now - lastAutoFollowAt < AUTO_FOLLOW_MIN_INTERVAL_MS) {
    return;
  }
  const segment = button.closest(".twt-segment");
  if (!segment) {
    return;
  }
  const stickyOffset = getTranscriptFollowOffset();
  const segmentTop = window.scrollY + segment.getBoundingClientRect().top;
  const targetTop = Math.max(segmentTop - stickyOffset, 0);
  if (Math.abs(window.scrollY - targetTop) < 2) {
    return;
  }
  window.scrollTo({ top: targetTop, behavior: "smooth" });
  lastAutoFollowAt = now;
};
var shouldFollowActiveChange = (activePlaytime) => {
  if (lastActiveTranscriptPlaytime === null) {
    lastActiveTranscriptPlaytime = activePlaytime;
    return false;
  }
  const delta = activePlaytime - lastActiveTranscriptPlaytime;
  lastActiveTranscriptPlaytime = activePlaytime;
  if (delta <= 0) {
    return false;
  }
  if (delta > MAX_AUTO_FOLLOW_JUMP_MS) {
    return false;
  }
  return true;
};
var shouldIgnoreManualSeekEndGlitch = (playtime, points) => {
  if (lastManualTranscriptSeekPlaytime === null) {
    return false;
  }
  const elapsedSinceManualSeek = Date.now() - lastManualTranscriptSeekAt;
  if (elapsedSinceManualSeek > MANUAL_SEEK_GLITCH_GUARD_MS) {
    lastManualTranscriptSeekPlaytime = null;
    return false;
  }
  if (lastManualTranscriptSeekPlaytime > MANUAL_SEEK_NEAR_START_MS) {
    return false;
  }
  const endPlaytime = points[points.length - 1]?.playtime ?? 0;
  if (endPlaytime <= 0) {
    return false;
  }
  const jumpFromManual = playtime - lastManualTranscriptSeekPlaytime;
  if (jumpFromManual < END_OF_TRACK_GLITCH_MIN_JUMP_MS) {
    return false;
  }
  const nearEndByTolerance = playtime >= endPlaytime - END_OF_TRACK_TOLERANCE_MS;
  const nearEndByRatio = playtime >= endPlaytime * END_OF_TRACK_GLITCH_RATIO;
  return nearEndByTolerance || nearEndByRatio;
};
var syncActiveTranscriptTimestamp = (playtime) => {
  const points = getTranscriptTimestampPoints(true);
  if (points.length === 0) {
    lastActiveTranscriptPlaytime = null;
    return;
  }
  const normalizedPlaytime = normalizePlaytimeToMilliseconds(playtime, points);
  if (shouldIgnoreManualSeekEndGlitch(normalizedPlaytime, points)) {
    return;
  }
  let active = points[0];
  for (const point of points) {
    if (point.playtime > normalizedPlaytime) {
      break;
    }
    active = point;
  }
  const changed = setActiveTranscriptTimestamp(active.button);
  if (changed && shouldFollowActiveChange(active.playtime)) {
    followActiveTranscriptEntry(active.button);
  }
};
var syncTranscriptTimestampsWithStore = (store) => {
  if (transcriptSyncedStores.has(store) || typeof store.subscribe !== "function") {
    return;
  }
  transcriptSyncedStores.add(store);
  let initialPlaytimeSettled = false;
  let suspiciousInitialIgnoredCount = 0;
  let frameRequested = false;
  const scheduleSync = () => {
    if (frameRequested) {
      return;
    }
    frameRequested = true;
    window.requestAnimationFrame(() => {
      frameRequested = false;
      const playtime = getStorePlaytime(store);
      if (playtime === null) {
        return;
      }
      if (!initialPlaytimeSettled) {
        const points = getTranscriptTimestampPoints(true);
        const maxPlaytime = points[points.length - 1]?.playtime ?? 0;
        if (maxPlaytime > 0 && playtime >= maxPlaytime - 1e3 && suspiciousInitialIgnoredCount < 5) {
          suspiciousInitialIgnoredCount += 1;
          return;
        }
        initialPlaytimeSettled = true;
      }
      syncActiveTranscriptTimestamp(playtime);
    });
  };
  store.subscribe(scheduleSync);
  scheduleSync();
};
var ensurePrimaryPlayerStore = () => {
  const existingStore = getPrimaryPlayerStore();
  if (existingStore) {
    return existingStore;
  }
  const win = window;
  const state = win.__twzPodloveState;
  if (!state || state.payloads.size === 0) {
    return null;
  }
  const firstPayload = state.payloads.values().next();
  if (firstPayload.done) {
    return null;
  }
  return mountPlayer(firstPayload.value);
};
var setActiveTranscriptTimestamp = (button) => {
  let changed = false;
  for (const timestampButton of document.querySelectorAll(".twt-timestamp")) {
    if (timestampButton === button) {
      if (timestampButton.dataset.playerActive !== "1" || timestampButton.getAttribute("aria-current") !== "true") {
        changed = true;
      }
      timestampButton.dataset.playerActive = "1";
      timestampButton.setAttribute("aria-current", "true");
      continue;
    }
    if (timestampButton.dataset.playerActive === "1" || timestampButton.getAttribute("aria-current") === "true") {
      changed = true;
    }
    delete timestampButton.dataset.playerActive;
    timestampButton.removeAttribute("aria-current");
  }
  return changed;
};
var initTranscriptTimestampLinks = () => {
  if (document.documentElement.dataset.twzTranscriptTimestampListener === "1") {
    return;
  }
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    const button = target.closest(".twt-timestamp[data-timestamp]");
    if (!button) {
      return;
    }
    const playtime = Number(button.dataset.timestamp);
    if (!Number.isFinite(playtime) || playtime < 0) {
      return;
    }
    const storePromise = ensurePrimaryPlayerStore();
    if (!storePromise) {
      return;
    }
    event.preventDefault();
    button.dataset.playerPending = "1";
    storePromise.then((store) => waitForPlayerReady(store)).then((store) => settlePlayerAfterReady(store)).then(async (store) => {
      if (!store || typeof store.dispatch !== "function") {
        return;
      }
      requestPlayerSeek(store, playtime);
      store.dispatch({ type: REQUEST_PLAY });
      await nextAnimationFrame();
      requestPlayerSeek(store, playtime);
      delete button.dataset.playerPending;
      setActiveTranscriptTimestamp(button);
      lastActiveTranscriptPlaytime = playtime;
      lastAutoFollowAt = Date.now();
      lastManualTranscriptSeekAt = Date.now();
      lastManualTranscriptSeekPlaytime = playtime;
      const playerHost = getPrimaryPlayerHost();
      playerHost?.scrollIntoView({ behavior: "smooth", block: "start" });
    }).catch(() => {
      delete button.dataset.playerPending;
    });
  });
  document.documentElement.dataset.twzTranscriptTimestampListener = "1";
};
var mountPlayer = (payload) => {
  const win = window;
  const element = document.querySelector(payload.selector);
  if (!element) {
    return null;
  }
  if (payload.storePromise) {
    return payload.storePromise;
  }
  if (element.dataset.podloveMounted === "1") {
    return win.__twzPodloveState?.stores.get(element) ?? null;
  }
  const storePromise = loadPodloveScript(win, element.dataset.podloveEmbedSrc).then(() => {
    if (!win.podlovePlayer || element.dataset.podloveMounted === "1") {
      return win.__twzPodloveState?.stores.get(element) ?? payload.storePromise ?? null;
    }
    if (payload.variant) {
      element.dataset.variant = payload.variant;
    }
    if (payload.template) {
      element.dataset.template = payload.template;
    }
    let configForMount = payload.config;
    if (payload.variant || payload.template || payload.transparent) {
      const configObject = payload.config && typeof payload.config === "object" && !Array.isArray(payload.config) ? { ...payload.config } : {};
      if (payload.variant && configObject.variant === void 0) {
        configObject.variant = payload.variant;
      }
      if (payload.template && configObject.template === void 0) {
        configObject.template = payload.template;
      }
      if (payload.transparent && configObject.transparent === void 0) {
        configObject.transparent = true;
      }
      const visibleComponents = Array.isArray(configObject.visibleComponents) ? [...configObject.visibleComponents] : [];
      if (visibleComponents.length === 0) {
        configObject.visibleComponents = [...DEFAULT_VISIBLE_COMPONENTS];
      } else if (!visibleComponents.includes("progressbar")) {
        visibleComponents.push("progressbar");
        configObject.visibleComponents = visibleComponents;
      }
      configForMount = configObject;
    }
    const mountedStorePromise = win.podlovePlayer(
      payload.selector,
      payload.episode,
      configForMount
    );
    void mountedStorePromise.then((store) => waitForPlayerReady(store)).then((store) => {
      syncTranscriptTimestampsWithStore(store);
      setTimeout(() => {
        for (const input of element.querySelectorAll(
          'input[type="range"][aria-hidden="true"]'
        )) {
          input.removeAttribute("aria-hidden");
          input.setAttribute("tabindex", "-1");
        }
      }, 300);
    }).catch(() => {
    });
    payload.storePromise = mountedStorePromise;
    win.__twzPodloveState?.stores.set(element, mountedStorePromise);
    element.dataset.podloveMounted = "1";
    applyIframeTheme(element, getActiveColorMode());
    return mountedStorePromise;
  }).catch((error) => {
    console.warn("[tw-transcript]", error);
    return Promise.reject(new Error("Podlove player mount failed"));
  });
  payload.storePromise = storePromise;
  win.__twzPodloveState?.stores.set(element, storePromise);
  return storePromise;
};
var initPodlovePlayers = () => {
  const win = window;
  if (!win.__twzPodloveState) {
    win.__twzPodloveState = {
      activeMode: getActiveColorMode(),
      observer: null,
      payloads: /* @__PURE__ */ new Map(),
      stores: /* @__PURE__ */ new Map(),
      scriptPromise: null
    };
  }
  updateStickyPlayerAvailability();
  initTranscriptTimestampLinks();
  const entries = Array.from(document.querySelectorAll("[data-podlove-player]"));
  if (entries.length === 0) {
    return;
  }
  const payloads = /* @__PURE__ */ new Map();
  for (const element of entries) {
    if (!element.id) {
      continue;
    }
    payloads.set(element, {
      selector: `#${element.id}`,
      config: applyThemeTokensFromCss(parseJson(element.dataset.podloveConfig)),
      episode: applyShowTitleOverride(parseJson(element.dataset.podloveEpisode)),
      variant: element.dataset.podloveVariant?.trim() || null,
      template: element.dataset.podloveTemplate?.trim() || null,
      transparent: element.dataset.podloveTransparent === "1"
    });
  }
  win.__twzPodloveState.payloads = payloads;
  if (document.documentElement.dataset.podloveModeListener !== "1") {
    document.documentElement.addEventListener("twz:modechange", (event) => {
      const state = window.__twzPodloveState;
      if (!state) {
        return;
      }
      const detail = event.detail;
      const nextMode = detail?.effectiveMode ?? getActiveColorMode();
      if (nextMode === state.activeMode) {
        return;
      }
      state.activeMode = nextMode;
      remountPlayersForTheme(window);
    });
    document.documentElement.dataset.podloveModeListener = "1";
  }
  if ("IntersectionObserver" in window) {
    const observer = win.__twzPodloveState.observer ?? new IntersectionObserver(
      (observerEntries) => {
        for (const entry of observerEntries) {
          if (!entry.isIntersecting) {
            continue;
          }
          const element = entry.target;
          const payload = payloads.get(element);
          if (payload) {
            mountPlayer(payload);
          }
          observer.unobserve(element);
        }
      },
      { rootMargin: "300px 0px" }
    );
    win.__twzPodloveState.observer = observer;
    for (const element of payloads.keys()) {
      observer.observe(element);
    }
    return;
  }
  for (const payload of payloads.values()) {
    mountPlayer(payload);
  }
};
window.initPodlovePlayers = initPodlovePlayers;
export {
  initPodlovePlayers
};
