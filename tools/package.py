"""Package authored sources only. Usage: python3 tools/package.py /tmp/Copyfish-Quick-Translate.zip"""
from pathlib import Path
import sys
import zipfile

root = Path(__file__).resolve().parent.parent
output = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/Copyfish-Quick-Translate.zip').resolve()
directories = {'_locales', 'config', 'images', 'scripts', 'styles', 'docs', 'tests', 'tools'}
root_files = {'LICENSE', 'README.md', 'PLAN.md', 'SETUP.md', 'manifest.json', 'manifest-chrome.json'}
with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
    for source in sorted(root.rglob('*')):
        relative = source.relative_to(root)
        if not source.is_file() or source.is_symlink():
            continue
        if any(part.startswith('.') or part == '__pycache__' for part in relative.parts):
            continue
        if len(relative.parts) == 1:
            if relative.name not in root_files and source.suffix != '.html':
                continue
        elif relative.parts[0] not in directories:
            continue
        if source.suffix.lower() not in {'.js', '.cjs', '.py', '.md', '.json', '.css', '.html', '.png', '.jpg', '.svg'} and relative.name != 'LICENSE':
            continue
        archive.write(source, Path('Copyfish-Quick-Translate') / relative)
print(output)
