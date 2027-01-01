// 「刃月 · 月下对决」 — audio.
// BGM: 8-bit / NES-style chiptune soundtrack, 100% synthesized: 2 pulse voices (12.5/25/50%), triangle bass, noise
//      drum kit, arpeggios + look-ahead WebAudio step sequencer (unchanged in v10).
// SFX: v10 sample bank (252 original DSP cues, assets/sfx/*.wav + sfx-bank.js). Loader order: window.SFX_BANK ->
//      sfx-bank.js -> index.json + per-key WAV -> legacy 8-bit `_sfxSynth()` fallback. Event rules & key list are
//      implemented in `_sfxPlan()`; the old 8-bit switch lives on as `_sfxSynth()`.
// API: new Soundtrack(); .muted; unlock(); toggle(); music(0|1|2|3|4|5); theme('menu'|'training'|'win'|'lose'|null|'none');
//      sfx(name, unit, data). Load state: sfxReady (hot keys), sfxAllReady (all 252), sfxError, sfxTotal, sfxLoaded,
//      sfxKeyErrors, _sfxBuffers; debug helpers: sfxForceFallback, sfxLegacyBlip, _sfxStopAll().
//      Battle tiers: 0 field, 1 tense, 2 final, 3 late field (三途川), 4 late tense (黑铁血枫),
//      5 late final (九幽高天); <=0 -> 0, >=5 -> 5. All themes/melodies/SFX are original.
//      Debug: mode, tier, themeName, trackId, pos, loops, steps, scheduled, allScheduled, finishedAt, debug.
//      Tracks: note[:steps] 16/bar; kit 16 chars; R[] reused bars.
// R[] = repeated bars shared by the tracks below.
const R = ["x.h.s.h.x.hks.h.","x.hhs.h.x.hks.hh","x.hhs.h.x.hhs.h.","x.h.s.h.x.h.s.h.","Ab3 Eb4 Ab4 C5 Eb4 Ab4 C5 Eb4 Ab3 Eb4 Ab4 C5 Eb4 Ab4 C5 Eb4","Eb4 Bb4 Eb5 G5 Bb4 Eb5 G5 Bb4 Eb4 Bb4 Eb5 G5 Bb4 Eb5 G5 Bb4","Bb3 F4 Bb4 D5 F4 Bb4 D5 F4 Bb3 F4 Bb4 D5 F4 Bb4 D5 F4","A3 E4 A4 C#5 E4 A4 C#5 E4 A3 E4 A4 C#5 E4 A4 C#5 E4","C4 G4 C5 Eb5 G4 C5 Eb5 G4 C4 G4 C5 Eb5 G4 C5 Eb5 G4","w.hhs.h.x.hks.hh","D4:2 A4:2 D5:2 F#5:2 A4:2 D5:2 F#5:2 A4:2","w.hhs.h.x.hhs.h.","x.h.s.h.k.tttsss","D2:2 D3:2 D2:2 A2:2 D2:2 D3:2 A2:2 D3:2","Eb2:2 Eb3:2 Eb2:2 Bb2:2 Eb2:2 Eb3:2 Bb2 G2 Bb2 G2","G2:2 r G3:2 r D3:2 G2:2 r G3:2 D3:2 B2","G3:2 D4:2 G4:2 B4:2 D4:2 G4:2 B4:2 D4:2","x.h.s.h.k.t.ttss","x.h.s.h.x.hks.hk","B3 F#4 B4 D#5 F#4 B4 D#5 F#4 B3 F#4 B4 D#5 F#4 B4 D#5 F#4","Bb2:2 Bb3:2 Bb2:2 F2:2 Bb2:2 Bb3:2 F2 D3 F2 D3","C#4 G#4 C#5 E5 G#4 C#5 E5 G#4 C#4 G#4 C#5 E5 G#4 C#5 E5 G#4","C2:2 C3:2 C2:2 G2:2 C2:2 C3:2 G2:2 E3:2","D2:2 D2:2 D3:2 A2:2 D2:2 D2:2 D3:2 C3:2","D4 A4 D5 F#5 A4 D5 F#5 A4 D4 A4 D5 F#5 A4 D5 F#5 A4","D4 A4 D5 F5 A4 D5 F5 A4 D4 A4 D5 F5 A4 D5 F5 A4","E2:2 E3:2 E2:2 B2:2 E2:2 E3:2 B2:2 D3:2","k.h.b.h.k.h.b.h.","w.h.s.h.x.hks.h.","A2:2 A3:2 A2:2 E2:2 A2:2 A3:2 E2 C#3 E2 C#3","A2:2 E2:2 A2:2 C#3:2 E2:2 A2:2 G2:2 C#3:2","A3 E4 A4 C#5 E4 A4 C#5 E4 A3 E4 A4 C#5 E4 A4 C#5 G4","Ab2:2 Ab3:2 Ab2:2 Eb2:2 Ab2:2 Ab3:2 Eb3 C3 Eb3 C3","B2:2 B3:2 B2:2 F#2:2 B2:2 B3:2 F#2 D#3 F#2 D#3","C4:2 G4:2 C5:2 E5:2 G4:2 C5:2 E5:2 G4:2","D2:2 D3:2 D2:2 A2:2 D2:2 D3:2 A2:2 F#3:2","Db4 Ab4 Db5 F5 Ab4 Db5 F5 Ab4 Db4 Ab4 Db5 F5 Ab4 Db5 F5 Ab4","E3 B3 E4 G#4 B3 E4 G#4 B3 E3 B3 E4 G#4 B3 E4 G#4 B3","Eb2:2 Eb3:2 Eb2:2 Bb2:2 Eb2:2 Eb3:2 Bb2:2 G2:2","G2:2 G3:2 G2:2 D3:2 G2:2 G3:2 D3:2 B2:2","k.hhb.h.k.hhb.h.","x.b.s.h.x.bks.h.","x.h.s.h.x.hhs.h.","Bb2:2 Bb2:2 Bb3:2 F2:2 Bb2:2 Bb2:2 F2:2 D3:2","Bb3 F4 Bb4 Db5 F4 Bb4 Db5 F4 Bb3 F4 Bb4 Db5 F4 Bb4 Db5 F4","C#2:2 C#3:2 C#2:2 G#2:2 C#2:2 C#3:2 G#2 E3 G#2 E3","C2:2 C3:2 C2:2 G2:2 C2:2 C3:2 Bb2 G2 Bb2 G2","C2:2 C3:2 C2:2 G2:2 C2:2 C3:2 Bb2:2 G2:2","C4 G4 C5 E5 G4 C5 E5 G4 C4 G4 C5 E5 G4 Bb4 E5 G4","C4 G4 C5 E5 G4 C5 E5 G4 C4 G4 C5 E5 G4 C5 E5 G4","D3:2 r A2:2 r F#3:2 D3:2 r A2:2 F#3:2 A2","D4 A4 D5 F#5 A4 D5 F#5 A4 D4 A4 D5 F#5 A4 C5 F#5 A4","E2:2 E3:2 E2:2 B2:2 E2:2 E3:2 B2 G#2 B2 G#2","E2:2 r E3:2 r B2:2 E2:2 r E3:2 B2:2 G2","E3:2 B3:2 E4:2 G4:2 B3:2 E4:2 G4:2 B3:2","E4:2 B4:2 E5:2 G5:2 B4:2 E5:2 G5:2 B4:2","F2:2 F3:2 F2:2 C3:2 F2:2 F3:2 C3:2 Ab2:2","G#3 D#4 G#4 C5 D#4 G#4 C5 D#4 G#3 D#4 G#4 C5 D#4 F#4 C5 D#4","G3 D4 G4 B4 D4 F4 B4 D4 G3 D4 G4 B4 D4 F4 B4 D4","w.h.s.h.k.tttsss","A2:2 A3:2 A2:2 E2:2 A2:2 A3:2 E2:2 C#3:2","A2:2 E2:2 A2:2 E2:2 A2:2 C#3:2 E2:2 G2:2","Ab2:2 Ab3:2 Ab2:2 Eb2:2 Ab2:2 Ab3:2 Eb2 C3 Eb2 C3","Ab2:2 Ab3:2 Ab2:2 Eb2:2 Ab2:2 Ab3:2 Eb2:2 C3:2","Ab2:2 Ab3:2 Ab2:2 Eb2:2 Ab2:2 Ab3:2 Eb3:2 C3:2","B2:2 B3:2 B2:2 F#2:2 B2:2 B3:2 F#2:2 D3:2","B4 F#4 B4 D5 F#4 B4 D5 F#4 B4 F#4 B4 D5 F#4 B4 D5 F#4","B5:4 A5:2 G5:2 F#5:2 E5:2 D5:4","Bb2:2 Bb3:2 Bb2:2 F2:2 Bb2:2 Bb3:2 F2 Db3 F2 Db3","Bb4:2 D5:2 F5:2 G5:2 A5:2 G5:2 F5:2 D5:2","Bb5:2 G5:2 Eb5:2 G5:2 Bb5:2 C6:2 Bb5:2 G5:2","Bb5:4 G5:2 Eb5:2 G5:2 Bb5:2 C6:2 Bb5:2","C#2:2 C#3:2 C#2:2 G#2:2 C#2:2 C#3:2 G#2:2 E3:2","C2:2 C3:2 C2:2 G2:2 C2:2 C3:2 G2 E2 G2 Bb2","C2:2 C3:2 C2:2 G2:2 C2:2 C3:2 G2 Eb2 G2 Eb2","C3:2 r G3:2 r E3:2 C3:2 r G2:2 E3:2 G2","C5:2 C5 Eb5:2 G5:3 F5:2 Eb5:2 D5:2 C5:2","D2:2 D3:2 D2:2 A2:2 D2:2 D3:2 A2:2 C3:2","D5:2 D5 F5:2 E5 D5:2 D5:2 A4:2 C#5:2 D5:2","D6:4 B5:2 G5:2 F5:2 D5:2 B4:2 G4:2","Db2:2 Db3:2 Db2:2 Ab2:2 Db2:2 Db3:2 Ab2 F2 Ab2 F2","Db2:2 Db3:2 Db2:2 Ab2:2 Db2:2 Db3:2 Ab2:2 F2:2","E4 B4 E5 G5 B4 E5 G5 B4 E4 B4 E5 G5 B4 E5 G5 B4","F#5:2 B5:2 D#5:2 F#5:2 B5:2 C#6:2 B5:2 F#5:2","F4 C5 F5 Ab5 C5 F5 Ab5 C5 F4 C5 F5 Ab5 C5 F5 Ab5 C5","G#2:2 G#3:2 G#2:2 D#3:2 G#2:2 G#3:2 C3 D#3 C3 G#2","G2:2 G2:2 G3:2 D3:2 G2:2 G2:2 D3:2 Bb2:2","G2:2 G3:2 G2:2 D3:2 G2:2 G3:2 D3:2 Bb2:2","G2:2 G3:2 G2:2 D3:2 G2:2 G3:2 F3 B2 D3 B2","G3 D4 G4 Bb4 D4 G4 Bb4 D4 G3 D4 G4 Bb4 D4 G4 Bb4 D4","G4 D5 G5 B5 D5 G5 B5 D5 G4 D5 G5 B5 D5 G5 B5 D5","G4 D5 G5 Bb5 D5 G5 Bb5 D5 G4 D5 G5 Bb5 D5 G5 Bb5 D5","G4:2 D5:2 G5:2 B5:2 F#4:2 A4:2 D5:2 F#5:2","k.h.b.h.k.hhb.h.","k.h.b.h.k.hkb.h.","x.b.s.h.x.b.s.hk","x.h.s.h.k.t.tsss","x.h.s.h.x.h.s.hk"];

const TRACKS = {

menu: {
name: "月下启程 · Moonlit Departure",
bpm: 126, loop: true, order: ["A","B"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 7, mix: {"lead":0.24,"harm":0.075,"bass":0.33,"kit":0.82},
sections: {

A: {
lead: ["A4:2 D5:2 F#5:2 A5:2 B5:2 A5:2 F#5:4",R[67],"E5:2 F#5:2 A5:4 F#5:2 E5:2 D5:2 F#5:2","E5:4 C#5:2 E5:2 A5:4 G5:2 E5:2","D5:2 F#5:2 A5:2 D6:2 C#6:2 A5:2 F#5:4","B5:4 A5:2 G5:2 F#5:4 A5:2 B5:2","C#5:2 E5:2 A5:2 C#6:2 B5:2 A5:2 E5:4","D6:4 A5:2 F#5:2 D5:4 r:4"].join('|'),
harm: [R[10],R[92],"B3:2 F#4:2 B4:2 D5:2 D4:2 A4:2 D5:2 F#5:2","A3:2 E4:2 A4:2 C#5:2 E4:2 G4:2 C#5:2 E4:2",R[10],R[92],"A3:2 E4:2 A4:2 C#5:2 E4:2 A4:2 C#5:2 E4:2","D4:2 A4:2 D5:2 F#5:2 A4:2 D5:2 F#5:2 D5:2"].join('|'),
bass: [R[13],"G2:2 G3:2 G2:2 D3:2 D2:2 D3:2 D2:2 A2:2","B2:2 F#2:2 B2:2 D3:2 D2:2 A2:2 D2:2 D3:2",R[61],R[13],"G2:2 G3:2 G2:2 D3:2 F#2:2 F#3:2 A2:2 D3:2","A2:2 A3:2 A2:2 E2:2 A2:2 A3:2 E2:2 G2:2",R[13]].join('|'),
kit: [R[0],R[3],R[0],"x.h.s.h.x.h.s.x.",R[0],R[3],R[0],R[17]].join('|'),
},

B: {
lead: `F#5:2 B5:2 D6:4 C#6:2 B5:2 A5:2 F#5:2|
B5:4 D6:2 B5:2 A5:2 G5:4 D5:2|
F#5:2 A5:2 D6:4 C#6:2 A5:2 F#5:2 A5:2|
E5:2 A5:2 C#6:4 B5:2 A5:2 G5:2 E5:2|
F#5:2 B5:2 D6:4 E6:2 D6:2 C#6:2 B5:2|
D6:4 B5:2 D6:2 E6:2 D6:2 B5:4|
A5:2 C#6:2 E6:4 D6:2 C#6:2 B5:2 A5:2|
G5:2 F#5:2 E5:2 D5:2 A4:2 D5:2 F#5:2 A5:2`,
harm: [R[66],R[90],R[24],R[7],R[66],R[90],R[7],R[24]].join('|'),
bass: [R[65],R[39],R[13],R[61],R[65],R[39],"A2:2 E2:2 A2:2 C#3:2 E2:2 A2:2 E2:2 G2:2",R[13]].join('|'),
kit: [R[28],R[3],R[0],R[3],R[28],R[3],R[0],R[17]].join('|'),
},
},
},

training: {
name: "竹影小试 · Bamboo Grove Practice",
bpm: 116, loop: true, order: ["A","B"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 6, mix: {"lead":0.22,"harm":0.08,"bass":0.31,"kit":0.72},
sections: {

A: {
lead: `D5:2 B4:2 G4:2 B4:2 D5:2 E5:2 D5:2 B4:2|
C5:2 E5:2 G5:2 E5:2 D5:2 B4:2 G4:4|
D5:2 B4:2 G4:2 B4:2 D5:2 G5:2 F#5:2 E5:2|
D5:4 A4:2 D5:2 F#5:4 E5:2 D5:2|
B4:2 D5:2 G5:2 D5:2 B4:2 D5:2 G5:2 A5:2|
B4:2 E5:2 G5:2 E5:2 B4:2 E5:2 G5:2 F#5:2|
E5:2 G5:2 E5:2 C5:2 D5:2 F#5:2 A5:2 F#5:2|
G5:4 D5:2 B4:2 G4:4 r:4`,
harm: [R[16],"C4:2 G4:2 C5:2 E5:2 G3:2 D4:2 G4:2 B4:2",R[16],R[10],R[16],R[54],"C4:2 G4:2 C5:2 E5:2 D4:2 A4:2 D5:2 F#5:2",R[16]].join('|'),
bass: [R[15],"C3:2 r G3:2 r E3:2 G2:2 r G3:2 D3:2 B2",R[15],R[50],R[15],R[53],"C3:2 r G3:2 r E3:2 D3:2 r A2:2 F#3:2 A2",R[15]].join('|'),
kit: [R[27],R[27],R[94],R[27],R[27],R[94],R[27],"k.h.b.h.k.h.b.bb"].join('|'),
},

B: {
lead: `E5:2 B4:2 E5:2 G5:2 F#5:2 E5:2 D5:2 E5:2|
E5:2 C5:2 E5:2 G5:2 E5:2 D5:2 C5:2 D5:2|
D5:2 B4:2 D5:2 G5:2 A5:2 G5:2 F#5:2 D5:2|
D5:2 F#5:2 A5:2 F#5:2 E5:2 D5:2 A4:4|
G5:2 E5:2 B4:2 E5:2 G5:2 A5:2 G5:2 E5:2|
G5:2 E5:2 C5:2 E5:2 G5:2 E5:2 D5:2 C5:2|
A5:2 F#5:2 D5:2 F#5:2 A5:2 B5:2 A5:2 F#5:2|
G5:2 F#5:2 E5:2 D5:2 B4:2 D5:2 G5:4`,
harm: [R[54],R[34],R[16],R[10],R[54],R[34],R[10],R[16]].join('|'),
bass: [R[53],R[75],R[15],R[50],R[53],R[75],R[50],R[15]].join('|'),
kit: [R[40],R[93],R[40],"k.h.b.h.k.h.b.hb",R[40],R[93],R[40],"k.h.b.h.k.h.bbh."].join('|'),
},
},
},

field: {
name: "月下对决 · 荒原 · Moonlit Duel: Wilds",
bpm: 148, loop: true, order: ["A","B"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 7, mix: {"lead":0.23,"harm":0.075,"bass":0.34,"kit":0.9},
sections: {

A: {
lead: `E5:4 B4:2 E5:2 G5:4 F#5:2 E5:2|
G5:4 E5:2 C5:2 D5:2 E5:2 G5:4|
A5:4 G5:2 D5:2 E5:2 F#5:2 G5:4|
F#5:4 A5:2 F#5:2 E5:2 D5:2 E5:2 F#5:2|
E5:4 B4:2 E5:2 G5:4 A5:2 B5:2|
C6:4 B5:2 G5:2 A5:2 G5:2 E5:2 D5:2|
D5:2 F#5:2 A5:2 F#5:2 G5:2 A5:2 B5:2 A5:2|
G5:2 F#5:2 E5:2 B4:2 E5:4 r:4`,
harm: [R[55],R[34],"G4:2 B4:2 D5:2 G5:2 B4:2 D5:2 G5:2 B4:2",R[10],R[55],R[34],R[10],R[55]].join('|'),
bass: [R[26],R[22],R[39],R[35],R[26],R[22],R[35],R[26]].join('|'),
kit: [R[0],R[3],R[0],R[3],R[0],R[3],R[0],R[17]].join('|'),
},

B: {
lead: `E5:2 G5:2 C6:4 B5:2 A5:2 G5:2 E5:2|
A5:4 F#5:2 A5:2 D6:4 C6:2 A5:2|
B5:4 G5:2 E5:2 G5:2 A5:2 B5:4|
B5:4 A5:2 G5:2 D5:2 G5:2 A5:2 B5:2|
C6:4 B5:2 A5:2 G5:4 E5:2 G5:2|
A5:4 B5:2 A5:2 F#5:4 A5:2 D6:2|
E5:2 G5:2 B5:4 A5:2 G5:2 E5:2 D5:2|
F#5:4 D#5:2 F#5:2 B5:4 A5:2 F#5:2`,
harm: [R[49],R[24],R[82],"G4 B4 D5 G5 B4 D5 G5 B4 G4 B4 D5 G5 B4 D5 G5 B4",R[49],R[24],R[82],"B3 F#4 B4 D#5 F#4 B4 D#5 A4 B3 F#4 B4 D#5 F#4 B4 D#5 F#4"].join('|'),
bass: [R[22],R[35],R[26],R[39],R[22],R[35],R[26],"B2:2 F#2:2 B2:2 D#3:2 B2:2 F#2:2 B2:2 D#3:2"].join('|'),
kit: [R[28],R[3],R[0],R[3],R[28],R[3],"x.h.s.o.x.hks.h.",R[17]].join('|'),
},
},
},

tense: {
name: "刀锋迫近 · Closing Blades",
bpm: 160, loop: true, order: ["A","B"],
leadDuty: 0.125, harmDuty: 0.125, vibrato: 0, mix: {"lead":0.255,"harm":0.06,"bass":0.35,"kit":0.9},
sections: {

A: {
lead: [R[78],"Bb4:2 D5:2 F5:2 G5:2 F5:2 E5:2 D5:2 Bb4:2","A4:2 C5:2 F5:2 E5:2 D5:2 C5:2 A4:2 C5:2","G4:2 C5:2 E5:2 D5:2 C5:2 Bb4:2 G4:4",R[78],R[69],"G4:2 Bb4:2 D5:2 C5:2 Bb4:2 A4:2 G4:2 A4:2","A4:2 C#5:2 E5:2 G5:2 E5:2 D5:2 C#5:4"].join('|'),
harm: [R[25],R[6],"F3 C4 F4 A4 C4 F4 A4 C4 F3 C4 F4 A4 C4 F4 A4 C4",R[49],R[25],R[6],R[89],R[31]].join('|'),
bass: [R[23],R[43],"F2:2 F2:2 F3:2 C3:2 F2:2 F2:2 C3:2 A2:2",R[22],R[23],R[43],R[86],R[30]].join('|'),
kit: [R[0],R[97],R[0],R[17],R[0],R[97],R[0],R[12]].join('|'),
},

B: {
lead: ["D5 F5 A5:2 G5 F5 E5:2 D5 F5 A5:2 C#5:2 D5:2","E5:2 C#5:2 A4:2 C#5:2 E5:2 G5:2 A5:4","A5:2 F5:2 D5 F5 A5:2 G5 F5 E5:2 C#5:2 D5:2",R[69],"G5:4 D5:2 Bb4:2 D5:2 G5:2 F5:2 D5:2","A5:4 G5:2 E5:2 C#5:4 E5:2 A5:2","D5 F5 A5 G5 F5 E5 D5:2 A4:2 C#5:2 D5:4","A4 C#5 E5 G5 A5:2 G5:2 E5:2 C#5:2 A4:4"].join('|'),
harm: [R[25],R[31],R[25],R[6],R[89],R[31],R[25],R[31]].join('|'),
bass: [R[23],R[30],R[23],R[43],R[86],R[30],R[23],R[30]].join('|'),
kit: [R[11],R[2],R[1],R[42],R[11],R[2],R[1],"x.h.s.h.k.ttssss"].join('|'),
},
},
},

final: {
name: "赤月终焉 · Crimson Moon Finale",
bpm: 176, loop: true, order: ["A","B","C"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 8, mix: {"lead":0.24,"harm":0.07,"bass":0.35,"kit":0.95},
sections: {

A: {
lead: [R[76],"Ab4:2 C5:2 Eb5:4 D5:2 C5:2 Bb4:2 Ab4:2","G4:2 Bb4:2 Eb5:4 D5:2 C5:2 Bb4:2 G4:2","F4:2 Bb4:2 D5:4 C5:2 Bb4:2 Ab4:2 F4:2",R[76],"Ab4:2 C5:2 Eb5:4 G5:2 F5:2 Eb5:2 C5:2","F4:2 Ab4:2 C5:4 Eb5:2 D5:2 C5:2 Ab4:2","G4:2 B4:2 D5:4 F5:4 D5:2 B4:2"].join('|'),
harm: [R[8],R[4],R[5],R[6],R[8],R[4],"F3 C4 F4 Ab4 C4 F4 Ab4 C4 F3 C4 F4 Ab4 C4 F4 Ab4 C4",R[58]].join('|'),
bass: [R[47],R[64],R[38],"Bb2:2 Bb3:2 Bb2:2 F2:2 Bb2:2 Bb3:2 F2:2 D3:2",R[47],R[64],R[56],"G2:2 G3:2 G2:2 D3:2 G2:2 G3:2 F3:2 B2:2"].join('|'),
kit: [R[0],R[18],R[0],R[17],R[0],R[18],R[0],R[12]].join('|'),
},

B: {
lead: ["Eb5:2 G5:2 Bb5:4 C6:2 Bb5:2 G5:2 Eb5:2","F5:2 Bb5:2 D6:4 C6:2 Bb5:2 G5:2 F5:2","Eb5:2 G5:2 C6:4 Bb5:2 G5:2 Eb5:2 C5:2","Ab4:2 C5:2 Eb5:4 F5:2 Eb5:2 C5:2 Ab4:2",R[71],"Bb5:4 F5:2 D5:2 F5:2 Bb5:2 C6:2 Bb5:2","C6:4 Ab5:2 Eb5:2 Ab5:2 C6:2 Bb5:2 Ab5:2",R[79]].join('|'),
harm: [R[5],R[6],R[8],R[4],R[5],R[6],R[4],R[58]].join('|'),
bass: [R[14],R[20],R[46],R[32],R[14],R[20],R[32],R[88]].join('|'),
kit: [R[11],R[2],R[1],"x.h.s.h.x.hhs.o.",R[11],R[2],R[1],R[12]].join('|'),
},

C: {
lead: ["G5:2 C6:4 Bb5:2 G5:2 Eb5:2 G5:4","Ab5:4 G5:2 Eb5:2 C5:2 Eb5:2 G5:4",R[71],"F5:2 Bb5:2 D6:4 C6:2 A5:2 F5:2 D5:2","G5:2 C6:4 Bb5:2 G5:2 Eb5:2 G5:2 Bb5:2","C6:4 Ab5:2 Eb5:2 C5:2 Eb5:2 Ab5:4","D6:4 Bb5:2 F5:2 D5:2 F5:2 Bb5:2 D6:2",R[79]].join('|'),
harm: [R[8],R[4],R[5],R[6],R[8],R[4],R[6],R[58]].join('|'),
bass: [R[46],R[32],R[14],R[20],R[46],R[32],R[20],R[88]].join('|'),
kit: [R[11],R[1],R[2],R[0],R[11],R[1],R[2],R[59]].join('|'),
},
},
},

sanzu: {
name: "三途川 · 彼岸行",
bpm: 168, loop: true, order: ["A","B"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 7, mix: {"lead":0.24,"harm":0.07,"bass":0.34,"kit":0.88},
sections: {

A: {
lead: `F5:2 Ab5:2 C6:2 Bb5:2 Ab5:2 G5:2 F5:4|
Ab5:2 F5:2 Db5:2 F5:2 Ab5:2 C6:2 Bb5:2 Ab5:2|
G5:2 Ab5:2 C6:2 Ab5:2 G5:2 F5:2 Eb5:2 F5:2|
Eb5:2 G5:2 Bb5:2 G5:2 F5:2 Eb5:2 C5:2 Eb5:2|
C6:2 Ab5:2 F5:2 Ab5:2 C6:2 Bb5:2 Ab5:2 G5:2|
Db5:2 F5:2 Ab5:2 C6:2 Bb5:2 Ab5:2 F5:4|
Bb4:2 Db5:2 F5:2 Ab5:2 G5:2 F5:2 Db5:2 F5:2|
C5:2 E5:2 G5:2 Bb5:2 C6:2 Bb5:2 G5:2 E5:2`,
harm: [R[84],R[36],R[4],R[5],R[84],R[36],R[44],R[48]].join('|'),
bass: [R[56],R[81],R[63],R[38],R[56],R[81],"Bb2:2 Bb3:2 Bb2:2 F2:2 Bb2:2 Bb3:2 F2:2 Db3:2",R[47]].join('|'),
kit: [R[41],R[95],R[41],"x.b.s.h.x.b.s.h.",R[41],R[95],R[41],"x.b.s.h.k.bkts.s"].join('|'),
},

B: {
lead: ["F5:2 Bb5:2 Db6:2 C6:2 Bb5:2 Ab5:2 F5:2 Ab5:2","Ab5:2 F5:2 Db5:2 F5:2 Ab5:2 C6:2 Bb5:2 C6:2","C6:2 Bb5:2 Ab5:2 G5:2 Ab5:2 C6:2 Ab5:2 G5:2",R[70],"Bb5:2 Ab5:2 F5:2 Ab5:2 Bb5:2 C6:2 Bb5:2 Ab5:2","Ab5:2 C6:2 Db6:2 C6:2 Ab5:2 F5:2 Ab5:2 C6:2","G5:2 Bb5:2 C6:2 Bb5:2 G5:2 F5:2 E5:2 G5:2","C6:2 Bb5:2 G5:2 E5:2 G5:2 Bb5:2 E5:4"].join('|'),
harm: [R[44],R[36],R[4],R[5],R[44],R[36],R[48],R[48]].join('|'),
bass: [R[68],R[80],R[62],R[14],R[68],R[80],R[73],R[73]].join('|'),
kit: [R[9],R[2],R[1],R[42],R[9],R[2],R[1],R[12]].join('|'),
},
},
},

kurogane: {
name: "黑铁血枫 · 鬼哭",
bpm: 178, loop: true, order: ["A","B"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 6, mix: {"lead":0.23,"harm":0.065,"bass":0.36,"kit":0.96},
sections: {

A: {
lead: `G5:2 G5:2 D5:2 G5:2 Bb5:2 A5:2 G5:2 F5:2|
Eb5:2 G5:2 Bb5:2 A5:2 G5:2 Eb5:2 F5:2 Eb5:2|
C5:2 Eb5:2 G5:2 F5:2 Eb5:2 D5:2 C5:2 D5:2|
D5:2 F#5:2 A5:2 C6:2 A5:2 F#5:2 D5:2 F#5:2|
G5:2 G5:2 D5:2 G5:2 Bb5:2 C6:2 Bb5:2 A5:2|
G5:2 Bb5:2 G5:2 Eb5:2 F5:2 G5:2 Bb5:2 A5:2|
Ab5:2 C6:2 Ab5:2 Eb5:2 F5:2 Ab5:2 C6:2 Ab5:2|
D5:2 F#5:2 A5:2 C6:2 A5:2 F#5:2 D5:4`,
harm: [R[91],R[5],R[8],R[51],R[91],R[5],R[4],R[51]].join('|'),
bass: [R[87],R[38],"C2:2 C3:2 C2:2 G2:2 C2:2 C3:2 G2:2 Eb2:2",R[77],R[87],R[38],R[63],R[77]].join('|'),
kit: [R[0],R[18],R[0],R[96],R[0],R[18],R[0],R[12]].join('|'),
},

B: {
lead: ["C5:2 Eb5:2 G5:2 C6:2 Bb5:2 G5:2 Eb5:2 G5:2",R[70],"Bb5:2 F5:2 D5:2 F5:2 Bb5:2 C6:2 Bb5:2 A5:2","A5:2 C6:2 A5:2 F5:2 G5:2 A5:2 C6:2 A5:2","G5:2 C6:2 Bb5:2 G5:2 Eb5:2 G5:2 C6:2 Bb5:2","Bb5:2 G5:2 Eb5:2 Bb5:2 C6:2 Bb5:2 G5:2 F5:2","C6:2 Ab5:2 Eb5:2 Ab5:2 C6:2 Bb5:2 Ab5:2 G5:2","F#5:2 A5:2 D6:2 C6:2 A5:2 F#5:2 D5:2 F#5:2"].join('|'),
harm: [R[8],R[5],R[6],"F4 C5 F5 A5 C5 F5 A5 C5 F4 C5 F5 A5 C5 F5 A5 C5",R[8],R[5],R[4],R[51]].join('|'),
bass: [R[74],R[14],R[20],"F2:2 F3:2 F2:2 C3:2 F2:2 F3:2 C3 A2 C3 A2",R[74],R[14],R[62],"D2:2 D3:2 D2:2 A2:2 D2:2 D3:2 A2 C3 A2 C3"].join('|'),
kit: [R[9],R[2],R[1],R[42],R[9],R[2],R[1],R[59]].join('|'),
},
},
},

kyuyu: {
name: "九幽高天 · 终焉",
bpm: 192, loop: true, order: ["A","B","C"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 8, mix: {"lead":0.24,"harm":0.07,"bass":0.35,"kit":0.95},
sections: {

A: {
lead: `C#5:2 E5:2 G#5:2 F#5:2 E5:2 D#5:2 C#5:4|
E5:2 C#5:2 A4:2 C#5:2 E5:2 G#5:2 F#5:2 E5:2|
G#5:2 E5:2 B4:2 E5:2 G#5:2 A5:2 G#5:2 F#5:2|
F#5:2 D#5:2 B4:2 D#5:2 F#5:2 G#5:2 F#5:2 D#5:2|
C#5:2 E5:2 G#5:2 A5:2 G#5:2 F#5:2 E5:2 D#5:2|
A4:2 C#5:2 E5:2 A5:2 G#5:2 E5:2 C#5:2 E5:2|
F#5:2 A5:2 C#6:2 A5:2 G#5:2 F#5:2 E5:2 C#5:2|
G#5:2 F#5:2 D#5:2 C6:2 G#5:4 F#5:2 D#5:2`,
harm: [R[21],R[7],R[37],R[19],R[21],R[7],"F#3 C#4 F#4 A4 C#4 F#4 A4 C#4 F#3 C#4 F#4 A4 C#4 F#4 A4 C#4",R[57]].join('|'),
bass: [R[72],R[60],"E2:2 E3:2 E2:2 B2:2 E2:2 E3:2 B2:2 G#2:2","B2:2 B3:2 B2:2 F#2:2 B2:2 B3:2 F#2:2 D#3:2",R[72],R[60],"F#2:2 F#3:2 F#2:2 C#3:2 F#2:2 F#3:2 C#3:2 A2:2","G#2:2 G#3:2 G#2:2 D#3:2 G#2:2 G#3:2 F#3:2 C3:2"].join('|'),
kit: [R[0],R[18],R[0],R[96],R[0],R[18],R[0],R[12]].join('|'),
},

B: {
lead: ["E5:2 G#5:2 B5:4 C#6:2 B5:2 G#5:2 E5:2","F#5:2 B5:2 F#5:2 D#5:2 B5:2 C#6:2 B5:4","G#5:2 C#6:2 B5:2 G#5:2 E5:2 G#5:2 B5:4","E5:2 A5:2 C#6:2 B5:2 A5:2 G#5:2 E5:2 A5:2","G#5:2 B5:2 E5:2 G#5:2 B5:4 C#6:2 B5:2",R[83],"A5:2 C#6:2 A5:2 E5:2 A5:2 B5:2 C#6:2 B5:2","G#5:2 C6:2 D#5:2 G#5:2 F#5:2 D#5:2 C6:2 G#5:2"].join('|'),
harm: [R[37],R[19],R[21],R[7],R[37],R[19],R[7],R[57]].join('|'),
bass: [R[52],R[33],R[45],R[29],R[52],R[33],R[29],R[85]].join('|'),
kit: [R[9],R[2],R[1],R[42],R[9],R[2],R[1],R[12]].join('|'),
},

C: {
lead: ["C#5:2 E5:2 G#5:2 C#6:2 B5:2 G#5:2 E5:2 G#5:2","A5:2 E5:2 C#5:2 E5:2 A5:2 C#6:2 B5:2 A5:2","B5:2 G#5:2 E5:2 G#5:2 B5:2 C#6:2 B5:2 G#5:2",R[83],"G#5:2 C#6:2 B5:2 G#5:2 E5:2 G#5:2 C#6:2 B5:2","E5:2 A5:2 C#6:2 A5:2 G#5:2 E5:2 A5:2 C#6:2","D#5:2 F#5:2 B5:2 F#5:2 D#5:2 F#5:2 B5:2 C#6:2","G#5:2 C6:2 F#5:2 G#5:2 D#5:2 C6:2 D#5:2 G#5:2"].join('|'),
harm: [R[21],R[7],R[37],R[19],R[21],R[7],R[19],R[57]].join('|'),
bass: [R[45],R[29],R[52],R[33],R[45],R[29],R[33],R[85]].join('|'),
kit: [R[9],R[1],R[11],R[1],R[9],R[2],R[1],R[59]].join('|'),
},
},
},

win: {
name: "月华凯歌 · Moonlit Triumph",
bpm: 160, loop: false, order: ["A","B"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 0, mix: {"lead":0.25,"harm":0.1,"bass":0.32,"kit":0.9},
sections: {

A: {
lead: `D5:2 F#5:2 A5:2 D6:4 C6:2 B5:2 A5:2`,
harm: [R[24]].join('|'),
bass: [R[13]].join('|'),
kit: [R[28]].join('|'),
},

B: {
lead: [R[67]].join('|'),
harm: `G4 B4 D5 G5 B4 D5 G5 B4 D4 A4 D5 F#5 A4 D5 F#5 A4`,
bass: `G2:2 G3:2 G2:2 D3:2 D2:2 D3:2 A2:2 D3:2`,
kit: `x.h.s.h.k.s.c...`,
},
},
},

lose: {
name: "月蚀挽歌 · Eclipse Lament",
bpm: 144, loop: false, order: ["A","B"],
leadDuty: 0.25, harmDuty: 0.125, vibrato: 9, mix: {"lead":0.235,"harm":0.08,"bass":0.32,"kit":0.75},
sections: {

A: {
lead: `E5:4 C5:2 A4:2 F4:4 A4:2 C5:2`,
harm: `A3:2 E4:2 A4:2 C5:2 F3:2 C4:2 F4:2 A4:2`,
bass: `A2:4 E2:2 A2:2 F2:4 C3:2 F2:2`,
kit: `k.....t.....k.t.`,
},

B: {
lead: `D5:2 C5:2 B4:2 G#4:2 A4:4 r:4`,
harm: `D4:2 A4:2 E4:2 B4:2 A3:2 E4:2 A4:2 C5:2`,
bass: `D2:4 E2:4 A2:8`,
kit: `k.....t.q.....t.`,
},
},
},
};
// ── v10 sample-based SFX bank (modern audio; replaces the old 8-bit cues) ──
// Bank sources, in order: window.SFX_BANK (single-file build) -> dynamically loaded
// sfx-bank.js -> index.json + per-key WAV fetch -> legacy synth fallback.
const SFX_WEAPON_IDS = ['katana', 'fan', 'onimaru', 'karasu', 'shimotsuki', 'raikiri', 'gokuen', 'eclipse', 'meiyaku', 'eclipseTrue', 'onibi', 'rekkigan', 'shimohane', 'yofukuro', 'suzaku', 'ryusei', 'kyuyu', 'amaterasu'];
const SFX_CAST_KINDS = ['wind', 'blade', 'ice', 'frost', 'shard', 'bolt', 'chain', 'fire', 'lava', 'sword', 'eclipse', 'rain', 'night', 'star', 'lily', 'blossom', 'ghost', 'quake', 'arrow', 'meteor', 'gear', 'sun', 'beam'];
const SFX_ENEMY_ULTS = ['inferno', 'tempest', 'glacier', 'judgment', 'pierce', 'quake', 'reap', 'volley', 'solar'];
const SFX_PLAYER_ULT_ATTACKS = ['moon', 'pierce', 'quake', 'reap', 'volley', 'solar', 'gale'];
const SFX_UI_KEYS = ['uiMode', 'uiDiff', 'uiSoundOn', 'uiSoundOff', 'uiStart', 'uiHelpOpen', 'uiHelpClose', 'uiMapOpen', 'uiMapClose', 'uiLevel', 'uiPause', 'uiResume', 'uiHome', 'uiRetry', 'uiNext', 'uiSkip', 'uiFull'];
const SFX_UI_LEGACY = { uiMode: 'select', uiDiff: 'select', uiSoundOn: 'confirm', uiSoundOff: 'select', uiStart: 'confirm', uiHelpOpen: 'select', uiHelpClose: 'select', uiMapOpen: 'select', uiMapClose: 'select', uiLevel: 'select', uiPause: 'select', uiResume: 'confirm', uiHome: 'select', uiRetry: 'confirm', uiNext: 'confirm', uiSkip: 'select', uiFull: 'select', select: 'select', confirm: 'confirm' };
// attacks that count as "heavy" for swing/hit variants
const SFX_HEAVY_ATK = { cleave: 1, dive: 1, hchop: 1, hslam: 1, hcut: 1, psweep: 1, ssweep: 1, scut: 1, pthrust2: 1, charge: 1, chargeMax: 1, chargePerfect: 1, airSpin: 1, artBlade: 1, artFan: 1, artHeavy: 1, artTwin: 1, artScythe: 1, artPolearm: 1, artRanged: 1, infernowave: 1, heavy: 1, breaker: 1 };
// hot keys decoded immediately after unlock (rest are decoded in idle batches)
const SFX_PRIORITY = SFX_UI_KEYS.concat([
  'step_a', 'step_b', 'estep', 'jump', 'djump', 'land', 'dash_fwd', 'dash_back', 'edash', 'blink',
  'guard', 'eguard', 'parry', 'eparry', 'guardbreak_player', 'guardbreak_enemy', 'perceive', 'evade', 'slam',
  'hurt_light', 'hurt_heavy', 'hurt_ult', 'hurt_grab', 'hurt_hazard', 'hurt_shot',
  'swing_katana', 'swing_katana_heavy', 'swing_fan', 'swing_fan_heavy', 'swing_onimaru', 'swing_karasu', 'swing_shimotsuki',
  'hit_katana_light', 'hit_katana_heavy', 'hit_fan_light', 'hit_fan_heavy', 'hit_onimaru_light', 'hit_karasu_light', 'hit_ult',
  'ult_katana', 'ult_fan', 'ult_onimaru', 'ult_gokuen',
  'round', 'start', 'finish', 'pickup', 'swap', 'execute_hit', 'execute_swing', 'charge_start', 'ult_ready', 'warn_po', 'warn_tu', 'warn_tou', 'warn_fan',
]);

class Soundtrack {

constructor() {
this.muted = false;
try {
this.muted = localStorage.getItem('moon-mute') === '1';
} catch {}
this.ctx = this.main = this.musicBus = this.noise = null;
this.waves = {};
this.mode = 'idle'; // idle | battle | theme
this.tier = -1;
this.themeName = null;
this.track = null;
this.trackId = null;
this.pos = 0;
this.nextTime = 0;
this.stepDur = 0.1;
this.loops = 0;
this.steps = 0;
this.scheduled = 0;
this.allScheduled = false;
this.finishedAt = 0;
this.pausedAt = 0;
this.timer = null;
this.trackGain = null;
this._cache = {};
this._resuming = false;
this._visBound = false;
this._lookahead = 0.26;
this._pump = 42;
this._mus = 0.72;
this.debug = false;
// ── SFX bank state (v10) ──
this.sfxReady = false; // hot keys decoded -> samples playable
this.sfxAllReady = false; // every key decoded
this.sfxTotal = 0;
this.sfxLoaded = 0;
this.sfxError = null; // bank-level failure message (null when ok)
this.sfxKeyErrors = []; // keys that failed to decode
this.sfxForceFallback = false; // debug: force legacy synth (A/B tests)
this.sfxLegacyBlip = false; // toggle() no longer plays the old 8-bit blip (UI sounds handle it)
this.sfxBus = null;
this._sfxUrls = null; // key -> dataURL or fetch URL
this._sfxBuffers = {}; // key -> decoded AudioBuffer
this._sfxPending = {};
this._sfxFailed = {};
this._sfxLast = {};
this._sfxVoices = {};
this._sfxVoiceEnds = [];
this._sfxNodes = [];
this._sfxBootPromise = null;
this._sfxBootDone = false;
this._sfxPreloadStarted = false;
// ── BGM sample loops (v11: Suno 8-bit loops; synth BGM remains as fallback) ──
this._bgmUrls = null; // slot -> dataURL
this._bgmTried = false;
this._bgmKey = null; // currently requested slot
this._bgmSrc = null; // current AudioBufferSourceNode
this._bgmGainNode = null;
this._bgmBuffers = {};
this._bgmPending = {};
this._bgmFailed = {};
this._bgmReq = 0;
this._bgmGain = 1.35;
this._bgmFade = 0.45;
this.bgmReady = false;
this.bgmError = null;
try { this._bgmTryLoad(); } catch {}
try {
if (typeof window !== 'undefined' && (window.SFX_BANK || typeof document !== 'undefined')) this._sfxEnsureLoaded();
} catch {}
this._bind();
}

// ── public API ──────────────────────────────────────────────────────────

unlock() {
const C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
if (!C) return;
if (!this.ctx) {
let c;
try {
c = new C();
} catch {
return;
}
this.ctx = c;
this.main = c.createGain();
this.main.gain.value = this.muted ? 0 : 0.42;
this.main.connect(c.destination);
this.musicBus = c.createGain();
this.musicBus.gain.value = this._mus;
this.musicBus.connect(this.main);
this.sfxBus = c.createGain();
this.sfxBus.gain.value = 1.5; // through main (0.42) => ~0.63 effective; 3 loud cues can stack without clipping
this.sfxBus.connect(this.main);
this.noise = c.createBuffer(1, Math.floor(c.sampleRate * 2), c.sampleRate);
const s = this.noise.getChannelData(0);
for (let i = 0; i < s.length; i++) s[i] = Math.random() * 2 - 1;
if (!this._visBound && typeof document !== 'undefined' && document.addEventListener) {
this._visBound = true;
document.addEventListener('visibilitychange', () => this._vis());
}
}
if (this.ctx.state !== 'running') {
const p = this.ctx.resume();
if (p && p.catch) p.catch(() => {});
}
if (!this.muted) this._play();
// start loading (if needed) and decode the hot SFX keys in the background
try {
this._sfxEnsureLoaded().then(() => {
if (this.ctx && this._sfxUrls) this._sfxStartPreload();
});
} catch {}
}

toggle() {
this.muted = !this.muted;
try {
localStorage.setItem('moon-mute', this.muted ? '1' : '0');
} catch {}
const c = this.ctx;
if (!this.muted) this.unlock();
if (c && this.main) {
const now = c.currentTime;
const g = this.main.gain;
try {
g.cancelScheduledValues(now);
} catch {}
if (this.muted) {
if (this.sfxLegacyBlip) this._blip(true); // legacy mode only; game.js plays uiSoundOff/uiSoundOn
try {
g.setValueAtTime(g.value, now);
g.setTargetAtTime(0, now + 0.1, 0.022);
} catch {}
this._halt();
} else {
try {
g.setTargetAtTime(0.42, now, 0.012);
} catch {}
this._play();
if (this.sfxLegacyBlip) this._blip(false);
}
} else if (this.muted) this._halt();
if (this.debug) console.log('[sound] muted=' + this.muted + ' track=' + this.trackId);
}

music(intense) {
const n = Number(intense);
const tier = !isFinite(n) || n <= 0 ? 0 : n >= 5 ? 5 : Math.floor(n);
if (!this.ctx) this._try();
if (!this._bgmUrls) this._bgmTryLoad();
const slot = ['field', 'tense', 'final', 'sanzu', 'kurogane', 'kyuyu'][tier];
if (this._bgmHas(slot)) {
if (this.mode === 'battle' && this.tier === tier && this.trackId === slot) {
if (this.ctx && !this.muted && !this._bgmSrc && !this._bgmPending[slot]) this._bgmPlay(slot);
return;
}
this.mode = 'battle';
this.tier = tier;
this.themeName = null;
this._bgmStart(slot);
return;
}
if (this.mode === 'battle' && this.tier === tier) {
this._play();
return;
}
this.mode = 'battle';
this.tier = tier;
this.themeName = null;
this._begin(['field', 'tense', 'final', 'sanzu', 'kurogane', 'kyuyu'][tier]);
}

theme(name) {
if (name === null || name === undefined || name === false || name === '' || name === 'none') {
this._stop();
return;
}
if (name !== 'menu' && name !== 'training' && name !== 'win' && name !== 'lose') {
this._stop();
return;
}
if (!this.ctx) this._try();
if (!this._bgmUrls) this._bgmTryLoad();
if ((name === 'menu' || name === 'training') && this._bgmHas(name)) {
if (this.mode === 'theme' && this.themeName === name && this.trackId === name) {
if (this.ctx && !this.muted && !this._bgmSrc && !this._bgmPending[name]) this._bgmPlay(name);
return;
}
this.mode = 'theme';
this.tier = -1;
this.themeName = name;
this._bgmStart(name);
return;
}
if (name === 'win' || name === 'lose') this._bgmStop();
if (this.mode === 'theme' && this.themeName === name) {
this._play();
return;
}
this.mode = 'theme';
this.tier = -1;
this.themeName = name;
this._begin(name);
}

// ── BGM sample loops (Suno 8-bit loops: menu/training/field/tense/final/sanzu/kurogane/kyuyu) ──
// Bank: window.BGM_BANK (single-file build) or dynamically loaded assets/bgm/bgm-bank.js.
// Synth tracks above stay as fallback until the bank is ready (and win/lose jingles always use synth).
_bgmSlotFor() {
if (this.mode === 'battle') return ['field', 'tense', 'final', 'sanzu', 'kurogane', 'kyuyu'][this.tier] || null;
if (this.mode === 'theme' && (this.themeName === 'menu' || this.themeName === 'training')) return this.themeName;
return null;
}
_bgmHas(slot) {
return !!(slot && this._bgmUrls && this._bgmUrls[slot] && !(this._bgmFailed && this._bgmFailed[slot]));
}
_bgmTryLoad() {
if (this._bgmUrls || this._bgmTried) return;
this._bgmTried = true;
// v12：index.html 的 bgm-bank.js defer 标签先于 audio.js 执行，构造时 window.BGM_BANK 已就绪，直接采用。
try {
if (typeof window !== 'undefined' && window.BGM_BANK && typeof window.BGM_BANK === 'object' && Object.keys(window.BGM_BANK).length) {
this._bgmAdopt(window.BGM_BANK);
return;
}
} catch {}
// 回退：动态加载（带 ?v=19 强缓存；失败/超时换 r=N 重试 2 次）。
if (typeof document === 'undefined' || !document.createElement) return;
this._bgmLoadScript(0);
}
_bgmAdopt(bank) {
try {
if (!bank || typeof bank !== 'object' || !Object.keys(bank).length) return false;
this._bgmUrls = bank;
this._bgmFailed = {};
this.bgmReady = false;
this.bgmError = null;
this._bgmSwitch();
return true;
} catch {
return false;
}
}
_bgmLoadScript(attempt) {
if (this._bgmUrls) return;
const query = '?v=19' + (attempt ? '&r=' + attempt : '');
const s = document.createElement('script');
s.src = ['assets', 'bgm', 'bgm-bank.js'].join('/') + query;
s.async = true;
let done = false;
let timer = null;
const finish = (loaded) => {
if (done) return;
done = true;
if (timer) clearTimeout(timer);
// 即使 onload 没来得及触发（超时），只要 BGM_BANK 已出现也直接采用。
try {
if (typeof window !== 'undefined' && window.BGM_BANK && typeof window.BGM_BANK === 'object' && Object.keys(window.BGM_BANK).length && this._bgmAdopt(window.BGM_BANK)) return;
} catch {}
try { s.remove(); } catch {}
if (attempt < 2) {
this._bgmLoadScript(attempt + 1);
return;
}
this.bgmError = 'bgm bank load failed (' + (attempt + 1) + ' attempts)';
// 保持旧合成 BGM 兜底；当前曲目/模式不变，不打断玩家。
if (this.debug) console.log('[sound] BGM bank failed:', this.bgmError);
};
timer = setTimeout(() => finish(false), 7000);
s.onload = () => finish(true);
s.onerror = () => finish(false);
try { (document.head || document.documentElement).appendChild(s); } catch { finish(false); }
}
_bgmSwitch() {
const slot = this._bgmSlotFor();
if (!slot || !this._bgmHas(slot)) return;
if (this._bgmKey === slot && this._bgmSrc) return;
this._bgmStart(slot);
}
_bgmStart(slot) {
if (!this._bgmHas(slot)) return false;
this._bgmKey = slot;
this.trackId = slot;
this.track = null;
this.pos = 0;
this.loops = 0;
this.steps = 0;
this.scheduled = 0;
this.allScheduled = false;
this.finishedAt = 0;
this.pausedAt = 0;
if (this.timer) {
clearInterval(this.timer);
this.timer = null;
}
this._drop();
if (this.ctx && !this.muted) this._bgmPlay(slot);
return true;
}
_bgmEnsureActive() {
if (!this.ctx || this.muted || !this._bgmKey) return;
if (!this._bgmSrc && !this._bgmPending[this._bgmKey]) this._bgmPlay(this._bgmKey);
}
_bgmDecode(slot) {
if (this._bgmBuffers[slot]) return Promise.resolve(this._bgmBuffers[slot]);
if (this._bgmPending[slot]) return this._bgmPending[slot];
const u = this._bgmUrls && this._bgmUrls[slot];
if (!u || !this.ctx) return Promise.reject(new Error('bgm unavailable'));
const toAb = () => {
if (u.indexOf('data:') === 0) {
const b64 = u.slice(u.indexOf(',') + 1);
const bin = atob(b64);
const arr = new Uint8Array(bin.length);
for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
return Promise.resolve(arr.buffer);
}
return fetch(u).then((r) => r.arrayBuffer());
};
const p = toAb()
.then((ab) => new Promise((resolve, reject) => {
try {
this.ctx.decodeAudioData(ab, (b) => resolve(b), (e) => reject(e || new Error('bgm decode failed')));
} catch (e) { reject(e); }
}))
.then((b) => {
this._bgmBuffers[slot] = b;
return b;
})
.finally(() => { delete this._bgmPending[slot]; });
this._bgmPending[slot] = p;
return p;
}
_bgmPlay(slot) {
const c = this.ctx;
if (!c || !this._bgmUrls || !this._bgmUrls[slot]) return;
const req = ++this._bgmReq;
const start = (buf) => {
if (!buf || req !== this._bgmReq || !this.ctx) return;
const now = this.ctx.currentTime;
const src = this.ctx.createBufferSource();
src.buffer = buf;
src.loop = true;
src.loopStart = 0;
src.loopEnd = buf.duration;
const g = this.ctx.createGain();
g.gain.value = 0.0001;
src.connect(g);
g.connect(this.musicBus);
try {
g.gain.setValueAtTime(0.0001, now);
g.gain.exponentialRampToValueAtTime(Math.max(0.02, this._bgmGain), now + this._bgmFade);
} catch {}
try { src.start(now + 0.02); } catch {}
const oldSrc = this._bgmSrc;
const oldG = this._bgmGainNode;
this._bgmSrc = src;
this._bgmGainNode = g;
if (oldSrc && oldSrc !== src) {
try {
if (oldG) {
oldG.gain.cancelScheduledValues(now);
oldG.gain.setValueAtTime(Math.max(0.0001, oldG.gain.value), now);
oldG.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
}
} catch {}
setTimeout(() => {
try { oldSrc.stop(); } catch {}
try { oldSrc.disconnect(); if (oldG) oldG.disconnect(); } catch {}
}, 460);
}
this.bgmReady = true;
this.bgmError = null;
if (this.debug) console.log('[sound] BGM loop:', slot);
};
const cached = this._bgmBuffers[slot];
if (cached) {
start(cached);
return;
}
this._bgmDecode(slot)
.then(start)
.catch((e) => {
this.bgmError = e && e.message ? e.message : String(e);
this._bgmFailed[slot] = true;
if (this._bgmKey === slot) {
this._bgmKey = null;
try { if (this.ctx && !this.muted) this._begin(slot); } catch {}
}
});
}
_bgmStop(fade) {
this._bgmReq++;
this._bgmKey = null;
const src = this._bgmSrc;
const g = this._bgmGainNode;
this._bgmSrc = null;
this._bgmGainNode = null;
this.bgmReady = false;
if (!src) return;
const t = fade === undefined ? 0.3 : fade;
const c = this.ctx;
if (c && g) {
try {
const now = c.currentTime;
g.gain.cancelScheduledValues(now);
g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
g.gain.exponentialRampToValueAtTime(0.0001, now + t);
} catch {}
}
setTimeout(() => {
try { src.stop(); } catch {}
try { src.disconnect(); if (g) g.disconnect(); } catch {}
}, Math.round((t + 0.1) * 1000));
}

// ── v10 SFX: bank loader + decoder ──────────────────────────────────────

_sfxEnsureLoaded() {
if (this._sfxUrls || this._sfxBootDone) return this._sfxBootPromise || Promise.resolve();
if (this._sfxBootPromise) return this._sfxBootPromise;
this._sfxBootPromise = new Promise((resolve) => {
let done = false;
const finish = (urls, err) => {
if (done) return;
done = true;
this._sfxBootDone = true;
let n = 0;
if (urls && typeof urls === 'object') {
const out = {};
for (const k of Object.keys(urls)) {
const v = urls[k];
if (typeof v === 'string' && v.length) out[k] = v;
}
n = Object.keys(out).length;
if (n) {
this._sfxUrls = out;
this.sfxTotal = n;
this.sfxError = null;
}
}
if (!this._sfxUrls) {
this.sfxError = err || 'sfx bank unavailable';
if (this.debug) console.log('[sound] SFX bank unavailable (' + this.sfxError + ') -> legacy synth fallback');
} else if (this.debug) console.log('[sound] SFX bank loaded: ' + n + ' keys');
resolve();
};
try {
if (typeof window !== 'undefined' && window.SFX_BANK && typeof window.SFX_BANK === 'object') {
finish(window.SFX_BANK, null);
return;
}
} catch {}
const base = ['assets', 'sfx'].join('/');
const tryIndex = () => {
if (typeof fetch !== 'function') {
finish(null, 'fetch unavailable');
return;
}
let r;
try {
r = fetch(base + '/index.json');
} catch (e) {
finish(null, 'index fetch failed');
return;
}
Promise.resolve(r)
.then((res) => {
if (!res || !res.ok) throw new Error('index ' + (res ? res.status : '?'));
return res.json();
})
.then((j) => {
const out = {};
const f = (j && j.files) || {};
for (const k of Object.keys(f)) out[k] = base + '/' + f[k];
finish(Object.keys(out).length ? out : null, 'empty index');
})
.catch((e) => finish(null, 'index: ' + (e && e.message ? e.message : e)));
};
if (typeof document !== 'undefined' && document.createElement) {
let settled = false;
let timer = null;
// 慢网络兜底：若 bank 在超时后才加载完、且此时已回退到旧合成，则“迟到采用”——
// 脚本最终到达时立刻切到新样本库（重新预载），不必刷新页面。
const adoptLate = () => {
try {
if (typeof window === 'undefined' || !window.SFX_BANK || typeof window.SFX_BANK !== 'object') return false;
const out = {};
for (const k of Object.keys(window.SFX_BANK)) {
const v = window.SFX_BANK[k];
if (typeof v === 'string' && v.length) out[k] = v;
}
const n = Object.keys(out).length;
if (!n) return false;
this._sfxUrls = out;
this.sfxTotal = n;
this.sfxError = null;
this._sfxBootDone = true;
this.sfxReady = false;
this.sfxAllReady = false;
this._sfxPreloadStarted = false;
if (this.ctx) this._sfxStartPreload();
if (this.debug) console.log('[sound] SFX bank adopted after late load: ' + n + ' keys');
return true;
} catch {}
return false;
};
const s = document.createElement('script');
s.src = base + '/sfx-bank.js';
s.async = true;
s.onload = () => {
if (settled) {
adoptLate();
return;
}
settled = true;
if (timer) clearTimeout(timer);
try {
if (typeof window !== 'undefined' && window.SFX_BANK && typeof window.SFX_BANK === 'object') {
finish(window.SFX_BANK, null);
return;
}
} catch {}
tryIndex();
};
s.onerror = () => {
if (settled) return;
settled = true;
if (timer) clearTimeout(timer);
tryIndex();
};
timer = setTimeout(() => {
if (settled) return;
settled = true;
tryIndex();
}, 60000);
try {
(document.head || document.documentElement).appendChild(s);
} catch (e) {
if (!settled) {
settled = true;
if (timer) clearTimeout(timer);
tryIndex();
}
}
} else tryIndex();
});
return this._sfxBootPromise;
}

_sfxBytes(key) {
const u = this._sfxUrls && this._sfxUrls[key];
if (!u) return Promise.reject(new Error('no sfx url: ' + key));
if (u.indexOf('data:') === 0) {
try {
const b64 = u.slice(u.indexOf(',') + 1);
const bin = atob(b64);
const len = bin.length;
const arr = new Uint8Array(len);
for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
return Promise.resolve(arr.buffer);
} catch (e) {
return Promise.reject(e);
}
}
if (typeof fetch !== 'function') return Promise.reject(new Error('fetch unavailable'));
return fetch(u).then((r) => {
if (!r.ok) throw new Error('wav ' + r.status);
return r.arrayBuffer();
});
}

_sfxDecode(key) {
if (this._sfxBuffers[key]) return Promise.resolve(this._sfxBuffers[key]);
if (this._sfxPending[key]) return this._sfxPending[key];
if (this._sfxFailed[key] || !this.ctx || !this._sfxUrls || !this._sfxUrls[key]) return Promise.reject(new Error('sfx unavailable: ' + key));
const p = this._sfxBytes(key)
.then((ab) => new Promise((res, rej) => {
let settled = false;
const ok = (b) => {
if (settled) return;
settled = true;
if (!b) {
rej(new Error('decode failed'));
return;
}
this._sfxBuffers[key] = b;
this.sfxLoaded = Object.keys(this._sfxBuffers).length;
res(b);
};
const no = (e) => {
if (settled) return;
settled = true;
rej(e || new Error('decode failed'));
};
try {
const r = this.ctx.decodeAudioData(ab, ok, no);
if (r && r.then) r.then(ok, no);
} catch (e) {
no(e);
}
}))
.catch((err) => {
this._sfxFailed[key] = true;
if (this.sfxKeyErrors.indexOf(key) < 0) this.sfxKeyErrors.push(key);
delete this._sfxPending[key];
throw err;
});
this._sfxPending[key] = p;
return p;
}

_sfxStartPreload() {
if (this._sfxPreloadStarted || !this.ctx || !this._sfxUrls) return;
this._sfxPreloadStarted = true;
const keys = Object.keys(this._sfxUrls);
this.sfxTotal = keys.length;
const used = {};
const prio = SFX_PRIORITY.filter((k) => {
if (used[k] || keys.indexOf(k) < 0) return false;
used[k] = 1;
return true;
});
const rank = (k) => {
if (/^(swing_|eswing_|hit_|counter|execute|charge_|dive_|beam|frostwave|infernowave|fanout|zap|grab_|guard|eguard|parry|eparry|hurt_|dash|jump|land|edash|blink|feint|bait|evade|slam|perceive|stagger|guardbreak|warn_|step_|estep)/.test(k)) return 0;
if (/^(cast_|erupt_)/.test(k)) return 1;
if (/^ult_/.test(k)) return 2;
return 3;
};
const rest = keys.filter((k) => !used[k]).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
Promise.all(prio.map((k) => this._sfxDecode(k).catch(() => null))).then(() => {
this.sfxReady = true;
if (this.debug) console.log('[sound] SFX hot keys ready: ' + this.sfxLoaded + '/' + this.sfxTotal);
const queue = rest.slice();
const pump = () => {
if (!queue.length) {
this.sfxAllReady = true;
if (this.debug) console.log('[sound] SFX all decoded: ' + this.sfxLoaded + '/' + this.sfxTotal + (this.sfxKeyErrors.length ? ' (errors: ' + this.sfxKeyErrors.join(',') + ')' : ''));
return;
}
const batch = queue.splice(0, 8);
Promise.all(batch.map((k) => this._sfxDecode(k).catch(() => null))).then(() => {
if (typeof requestIdleCallback === 'function') requestIdleCallback(pump, { timeout: 140 });
else setTimeout(pump, 10);
});
};
pump();
});
}

// ── v10 SFX: event -> key plan ──────────────────────────────────────────

_sfxWeapon(unit, d) {
let w = (d && (d.weapon || d.weaponId)) || (unit && typeof unit === 'object' && (unit.weapon || unit.weaponId)) || '';
w = String(w);
return SFX_WEAPON_IDS.indexOf(w) >= 0 ? w : 'katana';
}

_sfxTrait(w, d) {
const t = d && d.trait ? String(d.trait) : '';
if (t === 'frost' || t === 'lightning' || t === 'sun' || t === 'pull') return t;
if (t === 'dark' || t === 'beam') return 'dark';
if (w === 'shimotsuki' || w === 'shimohane') return 'frost';
if (w === 'raikiri') return 'lightning';
if (w === 'amaterasu') return 'sun';
if (w === 'eclipse' || w === 'eclipseTrue') return 'dark';
if (w === 'meiyaku' || w === 'yofukuro') return 'pull';
return '';
}

_sfxFxKey(trait) {
return trait === 'frost' ? 'fx_frost' : trait === 'lightning' ? 'fx_lightning' : trait === 'sun' ? 'fx_sun' : trait === 'dark' ? 'fx_dark' : trait === 'pull' ? 'fx_pull' : '';
}

_sfxAddTrait(layers, w, d, gain) {
const tr = this._sfxTrait(w, d);
const fk = this._sfxFxKey(tr);
if (fk) layers.push({ key: fk, gain });
if (d && d.pull && tr !== 'pull') layers.push({ key: 'fx_pull', gain: gain + 0.06 });
}

_sfxLegacyName(name, unit, data) {
if (name === 'select' || name === 'confirm') return name;
if (SFX_UI_LEGACY[name]) return SFX_UI_LEGACY[name];
if (name === 'potion') return 'pickup';

if (name === 'step' || name === 'death' || name === 'over') return '';
return name;
}

_sfxPlan(name, unit, data) {
const d = data || {};
const id = this._uid(unit);
const layers = [];
let big = false;
const addL = (key, gain, rate) => {
if (!key) return;
const l = { key, gain: gain === undefined ? 1 : gain };
if (rate) l.rate = rate;
layers.push(l);
};
switch (name) {
case 'swing': {
const atk = String((unit && unit.attack) || d.key || '');
if (id === 1) {
if (SFX_ENEMY_ULTS.indexOf(atk) >= 0 || SFX_PLAYER_ULT_ATTACKS.indexOf(atk) >= 0) break;
if (atk === 'riposte') { addL('eswing_riposte'); break; }
if (atk === 'grab') { addL('grab_windup'); break; }
const ew = this._sfxWeapon(unit, d);
if (SFX_HEAVY_ATK[atk]) {
// enemy heavy/breaker/charge: lower, slower, extra low snarl layer -> clearly heavier
addL('eswing_' + ew, 1, 0.84);
addL('fx_dark', 0.52);
big = true;
} else addL('eswing_' + ew);
break;
}
if (atk === 'fanthrow' || SFX_PLAYER_ULT_ATTACKS.indexOf(atk) >= 0) break;
if (atk === 'counter') { addL('counter_swing'); big = true; break; }
if (atk === 'execute') { addL('execute_swing'); big = true; break; }
if (atk === 'charge' || atk === 'chargeMax' || atk === 'chargePerfect') { addL('charge_release'); big = true; break; }
if (/^art/.test(atk)) { addL('counter_swing', 0.85); addL('swing_' + this._sfxWeapon(unit, d) + '_heavy', 0.9); big = true; break; }
if (atk === 'dive') { addL('dive_swing'); break; }
if (atk === 'beam') { addL('beam'); break; }
if (atk === 'frostwave') { addL('frostwave'); break; }
if (atk === 'infernowave') { addL('infernowave'); big = true; break; }
const w = this._sfxWeapon(unit, d);
addL('swing_' + w + (SFX_HEAVY_ATK[atk] ? '_heavy' : ''));
break;
}
case 'hit': {
const w = this._sfxWeapon(id === 1 ? null : unit, d);
if (id === 1) {
if (d.execute) { addL('execute_hit'); big = true; break; }
if (d.key === 'counter') { addL('counter_hit'); big = true; break; }
if (d.ult) { addL('hit_ult'); big = true; this._sfxAddTrait(layers, w, d, 0.55); break; }
if (d.fan) { addL(d.returning ? 'hit_fan_return' : 'hit_fan'); this._sfxAddTrait(layers, w, d, 0.55); break; }
if (d.shot) { addL(d.shotKind === 'wave' ? 'hit_wave' : 'hit_arrow'); this._sfxAddTrait(layers, w, d, 0.55); break; }
const heavy = d.key === 'charge' || d.key === 'chargeMax' || !!SFX_HEAVY_ATK[String(d.key)] || (Number(d.damage) || 0) > 10;
addL('hit_' + w + (heavy ? '_heavy' : '_light'));
if (heavy && (Number(d.damage) || 0) >= 14) big = true;
this._sfxAddTrait(layers, w, d, 0.32);
break;
}
if (d.hazard) {
addL('hurt_hazard');
const k = String(d.kind || '');
let fx = '';
if (/ice|frost|shard|rain/.test(k)) fx = 'fx_frost';
else if (/bolt/.test(k)) fx = 'fx_lightning';
else if (/eclipse|night|ghost|beam/.test(k)) fx = 'fx_dark';
else if (/chain/.test(k)) fx = 'fx_pull';
if (fx) addL(fx, 0.34);
if ((Number(d.damage) || 0) >= 14) big = true;
break;
}
if (d.grab) { addL('hurt_grab'); big = true; break; }
if (d.ult) { addL('hurt_ult'); big = true; break; }
if (d.shot || d.fan) { addL('hurt_shot'); break; }
const heavy2 = (Number(d.damage) || 0) >= 10 || !!SFX_HEAVY_ATK[String(d.key)];
addL(heavy2 ? 'hurt_heavy' : 'hurt_light');
if (heavy2) big = true;
break;
}
case 'guard': addL(id === 1 ? 'eguard' : 'guard'); break;
case 'parry': addL(id === 1 ? 'eparry' : 'parry'); if (id !== 1) big = true; break;
case 'guardbreak': addL(id === 1 ? 'guardbreak_enemy' : 'guardbreak_player'); big = true; break;
case 'perceive': addL('perceive'); big = true; break;
case 'stagger': addL('stagger'); big = true; break;
case 'evade': addL('evade'); break;
case 'feint': addL(d.bait ? 'bait' : 'feint'); break;
case 'dash': addL(id === 1 ? 'edash' : d.back ? 'dash_back' : 'dash_fwd'); break;
case 'jump': addL(d.air ? 'djump' : 'jump'); break;
case 'land': addL('land'); break;
case 'slam': addL('slam'); big = true; break;
case 'blink': addL('blink'); break;
case 'zap': addL('zap'); big = true; break;
case 'fanout': addL('fanout'); break;
case 'chargeStart': addL('charge_start'); break;
case 'charged': addL('ult_ready'); break;
case 'tired': addL('tired'); break;
case 'empty': addL('empty'); break;
case 'revive': addL('revive'); break;
case 'dummyReset': addL('dummy_reset'); break;
case 'warning': {
const lab = String(d.label || '');
addL(lab === '突' ? 'warn_tu' : lab === '投' ? 'warn_tou' : lab === '反' ? 'warn_fan' : 'warn_po');
break;
}
case 'super': {
big = true;
if (id === 1) {
const atk = String((unit && unit.attack) || d.key || '');
addL(SFX_ENEMY_ULTS.indexOf(atk) >= 0 ? 'ult_enemy_' + atk : 'ult_enemy_quake');
break;
}
addL('ult_' + this._sfxWeapon(unit, d));
break;
}
case 'awaken': addL(d.final ? 'awaken_final' : 'awaken'); big = true; break;
case 'death': addL(id === 1 ? 'death_enemy' : 'death_player'); big = true; break;
case 'step': addL(id === 1 ? 'estep' : d.alt ? 'step_b' : 'step_a'); break;
case 'finish': addL('finish'); big = true; break;
case 'round': addL('round'); break;
case 'start': addL('start'); big = true; break;
case 'reset': addL('reset'); break;
case 'potion': addL('pickup'); addL('revive', 0.38); break; // v18：喝药水（+50）
case 'potionStart': addL('charge_start', 0.32); break; // v24：喝药动作起手（动作结束才回血）
case 'potionCancel': addL('empty', 0.5); break; // v24：喝药被打断
case 'art': addL('counter_swing', 0.78); addL('ult_ready', 0.42, 1.15); big = true; break;
case 'stomp': addL('djump', 0.9); addL('slam', 0.65, 1.25); big = true; break;
case 'kipulse': addL('swap', 0.95); addL('parry', 0.34, 1.32); break;
case 'reflect': addL('parry', 0.95, 1.12); addL('beam', 0.65); big = true; break;
case 'rally': addL('pickup', 0.36, 1.26); break;
case 'chargeFlash': addL('ult_ready', 0.72, 1.28); break;
case 'styleUp': addL('uiMode', 0.42, 1.24); break;
case 'styleBreak': break;

case 'pickup': addL('pickup'); break;
case 'swap': addL('swap'); break;
case 'over': break;
case 'cast': {
const k = String((unit && unit.kind) || d.kind || '');
if (SFX_CAST_KINDS.indexOf(k) >= 0) addL('cast_' + k);
break;
}
case 'eruption': {
const k = String((unit && unit.kind) || d.kind || '');
if (SFX_CAST_KINDS.indexOf(k) >= 0) { addL('erupt_' + k); big = true; }
break;
}
default:
if (SFX_UI_KEYS.indexOf(name) >= 0) addL(name);
else if (name === 'select') addL('uiMode');
else if (name === 'confirm') addL('uiStart');
break;
}
if (!layers.length) return null;
let pan = 0;
if (unit && typeof unit === 'object' && typeof unit.x === 'number') pan = Math.max(-0.32, Math.min(0.32, (unit.x - 576) / 900));
return { layers, big, pan, synthName: this._sfxLegacyName(name, unit, data), synthUnit: unit, synthData: data };
}

_sfxGain(key) {
if (key.indexOf('ui') === 0) return 0.62;
if (key.indexOf('fx_') === 0) return 0.62;
if (key === 'step_a' || key === 'step_b') return 0.9;
if (key === 'estep') return 0.82;
if (key.indexOf('swing_') === 0) return 0.84;
if (key.indexOf('eswing_') === 0) return 0.86;
if (key.indexOf('hit_') === 0) return 1.0;
if (key.indexOf('hurt_') === 0) return 0.95;
if (key.indexOf('ult_') === 0) return 1.0;
if (key.indexOf('cast_') === 0) return 0.86;
if (key.indexOf('erupt_') === 0) return 1.0;
if (key.indexOf('warn_') === 0) return 0.92;
if (key === 'slam' || key === 'parry' || key === 'execute_hit' || key === 'execute_swing' || key === 'zap' || key === 'finish' || key === 'start' || key === 'hit_ult') return 1.0;
if (key === 'guard' || key === 'eguard' || key === 'eparry' || key === 'feint' || key === 'bait' || key === 'dash_fwd' || key === 'dash_back' || key === 'edash' || key === 'jump' || key === 'djump' || key === 'land' || key === 'blink' || key === 'evade' || key === 'charge_start' || key === 'ult_ready' || key === 'tired' || key === 'empty') return 0.9;
return 0.95;
}

_sfxPlayBuffer(buf, layer, plan) {
const c = this.ctx;
if (!c || !buf || !this.sfxBus) return false;
const key = layer.key;
const now = c.currentTime;
const last = this._sfxLast[key];
if (last !== undefined && now - last < 0.03) return false;
const vs = this._sfxVoices[key] || (this._sfxVoices[key] = []);
for (let i = vs.length - 1; i >= 0; i--) if (vs[i] <= now + 0.002) vs.splice(i, 1);
if (vs.length >= 3) return false;
const ends = this._sfxVoiceEnds;
for (let i = ends.length - 1; i >= 0; i--) if (ends[i] <= now + 0.002) ends.splice(i, 1);
if (ends.length >= 30) return false;
const src = c.createBufferSource();
src.buffer = buf;
const rate = layer.rate || 1;
src.playbackRate.value = rate;
const g = c.createGain();
g.gain.value = (layer.gain === undefined ? 1 : layer.gain) * this._sfxGain(key);
src.connect(g);
let tail = g;
if (plan && plan.pan && typeof c.createStereoPanner === 'function') {
try {
const p = c.createStereoPanner();
p.pan.value = plan.pan;
g.connect(p);
tail = p;
} catch {}
}
tail.connect(this.sfxBus);
const t0 = now + 0.004;
const end = t0 + buf.duration / rate;
try {
src.start(t0);
} catch (e) {
return false;
}
this._sfxNodes.push(src);
src.onended = () => {
const i = this._sfxNodes.indexOf(src);
if (i >= 0) this._sfxNodes.splice(i, 1);
};
this._sfxLast[key] = now;
vs.push(end);
ends.push(end);
return true;
}

// debug / test helper: cut all currently playing sample voices (used by preview / A-B tests)
_sfxStopAll() {
const list = this._sfxNodes || [];
this._sfxNodes = [];
for (const s of list) {
try {
s.onended = null;
s.stop();
} catch {}
}
this._sfxVoices = {};
this._sfxVoiceEnds = [];
this._sfxLast = {};
}

_sfxFallbackActive() {
return !!this.sfxForceFallback || (!this._sfxUrls && !!this._sfxBootDone);
}

_sfxTryPlay(plan) {
const c = this.ctx;
if (!c || !this._sfxUrls || !this.sfxBus) return 'none';
let played = 0;
let pending = 0;
for (const l of plan.layers) {
const buf = this._sfxBuffers[l.key];
if (buf) {
if (this._sfxPlayBuffer(buf, l, plan)) played++;
continue;
}
if (this._sfxUrls[l.key] && !this._sfxFailed[l.key]) {
pending++;
this._sfxDecode(l.key)
.then((b) => {
if (b) this._sfxPlayBuffer(b, l, plan);
})
.catch(() => {
if (!plan._fb && played === 0) {
plan._fb = true;
const sn = plan.synthName;
if (sn) this._sfxSynth(sn, plan.synthUnit, plan.synthData);
}
});
}
}
if (played > 0 || pending > 0) {
if (plan.big && !plan._ducked) {
plan._ducked = true;
this._duck(0.52, 0.26);
}
return played > 0 ? 'played' : 'pending';
}
return 'none';
}

// ── v10 SFX: public entry ───────────────────────────────────────────────
sfx(name, unit, data) {
if (this.muted) return;
if (!this.ctx) {
this._try();
if (!this.ctx) return;
}
try {
this._sfxEnsureLoaded().then(() => {
if (this.ctx && this._sfxUrls) this._sfxStartPreload();
});
} catch {}
if (name === 'over') return;
const plan = this._sfxPlan(name, unit, data);
const synthName = this._sfxLegacyName(name, unit, data);
if (this.sfxForceFallback) {
if (synthName) this._sfxSynth(synthName, unit, data);
return;
}
if (plan) {
// bank still loading: hold this cue until it resolves (then play sample or fall back)
if (!this._sfxUrls && !this._sfxBootDone && this._sfxBootPromise) {
const p = plan;
this._sfxBootPromise.then(() => {
if (this.sfxForceFallback) {
if (synthName) this._sfxSynth(synthName, unit, data);
return;
}
const r = this._sfxTryPlay(p);
if (r === 'none' && synthName) this._sfxSynth(synthName, unit, data);
});
return;
}
const r = this._sfxTryPlay(plan);
if (r !== 'none') return;
// sample unavailable or key missing from the bank -> fall back to the legacy synth cue
if (synthName) this._sfxSynth(synthName, unit, data);
return;
}
if (this._sfxFallbackActive() && synthName) this._sfxSynth(synthName, unit, data);
}

// ── legacy 8-bit synth cues (fallback for missing/failed samples) ───────
_sfxSynth(name, unit, data) {
if (this.muted) return;
if (!this.ctx) {
this._try();
if (!this.ctx) return;
}
const t = this.ctx.currentTime + 0.006;
const d = data || {};
switch (name) {

// ── UI / flow ──
case 'select':
this._p(988, t, 0.045, 0.2, 0.25);
this._p(1319, t + 0.055, 0.06, 0.2, 0.25);
break;
case 'confirm':
this._p(659, t, 0.07, 0.22, 0.25);
this._p(988, t + 0.065, 0.07, 0.22, 0.25);
this._p(1319, t + 0.13, 0.2, 0.24, 0.25, 0, 'note');
this._n(t + 0.13, 0.22, 0.14, 'highpass', 5200);
this._k(t, 0.4);
break;
case 'pickup': {
this._duck(0.55, 0.25);
[523, 659, 784, 1047, 1319].forEach((f, i) => {
this._p(f, t + i * 0.07, 0.28, 0.22, 0.25, 0, 'note');
this._t(f / 2, t + i * 0.07, 0.22, 0.16, 0, 'note');
});
this._p(1568, t + 0.36, 0.42, 0.18, 0.125, 0, 'note');
this._p(2093, t + 0.42, 0.36, 0.13, 0.125, 0, 'note');
this._n(t + 0.1, 0.6, 0.14, 'highpass', 6200, 9000);
this._k(t, 0.35);
this._k(t + 0.28, 0.4);
const tr = this._trait(d.weapon);
if (tr === 'frost') this._a([3520, 4186, 5274], t + 0.46, 0.05, 0.28, 0.08, 0.125, 'note');
else if (tr === 'lightning') {
this._n(t + 0.45, 0.12, 0.2, 'highpass', 5000);
this._p(2093, t + 0.46, 0.06, 0.1, 0.125, 1200);
} else if (tr === 'dark') {
this._t(73, t + 0.4, 0.45, 0.28, 36);
this._p(392, t + 0.44, 0.3, 0.09, 0.5, 330, 'note');
} else if (tr === 'sun') this._a([1568, 2093, 2637], t + 0.44, 0.05, 0.28, 0.08, 0.125, 'note');
break;
}
case 'swap':
this._n(t, 0.035, 0.28, 'bandpass', 2600, 1500, 1.3);
this._p(1047, t + 0.015, 0.07, 0.22, 0.25);
this._p(1568, t + 0.075, 0.09, 0.2, 0.25, 0, 'note');
this._t(523, t, 0.08, 0.18, 0);
break;
case 'start': {
this._duck(0.58, 0.12);
this._k(t, 0.55);
this._n(t, 0.2, 0.2, 'highpass', 4500);
[440, 659, 880, 1319].forEach((f, i) => {
this._p(f, t + i * 0.06, 0.16, 0.23, 0.25, 0, 'note');
this._p(f / 2, t + i * 0.06, 0.12, 0.1, 0.5);
});
break;
}
case 'round': {
this._duck(0.5, 0.16);
this._k(t, 0.62);
this._k(t + 0.27, 0.56);
this._n(t, 0.36, 0.22, 'highpass', 3800);
[294, 440, 587, 880].forEach((f, i) => {
this._p(f, t + i * 0.1, 0.28, 0.22, 0.25, 0, 'note');
this._t(f / 2, t + i * 0.1, 0.22, 0.22, 0, 'note');
});
break;
}
case 'reset':
this._t(220, t, 0.16, 0.14, 110);
this._n(t, 0.16, 0.09, 'lowpass', 1200, 300);
break;
case 'empty':
this._p(196, t, 0.07, 0.16, 0.5, 130);
this._n(t, 0.05, 0.07, 'lowpass', 500);
break;

// ── swordplay ──
case 'swing': {
const uid = this._uid(unit);
const fam = d.family || (unit && unit.weaponFamily) || '';
const hi = uid === 1 ? 1700 : 1400;
if (fam === 'heavy') {
this._n(t, 0.24, 0.4, 'bandpass', 360, 1450, 0.9);
this._n(t, 0.14, 0.18, 'lowpass', 800, 200, 0.7);
this._n(t, 0.07, 0.18, 'highpass', 4200);
this._t(130, t, 0.18, 0.22, 68);
this._p(760, t, 0.12, 0.13, 0.25, 260);
} else if (fam === 'twin') {
[0, 0.055].forEach((o, i) => {
this._n(t + o, 0.075, 0.24 - i * 0.03, 'bandpass', 1750 + i * 350, 3900 + i * 600, 1.3);
this._n(t + o, 0.04, 0.1, 'highpass', 5200);
this._p(1280 + i * 260, t + o, 0.06, 0.11, 0.25, 520);
});
} else if (fam === 'polearm') {
this._n(t, 0.22, 0.28, 'bandpass', 1150, 3700, 2.4);
this._n(t, 0.11, 0.1, 'highpass', 5000);
this._p(1500, t, 0.14, 0.1, 0.25, 620);
} else if (fam === 'scythe') {
this._n(t, 0.28, 0.3, 'bandpass', 520, 2300, 0.7);
this._n(t, 0.24, 0.2, 'bandpass', 1600, 5200, 0.7);
this._n(t, 0.12, 0.1, 'highpass', 3600);
this._p(880, t, 0.16, 0.11, 0.25, 300);
} else if (fam === 'ranged') {
const p = uid === 1 ? 0.86 : 1;
this._p(210 * p, t, 0.17, 0.26, 0.25, 118 * p);
this._p(420 * p, t, 0.11, 0.13, 0.125, 250 * p);
this._n(t, 0.045, 0.2, 'bandpass', 2700, 1600, 1.2);
this._n(t, 0.12, 0.08, 'highpass', 5000);
} else if (fam === 'sun') {
this._n(t, 0.18, 0.3, 'bandpass', 1200, 6000, 1.1);
this._n(t, 0.1, 0.16, 'highpass', 5600);
this._a([1568, 2093, 2637], t + 0.02, 0.03, 0.18, 0.11, 0.125, 'note');
this._t(330, t, 0.16, 0.18, 660, 'swell');
} else if (fam === 'fan') {
// 折扇：两下轻快「唰唰」+ 一声清亮扇骨
[0, 0.055].forEach((o, i) => {
this._n(t + o, 0.09, 0.23 - i * 0.04, 'bandpass', 1800 + i * 520, 4700, 1.35);
this._n(t + o, 0.045, 0.09, 'highpass', 5400);
});
this._p(1898, t, 0.08, 0.09, 0.25, 0, 'note');
} else {
this._n(t, 0.14, 0.3, 'bandpass', hi * 0.6, hi * 2.5, 1.15);
this._n(t, 0.08, 0.12, 'highpass', 5200);
this._p(1320, t, 0.09, 0.13, 0.25, 520);
}
break;
}
case 'hit': {
const exec = !!(d.execute || d.key === 'execute');
const grab = !!d.grab;
const ult = !!d.ult;
const counter = d.key === 'counter' || !!d.counter;
const chargeMax = d.key === 'chargeMax' || !!d.chargeMax;
const uid = this._uid(unit);
const hurt = uid === 0;
const family = d.family || '';
const trait = this._trait(d.weapon);
const fv = exec ? 0.15 : ult || grab ? 0.2 : 1; // family layers sit under big special hits
const w = Math.min(1.3, 0.82 + Math.min(0.45, (Number(d.damage) || 6) * 0.018));
const ex = exec ? 0.6 : 1; // execution layers stack on top of the base punch
this._duck(exec ? 0.14 : ult || grab ? 0.18 : family || trait ? 0.5 : 0.55, exec ? 0.22 : 0.11);
this._n(t, 0.16, 0.44 * w * ex, 'bandpass', 3400, 380, 0.8);
this._n(t, 0.035, 0.22 * w * ex, 'highpass', 5200);
this._t(hurt ? 130 : 155, t, 0.17, 0.52 * w * ex, 42);
this._p(hurt ? 430 : 540, t, 0.085, 0.2 * w * ex, 0.5, 78);
if (hurt) this._t(104, t + 0.015, 0.24, 0.3 * w * ex, 38);
if (family === 'heavy') {
this._k(t, 0.34 * fv);
this._t(118, t, 0.32, 0.36 * fv, 34);
this._n(t, 0.28, 0.3 * fv, 'lowpass', 900, 150, 0.7);
} else if (family === 'twin') {
[0.05, 0.098].forEach((o, i) => {
this._n(t + o, 0.045, (0.28 - i * 0.06) * fv, 'bandpass', 4300 + i * 700, 2500, 1.1);
this._p(1661 + i * 330, t + o, 0.06, (0.16 - i * 0.03) * fv, 0.25, 900);
});
} else if (family === 'polearm') {
this._n(t, 0.05, 0.32 * fv, 'highpass', 4600);
this._n(t, 0.17, 0.14 * fv, 'bandpass', 3100, 4300, 2.3);
this._p(1976, t, 0.14, 0.13 * fv, 0.125, 0, 'note');
} else if (family === 'scythe') {
this._n(t, 0.3, 0.3 * fv, 'bandpass', 700, 3000, 0.7);
this._n(t + 0.06, 0.26, 0.15 * fv, 'highpass', 3600, 7200);
this._p(620, t, 0.22, 0.1 * fv, 0.25, 240);
} else if (family === 'ranged') {
this._t(142, t, 0.17, 0.32 * fv, 55);
this._n(t, 0.08, 0.26 * fv, 'lowpass', 1600, 300, 0.8);
this._p(250, t, 0.11, 0.16 * fv, 0.5, 108);
this._n(t + 0.02, 0.06, 0.15 * fv, 'bandpass', 3700, 1900, 1.2);
} else if (family === 'sun') {
this._a([1319, 1976, 2637], t + 0.02, 0.028, 0.22, 0.11 * fv, 0.125, 'note');
this._n(t, 0.3, 0.18 * fv, 'highpass', 5200, 7600);
this._t(220, t, 0.22, 0.2 * fv, 440);
} else if (family === 'fan') {
// 扇子命中：轻脆的扇骨「嗒」+ 高音风铃
this._n(t, 0.08, 0.2 * fv, 'bandpass', 2600, 5200, 1.45);
this._p(1760, t + 0.01, 0.09, 0.12 * fv, 0.125, 0, 'note');
this._p(2637, t + 0.055, 0.11, 0.08 * fv, 0.125, 0, 'note');
}
if (trait === 'frost') {
this._p(3520, t + 0.01, 0.26, 0.09 * fv, 0.125, 0, 'note');
this._p(5274, t + 0.02, 0.22, 0.07 * fv, 0.125, 0, 'note');
this._n(t + 0.02, 0.18, 0.12 * fv, 'highpass', 6000, 8000);
} else if (trait === 'lightning') {
this._n(t, 0.06, 0.3 * fv, 'highpass', 5000);
this._p(2093, t + 0.015, 0.05, 0.16 * fv, 0.125, 900);
this._p(2794, t + 0.07, 0.05, 0.14 * fv, 0.125, 1200);
this._n(t + 0.06, 0.1, 0.2 * fv, 'highpass', 6500, 3000);
} else if (trait === 'dark') {
this._t(84, t + 0.02, 0.42, 0.4 * fv, 42);
this._p(392, t + 0.04, 0.3, 0.1 * fv, 0.5, 330, 'note');
this._p(466, t + 0.06, 0.28, 0.08 * fv, 0.25, 392, 'note');
this._n(t + 0.04, 0.36, 0.13 * fv, 'bandpass', 1200, 400, 1.4);
} else if (trait === 'sun') {
this._a([1568, 2093, 2637], t + 0.05, 0.03, 0.2, 0.07 * fv, 0.125, 'note');
}
if (d.hazard) {
this._p(1568, t, 0.1, 0.18, 0.125, 320);
this._n(t, 0.2, 0.2, 'highpass', 2400, 700);
}
if (grab) {
this._k(t, 0.58);
this._n(t, 0.36, 0.22, 'lowpass', 2000, 160, 0.8);
this._t(128, t, 0.46, 0.36, 34);
this._p(360, t, 0.3, 0.15, 0.25, 55);
}
if (ult) {
this._k(t, 0.68);
this._n(t, 0.42, 0.26, 'highpass', 4200, 500);
this._a([880, 1319, 1760], t + 0.02, 0.03, 0.24, 0.14, 0.125, 'note');
}
if (exec) {
this._k(t, 0.58);
this._k(t + 0.13, 0.38);
this._n(t, 0.52, 0.23, 'bandpass', 3000, 240, 0.7);
this._n(t, 0.4, 0.15, 'highpass', 5000, 600);
this._t(190, t, 0.68, 0.4, 31);
[880, 698, 587, 440, 330, 220, 165, 110].forEach((f, i) =>
this._p(f, t + 0.03 + i * 0.055, 0.16, 0.14, 0.25, f * 0.82),
);
this._p(2637, t + 0.02, 0.5, 0.05, 0.125, 0, 'note');
}
if (counter) {
this._a([1319, 1976, 2637], t + 0.02, 0.035, 0.3, 0.19, 0.125, 'note');
this._n(t + 0.01, 0.16, 0.18, 'highpass', 5600);
}
if (chargeMax) {
this._k(t + 0.02, 0.78);
this._t(150, t, 0.32, 0.4, 40);
this._p(220, t, 0.16, 0.18, 0.5, 58);
}
if (d.guardBreak && !exec) {
this._n(t + 0.02, 0.3, 0.32, 'highpass', 3800, 380);
[1047, 784, 587, 440, 294].forEach((f, i) =>
this._p(f, t + 0.02 + i * 0.038, 0.14, 0.16, 0.25, f * 0.62),
);
}
break;
}
case 'parry': {
this._duck(0.42, 0.16);
this._n(t, 0.03, 0.95, 'highpass', 6800);
this._n(t, 0.07, 0.65, 'bandpass', 7600, 4200, 1.8);
const ping = [
[1245, 0.3, 0.13, 0.25],
[1661, 0.26, 0.11, 0.125],
[2489, 0.43, 0.28, 0.125, 'note'],
[3136, 0.39, 0.25, 0.125, 'note'],
[3729, 0.35, 0.23, 0.125, 'note'],
[4699, 0.3, 0.19, 0.125],
[5588, 0.26, 0.16, 0.125],
[6645, 0.22, 0.13, 0.25],
];
ping.forEach(([f, dur, v, duty, env]) => this._p(f, t, dur, v, duty, 0, env));
this._p(3520, t + 0.03, 0.38, 0.1, 0.125, 0, 'note');
break;
}
case 'guard': {
this._duck(0.75, 0.07);
this._n(t, 0.16, 0.58, 'bandpass', 900, 560, 1.5);
this._n(t, 0.02, 0.045, 'bandpass', 1600, 1100, 1.6);
const clank = [
[523, 0.22, 0.26, 0.5],
[659, 0.2, 0.23, 0.5],
[784, 0.18, 0.2, 0.5],
[932, 0.16, 0.17, 0.5],
[1109, 0.14, 0.14, 0.5],
];
clank.forEach(([f, dur, v, duty]) => {
this._t(f, t, dur, v, 0, 'perc');
this._p(f, t, dur * 0.8, v * 0.2, duty);
});
this._t(165, t, 0.12, 0.32, 90);
if (d.armor) this._p(392, t + 0.02, 0.14, 0.13, 0.5);
break;
}
case 'guardbreak': {
this._duck(0.42, 0.16);
this._k(t, 0.8);
this._n(t, 0.34, 0.42, 'highpass', 3600, 360);
this._n(t, 0.2, 0.3, 'bandpass', 1800, 700, 0.8);
this._t(200, t, 0.34, 0.42, 46);
[1047, 784, 587, 440, 294].forEach((f, i) => this._p(f, t + i * 0.04, 0.16, 0.2, 0.25, f * 0.6));
break;
}
case 'perceive': {
this._duck(0.42, 0.2);
this._n(t, 0.22, 0.32, 'highpass', 1800, 7000);
this._n(t, 0.34, 0.16, 'bandpass', 5200, 900, 1.2);
[880, 1319, 1760, 2637].forEach((f, i) =>
this._p(f, t + i * 0.048, 0.5 - i * 0.06, 0.22 - i * 0.025, 0.125, 0, 'note'),
);
this._t(180, t, 0.5, 0.2, 360, 'swell');
this._p(3951, t + 0.19, 0.55, 0.075, 0.125, 0, 'note');
this._k(t, 0.45);
break;
}
case 'stagger': {
this._duck(0.4, 0.18);
this._k(t, 0.9);
this._t(180, t, 0.5, 0.5, 36);
this._n(t, 0.4, 0.35, 'lowpass', 3200, 220, 0.8);
[440, 349, 294, 220, 165].forEach((f, i) => this._p(f, t + i * 0.055, 0.2, 0.2 - i * 0.02, 0.5, f * 0.7));
break;
}
case 'evade': {
this._duck(0.55, 0.14);
this._t(158, t, 0.46, 1.28, 40);
this._t(78, t + 0.02, 0.4, 0.72, 34);
this._n(t, 0.3, 0.6, 'lowpass', 500, 110, 0.7);
this._n(t, 0.09, 0.055, 'bandpass', 650, 320, 1.0);
this._p(1976, t + 0.08, 0.16, 0.13, 0.125, 0, 'note');
this._p(2637, t + 0.12, 0.2, 0.1, 0.125, 0, 'note');
break;
}
case 'tired':
this._t(190, t, 0.18, 0.16, 90);
this._n(t, 0.16, 0.08, 'bandpass', 700, 300, 0.8);
break;
case 'revive':
this._n(t, 0.3, 0.1, 'highpass', 3000);
this._a([440, 587, 880, 1175], t, 0.065, 0.22, 0.18, 0.125, 'note');
this._t(220, t, 0.32, 0.18, 440, 'swell');
break;
case 'dummyReset':
this._p(660, t, 0.07, 0.16, 0.25);
this._p(880, t + 0.075, 0.1, 0.14, 0.25);
break;
case 'chargeStart':
this._t(220, t, 0.34, 0.18, 520, 'swell');
this._p(330, t, 0.3, 0.1, 0.125, 660, 'swell');
break;
case 'charge':
case 'charged': {
const full = name === 'charged';
this._p(full ? 880 : 660, t, 0.08, 0.18, 0.25);
this._p(full ? 1319 : 880, t + 0.07, full ? 0.2 : 0.1, 0.2, 0.25, 0, 'note');
if (full) this._n(t, 0.16, 0.14, 'highpass', 6000);
break;
}
case 'feint':
this._n(t, 0.09, 0.2, 'bandpass', 900, 2800, 1.4);
this._p(900, t, 0.07, 0.12, 0.25, 520);
break;
case 'fanout': {
// 飞扇脱手：短促破空 + 扇骨清响（回程由命中声表现）
this._p(1480, t, 0.07, 0.13, 0.25, 820);
this._n(t, 0.16, 0.22, 'bandpass', 1600, 5200, 1.45);
this._p(1976, t + 0.045, 0.09, 0.08, 0.125, 0, 'note');
break;
}
case 'blink':
this._n(t, 0.24, 0.36, 'bandpass', 3600, 180, 0.9);
this._p(1320, t, 0.22, 0.2, 0.25, 180);
this._p(2637, t, 0.06, 0.12, 0.125);
break;
case 'slam':
this._duck(0.5, 0.14);
this._k(t, 0.85);
this._t(130, t, 0.34, 0.46, 38);
this._n(t, 0.3, 0.34, 'lowpass', 2400, 160, 0.8);
this._p(220, t, 0.14, 0.18, 0.5, 60);
break;
case 'jump': {
const air = !!d.air;
this._p(air ? 440 : 330, t, 0.11, 0.14, 0.25, air ? 880 : 660);
this._n(t, 0.07, 0.08, 'highpass', 2500);
break;
}
case 'land':
this._n(t, 0.08, 0.2, 'lowpass', 700, 200);
this._t(150, t, 0.1, 0.24, 68);
break;
case 'dash': {
const back = !!d.back;
this._t(back ? 136 : 148, t, 0.42, 1.0, back ? 44 : 48);
this._t(back ? 72 : 78, t + 0.02, 0.38, 0.58, 38);
this._n(t, 0.28, 0.46, 'lowpass', 520, 130, 0.7);
this._n(t, 0.09, 0.05, 'bandpass', 650, 330, 1.0);
break;
}
case 'art':
this._duck(0.45, 0.16);
this._k(t, 0.65);
this._a([659, 988, 1319], t, 0.035, 0.22, 0.18, 0.25, 'note');
this._n(t, 0.2, 0.26, 'highpass', 3600);
break;
case 'stomp':
this._k(t, 0.7);
this._p(523, t, 0.08, 0.18, 0.25, 1047);
break;
case 'kipulse':
this._p(1175, t, 0.08, 0.18, 0.125, 1760);
this._n(t, 0.08, 0.2, 'highpass', 4800);
break;
case 'reflect':
this._duck(0.42, 0.16);
this._a([1319, 1976, 2637], t, 0.03, 0.25, 0.2, 0.125, 'note');
this._n(t, 0.16, 0.3, 'highpass', 5400);
break;
case 'rally':
this._p(880, t, 0.07, 0.12, 0.125, 1319);
break;
case 'chargeFlash':
this._p(1568, t, 0.12, 0.2, 0.125, 2093);
break;
case 'styleUp':
this._p(1047, t, 0.06, 0.12, 0.25, 1568);
break;

// ── boss / spells / round end ──
case 'awaken': {
const final = !!d.final;
this._duck(0.3, 0.5);
this._k(t, 0.9);
this._k(t + 0.22, 0.75);
this._k(t + 0.38, 0.7);
this._k(t + 0.6, final ? 0.95 : 0.7);
this._n(t, 0.6, 0.34, 'highpass', 3800, 600);
this._n(t + 0.6, final ? 0.9 : 0.5, 0.3, 'lowpass', 1400, 180);
this._t(196, t, 0.9, 0.44, 49);
this._a([392, 523, 659, 784], t, 0.11, 0.35, 0.2, 0.25, 'note');
if (final) {
this._t(110, t + 0.6, 1.4, 0.46, 35);
[784, 622, 523, 392, 294, 196].forEach((f, i) =>
this._p(f, t + 0.62 + i * 0.085, 0.32, 0.2, 0.25, f * 0.86),
);
this._n(t + 0.62, 0.7, 0.22, 'highpass', 5000, 800);
}
break;
}
case 'cast': {
const kind = d.kind || d.trial || '';
if (kind === 'lily' || kind === 'blossom') {
const dark = kind === 'blossom';
this._t(dark ? 196 : 220, t, 0.5, 0.14, dark ? 330 : 440, 'swell');
this._a(dark ? [880, 1175, 1568] : [988, 1319, 1760], t, 0.07, 0.26, 0.15, 0.125, 'note');
this._n(t, 0.35, 0.1, 'bandpass', dark ? 900 : 1500, dark ? 2400 : 3200, 1.2);
} else if (kind === 'ghost') {
this._p(300, t, 0.6, 0.18, 0.125, 700, 'swell');
this._n(t, 0.55, 0.16, 'bandpass', 500, 2000, 1.2);
this._t(160, t, 0.6, 0.2, 300, 'swell');
} else if (kind === 'quake') {
this._k(t, 0.35);
this._t(70, t, 0.55, 0.3, 110, 'swell');
this._n(t, 0.5, 0.24, 'lowpass', 220, 90, 0.7);
} else if (kind === 'arrow') {
[0, 0.06, 0.12, 0.18].forEach((o, i) => this._p(1200 + i * 180, t + o, 0.06, 0.16, 0.125, 2400 + i * 200));
this._n(t, 0.3, 0.2, 'bandpass', 1800, 4200, 1.2);
[0.04, 0.1, 0.16].forEach((o, i) => this._n(t + o, 0.04, 0.12, 'bandpass', 3200, 2000, 1.5));
} else if (kind === 'meteor') {
this._p(1900, t, 0.5, 0.16, 0.125, 500, 'swell');
this._n(t, 0.5, 0.14, 'bandpass', 3000, 800, 1.4);
this._t(90, t, 0.5, 0.24, 110, 'swell');
} else if (kind === 'gear') {
for (let i = 0; i < 5; i++) this._p(1100 + (i % 2) * 280, t + i * 0.045, 0.04, 0.13, 0.25, 0);
this._n(t, 0.3, 0.16, 'bandpass', 2200, 3600, 1.6);
this._t(140, t, 0.3, 0.16, 180, 'swell');
} else if (kind === 'sun') {
this._t(262, t, 0.65, 0.2, 262, 'swell');
this._a([523, 659, 784, 1047], t, 0.05, 0.4, 0.13, 0.25, 'note');
this._n(t, 0.5, 0.14, 'bandpass', 1200, 4200, 1.2);
} else {
this._t(180, t, 0.55, 0.22, 720, 'swell');
this._a([523, 659, 784, 1047], t, 0.055, 0.26, 0.16, 0.125, 'note');
this._n(t, 0.4, 0.12, 'bandpass', 1200, 4200, 1.2);
}
break;
}
case 'eruption': {
const kind = (unit && typeof unit === 'object' && unit.kind) || d.kind || '';
if (kind === 'lily' || kind === 'blossom') {
const dark = kind === 'blossom';
this._duck(0.62, 0.1);
this._a(dark ? [740, 880, 1175, 880] : [880, 1109, 1319, 1760], t, 0.055, 0.36, 0.15, 0.125, 'note');
this._t(dark ? 196 : 220, t, 0.45, 0.24, dark ? 260 : 330, 'swell');
this._n(t, 0.4, 0.2, 'bandpass', dark ? 800 : 1400, dark ? 2400 : 3200, 1.0);
this._n(t + 0.05, 0.3, 0.12, 'highpass', 3600, 7000);
} else if (kind === 'ghost') {
this._duck(0.65, 0.12);
this._p(300, t, 0.65, 0.24, 0.25, 760, 'swell');
this._p(520, t + 0.12, 0.5, 0.16, 0.125, 260, 'swell');
this._n(t, 0.6, 0.2, 'bandpass', 500, 2600, 1.2);
this._n(t + 0.1, 0.45, 0.12, 'highpass', 3000, 6000);
} else if (kind === 'quake') {
this._duck(0.5, 0.2);
this._k(t, 0.7);
this._t(80, t, 0.8, 0.5, 33);
this._n(t, 0.7, 0.36, 'lowpass', 360, 80, 0.7);
this._n(t + 0.18, 0.5, 0.22, 'lowpass', 300, 70, 0.7);
} else if (kind === 'arrow') {
this._duck(0.62, 0.1);
[0, 0.085, 0.17, 0.255, 0.34].forEach((o, i) => {
this._n(t + o, 0.13, 0.32, 'bandpass', 3400, 1100, 1.6);
this._p(1900 - i * 110, t + o, 0.06, 0.14, 0.125, 700);
this._t(150 - i * 7, t + o + 0.07, 0.18, 0.34, 60);
this._n(t + o + 0.07, 0.08, 0.22, 'lowpass', 1200, 300, 0.8);
});
this._t(110, t + 0.46, 0.22, 0.28, 56);
this._n(t + 0.46, 0.1, 0.16, 'lowpass', 1000, 250, 0.8);
} else if (kind === 'meteor') {
this._duck(0.32, 0.35);
this._p(1900, t, 0.52, 0.22, 0.125, 420, 'swell');
this._n(t, 0.52, 0.22, 'bandpass', 3200, 700, 1.4);
const b = t + 0.52;
this._k(b, 0.8);
this._k(b + 0.12, 0.42);
this._n(b, 0.95, 0.34, 'lowpass', 1800, 150, 0.7);
this._n(b, 0.56, 0.24, 'highpass', 3600, 500);
this._t(150, b, 0.9, 0.46, 34);
this._t(72, b + 0.08, 1.0, 0.4, 30);
this._p(300, b, 0.3, 0.15, 0.25, 60);
} else if (kind === 'gear') {
this._duck(0.6, 0.1);
for (let i = 0; i < 8; i++) {
this._p(1180 + (i % 2) * 340, t + i * 0.045, 0.04, 0.16 - i * 0.01, 0.25, 0);
this._n(t + i * 0.045, 0.035, 0.14, 'bandpass', 2600, 1900, 1.5);
}
this._n(t + 0.34, 0.25, 0.28, 'bandpass', 1600, 3200, 1.2);
this._t(130, t + 0.34, 0.26, 0.32, 70);
this._p(880, t + 0.34, 0.14, 0.18, 0.5, 420);
} else if (kind === 'sun') {
this._duck(0.38, 0.3);
this._t(262, t, 0.95, 0.34, 262, 'swell');
this._t(330, t, 0.95, 0.26, 330, 'swell');
this._t(392, t, 0.95, 0.22, 392, 'swell');
this._a([523, 659, 784, 1047, 1319], t + 0.05, 0.06, 0.5, 0.14, 0.25, 'note');
this._n(t, 0.8, 0.26, 'bandpass', 800, 6500, 1.0);
this._n(t + 0.25, 0.7, 0.16, 'highpass', 5200, 9000);
this._k(t, 0.45);
} else {
this._duck(0.62, 0.08);
this._k(t, 0.6);
this._n(t, 0.32, 0.34, 'bandpass', 2400, 260, 0.8);
this._t(190, t, 0.3, 0.34, 58);
this._p(720, t, 0.12, 0.18, 0.25, 190);
}
break;
}
case 'warning': {
const label = d.label;
this._duck(0.34, 0.2);
if (label === '破') {
this._k(t, 0.68);
[0, 0.16].forEach((o) => {
this._p(392, t + o, 0.17, 0.3, 0.5, 262);
this._p(784, t + o, 0.12, 0.12, 0.5, 523);
});
this._n(t, 0.26, 0.18, 'lowpass', 1300, 320);
} else if (label === '突') {
[0, 0.085].forEach((o) => this._p(1319, t + o, 0.075, 0.26, 0.125, 1568));
this._p(1568, t + 0.17, 0.11, 0.26, 0.125);
this._n(t, 0.22, 0.26, 'highpass', 2600, 6200);
this._n(t + 0.16, 0.14, 0.22, 'bandpass', 4200, 900, 1.2);
} else if (label === '投') {
[0, 0.15].forEach((o) => {
this._p(587, t + o, 0.13, 0.28, 0.25, 415);
this._p(415, t + o + 0.07, 0.11, 0.18, 0.25, 311);
});
this._t(170, t, 0.3, 0.24, 80);
this._n(t, 0.24, 0.18, 'bandpass', 900, 400, 0.9);
} else {
[0, 0.12].forEach((o) => {
this._p(880, t + o, 0.1, 0.24, 0.25);
this._p(1175, t + o + 0.05, 0.1, 0.2, 0.25);
});
}
break;
}
case 'super': {
const uid = this._uid(unit);
const enemy = uid === 1;
const fam = d.family || (unit && unit.weaponFamily) || '';
const trait = this._trait(d.weapon || (unit && unit.weapon));
const sv = 0.5; // family/trait flavour rides under the main super cue
this._duck(fam || trait ? 0.14 : 0.28, 0.3);
this._k(t, 0.9);
this._n(t, 0.5, 0.34, 'highpass', 4200, 800);
this._t(180, t, 0.6, 0.48, enemy ? 36 : 52);
const seq = enemy ? [784, 622, 523, 392, 294, 220] : [440, 659, 880, 1175, 1568, 1976];
seq.forEach((f, i) => {
this._p(f, t + i * 0.05, 0.28, 0.24, 0.25, 0, 'note');
this._p(f / 2, t + i * 0.05, 0.2, 0.1, 0.5);
});
this._n(t + 0.3, 0.4, 0.14, 'bandpass', 6000, 1200, 1.3);
if (fam === 'heavy') {
this._t(86, t, 0.55, 0.32 * sv, 34);
this._n(t, 0.4, 0.2 * sv, 'lowpass', 1000, 160, 0.7);
} else if (fam === 'twin') {
[0.34, 0.4].forEach((o, i) => {
this._n(t + o, 0.08, 0.22 * sv, 'bandpass', 4200 + i * 600, 2400, 1.2);
this._p(1760 + i * 330, t + o, 0.1, 0.15 * sv, 0.25, 1200);
});
} else if (fam === 'polearm') {
this._n(t + 0.24, 0.28, 0.24 * sv, 'bandpass', 1200, 4200, 2.2);
this._p(1976, t + 0.2, 0.24, 0.1 * sv, 0.125, 0, 'note');
} else if (fam === 'scythe') {
this._n(t + 0.15, 0.5, 0.26 * sv, 'bandpass', 500, 3000, 0.7);
this._n(t + 0.3, 0.35, 0.14 * sv, 'highpass', 3600, 7000);
} else if (fam === 'ranged') {
this._p(180, t + 0.05, 0.24, 0.2 * sv, 0.25, 110);
this._n(t + 0.05, 0.08, 0.18 * sv, 'bandpass', 2800, 1600, 1.2);
} else if (fam === 'sun') {
this._a([1568, 2093, 2637], t + 0.28, 0.04, 0.26, 0.1 * sv, 0.125, 'note');
this._n(t + 0.25, 0.4, 0.16 * sv, 'highpass', 5600, 8500);
} else if (fam === 'fan') {
// 回风·千羽：连续三声飞扇破空 + 上行风铃
[0.26, 0.37, 0.48].forEach((o, i) => {
this._n(t + o, 0.14, 0.22 * sv, 'bandpass', 1700 + i * 480, 5200, 1.25);
this._p(1568 + i * 330, t + o, 0.12, 0.11 * sv, 0.25, 0, 'note');
});
}
if (trait === 'frost') {
this._a([3520, 5274], t + 0.2, 0.06, 0.3, 0.08 * sv, 0.125, 'note');
this._n(t + 0.2, 0.3, 0.1 * sv, 'highpass', 6000, 8500);
} else if (trait === 'lightning') {
[0.2, 0.27, 0.33].forEach((o) => {
this._n(t + o, 0.06, 0.24 * sv, 'highpass', 5200);
this._p(2093 + o * 1000, t + o, 0.05, 0.13 * sv, 0.125, 900);
});
} else if (trait === 'dark') {
this._t(70, t + 0.2, 0.6, 0.3 * sv, 32);
this._p(392, t + 0.25, 0.4, 0.09 * sv, 0.5, 330, 'note');
this._n(t + 0.2, 0.5, 0.12 * sv, 'bandpass', 1100, 350, 1.4);
} else if (trait === 'sun') {
this._a([2637, 3136], t + 0.32, 0.05, 0.26, 0.07 * sv, 0.125, 'note');
}
break;
}
case 'finish':
this._duck(0.26, 0.3);
this._k(t, 0.86);
this._n(t, 0.5, 0.32, 'highpass', 4200, 500);
this._n(t, 0.4, 0.27, 'lowpass', 2400, 160, 0.8);
this._t(160, t, 0.6, 0.44, 36);
[440, 330, 220, 147].forEach((f, i) => this._p(f, t + i * 0.07, 0.26, 0.18, 0.5, f * 0.72));
break;
case 'over':
this._duck(0.5, 0.22);
if (unit === 0) {
this._k(t, 0.7);
this._n(t, 0.5, 0.22, 'highpass', 4500);
this._p(587, t, 0.5, 0.12, 0.25, 0, 'note');
this._p(880, t + 0.03, 0.44, 0.09, 0.125, 0, 'note');
this._p(1175, t + 0.1, 0.36, 0.075, 0.125, 0, 'note');
this._t(294, t, 0.32, 0.2, 0, 'note');
} else if (unit === 1) {
this._k(t, 0.85);
this._t(110, t, 0.55, 0.38, 36);
this._n(t, 0.4, 0.2, 'lowpass', 1400, 180);
this._p(220, t, 0.6, 0.13, 0.5, 0, 'note');
this._p(330, t + 0.02, 0.55, 0.1, 0.25, 0, 'note');
} else {
this._k(t, 0.6);
this._p(294, t, 0.5, 0.12, 0.25, 0, 'note');
this._p(440, t, 0.5, 0.1, 0.25, 0, 'note');
}
break;
}
}

// ── sequencer state ─────────────────────────────────────────────────────

_bind() {
if (typeof window === 'undefined' || !window.addEventListener) return;
const f = () => {
window.removeEventListener('pointerdown', f, true);
window.removeEventListener('keydown', f, true);
window.removeEventListener('touchstart', f, true);
if (!this.muted) this.unlock();
};
window.addEventListener('pointerdown', f, true);
window.addEventListener('keydown', f, true);
window.addEventListener('touchstart', f, true);
}

_try() {
if (this.ctx) return;
try {
if (typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.isActive)
this.unlock();
} catch {}
}

_timer() {
if (!this.timer) this.timer = setInterval(() => this._tick(), this._pump);
}

_halt() {
if (this.timer) {
clearInterval(this.timer);
this.timer = null;
}
this.pausedAt = this.ctx ? this.ctx.currentTime : 0;
}

_drop() {
const old = this.trackGain;
this.trackGain = null;
if (!old) return;
if (!this.ctx) {
try {
old.disconnect();
} catch {}
return;
}
const now = this.ctx.currentTime;
try {
old.gain.cancelScheduledValues(now);
old.gain.setValueAtTime(old.gain.value, now);
old.gain.linearRampToValueAtTime(0, now + 0.06);
} catch {}
setTimeout(() => {
try {
old.disconnect();
} catch {}
}, 300);
}

_stop() {
this._bgmStop();
if (this.timer) {
clearInterval(this.timer);
this.timer = null;
}
this._drop();
this.mode = 'idle';
this.tier = -1;
this.themeName = null;
this.track = null;
this.trackId = null;
this.pos = 0;
this.allScheduled = false;
this.finishedAt = 0;
this.pausedAt = 0;
}

_finish() {
if (this.debug) console.log('[sound] finished ' + this.trackId + ' loops=' + this.loops);
this._stop();
}

_begin(id) {
const tr = this._get(id);
if (!tr) {
this._stop();
return;
}
if (this.timer) {
clearInterval(this.timer);
this.timer = null;
}
this._drop();
this.track = tr;
this.trackId = id;
this.stepDur = tr.stepDur;
this.pos = 0;
this.loops = 0;
this.steps = 0;
this.scheduled = 0;
this.allScheduled = false;
this.finishedAt = 0;
this.pausedAt = 0;
if (this.ctx && !this.muted) this._play();
}

_play() {
const c = this.ctx;
if (this._bgmKey) this._bgmEnsureActive();
if (!c || this.muted || !this.track) return;
if (!this.trackGain) {
this.trackGain = c.createGain();
this.trackGain.gain.value = 1;
this.trackGain.connect(this.musicBus);
}
const now = c.currentTime;
if (this.allScheduled) {
if (this.pausedAt) {
this.finishedAt += Math.max(0, now - this.pausedAt);
this.pausedAt = 0;
}
if (this.finishedAt <= now) {
this._finish();
return;
}
this._timer();
return;
}
if (this.timer) return;
if (this.pausedAt) {
this.pausedAt = 0;
this.nextTime = now + 0.07;
} else this.nextTime = now + 0.08;
this._timer();
this._tick();
}

_vis() {
if (!this.ctx || (typeof document !== 'undefined' && document.hidden)) return;
if (this.ctx.state !== 'running') {
const p = this.ctx.resume();
if (p && p.catch) p.catch(() => {});
}
// v12：切回前台时，若当前是 Suno 样本循环（无合成 track），确保样本声部还在。
if (!this.muted && this._bgmKey && !this.track) {
this._bgmEnsureActive();
return;
}
if (!this.muted && this.track) {
this.nextTime = this.ctx.currentTime + 0.07;
this.pausedAt = 0;
this._play();
}
}

_tick() {
const c = this.ctx;
if (!c || !this.track || this.muted) return;
if (typeof document !== 'undefined' && document.hidden) return;
if (c.state !== 'running') {
if (!this._resuming) {
this._resuming = true;
const p = c.resume();
if (p && p.then) p.then(() => (this._resuming = false), () => (this._resuming = false));
else this._resuming = false;
}
return;
}
const now = c.currentTime;
if (this.allScheduled) {
if (now >= this.finishedAt) this._finish();
return;
}
if (this.nextTime < now - 0.12 || this.nextTime > now + 0.8) this.nextTime = now + 0.05;
const until = now + this._lookahead;
let guard = 0;
while (this.nextTime < until && guard++ < 80) {
this._step(this.pos, this.nextTime);
this.nextTime += this.stepDur;
this.pos++;
if (this.pos >= this.track.len) {
if (this.track.loop) {
this.pos = 0;
this.loops++;
} else {
this.pos = 0;
this.allScheduled = true;
this.finishedAt = this.nextTime + 0.55;
break;
}
}
}
}

_step(pos, t) {
const ch = this.track.channels;
const dest = this.trackGain || this.musicBus;
this.steps++;
const lead = ch.lead.at[pos];
if (lead) {
this._pulse(lead.f, t, Math.max(0.05, lead.len * this.stepDur * 0.9), ch.lead.vol, ch.lead.duty, {
dest,
env: 'note',
vib: ch.lead.vib,
attack: 0.003,
});
this.scheduled++;
}
const harm = ch.harm.at[pos];
if (harm) {
this._pulse(harm.f, t, Math.max(0.035, harm.len * this.stepDur * 0.62), ch.harm.vol, ch.harm.duty, {
dest,
env: 'note',
attack: 0.002,
});
this.scheduled++;
}
const bass = ch.bass.at[pos];
if (bass) {
this._tri(bass.f, t, Math.max(0.05, bass.len * this.stepDur * 0.88), ch.bass.vol, {
dest,
env: 'note',
attack: 0.003,
});
this.scheduled++;
}
const kit = ch.kit.at[pos];
if (kit) {
for (let i = 0; i < kit.length; i++) {
this._drum(kit[i], t, ch.kit.gain, dest);
this.scheduled++;
}
}
}

_drum(c, t, g, dest) {
switch (c) {
case 'k':
this._k(t, 0.66 * g, dest);
break;
case 's':
this._s(t, 0.46 * g, dest);
break;
case 'h':
this._h(t, 0.2 * g, dest, false);
break;
case 'o':
this._h(t, 0.24 * g, dest, true);
break;
case 'c':
this._c(t, 0.34 * g, dest);
break;
case 't':
this._m(t, 0.56 * g, dest);
break;
case 'b':
this._b(t, 0.3 * g, dest);
break;
}
}

_duck(a = 0.55, hold = 0.1) {
if (!this.ctx || !this.musicBus || this.mode === 'idle') return;
const g = this.musicBus.gain;
const now = this.ctx.currentTime;
try {
g.cancelScheduledValues(now);
g.setTargetAtTime(this._mus * a, now, 0.004);
g.setTargetAtTime(this._mus, now + hold, 0.055);
} catch {}
}

_blip(muting) {
if (!this.ctx || !this.main) return;
const t = this.ctx.currentTime + 0.006;
if (muting) this._p(1040, t, 0.085, 0.24, 0.25, 520);
else {
this._p(660, t, 0.065, 0.2, 0.25, 990);
this._p(1320, t + 0.07, 0.09, 0.2, 0.25);
}
}

_uid(u) {
const i = u && typeof u === 'object' ? u.id : u;
return typeof i === 'number' ? i : -1;
}

_trait(w) {
if (!w) return '';
const T = {
shimotsuki: 'frost',
shimohane: 'frost',
raikiri: 'lightning',
eclipse: 'dark',
eclipseTrue: 'dark',
kyuyu: 'dark',
yofukuro: 'dark',
onibi: 'dark',
gokuen: 'sun',
suzaku: 'sun',
amaterasu: 'sun',
};
w = String(w);
return T[w] || T[w.toLowerCase()] || '';
}

// ── synth voices ────────────────────────────────────────────────────────

_wave(duty) {
let w = this.waves[duty];
if (w) return w;
const n = 32;
const re = new Float32Array(n + 1);
const im = new Float32Array(n + 1);
for (let i = 1; i <= n; i++) re[i] = (4 / (Math.PI * i)) * Math.sin(Math.PI * i * duty);
w = this.ctx.createPeriodicWave(re, im);
this.waves[duty] = w;
return w;
}

_env(dest, t, dur, vol, mode = 'note', attack = 0.004) {
const g = this.ctx.createGain();
const a = Math.min(attack, Math.max(0.0015, dur * 0.4));
const v = Math.max(0.0002, vol);
g.gain.setValueAtTime(0.0001, t);
if (mode === 'perc') {
g.gain.linearRampToValueAtTime(v, t + a);
g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.012, dur));
} else if (mode === 'swell') {
g.gain.linearRampToValueAtTime(v, t + Math.max(a, dur * 0.72));
g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.012, dur));
} else {
const rel = Math.min(0.022, Math.max(0.006, dur * 0.28));
const decayEnd = t + Math.max(a + 0.002, Math.min(dur - rel, dur * 0.58));
const holdEnd = t + Math.max(decayEnd - t + 0.001, dur - rel);
g.gain.linearRampToValueAtTime(v, t + a);
g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.7), decayEnd);
g.gain.setValueAtTime(Math.max(0.0002, vol * 0.6), holdEnd);
g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
g.connect(dest);
return g;
}

_pulse(freq, t, dur, vol, duty, o = {}) {
const c = this.ctx;
if (!c) return;
const f = Math.max(20, freq);
const osc = c.createOscillator();
osc.setPeriodicWave(this._wave(duty || 0.25));
osc.frequency.setValueAtTime(f, t);
if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur * (o.glide || 0.9));
const env = this._env(o.dest || this.main, t, dur, vol, o.env || 'perc', o.attack === undefined ? 0.004 : o.attack);
osc.connect(env);
if (o.vib && dur > 0.32) {
const lfo = c.createOscillator();
const amp = c.createGain();
lfo.type = 'sine';
lfo.frequency.value = o.vibRate || 5.4;
amp.gain.setValueAtTime(0, t);
amp.gain.linearRampToValueAtTime(o.vib, t + Math.min(0.18, dur * 0.45));
lfo.connect(amp);
amp.connect(osc.detune);
lfo.start(t);
lfo.stop(t + dur + 0.02);
}
osc.start(t);
osc.stop(t + dur + 0.02);
}

_tri(freq, t, dur, vol, o = {}) {
const c = this.ctx;
if (!c) return;
const osc = c.createOscillator();
osc.type = 'triangle';
osc.frequency.setValueAtTime(Math.max(20, freq), t);
if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur * (o.glide || 0.9));
const env = this._env(o.dest || this.main, t, dur, vol, o.env || 'note', o.attack === undefined ? 0.004 : o.attack);
osc.connect(env);
osc.start(t);
osc.stop(t + dur + 0.02);
}

_noise(t, dur, vol, o = {}) {
const c = this.ctx;
if (!c || !this.noise) return;
const src = c.createBufferSource();
src.buffer = this.noise;
src.loop = true;
let node = src;
if (o.type) {
const f = c.createBiquadFilter();
f.type = o.type;
f.Q.value = o.q === undefined ? 0.7 : o.q;
f.frequency.setValueAtTime(Math.max(20, o.from || 2000), t);
if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur * 0.9);
src.connect(f);
node = f;
}
const env = this._env(o.dest || this.main, t, dur, vol, o.env || 'perc', o.attack === undefined ? 0.001 : o.attack);
node.connect(env);
src.start(t, Math.random() * 1.8);
src.stop(t + dur + 0.03);
}

_p(f, t, d, v, duty, to, env, dest) {
this._pulse(f, t, d, v, duty || 0.25, { to: to || 0, env: env || 'perc', dest, attack: 0.002 });
}

_t(f, t, d, v, to, env, dest) {
this._tri(f, t, d, v, { to: to || 0, env: env || 'perc', dest });
}

_n(t, d, v, type, from, to, q, dest) {
this._noise(t, d, v, { type, from: from || 2000, to, q: q === undefined ? 0.7 : q, dest });
}

_a(fs, t, step, d, v, duty, env) {
for (let i = 0; i < fs.length; i++) this._p(fs[i], t + i * step, d, v, duty || 0.25, 0, env || 'note');
}

_k(t, v = 0.6, dest) {
const d = dest || this.main;
this._tri(170, t, 0.16, v, { to: 46, env: 'perc', attack: 0.002, dest: d, glide: 0.7 });
this._noise(t, 0.04, v * 0.42, { type: 'lowpass', from: 1200, to: 260, q: 0.6, dest: d });
}

_s(t, v = 0.45, dest) {
const d = dest || this.main;
this._noise(t, 0.15, v, { type: 'bandpass', from: 2400, to: 1500, q: 0.7, dest: d });
this._tri(230, t, 0.09, v * 0.6, { to: 150, env: 'perc', attack: 0.001, dest: d });
}

_h(t, v = 0.2, dest, open = false) {
this._noise(t, open ? 0.18 : 0.045, v, { type: 'highpass', from: 7200, q: 0.5, dest: dest || this.main });
}

_c(t, v = 0.32, dest) {
const d = dest || this.main;
this._noise(t, 0.55, v, { type: 'highpass', from: 4200, q: 0.5, dest: d, attack: 0.002 });
this._noise(t, 0.22, v * 0.6, { type: 'bandpass', from: 6500, q: 1.2, dest: d });
}

_m(t, v = 0.5, dest) {
const d = dest || this.main;
this._tri(150, t, 0.2, v, { to: 82, env: 'perc', attack: 0.002, dest: d, glide: 0.8 });
this._noise(t, 0.05, v * 0.25, { type: 'lowpass', from: 900, to: 300, dest: d });
}

_b(t, v = 0.25, dest) {
const d = dest || this.main;
this._pulse(1040, t, 0.045, v, 0.25, { to: 760, env: 'perc', dest: d, attack: 0.001 });
this._noise(t, 0.035, v * 0.5, { type: 'bandpass', from: 3200, q: 1.5, dest: d });
}

// ── pattern loading ─────────────────────────────────────────────────────

_get(id) {
if (id in this._cache) return this._cache[id];
const def = TRACKS[id];
const tr = def ? this._build(id, def) : null;
this._cache[id] = tr;
return tr;
}

_build(id, def) {
const order = def.order || ['A', 'B'];
const names = ['lead', 'harm', 'bass', 'kit'];
const secs = {};
for (const sn of Object.keys(def.sections)) {
const sec = def.sections[sn];
const chs = {};
let steps = 0;
for (const cn of names) {
const raw = sec[cn];
if (typeof raw !== 'string') throw new Error(id + '/' + sn + '/' + cn + ' missing');
const bars = raw.split('|').map((s) => s.trim()).filter(Boolean);
if (!bars.length) throw new Error(id + '/' + sn + '/' + cn + ' empty');
const evs = [];
for (let bi = 0; bi < bars.length; bi++) {
const where = id + '/' + sn + '/' + cn + ' bar ' + (bi + 1);
if (cn === 'kit') {
const b = bars[bi].replace(/\s+/g, '');
if (b.length !== 16) throw new Error(where + ': kit length ' + b.length);
for (const c of b) {
if (c === '.') evs.push(null);
else if (c === 'x') evs.push('kh');
else if (c === 'w') evs.push('ckh');
else if (c === 'q') evs.push('ck');
else if ('kshoctb'.indexOf(c) >= 0) evs.push(c);
else throw new Error(where + ': bad drum ' + c);
}
continue;
}
const barAt = new Array(16).fill(null);
let pos = 0;
for (const tk of bars[bi].split(/\s+/)) {
let m = /^r(?::(\d+))?$/.exec(tk);
if (m) {
pos += m[1] ? +m[1] : 1;
continue;
}
m = /^([A-G][#b]?-?\d)(?::(\d+))?$/.exec(tk);
if (!m) throw new Error(where + ': bad token ' + tk);
const n = m[2] ? +m[2] : 1;
if (pos + n > 16) throw new Error(where + ': overflow ' + tk);
barAt[pos] = { f: this._f(m[1]), len: n };
pos += n;
}
if (pos !== 16) throw new Error(where + ': sums to ' + pos);
evs.push(...barAt);
}
if (!steps) steps = evs.length;
else if (evs.length !== steps) throw new Error(id + '/' + sn + '/' + cn + ': length ' + evs.length + ' vs ' + steps);
chs[cn] = evs;
}
secs[sn] = { steps, chs };
}
for (const s of order) if (!secs[s]) throw new Error(id + ': missing section ' + s);
let total = 0;
for (const s of order) total += secs[s].steps;
const at = {};
for (const cn of names) {
const flat = new Array(total).fill(null);
let off = 0;
for (const s of order) {
const arr = secs[s].chs[cn];
for (let i = 0; i < arr.length; i++) flat[off + i] = arr[i];
off += arr.length;
}
at[cn] = flat;
}
const bpm = def.bpm || 120;
const mix = Object.assign({ lead: 0.24, harm: 0.08, bass: 0.34, kit: 0.9 }, def.mix || {});
return {
id,
name: def.name || id,
bpm,
loop: def.loop !== false,
stepDur: 60 / bpm / 4,
len: total,
bars: Math.round(total / 16),
channels: {
lead: { duty: def.leadDuty || 0.25, vol: mix.lead, vib: def.vibrato || 0, at: at.lead },
harm: { duty: def.harmDuty || 0.125, vol: mix.harm, at: at.harm },
bass: { vol: mix.bass, at: at.bass },
kit: { gain: mix.kit, at: at.kit },
},
};
}

_f(note) {
const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
if (!m) return 0;
const semis = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
return 440 * Math.pow(2, ((Number(m[3]) + 1) * 12 + semis + acc - 69) / 12);
}
}
