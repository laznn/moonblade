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
const difficultyName = key => document.querySelector('[data-diff="' + key + '"]')?.textContent || DIFFICULTIES[key].label;
const journey = readJourney(storage);
let activeSeals = readSeals(storage);
const trainingProgress = typeof readTrainingProgress === 'function' ? readTrainingProgress(storage) : { basicDone: false, advancedDone: false, basicBest: 0, advancedBest: 0 };
const training = new Training();
training.onProgress = (track, completed, allDone) => {
  if (track === 'advanced') {
    trainingProgress.advancedBest = Math.max(trainingProgress.advancedBest, completed);
    if (allDone) trainingProgress.advancedDone = true;
  } else {
    trainingProgress.basicBest = Math.max(trainingProgress.basicBest, completed);
    if (allDone) trainingProgress.basicDone = true;
  }
  if (typeof saveTrainingProgress === 'function') saveTrainingProgress(storage, trainingProgress);
};
training.onClearStage = () => {
  if (!stage) return;
  for (const l of stage.labels || []) if (l.el && l.el.remove) l.el.remove();
  if (stage.labels) stage.labels.length = 0;
};
let stage = null;
let mapOpen = false;
let paused = false;
let loaded = false;
let atHome = true;
let helpOpen = false;
let codexOpen = false;
let codexTab = 'weapons';
let codexReturnFocus = null;
// v19：故事系统「月落」状态
let storyOpen = false;
let storyKey = 'prologue';
let storyFrom = 'home';
let storyReturnFocus = null;
let storyUnlock = null; // finish 记录：{ level, chapterId, first, endingFirst, endingUnlocked, prevCleared, cleared }
let duel;
let unlockedWeapon = null; // 本局刚夺得的武器（结算提示用）
// V1.2：战斗节奏调校至 0.96（干脆利落兼顾厚重）；顿帧（hit-stop）在命中瞬间冻结动作。
const PACE = 0.96;
let hitStop = 0;
// 前 8 关用 0/1/2 三档；后 8 关（黄泉/天劫）用新的 3/4/5 三档配乐。
const musicTier = () => {
  const base = duel.level >= 8 ? 3 : 0;
  return duel.enrage ? base + 2 : duel.awake || duel.units.some((f) => f.hp < 32) ? base + 1 : base;
};
// New playtest mode. It owns a temporary loadout, never a cleared campaign.
let testing=false,homeMode='campaign',trialLevel=0,trialWeapon='katana',musicOff=false;
const armory=()=>testing?WEAPON_ORDER:journey.weapons;
const currentArm=()=>testing?trialWeapon:journey.weapon;
let vista=null, vistaStamp='',vistaTime=0;
const ep=$('#enemy-pick'),ap=$('#arm-pick');
const bossTitles=['守桥的浪人','竹间无影','雪境白狐','惊雷将','焚城夜叉','噬日之王','锁魂引路人','天幕裂隙','悬笼引渡使','锁甲铸刑官','负枷霜女','缄喉羽卫','千瞳六翼天使','龙裔执戟者','六臂冥王','日轮之神'];
try{musicOff=storage?.getItem('blade-instrumental')==='off'}catch{}
function musicState(){
 sound._mus=musicOff?0:.72;
 if(sound.musicBus){const g=sound.musicBus.gain,now=sound.ctx.currentTime;g.cancelScheduledValues(now);g.setTargetAtTime(sound._mus,now,.02)}
 $('#music-switch').textContent=musicOff?'配乐 关':'配乐 开'
}
$('#music-switch').onclick=()=>{musicOff=!musicOff;musicState();try{storage?.setItem('blade-instrumental',musicOff?'off':'on')}catch{}}
musicState()
function chooseTrial(){
 if(!loaded||!atHome)return;
 const kind=homeMode==='trial',basicPreview=homeMode==='training',advPreview=homeMode==='advanced',trainingPreview=basicPreview||advPreview;
 const number=kind?trialLevel:trainingPreview?0:Math.min(journey.selected,route.length-1);
 const title=route[number], w=kind?trialWeapon:trainingPreview?'katana':journey.weapon;
 for(const el of document.querySelectorAll('#selector .choice button,#selector select'))el.disabled=!kind;
 ep.value=number;ap.value=w;
 $('#start').dataset.mode=homeMode;
 $('#act-name').textContent=advPreview?'进阶教程 · 高难六课':basicPreview?'新手教程 · 基础六课':(['月下','蚀日','黄泉','天劫'][number>>2]+'　/　第'+CN_NUM[number]+'关　·　'+title.place)
 $('#boss-name').textContent=advPreview?'演武场 · 炼狱道场':basicPreview?'演武场 · 初阶':title.name;
 $('#boss-sub').textContent=advPreview?'连弹破绽 · 识破 · 回夺 · 战技 · 空战 · 流转返波':basicPreview?'移动跳跃 · 连斩 · 弹反 · 闪避 · 蓄力 · 破势处决':bossTitles[number];
 $('#trial-info').textContent=kind?'独立试剑　·　不计入闯关':advPreview?'高难节奏 · 含双兵器流转与法阵返波':basicPreview?'温和节奏 · 零基础分步引导':'胜者夺武　·　自动存档';
 $('#start-go').textContent=kind?'开始试剑':advPreview?'开始进阶教程':basicPreview?'开始新手教程':journey.cleared?'继续闯关':'开始闯关';
 for(const b of document.querySelectorAll('[data-diff]')){b.disabled=trainingPreview;b.title=DIFFICULTIES[b.dataset.diff].hint.replace(/^[^：]*：/,'');b.classList.toggle('on',b.dataset.diff===(advPreview?'soul':basicPreview?'easy':settings.difficulty))}
 const stamp=[homeMode,number,w].join('/');
 if(vistaStamp===stamp)return;
 vistaStamp=stamp;
 vista=new Duel(()=>{},trainingPreview?-1:number,advPreview?'soul':'normal');
 if(trainingPreview){vista.practice=true;vista.reset(-1)}
 vista.setWeapon(w);
 stage.enter(vista);stage.bossIntro=null;stage.flash=0;stage.shake=0;
 vista.units[0].x=340;vista.units[1].x=812;
 if(stage.fixedCam){vista.units[0].x=347;vista.units[1].x=852}
 paintVista(0);
}
function paintVista(dt){
 if(!vista||!atHome)return;
 stage.update(dt,vista);stage.draw(vista);
 const target=$('#panorama'),c=target.getContext('2d'),bg=$('#landscape');
 c.drawImage(bg,stage.fixedCam?0:-stage.camX,0,stage.fixedCam?960:1152,540);
 c.drawImage($('#action'),0,0);
}
function initTrial(){
 route.forEach((l,i)=>ep.add(new Option(String(i+1).padStart(2,'0')+'　'+l.name,i)));
 WEAPON_ORDER.forEach(id=>ap.add(new Option(WEAPONS[id].name+' · '+stage.restPose(id).label,id)));
 ep.onchange=()=>{trialLevel=Number(ep.value);chooseTrial();playUi('uiLevel')};
 ap.onchange=()=>{trialWeapon=ap.value;chooseTrial();playUi('uiMode')};
 for(let name of ['enemy','arm'])for(let dir of [-1,1]){
  const el=name==='arm'?ap:ep;
  $('#'+(dir<0?'prev-':'next-')+name).onclick=()=>{el.selectedIndex=(el.selectedIndex+dir+el.length)%el.length;el.onchange()}
 }
}
function mindHUD(){
 const el=$('#mind'),p=duel.units[0],e=duel.units[1];
 el.hidden=duel.level<8||duel.practice;
 if(!el.hidden){
  const v=Math.floor(duel.mind);
  if(el.dataset.v!==String(v)){
   el.dataset.v=v;el.style.setProperty('--mind',v+'%');el.classList.toggle('panic',v<38);el.querySelector('span').textContent=(v<38?'惊惧 ':'心神 ')+v
  }
 }
  const state=$('#turn');
  const queued=!!(duel.units&&duel.units[1]&&duel.units[1].sequence>0);
  // V1.2：清晰传达极意蓄力金光、弹反破绽反击窗口、破势处决与连段未尽。
  let text=p.act==='drink'?'饮药中 · 受击打断'
    :e.staggered>0?'破势 · 近身按 J 处决'
    :p.justChargeClock>0?'极意蓄力 · 松开 S'
    :p.counterWindow>0&&p.counterKind==='opening'?'弹反破绽 · 按 J 反击'
    :e.resolveTime>0?'稳身 · 连段将至'
    :queued&&p.counterWindow>0?'弹反 · 连段未尽'
    :p.counterWindow>0&&p.counterKind==='parry'?'弹反 · 架势未破'
    :p.counterWindow>0?'反击 · J':'';
 if(!['fight','intro'].includes(duel.phase))text='';
 if(state.textContent!==text)state.textContent=text;
}

const weaponList = () => armory().filter((id) => WEAPONS[id]);
// UI 音效统一入口：先解锁音频，再播新 UI 键（v10 音效库；未就绪时由 audio.js 安全忽略）。
function playUi(name) {
  sound.unlock();
  sound.sfx(name);
}
function toggleSound() {
  const muting = !sound.muted;
  sound.unlock();
  if (muting) {
    playUi('uiSoundOff'); // 先播关闭提示，再真正静音（否则静音后会被 sfx 的 muted 判断吞掉）
    sound.toggle();
  } else {
    sound.toggle();
    playUi('uiSoundOn');
  }
  refreshButtons();
  if (atHome) refreshStart();
}
// ── v12：Suno 循环配乐状态（开始页底部 / 暂停菜单）与构建版本检测 ──
const BGM_TRACK_NAMES = {
  menu: '月下启程·Suno',
  training: '竹影小试·Suno',
  field: '荒原·Suno',
  tense: '迫近·Suno',
  final: '赤月·Suno',
  sanzu: '三途·Suno',
  kurogane: '黑铁·Suno',
  kyuyu: '终焉·Suno',
};
function bgmStatusText() {
  if (sound.mode === 'theme' && (sound.themeName === 'win' || sound.themeName === 'lose')) return '配乐：胜负短句';
  let slot = sound._bgmKey;
  if (!slot && typeof sound._bgmSlotFor === 'function') {
    try {
      slot = sound._bgmSlotFor();
    } catch {}
  }
  if (!sound.bgmReady) return '配乐：旧曲兜底（Suno 循环加载中/失败）';
  return '配乐：' + (BGM_TRACK_NAMES[slot] || 'Suno 循环');
}
function pauseBgmLine() {
  return '<br><span id="pause-bgm" style="opacity: 0.72; font-size: 0.86em; color: #c9bda6">' + bgmStatusText() + '</span>';
}
// 暂停菜单：当前武器「名称/类型」· 连招（combo 键 → 中文）· 奥义；训练模式不显示。
const COMBO_NAMES = {
  cut: '斩',
  thrust: '突刺',
  chop: '重斩',
  rise: '上挑',
  cleave: '裂空斩',
  fanslash: '扇击',
  fanflick: '回扇',
  fanthrow: '飞扇',
  hcut: '重横斩',
  hchop: '重劈',
  hslam: '崩地',
  tslash: '速斩',
  tstab: '突刺',
  tsweep: '横扫',
  frostwave: '霜月波',
  infernowave: '双焰浪',
  beam: '剑气',
  scut: '钩斩',
  ssweep: '横掠',
  pthrust: '突刺',
  pthrust2: '长突',
  psweep: '横扫',
  shotA: '单箭',
  shotB: '双箭',
  shotC: '三箭',
  // v14：动作多样化 + Boss 快慢刀（图鉴/暂停共用）
  diag: '斜斩',
  back: '回身斩',
  crouch: '蹲斩',
  jumpcut: '跳斩',
  blinkcut: '闪身斩',
  blinkCut: '闪身斩',
  fastCut: '快横斩',
  fastStab: '快突刺',
  fastDiag: '快斜斩',
  fastBack: '快回身斩',
  fastCrouch: '快蹲斩',
  slowCut: '慢横斩',
  slowChop: '慢重劈',
  slowStab: '慢突刺',
  slowDiag: '慢斜斩',
  slowBack: '慢回身斩',
};
// v14：被动数据（campaign.js 落地前用兜底，图鉴/暂停/武器栏共用）
function passiveOf(w) {
  return (w && w.passive) || { name: '—', desc: '' };
}
function passiveText(w) {
  const p = passiveOf(w);
  return '被动：' + p.name + (p.desc ? ' — ' + p.desc : '');
}
// 招式中文名：优先 attacks[key].name（combat 落地的权威名称），再 COMBO_NAMES；九幽末段保留「大崩地」特判。
function comboLabel(w, key, index) {
  if (w && w.id === 'kyuyu' && index === 2 && key === 'hslam') return '大崩地';
  const atk = typeof attacks !== 'undefined' && attacks ? attacks[key] : null;
  return (atk && atk.name) || COMBO_NAMES[key] || key;
}
function comboText(w, sep = '→') {
  return (w.combo || []).map((k, i) => comboLabel(w, k, i)).join(sep);
}
function weaponStatusText() {
  if (!duel || duel.practice) return '';
  const w = WEAPONS[duel.weaponId] || WEAPONS.katana;
  const art = typeof WEAPON_ARTS !== 'undefined' ? WEAPON_ARTS[w.family] : null;
  // v16/V1.2：附战技（U / K+J）与奥义说明。
  const base =
    '当前武器：' + w.name + '「' + w.sub + '」· 连招 ' + comboText(w) + (art ? ' · 战技(U) ' + art.name : '') + ' · 奥义 ' + w.ultName + (w.ultNote ? ' — ' + w.ultNote : '');
  return base + '\n' + passiveText(w);
}
function pauseWeaponLine() {
  if (!duel || duel.practice) return '';
  return '<br><span id="pause-weapon" style="opacity: 0.92; font-size: 0.9em; color: #ffe2b0; white-space: pre-line">' + weaponStatusText() + '</span>';
}
function updateWeaponStatus() {
  const el = document.getElementById('pause-weapon');
  if (!el) return;
  const t = weaponStatusText();
  if (t && el.textContent !== t) el.textContent = t;
}
function updateBgmStatus() {
  const text = bgmStatusText();
  const s = document.getElementById('start-bgm');
  if (s) {
    const t = ' · ' + text;
    if (s.textContent !== t) s.textContent = t;
  }
  if (paused) {
    const p = document.getElementById('pause-bgm');
    if (p && p.textContent !== text) p.textContent = text;
  }
}
function checkBuildVersion() {
  if (typeof fetch !== 'function' || (typeof location !== 'undefined' && location.protocol === 'file:')) return;
  fetch('assets/build.json', { cache: 'no-store' })
    .then((r) => (r && r.ok ? r.json() : null))
    .then((info) => {
      if (!info || !info.v || info.v === window.MOONBLADE_BUILD) return;
      if (document.getElementById('build-notice')) return;
      const box = document.createElement('div');
      box.id = 'build-notice';
      box.setAttribute('role', 'status');
      box.style.cssText =
        'position:fixed;right:14px;bottom:14px;z-index:9999;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 13px;border:1px solid #ffcd76;border-radius:4px;background:#1b0e1cf2;color:#ffe6ae;font:13px/1.4 system-ui,"Microsoft YaHei",sans-serif;box-shadow:0 6px 22px #000b;';
      const go = document.createElement('span');
      go.textContent = '发现新版本，点击刷新';
      go.style.cssText = 'cursor:pointer;text-decoration:underline;text-underline-offset:2px;';
      go.addEventListener('click', () => location.reload());
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = '×';
      x.setAttribute('aria-label', '关闭');
      x.style.cssText = 'border:0;background:none;color:#c9b08a;font-size:18px;line-height:1;cursor:pointer;padding:0 4px;';
      x.addEventListener('click', (ev) => {
        ev.stopPropagation();
        box.remove();
      });
      box.append(go, x);
      document.body.appendChild(box);
    })
    .catch(() => {});
}
setInterval(() => {
  updateBgmStatus();
  updateWeaponStatus();
  syncPotions();
}, 600);
function refreshWeapons() {
  const pw = WEAPONS[duel && duel.practice ? (training.allowsWeaponSwap() ? duel.weaponId : 'katana') : currentArm()] || WEAPONS.katana;
  const hw = $('#hero-weapon');
  if (hw) {
    hw.innerHTML = '<i class="wicon" style="--g:' + pw.glyph + '"></i>' + pw.name;
    hw.title = '当前武器（Q / E 切换）· ' + (pw.move || '') + '：' + pw.desc + ' · ' + passiveText(pw);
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
  if (!WEAPONS[id] || !armory().includes(id)) return false;
  if(testing)trialWeapon=id;else journey.weapon = id;
  let pulsed = false;
  if (duel) {
    if (opts.kiPulse && duel.v12 && !duel.practice && typeof duel.kiPulseSwap === 'function') {
      pulsed = !!duel.kiPulseSwap(id);
    } else {
      duel.setWeapon(duel.practice ? 'katana' : id);
    }
  }
  if(!testing)saveJourney(journey,-1,false);
  refreshWeapons();
  updateWeaponStatus();
  if (opts.announce && duel && !pulsed) {
    const w = WEAPONS[id];
    stage.label(duel.units[0], '武器 · ' + w.name + ' · ' + (w.move || ''), w.color, 1.0);
  }
  return pulsed ? 'kipulse' : true;
}
function cycleWeapon(dir) {
  if (duel && duel.practice) {
    if (!training.allowsWeaponSwap()) return;
    const list = STARTER_WEAPONS.filter((id) => WEAPONS[id]);
    if (list.length < 2) return;
    const i = list.indexOf(duel.weaponId);
    const next = list[(i + dir + list.length) % list.length];
    const pulsed = duel.phase === 'fight' && typeof duel.kiPulseSwap === 'function' ? !!duel.kiPulseSwap(next) : (duel.setWeapon(next), false);
    refreshWeapons();
    if (!pulsed) {
      sound.sfx('swap');
      const w = WEAPONS[next];
      stage.label(duel.units[0], '武器 · ' + w.name, w.color, 0.9);
    }
    return;
  }
  const list = weaponList();
  if (list.length < 1) return;
  const i = list.indexOf(currentArm());
  const next = list[(i + dir + list.length) % list.length];
  const res = equipWeapon(next, { announce: true, kiPulse: !!(duel && duel.phase === 'fight') });
  if (res === true) sound.sfx('swap');
}
// ── V1.2「刀铭」流派护符（最多装配 2 枚，开始页与选关界面共用） ──
function toggleSeal(id) {
  if (typeof BLADE_SEALS === 'undefined' || !BLADE_SEALS[id]) return;
  const idx = activeSeals.indexOf(id);
  if (idx >= 0) {
    if (activeSeals.length <= 1) return; // 至少保留 1 枚刀铭
    activeSeals.splice(idx, 1);
  } else {
    if (activeSeals.length >= 2) activeSeals.shift();
    activeSeals.push(id);
  }
  activeSeals = saveSeals(storage, activeSeals);
  if (duel && typeof duel.setSeals === 'function') duel.setSeals(activeSeals);
  playUi('uiMode');
  renderSeals();
}
function renderSeals() {
  if (typeof BLADE_SEALS === 'undefined' || typeof SEAL_ORDER === 'undefined') return;
  const targets = [$('#start-seals'), $('#map-seals')].filter(Boolean);
  for (const box of targets) {
    box.replaceChildren();
    for (const id of SEAL_ORDER) {
      const s = BLADE_SEALS[id];
      const on = activeSeals.includes(id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seal-chip' + (on ? ' on' : '');
      b.style.setProperty('--seal-c', s.color || '#ffd27a');
      b.title = s.name + '（' + s.tag + '）：' + s.desc;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.innerHTML = '<i></i><b>' + escHTML(s.name) + '</b><span>' + escHTML(s.tag) + '</span>';
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        toggleSeal(id);
      });
      box.append(b);
    }
  }
  const lbl = $('#start-seal-label');
  if (lbl) lbl.textContent = '刀铭 ' + activeSeals.length + '/2';
  const mi = $('#map-seal-info');
  if (mi) {
    const names = activeSeals.map((id) => BLADE_SEALS[id]?.name).filter(Boolean).join(' + ');
    mi.textContent = '已装配：' + names + '（点击切换，最多 2 枚，实时生效）';
  }
}
const actionFor = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyW: 'jump',
  ArrowUp: 'jump',
  KeyJ: 'slash',
  KeyU: 'skill',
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
// v26：Boss 专属落败演出播放期间先让出画面中央的“胜利”大字，等动作收完再落款。
// 失败/平局仍即时显示；若期间暂停、回主页或进入结算，回调会自行作废。
let finishAnnounceTimer = 0;
function announceAfterDefeat(msg, style) {
  clearTimeout(finishAnnounceTimer);
  announce('');
  const lastFrame = style.frames.reduce((m, f) => Math.max(m, f[0]), 0);
  const delay = Math.min(1.58, style.hideAt != null ? style.hideAt : lastFrame + 0.34);
  finishAnnounceTimer = setTimeout(() => {
    if (paused || atHome || !duel || duel.phase !== 'finish') return;
    announce(msg);
  }, delay * 1000);
}
// ————— v18：药水 HUD（R / 点击/触摸；槽位来自 duel.units[0].potions / potionMax） —————
let potionCache = '';
let potionPulseTimer = 0;
function syncPotions(force = false) {
  const el = $('#potions');
  const p = duel && duel.units && duel.units[0];
  if (!el || !p) return;
  const max = Math.max(1, Math.round(p.potionMax != null ? p.potionMax : 2));
  const left = Math.max(0, Math.min(max, Math.round(p.potions != null ? p.potions : 0)));
  const fullHp = p.hp >= p.maxHp;
  const drinking = p.act === 'drink';
  const progress = drinking ? Math.max(0, Math.min(1, p.age / Math.max(0.001, p.duration || 0.75))) : 0;
  el.classList.toggle('drinking', drinking);
  el.style.setProperty('--potion', progress.toFixed(3));
  const key = left + '/' + max + '/' + (fullHp ? 'f' : 'h') + '/' + (drinking ? 'd' : '');
  if (!force && key === potionCache) return;
  potionCache = key;
  const vials = $('#vials');
  if (vials) {
    let html = '';
    for (let i = 0; i < max; i++) html += '<span class="vial' + (i < left ? '' : ' empty') + '"></span>';
    vials.innerHTML = html;
  }
  el.classList.toggle('dry', left <= 0);
  el.classList.toggle('full-hp', fullHp);
  el.setAttribute('aria-label', '药水 ' + left + '/' + max + (drinking ? '（喝药中）' : ''));
  el.title = drinking
    ? '喝药中… 动作结束才回血；期间不能攻防移动，受击会打断'
    : '药水（R）：回复 50 生命值 · 剩余 ' +
      left +
      ' / ' +
      max +
      (left <= 0 ? '（已用尽）' : fullHp ? '（生命已满，暂不消耗）' : '');
}
function pulsePotions() {
  const el = $('#potions');
  if (!el) return;
  el.classList.remove('drink');
  void el.offsetWidth;
  el.classList.add('drink');
  clearTimeout(potionPulseTimer);
  potionPulseTimer = setTimeout(() => el.classList.remove('drink'), 420);
}
function potionTap() {
  if (!loaded || atHome || paused || mapOpen || codexOpen || storyOpen || !duel || duel.phase !== 'fight') return;
  sound.unlock();
  duel.tap('potion');
}
function phaseUI() {
  game.dataset.phase = duel.phase;
  $('#begin').hidden = duel.phase !== 'ready';
  $('#route').disabled = !['ready', 'fight', 'intro', 'awaken'].includes(duel.phase);
  // v15：单局制——只有闯关 / 训练，不再有「经典对决」；#place 始终显示关卡地点或训练场。
  const placeNow = duel.practice ? (training.track === 'advanced' ? '进阶道场' : '新手演武场') : duel.encounter?.place || '训练场';
  const placeEl = $('#place');
  if (placeEl) placeEl.textContent = placeNow;
  $('#route').ariaLabel = '选择关卡，当前为' + placeNow;
  refreshWeapons();
  syncPotions();
}
function onEvent(name, target, source, data) {
  if(name==='resolve'){stage.label(target,'稳身 · 连段将至','#efbe75',.68);return}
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
      syncPotions(true);
      storyUnlock = null;
      break;
    case 'start':
      phaseUI();
      announce();
      syncPotions(true);
      storyUnlock = null;
      break;
    case 'potion':
      syncPotions(true);
      if (data && !data.full && !data.empty) pulsePotions();
      break;
    case 'potionStart':
    case 'potionCancel':
      syncPotions(true);
      break;
    case 'awaken':
      phaseUI();
      announce(data?.final ? '终焉' : '第二阶段');
      break;
    case 'finish': {
      let msg = target < 0 ? '平局' : target ? '落败' : '胜利';
      const prevCleared = journey.cleared;
      storyUnlock = null;
      if (!testing && target === 0 && duel.level >= 0) {
        const w = route[duel.level].weapon;
        const fresh = !!(w && WEAPONS[w] && !journey.weapons.includes(w));
        saveJourney(journey, duel.level, true);
        // v19：记录故事解锁（首次通关本章 / 终章首次）——saveJourney 前取 prevCleared，后用新 cleared 判断
        const chapterId = duel.level + 1;
        storyUnlock = {
          level: duel.level,
          chapterId,
          first: prevCleared < chapterId,
          endingFirst: duel.level === route.length - 1 && prevCleared < route.length,
          endingUnlocked: journey.cleared >= route.length,
          prevCleared,
          cleared: journey.cleared,
        };
        if (fresh) {
          unlockedWeapon = w;
          duel.setWeapon(w);
          sound.sfx('pickup');
          msg = '夺武 · ' + WEAPONS[w].name;
        }
      } else if (!testing && target === 0 && duel.level < 0) {
        saveJourney(journey, duel.level, true);
      }
      phaseUI();
      {
        const defeatStyle = target === 0 && duel.level >= 0 && typeof BOSS_DEFEAT !== 'undefined' ? BOSS_DEFEAT[duel.level] : null;
        if (defeatStyle) announceAfterDefeat(msg, defeatStyle);
        else announce(msg);
      }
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
  if (!loaded || codexOpen || paused || mapOpen || atHome || storyOpen) return;
  sound.unlock();
  if (duel.phase === 'ready') duel.start();
}
function statsMarkup() {
  const s = duel.stats;
  const extra = [
    s.arts ? '战技 <span>' + s.arts + '</span>' : '',
    s.kipulses ? '流转 <span>' + s.kipulses + '</span>' : '',
    s.rallied ? '回夺 <span>+' + Math.round(s.rallied) + '</span>' : '',
  ].filter(Boolean);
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
    '</span>　奥义 <span>' +
    s.ults +
    '</span>' +
    (extra.length ? '<br>' + extra.join('　') : '')
  );
}
function showMenu(end) {
  release();
  $('#overlay').inert = false;
  $('#overlay').hidden = false;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = true;
  const won = duel.winner === 0;
  $('#home').hidden = false;
  $('#pause-codex').hidden = !!end;
  refreshStartStory();
  $('#headline').textContent = end ? (won ? '胜利' : '落败') : '暂停';
  if (duel.practice) {
    const info = training.trackInfo();
    $('#subtitle').textContent = info.name + ' · ' + info.badge;
    $('#headline').textContent = '暂停';
    $('#score').textContent = info.name + '（' + Math.min(training.index + 1, info.lessons.length) + ' / ' + info.lessons.length + ' 课）';
    $('#tips').innerHTML =
      '按 Esc 或点「继续训练」回到演武场；训练中不会死亡，木桩会自动回满<br>' +
      '可在演武场上方随时一键切换 <b>新手教程（基础 6 课）</b> 与 <b>进阶教程（高难 6 课）</b><br>' +
      '<b>新手</b>：移动二段跳 / 连斩 / 弹反 / 前后闪避 / 蓄力破防 / 破势处决与饮药<br>' +
      '<b>进阶</b>：连弹破绽反击 / 识破突刺 / 虚血回夺 / 战技极意 / 立体空战踏破 / 流转易武与返波' + pauseBgmLine();
    $('#go').textContent = '继续训练';
    $('#restart').hidden = true;
    training.setSuspended(true);
    $('#go').focus({ preventScroll: true });
    return;
  }
  // v15：单局制——不再显示三局两胜比分；赢=击败对手，输=本局落败可重试。
  $('#score').textContent = end ? (won ? '击败 对手' : '本局落败 · 重试') : '单局决胜';
  $('#tips').innerHTML = end
    ? statsMarkup() + '<br>' + (won ? '月下刀光尽，胜负已分。' : '刀锋落下前按格挡，弹反只挡刀涨架势；架势打满才会破势。') + pauseBgmLine()
    : '单局制：打赢即过关 / 下一关，落败重打本关；时间耗尽按剩余血量比例判定<br>J 连段（每把武器不同；命中可提前接、换武器重置）· <span>连段未尽别贪反击；稳身先停手读招；弹反只挡刀涨架势，架势打满才破势</span> · S 蓄力破防<br>L 闪避 / 前 L 识破「突」 / 后 L 后撤 · W 二段跳 · 空格奥义（无无敌帧，留破绽）<br><span>弹反回复己方架势；敌方架势满 → 破势 → 按 J 处决</span> · H 图鉴<br><b>T 故事</b>「月落」：每通关一关解锁一章（序幕常开，终章「月落」= 通关第十六关）；每关胜利「收下〈兵器〉· 替〈Boss 名〉签收了那一夜」<br>被对手弹反？出刀前按 K / L 虚招骗弹反；被弹反后按 K 弹反「反」追击，或按 L 闪开' + pauseWeaponLine() + pauseBgmLine();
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
      difficultyName(duel.diffKey) +
      '难度';
    // v15：单局制结算——赢显示「击败 对手名」，输显示「本关失败 · 重试」；暂停时仍显示对阵。
    $('#score').textContent = end
      ? won
        ? '击败 ' + level.name + (complete ? ' · 通关' : '')
        : '本关失败 · 重试'
      : '白夜  VS  ' + level.name;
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
          ? storyUnlock && storyUnlock.endingFirst
            ? '十六关尽破，日轮已断 · 终章「月落」已解锁'
            : '十六关尽破，日月归位。'
          : won
            ? '下一关 · ' + route[duel.level + 1].place + '　' + route[duel.level + 1].name
            : level.tip) +
        resultStoryMarkup(duel.level, won) +
        '<br><span style="opacity: .84">太刀奥义「月影一闪」= 一闪：瞬身到敌人背后 → 极细横断 → 延迟十字 / 月环；敌人起手会转向追踪、已挥出的招落空；18 把武器奥义各有专属题字与二段，每把武器每一招都有专属弧光与终结余韵；<b>R 药水</b>：完整喝药动作结束才 +50（受击打断；L1 2 瓶，L4 / L8 / L12 / L16 各 +1 → 3 / 4 / 5 / 6，每关 / 重试回满）；L5 / L10 / L15 场景 1.25×、L16 1.5× + 高清 Boss 立绘</span>' +
        pauseBgmLine();
      $('#go').textContent = complete ? '再闯十六关' : won ? '下一关' : '重试本关';
    } else {
      $('#tips').innerHTML =
        '<span>' +
        level.tip +
        '</span><br>单局制：打赢即过关 / 下一关，落败重打本关；超时按剩余血量比例判定<br><span>弹反回复己方架势；敌方架势满 → 破势（长僵直+受伤+50%）→ 按 J 处决</span><br>连段未尽别贪反击；稳身先停手读招；S 蓄力破防；<span>前 L 识破「突」</span>；快慢刀看「破 / 突」与蓄力光<br>太刀奥义「月影一闪」= 一闪：瞬身到敌人背后 → 极细横断 → 延迟十字 / 月环；奥义无无敌帧，留破绽释放；被绕背 / 瞬移时敌人<b>未出手</b>的招会转向追踪并打到背后、<b>已挥出</b>的招落空<br>18 把武器奥义各有专属题字与二段，越到后面越华丽；每把武器每一招都有专属弧光 / 挥砍 / 终结余韵与签名特效；巨型 Boss 攻击时白夜仍可见（L5 / L10 / L15 场景 1.25×、L16 1.5× 整场可见 + 高清立绘）<br><b>R 药水</b>：完整动作结束才 +50 生命，受击打断；L1 2 瓶，L4 / L8 / L12 / L16 各 +1 → 3 / 4 / 5 / 6 瓶，每关 / 重试回满；满血不消耗、空瓶用尽；不占能量<br>被对手弹反：出刀前按 K / L「虚招」骗掉弹反；被弹反后按 K 弹反「反」追击或 L 闪避<br>Q / E 切换已获得的武器（换武器重置连段与被动计数）· H 图鉴' +
        pauseWeaponLine() +
        pauseBgmLine();
    }
  } else {
    $('#subtitle').textContent = end ? '对战结束' : '刃 月 · 月 下 对 决';
    $('#restart').textContent = '重新对战';
  }
  if(duel.encounter){
    const lv=duel.encounter, w=WEAPONS[duel.weaponId],mode=testing?'试剑':'闯关';
    const art = typeof WEAPON_ARTS !== 'undefined' ? WEAPON_ARTS[w.family] : null;
    $('#subtitle').textContent=mode+'　/　'+lv.place+'　·　'+lv.name;
    const status=duel.level>=8?'　　心神 '+Math.round(duel.mind):'';
    $('#tips').innerHTML=end?statsMarkup()+'<br>'+(testing?'试剑不记录闯关进度':won?(duel.level===15?'终章 · 月落':'夺武 · '+WEAPONS[lv.weapon].name+'　　下一关 · '+route[duel.level+1].place):lv.tip):
     '<span>'+w.name+'　·　'+w.move+(art?'　·　战技(U) '+art.name:'')+'</span><br>'+lv.tip+'<br>U / K+J　战技　　Q / E　流转易武　　R　用药　　G　选关'+status;
    if(testing && end){$('#headline').textContent=won?'胜利':'落败';$('#go').textContent='再战本关';$('#score').textContent='试剑　·　'+lv.name}
  }
  $('#go').focus({ preventScroll: true });
}
function menuClose() {
  $('#overlay').hidden = true;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = false;
  paused = false;
  if (training.active && !mapOpen && !codexOpen && !storyOpen) training.setSuspended(false);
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
  document.querySelectorAll('.mode-card').forEach((b) => b.classList.toggle('on', b.dataset.mode === homeMode));
  document
    .querySelectorAll('[data-diff]')
    .forEach((b) => b.classList.toggle('on', b.dataset.diff === settings.difficulty));
  const diff = DIFFICULTIES[settings.difficulty];
  $('#start-diff-hint').textContent =
    diff.hint.replace(/^[^：]*：/,'') +
    '（敌人生命 ×' +
    diff.hp.toFixed(2) +
    ' · 伤害 ×' +
    diff.power.toFixed(2) +
    ' · 反应 ×' +
    diff.ai.toFixed(2) +
    '）';
  $('#start-progress').textContent =
    '已通关 ' + journey.cleared + ' / ' + route.length + ' · 武器 ' + weaponList().length + ' / ' + WEAPON_ORDER.length;
  const bm = $('#start-basic-meta');
  if (bm) bm.textContent = trainingProgress.basicDone ? '已通关 6 / 6 ✓' : trainingProgress.basicBest > 0 ? '基础入门 · 进度 ' + trainingProgress.basicBest + ' / 6' : '基础入门 · 6 课';
  const am = $('#start-adv-meta');
  if (am) am.textContent = trainingProgress.advancedDone ? '已通关 6 / 6 ✓' : trainingProgress.advancedBest > 0 ? '高难实战 · 进度 ' + trainingProgress.advancedBest + ' / 6' : '高难实战 · 6 课';
  $('#start-sound').textContent = '声音：' + (sound.muted ? '关' : '开');
  $('#start-sound').classList.toggle('on', !sound.muted);
  const go = $('#start-go');
  go.disabled = false;
  // v15：模式只剩闯关 / 训练；旧对决入口已移除。
  go.textContent = settings.mode === 'training' ? '开始训练' : '开始闯关';
  chooseTrial();
  $('#start-helpbox').hidden = !helpOpen;
  const helpBtn = $('#start-help');
  if (helpBtn) helpBtn.textContent = helpOpen ? '关闭说明' : '操作说明';
  refreshStartStory();
  renderSeals();
  updateBgmStatus();
}
function selectLevel(i, start = false, practice = false) {
  if (i < -1 || i >= route.length || (!testing && i > journey.cleared)) return;
  if (training.active) training.stop();
  hitStop = 0;
  unlockedWeapon = null;
  storyUnlock = null;
  if (sound.theme && practice) sound.theme('training');
  duel.practice = !!practice;
  mapOpen = false;
  $('#map').hidden = true;
  $('#overlay').inert = false;
  menuClose();
  duel.setDifficulty(practice ? 'normal' : settings.difficulty);
  duel.setWeapon(practice ? 'katana' : currentArm());
  duel.reset(i);
  if(testing)trialLevel=i;else saveJourney(journey,i,false);
  stage.enter(duel);
  phaseUI();
  refreshWeapons();
  stage.draw(duel);
  if (start) begin();
}
function rematch() {
  playUi('uiRetry');
  selectLevel(duel.level, true);
}
function mapWeaponInfo(w, ownedCount) {
  return (
    w.name + '「' + w.sub + '」· ' + (w.move || '') + '：' + w.desc + ' · ' + passiveText(w) +
    '（已解锁 ' + ownedCount + ' / ' + WEAPON_ORDER.length + '）'
  );
}
function openMap() {
  if (!loaded || codexOpen || mapOpen || atHome || storyOpen) return;
  playUi('uiMapOpen');
  mapOpen = true;
  if (training.active) training.setSuspended(true);
  release();
  $('#map').inert = false;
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
    difficultyName(settings.difficulty);
  if(testing)$('#progress').textContent='试剑　 /　 自由选择对手与兵器　 ·　 不影响闯关';
  const list = $('#chapters');
  list.replaceChildren();
  route.forEach((level, i) => {
    const btn = document.createElement('button');
    btn.disabled = !testing && i > journey.cleared;
    btn.className = 'chapter' + (i === duel.level && !duel.practice ? ' current' : '');
    const state = testing ? '试剑' : btn.disabled ? '未解锁' : journey.cleared > i ? '已通关' : '挑战';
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
    btn.addEventListener('click', () => {
      playUi('uiLevel');
      selectLevel(i);
    });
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
      b.className = 'weapon-chip' + (id === currentArm() ? ' on' : '') + (ownedFlag ? '' : ' locked');
      b.dataset.weapon = id;
      b.disabled = !ownedFlag;
      b.title = ownedFlag ? (w.move || '') + '：' + w.desc + ' · ' + passiveText(w) : '击败「' + w.owner + '」后解锁（按 H 打开图鉴可查看全部武器）';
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
        if (wi) wi.textContent = mapWeaponInfo(w, owned.length);
        refreshWeapons();
      });
      wrow.append(b);
    }
    const wi = $('#weapon-info');
    if (wi) {
      const cw = WEAPONS[currentArm()] || WEAPONS.katana;
      wi.textContent = mapWeaponInfo(cw, owned.length);
    }
  }
  renderSeals();
  // v15：无经典模式卡片；优先当前关，其次返回按钮（容错，元素缺失不报错）。
  const focusTarget = list.querySelector('.current') || $('#back') || $('#homeMap');
  if (focusTarget && focusTarget.focus) focusTarget.focus({ preventScroll: true });
}
function closeMap() {
  if (mapOpen) playUi('uiMapClose');
  mapOpen = false;
  $('#map').hidden = true;
  $('#overlay').inert = false;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = !$('#overlay').hidden;
  if (training.active && !paused && !codexOpen && !storyOpen) training.setSuspended(false);
  if (!$('#overlay').hidden) $('#go').focus({ preventScroll: true });
}
function togglePause() {
  if (codexOpen || storyOpen) return;
  if (mapOpen) {
    closeMap();
    return;
  }
  if (!loaded || atHome || duel.phase === 'over') return;
  if (paused) {
    menuClose();
    playUi('uiResume');
    return;
  }
  hitStop = 0;
  paused = true;
  showMenu(false);
  playUi('uiPause');
}
function goHome() {
  if (training.active) training.stop();
  hitStop = 0;
  paused = false;
  mapOpen = false;
  atHome = true;testing=false;vistaStamp='';
  if (sound.theme) sound.theme('menu');
  playUi('uiHome');
  release();
  $('#overlay').hidden = true;
  $('#map').hidden = true;
  $('#begin').hidden = true;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = true;
  $('#start').inert = false;
  $('#start').hidden = false;
  refreshStart();
  setTimeout(() => {
    const b = document.querySelector('.mode-card.on') || $('#start-go');
    if (b) b.focus({ preventScroll: true });
  }, 0);
}
function startChosen() {
  if (!loaded || !atHome) return;
  atHome = false;testing=homeMode==='trial';vista=null;vistaStamp='';
  helpOpen = false;
  $('#start').hidden = true;
  $('#arena').inert = $('#deck').inert = $('#touchpad').inert = false;
  sound.unlock();
  // v15：单局制——只有闯关 / 训练；旧档 mode='classic' 已在 readSettings 迁移为 campaign。
  if(testing){selectLevel(trialLevel,true);}
  else if (homeMode === 'training' || homeMode === 'advanced') {
    const track = homeMode === 'advanced' ? 'advanced' : 'basic';
    selectLevel(-1, true, true);
    training.enter(duel, track);
    phaseUI();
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
  playUi('uiFull');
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
  if (!loaded || codexOpen || paused || mapOpen || atHome || storyOpen || duel.phase === 'over' || sources.has(source)) return;
  // v18：药水仅在战斗中生效（ready 时不触发 begin；R 键走 potionTap，不经过 actionFor）
  if (move === 'potion') {
    if (duel.phase !== 'fight') return;
  } else begin();
  sources.set(source, move);
  highlight();
  duel.tap(move);
}
function release(source) {
  if (source === undefined) sources.clear();
  else sources.delete(source);
  highlight();
}
// ————— v14：武器图鉴 · 战斗说明（独立 overlay，动态生成） —————
const WEAPON_TYPE_LABELS = { blade: '太刀 / 剑', fan: '折扇', heavy: '重兵', twin: '双刃', scythe: '锁镰', polearm: '长柄', ranged: '远程' };
const escHTML = (v) =>
  String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// v20：持械 / 收刀姿态信息（来自 stage.restPose(id) / WEAPON_REST；接口缺失时优雅降级）
function weaponRestInfo(id) {
  try {
    let p = null;
    if (typeof stage !== 'undefined' && stage) {
      if (typeof stage.restPose === 'function') p = stage.restPose(id);
      else if (stage.restPoses) {
        if (Array.isArray(stage.restPoses)) p = stage.restPoses.find((x) => x && x.id === id) || null;
        else p = stage.restPoses[id] || null;
      }
    }
    if (!p && typeof WEAPON_REST !== 'undefined' && WEAPON_REST) p = WEAPON_REST[id] || null;
    if (!p) return null;
    const label = p.label || p.name || p.poseLabel || p.restName || '';
    const family = p.family || p.kind || p.cls || p.class || p.group || p.type || '';
    return label || family ? { label: label || '—', family: family || '' } : null;
  } catch {
    return null;
  }
}

function codexWeaponCard(w, owned, currentId) {
  if (!w) return '';
  const p = passiveOf(w);
  const isOn = w.id === currentId;
  const steps = (w.combo || [])
    .map((k, i) => '<span class="cw-step">' + escHTML(comboLabel(w, k, i)) + '</span>')
    .join('<span class="cw-arrow">→</span>');
  const lvl = w.level;
  const stage = lvl >= 0 && route[lvl] ? '第 ' + (lvl + 1) + ' 关 · ' + route[lvl].place : '初始持有';
  const unlock = owned
    ? '<div class="cw-unlock ok">已获得 · ' + escHTML(stage) + '</div>'
    : '<div class="cw-unlock">尚未获得 · 击败「' + escHTML(w.owner || '—') + '」获得' + (lvl >= 0 && route[lvl] ? '（' + escHTML(stage) + '）' : '') + '</div>';
  return (
    '<article class="codex-weapon' +
    (isOn ? ' on' : '') +
    (owned ? '' : ' locked') +
    '" data-weapon="' +
    escHTML(w.id) +
    '" style="--wc:' +
    escHTML(w.color || '#b5845c') +
    '">' +
    '<div class="cw-head"><i class="cw-icon" style="--g:' +
    escHTML(w.glyph) +
    '" aria-hidden="true"></i><div class="cw-name"><b>' +
    escHTML(w.name) +
    '</b><span>' +
    escHTML(w.sub || '') +
    '</span></div>' +
    (isOn ? '<span class="cw-badge on">当前装备</span>' : owned ? '' : '<span class="cw-badge lock">尚未获得</span>') +
    '</div>' +
    '<div class="cw-meta"><span>类型 <b>' +
    escHTML(WEAPON_TYPE_LABELS[w.family] || w.family || '—') +
    '</b></span><span>持有者 <b>' +
    escHTML(w.owner || '—') +
    '</b></span></div>' +
    (() => {
      const r = weaponRestInfo(w.id);
      return r
        ? '<div class="cw-rest" title="待机 / 移动 / 初始站位 / 换武器时的持械姿态；出招仍按各自招式"><span class="cw-rest-k">持械</span><b class="cw-rest-v">' +
            escHTML(r.label) +
            '</b>' +
            '</div>'
        : '';
    })() +
    '<div class="cw-combo"><span class="cw-combo-label">连招</span>' +
    (steps || '<span class="codex-dim">—</span>') +
    '</div>' +
    '<div class="cw-ult">战技(U) <b>' +
    escHTML((typeof WEAPON_ARTS !== 'undefined' && WEAPON_ARTS[w.family] ? WEAPON_ARTS[w.family].name : '居合·断月')) +
    '</b> · 奥义 <b>' +
    escHTML(w.ultName || '—') +
    '</b>' +
    (w.ultNote ? ' <span class="cw-ult-note">— ' + escHTML(w.ultNote) + '</span>' : '') +
    '</div>' +
    '<div class="cw-passive"><div class="cw-passive-head"><em>被动</em><b>' +
    escHTML(p.name) +
    '</b></div><p>' +
    escHTML(p.desc || '—') +
    '</p></div>' +
    '<p class="cw-desc">' +
    escHTML(w.desc || '') +
    '</p>' +
    unlock +
    '</article>'
  );
}

function codexBossHTML() {
  const rows = route
    .map((level, i) => {
      const w = WEAPONS[level.weapon] || {};
      const ai = level.ai || {};
      const added=DUEL_ROUTES[i].map(line=>line.split(' '));
      const combos = [...(ai.combos||[]),...added];
      const pats = Array.isArray(ai.patterns) ? ai.patterns.filter(Boolean) : ai.pattern ? [ai.pattern] : [];
      pats.push(...added.map(motionRhythm));
      const keys = combos.flat();
      const maxLen = combos.reduce((m, c) => Math.max(m, Array.isArray(c) ? c.length : 0), 0);
      const fast = keys.filter((k) => /^fast/.test(k)).length;
      const slow = keys.filter((k) => /^slow/.test(k)).length;
      const hasFS = fast + slow > 0;
      const rhythmLines = pats.length
        ? pats
            .map((pt, idx) => '<span class="codex-rhythm-line' + (idx ? ' alt' : '') + '">' + (['','','','近身　','追击　','破防　','残血　'][idx]||'') + escHTML(pt) + '</span>')
            .join('')
        : '<span class="codex-dash">—</span>';
      const beat = Number.isFinite(ai.beat) ? ai.beat : null;
      const rest = Number.isFinite(ai.rest) ? ai.rest : null;
      const posture = Number.isFinite(level.posture) ? level.posture : null;
      const stagger = Number.isFinite(level.stagger) ? level.stagger : null;
      const extra = [beat != null ? '拍长 ' + beat + 's' : '', rest != null ? '休整 ' + rest + 's' : ''].filter(Boolean).join(' · ');
      const sp = ai.space;
      const spKinds = sp
        ? [...new Set(sp.moves.map((m) => ({ hop: '后跃', slide: '后滑', stride: '重步', blink: '瞬移' })[m.kind]).filter(Boolean))].join('/')
        : '';
      const spLens = sp ? sp.moves.map((m) => m.follow.length) : [];
      const spInfo = sp
        ? '<span class="codex-rhythm-beat">每 ' + sp.every + ' 套连段：' + escHTML(spKinds) + ' 后撤 → 接 ' + Math.min(...spLens) + '–' + Math.max(...spLens) + ' 招</span>'
        : '';
      const storyCh = typeof STORY !== 'undefined' && Array.isArray(STORY.chapters) ? STORY.chapters[i] : null;
      const mantra = storyCh && storyCh.mantra ? '<span class="codex-mantra" title="执念：' + escHTML(storyCh.mantra) + '">执念 · ' + escHTML(storyCh.mantra) + '</span>' : '';
      const fsTags = hasFS
        ? '<span class="codex-tag yes">有</span> <span class="codex-tag fast">快 ' +
          fast +
          '</span> <span class="codex-tag slow">慢 ' +
          slow +
          '</span>'
        : '<span class="codex-tag no">无</span>';
      return (
        '<tr data-level="' +
        (i + 1) +
        '"><td class="codex-lv">L' +
        String(i + 1).padStart(2, '0') +
        '</td><td class="codex-boss-name"><b>' +
        escHTML(level.name || '—') +
        '</b><span>' +
        escHTML(level.place || '') +
        (level.boss ? ' · BOSS' : '') +
        '</span>' +
        mantra +
        '</td><td class="codex-boss-weapon"><b>' +
        escHTML(w.name || '—') +
        '</b><span>' +
        escHTML(w.sub || '') +
        '</span></td><td>' +
        rhythmLines +
        '<span class="codex-rhythm-label">' +
        escHTML(level.rhythmLabel || '—') +
        '</span>' +
        (extra ? '<span class="codex-rhythm-beat">' + escHTML(extra) + '</span>' : '') +
        spInfo +
        '</td><td><b>' +
        (maxLen || '—') +
        '</b> 招<br><span class="codex-dim">' +
        combos.length +
        ' 套变奏' +
        (pats.length ? ' · ' + pats.length + ' 节奏型' : '') +
        '</span></td><td>' +
        fsTags +
        '</td><td><b>' +
        (posture != null ? posture : '—') +
        '</b><br><span class="codex-dim">僵直 ' +
        (stagger != null ? stagger + 's' : '—') +
        '</span></td><td class="codex-tip">' +
        escHTML(level.tip || '') +
        '</td></tr>'
      );
    })
    .join('');
  return (
    '<div class="codex-intro"><div><h2>Boss 节奏表 · 执念</h2><p>16 关 Boss 的节奏型、连段长度、快慢刀、架势与僵直；全部来自关卡数据。A 的数量 = 该套连招的招数。每行「执念」短句对应该 Boss 被固定的一夜（详见故事「月落」）；对手还会根据距离、格挡与追击时机改变连段。v27：L1 赤鬼保持纯近身，L2–L16 每完成两套连段会按各自方式后撤（后跃/后滑/重步/瞬移），再按该关配置接上突进连招。v30：Boss 弹反概率砍到 1%–5.5%，读招主逻辑改为假起手/中途变招；16 关的前摇与收招另按每关节奏重写（快刀也垫足抬手，重招收得更长）。</p></div><span class="codex-progress">' +
    route.length +
    ' 关 · ' +
    route.length +
    ' 套节奏</span></div>' +
    '<div class="codex-legend"><span><b>A</b> = 出手</span><span><b>_</b> = 1 拍停顿（beat 秒）</span><span><b>快刀</b> = 短蓄力（基础 0.12–0.16 秒；v30 Boss 抬到 ≥0.14–0.19）</span><span><b>慢刀</b> = 长蓄力（0.76–0.98 秒）+ 霸体 + 「破 / 突」提示</span><span>L1–L5 无快慢刀 · L6 起出现 · L16 极快 + 极慢七连</span><span>示例 <code>A___A_A</code>（beat .14）= 出手间隔 0.42s → 0.14s</span></div>' +
    '<div class="codex-table-wrap"><table class="codex-table"><thead><tr><th>关</th><th>地点 / Boss</th><th>武器</th><th>节奏型 / 节奏说明</th><th>最长连段</th><th>快慢刀</th><th>架势 / 僵直</th><th>应对提示</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></div>' +
    '<p style="margin:9px 0 0;font-size:.76em;color:#a99280;line-height:1.7">节奏按「出招开始时刻」计算：相邻两个 A 之间的 _ 数 × beat 秒。连招结束会休整 rest 秒再起下一套；特殊招（破 / 投 / 法阵 / 瞬步等）仍按原逻辑插入，不改变节奏型本身。快慢刀出现后，慢刀带霸体与「破 / 突」提示，可弹反、闪避或识破，别用普通格挡硬吃。</p>'
  );
}

function codexMechanicsHTML() {
  const passives = WEAPON_ORDER.map((id) => {
    const w = WEAPONS[id];
    const p = passiveOf(w);
    return '<li><b>' + escHTML(w.name) + ' · ' + escHTML(p.name) + '</b>：' + escHTML(p.desc || '—') + '</li>';
  }).join('');
  return (
    '<div class="codex-intro"><div><h2>战斗机制 · 架势 / 快慢刀 / 连招 / 奥义 / 药水 / 持械</h2><p>看懂这几条，就能读招、弹反、破势、处决；18 把武器的被动、连招、奥义与持械姿态见「武器」页，逐关节奏见「Boss 节奏」页；后段重绘升级见「持械姿态」「后段升级」两节。</p></div><span class="codex-progress">试剑 · 战斗规则</span></div>' +
    '<div class="codex-mech-grid">' +
    '<section class="codex-mech wide"><h3>V1.2「魂与刃」核心战斗革新</h3><ul>' +
    '<li><b>顺滑连弹与弹反破绽</b>：修复长按 K 后的弹反锁死，多段连招可顺畅连弹；弹反 Boss 连段末招或慢刀会震退对手打开 <b>0.56s 弹反破绽</b>，立即按 <kbd>J</kbd> 触发强力反击斩；弹反移动法阵更会<b>返波反杀</b>。</li>' +
    '<li><b>血源式「虚血回夺」</b>：受伤后血条留下 3.6 秒金色虚血，趁势进攻、弹反、识破或处决即可直接把刚掉的血吸回来，鼓励以战养战。</li>' +
    '<li><b>七大兵器专属「战技」</b>：按 <kbd>U</kbd> 或防御中 <kbd>K+J</kbd> 消耗 20 精力施展（太刀·居合断月 / 折扇·回风返羽 / 重兵·金刚崩山 / 双刃·影袭乱刃 / 锁镰·冥锁夺魂 / 长柄·贯月龙突 / 远程·满弓穿云），可取消普攻后摇。</li>' +
    '<li><b>仁王式「流转易武」</b>：命中或收招瞬间按 <kbd>Q</kbd> / <kbd>E</kbd> 切换武器触发流转，立刻取消硬直并回复精力与剑气，轻松打出双兵器无缝连段。</li>' +
    '<li><b>空中动作与踏破借力</b>：支持空中二连斩（<kbd>J</kbd>→<kbd>J</kbd> 浮空追击）、<kbd>S+J</kbd> 下劈坠击、每跳 1 次空中闪避，以及空中贴近敌人头顶按 <kbd>W</kbd> <b>踏破借力</b>削架势并重置空连。</li>' +
    '<li><b>斩意评级（D→SS 刃月）与刀铭构筑</b>：变化招式与精准防反提升斩意阶位，最高带来回精 +46%、破势 +38%、剑气 +34%；开始页与选关界面的 <b>6 枚刀铭</b>（任选 2 枚）可自由构筑血月、苇名、流影、燕返、金刚、残心流派。</li>' +
    '</ul></section>' +
    '<section class="codex-mech"><h3>架势条与破势（敌方）</h3><ul>' +
    '<li>Boss 架势上限随关卡增长：<b>L1 = 140 → L16 = 420</b>，显示在 Boss 血条下的金色长条；开局为 0，停顿 1.6 秒后会自然衰减（约 14/秒）。</li>' +
    '<li><b>普攻涨得慢</b>：命中只涨 <em>0.55 × 伤害</em>；普攻几乎打不满架势（L1 约 51 下、L16 约 153 下才满），主要靠弹反 / 识破 / 破防破势。</li>' +
    '<li><b>弹反 / 识破 / 破防涨得多</b>：完美弹反 +<em>max(26, 上限×8.5%)</em>；识破 +<em>max(30, 上限×16%)</em>；破防斩被格挡 +<em>max(24, 上限×12%)</em>；命中正在格挡的 Boss 也有额外架势。</li>' +
    '<li><b>破势</b>：打满后进入长僵直 <em>2.3–3.4 秒</em>（L1 2.3s → L16 3.4s），期间受伤 <em>+50%</em>，按 <kbd>J</kbd> 可处决；处决与追打都能吃到增伤。</li>' +
    '</ul><div class="codex-callout">目标体验：<b>L1 纯弹反约 6 次（或 50+ 下普攻）破势；L16 纯弹反约 12 次（或 150+ 下普攻；弹反+反击约 10 次）</b>。<br>普攻几乎打不满架势，主要靠弹反 / 识破 / 破防破势。</div></section>' +
    '<section class="codex-mech"><h3>己方架势与弹反回复</h3><ul>' +
    '<li>白夜血条下新增第三条<b>己方架势条</b>（剑气 / 架势 / 精力）。</li>' +
    '<li><b>精力上限</b>：与药水同档，每四关 +1 格（10 点）：L1–L3 100、L4–L7 110、L8–L11 120、L12–L15 130、L16 140；每关回满，训练 100。</li>' +
    '<li><b>普通格挡会涨</b>：每次格挡 +<em>8 + 0.9 × 伤害</em>；破防时额外 +25。连续硬挡 5–7 下就可能把自己架势打满。</li>' +
    '<li><b>完美弹反回复约一半</b>：弹反后己方架势 <em>−55%</em>，并回 8 精力；识破回 20 架势。</li>' +
    '<li><b>己方架势满 → 失衡</b>：僵直 0.95 秒、连段/蓄力/弹反窗口全部中断，期间受伤 ×1.5，还会把破绽交给 Boss。</li>' +
    '</ul><div class="codex-callout">所以：能弹反就别只按 K 硬挡——弹反既涨敌方架势，又清自己的架势。</div></section>' +
    '<section class="codex-mech"><h3>快慢刀（L6 起）</h3><ul>' +
    '<li><b>L1–L5</b>：没有快慢刀，只有普通速度的横斩/突刺/重劈/冲刺。</li>' +
    '<li><b>L6 起</b>：Boss 连招混入 <b>快刀</b>（快横/快突/快斜/快回身/快蹲，起手 0.12–0.16 秒）与 <b>慢刀</b>（慢横/慢重劈/慢突/慢斜/慢回身，蓄力 0.76–0.98 秒）。</li>' +
    '<li><b>慢刀</b>：长蓄力 + 霸体（普通攻击打不断）+ 头顶「<b>破</b>」或「<b>突</b>」提示 + 更大的刀尖闪光；可以弹反、闪避或前 L 识破，<b>不要用普通格挡硬吃</b>。</li>' +
    '<li><b>L16 天照</b>：极快刀与极慢刀混编的<b>七连</b>，节奏型例如 <code>A___A_A_A__________A______A_A</code>，全游戏最长的读招考验。</li>' +
    '</ul></section>' +
    '<section class="codex-mech"><h3>Boss 节奏型图例</h3><ul>' +
    '<li>节奏型只由 <b>A</b>（出手）与 <b>_</b>（停顿）组成：<b>A = 出手</b>，<b>_ = 1 拍 beat 秒</b>；相邻两个 A 之间的 _ 数 × beat 秒 = 两次出手开始时刻的间隔。</li>' +
    '<li>例：<code>A___A_A</code>、beat 0.14 → 第 1→2 招隔 3×0.14=0.42s，第 2→3 招隔 1×0.14=0.14s；三连 <code>A__A__A</code> 则是 0.28s → 0.28s。</li>' +
    '<li>每套连招有独立节奏型（<code>ai.patterns</code>，与 <code>ai.combos</code> 等长）；同一招在不同套路的拍子也可能不同。</li>' +
    '<li>连招结束会休整 <code>rest</code> 秒（约 0.3–0.4s+随机）再起下一套；特殊招（破 / 投 / 法阵 / 瞬步）按原逻辑插入，不改变节奏型。</li>' +
    '<li>每个 Boss 的节奏都不同：L1 三连无快慢 → L6 五连 + 快慢 → L13 六连快弩 → L16 七连极快极慢。</li>' +
    '</ul></section>' +
    '<section class="codex-mech"><h3>连招与操作</h3><div class="codex-keylist">' +
    '<div><b><kbd>A</kbd> / <kbd>D</kbd></b><span>左右移动</span></div>' +
    '<div><b><kbd>W</kbd></b><span>跳跃（空中再按 = 二段跳；空中 J = 下劈）</span></div>' +
    '<div><b><kbd>J</kbd></b><span>当前武器连招 / 斩击；按住或连按 J 推进连段</span></div>' +
    '<div><b><kbd>K</kbd></b><span>格挡；命中前约 0.16 秒内按下 = 弹反</span></div>' +
    '<div><b><kbd>L</kbd></b><span>闪避（无敌帧）；前 L 识破「突」，后 L 后撤</span></div>' +
    '<div><b><kbd>S</kbd></b><span>蓄力斩；蓄满 = 破防（霸体 + 破防）</span></div>' +
    '<div><b><kbd>空格</kbd></b><span>剑气满后放奥义（v23 无无敌帧，留破绽释放；18 把武器各有专属题字与二段，越到后面越华丽；太刀「月影一闪」= 闪现背后 + 极细横断 + 延迟十字 / 月环）</span></div>' +
    '<div><b><kbd>R</kbd></b><span>战斗中喝药水：进入完整喝药动作（约 0.75 秒），<b>动作结束才回复 50 生命并扣 1 瓶</b>；期间不能攻防移动，受击打断（不扣瓶、不回血）；不占能量；L1 起 2 瓶，L4 / L8 / L12 / L16 各 +1 → 3 / 4 / 5 / 6 瓶；每关 / 重试回满；满血 / 空瓶只提示、不进动作；也可点击 / 触摸 HUD 药瓶；<b>暂停 / 结算时 R = 重试本关</b></span></div>' +
    '<div><b><kbd>Q</kbd> / <kbd>E</kbd></b><span>切换已获得的武器；<b>切换会重置连段与被动计数</b></span></div>' +
    '<div><b><kbd>T</kbd></b><span>故事「月落」：每通关一关解锁对应一章（终章「月落」= 通关第十六关后解锁）；开始页 / 暂停 / 结算 / 战斗中（先暂停）可开；<kbd>←</kbd> / <kbd>→</kbd> 切章，<kbd>Esc</kbd> 关闭</span></div>' +
    '<div><b><kbd>H</kbd></b><span>打开 / 关闭本图鉴</span></div>' +
    '<div><b><kbd>G</kbd></b><span>选关（可换武器）</span></div>' +
    '<div><b><kbd>Esc</kbd> / <kbd>P</kbd></b><span>暂停</span></div>' +
    '<div><b><kbd>M</kbd> / <kbd>F</kbd></b><span>声音 / 全屏</span></div>' +
    '</div>' +
    '<p style="margin-top:8px"><b>连段规则</b>：命中后可提前接下一招；未命中则收招后再接；连段进度按当前武器记录，<b>换武器 / 重开本关 / 被破势</b>会清空连段。出刀前按 <kbd>K</kbd> 或 <kbd>L</kbd> 可取消为虚招；被对手弹反后按 <kbd>K</kbd> 弹反「反」追击、或按 <kbd>L</kbd> 闪开。</p>' +
    '<p><b>新动作</b>：<b>斜斩</b>（斜向大弧）、<b>回身斩</b>（旋身反向月牙）、<b>蹲斩</b>（低姿态，可跳过）、<b>跳斩</b>（跃起下劈）、<b>闪身斩</b>（瞬移到对手身后，带「突」提示 + 残影）。各武器的专属连招见「武器」页。</p>' +
    '</section>' +
    '<section class="codex-mech wide"><h3>攻防节奏 · 剑气与连段（v27）</h3><ul>' +
    '<li><b>先读招，后出刀</b>：首领的成组连段一旦起手，普通命中不会打断；贴脸按住 J 不会再把首领锁在原地，继续贪刀只会吃满整套。</li>' +
    '<li><b>弹反只挡刀，破势才停手</b>：完美弹反挡下当前一击、增加架势、回少量剑气，但不会直接让首领硬直或中断它的招式 / 连段；连段未尽时它仍会继续出招，收尾一击被弹反也不会白送硬直。只有把敌方架势条打满，才会破势、清空连段并进入处决窗口。</li>' +
    '<li><b>剑气主要来自读招</b>：普通命中 <em>+2</em>；完美弹反 <em>+8</em>；识破 <em>+12</em>；完美闪避 <em>+6</em>；普通格挡 / 受击不给剑气（Boss 仍会因命中与受击蓄势）。</li>' +
    '<li><b>收招取消（v27）</b>：普通攻击的刀锋判定结束后，按住方向即可转入跑动；按 W / L / K 可取消收招起跳 / 闪避 / 格挡，命中后可立刻按跳取消；跳斩保持完整落地，取消会清空当前连段。</li>' +
    '<li><b>奥义要留给破绽</b>：奥义不再带无敌帧；在空挥或贪刀时按空格会被打断。等破势 / 对手收招 / 完美闪避追击再放。</li>' +
    '</ul><div class="codex-callout">目标体验：Boss 的节奏型在贴脸时也必须被完整读完；<b>无脑连按 J 不再推进战斗</b>，连续弹反攒架势、识破、完美闪避与破势才是主要收益。</div></section>' +
    '<section class="codex-mech wide"><h3>奥义与一闪 · 18 把各有专属题字与二段</h3><ul>' +
    '<li><b>太刀奥义「月影一闪」</b>：一闪——瞬身到敌人背后，0.13 秒后极细银白横断斩落：消失残影 → 背后白夜剪影 → 极细横断 → 延迟斜十字 / 月环 + 慢镜（降过曝，不遮白夜与敌人轮廓），题字「一闪」。霜月 / 雷切的同名奥义不瞬移，各自题字「霜月·寒」「雷切·奔雷」。</li>' +
    '<li><b>被绕背 / 瞬移后的敌人面向</b>：敌人<b>还没挥出</b>（起手阶段）的招会转向追踪并打到背后的你（有轻微转向提示）；<b>已经挥出</b>（攻击 / 收招阶段）的招保持原朝向落空——这就是闪身斩、一闪与绕背的收益；连段下一招会重新面向你。</li>' +
    '<li><b>每把武器每一招都有专属设计</b>：18 把武器 × 各连招步都有专属弧光几何、挥砍轨迹与终结余韵（太刀居合横一闪、鬼灯多段平行枪线、裂岩岩柱群与落石、九幽青焰地裂、日轮日珥弧、铜雀齿轮环、夜枭血羽旋等），与签名粒子叠加，不只是换色；L10–L16 每招 2–3 层弧光 / 余韵，越后越丰富。</li>' +
    '<li><b>18 把武器奥义各有专属题字与二段</b>：每次奥义在画面安全区显示专属题字（太刀「一闪」、L16「天照·日蚀」双行等，不遮 HUD）；L10–L16 首段爆发后 0.2–0.45 秒追加二段 / 余韵（鬼灯多道贯穿、裂岩第二波岩刺 + 落石、霜羽第二波冰箭 + 大冰箭、夜枭血旋、铜雀第二波箭幕、陨星第二波陨石、九幽连震、日轮日珥二段 + 金白大爆）；L6–L9 余韵环 / 残影，L1–L5 精炼收招；越到后面越华丽。</li>' +
    '<li><b>巨型 Boss 可读性</b>：大 Boss（约 1.25× 以上）攻击时先画 Boss 再画白夜，<b>白夜始终可见</b>；L16 场景 1.5× 拉远后整场可见、头顶不再顶到 HUD；HUD 在最上层可读可点（不改体型比例 / 判定）。</li>' +
    '<li><b>每把武器招式都有专属签名特效</b>：太刀月白细弧 + 樱瓣、鬼灯多段枪线 + 鬼火、九幽青焰 + 地裂、日轮日珥弧、铜雀齿轮环、夜枭血羽旋等；与专属弧光 / 终结余韵叠加，出招即可认出武器。</li>' +
    '<li><b>一闪 · 叙事</b>：太刀「月影一闪」是唯一不属于契约的招——不夺兵器、不借结局，只是瞬身到对方背后，替自己了结一笔账；终章里白夜斩断日轮用的不是任何一把夺来的神兵，而是最初那把太刀「月影」。</li>' +
    '</ul></section>' +
    '<section class="codex-mech wide"><h3>药水与补给（v24）</h3><ul>' +
    '<li><b>怎么喝</b>：战斗中按 <kbd>R</kbd>，或直接点击 / 触摸英雄血条下方的 <b>药瓶槽（R）</b>；先进入<b>完整喝药动作</b>（约 0.75 秒），<b>动作结束才回复 50 生命</b>（按实际缺口：30→80、70→100、1→51）并扣 1 瓶。动作期间不能出招、格挡、闪避、跳跃或移动；受击会打断（不扣瓶、不回血）。</li>' +
    '<li><b>容量</b>：<b>L1–L3 = 2 瓶</b>；<b>L4 / L8 / L12 / L16 各 +1</b> → L4–L7 = 3、L8–L11 = 4、L12–L15 = 5、<b>L16 = 6</b>；训练 2 瓶。<b>每关 / 重试 / 下一关回满</b>，不跨关累计、不进存档。</li>' +
    '<li><b>规则</b>：满血 / 空瓶按 R 只提示、不进动作、不消耗；喝药期间不能取消，受击打断后不消耗；不耗能量。只有动作完成才回血、扣瓶；可点击 / 触摸 HUD 药瓶，暂停 / 结算时 R 仍是重试本关。</li>' +
    '<li><b>HUD</b>：英雄血条下方显示 <kbd>R</kbd> + 药瓶槽（2–6 格，满瓶青绿高亮、空瓶变暗），可点击 / 触摸；<code>aria-label</code> 随剩余瓶数更新；暂停 / 结算界面 <kbd>R</kbd> 仍是「重试本关」。</li>' +
    '<li><b>音画</b>：成功回复有青绿 / 金色上升治愈环、光点与 <b>+实际回复量</b> 浮字；满血 / 空瓶有对应提示；lowMotion 下简化；不改判定。</li>' +
    '</ul></section>' +
    '<section class="codex-mech wide"><h3>巨型 Boss 场景与高清立绘（v18）</h3><ul>' +
    '<li><b>场景放大</b>：约 2× Boss（L5 1.9 / L10 2.4 / L15 2.2）场景 <b>×1.25</b> → 视野 <b>1200×675</b>、地面 532.5、镜头固定居中（camX −24）；3× L16 场景 <b>×1.5</b> → 视野 <b>1440×810</b>、地面 639、camX −144；其余关（L1 / L2 / L8 等）保持 960×540 与 v17 镜头跟随，训练同样。</li>' +
    '<li><b>整场可见、体型不变</b>：视野拉远后角色世界像素尺寸、判定与打击位置全部不变，屏幕按 1/sceneK 缩小；Boss 体型比例仍精确 <b>1.35 / 1.0 / 1.9 / 2.4 / 2.2 / 3.0</b>；L16 不再顶到 HUD，白夜与 3× Boss 同框不越界。</li>' +
    '<li><b>高清立绘</b>：L1 / L5 / L8 / L10 / L15 / L16 的 Boss 立绘按 <b>1536×1024 原始母版</b>重裁到最终显示尺寸（9 帧含白闪帧），<b>1 世界像素 = 1 美术像素</b>，与主角同一像素密度；其余关沿用原画，不把低清帧硬拉大。</li>' +
    '<li><b>可读性</b>：大 Boss（约 1.25× 以上）攻击时先画 Boss 再画白夜，白夜始终可见；HUD 为最上层 DOM 可读可点；场景背景随视野 100% 铺满（非大 Boss 关仍 120% 平移）。</li>' +
    '</ul></section>' +
    '<section class="codex-mech wide"><h3>故事「月落」与解锁（本地版）</h3><ul>' +
    '<li><b>结构</b>：<b>序幕</b>（底层契约）→ <b>四幕</b>（月下 01–04 / 蚀日 05–08 / 黄泉 09–12 / 天劫 13–16）→ 16 章 → <b>终章「月落」</b>（好结局 · 仅此一个）。</li>' +
    '<li><b>解锁</b>：序幕常开；<b>第 N 章 = 击败第 N 关后解锁</b>；<b>终章「月落」= 通关第十六关后解锁</b>。每关一页，不跨关预读；锁定章节暗显「未解锁」，点开只显示锁定页与提示，不标已读。</li>' +
    '<li><b>入口</b>：开始页「故事 · 月落」（显示已解锁 X / 16 与新角标）、暂停 / 结算「故事 / 阅读故事 / 阅读终章 · 月落」、<kbd>T</kbd> 键（开始页 / 暂停 / 结算 / 战斗中先暂停再开）。与图鉴、选关互斥；打开时吞掉战斗键，<kbd>Esc</kbd> 关闭、<kbd>←</kbd>/<kbd>→</kbd> 切章。</li>' +
    '<li><b>已读 / 未读</b>：打开已解锁章或终章即记入 <code>storyRead</code> 并持久化（旧档无该字段按未读；<code>cleared</code> 推导解锁）。「新」角标只统计已解锁且未读的章节 + 终章；序幕不计。</li>' +
    '<li><b>叙事接入</b>：每关胜利加「<b>收下〈兵器〉· 替〈Boss 名〉签收了那一夜</b>」；首次通关提示「新故事已解锁 · 第 X 章〈title〉」（L16 首次 → 终章「月落」已解锁）；重玩不重复「新」；结局解锁后开始页标语变为「<b>月落 · 刀锈 · 人终于可以活</b>」；Boss 节奏表每行附「执念」短句。</li>' +
    '</ul></section>' +
    '<section class="codex-mech wide"><h3>试剑与兵器</h3><p>在试剑中可以挑选任意对手和兵器。开战前用左右方向键换关，Q / E 换兵器。胜负不计入闯关。</p><p>'+
    WEAPON_ORDER.map(i=>WEAPONS[i].name+' · '+stage.restPose(i).label).join('　 /　')+
    '</p></section>'+
    '<section class="codex-mech wide"><h3>稳身与心神</h3><p>连续命中可以压制对手，但普通攻击造成的硬直会递减。出现「稳身」后对手会转入整套连段，起手霸体；此时仍能打出伤害，但必须先读完整串，等打满架势破势或完美闪避再反击。识破与破势仍可打断攻势。</p><p>黄泉与天劫中，受击和敌人觉醒会损耗心神。低于 38 时，战场边缘出现幻视。弹反恢复 22 点，完美闪避或识破恢复 16 点，打破敌人架势恢复 15 点。</p></section>'+
    '<section class="codex-mech wide"><h3>武器被动规则（18 把）</h3>' +
    '<p>每把武器有且只有一个专属被动，命中即按各自规则触发；多段普攻、飞行道具（箭 / 飞扇 / 剑气 / 火焰波）同样生效。依赖连段位置的被动（如太刀·月华、鸦羽·乱舞、霜羽·连珠、铜雀·机括）以当前连招下标计数；<b>换武器、重开本关、破势</b>会重置计数。被动在暂停菜单、武器栏与图鉴中均可查看。</p>' +
    '<div class="codex-passive-rule"><ul>' +
    passives +
    '</ul></div></section>' +
    '</div>'
  );
}

function renderCodex() {
  const curId = duel && duel.practice ? 'katana' : currentArm();
  const owned = weaponList();
  const wEl = $('#codex-weapons');
  if (wEl) {
    const cur = WEAPONS[curId] || WEAPONS.katana;
    wEl.innerHTML =
      '<div class="codex-intro"><div><h2>18 把武器 · 连招与被动</h2><p>每把武器都有独立连招（斜斩 / 回身斩 / 蹲斩 / 跳斩 / 闪身斩等）、奥义与被动；尚未获得的武器也可以提前查看。</p></div><span class="codex-progress">已解锁 ' +
      owned.length +
      ' / ' +
      WEAPON_ORDER.length +
      ' · 当前装备 ' +
      escHTML(cur.name) +
      '</span></div><div class="codex-weapon-grid">' +
      WEAPON_ORDER.map((id) => codexWeaponCard(WEAPONS[id], owned.includes(id), curId)).join('') +
      '</div>';
  }
  const bEl = $('#codex-bosses');
  if (bEl) bEl.innerHTML = codexBossHTML();
  const mEl = $('#codex-mechanics');
  if (mEl) mEl.innerHTML = codexMechanicsHTML();
  const wc = $('#codex-weapons-count');
  if (wc) wc.textContent = String(WEAPON_ORDER.length);
  const bc = $('#codex-bosses-count');
  if (bc) bc.textContent = String(route.length);
  const meta = $('#codex-meta');
  if (meta) meta.textContent = '已解锁 ' + owned.length + ' / ' + WEAPON_ORDER.length + ' 武器 · ' + route.length + ' 关 Boss';
  applyCodexTab(false);
}

function applyCodexTab(resetScroll = false) {
  for (const b of document.querySelectorAll('[data-codex-tab]')) {
    const on = b.dataset.codexTab === codexTab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  for (const page of document.querySelectorAll('[data-codex-page]')) page.hidden = page.dataset.codexPage !== codexTab;
  if (resetScroll) {
    const body = $('#codex-body');
    if (body) body.scrollTop = 0;
  }
}
function setCodexTab(tab, user = false) {
  if (!['weapons', 'bosses', 'mechanics'].includes(tab)) return;
  codexTab = tab;
  applyCodexTab(true);
  if (user) {
    playUi('uiMode');
    const t = document.querySelector('[data-codex-tab="' + tab + '"]');
    if (t) t.focus({ preventScroll: true });
  }
}

// ————— v19：故事系统「月落」（STORY + helpers 来自 story.js；只读数据、只写 journey.storyRead） —————
const hasStory = () => typeof STORY !== 'undefined' && typeof storyEntry === 'function' && typeof storyUnlocked === 'function';
const storyReadArr = () => (Array.isArray(journey.storyRead) ? journey.storyRead.map(String) : []);
function storyProgressNow() {
  if (hasStory() && typeof storyProgress === 'function') {
    try {
      return storyProgress(journey.cleared, storyReadArr());
    } catch {}
  }
  const n = Math.max(0, Math.min(16, Math.floor(Number(journey.cleared) || 0)));
  const order = ['prologue', ...Array.from({ length: 16 }, (_, i) => String(i + 1)), 'ending'];
  const read = storyReadArr();
  const unread = order.filter((k) => k !== 'prologue' && (k === 'ending' ? n >= 16 : n >= Number(k)) && !read.includes(k));
  return { total: 16, unlockedChapters: n, endingUnlocked: n >= 16, read, unread, newCount: unread.length };
}
function storyAllowed(key) {
  const k = String(key);
  if (k === 'prologue') return true;
  if (k === 'ending') return journey.cleared >= 16;
  if (/^act-[1-4]$/.test(k)) return true;
  if (/^(1[0-6]|[1-9])$/.test(k)) {
    if (hasStory() && typeof storyUnlocked === 'function') {
      try {
        return !!storyUnlocked(k, journey.cleared);
      } catch {}
    }
    return journey.cleared >= Number(k);
  }
  return false;
}
function storyOrderNow() {
  if (hasStory() && typeof storyOrder === 'function') {
    try {
      return storyOrder().map(String);
    } catch {}
  }
  return ['prologue', ...Array.from({ length: 16 }, (_, i) => String(i + 1)), 'ending'];
}
function defaultStoryKey() {
  if (!hasStory()) return 'prologue';
  try {
    const p = storyProgressNow();
    const order = storyOrderNow();
    const unread = (p.unread || []).map(String).filter((k) => k !== 'prologue');
    if (unread.length) {
      const first = order.find((k) => unread.includes(k));
      if (first) return first;
    }
    if (p.endingUnlocked) return 'ending';
    const n = Math.max(1, Math.min(16, p.unlockedChapters || journey.cleared || 0));
    return p.unlockedChapters > 0 ? String(n) : 'prologue';
  } catch {
    return 'prologue';
  }
}
function markStoryRead(key) {
  const k = String(key);
  if (!(k === 'ending' || /^(1[0-6]|[1-9])$/.test(k))) return;
  if (!storyAllowed(k)) return;
  if (!Array.isArray(journey.storyRead)) journey.storyRead = [];
  if (!journey.storyRead.map(String).includes(k)) {
    journey.storyRead.push(k);
    try {
      saveJourney(journey, -1, false);
    } catch {}
    refreshStartStory();
  }
}
function storyBold(s) {
  return escHTML(s == null ? '' : s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}
function storyQuoteHTML(q) {
  if (!q) return '';
  if (typeof q === 'string') return '<blockquote class="story-quote"><p>“' + storyBold(q) + '”</p></blockquote>';
  return (
    '<blockquote class="story-quote"><p>“' +
    storyBold(q.text || '') +
    '”</p><cite>—— ' +
    escHTML(q.who || '') +
    '</cite></blockquote>'
  );
}
function storyBlocksHTML(blocks) {
  let html = '';
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (b == null) continue;
    if (typeof b === 'string') {
      html += '<section class="story-block"><p>' + storyBold(b) + '</p></section>';
      continue;
    }
    if (typeof b !== 'object') continue;
    const ps = b.p != null ? (Array.isArray(b.p) ? b.p : [b.p]) : b.lines != null ? (Array.isArray(b.lines) ? b.lines : [b.lines]) : [];
    const us = b.ul != null ? (Array.isArray(b.ul) ? b.ul : [b.ul]) : [];
    const q = b.quote || null;
    if (!ps.length && !us.length && !q) continue; // 空块（如 ch7 夺武仅标题）不渲染空标题
    html += '<section class="story-block">';
    if (b.h) html += '<h3 class="story-block-h">' + escHTML(b.h) + '</h3>';
    for (const p of ps) if (p != null && p !== '') html += '<p>' + storyBold(p) + '</p>';
    if (us.length) html += '<ul>' + us.map((li) => '<li>' + storyBold(li) + '</li>').join('') + '</ul>';
    if (q) html += storyQuoteHTML(q);
    html += '</section>';
  }
  return html;
}
function storyStatusTag(key) {
  const k = String(key);
  if (!storyAllowed(k)) return { locked: true, unread: false, read: false };
  const prog = storyProgressNow();
  const unread = new Set((prog.unread || []).map(String));
  const read = new Set((prog.read || []).map(String));
  return { locked: false, unread: unread.has(k), read: read.has(k) };
}
function storyNavHTML() {
  if (!hasStory()) return '';
  const item = (key, no, name, title) => {
    const st = storyStatusTag(key);
    const on = String(storyKey) === String(key);
    const tag = st.locked
      ? '<em class="nav-tag">未解锁</em>'
      : st.unread
        ? '<em class="nav-tag">新</em>'
        : st.read
          ? '<em class="nav-tag">已读</em>'
          : '';
    const cls =
      'story-nav-item' +
      (st.locked ? ' locked' : '') +
      (st.unread ? ' unread' : '') +
      (st.read ? ' read' : '') +
      (on ? ' on' : '');
    const hint = st.locked && hasStory() && typeof storyHint === 'function' ? storyHint(key) : '';
    const tip = st.locked ? (title || name) + '（未解锁：' + hint + '）' : title || name;
    return (
      '<button type="button" class="' +
      cls +
      '" data-story-key="' +
      escHTML(key) +
      '" title="' +
      escHTML(tip) +
      '"' +
      (on ? ' aria-current="true"' : '') +
      '><b>' +
      escHTML(no) +
      '</b><span class="nav-name">' +
      escHTML(st.locked ? '？？？' : name) +
      '</span>' +
      tag +
      '</button>'
    );
  };
  let html = '<div class="story-nav-group">' + item('prologue', '序', STORY.prologue.title || '序幕', '序幕 · ' + (STORY.prologue.title || '')) + '</div>';
  for (const act of STORY.acts || []) {
    const first = act.levels && act.levels[0] ? String(act.levels[0]) : '1';
    const last = act.levels && act.levels[act.levels.length - 1] ? String(act.levels[act.levels.length - 1]) : '4';
    const onAct = String(storyKey) === 'act-' + act.id;
    html +=
      '<div class="story-nav-group" data-act-group="' +
      escHTML(act.id) +
      '"><button type="button" class="story-nav-act' +
      (onAct ? ' on' : '') +
      '" data-story-act="' +
      escHTML(act.id) +
      '" title="' +
      escHTML(act.no + ' · ' + act.name + '：' + (act.theme || '')) +
      '"><span>' +
      escHTML(act.no + ' · ' + act.name) +
      '</span><em>' +
      escHTML(first.padStart(2, '0') + '–' + last.padStart(2, '0')) +
      '</em></button>';
    for (const lv of act.levels || []) {
      const ch = (STORY.chapters || []).find((c) => Number(c.id) === Number(lv));
      if (!ch) continue;
      html += item(String(ch.id), String(ch.id).padStart(2, '0'), ch.place || ch.title || '', ch.title || '');
    }
    html += '</div>';
  }
  html +=
    '<div class="story-nav-group"><button type="button" class="story-nav-act' +
    (String(storyKey) === 'ending' ? ' on' : '') +
    '" data-story-act="ending" title="终章 · 月落：好结局 · 仅此一个"><span>终章 · 好结局</span><em>月落</em></button>' +
    item('ending', '终', STORY.ending.title || '月落', '终章 · ' + (STORY.ending.title || '月落')) +
    '</div>';
  if (STORY.notice) html += '<p class="story-notice">' + escHTML(STORY.notice) + '</p>';
  return html;
}
function storyActPageHTML(actId) {
  const act = (STORY.acts || []).find((a) => Number(a.id) === Number(actId));
  if (!act) return '';
  let html =
    '<article class="story-chapter story-act-page"><div class="story-chapter-eyebrow">四幕结构 · ' +
    escHTML(act.no) +
    '</div><h2 class="story-chapter-title">' +
    escHTML(act.no + ' · ' + act.name) +
    '</h2><div class="story-meta"><span>关卡 <b>' +
    escHTML(String((act.levels || []).map((n) => String(n).padStart(2, '0')).join(' / '))) +
    '</b></span><span>主题 <b>' +
    escHTML(act.theme || '—') +
    '</b></span></div><p class="story-act-theme">' +
    storyBold(act.theme || '') +
    '</p><p class="story-act-advance">' +
    storyBold(act.advance || '') +
    '</p><div class="story-act-list">';
  for (const lv of act.levels || []) {
    const ch = (STORY.chapters || []).find((c) => Number(c.id) === Number(lv));
    if (!ch) continue;
    const st = storyStatusTag(String(ch.id));
    html +=
      '<button type="button" class="story-act-link' +
      (st.unread ? ' unread' : '') +
      '" data-story-reader-key="' +
      escHTML(String(ch.id)) +
      '"' +
      (st.locked ? ' title="' + escHTML('未解锁：' + storyHint(String(ch.id))) + '"' : '') +
      '><b>' +
      escHTML(String(ch.id).padStart(2, '0')) +
      '</b><span>' +
      escHTML(st.locked ? '？？？ · 未解锁' : ch.title || ch.place || '') +
      '</span><em>' +
      escHTML(st.locked ? '击败第 ' + ch.id + ' 关后解锁' : st.unread ? '新' : st.read ? '已读' : '可阅读') +
      '</em></button>';
  }
  html += '</div><div class="story-divider"></div><p style="text-align:center;opacity:.6;font-size:.82em">每通关一关，对应的一章便会在这里翻开。</p></article>';
  return html;
}
function storyReaderHTML() {
  if (!hasStory()) return '<div class="story-locked"><div class="lock-glyph">☾</div><h2>故事未载入</h2><p>请刷新页面重试。</p></div>';
  const key = String(storyKey);
  if (/^act-[1-4]$/.test(key)) return storyActPageHTML(key.slice(4));
  const entry = typeof storyEntry === 'function' ? storyEntry(key) : null;
  if (!entry) return '<div class="story-locked"><div class="lock-glyph">☾</div><h2>这一页不在账上</h2><p>回到序幕重新翻起。</p></div>';
  // 锁定页：不可阅读、不标已读
  if (!storyAllowed(key)) {
    const hint = typeof storyHint === 'function' ? storyHint(key) : '';
    const no = key === 'ending' ? '终章 · 月落' : '第 ' + key + ' 章';
    return (
      '<div class="story-locked"><div class="lock-glyph">☾</div><h2>' +
      escHTML(no) +
      '</h2><p>这一页还压在账本底下，尚未解锁。</p><p class="lock-hint">' +
      escHTML(hint || '继续往前，故事会随你的脚步翻开。') +
      '</p><p style="margin-top:10px;opacity:.7">锁定章节不可阅读，也不会记为已读。</p></div>'
    );
  }
  const acts = STORY.acts || [];
  if (key === 'prologue') {
    const e = STORY.prologue || {};
    return (
      '<article class="story-chapter" data-story-kind="prologue"><div class="story-chapter-eyebrow">序幕 · 底层契约</div><h2 class="story-chapter-title">' +
      escHTML(e.title || '一本从不赊账的账') +
      '</h2><p class="story-subline">' +
      escHTML(STORY.subtitle || '') +
      ' · 含完整剧透，仅设一个好结局。' +
      '</p>' +
      storyBlocksHTML(e.blocks) +
      '<div class="story-divider"></div><p style="text-align:center;opacity:.62;font-size:.84em">读到这里，翻向第一幕——故事会随你击败的每一关，一页页解锁。</p></article>'
    );
  }
  if (key === 'ending') {
    const e = STORY.ending || {};
    let quotes = '';
    for (const q of e.quotes || []) quotes += '<p>' + storyBold(q) + '</p>';
    return (
      '<article class="story-chapter" data-story-kind="ending"><div class="story-chapter-eyebrow">终章 · ' +
      escHTML(e.subtitle || '好结局 · 仅此一个') +
      '</div><h2 class="story-chapter-title">' +
      escHTML(e.title || '月落') +
      '</h2><p class="story-subline">' +
      escHTML(STORY.endingTagline || '') +
      '</p>' +
      storyBlocksHTML(e.blocks) +
      (quotes ? '<div class="story-ending-quotes">' + quotes + '</div>' : '') +
      '<div class="story-divider"></div><p style="text-align:center;opacity:.66;font-size:.84em">十六关尽破，日轮已断——这一页之后，再没有人需要替谁欠着命。</p></article>'
    );
  }
  const ch = entry;
  const act = acts.find((a) => Number(a.id) === Number(ch.act)) || {};
  return (
    '<article class="story-chapter" data-story-kind="chapter" data-chapter="' +
    escHTML(String(ch.id)) +
    '" data-act="' +
    escHTML(String(act.id || ch.act || 1)) +
    '"><div class="story-chapter-eyebrow">' +
    escHTML((act.no || '第' + ch.act + '幕') + ' · ' + (act.name || '') + ' · 第 ' + ch.id + ' 章') +
    '</div><h2 class="story-chapter-title">' +
    escHTML(ch.title || ch.place || '') +
    '</h2><div class="story-meta"><span>兵器 <b>' +
    escHTML(ch.weapon || '') +
    '</b>（' +
    escHTML(ch.weaponKind || '—') +
    '）</span><span>Boss <b>' +
    escHTML(ch.boss || '') +
    '</b></span><span>地点 <b>' +
    escHTML(ch.place || '') +
    '</b></span><span>体型 <b>' +
    escHTML(Number(ch.size || 0).toFixed(2)) +
    '×</b></span></div>' +
    (ch.mantra ? '<p class="story-mantra">' + escHTML(ch.mantra) + '</p>' : '') +
    storyBlocksHTML(ch.blocks) +
    storyQuoteHTML(ch.quote) +
    '<div class="story-divider"></div><p style="text-align:center;opacity:.62;font-size:.84em">' +
    escHTML(ch.quote ? '这一夜已被签收；刀上的执念，留在了你的腰间。' : '这一页已读；下一章随下一关解锁。') +
    '</p></article>'
  );
}
function updateStoryProgress() {
  const el = $('#story-progress');
  if (!el) return;
  if (!hasStory()) {
    el.textContent = '';
    return;
  }
  const p = storyProgressNow();
  el.textContent = '已解锁 ' + (p.unlockedChapters || 0) + ' / 16' + (p.endingUnlocked ? ' · 终章已解锁' : '') + ' · 未读 ' + (p.newCount || 0);
}
function storyLabel(key) {
  const k = String(key);
  if (k === 'prologue') return '序幕';
  if (k === 'ending') return '终章 · 月落';
  return '第 ' + k + ' 章';
}
function storyNeighbor(dir) {
  if (!hasStory()) return null;
  const order = storyOrderNow();
  const i = order.indexOf(String(storyKey));
  if (i >= 0) {
    const k = order[i + dir];
    return k || null;
  }
  const m = /^act-(\d+)$/.exec(String(storyKey));
  if (m) {
    const act = (STORY.acts || []).find((a) => Number(a.id) === Number(m[1]));
    if (act && Array.isArray(act.levels) && act.levels.length) {
      if (dir > 0) return String(act.levels[0]);
      const prev = Number(act.levels[0]) - 1;
      return prev >= 1 ? String(prev) : 'prologue';
    }
  }
  return null;
}
function updateStoryFooter() {
  const pk = storyNeighbor(-1);
  const nk = storyNeighbor(1);
  const pb = $('#story-prev');
  const nb = $('#story-next');
  if (pb) {
    pb.disabled = !pk;
    pb.textContent = pk ? '← ' + storyLabel(pk) : '← 上一章';
  }
  if (nb) {
    nb.disabled = !nk;
    nb.textContent = nk ? storyLabel(nk) + ' →' : '下一章 →';
  }
}
function storyRender() {
  if (!hasStory()) return;
  if (STORY.title) {
    const t = $('#story-title');
    if (t) t.textContent = STORY.title;
    const s = $('#story-sub');
    if (s) s.textContent = STORY.subtitle || '';
  }
  const nav = $('#story-nav');
  if (nav) {
    nav.innerHTML = storyNavHTML();
    const cur = nav.querySelector('.story-nav-item.on');
    if (cur && cur.scrollIntoView) {
      try {
        cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } catch {}
    }
  }
  const reader = $('#story-reader');
  if (reader) {
    reader.innerHTML = storyReaderHTML();
    reader.scrollTop = 0;
  }
  updateStoryProgress();
  updateStoryFooter();
}
function storySelect(key) {
  if (!storyOpen || !hasStory()) return;
  const k = String(key);
  if (!(k === 'prologue' || k === 'ending' || /^(1[0-6]|[1-9])$/.test(k) || /^act-[1-4]$/.test(k))) return;
  storyKey = k;
  if (!k.startsWith('act-') && storyAllowed(k)) markStoryRead(k);
  storyRender();
  const reader = $('#story-reader');
  if (reader) reader.scrollTop = 0;
}
function storyStep(dir) {
  const k = storyNeighbor(dir);
  if (k) storySelect(k);
}
function openStory(key, from = '') {
  if (!loaded || !hasStory() || storyOpen || codexOpen || mapOpen) return;
  if (atHome && helpOpen) {
    helpOpen = false;
    refreshStart();
  }
  storyReturnFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
  storyFrom = from || (atHome ? 'home' : paused ? 'pause' : duel && duel.phase === 'over' ? 'end' : 'fight');
  storyOpen = true;
  game.dataset.story = 'open';
  let k = key == null ? defaultStoryKey() : String(key);
  if (!(k === 'prologue' || k === 'ending' || /^(1[0-6]|[1-9])$/.test(k) || /^act-[1-4]$/.test(k))) k = defaultStoryKey();
  storyKey = k;
  if (!k.startsWith('act-') && storyAllowed(k)) markStoryRead(k);
  $('#story').hidden = false;
  storyRender();
  syncBackgroundInert();
  playUi('uiHelpOpen');
  const focusEl = $('#story-nav .on') || $('#story-close');
  if (focusEl && focusEl.focus) focusEl.focus({ preventScroll: true });
}
function closeStory() {
  if (!storyOpen) return;
  storyOpen = false;
  $('#story').hidden = true;
  game.dataset.story = 'closed';
  syncBackgroundInert();
  playUi('uiHelpClose');
  const wasHome = atHome;
  if (wasHome) refreshStart();
  else refreshStartStory();
  const overlayOpen = !$('#overlay').hidden;
  const osb = $('#overlay-story');
  const fallback = wasHome ? $('#start-story') : overlayOpen ? (osb && !osb.hidden ? osb : $('#go')) : $('#start-story');
  const rf = storyReturnFocus;
  const usable = rf && rf !== document.body && rf !== document.documentElement && rf.isConnected && !rf.closest('[inert]') && rf.focus;
  const target = usable ? rf : fallback;
  if (target && target.focus) target.focus({ preventScroll: true });
  storyReturnFocus = null;
}
function toggleStory() {
  if (storyOpen) {
    closeStory();
    return;
  }
  if (!loaded || !hasStory() || codexOpen || mapOpen) return;
  if (atHome) {
    openStory(defaultStoryKey(), 'home');
    return;
  }
  if (paused) {
    openStory(defaultStoryKey(), 'pause');
    return;
  }
  if (duel && duel.phase === 'over') {
    openStory(defaultStoryKey(), 'end');
    return;
  }
  if (duel && ['ready', 'fight', 'intro', 'awaken'].includes(duel.phase)) {
    togglePause();
    openStory(defaultStoryKey(), 'pause');
  }
}
function overlayStoryKey() {
  if (duel && duel.phase === 'over' && duel.winner === 0 && duel.encounter) {
    return duel.level === route.length - 1 ? 'ending' : String(duel.level + 1);
  }
  return defaultStoryKey();
}
// 开始页：标语 / 故事按钮 meta / 新角标 / 暂停·结算「故事」按钮文案
function refreshStartStory() {
  const btn = $('#start-story');
  if (!btn) return;
  const eb = $('#start-eyebrow');
  const osb = $('#overlay-story');
  if (!hasStory()) {
    btn.hidden = true;
    if (osb) osb.hidden = true;
    if (eb) {
      eb.textContent = '月下 · 刀光 · 生死一瞬';
      eb.classList.remove('ending');
    }
    return;
  }
  btn.hidden = false;
  const p = storyProgressNow();
  const ending = !!p.endingUnlocked;
  if (eb) {
    eb.textContent = ending ? STORY.endingTagline || '月落 · 刀锈 · 人终于可以活' : STORY.tagline || '月下 · 刀光 · 生死一瞬';
    eb.classList.toggle('ending', ending);
  }
  const meta = $('#start-story-meta');
  if (meta) meta.textContent = '已解锁 ' + (p.unlockedChapters || 0) + ' / 16' + (ending ? ' · 终章已解锁' : '');
  const nw = $('#start-story-new');
  const n = p.newCount || 0;
  if (nw) {
    nw.hidden = n <= 0;
    nw.textContent = n > 1 ? '新 ' + n : '新';
  }
  btn.classList.toggle('has-new', n > 0);
  btn.setAttribute(
    'aria-label',
    '故事 · 月落：已解锁 ' +
      (p.unlockedChapters || 0) +
      ' / 16' +
      (ending ? '，终章已解锁' : '') +
      (n > 0 ? '，有 ' + n + ' 篇未读' : ''),
  );
  if (osb) {
    const show = !!duel && !!duel.encounter && !duel.practice;
    osb.hidden = !show;
    if (show) {
      const end = duel.phase === 'over';
      const won = duel.winner === 0;
      const last = duel.level === route.length - 1;
      const isEnding = !!(end && won && last);
      osb.classList.toggle('story-ending', isEnding);
      osb.textContent = end ? (won ? (last ? '阅读终章 · 月落' : '阅读故事') : '故事') : '故事';
      osb.title = isEnding ? '阅读终章 · 月落（T）' : (end && won ? '阅读故事 · 第 ' + (duel.level + 1) + ' 章（T）' : '故事 · 月落（T）');
    }
  }
}
// 结算「夺武」叙事行 + 首次解锁提示（仅胜利且有 encounter；训练/失败不显示）
function resultStoryMarkup(levelIdx, won) {
  if (!won || levelIdx == null || levelIdx < 0 || !hasStory()) return '';
  const level = route[levelIdx];
  if (!level) return '';
  const bw = WEAPONS[level.weapon] || {};
  let html =
    '<br><span class="result-story-line">收下「<b class="rs-weapon">' +
    escHTML(bw.name || '兵器') +
    '</b>」· 替「<b class="rs-weapon">' +
    escHTML(level.name || '对手') +
    '</b>」签收了那一夜</span>';
  const ch = (typeof storyEntry === 'function' ? storyEntry(String(levelIdx + 1)) : null) || {};
  const title = ch.title || level.place + ' · ' + level.name + ' · ' + (bw.name || '');
  const chapterId = levelIdx + 1;
  const su = storyUnlock && storyUnlock.level === levelIdx ? storyUnlock : null;
  const first = su ? !!su.first : false;
  const endingFirst = su ? !!su.endingFirst : false;
  if (first) html += '<br><span class="result-story-new">新故事已解锁 · 第 ' + chapterId + ' 章〈' + escHTML(title) + '〉</span>';
  else html += '<br><span class="result-story-old">故事已解锁 · 第 ' + chapterId + ' 章〈' + escHTML(title) + '〉</span>';
  if (endingFirst) html += '<br><span class="result-story-new">终章「月落」已解锁</span>';
  else if (chapterId === route.length) html += '<br><span class="result-story-old">终章「月落」已可重读</span>';
  return html;
}

// 图鉴打开时，背景层全部 inert；关闭时按当前 atHome / mapOpen / overlay 恢复。
function syncBackgroundInert() {
  const overlayOpen = !$('#overlay').hidden;
  for (const sel of ['#start', '#overlay', '#map', '#arena', '#deck', '#touchpad']) {
    const el = $(sel);
    if (!el) continue;
    if (codexOpen || storyOpen) el.inert = true;
    else if (sel === '#start') el.inert = !atHome;
    else if (sel === '#map') el.inert = !mapOpen;
    else if (sel === '#overlay') el.inert = mapOpen || !overlayOpen;
    else el.inert = atHome || mapOpen || overlayOpen;
  }
  const storyEl = $('#story');
  if (storyEl) storyEl.inert = codexOpen;
  if (training.active) training.setSuspended(!!(codexOpen || storyOpen || mapOpen || paused || overlayOpen));
}
function openCodex(from = '') {
  if (!loaded || codexOpen || storyOpen) return;
  if (atHome && helpOpen) {
    helpOpen = false;
    refreshStart();
  }
  codexReturnFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
  codexOpen = true;
  codexTab = 'weapons';
  renderCodex();
  $('#codex').hidden = false;
  game.dataset.codex = 'open';
  syncBackgroundInert();
  playUi('uiHelpOpen');
  const body = $('#codex-body');
  if (body) body.scrollTop = 0;
  const focusEl = document.querySelector('#codex .codex-tab.on') || $('#codex-close');
  if (focusEl) focusEl.focus({ preventScroll: true });
}
function closeCodex() {
  if (!codexOpen) return;
  codexOpen = false;
  $('#codex').hidden = true;
  game.dataset.codex = 'closed';
  syncBackgroundInert();
  playUi('uiHelpClose');
  const overlayOpen = !$('#overlay').hidden;
  const fallback = atHome
    ? $('#start-codex')
    : mapOpen
      ? $('#chapters .current') || $('#map-codex')
      : overlayOpen
        ? $('#pause-codex') && !$('#pause-codex').hidden
          ? $('#pause-codex')
          : $('#go')
        : null;
  const target =
    codexReturnFocus && codexReturnFocus.isConnected && !codexReturnFocus.closest('[inert]') ? codexReturnFocus : fallback;
  if (target && target.focus) target.focus({ preventScroll: true });
  codexReturnFocus = null;
}
function toggleCodex() {
  if (storyOpen) return;
  if (codexOpen) {
    closeCodex();
    return;
  }
  if (atHome) {
    openCodex('home');
    return;
  }
  if (mapOpen) {
    openCodex('map');
    return;
  }
  if (paused) {
    openCodex('pause');
    return;
  }
  if (duel && duel.phase !== 'over' && ['ready', 'fight', 'intro', 'awaken'].includes(duel.phase)) {
    togglePause();
    openCodex('pause');
  }
}

// ——— 图鉴入口 / 关闭 / 标签（开始页、暂停、选关、H） ———
$('#start-codex').addEventListener('click', () => {
  helpOpen = false;
  refreshStart();
  openCodex('home');
});
$('#pause-codex').addEventListener('click', () => openCodex('pause'));
$('#map-codex').addEventListener('click', () => openCodex('map'));
// ——— v19：故事入口 / 关闭 / 切章 / 导航 / 遮罩 / 结算按钮 ———
$('#start-story').addEventListener('click', () => {
  helpOpen = false;
  refreshStart();
  openStory(defaultStoryKey(), 'home');
});
$('#overlay-story').addEventListener('click', () => {
  if (!hasStory()) return;
  openStory(overlayStoryKey(), paused ? 'pause' : 'end');
});
$('#story-close').addEventListener('click', closeStory);
$('#story-close-foot').addEventListener('click', closeStory);
$('#story-prev').addEventListener('click', () => storyStep(-1));
$('#story-next').addEventListener('click', () => storyStep(1));
$('#story').addEventListener('click', (e) => {
  if (e.target === $('#story')) closeStory();
});
$('#story-nav').addEventListener('click', (e) => {
  if (!storyOpen) return;
  const a = e.target && e.target.closest ? e.target.closest('[data-story-act]') : null;
  if (a) {
    const id = a.dataset.storyAct;
    storySelect(id === 'ending' ? 'ending' : 'act-' + id);
    return;
  }
  const b = e.target && e.target.closest ? e.target.closest('[data-story-key]') : null;
  if (b) storySelect(b.dataset.storyKey);
});
$('#story-reader').addEventListener('click', (e) => {
  if (!storyOpen) return;
  const b = e.target && e.target.closest ? e.target.closest('[data-story-reader-key]') : null;
  if (b) storySelect(b.dataset.storyReaderKey);
});
$('#story-reader').addEventListener('keydown', (e) => {
  if (e.target !== $('#story-reader')) return;
  if (e.code === 'ArrowRight') {
    e.preventDefault();
    e.stopPropagation();
    storyStep(1);
  } else if (e.code === 'ArrowLeft') {
    e.preventDefault();
    e.stopPropagation();
    storyStep(-1);
  }
});
$('#codex-close').addEventListener('click', closeCodex);
$('#codex-close-foot').addEventListener('click', closeCodex);
$('#codex').addEventListener('click', (e) => {
  if (e.target === $('#codex')) {
    closeCodex();
    return;
  }
  const tabBtn = e.target && e.target.closest ? e.target.closest('[data-codex-tab]') : null;
  if (tabBtn) setCodexTab(tabBtn.dataset.codexTab, true);
});
$('#go').addEventListener('click', () => {
  if (duel.practice) {
    playUi('uiResume');
    menuClose();
    return;
  }
  if (!testing && duel.phase === 'over' && duel.encounter && duel.winner === 0) {
    playUi('uiNext');
    selectLevel((duel.level + 1) % route.length);
  } else if (duel.phase === 'over') {
    rematch(); // 内部播 uiRetry（一次）
  } else {
    playUi('uiResume');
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
$('#restart').addEventListener('click', rematch);
$('#pause').addEventListener('click', togglePause);
$('#arena').addEventListener('click', begin);
// v18：药水 HUD 可点击/触摸（战斗中生效；键盘 Enter/Space 聚焦时同样触发）
{
  const potionEl = $('#potions');
  if (potionEl) {
    potionEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    potionEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      potionTap();
    });
    potionEl.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        potionTap();
      }
    });
  }
}
$('#home').addEventListener('click', goHome);
$('#homeMap').addEventListener('click', goHome);
$('#sound').addEventListener('click', toggleSound);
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
    homeMode=b.dataset.mode;if(homeMode==='campaign'||homeMode==='training')settings.mode=homeMode;
    saveSettings(storage, settings);
    startAudio();
    playUi('uiMode');
    refreshStart();
  }),
);
document.querySelectorAll('[data-diff]').forEach((b) =>
  b.addEventListener('click', () => {
    settings.difficulty = b.dataset.diff;
    saveSettings(storage, settings);
    startAudio();
    playUi('uiDiff');
    refreshStart();
  }),
);
$('#start-sound').addEventListener('click', toggleSound);
$('#start-go').addEventListener('click', () => {
  playUi('uiStart');
  startChosen();
});
$('#start-help').addEventListener('click', () => {
  helpOpen = !helpOpen;
  playUi(helpOpen ? 'uiHelpOpen' : 'uiHelpClose');
  refreshStart();
});
$('#start-help-close').addEventListener('click', () => {
  helpOpen = false;
  playUi('uiHelpClose');
  refreshStart();
});
// —— 双轨演武教学（新手教程 / 进阶教程） ——
$('#coach-track-basic')?.addEventListener('click', () => {
  if (!training.active || training.track === 'basic') return;
  training.switchTrack('basic', duel);
  phaseUI();
  playUi('uiMode');
});
$('#coach-track-advanced')?.addEventListener('click', () => {
  if (!training.active || training.track === 'advanced') return;
  training.switchTrack('advanced', duel);
  phaseUI();
  playUi('uiMode');
});
$('#coach-prev')?.addEventListener('click', () => {
  if (training.active) training.prev(duel);
  playUi('uiMode');
});
$('#coach-retry')?.addEventListener('click', () => {
  if (training.active) training.retry(duel);
  playUi('uiRetry');
});
$('#coach-skip').addEventListener('click', () => {
  if (training.active) training.skip(duel);
  playUi('uiSkip');
});
$('#coach-switch')?.addEventListener('click', () => {
  if (!training.active) return;
  training.switchTrack(training.track === 'basic' ? 'advanced' : 'basic', duel);
  phaseUI();
  playUi('uiMode');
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
  const code = e.code;
  const tagName = e.target && e.target.tagName;
  const typing = tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT' || !!(e.target && e.target.isContentEditable);
  // v19：故事打开时吞掉战斗/热键（T / Esc 关闭、←/→ 切章、Home/End 首尾；Tab 保留焦点；按钮 Enter/Space 保留）
  if (storyOpen) {
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    if (code === 'Escape' || code === 'KeyT') {
      e.preventDefault();
      closeStory();
      return;
    }
    if (code === 'Tab') return;
    if ((code === 'Enter' || code === 'Space') && e.target && e.target.tagName === 'BUTTON') return;
    if (code === 'ArrowLeft') {
      e.preventDefault();
      storyStep(-1);
      return;
    }
    if (code === 'ArrowRight') {
      e.preventDefault();
      storyStep(1);
      return;
    }
    if (code === 'Home') {
      e.preventDefault();
      storySelect('prologue');
      return;
    }
    if (code === 'End') {
      e.preventDefault();
      storySelect('ending');
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Space'].includes(code)) {
      e.preventDefault();
      const r = $('#story-reader');
      if (r) {
        if (code === 'ArrowDown' || code === 'Space') r.scrollTop += 96;
        else if (code === 'ArrowUp') r.scrollTop -= 96;
        else if (code === 'PageDown') r.scrollTop += r.clientHeight * 0.85;
        else if (code === 'PageUp') r.scrollTop -= r.clientHeight * 0.85;
      }
      return;
    }
    e.preventDefault();
    return;
  }
  // H：开始页 / 暂停 / 选关 / 战斗中（先暂停）/ 图鉴打开时切换；输入框内不抢键。
  if (!typing && !e.repeat && code === 'KeyH') {
    e.preventDefault();
    toggleCodex();
    return;
  }
  if (codexOpen) {
    if (!e.repeat && code === 'Escape') {
      e.preventDefault();
      closeCodex();
      return;
    }
    // 图鉴内允许键盘滚动；其它战斗键全部吞掉，避免泄漏到战斗。
    if (!typing && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(code)) {
      const body = $('#codex-body');
      if (body) {
        const page = body.clientHeight * 0.85;
        if (code === 'ArrowDown') body.scrollTop += 96;
        else if (code === 'ArrowUp') body.scrollTop -= 96;
        else if (code === 'PageDown') body.scrollTop += page;
        else if (code === 'PageUp') body.scrollTop -= page;
        else if (code === 'Home') body.scrollTop = 0;
        else if (code === 'End') body.scrollTop = body.scrollHeight;
        e.preventDefault();
      }
      return;
    }
    return;
  }
  // v19：T = 故事「月落」（开始页 / 暂停 / 结算 / 战斗中先暂停再开；图鉴或选关打开时不抢键）
  if (!typing && !e.repeat && code === 'KeyT') {
    e.preventDefault();
    if (!mapOpen) toggleStory();
    return;
  }
  if (atHome) {
    if(code==='Escape'&&helpOpen){helpOpen=false;refreshStart();return}
    if(!e.repeat&&!helpOpen&&homeMode==='trial'&&!typing&&['KeyQ','KeyE','ArrowLeft','ArrowRight'].includes(code)){
      e.preventDefault();$('#'+({KeyQ:'prev-arm',KeyE:'next-arm',ArrowLeft:'prev-enemy',ArrowRight:'next-enemy'})[code]).click();return;
    }
    if(!e.repeat&&code==='Enter'&&!helpOpen&&!typing&&tagName!=='BUTTON'){e.preventDefault();startChosen();return}
    // 开始页也支持 M 声音 / F 全屏；两者都要有 UI 音效。
    if (!e.repeat && code === 'KeyM') {
      e.preventDefault();
      toggleSound();
    } else if (!e.repeat && code === 'KeyF') {
      e.preventDefault();
      toggleFull();
    }
    return;
  }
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
    toggleSound();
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
  // v18：R = 药水（仅战斗中；不走 actionFor，避免 ready 时误触发 begin；暂停/结算时的 R 在上方已处理为 rematch）
  if (code === 'KeyR') {
    e.preventDefault();
    potionTap();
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
  if (loaded && !codexOpen && !paused && !mapOpen && !storyOpen && !atHome && ['fight', 'intro', 'awaken'].includes(duel.phase))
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
  if(loaded && duel&&!atHome){syncPotions();mindHUD()}
  if(loaded&&atHome&&!helpOpen&&!storyOpen&&!codexOpen&&now-vistaTime>=40){if(!lowMotion)paintVista(Math.min(.065,(now-vistaTime)/1000));vistaTime=now}
  if (!codexOpen && !paused && !mapOpen && !storyOpen && !atHome && duel.phase !== 'over') {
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
      if (training.active) training.tick(dt, duel, held);
      stage.update(dt * (duel.slow > 0 ? 0.4 : 1), duel);
      stage.draw(duel);
      if (duel.phase === 'fight' && !duel.practice) sound.music(musicTier());
    }
  }
  requestAnimationFrame(frame);
}
async function boot() {
  try {
    stage = new Stage();
    await stage.load();
    duel = new Duel(onEvent, journey.selected, settings.difficulty, { bossFeel: true, v12: true, seals: activeSeals });
    duel.setWeapon(journey.weapon);
    stage.enter(duel);
    initTrial();
    loaded = true;
    phaseUI();
    refreshWeapons();
    stage.draw(duel);
    $('#loading').hidden = true;
    $('#arena').inert = $('#deck').inert = $('#touchpad').inert = true;
    refreshStart();
    if (sound.theme) sound.theme('menu');
    updateBgmStatus();
    setTimeout(checkBuildVersion, 900);
    requestAnimationFrame(frame);
  } catch (err) {
    console.error(err);
    $('#loading').hidden = true;
    loaded=false;const go = $('#start-go');
    if (go) {
      go.textContent = '加载失败，请刷新重试';
      go.disabled = true;
    }
  }
}
boot();
