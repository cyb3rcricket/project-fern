import { cameraPose, clamp } from './stages';

export function bindCamera(
  canvas: HTMLCanvasElement,
  move: (p: ReturnType<typeof cameraPose>) => void,
  hit: (x: number, y: number) => boolean,
  dismantle: (x: number, y: number) => void,
  signal: AbortSignal,
) {
  let pose = cameraPose(0, 0.31, 1);
  const pointers = new Map<number, PointerEvent>();
  let origin: PointerEvent | undefined;
  const gap = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
      origin = pointers.size === 1 ? e : undefined;
      canvas.style.cursor = 'grabbing';
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const old = pointers.get(e.pointerId);
      if (!old) {
        if (!pointers.size) canvas.style.cursor = hit(e.clientX, e.clientY) ? 'pointer' : 'grab';
        return;
      }
      const dx = e.clientX - old.clientX,
        dy = e.clientY - old.clientY;
      const before = pointers.size === 2 ? gap() : 0;
      pointers.set(e.pointerId, e);
      if (origin && Math.hypot(e.clientX - origin.clientX, e.clientY - origin.clientY) < 5) return;
      origin = undefined;
      if (pointers.size === 1)
        pose = cameraPose(
          pose.yaw - (dx * 1.6) / canvas.clientWidth,
          pose.pitch + dy * 0.0025,
          pose.zoom,
        );
      else if (before > 0) pose = cameraPose(pose.yaw, pose.pitch, (pose.zoom * gap()) / before);
      move(pose);
    },
    { signal },
  );
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (origin && origin.pointerId === e.pointerId && hit(e.clientX, e.clientY))
        dismantle(e.clientX, e.clientY);
      pointers.delete(e.pointerId);
      origin = undefined;
      canvas.style.cursor = 'grab';
    },
    { signal },
  );
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      pointers.delete(e.pointerId);
      origin = undefined;
    },
    { signal },
  );
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 0 ? 1 : 16);
      pose = cameraPose(
        pose.yaw,
        pose.pitch,
        pose.zoom * Math.exp(-clamp(delta, -140, 140) * 0.0012),
      );
      move(pose);
    },
    { passive: false, signal },
  );
  move(pose);
  return (yaw: number) => {
    // Presets reset pitch and zoom to the original review framing.
    pose = cameraPose(yaw, 0.31, 1);
    move(pose);
  };
}
