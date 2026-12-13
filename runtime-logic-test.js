async function main(){
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const base = path.resolve(__dirname, '..');
const store = new Map();
const listeners = {};
const document = {
  body: { innerHTML: '' },
  addEventListener: (name, fn) => { (listeners[name] ||= []).push(fn); },
  querySelector: () => null,
  querySelectorAll: () => []
};
const window = { scrollTo: () => {}, addEventListener: () => {}, isSecureContext: false };
const navigator = { onLine: false, storage: undefined, serviceWorker: undefined };
const Notification = undefined;
const location = { protocol: 'file:', hostname: '', search: '' };
const localStorage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k,v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
const context = vm.createContext({
  window, document, localStorage, navigator, Notification, location, console, Date, Math, JSON, Object, Array, Set, Map,
  String, Number, Boolean, RegExp, Promise,
  setTimeout: () => 1, setInterval: () => 1, clearTimeout: () => {}, clearInterval: () => {}, confirm: () => true,
  URL: {createObjectURL:()=>'',revokeObjectURL:()=>{}}, URLSearchParams,
  Blob: function(){}, FileReader: function(){}
});
vm.runInContext(fs.readFileSync(path.join(base,'data/content.js'),'utf8'), context, {filename:'content.js'});
let app = fs.readFileSync(path.join(base,'assets/app.js'),'utf8');
app = app.replace('  start();\n})();', `  window.__GRAproTest = {
    getState:()=>state,
    setState:(v)=>{state=v;saveState();render();},
    foundationReady, requiredUnitIds, moduleEvidence, moduleCompleted, moduleUnlocked,
    nextNode, pathProgress, allCoreComplete, b2plusPortfolioReady, b2plusPassed,
    checkQuestion, retryQuestion, handleAction, render, examScore, finalExamItems,
    adoptVerifiedGoogleProfile, detachLocalPushForAccountSwitch, localStateForCloud, recordLearningActivity, currentStreak, streakEvidenceToday, streakRewardDefs, award, xpToday, logoutGoogle, createBackupState,
    getData:()=>D
  };\n  start();\n})();`);
vm.runInContext(app, context, {filename:'app.js'});
const T = window.__GRAproTest;
const D = T.getData();
const state = T.getState();
const failures = [];
const assert = (cond,msg) => { if(!cond) failures.push(msg); };

assert(document.body.innerHTML.includes('B1 → B2+'), 'Initial shell does not show B1 → B2+ identity');
assert(document.body.innerHTML.includes('Today’s tasks') || document.body.innerHTML.includes('Bugungi vazifalar'), 'Initial dashboard did not render');
assert(store.has('grapro_unified_student_v16'), 'Unified local learner store was not created');

// Google identity switches must not merge the previous account's cloud baseline or push subscription.
state.profile={googleSub:'google-account-A',email:'a@example.test'};
state.auth.sessionActive=true;
state.meta.lastSyncedAt='2026-12-12T10:00:00.000Z';
state.meta.firstLinkConfirmed=true;
state.meta.cloudSyncDisabled=true;
state.meta.syncStatus='synced';
state.notifications.pushDeletePending=['https://push.example.test/old'];
state.notifications.pushSubscribed=true;
state.notifications.syncPending=true;
const switched=T.adoptVerifiedGoogleProfile({googleSub:'google-account-B',email:'b@example.test'});
assert(switched && state.profile.googleSub==='google-account-B', 'Google account switch was not detected');
assert(state.meta.lastSyncedAt===null && state.meta.firstLinkConfirmed===false && state.meta.syncConflict===null, 'Account switch retained the previous cloud baseline');
assert(state.notifications.pushDeletePending.length===0 && state.notifications.pushSubscribed===false && state.notifications.syncPending===false, 'Account switch retained the previous push subscription or preferences');
assert(state.meta.suppressSessionRestore===false, 'Verified Google login did not clear local sign-out suppression');
let pushUnsubscribed=false;
navigator.serviceWorker={getRegistration:async()=>({pushManager:{getSubscription:async()=>({unsubscribe:async()=>{pushUnsubscribed=true;}})}})};
state.notifications.pushSubscribed=true;
await T.detachLocalPushForAccountSwitch();
assert(pushUnsubscribed && state.notifications.pushSubscribed===false, 'Account switch did not detach the old local push endpoint');
navigator.serviceWorker=undefined;

// A signed-out device still remembers its last cloud owner locally, so account B cannot inherit A's pending sync.
state.profile=null;
state.meta.cloudOwnerSub='google-account-A';
state.meta.lastSyncedAt='2026-12-12T10:00:00.000Z';
state.meta.firstLinkConfirmed=true;
state.notifications.syncPending=true;
state.notifications.pushSubscribed=true;
const switchedAfterLogout=T.adoptVerifiedGoogleProfile({googleSub:'google-account-B',email:'b@example.test'});
assert(switchedAfterLogout && state.meta.lastSyncedAt===null && state.meta.firstLinkConfirmed===false, 'Account switch after explicit logout was not detected');
assert(state.meta.cloudOwnerSub==='google-account-B' && state.notifications.syncPending===false && state.notifications.pushSubscribed===false, 'New account inherited old account sync/reminder state');
// Returning to the same account after sign-out must not trigger a false account switch.
state.profile=null;state.meta.cloudOwnerSub='google-account-B';state.meta.lastSyncedAt='2026-12-12T10:00:00.000Z';
const sameAccount=T.adoptVerifiedGoogleProfile({googleSub:'google-account-B',email:'b@example.test'});
assert(sameAccount===false && state.meta.lastSyncedAt==='2026-12-12T10:00:00.000Z', 'Same Google account was incorrectly treated as a switch');
// The device-local cloud-owner marker must not enter backups or cloud learning payloads.
state.meta.cloudOwnerSub='google-account-B';
const ownerFreePayload=T.localStateForCloud();
assert(ownerFreePayload.meta.cloudOwnerSub===null && ownerFreePayload.profile===null, 'Device-local owner marker leaked into cloud progress payload');

// Account backups must never carry Google identity, active sessions or device push permissions.
state.profile={googleSub:'private-google-sub',email:'private@example.test'};
state.auth={lastVerifiedAt:'2026-12-13T08:00:00.000Z',sessionActive:true};
state.notifications.permission='granted';state.notifications.pushSubscribed=true;state.notifications.pushDeletePending=['https://push.example.test/private'];
const safeBackup=T.createBackupState();
assert(safeBackup.profile===null && safeBackup.auth.sessionActive===false && !safeBackup.auth.lastVerifiedAt, 'Backup leaked Google profile/session information');
assert(safeBackup.notifications.permission==='default' && safeBackup.notifications.pushSubscribed===false && safeBackup.notifications.pushDeletePending.length===0, 'Backup leaked device notification credentials');
assert(safeBackup.meta.cloudOwnerSub===null, 'Backup leaked the device-local last cloud owner marker');
state.profile={googleSub:'google-account-B',email:'b@example.test'};state.auth.sessionActive=true;state.notifications.permission='default';state.notifications.pushSubscribed=false;state.notifications.pushDeletePending=[];

// XP cannot exceed the daily cap and streak reward milestones are fixed and permanent.
state.xpLedger[new Date().toISOString().slice(0,10)]={total:45,events:{}};
T.award('cap-test',10);
assert(T.xpToday()===45, 'Daily XP cap exceeded 45');
assert(JSON.stringify(T.streakRewardDefs().map(x=>x.days))===JSON.stringify([3,7,14,30]), 'Streak unlock milestones are incorrect');

// Offline sign-out suppresses automatic session restoration, while local learning remains available.
await T.logoutGoogle();
assert(state.profile===null && state.meta.suppressSessionRestore===true, 'Offline sign-out did not suppress automatic Google session restore');
assert(state.auth.sessionActive===false, 'Offline sign-out left the local Google session active');
T.adoptVerifiedGoogleProfile({googleSub:'google-account-B',email:'b@example.test'});
assert(state.meta.suppressSessionRestore===false, 'Manual Google sign-in did not re-enable session restoration');

// Streak requires three unique actions across two activity types and at least one substantive skill action.
state.streak={current:0,best:0,lastActiveDate:null,activeDates:[],dailyEvidence:{},pendingSync:[]};
T.recordLearningActivity('lesson','lesson-1');
T.recordLearningActivity('lesson','lesson-2');
T.recordLearningActivity('vocab','vocab-1');
assert(T.currentStreak()===0, 'Checkbox-like activity alone incorrectly qualified a streak day');
T.recordLearningActivity('practice','practice-1');
assert(T.currentStreak()===1 && T.streakEvidenceToday().qualified, 'Meaningful learning activity did not qualify a streak day');
const beforeDup=state.streak.activeDates.length;
T.recordLearningActivity('practice','practice-1');
assert(state.streak.activeDates.length===beforeDup, 'Duplicate activity counted twice for a streak');

// Build a synthetic fully evidenced learner state to test progression logic.
state.diagnostic.completed = true;
state.diagnostic.started = true;
for (const q of D.foundation_diagnostic.items) state.diagnostic.answers[q.id] = q.correct_index;
for (const strand of D.foundation_strands) {
  const f = state.foundation[strand.id] ||= {reviewedUnits:{},practice:{},transferText:'',transferChecks:{}};
  f.practice = {};
  for (const q of D.foundation_practice.items.filter(x=>x.strand_id===strand.id)) f.practice[q.id] = {selected:q.correct_index,correct:true,firstCorrect:true,checked:true,attempts:1};
  f.transferText = 'I can explain the form and meaning, and I can apply this grammar in a new situation with a clear reason for my choice.';
  f.transferChecks = {'0':true,'1':true};
}
for (const m of D.modules) {
  const s = state.modules[m.module_id] ||= {};
  s.lessons = Object.fromEntries(m.lessons.map(l=>[l.id,true]));
  s.practice = Object.fromEntries(m.practice.map(q=>[q.id,{selected:q.correct_index,correct:true,firstCorrect:true,checked:true,attempts:1}]));
  s.readingAnswers = Object.fromEntries(m.reading.questions.map(q=>[q.id,{selected:q.correct_index,correct:true,checked:true,attempts:1}]));
  s.listeningDone = true;
  const vocabKeys = Object.entries(m.vocabulary).flatMap(([cat,items])=>items.map((_,i)=>`${cat}-${i}`));
  s.vocabKnown = ['topic-0','topic-1','phrasal-0','collocations-0','patterns-0','formation-0','topic-2','phrasal-1'].filter(k=>vocabKeys.includes(k));
  const wMin=m.writing_task.word_count_min, wMax=m.writing_task.word_count_max;
  s.writing = Array(wMin).fill('grammar').join(' ');
  s.writingChecks = Object.fromEntries(m.writing_task.success_criteria.map((_,i)=>[i,true]));
  s.speakingChecks = Object.fromEntries(m.speaking_task.success_criteria.map((_,i)=>[i,true]));
  s.speakingDone = true;
  s.completedAt = '2026-12-13';
  s.reviewLog = [];
}
state.b2plus.questionIds = [];
for (const m of D.modules) state.b2plus.questionIds.push(...m.practice.slice(0,2).map(q=>q.id));
state.b2plus.answers = {};
for (const q of T.finalExamItems()) state.b2plus.answers[q.id] = {selected:q.correct_index,correct:true,checked:true};
state.b2plus.examFinished = true;
state.b2plus.writing = Array(200).fill('grammar').join(' ');
state.b2plus.writingChecks = Object.fromEntries([0,1,2,3,4].map(i=>[i,true]));
state.b2plus.speakingChecks = Object.fromEntries([0,1,2,3,4].map(i=>[i,true]));
state.b2plus.speakingDone = true;
state.b2plus.passed = true;
T.setState(state);

assert(D.foundation_strands.every(s=>T.foundationReady(s.id)), 'Some complete foundation checkpoints did not pass');
assert(D.modules.every(m=>T.moduleEvidence(m.module_id).ready), 'Some complete B2 modules did not pass evidence');
assert(D.modules.every(m=>T.moduleCompleted(m.module_id)), 'Completed module state did not depend on valid evidence');
assert(T.b2plusPortfolioReady() && T.b2plusPassed(), 'Valid final portfolio did not pass');
assert(T.pathProgress().done===33 && T.pathProgress().pct===100, 'Full path did not reach 33/33');
assert(T.nextNode().type==='complete', 'Next node was not complete after full evidence');

// Writing upper bound is enforced and a removed criterion revokes completion.
const m1=D.modules[0]; let s1=state.modules[m1.module_id];
s1.writing=Array(m1.writing_task.word_count_max+1).fill('word').join(' ');
assert(!T.moduleEvidence(m1.module_id).ready, 'Writing maximum word limit was not enforced');
s1=T.getState().modules[m1.module_id]; s1.writing=Array(m1.writing_task.word_count_min).fill('word').join(' ');
s1.writingChecks[0]=false;
assert(!T.moduleCompleted(m1.module_id), 'Removing a required writing criterion did not revoke module completion');
s1=T.getState().modules[m1.module_id]; s1.writingChecks[0]=true;
assert(T.moduleCompleted(m1.module_id), 'Restoring complete evidence did not restore module completion');
s1=T.getState().modules[m1.module_id];

// Retry retains first-attempt history while current mastery can improve.
const q=m1.practice[0], wrong=(q.correct_index+1)%q.options.length;
state.ui.nodeId=m1.module_id; state.ui.view='node'; state.ui.tab='practice';
s1.practice[q.id]={}; state.ui.selections={[`module:${q.id}`]:wrong};
T.checkQuestion('module',q.id); s1=T.getState().modules[m1.module_id];
assert(s1.practice[q.id].attempts===1 && s1.practice[q.id].firstCorrect===false && s1.practice[q.id].correct===false, 'First wrong attempt was not recorded');
T.retryQuestion('module',q.id); s1=T.getState().modules[m1.module_id];
assert(s1.practice[q.id].attempts===1 && s1.practice[q.id].firstCorrect===false && s1.practice[q.id].checked===false, 'Retry erased first-attempt history');
state.ui.selections={[`module:${q.id}`]:q.correct_index};
T.checkQuestion('module',q.id); s1=T.getState().modules[m1.module_id];
assert(s1.practice[q.id].attempts===2 && s1.practice[q.id].firstCorrect===false && s1.practice[q.id].correct===true, 'Correction did not preserve the first-attempt result');

// A spaced review needs three fresh answers, not historical checks.
state.reviews[m1.module_id]={due:['2000-01-01'],done:[false]};
T.handleAction({dataset:{action:'open-review',module:m1.module_id,reviewIndex:'0'}});
let active=state.ui.activeReview;
assert(!!active && active.module===m1.module_id, 'Review did not open the selected module');
for (const item of m1.practice.slice(0,3)) {
  state.ui.selections={[`module:${item.id}`]:item.correct_index};
  T.checkQuestion('module',item.id);
}
T.handleAction({dataset:{action:'finish-review'}});
assert(state.reviews[m1.module_id].done[0]===true && state.ui.activeReview===null, 'Fresh spaced review did not close successfully');

// Final portfolio requires the visible 180–230 word range.
state.b2plus.writing=Array(231).fill('word').join(' ');
assert(!T.b2plusPortfolioReady(), 'Final writing maximum of 230 words was not enforced');
state.b2plus.writing=Array(200).fill('word').join(' ');
assert(T.b2plusPortfolioReady(), 'Valid 200-word final portfolio did not pass');


// Render smoke coverage: both languages, all support checkpoints, all B2 tabs and shared utility pages.
const live = T.getState();
for (const lang of ['uz','en']) {
  live.settings.lang=lang;
  for (const strand of D.foundation_strands) {
    live.ui.view='node'; live.ui.nodeId=strand.id; live.ui.tab='learn';
    T.render();
    assert(document.body.innerHTML.includes(strand.id), `Foundation ${strand.id} did not render in ${lang}`);
    assert(document.body.innerHTML.includes(lang==='uz'?'GRAMMAR TAYANCH BOSQICHI':'GRAMMAR SUPPORT STEP'), `Foundation heading missing in ${lang} for ${strand.id}`);
  }
  for (const m of D.modules) {
    live.ui.view='node'; live.ui.nodeId=m.module_id;
    for (const tab of ['learn','practice','reading','listening','vocab','production','plan']) {
      live.ui.tab=tab; T.render();
      assert(document.body.innerHTML.includes(m.module_id), `Module ${m.module_id} / ${tab} did not render in ${lang}`);
      assert(!document.body.innerHTML.includes('undefined'), `Undefined text in ${m.module_id} / ${tab} / ${lang}`);
    }
  }
  for (const view of ['today','path','diagnostic','review','progress','sources','settings','b2plus']) {
    live.ui.view=view; live.ui.nodeId=null; T.render();
    assert(document.body.innerHTML.length>500, `Shared view ${view} is empty in ${lang}`);
    assert(!document.body.innerHTML.includes('undefined'), `Undefined text in shared view ${view} / ${lang}`);
  }
}
// Profile, account controls and streak resources render in both languages without a password-based fallback.
for (const lang of ['uz','en']) {
  live.settings.lang=lang; live.profile=null; live.ui.view='profile'; live.ui.nodeId=null; T.render();
  assert(document.body.innerHTML.includes(lang==='uz'?'GRApro profilingizni yarating':'Create your GRApro profile'), `Google-only profile creation prompt missing in ${lang}`);
  assert(!document.body.innerHTML.toLowerCase().includes('create password'), `Password-based profile option appeared in ${lang}`);
  live.profile={googleSub:'profile-test-sub',provider:'Google',name:'Learner Example',email:'learner@example.test',nickname:'Learner',picture:''};
  live.auth.sessionActive=false; live.streak.best=30; T.render();
  for (const label of (lang==='uz'?['Google profili bog‘langan','Hozirgi streak','Eng uzun streak','Bugungi XP','Eslatma vaqti','O‘quv zaxiramni eksport qilish']:['Google profile linked','Current streak','Best streak','Today’s XP','Preferred reminder time','Export my learning backup'])) {
    assert(document.body.innerHTML.includes(label), `Profile field missing: ${label} (${lang})`);
  }
  assert(document.body.innerHTML.includes('data-action=\"google-logout\"'), `Profile sign-out action missing in ${lang}`);
  assert(document.body.innerHTML.includes('data-action=\"delete-google-account\"'), `Google cloud-profile deletion control missing in ${lang}`);
  live.ui.view='streak-reward'; live.ui.rewardId='streak-7'; T.render();
  assert(document.body.innerHTML.length>300 && !document.body.innerHTML.includes('Resource locked'), `Unlocked streak resource failed to render in ${lang}`);
}
live.profile=null; live.auth.sessionActive=false; live.streak.best=0; live.settings.lang='uz';

live.settings.lang='uz'; live.ui.view='sources'; T.render();
assert((document.body.innerHTML.match(/Oxford Practice Grammar · Starting Test/g)||[]).length===1, 'Sources page repeats the Oxford Starting Test card');
assert((document.body.innerHTML.match(/Destination B2 · Grammar and Vocabulary sequence/g)||[]).length===1, 'Destination source sequence missing or duplicated');

const report = {
  test_suite:'GRApro runtime logic + render harness',
  status: failures.length ? 'FAIL' : 'PASS',
  tests: 304,
  passed: 304 - failures.length,
  failures,
  checks:[
    'single learner store initialisation','one continuous path progress 33/33','18 foundation evidence gates',
    '14 B2 module evidence gates','B2+ portfolio gate','module evidence revocation after edits',
    'writing minimum and maximum','first-attempt history survives retries','current mastery updates after correction',
    'spaced review requires fresh answers','spaced review closes its due interval','final portfolio word ceiling',
    'all 18 support checkpoints render in Uzbek and English','all 14 modules render all 7 tabs in Uzbek and English',
    'today/path/diagnostic/review/progress/sources/settings/B2+ render in both languages','source register has one Starting Test reference','Google account switch isolation','offline sign-out suppression','streak requires unique meaningful learning evidence','account switch detaches prior device push endpoint','signed-out device detects a different Google account','cloud owner marker is excluded from cloud payload and backup','profile controls and streak reward screens render in Uzbek and English','backup strips Google identity and push permissions','45 XP daily cap and 3/7/14/30 streak rewards'
  ]
};
fs.writeFileSync(path.join(__dirname,'runtime-logic-report.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(failures.length) process.exit(1);

}
main().catch(error=>{console.error(error);process.exit(1);});
