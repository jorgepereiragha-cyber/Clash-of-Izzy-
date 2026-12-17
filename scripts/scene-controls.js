// Presentation only. No tokens, game state, requests or simulation timers.
function installSound(button) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio || !button) return;
  let enabled = false, audio;
  try { enabled = localStorage.getItem("coi_scene_sound") === "on"; } catch {}
  function display() {
    button.hidden = false;
    button.textContent = enabled ? "Som ligado" : "Sem som";
    button.setAttribute("aria-pressed", String(enabled));
  }
  function play(notes) {
    if (!enabled || document.hidden) return;
    try {
      audio ??= new Audio();
      if (audio.state === "suspended") audio.resume().catch(() => {});
      notes.forEach((hz, i) => {
        const tone = audio.createOscillator(), gain = audio.createGain();
        const t = audio.currentTime + i * .08;
        tone.type = "triangle";
        tone.frequency.value = hz;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(.08, t + .01);
        gain.gain.exponentialRampToValueAtTime(.0001, t + .17);
        tone.connect(gain).connect(audio.destination);
        tone.start(t);
        tone.stop(t + .18);
      });
    } catch { enabled = false; display(); }
  }
  display();
  button.addEventListener("click", () => {
    enabled = !enabled;
    try { localStorage.setItem("coi_scene_sound", enabled ? "on" : "off"); } catch {}
    display();
    if (enabled) play([660, 880]);
    else audio?.suspend().catch(() => {});
  });
  document.addEventListener("click", event => {
    if (event.target.closest("#city [data-building],#worldMap button,[data-train-count],[data-lens],[data-city-zoom],#zoomIn,#zoomOut")) play([550]);
  });
  window.addEventListener("coi:order-confirmed", () => play([523, 659, 784]));
  window.addEventListener("pagehide", () => { audio?.close().catch(() => {}); audio = null; });
}

// Magnify the painted layer and its accessible hit targets together. Three.js
// keeps its own overview/center controls. Reset this lens when switching modes.
function installCityLens(frame, city, controls) {
  let scale = 1, x = 0, y = 0, start, dragged = false;
  const pointers = new Map();
  const reset = controls.querySelector('[data-lens="reset"]');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function paint(next, dx, dy) {
    scale = clamp(next, 1, 2.5);
    x = clamp(dx, frame.clientWidth * (1 - scale), 0);
    y = clamp(dy, frame.clientHeight * (1 - scale), 0);
    city.style.transform = scale === 1 ? "" : "translate("+x+"px,"+y+"px) scale("+scale+")";
    frame.classList.toggle("is-zoomed", scale > 1);
    reset.textContent = Math.round(scale * 100) + "%";
    controls.querySelector('[data-lens="out"]').disabled = scale <= 1;
    controls.querySelector('[data-lens="in"]').disabled = scale >= 2.5;
  }
  function resetLens(event) {
    pointers.clear();
    start = null;
    paint(1, 0, 0);
    controls.hidden = event?.type === "coi:kingdom-3d-ready" || city.classList.contains("has-3d");
  }
  function zoomAt(next, px, py) {
    const ratio = clamp(next, 1, 2.5) / scale;
    paint(next, px - (px - x) * ratio, py - (py - y) * ratio);
  }
  controls.addEventListener("click", event => {
    const action = event.target.dataset.lens;
    if (action === "reset") resetLens();
    else if (action) zoomAt(scale + (action === "in" ? .25 : -.25), frame.clientWidth / 2, frame.clientHeight / 2);
  });
  function sample() {
    const [a,b = a] = pointers.values();
    const bounds = frame.getBoundingClientRect();
    return {px:(a.x + b.x) / 2 - bounds.left, py:(a.y + b.y) / 2 - bounds.top,
      distance:Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x, y, scale};
  }
  frame.addEventListener("pointerdown", event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    dragged = pointers.size > 0;
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    start = sample();
  });
  frame.addEventListener("pointermove", event => {
    if (!start || !pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    const point = sample();
    if (!dragged && Math.hypot(point.px - start.px, point.py - start.py) < 7) return;
    dragged = true;
    if (pointers.size === 1 && scale === 1) return;
    if (!frame.hasPointerCapture(event.pointerId)) frame.setPointerCapture(event.pointerId);
    const next = clamp(start.scale * point.distance / start.distance, 1, 2.5);
    paint(next, point.px - (start.px - start.x) * next / start.scale,
      point.py - (start.py - start.y) * next / start.scale);
  });
  function end(event) {
    if (pointers.delete(event.pointerId)) start = pointers.size ? sample() : null;
  }
  for (const type of ["pointerup","pointercancel"]) window.addEventListener(type, end);
  frame.addEventListener("click", event => {
    if (dragged && event.detail) { event.preventDefault(); event.stopPropagation(); }
  }, true);
  frame.addEventListener("wheel", event => {
    if (event.ctrlKey || !event.deltaY) return;
    const rect = frame.getBoundingClientRect();
    const next = clamp(scale - Math.sign(event.deltaY) * .25, 1, 2.5);
    if (scale === next) return;
    event.preventDefault();
    zoomAt(next, event.clientX - rect.left, event.clientY - rect.top);
  }, {passive:false});
  frame.addEventListener("focusin", event => {
    if (scale === 1 || pointers.size || !event.target.matches(":focus-visible")) return;
    const box = event.target.getBoundingClientRect(), bounds = frame.getBoundingClientRect();
    if (box.left < bounds.left || box.right > bounds.right || box.top < bounds.top || box.bottom > bounds.bottom) resetLens();
  });
  for (const type of ["coi:kingdom-3d-ready","coi:kingdom-2d-fallback","coi:kingdom-zoom","resize","pagehide","blur"]) {
    window.addEventListener(type, resetLens);
  }
  resetLens();
}

const frame = document.getElementById("cityViewport");
if (frame) installCityLens(frame, document.getElementById("city"), document.getElementById("cityLens"));
installSound(document.querySelector("[data-scene-sound]"));
