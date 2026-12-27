import * as T from 'three';
import { bindCamera } from './camera';
import { land } from './land';
import { hall, tree } from './landmarks';
import { life } from './life';
import { makeSky } from './sky';
import { makeLighting } from './lighting';
import { cameraPose, sampleStage, transition } from './stages';

function disposeObject(object: T.Object3D, seen = new Set<object>()) {
  for (const child of object.children) disposeObject(child, seen);
  const mesh = object as Partial<T.Mesh>;
  if (mesh.geometry && !seen.has(mesh.geometry)) {
    seen.add(mesh.geometry);
    mesh.geometry.dispose?.();
  }
  if (mesh.material && !seen.has(mesh.material)) {
    seen.add(mesh.material);
    mesh.material.dispose?.();
  }
}

export function mountDiorama(host: HTMLElement, button: HTMLButtonElement, initial: number) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!context) return;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const sky = makeSky();
  sky.canvas.className = 'plot-sky';
  canvas.className = 'plot-view';
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-11, 11, 6, -6, 0.1, 90);
  const lighting = makeLighting(scene);
  const valley = land(scene),
    ruin = hall(scene),
    oak = tree(scene),
    air = life(scene);
  const events = new AbortController();
  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let reducedMotion = Boolean(motionQuery?.matches);
  let disposed = false;
  let pose = cameraPose(0, 0.31, 1);
  let dirty = true;
  let lastStage = -1;
  let from = initial,
    target = initial,
    current = initial,
    changedAt = 0;
  let id = 0,
    lastFrame = -Infinity;
  // Shared motion clock: never advances while hidden or under reduced motion,
  // and clamps frame delta so returning to the tab never causes a catch-up burst.
  let motionTime = 0;
  let lastTick: number | null = null;

  function cancelLoop() {
    if (!id) return;
    cancelAnimationFrame(id);
    id = 0;
  }

  function schedule() {
    if (disposed || document.hidden || id) return;
    id = requestAnimationFrame(loop);
  }

  function resize() {
    if (disposed) return;
    const w = Math.max(1, host.clientWidth),
      h = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    const span = Math.max(11.5, (22.4 * h) / w);
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.right = (span * w) / h / 2;
    camera.left = -camera.right;
    dirty = true;
    schedule();
  }
  const observer = new ResizeObserver(resize);
  const ray = new T.Raycaster();
  function hit(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height),
      camera,
    );
    return ray.intersectObjects(ruin.hitMeshes, false).length > 0;
  }
  function paint() {
    const frame = sampleStage(current);
    const { a, b, t, atmosphere, stage } = frame;
    const color = (x: string, y: string, blend = t) => new T.Color(x).lerp(new T.Color(y), blend);
    if (dirty) {
      const { yaw, pitch, zoom } = pose;
      const focus = 2.04;
      // Leave breathing room for the near edge and canopy at full orbit.
      const angle = yaw + 0.105;
      camera.position.set(
        30 * Math.sin(angle) * Math.cos(pitch),
        focus + 30 * Math.sin(pitch),
        30 * Math.cos(angle) * Math.cos(pitch),
      );
      camera.lookAt(0, focus, 0);
      camera.zoom = zoom / (1 + 0.32 * Math.abs(yaw) + 0.55 * Math.max(0, pitch - 0.31));
      camera.updateProjectionMatrix();
    }
    const haze = color(a.haze, b.haze, atmosphere);
    sky.paint(
      color(a.sky, b.sky, atmosphere).getStyle(),
      haze.getStyle(),
      stage,
      pose.yaw,
      360 -
        (720 * (5.5 * Math.sin(pose.pitch) - 1.8 * Math.cos(pose.pitch)) * camera.zoom) /
          (camera.top * 2),
      camera.right / camera.top,
    );
    if (lastStage !== current) {
      const green = color(a.leaf, b.leaf);
      lighting.paint(a, b, atmosphere, stage, haze);
      valley.paint(
        color(a.soil, b.soil),
        green,
        frame.cover,
        frame.water,
        frame.depth,
        color(a.stream, b.stream),
        stage,
        haze,
        frame.bays,
      );
      ruin.paint(frame.bays, frame.lights);
      oak(frame.crown, green);
      air.paint(frame.dust, frame.petals, frame.birds, frame.water, frame.depth);
      lastStage = current;
    }
    dirty = false;
  }
  function draw(now: number) {
    current = reducedMotion ? target : transition(from, target, now - changedAt);
    if (dirty || lastStage !== current) paint();
    if (!reducedMotion) {
      if (lastTick !== null) {
        const dt = Math.min(Math.max(0, (now - lastTick) / 1000), 0.1);
        motionTime += dt;
      }
      lastTick = now;
    } else {
      lastTick = null;
    }
    valley.shimmer(motionTime);
    valley.sway(motionTime);
    oak.sway(motionTime);
    air.move(motionTime);
    renderer.render(scene, camera);
  }
  function fallback() {
    if (disposed) return;
    disposed = true;
    events.abort();
    observer.disconnect();
    cancelLoop();
    air.dispose();
    disposeObject(scene);
    host.classList.remove('has-plot');
    canvas.remove();
    sky.canvas.remove();
    renderer.dispose();
  }
  function loop(now: number) {
    id = 0;
    if (disposed || document.hidden) return;
    const animating = !reducedMotion || current !== target;
    const needsDraw = dirty || lastStage !== current || current !== target;
    if (!animating && !needsDraw) return;
    if (now - lastFrame >= 1000 / 30 - 1 || (!animating && needsDraw)) {
      lastFrame = now;
      try {
        draw(now);
      } catch (error) {
        console.warn('Returning to the CSS landscape', error);
        fallback();
        return;
      }
    }
    if (!disposed && !document.hidden && (!reducedMotion || dirty || current !== target)) {
      id = requestAnimationFrame(loop);
    }
  }
  const onMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion = event.matches;
    lastTick = null;
    lastFrame = -Infinity;
    if (reducedMotion) {
      from = current = target;
    }
    dirty = true;
    schedule();
  };
  if (motionQuery) {
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', onMotionChange, { signal: events.signal });
    } else if (typeof motionQuery.addListener === 'function') {
      motionQuery.addListener(onMotionChange);
      events.signal.addEventListener('abort', () => motionQuery.removeListener(onMotionChange));
    }
  }
  canvas.addEventListener('webglcontextlost', fallback, { signal: events.signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      cancelLoop();
      lastTick = null;
      if (!document.hidden && !disposed) {
        lastFrame = -Infinity;
        schedule();
      }
    },
    { signal: events.signal },
  );
  const setCamera = bindCamera(
    canvas,
    (p) => {
      pose = p;
      dirty = true;
      schedule();
    },
    hit,
    (clientX, clientY) => {
      button.dispatchEvent(new MouseEvent('click', { clientX, clientY }));
    },
    events.signal,
  );
  resize();
  observer.observe(host);
  host.prepend(sky.canvas, canvas);
  host.classList.add('has-plot');
  schedule();
  return {
    setCamera(yaw: number) {
      if (disposed) return;
      setCamera(yaw);
    },
    setStage(stage: number, immediate = false) {
      if (disposed) return;
      if (immediate || reducedMotion) {
        // A scrub or reduced-motion update samples the target stage directly, with no ease.
        from = target = current = stage;
        changedAt = performance.now();
        schedule();
        return;
      }
      if (stage === target) return;
      from = current;
      target = stage;
      changedAt = performance.now();
      schedule();
    },
  };
}
