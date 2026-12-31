// Path to Olympus · shared game rules (Nov 2026).
// One copy of the rules for the server and the standalone web/Android app. The iPhone app's Swift engine mirrors these;
// the tests in rules.test.mjs and GameEngineTests.swift check the same numbers.
// Pure functions only: no browser, storage or network. Dates are "YYYY-MM-DD" keys in the player's time zone.
// Seasons are frozen before launch: no season bonus, beast fights, beast quest or season pass, and the season shows as Coming Soon.
// To start Season 1, set SEASONS_LIVE to true and EPOCH to the Monday it begins.
const SEASONS_LIVE=false;
const RULES_VERSION=2;   // bump on any scoring/rotation change; server, Swift and web must match
// The shop (Ananipsis + Shrine) is closed before launch and shows as Coming Soon. Set true to open it.
const SHOP_LIVE=false;
// Beta builds show the money note on the first welcome screen.
const BETA=true;
const EPOCH='2026-10-12';
const SEASON_DAYS=42, TIER_XP=150, TIERS=20, SEASON_BONUS=0.25;
const HS_DAYS=14, FREEZE_AFTER=14;
const AREAS={upper:'Upper body',lower:'Lower body',back:'Back',core:'Core',full:'Full body',cardio:'Cardio',mobility:'Mobility',recovery:'Recovery'};
const ALL=Object.keys(AREAS);
// Seasonal beasts: each one is a six-week body-area focus, rotating forever.
const BEASTS=[
 {n:'The Minotaur',s:'Minotaur',areas:['upper'],f:'Upper body: chest, shoulders, arms',d:'The bull-man of the Labyrinth. Out-muscle him.',c:'#8E3B2E',ini:'M',
  q:{t:'Minotaur’s trial',s:'2 upper body workouts',v:w=>w.a.upper,g:2,r:70}},
 {n:'The Harpies',s:'Harpy',areas:['cardio'],f:'Cardio and conditioning',d:'Storm-winged thieves. Outrun the flock.',c:'#4B5FB0',ini:'H',
  q:{t:'Outfly the Harpies',s:'100 cardio minutes',v:w=>w.cmin,g:100,r:70}},
 {n:'The Nemean Lion',s:'Lion',areas:['lower'],f:'Lower body: legs and glutes',d:'Its hide turns every blade. Only strong legs bring it down.',c:'#A9741F',ini:'L',
  q:{t:'The Lion’s hunt',s:'2 lower body workouts',v:w=>w.a.lower,g:2,r:70}},
 {n:'The Cyclops',s:'Cyclops',areas:['core'],f:'Core: the center everything depends on',d:'One great eye, one great center. Strike it there.',c:'#7A5A3A',ini:'C',
  q:{t:'Blind the Cyclops',s:'2 core workouts',v:w=>w.a.core,g:2,r:70}},
 {n:'Cerberus',s:'Cerberus',areas:['back'],f:'Back and posterior chain',d:'Three heads guard the gate. A strong back gets you past.',c:'#3D3F78',ini:'Ce',
  q:{t:'Pass the gate',s:'2 back workouts',v:w=>w.a.back,g:2,r:70}},
 {n:'Medusa',s:'Gorgon',areas:['mobility'],f:'Mobility and flexibility',d:'Her gaze turns muscle to stone. Stay supple.',c:'#4E6B2E',ini:'Me',
  q:{t:'Break the stone',s:'2 mobility sessions',v:w=>w.a.mobility,g:2,r:70}},
 {n:'The Chimera',s:'Chimera',areas:ALL,f:'Hybrid: strength, cardio and mobility',d:'Lion, goat and serpent in one. Beat all three heads each week.',c:'#9B3F86',ini:'Ch',
  q:{t:'Three heads',s:'Strength, cardio and mobility this week',v:w=>(w.str>0)+(w.cmin>0)+(w.a.mobility>0),g:3,r:70}},
 {n:'The Hydra',s:'Hydra',areas:['full'],f:'Full body',d:'It grows a head for every area you skip.',c:'#2E7D5B',ini:'Hy',
  q:{t:'Cut every head',s:'Train 4 different areas',v:w=>Object.keys(w.a).filter(k=>w.a[k]>0).length,g:4,r:70}}];
const LAIR=['The hunt begins','Into the lair','First blood','The beast rages','Last defenses','The final stand'];

// Paths: the body you're training toward. +20% XP on the path's areas and a weekly path quest.
const PATHS={
 might:{n:'Might',d:'Size and strength',areas:['upper','lower','back'],b:.2,
  q:{t:'Path of Might',s:'3 strength workouts',v:w=>w.str,g:3,r:50}},
 endurance:{n:'Endurance',d:'Lean, fast and tireless',areas:['cardio'],b:.2,
  q:{t:'Path of Endurance',s:'120 cardio minutes',v:w=>w.cmin,g:120,r:50}},
 finesse:{n:'Finesse',d:'Agile, balanced and supple',areas:['mobility','core'],b:.2,
  q:{t:'Path of Finesse',s:'2 mobility or core sessions',v:w=>w.a.mobility+w.a.core,g:2,r:50}},
 toning:{n:'Toning',d:'Athletic and defined',areas:['full','core','cardio'],b:.2,
  q:{t:'Path of Toning',s:'1 full-body or core + 1 cardio',v:w=>((w.a.full+w.a.core)>0)+(w.cmin>0),g:2,r:50}},
 neutral:{n:'Balance',d:'A little of everything',areas:ALL,b:.1,
  q:{t:'Path of Adonis',s:'Train 3 different areas',v:w=>Object.keys(w.a).filter(k=>w.a[k]>0).length,g:3,r:50}}};
const PATH_ORDER=['might','endurance','finesse','toning'];
const ARCHETYPES={mind:'Mind',body:'Body',spirit:'Spirit',none:'Neutral'};
// Gods: three per path, one each of Mind, Body and Spirit, plus Adonis (neutral).
const GODS=[
 {k:'zeus',n:'Zeus',p:'might',e:'spirit',c:'#2F4F9E',d:'King of the gods. Raw power.',title:'Stormcaller'},
 {k:'poseidon',n:'Poseidon',p:'might',e:'body',c:'#1C6A84',d:'Lord of the sea. Unshakable strength.',title:'Tidebreaker'},
 {k:'athena',n:'Athena',p:'might',e:'mind',c:'#8A6A2F',d:'Goddess of the war craft. Disciplined strength.',title:'Shieldbearer'},
 {k:'apollo',n:'Apollo',p:'endurance',e:'spirit',c:'#B07A12',d:'God of the sun. Runs from dawn to dusk.',title:'Sunrunner'},
 {k:'artemis',n:'Artemis',p:'endurance',e:'body',c:'#4F62A0',d:'Huntress of the moon that pulls the tides.',title:'Moonhunter'},
 {k:'hephaestus',n:'Hephaestus',p:'endurance',e:'mind',c:'#963F1C',d:'The smith. Works the forge without rest.',title:'Forgeheart'},
 {k:'hermes',n:'Hermes',p:'finesse',e:'mind',c:'#2F7EA8',d:'The messenger. Quick, light and nimble.',title:'Swiftfoot'},
 {k:'aphrodite',n:'Aphrodite',p:'finesse',e:'body',c:'#B4466A',d:'Born from the sea foam. Grace and poise.',title:'Seafoam'},
 {k:'hades',n:'Hades',p:'finesse',e:'spirit',c:'#433A63',d:'Lord of the underworld. Patient and controlled.',title:'Shade-walker'},
 {k:'hera',n:'Hera',p:'toning',e:'mind',c:'#6E4699',d:'Queen of the gods. Poised and defined.',title:'Queenmother'},
 {k:'dionysus',n:'Dionysus',p:'toning',e:'spirit',c:'#7A2E5C',d:'God of the vine and the revel. Lean and lively.',title:'Revelkeeper'},
 {k:'ares',n:'Ares',p:'toning',e:'body',c:'#9B2B2B',d:'God of war. Hard and battle-ready.',title:'Warborn'},
 {k:'adonis',n:'Adonis',p:'neutral',e:'none',c:'#2C7A56',d:'The balanced default. A little of everything.',title:'The Fair'}];
// Devotion: a bond with each god. Cosmetic and story only; it never changes XP or damage.
const DEV_TIERS=[{n:'New Follower',at:0},{n:'Initiate',at:100},{n:'Devotee',at:300},{n:'Disciple',at:700},{n:'Oracle',at:1300},{n:'Hierophant',at:2200},{n:'Sage',at:3400},{n:'Ascendant',at:6000},{n:'Apotheosis',at:10000}];
const DEV_LINES=['{g} has noticed you.','{g} knows your name.','{g} watches you train.','{g} trusts you.','{g} speaks through you.','{g} walks beside you.','{g} calls you an equal.','{g} opens the gates of Olympus to you.','{g} names you among the gods.'];
const DEV_TICK=10;                // each day you train, your god's bond grows
const PS_REWARD=[0,3,5,10,20,40,60,80,100]; // Pathstones for reaching each devotion tier (one shared wallet)
// Shrine: per-god cosmetics, locked by devotion tier, bought with Pathstones.
const SHOP=[
 {id:'icon0',k:'icon',v:0,tier:1,price:1,l:'Initiate icon'},
 {id:'icon1',k:'icon',v:1,tier:2,price:2,l:'Archetype icon'},
 {id:'icon2',k:'icon',v:2,tier:2,price:2,l:'Gilded icon'},
 {id:'title',k:'title',tier:2,price:3,l:'Title'},
 {id:'pal1',k:'pal',v:1,tier:3,price:10,l:'Card palette I'},
 {id:'pal2',k:'pal',v:2,tier:4,price:10,l:'Card palette II'},
 {id:'app',k:'app',tier:6,price:100,l:'Sage app icon'},
 {id:'pal3',k:'pal',v:3,tier:7,price:30,l:'Radiant card palette'},
 {id:'title2',k:'title',tier:8,price:50,l:'Olympian title'}];
const titleOf=(it,g)=>it.id==='title2'?'Olympian of '+g.n:g.title;
// Otto (short for Autolycus), the shop cat: tip him one Coin a day. A secret relationship; only the cat's behavior shows how far along you are.
const CAT_TIERS=[{at:0,line:'Otto ignores you.'},{at:1,line:'Otto glances at your coin.'},{at:5,line:'Otto lets you scratch behind his ears.'},
 {at:15,line:'Otto purrs when you walk in.'},{at:30,line:'Otto follows you around the stall.'},{at:60,line:'Otto curls up on your coin pouch.'},
 {at:100,line:'Otto waits for you by the door.'},{at:250,line:'Otto leaves a stolen trinket at your feet.'},{at:500,line:'Otto sleeps in your shadow.'},{at:1000,line:'Otto has chosen you.'}];
const CAT_ICON_AT=30, CAT_TITLE_AT=1000, CAT_TITLE='Chosen of Autolycus';
const catTier=n=>{let t=0;CAT_TIERS.forEach((x,i)=>{if(n>=x.at)t=i});return t};
const CLOCK_XP=10;
const COIN={clock:1,quest:5,lair:5,raid:20,pass:10,recovery:1}; // placeholder Coin amounts
const REWARDS={1:{k:'title',v:'Mortal'},4:{k:'skin',v:'cobalt',l:'Aegean card'},5:{k:'title',v:'Hoplite'},
 8:{k:'skin',v:'ember',l:'Bronze card'},10:{k:'title',v:'Hero'},12:{k:'skin',v:'forest',l:'Laurel card'},
 15:{k:'title',v:'Demigod'},18:{k:'skin',v:'gold',l:'Golden card'},20:{k:'slayer'}};
// Difficulty 1–5 (5 hardest): XP per minute.
const EFFORT=[{k:1,l:'1',m:1},{k:2,l:'2',m:1.5},{k:3,l:'3',m:2},{k:4,l:'4',m:2.5},{k:5,l:'5',m:3}];
const ACTS={cardio:['Elliptical','Walk','Bike','Run','Rowing','Class','Other'],strength:['Machines','Free weights','Bodyweight','Class','Other'],mobility:['Stretching','Yoga','Foam rolling','Other'],recovery:['Sauna','Cold plunge','Massage','Breathwork','Other']};
// Strength work is logged as sets, reps and weight; everything else by time.
// A set counts as 3 minutes of training (the set plus rest), so XP and the recovery rule work the same way.
const SET_ACTS=['Machines','Free weights','Bodyweight'], SET_MIN=3;
const MAX_ACTS=10; // most activities one logged workout can hold
// Late logging: a workout logged 0–3 days after its date earns full rewards, 4–7 days earns 25%, and 8+ days is kept as a record only.
// The cut applies to XP, clock-in, devotion, and how much it counts toward quests, streaks and the freeze history.
const lateFactor=(date,logged)=>{const age=dn(logged)-dn(date);return age<=3?1:age<=7?.25:0};
const fOf=w=>typeof w.late==='number'?w.late:1;
// Walk the Path: log live at the gym, set by set. Live sessions earn +10% XP if they last at least 10 minutes,
// and count toward the weekly Walk the Path quest.
const LIVE_BONUS=.1, LIVE_MIN_MINUTES=10, LIVEKEY='olympus.v3.live';
const lateLabel=f=>f===1?'':f>0?'Late · 25% rewards':'Late · record only';
const isSetAct=a=>SET_ACTS.includes(a);
const EXERCISES={
 upper:{Machines:['Chest press','Incline press','Shoulder press','Pec fly','Bicep curl','Tricep extension','Tricep pushdown'],
  'Free weights':['Bench press','Dumbbell press','Overhead press','Curl','Tricep extension','Lateral raise'],
  Bodyweight:['Push-ups','Dips','Pike push-ups']},
 lower:{Machines:['Leg press','Leg extension','Leg curl','Abduction','Adduction','Calf raise','Glute kickback','Hip thrust'],
  'Free weights':['Squat','Deadlift','Lunges','Goblet squat','Hip thrust','Calf raise'],
  Bodyweight:['Squats','Lunges','Glute bridges','Step-ups','Calf raises']},
 back:{Machines:['Row','Lat pulldown','Back extension','Assisted pull-up','Rear delt fly'],
  'Free weights':['Deadlift','Bent-over row','One-arm row','Shrugs'],
  Bodyweight:['Pull-ups','Chin-ups','Inverted rows','Supermans']},
 core:{Machines:['Ab crunch','Rotary torso','Cable crunch','Leg raise'],
  'Free weights':['Weighted crunch','Russian twist','Side bend','Woodchop'],
  Bodyweight:['Crunches','Leg raises','Bicycle crunches','Mountain climbers']},
 full:{Machines:['Smith squat','Cable row','Woodchop','Circuit'],
  'Free weights':['Kettlebell swing','Clean and press','Thrusters','Deadlift','Farmer’s carry'],
  Bodyweight:['Burpees','Jump squats','Bear crawls','Mountain climbers']}};
const exercisesFor=(area,act)=>[...((EXERCISES[area]||{})[act]||[]),'Other'];
// Muscle rotation: which major muscle groups each exercise works (main mover first), so the game can show what's overdue.
// Primary and secondary movers both count toward "worked" (see rotation() for the credit tiers); a distant tertiary mover doesn't.
// Core and legs come up a bit more often (weight 1.3), arms a bit less (0.7); lower back is 1.0 since it needs more recovery. Nothing has to be done weekly.
const MUSCLES=[
 {k:'abs',n:'Abs',w:1.3},{k:'obliques',n:'Obliques',w:1.3},{k:'lowback',n:'Lower back',w:1},
 {k:'quads',n:'Quads',w:1.3},{k:'hams',n:'Hamstrings',w:1.3},{k:'glutes',n:'Glutes',w:1.3},{k:'hips',n:'Inner and outer hips',w:1.3},{k:'calves',n:'Calves',w:1.3},
 {k:'chest',n:'Chest',w:1},{k:'upback',n:'Upper back and lats',w:1},{k:'shoulders',n:'Shoulders',w:1},
 {k:'biceps',n:'Biceps',w:.7},{k:'triceps',n:'Triceps',w:.7}];
const WORKS={'Chest press':['chest','triceps'],'Incline press':['chest','shoulders'],'Shoulder press':['shoulders','triceps'],'Pec fly':['chest'],
 'Bicep curl':['biceps'],'Tricep extension':['triceps'],'Tricep pushdown':['triceps'],'Bench press':['chest','triceps'],'Dumbbell press':['chest','triceps'],
 'Overhead press':['shoulders','triceps'],'Curl':['biceps'],'Lateral raise':['shoulders'],'Push-ups':['chest','triceps'],'Dips':['triceps','chest'],'Pike push-ups':['shoulders'],
 'Leg press':['quads','glutes'],'Leg extension':['quads'],'Leg curl':['hams'],'Abduction':['hips'],'Adduction':['hips'],'Calf raise':['calves'],'Calf raises':['calves'],
 'Glute kickback':['glutes'],'Hip thrust':['glutes','hams'],'Squat':['quads','glutes'],'Squats':['quads','glutes'],'Deadlift':['hams','glutes','lowback'],
 'Lunges':['quads','glutes'],'Goblet squat':['quads','glutes'],'Glute bridges':['glutes'],'Step-ups':['quads','glutes'],
 'Row':['upback','biceps'],'Lat pulldown':['upback','biceps'],'Back extension':['lowback'],'Assisted pull-up':['upback','biceps'],'Rear delt fly':['shoulders','upback'],
 'Bent-over row':['upback','biceps'],'One-arm row':['upback','biceps'],'Shrugs':['upback'],'Pull-ups':['upback','biceps'],'Chin-ups':['upback','biceps'],
 'Inverted rows':['upback','biceps'],'Supermans':['lowback'],'Ab crunch':['abs'],'Rotary torso':['obliques'],'Cable crunch':['abs'],'Leg raise':['abs'],'Leg raises':['abs'],
 'Weighted crunch':['abs'],'Russian twist':['obliques'],'Side bend':['obliques'],'Woodchop':['obliques'],'Crunches':['abs'],'Bicycle crunches':['abs','obliques'],
 'Mountain climbers':['abs'],'Smith squat':['quads','glutes'],'Cable row':['upback','biceps'],'Kettlebell swing':['glutes','hams'],'Clean and press':['shoulders','quads'],
 'Thrusters':['quads','shoulders'],'Farmer’s carry':['upback'],'Burpees':['chest','quads'],'Jump squats':['quads','glutes'],'Bear crawls':['abs','shoulders']};
// Days since each muscle group was last worked, most overdue first (never-worked groups lead).
// Secondary movers get partial credit: an exercise's muscles are credited 100% / 60% / 40% by position,
// and a muscle counts as "worked" on a day when its credit that day totals at least ROT_THRESHOLD. So a
// squat feeds glutes and a bench feeds triceps, while a lone tertiary touch (deadlift -> lower back) doesn't.
const ROT_CREDIT=[1,.6,.4], ROT_THRESHOLD=.5;
function rotation(ws,today){
  const byDay={};
  for(const w of ws){const movers=WORKS[w.exercise]||[], d=byDay[w.date]||(byDay[w.date]={});
    movers.forEach((m,i)=>{const c=ROT_CREDIT[i]||0;if(c)d[m]=(d[m]||0)+c})}
  const last={};
  for(const date in byDay){const d=byDay[date];for(const m in d)if(d[m]>=ROT_THRESHOLD&&(!last[m]||date>last[m]))last[m]=date}
  return MUSCLES.map(m=>{const days=last[m.k]?dn(today)-dn(last[m.k]):null;return{...m,days,score:(days===null?60:days)*m.w}}).sort((a,b)=>b.score-a.score)}
// Suggestions for a muscle group, machines first, no repeats.
const exercisesForMuscle=k=>{const out=[];for(const act of SET_ACTS)for(const a in EXERCISES)for(const x of EXERCISES[a][act]||[])
  if((WORKS[x]||[])[0]===k&&!out.some(y=>y.replace(/s$/,'')===x.replace(/s$/,'')))out.push(x);return out.slice(0,3)};
// Logged minutes for an entry: sets × 3 for strength, otherwise its duration.
const entryMin=e=>isSetAct(e.activity)?(e.sets||0)*SET_MIN:(e.min||0);
// How a workout reads in lists: "Chest press · 3×10 @ 80 lb" or "Elliptical · 25 min".
const actLabel=w=>{if(!w.sets)return`${w.activity} · ${w.min} min`;const sl=w.setList||[];
  if(sl.length>1&&sl.some(x=>x.r!==sl[0].r||x.w!==sl[0].w))return`${w.exercise||w.activity} · ${sl.map(x=>x.r+(x.w?'×'+x.w:'')).join(', ')}${sl.some(x=>x.w)?' lb':''}`;
  return`${w.exercise||w.activity} · ${w.sets}×${w.reps}${w.weight?` @ ${w.weight} lb`:''}`};
// A built-in test partner so group workouts can be tried without a second account. It accepts every invite.
// Version 3 started everyone fresh (Oct 2026). Older saves are cleared, not migrated.
const kindOf=a=>a==='cardio'?'cardio':a==='mobility'?'mobility':'strength';
const areaOf=w=>w.area;

// ---------- dates ----------
const pad=n=>String(n).padStart(2,'0');
// Today's date key in a time zone (the player's), e.g. todayIn('America/New_York').
const todayIn=(tz,now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:tz||'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const dn=k=>{const [y,m,d]=k.split('-').map(Number);return Math.round(Date.UTC(y,m-1,d)/864e5)};
const kd=n=>{const d=new Date(n*864e5);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())};
const weekOf=k=>{const n=dn(k);const dow=(new Date(n*864e5).getUTCDay()+6)%7;return kd(n-dow)};
const seasonOf=k=>Math.floor((dn(k)-dn(EPOCH))/SEASON_DAYS);
const mod=(a,n)=>((a%n)+n)%n;
const beastOf=s=>BEASTS[mod(s,BEASTS.length)];
const seasonName=i=>'Season '+(i+1)+' · '+beastOf(i).n;
// Whether a workout lands in the season beast's area (never, while seasons are frozen).
const beastHit=w=>SEASONS_LIVE&&beastOf(seasonOf(w.date)).areas.includes(areaOf(w));
// (display only)
const fmtDay=k=>{const d=new Date(dn(k)*864e5);return d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})};
const godOf=k=>GODS.find(g=>g.k===k)||GODS[GODS.length-1];
const pathOf=g=>PATHS[g.p];
const tierOf=v=>{let t=0;for(let i=0;i<DEV_TIERS.length;i++)if(v>=DEV_TIERS[i].at)t=i;return t};
const byTime=(a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.t||0)-(b.t||0);

// ---------- scoring ----------
function levelFrom(xp){let L=1,need=100;while(xp>=need){xp-=need;L++;need=100+30*(L-1)}return{L,into:xp,need}}
function questsFor(W,s,god){const B=beastOf(s), P=pathOf(god);return[
 {id:'pilgrimage',t:'Pilgrimage',s:'Train on 3 different days',v:W.days,g:3,r:75},
 ...(SEASONS_LIVE?[{id:'beast',...B.q,v:B.q.v(W),beast:true}]:[]),
 {id:'path',...P.q,v:P.q.v(W),path:true},
 {id:'phalanx',t:'Phalanx',s:'1 confirmed group workout',v:W.grp,g:1,r:50},
 {id:'walk',t:'Walk the Path',s:'2 workouts logged live at the gym',v:W.lives||0,g:2,r:50}]}
function raidHp(n){return 1200+600*Math.max(0,n-1)}
// XP for one workout. Computed once, when it's logged, and banked on the workout.
function scoreOne(w,usedBefore,god){
  const m=EFFORT.find(e=>e.k===w.effort)?.m||2, a=areaOf(w), st=usedBefore, en=st+w.min, P=pathOf(god);
  const full=Math.max(0,Math.min(en,60)-st), half=Math.max(0,Math.min(en,120)-Math.max(st,60));
  const match=beastHit(w);
  const gb=P.areas.includes(a)?P.b:0;
  const xp=Math.round(m*(full+half/2)*(1+gb)*(match?1+SEASON_BONUS:1));
  return{xp,match,capped:en>60}}
// Devotion bonus for one workout on your path's areas: 1 per 10 minutes, up to 6 a day across all gods (Adonis: 1 per 20, up to 3).
function devFor(w,god,usedToday){const P=pathOf(god);if(!P.areas.includes(areaOf(w)))return 0;
  const n=god.p==='neutral'?{per:20,cap:3}:{per:10,cap:6};
  return Math.max(0,Math.min(Math.floor(w.min/n.per),n.cap-usedToday))}
const dmgOf=w=>!SEASONS_LIVE?0:Math.round((w.xp||0)*(beastOf(seasonOf(w.date)).areas.includes(areaOf(w))?1.5:1)*(w.ok&&w.ok.length?2:1));
function freezeOf(dates,today){const t=dn(today),k=FREEZE_AFTER+1;
  const days=[...new Set(dates.map(dn))].filter(n=>n<=t).sort((a,b)=>a-b);
  const out={frozen:false,since:null,current:0,lifetime:0,longest:0,count:0,periods:[]};
  if(!days.length)return out;
  for(let i=1;i<days.length;i++){const a=days[i-1],b=days[i];if(b>a+k)out.periods.push({start:kd(a+k),end:kd(b-1),days:(b-1)-(a+k)})}
  const last=days[days.length-1];
  if(t>=last+k){out.frozen=true;out.since=kd(last+k);out.current=t-(last+k);out.periods.push({start:out.since,end:null,days:out.current})}
  out.count=out.periods.length;out.lifetime=out.periods.reduce((s,p)=>s+p.days,0);out.longest=out.periods.reduce((m,p)=>Math.max(m,p.days),0);
  return out}

// ---------- checking and banking new workouts ----------
// An entry from a client: {area, activity, exercise?, sets?, reps?, weight?, setList?, min?, effort}.
// Returns an error message, or '' when it is fine.
function entryError(e){
  if(!e||!AREAS[e.area])return'Pick a focus area';
  if(typeof e.activity!=='string'||!e.activity||e.activity.length>40)return'Pick an activity';
  if(!EFFORT.some(x=>x.k===e.effort))return'Difficulty must be 1 to 5';
  if(isSetAct(e.activity)){
    if(typeof e.exercise!=='string'||!e.exercise||e.exercise.length>60)return'Pick an exercise';
    if(!(e.sets>=1&&e.sets<=10))return'1 to 10 sets';
    if(!(e.reps>=1&&e.reps<=100))return'1 to 100 reps';
    if(e.weight!=null&&!(e.weight>=0&&e.weight<=1000))return'Weight must be 0 to 1000 lb';
    if(e.setList!=null&&(!Array.isArray(e.setList)||e.setList.length!==e.sets||e.setList.some(x=>!(x.r>=1&&x.r<=100)||!(x.w>=0&&x.w<=1000))))return'Set details do not match';
  }else if(!(e.min>=1&&e.min<=240))return'Duration must be 1 to 240 minutes';
  return''}
// Bank a session: XP, devotion and the late rate fixed now, in order, so the recovery rule and devotion cap carry across it.
// existing: the player's workouts already saved. liveBonus: a Walk the Path session of 10+ minutes.
function bankSession(entries,existing,godKey,day,loggedOn,opts={}){
  const god=godOf(godKey), same=existing.filter(w=>w.date===day);
  let used=same.reduce((s,w)=>s+w.min,0), usedDev=same.reduce((s,w)=>s+(w.dev||0),0);
  const lf=lateFactor(day,loggedOn), out=[];
  for(const e of entries){
    const w={date:day,area:e.area,activity:e.activity,min:Math.min(240,Math.round(entryMin(e))),effort:e.effort,god:god.k,
      ...(isSetAct(e.activity)?{exercise:e.exercise,sets:e.sets,reps:e.reps,...(e.activity==='Bodyweight'?{}:{weight:e.weight||0}),...(e.setList?{setList:e.setList.map(x=>({r:x.r,w:x.w}))}:{})}:{})};
    if(lf<1)w.late=lf;
    if(w.area==='recovery'){w.xp=0;w.dev=0;out.push(w);continue} // recovery: logged + a daily Coin, but no XP/devotion/progress
    if(opts.live)w.live=opts.live;
    w.xp=Math.round(scoreOne(w,used,god).xp*lf*(opts.liveBonus?1+LIVE_BONUS:1));
    w.dev=Math.round(devFor(w,god,usedDev)*lf);
    used+=w.min; usedDev+=w.dev; out.push(w)}
  return out}

// ---------- the whole game state ----------
// workouts: [{id,date,area,activity,min,effort,god,xp,dev,late?,live?,ok:[confirmed partner ids]}], ledger: [{k,d,xp,coin,ps,god,dev,via}].
// Returns the summary the screens show plus `fresh`: rewards earned but not yet in the ledger.
function computeState({workouts,ledger,godKey,today}){
  const tk=today, curWk=weekOf(tk), god=godOf(godKey);
  const ws=workouts.slice().sort(byTime);
  const weeks={}, byDate={}, recDays={}; let cmin=0,smin=0,mmin=0;
  const blank=()=>({lv:{},days:{},str:0,cmin:0,grp:0,dmg:0,a:Object.fromEntries(ALL.map(k=>[k,0]))});
  for(const w of ws){
    const f=fOf(w); if(f<=0)continue;   // record only: no rewards or progress
    if(w.area==='recovery'){recDays[w.date]=1;continue} // recovery: a daily Coin below, no clock-in/quest/streak/stats
    (byDate[w.date]||(byDate[w.date]=[])).push(w);
    const wk=weekOf(w.date), W=weeks[wk]||(weeks[wk]=blank()), a=areaOf(w), k=kindOf(a);
    W.days[w.date]=Math.max(W.days[w.date]||0,f); W.a[a]+=f;
    if(k==='strength'){W.str+=f;smin+=w.min*f}else if(k==='cardio'){W.cmin+=w.min*f;cmin+=w.min*f}else mmin+=w.min*f;
    if((w.ok||[]).length)W.grp+=f; W.dmg+=dmgOf(w); if(w.live)W.lv[w.live]=1;
  }
  const dayCount=W=>Object.values(W.days).reduce((s,v)=>s+v,0);
  const flat=W=>({...W,days:dayCount(W),lives:Object.keys(W.lv).length});
  const have=new Set(ledger.map(e=>e.k)), fresh=[];
  const earn=e=>{if(!have.has(e.k)){have.add(e.k);fresh.push(e)}};
  for(const d of Object.keys(byDate).sort()){if(d>tk)continue;
    const fm=Math.max(...byDate[d].map(fOf));
    earn({k:'c:'+d,d,xp:Math.round(CLOCK_XP*fm),coin:fm===1?COIN.clock:0});
    earn({k:'dv:'+d,d,god:godOf(byDate[d][0].god).k,dev:Math.round(DEV_TICK*fm)})}
  for(const d of Object.keys(recDays).sort()){if(d>tk)continue;earn({k:'rec:'+d,d,coin:COIN.recovery})} // one Coin per recovery day
  for(const wk of Object.keys(weeks).sort())
    for(const q of questsFor(flat(weeks[wk]),seasonOf(wk),god)) if(q.v>=q.g) earn({k:'q:'+wk+':'+q.id,d:wk,xp:q.r,coin:COIN.quest,...(q.path?{via:god.k}:{})});
  // Weekly beast fights (lair, raid) need everyone's damage, so the server adds them when seasons go live.
  const dev={};for(const e of ledger.concat(fresh))if(e.dev)dev[e.god]=(dev[e.god]||0)+e.dev;
  for(const w of ws)if(w.dev){const k=godOf(w.god).k;dev[k]=(dev[k]||0)+w.dev}
  for(const k in dev){const t=tierOf(dev[k]);for(let i=1;i<=t;i++)earn({k:'ps:'+k+':'+i,d:tk,ps:PS_REWARD[i]})}
  let xp=0;const sxp={};const add=(d,v)=>{xp+=v;const s=seasonOf(d);sxp[s]=(sxp[s]||0)+v};
  for(const w of ws)add(w.date,w.xp||0);for(const e of ledger.concat(fresh))if(e.xp)add(e.d,e.xp);
  if(SEASONS_LIVE)for(const s in sxp){const t=Math.min(TIERS,Math.floor(sxp[s]/TIER_XP));for(const m of [5,10,15,20])if(t>=m)earn({k:'pass:'+s+':'+m,d:tk,coin:COIN.pass})}
  const all=ledger.concat(fresh);
  const coins=all.reduce((s,e)=>s+(e.coin||0),0), stones=all.reduce((s,e)=>s+(e.ps||0),0);
  const owned=new Set(all.filter(e=>e.k.startsWith('buy:')).map(e=>e.k.slice(4)));
  let wk=weekOf(tk), streak=0;
  const hit=k=>weeks[k]&&dayCount(weeks[k])>=3;
  if(!hit(wk)) wk=kd(dn(wk)-7);
  while(hit(wk)){streak++;wk=kd(dn(wk)-7)}
  const curW=flat(weeks[curWk]||blank());
  const sid=seasonOf(tk), cur=SEASONS_LIVE?sxp[sid]||0:0, tier=Math.min(TIERS,Math.floor(cur/TIER_XP));
  const titles=[],skins=['chalk']; let best=0;
  if(SEASONS_LIVE)for(const s in sxp){const t=Math.min(TIERS,Math.floor(sxp[s]/TIER_XP));best=Math.max(best,t);if(t>=20)titles.push(beastOf(+s).s+' Slayer')}
  for(const t in REWARDS) if(+t<=best){const r=REWARDS[t];if(r.k==='title')titles.push(r.v);else if(r.k==='skin')skins.push(r.v)}
  const tips=all.filter(e=>e.k.startsWith('tip:')).length, tippedToday=all.some(e=>e.k==='tip:'+tk);
  const icons=tips>=CAT_ICON_AT?['cat:0']:[];
  if(tips>=CAT_TITLE_AT)titles.push(CAT_TITLE);
  for(const g of GODS){if(owned.has(g.k+':title'))titles.push(g.title);if(owned.has(g.k+':title2'))titles.push('Olympian of '+g.n);
    for(const v of [1,2,3])if(owned.has(g.k+':pal'+v))skins.push(g.k+':'+v);
    for(const v of [0,1,2])if(owned.has(g.k+':icon'+v))icons.push(g.k+':'+v)}
  const sv=x=>1+Math.floor(Math.sqrt(x));
  const counted=ws.filter(w=>fOf(w)>0);
  return{god,ws,xp,lv:levelFrom(xp),sid,sxp:cur,tier,titles:[...new Set(titles)],skins,icons,tips,tippedToday,streak,curWk,curW,
    quests:questsFor(curW,sid,god),clockedIn:!!byDate[tk],fresh,rotation:rotation(ws.filter(w=>w.date<=tk),tk),
    weekStats:Object.fromEntries(Object.keys(weeks).map(k=>[k,flat(weeks[k])])),
    freeze:freezeOf(counted.map(w=>w.date),tk),lastDay:counted.filter(w=>w.date<=tk).map(w=>w.date).sort().pop()||null,
    dev,coins,stones,owned,might:sv(smin/20),endurance:sv(cmin/30),agility:sv(mmin/15)}}

// Deleting a workout takes back the bonuses that no longer qualify without it:
// that day's clock-in and devotion tick, that week's quests and lair rewards,
// Pathstones from that god's bond, and season-pass Coins for that season.
function forfeits({workouts,ledger,godKey,today,id}){const w=workouts.find(x=>x.id===id);if(!w)return null;
  const wk=weekOf(w.date), sid=seasonOf(w.date), tick=ledger.find(e=>e.k==='dv:'+w.date);
  const gods=new Set([godOf(w.god).k,...(tick?[godOf(tick.god).k]:[])]);
  const hit=k=>k==='c:'+w.date||k==='dv:'+w.date||k.startsWith('q:'+wk+':')||k==='lair:'+wk||k==='raid:'+wk||k.startsWith('pass:'+sid+':')||(k.startsWith('ps:')&&gods.has(k.split(':')[1]));
  const affected=ledger.filter(e=>hit(e.k));
  const c=computeState({workouts:workouts.filter(x=>x.id!==id),ledger:ledger.filter(e=>!hit(e.k)),godKey,today});
  const still=new Set(c.fresh.map(e=>e.k));
  // A path quest earned with an earlier god stays if that god's quest is still met without this workout.
  const keepPath=e=>{if(!e.k.endsWith(':path')||!e.via)return false;const W=c.weekStats[wk],q=pathOf(godOf(e.via)).q;return!!W&&q.v(W)>=q.g};
  return{w,lost:affected.filter(e=>!still.has(e.k)&&!keepPath(e))}}

// ---------- workout history ----------
// A weekly time series for the progress line graph. Each point is one week (its Monday key):
//   xp       total XP earned that week (banked workout XP plus banked ledger XP: clock-ins, quests, raids)
//   workouts how many sessions were logged (record-only ones included — this is a history, not a reward count)
//   minutes  total minutes logged
//   days     distinct days trained
// The window adapts: it starts at the player's first active week (or a few weeks of lead-in for a new player,
// so the line always has at least 4 points) and runs to the current week, capped to the most recent `weeks`.
function weeklyHistory({workouts,ledger=[],today,weeks=12}){
  const xp={},wn={},mn={},dy={};
  for(const w of workouts){const k=weekOf(w.date);
    xp[k]=(xp[k]||0)+(w.xp||0); wn[k]=(wn[k]||0)+1; mn[k]=(mn[k]||0)+(w.min||0);
    (dy[k]||(dy[k]=new Set())).add(w.date)}
  for(const e of ledger)if(e.xp){const k=weekOf(e.d);xp[k]=(xp[k]||0)+e.xp}
  const curN=dn(weekOf(today)), MIN_POINTS=4, active=Object.keys(wn);
  let startN=active.length?Math.min(...active.map(k=>dn(k))):curN;
  startN=Math.min(startN,curN-7*(MIN_POINTS-1));   // ensure a few weeks of context
  startN=Math.max(startN,curN-7*(weeks-1));         // but no more than `weeks` points
  const out=[];
  for(let n=startN;n<=curN;n+=7){const k=kd(n);
    out.push({week:k,xp:xp[k]||0,workouts:wn[k]||0,minutes:mn[k]||0,days:dy[k]?dy[k].size:0})}
  return out}

// Display names: 2–20 letters, numbers, spaces, - _ . ' and a short list of words that are never allowed.
const BLOCKED=['admin','moderator','olympusstaff','nigg','fag','retard','rape','hitler','nazi','cunt','whore'];
function nameError(n){if(typeof n!=='string')return'Pick a name';const t=n.trim();
  if(t.length<2||t.length>20)return'Names are 2 to 20 characters';
  if(!/^[\p{L}\p{N} ._'-]+$/u.test(t))return'Use letters, numbers, spaces and . _ \' - only';
  const flat=t.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/0/g,'o').replace(/1/g,'i').replace(/3/g,'e').replace(/4/g,'a').replace(/5/g,'s');
  if(BLOCKED.some(b=>flat.includes(b)))return'That name isn’t allowed';
  return''}

export {SEASONS_LIVE,SHOP_LIVE,RULES_VERSION,BETA,EPOCH,SEASON_DAYS,TIER_XP,TIERS,SEASON_BONUS,HS_DAYS,FREEZE_AFTER,AREAS,ALL,BEASTS,LAIR,PATHS,PATH_ORDER,ARCHETYPES,GODS,
  DEV_TIERS,DEV_LINES,DEV_TICK,PS_REWARD,SHOP,titleOf,CAT_TIERS,CAT_ICON_AT,CAT_TITLE_AT,CAT_TITLE,catTier,CLOCK_XP,COIN,REWARDS,EFFORT,ACTS,
  SET_ACTS,SET_MIN,MAX_ACTS,lateFactor,fOf,LIVE_BONUS,LIVE_MIN_MINUTES,lateLabel,isSetAct,EXERCISES,exercisesFor,MUSCLES,WORKS,rotation,
  exercisesForMuscle,entryMin,actLabel,kindOf,areaOf,pad,todayIn,dn,kd,weekOf,seasonOf,mod,beastOf,seasonName,beastHit,godOf,pathOf,tierOf,byTime,
  levelFrom,questsFor,raidHp,scoreOne,devFor,dmgOf,freezeOf,entryError,bankSession,computeState,forfeits,weeklyHistory,nameError};
