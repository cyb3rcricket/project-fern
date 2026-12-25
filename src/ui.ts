import { BALANCE } from './balance';
import type { GameState } from './game';

function el(tag: keyof HTMLElementTagNameMap, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function createSceneArea(): HTMLElement {
  const scene = el('section', 'scene-area');
  scene.setAttribute('aria-label', 'Stage 1 — Dead Air placeholder scene');

  const sky = el('div', 'scene-sky');
  const horizonHaze = el('div', 'scene-horizon-haze');
  const ground = el('div', 'scene-ground');
  const distantRidge = el('div', 'scene-distant-ridge');

  // Center landmark: dry river channel
  const channel = el('div', 'dry-channel');

  // Left landmark: ruined data-center hall + toppled cooling tower
  const ruin = el('div', 'ruin-group');
  const ruinHall = el('div', 'ruin-hall');
  const ruinBreakLeft = el('div', 'ruin-break-left');
  const ruinBreakRight = el('div', 'ruin-break-right');
  const coolingTower = el('div', 'cooling-tower');
  ruin.append(ruinHall, ruinBreakLeft, ruinBreakRight, coolingTower);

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

  // Foreground strip
  const foreground = el('div', 'scene-foreground');

  // Plain label
  const label = el('p', 'scene-label', 'Stage 1 — Dead Air (placeholder)');

  scene.append(sky, horizonHaze, distantRidge, ground, channel, ruin, hillGroup, foreground, label);
  return scene;
}

function createCounter(labelText: string, value: number, locked?: boolean, lockNote?: string): HTMLElement {
  const item = el('span', locked ? 'resource-item is-locked' : 'resource-item');
  if (locked) {
    item.dataset.locked = 'true';
  }

  const label = el('span', 'resource-label', `${labelText}: `);
  const val = el('span', 'resource-value', String(value));
  item.append(label, val);

  if (locked && lockNote) {
    const badge = el('span', 'resource-lock-note', ` (${lockNote})`);
    item.append(badge);
  }

  return item;
}

function createManagementPanel(state: Readonly<GameState>): HTMLElement {
  const panel = el('section', 'management-panel');
  panel.setAttribute('aria-label', 'Management panel');

  const lifeLocked = state.stage < BALANCE.gates.breakTheIceDam.targetStage;
  const lifeLockLabel = `Stage ${BALANCE.gates.breakTheIceDam.targetStage}`;

  const resources = el('div', 'resource-bar');
  resources.append(
    createCounter('Scrap', state.scrap),
    el('span', 'resource-sep', '·'),
    createCounter('Energy', state.energy),
    el('span', 'resource-sep', '·'),
    createCounter('Life', state.life, lifeLocked, lifeLockLabel),
  );

  const actionRow = el('div', 'action-row');
  const dismantleBtn = document.createElement('button');
  dismantleBtn.type = 'button';
  dismantleBtn.className = 'dismantle-btn';
  dismantleBtn.textContent = 'Dismantle';
  dismantleBtn.disabled = true;
  actionRow.append(dismantleBtn);

  const columns = el('div', 'panel-columns');

  const upgradesSection = el('div', 'panel-box upgrades-section');
  const upgradesHeading = el('h2', 'panel-heading', 'Upgrades');
  const upgradesList = el('div', 'upgrades-list');
  upgradesList.setAttribute('aria-label', 'Upgrades list');
  upgradesSection.append(upgradesHeading, upgradesList);

  const fernSection = el('div', 'panel-box fern-section');
  const fernHeading = el('h2', 'panel-heading', 'FERN');
  const fernLog = el('div', 'fern-log');
  fernLog.setAttribute('aria-label', 'FERN log');
  fernSection.append(fernHeading, fernLog);

  columns.append(upgradesSection, fernSection);
  panel.append(resources, actionRow, columns);
  return panel;
}

export function renderApp(root: HTMLElement, state: Readonly<GameState>): void {
  const app = el('main', 'app-shell');
  app.append(createSceneArea(), createManagementPanel(state));
  root.replaceChildren(app);
}
