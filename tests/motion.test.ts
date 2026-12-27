import { afterEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { land } from '../src/scene/land';
import { hall, tree } from '../src/scene/landmarks';
import { life } from '../src/scene/life';
import { bend, height, shoreStones } from '../src/scene/terrain';
import { sampleStage, stages } from '../src/scene/stages';
import { water } from '../src/scene/water';

function makeStubCanvas() {
  const ctx = new Proxy(
    {},
    {
      get(_target, key) {
        if (key === 'fillStyle' || key === 'strokeStyle' || key === 'lineWidth' || key === 'lineCap' || key === 'globalAlpha')
          return '';
        return () => ({ addColorStop() {} });
      },
      set() {
        return true;
      },
    },
  );
  return {
    width: 96,
    height: 64,
    className: '',
    style: { cursor: '' },
    clientWidth: 800,
    clientHeight: 450,
    getContext: (type: string) => (type === '2d' ? ctx : null),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 450 }),
    setPointerCapture: vi.fn(),
    remove: vi.fn(),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('V6 subtle motion and effect masks', () => {
  it('keeps Stage 1 completely dry and animates downstream shimmer and rolling rock highlights when water flows', () => {
    const root = new T.Scene();
    const river = water(root, shoreStones());
    const [surface, glints, foam] = root.children as T.Mesh[];

    // Stage 1: completely dry, zero shimmer work
    const s1 = sampleStage(1);
    river.paint(s1.water, s1.depth, new T.Color(s1.a.stream), 1, new T.Color(s1.a.haze));
    river.shimmer(3.2);
    expect(surface.visible).toBe(false);
    expect(glints.visible).toBe(false);
    expect(foam.visible).toBe(false);
    expect(glints.position.z).toBe(0);

    // Stage 2: narrow thread shimmers, rock wakes stay off
    const s2 = sampleStage(2);
    river.paint(s2.water, s2.depth, new T.Color(s2.a.stream), 2, new T.Color(s2.a.haze));
    river.shimmer(1.1);
    const glintsT1 = glints.geometry.attributes.color.array.slice();
    river.shimmer(2.6);
    const glintsT2 = glints.geometry.attributes.color.array.slice();
    expect(surface.visible).toBe(true);
    expect(glints.visible).toBe(true);
    expect(foam.visible).toBe(false);
    expect(glintsT1.some((v, i) => Math.abs(v - glintsT2[i]) > 1e-3)).toBe(true);

    // Stage 3–6: rock wakes roll deterministically across crescent segments
    const s3 = sampleStage(3);
    river.paint(s3.water, s3.depth, new T.Color(s3.a.stream), 3, new T.Color(s3.a.haze));
    expect(foam.visible).toBe(true);
    river.shimmer(0.7);
    const foamT1 = foam.geometry.attributes.color.array.slice();
    river.shimmer(1.9);
    const foamT2 = foam.geometry.attributes.color.array.slice();
    expect(foamT1.some((v, i) => Math.abs(v - foamT2[i]) > 1e-3)).toBe(true);
    // Replaying exact t restores bit-identical colors
    river.shimmer(0.7);
    expect(Array.from(foam.geometry.attributes.color.array)).toEqual(Array.from(foamT1));
  });

  it('sways grass tips and mature canopy gently while keeping roots, trunk and Stage 6 windows fixed', () => {
    const scene = new T.Scene();
    const valley = land(scene);
    const ruin = hall(scene);
    const oak = tree(scene);

    // Paint Stage 6 so grass, canopy and outpost windows are all active.
    const s6 = sampleStage(6);
    const green = new T.Color(s6.a.leaf);
    valley.paint(
      new T.Color(s6.a.soil),
      green,
      s6.cover,
      s6.water,
      s6.depth,
      new T.Color(s6.a.stream),
      6,
      new T.Color(s6.a.haze),
      s6.bays,
    );
    ruin.paint(s6.bays, s6.lights);
    oak(s6.crown, green);

    // Locate tree wood mesh (second-to-last child of scene) and crowns (8 meshes before wood)
    const wood = scene.children.at(-2) as T.Mesh;
    const crowns = scene.children.slice(-10, -2) as T.Mesh[];
    const woodPosBefore = wood.geometry.attributes.position.array.slice();
    // Locate first visible meadow patch (between cutaway and soil)
    const meadowMeshes = scene.children.slice(4, 13) as T.Mesh[];
    const grassBefore = meadowMeshes.map((m) => m.geometry.attributes.position.array.slice());
    // Locate Stage 6 window mesh from ruin
    const lampMesh = ruin.hitMeshes.at(-1) as T.Mesh;
    const lampColorBefore = (lampMesh.material as T.MeshBasicMaterial).color.getHexString();

    valley.sway(0.5);
    oak.sway(0.5);
    const crownRot1 = crowns.map((c) => [c.rotation.x, c.rotation.z]);
    const grassAt05 = meadowMeshes.map((m) => m.geometry.attributes.position.array.slice());

    valley.sway(2.2);
    oak.sway(2.2);
    const crownRot2 = crowns.map((c) => [c.rotation.x, c.rotation.z]);
    const grassAt22 = meadowMeshes.map((m) => m.geometry.attributes.position.array.slice());

    // Trunk & roots never move
    expect(Array.from(wood.geometry.attributes.position.array)).toEqual(Array.from(woodPosBefore));
    expect(wood.rotation.x).toBe(0);
    expect(wood.rotation.y).toBe(0);
    expect(wood.rotation.z).toBe(0);

    // Crowns sway gently and with distinct per-cluster phases
    expect(crownRot1.some((r, i) => Math.abs(r[1] - crownRot2[i][1]) > 1e-3)).toBe(true);
    expect(new Set(crownRot1.map((r) => r[1].toFixed(5))).size).toBeGreaterThan(4);
    for (const [rx, rz] of [...crownRot1, ...crownRot2]) {
      expect(Math.abs(rx)).toBeLessThan(0.03);
      expect(Math.abs(rz)).toBeLessThan(0.04);
    }

    // Grass tips move gently while some vertices (roots & moss) stay strictly anchored
    let movedVerts = 0;
    let fixedVerts = 0;
    let maxShift = 0;
    meadowMeshes.forEach((_, g) => {
      for (let i = 0; i < grassBefore[g].length; i += 3) {
        const dx = Math.abs(grassAt22[g][i] - grassAt05[g][i]);
        const dy = Math.abs(grassAt22[g][i + 1] - grassBefore[g][i + 1]);
        expect(dy).toBe(0);
        if (dx > 1e-4) {
          movedVerts++;
          maxShift = Math.max(maxShift, dx);
        } else {
          fixedVerts++;
        }
      }
    });
    expect(movedVerts).toBeGreaterThan(100);
    expect(fixedVerts).toBeGreaterThan(movedVerts);
    expect(maxShift).toBeLessThan(0.18);

    // Stage 6 windows remain steady warm light
    expect((lampMesh.material as T.MeshBasicMaterial).color.getHexString()).toBe(lampColorBefore);

    // Rewinding to Stage 3 hides crowns and zeroes crown rotations
    const s3 = sampleStage(3);
    oak(s3.crown, new T.Color(s3.a.leaf));
    oak.sway(2.2);
    expect(crowns.every((c) => !c.visible && c.rotation.x === 0 && c.rotation.z === 0)).toBe(true);
  });

  it('enforces stage masks for dust, birds, petals and keeps the bot grounded through the channel', () => {
    vi.stubGlobal('document', { createElement: () => makeStubCanvas() });
    const scene = new T.Scene();
    const air = life(scene);
    const field = scene.children[0] as T.Points;
    const birds = scene.children.slice(1, 4) as T.Sprite[];
    const bot = scene.children[4] as T.Sprite;
    const bufferRef = field.geometry.attributes.position.array;

    // Birds share one texture and one material
    expect(birds[0].material).toBe(birds[1].material);
    expect(birds[1].material).toBe(birds[2].material);

    // Stage masks across all 6 stages
    const expectedField = [true, true, false, false, true, true];
    const expectedBirds = [false, false, false, true, true, true];
    stages.forEach((s, idx) => {
      air.paint(s.dust, s.petals, s.birds, s.water, s.depth);
      expect(field.visible).toBe(expectedField[idx]);
      expect(birds.every((b) => b.visible === expectedBirds[idx])).toBe(true);
    });

    // Dust (Stage 1) and petals (Stage 6) reuse the exact same buffer and stay above ground
    for (const stageNum of [1, 6]) {
      const s = sampleStage(stageNum);
      air.paint(s.dust, s.petals, s.birds, s.water, s.depth);
      air.move(4.5);
      expect(field.geometry.attributes.position.array).toBe(bufferRef);
      for (let i = 0; i < bufferRef.length; i += 3) {
        const [x, y, z] = [bufferRef[i], bufferRef[i + 1], bufferRef[i + 2]];
        expect(y).toBeGreaterThanOrEqual(height(x, z) + 0.1 - 1e-5);
      }
    }

    // Bot patrol: grounded in Stage 1 dry channel and fords at waterline in Stage 6 without edge popping
    const channelX = bend(4);
    const s1 = sampleStage(1);
    air.paint(s1.dust, s1.petals, s1.birds, s1.water, s1.depth);
    let sawDryCrossing = false;
    let sawLeftFacing = false;
    let sawRightFacing = false;
    for (let t = 0; t < 44; t += 0.25) {
      air.move(t);
      expect(bot.visible).toBe(true);
      expect(bot.position.z).toBe(4);
      if (bot.scale.x > 0) sawRightFacing = true;
      if (bot.scale.x < 0) sawLeftFacing = true;
      if (Math.abs(bot.position.x - channelX) < 0.45) {
        sawDryCrossing = true;
        // Grounded in the dry bed (far below the old 0.39 hover clamp)
        expect(bot.position.y).toBeLessThan(0.05);
        expect(bot.position.y).toBeCloseTo(height(bot.position.x, 4) + 0.255, 1);
      }
    }
    expect(sawDryCrossing).toBe(true);
    expect(sawLeftFacing).toBe(true);
    expect(sawRightFacing).toBe(true);

    // Stage 6 channel crossing fords cleanly near the waterline (level = -0.04)
    const s6 = sampleStage(6);
    air.paint(s6.dust, s6.petals, s6.birds, s6.water, s6.depth);
    let sawWetCrossing = false;
    for (let t = 0; t < 22; t += 0.25) {
      air.move(t);
      if (Math.abs(bot.position.x - channelX) < 0.45) {
        sawWetCrossing = true;
        expect(bot.position.y).toBeGreaterThan(s6.depth + 0.2);
        expect(bot.position.y).toBeLessThan(s6.depth + 0.3);
      }
    }
    expect(sawWetCrossing).toBe(true);
    air.dispose();
  });
});

describe('diorama scheduler, reduced motion, hidden-tab recovery and context loss', () => {
  async function mountFixture(initialReduced: boolean) {
    let hidden = false;
    let now = 1000;
    const rafQueue = new Map<number, (ts: number) => void>();
    let nextRaf = 1;
    const docListeners = new Map<string, Set<EventListener>>();
    const canvasListeners = new Map<string, Set<EventListener>>();
    const motionListeners = new Set<(e: MediaQueryListEvent) => void>();

    function addTracked(
      store: Map<string, Set<EventListener>>,
      type: string,
      fn: EventListener,
      opts?: { signal?: AbortSignal },
    ) {
      let set = store.get(type);
      if (!set) store.set(type, (set = new Set()));
      set.add(fn);
      opts?.signal?.addEventListener('abort', () => set!.delete(fn));
    }

    const webglCanvas = {
      ...makeStubCanvas(),
      getContext: (type: string) => (type === 'webgl2' ? {} : null),
      addEventListener: (type: string, fn: EventListener, opts?: { signal?: AbortSignal }) =>
        addTracked(canvasListeners, type, fn, opts),
    };
    let created = 0;
    const docStub = {
      get hidden() {
        return hidden;
      },
      createElement: () => (created++ === 0 ? webglCanvas : makeStubCanvas()),
      addEventListener: (type: string, fn: EventListener, opts?: { signal?: AbortSignal }) =>
        addTracked(docListeners, type, fn, opts),
    };
    const mql = {
      matches: initialReduced,
      addEventListener: (
        type: string,
        fn: (e: MediaQueryListEvent) => void,
        opts?: { signal?: AbortSignal },
      ) => {
        if (type === 'change') {
          motionListeners.add(fn);
          opts?.signal?.addEventListener('abort', () => motionListeners.delete(fn));
        }
      },
    };

    const renderCalls: { ts: number; botX: number }[] = [];
    const disposeSpy = vi.fn();
    vi.doMock('three', async () => {
      const actual = await vi.importActual<typeof import('three')>('three');
      class MockWebGLRenderer {
        setPixelRatio() {}
        setSize() {}
        render(scene: T.Scene) {
          const bot = scene.children.at(-1);
          renderCalls.push({ ts: now, botX: bot ? bot.position.x : 0 });
        }
        dispose() {
          disposeSpy();
        }
      }
      return { ...actual, WebGLRenderer: MockWebGLRenderer };
    });

    vi.stubGlobal('document', docStub);
    vi.stubGlobal('window', { matchMedia: () => mql });
    vi.stubGlobal('devicePixelRatio', 1);
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('performance', { now: () => now });
    vi.stubGlobal('requestAnimationFrame', (cb: (ts: number) => void) => {
      const id = nextRaf++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafQueue.delete(id);
    });

    const host = {
      clientWidth: 800,
      clientHeight: 450,
      prepend: vi.fn(),
      classList: { add: vi.fn(), remove: vi.fn() },
    } as unknown as HTMLElement;
    const button = { dispatchEvent: vi.fn() } as unknown as HTMLButtonElement;

    const { mountDiorama } = await import('../src/scene/diorama');
    const api = mountDiorama(host, button, 1)!;

    function tick(deltaMs: number) {
      now += deltaMs;
      const entries = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of entries) cb(now);
    }

    return {
      api,
      host,
      renderCalls,
      rafQueue,
      disposeSpy,
      docListeners,
      canvasListeners,
      motionListeners,
      setHidden(value: boolean) {
        hidden = value;
        for (const fn of [...(docListeners.get('visibilitychange') ?? [])]) fn(new Event('visibilitychange'));
      },
      setReduced(value: boolean) {
        mql.matches = value;
        for (const fn of [...motionListeners]) fn({ matches: value } as MediaQueryListEvent);
      },
      loseContext() {
        for (const fn of [...(canvasListeners.get('webglcontextlost') ?? [])]) fn(new Event('webglcontextlost'));
      },
      tick,
    };
  }

  it('honors prefers-reduced-motion at startup and on live preference changes while preserving preview and camera', async () => {
    vi.resetModules();
    const f = await mountFixture(true);
    // Initial draw occurs once and stops scheduling idle frames.
    expect(f.rafQueue.size).toBe(1);
    f.tick(34);
    expect(f.renderCalls.length).toBe(1);
    expect(f.rafQueue.size).toBe(0);
    const botStart = f.renderCalls[0].botX;

    // Preview scrub and camera preset redraw on demand and stay frozen in decorative motion.
    f.api.setStage(3.5, true);
    expect(f.rafQueue.size).toBe(1);
    f.tick(500);
    expect(f.renderCalls.length).toBe(2);
    expect(f.renderCalls[1].botX).toBe(botStart);
    expect(f.rafQueue.size).toBe(0);

    f.api.setCamera(0.3);
    expect(f.rafQueue.size).toBe(1);
    f.tick(500);
    expect(f.renderCalls.length).toBe(3);
    expect(f.renderCalls[2].botX).toBe(botStart);
    expect(f.rafQueue.size).toBe(0);

    // Switching to normal motion resumes a single loop without any jump.
    f.setReduced(false);
    expect(f.rafQueue.size).toBe(1);
    f.tick(34);
    expect(f.renderCalls.at(-1)!.botX).toBe(botStart); // first resumed frame has dt = 0
    f.tick(50);
    expect(f.renderCalls.at(-1)!.botX).not.toBe(botStart);
    expect(f.rafQueue.size).toBe(1);

    // Switching back to reduced motion freezes right where it is and stops idle scheduling.
    const frozenX = f.renderCalls.at(-1)!.botX;
    f.setReduced(true);
    f.tick(34);
    expect(f.renderCalls.at(-1)!.botX).toBe(frozenX);
    expect(f.rafQueue.size).toBe(0);
  });

  it('pauses on hidden tab, resumes without a catch-up burst, and cleans up on context loss', async () => {
    vi.resetModules();
    const f = await mountFixture(false);
    f.tick(34);
    f.tick(40);
    const beforeHideX = f.renderCalls.at(-1)!.botX;
    const countBeforeHide = f.renderCalls.length;

    // Hide tab for 30 seconds -> zero renders, zero queued rAFs.
    f.setHidden(true);
    expect(f.rafQueue.size).toBe(0);
    f.tick(30000);
    expect(f.renderCalls.length).toBe(countBeforeHide);

    // Repeated visibility events must not duplicate loops; resume has zero catch-up burst.
    f.setHidden(false);
    f.setHidden(false);
    expect(f.rafQueue.size).toBe(1);
    f.tick(16);
    expect(f.renderCalls.length).toBe(countBeforeHide + 1);
    expect(f.renderCalls.at(-1)!.botX).toBe(beforeHideX);
    f.tick(40);
    expect(Math.abs(f.renderCalls.at(-1)!.botX - beforeHideX)).toBeLessThan(0.1);

    // WebGL context loss during motion cleans up renderer, rAF, and all listeners.
    f.loseContext();
    expect(f.disposeSpy).toHaveBeenCalledTimes(1);
    expect(f.rafQueue.size).toBe(0);
    expect(f.motionListeners.size).toBe(0);
    expect(f.docListeners.get('visibilitychange')?.size ?? 0).toBe(0);
    expect(f.canvasListeners.get('webglcontextlost')?.size ?? 0).toBe(0);

    // Post-fallback calls do not reschedule or throw.
    f.api.setStage(5, true);
    f.api.setCamera(0);
    expect(f.rafQueue.size).toBe(0);
  });
});
