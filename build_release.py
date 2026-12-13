#!/usr/bin/env python3
"""Build the standalone GRApro HTML and the complete offline-first project ZIP."""
from __future__ import annotations
import base64, hashlib, json, re, zipfile, os
from pathlib import Path
from datetime import datetime, timezone

BASE = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get('GRAPRO_OUTPUT_DIR', str(BASE / 'dist'))).expanduser().resolve()
VERSION = '16.2.0'

INCLUDE_FILES = [
    'index.html', 'privacy.html', 'manifest.webmanifest', 'sw.js', 'config.js',
    'README.md', 'PROJECT_FILES.md', 'RELEASE_NOTES.md', '.gitignore', '.env.example', '.dockerignore',
    'docker-compose.yml', 'Caddyfile', 'GRApro_FINAL.html',
    'assets/app.css', 'assets/app.js', 'data/content.js',
    'data/content-manifest.json', 'data/grapro-content.json',
    'data/assessment-model.json', 'data/destination-b2-crosswalk.json',
    'data/foundation-bridge-plan.json', 'data/foundation-dependency-map.json',
    'data/foundation-diagnostic-108.json', 'data/foundation-practice-108.json',
    'data/foundation-practice-54.json', 'data/foundation-strands.json',
    'data/opg-test-register.json', 'data/opg-unit-index-153.json', 'data/opg-unit-register.json',
    'server/index.js', 'server/package.json', 'server/schema.sql', 'server/Dockerfile', 'server/.env.example',
    'docs/GOOGLE_AUTH_AND_PRIVACY.md', 'docs/GOOGLE_OAUTH_SETUP.md', 'docs/OFFLINE_AND_SYNC.md',
    'docs/STREAK_AND_REMINDERS.md', 'docs/single-journey-architecture.md', 'docs/source-traceability.md',
    'qa/audit-release.py', 'qa/runtime-logic-test.js', 'qa/runtime-logic-report.json',
    'qa/validation-report.json', 'qa/release-manifest.json', 'qa/checksums.sha256', 'qa/browser-e2e-status.json',
    'tools/build_release.py', '.github/workflows/quality.yml',
]
INCLUDE_DIRS = ['data/modules', 'icons']


def read(rel: str) -> str:
    return (BASE / rel).read_text(encoding='utf-8')


def safe_script(text: str) -> str:
    # Prevent source content from terminating an inline script element.
    return re.sub(r'</script', r'<\\/script', text, flags=re.I)


def js_json(value) -> str:
    return json.dumps(value, ensure_ascii=False).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')


def build_standalone() -> Path:
    OUT.mkdir(parents=True, exist_ok=True)
    html = read('index.html')
    css = read('assets/app.css')
    app_js = read('assets/app.js')
    content_js = read('data/content.js')
    privacy = read('privacy.html').replace('href="./index.html"', 'href="javascript:history.back()"').replace('{{PRIVACY_CONTACT_EMAIL}}', 'Contact the service operator using the address published with the deployed service.')
    icon = base64.b64encode((BASE / 'icons/icon-192.png').read_bytes()).decode('ascii')

    html = re.sub(r'<link rel="manifest"[^>]*>', '', html, flags=re.I)
    html = re.sub(r'<link rel="apple-touch-icon"[^>]*>', '', html, flags=re.I)
    html = re.sub(r'<link rel="icon"[^>]*>', f'<link rel="icon" href="data:image/png;base64,{icon}">', html, flags=re.I)
    html = re.sub(r'<link rel="stylesheet" href="assets/app\.css">', '<style>\n' + css + '\n</style>', html, flags=re.I)
    config = "window.GRAproConfig = { apiBaseUrl: '', googleClientId: '', vapidPublicKey: '' }; window.GRAproPrivacy = " + js_json(privacy) + ';'
    scripts = '<script>\n' + safe_script(config) + '\n</script>\n'
    scripts += '<script>\n' + safe_script(content_js) + '\n</script>\n'
    scripts += '<script>\n' + safe_script(app_js) + '\n</script>'
    html = re.sub(r'<script src="config\.js"></script>\s*<script src="data/content\.js"></script>\s*<script src="assets/app\.js"></script>', lambda _m: scripts, html, flags=re.I)
    html = html.replace('<html lang="uz">', '<html lang="uz" data-grapro-build="standalone-offline">')
    html = html.replace('</head>', '<meta name="application-name" content="GRApro Offline Learning">\n</head>')
    if 'window.GRAproData' not in html or 'window.GRAproPrivacy' not in html or 'assets/app.js' in html or 'assets/app.css' in html:
        raise RuntimeError('Standalone build still references external app assets or misses inline data.')
    if 'googleClientId: \'\'' not in html:
        raise RuntimeError('Standalone file must not embed an unconfigured/secret Google client value.')
    out = OUT / 'GRApro_FINAL.html'
    out.write_text(html, encoding='utf-8')
    (BASE / 'GRApro_FINAL.html').write_text(html, encoding='utf-8')
    return out


def files_for_release() -> list[Path]:
    files = []
    for rel in INCLUDE_FILES:
        p = BASE / rel
        if not p.is_file():
            raise FileNotFoundError(f'Missing required release file: {rel}')
        files.append(p)
    for folder in INCLUDE_DIRS:
        p = BASE / folder
        if not p.is_dir():
            raise FileNotFoundError(f'Missing required release folder: {folder}')
        files.extend(x for x in p.rglob('*') if x.is_file())
    # Include the generated PWA-free standalone file inside the ZIP.
    standalone = BASE / 'GRApro_FINAL.html'
    if standalone not in files:
        files.append(standalone)
    # Never package secrets, caches, backups, temporary screenshots or dependency trees.
    clean = []
    for p in sorted(set(files)):
        rel = p.relative_to(BASE).as_posix()
        if p.name == '.env' or p.name.endswith('.secret') or 'node_modules' in p.parts or '__pycache__' in p.parts or p.suffix == '.pyc':
            continue
        if 'BACKUP' in rel or rel.endswith('.zip'):
            continue
        clean.append(p)
    return clean


def write_release_manifest(files: list[Path]) -> None:
    qa_dir = BASE / 'qa'
    validation = json.loads((BASE / 'qa/validation-report.json').read_text(encoding='utf-8'))
    runtime = json.loads((BASE / 'qa/runtime-logic-report.json').read_text(encoding='utf-8'))
    manifest = {
        'product': 'GRApro',
        'release': VERSION,
        'title': 'One continuous B1 → B2+ grammar learning journey',
        'built_at_utc': datetime.now(timezone.utc).isoformat(),
        'entrypoints': {
            'standalone_html': 'GRApro_FINAL.html',
            'installable_pwa': 'index.html',
        },
        'profile': 'Google Identity Services only; server verifies Google ID tokens. No GRApro password login.',
        'offline': 'Standalone HTML works locally; PWA shell is cached after its first HTTPS load. Account verification, cloud sync and remote push require connectivity.',
        'counts': {
            'oxford_units': 153, 'foundation_support_strands': 18,
            'foundation_diagnostic_questions': 108, 'foundation_guided_practice': 108,
            'destination_b2_modules': 14, 'b2_micro_lessons': 50,
            'b2_grammar_practice': 91, 'vocabulary_items': 210,
            'reading_texts': 14, 'listening_scripts': 14,
            'writing_tasks': 14, 'speaking_tasks': 14,
            'journey_milestones': 33,
        },
        'qa': {
            'static_checks': validation.get('checks_passed', 0),
            'runtime_and_render_checks': runtime.get('passed', 0),
            'browser_e2e': 'NOT_RUN — browser navigation blocked by execution environment',
            'live_google_oauth': 'NOT_CONFIGURED — requires operator OAuth client/domain/HTTPS',
            'live_push': 'NOT_CONFIGURED — requires VAPID keys and deployed scheduler',
        },
        'files': [p.relative_to(BASE).as_posix() for p in files if p.relative_to(BASE).as_posix() not in ('qa/release-manifest.json','qa/checksums.sha256')],
        'launch_blockers': [
            'Set a real Google Web OAuth Client ID and exact HTTPS origin.',
            'Set secure PostgreSQL and session secrets in a private .env file.',
            'Replace the privacy operator contact placeholder before public launch.',
            'Configure VAPID keys and a real operator contact only if background push is required.',
            'Complete independent grammar expert review and a real-student pilot before claiming validated B2+ outcomes.',
        ],
    }
    (qa_dir / 'release-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def write_checksums(files: list[Path]) -> None:
    lines = []
    for p in sorted(files):
        rel = p.relative_to(BASE).as_posix()
        if rel == 'qa/checksums.sha256':
            continue
        digest = hashlib.sha256(p.read_bytes()).hexdigest()
        lines.append(f'{digest}  {rel}')
    (BASE / 'qa/checksums.sha256').write_text('\n'.join(lines) + '\n', encoding='utf-8')


def build_zip() -> Path:
    files = files_for_release()
    write_release_manifest(files)
    # refresh list to include the release manifest/checksum files
    files = files_for_release()
    write_checksums(files)
    files = files_for_release()
    out = OUT / 'GRApro_FINAL_BUNDLE.zip'
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in files:
            z.write(p, p.relative_to(BASE).as_posix())
    with zipfile.ZipFile(out, 'r') as z:
        bad = z.testzip()
        if bad:
            raise RuntimeError(f'ZIP CRC error in {bad}')
        names = set(z.namelist())
        required = {'GRApro_FINAL.html','index.html','assets/app.js','assets/app.css','data/content.js','server/index.js','server/Dockerfile','privacy.html','icons/favicon-32.png','icons/apple-touch-icon.png','.gitignore','qa/validation-report.json'}
        if not required.issubset(names):
            raise RuntimeError(f'Missing ZIP entries: {sorted(required-names)}')
        if any(n.endswith('/.env') or n == '.env' for n in names):
            raise RuntimeError('Private .env file must never be included in release ZIP.')
    (OUT / 'GRApro_FINAL_BUNDLE.sha256').write_text(hashlib.sha256(out.read_bytes()).hexdigest() + '  GRApro_FINAL_BUNDLE.zip\n', encoding='utf-8')
    return out


def main():
    standalone = build_standalone()
    # Include a browser-E2E status record, explicitly not claiming an unavailable browser test.
    status = {
        'status': 'NOT_RUN',
        'reason': 'Browser navigation was blocked by the execution environment; runtime/render checks use a deterministic Node VM harness.',
        'live_google_oauth': 'NOT_RUN — requires a real OAuth client and HTTPS origin.',
        'live_push': 'NOT_RUN — requires VAPID keys, browser permission and a deployed server scheduler.',
        'docker_deploy': 'NOT_RUN — Docker Engine is not available in this build environment.',
    }
    (BASE / 'qa' / 'browser-e2e-status.json').write_text(json.dumps(status, indent=2) + '\n', encoding='utf-8')
    files = files_for_release()
    write_release_manifest(files)
    files = files_for_release()
    write_checksums(files)
    zip_path = build_zip()
    print(json.dumps({
        'standalone_html': str(standalone),
        'standalone_bytes': standalone.stat().st_size,
        'zip': str(zip_path),
        'zip_bytes': zip_path.stat().st_size,
        'zip_entries': len(zipfile.ZipFile(zip_path).namelist()),
        'sha256': hashlib.sha256(zip_path.read_bytes()).hexdigest(),
    }, indent=2))

if __name__ == '__main__':
    main()
