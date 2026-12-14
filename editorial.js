import { clamp, easeOut, smoothstep } from "./motion.js";

export function initStudio(studio, motion, clock) {
  const drawing = studio.querySelector(".studio-wires");
  const lead = studio.querySelector(".studio-lead");
  const pins = [...lead.querySelectorAll("[data-note-pin]")];
  const notes = [...studio.querySelectorAll(".studio-notes > div")];
  const range = document.createRange();
  range.selectNodeContents(lead);
  const firstScreen = studio.getBoundingClientRect().top < innerHeight;
  const paths = pins.map((pin, index) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("pathLength", "1");
    drawing.append(path);
    return { path, pin, note: notes[index], completion: firstScreen ? 1 : 0, accent: [] };
  });

  let needsMeasure = true;
  const desktopLayout = matchMedia("(min-width: 761px)");

  function measure() {
    const box = drawing.getBoundingClientRect();
    const endOfText = lead.getBoundingClientRect().right - box.left;
    const lineBoxes = [...range.getClientRects()];
    drawing.setAttribute("viewBox", "0 0 " + box.width + " " + box.height);
    for (const { path, pin, note } of paths) {
      const anchor = [...pin.getClientRects()].at(-1);
      if (!anchor) continue;
      const y = (anchor.top + anchor.bottom) / 2;
      const rowEnd = Math.max(anchor.right, ...lineBoxes.filter((line) => line.top < y && line.bottom > y).map((line) => line.right));
      const startX = rowEnd - box.left + 8;
      const startY = y - box.top;
      const dot = note.querySelector(".note-dot").getBoundingClientRect();
      const endX = dot.left + dot.width / 2 - box.left;
      const endY = dot.top + dot.height / 2 - box.top;
      const bend = (endOfText + 10 + endX) / 2;
      path.setAttribute("d", "M " + startX + " " + startY + " H " + (endOfText + 10)
        + " C " + bend + " " + startY + " " + bend + " " + endY + " " + endX + " " + endY);
    }
    needsMeasure = false;
  }

  function paint({ height }) {
    if (!desktopLayout.matches) return;
    if (needsMeasure) measure();
    const direct = location.hash === "#" + studio.id;
    for (const item of paths) {
      const { pin, note, path } = item;
      if (item.completion >= 1 && path.style.strokeDashoffset === "0") continue;
      const line = pin.getBoundingClientRect();
      const useful = Math.min(64, line.height * .5);
      const passed = height - 28 - line.top - useful;
      const phase = motion.reduced || direct ? 1 : smoothstep(clamp(passed / Math.max(height * .27, 115)));
      const complete = phase >= 1 && item.completion < 1;
      item.completion = Math.max(item.completion, phase);
      path.style.strokeDashoffset = String(1 - item.completion);
      if (complete && !motion.reduced && !direct && Element.prototype.animate) {
        item.accent = [
          note.querySelector(".note-dot").animate(
            [{ transform: "scale(.8)" }, { transform: "scale(1.28)", offset: .46 }, { transform: "scale(1)" }],
            { duration: 340, easing: easeOut },
          ),
          note.querySelector("dd").animate(
            [{ opacity: .8, translate: "0 5px" }, { opacity: 1, translate: "0 0px" }],
            { duration: 300, easing: easeOut },
          ),
        ];
      }
    }
  }

  function refresh() {
    needsMeasure = true;
    clock.request();
  }

  if ("ResizeObserver" in window) new ResizeObserver(refresh).observe(studio);
  desktopLayout.addEventListener("change", refresh);
  document.fonts?.ready.then(refresh);
  motion.addEventListener("change", () => {
    if (motion.reduced) for (const item of paths) for (const animation of item.accent) animation.cancel();
    clock.request();
  });
  clock.add(paint);
}

export function initStudioCounters(notes, motion) {
  if (!("IntersectionObserver" in window) || motion.reduced) return;

  const numbers = [...notes.querySelectorAll("[data-total]")];
  const active = new Map();
  const duration = 950;
  let frame = 0;

  function count(now) {
    frame = 0;
    for (const [node, item] of active) {
      const progress = clamp((now - item.start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      item.value.textContent = Math.floor(item.total * eased) + item.suffix;
      if (progress === 1) active.delete(node);
    }
    if (active.size) frame = requestAnimationFrame(count);
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || entry.intersectionRatio < .55) continue;
      const node = entry.target;
      observer.unobserve(node);
      if (motion.reduced) continue;

      const total = Number.parseInt(node.dataset.total, 10);
      const suffix = node.dataset.total.endsWith("+") ? "+" : "";
      const value = node.querySelector("[data-count-value]");
      value.textContent = "0" + suffix;
      active.set(node, { start: performance.now(), total, suffix, value });
      if (!frame) frame = requestAnimationFrame(count);
    }
  }, { rootMargin: "0px 0px -28px 0px", threshold: .55 });

  function observeBelowFold() {
    if (motion.reduced) return;
    for (const node of numbers) {
      if (node.getBoundingClientRect().top >= innerHeight) observer.observe(node);
    }
  }

  if (document.readyState === "complete") {
    requestAnimationFrame(observeBelowFold);
  } else {
    addEventListener("pageshow", () => requestAnimationFrame(observeBelowFold), { once: true });
  }

  motion.addEventListener("change", () => {
    if (!motion.reduced) return;
    observer.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    for (const [node, item] of active) item.value.textContent = node.dataset.total;
    active.clear();
  });
}

export function initTeamPreview(list, motion, clock) {
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const card = document.createElement("div");
  const name = document.createElement("strong");
  const description = document.createElement("span");
  card.className = "team-preview";
  card.hidden = true;
  card.setAttribute("aria-hidden", "true");
  card.append(name, description);
  document.body.append(card);

  let row;
  let dismissedRow;
  let width = 0;
  let height = 0;
  let clientX = 0;
  let clientY = 0;
  let x;
  let y;

  function hide() {
    row = null;
    x = y = undefined;
    card.hidden = true;
  }

  list.addEventListener("pointermove", (event) => {
    const summary = event.target.closest("summary[data-team-preview]");
    if (dismissedRow && summary !== dismissedRow) dismissedRow = null;
    if (!summary || summary === dismissedRow || event.pointerType !== "mouse" || !fine.matches || motion.reduced) {
      hide();
      return;
    }
    clientX = event.clientX;
    clientY = event.clientY;
    if (row !== summary) {
      row = summary;
      name.textContent = row.textContent.trim();
      description.textContent = row.dataset.teamPreview;
      card.hidden = false;
      width = card.offsetWidth;
      height = card.offsetHeight;
      if (height + 20 > window.innerHeight) return hide();
    }
    clock.request();
  }, { passive: true });

  for (const type of ["pointerleave", "pointerdown", "keydown"]) list.addEventListener(type, hide);
  list.addEventListener("pointerleave", () => { dismissedRow = null; });
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !row) return;
    dismissedRow = row;
    hide();
  }, { capture: true });
  window.addEventListener("scroll", hide, { passive: true });
  window.addEventListener("resize", hide, { passive: true });
  window.addEventListener("blur", hide);
  fine.addEventListener("change", hide);
  motion.addEventListener("change", hide);

  clock.add(({ width: viewportWidth, height: viewportHeight }) => {
    if (!row) return;
    const desiredX = Math.max(10, Math.min(viewportWidth - width - 10,
      clientX + width + 32 <= viewportWidth ? clientX + 22 : clientX - width - 22));
    const desiredY = Math.max(10, Math.min(viewportHeight - height - 10, clientY - height * .42));
    x = x === undefined ? desiredX : x + (desiredX - x) * .32;
    y = y === undefined ? desiredY : y + (desiredY - y) * .32;
    const moving = Math.abs(desiredX - x) + Math.abs(desiredY - y) > .6;
    if (!moving) [x, y] = [desiredX, desiredY];
    card.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    if (moving) clock.request();
  });
}

export function initMethod(section, motion) {
  const film = section?.querySelector(".method-film");
  if (!film) return;
  const windowBox = film.querySelector(".method-window");
  const strip = windowBox.querySelector(".steps");
  const cards = [...strip.children];
  const ruler = film.querySelector(".method-ruler");
  const buttons = [...ruler.querySelectorAll(".method-buttons button")];
  const rotation = ruler.querySelector(".method-rotation");
  const line = ruler.querySelector(".method-progress i");
  if (cards.length < 2 || cards.length !== buttons.length) return;
  const titles = cards.map((card) => card.querySelector("h3").textContent.trim());
  const photos = cards.map((card) => {
    const button = document.createElement("button");
    button.className = "method-photo-control";
    button.type = "button";
    button.setAttribute("aria-controls", strip.id);
    card.querySelector(".step-image").append(button);
    return button;
  });

  let current = 0;
  let shifts = [];
  let timer;
  let visible = false;
  let hovering = false;
  let paused = false;
  let focusStopsRotation = false;
  const delay = 6500;

  function schedule() {
    clearTimeout(timer);
    if (motion.reduced || paused || hovering || focusStopsRotation || !visible || document.hidden) return;
    timer = setTimeout(() => {
      show((current + 1) % cards.length);
      schedule();
    }, delay);
  }

  function setPosition() {
    strip.style.transform = "translate3d(" + -(shifts[current] ?? 0) + "px, 0, 0)";
  }

  function measure() {
    const width = windowBox.clientWidth;
    const maxShift = Math.max(0, strip.scrollWidth - width);
    shifts = cards.map((card) => Math.max(0, Math.min(maxShift, card.offsetLeft + card.offsetWidth / 2 - width / 2)));
    setPosition();
  }

  function show(index) {
    current = index;
    cards.forEach((card, i) => card.toggleAttribute("data-current", i === index));
    buttons.forEach((button, i) => i === index
      ? button.setAttribute("aria-current", "step")
      : button.removeAttribute("aria-current"));
    photos.forEach((photo, i) => {
      const next = (i + 1) % cards.length;
      photo.setAttribute("aria-label", i === index ? "Próxima etapa: " + titles[next] : "Ver etapa: " + titles[i]);
    });
    line.style.transform = "scaleX(" + index / (cards.length - 1) + ")";
    setPosition();
  }

  function syncRotation() {
    rotation.hidden = motion.reduced || !("IntersectionObserver" in window);
    rotation.textContent = paused ? "Retomar rotação" : "Pausar rotação";
    schedule();
  }

  buttons.forEach((button, index) => button.addEventListener("click", () => {
    show(index);
    schedule();
  }));
  photos.forEach((photo, index) => photo.addEventListener("click", () => {
    const target = index === current ? (index + 1) % cards.length : index;
    show(target);
    if (document.activeElement === photo && target !== index) photos[target].focus({ preventScroll: true });
    schedule();
  }));
  rotation.addEventListener("click", () => {
    paused = !paused;
    if (!paused) focusStopsRotation = false;
    syncRotation();
  });
  film.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    hovering = true;
    schedule();
  });
  film.addEventListener("pointerleave", () => {
    hovering = false;
    schedule();
  });
  film.addEventListener("focusin", (event) => {
    focusStopsRotation = true;
    schedule();
    const index = cards.indexOf(event.target.closest(".step"));
    if (index >= 0 && index !== current && shifts[index] !== shifts[current]
      && event.target.matches(":focus-visible")) show(index);
  });
  film.addEventListener("focusout", (event) => {
    if (film.contains(event.relatedTarget)) return;
    focusStopsRotation = false;
    schedule();
  });
  document.addEventListener("visibilitychange", schedule);
  motion.addEventListener("change", syncRotation);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .45;
      schedule();
    }, { threshold: .45 });
    observer.observe(windowBox);
  }
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(windowBox);
  else window.addEventListener("resize", measure, { passive: true });
  document.fonts?.ready.then(measure);
  film.setAttribute("data-carousel", "");
  ruler.hidden = false;
  measure();
  show(0);
  syncRotation();
}

export function initProjectIndex(section, motion, clock) {
  const catalog = section.querySelector(".project-catalog");
  const switcher = section.querySelector(".catalog-views");
  const preview = section.querySelector(".project-preview");
  const previewImage = preview.querySelector("img");
  const fine = matchMedia("(min-width: 761px) and (hover: hover) and (pointer: fine)");
  const cards = [...catalog.querySelectorAll(".project-card")];
  const choices = [...switcher.querySelectorAll("button")];
  let transitions = [];
  let row;
  let goalX = 0;
  let goalY = 0;
  let x = 0;
  let y = 0;

  function hide() {
    row = null;
    preview.removeAttribute("data-open");
  }

  function paint({ width, height }) {
    if (!row) return;
    const maxX = Math.max(6, width - preview.offsetWidth - 10);
    const maxY = Math.max(6, height - preview.offsetHeight - 8);
    const desiredX = Math.max(6, Math.min(maxX, goalX));
    const desiredY = Math.max(6, Math.min(maxY, goalY));
    x += (desiredX - x) * .32;
    y += (desiredY - y) * .32;
    preview.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    if (Math.abs(desiredX - x) + Math.abs(desiredY - y) > .6) clock.request();
  }

  function cancelSwaps() {
    for (const animation of transitions) animation.cancel();
    transitions = [];
  }

  catalog.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || !fine.matches || motion.reduced || catalog.dataset.layout !== "indice") return;
    const card = event.target.closest(".project-card");
    if (!card) {
      hide();
      return;
    }
    const width = preview.offsetWidth;
    const space = document.documentElement.clientWidth - event.clientX;
    goalX = space >= width + 28 ? event.clientX + 27 : event.clientX - width - 27;
    goalY = event.clientY - preview.offsetHeight * .47;
    if (row !== card) {
      if (!row) {
        x = goalX;
        y = goalY;
      }
      row = card;
      const image = card.querySelector(".project-picture img");
      previewImage.src = image.currentSrc || image.src;
      previewImage.style.rotate = [-4, 3, -2][cards.indexOf(card) % 3] + "deg";
      preview.setAttribute("data-open", "");
    }
    clock.request();
  }, { passive: true });
  catalog.addEventListener("pointerleave", hide);
  catalog.addEventListener("focusin", () => { hide(); cancelSwaps(); });
  window.addEventListener("scroll", hide, { passive: true });
  window.addEventListener("blur", hide);
  fine.addEventListener("change", hide);

  for (const button of choices) {
    button.addEventListener("click", (event) => {
      if (catalog.dataset.layout === button.dataset.view) return;
      const animate = event.detail > 0 && !motion.reduced && Element.prototype.animate;
      const before = animate ? cards.map((card) => card.getBoundingClientRect()) : [];
      cancelSwaps();
      hide();
      catalog.dataset.layout = button.dataset.view;
      for (const item of choices) item.setAttribute("aria-pressed", String(item === button));
      if (!animate) return;

      const after = cards.map((card) => card.getBoundingClientRect());
      transitions = cards.map((card, index) => {
        const dx = Math.max(-30, Math.min(30, before[index].left - after[index].left));
        const dy = Math.max(-23, Math.min(23, before[index].top - after[index].top));
        return card.animate(
          [{ opacity: .77, translate: dx + "px " + dy + "px" }, { opacity: 1, translate: "0px 0px" }],
          { duration: 245, easing: easeOut },
        );
      });
    });
  }
  switcher.hidden = false;
  motion.addEventListener("change", () => {
    if (motion.reduced) {
      hide();
      cancelSwaps();
    }
  });
  clock.add(paint);
}

export function initContact(contact, footer, motion, clock) {
  const sky = contact.querySelector(".contact-sky");
  const photos = [...sky.querySelectorAll("img")].map((image) => ({ image, depth: Number(image.dataset.depth) }));
  const signature = footer.querySelector(".footer-wordmark");
  const frame = footer.querySelector(".footer-signature");
  let prefersStatic = false;

  let skyProgress;
  let signatureProgress;
  clock.measure(({ height, width }) => {
    skyProgress = signatureProgress = null;
    if (motion.reduced) return;
    if (width > 760) {
      const box = sky.getBoundingClientRect();
      if (box.top < height && box.bottom > 0) {
        skyProgress = clamp((height - box.top - 68) / (height + box.height - 68));
      }
    }
    if (!prefersStatic) {
      const mark = frame.getBoundingClientRect();
      if (mark.top < height - 24 && mark.bottom > 0) {
        signatureProgress = smoothstep(clamp((height - mark.top - 24) / Math.max(42, signature.offsetHeight * .85)));
      }
    }
  });

  function paint() {
    if (skyProgress !== null) {
      for (const { image, depth } of photos) {
        const dy = (1 - skyProgress * 2) * 58 * depth;
        image.style.translate = "-50% " + dy + "px";
      }
    }
    if (signatureProgress !== null) {
      signature.style.translate = "0 " + (1 - signatureProgress) * 32 + "%";
    }
  }

  signature.addEventListener("focus", () => {
    prefersStatic = true;
    signature.style.removeProperty("translate");
  });
  motion.addEventListener("change", () => {
    if (motion.reduced) {
      for (const { image } of photos) image.style.removeProperty("translate");
      signature.style.removeProperty("translate");
    }
    clock.request();
  });
  clock.add(paint);
}
