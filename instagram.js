export function initInstagram(section, dialog, motion, clock) {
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
  }));
  const posts = [...rails.querySelectorAll("a.instagram-card")];
  const narrow = matchMedia("(max-width: 900px)");
  let paused = false;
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

  function measure() {
    if (!section.hasAttribute("data-moving")) return;
    for (const row of rows) {
      const gap = Number.parseFloat(getComputedStyle(row.track).columnGap) || 0;
      row.period = row.original.getBoundingClientRect().width + gap;
      if (!row.period) continue;
      const count = Math.max(2, Math.ceil(row.window.clientWidth / row.period) + 1);
      while (row.copies.length < count) {
        const copy = duplicate(row);
        row.track.append(copy);
        row.copies.push(copy);
      }
      while (row.copies.length > count) row.copies.pop().remove();
    }
    clock.request();
  }

  function sync() {
    const moving = !motion.reduced && !paused && !readingWithKeyboard;
    pause.hidden = motion.reduced;
    pause.setAttribute("aria-pressed", String(paused));
    if (moving && !section.hasAttribute("data-moving")) {
      for (const row of rows) row.window.scrollLeft = 0;
      section.setAttribute("data-moving", "");
      measure();
    } else if (!moving) {
      section.removeAttribute("data-moving");
      for (const row of rows) row.track.style.removeProperty("transform");
    }
  }

  function paint({ height }) {
    if (!section.hasAttribute("data-moving")) return;

    const box = rails.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= height) return;
    const displacement = (height - box.top) * (narrow.matches ? .2 : .3);
    rows.forEach((row, index) => {
      if (!row.period) return;
      const phase = displacement % row.period;
      const offset = index === 0 ? phase - row.period : -phase;
      row.track.style.transform = "translate3d(" + offset + "px,0,0)";
    });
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
  clock.add(paint);
  sync();
}
