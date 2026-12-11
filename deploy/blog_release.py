#!/usr/bin/env python3
"""Собрать публичный сайт на московскую дату из локальных материалов TeacherDesk."""
import argparse
import datetime
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
MSK = datetime.timezone(datetime.timedelta(hours=3))


def build_release(output, day, source=ROOT):
    output = Path(output).expanduser().resolve()
    source = Path(source).resolve()
    if output.exists():
        raise ValueError(f'Для выпуска нужна новая папка: {output}')
    if source in output.parents and output.relative_to(source).parts[0] in ('build', 'blog', 'site'):
        raise ValueError('Выберите папку вне исходных материалов сборки')
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.teacherdesk-release-', dir=output.parent) as tmp:
        work = Path(tmp)
        # В Git лежат также собранные страницы студии. Публичные внутренние страницы
        # создаем заново: свежий клон не содержит локального манифеста прошлой сборки.
        for folder in ('build', 'blog/stati', 'site/assets'):
            shutil.copytree(source / folder, work / folder, ignore=shutil.ignore_patterns('.*', '__pycache__'))
        site = work / 'site'
        shutil.copy2(source / 'site/index.html', site / 'index.html')
        when = '--date=' + day.isoformat()
        for script in ('build/build.py', 'build/sync_home.py'):
            subprocess.run([sys.executable, '-B', script, '--release', when], cwd=work, check=True)

        # Иллюстрации будущих и отложенных статей тоже имеют публичные прямые адреса.
        photos = site / 'assets/img/blog'
        if photos.is_dir():
            for folder in photos.iterdir():
                if folder.is_dir() and not (site / 'blog' / folder.name / 'index.html').is_file():
                    (site / 'assets/img/og' / (folder.name + '.jpg')).unlink(missing_ok=True)
                    shutil.rmtree(folder)
        subprocess.run([sys.executable, '-B', 'build/seo_audit.py'], cwd=work, check=True)
        site.rename(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='новая папка для готового сайта')
    parser.add_argument('--date', type=datetime.date.fromisoformat, help='дата для проверки выпуска')
    args = parser.parse_args()
    day = args.date or datetime.datetime.now(MSK).date()
    try:
        build_release(args.output, day)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f'Выпуск не собран: {exc}\n')
    print(f'Выпуск {day:%d.%m.%Y}, каталог {args.output}')


if __name__ == '__main__':
    main()
