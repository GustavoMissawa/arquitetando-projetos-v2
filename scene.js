import { clamp, smoothstep } from "./motion.js";

export function initWalkthrough(walk, desktop, motion, clock) {
  const stage = walk.querySelector(".scene");
  const covers = stage.querySelector(".scene-covers");
  const progress = stage.querySelector(".scene-progress span");
  const opening = walk.querySelector(".opening");
  const phrase = opening.querySelector(".opening-message");
  const wordmark = opening.querySelector(".wordmark");
  const pointerFine = matchMedia("(hover: hover) and (pointer: fine)");
  const plates = [...stage.querySelectorAll(".plate")].map((image) => ({
    image,
    depth: Number(image.dataset.depth),
    x: Number.parseFloat(image.style.getPropertyValue("--x")) - 50,
    y: Number.parseFloat(image.style.getPropertyValue("--y")) - 50,
    angle: Number.parseFloat(image.style.getPropertyValue("--angle")),
    alpha: Number(image.style.getPropertyValue("--alpha")),
  }));
  const narrowWall = matchMedia("(max-width: 760px)");
  const mobilePlates = plates.filter(({ image }) => image.classList.contains("plate-mobile"));
  const origins = [[-31, -17], [30, -9], [-30, 12]];
  const chapters = [...walk.querySelectorAll(".chapter")].map((section, index, all) => {
    const photo = section.querySelector(".chapter-media img");
    const image = new Image();
    image.alt = "";
    image.dataset.sceneCase = section.id;
    image.className = "scene-shot " + section.id.slice("case-".length);
    const counter = section.querySelector(".chapter-count");
    counter.textContent = String(index + 1).padStart(2, "0") + " / " + String(all.length).padStart(2, "0");
    counter.setAttribute("aria-label", "Projeto " + (index + 1) + " de " + all.length);
    return { section, photo, image, origin: origins[index % origins.length] };
  });

  let prepared;
  let initialized = false;
  let cursorX = 0;
  let cursorY = 0;
  let driftX = 0;
  let driftY = 0;
  let camera = 0;

  let geometry;
  function measure({ height }) {
    geometry = null;
    if (motion.reduced) return;
    const viewport = walk.getBoundingClientRect();
    if (viewport.bottom <= 0 || viewport.top >= height) return;
    const enhanced = walk.hasAttribute("data-motion");
    const hero = opening.getBoundingClientRect();
    if (!enhanced && hero.bottom <= 0) return;
    const tops = enhanced ? chapters.map(({ section }) => section.getBoundingClientRect().top / height) : [];
    geometry = { viewport, hero, enhanced, tops };
  }

  function paint({ height, width }) {
    if (!geometry) return;
    const { viewport, hero, enhanced, tops } = geometry;
    const travel = clamp(-hero.top / hero.height);
    const exit = smoothstep(clamp((travel - .08) / .75));
    const focusInOpening = opening.contains(document.activeElement);
    phrase.style.opacity = focusInOpening ? 1 : 1 - exit * .94;
    phrase.style.transform = focusInOpening ? "" : "translateY(" + (-26 * exit) + "px)";
    wordmark.style.opacity = focusInOpening ? 1 : 1 - exit * .66;
    wordmark.style.transform = focusInOpening ? "" : "translateY(" + (-18 * exit) + "px)";

    let coverStrength = 0;
    if (enhanced) {
      for (const [index, { image, origin }] of chapters.entries()) {
        const top = tops[index];
        const approach = smoothstep(clamp((.68 - top) / .68));
        const departure = clamp((-top - .72) / 1.42);
        const passing = departure * departure;
        const wallEntry = smoothstep(clamp((1.38 - top) / .51));
        const opacity = wallEntry * (1 - smoothstep(clamp((passing - .28) / .72)));
        const distance = 1 - approach;
        const turn = origin[0] > 0 ? -23 : 23;
        const scale = .23 + approach * .77 + passing * .67;
        image.style.opacity = opacity;
        if (!opacity) continue;
        image.style.transform = "translate3d(" + origin[0] * distance + "%, " + origin[1] * distance
          + "%, 0) rotateY(" + turn * distance + "deg) scale(" + scale + ")";
        image.style.zIndex = 10 + Math.round(approach * 20);
        coverStrength = Math.max(coverStrength, approach * opacity);
      }
    }

    const destination = Math.max(0, -viewport.top / height);
    const delta = destination - camera;
    const jump = Math.abs(delta) > .88 || coverStrength > .92 || !enhanced;
    camera = jump ? destination : camera + delta * .31;
    const targetX = pointerFine.matches && enhanced ? cursorX : 0;
    const targetY = pointerFine.matches && enhanced ? cursorY : 0;
    driftX += (targetX - driftX) * .22;
    driftY += (targetY - driftY) * .22;
    const cursorInfluence = 1 - coverStrength;
    for (const { image, depth, x, y, angle, alpha } of (narrowWall.matches ? mobilePlates : plates)) {
      const distance = camera * depth * .61;
      const cycle = distance % 1.26;
      const spread = cycle * .88;
      const away = 1 - smoothstep(clamp((cycle - .75) / .48));
      const entry = distance >= 1.26 ? smoothstep(clamp(cycle / .18)) : 1;
      const px = driftX * depth * cursorInfluence * Math.min(width * .018, 27);
      const py = driftY * depth * cursorInfluence * 19;
      const shift = "translate3d(calc(-50% + " + (x * spread) + "% + " + px + "px), calc(-50% + " + (y * spread) + "% + " + py + "px), 0)";
      image.style.opacity = alpha * entry * away * (1 - coverStrength * .87);
      image.style.transform = shift + " rotate(" + angle + "deg) scale(" + (1 + cycle * .98) + ")";
    }
    if (enhanced) {
      progress.style.transform = "scaleX(" + clamp(-viewport.top / Math.max(1, viewport.height - height)) + ")";
    }
    const cursorInMotion = Math.abs(targetX - driftX) + Math.abs(targetY - driftY) > .012;
    if (cursorInMotion || Math.abs(destination - camera) > .005) clock.request();
  }

  function resetPointer() {
    cursorX = 0;
    cursorY = 0;
    clock.request();
  }

  async function sync() {
    if (!desktop.matches || motion.reduced) {
      walk.removeAttribute("data-motion");
      walk.removeAttribute("data-layout");
      if (motion.reduced) {
        for (const element of [phrase, wordmark, ...plates.map(({ image }) => image)]) {
          element.style.removeProperty("transform");
          element.style.removeProperty("opacity");
        }
        resetPointer();
      }
      clock.request();
      return;
    }

    if (!walk.hasAttribute("data-layout")) {
      walk.setAttribute("data-layout", "");
      const navigation = performance.getEntriesByType("navigation")[0];
      const target = chapters.find(({ section }) => "#" + section.id === location.hash)?.section;
      if (!initialized && navigation?.type === "navigate") target?.scrollIntoView({ block: "start" });
      initialized = true;
    }

    prepared ??= Promise.all(chapters.map(({ image, photo }) => {
      image.decoding = "async";
      image.src = photo.currentSrc || photo.src;
      return image.decode();
    })).then(() => {
      covers.replaceChildren(...chapters.map(({ image }) => image));
      return true;
    }).catch(() => false);

    if (!await prepared || !desktop.matches || motion.reduced) return;

    walk.setAttribute("data-motion", "");
    clock.request();
  }

  walk.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || !pointerFine.matches || motion.reduced || !desktop.matches) return;
    cursorX = clamp(event.clientX / innerWidth) * 2 - 1;
    cursorY = clamp(event.clientY / innerHeight) * 2 - 1;
    clock.request();
  }, { passive: true });
  walk.addEventListener("pointerleave", resetPointer);
  opening.addEventListener("focusin", clock.request);
  opening.addEventListener("focusout", clock.request);
  desktop.addEventListener("change", sync);
  motion.addEventListener("change", sync);
  clock.measure(measure);
  clock.add(paint);
  sync();
}
