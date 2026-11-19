#!/usr/bin/env python3
"""Выпустить готовые статьи из локального архива в блог действующего сайта."""
import argparse
import datetime
import fcntl
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from xml.etree import ElementTree as ET

from blog_release import build_release, MSK, ROOT


BASE = 'https://teacherdesk.ru/blog/'
NS = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
ET.register_namespace('', NS[1:-1])
CARDS = re.compile(r'(<ul\b[^>]*class="[^"]*\bposts3--hub\b[^"]*"[^>]*>)(.*?)(</ul>)', re.S)
FILTERS = re.compile(r'(<div\b[^>]*\bdata-rchips\b[^>]*>)(.*?)(</div>)', re.S)
SLUG = re.compile(r'href="/blog/([a-z0-9-]+)/"')
ANALYTICS = re.compile(r'<script\b[^>]*\bsrc=["\']/_td/[^"\']+["\'][^>]*>\s*</script>', re.I)


def update_hub(live, release, managed):
    """Обновить карточки редакции, сохранив статьи клиента, его меню и аналитику."""
    def match(pattern, html):
        matches = list(pattern.finditer(html))
        if len(matches) != 1:
            raise ValueError('В /blog/index.html не найден единственный список статей или рубрик')
        return matches[0]

    def cards(html):
        result = []
        for item in re.findall(r'<li\b[^>]*>.*?</li>', html, re.S):
            link = SLUG.search(item)
            result.append((link[1] if link else None, item))
        return result

    old = match(CARDS, live)
    new = match(CARDS, release)
    listing = ''.join(item for slug, item in cards(new[2]) if slug in managed)
    listing += ''.join(item for slug, item in cards(old[2]) if slug not in managed)
    live = live[:old.start(2)] + listing + live[old.end(2):]
    current = match(FILTERS, live)
    rubrics = set(re.findall(r'\bdata-rubric="([^"]*)"', listing)) | {''}
    buttons = {}
    for source in (current[2], match(FILTERS, release)[2]):
        for button in re.findall(r'<button\b[^>]*>.*?</button>', source, re.S):
            key = re.search(r'\bdata-rubric="([^"]*)"', button)
            if key and key[1] in rubrics:
                buttons.setdefault(key[1], button)
    return live[:current.start(2)] + ''.join(buttons.values()) + live[current.end(2):]


def update_sitemap(live, release, managed, day, hub_changed):
    current = ET.fromstring(live)
    ready = ET.fromstring(release)
    if current.tag != NS + 'urlset' or ready.tag != NS + 'urlset':
        raise ValueError('Для карты сайта нужен sitemap.xml в формате urlset')
    urls = {BASE + slug + '/' for slug in managed}
    hub = None
    previous_urls = set()
    for entry in list(current):
        loc = entry.findtext(NS + 'loc')
        if loc in urls:
            previous_urls.add(loc)
            current.remove(entry)
        elif loc == BASE:
            hub = entry
    if hub is None:
        raise ValueError('В действующей карте сайта не найден адрес ' + BASE)
    additions = [e for e in ready if e.findtext(NS + 'loc') in urls]
    if hub_changed or previous_urls != {e.findtext(NS + 'loc') for e in additions}:
        lastmod = hub.find(NS + 'lastmod')
        if lastmod is None:
            lastmod = ET.SubElement(hub, NS + 'lastmod')
        lastmod.text = day.isoformat()
    current.extend(additions)
    return ET.tostring(current, encoding='utf-8', xml_declaration=True) + b'\n'


def write_if_changed(path, data):
    if path.is_file() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix='.td-blog-', delete=False) as tmp:
        pending = Path(tmp.name)
        try:
            tmp.write(data)
            tmp.flush()
            os.fchmod(tmp.fileno(), 0o644)
            os.replace(pending, path)
        finally:
            pending.unlink(missing_ok=True)


def publish(site, state, source=ROOT, day=None):
    site, state, source = (Path(p).resolve() for p in (site, state, source))
    if site == source or source in site.parents or site in source.parents or site == state or site in state.parents:
        raise ValueError('Храните исходники и состояние таймера отдельно от публичного сайта')
    hub = site / 'blog/index.html'
    sitemap = site / 'sitemap.xml'
    if not hub.is_file() or not sitemap.is_file() or (site / '_pages/index.html').exists():
        raise ValueError('Укажите публичный каталог TeacherDesk с blog/index.html и sitemap.xml. Для нового сайта сначала соберите выпуск.')
    state.mkdir(parents=True, exist_ok=True)
    with (state / 'publish.lock').open('a') as lock, tempfile.TemporaryDirectory(prefix='teacherdesk-blog-') as tmp:
        fcntl.flock(lock, fcntl.LOCK_EX)
        day = day or datetime.datetime.now(MSK).date()
        release = Path(tmp) / 'site'
        build_release(release, day, source)
        journal = state / 'publication.json'
        previous = json.loads(journal.read_text()) if journal.exists() else {'date': '', 'files': []}
        if previous['date'] > day.isoformat():
            raise ValueError('На сервере уже применен выпуск более поздней даты')
        # Журнал включает и начатый выпуск. После прерывания следующий запуск
        # закончит запись или уберет успевшие попасть на диск отложенные статьи.
        old_files = set(previous['files'])
        allowed_path = re.compile(r'(?:blog/[a-z0-9-]+/index\.html|assets/img/blog/[a-z0-9-]+/(?:cover|og|[0-9]+)(?:-s)?\.jpg)')
        if any(not allowed_path.fullmatch(path) for path in old_files):
            raise ValueError('В журнале публикации обнаружен неизвестный путь')
        catalog = {p.stem for p in (source / 'blog/stati').glob('*.md')}
        active = {s for s in catalog if (release / 'blog' / s / 'index.html').is_file()
                  and (release / 'assets/img/blog' / s / 'cover.jpg').is_file()}
        managed = active | {Path(p).parent.name for p in old_files if p.startswith('blog/')}
        before = hub.read_text(encoding='utf-8')
        after = update_hub(before, (release / 'blog/index.html').read_text(), managed)
        xml = update_sitemap(sitemap.read_bytes(), (release / 'sitemap.xml').read_bytes(), managed, day, before != after)
        scripts = ANALYTICS.findall(before)
        photos = sorted(p.relative_to(release).as_posix() for s in active for p in (release / 'assets/img/blog' / s).glob('*.jpg'))
        pages = sorted(f'blog/{s}/index.html' for s in active)
        current = set(photos + pages)
        if any(not allowed_path.fullmatch(path) for path in current):
            raise ValueError('Неизвестное имя файла в фотографиях или статьях выпуска')

        def save(files):
            write_if_changed(journal, json.dumps({'date': day.isoformat(), 'files': sorted(files)}).encode())

        save(old_files | current)
        for path in photos:
            write_if_changed(site / path, (release / path).read_bytes())
        for slug in active:
            og = Path('assets/img/og') / (slug + '.jpg')
            if (release / og).is_file() and not (site / og).exists():
                write_if_changed(site / og, (release / og).read_bytes())
        for path in pages:
            html = (release / path).read_text()
            extra = ''.join(tag for tag in scripts if tag not in html)
            write_if_changed(site / path, html.replace('</head>', extra + '</head>', 1).encode())
        write_if_changed(hub, after.encode())
        write_if_changed(sitemap, xml)
        for path in old_files - current:
            (site / path).unlink(missing_ok=True)
        save(current)
        print(f'В блоге на {day:%d.%m.%Y} опубликовано статей из плана: {len(active)}.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site-root', type=Path, required=True, help='публичный каталог сайта клиента')
    parser.add_argument('--state-dir', type=Path, required=True, help='приватный каталог журнала и блокировки')
    args = parser.parse_args()
    try:
        publish(args.site_root, args.state_dir)
    except (OSError, ValueError, ET.ParseError) as exc:
        parser.exit(1, f'Публикация не завершена: {exc}\n')
