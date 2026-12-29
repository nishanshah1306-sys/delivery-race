import './style.css';
import { DeliveryKaleshGame, InputState } from './game';
import { GameMode, POWERUP_META, RACE_TARGET_DELIVERIES } from './types';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const minimap = document.getElementById('minimap') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLDivElement;
const startScreen = document.getElementById('start-screen') as HTMLDivElement;
const endScreen = document.getElementById('end-screen') as HTMLDivElement;

const statusDot = document.getElementById('status-dot') as HTMLSpanElement;
const statusText = document.getElementById('status-text') as HTMLSpanElement;
const modeLabel = document.getElementById('mode-label') as HTMLSpanElement;
const timerValue = document.getElementById('timer-value') as HTMLSpanElement;
const leaderboard = document.getElementById('leaderboard') as HTMLDivElement;
const speedValue = document.getElementById('speed-value') as HTMLSpanElement;
const boostFill = document.getElementById('boost-fill') as HTMLDivElement;
const powerupSlot = document.getElementById('powerup-slot') as HTMLDivElement;
const powerupIcon = document.getElementById('powerup-icon') as HTMLSpanElement;
const powerupName = document.getElementById('powerup-name') as HTMLElement;
const toast = document.getElementById('toast') as HTMLDivElement;
const muteBtn = document.getElementById('btn-mute') as HTMLButtonElement;

const endTitle = document.getElementById('end-title') as HTMLHeadingElement;
const endSubtitle = document.getElementById('end-subtitle') as HTMLParagraphElement;
const endResults = document.getElementById('end-results') as HTMLDivElement;

let selectedMode: GameMode = 'race';
let toastTimer = 0;

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function showToast(msg: string): void {
  toast.textContent = msg;
  toast.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.add('hidden');
  }, 1900);
}

const game = new DeliveryKaleshGame(canvas, minimap, {
  onToast: showToast,
  onHud: (snap) => {
    statusText.textContent = snap.statusText;
    statusDot.className = `dot dot-${snap.statusTone}`;
    modeLabel.textContent = snap.mode === 'race' ? `RACE (${RACE_TARGET_DELIVERIES})` : 'KALESH';
    timerValue.textContent = formatClock(snap.mode === 'race' ? snap.elapsedTime : snap.timeRemaining);
    speedValue.textContent = String(snap.speedKmh);
    boostFill.style.width = `${Math.round(snap.boost)}%`;

    if (snap.powerup) {
      powerupSlot.classList.remove('empty');
      powerupIcon.textContent = POWERUP_META[snap.powerup].icon;
      powerupName.textContent = `${POWERUP_META[snap.powerup].name} [E]`;
    } else {
      powerupSlot.classList.add('empty');
      powerupIcon.textContent = '—';
      powerupName.textContent = 'NO ITEM [E]';
    }

    leaderboard.innerHTML = snap.deliveries
      .map(
        (d) => `
          <div class="lb-row ${d.isPlayer ? 'is-player' : ''}">
            <span class="lb-name"><span class="lb-swatch" style="background:${d.color}"></span>${d.name}</span>
            <span class="lb-score">${snap.mode === 'race' ? `${d.score}/${RACE_TARGET_DELIVERIES}` : `${d.score.toFixed(1)}s`}</span>
          </div>
        `,
      )
      .join('');
  },
  onEnd: (result) => {
    hud.classList.add('hidden');
    endScreen.classList.remove('hidden');
    endTitle.innerHTML = result.playerWon ? 'YOU <span>WIN!</span>' : `${result.winnerName.split(' ')[0].toUpperCase()} <span>WINS</span>`;
    endSubtitle.textContent = result.reason;
    endResults.innerHTML = result.standings
      .map(
        (s, i) => `
          <div class="end-row ${s.isPlayer ? 'is-player' : ''}">
            <span>#${i + 1} ${s.name}</span>
            <span style="color:#ffd23f">${s.label}</span>
          </div>
        `,
      )
      .join('');
  },
});

// Mode buttons
document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedMode = (btn.dataset.mode as GameMode) || 'race';
  });
});

function launch(): void {
  startScreen.classList.add('hidden');
  endScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  game.startMatch(selectedMode);
}

document.getElementById('btn-play')?.addEventListener('click', launch);
document.getElementById('btn-replay')?.addEventListener('click', launch);
document.getElementById('btn-menu')?.addEventListener('click', () => {
  endScreen.classList.add('hidden');
  hud.classList.add('hidden');
  startScreen.classList.remove('hidden');
  game.stopMatch();
});

muteBtn.addEventListener('click', () => {
  const muted = game.toggleMute();
  muteBtn.textContent = muted ? '🔇' : '🔊';
});

// Keyboard input
const keyMap: Record<string, keyof InputState> = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'boost',
  KeyE: 'useItem',
  KeyF: 'useItem',
  KeyH: 'horn',
};

window.addEventListener('keydown', (e) => {
  const action = keyMap[e.code];
  if (!action) return;
  e.preventDefault();
  game.setInput({ [action]: true });
});

window.addEventListener('keyup', (e) => {
  const action = keyMap[e.code];
  if (!action || action === 'useItem' || action === 'horn') return;
  game.setInput({ [action]: false });
});

// Touch controls
function bindTouchButton(id: string, action: keyof InputState, tapOnly = false): void {
  const el = document.getElementById(id);
  if (!el) return;
  const down = (e: Event) => {
    e.preventDefault();
    el.classList.add('pressed');
    game.setInput({ [action]: true });
  };
  const up = (e: Event) => {
    e.preventDefault();
    el.classList.remove('pressed');
    if (!tapOnly) game.setInput({ [action]: false });
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
}

bindTouchButton('btn-left', 'left');
bindTouchButton('btn-right', 'right');
bindTouchButton('btn-gas', 'gas');
bindTouchButton('btn-brake', 'brake');
bindTouchButton('btn-boost', 'boost');
bindTouchButton('btn-item', 'useItem', true);
bindTouchButton('btn-horn', 'horn', true);
