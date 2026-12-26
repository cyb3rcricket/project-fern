import * as T from 'three';
import { bindCamera } from './camera';
import { land } from './land';
import { hall, tree } from './landmarks';
import { life } from './life';
import { makeSky } from './sky';
import { cameraPose, clamp, mix, stages, transition } from './stages';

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
  const fog = (scene.fog = new T.Fog('#dfd6c6', 29, 48));
  const sun = new T.DirectionalLight();
  const ambient = new T.HemisphereLight('#fff9ee', '#887c72', 2);
  scene.add(sun, ambient);
  const valley = land(scene),
    ruin = hall(scene),
    oak = tree(scene),
    air = life(scene);
  const events = new AbortController();
  let pose = cameraPose(0, 0.31, 1);
  let dirty = true;
  let lastStage = -1;
  let from = initial,
    target = initial,
    current = initial,
    changedAt = 0;
  let id = 0,
    lastFrame = -Infinity;
  function resize() {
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
  }
  const observer = new ResizeObserver(resize);
  const ray = new T.Raycaster();
  function hit(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height),
      camera,
    );
    return (
      ray.intersectObjects(
        ruin.hitMeshes.filter((m) => m.visible),
        false,
      ).length > 0
    );
  }
  function paint() {
    const a = stages[Math.floor(current) - 1],
      b = stages[Math.ceil(current) - 1],
      t = current % 1;
    const color = (x: string, y: string) => new T.Color(x).lerp(new T.Color(y), t);
    const value = (x: number, y: number) => mix(x, y, t);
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
    const haze = color(a.haze, b.haze);
    sky.paint(
      color(a.sky, b.sky).getStyle(),
      haze.getStyle(),
      current,
      pose.yaw,
      360 -
        (720 * (5.5 * Math.sin(pose.pitch) - 1.8 * Math.cos(pose.pitch)) * camera.zoom) /
          (camera.top * 2),
      camera.right / camera.top,
    );
    if (lastStage !== current) {
      const green = color(a.leaf, b.leaf);
      fog.color.set('#ffffff').lerp(haze, 1);
      ambient.intensity = 2.6 - 0.93 * clamp((current - 1) / 5);
      ambient.color.set('#fff9ef').lerp(new T.Color('#abc6dc'), clamp((current - 4) / 2));
      ambient.groundColor.set(a.shade).lerp(new T.Color(b.shade), t);
      sun.color.set(a.sun).lerp(new T.Color(b.sun), t);
      sun.intensity = value(a.strength, b.strength);
      sun.position.set(value(a.angle, b.angle), 9 - 4 * clamp((current - 3) / 3), 4 - current);
      valley.paint(
        color(a.soil, b.soil),
        green,
        value(a.cover, b.cover),
        value(a.water, b.water),
        value(a.depth, b.depth),
        color(a.stream, b.stream),
      );
      ruin.paint(value(a.bays, b.bays), value(a.lights, b.lights));
      oak(value(a.crown, b.crown), green);
      air.paint(value(a.dust, b.dust), value(a.petals, b.petals), value(a.birds, b.birds));
      lastStage = current;
    }
    dirty = false;
  }
  function draw(now: number) {
    current = transition(from, target, now - changedAt);
    if (dirty || lastStage !== current) paint();
    valley.shimmer(now / 1000);
    air.move(now / 1000);
    renderer.render(scene, camera);
  }
  function fallback() {
    events.abort();
    observer.disconnect();
    cancelAnimationFrame(id);
    host.classList.remove('has-plot');
    canvas.remove();
    sky.canvas.remove();
    renderer.dispose();
  }
  function loop(now: number) {
    if (document.hidden) return;
    if (now - lastFrame >= 1000 / 30 - 1) {
      lastFrame = now;
      try {
        draw(now);
      } catch (error) {
        console.warn('Returning to the CSS landscape', error);
        fallback();
        return;
      }
    }
    id = requestAnimationFrame(loop);
  }
  canvas.addEventListener('webglcontextlost', fallback, { signal: events.signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      cancelAnimationFrame(id);
      if (!document.hidden) id = requestAnimationFrame(loop);
    },
    { signal: events.signal },
  );
  const setCamera = bindCamera(
    canvas,
    (p) => {
      pose = p;
      dirty = true;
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
  id = requestAnimationFrame(loop);
  return {
    setCamera,
    setStage(stage: number, immediate = false) {
      if (immediate) {
        // A scrub uses the same float interpolation in paint(), with no ease.
        from = target = current = stage;
        changedAt = performance.now();
        return;
      }
      if (stage === target) return;
      from = current;
      target = stage;
      changedAt = performance.now();
    },
  };
}
