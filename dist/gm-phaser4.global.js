(() => {
  // phaser4-facade-runtime:src/core/constants.js
  var DEFAULTS = {
    parent: "game",
    width: 720,
    height: 1280,
    minHeight: 1280,
    // Design reference height used for portrait profile labeling.
    targetHeight: 1560,
    maxHeight: 1680,
    desktopBreakpoint: 1e3,
    desktopMinWidth: 1280,
    desktopHeight: 720,
    desktopMaxWidth: 1920,
    responsive: false,
    // Optional world-scale quantum for fixed-pixel presentations.
    integerScaleStep: null,
    bleed: 300,
    background: 1118481,
    safeColor: 3355443,
    bleedColor: 2236962,
    stage: true,
    // Legacy GML aliases are opt-in so a runtime cannot silently mutate the
    // host page's global namespace.
    globals: false,
    renderQuality: "smooth",
    pixelArt: false,
    antialias: true,
    roundPixels: false,
    renderResolution: 1,
    maxRenderResolution: 3,
    curtain: false,
    curtainText: "TAP TO START",
    curtainFadeMs: 350,
    // 0 keeps legacy variable-step behavior. >0 enables fixed simulation Hz.
    simulationHz: 0,
    maxFrameDeltaMs: 100,
    maxCatchUpSteps: 5,
    // Optional seed applied when the game starts (does not replace Math.random).
    randomSeed: null,
    // "strict" throws on invalid draws. "report" skips the draw and records it.
    drawValidation: "strict",
    layerAssertions: true
  };
  var RUNTIME_VERSION = "0.1.0";
  var ALARM_COUNT = 12;
  var DEFAULT_MODAL_INPUT_BLOCK_MS = 650;
  var DEFAULT_MODAL_OPEN_MS = 300;
  var DEFAULT_MODAL_CLOSE_MS = 260;
  var COLORS = {
    c_black: 0,
    c_white: 16777215,
    c_gray: 8421504,
    c_grey: 8421504,
    c_dkgray: 4210752,
    c_dkgrey: 4210752,
    c_ltgray: 12632256,
    c_ltgrey: 12632256,
    // GameMaker numeric colors are BGR-ordered integers. Keep CSS strings
    // and Phaser-facing conversions in math.js/render boundaries.
    c_red: 255,
    c_green: 32768,
    c_lime: 65280,
    c_blue: 16711680,
    c_yellow: 65535,
    c_orange: 42495,
    c_purple: 8388736,
    c_aqua: 16776960,
    c_fuchsia: 16711935
  };
  var ALIGN = {
    fa_left: "left",
    fa_center: "center",
    fa_right: "right",
    fa_top: "top",
    fa_middle: "middle",
    fa_bottom: "bottom"
  };
  var INPUT = {
    mb_left: "left",
    mb_right: "right",
    mb_middle: "middle",
    vk_left: "LEFT",
    vk_right: "RIGHT",
    vk_up: "UP",
    vk_down: "DOWN",
    vk_space: "SPACE",
    vk_enter: "ENTER",
    vk_escape: "ESCAPE",
    vk_shift: "SHIFT",
    vk_control: "CTRL",
    vk_alt: "ALT"
  };

  // phaser4-facade-runtime:src/core/cleanup.js
  function addRuntimeCleanup(state, fn) {
    if (typeof fn === "function") state.cleanup.push(fn);
    return fn;
  }
  function recordRuntimeCleanupError(state, error, phase, reason) {
    const diagnostic = {
      phase,
      reason: reason || "cleanup",
      message: error instanceof Error ? error.message : String(error),
      error
    };
    if (Array.isArray(state.cleanupErrors)) state.cleanupErrors.push(diagnostic);
    const onCleanupError = state.cfg && state.cfg.onCleanupError;
    if (typeof onCleanupError === "function") {
      try {
        onCleanupError(diagnostic);
      } catch {
      }
    }
    return diagnostic;
  }
  function onRuntimeEvent(state, emitter, eventName, handler) {
    if (!emitter || typeof emitter.on !== "function" || typeof handler !== "function") return handler;
    emitter.on(eventName, handler);
    addRuntimeCleanup(state, () => {
      if (typeof emitter.off === "function") {
        emitter.off(eventName, handler);
      } else if (typeof emitter.removeListener === "function") {
        emitter.removeListener(eventName, handler);
      }
    });
    return handler;
  }
  function onceRuntimeEvent(state, emitter, eventName, handler) {
    if (!emitter || typeof handler !== "function") return handler;
    if (typeof emitter.once === "function") {
      emitter.once(eventName, handler);
      addRuntimeCleanup(state, () => {
        if (typeof emitter.off === "function") {
          emitter.off(eventName, handler);
        } else if (typeof emitter.removeListener === "function") {
          emitter.removeListener(eventName, handler);
        }
      });
      return handler;
    }
    return onRuntimeEvent(state, emitter, eventName, handler);
  }
  function onRuntimeDomEvent(state, target, eventName, handler, options) {
    if (!target || typeof target.addEventListener !== "function" || typeof handler !== "function") return handler;
    target.addEventListener(eventName, handler, options);
    addRuntimeCleanup(state, () => {
      if (typeof target.removeEventListener === "function") target.removeEventListener(eventName, handler, options);
    });
    return handler;
  }
  function runRuntimeCleanup(state, reason) {
    if (state.cleanedUp) return false;
    state.cleanedUp = true;
    const callbacks = state.cleanup.slice().reverse();
    state.cleanup.length = 0;
    for (const cleanup of callbacks) {
      try {
        cleanup(reason);
      } catch (error) {
        recordRuntimeCleanupError(state, error, "registered_cleanup", reason);
      }
    }
    return true;
  }

  // phaser4-facade-runtime:src/core/math.js
  var NAMED_COLORS = COLORS;
  var HEX_COLOR_PATTERN = /^[0-9a-f]{3}$|^[0-9a-f]{6}$/i;
  function bgrToRgb(value) {
    const bgr = value >>> 0;
    return (bgr & 255) << 16 | bgr & 65280 | bgr >>> 16 & 255;
  }
  function normalizeHexString(value) {
    let hex = value.trim();
    if (hex.startsWith("#")) hex = hex.slice(1);
    else if (/^0x/i.test(hex)) hex = hex.slice(2);
    if (!HEX_COLOR_PATTERN.test(hex)) return null;
    if (hex.length === 3) hex = hex.split("").map((part) => part + part).join("");
    return hex.toLowerCase();
  }
  function isHexLike(value) {
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    return trimmed.startsWith("#") || /^0x/i.test(trimmed) || /^[0-9a-f]+$/i.test(trimmed) || /^[0-9]/.test(trimmed);
  }
  function toColor(value, fallback = 16777215) {
    if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 16777215) {
      return bgrToRgb(value);
    }
    if (typeof value !== "string") return fallback;
    const named = NAMED_COLORS[String(value).trim()];
    if (named !== void 0) return bgrToRgb(named);
    const hex = normalizeHexString(value);
    if (!hex) return fallback;
    const parsed = Number.parseInt(hex, 16);
    return Number.isInteger(parsed) ? parsed : fallback;
  }
  function toCssColor(value, fallback = "#ffffff") {
    if (typeof value === "number") {
      const parsed = toColor(value, Number.NaN);
      return Number.isFinite(parsed) ? "#" + parsed.toString(16).padStart(6, "0") : fallback;
    }
    if (typeof value === "string") {
      const named = NAMED_COLORS[value.trim()];
      if (named !== void 0) return toCssColor(named, fallback);
      const trimmed = value.trim();
      const hex = normalizeHexString(trimmed);
      if (hex) return "#" + hex;
      return isHexLike(trimmed) ? fallback : trimmed || fallback;
    }
    return fallback;
  }
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function dampFactor(factor, deltaSeconds, referenceHz = 60) {
    if (!Number.isFinite(factor) || factor < 0) throw new RangeError("dampFactor factor must be finite and non-negative.");
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) throw new RangeError("dampFactor deltaSeconds must be finite and non-negative.");
    if (!Number.isFinite(referenceHz) || referenceHz <= 0) throw new RangeError("dampFactor referenceHz must be finite and greater than zero.");
    return Math.pow(factor, deltaSeconds * referenceHz);
  }
  function normalize2(dx, dy, out) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new TypeError("normalize2 components must be finite numbers.");
    const length = Math.hypot(dx, dy);
    const target = out || {};
    target.x = length === 0 ? 0 : dx / length;
    target.y = length === 0 ? 0 : dy / length;
    target.length = length;
    return (
      /** @type {{ x: number, y: number, length: number }} */
      target
    );
  }
  function distanceSq(x1, y1, x2, y2) {
    if (![x1, y1, x2, y2].every(Number.isFinite)) throw new TypeError("distanceSq coordinates must be finite numbers.");
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
  }
  var activeRng = null;
  function setActiveRng(rng) {
    activeRng = rng || null;
  }
  function unitRandom() {
    return activeRng ? activeRng.next() : Math.random();
  }
  function choose(...items) {
    if (items.length <= 0) return void 0;
    if (activeRng) return activeRng.choose(...items);
    return items[Math.floor(unitRandom() * items.length)];
  }
  function random(max) {
    return unitRandom() * max;
  }
  function random_range(min, max) {
    return min + unitRandom() * (max - min);
  }
  function irandom(max) {
    return Math.floor(unitRandom() * (max + 1));
  }
  function irandom_range(min, max) {
    return Math.floor(random_range(min, max + 1));
  }
  function degtorad(degrees) {
    return degrees * Math.PI / 180;
  }
  function radtodeg(radians) {
    return radians * 180 / Math.PI;
  }
  function dsin(degrees) {
    return Math.sin(degtorad(degrees));
  }
  function dcos(degrees) {
    return Math.cos(degtorad(degrees));
  }
  function dtan(degrees) {
    return Math.tan(degtorad(degrees));
  }
  function point_distance(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }
  function point_direction(x1, y1, x2, y2) {
    const degrees = radtodeg(Math.atan2(y1 - y2, x2 - x1));
    return (degrees % 360 + 360) % 360;
  }
  function lengthdir_x(length, direction) {
    return Math.cos(degtorad(direction)) * length;
  }
  function lengthdir_y(length, direction) {
    return -Math.sin(degtorad(direction)) * length;
  }
  function point_in_rectangle(px, py, x1, y1, x2, y2) {
    const left = Math.min(x1, x2);
    const right = Math.max(x1, x2);
    const top = Math.min(y1, y2);
    const bottom = Math.max(y1, y2);
    return px >= left && px <= right && py >= top && py <= bottom;
  }
  function numberOr(value, fallback) {
    const next = Number(value);
    return Number.isFinite(next) ? next : fallback;
  }

  // phaser4-facade-runtime:src/core/rng.js
  function createSeededRng(seed) {
    let state = normalizeSeed(seed);
    function next() {
      state = state + 1831565813 | 0;
      let t = Math.imul(state ^ state >>> 15, 1 | state);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
    return {
      /** @param {number} [nextSeed] */
      seed(nextSeed) {
        state = normalizeSeed(nextSeed);
        return this;
      },
      getState() {
        return state >>> 0;
      },
      next,
      /**
       * @param {number} max
       */
      random(max) {
        return next() * Number(max);
      },
      /**
       * @param {number} min
       * @param {number} max
       */
      randomRange(min, max) {
        return Number(min) + next() * (Number(max) - Number(min));
      },
      /**
       * @param {number} max
       */
      irandom(max) {
        return Math.floor(next() * (Number(max) + 1));
      },
      /**
       * @param {number} min
       * @param {number} max
       */
      irandomRange(min, max) {
        return Math.floor(Number(min) + next() * (Number(max) - Number(min) + 1));
      },
      /**
       * @param {...unknown} items
       */
      choose(...items) {
        if (items.length <= 0) return void 0;
        return items[Math.floor(next() * items.length)];
      }
    };
  }
  function normalizeSeed(seed) {
    if (seed === void 0 || seed === null || seed === "") {
      return (Math.floor(Math.random() * 4294967295) || 1) >>> 0;
    }
    const numeric = Number(seed);
    if (!Number.isFinite(numeric)) {
      const text = String(seed);
      let hash = 2166136261;
      for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return (hash || 1) >>> 0;
    }
    return (Math.floor(numeric) || 1) >>> 0;
  }

  // phaser4-facade-runtime:src/core/math-api.js
  function createMathApi() {
    let boundRng = null;
    return {
      clamp,
      dampFactor,
      distanceSq,
      lerp,
      choose,
      random,
      random_range,
      irandom,
      irandom_range,
      degtorad,
      radtodeg,
      dsin,
      dcos,
      dtan,
      point_distance,
      point_direction,
      lengthdir_x,
      lengthdir_y,
      point_in_rectangle,
      normalize2,
      /**
       * Seed facade random helpers without replacing global Math.random.
       * @param {number | string | null | undefined} seed
       */
      setSeed(seed) {
        if (seed === null || seed === void 0) {
          boundRng = null;
          setActiveRng(null);
          return this;
        }
        boundRng = createSeededRng(
          /** @type {any} */
          seed
        );
        setActiveRng(boundRng);
        return this;
      },
      getSeedState() {
        return boundRng ? boundRng.getState() : null;
      },
      /**
       * @param {number | string} [seed]
       */
      createRng(seed) {
        return createSeededRng(
          /** @type {any} */
          seed
        );
      }
    };
  }

  // phaser4-facade-runtime:src/core/input.js
  function normalizeKey(input) {
    if (input && typeof input === "object") {
      const eventLike = input;
      input = eventLike.key || eventLike.code || "";
    }
    if (typeof input === "number") {
      input = String.fromCharCode(input);
    }
    const key = String(input || "").toUpperCase();
    if (key === "ARROWLEFT") return "LEFT";
    if (key === "ARROWRIGHT") return "RIGHT";
    if (key === "ARROWUP") return "UP";
    if (key === "ARROWDOWN") return "DOWN";
    if (key === " ") return "SPACE";
    if (key === "ESC") return "ESCAPE";
    if (key === "CONTROL") return "CTRL";
    return key;
  }
  function buttonFromPointer(pointer) {
    if (!pointer || typeof pointer !== "object") return INPUT.mb_left;
    const pointerLike = pointer;
    if (pointerLike.button === void 0) return INPUT.mb_left;
    if (pointerLike.button === 2) return INPUT.mb_right;
    if (pointerLike.button === 1) return INPUT.mb_middle;
    return INPUT.mb_left;
  }
  function stopInputEvent(event) {
    if (!event || typeof event !== "object") return;
    const inputEvent = event;
    if (typeof inputEvent.stopPropagation === "function") inputEvent.stopPropagation();
  }
  function preventPointerDefault(pointer) {
    if (!pointer || typeof pointer !== "object") return;
    const pointerLike = pointer;
    const event = pointerLike.event;
    if (event && event.cancelable && typeof event.preventDefault === "function") event.preventDefault();
  }
  function consumeInputEvent(pointer, event) {
    stopInputEvent(event);
    preventPointerDefault(pointer);
  }
  function modalInputBlockMs(options, defaultInputBlockMs) {
    const optionsLike = options && typeof options === "object" ? options : null;
    const value = optionsLike && optionsLike.inputBlockMs !== void 0 ? optionsLike.inputBlockMs : defaultInputBlockMs;
    return normalizeDelayMs(value, defaultInputBlockMs, 0);
  }
  function normalizeDelayMs(value, fallback, minimum) {
    const min = minimum === void 0 ? 0 : minimum;
    const next = value === void 0 || value === null || value === "" ? fallback : Number(value);
    if (!Number.isFinite(next)) return Math.max(min, fallback || 0);
    return Math.max(min, next);
  }
  function pointerGateKey(pointer) {
    if (!pointer || typeof pointer !== "object") return "default";
    const pointerLike = pointer;
    if (pointerLike.id !== void 0) return String(pointerLike.id);
    if (pointerLike.pointerId !== void 0) return String(pointerLike.pointerId);
    return "default";
  }
  function inferPointerKind(pointer) {
    if (!pointer || typeof pointer !== "object") return "mouse";
    const raw = pointer;
    const token = String(raw.pointerType || raw.type || raw.kind || "").toLowerCase();
    if (token.includes("touch")) return "touch";
    if (token.includes("pen") || token.includes("stylus")) return "pen";
    if (token.includes("mouse")) return "mouse";
    if (raw.wasTouch === true || raw.isTouch === true) return "touch";
    return "mouse";
  }
  function pickPrimaryPointer(pointers) {
    if (!Array.isArray(pointers) || pointers.length === 0) return null;
    let chosen = null;
    for (const pointer of pointers) {
      if (!pointer || pointer.active === false) continue;
      if (!chosen) {
        chosen = pointer;
        continue;
      }
      if (pointer.down && !chosen.down) chosen = pointer;
      else if (pointer.down === chosen.down) chosen = pointer;
    }
    return chosen;
  }
  function createPointerRecord(id, seed) {
    return {
      id: String(id),
      screenX: seed.screenX,
      screenY: seed.screenY,
      x: seed.x,
      y: seed.y,
      startX: seed.x,
      startY: seed.y,
      button: seed.button || "left",
      kind: seed.kind || "mouse",
      down: false,
      active: true,
      pressed: false,
      released: false,
      owner: null,
      downTime: Number(seed.time) || 0,
      downSequence: 0
    };
  }
  function applyPointerDown(record, coords) {
    if (!record.down) {
      record.startX = coords.x;
      record.startY = coords.y;
      record.downTime = Number(coords.time) || record.downTime || 0;
      record.downSequence = Number(record.downSequence) + 1;
      record.pressed = true;
    }
    record.down = true;
    record.released = false;
    record.active = true;
    return record;
  }
  function applyPointerRelease(record) {
    record.down = false;
    record.released = true;
    record.active = true;
    return record;
  }
  function endPointerFrame(record) {
    record.pressed = false;
    record.released = false;
    if (!record.down) record.active = false;
    return record;
  }
  function rememberPrimaryPointerId(currentId, pointers, candidateId, flags = {}) {
    const records = pointers instanceof Map ? pointers : new Map(
      Array.from(pointers || []).filter(Boolean).map((pointer) => [String(pointer.id), pointer])
    );
    if (currentId) {
      const current = records.get(String(currentId));
      if (current && (current.down || current.released || current.active)) return String(currentId);
    }
    if (flags.down === true) return String(candidateId);
    return currentId ? String(currentId) : null;
  }
  function resolvePrimaryPointer(primaryId, pointers) {
    if (primaryId && pointers.has(String(primaryId))) {
      const record = pointers.get(String(primaryId));
      if (record && (record.down || record.released || record.active)) return record;
    }
    return pickPrimaryPointer(Array.from(pointers.values()));
  }

  // phaser4-facade-runtime:src/core/perf-metrics.js
  function nowMs() {
    const perf = typeof performance !== "undefined" ? performance : null;
    return perf && typeof perf.now === "function" ? perf.now() : Date.now();
  }
  function shouldEnableRuntimePerfProbe(cfg) {
    if (cfg && cfg.perfProbe === true) return true;
    try {
      return typeof globalThis.location?.search === "string" && new URLSearchParams(globalThis.location.search).has("perfProbe");
    } catch {
      return false;
    }
  }
  function createCounts() {
    return {
      drawText: 0,
      fittedText: 0,
      buttons: 0,
      panels: 0,
      sprites: 0,
      nineSlices: 0,
      declarativeNodes: 0,
      layoutReads: 0,
      textSetCalls: 0,
      textStyleSetCalls: 0,
      textObjectsAllocated: 0,
      textObjectsReused: 0
    };
  }
  function createRuntimePerfState() {
    return {
      enabled: true,
      frame: {
        stepMs: 0,
        drawMs: 0,
        uiMs: 0,
        totalMs: 0,
        fpsEstimate: 0
      },
      counts: createCounts(),
      topLabels: [],
      _frameStartedAt: 0,
      _stepStartedAt: 0,
      _drawStartedAt: 0,
      _uiStartedAt: 0,
      _frameDeltaMs: 0,
      _labels: /* @__PURE__ */ new Map()
    };
  }
  function beginRuntimePerfFrame(state, deltaMs) {
    const perf = (
      /** @type {RuntimePerfState | null | undefined} */
      state?.perf
    );
    if (!perf?.enabled) return;
    perf.counts = createCounts();
    perf.topLabels = [];
    perf._labels.clear();
    perf._frameStartedAt = nowMs();
    perf._frameDeltaMs = Number.isFinite(Number(deltaMs)) ? Math.max(0, Number(deltaMs)) : 0;
    perf.frame.stepMs = 0;
    perf.frame.drawMs = 0;
    perf.frame.uiMs = 0;
    perf.frame.totalMs = 0;
  }
  function beginRuntimePerfSection(state, section) {
    const perf = (
      /** @type {RuntimePerfState | null | undefined} */
      state?.perf
    );
    if (!perf?.enabled) return;
    const current = nowMs();
    if (section === "step") perf._stepStartedAt = current;
    else if (section === "draw") perf._drawStartedAt = current;
    else perf._uiStartedAt = current;
  }
  function endRuntimePerfSection(state, section) {
    const perf = (
      /** @type {RuntimePerfState | null | undefined} */
      state?.perf
    );
    if (!perf?.enabled) return;
    const current = nowMs();
    if (section === "step" && perf._stepStartedAt > 0) perf.frame.stepMs += current - perf._stepStartedAt;
    else if (section === "draw" && perf._drawStartedAt > 0) perf.frame.drawMs += current - perf._drawStartedAt;
    else if (section === "ui" && perf._uiStartedAt > 0) perf.frame.uiMs += current - perf._uiStartedAt;
  }
  function countRuntimePerf(state, key, amount = 1) {
    const perf = (
      /** @type {RuntimePerfState | null | undefined} */
      state?.perf
    );
    if (!perf?.enabled || !(key in perf.counts)) return;
    perf.counts[key] += amount;
  }
  function countRuntimeTextLabel(state, text) {
    const perf = (
      /** @type {RuntimePerfState | null | undefined} */
      state?.perf
    );
    if (!perf?.enabled) return;
    const label = String(text ?? "").replace(/\s+/g, " ").trim();
    if (!label) return;
    const key = label.length > 48 ? `${label.slice(0, 45)}...` : label;
    perf._labels.set(key, (perf._labels.get(key) || 0) + 1);
  }
  function finalizeRuntimePerfFrame(state) {
    const perf = (
      /** @type {RuntimePerfState | null | undefined} */
      state?.perf
    );
    if (!perf?.enabled) return;
    const elapsed = Math.max(0, nowMs() - perf._frameStartedAt);
    perf.frame.totalMs = elapsed;
    perf.frame.fpsEstimate = perf._frameDeltaMs > 0 ? 1e3 / perf._frameDeltaMs : 0;
    perf.topLabels = Array.from(perf._labels.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([text, count]) => ({ text, count }));
  }

  // phaser4-facade-runtime:src/core/button.js
  function createRuntimeButtonClass(Phaser) {
    return class GMButtonObject extends Phaser.GameObjects.Container {
      /**
       * @param {any} scene
       * @param {RuntimeButtonApi} api
       * @param {RuntimeButtonState} state
       * @param {unknown} id
       */
      constructor(scene, api, state, id) {
        super(scene, 0, 0);
        this.api = api;
        this.state = state;
        this.id = id;
        this.hovered = false;
        this.down = false;
        this.activePointerId = null;
        this.pendingPress = false;
        this.activeUntil = 0;
        this.visualScale = 1;
        this.lastScaleTime = 0;
        this.configuredFrame = -1;
        this.options = {};
        this.back = scene.add.graphics();
        this.imageShadow = null;
        this.imageBack = null;
        this.hitZone = scene.add.zone(0, 0, 1, 1).setOrigin(0.5);
        this.label = scene.add.text(0, 0, "", {
          fontFamily: "sans-serif",
          fontSize: "30px",
          fontStyle: "bold",
          color: "#ffffff",
          align: "center"
        }).setOrigin(0.5);
        this.add([this.back, this.label, this.hitZone]);
        this.setSize(1, 1);
        this.hitZone.setInteractive();
        this.hitZone.input.cursor = "pointer";
        this.hitZone.on("pointerover", (pointer, localX, localY, event) => {
          consumeInputEvent(pointer, event);
          this.hovered = true;
        });
        this.hitZone.on("pointermove", (pointer, localX, localY, event) => {
          consumeInputEvent(pointer, event);
          this.hovered = true;
        });
        this.hitZone.on("pointerout", (pointer, localX, localY, event) => {
          consumeInputEvent(pointer, event);
          this.hovered = false;
          this.down = false;
          this.activePointerId = null;
        });
        this.hitZone.on("pointerdown", (pointer, localX, localY, event) => {
          consumeInputEvent(pointer, event);
          if (this.api.input_blocked() || this.api.curtain_active()) return;
          const pointerId2 = pointerGateKey(pointer);
          if (this.down && this.activePointerId !== pointerId2) return;
          this.hovered = true;
          this.down = true;
          this.activePointerId = pointerId2;
        });
        this.hitZone.on("pointerup", (pointer, localX, localY, event) => {
          consumeInputEvent(pointer, event);
          const samePointer = this.activePointerId !== null && this.activePointerId === pointerGateKey(pointer);
          if (!samePointer) return;
          const cancelled = Boolean(
            /** @type {{ wasCanceled?: boolean }} */
            pointer?.wasCanceled
          );
          const canPress = samePointer && !cancelled && this.down && !this.api.input_blocked() && !this.api.curtain_active();
          this.down = false;
          this.activePointerId = null;
          if (!canPress) return;
          this.pendingPress = true;
          const flashMs = Number(this.options.flashMs);
          const flashDuration = Number.isFinite(flashMs) ? Math.max(0, flashMs) : 100;
          this.activeUntil = this.state.currentTime + flashDuration;
        });
        const cancelPointer = (pointer, localX, localY, event) => {
          consumeInputEvent(pointer, event);
          this.down = false;
          this.activePointerId = null;
        };
        this.hitZone.on("pointercancel", cancelPointer);
        this.hitZone.on("pointerupoutside", cancelPointer);
      }
      beginFrame() {
        const frameId = Number(this.state.frameId || 0);
        const wasConfiguredLastFrame = this.configuredFrame === frameId - 1;
        if (Number(this.state.currentTime || 0) >= this.activeUntil) {
          this.activeUntil = 0;
        }
        if (!wasConfiguredLastFrame) {
          this.hovered = false;
          this.down = false;
          this.activePointerId = null;
          this.pendingPress = false;
          this.activeUntil = 0;
          this.visualScale = 1;
          this.lastScaleTime = 0;
          this.setScale(1);
        }
        this.configuredFrame = -1;
        this.setVisible(false);
        if (this.hitZone.input) this.hitZone.input.enabled = false;
        this.options = {};
      }
      /**
       * @param {number} x
       * @param {number} y
       * @param {number} w
       * @param {number} h
       * @param {unknown} text
       * @param {RuntimeButtonOptions} [options]
       */
      configure(x, y, w, h, text, options) {
        this.configuredFrame = Number(this.state.frameId || 0);
        this.options = options || {};
        this.setAlpha(this.options.alpha ?? 1);
        this.setVisible(true);
        this.setPosition(x + w / 2, y + h / 2);
        this.setSize(w, h);
        this.hitZone.setSize(w, h);
        const labelText = String(text);
        if (this.label.text !== labelText) {
          this.label.setText(labelText);
          countRuntimePerf(this.state, "textSetCalls");
        }
        this.label.setPosition(0, this.options.labelOffsetY || 0);
        const labelStyle = {
          fontFamily: this.options.font || "sans-serif",
          fontSize: (this.options.size || 30) + "px",
          fontStyle: "bold",
          color: toCssColor(this.options.color, "#ffffff"),
          align: "center",
          resolution: this.state.render?.resolution || 1
        };
        const labelStyleSignature = JSON.stringify(labelStyle);
        if (this.label.__gmRuntimeStyleSignature !== labelStyleSignature) {
          this.label.setStyle(labelStyle);
          this.label.__gmRuntimeStyleSignature = labelStyleSignature;
          countRuntimePerf(this.state, "textStyleSetCalls");
        }
        countRuntimePerf(this.state, "buttons");
        const canInteract = !this.api.input_blocked() && !this.api.curtain_active();
        if (this.hitZone.input) this.hitZone.input.enabled = canInteract;
        const activeButton = this.down || this.state.currentTime < this.activeUntil;
        const pointerInside = point_in_rectangle(this.state.mouse.x, this.state.mouse.y, x, y, x + w, y + h);
        if (!pointerInside && !this.down) this.hovered = false;
        const hover = canInteract && (this.hovered || pointerInside);
        const label = activeButton ? toCssColor(this.options.activeColor, "#000000") : hover ? toCssColor(this.options.hoverColor, toCssColor(this.options.color, "#ffffff")) : toCssColor(this.options.color, "#ffffff");
        const useImageBack = typeof this.options.texture === "string" && this.scene.textures.exists(this.options.texture) && typeof this.scene.add.nineslice === "function";
        if (useImageBack) {
          const frame = this.options.frame === void 0 ? null : this.options.frame;
          const left = this.options.left === void 0 ? 18 : this.options.left;
          const right = this.options.right === void 0 ? left : this.options.right;
          const top = this.options.top === void 0 ? left : this.options.top;
          const bottom = this.options.bottom === void 0 ? top : this.options.bottom;
          const tint = activeButton ? this.options.activeTint : hover ? this.options.hoverTint : this.options.tint;
          this.back.clear();
          this.back.setVisible(false);
          const imageSignature = JSON.stringify([this.options.texture, frame, left, right, top, bottom]);
          if (!this.imageBack || this.imageBack.texture?.key !== this.options.texture || this.imageBack.__gmNineSliceSignature !== imageSignature) {
            if (this.imageBack) this.imageBack.destroy();
            this.imageBack = this.scene.add.nineslice(0, 0, this.options.texture, frame, w, h, left, right, top, bottom);
            this.imageBack.__gmNineSliceSignature = imageSignature;
            this.addAt(this.imageBack, this.imageShadow ? 1 : 0);
          }
          countRuntimePerf(this.state, "nineSlices");
          this.imageBack.setVisible(true);
          if (typeof this.imageBack.setSize === "function") this.imageBack.setSize(w, h);
          else this.imageBack.setDisplaySize(w, h);
          if (tint === void 0 || tint === null) {
            if (typeof this.imageBack.clearTint === "function") this.imageBack.clearTint();
          } else if (typeof this.imageBack.setTint === "function") {
            this.imageBack.setTint(toColor(tint));
          }
          if (this.options.shadow) {
            if (!this.imageShadow || this.imageShadow.texture?.key !== this.options.texture || this.imageShadow.__gmNineSliceSignature !== imageSignature) {
              if (this.imageShadow) this.imageShadow.destroy();
              this.imageShadow = this.scene.add.nineslice(0, 0, this.options.texture, frame, w, h, left, right, top, bottom);
              this.imageShadow.__gmNineSliceSignature = imageSignature;
              this.addAt(this.imageShadow, 0);
            }
            countRuntimePerf(this.state, "nineSlices");
            this.imageShadow.setVisible(true);
            this.imageShadow.setPosition(this.options.shadowOffsetX ?? 5, this.options.shadowOffsetY ?? 5);
            if (typeof this.imageShadow.setSize === "function") this.imageShadow.setSize(w, h);
            else this.imageShadow.setDisplaySize(w, h);
            this.imageShadow.setAlpha(this.options.shadowAlpha ?? 0.3);
            if (typeof this.imageShadow.setTint === "function") this.imageShadow.setTint(0);
          } else if (this.imageShadow) {
            this.imageShadow.setVisible(false);
          }
        } else {
          const fill = activeButton ? toColor(this.options.activeFill, 16777215) : hover ? toColor(this.options.hoverFill, 7829367) : toColor(this.options.fill, 5592405);
          if (this.imageBack) this.imageBack.setVisible(false);
          if (this.imageShadow) this.imageShadow.setVisible(false);
          this.back.setVisible(true);
          this.back.clear();
          this.back.fillStyle(fill, 1);
          this.back.fillRoundedRect(-w / 2, -h / 2, w, h, this.options.radius === void 0 ? 20 : this.options.radius);
        }
        this.label.setColor(label);
        const targetScale = activeButton ? this.options.downScale ?? 0.98 : hover ? this.options.hoverScale ?? 1.03 : 1;
        const currentTime = Number(this.state.currentTime || 0);
        const deltaSec = this.lastScaleTime > 0 ? Math.max(0, Math.min(0.05, (currentTime - this.lastScaleTime) / 1e3)) : 0;
        this.lastScaleTime = currentTime;
        if (!Number.isFinite(this.visualScale) || this.visualScale <= 0) this.visualScale = targetScale;
        if (deltaSec <= 0) {
          this.visualScale = targetScale;
        } else {
          const rate = activeButton ? 28 : hover ? 22 : 18;
          this.visualScale += (targetScale - this.visualScale) * (1 - Math.exp(-rate * deltaSec));
        }
        this.setScale(this.visualScale);
        return this;
      }
      consumePress() {
        if (!this.pendingPress) return false;
        this.pendingPress = false;
        return !this.api.input_blocked() && !this.api.curtain_active();
      }
    };
  }

  // phaser4-facade-runtime:src/core/debug.js
  function logDebugMessage(message, logger = console) {
    if (logger && typeof logger.log === "function") {
      logger.log(message);
    }
  }
  function collectNonFiniteValues(values) {
    const invalid = {};
    if (!values || typeof values !== "object") return invalid;
    for (const [key, value] of Object.entries(values)) {
      if (!Number.isFinite(Number(value))) invalid[key] = value;
    }
    return invalid;
  }
  function assertFinite(label, values, diagnostics) {
    const invalid = collectNonFiniteValues(values);
    if (Object.keys(invalid).length === 0) return true;
    if (diagnostics) {
      diagnostics.nonFiniteSimulationValues = Number(diagnostics.nonFiniteSimulationValues || 0) + 1;
    }
    const details = Object.entries(invalid).map(([key, value]) => `${key}: ${String(value)}`).join("\n");
    throw new TypeError(`[phaser4-facade] ${label || "value"} has non-finite fields.
${details}`);
  }
  function formatInvalidDraw(report) {
    const values = report.values && typeof report.values === "object" ? report.values : {};
    const lines = [
      "[phaser4-facade] GM.draw.spriteExt rejected a non-finite transform.",
      "",
      `Texture: ${report.texture == null ? "(none)" : String(report.texture)}`,
      `Frame: ${report.frame == null ? "(none)" : String(report.frame)}`,
      `Layer: ${report.layer == null ? "(none)" : String(report.layer)}`,
      `Frame number: ${report.frameNumber == null ? "(none)" : String(report.frameNumber)}`,
      ""
    ];
    for (const [key, value] of Object.entries(values)) {
      lines.push(`${key}: ${String(value)}`);
    }
    return lines.join("\n");
  }

  // phaser4-facade-runtime:src/core/draw.js
  function clampDrawAlpha(value, fallback = 1) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? clamp(numeric, 0, 1) : fallback;
  }
  function resetRuntimeDrawState(state) {
    state.draw.color = COLORS.c_white;
    state.draw.alpha = 1;
    state.draw.lineWidth = 1;
    state.draw.font = "sans-serif";
    state.draw.size = 24;
    state.draw.bold = false;
    state.draw.halign = "left";
    state.draw.valign = "top";
  }
  function applyRuntimeFill(state, gfx) {
    gfx.fillStyle(toColor(state.draw.color), state.draw.alpha);
  }
  function applyRuntimeStroke(state, gfx) {
    gfx.lineStyle(state.draw.lineWidth, toColor(state.draw.color), state.draw.alpha);
  }
  function drawRuntimeStage(state, cfg, gfx, roomWidth, roomHeight) {
    gfx.fillStyle(toColor(cfg.bleedColor), 1);
    gfx.fillRect(-cfg.bleed, -cfg.bleed, roomWidth + cfg.bleed * 2, roomHeight + cfg.bleed * 2);
    gfx.fillStyle(toColor(cfg.safeColor), 1);
    gfx.fillRect(0, 0, roomWidth, roomHeight);
  }
  function setRuntimeDrawColor(state, value) {
    const parsed = toColor(value, Number.NaN);
    state.draw.color = Number.isFinite(parsed) ? value : COLORS.c_white;
  }
  function setRuntimeDrawAlpha(state, value) {
    state.draw.alpha = clampDrawAlpha(value, state.draw.alpha);
  }
  function setRuntimeDrawLineWidth(state, value) {
    const numeric = Number(value);
    const fallback = Number.isFinite(Number(state.draw.lineWidth)) ? Number(state.draw.lineWidth) : 1;
    state.draw.lineWidth = Number.isFinite(numeric) ? Math.max(1, numeric) : fallback;
  }
  function setRuntimeDrawFont(state, font, size, bold) {
    if (font !== void 0) state.draw.font = font;
    if (size !== void 0) state.draw.size = positiveDrawValue(size, state.draw.size, "draw font size");
    if (bold !== void 0) state.draw.bold = !!bold;
  }
  function setRuntimeDrawHAlign(state, value) {
    state.draw.halign = normalizeAlignment(value, H_ALIGNMENTS, "left");
  }
  function setRuntimeDrawVAlign(state, value) {
    state.draw.valign = normalizeAlignment(value, V_ALIGNMENTS, "top");
  }
  function normalizePrimitiveOptions(state, candidate, fallbackOutline = false) {
    const options = candidate && typeof candidate === "object" ? candidate : {};
    const outline = typeof candidate === "boolean" ? candidate : options.outline === void 0 ? fallbackOutline : !!options.outline;
    const lineWidth = positiveDrawValue(
      options.lineWidth === void 0 ? state.draw.lineWidth : options.lineWidth,
      1,
      "draw lineWidth"
    );
    return {
      color: options.color === void 0 ? state.draw.color : options.color,
      alpha: clampDrawAlpha(options.alpha === void 0 ? state.draw.alpha : options.alpha, 1),
      outline,
      lineWidth,
      closed: options.closed === true
    };
  }
  function requiredPrimitiveValue(value, label) {
    return finiteDrawValue(value, 0, label, true);
  }
  function applyPrimitiveStyle(gfx, options) {
    if (options.outline) gfx.lineStyle(options.lineWidth, toColor(options.color), options.alpha);
    else gfx.fillStyle(toColor(options.color), options.alpha);
  }
  function drawRuntimeRectangle(state, gfx, x1, y1, x2, y2, outline) {
    const options = normalizePrimitiveOptions(state, outline);
    const firstX = requiredPrimitiveValue(x1, "draw rectangle x1");
    const firstY = requiredPrimitiveValue(y1, "draw rectangle y1");
    const secondX = requiredPrimitiveValue(x2, "draw rectangle x2");
    const secondY = requiredPrimitiveValue(y2, "draw rectangle y2");
    const x = Math.min(firstX, secondX);
    const y = Math.min(firstY, secondY);
    const w = Math.abs(secondX - firstX);
    const h = Math.abs(secondY - firstY);
    applyPrimitiveStyle(gfx, options);
    if (options.outline) {
      gfx.strokeRect(x, y, w, h);
    } else gfx.fillRect(x, y, w, h);
  }
  function drawRuntimeRoundRect(state, gfx, x1, y1, x2, y2, radius, outline) {
    const radiusOptions = radius && typeof radius === "object" ? radius : null;
    const optionCandidate = radiusOptions ? {
      ...radiusOptions,
      ...outline && typeof outline === "object" ? outline : {},
      ...typeof outline === "boolean" ? { outline } : {}
    } : outline;
    const options = normalizePrimitiveOptions(state, optionCandidate);
    const firstX = requiredPrimitiveValue(x1, "draw roundRect x1");
    const firstY = requiredPrimitiveValue(y1, "draw roundRect y1");
    const secondX = requiredPrimitiveValue(x2, "draw roundRect x2");
    const secondY = requiredPrimitiveValue(y2, "draw roundRect y2");
    const x = Math.min(firstX, secondX);
    const y = Math.min(firstY, secondY);
    const w = Math.abs(secondX - firstX);
    const h = Math.abs(secondY - firstY);
    const requestedRadius = radiusOptions?.radius === void 0 ? radius : radiusOptions.radius;
    const r = Math.max(0, finiteDrawValue(requestedRadius, 0, "draw roundRect radius"));
    applyPrimitiveStyle(gfx, options);
    if (options.outline) {
      if (gfx.strokeRoundedRect) gfx.strokeRoundedRect(x, y, w, h, r);
      else gfx.strokeRect(x, y, w, h);
    } else {
      if (gfx.fillRoundedRect) gfx.fillRoundedRect(x, y, w, h, r);
      else gfx.fillRect(x, y, w, h);
    }
  }
  function drawRuntimeCircle(state, gfx, x, y, radius, outline) {
    const options = normalizePrimitiveOptions(state, outline);
    const centerX = requiredPrimitiveValue(x, "draw circle x");
    const centerY = requiredPrimitiveValue(y, "draw circle y");
    const circleRadius = finiteDrawValue(radius, 0, "draw circle radius", true);
    if (circleRadius < 0) throw new RangeError("draw circle radius must be non-negative.");
    applyPrimitiveStyle(gfx, options);
    if (options.outline) {
      gfx.strokeCircle(centerX, centerY, circleRadius);
    } else gfx.fillCircle(centerX, centerY, circleRadius);
  }
  function drawRuntimeLine(state, gfx, x1, y1, x2, y2, options) {
    const style = normalizePrimitiveOptions(state, {
      ...options || {},
      outline: true
    }, true);
    const firstX = requiredPrimitiveValue(x1, "draw line x1");
    const firstY = requiredPrimitiveValue(y1, "draw line y1");
    const secondX = requiredPrimitiveValue(x2, "draw line x2");
    const secondY = requiredPrimitiveValue(y2, "draw line y2");
    applyPrimitiveStyle(gfx, style);
    gfx.beginPath();
    gfx.moveTo(firstX, firstY);
    gfx.lineTo(secondX, secondY);
    gfx.strokePath();
  }
  function drawRuntimePolyline(state, gfx, points, options = {}) {
    if (!Array.isArray(points)) throw new TypeError("draw polyline points must be an array.");
    const coordinates = [];
    if (points.length > 0 && typeof points[0] === "number") {
      if (points.length < 4 || points.length % 2 !== 0) {
        throw new TypeError("draw polyline flat points require at least two x/y pairs.");
      }
      for (const value of points) coordinates.push(requiredPrimitiveValue(value, "draw polyline coordinate"));
    } else {
      if (points.length < 2) throw new TypeError("draw polyline requires at least two points.");
      for (const point of points) {
        const x = Array.isArray(point) ? point[0] : point && typeof point === "object" ? point.x : void 0;
        const y = Array.isArray(point) ? point[1] : point && typeof point === "object" ? point.y : void 0;
        coordinates.push(requiredPrimitiveValue(x, "draw polyline point x"));
        coordinates.push(requiredPrimitiveValue(y, "draw polyline point y"));
      }
    }
    const style = normalizePrimitiveOptions(state, {
      ...options,
      outline: true
    }, true);
    applyPrimitiveStyle(gfx, style);
    gfx.beginPath();
    gfx.moveTo(coordinates[0], coordinates[1]);
    for (let index = 2; index < coordinates.length; index += 2) {
      gfx.lineTo(coordinates[index], coordinates[index + 1]);
    }
    if (style.closed) gfx.lineTo(coordinates[0], coordinates[1]);
    gfx.strokePath();
  }
  var H_ALIGNMENTS = /* @__PURE__ */ new Set(["left", "center", "right"]);
  var V_ALIGNMENTS = /* @__PURE__ */ new Set(["top", "middle", "bottom"]);
  function finiteDrawValue(value, fallback, label, required = false) {
    if (value === void 0 || value === null) {
      if (required) throw new TypeError(`${label} must be a finite number.`);
      return fallback;
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) throw new TypeError(`${label} must be a finite number.`);
    return numeric;
  }
  function positiveDrawValue(value, fallback, label) {
    const numeric = finiteDrawValue(value, fallback, label);
    if (!(numeric > 0)) throw new RangeError(`${label} must be greater than zero.`);
    return numeric;
  }
  function normalizeAlignment(value, allowed, fallback) {
    const normalized = String(value ?? fallback).toLowerCase();
    return allowed.has(normalized) ? normalized : fallback;
  }
  function normalizeTextPresentation(state, options = {}) {
    const draw = state.draw || {};
    const hAlign = normalizeAlignment(options.hAlign === void 0 ? draw.halign : options.hAlign, H_ALIGNMENTS, "left");
    const vAlign = normalizeAlignment(options.vAlign === void 0 ? draw.valign : options.vAlign, V_ALIGNMENTS, "top");
    const size = positiveDrawValue(options.size === void 0 ? draw.size : options.size, 24, "text size");
    const scale = finiteDrawValue(options.scale, 1, "text scale");
    const scaleX = finiteDrawValue(options.scaleX, scale, "text scaleX");
    const scaleY = finiteDrawValue(options.scaleY, scale, "text scaleY");
    const rotation = finiteDrawValue(options.rotation, 0, "text rotation");
    const originX = options.originX === void 0 ? hAlign === "center" ? 0.5 : hAlign === "right" ? 1 : 0 : finiteDrawValue(options.originX, 0, "text originX");
    const originY = options.originY === void 0 ? vAlign === "middle" ? 0.5 : vAlign === "bottom" ? 1 : 0 : finiteDrawValue(options.originY, 0, "text originY");
    return {
      font: options.font === void 0 ? String(draw.font || "sans-serif") : String(options.font),
      size,
      bold: options.bold === void 0 ? !!draw.bold : !!options.bold,
      color: options.color === void 0 ? draw.color : options.color,
      alpha: clampDrawAlpha(options.alpha === void 0 ? draw.alpha : options.alpha, 1),
      hAlign,
      vAlign,
      rotation,
      scaleX,
      scaleY,
      originX,
      originY,
      resolution: positiveDrawValue(state.render?.resolution, 1, "text resolution"),
      x: 0,
      y: 0
    };
  }
  function textStyleFor(presentation) {
    return {
      fontFamily: presentation.font,
      fontSize: `${presentation.size}px`,
      fontStyle: presentation.bold ? "bold" : "",
      color: toCssColor(presentation.color),
      resolution: presentation.resolution,
      stroke: "transparent",
      strokeThickness: 0,
      shadow: {
        offsetX: 0,
        offsetY: 0,
        color: "#000000",
        blur: 0,
        stroke: false,
        fill: false
      },
      wordWrap: { width: 0, useAdvancedWrap: false },
      fixedWidth: 0,
      fixedHeight: 0,
      lineSpacing: 0,
      padding: 0
    };
  }
  function applyTextPresentation(state, item, label, presentation, parent, forceStyle = false) {
    const style = textStyleFor(presentation);
    const styleSignature = JSON.stringify(style);
    countRuntimePerf(state, "drawText");
    countRuntimeTextLabel(state, label);
    if (item.text !== label) {
      item.setText(label);
      countRuntimePerf(state, "textSetCalls");
    }
    if (forceStyle || item.__gmRuntimeStyleSignature !== styleSignature) {
      item.setStyle(style);
      item.__gmRuntimeStyleSignature = styleSignature;
      countRuntimePerf(state, "textStyleSetCalls");
    }
    item.setPosition(presentation.x, presentation.y);
    item.setOrigin(presentation.originX, presentation.originY);
    item.setAlpha(presentation.alpha);
    if (typeof item.setAngle === "function") item.setAngle(presentation.rotation === 0 ? 0 : -presentation.rotation);
    else if (typeof item.setRotation === "function") item.setRotation(-presentation.rotation * Math.PI / 180);
    item.setScale(presentation.scaleX, presentation.scaleY);
    if (parent && typeof parent.bringToTop === "function") parent.bringToTop(item);
    return item;
  }
  function measuredTextBounds(item, presentation) {
    const width = Math.abs(Number(item.width)) * Math.abs(presentation.scaleX);
    const height = Math.abs(Number(item.height)) * Math.abs(presentation.scaleY);
    return {
      width: Number.isFinite(width) ? width : Number.POSITIVE_INFINITY,
      height: Number.isFinite(height) ? height : Number.POSITIVE_INFINITY
    };
  }
  function resolveFitSize(item, label, presentation, options) {
    const maxWidth = positiveDrawValue(options.maxWidth, 0, "text maxWidth");
    const maxHeight = options.maxHeight === void 0 ? null : positiveDrawValue(options.maxHeight, 0, "text maxHeight");
    const requestedMinSize = positiveDrawValue(options.minSize, Math.max(1, Math.min(presentation.size, 8)), "text minSize");
    const preferredSize = presentation.size;
    const minSize = Math.min(requestedMinSize, preferredSize);
    const signature = JSON.stringify([
      label,
      maxWidth,
      maxHeight,
      minSize,
      preferredSize,
      presentation.font,
      presentation.bold,
      presentation.color,
      presentation.scaleX,
      presentation.scaleY,
      presentation.resolution
    ]);
    if (item.__gmRuntimeFitSignature === signature && Number.isFinite(item.__gmRuntimeFitSize)) {
      return { size: item.__gmRuntimeFitSize, measured: false };
    }
    const fits = (
      /** @param {number} size */
      (size) => {
        const candidate = { ...presentation, size };
        item.setText(label);
        item.setStyle(textStyleFor(candidate));
        const bounds = measuredTextBounds(item, candidate);
        return bounds.width <= maxWidth && (maxHeight === null || bounds.height <= maxHeight);
      }
    );
    let result = preferredSize;
    if (!fits(preferredSize)) {
      if (fits(minSize)) {
        let low = minSize;
        let high = preferredSize;
        for (let iteration = 0; iteration < 12; iteration += 1) {
          const middle = (low + high) / 2;
          if (fits(middle)) low = middle;
          else high = middle;
        }
        result = low;
      } else {
        result = minSize;
      }
    }
    item.__gmRuntimeFitSignature = signature;
    item.__gmRuntimeFitSize = result;
    return { size: result, measured: true };
  }
  function drawRuntimeTextWithOptions(state, pool, parent, x, y, text, options = {}, fit = false) {
    const presentation = normalizeTextPresentation(state, options);
    presentation.x = finiteDrawValue(x, 0, "text x", true);
    presentation.y = finiteDrawValue(y, 0, "text y", true);
    const label = String(text);
    const item = pool.take();
    let forceStyle = false;
    if (fit) {
      const fitResult = resolveFitSize(item, label, presentation, options);
      presentation.size = fitResult.size;
      forceStyle = fitResult.measured;
      countRuntimePerf(state, "fittedText");
    }
    return applyTextPresentation(state, item, label, presentation, parent, forceStyle);
  }
  function drawRuntimeText(state, pool, parent, x, y, text) {
    return drawRuntimeTextWithOptions(state, pool, parent, x, y, text);
  }
  function drawRuntimeTextExt(state, pool, parent, x, y, text, options) {
    return drawRuntimeTextWithOptions(state, pool, parent, x, y, text, options || {});
  }
  function drawRuntimeTextFit(state, pool, parent, x, y, text, options) {
    if (!options || typeof options !== "object") throw new TypeError("textFit options are required.");
    return drawRuntimeTextWithOptions(state, pool, parent, x, y, text, options, true);
  }
  function finiteOr(value, fallback, label) {
    if (value === void 0 || value === null) return fallback;
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      throw new TypeError(`draw_sprite_ext ${label} must be a finite number.`);
    }
    return numeric;
  }
  function rejectInvalidSpriteTransform(state, key, frame, values) {
    const invalid = collectNonFiniteValues(values);
    if (Object.keys(invalid).length === 0) return false;
    const report = {
      texture: key,
      frame,
      layer: state.activeWorldLayer || "world",
      frameNumber: state.frameId,
      values
    };
    if (!state.diagnostics) {
      state.diagnostics = { invalidDraws: 0, lastInvalidDraw: null, nonFiniteSimulationValues: 0 };
    }
    state.diagnostics.invalidDraws += 1;
    state.diagnostics.lastInvalidDraw = report;
    const error = new TypeError(formatInvalidDraw(report));
    const mode = state.cfg && state.cfg.drawValidation === "report" ? "report" : "strict";
    if (mode === "report") {
      if (state.cfg && typeof state.cfg.onError === "function") {
        try {
          state.cfg.onError(error, { phase: "draw", frame: state.frameId });
        } catch {
        }
      }
      return true;
    }
    throw error;
  }
  function clampTintColor(color) {
    const converted = toColor(color === void 0 ? COLORS.c_white : color);
    if (!Number.isFinite(converted)) return 16777215;
    return converted >>> 0 & 16777215;
  }
  function assertSpriteSource(state, key, frame) {
    const textures = state.scene?.textures;
    if (!textures || typeof textures.exists !== "function") return;
    if (!textures.exists(key)) {
      throw new Error(`[phaser4-facade] draw_sprite_ext texture not found: ${String(key)}`);
    }
    if (frame === void 0 || frame === null || typeof textures.get !== "function") return;
    const texture = textures.get(key);
    if (texture && typeof texture.has === "function" && !texture.has(frame)) {
      throw new Error(`[phaser4-facade] draw_sprite_ext frame not found: ${String(key)}:${String(frame)}`);
    }
  }
  function resolveSpriteSourceSize(state, item, key, frame) {
    const candidates = [item?.frame];
    const textures = state.scene?.textures;
    const texture = textures && typeof textures.get === "function" ? textures.get(key) : null;
    if (texture && typeof texture.get === "function") {
      try {
        candidates.push(texture.get(frame === void 0 || frame === null ? "__BASE" : frame));
      } catch {
      }
    }
    if (texture?.source?.[0]) candidates.push(texture.source[0].image || texture.source[0].source);
    const readDimension = (candidate, dimension) => {
      if (!candidate || typeof candidate !== "object") return 0;
      const sourceSize = candidate.sourceSize;
      const sourceValue = sourceSize?.[dimension === "width" ? "w" : "h"] ?? sourceSize?.[dimension];
      const values = [sourceValue, candidate[dimension], candidate[dimension === "width" ? "realWidth" : "realHeight"], candidate[dimension === "width" ? "cutWidth" : "cutHeight"]];
      for (const value of values) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric > 0) return numeric;
      }
      return 0;
    };
    let width = 0;
    let height = 0;
    for (const candidate of candidates) {
      if (!width) width = readDimension(candidate, "width");
      if (!height) height = readDimension(candidate, "height");
      if (width > 0 && height > 0) return { width, height };
    }
    throw new Error(`draw_sprite_ext display sizing could not resolve source dimensions for ${String(key)}:${String(frame)}`);
  }
  function drawRuntimeSpriteExt(state, pool, key, frame, x, y, xscale, yscale, rotation, color, alpha) {
    const options = xscale && typeof xscale === "object" ? (
      /** @type {RuntimeSpriteOptions} */
      xscale
    ) : null;
    const requestedRotation = options ? options.rotation : rotation;
    const preview = {
      x: x === void 0 || x === null ? 0 : Number(x),
      y: y === void 0 || y === null ? 0 : Number(y),
      scaleX: Number(options ? options.scaleX ?? options.scale ?? 1 : xscale === void 0 || typeof xscale === "object" ? 1 : xscale),
      scaleY: Number(options ? options.scaleY ?? options.scale ?? 1 : yscale === void 0 ? 1 : yscale),
      rotation: requestedRotation === void 0 || requestedRotation === null ? 0 : Number(requestedRotation)
    };
    if (rejectInvalidSpriteTransform(state, key, frame, preview)) return null;
    const posX = finiteOr(x, 0, "x");
    const posY = finiteOr(y, 0, "y");
    assertSpriteSource(state, key, frame);
    const hasWidth = options?.width !== void 0;
    const hasHeight = options?.height !== void 0;
    const hasDisplaySize = hasWidth || hasHeight;
    const hasExplicitScale = options && (options.scale !== void 0 || options.scaleX !== void 0 || options.scaleY !== void 0);
    if (hasDisplaySize && hasExplicitScale) {
      throw new TypeError("draw_sprite_ext display width/height cannot be combined with scale, scaleX, or scaleY.");
    }
    let scaleX;
    let scaleY;
    if (hasDisplaySize) {
      scaleX = 1;
      scaleY = 1;
    } else {
      const baseScale = finiteOr(options?.scale, 1, "scale");
      scaleX = finiteOr(options ? options.scaleX : xscale, baseScale, "xscale");
      scaleY = finiteOr(options ? options.scaleY : yscale, baseScale, "yscale");
    }
    const requestedColor = options ? options.color : color;
    const requestedAlpha = options ? options.alpha : alpha;
    const item = pool.take(key, frame);
    if (hasDisplaySize) {
      const sourceSize = resolveSpriteSourceSize(state, item, key, frame);
      const width = hasWidth ? positiveDrawValue(options.width, 0, "draw_sprite_ext width") : sourceSize.width * (hasHeight ? positiveDrawValue(options.height, 0, "draw_sprite_ext height") / sourceSize.height : 1);
      const height = hasHeight ? positiveDrawValue(options.height, 0, "draw_sprite_ext height") : sourceSize.height * (hasWidth ? positiveDrawValue(options.width, 0, "draw_sprite_ext width") / sourceSize.width : 1);
      scaleX = width / sourceSize.width;
      scaleY = height / sourceSize.height;
    }
    item.setPosition(posX, posY);
    if (options?.originX !== void 0 || options?.originY !== void 0) {
      item.setOrigin(
        finiteOr(options.originX, 0.5, "originX"),
        finiteOr(options.originY, 0.5, "originY")
      );
    }
    if (options && typeof item.setFlip === "function") item.setFlip(!!options.flipX, !!options.flipY);
    item.setScale(scaleX, scaleY);
    const numericRotation = finiteOr(requestedRotation, 0, "rotation");
    const degrees = (numericRotation % 360 + 360) % 360;
    if (typeof item.setAngle === "function") item.setAngle(degrees === 0 ? 0 : -degrees);
    else if (typeof item.setRotation === "function") item.setRotation(-degrees * Math.PI / 180);
    item.setAlpha(clampDrawAlpha(requestedAlpha === void 0 ? state.draw.alpha : requestedAlpha, state.draw.alpha));
    item.setTint(clampTintColor(requestedColor));
    return item;
  }

  // phaser4-facade-runtime:src/core/entity.js
  var INSTANCE_OWNER = Symbol("gm-phaser4.instance-owner");
  var PROTECTED_CREATE_KEYS = /* @__PURE__ */ new Set([
    "id",
    "object_index",
    "__active",
    "__alarmSetFrame",
    "layer",
    "layerDepth"
  ]);
  var BLOCKED_CREATE_KEYS = /* @__PURE__ */ new Set(["__proto__", "prototype", "constructor"]);
  function inInstance(state, inst, callback) {
    const previous = state.currentInstance;
    if (!previous) state.instanceError = null;
    state.currentInstance = inst;
    try {
      return callback();
    } catch (error) {
      if (state.instanceError?.error !== error) {
        state.instanceError = { error, instanceId: inst.id, objectDefinition: inst.object_index };
      }
      throw error;
    } finally {
      state.currentInstance = previous;
    }
  }
  function runtimeInstanceErrorContext(state, error) {
    const failure = state.instanceError;
    return failure && failure.error === error ? { instanceId: failure.instanceId, objectDefinition: failure.objectDefinition } : { instanceId: null, objectDefinition: null };
  }
  function isOwnedRuntimeInstance(state, target) {
    return Boolean(
      target && (typeof target === "object" || typeof target === "function") && state.instances.includes(target) && target[INSTANCE_OWNER] === state.instanceOwner
    );
  }
  function applyCreateVars(instance, createVars) {
    for (const key of Object.keys(createVars)) {
      if (PROTECTED_CREATE_KEYS.has(key) || BLOCKED_CREATE_KEYS.has(key)) continue;
      Object.defineProperty(instance, key, {
        configurable: true,
        enumerable: true,
        value: createVars[key],
        writable: true
      });
    }
  }
  function stepRuntimeAlarms(state, api, inst) {
    if (!inst.alarm) return;
    for (let i = 0; i < ALARM_COUNT; i += 1) {
      const current = Number(inst.alarm[i]);
      if (!Number.isFinite(current) || current < 0) continue;
      const setFrame = inst.__alarmSetFrame && inst.__alarmSetFrame[i] !== void 0 ? inst.__alarmSetFrame[i] : -1;
      if (setFrame === state.stepFrame) continue;
      if (current > 0) inst.alarm[i] = current - 1;
      if (inst.alarm[i] === 0) {
        const fn = inst["alarm" + i];
        inst.alarm[i] = -1;
        if (typeof fn === "function") fn.call(inst, api);
      }
      if (!inst.__active) return;
    }
  }
  function stepRuntimeInstances(state, api) {
    state.stepFrame = (state.stepFrame || 0) + 1;
    const snapshot = state.instances.slice();
    try {
      for (const inst of snapshot) {
        if (!inst.__active) continue;
        inInstance(state, inst, () => {
          stepRuntimeAlarms(state, api, inst);
          if (inst.__active && typeof inst.step === "function") inst.step.call(inst, api);
        });
      }
    } finally {
      state.instances = state.instances.filter((inst) => inst.__active);
    }
  }
  function drawRuntimeInstances(state, api) {
    const snapshot = state.instances.slice();
    const previousLayer = state.activeWorldLayer || "world";
    try {
      for (const inst of snapshot) {
        if (!inst.__active || inst.visible === false) continue;
        const layerName = inst.layer || "Instances";
        const depth = Number.isFinite(Number(inst.layerDepth)) ? Number(inst.layerDepth) : state.layerRegistry instanceof Map && state.layerRegistry.has(layerName) ? state.layerRegistry.get(layerName) : void 0;
        if (typeof api.render_layer === "function") api.render_layer(layerName, depth);
        try {
          inInstance(state, inst, () => {
            if (typeof inst.draw === "function") inst.draw.call(inst, api);
          });
        } finally {
          if (typeof api.render_layer === "function") api.render_layer(previousLayer);
        }
      }
    } finally {
      if (typeof api.render_layer === "function" && state.activeWorldLayer !== previousLayer) {
        api.render_layer(previousLayer);
      }
    }
  }
  function createRuntimeInstance(state, api, x, y, layer, objectDef, createVars) {
    const source = objectDef || {};
    const inst = Object.assign({}, source);
    Object.defineProperty(inst, INSTANCE_OWNER, {
      configurable: false,
      enumerable: false,
      value: state.instanceOwner,
      writable: false
    });
    inst.id = state.nextInstanceId++;
    inst.object_index = objectDef;
    inst.x = x;
    inst.y = y;
    const layerName = layer || "Instances";
    if (state.layerRegistry instanceof Map && state.layerRegistry.size > 0 && !state.layerRegistry.has(layerName)) {
    }
    inst.layer = layerName;
    if (state.layerRegistry instanceof Map && state.layerRegistry.has(layerName)) {
      inst.layerDepth = state.layerRegistry.get(layerName);
    }
    inst.visible = inst.visible !== false;
    inst.__active = true;
    inst.__alarmSetFrame = Array(ALARM_COUNT).fill(-1);
    const sourceAlarm = Array.isArray(inst.alarm) ? inst.alarm : [];
    inst.alarm = Array.from({ length: ALARM_COUNT }, (_, index) => {
      const value = Number(sourceAlarm[index]);
      return Number.isFinite(value) ? value : -1;
    });
    if (createVars && typeof createVars === "object") {
      applyCreateVars(inst, createVars);
    }
    state.instances.push(inst);
    try {
      inInstance(state, inst, () => {
        if (typeof inst.create === "function") inst.create.call(inst, api);
      });
    } catch (error) {
      inst.__active = false;
      state.instances = state.instances.filter((item) => item !== inst);
      throw error;
    }
    return inst;
  }
  function destroyRuntimeInstance(state, api, inst) {
    const target = inst || state.currentInstance;
    if (!isOwnedRuntimeInstance(state, target)) return;
    if (target.__active === false) return;
    target.__active = false;
    inInstance(state, target, () => {
      if (typeof target.destroy === "function") target.destroy.call(target, api);
    });
  }
  function runtimeInstanceExists(state, target) {
    if (!target) return false;
    if (isOwnedRuntimeInstance(state, target)) return !!target.__active;
    if (typeof target === "object" && target.__active !== void 0) return false;
    return state.instances.some((inst) => inst.__active && inst.object_index === target);
  }
  function countRuntimeInstances(state, objectDef) {
    return state.instances.filter((inst) => inst.__active && inst.object_index === objectDef).length;
  }
  function findRuntimeInstance(state, objectDef, index) {
    const found = state.instances.filter((inst) => inst.__active && inst.object_index === objectDef);
    return found[index] || null;
  }
  function setRuntimeAlarm(state, index, frames, inst) {
    const target = inst || state.currentInstance;
    if (!isOwnedRuntimeInstance(state, target)) return;
    const numericIndex = Number(index);
    if (!Number.isInteger(numericIndex) || numericIndex < 0 || numericIndex >= ALARM_COUNT) return;
    const numericFrames = Number(frames);
    const nextFrames = Number.isFinite(numericFrames) && numericFrames >= 0 ? Math.round(numericFrames) : -1;
    if (!Array.isArray(target.alarm) || target.alarm.length !== ALARM_COUNT) {
      target.alarm = Array.from({ length: ALARM_COUNT }, (_, alarmIndex) => Number(target.alarm?.[alarmIndex]) || -1);
    }
    target.alarm[numericIndex] = nextFrames;
    target.__alarmSetFrame = Array.isArray(target.__alarmSetFrame) && target.__alarmSetFrame.length === ALARM_COUNT ? target.__alarmSetFrame : Array(ALARM_COUNT).fill(-1);
    target.__alarmSetFrame[numericIndex] = state.stepFrame || 0;
  }

  // phaser4-facade-runtime:src/core/viewport.js
  var ALIGN_X = /* @__PURE__ */ new Set(["left", "center", "right"]);
  var ALIGN_Y = /* @__PURE__ */ new Set(["top", "center", "bottom"]);
  function makeRect(x, y, width, height) {
    return {
      x,
      y,
      width: Math.max(0, width),
      height: Math.max(0, height)
    };
  }
  function copyRect(rect) {
    if (!rect) return makeRect(0, 0, 0, 0);
    return makeRect(rect.x, rect.y, rect.width, rect.height);
  }
  function copyInsets(insets) {
    return {
      top: numberOr(insets && insets.top, 0),
      right: numberOr(insets && insets.right, 0),
      bottom: numberOr(insets && insets.bottom, 0),
      left: numberOr(insets && insets.left, 0)
    };
  }
  function parseCssPx(value) {
    const numeric = parseFloat(String(value || "").trim());
    return Number.isFinite(numeric) ? numeric : 0;
  }
  function normalizeScaleStep(value, label = "scaleStep") {
    if (value === false || value === null || value === void 0 || value === "") return false;
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new TypeError(`GM.app.start requires ${label} to be a non-negative finite number, false, or null.`);
    }
    return numeric === 0 ? false : numeric;
  }
  function normalizeAlignToken(value, fallback, allowed, label) {
    if (value === void 0 || value === null || value === "") return fallback;
    const token = String(value);
    if (!allowed.has(token)) {
      throw new TypeError(`GM.app.start viewport.${label} must be one of: ${Array.from(allowed).join(", ")}.`);
    }
    return (
      /** @type {any} */
      token
    );
  }
  function normalizeAlign(value, fallback) {
    if (!value || typeof value !== "object") return { x: fallback.x, y: fallback.y };
    const raw = (
      /** @type {{ x?: unknown, y?: unknown }} */
      value
    );
    return {
      x: normalizeAlignToken(raw.x, fallback.x, ALIGN_X, "align.x"),
      y: normalizeAlignToken(raw.y, fallback.y, ALIGN_Y, "align.y")
    };
  }
  function normalizeAlignByOrientation(value) {
    const centered = { x: (
      /** @type {const} */
      "center"
    ), y: (
      /** @type {const} */
      "center"
    ) };
    if (!value || typeof value !== "object") {
      return { portrait: { ...centered }, landscape: { ...centered } };
    }
    const raw = (
      /** @type {{ portrait?: unknown, landscape?: unknown, x?: unknown, y?: unknown }} */
      value
    );
    if (raw.portrait !== void 0 || raw.landscape !== void 0) {
      return {
        portrait: normalizeAlign(raw.portrait, centered),
        landscape: normalizeAlign(raw.landscape, centered)
      };
    }
    const shared = normalizeAlign(raw, centered);
    return { portrait: { ...shared }, landscape: { ...shared } };
  }
  function normalizeEnum(value, fallback, allowed, label) {
    if (value === void 0 || value === null || value === "") return fallback;
    const token = String(value);
    if (!allowed.includes(token)) {
      throw new TypeError(`GM.app.start viewport.${label} must be one of: ${allowed.join(", ")}.`);
    }
    return token;
  }
  function normalizeViewportConfig(cfg) {
    const source = cfg && typeof cfg === "object" ? cfg : {};
    const raw = source.viewport && typeof source.viewport === "object" ? source.viewport : {};
    const width = numberOr(raw.width, numberOr(source.width, 720));
    const height = numberOr(raw.height, numberOr(source.height, 1280));
    if (!(width > 0) || !(height > 0)) {
      throw new TypeError("GM.app.start viewport width and height must be positive finite numbers.");
    }
    let mode = raw.mode;
    if (mode === void 0 || mode === null || mode === "") {
      mode = source.responsive ? "adaptive" : "fixed";
    }
    mode = normalizeEnum(mode, "fixed", ["fixed", "adaptive"], "mode");
    const scaleStep = normalizeScaleStep(
      raw.scaleStep !== void 0 ? raw.scaleStep : source.integerScaleStep,
      raw.scaleStep !== void 0 ? "viewport.scaleStep" : "integerScaleStep"
    );
    return {
      mode: (
        /** @type {NormalizedViewport["mode"]} */
        mode
      ),
      width,
      height,
      fit: (
        /** @type {NormalizedViewport["fit"]} */
        normalizeEnum(raw.fit, "contain", ["contain", "cover"], "fit")
      ),
      scaleStep,
      fitArea: (
        /** @type {NormalizedViewport["fitArea"]} */
        normalizeEnum(raw.fitArea, "viewport", ["viewport", "safe"], "fitArea")
      ),
      safeArea: (
        /** @type {NormalizedViewport["safeArea"]} */
        normalizeEnum(raw.safeArea, "none", ["none", "inset", "frame", "vertical"], "safeArea")
      ),
      align: normalizeAlignByOrientation(raw.align),
      minHeight: Math.max(1, numberOr(raw.minHeight, numberOr(source.minHeight, height))),
      targetHeight: Math.max(1, numberOr(raw.targetHeight, numberOr(source.targetHeight, height))),
      maxHeight: Math.max(1, numberOr(raw.maxHeight, numberOr(source.maxHeight, height))),
      desktopBreakpoint: Math.max(1, numberOr(raw.desktopBreakpoint, numberOr(source.desktopBreakpoint, 1e3))),
      desktopMinWidth: Math.max(1, numberOr(raw.desktopMinWidth, numberOr(source.desktopMinWidth, 1280))),
      desktopHeight: Math.max(1, numberOr(raw.desktopHeight, numberOr(source.desktopHeight, 720))),
      desktopMaxWidth: Math.max(1, numberOr(raw.desktopMaxWidth, numberOr(source.desktopMaxWidth, 1920)))
    };
  }
  function applyViewportToConfig(cfg) {
    const viewport = normalizeViewportConfig(cfg);
    cfg.viewport = viewport;
    cfg.width = viewport.width;
    cfg.height = viewport.height;
    cfg.responsive = viewport.mode === "adaptive";
    cfg.integerScaleStep = viewport.scaleStep === false ? null : viewport.scaleStep;
    cfg.minHeight = viewport.minHeight;
    cfg.targetHeight = viewport.targetHeight;
    cfg.maxHeight = viewport.maxHeight;
    cfg.desktopBreakpoint = viewport.desktopBreakpoint;
    cfg.desktopMinWidth = viewport.desktopMinWidth;
    cfg.desktopHeight = viewport.desktopHeight;
    cfg.desktopMaxWidth = viewport.desktopMaxWidth;
    return cfg;
  }
  function quantizeScale(scale, step) {
    if (!(typeof step === "number" && step > 0)) return { scale, scaleMode: (
      /** @type {const} */
      "continuous"
    ) };
    const units = Math.floor((scale + Number.EPSILON) / step);
    if (units < 1) return { scale, scaleMode: (
      /** @type {const} */
      "fit-fallback"
    ) };
    return { scale: units * step, scaleMode: (
      /** @type {const} */
      "integer"
    ) };
  }
  function readSafeInsets(root, element) {
    const empty = { top: 0, right: 0, bottom: 0, left: 0 };
    const host = root;
    if (!host || typeof host.getComputedStyle !== "function") return empty;
    const documentLike = host.document || host;
    const target = element || documentLike.documentElement || documentLike.body || null;
    if (!target) return empty;
    const style = host.getComputedStyle(target);
    if (!style) return empty;
    return {
      top: parseCssPx(style.getPropertyValue("--gm-app-safe-area-top")),
      right: parseCssPx(style.getPropertyValue("--gm-app-safe-area-right")),
      bottom: parseCssPx(style.getPropertyValue("--gm-app-safe-area-bottom")),
      left: parseCssPx(style.getPropertyValue("--gm-app-safe-area-left"))
    };
  }
  function insetRect(screen, insets) {
    const left = Math.max(0, insets.left);
    const top = Math.max(0, insets.top);
    const right = Math.max(0, insets.right);
    const bottom = Math.max(0, insets.bottom);
    return makeRect(
      screen.x + left,
      screen.y + top,
      screen.width - left - right,
      screen.height - top - bottom
    );
  }
  function alignFactor(align) {
    return {
      x: align.x === "left" ? 0 : align.x === "right" ? 1 : 0.5,
      y: align.y === "top" ? 0 : align.y === "bottom" ? 1 : 0.5
    };
  }
  function frameRectsFrom(screen, game) {
    const gameRight = game.x + game.width;
    const gameBottom = game.y + game.height;
    const screenRight = screen.x + screen.width;
    const screenBottom = screen.y + screen.height;
    const topHeight = game.y - screen.y;
    const bottomHeight = screenBottom - gameBottom;
    const leftWidth = game.x - screen.x;
    const rightWidth = screenRight - gameRight;
    return {
      top: topHeight > 1e-6 ? makeRect(screen.x, screen.y, screen.width, topHeight) : null,
      bottom: bottomHeight > 1e-6 ? makeRect(screen.x, gameBottom, screen.width, bottomHeight) : null,
      left: leftWidth > 1e-6 ? makeRect(screen.x, game.y, leftWidth, game.height) : null,
      right: rightWidth > 1e-6 ? makeRect(gameRight, game.y, rightWidth, game.height) : null
    };
  }
  function visibleRoomRectFrom(screen, game, scale) {
    const safeScale = scale > 0 ? scale : 1;
    return makeRect(
      (screen.x - game.x) / safeScale,
      (screen.y - game.y) / safeScale,
      screen.width / safeScale,
      screen.height / safeScale
    );
  }
  function screenToRoom(screenX, screenY, game, scale) {
    const safeScale = scale > 0 ? scale : 1;
    return {
      x: (Number(screenX) - game.x) / safeScale,
      y: (Number(screenY) - game.y) / safeScale
    };
  }
  function roomToScreen(roomX, roomY, game, scale) {
    return {
      x: game.x + Number(roomX) * scale,
      y: game.y + Number(roomY) * scale
    };
  }
  function containsPoint(x, y, rect) {
    return x >= rect.x && y >= rect.y && x <= rect.x + rect.width && y <= rect.y + rect.height;
  }
  function createEmptyViewportSnapshot() {
    const zero = makeRect(0, 0, 0, 0);
    return {
      mode: "fixed",
      fit: "contain",
      scaleStep: false,
      fitArea: "viewport",
      safeArea: "none",
      logicalRect: makeRect(0, 0, 0, 0),
      screenRect: zero,
      safeScreenRect: zero,
      gameScreenRect: zero,
      visibleRoomRect: zero,
      frameRects: { left: null, right: null, top: null, bottom: null },
      scale: 1,
      scaleMode: "continuous",
      orientation: "portrait",
      profile: "fixed",
      safeInsets: { top: 0, right: 0, bottom: 0, left: 0 }
    };
  }
  function copyViewportSnapshot(snapshot) {
    const source = snapshot || createEmptyViewportSnapshot();
    return {
      mode: source.mode,
      fit: source.fit,
      scaleStep: source.scaleStep,
      fitArea: source.fitArea,
      safeArea: source.safeArea,
      logicalRect: copyRect(source.logicalRect),
      screenRect: copyRect(source.screenRect),
      safeScreenRect: copyRect(source.safeScreenRect),
      gameScreenRect: copyRect(source.gameScreenRect),
      visibleRoomRect: copyRect(source.visibleRoomRect),
      frameRects: {
        left: source.frameRects.left ? copyRect(source.frameRects.left) : null,
        right: source.frameRects.right ? copyRect(source.frameRects.right) : null,
        top: source.frameRects.top ? copyRect(source.frameRects.top) : null,
        bottom: source.frameRects.bottom ? copyRect(source.frameRects.bottom) : null
      },
      scale: source.scale,
      scaleMode: source.scaleMode,
      orientation: source.orientation,
      profile: source.profile,
      safeInsets: copyInsets(source.safeInsets)
    };
  }
  function resolveAdaptiveRoom(viewport, fitWidth, fitHeight) {
    const landscape = fitWidth >= fitHeight;
    const isDesktop = landscape || fitWidth >= viewport.desktopBreakpoint;
    if (!isDesktop) {
      const minHeight = Math.max(viewport.height, viewport.minHeight);
      const maxHeight = Math.max(minHeight, viewport.maxHeight);
      const targetHeight = clamp(viewport.targetHeight, minHeight, maxHeight);
      let scale2 = fitWidth / viewport.width;
      let roomHeight = clamp(fitHeight / scale2, minHeight, maxHeight);
      scale2 = Math.min(fitWidth / viewport.width, fitHeight / roomHeight);
      const profile = roomHeight < targetHeight - 120 ? "portrait-compact" : roomHeight > targetHeight + 120 ? "portrait-tall" : "portrait-standard";
      return {
        roomWidth: viewport.width,
        roomHeight,
        rawScale: scale2,
        profile,
        orientation: "portrait"
      };
    }
    let scale = fitHeight / viewport.desktopHeight;
    const roomWidth = clamp(fitWidth / scale, viewport.desktopMinWidth, viewport.desktopMaxWidth);
    scale = Math.min(fitWidth / roomWidth, fitHeight / viewport.desktopHeight);
    return {
      roomWidth,
      roomHeight: viewport.desktopHeight,
      rawScale: scale,
      profile: "desktop",
      orientation: landscape ? "landscape" : "portrait-wide"
    };
  }
  function resolveViewport(screenWidth, screenHeight, cfg, safeInsets) {
    const viewport = (
      /** @type {NormalizedViewport} */
      cfg && typeof cfg === "object" && cfg.mode && cfg.align && cfg.safeArea ? cfg : normalizeViewportConfig(
        /** @type {Record<string, any>} */
        cfg || {}
      )
    );
    const rawInsets = copyInsets(safeInsets);
    const insets = viewport.safeArea === "vertical" ? { top: rawInsets.top, right: 0, bottom: rawInsets.bottom, left: 0 } : rawInsets;
    const screenRect = makeRect(0, 0, Math.max(1, numberOr(screenWidth, 1)), Math.max(1, numberOr(screenHeight, 1)));
    const safeScreenRect = viewport.safeArea === "none" ? copyRect(screenRect) : insetRect(screenRect, insets);
    const useSafeFit = viewport.safeArea === "inset" || viewport.safeArea === "frame" || viewport.safeArea === "vertical" || viewport.fitArea === "safe";
    const fitRect = useSafeFit ? copyRect(safeScreenRect) : copyRect(screenRect);
    const orientationKey = screenRect.width >= screenRect.height ? "landscape" : "portrait";
    const align = viewport.align[orientationKey] || viewport.align.portrait;
    let roomWidth = viewport.width;
    let roomHeight = viewport.height;
    let rawScale = viewport.fit === "cover" ? Math.max(fitRect.width / roomWidth, fitRect.height / roomHeight) : Math.min(fitRect.width / roomWidth, fitRect.height / roomHeight);
    let profile = "fixed";
    let orientation = orientationKey;
    if (viewport.mode === "adaptive") {
      const adaptive = resolveAdaptiveRoom(viewport, fitRect.width, fitRect.height);
      roomWidth = adaptive.roomWidth;
      roomHeight = adaptive.roomHeight;
      rawScale = viewport.fit === "cover" ? Math.max(fitRect.width / roomWidth, fitRect.height / roomHeight) : adaptive.rawScale;
      profile = adaptive.profile;
      orientation = adaptive.orientation;
    }
    const scaled = quantizeScale(rawScale, viewport.scaleStep);
    const factor = alignFactor(align);
    const gameWidth = roomWidth * scaled.scale;
    const gameHeight = roomHeight * scaled.scale;
    const gameScreenRect = makeRect(
      fitRect.x + (fitRect.width - gameWidth) * factor.x,
      fitRect.y + (fitRect.height - gameHeight) * factor.y,
      gameWidth,
      gameHeight
    );
    return {
      mode: viewport.mode,
      fit: viewport.fit,
      scaleStep: viewport.scaleStep,
      fitArea: viewport.fitArea,
      safeArea: viewport.safeArea,
      logicalRect: makeRect(0, 0, roomWidth, roomHeight),
      screenRect,
      safeScreenRect,
      gameScreenRect,
      visibleRoomRect: visibleRoomRectFrom(screenRect, gameScreenRect, scaled.scale),
      frameRects: frameRectsFrom(screenRect, gameScreenRect),
      scale: scaled.scale,
      scaleMode: scaled.scaleMode,
      orientation,
      profile,
      safeInsets: insets
    };
  }

  // phaser4-facade-runtime:src/core/layout.js
  function resolveRoomLayout(w, h, cfg, safeInsets) {
    const viewport = resolveViewport(w, h, cfg, safeInsets);
    return {
      roomWidth: viewport.logicalRect.width,
      roomHeight: viewport.logicalRect.height,
      scale: viewport.scale,
      x: viewport.gameScreenRect.x,
      y: viewport.gameScreenRect.y,
      profile: viewport.profile,
      orientation: viewport.orientation,
      scaleMode: viewport.scaleMode,
      viewport
    };
  }

  // phaser4-facade-runtime:src/core/modal.js
  function resolveModalInputBlockMs(options) {
    return modalInputBlockMs(options, DEFAULT_MODAL_INPUT_BLOCK_MS);
  }
  function responsiveModalSize(modal, explicitSize, themedSize, wideSize, narrowSize) {
    if (explicitSize !== void 0) return Number(explicitSize);
    const preferred = Number(themedSize || wideSize);
    const t = clamp((modal.width - 320) / 220, 0, 1);
    return Math.round(narrowSize + (preferred - narrowSize) * t);
  }
  function relayoutModalText(text, fontSize, wrapWidth, lineSpacing) {
    if (!text) return;
    if (typeof text.setFontSize === "function") text.setFontSize(`${fontSize}px`);
    if (typeof text.setWordWrapWidth === "function") text.setWordWrapWidth(wrapWidth);
    if (lineSpacing !== void 0 && typeof text.setLineSpacing === "function") text.setLineSpacing(lineSpacing);
  }
  function createModal(api, state, options, uiToolkit) {
    options = options || {};
    const scene = state.scene;
    uiToolkit.ensureTextures(scene);
    const modalTheme = uiToolkit.getModalTheme();
    const modal = {
      closed: false,
      closing: false,
      ready: false,
      overlay: null,
      container: null,
      handlePointerUp: null,
      finishTransition: null,
      /**
       * @param {unknown} reason
       */
      close(reason) {
        if (modal.closed || modal.closing) return modal;
        modal.closing = true;
        modal.ready = false;
        api.consume_pointer(resolveModalInputBlockMs(options));
        modal.finishTransition = api.begin_input_transition(resolveModalInputBlockMs(options));
        const closeMs = normalizeDelayMs(options.closeMs, DEFAULT_MODAL_CLOSE_MS, 0);
        const completeClose = () => {
          if (modal.closed) return;
          if (modal.finishTransition) {
            modal.finishTransition();
            modal.finishTransition = null;
          }
          modal.destroy(reason || "close");
        };
        scene.tweens.killTweensOf([modal.overlay, modal.container]);
        scene.tweens.add({
          targets: modal.overlay,
          alpha: 0,
          duration: closeMs,
          ease: "Expo.Out"
        });
        scene.tweens.add({
          targets: modal.container,
          alpha: 0,
          scaleX: options.closeScale ?? 0.28,
          scaleY: options.closeScale ?? 0.28,
          y: modal.centerY + 26,
          duration: closeMs,
          ease: "Expo.Out",
          onComplete: completeClose
        });
        scene.time.delayedCall(closeMs + 80, completeClose);
        return modal;
      },
      /**
       * @param {unknown} reason
       */
      destroy(reason) {
        if (modal.closed) return modal;
        modal.closed = true;
        const blockMs = resolveModalInputBlockMs(options);
        if (!modal.closing) api.pause_input(blockMs);
        if (modal.finishTransition) {
          modal.finishTransition();
          modal.finishTransition = null;
        }
        state.modals = state.modals.filter((item) => item !== modal);
        scene.tweens.killTweensOf([modal.overlay, modal.container]);
        if (modal.handlePointerUp) scene.input.off("pointerup", modal.handlePointerUp);
        if (modal.container) modal.container.destroy(true);
        if (modal.overlay) modal.overlay.destroy();
        if (typeof options.onClose === "function") options.onClose(reason || "destroy", modal);
        return modal;
      },
      layout() {
        const margin = options.margin === void 0 ? 28 : options.margin;
        const maxW = Math.max(260, api.display_width - margin * 2);
        const width = Math.min(options.width || 560, maxW);
        const defaultHeight = api.display_width < 420 ? 340 : 420;
        const height = Math.min(options.height || defaultHeight, Math.max(260, api.display_height - margin * 2));
        modal.width = width;
        modal.height = height;
        modal.centerX = api.display_width / 2;
        modal.centerY = api.display_height / 2;
        const hasCloseButton2 = options.showClose !== false;
        const titleSize2 = responsiveModalSize(modal, options.titleSize, modalTheme.titleSize, 34, 23);
        const messageSize2 = responsiveModalSize(modal, options.messageSize, modalTheme.messageSize, 24, 20);
        const okSize2 = responsiveModalSize(modal, options.okSize, void 0, 28, 24);
        const titleWrapWidth2 = Math.max(168, modal.width - (hasCloseButton2 ? 150 : 56));
        const messageWrapWidth2 = Math.max(190, modal.width - 76);
        const messageLineSpacing = modal.width < 360 ? 5 : 8;
        if (modal.overlay) {
          modal.overlay.setSize(api.display_width, api.display_height);
          modal.overlay.setPosition(0, 0);
        }
        if (modal.container) {
          modal.container.setPosition(modal.centerX, modal.centerY);
        }
        modal.panelRect = {
          x1: modal.centerX - modal.width / 2,
          y1: modal.centerY - modal.height / 2,
          x2: modal.centerX + modal.width / 2,
          y2: modal.centerY + modal.height / 2
        };
        modal.closeRect = {
          x1: modal.centerX + modal.width / 2 - 68,
          y1: modal.centerY - modal.height / 2 + 16,
          x2: modal.centerX + modal.width / 2 - 16,
          y2: modal.centerY - modal.height / 2 + 68
        };
        const okW = Math.min(options.okWidth || 220, modal.width - 96);
        const okH = Math.min(options.okHeight || (modal.width < 360 ? 60 : 68), modal.height - 150);
        modal.okRect = {
          x1: modal.centerX - okW / 2,
          y1: modal.centerY + modal.height / 2 - 28 - okH,
          x2: modal.centerX + okW / 2,
          y2: modal.centerY + modal.height / 2 - 28
        };
        modal.okHeight = okH;
        if (modal.panel && typeof modal.panel.setSize === "function") {
          modal.panel.setSize(modal.width, modal.height);
        }
        if (modal.title && typeof modal.title.setPosition === "function") {
          modal.title.setPosition(0, -modal.height / 2 + 50);
          relayoutModalText(modal.title, titleSize2, titleWrapWidth2, void 0);
        }
        if (modal.message && typeof modal.message.setPosition === "function") {
          relayoutModalText(modal.message, messageSize2, messageWrapWidth2, messageLineSpacing);
          const messageY2 = Math.max(-modal.height / 2 + 88, (modal.title?.y || 0) + (modal.title?.displayHeight || 0) / 2 + 18);
          modal.message.setPosition(0, messageY2);
        }
        if (modal.closeButton && typeof modal.closeButton.setPosition === "function") {
          modal.closeButton.setPosition(modal.width / 2 - 42, -modal.height / 2 + 42);
        }
        if (modal.okButton) {
          if (typeof modal.okButton.setPosition === "function") {
            modal.okButton.setPosition(0, modal.height / 2 - 28 - okH / 2);
          }
          if (typeof modal.okButton.__gmLayout === "function") modal.okButton.__gmLayout(okW, okH, okSize2);
          else if (typeof modal.okButton.setSize === "function") modal.okButton.setSize(okW, okH);
        }
        return modal;
      }
    };
    modal.overlay = scene.add.rectangle(0, 0, api.display_width, api.display_height, 0, 0).setOrigin(0, 0).setInteractive();
    modal.overlay.on("pointerdown", (pointer, localX, localY, event) => {
      consumeInputEvent(pointer, event);
      api.consume_pointer(resolveModalInputBlockMs(options), pointer);
      if (modal.ready && options.closeOnBackdrop) modal.close("backdrop");
    });
    modal.overlay.on("pointerup", (pointer, localX, localY, event) => {
      consumeInputEvent(pointer, event);
      api.release_pointer(pointer, resolveModalInputBlockMs(options));
    });
    modal.layout();
    modal.container = scene.add.container(modal.centerX, modal.centerY + 36);
    modal.container.setAlpha(0);
    modal.container.setScale(options.openStartScale || 0.28);
    const panel = uiToolkit.createNineSliceObject(scene, 0, 0, modal.width, modal.height, options.window || {});
    modal.panel = panel;
    const hasCloseButton = options.showClose !== false;
    const textResolution = state.render?.resolution || 1;
    const titleSize = responsiveModalSize(modal, options.titleSize, modalTheme.titleSize, 34, 23);
    const messageSize = responsiveModalSize(modal, options.messageSize, modalTheme.messageSize, 24, 20);
    const okSize = responsiveModalSize(modal, options.okSize, void 0, 28, 24);
    const titleWrapWidth = Math.max(168, modal.width - (hasCloseButton ? 150 : 56));
    const messageWrapWidth = Math.max(190, modal.width - 76);
    const title = scene.add.text(0, -modal.height / 2 + 50, options.title || "Notice", {
      fontFamily: options.titleFont || modalTheme.titleFont || "sans-serif",
      fontSize: titleSize + "px",
      fontStyle: "bold",
      color: options.titleColor || modalTheme.titleColor || "#ffffff",
      align: "center",
      resolution: textResolution,
      wordWrap: { width: titleWrapWidth }
    }).setOrigin(0.5, 0.5);
    const messageY = Math.max(-modal.height / 2 + 88, title.y + title.displayHeight / 2 + 18);
    const message = scene.add.text(0, messageY, options.message || "", {
      fontFamily: options.messageFont || modalTheme.messageFont || "sans-serif",
      fontSize: messageSize + "px",
      color: options.messageColor || modalTheme.messageColor || "#eaf5ff",
      align: "center",
      resolution: textResolution,
      lineSpacing: modal.width < 360 ? 5 : 8,
      wordWrap: { width: messageWrapWidth }
    }).setOrigin(0.5, 0);
    modal.title = title;
    modal.message = message;
    modal.container.add([panel, title, message]);
    if (hasCloseButton) {
      const closeButton = uiToolkit.createButton(scene, "X", modal.width / 2 - 42, -modal.height / 2 + 42, 52, 52, () => {
        if (!modal.ready) return;
        api.consume_pointer(resolveModalInputBlockMs(options));
        modal.close("x");
      }, {
        size: 22,
        resolution: textResolution,
        onPointerDown: (pointer) => api.consume_pointer(resolveModalInputBlockMs(options), pointer),
        onPointerUp: (pointer) => api.release_pointer(pointer, resolveModalInputBlockMs(options)),
        onPointerCancel: (pointer) => api.release_pointer(pointer, resolveModalInputBlockMs(options))
      });
      modal.closeButton = closeButton;
      modal.container.add(closeButton);
    }
    if (options.showOk !== false) {
      const okW = Math.min(options.okWidth || 220, modal.width - 96);
      const okH = modal.okHeight || Math.min(options.okHeight || (modal.width < 360 ? 60 : 68), modal.height - 150);
      const okButton = uiToolkit.createButton(scene, options.okText || modalTheme.okText || "OK", 0, modal.height / 2 - 28 - okH / 2, okW, okH, () => {
        if (!modal.ready) return;
        api.consume_pointer(resolveModalInputBlockMs(options));
        if (typeof options.onOk === "function") options.onOk(modal);
        modal.close("ok");
      }, {
        size: okSize,
        resolution: textResolution,
        onPointerDown: (pointer) => api.consume_pointer(resolveModalInputBlockMs(options), pointer),
        onPointerUp: (pointer) => api.release_pointer(pointer, resolveModalInputBlockMs(options)),
        onPointerCancel: (pointer) => api.release_pointer(pointer, resolveModalInputBlockMs(options))
      });
      modal.okButton = okButton;
      modal.container.add(okButton);
    }
    const modalParent = state.screenLayers?.get("modal")?.container || state.screen;
    modalParent.add([modal.overlay, modal.container]);
    state.modals.push(modal);
    modal.layout();
    const openMs = normalizeDelayMs(options.openMs, DEFAULT_MODAL_OPEN_MS, 0);
    const backdropMs = normalizeDelayMs(options.backdropMs, openMs * 2, 0);
    scene.tweens.add({
      targets: modal.overlay,
      alpha: options.backdropAlpha === void 0 ? modalTheme.backdropAlpha === void 0 ? 0.58 : modalTheme.backdropAlpha : options.backdropAlpha,
      duration: backdropMs,
      ease: "Expo.Out"
    });
    scene.tweens.add({
      targets: modal.container,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      y: modal.centerY,
      duration: openMs,
      ease: options.openEase || "Expo.Out",
      onComplete: () => {
        modal.ready = true;
      }
    });
    return modal;
  }

  // phaser4-facade-runtime:src/core/render-resolution.js
  function resolveRenderResolution(cfg, root) {
    const max = Math.max(1, numberOr(cfg.maxRenderResolution, 3));
    if (cfg.renderResolution === "auto") {
      return clamp(numberOr(root.devicePixelRatio, 1), 1, max);
    }
    return clamp(numberOr(cfg.renderResolution, 1), 1, max);
  }
  function cssSize(values) {
    for (const value of values) {
      const numeric = Number(value);
      if (Number.isFinite(numeric) && numeric > 0) return Math.max(1, Math.round(numeric));
    }
    return 1;
  }
  function dimensionMatches(target, key, expected) {
    if (!target || typeof target !== "object" && typeof target !== "function" || !(key in target)) return true;
    return Number(target[key]) === expected;
  }
  function sizeMatches(target, width, height) {
    return dimensionMatches(target, "width", width) && dimensionMatches(target, "height", height);
  }
  function displayScaleMatches(target, resolution) {
    return dimensionMatches(target, "x", resolution) && dimensionMatches(target, "y", resolution);
  }
  function rendererMatches(scene, width, height) {
    return dimensionMatches(scene.renderer, "width", width) && dimensionMatches(scene.renderer, "height", height);
  }
  function syncRenderResolution(scene, state, cfg, root, source = "layout") {
    state.render = state.render || {};
    const renderState = state.render;
    const diagnostics = renderState.resizeDiagnostics || {
      events: 0,
      applied: 0,
      reentrySkips: 0,
      last: null,
      lastSignature: null
    };
    renderState.resizeDiagnostics = diagnostics;
    diagnostics.events += 1;
    if (renderState.resizeInProgress) {
      diagnostics.reentrySkips += 1;
      diagnostics.last = {
        source,
        changed: false,
        reentrant: true
      };
      return renderState;
    }
    renderState.resizeInProgress = true;
    const scale = scene.scale;
    const canvas = scale?.canvas || scene.game?.canvas;
    const parentSize = scale?.parentSize || {};
    const canvasRect = canvas?.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    try {
      const cssWidth = cssSize([
        parentSize.width,
        canvasRect?.width,
        root.innerWidth,
        scale?.width,
        cfg.width
      ]);
      const cssHeight = cssSize([
        parentSize.height,
        canvasRect?.height,
        root.innerHeight,
        scale?.height,
        cfg.height
      ]);
      const resolution = resolveRenderResolution(cfg, root);
      const width = Math.max(1, Math.round(cssWidth * resolution));
      const height = Math.max(1, Math.round(cssHeight * resolution));
      renderState.cssWidth = cssWidth;
      renderState.cssHeight = cssHeight;
      renderState.resolution = resolution;
      renderState.width = width;
      renderState.height = height;
      if (!canvas) {
        diagnostics.last = { source, changed: false, reason: "canvas-unavailable" };
        return renderState;
      }
      const styleWidth = `${cssWidth}px`;
      const styleHeight = `${cssHeight}px`;
      const imageRendering = cfg.renderQuality === "pixel-art" || cfg.pixelArt ? "pixelated" : "auto";
      const signature = [cssWidth, cssHeight, resolution, width, height, imageRendering].join(":");
      const shouldResize = diagnostics.lastSignature !== signature || canvas.width !== width || canvas.height !== height || canvas.style.width !== styleWidth || canvas.style.height !== styleHeight || canvas.style.marginLeft !== "0px" || canvas.style.marginTop !== "0px" || canvas.style.imageRendering !== imageRendering || !sizeMatches(scale?.gameSize, cssWidth, cssHeight) || !sizeMatches(scale?.baseSize, width, height) || !sizeMatches(scale?.displaySize, cssWidth, cssHeight) || !displayScaleMatches(scale?.displayScale, resolution) || !rendererMatches(scene, width, height);
      if (!shouldResize) {
        diagnostics.last = { source, changed: false, signature };
        return renderState;
      }
      canvas.style.imageRendering = imageRendering;
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = styleWidth;
      canvas.style.height = styleHeight;
      canvas.style.marginLeft = "0px";
      canvas.style.marginTop = "0px";
      if (scale?.gameSize?.setSize) scale.gameSize.setSize(cssWidth, cssHeight);
      if (scale?.baseSize?.setSize) scale.baseSize.setSize(width, height);
      if (scale?.displaySize?.setSize) scale.displaySize.setSize(cssWidth, cssHeight);
      if (typeof scale?.updateBounds === "function") scale.updateBounds();
      if (scale?.displayScale?.set) scale.displayScale.set(resolution, resolution);
      if (scene.renderer && typeof scene.renderer.resize === "function") scene.renderer.resize(width, height);
      diagnostics.applied += 1;
      diagnostics.lastSignature = signature;
      diagnostics.last = {
        source,
        changed: true,
        cssWidth,
        cssHeight,
        width,
        height,
        resolution,
        signature
      };
      return renderState;
    } finally {
      renderState.resizeInProgress = false;
    }
  }

  // phaser4-facade-runtime:src/core/pools.js
  function readTextureIdentity(scene, key) {
    const textures = scene?.textures;
    if (!textures || typeof textures.get !== "function") return { known: false, value: null };
    try {
      return { known: true, value: textures.get(key) };
    } catch {
      return { known: false, value: null };
    }
  }
  function resetRuntimeTextItem(item) {
    if (typeof item.setPosition === "function") item.setPosition(0, 0);
    if (typeof item.setOrigin === "function") item.setOrigin(0, 0);
    if (typeof item.setAlpha === "function") item.setAlpha(1);
    if (typeof item.setAngle === "function") item.setAngle(0);
    else if (typeof item.setRotation === "function") item.setRotation(0);
    if (typeof item.setScale === "function") item.setScale(1, 1);
    if (typeof item.setBlendMode === "function") item.setBlendMode(0);
    if (typeof item.clearMask === "function") item.clearMask(true);
    if (typeof item.setCrop === "function") {
      try {
        item.setCrop();
      } catch {
      }
    }
  }
  function makeTextPool(scene, parent, state = null) {
    return {
      /** @type {any[]} */
      items: [],
      cursor: 0,
      begin() {
        this.cursor = 0;
        for (const item of this.items) item.setVisible(false);
      },
      take() {
        let item = this.items[this.cursor];
        if (!item) {
          item = scene.add.text(0, 0, "", {
            fontFamily: "sans-serif",
            fontSize: "24px",
            color: "#ffffff"
          });
          parent.add(item);
          this.items.push(item);
          countRuntimePerf(state, "textObjectsAllocated");
        } else {
          countRuntimePerf(state, "textObjectsReused");
        }
        resetRuntimeTextItem(item);
        this.cursor += 1;
        item.setVisible(true);
        return item;
      }
    };
  }
  function makeSpritePool(scene, parent, state = null) {
    return {
      /** @type {any[]} */
      items: [],
      cursor: 0,
      begin() {
        this.cursor = 0;
        for (const item of this.items) item.setVisible(false);
      },
      /**
       * @param {string} key
       * @param {string | number | undefined | null} frame
       */
      take(key, frame) {
        const normalizedFrame = frame === void 0 ? null : frame;
        const textureIdentity = readTextureIdentity(scene, key);
        let item = this.items[this.cursor];
        if (!item) {
          item = scene.add.sprite(0, 0, key, normalizedFrame);
          parent.add(item);
          this.items.push(item);
          item.__gmRuntimeTextureKey = key;
          item.__gmRuntimeFrame = normalizedFrame;
          item.__gmRuntimeTextureIdentity = textureIdentity.value;
        } else if (item.__gmRuntimeTextureKey !== key || item.__gmRuntimeFrame !== normalizedFrame) {
          item.setTexture(key, normalizedFrame);
          item.__gmRuntimeTextureKey = key;
          item.__gmRuntimeFrame = normalizedFrame;
          item.__gmRuntimeTextureIdentity = textureIdentity.value;
        } else if (textureIdentity.known && textureIdentity.value && item.__gmRuntimeTextureIdentity !== textureIdentity.value) {
          item.setTexture(key, normalizedFrame);
          item.__gmRuntimeTextureIdentity = textureIdentity.value;
        }
        if (typeof item.setOrigin === "function") item.setOrigin(0.5, 0.5);
        if (typeof item.setFlip === "function") item.setFlip(false, false);
        else {
          if (typeof item.setFlipX === "function") item.setFlipX(false);
          if (typeof item.setFlipY === "function") item.setFlipY(false);
        }
        if (typeof item.clearTint === "function") item.clearTint();
        if (typeof item.setAlpha === "function") item.setAlpha(1);
        if (typeof item.setAngle === "function") item.setAngle(0);
        else if (typeof item.setRotation === "function") item.setRotation(0);
        if (typeof item.setScale === "function") item.setScale(1, 1);
        if (typeof item.setBlendMode === "function") item.setBlendMode(0);
        if (typeof item.clearMask === "function") item.clearMask(true);
        if (typeof item.setCrop === "function") {
          try {
            item.setCrop();
          } catch {
          }
        }
        if (item.filters && typeof item.filters.clear === "function") {
          try {
            item.filters.clear();
          } catch {
          }
        }
        this.cursor += 1;
        item.setVisible(true);
        countRuntimePerf(state, "sprites");
        return item;
      }
    };
  }

  // phaser4-facade-runtime:src/core/render-layers.js
  function createWorldLayerManager(scene, state) {
    let nextCreationIndex = 0;
    function sortWorldLayers() {
      const children = Array.isArray(state.world?.list) ? state.world.list : Array.isArray(state.world?.children) ? state.world.children : null;
      if (!children) return;
      const managed = Array.from(state.worldLayers.values()).sort((left, right) => left.depth - right.depth || left.creationIndex - right.creationIndex);
      const managedContainers = new Set(managed.map((layer) => layer.container));
      let nextManagedIndex = 0;
      for (let index = 0; index < children.length; index += 1) {
        if (managedContainers.has(children[index])) {
          children[index] = managed[nextManagedIndex].container;
          nextManagedIndex += 1;
        }
      }
    }
    function ensure(name, depth) {
      const layerName = String(name || "world");
      let layer = state.worldLayers.get(layerName);
      if (!layer) {
        const container = scene.add.container(0, 0);
        container.setDepth(Number.isFinite(depth) ? depth : 0);
        const gfx = scene.add.graphics();
        container.add(gfx);
        layer = {
          name: layerName,
          depth: Number.isFinite(depth) ? depth : 0,
          creationIndex: nextCreationIndex,
          container,
          gfx,
          text: makeTextPool(scene, container, state),
          sprites: makeSpritePool(scene, container, state)
        };
        state.world.add(container);
        state.worldLayers.set(layerName, layer);
        nextCreationIndex += 1;
        sortWorldLayers();
      } else if (Number.isFinite(depth) && layer.depth !== depth) {
        layer.depth = depth;
        layer.container.setDepth(depth);
        sortWorldLayers();
      }
      return layer;
    }
    function select(name, depth) {
      const layer = ensure(name, depth);
      state.activeWorldLayer = layer.name;
      state.activeWorldContainer = layer.container;
      state.worldGfx = layer.gfx;
      state.worldText = layer.text;
      state.worldSprites = layer.sprites;
      return layer;
    }
    function beginFrame() {
      for (const layer of state.worldLayers.values()) {
        layer.gfx.clear();
        layer.text.begin();
        layer.sprites.begin();
      }
    }
    function publishTextDiagnostics() {
      state.worldText = {
        items: Array.from(state.worldLayers.values()).flatMap((layer) => layer.text.items || [])
      };
    }
    return { beginFrame, ensure, publishTextDiagnostics, select };
  }

  // phaser4-facade-runtime:src/core/screen-layers.js
  var DEFAULT_SCREEN_LAYERS = {
    hud: 0,
    controls: 100,
    overlay: 200,
    modal: 300,
    fade: 400,
    debug: 500
  };
  function createScreenLayerManager(scene, state) {
    function ensure(name, depth) {
      if (!state.screen) throw new Error("GM.gui.layer is unavailable before the runtime is mounted.");
      const layerName = String(name || "hud").trim().toLowerCase();
      if (!layerName) throw new TypeError("GM.gui.layer requires a non-empty layer name.");
      let layer = state.screenLayers.get(layerName);
      if (!layer) {
        const defaultDepth = (
          /** @type {Record<string, number | undefined>} */
          DEFAULT_SCREEN_LAYERS[layerName]
        );
        const layerDepth = Number.isFinite(depth) ? Number(depth) : Number.isFinite(defaultDepth) ? defaultDepth : state.screenLayers.size * 10;
        const container = scene.add.container(0, 0);
        container.setDepth(layerDepth);
        const gfx = scene.add.graphics();
        container.add(gfx);
        layer = {
          name: layerName,
          depth: layerDepth,
          container,
          gfx,
          text: makeTextPool(scene, container, state),
          sprites: makeSpritePool(scene, container, state)
        };
        state.screen.add(container);
        state.screenLayers.set(layerName, layer);
      } else if (Number.isFinite(depth) && layer.depth !== Number(depth)) {
        layer.depth = Number(depth);
        layer.container.setDepth(layer.depth);
      }
      return layer;
    }
    function select(name) {
      const layer = ensure(name);
      state.activeScreenLayer = layer.name;
      state.screenGfx = layer.gfx;
      state.screenText = layer.text;
      state.screenSprites = layer.sprites;
      return layer;
    }
    function beginFrame() {
      for (const layer of state.screenLayers.values()) {
        layer.gfx.clear();
        layer.text.begin();
        layer.sprites.begin();
      }
      select("hud");
    }
    function publishTextDiagnostics() {
      state.screenTextDiagnostics = Array.from(state.screenLayers.values()).flatMap((layer) => layer.text.items || []);
    }
    return {
      beginFrame,
      ensure,
      publishTextDiagnostics,
      select
    };
  }

  // phaser4-facade-runtime:src/core/ui-toolkit.js
  var DEFAULT_UI_THEME = {
    panel: {
      texture: "gm_panel_blue",
      size: 128,
      inset: 7,
      radius: 15,
      fillTop: "#305f92",
      fillBottom: "#183454",
      stroke: "#76b8f3",
      strokeWidth: 3,
      innerStroke: "rgba(255,255,255,0.55)",
      innerStrokeWidth: 1,
      shadow: "rgba(0, 0, 0, 0.45)",
      shadowBlur: 10,
      shadowOffsetY: 4,
      fallbackFill: "#24466f",
      fallbackStroke: "#76b8f3",
      slice: 18
    },
    button: {
      texture: "gm_button_gold",
      size: 128,
      inset: 7,
      radius: 16,
      fillTop: "#ffd56b",
      fillBottom: "#c77a22",
      stroke: "#fff2a8",
      strokeWidth: 3,
      innerStroke: "#7a3f17",
      innerStrokeWidth: 2,
      textColor: "#3a210d",
      hoverTint: "#fff0ba",
      downTint: "#ffd071",
      slice: 18
    },
    modal: {
      titleFont: "sans-serif",
      titleSize: 34,
      titleColor: "#ffffff",
      messageFont: "sans-serif",
      messageSize: 24,
      messageColor: "#eaf5ff",
      okText: "OK",
      backdropAlpha: 0.58
    }
  };
  function clonePlain(value) {
    if (!value || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.slice();
    const out = {};
    const objectValue = (
      /** @type {PlainObject} */
      value
    );
    for (const key of Object.keys(objectValue)) out[key] = clonePlain(objectValue[key]);
    return out;
  }
  function mergeTheme(base, override) {
    const out = clonePlain(base);
    if (!override || typeof override !== "object") return out;
    const overrideObject = (
      /** @type {PlainObject} */
      override
    );
    for (const key of Object.keys(overrideObject)) {
      if (overrideObject[key] && typeof overrideObject[key] === "object" && !Array.isArray(overrideObject[key])) {
        out[key] = mergeTheme(out[key] || {}, overrideObject[key]);
      } else {
        out[key] = overrideObject[key];
      }
    }
    return out;
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
  function drawGeneratedPanel(ctx, w, h, style) {
    const inset = style.inset === void 0 ? 7 : style.inset;
    const radius = style.radius === void 0 ? 15 : style.radius;
    ctx.clearRect(0, 0, w, h);
    ctx.shadowColor = style.shadow || "transparent";
    ctx.shadowBlur = style.shadowBlur || 0;
    ctx.shadowOffsetY = style.shadowOffsetY || 0;
    roundRectPath(ctx, inset, inset, w - inset * 2, h - inset * 2, radius);
    const fill = ctx.createLinearGradient(0, inset, 0, h - inset);
    fill.addColorStop(0, style.fillTop || "#305f92");
    fill.addColorStop(1, style.fillBottom || style.fillTop || "#183454");
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = style.strokeWidth === void 0 ? 3 : style.strokeWidth;
    ctx.strokeStyle = style.stroke || "#76b8f3";
    ctx.stroke();
    if (style.innerStroke) {
      ctx.lineWidth = style.innerStrokeWidth === void 0 ? 1 : style.innerStrokeWidth;
      ctx.strokeStyle = style.innerStroke;
      roundRectPath(ctx, inset + 5, inset + 5, w - (inset + 5) * 2, h - (inset + 5) * 2, Math.max(1, radius - 5));
      ctx.stroke();
    }
  }
  function drawGeneratedButton(ctx, w, h, style) {
    drawGeneratedPanel(ctx, w, h, Object.assign({
      shadow: "transparent",
      shadowBlur: 0,
      shadowOffsetY: 0,
      fillTop: "#ffd56b",
      fillBottom: "#c77a22",
      stroke: "#fff2a8",
      innerStroke: "#7a3f17",
      innerStrokeWidth: 2,
      radius: 16
    }, style || {}));
  }
  function createUiToolkit() {
    const generatedUiCanvases = /* @__PURE__ */ Object.create(null);
    let uiTheme = mergeTheme(DEFAULT_UI_THEME, {});
    function addCanvasTexture2(scene, key, width, height, draw, force) {
      if (scene.textures.exists(key)) {
        if (!force) return;
        if (typeof scene.textures.remove === "function") scene.textures.remove(key);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("GM UI toolkit requires a 2D canvas context.");
      draw(ctx, width, height);
      generatedUiCanvases[key] = canvas;
      scene.textures.addCanvas(key, canvas);
    }
    function ensureTextures(scene, force) {
      const panel = uiTheme.panel || DEFAULT_UI_THEME.panel;
      const button = uiTheme.button || DEFAULT_UI_THEME.button;
      addCanvasTexture2(scene, panel.texture || "gm_panel_blue", panel.size || 128, panel.size || 128, (ctx, w, h) => {
        drawGeneratedPanel(ctx, w, h, panel);
      }, force);
      addCanvasTexture2(scene, button.texture || "gm_button_gold", button.size || 128, button.size || 128, (ctx, w, h) => {
        drawGeneratedButton(ctx, w, h, button);
      }, force);
    }
    function exportTextures() {
      return Object.keys(generatedUiCanvases).map((key) => {
        const canvas = generatedUiCanvases[key];
        return {
          key,
          width: canvas.width,
          height: canvas.height,
          mime: "image/png",
          dataUrl: canvas.toDataURL("image/png")
        };
      });
    }
    function downloadTextures(prefix) {
      const files = exportTextures();
      const namePrefix = prefix || "gm-ui";
      for (const file of files) {
        const link = document.createElement("a");
        link.href = file.dataUrl;
        link.download = `${namePrefix}-${file.key}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      return files;
    }
    function createNineSliceObject(scene, x, y, w, h, options) {
      options = options || {};
      ensureTextures(scene);
      const panel = uiTheme.panel || DEFAULT_UI_THEME.panel;
      const texture = options.texture || panel.texture || "gm_panel_blue";
      const frame = options.frame === void 0 ? null : options.frame;
      const left = options.left === void 0 ? panel.slice || 18 : options.left;
      const right = options.right === void 0 ? left : options.right;
      const top = options.top === void 0 ? panel.slice || 18 : options.top;
      const bottom = options.bottom === void 0 ? top : options.bottom;
      const tileX = !!options.tileX;
      const tileY = !!options.tileY;
      if (scene.add.nineslice) {
        return scene.add.nineslice(x, y, texture, frame, w, h, left, right, top, bottom, tileX, tileY);
      }
      const fallback = scene.add.rectangle(x, y, w, h, toColor(options.fill, panel.fallbackFill), 1);
      fallback.setStrokeStyle(3, toColor(options.stroke, panel.fallbackStroke), 1);
      return fallback;
    }
    function createButton(scene, label, x, y, w, h, onPress, options) {
      options = options || {};
      const container = scene.add.container(x, y);
      const hoverScale = options.hoverScale === void 0 ? 1.035 : options.hoverScale;
      const downScale = options.downScale === void 0 ? 0.965 : options.downScale;
      const normalTint = options.tint === void 0 ? null : toColor(options.tint);
      const buttonTheme = uiTheme.button || DEFAULT_UI_THEME.button;
      const hoverTint = options.hoverTint === void 0 ? toColor(buttonTheme.hoverTint, 16773306) : toColor(options.hoverTint);
      const downTint = options.downTint === void 0 ? toColor(buttonTheme.downTint, 16765041) : toColor(options.downTint);
      const back = createNineSliceObject(scene, 0, 0, w, h, {
        texture: options.texture || buttonTheme.texture || "gm_button_gold",
        left: options.left === void 0 ? buttonTheme.slice || 18 : options.left,
        right: options.right === void 0 ? buttonTheme.slice || 18 : options.right,
        top: options.top === void 0 ? buttonTheme.slice || 18 : options.top,
        bottom: options.bottom === void 0 ? buttonTheme.slice || 18 : options.bottom
      });
      const text = scene.add.text(0, 0, label, {
        fontFamily: options.font || "sans-serif",
        fontSize: (options.size || 28) + "px",
        fontStyle: "bold",
        color: options.color || buttonTheme.textColor || "#3a210d",
        align: "center",
        resolution: options.resolution || 1
      }).setOrigin(0.5);
      const hitZone = scene.add.zone(0, 0, w, h).setOrigin(0.5);
      let activePointerId = null;
      container.add([back, text, hitZone]);
      container.setSize(w, h);
      container.__gmLayout = (nextWidth, nextHeight, nextTextSize) => {
        const width = Math.max(1, Number(nextWidth) || 1);
        const height = Math.max(1, Number(nextHeight) || 1);
        container.setSize(width, height);
        if (typeof back.setSize === "function") back.setSize(width, height);
        else if (typeof back.setDisplaySize === "function") back.setDisplaySize(width, height);
        if (typeof hitZone.setSize === "function") hitZone.setSize(width, height);
        if (Number.isFinite(Number(nextTextSize)) && typeof text.setFontSize === "function") {
          text.setFontSize(`${Number(nextTextSize)}px`);
        }
        return container;
      };
      hitZone.setInteractive();
      hitZone.input.cursor = "pointer";
      const setButtonTint = (value) => {
        if (!back || typeof back.setTint !== "function") return;
        if (value === null && typeof back.clearTint === "function") {
          back.clearTint();
        } else if (value !== null) {
          back.setTint(value);
        }
      };
      const tweenButton = (scale, tint, duration, ease) => {
        setButtonTint(tint);
        scene.tweens.killTweensOf(container);
        scene.tweens.add({ targets: container, scaleX: scale, scaleY: scale, duration, ease });
      };
      setButtonTint(normalTint);
      const onPointerOver = (pointer, localX, localY, event) => {
        consumeInputEvent(pointer, event);
        tweenButton(hoverScale, hoverTint, 85, "Quad.Out");
      };
      const onPointerDown = (pointer, localX, localY, event) => {
        consumeInputEvent(pointer, event);
        const pointerId2 = pointerGateKey(pointer);
        if (activePointerId !== null && activePointerId !== pointerId2) return;
        activePointerId = pointerId2;
        if (typeof options.onPointerDown === "function") options.onPointerDown(pointer);
        tweenButton(downScale, downTint, 70, "Quad.Out");
      };
      const onPointerUp = (pointer, localX, localY, event) => {
        consumeInputEvent(pointer, event);
        if (
          /** @type {{ wasCanceled?: boolean }} */
          pointer?.wasCanceled
        ) {
          onPointerOut(pointer, localX, localY, event);
          return;
        }
        const samePointer = activePointerId !== null && activePointerId === pointerGateKey(pointer);
        if (!samePointer) return;
        activePointerId = null;
        if (typeof options.onPointerUp === "function") options.onPointerUp(pointer);
        tweenButton(hoverScale, hoverTint, 90, "Back.Out");
        if (typeof onPress === "function") onPress(pointer);
      };
      const onPointerOut = (pointer, localX, localY, event) => {
        consumeInputEvent(pointer, event);
        activePointerId = null;
        if (typeof options.onPointerCancel === "function") options.onPointerCancel(pointer);
        tweenButton(1, normalTint, 90, "Back.Out");
      };
      hitZone.on("pointerover", onPointerOver);
      hitZone.on("pointerdown", onPointerDown);
      hitZone.on("pointerup", onPointerUp);
      hitZone.on("pointerout", onPointerOut);
      hitZone.on("pointercancel", onPointerOut);
      hitZone.on("pointerupoutside", onPointerOut);
      return container;
    }
    return {
      createButton,
      createNineSliceObject,
      downloadTextures,
      ensureTextures,
      exportTextures,
      getModalTheme() {
        return uiTheme.modal || DEFAULT_UI_THEME.modal;
      },
      getTheme() {
        return clonePlain(uiTheme);
      },
      /** @param {unknown} theme */
      setTheme(theme) {
        uiTheme = mergeTheme(uiTheme, theme || {});
        return uiTheme;
      }
    };
  }

  // phaser4-facade-runtime:src/core/assets.js
  var RESERVED_FRAME_NAMES = /* @__PURE__ */ new Set([
    "hasOwnProperty",
    "constructor",
    "__proto__",
    "prototype",
    "toString",
    "valueOf",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "toLocaleString"
  ]);
  function normalizeTextureKey(key) {
    const text = String(key || "").trim();
    if (!text) throw new TypeError("GM.asset requires a non-empty texture key.");
    if (RESERVED_FRAME_NAMES.has(text)) {
      throw new TypeError(`GM.asset rejects reserved texture key: ${text}`);
    }
    return text;
  }
  function normalizeFrameName(name) {
    const text = String(name ?? "").trim();
    if (!text) throw new TypeError("GM.asset frame name must be a non-empty string.");
    if (RESERVED_FRAME_NAMES.has(text)) {
      throw new TypeError(`GM.asset rejects reserved frame name: ${text}`);
    }
    return text;
  }
  function requireFiniteNumber(value, label) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) throw new TypeError(`GM.asset ${label} must be a finite number.`);
    return numeric;
  }
  function requireNonNegativeInt(value, label) {
    const numeric = requireFiniteNumber(value, label);
    if (!Number.isInteger(numeric) || numeric < 0) {
      throw new TypeError(`GM.asset ${label} must be a non-negative integer.`);
    }
    return numeric;
  }
  function normalizeAtlasFrames(frames) {
    const entries = [];
    if (frames instanceof Map) {
      for (const [name, value] of frames.entries()) entries.push([String(name), value]);
    } else if (Array.isArray(frames)) {
      for (const item of frames) {
        if (Array.isArray(item)) {
          if (item.length < 2) {
            throw new TypeError("GM.asset.addAtlas frame tuple entries require [name, frame].");
          }
          entries.push([String(item[0]), item[1]]);
          continue;
        }
        if (!item || typeof item !== "object") {
          throw new TypeError("GM.asset.addAtlas frame array entries must be objects.");
        }
        const row = item;
        const name = row.name ?? row.filename ?? row.key ?? row.frame;
        if (name === void 0 || name === null) {
          throw new TypeError("GM.asset.addAtlas frame array entries require name/filename/key.");
        }
        entries.push([String(name), row]);
      }
    } else if (frames && typeof frames === "object") {
      for (const [name, value] of Object.entries(frames)) entries.push([name, value]);
    } else {
      throw new TypeError("GM.asset.addAtlas frames must be an object, Map, or array.");
    }
    const safe = {};
    const seen = /* @__PURE__ */ new Set();
    for (const [rawName, rawValue] of entries) {
      const name = normalizeFrameName(rawName);
      if (seen.has(name)) throw new TypeError(`GM.asset.addAtlas duplicate frame: ${name}`);
      seen.add(name);
      const source = rawValue && typeof rawValue === "object" ? rawValue : {};
      const frame = source.frame && typeof source.frame === "object" ? source.frame : source;
      const x = requireNonNegativeInt(frame.x ?? source.x, `frame ${name}.x`);
      const y = requireNonNegativeInt(frame.y ?? source.y, `frame ${name}.y`);
      const w = requireNonNegativeInt(frame.w ?? frame.width ?? source.w ?? source.width, `frame ${name}.w`);
      const h = requireNonNegativeInt(frame.h ?? frame.height ?? source.h ?? source.height, `frame ${name}.h`);
      if (w <= 0 || h <= 0) throw new TypeError(`GM.asset.addAtlas frame ${name} requires positive size.`);
      const normalized = {
        frame: { x, y, w, h }
      };
      if (source.rotated === true) normalized.rotated = true;
      if (source.trimmed === true || source.spriteSourceSize || source.sourceSize) {
        normalized.trimmed = true;
        const ss = source.spriteSourceSize || {};
        normalized.spriteSourceSize = {
          x: requireNonNegativeInt(ss.x ?? 0, `frame ${name}.spriteSourceSize.x`),
          y: requireNonNegativeInt(ss.y ?? 0, `frame ${name}.spriteSourceSize.y`),
          w: requireNonNegativeInt(ss.w ?? ss.width ?? w, `frame ${name}.spriteSourceSize.w`),
          h: requireNonNegativeInt(ss.h ?? ss.height ?? h, `frame ${name}.spriteSourceSize.h`)
        };
        const src = source.sourceSize || {};
        normalized.sourceSize = {
          w: requireNonNegativeInt(src.w ?? src.width ?? w, `frame ${name}.sourceSize.w`),
          h: requireNonNegativeInt(src.h ?? src.height ?? h, `frame ${name}.sourceSize.h`)
        };
      }
      if (source.pivot && typeof source.pivot === "object") {
        normalized.pivot = {
          x: requireFiniteNumber(source.pivot.x ?? 0, `frame ${name}.pivot.x`),
          y: requireFiniteNumber(source.pivot.y ?? 0, `frame ${name}.pivot.y`)
        };
      }
      if (source.anchor && typeof source.anchor === "object") {
        normalized.anchor = {
          x: requireFiniteNumber(source.anchor.x ?? 0, `frame ${name}.anchor.x`),
          y: requireFiniteNumber(source.anchor.y ?? 0, `frame ${name}.anchor.y`)
        };
      }
      if (source.meta && typeof source.meta === "object" && !Array.isArray(source.meta)) {
        normalized.meta = source.meta;
      }
      safe[name] = normalized;
    }
    if (Object.keys(safe).length === 0) {
      throw new TypeError("GM.asset.addAtlas requires at least one frame.");
    }
    return safe;
  }
  function requireTextures(scene) {
    if (!scene || !scene.textures) {
      throw new Error("GM.asset requires an active Phaser scene with a texture manager.");
    }
    return scene.textures;
  }
  function removeRegisteredTexture(textures, key) {
    if (typeof textures.removeKey !== "function") {
      throw new Error("GM.asset replacement requires textures.removeKey.");
    }
    textures.removeKey(key);
  }
  function prepareReplacement(textures, key, replace) {
    if (!textures.exists(key)) return null;
    if (!replace) {
      throw new Error(`GM.asset texture already exists: ${key}. Pass { replace: true } to overwrite.`);
    }
    if (!textures.list || typeof textures.removeKey !== "function") {
      throw new Error(`GM.asset cannot safely replace texture: ${key}`);
    }
    const previous = textures.list[key];
    if (!previous) throw new Error(`GM.asset cannot resolve existing texture: ${key}`);
    return previous;
  }
  function rejectAliasedReplacement(previous, source, key) {
    const previousSource = previous?.source?.[0]?.image || previous?.source?.[0]?.source;
    if (previous && source && previousSource === source) {
      throw new Error(`GM.asset replacement source aliases existing texture: ${key}`);
    }
  }
  function registerTextureTransactionally(textures, key, previous, register) {
    if (previous) removeRegisteredTexture(textures, key);
    const owned = /* @__PURE__ */ new Set();
    let commitStarted = false;
    try {
      const texture = register();
      if (texture) owned.add(texture);
      if (textures.list?.[key]) owned.add(textures.list[key]);
      if (!texture) throw new Error(`Texture registration failed: ${key}`);
      const registered = textures.list ? textures.list[key] === texture : typeof textures.exists === "function" && textures.exists(key);
      if (!registered) {
        throw new Error(`Texture was not registered: ${key}`);
      }
      if (previous && previous !== texture && typeof previous.destroy === "function") {
        commitStarted = true;
        previous.destroy();
      }
      return texture;
    } catch (error) {
      if (commitStarted) {
        throw error;
      }
      const registered = textures.list?.[key];
      if (registered && registered !== previous) owned.add(registered);
      if (textures.list && Object.prototype.hasOwnProperty.call(textures.list, key) && textures.list[key] !== previous) {
        try {
          removeRegisteredTexture(textures, key);
        } catch {
        }
      } else if (!previous && !textures.list && textures.exists(key) && typeof textures.remove === "function") {
        try {
          textures.remove(key);
        } catch {
        }
      }
      for (const texture of owned) {
        if (texture !== previous && texture && typeof texture.destroy === "function") {
          try {
            texture.destroy();
          } catch {
          }
        }
      }
      if (previous) textures.list[key] = previous;
      throw error;
    }
  }
  function validateAtlasBounds(source, safeFrames) {
    const width = requireNonNegativeInt(source.width, "atlas source width");
    const height = requireNonNegativeInt(source.height, "atlas source height");
    if (width <= 0 || height <= 0) throw new TypeError("GM.asset.addAtlas source needs positive dimensions.");
    for (const [name, frame] of Object.entries(safeFrames)) {
      const { x, y, w, h } = frame.frame;
      if (x + w > width || y + h > height) {
        throw new RangeError(`GM.asset.addAtlas frame ${name} is outside source bounds.`);
      }
    }
  }
  function rgbaToCanvas(width, height, rgba, label) {
    const w = requireNonNegativeInt(width, `${label} width`);
    const h = requireNonNegativeInt(height, `${label} height`);
    if (w <= 0 || h <= 0) throw new TypeError(`GM.asset.${label} requires positive width and height.`);
    const expected = w * h * 4;
    const source = rgba && typeof rgba === "object" && "buffer" in /** @type {any} */
    rgba ? new Uint8ClampedArray(
      /** @type {ArrayBufferView} */
      rgba.buffer,
      /** @type {ArrayBufferView} */
      rgba.byteOffset,
      /** @type {ArrayBufferView} */
      rgba.byteLength
    ) : new Uint8ClampedArray(
      /** @type {ArrayLike<number>} */
      rgba
    );
    if (source.length < expected) {
      throw new TypeError(`GM.asset.${label} expected at least ${expected} bytes, got ${source.length}.`);
    }
    if (typeof document === "undefined" || typeof document.createElement !== "function") {
      throw new Error(`GM.asset.${label} requires a document canvas factory.`);
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(`GM.asset.${label} could not create a 2d canvas context.`);
    const imageBytes = new Uint8ClampedArray(expected);
    imageBytes.set(source.subarray(0, expected));
    const imageData = new ImageData(imageBytes, w, h);
    ctx.putImageData(imageData, 0, 0);
    return canvas;
  }
  function addCanvasTexture(scene, key, canvas, options = {}) {
    const textureKey = normalizeTextureKey(key);
    const textures = requireTextures(scene);
    if (!canvas || typeof canvas !== "object") {
      throw new TypeError("GM.asset.addCanvas requires a canvas.");
    }
    if (typeof textures.addCanvas !== "function") {
      throw new Error("Phaser textures.addCanvas is unavailable.");
    }
    const width = requireNonNegativeInt(canvas.width, "canvas width");
    const height = requireNonNegativeInt(canvas.height, "canvas height");
    if (width <= 0 || height <= 0) throw new TypeError("GM.asset.addCanvas requires positive width and height.");
    const previous = prepareReplacement(textures, textureKey, options.replace === true);
    const texture = registerTextureTransactionally(textures, textureKey, previous, () => textures.addCanvas(textureKey, canvas));
    return {
      key: textureKey,
      texture,
      width,
      height,
      frames: ["__BASE"]
    };
  }
  function addRgbaTexture(scene, key, width, height, rgba, options = {}) {
    const canvas = rgbaToCanvas(width, height, rgba, "addRgba");
    return addCanvasTexture(scene, key, canvas, options);
  }
  function addAtlasTexture(scene, key, source, frames, options = {}) {
    const textureKey = normalizeTextureKey(key);
    const textures = requireTextures(scene);
    const safeFrames = normalizeAtlasFrames(frames);
    let atlasSource = source;
    if (typeof source === "string") {
      if (!textures.exists(source)) {
        throw new Error(`GM.asset.addAtlas source texture not found: ${source}`);
      }
      const base = textures.get(source);
      const baseSource = base?.source?.[0]?.image || base?.source?.[0]?.source;
      if (!baseSource) {
        throw new Error(`GM.asset.addAtlas source texture has no image source: ${source}`);
      }
      atlasSource = baseSource;
    }
    if (atlasSource && typeof atlasSource === "object" && "rgba" in atlasSource) {
      const rgbaSource = (
        /** @type {{ width: number, height: number, rgba: ArrayLike<number> | ArrayBufferView }} */
        atlasSource
      );
      atlasSource = rgbaToCanvas(rgbaSource.width, rgbaSource.height, rgbaSource.rgba, "addAtlas");
    }
    if (!atlasSource || typeof atlasSource !== "object") {
      throw new TypeError("GM.asset.addAtlas source must be a canvas, RGBA source, or existing texture key.");
    }
    validateAtlasBounds(atlasSource, safeFrames);
    if (typeof textures.addAtlasJSONHash !== "function") {
      throw new Error("Phaser textures.addAtlasJSONHash is unavailable.");
    }
    const previous = prepareReplacement(textures, textureKey, options.replace === true);
    rejectAliasedReplacement(previous, atlasSource, textureKey);
    const frameMeta = {};
    for (const [name, frame] of Object.entries(safeFrames)) {
      frameMeta[name] = {
        width: frame.frame.w,
        height: frame.frame.h,
        sourceWidth: frame.sourceSize ? frame.sourceSize.w : frame.frame.w,
        sourceHeight: frame.sourceSize ? frame.sourceSize.h : frame.frame.h,
        pivot: frame.pivot || null,
        meta: frame.meta || null
      };
    }
    const texture = registerTextureTransactionally(textures, textureKey, previous, () => {
      const data = {
        frames: safeFrames,
        meta: { scale: "1" }
      };
      const registered = textures.addAtlasJSONHash(textureKey, atlasSource, data);
      if (!registered) throw new Error(`Phaser could not register atlas texture: ${textureKey}`);
      if (!registered.customData) registered.customData = {};
      registered.customData = Object.assign({}, registered.customData, { gmFrameMeta: frameMeta });
      return registered;
    });
    return {
      key: textureKey,
      texture,
      frames: Object.keys(safeFrames),
      frameCount: Object.keys(safeFrames).length,
      width: atlasSource.width,
      height: atlasSource.height,
      source: typeof source === "string" ? source : void 0
    };
  }
  function removeTexture(scene, key) {
    const textureKey = normalizeTextureKey(key);
    const textures = requireTextures(scene);
    if (!textures.exists(textureKey)) return false;
    if (typeof textures.remove === "function") textures.remove(textureKey);
    return true;
  }
  function textureExists(scene, key) {
    const textureKey = String(key || "").trim();
    if (!textureKey) return false;
    const textures = requireTextures(scene);
    return Boolean(textures.exists(textureKey));
  }
  function textureFrameExists(scene, key, frame) {
    if (!textureExists(scene, key)) return false;
    const textures = requireTextures(scene);
    const texture = textures.get(String(key).trim());
    if (!texture) return false;
    if (typeof texture.has === "function") return texture.has(frame);
    if (typeof texture.hasFrame === "function") return texture.hasFrame(frame);
    try {
      return Boolean(texture.get && texture.get(frame));
    } catch {
      return false;
    }
  }
  function getFrameNames(scene, key) {
    const textureKey = normalizeTextureKey(key);
    const textures = requireTextures(scene);
    if (!textures.exists(textureKey)) {
      throw new Error(`GM.asset.frameNames texture not found: ${textureKey}`);
    }
    const texture = textures.get(textureKey);
    const stored = texture?.customData?.gmFrameMeta;
    if (stored && typeof stored === "object") return Object.keys(stored);
    if (texture && typeof texture.getFrameNames === "function") {
      return texture.getFrameNames().filter((name) => name && name !== "__BASE");
    }
    return [];
  }
  function getFrameInfo(scene, key, frame) {
    const textureKey = normalizeTextureKey(key);
    const textures = requireTextures(scene);
    if (!textures.exists(textureKey)) {
      throw new Error(`GM.asset.frameInfo texture not found: ${textureKey}`);
    }
    const texture = textures.get(textureKey);
    const frameName = frame === void 0 || frame === null || frame === "" ? "__BASE" : String(frame);
    const stored = texture?.customData?.gmFrameMeta?.[frameName] || null;
    let phaserFrame = null;
    if (texture && typeof texture.get === "function") {
      try {
        phaserFrame = texture.get(frameName === "__BASE" ? texture.firstFrame || "__BASE" : frameName);
      } catch {
        phaserFrame = null;
      }
    }
    if (!stored && !phaserFrame) {
      throw new Error(`GM.asset.frameInfo frame not found: ${textureKey}:${frameName}`);
    }
    const width = Number(phaserFrame?.cutWidth ?? phaserFrame?.width ?? stored?.width ?? 0);
    const height = Number(phaserFrame?.cutHeight ?? phaserFrame?.height ?? stored?.height ?? 0);
    const sourceWidth = Number(phaserFrame?.sourceSize?.w ?? stored?.sourceWidth ?? width);
    const sourceHeight = Number(phaserFrame?.sourceSize?.h ?? stored?.sourceHeight ?? height);
    return {
      name: frameName,
      width,
      height,
      sourceWidth,
      sourceHeight,
      pivot: stored?.pivot || null,
      meta: stored?.meta || null
    };
  }
  function getFrameSize(scene, key, frame) {
    const info = getFrameInfo(scene, key, frame);
    return { width: info.width, height: info.height, sourceWidth: info.sourceWidth, sourceHeight: info.sourceHeight };
  }

  // phaser4-facade-runtime:src/core/virtual-stick.js
  function stickFiniteOr(value, fallback, label) {
    if (value === void 0 || value === null || value === "") return fallback;
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) throw new TypeError(`GM.input virtual stick ${label} must be finite.`);
    return numeric;
  }
  function stickPositiveOr(value, fallback, label) {
    const numeric = stickFiniteOr(value, fallback, label);
    if (numeric <= 0) throw new RangeError(`GM.input virtual stick ${label} must be positive.`);
    return numeric;
  }
  function stickPointerKey(pointerId2) {
    const key = String(pointerId2 ?? "").trim();
    if (!key) throw new TypeError("GM.input virtual stick pointer id must be non-empty.");
    return key;
  }
  function createVirtualStick(options = {}, pointerApi) {
    if (!pointerApi || typeof pointerApi.capturePointer !== "function" || typeof pointerApi.releasePointer !== "function") {
      throw new TypeError("GM.input virtual stick requires pointer capture callbacks.");
    }
    const mode = options.mode === "floating" ? "floating" : "fixed";
    const fixedOrigin = {
      x: stickFiniteOr(options.origin?.x, 0, "origin.x"),
      y: stickFiniteOr(options.origin?.y, 0, "origin.y")
    };
    const maxRadius = stickPositiveOr(options.maxRadius, 96, "maxRadius");
    const deadzone = Math.min(0.99, Math.max(0, stickFiniteOr(options.deadzone, 0.12, "deadzone")));
    const axis = options.axis === "horizontal" || options.axis === "vertical" ? options.axis : "both";
    const state = {
      active: false,
      pointerId: null,
      origin: { ...fixedOrigin },
      position: { ...fixedOrigin },
      vector: { x: 0, y: 0 },
      distance: 0,
      magnitude: 0,
      angle: 0
    };
    function clearVector() {
      state.position = { ...state.origin };
      state.vector = { x: 0, y: 0 };
      state.distance = 0;
      state.magnitude = 0;
      state.angle = 0;
    }
    function updateVector(x, y) {
      const rawDx = x - state.origin.x;
      const rawDy = y - state.origin.y;
      const dx = axis === "vertical" ? 0 : rawDx;
      const dy = axis === "horizontal" ? 0 : rawDy;
      const distance = Math.hypot(rawDx, rawDy);
      const axisDistance = Math.hypot(dx, dy);
      const normalizedDistance = Math.min(1, axisDistance / maxRadius);
      const magnitude = normalizedDistance <= deadzone ? 0 : (normalizedDistance - deadzone) / (1 - deadzone);
      const directionX = distance > 0 ? dx / distance : 0;
      const directionY = distance > 0 ? dy / distance : 0;
      state.position = { x, y };
      state.distance = distance;
      state.magnitude = magnitude;
      state.vector = {
        x: directionX * magnitude,
        y: directionY * magnitude
      };
      state.angle = magnitude > 0 ? Math.atan2(state.vector.y, state.vector.x) : 0;
    }
    function move(pointerId2, x, y) {
      const key = stickPointerKey(pointerId2);
      if (!state.active || state.pointerId !== key) return stick;
      updateVector(stickFiniteOr(x, 0, "x"), stickFiniteOr(y, 0, "y"));
      return stick;
    }
    const stick = {
      get active() {
        return state.active;
      },
      get pointerId() {
        return state.pointerId;
      },
      get mode() {
        return mode;
      },
      get axis() {
        return axis;
      },
      get origin() {
        return { ...state.origin };
      },
      get position() {
        return { ...state.position };
      },
      get vector() {
        return { ...state.vector };
      },
      get distance() {
        return state.distance;
      },
      get magnitude() {
        return state.magnitude;
      },
      get angle() {
        return state.angle;
      },
      /**
       * Update the fixed origin after a viewport/safe-area change.
       * @param {unknown} x
       * @param {unknown} y
       */
      setOrigin(x, y) {
        fixedOrigin.x = stickFiniteOr(x, fixedOrigin.x, "origin.x");
        fixedOrigin.y = stickFiniteOr(y, fixedOrigin.y, "origin.y");
        if (mode === "fixed" || !state.active) {
          state.origin = { ...fixedOrigin };
          if (state.active) updateVector(state.position.x, state.position.y);
          else clearVector();
        }
        return stick;
      },
      /**
       * @param {unknown} pointerId
       * @param {unknown} x
       * @param {unknown} y
       */
      press(pointerId2, x, y) {
        const key = stickPointerKey(pointerId2);
        if (state.active) return move(key, x, y);
        const position = {
          x: stickFiniteOr(x, 0, "x"),
          y: stickFiniteOr(y, 0, "y")
        };
        if (mode === "floating") state.origin = { ...position };
        else state.origin = { ...fixedOrigin };
        pointerApi.capturePointer(key, "joystick");
        state.active = true;
        state.pointerId = key;
        updateVector(position.x, position.y);
        return stick;
      },
      move,
      /**
       * @param {unknown} [pointerId]
       */
      release(pointerId2) {
        if (!state.active) return stick;
        if (pointerId2 !== void 0 && pointerId2 !== null && stickPointerKey(pointerId2) !== state.pointerId) return stick;
        const owner = state.pointerId;
        if (owner) pointerApi.releasePointer(owner, "joystick");
        state.active = false;
        state.pointerId = null;
        clearVector();
        return stick;
      },
      /**
       * @param {unknown} [pointerId]
       */
      cancel(pointerId2) {
        return stick.release(pointerId2);
      },
      reset() {
        return stick.release();
      }
    };
    return stick;
  }

  // phaser4-facade-runtime:src/core/virtual-joystick.js
  var DEFAULT_STYLE = {
    baseRadius: 48,
    baseFill: "#101827",
    baseFillAlpha: 0.34,
    baseStroke: "#dff7ff",
    baseStrokeAlpha: 0.52,
    baseStrokeWidth: 3,
    deadzoneStroke: "#8ee9ff",
    deadzoneStrokeAlpha: 0.22,
    deadzoneStrokeWidth: 2,
    knobRadius: 25,
    knobFill: "#ffffff",
    knobFillAlpha: 0.82,
    knobStroke: "#8ee9ff",
    knobStrokeAlpha: 0.9,
    knobStrokeWidth: 3,
    connector: "#ffffff",
    connectorAlpha: 0.2,
    connectorWidth: 3
  };
  function finiteOr2(value, fallback) {
    if (value === void 0 || value === null || value === "") return fallback;
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) throw new TypeError("GM.input virtual joystick values must be finite.");
    return numeric;
  }
  function alphaOr(value, fallback) {
    return Math.min(1, Math.max(0, finiteOr2(value, fallback)));
  }
  function pointOr(point, fallback) {
    if (!point || typeof point !== "object") return { ...fallback };
    const raw = (
      /** @type {{ x?: unknown, y?: unknown }} */
      point
    );
    return {
      x: finiteOr2(raw.x, fallback.x),
      y: finiteOr2(raw.y, fallback.y)
    };
  }
  function rectOr(rect, fallback) {
    if (!rect || typeof rect !== "object") return { ...fallback };
    const raw = (
      /** @type {{ x?: unknown, y?: unknown, width?: unknown, height?: unknown }} */
      rect
    );
    return {
      x: finiteOr2(raw.x, fallback.x),
      y: finiteOr2(raw.y, fallback.y),
      width: Math.max(0, finiteOr2(raw.width, fallback.width)),
      height: Math.max(0, finiteOr2(raw.height, fallback.height))
    };
  }
  function viewportRect(viewport) {
    const source = viewport && typeof viewport === "object" ? viewport : {};
    return rectOr(source.safeScreenRect || source.screenRect, { x: 0, y: 0, width: 0, height: 0 });
  }
  function contains(point, rect) {
    return point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.width && point.y <= rect.y + rect.height;
  }
  function pointerId(pointer) {
    return String(pointer?.id ?? pointer?.pointerId ?? "").trim();
  }
  function pointerPoint(pointer) {
    return {
      x: finiteOr2(pointer?.screenX, finiteOr2(pointer?.x, 0)),
      y: finiteOr2(pointer?.screenY, finiteOr2(pointer?.y, 0))
    };
  }
  function pointerKind(pointer) {
    return String(pointer?.kind || inferPointerKind(pointer)).toLowerCase();
  }
  function createVirtualJoystick(options = {}, deps) {
    if (!deps || typeof deps.activePointers !== "function" || typeof deps.capturePointer !== "function" || typeof deps.releasePointer !== "function" || typeof deps.inputBlocked !== "function" || typeof deps.currentTime !== "function" || typeof deps.viewport !== "function" || !deps.gui) {
      throw new TypeError("GM.input virtual joystick requires runtime pointer, viewport, and GUI callbacks.");
    }
    const mode = options.mode === "dynamic" || options.mode === "floating" ? "dynamic" : "fixed";
    const radius = finiteOr2(options.radius === void 0 ? options.maxRadius : options.radius, 72);
    if (radius <= 0) throw new RangeError("GM.input virtual joystick radius must be positive.");
    const deadzone = Math.min(0.99, Math.max(0, finiteOr2(options.deadzone, 0.14)));
    const axis = options.axis === "horizontal" || options.axis === "vertical" ? options.axis : "both";
    const pointerKinds = new Set((Array.isArray(options.pointerKinds) ? options.pointerKinds : ["touch", "pen", "mouse"]).map((kind) => String(kind).toLowerCase()).filter(Boolean));
    if (pointerKinds.size === 0) throw new TypeError("GM.input virtual joystick pointerKinds cannot be empty.");
    const layer = String(options.layer || "controls").trim().toLowerCase() || "controls";
    const activeOnly = options.visibility === "active";
    const idleAlpha = alphaOr(options.idleAlpha, 0.26);
    const activeAlpha = alphaOr(options.activeAlpha, 0.82);
    const fadeInMs = Math.max(0, finiteOr2(options.fadeInMs, 90));
    const fadeOutMs = Math.max(0, finiteOr2(options.fadeOutMs, 150));
    const style = Object.assign({}, DEFAULT_STYLE, options.style || {});
    const defaultRect = viewportRect(deps.viewport());
    let layoutOrigin = {
      x: defaultRect.x + Math.min(defaultRect.width / 2, radius + 24),
      y: defaultRect.y + Math.max(0, defaultRect.height - radius - 24)
    };
    let activationZone = defaultRect;
    let layoutViewport;
    let destroyed = false;
    let enabled = options.enabled !== false;
    let pressed = false;
    let released = false;
    let targetOpacity = activeOnly ? 0 : idleAlpha;
    let opacity = targetOpacity;
    let fadeStartTime = 0;
    let fadeStartOpacity = opacity;
    const observedDownPointers = /* @__PURE__ */ new Map();
    function pointerDownSequence(pointer) {
      const sequence = Number(pointer?.downSequence);
      return Number.isFinite(sequence) && sequence > 0 ? sequence : null;
    }
    const stick = createVirtualStick({
      mode: mode === "dynamic" ? "floating" : "fixed",
      origin: layoutOrigin,
      maxRadius: radius,
      deadzone,
      axis
    }, {
      capturePointer: deps.capturePointer,
      releasePointer: deps.releasePointer
    });
    function refreshLayout() {
      const snapshot = deps.viewport();
      if (snapshot === layoutViewport) return;
      layoutViewport = snapshot;
      const safe = viewportRect(snapshot);
      const supplied = typeof options.layout === "function" ? options.layout(snapshot) || {} : {};
      const nextOrigin = pointOr(supplied.origin, {
        x: safe.x + Math.min(safe.width / 2, radius + 24),
        y: safe.y + Math.max(0, safe.height - radius - 24)
      });
      const nextZone = rectOr(supplied.zone, mode === "dynamic" ? safe : {
        x: safe.x,
        y: safe.y,
        width: safe.width * 0.55,
        height: safe.height
      });
      layoutOrigin = nextOrigin;
      activationZone = nextZone;
      stick.setOrigin(nextOrigin.x, nextOrigin.y);
    }
    function advanceFade(now) {
      const current = Number.isFinite(now) ? now : 0;
      if (opacity === targetOpacity) return;
      const elapsed = Math.max(0, current - fadeStartTime);
      const duration = targetOpacity > opacity ? fadeInMs : fadeOutMs;
      if (duration <= 0) {
        opacity = targetOpacity;
        return;
      }
      const amount = Math.min(1, elapsed / duration);
      opacity = fadeStartOpacity + (targetOpacity - fadeStartOpacity) * amount;
      if (amount >= 1) opacity = targetOpacity;
    }
    function updateTargetOpacity(now) {
      const nextTarget = stick.active && enabled ? activeAlpha : activeOnly ? 0 : idleAlpha;
      if (nextTarget === targetOpacity) return;
      advanceFade(now);
      targetOpacity = nextTarget;
      fadeStartOpacity = opacity;
      fadeStartTime = Number.isFinite(now) ? now : 0;
      if ((targetOpacity > opacity ? fadeInMs : fadeOutMs) <= 0) opacity = targetOpacity;
    }
    function releaseOwned() {
      if (!stick.active) return;
      stick.release();
      released = true;
    }
    function update() {
      if (destroyed) return joystick;
      pressed = false;
      released = false;
      refreshLayout();
      const pointers = deps.activePointers().filter(Boolean);
      for (const pointer of pointers) {
        const id = pointerId(pointer);
        if (id && !pointer.down) observedDownPointers.delete(id);
      }
      const ownId = stick.pointerId;
      if (!enabled || deps.inputBlocked()) {
        releaseOwned();
        const now2 = Number(deps.currentTime());
        updateTargetOpacity(now2);
        advanceFade(now2);
        return joystick;
      }
      if (ownId) {
        const owned = pointers.find((pointer) => pointerId(pointer) === ownId);
        if (!owned || owned.active === false || owned.released || !owned.down || owned.owner && owned.owner !== "joystick") {
          releaseOwned();
        } else {
          const point = pointerPoint(owned);
          stick.move(ownId, point.x, point.y);
        }
      }
      if (!stick.active) {
        const candidate = pointers.find((pointer) => {
          if (pointer.active === false || !pointer.down) return false;
          const id = pointerId(pointer);
          if (!id || !pointerKinds.has(pointerKind(pointer))) return false;
          const sequence = pointerDownSequence(pointer);
          if (observedDownPointers.has(id) && observedDownPointers.get(id) === sequence) return false;
          if (pointer.owner) return false;
          return contains(pointerPoint(pointer), activationZone);
        });
        if (candidate) {
          const id = pointerId(candidate);
          const point = pointerPoint(candidate);
          observedDownPointers.set(id, pointerDownSequence(candidate));
          stick.press(id, point.x, point.y);
          pressed = true;
        }
      }
      const now = Number(deps.currentTime());
      updateTargetOpacity(now);
      advanceFade(now);
      return joystick;
    }
    function draw() {
      if (destroyed) return joystick;
      refreshLayout();
      advanceFade(Number(deps.currentTime()));
      if (opacity <= 1e-4) return joystick;
      const gui = deps.gui;
      gui.layer(layer);
      const origin = stick.origin;
      const pointer = stick.position;
      const distance = Math.hypot(pointer.x - origin.x, pointer.y - origin.y);
      const clamped = Math.min(radius, distance);
      const knob = distance > 0 ? {
        x: origin.x + (pointer.x - origin.x) / distance * clamped,
        y: origin.y + (pointer.y - origin.y) / distance * clamped
      } : { ...origin };
      const alpha = (value) => opacity * alphaOr(value, 1);
      gui.circle(origin.x, origin.y, style.baseRadius, {
        color: style.baseFill,
        alpha: alpha(style.baseFillAlpha)
      });
      gui.circle(origin.x, origin.y, style.baseRadius, {
        color: style.baseStroke,
        alpha: alpha(style.baseStrokeAlpha),
        outline: true,
        lineWidth: style.baseStrokeWidth
      });
      gui.circle(origin.x, origin.y, radius * deadzone, {
        color: style.deadzoneStroke,
        alpha: alpha(style.deadzoneStrokeAlpha),
        outline: true,
        lineWidth: style.deadzoneStrokeWidth
      });
      if (stick.active && distance > 0) {
        gui.line(origin.x, origin.y, knob.x, knob.y, {
          color: style.connector,
          alpha: alpha(style.connectorAlpha),
          lineWidth: style.connectorWidth
        });
      }
      gui.circle(knob.x, knob.y, style.knobRadius, {
        color: style.knobFill,
        alpha: alpha(style.knobFillAlpha)
      });
      gui.circle(knob.x, knob.y, style.knobRadius, {
        color: style.knobStroke,
        alpha: alpha(style.knobStrokeAlpha),
        outline: true,
        lineWidth: style.knobStrokeWidth
      });
      if (options.debug === true) {
        gui.circle(origin.x, origin.y, radius, {
          color: style.deadzoneStroke,
          alpha: alpha(0.16),
          outline: true,
          lineWidth: 1
        });
      }
      return joystick;
    }
    const joystick = {
      get active() {
        return stick.active;
      },
      get pressed() {
        return pressed;
      },
      get released() {
        return released;
      },
      get pointerId() {
        return stick.pointerId;
      },
      get origin() {
        return stick.origin;
      },
      get pointerPosition() {
        return stick.position;
      },
      get knobPosition() {
        const origin = stick.origin;
        const point = stick.position;
        const dx = point.x - origin.x;
        const dy = point.y - origin.y;
        const distance = Math.hypot(dx, dy);
        const clamped = Math.min(radius, distance);
        return distance > 0 ? { x: origin.x + dx / distance * clamped, y: origin.y + dy / distance * clamped } : { ...origin };
      },
      get vector() {
        return stick.vector;
      },
      get magnitude() {
        return stick.magnitude;
      },
      get distance() {
        const point = stick.position;
        const origin = stick.origin;
        return Math.hypot(point.x - origin.x, point.y - origin.y);
      },
      get clampedDistance() {
        return Math.min(radius, joystick.distance);
      },
      get angleRad() {
        const vector = stick.vector;
        return vector.x || vector.y ? Math.atan2(-vector.y, vector.x) : 0;
      },
      get directionDeg() {
        const angle = joystick.angleRad * 180 / Math.PI;
        return angle === 0 ? 0 : angle < 0 ? angle + 360 : angle;
      },
      get opacity() {
        return opacity;
      },
      get enabled() {
        return enabled;
      },
      get mode() {
        return mode;
      },
      get axis() {
        return axis;
      },
      get layer() {
        return layer;
      },
      update,
      draw,
      reset() {
        if (destroyed) return joystick;
        releaseOwned();
        pressed = false;
        updateTargetOpacity(Number(deps.currentTime()));
        return joystick;
      },
      setEnabled(value) {
        enabled = Boolean(value);
        if (!enabled) releaseOwned();
        updateTargetOpacity(Number(deps.currentTime()));
        return joystick;
      },
      destroy() {
        if (destroyed) return;
        releaseOwned();
        destroyed = true;
        if (typeof deps.unregister === "function") deps.unregister(joystick);
      }
    };
    if (typeof deps.register === "function") deps.register(joystick);
    return (
      /** @type {VirtualJoystick} */
      joystick
    );
  }

  // phaser4-facade-runtime:src/core/layer-composer.js
  function callbackError(phase, plane, error) {
    const detail = error instanceof Error ? error.message : String(error);
    const wrapped = new Error(`GM.layer.compose ${phase} failed for plane "${plane.name}": ${detail}`);
    wrapped.cause = error;
    return wrapped;
  }
  function createLayerComposer(definitions) {
    if (!Array.isArray(definitions) || definitions.length === 0) {
      throw new TypeError("GM.layer.compose requires a non-empty definition array.");
    }
    const planes = definitions.map((definition, index) => {
      if (!definition || typeof definition !== "object") {
        throw new TypeError(`GM.layer.compose definition ${index} must be an object.`);
      }
      const name = String(definition.name || "").trim();
      if (!name) throw new TypeError(`GM.layer.compose definition ${index} needs a name.`);
      const order = definition.order === void 0 ? index : Number(definition.order);
      if (!Number.isFinite(order)) throw new TypeError(`GM.layer.compose plane "${name}" order must be finite.`);
      return { ...definition, name, order, index };
    }).sort((a, b) => a.order - b.order || a.index - b.index);
    const names = /* @__PURE__ */ new Set();
    for (const plane of planes) {
      if (names.has(plane.name)) throw new TypeError(`GM.layer.compose plane names must be unique: ${plane.name}.`);
      names.add(plane.name);
    }
    let destroyed = false;
    function isEnabled(plane, phase) {
      try {
        return typeof plane.enabled === "function" ? plane.enabled() : plane.enabled !== false;
      } catch (error) {
        throw callbackError(`${phase}:enabled`, plane, error);
      }
    }
    function invoke(phase, plane, callback, args) {
      try {
        return callback(...args);
      } catch (error) {
        throw callbackError(phase, plane, error);
      }
    }
    const composer = {
      get planes() {
        return planes.map(({ name, order }) => Object.freeze({ name, order }));
      },
      /** @param {unknown} pointer @param {number} deltaSeconds */
      input(pointer, deltaSeconds) {
        if (destroyed) return false;
        for (let index = planes.length - 1; index >= 0; index -= 1) {
          const plane = planes[index];
          if (isEnabled(plane, "input") && typeof plane.input === "function" && invoke("input", plane, plane.input, [pointer, deltaSeconds]) === true) return true;
        }
        return false;
      },
      /** @param {number} deltaSeconds */
      step(deltaSeconds) {
        if (!destroyed) {
          for (const plane of planes) if (isEnabled(plane, "step") && typeof plane.step === "function") invoke("step", plane, plane.step, [deltaSeconds]);
        }
        return composer;
      },
      /** @param {...unknown} args */
      draw(...args) {
        if (!destroyed) {
          for (const plane of planes) if (isEnabled(plane, "draw") && typeof plane.draw === "function") invoke("draw", plane, plane.draw, args);
        }
        return composer;
      },
      /** @param {...unknown} args */
      layout(...args) {
        if (!destroyed) {
          for (const plane of planes) if (isEnabled(plane, "layout") && typeof plane.layout === "function") invoke("layout", plane, plane.layout, args);
        }
        return composer;
      },
      destroy() {
        if (destroyed) return false;
        destroyed = true;
        let firstError = null;
        for (let index = planes.length - 1; index >= 0; index -= 1) {
          const plane = planes[index];
          if (typeof plane.destroy !== "function") continue;
          try {
            plane.destroy();
          } catch (error) {
            if (!firstError) firstError = callbackError("destroy", plane, error);
          }
        }
        if (firstError) throw firstError;
        return true;
      }
    };
    return composer;
  }

  // phaser4-facade-runtime:src/core/room-view.js
  function positive(value, fallback, label) {
    const number = Number(value === void 0 ? fallback : value);
    if (!Number.isFinite(number) || number <= 0) {
      throw new TypeError(`GM.camera.createRoomView ${label} must be positive and finite.`);
    }
    return number;
  }
  function coordinate(value, label) {
    const number = Number(value);
    if (!Number.isFinite(number)) throw new TypeError(`GM.camera.createRoomView ${label} must be finite.`);
    return number;
  }
  function paddingValue(value) {
    const number = Number(value || 0);
    if (!Number.isFinite(number) || number < 0) {
      throw new RangeError("GM.camera.createRoomView padding must be finite and non-negative.");
    }
    return number;
  }
  function nonNegative(value, label) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) {
      throw new RangeError(`GM.camera.createRoomView ${label} must be finite and non-negative.`);
    }
    return number;
  }
  function createRoomView(options) {
    if (!options || typeof options !== "object") throw new TypeError("GM.camera.createRoomView requires options.");
    const roomWidth = positive(options.roomWidth, 0, "roomWidth");
    const roomHeight = positive(options.roomHeight, 0, "roomHeight");
    const configuredViewHeight = positive(options.viewHeight, roomHeight, "viewHeight");
    const minAspect = positive(options.minAspect, 0.5, "minAspect");
    const maxAspect = positive(options.maxAspect, 1.5, "maxAspect");
    if (minAspect > maxAspect) throw new RangeError("GM.camera.createRoomView requires minAspect <= maxAspect.");
    const rawFollowDamping = Number(options.followDamping ?? 0.82);
    if (!Number.isFinite(rawFollowDamping) || rawFollowDamping < 0 || rawFollowDamping > 1) {
      throw new RangeError("GM.camera.createRoomView followDamping must be finite and between 0 and 1.");
    }
    const followDamping = rawFollowDamping;
    function resolveViewSize(aspect) {
      let width = Math.min(roomWidth, configuredViewHeight * aspect);
      let height = width / aspect;
      if (height > roomHeight) {
        height = roomHeight;
        width = height * aspect;
      }
      return { width, height };
    }
    const initialSize = resolveViewSize(maxAspect);
    const view = {
      roomWidth,
      roomHeight,
      viewWidth: initialSize.width,
      viewHeight: initialSize.height,
      zoom: 1,
      cx: roomWidth / 2,
      cy: roomHeight / 2,
      /** @type {DisplayRect} */
      display: { x: 0, y: 0, width: 1, height: 1 },
      visible: { left: 0, top: 0, right: roomWidth, bottom: roomHeight },
      /** @param {LayoutRect} rect */
      layout(rect) {
        if (!rect || typeof rect !== "object") throw new TypeError("GM.camera.createRoomView.layout requires a rectangle.");
        const x = rect.x === void 0 ? 0 : coordinate(rect.x, "layout.x");
        const y = rect.y === void 0 ? 0 : coordinate(rect.y, "layout.y");
        const width = positive(rect.width, 0, "layout.width");
        const height = positive(rect.height, 0, "layout.height");
        const aspect = clamp(width / height, minAspect, maxAspect);
        const viewSize = resolveViewSize(aspect);
        this.viewWidth = viewSize.width;
        this.viewHeight = viewSize.height;
        let displayWidth = width;
        let displayHeight = displayWidth / aspect;
        if (displayHeight > height) {
          displayHeight = height;
          displayWidth = displayHeight * aspect;
        }
        this.display.x = x + (width - displayWidth) / 2;
        this.display.y = y + (height - displayHeight) / 2;
        this.display.width = displayWidth;
        this.display.height = displayHeight;
        this.zoom = Math.min(displayWidth / this.viewWidth, displayHeight / this.viewHeight);
        return this.clamp();
      },
      /** @param {number} x @param {number} y @param {number} deltaSeconds */
      follow(x, y, deltaSeconds) {
        const targetX = coordinate(x, "follow.x");
        const targetY = coordinate(y, "follow.y");
        const damping = dampFactor(followDamping, nonNegative(deltaSeconds, "follow.deltaSeconds"), 60);
        this.cx = targetX + (this.cx - targetX) * damping;
        this.cy = targetY + (this.cy - targetY) * damping;
        return this.clamp();
      },
      clamp() {
        const halfWidth = this.viewWidth / 2;
        const halfHeight = this.viewHeight / 2;
        this.cx = clamp(this.cx, halfWidth, Math.max(halfWidth, roomWidth - halfWidth));
        this.cy = clamp(this.cy, halfHeight, Math.max(halfHeight, roomHeight - halfHeight));
        this.visible.left = this.cx - halfWidth;
        this.visible.top = this.cy - halfHeight;
        this.visible.right = this.cx + halfWidth;
        this.visible.bottom = this.cy + halfHeight;
        return this;
      },
      /** @param {number} x @param {number} y @param {Point} [out] */
      worldToScene(x, y, out = {}) {
        out.x = this.display.x + (coordinate(x, "worldToScene.x") - this.visible.left) * this.zoom;
        out.y = this.display.y + (coordinate(y, "worldToScene.y") - this.visible.top) * this.zoom;
        return (
          /** @type {{ x: number, y: number }} */
          out
        );
      },
      /** @param {number} x @param {number} y @param {Point} [out] */
      sceneToWorld(x, y, out = {}) {
        out.x = this.visible.left + (coordinate(x, "sceneToWorld.x") - this.display.x) / this.zoom;
        out.y = this.visible.top + (coordinate(y, "sceneToWorld.y") - this.display.y) / this.zoom;
        return (
          /** @type {{ x: number, y: number }} */
          out
        );
      },
      /** @param {number} x @param {number} y @param {number} [padding] */
      containsWorld(x, y, padding = 0) {
        const worldX = Number(x);
        const worldY = Number(y);
        if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return false;
        const margin = paddingValue(padding);
        return worldX >= this.visible.left - margin && worldY >= this.visible.top - margin && worldX <= this.visible.right + margin && worldY <= this.visible.bottom + margin;
      },
      /** @param {number} x @param {number} y @param {number} [padding] */
      containsScene(x, y, padding = 0) {
        const sceneX = Number(x);
        const sceneY = Number(y);
        if (!Number.isFinite(sceneX) || !Number.isFinite(sceneY)) return false;
        const margin = paddingValue(padding);
        return sceneX >= this.display.x - margin && sceneY >= this.display.y - margin && sceneX <= this.display.x + this.display.width + margin && sceneY <= this.display.y + this.display.height + margin;
      }
    };
    return view.clamp();
  }

  // phaser4-facade-runtime:src/core/atlas-text.js
  function requireCompiledFont(font) {
    const candidate = (
      /** @type {AtlasFont} */
      font
    );
    if (!candidate || typeof candidate !== "object" || !candidate.glyphs || !candidate.metrics) {
      throw new TypeError("GM.draw.atlasText requires a compiled font atlas.");
    }
    return candidate;
  }
  function resolveGlyphFrame(font, character) {
    const raw = String(character ?? "");
    const name = raw === " " ? "space" : raw;
    if (font.glyphs[name]) return name;
    const fallback = font.metrics.fallbackFrame || font.metrics.fallback;
    if (fallback && font.glyphs[fallback]) return fallback;
    throw new Error(`GM.draw.atlasText missing glyph for "${raw}" and no fallback is registered.`);
  }
  function measureAtlasText(font, text, options = {}) {
    const compiled = requireCompiledFont(font);
    const scale = options.scale === void 0 ? 1 : Number(options.scale);
    if (!Number.isFinite(scale) || scale <= 0) {
      throw new TypeError("GM.draw.measureAtlasText scale must be a positive finite number.");
    }
    const characters = String(text ?? "");
    const tracking = Number(compiled.metrics.tracking) || 0;
    const lineHeight = Number(compiled.metrics.lineHeight) || 0;
    if (characters.length === 0) {
      return { width: 0, height: lineHeight * scale, characters: 0 };
    }
    let width = 0;
    for (let index = 0; index < characters.length; index += 1) {
      const frame = resolveGlyphFrame(compiled, characters[index]);
      const glyph = compiled.glyphs[frame];
      width += Number(glyph.advance) * scale;
      if (index < characters.length - 1) width += tracking * scale;
    }
    return { width, height: lineHeight * scale, characters: characters.length };
  }
  function drawAtlasText(state, pool, atlasKey, font, text, x, y, options = {}) {
    const compiled = requireCompiledFont(font);
    const scale = options.scale === void 0 ? 1 : Number(options.scale);
    if (!Number.isFinite(scale) || scale <= 0) {
      throw new TypeError("GM.draw.atlasText scale must be a positive finite number.");
    }
    const originX = Number(x);
    const originY = Number(y);
    if (!Number.isFinite(originX) || !Number.isFinite(originY)) {
      throw new TypeError("GM.draw.atlasText x and y must be finite numbers.");
    }
    const measured = measureAtlasText(compiled, text, { scale });
    const align = options.align === "center" || options.align === "right" ? options.align : "left";
    let cursor = originX;
    if (align === "center") cursor -= measured.width / 2;
    if (align === "right") cursor -= measured.width;
    const characters = String(text ?? "");
    const tracking = Number(compiled.metrics.tracking) || 0;
    const tint = options.color === void 0 ? void 0 : toColor(options.color);
    const alpha = options.alpha === void 0 ? void 0 : Number(options.alpha);
    const items = [];
    for (let index = 0; index < characters.length; index += 1) {
      const frame = resolveGlyphFrame(compiled, characters[index]);
      const glyph = compiled.glyphs[frame];
      const item = pool.take(atlasKey, frame);
      const glyphWidth = Number(glyph.width || glyph.advance) * scale;
      const glyphHeight = Number(glyph.height || compiled.metrics.lineHeight) * scale;
      item.setPosition(cursor + glyphWidth / 2, originY + glyphHeight / 2);
      item.setScale(scale, scale);
      if (typeof item.setOrigin === "function") item.setOrigin(0.5, 0.5);
      if (tint !== void 0 && typeof item.setTint === "function") item.setTint(tint);
      if (alpha !== void 0 && Number.isFinite(alpha) && typeof item.setAlpha === "function") item.setAlpha(alpha);
      items.push(item);
      cursor += glyph.advance * scale;
      if (index < characters.length - 1) cursor += tracking * scale;
    }
    return { ...measured, items };
  }
  function drawAtlasTextFit(state, pool, atlasKey, font, text, x, y, options) {
    if (!options || typeof options !== "object" || !Number.isFinite(Number(options.maxWidth)) || Number(options.maxWidth) <= 0) {
      throw new TypeError("GM.draw.atlasTextFit requires a positive maxWidth.");
    }
    const requested = options.scale === void 0 ? 1 : Number(options.scale);
    const minScale = options.minScale === void 0 ? 0.25 : Number(options.minScale);
    const natural = measureAtlasText(font, text, { scale: 1 });
    const fitted = Math.min(requested, Number(options.maxWidth) / Math.max(1, natural.width));
    const scale = Math.max(minScale, fitted);
    return drawAtlasText(state, pool, atlasKey, font, text, x, y, { ...options, scale });
  }

  // phaser4-facade-runtime:src/core/facade-namespaces.js
  function installFacadeNamespaces(deps) {
    const {
      GM,
      root,
      COLORS: COLORS2,
      INPUT: INPUT2,
      math,
      uiToolkit,
      installGlobals,
      active,
      activeOrNull,
      callActive,
      defineReadonly
    } = deps;
    const color = {
      BLACK: COLORS2.c_black,
      WHITE: COLORS2.c_white,
      GRAY: COLORS2.c_gray,
      GREY: COLORS2.c_grey,
      DKGRAY: COLORS2.c_dkgray,
      DKGREY: COLORS2.c_dkgrey,
      LTGRAY: COLORS2.c_ltgray,
      LTGREY: COLORS2.c_ltgrey,
      RED: COLORS2.c_red,
      GREEN: COLORS2.c_green,
      LIME: COLORS2.c_lime,
      BLUE: COLORS2.c_blue,
      YELLOW: COLORS2.c_yellow,
      ORANGE: COLORS2.c_orange,
      PURPLE: COLORS2.c_purple,
      AQUA: COLORS2.c_aqua,
      FUCHSIA: COLORS2.c_fuchsia
    };
    const key = {
      LEFT: INPUT2.vk_left,
      RIGHT: INPUT2.vk_right,
      UP: INPUT2.vk_up,
      DOWN: INPUT2.vk_down,
      SPACE: INPUT2.vk_space,
      ENTER: INPUT2.vk_enter,
      ESCAPE: INPUT2.vk_escape,
      SHIFT: INPUT2.vk_shift,
      CONTROL: INPUT2.vk_control,
      ALT: INPUT2.vk_alt
    };
    const pointer = {
      LEFT: INPUT2.mb_left,
      RIGHT: INPUT2.mb_right,
      MIDDLE: INPUT2.mb_middle
    };
    const runtime = {
      get active() {
        return activeOrNull();
      },
      get scene() {
        return activeOrNull() ? GM._active.scene : null;
      },
      get state() {
        return activeOrNull() ? GM._active.state : null;
      }
    };
    defineReadonly(runtime, "roomWidth", () => activeOrNull() ? GM._active.room_width : 0);
    defineReadonly(runtime, "roomHeight", () => activeOrNull() ? GM._active.room_height : 0);
    defineReadonly(runtime, "centerX", () => (activeOrNull() ? GM._active.room_width : 0) / 2);
    defineReadonly(runtime, "centerY", () => (activeOrNull() ? GM._active.room_height : 0) / 2);
    defineReadonly(runtime, "displayWidth", () => activeOrNull() ? GM._active.display_width : 0);
    defineReadonly(runtime, "displayHeight", () => activeOrNull() ? GM._active.display_height : 0);
    defineReadonly(runtime, "profile", () => activeOrNull() ? GM._active.layout_profile : "fixed");
    defineReadonly(runtime, "orientation", () => activeOrNull() ? GM._active.orientation : "portrait");
    defineReadonly(runtime, "scale", () => activeOrNull() ? GM._active.layout_scale : 1);
    defineReadonly(runtime, "mouseX", () => activeOrNull() ? GM._active.mouse_x : 0);
    defineReadonly(runtime, "mouseY", () => activeOrNull() ? GM._active.mouse_y : 0);
    defineReadonly(runtime, "currentTime", () => activeOrNull() ? GM._active.current_time : 0);
    defineReadonly(runtime, "deltaMs", () => activeOrNull() ? GM._active.delta_time : 0);
    defineReadonly(runtime, "deltaSec", () => activeOrNull() ? GM._active.delta_sec : 0);
    defineReadonly(runtime, "simulationAlpha", () => {
      const activeRuntime = activeOrNull();
      return activeRuntime ? Number(activeRuntime.state.simulation?.alpha || 0) : 0;
    });
    defineReadonly(runtime, "simulationSteps", () => {
      const activeRuntime = activeOrNull();
      return activeRuntime ? Number(activeRuntime.state.simulation?.stepsThisFrame || 0) : 0;
    });
    defineReadonly(GM, "perf", () => {
      const perf = activeOrNull() ? GM._active.state.perf : null;
      if (!perf?.enabled) return null;
      return {
        frame: { ...perf.frame },
        counts: { ...perf.counts },
        topLabels: Array.isArray(perf.topLabels) ? perf.topLabels.slice() : []
      };
    });
    const draw = {
      layer: function() {
        return callActive("render_layer", arguments);
      },
      setColor: function() {
        return callActive("draw_set_color", arguments);
      },
      setAlpha: function() {
        return callActive("draw_set_alpha", arguments);
      },
      setLineWidth: function() {
        return callActive("draw_set_line_width", arguments);
      },
      setFont: function() {
        return callActive("draw_set_font", arguments);
      },
      setHAlign: function() {
        return callActive("draw_set_halign", arguments);
      },
      setVAlign: function() {
        return callActive("draw_set_valign", arguments);
      },
      rect: function() {
        return callActive("draw_rectangle", arguments);
      },
      roundRect: function() {
        return callActive("draw_roundrect", arguments);
      },
      circle: function() {
        return callActive("draw_circle", arguments);
      },
      line: function() {
        return callActive("draw_line", arguments);
      },
      polyline: function() {
        return callActive("draw_polyline", arguments);
      },
      text: function() {
        return callActive("draw_text", arguments);
      },
      textExt: function() {
        return callActive("draw_text_ext", arguments);
      },
      textFit: function() {
        return callActive("draw_text_fit", arguments);
      },
      sprite: function() {
        return callActive("draw_sprite", arguments);
      },
      spriteExt: function() {
        return callActive("draw_sprite_ext", arguments);
      },
      /**
       * @param {string | { glyphs?: unknown, metrics?: unknown, atlasKey?: string, name?: string }} font
       */
      resolveAtlasFont(font) {
        if (font && typeof font === "object" && font.glyphs && font.metrics) return font;
        const name = String(font || "").trim();
        const record = GM.grout13 && typeof GM.grout13.getFont === "function" ? GM.grout13.getFont(name) : null;
        if (!record) throw new TypeError(`GM.draw.atlasText font is not registered: ${name || "(empty)"}`);
        return record;
      },
      /**
       * @param {string | object} font
       * @param {unknown} text
       * @param {{ scale?: number }} [options]
       */
      measureAtlasText(font, text, options) {
        return measureAtlasText(this.resolveAtlasFont(font), text, options);
      },
      /**
       * @param {string | object} font
       * @param {unknown} text
       * @param {number} x
       * @param {number} y
       * @param {object} [options]
       */
      atlasText(font, text, x, y, options) {
        const runtime2 = active();
        const record = this.resolveAtlasFont(font);
        return drawAtlasText(runtime2.state, runtime2.state.worldSprites, record.atlasKey || record.name, record, text, x, y, options);
      },
      /**
       * @param {string | object} font
       * @param {unknown} text
       * @param {number} x
       * @param {number} y
       * @param {{ maxWidth: number, scale?: number, minScale?: number, color?: unknown, alpha?: number, align?: "left" | "center" | "right" }} options
       */
      atlasTextFit(font, text, x, y, options) {
        const runtime2 = active();
        const record = this.resolveAtlasFont(font);
        return drawAtlasTextFit(runtime2.state, runtime2.state.worldSprites, record.atlasKey || record.name, record, text, x, y, options);
      }
    };
    const gui = {
      rect: function() {
        return callActive("draw_gui_rectangle", arguments);
      },
      roundRect: function() {
        return callActive("draw_gui_roundrect", arguments);
      },
      circle: function() {
        return callActive("draw_gui_circle", arguments);
      },
      line: function() {
        return callActive("draw_gui_line", arguments);
      },
      text: function() {
        return callActive("draw_gui_text", arguments);
      },
      textExt: function() {
        return callActive("draw_gui_text_ext", arguments);
      },
      textFit: function() {
        return callActive("draw_gui_text_fit", arguments);
      },
      layer: function() {
        return callActive("select_gui_layer", arguments);
      }
    };
    const input = Object.assign({}, INPUT2, {
      keyDown: function() {
        return callActive("keyboard_check", arguments);
      },
      keyPressed: function() {
        return callActive("keyboard_check_pressed", arguments);
      },
      keyPressedRaw: function() {
        return callActive("keyboard_check_pressed_raw", arguments);
      },
      keyReleased: function() {
        return callActive("keyboard_check_released", arguments);
      },
      pointerDown: function() {
        return callActive("mouse_check_button", arguments);
      },
      pointerPressed: function() {
        return callActive("mouse_check_button_pressed", arguments);
      },
      pointerReleased: function() {
        return callActive("mouse_check_button_released", arguments);
      },
      getPointer: function() {
        return callActive("get_pointer", arguments);
      },
      activePointers: function() {
        return callActive("active_pointers", arguments);
      },
      capturePointer: function() {
        return callActive("capture_pointer", arguments);
      },
      releasePointer: function() {
        return callActive("release_pointer_id", arguments);
      },
      /**
       * @param {any} options
       */
      createVirtualStick(options) {
        return createVirtualStick(options, {
          capturePointer(id, owner) {
            return active().capture_pointer(id, owner);
          },
          releasePointer(id, owner) {
            return active().release_pointer_id(id, owner);
          }
        });
      },
      /**
       * @param {any} options
       */
      createVirtualJoystick(options) {
        const runtime2 = active();
        const joystick = createVirtualJoystick(options, {
          activePointers: () => runtime2.active_pointers(),
          capturePointer(id, owner) {
            return runtime2.capture_pointer(id, owner);
          },
          releasePointer(id, owner) {
            return runtime2.release_pointer_id(id, owner);
          },
          inputBlocked: () => runtime2.input_blocked(),
          currentTime: () => runtime2.current_time,
          viewport: () => runtime2.state.viewport,
          gui,
          register(value) {
            runtime2.state.virtualJoysticks.add(value);
          },
          unregister(value) {
            runtime2.state.virtualJoysticks.delete(value);
          }
        });
        return joystick;
      },
      primaryPointer() {
        const runtime2 = activeOrNull();
        if (!runtime2 || !runtime2.state || !(runtime2.state.pointers instanceof Map)) return null;
        const record = resolvePrimaryPointer(runtime2.state.primaryPointerId, runtime2.state.pointers);
        if (!record) return null;
        const button = record.button || INPUT2.mb_left;
        return {
          id: record.id,
          screenX: record.screenX,
          screenY: record.screenY,
          roomX: record.x,
          roomY: record.y,
          x: record.x,
          y: record.y,
          insideGame: GM.viewport.containsRoomPoint(record.x, record.y),
          down: !!record.down,
          pressed: !!record.pressed,
          released: !!record.released,
          kind: record.kind || inferPointerKind(record),
          button,
          owner: record.owner || null
        };
      },
      primaryPressed() {
        const pointer2 = this.primaryPointer();
        return Boolean(pointer2 && pointer2.pressed);
      },
      primaryReleased() {
        const pointer2 = this.primaryPointer();
        return Boolean(pointer2 && pointer2.released);
      },
      /**
       * @param {string} [owner]
       */
      capturePrimary(owner) {
        const pointer2 = this.primaryPointer();
        if (!pointer2) return false;
        active().capture_pointer(pointer2.id, owner);
        return true;
      },
      /**
       * @param {string} [owner]
       */
      releasePrimary(owner) {
        const pointer2 = this.primaryPointer();
        if (!pointer2) return false;
        active().release_pointer_id(pointer2.id, owner);
        return true;
      }
    });
    const entity = {
      /**
       * @param {unknown} objectDef
       * @param {{ x?: unknown, y?: unknown, layer?: string, name?: unknown, vars?: Record<string, unknown> }} [options]
       */
      spawn(objectDef, options) {
        options = options || {};
        const createVars = Object.assign({}, options.vars || {});
        if (options.name !== void 0) createVars.name = options.name;
        return active().instance_create_layer(
          options.x === void 0 ? 0 : options.x,
          options.y === void 0 ? 0 : options.y,
          options.layer || "Instances",
          objectDef,
          createVars
        );
      },
      spawnLayer: function() {
        return callActive("instance_create_layer", arguments);
      },
      destroy: function() {
        return callActive("instance_destroy", arguments);
      },
      exists: function() {
        return callActive("instance_exists", arguments);
      },
      count: function() {
        return callActive("instance_number", arguments);
      },
      find: function() {
        return callActive("instance_find", arguments);
      }
    };
    const layer = {
      define: function() {
        return callActive("define_layer", arguments);
      },
      /**
       * @param {string[]} names
       * @param {{ start?: number, step?: number }} [options]
       */
      stack(names, options) {
        if (!Array.isArray(names) || names.length === 0) {
          throw new TypeError("GM.layer.stack requires a non-empty name array.");
        }
        const start = Number(options && options.start);
        const step = Number(options && options.step);
        const origin = Number.isFinite(start) ? start : 0;
        const increment = Number.isFinite(step) && step !== 0 ? step : 10;
        const depths = {};
        names.forEach((name, index) => {
          const layerName = String(name || "").trim();
          if (!layerName) throw new TypeError("GM.layer.stack requires non-empty layer names.");
          depths[layerName] = origin + index * increment;
        });
        return active().define_layer(depths);
      },
      /** @param {any[]} definitions */
      compose(definitions) {
        return createLayerComposer(definitions);
      },
      /**
       * @param {string} upper
       * @param {string} lower
       */
      assertAbove(upper, lower) {
        const runtime2 = active();
        if (runtime2.cfg && runtime2.cfg.layerAssertions === false) return runtime2;
        const upperName = String(upper || "").trim();
        const lowerName = String(lower || "").trim();
        const upperDepth = runtime2.state.layerRegistry.get(upperName);
        const lowerDepth = runtime2.state.layerRegistry.get(lowerName);
        if (!Number.isFinite(upperDepth)) {
          throw new Error(`GM.layer.assertAbove could not find layer ${upperName}.`);
        }
        if (!Number.isFinite(lowerDepth)) {
          throw new Error(`GM.layer.assertAbove could not find layer ${lowerName}.`);
        }
        const children = Array.isArray(runtime2.state.world?.list) ? runtime2.state.world.list : Array.isArray(runtime2.state.world?.children) ? runtime2.state.world.children : null;
        const upperContainer = runtime2.state.worldLayers.get(upperName)?.container;
        const lowerContainer = runtime2.state.worldLayers.get(lowerName)?.container;
        const upperIndex = children && upperContainer ? children.indexOf(upperContainer) : -1;
        const lowerIndex = children && lowerContainer ? children.indexOf(lowerContainer) : -1;
        const effectiveOrderKnown = upperIndex >= 0 && lowerIndex >= 0;
        const isAbove = effectiveOrderKnown ? upperIndex > lowerIndex : upperDepth > lowerDepth;
        if (!isAbove) {
          const suffix = effectiveOrderKnown ? `; effective order ${upperIndex} <= ${lowerIndex}` : "";
          throw new Error(`GM.layer.assertAbove expected ${upperName} (${upperDepth}) above ${lowerName} (${lowerDepth})${suffix}.`);
        }
        return runtime2;
      }
    };
    const asset = {
      loadImage: function() {
        return callActive("load_sprite", arguments);
      },
      loadSound: function() {
        return callActive("load_sound", arguments);
      },
      loadSheet: function() {
        return callActive("load_spritesheet", arguments);
      },
      /**
       * @param {string} key
       * @param {HTMLCanvasElement | OffscreenCanvas} canvas
       * @param {{ replace?: boolean }} [options]
       */
      addCanvas(key2, canvas, options) {
        return addCanvasTexture(active().scene, key2, canvas, options);
      },
      /**
       * @param {string} key
       * @param {number} width
       * @param {number} height
       * @param {ArrayLike<number> | ArrayBufferView} rgba
       * @param {{ replace?: boolean }} [options]
       */
      addRgba(key2, width, height, rgba, options) {
        return addRgbaTexture(active().scene, key2, width, height, rgba, options);
      },
      /**
       * @param {string} key
       * @param {HTMLCanvasElement | OffscreenCanvas | string | { width: number, height: number, rgba: ArrayLike<number> | ArrayBufferView }} source
       * @param {unknown} frames
       * @param {{ replace?: boolean }} [options]
       */
      addAtlas(key2, source, frames, options) {
        return addAtlasTexture(active().scene, key2, source, frames, options);
      },
      /**
       * @param {string} key
       */
      remove(key2) {
        return removeTexture(active().scene, key2);
      },
      /**
       * @param {string} key
       */
      exists(key2) {
        const activeRuntime = activeOrNull();
        if (!activeRuntime) return false;
        return textureExists(activeRuntime.scene, key2);
      },
      /**
       * @param {string} key
       * @param {string | number} frame
       */
      frameExists(key2, frame) {
        const activeRuntime = activeOrNull();
        if (!activeRuntime) return false;
        return textureFrameExists(activeRuntime.scene, key2, frame);
      },
      /**
       * @param {string} key
       * @param {string | number} [frame]
       */
      frameInfo(key2, frame) {
        return getFrameInfo(active().scene, key2, frame);
      },
      /**
       * @param {string} key
       * @param {string | number} [frame]
       */
      frameSize(key2, frame) {
        return getFrameSize(active().scene, key2, frame);
      },
      /**
       * @param {string} key
       */
      frameNames(key2) {
        return getFrameNames(active().scene, key2);
      }
    };
    const audio = {
      play: function() {
        return callActive("sound_play", arguments);
      }
    };
    const ui = {
      button: function() {
        return callActive("button", arguments);
      },
      buttonCenter: function() {
        return callActive("button_center", arguments);
      },
      nineSliceWindow: function() {
        return callActive("nineslice_window", arguments);
      },
      notice: function() {
        return callActive("modal_notice", arguments);
      },
      closeAllModals: function() {
        return callActive("modal_close_all", arguments);
      },
      /**
       * @param {unknown} theme
       */
      setTheme(theme) {
        const activeRuntime = activeOrNull();
        if (activeRuntime) {
          return activeRuntime.ui_set_theme(theme);
        }
        uiToolkit.setTheme(theme);
        return GM;
      },
      getTheme() {
        return uiToolkit.getTheme();
      },
      exportTextures() {
        const activeRuntime = active();
        uiToolkit.ensureTextures(activeRuntime.scene);
        return uiToolkit.exportTextures();
      },
      /**
       * @param {unknown} prefix
       */
      downloadTextures(prefix) {
        const activeRuntime = active();
        uiToolkit.ensureTextures(activeRuntime.scene);
        return uiToolkit.downloadTextures(prefix);
      },
      curtain: function() {
        return callActive("curtain", arguments);
      },
      curtainActive: function() {
        return callActive("curtain_active", arguments);
      }
    };
    const time = {
      setAlarm: function() {
        return callActive("alarm_set", arguments);
      },
      wait: function() {
        return callActive("wait", arguments);
      },
      every: function() {
        return callActive("every", arguments);
      }
    };
    const debug = {
      log: function() {
        return callActive("show_debug_message", arguments);
      },
      tween: function() {
        return callActive("tween", arguments);
      },
      /**
       * @param {string} label
       * @param {Record<string, unknown>} values
       */
      assertFinite(label, values) {
        const runtime2 = activeOrNull();
        return assertFinite(label, values, runtime2 ? runtime2.state.diagnostics : void 0);
      }
    };
    const legacy = {
      installGlobals,
      colors: COLORS2,
      input: INPUT2
    };
    const phaser = {
      get scene() {
        return activeOrNull() ? GM._active.scene : null;
      },
      get game() {
        return activeOrNull() ? GM._active.game : GM._game || null;
      },
      get library() {
        return root.Phaser || null;
      }
    };
    const camera = {
      /** @param {any} options */
      createRoomView(options) {
        return createRoomView(options);
      }
    };
    function currentViewport() {
      const activeRuntime = activeOrNull();
      return activeRuntime && activeRuntime.state && activeRuntime.state.viewport || createEmptyViewportSnapshot();
    }
    const viewport = {
      get mode() {
        return currentViewport().mode;
      },
      get fit() {
        return currentViewport().fit;
      },
      get scaleStep() {
        return currentViewport().scaleStep;
      },
      get fitArea() {
        return currentViewport().fitArea;
      },
      get safeArea() {
        return currentViewport().safeArea;
      },
      get logicalRect() {
        return copyRect(currentViewport().logicalRect);
      },
      get screenRect() {
        return copyRect(currentViewport().screenRect);
      },
      get safeScreenRect() {
        return copyRect(currentViewport().safeScreenRect);
      },
      get gameScreenRect() {
        return copyRect(currentViewport().gameScreenRect);
      },
      get visibleRoomRect() {
        return copyRect(currentViewport().visibleRoomRect);
      },
      get frameRects() {
        return copyViewportSnapshot(currentViewport()).frameRects;
      },
      get scale() {
        return currentViewport().scale;
      },
      get scaleMode() {
        return currentViewport().scaleMode;
      },
      get orientation() {
        return currentViewport().orientation;
      },
      get profile() {
        return currentViewport().profile;
      },
      get safeInsets() {
        return copyInsets(currentViewport().safeInsets);
      },
      snapshot() {
        return copyViewportSnapshot(currentViewport());
      },
      /**
       * @param {number} x
       * @param {number} y
       */
      screenToRoom(x, y) {
        const snap = currentViewport();
        return screenToRoom(x, y, snap.gameScreenRect, snap.scale);
      },
      /**
       * @param {number} x
       * @param {number} y
       */
      roomToScreen(x, y) {
        const snap = currentViewport();
        return roomToScreen(x, y, snap.gameScreenRect, snap.scale);
      },
      /**
       * @param {number} x
       * @param {number} y
       */
      containsRoomPoint(x, y) {
        return containsPoint(x, y, currentViewport().logicalRect);
      },
      /**
       * @param {number} x
       * @param {number} y
       */
      containsScreenPoint(x, y) {
        return containsPoint(x, y, currentViewport().gameScreenRect);
      }
    };
    GM.installGlobals = installGlobals;
    GM.app = { start: GM.start };
    const diagnostics = {
      get invalidDraws() {
        const runtime2 = activeOrNull();
        return runtime2 && runtime2.state.diagnostics ? Number(runtime2.state.diagnostics.invalidDraws || 0) : 0;
      },
      get lastInvalidDraw() {
        const runtime2 = activeOrNull();
        return runtime2 && runtime2.state.diagnostics ? runtime2.state.diagnostics.lastInvalidDraw : null;
      },
      get nonFiniteSimulationValues() {
        const runtime2 = activeOrNull();
        return runtime2 && runtime2.state.diagnostics ? Number(runtime2.state.diagnostics.nonFiniteSimulationValues || 0) : 0;
      }
    };
    GM.runtime = runtime;
    GM.layout = runtime;
    GM.viewport = viewport;
    GM.diagnostics = diagnostics;
    GM.draw = draw;
    GM.gui = gui;
    GM.input = input;
    GM.entity = entity;
    GM.layer = layer;
    GM.camera = camera;
    GM.asset = asset;
    GM.audio = audio;
    GM.ui = ui;
    GM.time = time;
    GM.debug = debug;
    GM.legacy = legacy;
    GM.phaser = phaser;
    GM.color = color;
    GM.key = key;
    GM.pointer = pointer;
    GM.nineslice_window = function ninesliceWindow() {
      return active().nineslice_window.apply(null, arguments);
    };
    GM.modal_notice = function modalNotice() {
      return active().modal_notice.apply(null, arguments);
    };
    GM.modal_close_all = function modalCloseAll() {
      return active().modal_close_all.apply(null, arguments);
    };
    GM.colors = COLORS2;
    GM.math = math;
    return GM;
  }

  // phaser4-facade-runtime:src/core/game-config.js
  function resolveRenderQuality(cfg) {
    const pixelArt = cfg.renderQuality === "pixel-art" || cfg.pixelArt === true;
    const antialias = cfg.antialias === void 0 ? !pixelArt : !!cfg.antialias;
    const roundPixels = cfg.roundPixels === void 0 ? pixelArt : !!cfg.roundPixels;
    return {
      pixelArt,
      antialias,
      antialiasGL: antialias,
      roundPixels
    };
  }

  // phaser4-facade-runtime:src/core/fullscreen-host.js
  var BOX_STYLE_PROPERTIES = [
    "marginTop",
    "marginRight",
    "marginBottom",
    "marginLeft",
    "paddingTop",
    "paddingRight",
    "paddingBottom",
    "paddingLeft",
    "width",
    "height",
    "minWidth",
    "minHeight",
    "maxWidth",
    "maxHeight",
    "overflowX",
    "overflowY",
    "overscrollBehaviorX",
    "overscrollBehaviorY"
  ];
  var DOCUMENT_STYLE_PROPERTIES = BOX_STYLE_PROPERTIES.filter((property) => !["maxWidth", "maxHeight"].includes(property));
  var BODY_STYLE_PROPERTIES = [...DOCUMENT_STYLE_PROPERTIES, "position", "top", "right", "bottom", "left", "touchAction"];
  var PARENT_STYLE_PROPERTIES = [...BODY_STYLE_PROPERTIES, "maxWidth", "maxHeight"];
  var CANVAS_STYLE_PROPERTIES = ["display", "width", "height", "maxWidth", "maxHeight", "touchAction"];
  var SHORTHAND_PROPERTIES = /* @__PURE__ */ new Map([
    ["marginTop", "margin"],
    ["marginRight", "margin"],
    ["marginBottom", "margin"],
    ["marginLeft", "margin"],
    ["paddingTop", "padding"],
    ["paddingRight", "padding"],
    ["paddingBottom", "padding"],
    ["paddingLeft", "padding"],
    ["overflowX", "overflow"],
    ["overflowY", "overflow"],
    ["overscrollBehaviorX", "overscrollBehavior"],
    ["overscrollBehaviorY", "overscrollBehavior"]
  ]);
  function resolveParent(root, configuredParent) {
    const documentLike = root && root.document;
    if (typeof configuredParent === "string" && documentLike) {
      return documentLike.getElementById(configuredParent) || documentLike.querySelector(configuredParent);
    }
    return configuredParent && typeof configuredParent === "object" ? configuredParent : null;
  }
  function cssName(property) {
    return property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  }
  function isExplicitStyleDeclaration(style, name, value) {
    if (typeof style?.length === "number" && typeof style.item === "function") {
      for (let index = 0; index < style.length; index += 1) {
        if (style.item(index) === name) return true;
      }
      return false;
    }
    return value !== "";
  }
  function readStyle(element, property) {
    if (!element?.style) return null;
    const name = cssName(property);
    const value = String(element.style.getPropertyValue(name) || "");
    return {
      value,
      priority: String(element.style.getPropertyPriority(name) || ""),
      explicit: isExplicitStyleDeclaration(element.style, name, value)
    };
  }
  function writeStyle(element, property, value) {
    if (element?.style) element.style.setProperty(cssName(property), value);
  }
  function createFullscreenHost(root, configuredParent) {
    const touched = /* @__PURE__ */ new Map();
    let restored = false;
    function apply(element, properties, values) {
      if (!element?.style) return;
      let records = touched.get(element);
      if (!records) {
        records = /* @__PURE__ */ new Map();
        touched.set(element, records);
      }
      for (const property of properties) {
        if (!records.has(property)) records.set(property, readStyle(element, property));
        const shorthand = SHORTHAND_PROPERTIES.get(property);
        if (shorthand) {
          const shorthandRecord = readStyle(element, shorthand);
          if (shorthandRecord?.explicit && !records.has(shorthand)) records.set(shorthand, shorthandRecord);
        }
      }
      for (const property of properties) {
        writeStyle(element, property, values[property] ?? "");
      }
    }
    const documentLike = root?.document;
    if (documentLike) {
      const parent = resolveParent(root, configuredParent);
      apply(documentLike.documentElement, DOCUMENT_STYLE_PROPERTIES, {
        marginTop: "0",
        marginRight: "0",
        marginBottom: "0",
        marginLeft: "0",
        paddingTop: "0",
        paddingRight: "0",
        paddingBottom: "0",
        paddingLeft: "0",
        width: "100%",
        height: "100%",
        minWidth: "100%",
        minHeight: "100%",
        overflowX: "hidden",
        overflowY: "hidden",
        overscrollBehaviorX: "none",
        overscrollBehaviorY: "none"
      });
      apply(documentLike.body, BODY_STYLE_PROPERTIES, {
        marginTop: "0",
        marginRight: "0",
        marginBottom: "0",
        marginLeft: "0",
        paddingTop: "0",
        paddingRight: "0",
        paddingBottom: "0",
        paddingLeft: "0",
        width: "100%",
        height: "100%",
        minWidth: "100%",
        minHeight: "100%",
        overflowX: "hidden",
        overflowY: "hidden",
        overscrollBehaviorX: "none",
        overscrollBehaviorY: "none",
        position: "fixed",
        top: "0",
        right: "0",
        bottom: "0",
        left: "0",
        touchAction: "none"
      });
      apply(parent, PARENT_STYLE_PROPERTIES, {
        marginTop: "0",
        marginRight: "0",
        marginBottom: "0",
        marginLeft: "0",
        paddingTop: "0",
        paddingRight: "0",
        paddingBottom: "0",
        paddingLeft: "0",
        width: "100vw",
        height: "100vh",
        minWidth: "0",
        minHeight: "0",
        maxWidth: "100vw",
        maxHeight: "100vh",
        overflowX: "hidden",
        overflowY: "hidden",
        overscrollBehaviorX: "none",
        overscrollBehaviorY: "none",
        position: "fixed",
        top: "0",
        right: "0",
        bottom: "0",
        left: "0",
        touchAction: "none"
      });
    }
    return {
      /** @param {any} game */
      applyGame(game) {
        const canvas = game?.canvas;
        const parent = canvas?.parentElement;
        apply(parent, PARENT_STYLE_PROPERTIES, {
          marginTop: "0",
          marginRight: "0",
          marginBottom: "0",
          marginLeft: "0",
          paddingTop: "0",
          paddingRight: "0",
          paddingBottom: "0",
          paddingLeft: "0",
          width: "100vw",
          height: "100vh",
          minWidth: "0",
          minHeight: "0",
          maxWidth: "100vw",
          maxHeight: "100vh",
          overflowX: "hidden",
          overflowY: "hidden",
          overscrollBehaviorX: "none",
          overscrollBehaviorY: "none",
          position: "fixed",
          top: "0",
          right: "0",
          bottom: "0",
          left: "0",
          touchAction: "none"
        });
        apply(canvas, CANVAS_STYLE_PROPERTIES, {
          display: "block",
          width: "100%",
          height: "100%",
          maxWidth: "100%",
          maxHeight: "100%",
          touchAction: "none"
        });
      },
      restore() {
        if (restored) return false;
        restored = true;
        const shorthandNames = new Set(SHORTHAND_PROPERTIES.values());
        for (const [element, records] of touched) {
          const entries = [...records].sort(([first], [second]) => Number(shorthandNames.has(first)) - Number(shorthandNames.has(second)));
          for (const [property, original] of entries) {
            const name = cssName(property);
            if (original?.explicit) element.style.setProperty(name, original.value, original.priority);
            else element.style.removeProperty(name);
          }
        }
        touched.clear();
        return true;
      }
    };
  }

  // phaser4-facade-runtime:src/core/game-start.js
  function resolveGameType(Phaser, raw) {
    if (raw === void 0 || raw === null) return Phaser.AUTO;
    if (raw === Phaser.AUTO || raw === Phaser.CANVAS || raw === Phaser.WEBGL) return raw;
    const label = String(raw).trim().toUpperCase();
    if (label === "AUTO") return Phaser.AUTO;
    if (label === "CANVAS") return Phaser.CANVAS;
    if (label === "WEBGL") return Phaser.WEBGL;
    throw new TypeError("GM.app.start type must be AUTO, CANVAS, or WEBGL.");
  }
  function mergeConfig(config) {
    const merged = Object.assign({}, DEFAULTS, config || {});
    if (config && config.viewport && typeof config.viewport === "object") {
      merged.viewport = Object.assign({}, config.viewport);
    }
    applyViewportToConfig(merged);
    const positiveFields = [
      "width",
      "height",
      "minHeight",
      "targetHeight",
      "maxHeight",
      "desktopBreakpoint",
      "desktopMinWidth",
      "desktopHeight",
      "desktopMaxWidth"
    ];
    for (const field of positiveFields) {
      if (!Number.isFinite(Number(merged[field])) || Number(merged[field]) <= 0) {
        throw new TypeError(`GM.app.start requires a positive finite ${field}.`);
      }
    }
    if (merged.minHeight > merged.maxHeight || merged.targetHeight < merged.minHeight || merged.targetHeight > merged.maxHeight) {
      throw new RangeError("GM.app.start requires minHeight <= targetHeight <= maxHeight.");
    }
    if (merged.desktopMinWidth > merged.desktopMaxWidth) {
      throw new RangeError("GM.app.start requires desktopMinWidth <= desktopMaxWidth.");
    }
    if (merged.renderResolution !== "auto" && (!Number.isFinite(Number(merged.renderResolution)) || Number(merged.renderResolution) <= 0)) {
      throw new TypeError("GM.app.start requires renderResolution to be a positive number or 'auto'.");
    }
    if (!Number.isFinite(Number(merged.maxRenderResolution)) || Number(merged.maxRenderResolution) <= 0) {
      throw new TypeError("GM.app.start requires a positive finite maxRenderResolution.");
    }
    for (const callbackName of ["preload", "create", "step", "input", "layout", "draw", "ui", "gui", "onCleanupError", "onError"]) {
      if (merged[callbackName] !== void 0 && typeof merged[callbackName] !== "function") {
        throw new TypeError(`GM.app.start requires ${callbackName} to be a function when provided.`);
      }
    }
    if (merged.globals !== void 0 && typeof merged.globals !== "boolean") {
      throw new TypeError("GM.app.start requires globals to be a boolean.");
    }
    if (merged.drawValidation !== void 0 && merged.drawValidation !== "strict" && merged.drawValidation !== "report") {
      throw new TypeError('GM.app.start drawValidation must be "strict" or "report".');
    }
    if (merged.layerAssertions !== void 0 && typeof merged.layerAssertions !== "boolean") {
      throw new TypeError("GM.app.start requires layerAssertions to be a boolean.");
    }
    if (merged.simulationHz !== void 0 && (!Number.isFinite(Number(merged.simulationHz)) || Number(merged.simulationHz) < 0)) {
      throw new TypeError("GM.app.start requires simulationHz to be a non-negative finite number.");
    }
    if (merged.maxFrameDeltaMs !== void 0 && (!Number.isFinite(Number(merged.maxFrameDeltaMs)) || Number(merged.maxFrameDeltaMs) <= 0)) {
      throw new TypeError("GM.app.start requires maxFrameDeltaMs to be a positive finite number.");
    }
    if (merged.maxCatchUpSteps !== void 0 && (!Number.isFinite(Number(merged.maxCatchUpSteps)) || Number(merged.maxCatchUpSteps) < 1)) {
      throw new TypeError("GM.app.start requires maxCatchUpSteps to be a finite number >= 1.");
    }
    if (merged.host !== void 0 && merged.host !== "fullscreen") {
      throw new TypeError('GM.app.start host must be "fullscreen" when provided.');
    }
    return merged;
  }
  function resolveStartSize(root, parent, fallbackWidth, fallbackHeight) {
    let element = null;
    if (typeof parent === "string" && root.document) {
      element = root.document.getElementById(parent) || root.document.querySelector(parent);
    } else if (parent && typeof parent === "object" && typeof /** @type {any} */
    parent.getBoundingClientRect === "function") {
      element = parent;
    }
    if (element && typeof element.getBoundingClientRect === "function") {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return { width: Math.round(rect.width), height: Math.round(rect.height) };
      }
      const clientWidth = Number(element.clientWidth);
      const clientHeight = Number(element.clientHeight);
      if (clientWidth > 0 && clientHeight > 0) {
        return { width: Math.round(clientWidth), height: Math.round(clientHeight) };
      }
    }
    const windowWidth = Number(root.innerWidth);
    const windowHeight = Number(root.innerHeight);
    return {
      width: Number.isFinite(windowWidth) && windowWidth > 0 ? windowWidth : fallbackWidth,
      height: Number.isFinite(windowHeight) && windowHeight > 0 ? windowHeight : fallbackHeight
    };
  }
  function createGameStarter({ root, Phaser, makeScene, installGlobals }) {
    return function start(config) {
      if (!root.Phaser) {
        throw new Error("Phaser must be loaded before gm-phaser4.js starts a game.");
      }
      const cfg = mergeConfig(config);
      let globalsDisposer = null;
      let fullscreenHost = null;
      try {
        globalsDisposer = cfg.globals ? installGlobals() : null;
        fullscreenHost = cfg.host === "fullscreen" ? createFullscreenHost(root, cfg.parent) : null;
        const renderQuality = resolveRenderQuality(cfg);
        const startSize = resolveStartSize(root, cfg.parent, cfg.width, cfg.height);
        const game = new Phaser.Game({
          type: resolveGameType(Phaser, cfg.type),
          parent: cfg.parent,
          width: startSize.width,
          height: startSize.height,
          backgroundColor: toColor(cfg.background),
          pixelArt: renderQuality.pixelArt,
          antialias: renderQuality.antialias,
          antialiasGL: renderQuality.antialiasGL,
          roundPixels: renderQuality.roundPixels,
          scale: {
            mode: Phaser.Scale.RESIZE,
            autoCenter: Phaser.Scale.CENTER_BOTH
          },
          scene: makeScene(cfg)
        });
        if (fullscreenHost) {
          fullscreenHost.applyGame(game);
          if (game.events && typeof game.events.once === "function") game.events.once("destroy", fullscreenHost.restore);
        }
        return game;
      } catch (error) {
        if (fullscreenHost) fullscreenHost.restore();
        if (typeof globalsDisposer === "function") globalsDisposer();
        throw error;
      }
    };
  }

  // phaser4-facade-runtime:src/core/legacy-globals.js
  var ACCESSOR_NAMES = [
    "room_width",
    "room_height",
    "display_width",
    "display_height",
    "mouse_x",
    "mouse_y",
    "current_time",
    "delta_time",
    "delta_sec"
  ];
  function installGlobalAccessors(target, GM) {
    const getters = {
      room_width: () => GM._active ? GM._active.room_width : 0,
      room_height: () => GM._active ? GM._active.room_height : 0,
      display_width: () => GM._active ? GM._active.display_width : 0,
      display_height: () => GM._active ? GM._active.display_height : 0,
      mouse_x: () => GM._active ? GM._active.mouse_x : 0,
      mouse_y: () => GM._active ? GM._active.mouse_y : 0,
      current_time: () => GM._active ? GM._active.current_time : 0,
      delta_time: () => GM._active ? GM._active.delta_time : 0,
      delta_sec: () => GM._active ? GM._active.delta_sec : 0
    };
    for (const [name, getter] of Object.entries(getters)) {
      Object.defineProperty(target, name, {
        configurable: true,
        enumerable: true,
        get: getter
      });
    }
  }
  function descriptorsMatch(left, right) {
    if (!left || !right) return left === right;
    return left.value === right.value && left.get === right.get && left.set === right.set && left.enumerable === right.enumerable && left.configurable === right.configurable && left.writable === right.writable;
  }
  function createLegacyGlobalInstaller(deps) {
    const {
      root,
      GM,
      COLORS: COLORS2,
      ALIGN: ALIGN2,
      INPUT: INPUT2,
      math,
      active
    } = deps;
    return function installGlobals() {
      if (GM._globalsInstalled) return GM._globalsDisposer || (() => {
      });
      const values = Object.assign({}, COLORS2, ALIGN2, INPUT2, {
        clamp: math.clamp,
        lerp: math.lerp,
        choose: math.choose,
        random: math.random,
        random_range: math.random_range,
        irandom: math.irandom,
        irandom_range: math.irandom_range,
        degtorad: math.degtorad,
        radtodeg: math.radtodeg,
        sin: Math.sin,
        cos: Math.cos,
        tan: Math.tan,
        abs: Math.abs,
        floor: Math.floor,
        ceil: Math.ceil,
        round: Math.round,
        sqrt: Math.sqrt,
        dsin: math.dsin,
        dcos: math.dcos,
        dtan: math.dtan,
        point_distance: math.point_distance,
        point_direction: math.point_direction,
        lengthdir_x: math.lengthdir_x,
        lengthdir_y: math.lengthdir_y,
        point_in_rectangle: math.point_in_rectangle,
        /** @param {unknown} value */
        ord: (value) => String(value || "").toUpperCase().charCodeAt(0),
        load_sprite: function() {
          return active().load_sprite.apply(null, arguments);
        },
        load_sound: function() {
          return active().load_sound.apply(null, arguments);
        },
        load_spritesheet: function() {
          return active().load_spritesheet.apply(null, arguments);
        },
        draw_set_color: function() {
          return active().draw_set_color.apply(null, arguments);
        },
        draw_set_alpha: function() {
          return active().draw_set_alpha.apply(null, arguments);
        },
        draw_set_line_width: function() {
          return active().draw_set_line_width.apply(null, arguments);
        },
        draw_set_font: function() {
          return active().draw_set_font.apply(null, arguments);
        },
        draw_set_halign: function() {
          return active().draw_set_halign.apply(null, arguments);
        },
        draw_set_valign: function() {
          return active().draw_set_valign.apply(null, arguments);
        },
        draw_rectangle: function() {
          return active().draw_rectangle.apply(null, arguments);
        },
        draw_roundrect: function() {
          return active().draw_roundrect.apply(null, arguments);
        },
        draw_circle: function() {
          return active().draw_circle.apply(null, arguments);
        },
        draw_line: function() {
          return active().draw_line.apply(null, arguments);
        },
        draw_text: function() {
          return active().draw_text.apply(null, arguments);
        },
        draw_gui_rectangle: function() {
          return active().draw_gui_rectangle.apply(null, arguments);
        },
        draw_gui_text: function() {
          return active().draw_gui_text.apply(null, arguments);
        },
        draw_sprite: function() {
          return active().draw_sprite.apply(null, arguments);
        },
        draw_sprite_ext: function() {
          return active().draw_sprite_ext.apply(null, arguments);
        },
        button: function() {
          return active().button.apply(null, arguments);
        },
        button_center: function() {
          return active().button_center.apply(null, arguments);
        },
        nineslice_window: function() {
          return active().nineslice_window.apply(null, arguments);
        },
        modal_notice: function() {
          return active().modal_notice.apply(null, arguments);
        },
        modal_close_all: function() {
          return active().modal_close_all.apply(null, arguments);
        },
        ui_set_theme: function() {
          return active().ui_set_theme.apply(null, arguments);
        },
        ui_get_theme: function() {
          return active().ui_get_theme.apply(null, arguments);
        },
        ui_export_textures: function() {
          return active().ui_export_textures.apply(null, arguments);
        },
        ui_download_textures: function() {
          return active().ui_download_textures.apply(null, arguments);
        },
        curtain: function() {
          return active().curtain.apply(null, arguments);
        },
        curtain_active: function() {
          return active().curtain_active.apply(null, arguments);
        },
        instance_create_layer: function() {
          return active().instance_create_layer.apply(null, arguments);
        },
        instance_destroy: function() {
          return active().instance_destroy.apply(null, arguments);
        },
        instance_exists: function() {
          return active().instance_exists.apply(null, arguments);
        },
        instance_number: function() {
          return active().instance_number.apply(null, arguments);
        },
        instance_find: function() {
          return active().instance_find.apply(null, arguments);
        },
        alarm_set: function() {
          return active().alarm_set.apply(null, arguments);
        },
        keyboard_check: function() {
          return active().keyboard_check.apply(null, arguments);
        },
        keyboard_check_pressed: function() {
          return active().keyboard_check_pressed.apply(null, arguments);
        },
        keyboard_check_released: function() {
          return active().keyboard_check_released.apply(null, arguments);
        },
        mouse_check_button: function() {
          return active().mouse_check_button.apply(null, arguments);
        },
        mouse_check_button_pressed: function() {
          return active().mouse_check_button_pressed.apply(null, arguments);
        },
        mouse_check_button_released: function() {
          return active().mouse_check_button_released.apply(null, arguments);
        },
        show_debug_message: function() {
          return active().show_debug_message.apply(null, arguments);
        },
        tween: function() {
          return active().tween.apply(null, arguments);
        },
        wait: function() {
          return active().wait.apply(null, arguments);
        },
        every: function() {
          return active().every.apply(null, arguments);
        },
        sound_play: function() {
          return active().sound_play.apply(null, arguments);
        }
      });
      const names = [...Object.keys(values), ...ACCESSOR_NAMES];
      const previousDescriptors = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(root, name)]));
      for (const [name, descriptor] of previousDescriptors) {
        if (descriptor && descriptor.configurable === false) {
          throw new TypeError(`Cannot install legacy global '${name}' over a non-configurable host property.`);
        }
      }
      const installedDescriptors = /* @__PURE__ */ new Map();
      try {
        for (const [name, value] of Object.entries(values)) {
          Object.defineProperty(root, name, {
            configurable: true,
            enumerable: true,
            writable: true,
            value
          });
        }
        installGlobalAccessors(root, GM);
        for (const name of names) {
          const descriptor = Object.getOwnPropertyDescriptor(root, name);
          if (descriptor) installedDescriptors.set(name, descriptor);
        }
      } catch (error) {
        for (const [name, descriptor] of previousDescriptors) {
          if (descriptor) Object.defineProperty(root, name, descriptor);
          else delete root[name];
        }
        throw error;
      }
      let restored = false;
      GM._globalsDisposer = () => {
        if (restored) return;
        restored = true;
        for (const [name, descriptor] of previousDescriptors) {
          const current = Object.getOwnPropertyDescriptor(root, name);
          const installed = installedDescriptors.get(name);
          if (!descriptorsMatch(current, installed)) continue;
          if (descriptor) Object.defineProperty(root, name, descriptor);
          else delete root[name];
        }
        GM._globalsInstalled = false;
        GM._globalsDisposer = null;
      };
      GM._globalsInstalled = true;
      return GM._globalsDisposer;
    };
  }

  // phaser4-facade-runtime:src/core/runtime-state.js
  function createRuntimeState(scene, cfg) {
    const perf = shouldEnableRuntimePerfProbe(cfg) ? createRuntimePerfState() : null;
    return {
      scene,
      cfg,
      instanceError: (
        /** @type {any} */
        null
      ),
      world: null,
      screen: null,
      worldGfx: null,
      screenGfx: null,
      inputBlocker: null,
      worldText: null,
      screenText: null,
      worldSprites: null,
      screenSprites: null,
      worldLayers: /* @__PURE__ */ new Map(),
      screenLayers: /* @__PURE__ */ new Map(),
      layerRegistry: /* @__PURE__ */ new Map(),
      activeWorldLayer: "world",
      activeWorldContainer: null,
      activeScreenLayer: "hud",
      virtualJoysticks: /* @__PURE__ */ new Set(),
      cleanup: [],
      cleanupErrors: [],
      cleanedUp: false,
      modals: [],
      instances: [],
      instanceOwner: Symbol("gm-phaser4-runtime"),
      nextInstanceId: 1,
      currentInstance: null,
      stepFrame: 0,
      uiButtons: /* @__PURE__ */ new Map(),
      uiPanels: [],
      uiPanelCursor: 0,
      frameId: 0,
      currentTime: 0,
      deltaMs: 0,
      simulation: {
        accumulatorMs: 0,
        alpha: 0,
        stepsThisFrame: 0,
        fixedDeltaSec: 0
      },
      pointers: /* @__PURE__ */ new Map(),
      primaryPointerId: null,
      layout: {
        x: 0,
        y: 0,
        scale: 1,
        roomWidth: cfg.width,
        roomHeight: cfg.height,
        profile: "fixed",
        orientation: "portrait",
        scaleMode: "continuous"
      },
      viewport: createEmptyViewportSnapshot(),
      viewportInitialized: false,
      render: {
        cssWidth: 0,
        cssHeight: 0,
        width: 0,
        height: 0,
        resolution: 1,
        resizeInProgress: false,
        resizeDiagnostics: {
          events: 0,
          applied: 0,
          reentrySkips: 0,
          last: null,
          lastSignature: null
        }
      },
      draw: {
        color: 16777215,
        alpha: 1,
        lineWidth: 1,
        font: "sans-serif",
        size: 24,
        bold: false,
        halign: "left",
        valign: "top"
      },
      diagnostics: {
        invalidDraws: 0,
        lastInvalidDraw: null,
        nonFiniteSimulationValues: 0
      },
      mouse: {
        x: 0,
        y: 0,
        screenX: 0,
        screenY: 0,
        down: /* @__PURE__ */ Object.create(null),
        pressed: /* @__PURE__ */ Object.create(null),
        released: /* @__PURE__ */ Object.create(null)
      },
      inputGate: {
        pausedUntil: 0,
        // pointerId -> owner channel (joystick does not globally block input)
        capturedPointers: /* @__PURE__ */ Object.create(null),
        transitions: 0
      },
      keysDown: /* @__PURE__ */ Object.create(null),
      keysPressed: /* @__PURE__ */ Object.create(null),
      keysPressedRaw: /* @__PURE__ */ Object.create(null),
      keysReleased: /* @__PURE__ */ Object.create(null),
      physicalKeysDown: /* @__PURE__ */ Object.create(null),
      suppressedKeys: /* @__PURE__ */ Object.create(null),
      curtain: {
        alpha: cfg.curtain ? 1 : 0,
        visible: !!cfg.curtain,
        tweening: false
      },
      perf
    };
  }

  // phaser4-facade-runtime:src/core/curtain.js
  function curtain(text, fadeMs, state, api, scene, cfg, normalizeDelayMs2, COLORS2, ALIGN2, INPUT2) {
    if (!state.curtain.visible && state.curtain.alpha <= 0) return false;
    const pressed = typeof api.mouse_check_button_pressed_raw === "function" ? api.mouse_check_button_pressed_raw(INPUT2.mb_left) : api.mouse_check_button_pressed(INPUT2.mb_left);
    if (pressed) {
      dismissCurtain(state, scene, fadeMs, cfg, normalizeDelayMs2);
    }
    if (state.curtain.alpha > 0) {
      const previousAlpha = state.draw.alpha;
      const previousColor = state.draw.color;
      const previousSize = state.draw.size;
      const previousBold = state.draw.bold;
      const previousHalign = state.draw.halign;
      const previousValign = state.draw.valign;
      api.draw_set_alpha(state.curtain.alpha);
      api.draw_set_color(COLORS2.c_black);
      api.draw_gui_rectangle(0, 0, api.display_width, api.display_height, false);
      api.draw_set_color(COLORS2.c_white);
      api.draw_set_font("sans-serif", 40, true);
      api.draw_set_halign(ALIGN2.fa_center);
      api.draw_set_valign(ALIGN2.fa_middle);
      api.draw_gui_text(api.display_width / 2, api.display_height / 2, text || cfg.curtainText);
      state.draw.alpha = previousAlpha;
      state.draw.color = previousColor;
      state.draw.size = previousSize;
      state.draw.bold = previousBold;
      state.draw.halign = previousHalign;
      state.draw.valign = previousValign;
    }
    return state.curtain.visible;
  }
  function dismissCurtain(state, scene, fadeMs, cfg, normalizeDelayMs2) {
    if (!state.curtain.visible || state.curtain.tweening) return false;
    state.curtain.tweening = true;
    scene.tweens.add({
      targets: state.curtain,
      alpha: 0,
      duration: normalizeDelayMs2(fadeMs, cfg.curtainFadeMs, 0),
      ease: "Linear",
      onComplete: () => {
        state.curtain.visible = false;
        state.curtain.tweening = false;
      }
    });
    return true;
  }
  function curtain_active(state) {
    return state.curtain.visible && state.curtain.alpha > 0;
  }

  // src/index.global.js
  function validatePhaserLibrary(Phaser) {
    if (!Phaser || typeof Phaser.Game !== "function" || typeof Phaser.Scene !== "function") {
      throw new Error("GM runtime requires a Phaser library with Game and Scene constructors.");
    }
    return (
      /** @type {PhaserRuntime} */
      Phaser
    );
  }
  function installGMRuntime(root, Phaser) {
    "use strict";
    const PhaserLibrary = validatePhaserLibrary(Phaser);
    const existing = (
      /** @type {DynamicRecord | null} */
      root.GM || null
    );
    if (existing && existing.__gmFacadeMarker === true) {
      if (existing.version !== RUNTIME_VERSION) {
        throw new Error(
          `Incompatible GM facade already installed (found ${existing.version}, expected ${RUNTIME_VERSION}).`
        );
      }
      if (existing.__phaserLibrary && existing.__phaserLibrary !== PhaserLibrary) {
        throw new Error("GM facade already installed against a different Phaser instance.");
      }
      return existing;
    }
    if (existing && existing.__gmFacadeMarker !== true) {
      throw new Error("root.GM is already occupied by an incompatible object.");
    }
    if (root.Phaser && root.Phaser !== PhaserLibrary) {
      throw new Error("GM runtime received a Phaser instance that conflicts with the host global Phaser.");
    }
    root.Phaser = PhaserLibrary;
    const GM = {
      version: RUNTIME_VERSION,
      phaserVersion: PhaserLibrary.VERSION || "unknown",
      __gmFacadeMarker: true,
      __phaserLibrary: PhaserLibrary,
      _active: null,
      _game: null,
      _globalsInstalled: false,
      _globalsDisposer: null
    };
    const uiToolkit = createUiToolkit();
    const GMButtonObject = createRuntimeButtonClass(PhaserLibrary);
    const mathApi = createMathApi();
    function active() {
      if (!GM._active) {
        throw new Error("GM.start() must run before using facade functions.");
      }
      return GM._active;
    }
    function activeOrNull() {
      return GM._active || null;
    }
    function callActive(method, args) {
      return (
        /** @type {Record<string, any>} */
        active()[method].apply(null, args)
      );
    }
    function defineReadonly(target, name, getter) {
      Object.defineProperty(target, name, {
        configurable: true,
        enumerable: true,
        get: getter
      });
    }
    const installGlobals = createLegacyGlobalInstaller({
      root,
      GM,
      COLORS,
      ALIGN,
      INPUT,
      math: mathApi,
      active: (
        /** @type {() => Record<string, Function>} */
        /** @type {unknown} */
        active
      )
    });
    function makeRuntime(scene, cfg) {
      const state = createRuntimeState(scene, cfg);
      const worldLayers = createWorldLayerManager(scene, state);
      const selectWorldLayer = worldLayers.select;
      const screenLayers = createScreenLayerManager(scene, state);
      function selectScreenLayer(name, depth) {
        const layer = screenLayers.ensure(name, depth);
        return screenLayers.select(layer.name);
      }
      function activeScreenLayer() {
        return state.screenLayers.get(state.activeScreenLayer) || screenLayers.ensure("hud");
      }
      function updateVirtualJoysticks() {
        for (const joystick of state.virtualJoysticks) {
          if (!joystick || typeof joystick.update !== "function") continue;
          joystick.update();
        }
      }
      function suppressHeldKeys() {
        for (const key of Object.keys(state.keysDown)) {
          if (state.keysDown[key]) state.suppressedKeys[key] = true;
        }
        state.keysDown = /* @__PURE__ */ Object.create(null);
        state.keysPressed = /* @__PURE__ */ Object.create(null);
        state.keysPressedRaw = /* @__PURE__ */ Object.create(null);
        state.keysReleased = /* @__PURE__ */ Object.create(null);
      }
      function clearTransientInput() {
        state.mouse.down = /* @__PURE__ */ Object.create(null);
        state.mouse.pressed = /* @__PURE__ */ Object.create(null);
        state.mouse.released = /* @__PURE__ */ Object.create(null);
        state.keysDown = /* @__PURE__ */ Object.create(null);
        state.keysPressed = /* @__PURE__ */ Object.create(null);
        state.keysPressedRaw = /* @__PURE__ */ Object.create(null);
        state.keysReleased = /* @__PURE__ */ Object.create(null);
        state.physicalKeysDown = /* @__PURE__ */ Object.create(null);
        state.suppressedKeys = /* @__PURE__ */ Object.create(null);
        if (state.pointers instanceof Map) {
          for (const pointer of state.pointers.values()) {
            pointer.active = false;
            pointer.down = false;
            pointer.pressed = false;
            pointer.released = false;
          }
        }
        state.primaryPointerId = null;
      }
      function recoverInputFocus() {
        state.inputGate.capturedPointers = /* @__PURE__ */ Object.create(null);
        state.inputGate.transitions = 0;
        state.inputGate.pausedUntil = 0;
        clearTransientInput();
        if (state.pointers instanceof Map) state.pointers.clear();
        state.primaryPointerId = null;
        if (api && typeof api.update_input_blocker === "function") api.update_input_blocker();
      }
      function captureBlocksGameplay(owner) {
        if (owner === true || owner === void 0 || owner === null) return true;
        const channel = String(owner);
        return channel === "modal" || channel === "button" || channel === "system" || channel === "transition" || channel === "gameplay";
      }
      function hasBlockingPointerCapture() {
        for (const owner of Object.values(state.inputGate.capturedPointers || {})) {
          if (captureBlocksGameplay(
            /** @type {any} */
            owner
          )) return true;
        }
        return false;
      }
      function trackPointer(pointer, flags = {}) {
        if (!pointer) return null;
        const id = pointerGateKey(pointer);
        const scale = state.layout.scale || 1;
        const resolution = state.render.resolution || 1;
        const screenX = Number(pointer.x) / resolution;
        const screenY = Number(pointer.y) / resolution;
        const roomX = (screenX - state.layout.x) / scale;
        const roomY = (screenY - state.layout.y) / scale;
        let record = state.pointers.get(id);
        if (!record) {
          record = createPointerRecord(id, {
            x: roomX,
            y: roomY,
            screenX,
            screenY,
            button: buttonFromPointer(pointer),
            kind: inferPointerKind(pointer),
            time: state.currentTime
          });
          state.pointers.set(id, record);
        } else {
          record.screenX = screenX;
          record.screenY = screenY;
          record.x = roomX;
          record.y = roomY;
          record.button = buttonFromPointer(pointer);
          record.kind = inferPointerKind(pointer);
          record.active = true;
        }
        if (flags.down === true) {
          applyPointerDown(record, { x: roomX, y: roomY, time: state.currentTime });
        }
        if (flags.released === true) {
          applyPointerRelease(record);
        }
        state.primaryPointerId = rememberPrimaryPointerId(state.primaryPointerId, state.pointers, id, flags);
        return record;
      }
      function pruneUiButtons() {
        for (const [id, button] of Array.from(state.uiButtons.entries())) {
          if (Number(button.configuredFrame || 0) === Number(state.frameId || 0)) continue;
          try {
            if (typeof button.destroy === "function") button.destroy(true);
          } catch (error) {
            recordRuntimeCleanupError(state, error, "button_prune", "end_frame");
          }
          state.uiButtons.delete(id);
        }
      }
      function runGameStep(deltaSec, phase) {
        state.instanceError = null;
        try {
          if (typeof cfg.step === "function") cfg.step(api, deltaSec);
          api.stepInstances();
        } catch (error) {
          if (typeof cfg.onError === "function") {
            cfg.onError(error, {
              phase,
              frame: state.frameId,
              time: state.currentTime,
              ...runtimeInstanceErrorContext(state, error)
            });
          }
          throw error;
        } finally {
          state.currentInstance = null;
        }
      }
      function hideUiPanels() {
        state.uiPanelCursor = 0;
        for (const panel of state.uiPanels) {
          if (panel && typeof panel.setVisible === "function") panel.setVisible(false);
        }
      }
      function destroyUiPanels(reason) {
        const panels = state.uiPanels.slice();
        state.uiPanels = [];
        state.uiPanelCursor = 0;
        for (const panel of panels) {
          try {
            if (panel && typeof panel.destroy === "function") panel.destroy(true);
          } catch (error) {
            recordRuntimeCleanupError(state, error, "panel_destroy", reason || "panel_reset");
          }
        }
      }
      const api = {
        state,
        scene,
        cfg,
        get game() {
          return scene.sys && scene.sys.game ? scene.sys.game : GM._game;
        },
        get room_width() {
          return state.layout.roomWidth || cfg.width;
        },
        get room_height() {
          return state.layout.roomHeight || cfg.height;
        },
        get display_width() {
          return state.render.cssWidth || (scene.scale ? scene.scale.width : 0);
        },
        get display_height() {
          return state.render.cssHeight || (scene.scale ? scene.scale.height : 0);
        },
        get layout_profile() {
          return state.layout.profile || "fixed";
        },
        get orientation() {
          return state.layout.orientation || "portrait";
        },
        get layout_scale() {
          return state.layout.scale || 1;
        },
        get mouse_x() {
          return state.mouse.x;
        },
        get mouse_y() {
          return state.mouse.y;
        },
        get current_time() {
          return state.currentTime;
        },
        get delta_time() {
          return state.deltaMs;
        },
        get delta_sec() {
          return state.deltaMs / 1e3;
        },
        cleanup(reason) {
          if (!runRuntimeCleanup(state, reason || "cleanup")) return api;
          for (const modal of state.modals.slice()) {
            try {
              if (typeof modal.destroy === "function") modal.destroy(reason || "cleanup");
            } catch (error) {
              recordRuntimeCleanupError(state, error, "modal_destroy", reason || "cleanup");
            }
          }
          state.modals = [];
          for (const inst of state.instances.slice()) {
            try {
              destroyRuntimeInstance(state, api, inst);
            } catch (error) {
              recordRuntimeCleanupError(state, error, "instance_destroy", reason || "cleanup");
            }
          }
          state.instances = [];
          for (const buttonObject of state.uiButtons.values()) {
            try {
              if (buttonObject && typeof buttonObject.destroy === "function") buttonObject.destroy();
            } catch (error) {
              recordRuntimeCleanupError(state, error, "button_destroy", reason || "cleanup");
            }
          }
          state.uiButtons.clear();
          destroyUiPanels(reason || "cleanup");
          for (const joystick of state.virtualJoysticks) {
            try {
              if (joystick && typeof joystick.destroy === "function") joystick.destroy();
            } catch (error) {
              recordRuntimeCleanupError(state, error, "virtual_joystick_destroy", reason || "cleanup");
            }
          }
          state.virtualJoysticks.clear();
          try {
            if (state.world && typeof state.world.destroy === "function") state.world.destroy(true);
          } catch (error) {
            recordRuntimeCleanupError(state, error, "world_destroy", reason || "cleanup");
          }
          try {
            if (state.screen && typeof state.screen.destroy === "function") state.screen.destroy(true);
          } catch (error) {
            recordRuntimeCleanupError(state, error, "screen_destroy", reason || "cleanup");
          }
          state.world = null;
          state.screen = null;
          state.worldGfx = null;
          state.screenGfx = null;
          state.screenText = null;
          state.screenSprites = null;
          state.inputBlocker = null;
          state.currentInstance = null;
          state.worldLayers.clear();
          state.screenLayers.clear();
          state.activeWorldContainer = null;
          if (GM._active === api) GM._active = null;
          return api;
        },
        mount() {
          if (state.cleanedUp) return api;
          state.world = scene.add.container(0, 0);
          selectWorldLayer("world", 0);
          state.screen = scene.add.container(0, 0);
          state.screen.setDepth(1e5);
          for (const [name, depth] of Object.entries(DEFAULT_SCREEN_LAYERS)) {
            screenLayers.ensure(name, depth);
          }
          selectScreenLayer("hud");
          state.inputBlocker = scene.add.rectangle(0, 0, 1, 1, 0, 0).setOrigin(0, 0).setInteractive();
          state.inputBlocker.input.enabled = false;
          const onBlockerPointerDown = (pointer, localX, localY, event) => {
            consumeInputEvent(pointer, event);
            if (api.curtain_active()) {
              api.updatePointer(pointer);
              const button = buttonFromPointer(pointer);
              state.mouse.down[button] = true;
              state.mouse.pressed[button] = true;
              api.consume_pointer(void 0, pointer, true);
              return;
            }
            api.consume_pointer(void 0, pointer);
          };
          const onBlockerPointerUp = (pointer, localX, localY, event) => {
            consumeInputEvent(pointer, event);
            api.release_pointer(pointer, void 0, api.curtain_active());
          };
          onRuntimeEvent(state, state.inputBlocker, "pointerdown", onBlockerPointerDown);
          onRuntimeEvent(state, state.inputBlocker, "pointerup", onBlockerPointerUp);
          state.screenLayers.get("hud").container.add(state.inputBlocker);
          if (scene.input.mouse && scene.input.mouse.disableContextMenu) {
            scene.input.mouse.disableContextMenu();
          }
          if (scene.input && typeof scene.input.setTopOnly === "function") {
            scene.input.setTopOnly(true);
          } else if (scene.input) {
            scene.input.topOnly = true;
          }
          if (scene.input && typeof scene.input.addPointer === "function") {
            scene.input.addPointer(2);
          }
          onRuntimeEvent(state, scene.scale, "resize", () => api.layout("phaser-scale-resize"));
          onRuntimeEvent(
            state,
            scene.input,
            "pointermove",
            /** @param {any} pointer */
            ((pointer) => api.updatePointer(pointer))
          );
          onRuntimeEvent(
            state,
            scene.input,
            "pointerdown",
            /** @param {any} pointer */
            ((pointer) => {
              trackPointer(pointer, { down: true });
              api.updatePointer(pointer);
              const button = buttonFromPointer(pointer);
              if (api.curtain_active()) {
                state.mouse.down[button] = true;
                state.mouse.pressed[button] = true;
                api.consume_pointer(void 0, pointer, true, "system");
                return;
              }
              if (api.input_blocked()) {
                api.consume_pointer(void 0, pointer, false, "system");
                return;
              }
              state.mouse.down[button] = true;
              state.mouse.pressed[button] = true;
            })
          );
          onRuntimeEvent(
            state,
            scene.input,
            "pointerup",
            /** @param {any} pointer */
            ((pointer) => {
              const record = trackPointer(pointer, { released: true });
              api.updatePointer(pointer);
              const button = buttonFromPointer(pointer);
              state.mouse.down[button] = false;
              if (pointer.wasCanceled) {
                api.release_pointer(pointer, void 0, true);
                if (record) {
                  record.released = false;
                  record.active = false;
                }
                state.mouse.pressed[button] = false;
                state.mouse.released[button] = false;
                return;
              }
              state.mouse.released[button] = true;
              if (api.input_blocked()) {
                api.release_pointer(pointer, void 0, api.curtain_active());
                return;
              }
            })
          );
          onRuntimeEvent(
            state,
            scene.input,
            "pointerupoutside",
            /** @param {any} pointer */
            ((pointer) => {
              trackPointer(pointer, { released: true });
              api.updatePointer(pointer);
              const button = buttonFromPointer(pointer);
              state.mouse.down[button] = false;
              state.mouse.released[button] = true;
              api.release_pointer(pointer, void 0, true);
            })
          );
          onRuntimeEvent(
            state,
            scene.input,
            "pointercancel",
            /** @param {any} pointer */
            ((pointer) => {
              if (pointer) {
                trackPointer(pointer, { released: true });
                api.release_pointer(pointer, void 0, true);
              } else {
                recoverInputFocus();
              }
            })
          );
          onRuntimeEvent(state, scene.input, "gameout", () => recoverInputFocus());
          if (scene.input.keyboard) {
            onRuntimeEvent(
              state,
              scene.input.keyboard,
              "keydown",
              /** @param {any} event */
              ((event) => {
                const key = normalizeKey(event);
                if (!state.physicalKeysDown[key]) state.keysPressedRaw[key] = true;
                state.physicalKeysDown[key] = true;
                if (api.input_blocked()) {
                  state.suppressedKeys[key] = true;
                  state.keysDown[key] = false;
                  return;
                }
                if (!state.keysDown[key]) state.keysPressed[key] = true;
                state.keysDown[key] = true;
              })
            );
            onRuntimeEvent(
              state,
              scene.input.keyboard,
              "keyup",
              /** @param {any} event */
              ((event) => {
                const key = normalizeKey(event);
                delete state.physicalKeysDown[key];
                if (state.suppressedKeys[key]) {
                  delete state.suppressedKeys[key];
                  state.keysDown[key] = false;
                  return;
                }
                state.keysDown[key] = false;
                state.keysReleased[key] = true;
              })
            );
          }
          onRuntimeDomEvent(state, root, "blur", () => recoverInputFocus());
          const documentTarget = (
            /** @type {any} */
            root.document
          );
          onRuntimeDomEvent(state, documentTarget, "visibilitychange", () => {
            if (documentTarget.hidden) {
              recoverInputFocus();
              return;
            }
            state.simulation.accumulatorMs = 0;
          });
          onceRuntimeEvent(state, scene.events, "shutdown", () => api.cleanup("scene_shutdown"));
          onceRuntimeEvent(state, scene.events, "destroy", () => api.cleanup("scene_destroy"));
          api.layout("mount", false);
          return api;
        },
        layout(source = "api", notify = true) {
          const render = syncRenderResolution(
            scene,
            state,
            cfg,
            /** @type {Window & typeof globalThis} */
            /** @type {unknown} */
            root,
            source
          );
          const resolution = render.resolution || 1;
          const w = render.cssWidth || scene.scale.width;
          const h = render.cssHeight || scene.scale.height;
          const parent = scene.game && scene.game.canvas ? scene.game.canvas.parentElement : null;
          const documentLike = (
            /** @type {any} */
            root.document
          );
          const insetSource = parent || documentLike && documentLike.documentElement || null;
          const next = resolveRoomLayout(w, h, cfg, readSafeInsets(root, insetSource));
          state.layout.scale = next.scale;
          state.layout.x = next.x;
          state.layout.y = next.y;
          state.layout.roomWidth = next.roomWidth;
          state.layout.roomHeight = next.roomHeight;
          state.layout.profile = next.profile;
          state.layout.orientation = next.orientation;
          state.layout.scaleMode = next.scaleMode;
          const previousViewport = state.viewportInitialized ? copyViewportSnapshot(state.viewport) : void 0;
          state.viewport = copyViewportSnapshot(next.viewport);
          if (state.world) {
            state.world.setPosition(state.layout.x * resolution, state.layout.y * resolution);
            state.world.setScale(state.layout.scale * resolution);
          }
          if (state.screen) {
            state.screen.setPosition(0, 0);
            state.screen.setScale(resolution);
          }
          if (state.inputBlocker) {
            state.inputBlocker.setSize(w, h);
            state.inputBlocker.setPosition(0, 0);
          }
          scene.cameras.main.setViewport(0, 0, render.width || w, render.height || h);
          for (const modal of state.modals) modal.layout();
          const viewportChanged = !previousViewport || JSON.stringify(previousViewport) !== JSON.stringify(state.viewport);
          state.viewportInitialized = true;
          if (notify && (viewportChanged || source === "create") && typeof cfg.layout === "function") {
            try {
              const callbackPreviousViewport = source === "create" ? void 0 : previousViewport;
              cfg.layout(api, copyViewportSnapshot(state.viewport), callbackPreviousViewport);
            } catch (error) {
              if (typeof cfg.onError === "function") cfg.onError(error, { phase: "layout", frame: state.frameId, time: state.currentTime });
              throw error;
            }
          }
          return api;
        },
        updatePointer(pointer) {
          const record = trackPointer(pointer);
          if (!record) return api;
          state.mouse.screenX = record.screenX;
          state.mouse.screenY = record.screenY;
          state.mouse.x = record.x;
          state.mouse.y = record.y;
          return api;
        },
        input_blocked() {
          return state.modals.length > 0 || state.inputGate.transitions > 0 || hasBlockingPointerCapture() || state.currentTime < state.inputGate.pausedUntil || curtain_active(
            /** @type {any} */
            state
          );
        },
        update_input_blocker() {
          if (!state.inputBlocker || !state.inputBlocker.input) return api;
          state.inputBlocker.input.enabled = api.input_blocked();
          return api;
        },
        clear_pointer_state() {
          state.mouse.down = /* @__PURE__ */ Object.create(null);
          state.mouse.pressed = /* @__PURE__ */ Object.create(null);
          state.mouse.released = /* @__PURE__ */ Object.create(null);
          return api;
        },
        pause_input(ms, preservePointerState) {
          const blockMs = normalizeDelayMs(ms, 120, 0);
          state.inputGate.pausedUntil = Math.max(state.inputGate.pausedUntil, state.currentTime + blockMs);
          suppressHeldKeys();
          if (!preservePointerState) api.clear_pointer_state();
          api.update_input_blocker();
          return api;
        },
        consume_pointer(ms, pointer, preservePointerState, owner) {
          if (pointer) {
            const id = pointerGateKey(pointer);
            const channel = owner === void 0 || owner === null ? "system" : owner;
            state.inputGate.capturedPointers[id] = channel === true ? "system" : String(channel);
            const record = trackPointer(pointer, { down: true });
            if (record) record.owner = state.inputGate.capturedPointers[id];
          }
          api.pause_input(ms, preservePointerState);
          return api;
        },
        release_pointer(pointer, ms, preservePointerState, owner) {
          if (pointer) {
            const id = pointerGateKey(pointer);
            const current = state.inputGate.capturedPointers[id];
            if (owner === void 0 || owner === null || !current || current === String(owner) || owner === true) {
              delete state.inputGate.capturedPointers[id];
            }
            trackPointer(pointer, { released: true });
          }
          api.pause_input(ms, preservePointerState);
          return api;
        },
        get_pointer(id) {
          if (id === void 0 || id === null) return null;
          return state.pointers.get(String(id)) || null;
        },
        active_pointers() {
          return Array.from(state.pointers.values()).filter((pointer) => pointer && pointer.active);
        },
        capture_pointer(id, owner) {
          const key = String(id);
          const channel = owner === void 0 || owner === null ? "system" : String(owner);
          state.inputGate.capturedPointers[key] = channel;
          const record = state.pointers.get(key);
          if (record) record.owner = channel;
          api.update_input_blocker();
          return api;
        },
        release_pointer_id(id, owner) {
          const key = String(id);
          const current = state.inputGate.capturedPointers[key];
          if (owner === void 0 || owner === null || !current || current === String(owner)) {
            delete state.inputGate.capturedPointers[key];
          }
          const record = state.pointers.get(key);
          if (record) record.owner = null;
          api.update_input_blocker();
          return api;
        },
        define_layer(name, depth) {
          if (name && typeof name === "object" && !Array.isArray(name) && depth === void 0) {
            const pending = Object.entries(name).map(([rawName, rawDepth]) => {
              const layerName2 = String(rawName || "").trim();
              if (!layerName2) throw new TypeError("GM.layer.define requires non-empty layer names.");
              const layerDepth2 = Number(rawDepth);
              if (!Number.isFinite(layerDepth2)) {
                throw new TypeError(`GM.layer.define requires a finite depth for ${layerName2}.`);
              }
              return (
                /** @type {[string, number]} */
                [layerName2, layerDepth2]
              );
            });
            if (pending.length === 0) throw new TypeError("GM.layer.define requires at least one layer.");
            for (const [layerName2, layerDepth2] of pending) {
              state.layerRegistry.set(layerName2, layerDepth2);
              worldLayers.ensure(layerName2, layerDepth2);
            }
            return api;
          }
          const layerName = String(name || "").trim();
          if (!layerName) throw new TypeError("GM.layer.define requires a non-empty layer name.");
          const layerDepth = Number(depth);
          if (!Number.isFinite(layerDepth)) throw new TypeError("GM.layer.define requires a finite depth.");
          state.layerRegistry.set(layerName, layerDepth);
          worldLayers.ensure(layerName, layerDepth);
          return api;
        },
        begin_input_transition(ms) {
          let finished = false;
          state.inputGate.transitions += 1;
          api.pause_input(ms);
          return () => {
            if (finished) return;
            finished = true;
            state.inputGate.transitions = Math.max(0, state.inputGate.transitions - 1);
            api.pause_input(ms);
          };
        },
        clear_input_gate() {
          recoverInputFocus();
          return api;
        },
        beginDraw() {
          worldLayers.beginFrame();
          screenLayers.beginFrame();
          hideUiPanels();
          for (const button of state.uiButtons.values()) button.beginFrame();
          selectWorldLayer("world");
          selectScreenLayer("hud");
          api.resetDrawState();
          if (cfg.stage) {
            api.drawStage();
          }
          return api;
        },
        endFrame() {
          state.mouse.pressed = /* @__PURE__ */ Object.create(null);
          state.mouse.released = /* @__PURE__ */ Object.create(null);
          state.keysPressed = /* @__PURE__ */ Object.create(null);
          state.keysPressedRaw = /* @__PURE__ */ Object.create(null);
          state.keysReleased = /* @__PURE__ */ Object.create(null);
          if (state.pointers instanceof Map) {
            for (const record of state.pointers.values()) endPointerFrame(record);
          }
          const primary = state.primaryPointerId && state.pointers.get(state.primaryPointerId);
          if (!primary || !primary.down && !primary.released && !primary.active) {
            state.primaryPointerId = null;
          }
          pruneUiButtons();
          return api;
        },
        resetDrawState() {
          resetRuntimeDrawState(state);
          return api;
        },
        applyFill(gfx) {
          applyRuntimeFill(state, gfx);
          return api;
        },
        applyStroke(gfx) {
          applyRuntimeStroke(state, gfx);
          return api;
        },
        drawStage() {
          drawRuntimeStage(state, cfg, state.worldGfx, api.room_width, api.room_height);
          return api;
        },
        tick(time, delta) {
          if (state.cleanedUp) return api;
          state.frameId += 1;
          state.currentTime = time;
          const maxDelta = Number.isFinite(Number(cfg.maxFrameDeltaMs)) ? Number(cfg.maxFrameDeltaMs) : 100;
          const clampedDelta = Math.min(Math.max(0, Number(delta) || 0), Math.max(0, maxDelta));
          state.deltaMs = clampedDelta;
          state.simulation.stepsThisFrame = 0;
          beginRuntimePerfFrame(state, clampedDelta);
          api.update_input_blocker();
          try {
            if (cfg.curtain && api.curtain_active() && state.mouse.pressed[INPUT.mb_left]) {
              dismissCurtain(
                /** @type {any} */
                state,
                scene,
                cfg.curtainFadeMs,
                /** @type {any} */
                cfg,
                normalizeDelayMs
              );
            }
            beginRuntimePerfSection(state, "step");
            try {
              updateVirtualJoysticks();
              if (typeof cfg.input === "function") {
                try {
                  cfg.input(api);
                } catch (error) {
                  if (typeof cfg.onError === "function") cfg.onError(error, { phase: "input", frame: state.frameId, time: state.currentTime });
                  throw error;
                }
              }
              const simulationHz = Number(cfg.simulationHz) || 0;
              if (simulationHz > 0) {
                const stepMs = 1e3 / simulationHz;
                const maxSteps = Math.max(1, Number(cfg.maxCatchUpSteps) || 5);
                state.simulation.fixedDeltaSec = stepMs / 1e3;
                state.simulation.accumulatorMs += clampedDelta;
                let steps = 0;
                while (state.simulation.accumulatorMs >= stepMs && steps < maxSteps) {
                  state.simulation.accumulatorMs -= stepMs;
                  runGameStep(stepMs / 1e3, "step");
                  steps += 1;
                }
                if (steps >= maxSteps) state.simulation.accumulatorMs = 0;
                state.simulation.stepsThisFrame = steps;
                state.simulation.alpha = stepMs > 0 ? state.simulation.accumulatorMs / stepMs : 0;
              } else {
                state.simulation.fixedDeltaSec = 0;
                state.simulation.alpha = 0;
                runGameStep(clampedDelta / 1e3, "step");
                state.simulation.stepsThisFrame = 1;
              }
            } finally {
              endRuntimePerfSection(state, "step");
              state.currentInstance = null;
            }
            api.beginDraw();
            beginRuntimePerfSection(state, "draw");
            state.instanceError = null;
            try {
              if (typeof cfg.draw === "function") cfg.draw(api);
              selectWorldLayer("world");
              api.drawInstances();
            } catch (error) {
              if (typeof cfg.onError === "function") {
                cfg.onError(error, { phase: "draw", frame: state.frameId, time: state.currentTime, ...runtimeInstanceErrorContext(state, error) });
              }
              throw error;
            } finally {
              endRuntimePerfSection(state, "draw");
              state.currentInstance = null;
              selectWorldLayer("world");
            }
            beginRuntimePerfSection(state, "ui");
            try {
              if (typeof cfg.ui === "function") cfg.ui(api);
              if (cfg.curtain) api.curtain(cfg.curtainText);
              if (typeof cfg.gui === "function") cfg.gui(api);
            } catch (error) {
              if (typeof cfg.onError === "function") {
                cfg.onError(error, { phase: "ui", frame: state.frameId, time: state.currentTime });
              }
              throw error;
            } finally {
              endRuntimePerfSection(state, "ui");
              state.currentInstance = null;
            }
            worldLayers.publishTextDiagnostics();
            screenLayers.publishTextDiagnostics();
          } finally {
            api.endFrame();
            finalizeRuntimePerfFrame(state);
            state.currentInstance = null;
          }
          return api;
        },
        stepInstances() {
          stepRuntimeInstances(state, api);
          return api;
        },
        drawInstances() {
          drawRuntimeInstances(state, api);
          return api;
        },
        load_sprite(key, url) {
          scene.load.image(key, url);
          return api;
        },
        load_sound(key, url) {
          scene.load.audio(key, url);
          return api;
        },
        load_spritesheet(key, url, frameWidth, frameHeight) {
          scene.load.spritesheet(key, url, { frameWidth, frameHeight });
          return api;
        },
        draw_set_color(value) {
          setRuntimeDrawColor(state, value);
          return api;
        },
        draw_set_alpha(value) {
          setRuntimeDrawAlpha(state, value);
          return api;
        },
        draw_set_line_width(value) {
          setRuntimeDrawLineWidth(state, value);
          return api;
        },
        draw_set_font(font, size, bold) {
          setRuntimeDrawFont(state, font, size, bold);
          return api;
        },
        draw_set_halign(value) {
          setRuntimeDrawHAlign(state, value);
          return api;
        },
        draw_set_valign(value) {
          setRuntimeDrawVAlign(state, value);
          return api;
        },
        draw_rectangle(x1, y1, x2, y2, outline) {
          drawRuntimeRectangle(state, state.worldGfx, x1, y1, x2, y2, outline);
          return api;
        },
        draw_roundrect(x1, y1, x2, y2, radius, outline) {
          drawRuntimeRoundRect(state, state.worldGfx, x1, y1, x2, y2, radius, outline);
          return api;
        },
        draw_circle(x, y, radius, outline) {
          drawRuntimeCircle(state, state.worldGfx, x, y, radius, outline);
          return api;
        },
        draw_line(x1, y1, x2, y2, options) {
          drawRuntimeLine(state, state.worldGfx, x1, y1, x2, y2, options);
          return api;
        },
        draw_polyline(points, options) {
          drawRuntimePolyline(state, state.worldGfx, points, options);
          return api;
        },
        draw_text(x, y, text) {
          return drawRuntimeText(state, state.worldText, state.world, x, y, text);
        },
        draw_text_ext(x, y, text, options) {
          return drawRuntimeTextExt(state, state.worldText, state.world, x, y, text, options);
        },
        draw_text_fit(x, y, text, options) {
          return drawRuntimeTextFit(state, state.worldText, state.world, x, y, text, options);
        },
        draw_gui_rectangle(x1, y1, x2, y2, outline) {
          drawRuntimeRectangle(state, state.screenGfx, x1, y1, x2, y2, outline);
          return api;
        },
        select_gui_layer(name, depth) {
          selectScreenLayer(name, depth);
          return api;
        },
        draw_gui_roundrect(x1, y1, x2, y2, radius, outline) {
          drawRuntimeRoundRect(state, state.screenGfx, x1, y1, x2, y2, radius, outline);
          return api;
        },
        draw_gui_circle(x, y, radius, outline) {
          drawRuntimeCircle(state, state.screenGfx, x, y, radius, outline);
          return api;
        },
        draw_gui_line(x1, y1, x2, y2, options) {
          drawRuntimeLine(state, state.screenGfx, x1, y1, x2, y2, options);
          return api;
        },
        draw_gui_text(x, y, text) {
          return drawRuntimeText(state, state.screenText, activeScreenLayer().container, x, y, text);
        },
        draw_gui_text_ext(x, y, text, options) {
          return drawRuntimeTextExt(state, state.screenText, activeScreenLayer().container, x, y, text, options);
        },
        draw_gui_text_fit(x, y, text, options) {
          return drawRuntimeTextFit(state, state.screenText, activeScreenLayer().container, x, y, text, options);
        },
        draw_sprite(key, frame, x, y) {
          return api.draw_sprite_ext(key, frame, x, y, 1, 1, 0, 16777215, 1);
        },
        draw_sprite_ext(key, frame, x, y, xscale, yscale, rotation, color, alpha) {
          return drawRuntimeSpriteExt(state, state.worldSprites, key, frame, x, y, xscale, yscale, rotation, color, alpha);
        },
        render_layer(name, depth) {
          selectWorldLayer(name, depth);
          return api;
        },
        button(x, y, w, h, text, onTap, options) {
          options = options || {};
          const id = options.id || [x, y, w, h, text].join(":");
          let buttonObject = state.uiButtons.get(id);
          if (!buttonObject) {
            buttonObject = new GMButtonObject(
              scene,
              api,
              /** @type {any} */
              state,
              id
            );
            scene.add.existing(buttonObject);
            state.activeWorldContainer.add(buttonObject);
            state.uiButtons.set(id, buttonObject);
          }
          if (buttonObject.parentContainer !== state.activeWorldContainer) {
            state.activeWorldContainer.add(buttonObject);
          }
          buttonObject.configure(x, y, w, h, text, options);
          const pressed = buttonObject.consumePress();
          if (pressed && typeof onTap === "function") onTap(api);
          return pressed;
        },
        button_center(x, y, w, h, text, onTap, options) {
          return api.button(x - w / 2, y - h / 2, w, h, text, onTap, options);
        },
        nineslice_window(x, y, w, h, options) {
          const panelOptions = options || {};
          const index = state.uiPanelCursor++;
          const signature = JSON.stringify(panelOptions);
          let item = state.uiPanels[index];
          if (!item || item.__gmNineSliceRuntimeSignature !== signature) {
            if (item && typeof item.destroy === "function") item.destroy(true);
            item = uiToolkit.createNineSliceObject(scene, x, y, w, h, panelOptions);
            item.__gmNineSliceRuntimeSignature = signature;
            state.uiPanels[index] = item;
            state.screenLayers.get("overlay").container.add(item);
          } else {
            item.setPosition?.(x, y);
            if (typeof item.setSize === "function") item.setSize(w, h);
            else if (typeof item.setDisplaySize === "function") item.setDisplaySize(w, h);
          }
          item.setVisible?.(true);
          return item;
        },
        modal_notice(title, message, options) {
          if (title && typeof title === "object") {
            return createModal(
              api,
              /** @type {any} */
              state,
              title,
              /** @type {any} */
              uiToolkit
            );
          }
          return createModal(
            api,
            /** @type {any} */
            state,
            Object.assign({}, options || {}, { title, message }),
            /** @type {any} */
            uiToolkit
          );
        },
        modal_close_all() {
          for (const modal of state.modals.slice()) modal.close("close_all");
          return api;
        },
        ui_set_theme(theme) {
          uiToolkit.setTheme(theme);
          destroyUiPanels("theme_change");
          uiToolkit.ensureTextures(scene, true);
          return api;
        },
        ui_get_theme() {
          return uiToolkit.getTheme();
        },
        ui_export_textures() {
          uiToolkit.ensureTextures(scene);
          return uiToolkit.exportTextures();
        },
        ui_download_textures(prefix) {
          uiToolkit.ensureTextures(scene);
          return uiToolkit.downloadTextures(prefix);
        },
        curtain(text, fadeMs) {
          const previousLayer = state.activeScreenLayer;
          selectScreenLayer("fade");
          try {
            return curtain(
              text,
              fadeMs,
              /** @type {any} */
              state,
              api,
              scene,
              /** @type {any} */
              cfg,
              normalizeDelayMs,
              COLORS,
              ALIGN,
              INPUT
            );
          } finally {
            selectScreenLayer(previousLayer || "hud");
          }
        },
        curtain_active() {
          return curtain_active(
            /** @type {any} */
            state
          );
        },
        instance_create_layer(x, y, layer, objectDef, createVars) {
          return createRuntimeInstance(state, api, x, y, layer, objectDef, createVars);
        },
        instance_destroy(inst) {
          destroyRuntimeInstance(state, api, inst);
          return api;
        },
        instance_exists(target) {
          return runtimeInstanceExists(state, target);
        },
        instance_number(objectDef) {
          return countRuntimeInstances(state, objectDef);
        },
        instance_find(objectDef, index) {
          return findRuntimeInstance(state, objectDef, index);
        },
        alarm_set(index, frames, inst) {
          setRuntimeAlarm(state, index, frames, inst);
          return api;
        },
        keyboard_check(key) {
          if (api.input_blocked()) return false;
          return !!state.keysDown[normalizeKey(key)];
        },
        keyboard_check_pressed(key) {
          if (api.input_blocked()) return false;
          return !!state.keysPressed[normalizeKey(key)];
        },
        keyboard_check_pressed_raw(key) {
          return !!state.keysPressedRaw[normalizeKey(key)];
        },
        keyboard_check_released(key) {
          if (api.input_blocked()) return false;
          return !!state.keysReleased[normalizeKey(key)];
        },
        mouse_check_button(button) {
          if (api.input_blocked()) return false;
          return !!state.mouse.down[button || INPUT.mb_left];
        },
        mouse_check_button_pressed(button) {
          if (api.input_blocked()) return false;
          return !!state.mouse.pressed[button || INPUT.mb_left];
        },
        mouse_check_button_released(button) {
          if (api.input_blocked()) return false;
          return !!state.mouse.released[button || INPUT.mb_left];
        },
        mouse_check_button_pressed_raw(button) {
          return !!state.mouse.pressed[button || INPUT.mb_left];
        },
        show_debug_message(message) {
          logDebugMessage(message);
          return api;
        },
        tween(target, options) {
          return scene.tweens.add(Object.assign({ targets: target }, options || {}));
        },
        wait(ms, fn) {
          return scene.time.delayedCall(normalizeDelayMs(ms, 0, 0), () => {
            if (typeof fn === "function") fn(api);
          });
        },
        every(ms, fn) {
          return scene.time.addEvent({
            delay: normalizeDelayMs(ms, 16, 1),
            loop: true,
            callback: () => {
              if (typeof fn === "function") fn(api);
            }
          });
        },
        sound_play(key, config) {
          return scene.sound.play(key, config || {});
        }
      };
      GM._active = api;
      return api;
    }
    function makeScene(cfg) {
      return class GMScene extends Phaser.Scene {
        constructor() {
          super("GMScene");
          this.gm = null;
        }
        ensureRuntime() {
          if (!this.gm || this.gm.state.cleanedUp) {
            this.gm = makeRuntime(this, cfg);
          }
          return this.gm;
        }
        preload() {
          const gm = this.ensureRuntime();
          if (typeof cfg.preload === "function") cfg.preload(gm);
        }
        create() {
          const gm = this.ensureRuntime();
          gm.mount();
          if (typeof cfg.create === "function") cfg.create(gm);
          gm.layout("create");
        }
        /**
         * @param {number} time
         * @param {number} delta
         */
        update(time, delta) {
          if (!this.gm || this.gm.state.cleanedUp) return;
          this.gm.tick(time, delta);
        }
      };
    }
    const startGame = createGameStarter({ root, Phaser: PhaserLibrary, makeScene, installGlobals });
    GM.start = function start(config) {
      if (GM._game) {
        throw new Error("GM.app.start cannot run while another GM game is active; destroy the current game first.");
      }
      if (config && config.randomSeed !== void 0 && config.randomSeed !== null) {
        mathApi.setSeed(config.randomSeed);
      }
      const game = startGame(config);
      GM._game = game;
      const originalDestroy = typeof game.destroy === "function" ? game.destroy.bind(game) : null;
      let gameDestroyed = false;
      let finalized = false;
      const finalizeDestroy = () => {
        if (finalized) return;
        finalized = true;
        if (GM._active && typeof GM._active.cleanup === "function") GM._active.cleanup("game_destroy");
        GM._active = null;
        if (GM._game === game) GM._game = null;
        if (typeof GM._globalsDisposer === "function") GM._globalsDisposer();
      };
      const destroyEvents = game.events && typeof game.events.once === "function" ? game.events : game.scene?.events && typeof game.scene.events.once === "function" ? game.scene.events : null;
      if (destroyEvents) {
        destroyEvents.once("destroy", finalizeDestroy);
      } else if (!originalDestroy) {
        finalizeDestroy();
      }
      game.destroy = function destroyGMGame(...args) {
        if (gameDestroyed) return;
        gameDestroyed = true;
        try {
          if (originalDestroy) originalDestroy(...args);
          else finalizeDestroy();
        } catch (error) {
          finalizeDestroy();
          throw error;
        }
      };
      return game;
    };
    installFacadeNamespaces({
      GM,
      root,
      COLORS,
      INPUT,
      math: mathApi,
      uiToolkit: (
        /** @type {any} */
        uiToolkit
      ),
      installGlobals,
      active,
      activeOrNull,
      callActive,
      defineReadonly
    });
    root.GM = GM;
    return GM;
  }
  var runtimeRoot = globalThis;
  (function(root) {
    "use strict";
    if (!root.Phaser || typeof root.Phaser.Game !== "function" || typeof root.Phaser.Scene !== "function") {
      throw new Error("gm-phaser4 global entrypoint requires a global Phaser runtime before loading gm-phaser4.");
    }
    const Phaser = (
      /** @type {{ Game: new (...args: unknown[]) => unknown, Scene: new (...args: unknown[]) => unknown }} */
      root.Phaser
    );
    installGMRuntime(root, Phaser);
  })(runtimeRoot);
})();
