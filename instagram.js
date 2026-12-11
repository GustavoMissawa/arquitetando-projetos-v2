export function initInstagram(section, dialog, motion) {
  if (typeof dialog.showModal !== "function") return;

  const pause = section.querySelector(".instagram-pause");
  const rails = section.querySelector(".instagram-rails");
  const headline = dialog.querySelector("#instagram-post-title");
  const directLink = dialog.querySelector(".instagram-original");
  const embed = dialog.querySelector(".instagram-embed");
  const rows = [...rails.querySelectorAll(".instagram-row")].map((window) => ({
    window,
    track: window.querySelector(".instagram-track"),
    original: window.querySelector(".instagram-set"),
    copies: [],
    period: 0,
    duration: 0,
    phase: 0,
    animation: null,
  }));
  const posts = [...rails.querySelectorAll("a.instagram-card")];
  const narrow = matchMedia("(max-width: 900px)");
  const canAnimate = "IntersectionObserver" in window && typeof Element.prototype.animate === "function";
  let paused = false;
  let inView = false;
  let readingWithKeyboard = false;
  let opener;

  for (const post of posts) post.setAttribute("aria-haspopup", "dialog");

  function duplicate(row) {
    const copy = row.original.cloneNode(true);
    copy.classList.add("instagram-repeat");
    copy.setAttribute("aria-hidden", "true");
    for (const card of copy.querySelectorAll("a")) {
      const original = posts.findIndex((post) => post.href === card.href);
      const decoration = document.createElement("div");
      decoration.className = card.className;
      decoration.dataset.instagramCopy = String(original);
      decoration.append(...card.childNodes);
      card.replaceWith(decoration);
    }
    return copy;
  }

  function discardLoop(row) {
    if (!row.animation) return;
    row.phase = ((Number(row.animation.currentTime) / row.duration) % 1 + 1) % 1;
    row.animation.cancel();
    row.animation = null;
  }

  function syncPlayback() {
    const play = inView && !paused && !dialog.open && !document.hidden;
    for (const { animation } of rows) {
      if (!animation) continue;
      if (play && animation.playState !== "running") animation.play();
      if (!play && animation.playState !== "paused") animation.pause();
    }
  }

  function measure() {
    if (!section.hasAttribute("data-moving")) return;

    const speed = narrow.matches ? 35 : 48;
    rows.forEach((row, index) => {
      const gap = Number.parseFloat(getComputedStyle(row.track).columnGap) || 0;
      const period = row.original.getBoundingClientRect().width + gap;
      if (!period) return;

      // One full cycle moves outside the viewport; cover only the remaining visible width.
      const copies = Math.max(1, Math.ceil(row.window.clientWidth / period));
      while (row.copies.length < copies) {
        const copy = duplicate(row);
        row.track.append(copy);
        row.copies.push(copy);
      }
      while (row.copies.length > copies) row.copies.pop().remove();

      const duration = 1000 * period / speed;
      if (row.animation && row.period === period && row.duration === duration) return;
      discardLoop(row);
      row.period = period;
      row.duration = duration;

      const offsets = index === 0 ? [-period, 0] : [0, -period];
      const keyframes = offsets.map((offset) => ({ transform: "translate3d(" + offset + "px,0,0)" }));
      row.animation = row.track.animate(keyframes, { duration, iterations: Infinity });
      row.animation.currentTime = row.phase * duration;
    });
    syncPlayback();
  }

  function sync() {
    const moving = canAnimate && !motion.reduced && !readingWithKeyboard;
    pause.hidden = !canAnimate || motion.reduced;
    pause.setAttribute("aria-pressed", String(paused));
    if (moving) {
      if (!section.hasAttribute("data-moving")) {
        for (const row of rows) row.window.scrollLeft = 0;
        section.setAttribute("data-moving", "");
        measure();
      }
      syncPlayback();
    } else {
      for (const row of rows) discardLoop(row);
      section.removeAttribute("data-moving");
    }
  }

  pause.addEventListener("click", () => {
    paused = !paused;
    sync();
  });

  function keepPostInView(post) {
    readingWithKeyboard = true;
    sync();
    const row = post.closest(".instagram-row");
    const from = post.getBoundingClientRect();
    const to = row.getBoundingClientRect();
    if (from.left < to.left || from.right > to.right) {
      row.scrollLeft += from.left - to.left - 10;
    }
  }

  rails.addEventListener("focusin", (event) => {
    if (event.target.matches("a.instagram-card:focus-visible")) keepPostInView(event.target);
  });
  rails.addEventListener("focusout", (event) => {
    if (!rails.contains(event.relatedTarget) && !dialog.open) {
      readingWithKeyboard = false;
      sync();
    }
  });

  rails.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const copy = event.target.closest("[data-instagram-copy]");
    const post = copy ? posts[Number(copy.dataset.instagramCopy)] : event.target.closest("a.instagram-card");
    if (!post) return;
    const url = new URL(post.href);
    const media = url.pathname.match(/\/(p|reel)\/([\w-]+)\/?$/);
    if (url.hostname !== "www.instagram.com" || !media) return;

    event.preventDefault();
    opener = post;
    headline.textContent = post.querySelector(".instagram-card-title").textContent;
    directLink.href = url.href;

    const frame = document.createElement("iframe");
    frame.title = headline.textContent + " no Instagram";
    frame.src = "https://www.instagram.com/" + media[1] + "/" + media[2] + "/embed/";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allowFullscreen = true;
    embed.replaceChildren(frame);
    dialog.showModal();
    syncPlayback();
  });
  function closePost() {
    embed.replaceChildren();
    dialog.close();
    if (!opener) return;
    keepPostInView(opener);
    opener.focus({ preventScroll: true });
    opener = null;
  }

  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    closePost();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closePost();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closePost();
  });

  window.addEventListener("resize", measure, { passive: true });
  document.fonts?.ready.then(measure);
  motion.addEventListener("change", sync);
  if (canAnimate) {
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .15;
      syncPlayback();
    }, { rootMargin: "0px 0px -18px 0px", threshold: .15 });
    visibility.observe(rails);
    document.addEventListener("visibilitychange", syncPlayback);
  }
  sync();
}
