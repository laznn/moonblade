'use strict';

const game = $('#game'),
  stage = new Stage(),
  sound = new Soundtrack();
const held = new Set(),
  sources = new Map();
let storage;
try {
  storage = window.localStorage;
} catch {}
const journey = readJourney(storage);
let mapOpen = false;
let duel,
  paused = false,
  loaded = false;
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
  $('#route').ariaLabel = '选择关卡，当前为' + (duel.encounter?.place || '经典对决');
}
function onEvent(name, target, source, data) {
  stage.event(name, target, source, data);
  sound.sfx(name, name === 'over' ? duel.winner : target, data);
  switch (name) {
    case 'reset':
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
    case 'finish':
      if (target === 0) saveJourney(journey, duel.level, true);
      phaseUI();
      announce(target < 0 ? '平局' : target ? '落败' : '胜利');
      release();
      break;
    case 'over':
      phaseUI();
      announce();
      showMenu(true);
      break;
  }
}
function begin() {
  if (!loaded || paused || mapOpen) return;
  sound.unlock();
  if (duel.phase === 'ready') duel.start();
}
function showMenu(end) {
  release();
  $('#overlay').hidden = false;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = true;
  const won = duel.winner === 0;
  $('#subtitle').textContent = end ? '对战结束' : '刃 月 · 月 下 对 决';
  $('#headline').textContent = end ? (won ? '胜利' : '落败') : '暂停';
  $('#score').innerHTML = '白夜<strong>' + duel.wins[0] + '  -  ' + duel.wins[1] + '</strong>赤鬼';
  const stats = duel.stats;
  const statsLine =
    '最高连斩 <span>' +
    stats.best +
    '</span>　完美弹反 <span>' +
    stats.parries +
    '</span>　反击 <span>' +
    stats.counters +
    '</span>　拼刀 <span>' +
    stats.clashes +
    '</span>　奥义 <span>' +
    stats.ults +
    '</span>';
  $('#tips').innerHTML = end
    ? statsLine +
      '<br>' +
      (won ? '月下刀光尽，胜负已分。' : '刀锋落下前按格挡，可弹反并震晕对手。')
    : '三局两胜，时间耗尽时血量高者获胜<br>J 五连斩（末段破防）· <span>弹反后按 J 反击斩</span> · S 蓄力破防<br>L 闪避（可按 J 接突进斩）· W 二段跳 · 空格奥义<br>金色霸气（破/投）不可硬挡：闪避、弹反或拉开距离';
  $('#go').textContent = end ? '再战一场' : duel.phase === 'ready' ? '开始对战' : '继续对战';
  $('#restart').hidden = end || duel.phase === 'ready';
  if (duel.encounter) {
    const level = duel.encounter;
    const complete = won && duel.level === route.length - 1;
    $('#subtitle').textContent =
      '第' + (duel.level + 1) + '关 · ' + level.place + (level.boss ? ' · BOSS' : '');
    $('#score').textContent = '白夜  VS  ' + level.name;
    $('#restart').textContent = '重试本关';
    if (end) {
      $('#headline').textContent = complete ? '通关' : won ? '胜利' : '落败';
      $('#tips').innerHTML =
        statsLine +
        '<br>' +
        (complete
          ? '八关尽破，天光重现。'
          : won
            ? '下一关 · ' + route[duel.level + 1].place + '　' + route[duel.level + 1].name
            : level.tip);
      $('#go').textContent = complete ? '再闯八关' : won ? '下一关' : '重试本关';
    } else {
      $('#tips').innerHTML =
        '<span>' +
        level.tip +
        '</span><br>单局决胜，超时按剩余血量比例判定<br>弹反后按 J 反击斩；S 蓄力破防；<span>破/投</span>不可硬挡';
    }
  } else $('#restart').textContent = '重新对战';
  $('#go').focus({ preventScroll: true });
}
function menuClose() {
  $('#overlay').hidden = true;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = false;
  paused = false;
  release();
}
function selectLevel(i, start = false) {
  if (i < -1 || i >= route.length || i > journey.cleared) return;
  mapOpen = false;
  $('#map').hidden = true;
  $('#overlay').inert = false;
  menuClose();
  duel.reset(i);
  saveJourney(journey, i, false);
  stage.enter(duel);
  phaseUI();
  stage.draw(duel);
  if (start) begin();
}
function rematch() {
  selectLevel(duel.level, true);
}
function openMap() {
  if (!loaded || mapOpen) return;
  mapOpen = true;
  release();
  $('#map').hidden = false;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = $('#overlay').inert = true;
  $('#progress').textContent = '已通关 ' + journey.cleared + ' / ' + route.length;
  const list = $('#chapters');
  list.replaceChildren();
  route.forEach((level, i) => {
    const btn = document.createElement('button');
    btn.disabled = i > journey.cleared;
    btn.className = 'chapter' + (i === duel.level ? ' current' : '');
    const state = btn.disabled ? '未解锁' : journey.cleared > i ? '已通关' : '挑战';
    btn.innerHTML =
      '<canvas width="320" height="180"></canvas><span class="number">0' +
      (i + 1) +
      (level.boss ? ' · BOSS' : '') +
      '</span><span class="mark">' +
      state +
      '</span><span class="location">' +
      level.place +
      '</span><span class="opponent">' +
      level.name +
      '</span>';
    stage.scenery.paint(btn.querySelector('canvas'), i);
    btn.addEventListener('click', () => selectLevel(i));
    list.append(btn);
  });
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
  if (!loaded || duel.phase === 'over') return;
  if (paused) {
    menuClose();
    sound.unlock();
    return;
  }
  paused = true;
  showMenu(false);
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
  if (!loaded || paused || mapOpen || duel.phase === 'over' || sources.has(source)) return;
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
$('#sound').addEventListener('click', () => {
  sound.toggle();
  refreshButtons();
});
$('#full').addEventListener('click', toggleFull);
document.addEventListener('fullscreenchange', refreshButtons);
if (!document.fullscreenEnabled) $('#full').hidden = true;
refreshButtons();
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
  } else if (duel.phase === 'ready' && !/^(Shift|Control|Alt|Meta|CapsLock|F\d)/.test(code)) begin();
});
window.addEventListener('keyup', (e) => {
  if (actionFor[e.code]) release(e.code);
});
function onBlur() {
  release();
  if (loaded && !paused && !mapOpen && ['fight', 'intro', 'awaken'].includes(duel.phase)) togglePause();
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
  if (!paused && !mapOpen && duel.phase !== 'over') {
    accumulator += dt;
    while (accumulator >= 1 / 120) {
      duel.tick(1 / 120, held);
      accumulator -= 1 / 120;
    }
    stage.update(dt * (duel.slow > 0 ? 0.4 : 1), duel);
    stage.draw(duel);
    if (duel.phase === 'fight')
      sound.music(duel.enrage ? 2 : duel.awake || duel.units.some((f) => f.hp < 32) ? 1 : 0);
  }
  requestAnimationFrame(frame);
}
stage
  .load()
  .then(() => {
    duel = new Duel(onEvent, journey.selected);
    stage.enter(duel);
    loaded = true;
    phaseUI();
    stage.draw(duel);
    $('#loading').hidden = true;
    requestAnimationFrame(frame);
  })
  .catch((err) => {
    console.error(err);
    $('#loading').textContent = '加载失败，请确认素材文件完整后刷新。';
  });
