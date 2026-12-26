import { BALANCE } from './balance';
import { cssStageWeights } from './dev/stage-preview';
import { mountStageScrubber } from './dev/stage-scrubber';
import {
  FERN_ENTRIES,
  getClickScrap,
  getCoolingLoopTurbineCost,
  getDeconstructionRigCost,
  getHaulerBotCost,
  getLifeRate,
  getNetEnergyRate,
  getSalvageBotCost,
  getScrapRate,
  getSolarPanelCost,
  getWindFrameCost,
  type DismantleResult,
  type GameController,
  type GameState,
  type OfflineSummary,
} from './game';

export interface AppView {
  update(state: Readonly<GameState>): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatOfflineNotice(summary: OfflineSummary): string {
  const parts: string[] = [];
  const scrap = Math.floor(summary.scrapGained);
  const energy = Math.floor(summary.energyGained);
  const life = Number(summary.lifeGained.toFixed(1));

  if (scrap > 0) {
    parts.push(`+${scrap} Scrap`);
  }
  if (energy > 0) {
    parts.push(`+${energy} Energy`);
  }
  if (life > 0) {
    parts.push(`+${life.toFixed(1)} Life`);
  }
  return parts.length > 0 ? `While you were gone: ${parts.join(', ')}` : '';
}

function getStageLabel(stage: number): string {
  if (stage >= BALANCE.gates.raiseTheOutpost.targetStage) {
    return `Stage ${BALANCE.gates.raiseTheOutpost.targetStage} — ${BALANCE.gates.raiseTheOutpost.targetStageName}`;
  }
  if (stage >= BALANCE.gates.wakeTheForest.targetStage) {
    return `Stage ${BALANCE.gates.wakeTheForest.targetStage} — ${BALANCE.gates.wakeTheForest.targetStageName}`;
  }
  if (stage >= BALANCE.gates.scrubTheSky.targetStage) {
    return `Stage ${BALANCE.gates.scrubTheSky.targetStage} — ${BALANCE.gates.scrubTheSky.targetStageName}`;
  }
  if (stage >= BALANCE.gates.sowTheBanks.targetStage) {
    return `Stage ${BALANCE.gates.sowTheBanks.targetStage} — ${BALANCE.gates.sowTheBanks.targetStageName}`;
  }
  if (stage >= BALANCE.gates.breakTheIceDam.targetStage) {
    return `Stage ${BALANCE.gates.breakTheIceDam.targetStage} — ${BALANCE.gates.breakTheIceDam.targetStageName}`;
  }
  return 'Stage 1 — Dead Air';
}

interface StageLayerOptions {
  includeGreenPatches?: boolean;
  includeClouds?: boolean;
  includeTreeCanopy?: boolean;
  includeWildlife?: boolean;
  includeOutpostLights?: boolean;
  includeStars?: boolean;
}

function createStageLayer(stageClass: string, options: StageLayerOptions = {}): HTMLElement {
  const layer = el('div', `scene-layer ${stageClass}`);

  const sky = el('div', 'scene-sky');
  const horizonHaze = el('div', 'scene-horizon-haze');
  const distantRidge = el('div', 'scene-distant-ridge');
  const ground = el('div', 'scene-ground');

  if (options.includeStars) {
    const stars = el('div', 'scene-stars');
    for (const cls of [
      'star star-1',
      'star star-2',
      'star star-3',
      'star star-4',
      'star star-5',
      'star star-6',
      'star star-7',
    ]) {
      stars.append(el('div', cls));
    }
    sky.append(stars);
  }

  if (options.includeClouds) {
    const clouds = el('div', 'scene-clouds');
    for (const cls of ['cloud cloud-1', 'cloud cloud-2', 'cloud cloud-3']) {
      clouds.append(el('div', cls));
    }
    sky.append(clouds);
  }

  // Center landmark: wide, low receding river channel
  const channelGroup = el('div', 'channel-group');
  const channelBanks = el('div', 'channel-banks');
  const channelBed = el('div', 'channel-bed');
  const channelStreak = el('div', 'channel-streak');
  channelGroup.append(channelBanks, channelBed, channelStreak);

  if (options.includeGreenPatches) {
    const patches = el('div', 'moss-patches');
    for (const cls of [
      'moss-patch moss-left-far',
      'moss-patch moss-left-mid',
      'moss-patch moss-left-near',
      'moss-patch moss-right-far',
      'moss-patch moss-right-mid',
      'moss-patch moss-right-near',
    ]) {
      patches.append(el('div', cls));
    }
    channelGroup.append(patches);
  }

  // Left landmark: dead data-center hall + toppled cooling tower (outpost at Stage 6)
  const ruin = el('div', 'ruin-group');
  const ruinHall = el('div', 'ruin-hall');
  const ruinRibLeft = el('div', 'ruin-rib ruin-rib-1');
  const ruinRibMid = el('div', 'ruin-rib ruin-rib-2');
  const ruinRibRight = el('div', 'ruin-rib ruin-rib-3');
  const coolingTower = el('div', 'cooling-tower');
  ruin.append(ruinHall, ruinRibLeft, ruinRibMid, ruinRibRight, coolingTower);

  if (options.includeOutpostLights) {
    const lights = el('div', 'outpost-lights');
    for (const cls of [
      'outpost-window outpost-window-1',
      'outpost-window outpost-window-2',
      'outpost-window outpost-window-3',
      'outpost-window outpost-window-4',
      'outpost-window outpost-window-5',
    ]) {
      lights.append(el('div', cls));
    }
    ruin.append(lights);
  }

  // Right landmark: low hill + single tree (bare Stages 1–4, leafed Stages 5–6)
  const hillGroup = el('div', 'hill-group');
  const hill = el('div', 'hill');
  const tree = el('div', 'dead-tree');
  const trunk = el('div', 'tree-trunk');
  const branchLeft = el('div', 'tree-branch tree-branch-left');
  const branchRight = el('div', 'tree-branch tree-branch-right');
  const branchTop = el('div', 'tree-branch tree-branch-top');
  tree.append(trunk, branchLeft, branchRight, branchTop);

  if (options.includeTreeCanopy) {
    const canopy = el('div', 'tree-canopy');
    canopy.append(
      el('div', 'canopy-lobe canopy-main'),
      el('div', 'canopy-lobe canopy-left'),
      el('div', 'canopy-lobe canopy-right'),
    );
    tree.append(canopy);
  }

  hillGroup.append(hill, tree);

  const foreground = el('div', 'scene-foreground');

  layer.append(sky, horizonHaze, distantRidge, ground, channelGroup, ruin, hillGroup, foreground);

  if (options.includeWildlife) {
    const wildlife = el('div', 'scene-wildlife');
    wildlife.append(
      el('div', 'bird bird-1'),
      el('div', 'bird bird-2'),
      el('div', 'bird bird-3'),
      el('div', 'animal animal-1'),
      el('div', 'animal animal-2'),
    );
    layer.append(wildlife);
  }

  return layer;
}

interface UpgradeButtonRefs {
  button: HTMLButtonElement;
  title: HTMLElement;
  meta: HTMLElement;
  cost: HTMLElement;
  badge: HTMLElement;
}

function createUpgradeRow(
  id: string,
  titleText: string,
  isGate: boolean,
  onClick: () => void,
): UpgradeButtonRefs {
  const button = el('button', isGate ? 'upgrade-row is-gate' : 'upgrade-row');
  button.type = 'button';
  button.dataset.item = id;

  const left = el('div', 'upgrade-left');
  const titleLine = el('div', 'upgrade-title-line');
  const title = el('span', 'upgrade-title', titleText);
  const badge = el('span', 'upgrade-badge');
  badge.hidden = true;
  titleLine.append(title, badge);

  const meta = el('div', 'upgrade-meta');
  left.append(titleLine, meta);

  const cost = el('div', 'upgrade-cost');
  button.append(left, cost);
  button.addEventListener('click', onClick);

  return { button, title, meta, cost, badge };
}

function updateBotPowerBadge(badge: HTMLElement, owned: number, powered: number): void {
  if (owned > 0 && powered < owned) {
    badge.hidden = false;
    badge.textContent = powered === 0 ? 'no power' : `${powered}/${owned} powered`;
    badge.classList.add('is-warning');
  } else {
    badge.hidden = true;
    badge.classList.remove('is-warning');
  }
}

function updateLifeProducerRow(
  row: UpgradeButtonRefs,
  unlocked: boolean,
  owned: boolean,
  powered: boolean,
  scrap: number,
  spec: {
    readonly scrapCost: number;
    readonly energyDrawPerSec: number;
    readonly lifePerSec: number;
  },
): void {
  row.button.hidden = !unlocked;
  if (!unlocked) {
    return;
  }
  row.meta.textContent = `-${spec.energyDrawPerSec} Energy/s · +${spec.lifePerSec} Life/s`;
  if (owned) {
    row.cost.textContent = 'Owned';
    row.button.disabled = true;
    row.button.classList.add('is-owned');
    if (!powered) {
      row.badge.hidden = false;
      row.badge.textContent = 'no power';
      row.badge.classList.add('is-warning');
    } else {
      row.badge.hidden = true;
      row.badge.classList.remove('is-warning');
    }
  } else {
    row.cost.textContent = `${spec.scrapCost} Scrap`;
    row.button.disabled = scrap < spec.scrapCost;
    row.button.classList.remove('is-owned');
    row.badge.hidden = true;
  }
}

export function mountApp(root: HTMLElement, controller: GameController): AppView {
  const app = el('main', 'app-shell');

  // ── Scene area (top ~60%) ─────────────────────────────────
  const scene = el('section', 'scene-area');
  scene.setAttribute('aria-label', 'Planet restoration scene');

  const stage1Layer = createStageLayer('stage-1 is-visible');
  const stage2Layer = createStageLayer('stage-2');
  const stage3Layer = createStageLayer('stage-3', { includeGreenPatches: true });
  const stage4Layer = createStageLayer('stage-4', {
    includeGreenPatches: true,
    includeClouds: true,
  });
  const stage5Layer = createStageLayer('stage-5', {
    includeGreenPatches: true,
    includeClouds: true,
    includeTreeCanopy: true,
    includeWildlife: true,
  });
  const stage6Layer = createStageLayer('stage-6', {
    includeGreenPatches: true,
    includeTreeCanopy: true,
    includeOutpostLights: true,
    includeStars: true,
  });

  // Interactive hit area over the ruin across all stages
  const ruinHit = el('button', 'ruin-hit-area');
  ruinHit.type = 'button';
  ruinHit.setAttribute('aria-label', 'Dismantle ruin');
  ruinHit.title = 'Click to dismantle ruin for Scrap';

  const floaterLayer = el('div', 'floater-layer');
  floaterLayer.setAttribute('aria-hidden', 'true');

  const stageLabel = el('p', 'scene-label', getStageLabel(controller.getState().stage));

  scene.append(
    stage1Layer,
    stage2Layer,
    stage3Layer,
    stage4Layer,
    stage5Layer,
    stage6Layer,
    ruinHit,
    floaterLayer,
    stageLabel,
  );

  // ── Management panel (bottom ~40%) ────────────────────────
  const panel = el('section', 'management-panel');
  panel.setAttribute('aria-label', 'Management panel');

  const topRow = el('div', 'panel-top-row');

  const resourceBar = el('div', 'resource-bar');

  const scrapItem = el('span', 'resource-item');
  const scrapVal = el('span', 'resource-value');
  const scrapRateEl = el('span', 'resource-rate');
  scrapItem.append(el('span', 'resource-label', 'Scrap: '), scrapVal, scrapRateEl);

  const energyItem = el('span', 'resource-item');
  const energyVal = el('span', 'resource-value');
  const energyRateEl = el('span', 'resource-rate');
  energyItem.append(el('span', 'resource-label', 'Energy: '), energyVal, energyRateEl);

  const lifeItem = el('span', 'resource-item');
  const lifeVal = el('span', 'resource-value');
  const lifeRateEl = el('span', 'resource-rate');
  const lifeLockNote = el(
    'span',
    'resource-lock-note',
    ` (Stage ${BALANCE.gates.breakTheIceDam.targetStage})`,
  );
  lifeItem.append(el('span', 'resource-label', 'Life: '), lifeVal, lifeRateEl, lifeLockNote);

  resourceBar.append(
    scrapItem,
    el('span', 'resource-sep', '·'),
    energyItem,
    el('span', 'resource-sep', '·'),
    lifeItem,
  );

  const resetBtn = el('button', 'reset-btn', 'Reset save');
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', () => {
    const confirmed = window.confirm('Reset your save and start a fresh planet?');
    if (confirmed) {
      controller.resetSave();
      view.update(controller.getState());
    }
  });

  topRow.append(resourceBar, resetBtn);

  // Offline & completion banners
  const offlineBanner = el('div', 'status-banner offline-banner');
  offlineBanner.hidden = true;
  const offlineText = el('span', 'status-banner-text');
  const offlineDismiss = el('button', 'banner-dismiss', '×');
  offlineDismiss.type = 'button';
  offlineDismiss.setAttribute('aria-label', 'Dismiss offline earnings notice');
  offlineDismiss.addEventListener('click', () => {
    controller.dismissOfflineNotice();
    view.update(controller.getState());
  });
  offlineBanner.append(offlineText, offlineDismiss);

  const completeBanner = el('div', 'status-banner complete-banner');
  completeBanner.hidden = true;

  // Dismantle action
  const actionRow = el('div', 'action-row');
  const dismantleBtn = el('button', 'dismantle-btn', 'Dismantle');
  dismantleBtn.type = 'button';
  actionRow.append(dismantleBtn);

  // Columns: Upgrades + FERN log
  const columns = el('div', 'panel-columns');

  const upgradesSection = el('div', 'panel-box upgrades-section');
  const upgradesHeading = el('h2', 'panel-heading', 'Upgrades');
  const upgradesList = el('div', 'upgrades-list');
  upgradesList.setAttribute('aria-label', 'Upgrades list');

  const refresh = () => view.update(controller.getState());

  // Stage gates (active next gate shown at top of list so goal is always visible)
  const iceDamRow = createUpgradeRow(
    'ice-dam',
    `Gate: ${BALANCE.gates.breakTheIceDam.name}`,
    true,
    () => {
      if (controller.buyIceDamGate()) {
        refresh();
      }
    },
  );
  const sowBanksRow = createUpgradeRow(
    'sow-banks',
    `Gate: ${BALANCE.gates.sowTheBanks.name}`,
    true,
    () => {
      if (controller.buySowTheBanksGate()) {
        refresh();
      }
    },
  );
  const scrubSkyRow = createUpgradeRow(
    'scrub-sky',
    `Gate: ${BALANCE.gates.scrubTheSky.name}`,
    true,
    () => {
      if (controller.buyScrubTheSkyGate()) {
        refresh();
      }
    },
  );
  const wakeForestRow = createUpgradeRow(
    'wake-forest',
    `Gate: ${BALANCE.gates.wakeTheForest.name}`,
    true,
    () => {
      if (controller.buyWakeTheForestGate()) {
        refresh();
      }
    },
  );
  const raiseOutpostRow = createUpgradeRow(
    'raise-outpost',
    `Gate: ${BALANCE.gates.raiseTheOutpost.name}`,
    true,
    () => {
      if (controller.buyRaiseTheOutpostGate()) {
        refresh();
      }
    },
  );
  const departRow = createUpgradeRow(
    'depart',
    `Gate: ${BALANCE.gates.depart.name}`,
    true,
    () => {
      if (controller.buyDepartGate()) {
        refresh();
      }
    },
  );

  // Tools
  const glovesRow = createUpgradeRow(
    'gloves',
    BALANCE.tools.reinforcedGloves.name,
    false,
    () => {
      if (controller.buyReinforcedGloves()) {
        refresh();
      }
    },
  );
  const magnetRow = createUpgradeRow(
    'magnet',
    BALANCE.tools.scrapMagnet.name,
    false,
    () => {
      if (controller.buyScrapMagnet()) {
        refresh();
      }
    },
  );
  const torchRow = createUpgradeRow(
    'cutting-torch',
    BALANCE.tools.cuttingTorch.name,
    false,
    () => {
      if (controller.buyCuttingTorch()) {
        refresh();
      }
    },
  );
  const crewRow = createUpgradeRow(
    'crew-training',
    BALANCE.tools.crewTraining.name,
    false,
    () => {
      if (controller.buyCrewTraining()) {
        refresh();
      }
    },
  );

  // Automation — salvage
  const botRow = createUpgradeRow(
    'bot',
    BALANCE.automation.salvageBot.name,
    false,
    () => {
      if (controller.buySalvageBot()) {
        refresh();
      }
    },
  );
  const haulerRow = createUpgradeRow(
    'hauler-bot',
    BALANCE.automation.haulerBot.name,
    false,
    () => {
      if (controller.buyHaulerBot()) {
        refresh();
      }
    },
  );
  const rigRow = createUpgradeRow(
    'deconstruction-rig',
    BALANCE.automation.deconstructionRig.name,
    false,
    () => {
      if (controller.buyDeconstructionRig()) {
        refresh();
      }
    },
  );

  // Power
  const solarRow = createUpgradeRow(
    'solar',
    BALANCE.power.scavengedSolarPanel.name,
    false,
    () => {
      if (controller.buySolarPanel()) {
        refresh();
      }
    },
  );
  const windRow = createUpgradeRow(
    'wind-frame',
    BALANCE.power.windFrame.name,
    false,
    () => {
      if (controller.buyWindFrame()) {
        refresh();
      }
    },
  );
  const turbineRow = createUpgradeRow(
    'cooling-turbine',
    BALANCE.power.coolingLoopTurbine.name,
    false,
    () => {
      if (controller.buyCoolingLoopTurbine()) {
        refresh();
      }
    },
  );

  // Restoration — Life producers (stage-gated)
  const pumpRow = createUpgradeRow(
    'pump',
    BALANCE.restoration.waterPump.name,
    false,
    () => {
      if (controller.buyWaterPump()) {
        refresh();
      }
    },
  );
  const seedSpreaderRow = createUpgradeRow(
    'seed-spreader',
    BALANCE.restoration.seedSpreader.name,
    false,
    () => {
      if (controller.buySeedSpreader()) {
        refresh();
      }
    },
  );
  const rainCatcherRow = createUpgradeRow(
    'rain-catcher',
    BALANCE.restoration.rainCatcher.name,
    false,
    () => {
      if (controller.buyRainCatcher()) {
        refresh();
      }
    },
  );
  const groveTenderRow = createUpgradeRow(
    'grove-tender',
    BALANCE.restoration.groveTender.name,
    false,
    () => {
      if (controller.buyGroveTender()) {
        refresh();
      }
    },
  );

  upgradesList.append(
    iceDamRow.button,
    sowBanksRow.button,
    scrubSkyRow.button,
    wakeForestRow.button,
    raiseOutpostRow.button,
    departRow.button,
    glovesRow.button,
    magnetRow.button,
    torchRow.button,
    crewRow.button,
    botRow.button,
    solarRow.button,
    windRow.button,
    pumpRow.button,
    seedSpreaderRow.button,
    haulerRow.button,
    turbineRow.button,
    rainCatcherRow.button,
    groveTenderRow.button,
    rigRow.button,
  );
  upgradesSection.append(upgradesHeading, upgradesList);

  const fernSection = el('div', 'panel-box fern-section');
  const fernHeading = el('h2', 'panel-heading', 'FERN');
  const fernLog = el('div', 'fern-log');
  fernLog.setAttribute('role', 'log');
  fernLog.setAttribute('aria-label', 'FERN log');
  fernSection.append(fernHeading, fernLog);

  columns.append(upgradesSection, fernSection);
  panel.append(topRow, offlineBanner, completeBanner, actionRow, columns);

  app.append(scene, panel);
  root.replaceChildren(app);

  // ── Visual click feedback (shake + floaters) ──────────────
  let shakeTimer: number | null = null;
  const ruinNodes = [
    stage1Layer.querySelector('.ruin-group'),
    stage2Layer.querySelector('.ruin-group'),
    stage3Layer.querySelector('.ruin-group'),
    stage4Layer.querySelector('.ruin-group'),
    stage5Layer.querySelector('.ruin-group'),
    stage6Layer.querySelector('.ruin-group'),
  ].filter((n): n is HTMLElement => n !== null);

  function triggerRuinShake(): void {
    for (const node of ruinNodes) {
      node.classList.remove('is-shaking');
      void node.offsetWidth;
      node.classList.add('is-shaking');
    }
    if (shakeTimer !== null) {
      window.clearTimeout(shakeTimer);
    }
    shakeTimer = window.setTimeout(() => {
      for (const node of ruinNodes) {
        node.classList.remove('is-shaking');
      }
      shakeTimer = null;
    }, 180);
  }

  function spawnFloater(text: string, isBonus: boolean, xPercent: number, yPercent: number): void {
    const node = el('span', isBonus ? 'click-floater is-bonus' : 'click-floater', text);
    node.style.left = `${xPercent}%`;
    node.style.top = `${yPercent}%`;
    floaterLayer.append(node);
    window.setTimeout(() => {
      node.remove();
    }, 750);
  }

  function handleDismantle(result: DismantleResult, xPercent: number, yPercent: number): void {
    triggerRuinShake();
    spawnFloater(`+${result.scrapGained} Scrap`, false, xPercent, yPercent);
    if (result.bonusScrap > 0) {
      spawnFloater(`+${result.bonusScrap} bonus`, true, xPercent + 5, Math.max(12, yPercent - 8));
    }
    refresh();
  }

  dismantleBtn.addEventListener('click', () => {
    const jitter = (Math.random() - 0.5) * 6;
    handleDismantle(controller.dismantle(), 18 + jitter, 52);
  });

  ruinHit.addEventListener('click', (event: MouseEvent) => {
    // Preview camera interaction must not dismantle the actual ruin.
    if (scrubber.active) return;
    const rect = scene.getBoundingClientRect();
    let xPct = 18;
    let yPct = 52;
    if (rect.width > 0 && rect.height > 0 && event.clientX > 0) {
      xPct = Math.min(42, Math.max(6, ((event.clientX - rect.left) / rect.width) * 100));
      yPct = Math.min(76, Math.max(24, ((event.clientY - rect.top) / rect.height) * 100));
    }
    handleDismantle(controller.dismantle(), xPct, yPct);
  });

  // Keep the CSS layers current even when covered. Context loss can reveal
  // them immediately, without replaying a purchase or touching the save.
  let plot: { setStage(stage: number, immediate?: boolean): void; setCamera(yaw: number): void } | undefined;
  let realStage = controller.getState().stage;
  let previewStage: number | null = null;
  const layers = [stage1Layer, stage2Layer, stage3Layer, stage4Layer, stage5Layer, stage6Layer];
  const scrubber = mountStageScrubber(scene, {
    realStage: () => realStage,
    render(stage) {
      previewStage = stage;
      if (stage === null) {
        // The real CSS classes keep updating beneath the preview. Flush the
        // restored opacity while transitions are disabled so closing snaps.
        for (const layer of layers) layer.style.removeProperty('opacity');
        void scene.offsetWidth;
        scene.classList.remove('is-previewing');
        plot?.setStage(realStage, true);
      } else {
        scene.classList.add('is-previewing');
        cssStageWeights(stage).forEach((weight, i) => {
          layers[i].style.opacity = String(weight);
        });
        plot?.setStage(stage, true);
      }
    },
    camera(yaw) {
      plot?.setCamera(yaw);
    },
  });
  if ('WebGL2RenderingContext' in window) {
    void import('./scene/diorama').then(({ mountDiorama }) => {
      plot = mountDiorama(scene, ruinHit, previewStage ?? realStage);
      scrubber.sync();
    }).catch(error => console.warn('Keeping the CSS landscape', error));
  }

  let renderedFernKey = '';

  const view: AppView = {
    update(state: Readonly<GameState>): void {
      const stage2Unlocked = state.stage >= BALANCE.gates.breakTheIceDam.targetStage;
      const stage3Unlocked = state.stage >= BALANCE.gates.sowTheBanks.targetStage;
      const stage4Unlocked = state.stage >= BALANCE.gates.scrubTheSky.targetStage;
      const stage5Unlocked = state.stage >= BALANCE.gates.wakeTheForest.targetStage;
      const stage6Unlocked = state.stage >= BALANCE.gates.raiseTheOutpost.targetStage;

      realStage = state.stage;
      // Crossfade real stage layers, even while preview overrides opacity.
      stage2Layer.classList.toggle('is-visible', stage2Unlocked);
      stage3Layer.classList.toggle('is-visible', stage3Unlocked);
      stage4Layer.classList.toggle('is-visible', stage4Unlocked);
      stage5Layer.classList.toggle('is-visible', stage5Unlocked);
      stage6Layer.classList.toggle('is-visible', stage6Unlocked);
      stageLabel.textContent = getStageLabel(state.stage);
      scrubber.sync();
      if (!scrubber.active) plot?.setStage(state.stage);

      // Resources
      scrapVal.textContent = String(Math.floor(state.scrap));
      const scrapRate = getScrapRate(state);
      scrapRateEl.textContent = scrapRate > 0 ? ` (+${scrapRate}/s)` : '';

      energyVal.textContent = String(Math.floor(state.energy));
      const netEnergy = getNetEnergyRate(state);
      const hasEnergyActivity =
        state.solarPanels > 0 ||
        state.windFrames > 0 ||
        state.coolingLoopTurbines > 0 ||
        state.salvageBots > 0 ||
        state.haulerBots > 0 ||
        state.deconstructionRigs > 0 ||
        state.hasWaterPump ||
        state.hasSeedSpreader ||
        state.hasRainCatcher ||
        state.hasGroveTender;
      if (hasEnergyActivity) {
        const prefix = netEnergy > 0 ? '+' : '';
        energyRateEl.textContent = ` (${prefix}${netEnergy}/s)`;
      } else {
        energyRateEl.textContent = '';
      }

      lifeVal.textContent = state.life.toFixed(1);
      const lifeRate = getLifeRate(state);
      lifeRateEl.textContent = stage2Unlocked && lifeRate > 0 ? ` (+${lifeRate.toFixed(1)}/s)` : '';
      lifeItem.classList.toggle('is-locked', !stage2Unlocked);
      if (stage2Unlocked) {
        delete lifeItem.dataset.locked;
      } else {
        lifeItem.dataset.locked = 'true';
      }
      lifeLockNote.hidden = stage2Unlocked;

      // Offline banner
      const offlineMessage = state.offlineSummary ? formatOfflineNotice(state.offlineSummary) : '';
      if (offlineMessage) {
        offlineText.textContent = offlineMessage;
        offlineBanner.hidden = false;
      } else {
        offlineBanner.hidden = true;
      }

      // Planet complete banner (Stage 6 Depart)
      if (state.planetComplete) {
        const doneAt = state.planetCompletedAtSeconds ?? state.elapsedSeconds;
        completeBanner.textContent = `Planet complete — ${BALANCE.gates.raiseTheOutpost.targetStageName} restored (${formatDuration(doneAt)})`;
        completeBanner.hidden = false;
      } else {
        completeBanner.hidden = true;
      }

      // Dismantle button
      const clickVal = getClickScrap(state);
      dismantleBtn.textContent = `Dismantle (+${clickVal} Scrap)`;

      // ── Active next Stage Gate (always visible at top) ────
      const iceGate = BALANCE.gates.breakTheIceDam;
      iceDamRow.button.hidden = state.iceDamBroken;
      if (!state.iceDamBroken) {
        iceDamRow.meta.textContent = `Unlocks Stage ${iceGate.targetStage} — ${iceGate.targetStageName}`;
        iceDamRow.cost.textContent = `${iceGate.scrapCost} Scrap · ${iceGate.energyBankedCost} Energy`;
        iceDamRow.button.disabled =
          state.scrap < iceGate.scrapCost || state.energy < iceGate.energyBankedCost;
      }

      const greenGate = BALANCE.gates.sowTheBanks;
      sowBanksRow.button.hidden = !state.iceDamBroken || state.banksSown;
      if (state.iceDamBroken && !state.banksSown) {
        sowBanksRow.meta.textContent = `Unlocks Stage ${greenGate.targetStage} — ${greenGate.targetStageName}`;
        sowBanksRow.cost.textContent = `${greenGate.scrapCost} Scrap`;
        sowBanksRow.button.disabled = state.scrap < greenGate.scrapCost;
      }

      const skyGate = BALANCE.gates.scrubTheSky;
      scrubSkyRow.button.hidden = !state.banksSown || state.skyScrubbed;
      if (state.banksSown && !state.skyScrubbed) {
        scrubSkyRow.meta.textContent = `Unlocks Stage ${skyGate.targetStage} — ${skyGate.targetStageName}`;
        scrubSkyRow.cost.textContent = `${skyGate.scrapCost} Scrap · ${skyGate.lifeCost} Life`;
        scrubSkyRow.button.disabled =
          state.scrap < skyGate.scrapCost || state.life < skyGate.lifeCost;
      }

      const forestGate = BALANCE.gates.wakeTheForest;
      wakeForestRow.button.hidden = !state.skyScrubbed || state.forestWoken;
      if (state.skyScrubbed && !state.forestWoken) {
        wakeForestRow.meta.textContent = `Unlocks Stage ${forestGate.targetStage} — ${forestGate.targetStageName}`;
        wakeForestRow.cost.textContent = `${forestGate.scrapCost} Scrap · ${forestGate.lifeCost} Life`;
        wakeForestRow.button.disabled =
          state.scrap < forestGate.scrapCost || state.life < forestGate.lifeCost;
      }

      const outpostGate = BALANCE.gates.raiseTheOutpost;
      raiseOutpostRow.button.hidden = !state.forestWoken || state.outpostRaised;
      if (state.forestWoken && !state.outpostRaised) {
        raiseOutpostRow.meta.textContent = `Unlocks Stage ${outpostGate.targetStage} — ${outpostGate.targetStageName}`;
        raiseOutpostRow.cost.textContent = `${outpostGate.scrapCost} Scrap · ${outpostGate.lifeCost} Life`;
        raiseOutpostRow.button.disabled =
          state.scrap < outpostGate.scrapCost || state.life < outpostGate.lifeCost;
      }

      const departGate = BALANCE.gates.depart;
      departRow.button.hidden = !state.outpostRaised;
      if (state.outpostRaised) {
        if (state.planetComplete) {
          departRow.meta.textContent = 'Planet complete — sandbox continues';
          departRow.cost.textContent = 'Complete';
          departRow.button.disabled = true;
          departRow.button.classList.add('is-owned');
        } else {
          departRow.meta.textContent = `Requires ${departGate.lifetimeLifeRequired} lifetime Life earned`;
          departRow.cost.textContent = `${state.lifetimeLifeEarned.toFixed(1)} / ${departGate.lifetimeLifeRequired} Life`;
          departRow.button.disabled = state.lifetimeLifeEarned < departGate.lifetimeLifeRequired;
          departRow.button.classList.remove('is-owned');
        }
      }

      // ── Tools ─────────────────────────────────────────────
      glovesRow.meta.textContent = `Click ×${BALANCE.tools.reinforcedGloves.clickMultiplier}`;
      if (state.hasReinforcedGloves) {
        glovesRow.cost.textContent = 'Owned';
        glovesRow.button.disabled = true;
        glovesRow.button.classList.add('is-owned');
      } else {
        glovesRow.cost.textContent = `${BALANCE.tools.reinforcedGloves.scrapCost} Scrap`;
        glovesRow.button.disabled = state.scrap < BALANCE.tools.reinforcedGloves.scrapCost;
        glovesRow.button.classList.remove('is-owned');
      }

      magnetRow.meta.textContent = `Every ${BALANCE.tools.scrapMagnet.bonusEveryNthClick}th click: +${BALANCE.tools.scrapMagnet.bonusScrap} Scrap`;
      if (state.hasScrapMagnet) {
        magnetRow.cost.textContent = 'Owned';
        magnetRow.button.disabled = true;
        magnetRow.button.classList.add('is-owned');
      } else {
        magnetRow.cost.textContent = `${BALANCE.tools.scrapMagnet.scrapCost} Scrap`;
        magnetRow.button.disabled = state.scrap < BALANCE.tools.scrapMagnet.scrapCost;
        magnetRow.button.classList.remove('is-owned');
      }

      torchRow.button.hidden = !state.hasReinforcedGloves;
      if (state.hasReinforcedGloves) {
        torchRow.meta.textContent = `Click ×${BALANCE.tools.cuttingTorch.clickMultiplier}`;
        if (state.hasCuttingTorch) {
          torchRow.cost.textContent = 'Owned';
          torchRow.button.disabled = true;
          torchRow.button.classList.add('is-owned');
        } else {
          torchRow.cost.textContent = `${BALANCE.tools.cuttingTorch.scrapCost} Scrap`;
          torchRow.button.disabled = state.scrap < BALANCE.tools.cuttingTorch.scrapCost;
          torchRow.button.classList.remove('is-owned');
        }
      }

      crewRow.button.hidden = !state.hasCuttingTorch;
      if (state.hasCuttingTorch) {
        crewRow.meta.textContent = `Click ×${BALANCE.tools.crewTraining.clickMultiplier}`;
        if (state.hasCrewTraining) {
          crewRow.cost.textContent = 'Owned';
          crewRow.button.disabled = true;
          crewRow.button.classList.add('is-owned');
        } else {
          crewRow.cost.textContent = `${BALANCE.tools.crewTraining.scrapCost} Scrap`;
          crewRow.button.disabled = state.scrap < BALANCE.tools.crewTraining.scrapCost;
          crewRow.button.classList.remove('is-owned');
        }
      }

      // ── Automation — salvage ──────────────────────────────
      const botCost = getSalvageBotCost(state);
      botRow.title.textContent =
        state.salvageBots > 0
          ? `${BALANCE.automation.salvageBot.name} (${state.salvageBots})`
          : BALANCE.automation.salvageBot.name;
      botRow.meta.textContent = `+${BALANCE.automation.salvageBot.scrapPerSec} Scrap/s · -${BALANCE.automation.salvageBot.energyDrawPerSec} Energy/s`;
      botRow.cost.textContent = `${botCost} Scrap`;
      botRow.button.disabled = state.scrap < botCost;
      updateBotPowerBadge(botRow.badge, state.salvageBots, state.poweredBots);

      const haulerCost = getHaulerBotCost(state);
      haulerRow.title.textContent =
        state.haulerBots > 0
          ? `${BALANCE.automation.haulerBot.name} (${state.haulerBots})`
          : BALANCE.automation.haulerBot.name;
      haulerRow.meta.textContent = `+${BALANCE.automation.haulerBot.scrapPerSec} Scrap/s · -${BALANCE.automation.haulerBot.energyDrawPerSec} Energy/s`;
      haulerRow.cost.textContent = `${haulerCost} Scrap`;
      haulerRow.button.disabled = state.scrap < haulerCost;
      updateBotPowerBadge(haulerRow.badge, state.haulerBots, state.poweredHaulerBots);

      const rigCost = getDeconstructionRigCost(state);
      rigRow.title.textContent =
        state.deconstructionRigs > 0
          ? `${BALANCE.automation.deconstructionRig.name} (${state.deconstructionRigs})`
          : BALANCE.automation.deconstructionRig.name;
      rigRow.meta.textContent = `+${BALANCE.automation.deconstructionRig.scrapPerSec} Scrap/s · -${BALANCE.automation.deconstructionRig.energyDrawPerSec} Energy/s`;
      rigRow.cost.textContent = `${rigCost} Scrap`;
      rigRow.button.disabled = state.scrap < rigCost;
      updateBotPowerBadge(
        rigRow.badge,
        state.deconstructionRigs,
        state.poweredDeconstructionRigs,
      );

      // ── Power ─────────────────────────────────────────────
      const solarCost = getSolarPanelCost(state);
      solarRow.title.textContent =
        state.solarPanels > 0
          ? `${BALANCE.power.scavengedSolarPanel.name} (${state.solarPanels})`
          : BALANCE.power.scavengedSolarPanel.name;
      solarRow.meta.textContent = `+${BALANCE.power.scavengedSolarPanel.energyPerSec} Energy/s`;
      solarRow.cost.textContent = `${solarCost} Scrap`;
      solarRow.button.disabled = state.scrap < solarCost;

      const windCost = getWindFrameCost(state);
      windRow.title.textContent =
        state.windFrames > 0
          ? `${BALANCE.power.windFrame.name} (${state.windFrames})`
          : BALANCE.power.windFrame.name;
      windRow.meta.textContent = `+${BALANCE.power.windFrame.energyPerSec} Energy/s`;
      windRow.cost.textContent = `${windCost} Scrap`;
      windRow.button.disabled = state.scrap < windCost;

      const turbineCost = getCoolingLoopTurbineCost(state);
      turbineRow.title.textContent =
        state.coolingLoopTurbines > 0
          ? `${BALANCE.power.coolingLoopTurbine.name} (${state.coolingLoopTurbines})`
          : BALANCE.power.coolingLoopTurbine.name;
      turbineRow.meta.textContent = `+${BALANCE.power.coolingLoopTurbine.energyPerSec} Energy/s`;
      turbineRow.cost.textContent = `${turbineCost} Scrap`;
      turbineRow.button.disabled = state.scrap < turbineCost;

      // ── Restoration — Life producers (stage-gated) ────────
      updateLifeProducerRow(
        pumpRow,
        state.stage >= BALANCE.restoration.waterPump.requiredStage,
        state.hasWaterPump,
        state.pumpPowered,
        state.scrap,
        BALANCE.restoration.waterPump,
      );
      updateLifeProducerRow(
        seedSpreaderRow,
        state.stage >= BALANCE.restoration.seedSpreader.requiredStage,
        state.hasSeedSpreader,
        state.seedSpreaderPowered,
        state.scrap,
        BALANCE.restoration.seedSpreader,
      );
      updateLifeProducerRow(
        rainCatcherRow,
        state.stage >= BALANCE.restoration.rainCatcher.requiredStage,
        state.hasRainCatcher,
        state.rainCatcherPowered,
        state.scrap,
        BALANCE.restoration.rainCatcher,
      );
      updateLifeProducerRow(
        groveTenderRow,
        state.stage >= BALANCE.restoration.groveTender.requiredStage,
        state.hasGroveTender,
        state.groveTenderPowered,
        state.scrap,
        BALANCE.restoration.groveTender,
      );

      // ── FERN log (newest at top; exact 3 PoC entries) ─────
      const fernKey = state.fernLogShown.join(',');
      if (fernKey !== renderedFernKey) {
        renderedFernKey = fernKey;
        const nodes: HTMLElement[] = [];
        for (let i = state.fernLogShown.length - 1; i >= 0; i -= 1) {
          const id = state.fernLogShown[i];
          const entry = el('p', 'fern-entry', FERN_ENTRIES[id]);
          nodes.push(entry);
        }
        fernLog.replaceChildren(...nodes);
      }
    },
  };

  view.update(controller.getState());
  return view;
}
