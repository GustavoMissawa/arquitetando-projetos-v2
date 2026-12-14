import { initProjectViewer } from "./gallery.js";
import { initWalkthrough } from "./scene.js";
import { createFrameClock, initReveals } from "./motion.js";
import { initStudio, initStudioCounters, initTeamPreview, initMethod, initProjectIndex, initContact } from "./editorial.js?v=etapas-fotos";

import { initInstagram } from "./instagram.js";

const desktop = window.matchMedia("(min-width: 761px) and (min-height: 561px)");
const systemPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const effectToggle = document.querySelector(".effect-toggle");
const motion = new EventTarget();
const clock = createFrameClock();

function syncMotion() {
  effectToggle.hidden = systemPreference.matches;
  motion.reduced = systemPreference.matches || effectToggle.getAttribute("aria-pressed") === "true";
  document.documentElement.classList.toggle("reduce-motion", motion.reduced);
  motion.dispatchEvent(new Event("change"));
}

effectToggle.addEventListener("click", () => {
  effectToggle.setAttribute("aria-pressed", String(effectToggle.getAttribute("aria-pressed") === "false"));
  syncMotion();
});
systemPreference.addEventListener("change", syncMotion);
desktop.addEventListener("change", syncMotion);
syncMotion();

const header = document.querySelector(".site-header");
let previousScroll = window.scrollY;
function updateHeader({ height, scroll }) {
  const offset = scroll - previousScroll;
  const away = scroll > height * .5;
  if (header.dataset.away !== String(away)) header.dataset.away = String(away);
  if (!away || motion.reduced || Math.abs(offset) >= 5) {
    const hide = String(away && !motion.reduced && offset > 0);
    if (header.dataset.scrolled !== hide) header.dataset.scrolled = hide;
  }
  if (Math.abs(offset) >= 5) previousScroll = scroll;
}
motion.addEventListener("change", clock.request);

const form = document.querySelector(".briefing");
const nameField = form.elements.nome;
form.hidden = false;

for (const link of document.querySelectorAll(".stage-choice")) {
  link.setAttribute("href", "#briefing");
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    form.elements.servico.value = link.dataset.service;
    form.focus({ preventScroll: true });
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const name = data.get("nome").trim();
  if (!name) {
    nameField.setCustomValidity("Informe seu nome para preparar a mensagem.");
    nameField.reportValidity();
    return;
  }

  const service = data.get("servico");
  const context = data.get("contexto").trim();
  const lines = [
    "Olá! Meu nome é " + name + " e gostaria de conversar sobre um projeto.",
    "Serviço de interesse: " + service + ".",
  ];
  if (context) lines.push(context);

  const destination = new URL("https://wa.me/5511983072563");
  destination.searchParams.set("text", lines.join("\n\n"));
  window.location.assign(destination);
});

nameField.addEventListener("input", () => nameField.setCustomValidity(""));

initProjectViewer(document.querySelector(".project-dialog"), motion);
initWalkthrough(document.querySelector(".walkthrough"), desktop, motion, clock);
initStudio(document.querySelector(".studio"), motion, clock);
initStudioCounters(document.querySelector(".studio-notes"), motion);
initTeamPreview(document.querySelector(".team-list"), motion, clock);
initMethod(document.querySelector(".method"), motion);
initInstagram(document.querySelector(".instagram"), document.querySelector(".instagram-dialog"), motion);
initProjectIndex(document.querySelector(".portfolio"), motion, clock);
initContact(document.querySelector(".contact"), document.querySelector(".site-footer"), motion, clock);
initReveals(motion);
clock.add(updateHeader);
