export const clamp = (value) => Math.max(0, Math.min(1, value));
export const easeOut = "cubic-bezier(.23, 1, .32, 1)";
export const smoothstep = (value) => value * value * (3 - 2 * value);

export function createFrameClock() {
  const painters = [];
  const measures = [];
  let frame = 0;

  function paint() {
    frame = 0;
    const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight, scroll: window.scrollY };
    for (const measure of measures) measure(viewport);
    for (const painter of painters) painter(viewport);
  }

  function request() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request, { passive: true });
  window.addEventListener("pageshow", request);
  return {
    request,
    measure(reader) {
      measures.push(reader);
      request();
    },
    add(painter) {
      painters.push(painter);
      request();
    },
  };
}

const presets = {
  text: { alpha: .8, rise: 12, duration: 380 },
  words: { alpha: .8, rise: 11, duration: 410, gaps: [0, 34, 59, 80, 96] },
  case: { alpha: .83, rise: 13, duration: 420, gaps: [0, 38, 63] },
  "case-image": { alpha: .7, rise: 10, duration: 350 },
  method: { alpha: .78, rise: 8, duration: 330 },
  row: { alpha: .83, rise: 9, duration: 330 },
  media: { alpha: .78, rise: 9, duration: 330 },
  contact: { alpha: .82, rise: 12, duration: 420, gaps: [0, 50] },
};

function prepareWords(phrase) {
  const walker = document.createTreeWalker(phrase, NodeFilter.SHOW_TEXT);
  const pieces = [];
  while (walker.nextNode()) pieces.push(walker.currentNode);

  const words = [];
  for (const piece of pieces) {
    const fragment = document.createDocumentFragment();
    for (const text of piece.data.split(/(\s+)/)) {
      if (!text) continue;
      if (/^\s+$/.test(text)) {
        fragment.append(text);
      } else {
        const word = document.createElement("span");
        word.className = "motion-word";
        word.textContent = text;
        words.push(word);
        fragment.append(word);
      }
    }
    piece.replaceWith(fragment);
  }
  return words;
}

export function initReveals(motion) {
  if (!("IntersectionObserver" in window) || !Element.prototype.animate) return;

  const targets = new Map();
  const entries = new Map();
  const active = new Map();
  let navigationPending = false;

  function stop(item) {
    observer.unobserve(item.gate);
    targets.delete(item.gate);
    for (const animation of active.get(item) ?? []) animation.cancel();
    active.delete(item);
  }

  function anchor() {
    const id = location.hash.slice(1);
    if (!id) return null;
    try {
      return document.getElementById(decodeURIComponent(id));
    } catch {
      return null;
    }
  }

  function belongsTo(item, element) {
    return Boolean(element && item.scope.contains(element));
  }

  function inViewport(element) {
    const box = element.getBoundingClientRect();
    return box.top < window.innerHeight && box.bottom > 0;
  }

  const observer = new IntersectionObserver((observed) => {
    for (const entry of observed) {
      const item = targets.get(entry.target);
      if (!item) continue;
      const rect = entry.boundingClientRect;
      const visible = entry.intersectionRect;
      const usefulHeight = Math.min(96, rect.height * .49);
      const usefulWidth = Math.min(64, rect.width * .49);
      if (!entry.isIntersecting || visible.height < usefulHeight || visible.width < usefulWidth) continue;
      stop(item);
      if (motion.reduced || navigationPending || item.scope.contains(document.activeElement)) continue;
      if (item.kind === "case-image" && item.scope.closest("[data-motion]")) continue;

      const { alpha, rise, duration, gaps } = item.preset;
      const animations = item.actors.map((actor, index) => {
        const beat = item.kind === "words" ? Math.min(4, Math.floor(index / 4)) : index;
        const from = { opacity: alpha, translate: "0 " + rise + "px" };
        const to = { opacity: 1, translate: "0 0px" };
        return actor.animate([from, to], { duration, delay: gaps?.[beat] ?? 0, easing: easeOut });
      });
      active.set(item, animations);
      Promise.allSettled(animations.map((animation) => animation.finished)).then(() => active.delete(item));
    }
  }, { rootMargin: "0px 0px -28px 0px", threshold: [0, .12, .24, .36, .5, .65, .8, 1] });

  function clearNavigation(target) {
    for (const item of entries.values()) {
      if (belongsTo(item, target) || inViewport(item.gate)) stop(item);
    }
  }

  function prepare() {
    if (motion.reduced) return;
    const target = anchor();
    for (const scope of document.querySelectorAll("[data-reveal]")) {
      const kind = scope.dataset.reveal;
      const preset = presets[kind];
      if (!preset) continue;
      const media = kind === "media" || kind === "case-image";
      const gate = scope.querySelector(media ? "img" : "[data-gate], h3") ?? scope;
      let actors = [...scope.querySelectorAll("[data-enter]")];
      if (kind === "row") actors = [gate];
      if (media) actors = [gate];
      if (!actors.length) actors = [scope];
      const item = { kind, gate, scope, preset, actors };
      if (belongsTo(item, target) || gate.getBoundingClientRect().top < window.innerHeight || scope.contains(document.activeElement)) continue;
      if (kind === "words") item.actors = actors.flatMap(prepareWords);
      entries.set(scope, item);
      targets.set(gate, item);
      observer.observe(gate);
    }
  }

  function suppressArrival() {
    navigationPending = true;
    clearNavigation(anchor());
    requestAnimationFrame(() => {
      clearNavigation(anchor());
      navigationPending = false;
    });
  }

  document.addEventListener("focusin", (event) => {
    for (const item of entries.values()) {
      if (item.scope.contains(event.target) || item.scope.closest(".chapter")?.contains(event.target)) stop(item);
    }
  });
  window.addEventListener("hashchange", suppressArrival);
  window.addEventListener("pageshow", (event) => { if (event.persisted) suppressArrival(); });
  motion.addEventListener("change", () => {
    if (motion.reduced) for (const item of entries.values()) stop(item);
  });
  if (document.readyState === "complete") {
    requestAnimationFrame(prepare);
  } else {
    window.addEventListener("pageshow", () => requestAnimationFrame(prepare), { once: true });
  }
}
