const shot = document.getElementById('shot');
const selection = document.getElementById('sel');
const sizeLabel = document.getElementById('size');
const hint = document.getElementById('hint');

let start = null;
let dragging = false;

window.overlay.onImage((dataUrl) => {
  shot.src = dataUrl;
});

window.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  dragging = true;
  start = { x: event.clientX, y: event.clientY };
  selection.style.display = 'block';
  hint.style.display = 'none';
  updateSelection(event);
});

window.addEventListener('pointermove', (event) => {
  if (dragging) updateSelection(event);
});

window.addEventListener('pointerup', (event) => {
  if (!dragging || !start) return;
  dragging = false;

  const rect = normalize(event);
  if (rect.width < 5 || rect.height < 5) {
    window.overlay.cancel();
    return;
  }
  window.overlay.select(rect);
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') window.overlay.cancel();
});

function normalize(event) {
  return {
    x: Math.min(start.x, event.clientX),
    y: Math.min(start.y, event.clientY),
    width: Math.abs(event.clientX - start.x),
    height: Math.abs(event.clientY - start.y),
  };
}

function updateSelection(event) {
  const rect = normalize(event);

  selection.style.left = `${rect.x}px`;
  selection.style.top = `${rect.y}px`;
  selection.style.width = `${rect.width}px`;
  selection.style.height = `${rect.height}px`;

  sizeLabel.style.display = 'block';
  sizeLabel.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
  sizeLabel.style.left = `${Math.min(rect.x + rect.width + 8, window.innerWidth - 80)}px`;
  sizeLabel.style.top = `${Math.max(rect.y - 24, 8)}px`;
}
