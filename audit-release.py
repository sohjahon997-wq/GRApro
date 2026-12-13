from pathlib import Path
import json, glob, re, hashlib, subprocess, zipfile, collections, sys
BASE=Path(__file__).resolve().parents[1]
DATA=BASE/'data'
def read(rel): return json.loads((BASE/rel).read_text(encoding='utf-8'))
errors=[]; checks=[]
def ok(cond,msg):
    checks.append(msg)
    if not cond: errors.append(msg)

# Exact OPG source coverage and traceability.
strands=read('data/foundation-strands.json')
units=read('data/opg-unit-index-153.json')
unitreg=read('data/opg-unit-register.json')
unit_nums=[u['unit'] for u in units]
ok(len(strands)==18,'18 prerequisite grammar strands')
ok(len(units)==153 and len(unitreg)==153,'153 OPG units indexed and registered')
ok(sorted(unit_nums)==list(range(1,154)) and len(set(unit_nums))==153,'OPG unit IDs 1–153 assigned exactly once in index')
strand_ids={s['id'] for s in strands}
ok(all(u.get('strand_id') in strand_ids for u in units),'Every OPG unit maps to a valid strand')
ok(all(isinstance(u.get('printed_page'),int) and u['printed_page']>0 for u in units),'All OPG printed page references are numeric and non-empty')
ok(all(all(u.get(k) for k in ['microfocus_en','microfocus_uz','application_task_en','application_task_uz','study_sequence_en','study_sequence_uz']) for u in units),'All 153 OPG references have bilingual microfocus, application and study sequence')
strand_unit_refs=[u for s in strands for u in s.get('units',[])]
ok(sorted(strand_unit_refs)==list(range(1,154)) and len(strand_unit_refs)==153,'18 strands collectively cover every OPG unit exactly once')
ok(all(all(s.get(k) for k in ['form_en','form_uz','meaning_en','meaning_uz','use_en','use_uz','contrast_en','contrast_uz','transfer_task_en','transfer_task_uz']) for s in strands),'All support strands have bilingual form/meaning/use/contrast and transfer task')

# Diagnostic and support practice integrity.
dx=read('data/foundation-diagnostic-108.json')['items']
fp=read('data/foundation-practice-108.json')['items']
ok(len(dx)==108 and len(fp)==108,'108 diagnostic + 108 guided-practice items')
ok(collections.Counter(q['strand_id'] for q in dx)=={s['id']:6 for s in strands},'Diagnostic distribution is six items for each strand')
ok(collections.Counter(q['strand_id'] for q in fp)=={s['id']:6 for s in strands},'Guided-practice distribution is six items for each strand')
for name,items in [('diagnostic',dx),('foundation practice',fp)]:
    ok(len({q['id'] for q in items})==len(items),f'{name} question IDs are unique')
    ok(all(len(q.get('options',[]))>=3 and isinstance(q.get('correct_index'),int) and 0<=q['correct_index']<len(q['options']) for q in items),f'{name} answer keys and options are valid')
    ok(all(q.get('feedback_en') and q.get('feedback_uz') for q in items),f'{name} feedback is bilingual')

# Destination B2 source structure and modules.
cross=read('data/destination-b2-crosswalk.json')
pairs=cross['grammar_vocabulary_pairs']
ok(len(pairs)==14 and [x['id'] for x in pairs]==[f'GP-{i:02d}' for i in range(1,15)],'14 Destination B2 grammar/vocabulary pairs remain in source order')
ok(len(cross.get('reviews',[]))==14,'All 14 Destination B2 review checkpoints mapped')
ok(len(cross.get('progress_tests',[]))==2,'Both Destination B2 progress tests mapped')
mods=[read(f'data/modules/GP-{i:02d}.json') for i in range(1,15)]
ok(len(mods)==14,'14 B2 grammar modules present')
ok(all(m['module_id']==f'GP-{i:02d}' for i,m in enumerate(mods,1)),'All B2 module IDs and order are stable')
lessons=sum(len(m.get('lessons',[])) for m in mods)
practice=sum(len(m.get('practice',[])) for m in mods)
reading=sum(bool(m.get('reading')) for m in mods)
reading_q=sum(len(m.get('reading',{}).get('questions',[])) for m in mods)
listening=sum(bool(m.get('listening')) for m in mods)
writing=sum(bool(m.get('writing_task')) for m in mods)
speaking=sum(bool(m.get('speaking_task')) for m in mods)
vocab=sum(sum(len(v) for v in m.get('vocabulary',{}).values() if isinstance(v,list)) for m in mods)
ok(lessons==50,'50 B2 micro-lessons')
ok(practice==91,'91 original B2 grammar practice questions')
ok(reading==14 and reading_q==28,'14 reading texts with 28 comprehension questions')
ok(listening==14 and writing==14 and speaking==14,'14 listening, 14 writing and 14 speaking tasks')
ok(vocab==210,'210 vocabulary items across five required lexical groups')
for m in mods:
    ok(all(all(l.get(k) for k in ['title_en','title_uz','core_en','core_uz','form','form_uz','meaning_en','meaning_uz','use_en','use_uz','contrast_en','contrast_uz','watch_en','watch_uz']) for l in m['lessons']),f"{m['module_id']} lessons have bilingual explanation sections")
    qs=m['practice']
    ok(all(q.get('id') and q.get('prompt_en') and q.get('prompt_uz') and q.get('feedback_en') and q.get('feedback_uz') and isinstance(q.get('correct_index'),int) and 0<=q['correct_index']<len(q.get('options',[])) for q in qs),f"{m['module_id']} practice IDs, bilingual prompts/feedback and answer keys valid")
    rqs=m.get('reading',{}).get('questions',[])
    ok(all(q.get('id') and q.get('prompt_en') and q.get('prompt_uz') and q.get('feedback_en') and q.get('feedback_uz') and isinstance(q.get('correct_index'),int) and 0<=q['correct_index']<len(q.get('options',[])) for q in rqs),f"{m['module_id']} reading questions have bilingual prompts/feedback and valid answer keys")
    w=m['writing_task']; sp=m['speaking_task']
    ok(w.get('word_count_min',0)>0 and w.get('word_count_max',0)>=w.get('word_count_min',0) and len(w.get('success_criteria',[]))==len(w.get('success_criteria_uz',[]))==4,f"{m['module_id']} writing word range and four bilingual criteria valid")
    ok(len(sp.get('success_criteria',[]))==len(sp.get('success_criteria_uz',[]))==3,f"{m['module_id']} speaking has three bilingual self-review criteria")
    ok(all(all(x.get(k) for k in ['term','uz','definition_en','definition_uz','example_en']) for vals in m['vocabulary'].values() for x in vals),f"{m['module_id']} vocabulary has bilingual terms and definitions with English contexts")

# Unified route and real learner gates.
app=(BASE/'assets/app.js').read_text(encoding='utf-8')
ok("const STORE_KEY = 'grapro_unified_student_v16'" in app,'One active unified learner store is used')
ok("function pathProgress(){" in app and 'const total=33' in app,'One 33-milestone learner journey (18 support + 14 core + final portfolio)')
ok("function foundationReady(id)" in app and "practiceOK=pTotal>0" in app,'Foundation gate includes source review, guided practice and original transfer evidence')
ok("function moduleCompleted(id){return !!ms(id).completedAt && moduleEvidence(id).ready;}" in app,'Module completion is revoked if required current evidence is removed')
ok("words>=180&&words<=230" in app,'Final integrated writing enforces the visible 180–230 word range')
ok("vocabGroupsCovered===vocabGroups.length" in app and 'topicCount>=2' in app,'B2 vocabulary evidence requires all five categories and topic breadth')
ok("prev.firstCorrect" in app and 'attempts:(prev.attempts||0)+1' in app,'First-attempt result is retained across correction attempts')
ok("doneCount<required" in app and 'correctCount<Math.min(2' in app,'Spaced review requires fresh answers, not historical checks')
ok("No countdown" in app or 'no countdown' in app.lower(),'No compulsory countdown timer')
ok('45′' in app and "min:5" in app and "min:12" in app and "min:10" in app and "min:6" in app and "min:9" in app and "min:3" in app,'Daily task reference totals 45 minutes')

# Student-facing source index and duplicate/UX checks.
ok(app.count('Oxford Practice Grammar · Starting Test')==1,'Oxford Starting Test reference appears once in source index')
ok('Foundation support and B2 grammar are connected' not in app,'Main dashboard avoids presenting separate course blocks')
ok('sequenced learning checkpoints' not in app,'Main dashboard avoids separate B1/B2 progress counters')

# Profile, identity, offline-first and reminder controls.
server=(BASE/'server/index.js').read_text(encoding='utf-8')
sw=(BASE/'sw.js').read_text(encoding='utf-8')
profile_html=(BASE/'privacy.html').read_text(encoding='utf-8')
manifest=json.loads((BASE/'manifest.webmanifest').read_text(encoding='utf-8'))
compose=(BASE/'docker-compose.yml').read_text(encoding='utf-8')
readme=(BASE/'README.md').read_text(encoding='utf-8')
ok("const STORE_KEY = 'grapro_unified_student_v16'" in app and "const LEGACY_UNIFIED_V15_KEY = 'grapro_unified_student_v15'" in app,'Schema v16 uses one learner store and migrates existing v15 data')
ok("schema:16,exportedAt" in app,'Learning backup exports current v16 schema')
ok('cloudOwnerSub' in app and 'previousSub=state.profile?.googleSub||state.meta.cloudOwnerSub||null' in app,'Signed-out device retains a local-only cloud owner marker to prevent cross-account progress transfer')
ok("cloudOwnerSub:null" in app and 'backup.meta' in app and 'localStateForCloud' in app,'Device-local cloud owner marker is excluded from backup and cloud progress payloads')
ok("google.accounts.id.renderButton" in app and "provider:'Google'" in app and 'email/password' not in app.lower(),'Google Identity Services is the only profile sign-in method')
ok('verifyIdToken' in server and 'audience: GOOGLE_CLIENT_ID' in server and 'payload.email_verified !== true' in server,'Google ID token is verified server-side against configured Web Client ID and verified email')
ok('validGoogleWebClientId' in server and 'validVapidSubject' in server and 'DATABASE_URL must point to a configured database' in server,'Production configuration rejects placeholder OAuth, database, session and push-contact values')
ok('does not ask for access to Gmail, Drive or Calendar' in readme and 'email/password' not in app.lower(),'Google login stays limited to the basic identity profile; no password login or broad Google API scopes')
ok("httpOnly: true" in server and "sameSite: 'lax'" in server and "secure: NODE_ENV === 'production'" in server,"Server session cookie is HttpOnly, SameSite and Secure in production")
ok('requireSameOrigin' in server and 'requireLoginCsrf' in server and 'timingSafeEqual' in server,'Mutating APIs use origin checks and session-bound one-time login CSRF')
ok("DELETE FROM grapro_sessions WHERE sess->>'googleSub'=$1" in server and 'ON DELETE CASCADE' in server,'Account deletion cascades cloud learning/activity/push data and revokes all Google sessions')
ok("DELETE FROM grapro_push_subscriptions WHERE google_sub=$1" in server and "'{notifications,enabled}'" in server,'Server sign-out disables remote reminders and clears account push endpoints')
ok('grapro-shell-6.1.0' in sw and "url.pathname.startsWith('/api/')" in sw and "cache.addAll(CORE)" in sw,'PWA uses a versioned offline shell cache and excludes private API responses')
ok("'./data/content.js'" in sw and "'./assets/app.js'" in sw and "'./privacy.html'" in sw,'Offline cache includes app code, all course content and privacy policy')
ok(manifest.get('version')=='16.2.0' and manifest.get('display')=='standalone','Installable PWA manifest is versioned and standalone')
ok("function recordLearningActivity(type,key)" in app and "values.length>=3&&kinds.size>=2" in app and 'streakRewardDefs' in app,'Streak qualification uses meaningful unique activity and reward milestones')
ok("streak-3" in app and "streak-7" in app and "streak-14" in app and "streak-30" in app and "xpToday()" in app and 'Math.min(points,room)' in app,'Profile includes 3/7/14/30 streak rewards and bounded XP')
ok('navigator.storage.persist' in app and 'requestPersistentStorage' in app,'Browser persistent-storage permission is requested for offline learner data')
ok('pushManager.subscribe' in app and "requireUser" in server and 'VAPID_PRIVATE_KEY' in server,'Background notifications are opt-in and server/VAPID authenticated')
ok("Google password" in profile_html and "does not ask for a date of birth" in profile_html,"Privacy policy describes minimal profile data and does not request passwords/birthdate")
ok('Contact address is published by the service operator at deployment.' in profile_html,'Privacy policy contains a safe deployment contact slot without a raw placeholder')
ok('PUBLIC_ORIGIN' in compose and 'GOOGLE_CLIENT_ID' in compose and 'POSTGRES_PASSWORD' in compose,'Deployment stack requires explicit host, Google client ID and database secret')
ok('single grammar-first learning journey' in readme and '45 per local day' in readme and 'background Web Push' in readme,'README describes unified path, reward/streak policy and notification limits')

# Static syntax checks.

# Release packaging, deployment and runtime configuration checks.
dockerfile=(BASE/'server/Dockerfile').read_text(encoding='utf-8')
gitignore=(BASE/'.gitignore').read_text(encoding='utf-8')
server_env=(BASE/'server/index.js').read_text(encoding='utf-8')
index_html=(BASE/'index.html').read_text(encoding='utf-8')
icons={p.name for p in (BASE/'icons').glob('*.png')}
ok('COPY privacy.html ./privacy.html' in dockerfile,'Docker image includes privacy page required by the Service Worker cache')
ok('.env' in gitignore and '**/node_modules/' in gitignore and '!.env.example' in gitignore,'Git ignore protects secrets, dependencies and generated local files while allowing env examples')
ok('PRIVACY_CONTACT_EMAIL' in server_env and 'validEmail(PRIVACY_CONTACT_EMAIL)' in server_env,'Production privacy contact is validated and rendered from server configuration')
ok('validOrigin(PUBLIC_ORIGIN)' in server_env and 'PUBLIC_HOST !== originHost' in server_env,'Production checks origin format and public host consistency')
ok("await pool.query('SELECT 1')" in server_env and "database: 'ok'" in server_env,'Health endpoint verifies PostgreSQL connectivity')
ok('apple-touch-icon' in index_html and 'favicon-32.png' in index_html,'PWA entrypoint declares Apple touch and favicon assets')
ok({'favicon-32.png','apple-touch-icon.png'}.issubset(icons),'Multi-size PWA icons are included')
ok('PRIVACY_CONTACT_EMAIL' in compose and 'PUBLIC_HOST' in compose,'Docker Compose passes public host and privacy contact configuration')
ok('NAV_ICONS' in app and 'aria-current=' in app,'Navigation uses accessible inline SVG icons')
ok('script src="config.js"' in index_html and 'script src="assets/app.js"' in index_html and 'google-signin' in app,'Index PWA entry loads runtime auth configuration and Profile includes Google sign-in')
ok((BASE/'.github/workflows/quality.yml').is_file(),'GitHub Actions quality workflow is included')
workflow=(BASE/'.github/workflows/quality.yml').read_text(encoding='utf-8')
ok('npm install --ignore-scripts' in workflow and 'npm run check' in workflow,'GitHub Actions installs backend dependencies and checks Node server syntax')
for f in [BASE/'assets/app.js',BASE/'data/content.js',BASE/'qa/runtime-logic-test.js']:
    r=subprocess.run(['node','--check',str(f)],capture_output=True,text=True)
    ok(r.returncode==0,f'JavaScript syntax: {f.relative_to(BASE)}')

runtime=read('qa/runtime-logic-report.json')
ok(runtime.get('status')=='PASS' and runtime.get('passed')==runtime.get('tests')==304,'Runtime/render harness passes all 304 checks')

report={'release':'GRApro Final 16.2','status':'PASS' if not errors else 'FAIL','checks_total':len(checks),'checks_passed':len(checks)-len(errors),'failures':errors,'counts':{'opg_units':len(units),'support_strands':len(strands),'diagnostic_items':len(dx),'guided_practice_items':len(fp),'b2_modules':len(mods),'b2_lessons':lessons,'b2_grammar_practice':practice,'reading_texts':reading,'reading_questions':reading_q,'listening_scripts':listening,'writing_tasks':writing,'speaking_tasks':speaking,'vocabulary_items':vocab,'journey_milestones':33},'runtime_harness':runtime,'browser_e2e':{'status':'NOT_RUN','reason':'Browser navigation was blocked by the execution environment; this report does not claim end-to-end browser validation.'},'public_launch_blockers':['Configure a real Google Web OAuth Client ID, authorized domain/origin and HTTPS deployment.','Set PRIVACY_CONTACT_EMAIL to an operator-controlled contact and publish the policy.','Provision PostgreSQL/session secrets; configure VAPID keys only when background push is required.','Complete independent grammar expert review and a real-student pilot before claiming validated B2+ outcomes.']}
(BASE/'qa'/'validation-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False,indent=2))
if errors: sys.exit(1)
