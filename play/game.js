'use strict';

const game = $('#game');
const sound = new Soundtrack();
const held = new Set(),
  sources = new Map();
let storage;
try {
  storage = window.localStorage;
} catch {}
const settings = readSettings(storage);
const journey = readJourney(storage);
const training = new Training();
let stage = null;
let mapOpen = false;
let paused = false;
let loaded = false;
let atHome = true;
let helpOpen = false;
let duel;
let unlockedWeapon = null; // 本局刚夺得的武器（结算提示用）
// 战斗节奏：<1 表示整体放慢（更重、更好读招）；顿帧（hit-stop）在命中瞬间冻结动作。
const PACE = 0.86;
let hitStop = 0;
// 前 8 关用 0/1/2 三档；后 8 关（黄泉/天劫）用新的 3/4/5 三档配乐。
const musicTier = () => {
  const base = duel.level >= 8 ? 3 : 0;
  return duel.enrage ? base + 2 : duel.awake || duel.units.some((f) => f.hp < 32) ? base + 1 : base;
};
const weaponList = () => journey.weapons.filter((id) => WEAPONS[id]);
function refreshWeapons() {
  const pw = WEAPONS[duel && duel.practice ? 'katana' : journey.weapon] || WEAPONS.katana;
  const hw = $('#hero-weapon');
  if (hw) {
    hw.innerHTML = '<i class="wicon" style="--g:' + pw.glyph + '"></i>' + pw.name;
    hw.title = '当前武器（Q / E 切换）· ' + (pw.move || '') + '：' + pw.desc;
  }
  const rw = $('#rival-weapon');
  if (rw) {
    const show = !!(duel && !duel.practice && (duel.encounter || duel.level === -1));
    rw.hidden = !show;
    if (show) {
      const ew = duel.enemyWeapon();
      rw.innerHTML = '<i class="wicon" style="--g:' + ew.glyph + '"></i>' + ew.name;
    }
  }
}
function equipWeapon(id, opts = {}) {
  if (!WEAPONS[id] || !journey.weapons.includes(id)) return false;
  journey.weapon = id;
  if (duel) duel.setWeapon(duel.practice ? 'katana' : id);
  try {
    localStorage.setItem(
      'blade-route-v1',
      JSON.stringify({ cleared: journey.cleared, selected: journey.selected, weapons: journey.weapons, weapon: journey.weapon }),
    );
  } catch {}
  refreshWeapons();
  if (opts.announce && duel) {
    const w = WEAPONS[id];
    stage.label(duel.units[0], '武器 · ' + w.name + ' · ' + (w.move || ''), w.color, 1.0);
  }
  return true;
}
function cycleWeapon(dir) {
  if (duel && duel.practice) return; // 训练固定用太刀
  const list = weaponList();
  if (list.length < 1) return;
  const i = list.indexOf(journey.weapon);
  const next = list[(i + dir + list.length) % list.length];
  if (equipWeapon(next, { announce: true })) sound.sfx('swap');
}
const actionFor = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyW: 'jump',
  ArrowUp: 'jump',
  KeyJ: 'slash',
  KeyK: 'block',
  KeyL: 'dash',
  KeyS: 'charge',
  ArrowDown: 'charge',
  Space: 'ult',
};
const announce = (msg = '') => {
  $('#announcement').hidden = !msg;
  $('#announcement').textContent = msg;
};
function phaseUI() {
  game.dataset.phase = duel.phase;
  $('#begin').hidden = duel.phase !== 'ready';
  $('#route').disabled = !['ready', 'fight', 'intro', 'awaken'].includes(duel.phase);
  $('#route').ariaLabel =
    '选择关卡，当前为' + (duel.practice ? '训练场' : duel.encounter?.place || '经典对决');
  refreshWeapons();
}
function onEvent(name, target, source, data) {
  if (training.active) training.event(name, target, source, data);
  const hs = hitStopFor(name, data);
  if (hs > 0) hitStop = Math.max(hitStop, hs);
  stage.event(name, target, source, data);
  sound.sfx(name, name === 'over' ? duel.winner : target, name === 'cast' ? { kind: source } : data);
  switch (name) {
    case 'reset':
      hitStop = 0;
      announce();
      release();
      break;
    case 'start':
      phaseUI();
      announce();
      break;
    case 'round':
      phaseUI();
      announce('第' + '一二三'[duel.round - 1] + '回合');
      break;
    case 'awaken':
      phaseUI();
      announce(data?.final ? '终焉' : '第二阶段');
      break;
    case 'finish': {
      let msg = target < 0 ? '平局' : target ? '落败' : '胜利';
      if (target === 0 && duel.level >= 0) {
        const w = route[duel.level].weapon;
        const fresh = !!(w && WEAPONS[w] && !journey.weapons.includes(w));
        saveJourney(journey, duel.level, true);
        if (fresh) {
          unlockedWeapon = w;
          duel.setWeapon(w);
          sound.sfx('pickup');
          msg = '夺武 · ' + WEAPONS[w].name;
        }
      } else if (target === 0 && duel.level < 0) {
        saveJourney(journey, duel.level, true);
      }
      phaseUI();
      announce(msg);
      release();
      break;
    }
    case 'over':
      phaseUI();
      announce();
      if (sound.theme) sound.theme(duel.winner === 0 ? 'win' : 'lose');
      showMenu(true);
      break;
  }
}
function begin() {
  if (!loaded || paused || mapOpen || atHome) return;
  sound.unlock();
  if (duel.phase === 'ready') duel.start();
}
function statsMarkup() {
  const s = duel.stats;
  return (
    '最高连斩 <span>' +
    s.best +
    '</span>　完美弹反 <span>' +
    s.parries +
    '</span>　虚招 <span>' +
    (s.feints || 0) +
    '</span>　识破 <span>' +
    s.perceives +
    '</span>　反击 <span>' +
    s.counters +
    '</span>　拼刀 <span>' +
    s.clashes +
    '</span>　奥义 <span>' +
    s.ults +
    '</span>'
  );
}
function showMenu(end) {
  release();
  $('#overlay').hidden = false;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = true;
  const won = duel.winner === 0;
  $('#home').hidden = false;
  $('#headline').textContent = end ? (won ? '胜利' : '落败') : '暂停';
  if (duel.practice) {
    $('#subtitle').textContent = '训练模式 · 基础教学';
    $('#headline').textContent = '暂停';
    $('#score').textContent = '训练场 · 木桩陪练';
    $('#tips').innerHTML =
      '按 Esc 或点「继续训练」回到训练<br>训练中不会死亡，木桩会自动回满<br>基础教学全部完成后，可返回主页或直接去闯关';
    $('#go').textContent = '继续训练';
    $('#restart').hidden = true;
    $('#go').focus({ preventScroll: true });
    return;
  }
  $('#score').innerHTML = '白夜<strong>' + duel.wins[0] + '  -  ' + duel.wins[1] + '</strong>赤鬼';
  $('#tips').innerHTML = end
    ? statsMarkup() + '<br>' + (won ? '月下刀光尽，胜负已分。' : '刀锋落下前按格挡，可弹反并震晕对手。')
    : '三局两胜，时间耗尽时血量高者获胜<br>J 连段（太刀五连斩 / 扇子三连击 + 飞扇往返）· <span>弹反后按 J 反击斩</span> · S 蓄力破防<br>L 闪避 / 前 L 识破「突」 / 后 L 后撤 · W 二段跳 · 空格奥义<br>被对手弹反？出刀前按 K / L 虚招骗弹反；被弹反后按 K 弹反「反」追击，或按 L 闪开';
  $('#go').textContent = end ? '再战一场' : duel.phase === 'ready' ? '开始对战' : '继续对战';
  $('#restart').hidden = end || duel.phase === 'ready';
  if (duel.encounter) {
    const level = duel.encounter;
    const complete = won && duel.level === route.length - 1;
    $('#subtitle').textContent =
      '第' +
      (duel.level + 1) +
      '关 · ' +
      level.place +
      (level.boss ? ' · BOSS' : '') +
      ' · ' +
      DIFFICULTIES[duel.diffKey].label +
      '难度';
    $('#score').textContent = '白夜  VS  ' + level.name;
    $('#restart').textContent = '重试本关';
    if (end) {
      $('#headline').textContent = complete ? '通关' : won ? '胜利' : '落败';
      const pw = WEAPONS[duel.weaponId] || WEAPONS.katana;
      const wline =
        '武器：<span>' +
        pw.name +
        '「' +
        pw.sub +
        '」· ' +
        (pw.move || '') +
        '</span>' +
        (unlockedWeapon ? '　✦ 新武器已入手，Q / E 可切换' : '　（选关界面 / Q、E 可换武器）') +
        '<br>';
      $('#tips').innerHTML =
        statsMarkup() +
        '<br>' +
        wline +
        (complete
          ? '十六关尽破，日月归位。'
          : won
            ? '下一关 · ' + route[duel.level + 1].place + '　' + route[duel.level + 1].name
            : level.tip);
      $('#go').textContent = complete ? '再闯十六关' : won ? '下一关' : '重试本关';
    } else {
      $('#tips').innerHTML =
        '<span>' +
        level.tip +
        '</span><br>单局决胜，超时按剩余血量比例判定<br>弹反后按 J 反击斩；S 蓄力破防；<span>前 L 识破「突」</span>；破势后按 J 处决<br>被对手弹反：出刀前按 K / L「虚招」骗掉弹反；被弹反后按 K 弹反「反」追击或 L 闪避<br>Q / E 切换已夺得的武器（每把兵器连段/特效不同）';
    }
  } else {
    $('#subtitle').textContent = end ? '对战结束' : '刃 月 · 月 下 对 决';
    $('#restart').textContent = '重新对战';
  }
  $('#go').focus({ preventScroll: true });
}
function menuClose() {
  $('#overlay').hidden = true;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = false;
  paused = false;
  release();
}
function refreshStart() {
  if (!loaded) {
    const go = $('#start-go');
    if (go) {
      go.disabled = true;
      go.textContent = '载入中…';
    }
    return;
  }
  document.querySelectorAll('.mode-card').forEach((b) => b.classList.toggle('on', b.dataset.mode === settings.mode));
  document
    .querySelectorAll('[data-diff]')
    .forEach((b) => b.classList.toggle('on', b.dataset.diff === settings.difficulty));
  document
    .querySelectorAll('[data-render]')
    .forEach((b) => b.classList.toggle('on', b.dataset.render === settings.render));
  const diff = DIFFICULTIES[settings.difficulty];
  $('#start-diff-hint').textContent =
    diff.hint +
    '（敌人生命 ×' +
    diff.hp.toFixed(2) +
    ' · 伤害 ×' +
    diff.power.toFixed(2) +
    ' · 反应 ×' +
    diff.ai.toFixed(2) +
    '）';
  $('#start-progress').textContent =
    '已通关 ' + journey.cleared + ' / ' + route.length + ' · 武器 ' + weaponList().length + ' / ' + WEAPON_ORDER.length;
  $('#start-sound').textContent = '声音：' + (sound.muted ? '关' : '开');
  $('#start-sound').classList.toggle('on', !sound.muted);
  const go = $('#start-go');
  go.disabled = false;
  go.textContent =
    settings.mode === 'training' ? '开始训练' : settings.mode === 'classic' ? '开始对决' : '开始闯关';
  $('#start-render-hint').textContent =
    settings.render === '3d'
      ? '3D 舞台（像素角色）：全景广角手绘动漫舞台 + 镜头抖动/墨线特效与切屏；人物与招式用像素版（同一套像素动作、刀光、残影），人物比像素模式更小、整幅舞台可见。GPU 实时渲染，30HX 级显卡可 60fps 以上。'
      : '像素（默认）：经典 2D 像素画面。也可以切到「3D 舞台（像素角色）」——手绘动漫舞台 + 像素人物，切换后会自动重新载入一次。';
  $('#start-helpbox').hidden = !helpOpen;
  const helpBtn = $('#start-help');
  if (helpBtn) helpBtn.textContent = helpOpen ? '关闭说明' : '操作说明';
}
function selectLevel(i, start = false, practice = false) {
  if (i < -1 || i >= route.length || i > journey.cleared) return;
  if (training.active) training.stop();
  hitStop = 0;
  unlockedWeapon = null;
  if (sound.theme && practice) sound.theme('training');
  duel.practice = !!practice;
  mapOpen = false;
  $('#map').hidden = true;
  $('#overlay').inert = false;
  menuClose();
  duel.setDifficulty(practice ? 'normal' : settings.difficulty);
  duel.setWeapon(practice ? 'katana' : journey.weapon);
  duel.reset(i);
  saveJourney(journey, i, false);
  stage.enter(duel);
  phaseUI();
  refreshWeapons();
  stage.draw(duel);
  if (start) begin();
}
function rematch() {
  selectLevel(duel.level, true);
}
function openMap() {
  if (!loaded || mapOpen || atHome) return;
  mapOpen = true;
  release();
  $('#map').hidden = false;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = $('#overlay').inert = true;
  $('#progress').textContent =
    '已通关 ' +
    journey.cleared +
    ' / ' +
    route.length +
    '　武器 ' +
    weaponList().length +
    ' / ' +
    WEAPON_ORDER.length +
    '　难度：' +
    DIFFICULTIES[settings.difficulty].label;
  const list = $('#chapters');
  list.replaceChildren();
  route.forEach((level, i) => {
    const btn = document.createElement('button');
    btn.disabled = i > journey.cleared;
    btn.className = 'chapter' + (i === duel.level && !duel.practice ? ' current' : '');
    const state = btn.disabled ? '未解锁' : journey.cleared > i ? '已通关' : '挑战';
    const num = i < 9 ? '0' + (i + 1) : String(i + 1);
    const wp = WEAPONS[level.weapon];
    btn.title = level.place + ' · ' + level.name + '　武器：' + (wp ? wp.name + '（' + wp.sub + '）' : '—');
    btn.innerHTML =
      '<canvas width="320" height="180"></canvas><span class="number">' +
      num +
      (level.boss ? ' BOSS' : '') +
      '</span><span class="mark">' +
      state +
      '</span><span class="location">' +
      level.place +
      '</span><span class="opponent">' +
      level.name +
      '</span><span class="weapon">' +
      (wp ? wp.name : '') +
      '</span>';
    stage.scenery.paint(btn.querySelector('canvas'), i);
    btn.addEventListener('click', () => selectLevel(i));
    list.append(btn);
  });
  // 武器栏：已夺得的武器可在此切换
  const wrow = $('#weapons');
  if (wrow) {
    wrow.replaceChildren();
    const owned = weaponList();
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      const ownedFlag = owned.includes(id);
      const b = document.createElement('button');
      b.className = 'weapon-chip' + (id === journey.weapon ? ' on' : '') + (ownedFlag ? '' : ' locked');
      b.dataset.weapon = id;
      b.disabled = !ownedFlag;
      b.title = ownedFlag ? (w.move || '') + '：' + w.desc : '击败「' + w.owner + '」后解锁';
      b.innerHTML =
        '<i class="wicon" style="--g:' +
        w.glyph +
        '"></i><b>' +
        (ownedFlag ? w.name : '？？') +
        '</b><span>' +
        (ownedFlag ? w.sub : '未解锁') +
        '</span>';
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (!ownedFlag) return;
        equipWeapon(id, { announce: false });
        sound.sfx('swap');
        wrow.querySelectorAll('.weapon-chip').forEach((el) => el.classList.toggle('on', el.dataset.weapon === id));
        const wi = $('#weapon-info');
        if (wi) wi.textContent = w.name + '「' + w.sub + '」· ' + (w.move || '') + '：' + w.desc + '（已解锁 ' + owned.length + ' / ' + WEAPON_ORDER.length + '）';
        refreshWeapons();
      });
      wrow.append(b);
    }
    const wi = $('#weapon-info');
    if (wi) {
      const cw = WEAPONS[journey.weapon] || WEAPONS.katana;
      wi.textContent =
        cw.name +
        '「' +
        cw.sub +
        '」· ' +
        (cw.move || '') +
        '：' +
        cw.desc +
        '（已解锁 ' +
        owned.length +
        ' / ' +
        WEAPON_ORDER.length +
        '）';
    }
  }
  (list.querySelector('.current') || $('#classic')).focus({ preventScroll: true });
}
function closeMap() {
  mapOpen = false;
  $('#map').hidden = true;
  $('#overlay').inert = false;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = !$('#overlay').hidden;
  if (!$('#overlay').hidden) $('#go').focus({ preventScroll: true });
}
function togglePause() {
  if (mapOpen) {
    closeMap();
    return;
  }
  if (!loaded || atHome || duel.phase === 'over') return;
  if (paused) {
    menuClose();
    sound.unlock();
    return;
  }
  hitStop = 0;
  paused = true;
  showMenu(false);
}
function goHome() {
  if (training.active) training.stop();
  hitStop = 0;
  paused = false;
  mapOpen = false;
  atHome = true;
  if (sound.theme) sound.theme('menu');
  release();
  $('#overlay').hidden = true;
  $('#map').hidden = true;
  $('#begin').hidden = true;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = true;
  $('#start').hidden = false;
  refreshStart();
  setTimeout(() => {
    const b = document.querySelector('.mode-card.on') || $('#start-go');
    if (b) b.focus({ preventScroll: true });
  }, 0);
}
function startChosen() {
  if (!loaded || !atHome) return;
  atHome = false;
  helpOpen = false;
  $('#start').hidden = true;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = false;
  sound.unlock();
  if (settings.mode === 'training') {
    selectLevel(-1, true, true);
    training.enter(duel);
  } else if (settings.mode === 'classic') {
    selectLevel(-1);
  } else {
    selectLevel(Math.min(journey.selected, journey.cleared));
  }
  refreshStart();
}
function refreshButtons() {
  const label = (btn, inactive, desc, key) => {
    btn.classList.toggle('inactive', inactive);
    btn.title = desc + ' (' + key + ')';
    btn.setAttribute('aria-label', desc);
  };
  label($('#sound'), sound.muted, sound.muted ? '开启声音' : '关闭声音', 'M');
  label($('#full'), !!document.fullscreenElement, document.fullscreenElement ? '退出全屏' : '全屏', 'F');
}
async function toggleFull() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    if (duel) stage.label(duel.units[0], '浏览器未允许全屏', '#ffdb99');
  }
}
function highlight() {
  held.clear();
  for (const action of sources.values()) held.add(action);
  for (const button of document.querySelectorAll('[data-key]'))
    button.classList.toggle('pressed', held.has(button.dataset.key));
}
function press(source, move) {
  if (!loaded || paused || mapOpen || atHome || duel.phase === 'over' || sources.has(source)) return;
  begin();
  sources.set(source, move);
  highlight();
  duel.tap(move);
}
function release(source) {
  if (source === undefined) sources.clear();
  else sources.delete(source);
  highlight();
}
$('#go').addEventListener('click', () => {
  if (duel.practice) {
    menuClose();
    return;
  }
  if (duel.phase === 'over' && duel.encounter && duel.winner === 0)
    selectLevel((duel.level + 1) % route.length);
  else if (duel.phase === 'over') rematch();
  else {
    menuClose();
    begin();
  }
});
$('#route').addEventListener('click', (e) => {
  e.stopPropagation();
  openMap();
});
$('#choose').addEventListener('click', openMap);
$('#back').addEventListener('click', closeMap);
$('#classic').addEventListener('click', () => selectLevel(-1));
$('#restart').addEventListener('click', rematch);
$('#pause').addEventListener('click', togglePause);
$('#arena').addEventListener('click', begin);
$('#home').addEventListener('click', goHome);
$('#homeMap').addEventListener('click', goHome);
$('#sound').addEventListener('click', () => {
  sound.toggle();
  refreshButtons();
});
$('#full').addEventListener('click', toggleFull);
document.addEventListener('fullscreenchange', refreshButtons);
if (!document.fullscreenEnabled) $('#full').hidden = true;
refreshButtons();
// —— 开始页 ——
const startAudio = () => {
  sound.unlock();
  if (atHome && sound.theme) sound.theme('menu');
};
$('#start').addEventListener('pointerdown', startAudio);
document.querySelectorAll('.mode-card').forEach((b) =>
  b.addEventListener('click', () => {
    settings.mode = b.dataset.mode;
    saveSettings(storage, settings);
    startAudio();
    sound.sfx('select');
    refreshStart();
  }),
);
document.querySelectorAll('[data-diff]').forEach((b) =>
  b.addEventListener('click', () => {
    settings.difficulty = b.dataset.diff;
    saveSettings(storage, settings);
    startAudio();
    sound.sfx('select');
    refreshStart();
  }),
);
document.querySelectorAll('[data-render]').forEach((b) =>
  b.addEventListener('click', () => {
    if (settings.render === b.dataset.render) return;
    settings.render = b.dataset.render;
    saveSettings(storage, settings);
    startAudio();
    sound.sfx('confirm');
    const go = $('#start-go');
    if (go) {
      go.disabled = true;
      go.textContent = '切换画面引擎，重新载入…';
    }
    setTimeout(() => location.reload(), 90);
  }),
);
$('#start-sound').addEventListener('click', () => {
  sound.toggle();
  startAudio();
  refreshStart();
});
$('#start-go').addEventListener('click', () => {
  sound.unlock();
  sound.sfx('confirm');
  startChosen();
});
$('#start-help').addEventListener('click', () => {
  helpOpen = !helpOpen;
  refreshStart();
});
$('#start-help-close').addEventListener('click', () => {
  helpOpen = false;
  refreshStart();
});
// —— 训练模式 ——
$('#coach-skip').addEventListener('click', () => {
  if (training.active) training.skip(duel);
  sound.sfx('select');
});
$('#coach-end').addEventListener('click', goHome);
for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    press(e.pointerId, button.dataset.key);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    button.addEventListener(ev, (e) => release(e.pointerId));
  button.addEventListener('click', (e) => {
    if (e.detail === 0) {
      press('click', button.dataset.key);
      release('click');
    }
  });
}
for (const button of document.querySelectorAll('button')) {
  button.addEventListener('pointerdown', (e) => e.preventDefault());
}
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !loaded) return;
  if (atHome) return;
  const code = e.code;
  if (!e.repeat && code === 'KeyG') {
    e.preventDefault();
    if (mapOpen) closeMap();
    else if (!$('#route').disabled || !$('#overlay').hidden) openMap();
    return;
  }
  if (mapOpen) {
    if (code === 'Escape') closeMap();
    return;
  }
  if (
    code === 'Tab' ||
    (code === 'Enter' && e.target.tagName === 'BUTTON') ||
    (code === 'Space' && e.target.tagName === 'BUTTON' && e.target.matches(':focus-visible'))
  )
    return;
  if (e.repeat) {
    if (actionFor[code]) e.preventDefault();
    return;
  }
  if (code === 'KeyM') {
    e.preventDefault();
    sound.toggle();
    refreshButtons();
    return;
  }
  if (code === 'KeyF') {
    e.preventDefault();
    toggleFull();
    return;
  }
  if (code === 'Escape' || code === 'KeyP') {
    e.preventDefault();
    togglePause();
    return;
  }
  if (paused || duel.phase === 'over') {
    if (code === 'KeyR') rematch();
    else if (code === 'Enter' || code === 'Space') {
      e.preventDefault();
      $('#go').click();
    }
    return;
  }
  if (actionFor[code]) {
    e.preventDefault();
    press(code, actionFor[code]);
  } else if (code === 'KeyQ' || code === 'KeyE') {
    e.preventDefault();
    cycleWeapon(code === 'KeyQ' ? -1 : 1);
  } else if (duel.phase === 'ready' && !/^(Shift|Control|Alt|Meta|CapsLock|F\d)/.test(code)) begin();
});
window.addEventListener('keyup', (e) => {
  if (actionFor[e.code]) release(e.code);
});
function onBlur() {
  release();
  if (loaded && !paused && !mapOpen && !atHome && ['fight', 'intro', 'awaken'].includes(duel.phase))
    togglePause();
}
window.addEventListener('blur', onBlur);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) onBlur();
});
game.addEventListener('contextmenu', (e) => e.preventDefault());
function updateHints() {
  $('.begin-hint').textContent = matchMedia('(pointer:coarse),(max-aspect-ratio:11/10)').matches
    ? '轻触屏幕开始'
    : '按任意键开始';
}
window.addEventListener('resize', updateHints);
updateHints();

// Simulate at 120 Hz for consistent parry windows, even on high-refresh displays.
let previous = 0,
  accumulator = 0;
function frame(now) {
  const dt = Math.min(0.075, (now - previous) / 1000);
  previous = now;
  if (!paused && !mapOpen && !atHome && duel.phase !== 'over') {
    if (hitStop > 0) {
      // 顿帧：动作冻结，镜头冲击 / 闪白 / 火花继续缓慢推进 → 「停—爆—收」的打击感
      hitStop = Math.max(0, hitStop - dt);
      stage.update(dt * 0.17, duel);
      stage.draw(duel);
      if (duel.phase === 'fight' && !duel.practice) sound.music(musicTier());
    } else {
      accumulator += dt * PACE;
      const stepSize = 1 / 120;
      let guard = 0;
      while (accumulator >= stepSize && guard++ < 16) {
        duel.tick(stepSize, held);
        accumulator -= stepSize;
      }
      if (accumulator > 0.2) accumulator = 0;
      if (training.active) training.tick(dt, duel);
      stage.update(dt * (duel.slow > 0 ? 0.4 : 1), duel);
      stage.draw(duel);
      if (duel.phase === 'fight' && !duel.practice) sound.music(musicTier());
    }
  }
  requestAnimationFrame(frame);
}
async function boot() {
  try {
    const want3d = settings.render === '3d' && typeof Stage3D === 'function';
    try {
      stage = want3d ? new Stage3D() : new Stage();
      await stage.load();
    } catch (err3d) {
      if (!want3d) throw err3d;
      console.warn('3D 渲染器不可用，已回退像素模式：', err3d);
      settings.render = 'pixel';
      saveSettings(storage, settings);
      stage = new Stage();
      await stage.load();
    }
    duel = new Duel(onEvent, journey.selected, settings.difficulty);
    duel.setWeapon(journey.weapon);
    stage.enter(duel);
    loaded = true;
    phaseUI();
    refreshWeapons();
    stage.draw(duel);
    $('#loading').hidden = true;
    $('#game').classList.toggle('mode3d', typeof Stage3D === 'function' && stage instanceof Stage3D);
    $('#arena').inert = $('#deck').inert = $('#touchpad').inert = true;
    refreshStart();
    if (sound.theme) sound.theme('menu');
    requestAnimationFrame(frame);
  } catch (err) {
    console.error(err);
    $('#loading').hidden = true;
    const go = $('#start-go');
    if (go) {
      go.textContent = '加载失败，请刷新重试';
      go.disabled = true;
    }
  }
}
boot();
