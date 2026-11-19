"""Число фотографий для выпуска, предпросмотра и самой статьи."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'blog'))
import zavod
import article_page
import blog_md
from build import Ctx


class ArticlePhotosTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.articles = Path(temp.name) / 'stati'
        self.photos = Path(temp.name) / 'images'
        self.articles.mkdir()
        (self.photos / 'urok').mkdir(parents=True)
        for module in (blog_md, zavod):
            for name, value in [('STATI', self.articles), ('IMG', self.photos)]:
                target = patch.object(module, name, value)
                target.start()
                self.addCleanup(target.stop)

    def write_article(self, count=None):
        fields = dict.fromkeys(blog_md.REQUIRED, 'Урок')
        fields.update(id='urok', status='approved', date='2027-01-12', links='0')
        if count is not None:
            fields.update(body_photos=str(count), img3_after='primer', img3_alt='Упражнение на листе')
        head = '\n'.join(f'{key}: {value}' for key, value in fields.items())
        body = '\n\n'.join(f'## Урок {{#{sid}}}\n\nТекст.' for sid in ('start', 'shag', 'primer', 'oplaty', 'korotko'))
        (self.articles / 'urok.md').write_text('---\n' + head + '\n---\n' + body)

    def add_photos(self, *slots):
        for slot in slots:
            (self.photos / 'urok' / f'{slot}.jpg').touch()

    def page(self):
        pages, problems = blog_md.registry(['--date=2027-02-01'])
        self.assertEqual(len(pages), 1, problems)
        page = pages[0]
        html, _ = article_page.render(page, blog_md.CONTENT[page['id']], Ctx(pages))
        return page['status'], html

    def test_required_third_photo_is_inside_body(self):
        self.write_article(3)
        self.add_photos('cover', '1', '2')
        self.assertFalse(zavod.images_ready('urok'))
        self.assertEqual(self.page()[0], 'example')
        self.add_photos('3')
        self.assertTrue(zavod.images_ready('urok'))
        status, html = self.page()
        self.assertEqual(status, 'published')
        header, body = html.split('<div class="art__body prose">')
        self.assertEqual(header.count('article-media--cover article-media--photo'), 1)
        self.assertEqual(body.count('article-media--inline article-media--photo'), 3)
        self.assertIn('/urok/3.jpg', body.split('id="primer"')[1].split('<h2')[0])

    def test_fourth_planned_photo_is_required_and_rendered(self):
        self.write_article(4)
        self.add_photos('cover', '1', '2', '3')
        self.assertEqual(self.page()[0], 'example')
        self.add_photos('4')
        status, html = self.page()
        self.assertEqual(status, 'published')
        self.assertEqual(html.count('article-media--inline article-media--photo'), 4)

    def test_earlier_approved_format_remains_readable(self):
        self.write_article()
        self.add_photos('cover', '1', '2')
        status, html = self.page()
        self.assertEqual(status, 'example')
        self.assertFalse(zavod.images_ready('urok'))
        self.assertEqual(html.count('article-media--inline article-media--photo'), 2)
        self.assertNotIn('/urok/2-s.jpg', html)

    def test_length_counts_reader_copy_and_excludes_promo(self):
        c = {'lead': 'Про урок.', 'sections': [{'h2': 'Задача', 'html':
             '<p>Проверьте <b>сумму</b>.</p><table><tr><td>2</td><td>руб.</td></tr></table>[[promo:crm]]'}]}
        self.assertEqual(zavod.reading_chars(c), len('Про урок. Задача Проверьте сумму. 2 руб.'))
