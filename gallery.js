import { captureChapterPhoto, playPhotoHandoff } from "./handoff.js";

const projectDetails = {
  "projeto-tatuape": {
    description: "A marcenaria clara e a iluminação embutida conectam a sala, o jantar e a cozinha. As outras vistas mostram como esses elementos aparecem em cada ambiente.",
    photos: [
      ["tatuape-jantar.webp", "Sala de jantar com pendentes lineares e painel de madeira clara"],
      ["tatuape-cozinha.webp", "Vista da mesa de jantar para a cozinha integrada"],
    ],
  },
  "projeto-mooca": {
    description: "Madeira, couro caramelo e poltronas verdes definem os ambientes sociais. Veja o painel da sala e a integração com o jantar por outros ângulos.",
    photos: [
      ["mooca-painel.webp", "Painel de madeira e duas poltronas verdes na sala de estar"],
      ["mooca-estar.webp", "Sala integrada com poltronas verdes e mesa de jantar ao fundo"],
    ],
  },
  "projeto-cor": {
    description: "A madeira aparece na marcenaria dos ambientes integrados. O verde conecta o revestimento da cozinha aos detalhes da sala.",
    photos: [
      ["apartamento-com-cor-marcenaria.webp", "Bancada com nichos e armários de madeira"],
      ["apartamento-com-cor-cozinha.webp", "Cozinha com revestimento verde e armários de madeira"],
    ],
  },
};

const easeOut = "cubic-bezier(.23, 1, .32, 1)";

export function initProjectViewer(dialog, motion) {
  if (typeof dialog.showModal !== "function") return;

  const title = dialog.querySelector("#project-sheet-title");
  const meta = dialog.querySelector(".project-sheet-meta");
  const description = dialog.querySelector("#project-sheet-description");
  const imageFrame = dialog.querySelector(".project-sheet-image");
  const photoChoices = dialog.querySelector(".project-photo-choices");
  const status = dialog.querySelector(".project-photo-status");
  const source = dialog.querySelector(".project-sheet-source");
  const close = dialog.querySelector(".project-sheet-close");
  const picker = dialog.querySelector(".project-sheet-picker");
  const projects = [...document.querySelectorAll(".project-card")].filter((card) => projectDetails[card.id]);
  let photos = [];
  let selected = 0;
  let request = 0;
  let opener;
  let touch;
  let openingMotion;
  let cancelHandoff;

  function stopOpening() {
    cancelHandoff?.();
    cancelHandoff = null;
    openingMotion?.cancel();
    openingMotion = null;
  }

  function selectPhoto(index, animate) {
    stopOpening();
    selected = (index + photos.length) % photos.length;
    const currentRequest = ++request;
    const image = new Image();
    const [src, alt] = photos[selected];
    image.alt = alt;
    image.src = src;

    if (!imageFrame.firstElementChild) imageFrame.append(image);
    imageFrame.setAttribute("aria-busy", "true");
    for (const [idx, choice] of [...photoChoices.children].entries()) {
      choice.setAttribute("aria-pressed", String(selected === idx));
    }

    image.decode().then(() => {
      if (currentRequest !== request || !dialog.open) return;

      imageFrame.replaceChildren(image);
      imageFrame.removeAttribute("aria-busy");
      status.textContent = `${selected + 1} de ${photos.length}`;
      if (animate && !motion.reduced && typeof image.animate === "function") {
        openingMotion = image.animate([{ opacity: .82 }, { opacity: 1 }], { duration: 170, easing: easeOut });
      }
    }).catch(() => {
      if (currentRequest !== request || !dialog.open) return;

      imageFrame.removeAttribute("aria-busy");
      status.textContent = "Imagem indisponível";
    });
  }

  function showProject(card, openingImage, handoff) {
    const details = projectDetails[card.id];
    const poster = card.querySelector(".project-picture img");
    photos = [[poster.getAttribute("src"), poster.alt], ...details.photos.map(([name, alt]) => [
      `./assets/imagens/projetos/${name}`, alt,
    ])];
    title.textContent = card.querySelector("h3").textContent;
    meta.textContent = [...card.querySelectorAll(".project-meta span")].map((item) => item.textContent).join(" · ");
    description.textContent = details.description;
    source.href = card.querySelector(".project-open").href;

    const choices = photos.map(([src, alt], index) => {
      const choice = document.createElement("button");
      const thumbnail = new Image();
      choice.type = "button";
      choice.setAttribute("aria-label", `Imagem ${index + 1}. ${alt}`);
      thumbnail.src = src;
      thumbnail.alt = "";
      choice.append(thumbnail);
      choice.addEventListener("click", (change) => selectPhoto(index, change.detail > 0));
      return choice;
    });
    photoChoices.replaceChildren(...choices);
    imageFrame.replaceChildren();
    status.textContent = "";
    picker.value = card.id;
    if (!dialog.open) {
      dialog.showModal();
      dialog.scrollTop = 0;
    }
    const openingIndex = photos.findIndex(([src]) => src === openingImage);
    selectPhoto(Math.max(0, openingIndex), false);
    if (handoff && openingIndex >= 0) cancelHandoff = playPhotoHandoff(dialog, imageFrame, handoff);
  }

  for (const card of projects) {
    picker.add(new Option(card.querySelector("h3").textContent, card.id));
  }

  for (const control of document.querySelectorAll("[data-project-trigger]")) {
    const card = projects.find((project) => project.id === control.dataset.projectTrigger);
    if (!card) continue;

    control.setAttribute("aria-haspopup", "dialog");
    control.setAttribute("aria-controls", dialog.id);
    control.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      event.preventDefault();
      const opening = control.dataset.openingImage;
      const handoff = opening && event.detail > 0 && !motion.reduced ? captureChapterPhoto(control) : null;
      opener = control;
      showProject(card, opening, handoff);
    });
  }

  picker.addEventListener("change", () => {
    const active = projects.find((card) => card.id === picker.value);
    if (active) showProject(active);
  });

  function closeProject() {
    stopOpening();
    dialog.close();
    opener?.focus({ preventScroll: true });
  }

  close.addEventListener("click", closeProject);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeProject();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeProject();
  });
  dialog.addEventListener("scroll", () => cancelHandoff?.(), { passive: true });
  window.addEventListener("resize", () => cancelHandoff?.(), { passive: true });
  motion.addEventListener("change", () => {
    if (motion.reduced) stopOpening();
  });
  dialog.addEventListener("close", () => {
    stopOpening();
    request += 1;
    touch = null;
  });
  dialog.querySelector(".project-photo-prev").addEventListener("click", (event) => {
    selectPhoto(selected - 1, event.detail > 0);
  });
  dialog.querySelector(".project-photo-next").addEventListener("click", (event) => {
    selectPhoto(selected + 1, event.detail > 0);
  });

  dialog.addEventListener("keydown", (event) => {
    if (event.target === picker || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;

    event.preventDefault();
    selectPhoto(selected + (event.key === "ArrowLeft" ? -1 : 1), false);
  });

  imageFrame.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;

    touch = { x: event.clientX, y: event.clientY };
    imageFrame.setPointerCapture(event.pointerId);
  });
  imageFrame.addEventListener("pointerup", (event) => {
    if (!touch) return;

    const dx = event.clientX - touch.x;
    const dy = event.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      selectPhoto(selected + (dx < 0 ? 1 : -1), true);
    }
  });
  imageFrame.addEventListener("pointercancel", () => { touch = null; });
}

