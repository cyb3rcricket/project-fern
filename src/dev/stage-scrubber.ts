import { cameraPresets, createStagePreview, hasPreviewFlag, previewLabel } from './stage-preview';

interface ScrubberView {
  realStage(): number;
  render(stage: number | null): void;
  camera(yaw: number): void;
}

// The panel is lazily created and removed entirely when closed.
export function mountStageScrubber(scene: HTMLElement, view: ScrubberView) {
  let panel: HTMLElement | undefined;
  let slider: HTMLInputElement;
  let label: HTMLOutputElement;
  let cameraButtons: HTMLButtonElement[] = [];
  let frame = 0;
  let search = window.location.search;
  const preview = createStagePreview((stage) => {
    view.render(stage);
    if (stage !== null) {
      slider.value = String(stage);
      label.textContent = previewLabel(stage);
      slider.setAttribute('aria-valuetext', label.textContent);
    }
  });

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function close() {
    stop();
    preview.close();
    panel?.remove();
    panel = undefined;
    cameraButtons = [];
  }

  function animate(now: number) {
    frame = preview.advance(now) ? requestAnimationFrame(animate) : 0;
  }

  function play(direction: 1 | -1) {
    stop();
    preview.play(direction, performance.now());
    frame = requestAnimationFrame(animate);
  }

  function open() {
    if (panel) return;
    panel = document.createElement('section');
    panel.className = 'stage-scrubber';
    panel.setAttribute('aria-label', 'Internal stage preview');

    const header = document.createElement('div');
    header.className = 'scrubber-header';
    const heading = document.createElement('strong');
    heading.textContent = 'Scene preview';
    const note = document.createElement('span');
    note.textContent = 'Visual only';
    const closeButton = button('Close', close);
    closeButton.title = 'Close preview (P)';
    header.append(heading, note, closeButton);

    label = document.createElement('output');
    label.id = 'scrubber-stage-label';
    slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '1';
    slider.max = '6';
    slider.step = '0.01';
    slider.setAttribute('aria-label', 'Preview restoration stage');
    slider.setAttribute('aria-describedby', label.id);
    slider.addEventListener('pointerdown', () => {
      stop();
      preview.scrub(slider.valueAsNumber);
    });
    slider.addEventListener('input', () => {
      stop();
      preview.scrub(slider.valueAsNumber);
    });
    const ticks = document.createElement('div');
    ticks.className = 'scrubber-ticks';
    ticks.setAttribute('aria-hidden', 'true');
    for (let stage = 1; stage <= 6; stage += 1) {
      const tick = document.createElement('span');
      tick.textContent = String(stage);
      ticks.append(tick);
    }

    const controls = document.createElement('div');
    controls.className = 'scrubber-controls';
    const playback = document.createElement('div');
    playback.append(
      button('▶ Heal', () => play(1)),
      button('◀ Rewind', () => play(-1)),
    );
    const cameras = document.createElement('div');
    cameras.setAttribute('aria-label', 'Camera presets');
    cameraButtons = ['Default', '−25°', '+25°'].map((text, i) =>
      button(text, () => view.camera(cameraPresets[i])),
    );
    cameras.append(...cameraButtons);
    controls.append(playback, cameras);
    panel.append(header, label, slider, ticks, controls);
    scene.before(panel);
    preview.open(view.realStage());
    updateCameraAvailability();
  }

  function updateCameraAvailability() {
    const available = scene.classList.contains('has-plot');
    for (const camera of cameraButtons) {
      if (camera.disabled === !available && camera.title) continue;
      camera.disabled = !available;
      camera.title = available ? 'Reproduce the review camera angle' : 'Camera presets require 3D';
    }
  }

  function syncLocation() {
    const next = window.location.search;
    if (next === search) return;
    const hadFlag = hasPreviewFlag(search);
    search = next;
    if (hasPreviewFlag(next) && !hadFlag) open();
    else if (hadFlag && !hasPreviewFlag(next)) close();
  }

  window.addEventListener('popstate', syncLocation);
  window.addEventListener('keydown', (event) => {
    if (
      event.key.toLowerCase() !== 'p' ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.matches('input:not([type="range"]), textarea, select'))
    )
      return;
    event.preventDefault();
    if (panel) close();
    else open();
  });
  if (hasPreviewFlag(search)) open();

  return {
    get active() {
      return preview.value !== null;
    },
    sync() {
      // Also detect replaceState/pushState, which don't fire popstate.
      syncLocation();
      updateCameraAvailability();
    },
  };
}

function button(text: string, action: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = text;
  node.addEventListener('click', action);
  return node;
}
