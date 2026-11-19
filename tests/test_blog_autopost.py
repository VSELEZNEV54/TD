import datetime
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'deploy'))
import blog_publish
from blog_release import build_release


def hub(slugs):
    buttons = '<button data-rubric="">Все</button><button data-rubric="Уроки">Уроки</button>'
    cards = ''.join(f'<li data-rubric="Уроки"><a class="pcard" href="/blog/{s}/">{s}</a></li>' for s in slugs)
    return (f'<html><head></head><body><div class="rchips" data-rchips>{buttons}</div>'
            f'<ul class="posts3 posts3--hub">{cards}</ul></body></html>')


def sitemap(slugs):
    urls = ['https://teacherdesk.ru/', 'https://teacherdesk.ru/blog/']
    urls += ['https://teacherdesk.ru/blog/' + s + '/' for s in slugs]
    return ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
            ''.join(f'<url><loc>{url}</loc></url>' for url in urls) + '</urlset>').encode()


class BlogAutopostTests(unittest.TestCase):
    def test_release_excludes_prebuilt_future_pages_and_photos(self):
        # Проверяем чистый экспорт на границе двух дат из редакционного календаря.
        sys.path.insert(0, str(ROOT / 'build'))
        import blog_md
        dates = []
        for path in (ROOT / 'blog/stati').glob('*.md'):
            head, article = blog_md.parse(path)
            if head['status'] == 'approved' and blog_md.photos_ready(article['images']):
                dates.append((datetime.date.fromisoformat(head['date']), head['id']))
        dates.sort()
        if len({day for day, _ in dates}) < 2:
            self.skipTest('В календаре меньше двух дат с одобренными материалами')
        day, first = dates[0]
        later = dates[-1][1]
        with tempfile.TemporaryDirectory() as tmp:
            public = Path(tmp) / 'public'
            build_release(public, day)
            self.assertTrue((public / 'blog' / first / 'index.html').is_file())
            self.assertTrue((public / 'assets/img/blog' / first / '3.jpg').is_file())
            self.assertFalse((public / 'blog' / later).exists())
            self.assertFalse((public / 'assets/img/blog' / later).exists())
            self.assertFalse((public / '_pages').exists())
            urls = [e.text for e in ET.parse(public / 'sitemap.xml').findall('.//{*}loc')]
            self.assertIn(blog_publish.BASE + first + '/', urls)
            self.assertNotIn(blog_publish.BASE + later + '/', urls)

    def test_repeat_recovery_and_removal_in_an_existing_blog(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            site, source, state = root / 'public', root / 'private', root / 'state'
            (source / 'blog/stati').mkdir(parents=True)
            (source / 'blog/stati/urok.md').touch()
            (site / 'blog/old').mkdir(parents=True)
            old = site / 'blog/old/index.html'
            old.write_text('Статья клиента')
            home = site / 'index.html'
            home.write_text('Главная клиента')
            hub_path = site / 'blog/index.html'
            hook = '<script src="/_td/metrika.js?v=123" defer></script>'
            hub_path.write_text(hub(['old']).replace('</head>', hook + '</head>'))
            xml = site / 'sitemap.xml'
            xml.write_bytes(sitemap(['old']))
            active = ['urok']

            def build(public, day, source):
                (public / 'blog').mkdir(parents=True)
                (public / 'blog/index.html').write_text(hub(active))
                (public / 'sitemap.xml').write_bytes(sitemap(active))
                for slug in active:
                    (public / 'blog' / slug).mkdir()
                    (public / 'blog' / slug / 'index.html').write_text('<head></head><h1>Урок</h1>')
                    images = public / 'assets/img/blog' / slug
                    images.mkdir(parents=True)
                    for n in ('cover', '1', '2', '3'):
                        (images / (n + '.jpg')).write_bytes(n.encode())

            day = datetime.date(2027, 1, 12)
            run = lambda: blog_publish.publish(site, state, source, day)
            writer = blog_publish.write_if_changed

            def interrupt(path, data):
                if path == xml:
                    raise OSError('тест прерывания')
                writer(path, data)

            with patch.object(blog_publish, 'build_release', build):
                with patch.object(blog_publish, 'write_if_changed', interrupt), self.assertRaises(OSError):
                    run()
                run()
                self.assertIn('/blog/urok/', hub_path.read_text())
                self.assertIn('/blog/old/', hub_path.read_text())
                self.assertIn(hook, (site / 'blog/urok/index.html').read_text())
                self.assertIn(blog_publish.BASE + 'urok/', xml.read_text())
                self.assertTrue((site / 'assets/img/blog/urok/3.jpg').is_file())
                stamp = xml.stat().st_mtime_ns
                run()
                self.assertEqual(xml.stat().st_mtime_ns, stamp)
                active.clear()
                run()
                self.assertNotIn('/blog/urok/', hub_path.read_text())
                self.assertNotIn(blog_publish.BASE + 'urok/', xml.read_text())
                self.assertFalse((site / 'blog/urok/index.html').exists())
                self.assertFalse((site / 'assets/img/blog/urok/3.jpg').exists())
            self.assertIn('/blog/old/', hub_path.read_text())
            self.assertIn(blog_publish.BASE + 'old/', xml.read_text())
            self.assertEqual(old.read_text(), 'Статья клиента')
            self.assertEqual(home.read_text(), 'Главная клиента')
