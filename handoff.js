import { easeOut } from "./motion.js";

function photoRect(rect, photo, cover, position) {
  const fit = cover ? Math.max : Math.min;
  const scale = fit(rect.width / photo.width, rect.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  return {
    x: rect.left + (rect.width - width) * position[0],
    y: rect.top + (rect.height - height) * position[1],
    width,
  };
}

export function captureChapterPhoto(control) {
  const chapter = control.closest(".chapter");
  if (!chapter || !Element.prototype.animate) return null;

  let photo = chapter.querySelector(".chapter-media img");
  if (chapter.closest("[data-motion]")) {
    photo = [...document.querySelectorAll("[data-scene-case]")].find((image) => image.dataset.sceneCase === chapter.id);
    if (!photo || Number(getComputedStyle(photo).opacity) < .96) return null;
  }

  const rect = photo.getBoundingClientRect();
  const visibleHeight = Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0);
  if (visibleHeight < 48 || !photo.naturalWidth || !photo.naturalHeight) return null;
  const style = getComputedStyle(photo);
  const position = style.objectPosition.split(" ").map((part) => Number.parseFloat(part) / 100);
  const asset = { width: photo.naturalWidth, height: photo.naturalHeight, source: photo.currentSrc || photo.src };
  const bitmap = photoRect(rect, asset, style.objectFit === "cover", [position[0] || .5, position[1] || .5]);
  return { asset, bitmap, rect };
}

export function playPhotoHandoff(dialog, imageFrame, start) {
  const finish = imageFrame.getBoundingClientRect();
  if (!finish.width || !finish.height || finish.top >= innerHeight) return null;

  const { asset, bitmap } = start;
  const destination = photoRect(finish, asset, false, [.5, .5]);
  const layer = document.createElement("div");
  const photograph = new Image();
  layer.className = "handoff-layer";
  layer.setAttribute("aria-hidden", "true");
  photograph.alt = "";
  photograph.src = asset.source;
  photograph.style.width = destination.width + "px";
  layer.append(photograph);
  dialog.append(layer);

  const { width, height } = layer.getBoundingClientRect();
  const crop = (rect) => "inset(" + [rect.top, width - rect.right, height - rect.bottom, rect.left]
    .map((inset) => Math.max(0, inset) + "px").join(" ") + ")";
  const transform = ({ x, y, width }) => "translate3d(" + x + "px," + y + "px,0) scale(" + (width / destination.width) + ")";
  const timing = { duration: 435, easing: easeOut, fill: "both" };
  const clipping = layer.animate([{ clipPath: crop(start.rect) }, { clipPath: crop(finish) }], timing);
  const moving = photograph.animate([{ transform: transform(bitmap) }, { transform: transform(destination) }], timing);

  function cancel() {
    clipping.cancel();
    moving.cancel();
    layer.remove();
  }

  Promise.allSettled([clipping.finished, moving.finished]).then(cancel);
  return cancel;
}
