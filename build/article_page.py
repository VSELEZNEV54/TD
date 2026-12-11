# -*- coding: utf-8 -*-
"""Общий шаблон статьи: широкая обложка, текст слева и содержание справа."""
from html import escape
from pathlib import Path
import re
from blocks import BASE, REG, btn, crumbs, cta, faq, ic, plain, sec_head, section, typo

SITE = Path(__file__).resolve().parent.parent / 'site'


def home_faq():
    """FAQ читается из видимого блока главной, чтобы ответы не расходились."""
    html = (SITE / 'index.html').read_text(encoding='utf-8')
    start = html.find('<div class="faq"')
    end = html.find('data-ask-open', start)
    if start < 0 or end < 0:
        raise ValueError('Не найден общий FAQ на главной')
    pairs = re.findall(r'<summary>(.*?)<span class="faq__x".*?<div class="faq__a">(.*?)</div></details>',
                       html[start:end], re.S)
    if not pairs:
        raise ValueError('Общий FAQ на главной пуст')
    return [(plain(q), a) for q, a in pairs]


def photo(img, variant='inline', eager=False):
    """Фото или иллюстрация статьи контент-завода: большая и уменьшенная копия JPEG."""
    w, h = (int(x) for x in img['size'].split('x'))
    load = 'fetchpriority="high"' if eager else 'loading="lazy" decoding="async"'
    cap = f'<figcaption>{typo(img["caption"])}</figcaption>' if img.get('caption') else ''
    srcset = f' srcset="{img["small"]} 800w, {img["src"]} {w}w"' if img.get('small') and w > 800 else ''
    return (f'<figure class="article-media article-media--{variant} article-media--photo">'
            f'<img src="{img["src"]}"{srcset} '
            f'sizes="(max-width: 760px) 100vw, 900px" width="{w}" height="{h}" alt="{escape(img["alt"], quote=True)}" {load}>'
            f'{cap}</figure>')


def media(p, variant='inline', caption=''):
    from templates import RUBRIC_COVER
    label = escape('Иллюстрация к статье: ' + plain(p['h1']), quote=True)
    picture = f'''<div class="article-media__picture pcard__pic pc--{RUBRIC_COVER.get(p.get('rubric'), 1)}" role="img" aria-label="{label}">
      <i class="pcard__a" aria-hidden="true"></i><i class="pcard__b" aria-hidden="true"></i>
      <span class="pcard__ic" aria-hidden="true">{ic(p['icon'])}</span>
    </div>'''
    caption = f'<figcaption>{typo(caption)}</figcaption>' if caption else ''
    return f'<figure class="article-media article-media--{variant}">{picture}{caption}</figure>'


# Иллюстрации в тексте: живые кадры TeacherDesk по теме статьи (продукт вместо картинок).
# Свой набор можно задать в контенте ключом media: ['debt', 'week'].
RUBRIC_DEMOS = {'Поиск учеников': ['card', 'week'], 'Налоги': ['debt', 'desk'], 'Организация': ['desk', 'week'],
                'Начало работы': ['trial', 'week'], 'ИИ на уроках': ['ai', 'ai-tasks'], 'Онлайн-уроки': ['board', 'cabinet'],
                'Работа с учениками': ['hw', 'card'], 'Деньги': ['debt', 'card'], 'Методика': ['journal', 'hw']}
DEMO_CAPTIONS = {
    'card': 'Карточка ученика в TeacherDesk: уроки, задания и оплаты в одном месте',
    'week': 'Расписание недели в TeacherDesk: перенос ученик видит сразу',
    'debt': 'Оплаты в TeacherDesk: видно, кто должен, напоминание уходит само',
    'desk': 'Главный экран кабинета: уроки на сегодня, долги и работы на проверку',
    'trial': 'Пробный период TeacherDesk: 14 дней полного доступа без карты',
    'ai': 'ИИ-ассистент готовит план урока по теме и длительности занятия',
    'ai-tasks': 'Ассистент подбирает задания с ответами по теме и уровню ученика',
    'board': 'Видео и онлайн-доска в одном окне, листы сохраняются после урока',
    'cabinet': 'Кабинет ученика: вход в урок, задания и ошибки на повторение',
    'hw': 'Проверка задания: ошибки сами уходят в карточки на повторение',
    'journal': 'Журнал занятий: темы и задания рядом с каждым уроком',
}


def demo_media(name):
    import demos
    return (f'<figure class="article-media article-media--demo"><div class="article-media__demo">{demos.get(name)}</div>'
            f'<figcaption>{typo(DEMO_CAPTIONS.get(name, ""))}</figcaption></figure>')


def sidebar(p, toc):
    nav = f'<nav class="art__toc" aria-label="Ключевые блоки статьи"><h2 class="art__toch">В статье</h2><ol data-toc>{toc}</ol></nav>' if toc else ''
    return f'''<aside class="article-sidebar" aria-label="Навигация и знакомство с TeacherDesk">
      {nav}
      <div class="article-sidebar__promos">
      <section class="pfc article-promo article-promo--trial" aria-labelledby="h-article-trial">
        <span class="article-promo__badge">14 дней бесплатно</span>
        <h3 class="pfc__t" id="h-article-trial">Попробуйте TeacherDesk на своих учениках</h3>
        <p class="pfc__d">Расписание, оплаты и задания в одном кабинете. Полный доступ без карты.</p>
        {btn('Попробовать бесплатно', REG, 'white')}
      </section>
      <section class="pfc article-promo article-promo--consult" aria-labelledby="h-article-consult">
        <span class="article-promo__icon" aria-hidden="true">{ic('chat', 'ic ic--20')}</span>
        <h3 class="pfc__t" id="h-article-consult">Поможем разобраться с сервисом</h3>
        <p class="pfc__d">Расскажем, как начать и перенести работу в TeacherDesk. Оставьте запрос на консультацию.</p>
        <button class="btn btn--ghost" type="button" data-ask-open data-consult-open data-source-tag="article-{escape(p['id'], quote=True)}"><span>Быстрая консультация</span></button>
      </section>
      </div>
    </aside>'''


def render(p, c, x):
    from templates import expand, post_cards
    secs = c['sections']
    # Только выбранные редактором ключевые блоки. Полный список заголовков не выводим.
    targets = {s.get('id') or 'r' + str(i + 1) for i, s in enumerate(secs)}
    entries = c.get('toc', [])[:3]
    if any(sid not in targets for sid, _ in entries):
        raise ValueError('Краткая навигация ведет к неизвестному разделу статьи')
    toc = ''.join(f'<li><a href="#{escape(sid, quote=True)}">{typo(escape(label))}</a></li>' for sid, label in entries)
    shots = c.get('media') or RUBRIC_DEMOS.get(p.get('rubric'), ['desk', 'week'])
    imgs = c.get('images') or {}
    inline_photos = [img for n, img in imgs.items() if n != 'cover' and img['exists']]
    if inline_photos:
        seq = []
        for i, img in enumerate(inline_photos):
            seq.append((photo(img), img.get('after'), False))
            if i < 2:
                seq.append((demo_media(shots[i % len(shots)]), None, True))
        last = max(0, len(secs) - 2)
        slots = sorted({min(last, max(0, round((k + 1) * len(secs) / (len(seq) + 1)) - 1))
                        for k in range(len(seq))})
        sections_by_id = {s['id']: i for i, s in enumerate(secs[:-1]) if s.get('id')}
        positions = [sections_by_id.get(after, slots[min(k, len(slots) - 1)])
                     for k, (_, after, _) in enumerate(seq)]
        # Вначале сохраняем места фотографий. Кадры интерфейса занимают свободные разделы.
        unoccupied = set(range(last + 1)) - {pos for pos, (_, _, demo) in zip(positions, seq) if not demo}
        place = {}
        for pos, (item, _, demo) in zip(positions, seq):
            if demo and len(inline_photos) >= 3 and unoccupied:
                pos = min(unoccupied, key=lambda slot: (abs(slot - pos), slot))
                unoccupied.remove(pos)
            place.setdefault(pos, []).append(item)
    else:
        positions = [max(0, len(secs) // 3 - 1), max(1, 2 * len(secs) // 3 - 1)]
        place = {}
        for k, pos in enumerate(positions):
            if k < len(shots):
                place.setdefault(pos, []).append(demo_media(shots[k]))
    body = []
    for i, s in enumerate(secs):
        sid = s.get('id') or 'r' + str(i + 1)
        body.append(f'<h2 id="{sid}">{typo(s["h2"])}</h2>\n{typo(expand(s["html"], x))}')
        body.extend(place.get(i, []))
    upd = c.get('updated', c['published'])
    dates = f'Опубликовано <time datetime="{c["published"]}">{x.date(c["published"])}</time>'
    if upd != c['published']:
        dates += f' · обновлено <time datetime="{upd}">{x.date(upd)}</time>'
    words = len(plain(' '.join(s['html'] for s in secs)).split())
    mins = max(3, round(words / 180))
    note = ''
    if p['status'] == 'example':
        msg = p.get('_note') or 'Это пример страницы: текст демонстрационный, настоящая статья появится позже.'
        note = f'<p class="exnote">{ic("note")}<span>{typo(msg)}</span></p>'
    cover = photo(imgs['cover'], 'cover', eager=True) if imgs.get('cover', {}).get('exists') else media(p, 'cover')
    head = f'''<div class="rprog" data-rprog aria-hidden="true"><i></i></div>
<article class="art article-page">
  <header class="art__head"><div class="wrap art__hw">
    {crumbs(x.trail(p))}
    <p class="art__cat"><span class="pcard__cat">{typo(p.get('rubric', ''))}</span><span>{mins}&nbsp;мин чтения</span></p>
    <h1 class="art__h">{typo(p['h1'])}</h1>
    <p class="art__lead">{typo(c['lead'])}</p>
    <p class="art__meta"><span class="av av--me" aria-hidden="true">TD</span><span><b>{typo(c.get('author', 'Редакция TeacherDesk'))}</b><small>{dates}</small></span></p>
    {note}
    {cover}
  </div></header>
  <div class="wrap art__in">
    {sidebar(p, toc)}
    <div class="art__body prose">{''.join(body)}</div>
  </div>
</article>'''
    out = [head]
    rel = [i for i in c.get('related', []) if i in x.reg and x.reg[i]['type'] == 'article' and i != p['id']]
    if not rel:
        rel = [i for i in x.section_ids('blog') if i != p['id'] and x.reg[i]['type'] == 'article' and x.visible(i)][:3]
    # статьи первого месяца завода выходят без перелинковки: links: 0 в шапке убирает и «Читайте также»
    if c.get('factory') and not c.get('links'):
        rel = []
    if rel:
        out.append(section(sec_head('Читайте также', 'Еще статьи для репетиторов', '', 'h-also', 'q', ('Все статьи', '/blog/')) + post_cards(rel, x), label='h-also'))
    out.append(faq(home_faq(), 'Частые вопросы'))
    cc = c.get('cta', {})
    out.append(cta(cc.get('title'), cc.get('second') if not c.get('factory') or c.get('links') else None))
    ld = {'@type': 'Article', 'headline': plain(p['h1']), 'description': p['description'], 'inLanguage': 'ru-RU',
          'datePublished': c['published'], 'dateModified': c.get('updated', c['published']),
          'author': {'@type': 'Organization', 'name': 'TeacherDesk'}, 'publisher': {'@id': BASE + '/#org'},
          'mainEntityOfPage': BASE + p['url'], 'image': BASE + '/assets/img/og-home.jpg'}
    return '\n'.join(out), [ld]
