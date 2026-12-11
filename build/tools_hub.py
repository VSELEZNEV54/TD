# -*- coding: utf-8 -*-
"""Одна сетка инструментов и переходы к возможностям платформы."""
from blocks import BASE, FEATURES, cta, feature_cards, ic, phero, sec_head, section, typo
import previews


CATALOG = [
    ('kalkulyator', 'Калькулятор дохода', 'Бесплатно, без регистрации',
     'Доход за месяц и ставка под вашу нагрузку', 'kalkulyator', 'Деньги и документы'),
    ('dogovor', 'Генератор договора', 'Бесплатно, без регистрации',
     'Данные сторон, условия занятий и файл DOCX', 'dogovor', 'Деньги и документы'),
    ('anketa', 'Объявление репетитора', 'Бесплатно, без регистрации',
     'Примеры объявлений и конструктор текста', 'anketa', 'Деньги и документы'),
    ('tablica-ucheta', 'Таблица учета', '14 дней в TeacherDesk',
     'Ученики, занятия, оплаты и баланс в платформе', 'tablica-ucheta', 'В TeacherDesk'),
    ('shablon-raspisaniya', 'Таблица расписания', '14 дней в TeacherDesk',
     'Неделя, месяц, повторы и переносы в календаре', 'shablon-raspisaniya', 'В TeacherDesk'),
    ('ii-assistent', 'ИИ-помощник', '14 дней в TeacherDesk',
     'План урока и задания в личном кабинете', 'plan-uroka', 'В TeacherDesk'),
]
# Рубрики каталога в порядке показа. Инструменты второй волны берут рубрику из реестра (поле rubric).
RUBRICS = ['Деньги и документы', 'На урок', 'Задания и игры', 'Учеба и экзамены', 'В TeacherDesk']


def items(x):
    """Все карточки каталога: старые с ручными подписями, новые из реестра, по рубрикам."""
    known = {it[0] for it in CATALOG}
    extra = [(q['id'], q['nav'], 'Бесплатно, без регистрации', q.get('card', ''), q['id'], q.get('rubric', 'На урок'))
             for q in x.pages if q.get('section') == 'tools' and q['type'] == 'tool' and q.get('rubric') and q['id'] not in known]
    allit = [it for it in CATALOG + extra if x.visible(it[0])]
    return sorted(allit, key=lambda it: RUBRICS.index(it[5]) if it[5] in RUBRICS else len(RUBRICS))


def catalog(x):
    cards = []
    shown = items(x)
    for pid, title, tag, desc, preview_id, rub in shown:
        visual = previews.preview(preview_id, x.reg, x.visible)
        cards.append(f'''<li data-reveal="piece" style="--i:{len(cards) % 6}" data-rubric="{rub}"><a class="ftc" href="{x.reg[pid]['url']}">
          <span class="ftc__pic" aria-hidden="true">{visual}</span>
          <span class="ftc__tag">{typo(x.reg[pid].get('tag') if x.reg[pid].get('rubric') else tag)}</span><h3 class="ftc__t">{typo(title)}</h3>
          <span class="ftc__d">{typo(desc)}</span><span class="ftc__go" aria-hidden="true">{ic('arrow')}</span>
        </a></li>''')
    rubs = [r for r in RUBRICS if any(it[5] == r for it in shown)]
    chips = ''.join(f'<button class="rchip" type="button" data-rubric="{r}" aria-pressed="false">{typo(r)}</button>' for r in rubs)
    head = (f'<div class="rchips" data-rchips role="group" aria-label="Рубрики инструментов">'
            f'<button class="rchip" type="button" data-rubric="" aria-pressed="true">Все инструменты</button>{chips}</div>') if len(rubs) > 1 else ''
    return head + '<ul class="ftools ftools--hub tools-catalog">' + ''.join(cards) + '</ul>'


def render(p, c, x):
    out = [phero(p, x.trail(p), c['kicker'], c['lead'], actions=[], trust=c['trust'])]
    out.append(section('<h2 class="vh" id="h-tools-list">Инструменты для репетитора</h2>' + catalog(x), label='h-tools-list'))
    service = c['service']
    out.append(section(sec_head(service['kicker'], service['h2'], service['lead'], 'h-tools-service', 'sq') +
                       f'<div class="prose tools-service__copy">{typo(service["html"])}</div>', label='h-tools-service'))
    out.append(feature_cards(x.reg, FEATURES, x.visible,
                             'Все возможности TeacherDesk', 'Возможности платформы',
                             'Выберите задачу и посмотрите, как она устроена в одном кабинете.',
                             'h-tools-features', ('Все возможности', '/features/')))
    out.append(cta(c['cta']['title'], c['cta'].get('second')))
    from templates import seo_of
    out.append(seo_of(c, p, x))
    lst = [{'@type': 'ListItem', 'position': i + 1, 'url': BASE + x.reg[it[0]]['url'], 'name': it[1]}
           for i, it in enumerate(items(x))]
    return '\n'.join(out), [{'@type': 'ItemList', 'name': 'Инструменты для репетитора', 'itemListElement': lst}]
