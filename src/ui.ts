import { BALANCE } from './balance';
import {
  FERN_ENTRIES,
  getClickScrap,
  getLifeRate,
  getNetEnergyRate,
  getSalvageBotCost,
  getScrapRate,
  getSolarPanelCost,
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
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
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
  if (stage >= BALANCE.gates.sowTheBanks.targetStage) {
    return `Stage ${BALANCE.gates.sowTheBanks.targetStage} — ${BALANCE.gates.sowTheBanks.targetStageName}`;
  }
  if (stage >= BALANCE.gates.breakTheIceDam.targetStage) {
    return `Stage ${BALANCE.gates.breakTheIceDam.targetStage} — ${BALANCE.gates.breakTheIceDam.targetStageName}`;
  }
  return 'Stage 1 — Dead Air';
}

function createStageLayer(stageClass: string, includeGreenPatches: boolean): HTMLElement {
  const layer = el('div', `scene-layer ${stageClass}`);

  const sky = el('div', 'scene-sky');
  const horizonHaze = el('div', 'scene-horizon-haze');
  const distantRidge = el('div', 'scene-distant-ridge');
  const ground = el('div', 'scene-ground');

  // Center landmark: wide, low receding river channel
  const channelGroup = el('div', 'channel-group');
  const channelBanks = el('div', 'channel-banks');
  const channelBed = el('div', 'channel-bed');
  const channelStreak = el('div', 'channel-streak');
  channelGroup.append(channelBanks, channelBed, channelStreak);

  if (includeGreenPatches) {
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

  // Left landmark: dead data-center hall + toppled cooling tower
  const ruin = el('div', 'ruin-group');
  const ruinHall = el('div', 'ruin-hall');
  const ruinRibLeft = el('div', 'ruin-rib ruin-rib-1');
  const ruinRibMid = el('div', 'ruin-rib ruin-rib-2');
  const ruinRibRight = el('div', 'ruin-rib ruin-rib-3');
  const coolingTower = el('div', 'cooling-tower');
  ruin.append(ruinHall, ruinRibLeft, ruinRibMid, ruinRibRight, coolingTower);

  // Right landmark: low hill + single bare dead tree
  const hillGroup = el('div', 'hill-group');
  const hill = el('div', 'hill');
  const tree = el('div', 'dead-tree');
  const trunk = el('div', 'tree-trunk');
  const branchLeft = el('div', 'tree-branch tree-branch-left');
  const branchRight = el('div', 'tree-branch tree-branch-right');
  const branchTop = el('div', 'tree-branch tree-branch-top');
  tree.append(trunk, branchLeft, branchRight, branchTop);
  hillGroup.append(hill, tree);

  const foreground = el('div', 'scene-foreground');

  layer.append(sky, horizonHaze, distantRidge, ground, channelGroup, ruin, hillGroup, foreground);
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

export function mountApp(root: HTMLElement, controller: GameController): AppView {
  const app = el('main', 'app-shell');

  // ── Scene area (top ~60%) ─────────────────────────────────
  const scene = el('section', 'scene-area');
  scene.setAttribute('aria-label', 'Planet restoration scene');

  const stage1Layer = createStageLayer('stage-1 is-visible', false);
  const stage2Layer = createStageLayer('stage-2', false);
  const stage3Layer = createStageLayer('stage-3', true);

  // Interactive hit area over the ruin across all stages
  const ruinHit = el('button', 'ruin-hit-area');
  ruinHit.type = 'button';
  ruinHit.setAttribute('aria-label', 'Dismantle ruin');
  ruinHit.title = 'Click to dismantle ruin for Scrap';

  const floaterLayer = el('div', 'floater-layer');
  floaterLayer.setAttribute('aria-hidden', 'true');

  const stageLabel = el('p', 'scene-label', getStageLabel(controller.getState().stage));

  scene.append(stage1Layer, stage2Layer, stage3Layer, ruinHit, floaterLayer, stageLabel);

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
  const lifeLockNote = el('span', 'resource-lock-note', ` (Stage ${BALANCE.gates.breakTheIceDam.targetStage})`);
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

  upgradesList.append(
    glovesRow.button,
    magnetRow.button,
    botRow.button,
    solarRow.button,
    iceDamRow.button,
    pumpRow.button,
    sowBanksRow.button,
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
  ].filter((n): n is HTMLElement => n !== null);

  function triggerRuinShake(): void {
    for (const node of ruinNodes) {
      node.classList.remove('is-shaking');
      // Force reflow so rapid clicks re-trigger the debris shake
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
    const rect = scene.getBoundingClientRect();
    let xPct = 18;
    let yPct = 52;
    if (rect.width > 0 && rect.height > 0 && event.clientX > 0) {
      xPct = Math.min(42, Math.max(6, ((event.clientX - rect.left) / rect.width) * 100));
      yPct = Math.min(76, Math.max(24, ((event.clientY - rect.top) / rect.height) * 100));
    }
    handleDismantle(controller.dismantle(), xPct, yPct);
  });

  let renderedFernKey = '';

  const view: AppView = {
    update(state: Readonly<GameState>): void {
      const stage2Unlocked = state.stage >= BALANCE.gates.breakTheIceDam.targetStage;
      const stage3Unlocked = state.stage >= BALANCE.gates.sowTheBanks.targetStage;

      // Crossfade layers
      stage2Layer.classList.toggle('is-visible', stage2Unlocked);
      stage3Layer.classList.toggle('is-visible', stage3Unlocked);
      stageLabel.textContent = getStageLabel(state.stage);

      // Resources
      scrapVal.textContent = String(Math.floor(state.scrap));
      const scrapRate = getScrapRate(state);
      scrapRateEl.textContent = scrapRate > 0 ? ` (+${scrapRate}/s)` : '';

      energyVal.textContent = String(Math.floor(state.energy));
      const netEnergy = getNetEnergyRate(state);
      if (state.solarPanels > 0 || state.salvageBots > 0 || state.hasWaterPump) {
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

      // PoC completion line
      if (state.banksSown) {
        const doneAt = state.completedAtSeconds ?? state.elapsedSeconds;
        completeBanner.textContent = `First Green reached — PoC complete (${formatDuration(doneAt)})`;
        completeBanner.hidden = false;
      } else {
        completeBanner.hidden = true;
      }

      // Dismantle button
      const clickVal = getClickScrap(state);
      dismantleBtn.textContent = `Dismantle (+${clickVal} Scrap)`;

      // Reinforced Gloves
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

      // Scrap Magnet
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

      // Salvage Bot (repeatable)
      const botCost = getSalvageBotCost(state);
      botRow.title.textContent =
        state.salvageBots > 0
          ? `${BALANCE.automation.salvageBot.name} (${state.salvageBots})`
          : BALANCE.automation.salvageBot.name;
      botRow.meta.textContent = `+${BALANCE.automation.salvageBot.scrapPerSec} Scrap/s · -${BALANCE.automation.salvageBot.energyDrawPerSec} Energy/s`;
      botRow.cost.textContent = `${botCost} Scrap`;
      botRow.button.disabled = state.scrap < botCost;
      if (state.salvageBots > 0 && state.poweredBots < state.salvageBots) {
        botRow.badge.hidden = false;
        botRow.badge.textContent =
          state.poweredBots === 0
            ? 'no power'
            : `${state.poweredBots}/${state.salvageBots} powered`;
        botRow.badge.classList.add('is-warning');
      } else {
        botRow.badge.hidden = true;
        botRow.badge.classList.remove('is-warning');
      }

      // Scavenged Solar Panel (repeatable)
      const solarCost = getSolarPanelCost(state);
      solarRow.title.textContent =
        state.solarPanels > 0
          ? `${BALANCE.power.scavengedSolarPanel.name} (${state.solarPanels})`
          : BALANCE.power.scavengedSolarPanel.name;
      solarRow.meta.textContent = `+${BALANCE.power.scavengedSolarPanel.energyPerSec} Energy/s`;
      solarRow.cost.textContent = `${solarCost} Scrap`;
      solarRow.button.disabled = state.scrap < solarCost;

      // Stage Gate: Break the Ice Dam
      const iceGate = BALANCE.gates.breakTheIceDam;
      iceDamRow.meta.textContent = `Unlocks Stage ${iceGate.targetStage} — ${iceGate.targetStageName}`;
      if (state.iceDamBroken) {
        iceDamRow.cost.textContent = 'Complete';
        iceDamRow.button.disabled = true;
        iceDamRow.button.classList.add('is-owned');
      } else {
        iceDamRow.cost.textContent = `${iceGate.scrapCost} Scrap · ${iceGate.energyBankedCost} Energy`;
        iceDamRow.button.disabled =
          state.scrap < iceGate.scrapCost || state.energy < iceGate.energyBankedCost;
        iceDamRow.button.classList.remove('is-owned');
      }

      // Stage 2 items: Water Pump + Sow the Banks gate
      pumpRow.button.hidden = !state.iceDamBroken;
      sowBanksRow.button.hidden = !state.iceDamBroken;

      if (state.iceDamBroken) {
        const pump = BALANCE.restoration.waterPump;
        pumpRow.meta.textContent = `-${pump.energyDrawPerSec} Energy/s · +${pump.lifePerSec} Life/s`;
        if (state.hasWaterPump) {
          pumpRow.cost.textContent = 'Owned';
          pumpRow.button.disabled = true;
          pumpRow.button.classList.add('is-owned');
          if (!state.pumpPowered) {
            pumpRow.badge.hidden = false;
            pumpRow.badge.textContent = 'no power';
            pumpRow.badge.classList.add('is-warning');
          } else {
            pumpRow.badge.hidden = true;
            pumpRow.badge.classList.remove('is-warning');
          }
        } else {
          pumpRow.cost.textContent = `${pump.scrapCost} Scrap`;
          pumpRow.button.disabled = state.scrap < pump.scrapCost;
          pumpRow.button.classList.remove('is-owned');
          pumpRow.badge.hidden = true;
        }

        const greenGate = BALANCE.gates.sowTheBanks;
        sowBanksRow.meta.textContent = `Unlocks Stage ${greenGate.targetStage} — ${greenGate.targetStageName}`;
        if (state.banksSown) {
          sowBanksRow.cost.textContent = 'Complete';
          sowBanksRow.button.disabled = true;
          sowBanksRow.button.classList.add('is-owned');
        } else {
          sowBanksRow.cost.textContent = `${greenGate.scrapCost} Scrap`;
          sowBanksRow.button.disabled = state.scrap < greenGate.scrapCost;
          sowBanksRow.button.classList.remove('is-owned');
        }
      }

      // FERN log (newest at top, only re-render when entries change)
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
