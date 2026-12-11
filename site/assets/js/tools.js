/* TeacherDesk · бесплатные инструменты второй волны
   Каждый виджет лежит в разметке страницы как [data-w="id"]. Все считается в браузере, данные никуда не отправляются.
   Без библиотек: печать через скрытый iframe, картинки через canvas. */
(function () {
  'use strict';

  var d = document;
  var w = window;
  var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NB = ' ';
  var tools = {};

  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB); }
  function money(n) { return fmt(n) + NB + 'руб.'; }
  function num(v, def) {
    var x = parseFloat(String(v == null ? '' : v).replace(',', '.').replace(/[\s ]/g, ''));
    return isNaN(x) ? (def || 0) : x;
  }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function plural(n, one, few, many) {
    var a = Math.abs(n) % 10, b = Math.abs(n) % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
  }
  function pn(n, one, few, many) { return fmt(n) + NB + plural(n, one, few, many); }
  /* случайное целое 0..n-1, по возможности из crypto */
  function rnd(n) {
    if (w.crypto && w.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      w.crypto.getRandomValues(a);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function lines(text) {
    return String(text || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  /* «слово - перевод», «слово: вопрос», «слово = значение» */
  function pairs(text) {
    return lines(text).map(function (s) {
      var m = s.match(/^(.+?)\s*(?:\s[-–—]\s|:|=|\t|;)\s*(.+)$/);
      return m ? [m[1].trim(), m[2].trim()] : [s, ''];
    });
  }
  function val(root, name) {
    var el = root.querySelector('[name="' + name + '"]');
    if (!el) return '';
    if (el.type === 'radio') { var c = root.querySelector('[name="' + name + '"]:checked'); return c ? c.value : ''; }
    if (el.type === 'checkbox') return el.checked;
    return el.value;
  }
  function on(root, fn) {
    root.addEventListener('input', fn);
    root.addEventListener('change', fn);
  }
  function pop(el) {
    if (!el || reduce) return;
    el.classList.remove('is-pop');
    void el.offsetWidth;
    el.classList.add('is-pop');
  }
  function countTo(el, to) {
    if (!el) return;
    var from = num(el.getAttribute('data-v'), 0);
    el.setAttribute('data-v', to);
    if (w.TD && w.TD.count) w.TD.count(el, from, to, 600);
    else el.textContent = fmt(to);
  }
  function today(shift) {
    var t = new Date();
    if (shift) t.setDate(t.getDate() + shift);
    return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  }
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var MONTHS1 = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  function human(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? (+m[3]) + NB + MONTHS[+m[2] - 1] + ' ' + m[1] : '';
  }

  /* ---------- копирование ---------- */
  function copy(text, btn) {
    var done = function () {
      if (!btn) return;
      var lbl = $('span', btn) || btn;
      var was = lbl.getAttribute('data-was') || lbl.textContent;
      lbl.setAttribute('data-was', was);
      lbl.textContent = 'Скопировано';
      btn.classList.add('is-done');
      setTimeout(function () { lbl.textContent = was; btn.classList.remove('is-done'); }, 1800);
    };
    if (navigator.clipboard && w.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var t = d.createElement('textarea');
      t.value = text;
      t.setAttribute('readonly', '');
      t.style.cssText = 'position:fixed;left:-9999px;top:0';
      d.body.appendChild(t);
      t.select();
      try { d.execCommand('copy'); done(); } catch (e) { /* пользователь скопирует вручную */ }
      t.remove();
    }
  }

  /* ---------- печать: отдельный документ в скрытом iframe, без шапки и подвала сайта ---------- */
  var PRINT_CSS = '@page{size:A4;margin:14mm}*{box-sizing:border-box}' +
    'body{margin:0;font:14px/1.45 -apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1B1D2E;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    'h1{margin:0 0 6px;font-size:22px;line-height:1.2}h2{margin:18px 0 8px;font-size:16px}p{margin:0 0 8px}' +
    '.muted{color:#676A82}table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border:1px solid #C9CAD3;text-align:left;vertical-align:top}' +
    'th{background:#F0F2FF;font-weight:600}.pb{break-after:page;page-break-after:always}.nob{break-inside:avoid;page-break-inside:avoid}' +
    '.foot{margin-top:16px;font-size:10px;color:#A3A6BC}';
  function printHtml(title, body, css) {
    var f = d.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.setAttribute('tabindex', '-1');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    d.body.appendChild(f);
    var fw = f.contentWindow, doc = fw.document;
    doc.open();
    doc.write('<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + PRINT_CSS + (css || '') +
      '</style></head><body>' + body + '<p class="foot">Сделано в TeacherDesk · teacherdesk.ru</p></body></html>');
    doc.close();
    var gone = false;
    var drop = function () { if (!gone) { gone = true; setTimeout(function () { f.remove(); }, 100); } };
    fw.addEventListener('afterprint', drop);
    setTimeout(function () {
      try { fw.focus(); fw.print(); } catch (e) { drop(); }
      setTimeout(drop, 60000);
    }, 300);
  }

  /* ---------- сумма прописью ---------- */
  var W1 = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
  var W1F = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
  var W11 = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
  var W10 = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
  var W100 = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
  function tri(x, fem) {
    var h = Math.floor(x / 100), t = Math.floor(x % 100 / 10), o = x % 10, r = [];
    if (h) r.push(W100[h]);
    if (t === 1) r.push(W11[o]);
    else { if (t) r.push(W10[t]); if (o) r.push((fem ? W1F : W1)[o]); }
    return r.join(' ');
  }
  function inWords(n) {
    n = Math.floor(Math.abs(n));
    if (n === 0) return 'ноль';
    var mil = Math.floor(n / 1e6) % 1000, th = Math.floor(n % 1e6 / 1000), rest = n % 1000, out = [];
    if (mil) out.push(tri(mil) + ' ' + plural(mil, 'миллион', 'миллиона', 'миллионов'));
    if (th) out.push(tri(th, true) + ' ' + plural(th, 'тысяча', 'тысячи', 'тысяч'));
    if (rest) out.push(tri(rest));
    return out.join(' ');
  }
  function rubWords(n) {
    var r = Math.floor(n), k = Math.round((n - r) * 100);
    var s = inWords(r);
    return s.charAt(0).toUpperCase() + s.slice(1) + ' ' + plural(r, 'рубль', 'рубля', 'рублей') + ' ' + ('0' + k).slice(-2) + ' ' + plural(k, 'копейка', 'копейки', 'копеек');
  }

  /* =====================================================================
     Деньги и документы
     ===================================================================== */

  /* ---------- налог самозанятого (422-ФЗ): 4% с физлиц, 6% с компаний и ИП, вычет 10 000 руб., лимит 2,4 млн ---------- */
  tools['nalog-samozanyatogo'] = function (root) {
    var LIMIT = 2400000;
    var out = function (k) { return $('[data-o="' + k + '"]', root); };
    function upd() {
      var fiz = Math.max(0, num(val(root, 'fiz'))), org = Math.max(0, num(val(root, 'org')));
      var useDed = val(root, 'ded'), left = useDed ? clamp(num(val(root, 'dedleft'), 10000), 0, 10000) : 0;
      var ytd = Math.max(0, num(val(root, 'ytd')));
      $$('[data-if="ded"]', root).forEach(function (el) { el.hidden = !useDed; });
      var tF = fiz * 0.04, tO = org * 0.06;
      var dF = Math.min(left, fiz * 0.01), dO = Math.min(left - dF, org * 0.02);
      var tax = Math.max(0, Math.round((tF + tO - dF - dO) * 100) / 100);
      var gross = fiz + org, net = gross - tax;
      var limitLeft = LIMIT - ytd - gross;
      countTo(out('tax'), Math.round(tax));
      out('net').textContent = money(net);
      out('gross').textContent = money(gross);
      out('rate').textContent = gross ? (Math.round(tax / gross * 1000) / 10).toString().replace('.', ',') + '%' : '0%';
      out('dedused').textContent = useDed ? money(dF + dO) : 'не учитывается';
      out('dedrest').textContent = useDed ? money(left - dF - dO) : 'не учитывается';
      var lim = out('limit');
      lim.textContent = limitLeft >= 0 ? money(limitLeft) : 'превышен на ' + money(-limitLeft);
      lim.classList.toggle('is-bad', limitLeft < 0);
      var note = out('note');
      if (limitLeft < 0) note.textContent = 'С дохода сверх 2,4 млн руб. в год налог на профессиональный доход платить нельзя: нужно сменить режим, например, на ИП.';
      else if (tax > 0 && tax < 100) note.textContent = 'Налог меньше 100 руб.: ФНС перенесет его на следующий месяц и пришлет вместе со следующим начислением.';
      else if (tax > 0) note.textContent = 'Налог за месяц нужно оплатить до 28 числа следующего месяца. Сумму к оплате ФНС пришлет в приложении «Мой налог» до 12 числа.';
      else note.textContent = 'Впишите оплаты учеников за месяц: калькулятор покажет налог и сумму на руки.';
      bar(root, gross ? tax / gross : 0);
      pop($('.tout', root));
    }
    function bar(r, share) {
      var b = $('[data-o="bar"]', r);
      if (b) b.style.transform = 'scaleX(' + clamp(share / 0.06, 0, 1) + ')';
    }
    on(root, upd);
    upd();
  };

  /* ---------- абонемент на занятия ---------- */
  tools.abonement = function (root) {
    var card = $('[data-card]', root);
    function data() {
      var n = clamp(Math.round(num(val(root, 'n'), 8)), 1, 40);
      var price = Math.max(0, num(val(root, 'price')));
      var disc = clamp(num(val(root, 'disc')), 0, 90);
      var full = n * price, total = Math.round(full * (1 - disc / 100));
      return {
        n: n, price: price, disc: disc, full: full, total: total,
        student: val(root, 'student').trim(), tutor: val(root, 'tutor').trim(), subj: val(root, 'subj').trim(),
        until: val(root, 'until'), rules: val(root, 'rules').trim(), len: val(root, 'len').trim()
      };
    }
    function html(a, print) {
      var cells = '';
      for (var i = 1; i <= a.n; i++) cells += '<li><b>' + i + '</b><i></i></li>';
      var sum = a.disc ? '<s>' + money(a.full) + '</s> ' + money(a.total) + ' <em>скидка ' + a.disc + '%</em>' : money(a.total);
      return '<div class="ab' + (print ? ' ab--print' : '') + '">' +
        '<div class="ab__top"><p class="ab__k">Абонемент</p><p class="ab__n">' + pn(a.n, 'занятие', 'занятия', 'занятий') + '</p></div>' +
        '<p class="ab__s">' + esc(a.subj || 'Предмет') + (a.len ? ' · ' + esc(a.len) : '') + '</p>' +
        '<dl class="ab__dl"><div><dt>Ученик</dt><dd>' + esc(a.student || '________________') + '</dd></div>' +
        '<div><dt>Преподаватель</dt><dd>' + esc(a.tutor || '________________') + '</dd></div>' +
        '<div><dt>Стоимость</dt><dd>' + sum + '</dd></div>' +
        '<div><dt>Действует до</dt><dd>' + (a.until ? human(a.until) : '________________') + '</dd></div></dl>' +
        '<ol class="ab__cells">' + cells + '</ol>' +
        (a.rules ? '<p class="ab__r">' + esc(a.rules) + '</p>' : '') + '</div>';
    }
    function upd() { card.innerHTML = html(data()); }
    on(root, upd);
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.getAttribute('data-act') === 'print') {
        var a = data();
        printHtml('Абонемент на занятия', html(a, true) + html(a, true), AB_CSS);
      }
    });
    upd();
  };
  var AB_CSS = '.ab{position:relative;margin:0 0 10mm;padding:9mm;border:1.5px solid #1B1D2E;border-radius:6mm;break-inside:avoid}' +
    '.ab__top{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px dashed #C9CAD3;padding-bottom:4mm}' +
    '.ab__k{margin:0;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#445BF6;font-weight:700}.ab__n{margin:0;font-size:24px;font-weight:700}' +
    '.ab__s{margin:3mm 0;font-size:15px;font-weight:600}.ab__dl{display:grid;grid-template-columns:1fr 1fr;gap:3mm 8mm;margin:0}' +
    '.ab__dl dt{font-size:11px;color:#676A82}.ab__dl dd{margin:0;font-weight:600}.ab__dl s{color:#A3A6BC;font-weight:400}.ab__dl em{font-style:normal;color:#445BF6}' +
    '.ab__cells{display:grid;grid-template-columns:repeat(8,1fr);gap:2.5mm;margin:6mm 0 0;padding:0;list-style:none}' +
    '.ab__cells li{display:grid;justify-items:center;gap:1mm}.ab__cells b{display:grid;place-items:center;width:10mm;height:10mm;border:1.5px solid #1B1D2E;border-radius:50%;font-size:12px}' +
    '.ab__cells i{display:block;width:100%;border-bottom:1px solid #C9CAD3;height:4mm}.ab__r{margin:5mm 0 0;font-size:11px;color:#676A82}';

  /* ---------- подарочный сертификат ---------- */
  tools.sertifikat = function (root) {
    var card = $('[data-card]', root);
    var numEl = root.querySelector('[name="num"]');
    if (numEl && !numEl.value) numEl.value = 'TD-' + (1000 + rnd(9000)) + '-' + (10 + rnd(90));
    function data() {
      return {
        kind: val(root, 'kind'), amount: Math.max(0, num(val(root, 'amount'))), lessons: Math.max(1, Math.round(num(val(root, 'lessons'), 4))),
        to: val(root, 'to').trim(), from: val(root, 'from').trim(), subj: val(root, 'subj').trim(), tutor: val(root, 'tutor').trim(),
        contact: val(root, 'contact').trim(), until: val(root, 'until'), num: val(root, 'num').trim(), look: val(root, 'look') || 'blue'
      };
    }
    function html(a) {
      var what = a.kind === 'sum' ? money(a.amount) : pn(a.lessons, 'занятие', 'занятия', 'занятий');
      return '<div class="sc sc--' + esc(a.look) + '">' +
        '<p class="sc__k">Подарочный сертификат</p>' +
        '<p class="sc__v">' + what + '</p>' +
        '<p class="sc__s">' + esc(a.subj || 'на занятия с репетитором') + '</p>' +
        '<dl class="sc__dl">' + (a.to ? '<div><dt>Кому</dt><dd>' + esc(a.to) + '</dd></div>' : '') +
        (a.from ? '<div><dt>От кого</dt><dd>' + esc(a.from) + '</dd></div>' : '') +
        (a.tutor ? '<div><dt>Преподаватель</dt><dd>' + esc(a.tutor) + (a.contact ? ', ' + esc(a.contact) : '') + '</dd></div>' : '') +
        '<div><dt>Действует до</dt><dd>' + (a.until ? human(a.until) : '________________') + '</dd></div></dl>' +
        '<p class="sc__n">№ ' + esc(a.num) + '</p><i class="sc__q" aria-hidden="true"></i><i class="sc__sq" aria-hidden="true"></i></div>';
    }
    function upd() {
      var a = data();
      $$('[data-if]', root).forEach(function (el) { el.hidden = el.getAttribute('data-if') !== a.kind; });
      card.innerHTML = html(a);
    }
    on(root, upd);
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.getAttribute('data-act') === 'print') printHtml('Подарочный сертификат', html(data()), SC_CSS);
      if (b.getAttribute('data-act') === 'renum' && numEl) { numEl.value = 'TD-' + (1000 + rnd(9000)) + '-' + (10 + rnd(90)); upd(); }
    });
    upd();
  };
  var SC_CSS = '@page{size:A4 landscape;margin:12mm}.sc{position:relative;overflow:hidden;min-height:150mm;padding:16mm 18mm;border-radius:8mm;background:#445BF6;color:#fff}' +
    '.sc--yellow{background:#F4EA00;color:#1B1D2E}.sc--ink{background:#1B1D2E;color:#fff}' +
    '.sc__k{margin:0;font-size:14px;letter-spacing:.14em;text-transform:uppercase;font-weight:700}.sc__v{margin:10mm 0 2mm;font-size:54px;font-weight:700;line-height:1}' +
    '.sc__s{margin:0 0 10mm;font-size:20px}.sc__dl{display:grid;grid-template-columns:1fr 1fr;gap:4mm 12mm;margin:0;max-width:170mm}.sc__dl dt{font-size:12px;opacity:.75}' +
    '.sc__dl dd{margin:0;font-size:16px;font-weight:600}.sc__n{position:absolute;right:18mm;bottom:12mm;margin:0;font:13px/1 monospace;opacity:.8}' +
    '.sc__q{position:absolute;right:-30mm;top:-30mm;width:90mm;height:90mm;border-radius:50%;background:rgba(255,255,255,.16)}' +
    '.sc__sq{position:absolute;right:28mm;top:22mm;width:16mm;height:16mm;background:#F4EA00;transform:rotate(12deg)}.sc--yellow .sc__sq{background:#445BF6}';

  /* ---------- счет на оплату занятий ---------- */
  tools['schet-na-oplatu'] = function (root) {
    var box = $('[data-doc]', root);
    var dateEl = root.querySelector('[name="date"]');
    if (dateEl && !dateEl.value) dateEl.value = today();
    function data() {
      var price = Math.max(0, num(val(root, 'price')));
      var rows = lines(val(root, 'lessons')).map(function (s) {
        var m = s.match(/(\d[\d\s ]*)\s*(?:руб(?:лей|\.)?|р\.?|₽)\s*$/i);
        return { t: m ? s.slice(0, m.index).replace(/[\s,;:-]+$/, '') : s, p: m ? num(m[1]) : price };
      });
      var total = rows.reduce(function (a, r) { return a + r.p; }, 0);
      return {
        no: val(root, 'no').trim() || '1', date: val(root, 'date'), tutor: val(root, 'tutor').trim(), status: val(root, 'status'),
        inn: val(root, 'inn').trim(), payer: val(root, 'payer').trim(), student: val(root, 'student').trim(), subj: val(root, 'subj').trim(),
        pay: val(root, 'pay').trim(), due: val(root, 'due'), rows: rows, total: total
      };
    }
    function html(a, pr) {
      var tr = a.rows.map(function (r, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.t) + '</td><td class="r">' + money(r.p) + '</td></tr>';
      }).join('') || '<tr><td>1</td><td>Занятие</td><td class="r">' + money(0) + '</td></tr>';
      var who = a.tutor ? esc(a.tutor) + (a.status ? ', ' + esc(a.status) : '') + (a.inn ? ', ИНН ' + esc(a.inn) : '') : '________________';
      var hd = 'Счет на оплату № ' + esc(a.no) + (a.date ? ' от ' + human(a.date) : '');
      return '<div class="inv">' + (pr ? '<h1>' + hd + '</h1>' : '<p class="inv__h">' + hd + '</p>') +
        '<table class="inv__p"><tr><th>Исполнитель</th><td>' + who + '</td></tr>' +
        '<tr><th>Плательщик</th><td>' + esc(a.payer || '________________') + '</td></tr>' +
        '<tr><th>Ученик</th><td>' + esc(a.student || '________________') + (a.subj ? ', ' + esc(a.subj) : '') + '</td></tr></table>' +
        '<table class="inv__t"><thead><tr><th>№</th><th>Услуга</th><th class="r">Сумма</th></tr></thead><tbody>' + tr + '</tbody>' +
        '<tfoot><tr><td></td><td>Итого к оплате</td><td class="r">' + money(a.total) + '</td></tr></tfoot></table>' +
        '<p class="inv__w">' + esc(pn(a.rows.length || 1, 'услуга', 'услуги', 'услуг')) + ' на сумму ' + money(a.total) + ' ' + esc(rubWords(a.total)) + '.</p>' +
        (a.pay ? '<p><b>Как оплатить:</b> ' + esc(a.pay) + '</p>' : '') +
        (a.due ? '<p><b>Оплатить до:</b> ' + human(a.due) + '</p>' : '') +
        (a.status === 'самозанятый' ? '<p class="muted">После оплаты исполнитель пришлет чек из приложения «Мой налог».</p>' : '') + '</div>';
    }
    function upd() { box.innerHTML = html(data()); }
    on(root, upd);
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (b && b.getAttribute('data-act') === 'print') printHtml('Счет на оплату', html(data(), true), '.r{text-align:right;white-space:nowrap}.inv__p th{width:32%}.inv__t{margin-top:14px}.inv__t tfoot td{font-weight:700}.inv__w{margin-top:10px}');
    });
    upd();
  };

  /* ---------- правила занятий ---------- */
  tools['pravila-zanyatiy'] = function (root) {
    var outEl = $('[data-text]', root);
    var TEXT = {
      move: { '24': 'Перенести урок можно не позднее чем за 24 часа до начала.', '12': 'Перенести урок можно не позднее чем за 12 часов до начала.', '6': 'Перенести урок можно не позднее чем за 6 часов до начала.', '2': 'Перенести урок можно не позднее чем за 2 часа до начала.' },
      late: { full: 'Урок, отмененный позже этого срока, оплачивается полностью.', half: 'Урок, отмененный позже этого срока, оплачивается наполовину.', once: 'Одна поздняя отмена в месяц без оплаты, следующие оплачиваются полностью.', sick: 'Урок, отмененный позже этого срока, оплачивается полностью. Исключение: болезнь, если о ней сообщили до начала урока.' },
      pay: { before: 'Урок оплачивается заранее, не позднее чем за сутки до занятия.', month: 'Занятия оплачиваются за месяц вперед до 5 числа.', pack: 'Занятия оплачиваются абонементом на 8 уроков. Неиспользованные уроки переносятся на следующий месяц.', after: 'Урок оплачивается в день занятия, не позднее 23:00.' },
      lateStudent: { end: 'Если ученик опаздывает, урок заканчивается в обычное время.', wait: 'Если ученик опаздывает больше чем на 15 минут и не предупредил, урок считается пропущенным.' },
      lateTutor: { add: 'Если опаздываю я, добавляю это время в конце урока или на следующем занятии.', free: 'Если опаздываю я больше чем на 10 минут, урок проводится бесплатно.' },
      hw: { always: 'Домашнее задание выполняется к каждому уроку. Если задание не сделано, на уроке разбираем его вместо новой темы.', soft: 'Домашнее задание помогает закрепить тему. Если не получилось его сделать, напишите об этом до урока.' },
      contact: { day: 'По рабочим вопросам пишите в будни с 9:00 до 20:00. Отвечаю в течение дня.', any: 'По рабочим вопросам можно писать в любое время, отвечаю с 9:00 до 21:00.' }
    };
    var ORDER = [['move', 'Переносы и отмены'], ['late', ''], ['pay', 'Оплата'], ['lateStudent', 'Опоздания'], ['lateTutor', ''], ['hw', 'Домашние задания'], ['contact', 'Связь']];
    function build() {
      var who = val(root, 'who').trim();
      var out = ['Правила занятий' + (who ? ' · ' + who : '')], n = 0;
      ORDER.forEach(function (o) {
        var v = val(root, o[0]);
        if (!v || v === 'off' || !TEXT[o[0]][v]) return;
        n++;
        out.push(n + '. ' + TEXT[o[0]][v]);
      });
      if (val(root, 'vac')) { n++; out.push(n + '. О своем отпуске предупреждаю за две недели. Об отпуске ученика прошу предупредить так же, тогда уроки не оплачиваются.'); }
      if (val(root, 'cam')) { n++; out.push(n + '. На онлайн-уроке камера включена, рядом тетрадь и ручка.'); }
      var extra = val(root, 'extra').trim();
      if (extra) lines(extra).forEach(function (l) { n++; out.push(n + '. ' + l); });
      return out.join('\n');
    }
    function upd() { outEl.textContent = build(); }
    on(root, upd);
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var t = build();
      if (b.getAttribute('data-act') === 'copy') copy(t, b);
      if (b.getAttribute('data-act') === 'print') {
        var ls = t.split('\n');
        printHtml('Правила занятий', '<h1>' + esc(ls[0]) + '</h1><ol>' + ls.slice(1).map(function (l) { return '<li>' + esc(l.replace(/^\d+\.\s*/, '')) + '</li>'; }).join('') + '</ol>', 'ol{padding-left:20px}li{margin:0 0 8px}');
      }
    });
    upd();
  };

  /* ---------- обратная связь родителям ---------- */
  tools['obratnaya-svyaz'] = function (root) {
    var outEl = $('[data-text]', root);
    function checked(name) { return $$('[name="' + name + '"]:checked', root).map(function (x) { return x.value; }); }
    function build() {
      var tone = val(root, 'tone');
      var parent = val(root, 'parent').trim(), st = val(root, 'student').trim() || 'ученик';
      var period = val(root, 'period').trim(), n = Math.round(num(val(root, 'n')));
      var topics = lines(val(root, 'topics')), good = checked('good'), work = checked('work');
      var goodX = val(root, 'good_x').trim(), workX = val(root, 'work_x').trim();
      var hw = val(root, 'hw'), next = val(root, 'next').trim(), ask = val(root, 'ask').trim();
      var hi = tone === 'warm' ? (parent ? parent + ', добрый день.' : 'Добрый день.') : (parent ? 'Здравствуйте, ' + parent + '.' : 'Здравствуйте.');
      var t = [hi];
      t.push('Коротко о том, как прошли занятия' + (period ? ' за ' + period : '') + (n ? ': провели ' + pn(n, 'урок', 'урока', 'уроков') + '.' : '.'));
      if (topics.length) t.push('Что прошли: ' + topics.join('; ') + '.');
      var g = good.concat(goodX ? [goodX] : []);
      if (g.length) t.push((tone === 'warm' ? 'Что радует: ' : 'Что получается: ') + g.join(', ') + '.');
      var wk = work.concat(workX ? [workX] : []);
      if (wk.length) t.push('Над чем работаем: ' + wk.join(', ') + '.');
      var HW = {
        all: 'Домашние задания ' + st + ' выполняет регулярно и вовремя, это заметно по результатам.',
        most: 'Большую часть домашних заданий ' + st + ' выполняет. Будет здорово, если получится делать их все: на уроке останется больше времени на новые темы.',
        rare: 'Домашние задания пока выполняются нерегулярно. Предлагаю вместе подумать, в какие дни ' + st + ' удобнее их делать: без них темы закрепляются медленнее.'
      };
      if (HW[hw]) t.push(HW[hw]);
      if (next) t.push('План на следующий месяц: ' + next + '.');
      if (ask) t.push('Чем можно помочь дома: ' + ask + '.');
      t.push(tone === 'warm' ? 'Если есть вопросы, пишите, с радостью отвечу.' : 'Если появятся вопросы, напишите, отвечу.');
      return t.join('\n\n');
    }
    function upd() { outEl.textContent = build(); }
    on(root, upd);
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (b && b.getAttribute('data-act') === 'copy') copy(build(), b);
    });
    upd();
  };

  /* =====================================================================
     На урок
     ===================================================================== */

  /* ---------- онлайн-доска ---------- */
  tools.doska = function (root) {
    var W = 1600, H = 1000;
    var cv = $('canvas', root), stage = $('.brd__stage', root), ctx = cv.getContext('2d');
    var base = d.createElement('canvas'), bctx = base.getContext('2d');
    var st = { tool: 'pen', color: '#1B1D2E', size: 6, bg: 'grid' };
    var strokes = [], redo = [], cur = null, k = 1, active = false;

    function fit() {
      var r = cv.getBoundingClientRect();
      var nk = clamp(Math.round((r.width * (w.devicePixelRatio || 1)) / W * 10) / 10, 0.6, 2);
      if (nk === k && cv.width) return;
      k = nk;
      cv.width = base.width = Math.round(W * k);
      cv.height = base.height = Math.round(H * k);
      rebuild();
    }
    function pt(e) {
      var r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
    }
    function style(c, s) {
      c.globalCompositeOperation = s.t === 'eraser' ? 'destination-out' : 'source-over';
      c.globalAlpha = s.t === 'marker' ? 0.35 : 1;
      c.strokeStyle = c.fillStyle = s.t === 'eraser' ? '#000' : s.c;
      c.lineWidth = s.t === 'eraser' ? s.s * 4 : s.t === 'marker' ? s.s * 3 : s.s;
      c.lineCap = 'round';
      c.lineJoin = 'round';
    }
    function draw(c, s) {
      if (s.t === 'clear') { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); return; }
      c.save();
      c.setTransform(k, 0, 0, k, 0, 0);
      style(c, s);
      var p = s.p;
      c.beginPath();
      if (s.t === 'text') {
        c.globalAlpha = 1;
        c.font = '500 ' + (16 + s.s * 3) + 'px Inter, -apple-system, "Segoe UI", Arial, sans-serif';
        c.textBaseline = 'top';
        String(s.txt).split('\n').forEach(function (l, i) { c.fillText(l, p[0], p[1] + i * (16 + s.s * 3) * 1.25); });
      } else if (s.t === 'pen' || s.t === 'marker' || s.t === 'eraser') {
        c.moveTo(p[0], p[1]);
        if (p.length === 2) c.lineTo(p[0] + 0.1, p[1] + 0.1);
        for (var i = 2; i < p.length - 2; i += 2) {
          var mx = (p[i] + p[i + 2]) / 2, my = (p[i + 1] + p[i + 3]) / 2;
          c.quadraticCurveTo(p[i], p[i + 1], mx, my);
        }
        if (p.length > 2) c.lineTo(p[p.length - 2], p[p.length - 1]);
        c.stroke();
      } else {
        var x1 = p[0], y1 = p[1], x2 = p[2], y2 = p[3];
        if (s.t === 'line' || s.t === 'arrow') {
          c.moveTo(x1, y1); c.lineTo(x2, y2);
          if (s.t === 'arrow') {
            var a = Math.atan2(y2 - y1, x2 - x1), h = 14 + s.s * 2.4;
            c.moveTo(x2, y2); c.lineTo(x2 - h * Math.cos(a - 0.45), y2 - h * Math.sin(a - 0.45));
            c.moveTo(x2, y2); c.lineTo(x2 - h * Math.cos(a + 0.45), y2 - h * Math.sin(a + 0.45));
          }
        } else if (s.t === 'rect') c.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
        else if (s.t === 'ellipse') {
          var rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
          if (c.ellipse) c.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.max(rx, 0.5), Math.max(ry, 0.5), 0, 0, Math.PI * 2);
        }
        c.stroke();
      }
      c.restore();
    }
    function rebuild() {
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, base.width, base.height);
      strokes.forEach(function (s) { draw(bctx, s); });
      render();
    }
    function render() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(base, 0, 0);
      if (cur) draw(ctx, cur);
      sync();
    }
    function commit(s) {
      strokes.push(s);
      redo = [];
      draw(bctx, s);
      render();
    }
    function sync() {
      var u = $('[data-act="undo"]', root), r = $('[data-act="redo"]', root);
      if (u) u.disabled = !strokes.length;
      if (r) r.disabled = !redo.length;
    }

    /* рисование */
    cv.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      active = true;
      var p = pt(e);
      if (st.tool === 'text') { e.preventDefault(); textAt(p); return; }
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* старые браузеры */ }
      cur = { t: st.tool, c: st.color, s: st.size, p: p.concat(/^(pen|marker|eraser)$/.test(st.tool) ? [] : p) };
      render();
    });
    cv.addEventListener('pointermove', function (e) {
      if (!cur) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      if (!evs.length) evs = [e];
      if (/^(pen|marker|eraser)$/.test(cur.t)) {
        evs.forEach(function (ev) {
          var p = pt(ev), q = cur.p;
          var dx = p[0] - q[q.length - 2], dy = p[1] - q[q.length - 1];
          if (dx * dx + dy * dy > 2) q.push(p[0], p[1]);
        });
      } else {
        var p = pt(e);
        if (e.shiftKey && cur.t !== 'line' && cur.t !== 'arrow') {
          var m = Math.max(Math.abs(p[0] - cur.p[0]), Math.abs(p[1] - cur.p[1]));
          p = [cur.p[0] + m * (p[0] < cur.p[0] ? -1 : 1), cur.p[1] + m * (p[1] < cur.p[1] ? -1 : 1)];
        }
        cur.p[2] = p[0]; cur.p[3] = p[1];
      }
      render();
    });
    function end() {
      if (!cur) return;
      var s = cur;
      cur = null;
      if (s.p.length === 4 && s.t !== 'pen' && s.t !== 'marker' && s.t !== 'eraser' && Math.abs(s.p[2] - s.p[0]) + Math.abs(s.p[3] - s.p[1]) < 4) { render(); return; }
      commit(s);
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('lostpointercapture', end);

    /* текст: поле поверх доски */
    function textAt(p) {
      var r = cv.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      var t = d.createElement('textarea');
      t.className = 'brd__ti';
      t.rows = 1;
      t.setAttribute('aria-label', 'Текст на доске');
      t.style.left = (r.left - sr.left + p[0] / W * r.width) + 'px';
      t.style.top = (r.top - sr.top + p[1] / H * r.height) + 'px';
      t.style.color = st.color;
      t.style.fontSize = ((16 + st.size * 3) * r.width / W) + 'px';
      stage.appendChild(t);
      setTimeout(function () { t.focus(); }, 0);
      var done = false;
      function fin(keep) {
        if (done) return;
        done = true;
        var v = t.value.replace(/\s+$/, '');
        t.remove();
        if (keep && v) commit({ t: 'text', c: st.color, s: st.size, p: p, txt: v });
      }
      t.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') fin(false);
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); fin(true); }
      });
      t.addEventListener('input', function () { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; });
      t.addEventListener('blur', function () { fin(true); });
    }

    /* панель */
    function pick(attr, v) {
      $$('[' + attr + ']', root).forEach(function (b) {
        var on = b.getAttribute(attr) === String(v);
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    function setBg(v) {
      st.bg = v;
      stage.setAttribute('data-bg', v);
      pick('data-bg-set', v);
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || !root.contains(b)) return;
      active = true;
      if (b.hasAttribute('data-tool')) { st.tool = b.getAttribute('data-tool'); pick('data-tool', st.tool); stage.setAttribute('data-tool', st.tool); }
      if (b.hasAttribute('data-color')) { st.color = b.getAttribute('data-color'); pick('data-color', st.color); if (st.tool === 'eraser') { st.tool = 'pen'; pick('data-tool', 'pen'); stage.setAttribute('data-tool', 'pen'); } }
      if (b.hasAttribute('data-size')) { st.size = +b.getAttribute('data-size'); pick('data-size', st.size); }
      if (b.hasAttribute('data-bg-set')) setBg(b.getAttribute('data-bg-set'));
      var a = b.getAttribute('data-act');
      if (a === 'undo' && strokes.length) { redo.push(strokes.pop()); rebuild(); }
      if (a === 'redo' && redo.length) { strokes.push(redo.pop()); rebuild(); }
      if (a === 'clear' && strokes.length && strokes[strokes.length - 1].t !== 'clear') commit({ t: 'clear' });
      if (a === 'save') save();
      if (a === 'full') full();
    });
    function full() {
      var el = root;
      var fs = d.fullscreenElement || d.webkitFullscreenElement;
      if (fs) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
      var req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) req.call(el);
      else { root.classList.toggle('is-full'); setTimeout(fit, 50); }
    }
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) {
      d.addEventListener(ev, function () {
        root.classList.toggle('is-fs', !!(d.fullscreenElement || d.webkitFullscreenElement));
        setTimeout(fit, 60);
      });
    });
    function paintBg(c, bg) {
      c.fillStyle = bg === 'dark' ? '#1E3B2F' : '#fff';
      c.fillRect(0, 0, W, H);
      c.strokeStyle = bg === 'dark' ? 'rgba(255,255,255,.12)' : '#E3E6F5';
      c.lineWidth = 1;
      c.beginPath();
      if (bg === 'grid') {
        for (var x = 40; x < W; x += 40) { c.moveTo(x, 0); c.lineTo(x, H); }
        for (var y = 40; y < H; y += 40) { c.moveTo(0, y); c.lineTo(W, y); }
      } else if (bg === 'lines') {
        for (var y2 = 60; y2 < H; y2 += 50) { c.moveTo(0, y2); c.lineTo(W, y2); }
      }
      c.stroke();
    }
    function save() {
      var out = d.createElement('canvas');
      out.width = W; out.height = H;
      var c = out.getContext('2d');
      paintBg(c, st.bg);
      c.drawImage(base, 0, 0, W, H);
      var a = d.createElement('a');
      a.download = 'doska-' + today() + '.png';
      if (out.toBlob) {
        out.toBlob(function (b) { a.href = URL.createObjectURL(b); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); });
      } else { a.href = out.toDataURL('image/png'); a.click(); }
    }
    d.addEventListener('keydown', function (e) {
      if (!active || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      var key = (e.key || '').toLowerCase();
      if (key === 'z' || key === 'я') { e.preventDefault(); $('[data-act="' + (e.shiftKey ? 'redo' : 'undo') + '"]', root).click(); }
      if (key === 'y' || key === 'н') { e.preventDefault(); $('[data-act="redo"]', root).click(); }
    });
    d.addEventListener('pointerdown', function (e) { if (!root.contains(e.target)) active = false; });

    var to;
    w.addEventListener('resize', function () { clearTimeout(to); to = setTimeout(fit, 120); });
    setBg(st.bg);
    stage.setAttribute('data-tool', st.tool);
    fit();
  };

  /* ---------- звук: короткий сигнал через WebAudio ---------- */
  var audio = null;
  function beep(times) {
    try {
      audio = audio || new (w.AudioContext || w.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      for (var i = 0; i < (times || 1); i++) {
        var o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + i * 0.42;
        o.type = 'sine';
        o.frequency.value = i % 2 ? 660 : 880;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
        o.connect(g); g.connect(audio.destination);
        o.start(t0); o.stop(t0 + 0.36);
      }
    } catch (e) { /* без звука */ }
  }
  function unlockAudio() {
    try {
      audio = audio || new (w.AudioContext || w.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (e) { /* без звука */ }
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clock(ms, tenths) {
    var neg = ms < 0;
    ms = Math.abs(ms);
    var s = tenths ? Math.floor(ms / 1000) : Math.ceil(ms / 1000);
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
    var t = (h ? h + ':' + two(m) : two(m)) + ':' + two(ss);
    if (tenths) t += ',' + Math.floor(ms % 1000 / 100);
    return (neg ? '-' : '') + t;
  }
  function fullscreen(el) {
    var fs = d.fullscreenElement || d.webkitFullscreenElement;
    if (fs) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) req.call(el); else el.classList.toggle('is-full');
  }

  /* ---------- таймер и секундомер ---------- */
  tools.tajmer = function (root) {
    var disp = $('[data-o="time"]', root), ring = $('[data-o="ring"]', root), lapsEl = $('[data-o="laps"]', root);
    var startBtn = $('[data-act="start"]', root);
    var C = 2 * Math.PI * 54;
    var s = { mode: 'timer', total: 5 * 60000, left: 5 * 60000, run: false, end: 0, t0: 0, acc: 0, laps: [], raf: 0, done: false };
    var title = d.title;
    if (ring) ring.style.strokeDasharray = C.toFixed(1);

    function readInputs() {
      var m = clamp(Math.round(num(val(root, 'min'))), 0, 599), sec = clamp(Math.round(num(val(root, 'sec'))), 0, 59);
      return (m * 60 + sec) * 1000;
    }
    function setInputs(ms) {
      var mi = root.querySelector('[name="min"]'), se = root.querySelector('[name="sec"]');
      if (mi) mi.value = Math.floor(ms / 60000);
      if (se) se.value = Math.floor(ms % 60000 / 1000);
    }
    function paint() {
      var now = Date.now();
      if (s.mode === 'timer') {
        var left = s.run ? s.end - now : s.left;
        disp.textContent = clock(Math.max(0, left));
        var f = s.total ? clamp(left / s.total, 0, 1) : 0;
        if (ring) ring.style.strokeDashoffset = (C * (1 - f)).toFixed(1);
        root.classList.toggle('is-low', s.run && left <= 10000 && left > 0);
        if (s.run && left <= 0) finish();
      } else {
        var el = s.acc + (s.run ? now - s.t0 : 0);
        disp.textContent = clock(el, true);
        if (ring) ring.style.strokeDashoffset = (C * (1 - (el % 60000) / 60000)).toFixed(1);
      }
    }
    function loop() {
      paint();
      if (s.run) s.raf = requestAnimationFrame(loop);
    }
    function label() {
      var span = $('span', startBtn);
      span.textContent = s.run ? 'Пауза' : (s.mode === 'timer' && s.left < s.total && s.left > 0) || (s.mode === 'watch' && s.acc) ? 'Продолжить' : 'Старт';
      startBtn.classList.toggle('is-run', s.run);
      var u = $('use', startBtn);
      if (u) u.setAttribute('href', s.run ? '#i-pause' : '#i-play');
      root.classList.toggle('is-run', s.run);
    }
    function start() {
      unlockAudio();
      clearDone();
      if (s.mode === 'timer') {
        if (s.left <= 0) { s.total = s.left = readInputs(); }
        if (s.left <= 0) return;
        s.end = Date.now() + s.left;
      } else s.t0 = Date.now();
      s.run = true;
      label();
      loop();
    }
    function pause() {
      if (!s.run) return;
      if (s.mode === 'timer') s.left = Math.max(0, s.end - Date.now());
      else s.acc += Date.now() - s.t0;
      s.run = false;
      cancelAnimationFrame(s.raf);
      label();
      paint();
    }
    function reset() {
      s.run = false;
      cancelAnimationFrame(s.raf);
      clearDone();
      if (s.mode === 'timer') s.total = s.left = readInputs() || s.total;
      else { s.acc = 0; s.laps = []; drawLaps(); }
      label();
      paint();
    }
    function finish() {
      s.run = false;
      s.left = 0;
      cancelAnimationFrame(s.raf);
      s.done = true;
      root.classList.add('is-done');
      root.classList.remove('is-low');
      if (val(root, 'sound')) beep(4);
      if (navigator.vibrate) { try { navigator.vibrate([200, 100, 200]); } catch (e) { /* нет вибрации */ } }
      d.title = 'Время вышло · ' + title;
      label();
      disp.textContent = '00:00';
      if (ring) ring.style.strokeDashoffset = C.toFixed(1);
    }
    function clearDone() {
      if (!s.done) return;
      s.done = false;
      root.classList.remove('is-done');
      d.title = title;
    }
    function drawLaps() {
      if (!lapsEl) return;
      var prev = 0;
      lapsEl.innerHTML = s.laps.map(function (t, i) {
        var dlt = t - prev; prev = t;
        return '<li><span>Круг ' + (i + 1) + '</span><b>' + clock(dlt, true) + '</b><i>' + clock(t, true) + '</i></li>';
      }).reverse().join('');
      lapsEl.hidden = !s.laps.length;
    }
    function setMode(m) {
      pause();
      s.mode = m;
      root.setAttribute('data-mode', m);
      reset();
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (b.hasAttribute('data-min')) {
        if (s.mode !== 'timer') { var r = root.querySelector('[name="mode"][value="timer"]'); if (r) r.checked = true; setMode('timer'); }
        pause();
        var ms = num(b.getAttribute('data-min')) * 60000;
        setInputs(ms);
        s.total = s.left = ms;
        clearDone();
        $$('[data-min]', root).forEach(function (x) { x.classList.toggle('is-on', x === b); });
        label();
        paint();
        start();
      }
      if (a === 'start') { if (s.run) pause(); else start(); }
      if (a === 'reset') reset();
      if (a === 'plus' && s.mode === 'timer') {
        clearDone();
        s.total += 60000;
        if (s.run) s.end += 60000; else s.left += 60000;
        paint();
        label();
      }
      if (a === 'lap' && s.mode === 'watch' && (s.run || s.acc)) {
        s.laps.push(s.acc + (s.run ? Date.now() - s.t0 : 0));
        drawLaps();
      }
      if (a === 'full') fullscreen(root);
    });
    root.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === 'mode') setMode(t.value);
      if ((t.name === 'min' || t.name === 'sec') && !s.run) {
        $$('[data-min]', root).forEach(function (x) { x.classList.remove('is-on'); });
        s.total = s.left = readInputs();
        clearDone();
        label();
        paint();
      }
    });
    root.addEventListener('keydown', function (e) {
      if (e.key === ' ' && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) { e.preventDefault(); startBtn.click(); }
    });
    d.addEventListener('visibilitychange', function () { if (!d.hidden && s.run) paint(); });
    /* в фоне requestAnimationFrame засыпает, поэтому конец таймера ловим и интервалом */
    setInterval(function () { if (s.run && s.mode === 'timer' && Date.now() >= s.end) finish(); }, 500);
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) {
      d.addEventListener(ev, function () { root.classList.toggle('is-fs', (d.fullscreenElement || d.webkitFullscreenElement) === root); });
    });
    s.total = s.left = readInputs() || s.total;
    label();
    paint();
  };

  /* ---------- колесо фортуны ---------- */
  var WHEEL = ['#445BF6', '#F4EA00', '#1B1D2E', '#B9C3FF', '#6E80FF', '#FFF7A6', '#2E3FB8', '#E8EBFF'];
  var WHEEL_INK = ['#fff', '#1B1D2E', '#fff', '#1B1D2E', '#fff', '#1B1D2E', '#fff', '#1B1D2E'];
  tools['koleso-fortuny'] = function (root) {
    var cv = $('canvas', root), ctx = cv.getContext('2d'), wheel = $('.whl__w', root);
    var ta = root.querySelector('[name="items"]'), winEl = $('[data-o="win"]', root), histEl = $('[data-o="hist"]', root);
    var spinBtn = $('[data-act="spin"]', root);
    var rot = 0, busy = false, items = [], hist = [], orig = null;

    function list() { return lines(ta.value).slice(0, 60); }
    function size() {
      var r = cv.getBoundingClientRect(), dpr = w.devicePixelRatio || 1;
      var px = Math.round((r.width || 480) * dpr);
      if (cv.width !== px) { cv.width = cv.height = px; }
      return px;
    }
    function draw() {
      items = list();
      var S = size(), R = S / 2, n = Math.max(items.length, 1), seg = Math.PI * 2 / n;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, S, S);
      ctx.translate(R, R);
      for (var i = 0; i < n; i++) {
        var a0 = -Math.PI / 2 + i * seg;
        var ci = n % WHEEL.length === 1 && i === n - 1 && n > 1 ? (i + 2) % WHEEL.length : i % WHEEL.length;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R - 2, a0, a0 + seg);
        ctx.closePath();
        ctx.fillStyle = items.length ? WHEEL[ci] : '#E8EBFF';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(1, S / 300);
        ctx.stroke();
        if (!items.length) continue;
        ctx.save();
        ctx.rotate(a0 + seg / 2);
        ctx.fillStyle = WHEEL_INK[ci];
        var fs = clamp(Math.min(seg * R * 0.42, S / 18), S / 60, S / 18);
        ctx.font = '600 ' + fs.toFixed(1) + 'px Inter, -apple-system, "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        var t = items[i], maxW = R * 0.72;
        while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
        if (t !== items[i]) t = t.replace(/\s+$/, '') + '…';
        ctx.fillText(t, R - S / 22, 0);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, S * 0.07, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      spinBtn.disabled = items.length < 2 || busy;
      var cnt = $('[data-o="count"]', root);
      if (cnt) cnt.textContent = pn(items.length, 'вариант', 'варианта', 'вариантов');
    }
    function spin() {
      if (busy || items.length < 2) return;
      busy = true;
      spinBtn.disabled = true;
      winEl.classList.remove('is-pop');
      winEl.textContent = 'Крутим…';
      var n = items.length, seg = 360 / n, win = rnd(n);
      var center = (win + 0.5) * seg + (rnd(1000) / 1000 - 0.5) * seg * 0.7;
      var target = (360 - center) % 360;
      var cur = ((rot % 360) + 360) % 360;
      var delta = (target - cur + 360) % 360;
      rot += (reduce ? 360 : 360 * (5 + rnd(3))) + delta;
      var dur = reduce ? 600 : 4600;
      wheel.style.transition = 'transform ' + dur + 'ms cubic-bezier(.12,.7,.08,1)';
      wheel.style.transform = 'rotate(' + rot + 'deg)';
      setTimeout(function () { done(win); }, dur + 80);
    }
    function done(i) {
      var name = items[i];
      busy = false;
      winEl.textContent = name;
      pop(winEl);
      hist.unshift(name);
      histEl.innerHTML = hist.slice(0, 12).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('');
      histEl.parentNode.hidden = false;
      if (val(root, 'remove')) {
        if (!orig) orig = ta.value;
        var ls = ta.value.split(/\r?\n/), j = -1;
        for (var x = 0; x < ls.length; x++) if (ls[x].trim() === name) { j = x; break; }
        if (j > -1) ls.splice(j, 1);
        ta.value = ls.join('\n');
        var rs = $('[data-act="restore"]', root);
        if (rs) rs.hidden = false;
        setTimeout(draw, 700);
      } else draw();
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'spin') spin();
      if (a === 'shuffle') { ta.value = shuffle(list()).join('\n'); draw(); }
      if (a === 'restore' && orig != null) { ta.value = orig; orig = null; b.hidden = true; draw(); }
      if (a === 'full') fullscreen(root);
    });
    wheel.addEventListener('click', spin);
    wheel.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); spin(); } });
    ta.addEventListener('input', function () { if (!busy) draw(); });
    var to;
    w.addEventListener('resize', function () { clearTimeout(to); to = setTimeout(draw, 150); });
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) {
      d.addEventListener(ev, function () { root.classList.toggle('is-fs', (d.fullscreenElement || d.webkitFullscreenElement) === root); setTimeout(draw, 80); });
    });
    draw();
  };

  /* ---------- разделить на команды ---------- */
  var TEAMS = ['Синие', 'Желтые', 'Зеленые', 'Красные', 'Фиолетовые', 'Оранжевые', 'Белые', 'Черные', 'Серые', 'Голубые'];
  tools['razdelit-na-komandy'] = function (root) {
    var out = $('[data-o="teams"]', root), note = $('[data-o="note"]', root), last = [];
    function make() {
      var names = lines(val(root, 'names'));
      var mode = val(root, 'mode'), k = Math.max(1, Math.round(num(val(root, 'k'), 2)));
      var cnt = mode === 'size' ? Math.max(1, Math.ceil(names.length / k)) : Math.min(k, Math.max(names.length, 1));
      cnt = clamp(cnt, 1, 20);
      var sh = shuffle(names), teams = [];
      for (var i = 0; i < cnt; i++) teams.push([]);
      sh.forEach(function (n, i) { teams[i % cnt].push(n); });
      last = teams;
      var named = val(root, 'named');
      out.innerHTML = teams.map(function (t, i) {
        var title = named ? (TEAMS[i] || 'Команда ' + (i + 1)) : 'Команда ' + (i + 1);
        return '<li class="tms__c" style="--i:' + i + '"><p class="tms__h"><i class="tms__dot tms__dot--' + (i % 8) + '" aria-hidden="true"></i>' + esc(title) +
          '<span>' + t.length + '</span></p><ol>' + t.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ol></li>';
      }).join('');
      out.classList.remove('is-in');
      void out.offsetWidth;
      out.classList.add('is-in');
      if (note) {
        var sizes = teams.map(function (t) { return t.length; });
        var mn = Math.min.apply(null, sizes), mx = Math.max.apply(null, sizes);
        note.textContent = names.length < 2 ? 'Добавьте хотя бы двух участников.' :
          pn(names.length, 'участник', 'участника', 'участников') + ', ' + pn(cnt, 'команда', 'команды', 'команд') + (mn === mx ? ' по ' + mn : ' по ' + mn + '-' + mx) + ' ' + plural(mx, 'человеку', 'человека', 'человек') + '.';
      }
      return teams;
    }
    function text() {
      var named = val(root, 'named');
      return last.map(function (t, i) {
        return (named ? (TEAMS[i] || 'Команда ' + (i + 1)) : 'Команда ' + (i + 1)) + ': ' + t.join(', ');
      }).join('\n');
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'make') make();
      if (a === 'copy') copy(text(), b);
    });
    root.addEventListener('change', function (e) {
      if (e.target.name === 'mode') {
        var lbl = $('[data-o="klabel"]', root);
        if (lbl) lbl.textContent = e.target.value === 'size' ? 'Человек в команде' : 'Число команд';
      }
      if (e.target.name !== 'names') make();
    });
    make();
  };

  /* ---------- случайное число и билеты ---------- */
  tools['sluchajnoe-chislo'] = function (root) {
    var out = $('[data-o="nums"]', root), note = $('[data-o="note"]', root);
    var tk = { used: [], n: 0 };
    function roll(el, finalText, a, b, cb) {
      if (reduce) { el.textContent = finalText; if (cb) cb(); return; }
      var t0 = Date.now();
      (function step() {
        if (Date.now() - t0 < 520) {
          el.textContent = String(Math.floor(a + Math.random() * (b - a + 1)));
          setTimeout(step, 45);
        } else { el.textContent = finalText; pop(el); if (cb) cb(); }
      })();
    }
    function gen() {
      var a = Math.round(num(val(root, 'from'), 1)), b = Math.round(num(val(root, 'to'), 100));
      if (a > b) { var x = a; a = b; b = x; }
      var n = clamp(Math.round(num(val(root, 'count'), 1)), 1, 100), uniq = val(root, 'uniq'), span = b - a + 1;
      var res = [];
      if (uniq) {
        if (n > span) { n = span; }
        if (span <= 5000) res = shuffle(range(a, b)).slice(0, n);
        else { var seen = {}; while (res.length < n) { var v = a + rnd(span); if (!seen[v]) { seen[v] = 1; res.push(v); } } }
      } else for (var i = 0; i < n; i++) res.push(a + rnd(span));
      if (val(root, 'sort')) res.sort(function (p, q) { return p - q; });
      out.innerHTML = res.map(function () { return '<li></li>'; }).join('');
      out.classList.toggle('is-many', res.length > 1);
      $$('li', out).forEach(function (li, i) { roll(li, String(res[i]), a, b); });
      if (note) note.textContent = 'Диапазон от ' + fmt(a) + ' до ' + fmt(b) + (uniq ? ', без повторов' : '') + '.';
      out.setAttribute('data-copy', res.join(', '));
    }
    function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }
    function draw() {
      var n = clamp(Math.round(num(val(root, 'tickets'), 25)), 1, 500);
      if (n !== tk.n) { tk.n = n; tk.used = []; }
      var big = $('[data-o="ticket"]', root), list = $('[data-o="drawn"]', root), left = $('[data-o="left"]', root);
      if (tk.used.length >= n) { big.textContent = 'Все'; left.textContent = 'Все билеты вытянуты. Нажмите «Начать заново».'; return; }
      var free = range(1, n).filter(function (x) { return tk.used.indexOf(x) < 0; });
      var v = free[rnd(free.length)];
      tk.used.push(v);
      roll(big, String(v), 1, n, function () {
        list.innerHTML = tk.used.map(function (x) { return '<li>' + x + '</li>'; }).join('');
        left.textContent = 'Осталось ' + pn(n - tk.used.length, 'билет', 'билета', 'билетов') + ' из ' + n + '.';
      });
    }
    function resetT() {
      tk.used = [];
      tk.n = clamp(Math.round(num(val(root, 'tickets'), 25)), 1, 500);
      $('[data-o="ticket"]', root).textContent = '?';
      $('[data-o="drawn"]', root).innerHTML = '';
      $('[data-o="left"]', root).textContent = 'В конверте ' + pn(tk.n, 'билет', 'билета', 'билетов') + '.';
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'gen') gen();
      if (a === 'copy') copy(out.getAttribute('data-copy') || '', b);
      if (a === 'draw') draw();
      if (a === 'reset') resetT();
    });
    root.addEventListener('change', function (e) {
      if (e.target.name === 'mode') root.setAttribute('data-mode', e.target.value);
      if (e.target.name === 'tickets') resetT();
    });
    root.setAttribute('data-mode', val(root, 'mode') || 'num');
    resetT();
    gen();
  };

  /* ---------- часовые пояса ---------- */
  function tzOffset(tz, date) {
    try {
      var p = {};
      new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
        .formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
      var asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
      return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
    } catch (e) { return null; }
  }
  tools['chasovye-poyasa'] = function (root) {
    var sel = root.querySelector('[name="home"]'), body = $('[data-o="rows"]', root), strip = $('[data-o="strip"]', root), note = $('[data-o="note"]', root);
    var now = new Date();
    var CITIES = $$('option', sel).map(function (o) { return [o.textContent, o.getAttribute('data-tz')]; });
    var OFF = CITIES.map(function (c) { return tzOffset(c[1], now); });
    if (OFF[1] == null) { note.textContent = 'Браузер не поддерживает часовые пояса. Обновите браузер, чтобы посчитать время.'; return; }
    function hm(min) { min = ((min % 1440) + 1440) % 1440; return two(Math.floor(min / 60)) + ':' + two(min % 60); }
    function gmt(o) { var h = o / 60; return 'UTC' + (h >= 0 ? '+' : '-') + String(Math.abs(h)).replace('.5', ':30').replace('.75', ':45'); }
    function picked() { return $$('[name="c"]:checked', root).map(function (x) { return +x.value; }); }
    function upd() {
      var hi = +sel.value, t = String(val(root, 'time') || '18:00').split(':');
      var mine = (+t[0]) * 60 + (+t[1] || 0), base = OFF[hi];
      var ids = picked().filter(function (i) { return i !== hi; });
      var from = num(val(root, 'from'), 9), to = num(val(root, 'to'), 21);
      body.innerHTML = [hi].concat(ids).map(function (i) {
        var diff = OFF[i] - base, loc = mine + diff, day = Math.floor(loc / 1440), h = (((loc % 1440) + 1440) % 1440) / 60;
        var ok = h >= from && h < to;
        var dd = diff === 0 ? 'как у вас' : (diff > 0 ? '+' : '-') + fmtH(Math.abs(diff));
        return '<tr class="' + (i === hi ? 'is-me ' : '') + (ok ? '' : 'is-late') + '"><th scope="row">' + esc(CITIES[i][0]) + (i === hi ? ' <small>вы</small>' : '') + '</th>' +
          '<td class="tz__t">' + hm(loc) + (day ? ' <small>' + (day > 0 ? 'завтра' : 'вчера') + '</small>' : '') + '</td>' +
          '<td>' + dd + '</td><td class="tz__g">' + gmt(OFF[i]) + '</td><td>' + (ok ? 'удобно' : h < from ? 'рано' : 'поздно') + '</td></tr>';
      }).join('');
      /* полоса: в какие часы по вашему времени удобно всем выбранным */
      var cells = '', good = [];
      for (var x = 0; x < 24; x++) {
        var all = [hi].concat(ids).every(function (i) {
          var lh = ((((x * 60 + OFF[i] - base) % 1440) + 1440) % 1440) / 60;
          return lh >= from && lh < to;
        });
        if (all) good.push(x);
        cells += '<li class="' + (all ? 'is-ok' : '') + (x === +t[0] ? ' is-cur' : '') + '" title="' + two(x) + ':00"><span>' + x + '</span></li>';
      }
      strip.innerHTML = cells;
      note.textContent = good.length ? 'Удобные часы для всех по вашему времени: ' + ranges(good) + '.' : 'Общего удобного времени нет: разнесите уроки по разным дням или сдвиньте рамки.';
    }
    function fmtH(m) { var h = Math.floor(m / 60), mm = m % 60; return h + (mm ? ':' + two(mm) : '') + ' ч'; }
    function ranges(hs) {
      var out = [], s = hs[0], p = hs[0];
      for (var i = 1; i <= hs.length; i++) {
        if (hs[i] === p + 1) { p = hs[i]; continue; }
        out.push(two(s) + ':00-' + two((p + 1) % 24) + ':00');
        s = p = hs[i];
      }
      return out.join(', ');
    }
    on(root, upd);
    upd();
  };

  /* =====================================================================
     Задания и игры
     ===================================================================== */
  var RU = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ', EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function norm(s) { return String(s || '').toUpperCase().replace(/Ё/g, 'Е').replace(/[^A-ZА-Я]/g, ''); }
  function abc(words) { return /[A-Z]/.test(words.join('')) && !/[А-Я]/.test(words.join('')) ? EN : RU; }
  /* «слово - подсказка» в список; без подсказки остается пустая строка */
  function wordList(text, max) {
    var seen = {};
    return pairs(text).map(function (p) { return { w: norm(p[0]), src: p[0], clue: p[1] }; })
      .filter(function (x) { if (x.w.length < 2 || seen[x.w]) return false; seen[x.w] = 1; return true; })
      .slice(0, max || 40);
  }
  function sheetHead(title) {
    return '<h1>' + esc(title) + '</h1><p class="muted">Имя ____________________ &nbsp; Дата __________</p>';
  }

  /* ---------- кроссворд ---------- */
  function cwPlace(order) {
    var g = {}, placed = [], miss = [];
    function at(x, y) { return g[x + ',' + y]; }
    function fits(word, sx, sy, dir) {
      var dx = dir === 'a' ? 1 : 0, dy = 1 - dx, L = word.length, inter = 0;
      if (at(sx - dx, sy - dy) || at(sx + dx * L, sy + dy * L)) return -1;
      for (var i = 0; i < L; i++) {
        var x = sx + dx * i, y = sy + dy * i, c = at(x, y);
        if (c) { if (c.ch !== word[i] || c[dir]) return -1; inter++; }
        else if (at(x + dy, y + dx) || at(x - dy, y - dx)) return -1;
      }
      return inter;
    }
    function put(item, sx, sy, dir) {
      var dx = dir === 'a' ? 1 : 0, dy = 1 - dx;
      for (var i = 0; i < item.w.length; i++) {
        var k = (sx + dx * i) + ',' + (sy + dy * i);
        g[k] = g[k] || { ch: item.w[i] };
        g[k][dir] = true;
      }
      placed.push({ it: item, x: sx, y: sy, dir: dir });
    }
    function box() {
      var b = [1e9, 1e9, -1e9, -1e9];
      Object.keys(g).forEach(function (k) { var p = k.split(','), x = +p[0], y = +p[1]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); });
      return b;
    }
    order.forEach(function (item, n) {
      if (!n) { put(item, 0, 0, 'a'); return; }
      var best = null, b = box();
      Object.keys(g).forEach(function (k) {
        var p = k.split(','), cx = +p[0], cy = +p[1], c = g[k];
        for (var i = 0; i < item.w.length; i++) {
          if (item.w[i] !== c.ch) continue;
          ['a', 'd'].forEach(function (dir) {
            if (c[dir]) return;
            var sx = dir === 'a' ? cx - i : cx, sy = dir === 'a' ? cy : cy - i;
            var f = fits(item.w, sx, sy, dir);
            if (f < 1) return;
            var ex = dir === 'a' ? sx + item.w.length - 1 : sx, ey = dir === 'd' ? sy + item.w.length - 1 : sy;
            var wdt = Math.max(b[2], ex) - Math.min(b[0], sx) + 1, hgt = Math.max(b[3], ey) - Math.min(b[1], sy) + 1;
            if (wdt > 22 || hgt > 22) return;
            var score = f * 12 - wdt * hgt / 20 - Math.abs(wdt - hgt * 1.3) + Math.random() * 3;
            if (!best || score > best.s) best = { s: score, x: sx, y: sy, dir: dir };
          });
        }
      });
      if (best) put(item, best.x, best.y, best.dir); else miss.push(item);
    });
    var bb = box();
    return { g: g, placed: placed, miss: miss, x0: bb[0], y0: bb[1], W: bb[2] - bb[0] + 1, H: bb[3] - bb[1] + 1 };
  }
  function crossword(items) {
    var best = null;
    var sorted = items.slice().sort(function (a, b) { return b.w.length - a.w.length; });
    for (var t = 0; t < 40; t++) {
      var order = t === 0 ? sorted : [sorted[0]].concat(shuffle(sorted.slice(1)).sort(function (a, b) { return (b.w.length - a.w.length) + (Math.random() * 6 - 3); }));
      if (t > 20) order = shuffle(sorted);
      var r = cwPlace(order);
      var inter = 0;
      Object.keys(r.g).forEach(function (k) { if (r.g[k].a && r.g[k].d) inter++; });
      r.score = r.placed.length * 1000 + inter * 10 - r.W * r.H / 10;
      if (!best || r.score > best.score) best = r;
    }
    /* нумерация: сверху вниз, слева направо */
    var starts = {};
    best.placed.forEach(function (p) { starts[(p.y - best.y0) + ',' + (p.x - best.x0)] = 1; });
    var keys = Object.keys(starts).sort(function (a, b) { var p = a.split(','), q = b.split(','); return (p[0] - q[0]) || (p[1] - q[1]); });
    var numAt = {};
    keys.forEach(function (k, i) { numAt[k] = i + 1; });
    best.placed.forEach(function (p) { p.n = numAt[(p.y - best.y0) + ',' + (p.x - best.x0)]; p.x -= best.x0; p.y -= best.y0; });
    best.placed.sort(function (a, b) { return a.n - b.n; });
    var cells = {};
    Object.keys(best.g).forEach(function (k) { var p = k.split(','); cells[(p[0] - best.x0) + ',' + (p[1] - best.y0)] = best.g[k]; });
    best.cells = cells;
    best.num = {};
    keys.forEach(function (k) { var p = k.split(','); best.num[p[1] + ',' + p[0]] = numAt[k]; });
    return best;
  }
  function clueText(p) { return p.it.clue || (p.it.w.length + ' ' + plural(p.it.w.length, 'буква', 'буквы', 'букв')); }
  tools.krossvord = function (root) {
    var gridEl = $('[data-o="grid"]', root), cluesEl = $('[data-o="clues"]', root), note = $('[data-o="note"]', root);
    var cw = null, dir = 'a';
    function make() {
      var items = wordList(val(root, 'words'), 30);
      if (items.length < 2) { gridEl.innerHTML = ''; cluesEl.innerHTML = ''; note.textContent = 'Добавьте хотя бы два слова.'; return; }
      cw = crossword(items);
      var h = '';
      for (var y = 0; y < cw.H; y++) for (var x = 0; x < cw.W; x++) {
        var c = cw.cells[x + ',' + y], n = cw.num[x + ',' + y];
        if (!c) { h += '<span class="kw__x"></span>'; continue; }
        h += '<label class="kw__c">' + (n ? '<sup>' + n + '</sup>' : '') + '<input type="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" data-x="' + x + '" data-y="' + y + '" data-a="' + c.ch + '" aria-label="Клетка ' + (x + 1) + ', ' + (y + 1) + '"></label>';
      }
      gridEl.style.setProperty('--cols', cw.W);
      gridEl.innerHTML = h;
      gridEl.classList.remove('is-ans', 'is-checked');
      var across = cw.placed.filter(function (p) { return p.dir === 'a'; }), down = cw.placed.filter(function (p) { return p.dir === 'd'; });
      function li(p) { return '<li data-n="' + p.n + '" data-dir="' + p.dir + '"><b>' + p.n + '.</b> ' + esc(clueText(p)) + ' <span class="kw__ans">' + esc(p.it.src) + '</span></li>'; }
      cluesEl.innerHTML = '<div><p class="kw__h">По горизонтали</p><ol>' + across.map(li).join('') + '</ol></div><div><p class="kw__h">По вертикали</p><ol>' + down.map(li).join('') + '</ol></div>';
      note.textContent = pn(cw.placed.length, 'слово', 'слова', 'слов') + ' в сетке ' + cw.W + ' × ' + cw.H + '.' +
        (cw.miss.length ? ' Не поместились: ' + cw.miss.map(function (m) { return m.src; }).join(', ') + '. Добавьте слова с общими буквами или нажмите «Составить заново».' : '');
      note.classList.toggle('is-bad', !!cw.miss.length);
    }
    function cell(x, y) { return gridEl.querySelector('input[data-x="' + x + '"][data-y="' + y + '"]'); }
    function step(inp, k) {
      var x = +inp.getAttribute('data-x'), y = +inp.getAttribute('data-y');
      var nx = cell(x + (dir === 'a' ? k : 0), y + (dir === 'd' ? k : 0));
      if (nx) nx.focus();
    }
    gridEl.addEventListener('focusin', function (e) {
      var t = e.target;
      if (!t.matches('input')) return;
      var x = +t.getAttribute('data-x'), y = +t.getAttribute('data-y');
      var hasA = cell(x - 1, y) || cell(x + 1, y), hasD = cell(x, y - 1) || cell(x, y + 1);
      if (dir === 'a' && !hasA && hasD) dir = 'd';
      if (dir === 'd' && !hasD && hasA) dir = 'a';
      gridEl.setAttribute('data-dir', dir);
      setTimeout(function () { try { t.select(); } catch (x2) { /* нет выделения */ } }, 0);
    });
    gridEl.addEventListener('click', function (e) {
      var t = e.target.closest('input');
      if (t && t === d.activeElement && t.getAttribute('data-clicked')) { dir = dir === 'a' ? 'd' : 'a'; gridEl.setAttribute('data-dir', dir); }
      if (t) { $$('[data-clicked]', gridEl).forEach(function (x) { x.removeAttribute('data-clicked'); }); t.setAttribute('data-clicked', '1'); }
    });
    gridEl.addEventListener('input', function (e) {
      var t = e.target;
      t.value = norm(t.value).slice(-1);
      t.classList.remove('is-ok', 'is-no');
      if (t.value) step(t, 1);
    });
    gridEl.addEventListener('keydown', function (e) {
      var t = e.target;
      if (!t.matches('input')) return;
      var x = +t.getAttribute('data-x'), y = +t.getAttribute('data-y'), n = null;
      if (e.key === 'Backspace' && !t.value) { e.preventDefault(); step(t, -1); return; }
      if (e.key === 'ArrowRight') { n = cell(x + 1, y); dir = 'a'; }
      if (e.key === 'ArrowLeft') { n = cell(x - 1, y); dir = 'a'; }
      if (e.key === 'ArrowDown') { n = cell(x, y + 1); dir = 'd'; }
      if (e.key === 'ArrowUp') { n = cell(x, y - 1); dir = 'd'; }
      if (/^Arrow/.test(e.key)) { e.preventDefault(); if (n) n.focus(); }
    });
    function check() {
      var ok = 0, all = 0;
      $$('input', gridEl).forEach(function (i) {
        all++;
        var good = i.value === i.getAttribute('data-a');
        if (good) ok++;
        i.classList.toggle('is-ok', good);
        i.classList.toggle('is-no', !!i.value && !good);
      });
      note.classList.toggle('is-bad', ok < all);
      note.textContent = ok === all ? 'Все верно. Кроссворд решен.' : 'Верно ' + ok + ' из ' + all + ' букв.';
    }
    function sheet(ans) {
      var t = val(root, 'title') || 'Кроссворд', h = '<table class="kw-p">';
      for (var y = 0; y < cw.H; y++) {
        h += '<tr>';
        for (var x = 0; x < cw.W; x++) {
          var c = cw.cells[x + ',' + y], n = cw.num[x + ',' + y];
          h += c ? '<td class="c">' + (n ? '<sup>' + n + '</sup>' : '') + (ans ? c.ch : '') + '</td>' : '<td></td>';
        }
        h += '</tr>';
      }
      h += '</table>';
      var cl = function (dr, title) {
        return '<h2>' + title + '</h2><ol class="kw-l">' + cw.placed.filter(function (p) { return p.dir === dr; }).map(function (p) {
          return '<li value="' + p.n + '">' + esc(clueText(p)) + (ans ? ' <b>' + esc(p.it.src) + '</b>' : '') + '</li>';
        }).join('') + '</ol>';
      };
      return sheetHead(t + (ans ? ': ответы' : '')) + h + '<div class="cols">' + cl('a', 'По горизонтали') + cl('d', 'По вертикали') + '</div>';
    }
    var cs = Math.max(6, Math.min(10, Math.floor(180 / 22)));
    var PCSS = '.kw-p{width:auto;margin:14px 0;border-collapse:collapse}.kw-p td{width:' + cs + 'mm;height:' + cs + 'mm;padding:0;border:0;position:relative;text-align:center;font-size:15px;font-weight:600}' +
      '.kw-p td.c{border:1px solid #1B1D2E}.kw-p sup{position:absolute;left:1px;top:0;font-size:8px;font-weight:400;line-height:1}.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}.kw-l{padding-left:22px}.kw-l li{margin-bottom:4px}';
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b || !cw && b.getAttribute('data-act') !== 'make') return;
      var a = b.getAttribute('data-act');
      if (a === 'make') make();
      if (a === 'check') check();
      if (a === 'show') {
        var on2 = !gridEl.classList.contains('is-ans');
        gridEl.classList.toggle('is-ans', on2);
        root.classList.toggle('is-ans', on2);
        $$('input', gridEl).forEach(function (i) { if (on2) { i.setAttribute('data-was', i.value); i.value = i.getAttribute('data-a'); } else i.value = i.getAttribute('data-was') || ''; });
        $('span', b).textContent = on2 ? 'Скрыть ответы' : 'Показать ответы';
      }
      if (a === 'clear') { $$('input', gridEl).forEach(function (i) { i.value = ''; i.classList.remove('is-ok', 'is-no'); }); }
      if (a === 'print') printHtml(val(root, 'title') || 'Кроссворд', sheet(false), PCSS);
      if (a === 'print-ans') printHtml(val(root, 'title') || 'Кроссворд', sheet(false) + '<div class="pb"></div>' + sheet(true), PCSS);
    });
    make();
  };

  /* ---------- филворд ---------- */
  var DIRS = { easy: [[1, 0], [0, 1]], mid: [[1, 0], [0, 1], [1, 1], [1, -1]], hard: [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]] };
  function wordSearch(items, N, level) {
    var best = null;
    for (var t = 0; t < 8; t++) {
      var g = [], placed = [], miss = [];
      for (var i = 0; i < N * N; i++) g.push('');
      items.slice().sort(function (a, b) { return b.w.length - a.w.length; }).forEach(function (it) {
        var w2 = it.w, ok = false;
        if (w2.length > N) { miss.push(it); return; }
        for (var k = 0; k < 400 && !ok; k++) {
          var dr = DIRS[level][rnd(DIRS[level].length)], x = rnd(N), y = rnd(N);
          var ex = x + dr[0] * (w2.length - 1), ey = y + dr[1] * (w2.length - 1);
          if (ex < 0 || ey < 0 || ex >= N || ey >= N) continue;
          var fit = true, cells = [];
          for (var j = 0; j < w2.length; j++) {
            var idx = (y + dr[1] * j) * N + x + dr[0] * j;
            if (g[idx] && g[idx] !== w2[j]) { fit = false; break; }
            cells.push(idx);
          }
          if (!fit) continue;
          cells.forEach(function (c, j2) { g[c] = w2[j2]; });
          placed.push({ it: it, cells: cells });
          ok = true;
        }
        if (!ok) miss.push(it);
      });
      if (!best || placed.length > best.placed.length) best = { g: g, placed: placed, miss: miss };
      if (!miss.length) break;
    }
    var A = abc(items.map(function (x) { return x.w; }));
    var pool = A + items.map(function (x) { return x.w; }).join('');
    best.g = best.g.map(function (c) { return c || pool[rnd(pool.length)]; });
    return best;
  }
  tools.filvord = function (root) {
    var gridEl = $('[data-o="grid"]', root), listEl = $('[data-o="list"]', root), note = $('[data-o="note"]', root);
    var fw = null, N = 12, sel = null, found = 0, tapStart = null;
    function make() {
      var items = wordList(val(root, 'words'), 24);
      N = clamp(Math.round(num(val(root, 'size'), 12)), 8, 20);
      if (!items.length) { gridEl.innerHTML = ''; listEl.innerHTML = ''; note.textContent = 'Добавьте слова.'; return; }
      fw = wordSearch(items, N, val(root, 'level') || 'mid');
      found = 0;
      gridEl.style.setProperty('--cols', N);
      gridEl.innerHTML = fw.g.map(function (c, i) { return '<span data-i="' + i + '">' + c + '</span>'; }).join('');
      gridEl.classList.remove('is-ans');
      listEl.innerHTML = fw.placed.map(function (p, i) { return '<li data-k="' + i + '">' + esc(p.it.src) + '</li>'; }).join('');
      status();
    }
    function status() {
      if (!fw) return;
      var m = fw.miss.length ? ' Не поместились: ' + fw.miss.map(function (x) { return x.src; }).join(', ') + '.' : '';
      note.textContent = found === fw.placed.length && found ? 'Все слова найдены.' : 'Найдено ' + found + ' из ' + fw.placed.length + '.' + m;
      note.classList.toggle('is-bad', !!fw.miss.length);
    }
    function idxOf(e) {
      var el = d.elementFromPoint(e.clientX, e.clientY);
      el = el && el.closest && el.closest('[data-i]');
      return el && gridEl.contains(el) ? +el.getAttribute('data-i') : null;
    }
    function lineCells(a, b) {
      var ax = a % N, ay = Math.floor(a / N), bx = b % N, by = Math.floor(b / N);
      var dx = bx - ax, dy = by - ay, L = Math.max(Math.abs(dx), Math.abs(dy));
      if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return null;
      var sx = dx ? dx / Math.abs(dx) : 0, sy = dy ? dy / Math.abs(dy) : 0, out = [];
      for (var i = 0; i <= L; i++) out.push((ay + sy * i) * N + ax + sx * i);
      return out;
    }
    function paintSel(cells) {
      $$('.is-sel', gridEl).forEach(function (x) { x.classList.remove('is-sel'); });
      (cells || []).forEach(function (i) { var c = gridEl.children[i]; if (c) c.classList.add('is-sel'); });
    }
    function tryWord(cells) {
      if (!cells || cells.length < 2) return false;
      var key = cells.join(','), rev = cells.slice().reverse().join(',');
      for (var k = 0; k < fw.placed.length; k++) {
        var p = fw.placed[k], pk = p.cells.join(',');
        if (p.done || (pk !== key && pk !== rev)) continue;
        p.done = true;
        found++;
        var col = found % 6;
        p.cells.forEach(function (i) { gridEl.children[i].classList.add('is-f'); gridEl.children[i].setAttribute('data-c', col); });
        var li = $('[data-k="' + k + '"]', listEl);
        if (li) { li.classList.add('is-f'); pop(li); }
        status();
        return true;
      }
      return false;
    }
    gridEl.addEventListener('pointerdown', function (e) {
      var i = idxOf(e);
      if (i == null) return;
      e.preventDefault();
      sel = { a: i, cells: [i] };
      paintSel(sel.cells);
      try { gridEl.setPointerCapture(e.pointerId); } catch (x) { /* старые браузеры */ }
    });
    gridEl.addEventListener('pointermove', function (e) {
      if (!sel) return;
      var i = idxOf(e);
      if (i == null) return;
      var c = lineCells(sel.a, i);
      if (c) { sel.cells = c; paintSel(c); }
    });
    gridEl.addEventListener('pointerup', function () {
      if (!sel) return;
      var s2 = sel;
      sel = null;
      if (s2.cells.length === 1) {
        /* выбор двумя касаниями: первая буква, потом последняя */
        if (tapStart != null && tapStart !== s2.a) {
          var c = lineCells(tapStart, s2.a);
          gridEl.children[tapStart].classList.remove('is-start');
          tapStart = null;
          if (c && tryWord(c)) { paintSel(null); return; }
          paintSel(null);
          return;
        }
        if (tapStart != null) gridEl.children[tapStart].classList.remove('is-start');
        tapStart = s2.a;
        gridEl.children[tapStart].classList.add('is-start');
        paintSel(null);
        return;
      }
      if (tapStart != null) { gridEl.children[tapStart].classList.remove('is-start'); tapStart = null; }
      if (!tryWord(s2.cells)) {
        $$('.is-sel', gridEl).forEach(function (x) { x.classList.add('is-miss'); });
        setTimeout(function () { $$('.is-miss', gridEl).forEach(function (x) { x.classList.remove('is-miss'); }); }, 350);
      }
      paintSel(null);
    });
    gridEl.addEventListener('pointercancel', function () { sel = null; paintSel(null); });
    function sheet(ans) {
      var rows = '';
      for (var y = 0; y < N; y++) {
        rows += '<tr>';
        for (var x = 0; x < N; x++) {
          var i = y * N + x, hit = ans && fw.placed.some(function (p) { return p.cells.indexOf(i) > -1; });
          rows += '<td' + (hit ? ' class="h"' : '') + '>' + fw.g[i] + '</td>';
        }
        rows += '</tr>';
      }
      return sheetHead((val(root, 'title') || 'Филворд') + (ans ? ': ответы' : '')) +
        '<table class="fw-p">' + rows + '</table><p><b>Найдите слова:</b> ' + fw.placed.map(function (p) { return esc(p.it.src); }).join(', ') + '</p>';
    }
    var PCSS = '.fw-p{width:auto;margin:14px auto;border-collapse:collapse}.fw-p td{width:9mm;height:9mm;padding:0;text-align:center;font-size:16px;font-weight:600;border:1px solid #C9CAD3}.fw-p td.h{background:#F4EA00}';
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'make') make();
      if (!fw) return;
      if (a === 'show') {
        var on2 = !gridEl.classList.contains('is-ans');
        gridEl.classList.toggle('is-ans', on2);
        fw.placed.forEach(function (p) { p.cells.forEach(function (i) { gridEl.children[i].classList.toggle('is-a', on2); }); });
        $('span', b).textContent = on2 ? 'Скрыть ответы' : 'Показать ответы';
      }
      if (a === 'print') printHtml(val(root, 'title') || 'Филворд', sheet(false), PCSS);
      if (a === 'print-ans') printHtml(val(root, 'title') || 'Филворд', sheet(false) + '<div class="pb"></div>' + sheet(true), PCSS);
    });
    root.addEventListener('change', function (e) { if (e.target.name === 'size' || e.target.name === 'level') make(); });
    make();
  };

  /* ---------- анаграммы ---------- */
  function scramble(word) {
    if (word.length < 2) return word;
    for (var i = 0; i < 12; i++) { var s = shuffle(word.split('')).join(''); if (s !== word) return s; }
    return word.split('').reverse().join('');
  }
  tools.anagrammy = function (root) {
    var listEl = $('[data-o="list"]', root), note = $('[data-o="note"]', root), items = [];
    function make() {
      items = wordList(val(root, 'words'), 40).map(function (x) { x.s = scramble(x.w); return x; });
      listEl.innerHTML = items.map(function (x, i) {
        return '<li class="ang__i" data-i="' + i + '"><p class="ang__t" aria-label="Буквы: ' + x.s.split('').join(' ') + '">' + x.s.split('').map(function (c, j) { return '<b style="--j:' + j + '">' + c + '</b>'; }).join('') + '</p>' +
          (x.clue ? '<p class="ang__h">' + esc(x.clue) + '</p>' : '') +
          '<div class="ang__r"><input type="text" autocomplete="off" spellcheck="false" aria-label="Ответ ' + (i + 1) + '" placeholder="Ваш ответ"><button type="button" class="ang__s" data-act="hint" aria-label="Подсказка: первая буква">?</button></div></li>';
      }).join('');
      count();
    }
    function count() {
      var ok = $$('.is-ok', listEl).length;
      note.textContent = items.length ? 'Разгадано ' + ok + ' из ' + items.length + '.' : 'Добавьте слова, по одному на строку.';
    }
    listEl.addEventListener('input', function (e) {
      var li = e.target.closest('.ang__i');
      if (!li) return;
      var x = items[+li.getAttribute('data-i')], v = norm(e.target.value);
      var ok = v === x.w;
      if (ok && !li.classList.contains('is-ok')) { li.classList.add('is-ok'); pop(li); }
      if (!ok) li.classList.remove('is-ok');
      count();
    });
    function sheet(ans) {
      return sheetHead((val(root, 'title') || 'Анаграммы') + (ans ? ': ответы' : '')) + '<ol class="ag-p">' + items.map(function (x) {
        return '<li><span class="l">' + x.s.split('').join(' ') + '</span>' + (x.clue ? ' <span class="muted">(' + esc(x.clue) + ')</span>' : '') +
          (ans ? ' <b>' + esc(x.src) + '</b>' : ' ________________________') + '</li>';
      }).join('') + '</ol>';
    }
    var PCSS = '.ag-p{padding-left:24px}.ag-p li{margin:0 0 14px;font-size:16px}.ag-p .l{font:600 18px/1 monospace;letter-spacing:.06em}';
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'make') make();
      if (a === 'hint') {
        var li = b.closest('.ang__i'), x = items[+li.getAttribute('data-i')], inp = $('input', li);
        var have = norm(inp.value), k = 0;
        while (k < have.length && have[k] === x.w[k]) k++;
        inp.value = x.w.slice(0, k + 1).toLowerCase();
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.focus();
      }
      if (a === 'show') {
        $$('.ang__i', listEl).forEach(function (li) { var x = items[+li.getAttribute('data-i')]; $('input', li).value = x.src; li.classList.add('is-ok'); });
        count();
      }
      if (a === 'print') printHtml('Анаграммы', sheet(false), PCSS);
      if (a === 'print-ans') printHtml('Анаграммы', sheet(false) + '<div class="pb"></div>' + sheet(true), PCSS);
    });
    make();
  };

  /* ---------- бинго ---------- */
  tools.bingo = function (root) {
    var cardsEl = $('[data-o="cards"]', root), note = $('[data-o="note"]', root), callEl = $('[data-o="call"]', root), histEl = $('[data-o="hist"]', root);
    var cards = [], pool = [], called = [];
    function opts() {
      var N = clamp(Math.round(num(val(root, 'size'), 4)), 3, 5);
      return { N: N, free: val(root, 'free') && N % 2 === 1, count: clamp(Math.round(num(val(root, 'cards'), 10)), 1, 40) };
    }
    function items() {
      var seen = {};
      return lines(val(root, 'items')).filter(function (x) { var k = x.toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; });
    }
    function make() {
      var o = opts(), list = items(), need = o.N * o.N - (o.free ? 1 : 0);
      cards = [];
      called = [];
      pool = list.slice();
      callEl.textContent = '?';
      histEl.innerHTML = '';
      if (list.length < need) {
        cardsEl.innerHTML = '';
        note.textContent = 'Для карточки ' + o.N + ' × ' + o.N + ' нужно минимум ' + need + ' слов, сейчас ' + list.length + '.';
        note.classList.add('is-bad');
        return;
      }
      note.classList.remove('is-bad');
      for (var c = 0; c < o.count; c++) {
        var pick = shuffle(list).slice(0, need);
        if (o.free) pick.splice(Math.floor(need / 2), 0, null);
        cards.push(pick);
      }
      cardsEl.style.setProperty('--n', o.N);
      cardsEl.innerHTML = cards.slice(0, 2).map(function (cd, i) {
        return '<div class="bng__card"><p class="bng__h">Карточка ' + (i + 1) + '</p><ol class="bng__g">' + cd.map(function (x) {
          return x === null ? '<li class="is-free"><button type="button" disabled>Бонус</button></li>' : '<li><button type="button" aria-pressed="false">' + esc(x) + '</button></li>';
        }).join('') + '</ol></div>';
      }).join('');
      note.textContent = pn(o.count, 'карточка', 'карточки', 'карточек') + ' ' + o.N + ' × ' + o.N + ' из ' + pn(list.length, 'слова', 'слов', 'слов') + '. На экране первые две, остальные в печати.';
    }
    function next() {
      var rest = pool.filter(function (x) { return called.indexOf(x) < 0; });
      if (!rest.length) { callEl.textContent = 'Все'; return; }
      var v = rest[rnd(rest.length)];
      called.push(v);
      callEl.textContent = v;
      pop(callEl);
      histEl.innerHTML = called.slice().reverse().map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    }
    cardsEl.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      var on2 = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on2 ? 'true' : 'false');
      var g = b.closest('.bng__g'), N = opts().N, cells = $$('li', g), marks = cells.map(function (li) { return li.classList.contains('is-free') || $('button', li).getAttribute('aria-pressed') === 'true'; });
      var win = false;
      for (var i = 0; i < N; i++) {
        var r = true, c = true;
        for (var j = 0; j < N; j++) { r = r && marks[i * N + j]; c = c && marks[j * N + i]; }
        win = win || r || c;
      }
      var d1 = true, d2 = true;
      for (var k = 0; k < N; k++) { d1 = d1 && marks[k * N + k]; d2 = d2 && marks[k * N + N - 1 - k]; }
      win = win || d1 || d2;
      var card = b.closest('.bng__card');
      if (win && !card.classList.contains('is-win')) { card.classList.add('is-win'); pop(card); }
      if (!win) card.classList.remove('is-win');
    });
    function sheet() {
      var o = opts(), per = o.N === 3 ? 6 : o.N === 4 ? 4 : 2;
      var html = cards.map(function (cd, i) {
        var rows = '';
        for (var r = 0; r < o.N; r++) {
          rows += '<tr>';
          for (var c = 0; c < o.N; c++) { var x = cd[r * o.N + c]; rows += x === null ? '<td class="f">БОНУС</td>' : '<td>' + esc(x) + '</td>'; }
          rows += '</tr>';
        }
        return '<div class="bc nob"><p class="bh">' + esc(val(root, 'title') || 'Бинго') + ' · карточка ' + (i + 1) + '</p><table>' + rows + '</table></div>' + ((i + 1) % per === 0 && i < cards.length - 1 ? '<div class="pb"></div>' : '');
      }).join('');
      return '<div class="bw">' + html + '</div><div class="pb"></div><h1>Список ведущего</h1><p>' + items().map(esc).join(' · ') + '</p>';
    }
    var PCSS = '.bw{display:grid;grid-template-columns:1fr 1fr;gap:10mm}.bc table{table-layout:fixed}.bc td{height:22mm;text-align:center;vertical-align:middle;font-size:14px;font-weight:600;word-break:break-word}' +
      '.bc td.f{background:#F4EA00;font-size:11px}.bh{font-size:12px;color:#676A82;margin-bottom:4px}.pb{grid-column:1/-1}';
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'make') make();
      if (a === 'next') next();
      if (a === 'print' && cards.length) printHtml(val(root, 'title') || 'Бинго', sheet(), PCSS);
    });
    root.addEventListener('change', function (e) { if (/^(size|free|cards)$/.test(e.target.name)) make(); });
    make();
  };

  /* ---------- карточки для запоминания слов ---------- */
  var CARDS_KEY = 'td-kartochki';
  tools['kartochki-slov'] = function (root) {
    var ta = root.querySelector('[name="words"]'), card = $('[data-o="card"]', root), front = $('[data-o="front"]', root), back = $('[data-o="back"]', root);
    var prog = $('[data-o="prog"]', root), bar = $('[data-o="bar"]', root), endEl = $('[data-o="end"]', root);
    var deck = [], i = 0, known = 0, miss = [];
    try { var saved = w.localStorage.getItem(CARDS_KEY); if (saved) ta.value = saved; } catch (e) { /* хранилище недоступно */ }
    function start(list) {
      var all = pairs(ta.value).filter(function (p) { return p[0] && p[1]; });
      deck = list || all.slice();
      if (val(root, 'shuffle')) deck = shuffle(deck);
      i = 0; known = 0; miss = [];
      endEl.hidden = true;
      root.classList.remove('is-end');
      show();
    }
    function show() {
      var rev = val(root, 'dir') === 'back';
      card.classList.remove('is-flip');
      if (!deck.length) { front.textContent = 'Добавьте слова'; back.textContent = 'слово - перевод'; prog.textContent = '0 из 0'; return; }
      if (i >= deck.length) return finish();
      var p = deck[i];
      setTimeout(function () { front.textContent = rev ? p[1] : p[0]; back.textContent = rev ? p[0] : p[1]; }, card.classList.contains('is-flip') ? 160 : 0);
      prog.textContent = (i + 1) + ' из ' + deck.length;
      if (bar) bar.style.transform = 'scaleX(' + (i / deck.length) + ')';
    }
    function finish() {
      root.classList.add('is-end');
      endEl.hidden = false;
      if (bar) bar.style.transform = 'scaleX(1)';
      $('[data-o="score"]', root).textContent = known + ' из ' + deck.length;
      var r = $('[data-act="again"]', root);
      if (r) r.hidden = !miss.length;
      $('[data-o="miss"]', root).textContent = miss.length ? 'Повторить: ' + miss.map(function (p) { return p[0]; }).join(', ') + '.' : 'Все слова знакомы. Отличный результат.';
    }
    function flip() { if (deck.length && i < deck.length) card.classList.toggle('is-flip'); }
    function answer(ok) {
      if (!deck.length || i >= deck.length) return;
      if (ok) known++; else miss.push(deck[i]);
      i++;
      show();
    }
    card.addEventListener('click', flip);
    card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    root.addEventListener('keydown', function (e) {
      if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight') answer(true);
      if (e.key === 'ArrowLeft') answer(false);
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'yes') answer(true);
      if (a === 'no') answer(false);
      if (a === 'start') start();
      if (a === 'again') start(miss.slice());
      if (a === 'print') {
        var ps = pairs(ta.value).filter(function (p) { return p[0]; }), rows = '';
        for (var k = 0; k < ps.length; k += 2) {
          rows += '<tr><td>' + esc(ps[k][0]) + '</td><td class="m">' + esc(ps[k][1]) + '</td><td>' + (ps[k + 1] ? esc(ps[k + 1][0]) : '') + '</td><td class="m">' + (ps[k + 1] ? esc(ps[k + 1][1]) : '') + '</td></tr>';
        }
        printHtml('Карточки слов', '<h1>Карточки слов</h1><p class="muted">Разрежьте по линиям и сложите пополам: слово с одной стороны, перевод с другой.</p><table class="fc">' + rows + '</table>',
          '.fc td{height:24mm;width:25%;text-align:center;vertical-align:middle;font-size:17px;font-weight:600;border:1px dashed #A3A6BC}.fc td.m{font-weight:400;color:#33364D}');
      }
    });
    ta.addEventListener('input', function () {
      try { w.localStorage.setItem(CARDS_KEY, ta.value); } catch (e) { /* хранилище недоступно */ }
    });
    ta.addEventListener('change', function () { start(); });
    root.addEventListener('change', function (e) { if (e.target.name === 'dir' || e.target.name === 'shuffle') start(); });
    start();
  };

  /* =====================================================================
     Счет и тренажеры
     ===================================================================== */
  function ri(a, b) { return a + rnd(b - a + 1); }

  /* ---------- примеры по математике ---------- */
  function example(op, R, gap) {
    var a, b, c, s;
    if (op === '+') { c = ri(2, R); a = ri(1, c - 1); b = c - a; s = '+'; }
    else if (op === '-') { a = ri(2, R); b = ri(1, a - 1); c = a - b; s = '−'; }
    else if (op === '*') {
      if (R <= 20) { do { a = ri(1, 10); b = ri(1, 10); } while (a * b > R || a * b < 2); }
      else if (R <= 100) { a = ri(2, 10); b = ri(2, 10); }
      else { a = ri(11, 99); b = ri(2, 9); if (a * b > R) a = Math.floor(R / b); }
      c = a * b; s = '×';
    } else {
      var x, y;
      if (R <= 20) { do { x = ri(1, 10); y = ri(1, 10); } while (x * y > R || x * y < 2); }
      else if (R <= 100) { x = ri(2, 10); y = ri(2, 10); }
      else { x = ri(11, 99); y = ri(2, 9); if (x * y > R) x = Math.floor(R / y); }
      a = x * y; b = y; c = x; s = ':';
    }
    var hole = gap ? rnd(2) : -1;
    return { a: a, b: b, c: c, s: s, hole: hole, ans: hole === 0 ? a : hole === 1 ? b : c };
  }
  function exText(e, withAns) {
    var A = e.hole === 0 ? (withAns ? e.a : '___') : e.a, B = e.hole === 1 ? (withAns ? e.b : '___') : e.b, C = e.hole === -1 ? (withAns ? e.c : '___') : e.c;
    return A + ' ' + e.s + ' ' + B + ' = ' + C;
  }
  tools['primery-po-matematike'] = function (root) {
    var listEl = $('[data-o="list"]', root), note = $('[data-o="note"]', root), ex = [];
    function make() {
      var ops = $$('[name="op"]:checked', root).map(function (x) { return x.value; });
      if (!ops.length) { listEl.innerHTML = ''; note.textContent = 'Отметьте хотя бы одно действие.'; return; }
      var R = num(val(root, 'range'), 20), n = clamp(Math.round(num(val(root, 'count'), 20)), 5, 120), gap = val(root, 'gap');
      var seen = {};
      ex = [];
      for (var t = 0; ex.length < n && t < n * 30; t++) {
        var e = example(ops[rnd(ops.length)], R, gap), k = e.a + e.s + e.b + e.hole;
        if (seen[k] && t < n * 20) continue;
        seen[k] = 1;
        ex.push(e);
      }
      var col = val(root, 'layout') === 'col';
      listEl.classList.toggle('is-col', col);
      listEl.innerHTML = ex.map(function (e, i) {
        var inp = '<input type="text" inputmode="numeric" autocomplete="off" aria-label="Ответ к примеру ' + (i + 1) + '" data-i="' + i + '">';
        if (col && (e.s === '+' || e.s === '−') && e.hole === -1) {
          return '<li class="ex ex--col"><span class="ex__n">' + (i + 1) + '</span><span class="ex__v"><span>' + e.a + '</span><span><i>' + e.s + '</i>' + e.b + '</span></span>' + inp + '</li>';
        }
        var A = e.hole === 0 ? inp : e.a, B = e.hole === 1 ? inp : e.b, C = e.hole === -1 ? inp : e.c;
        return '<li class="ex"><span class="ex__n">' + (i + 1) + '</span><span class="ex__r">' + A + ' <i>' + e.s + '</i> ' + B + ' <i>=</i> ' + C + '</span></li>';
      }).join('');
      note.classList.remove('is-bad');
      note.textContent = pn(ex.length, 'пример', 'примера', 'примеров') + '. Решайте на экране или распечатайте.';
    }
    function check() {
      var ok = 0, filled = 0;
      $$('input', listEl).forEach(function (inp) {
        var e = ex[+inp.getAttribute('data-i')], v = inp.value.trim();
        if (v !== '') filled++;
        var good = v !== '' && num(v, NaN) === e.ans;
        if (good) ok++;
        inp.classList.toggle('is-ok', good);
        inp.classList.toggle('is-no', v !== '' && !good);
      });
      note.classList.toggle('is-bad', ok < ex.length);
      note.textContent = 'Верно ' + ok + ' из ' + ex.length + (filled < ex.length ? ', без ответа ' + (ex.length - filled) : '') + '.';
    }
    function sheet(ans) {
      var col = val(root, 'layout') === 'col';
      return sheetHead((val(root, 'title') || 'Примеры') + (ans ? ': ответы' : '')) + '<ol class="ex-p' + (col ? ' c' : '') + '">' + ex.map(function (e) {
        if (col && (e.s === '+' || e.s === '−') && e.hole === -1) {
          return '<li><span class="v"><span>' + e.a + '</span><span><i>' + e.s + '</i>' + e.b + '</span><span class="l">' + (ans ? e.c : '&nbsp;') + '</span></span></li>';
        }
        return '<li>' + exText(e, ans) + '</li>';
      }).join('') + '</ol>';
    }
    var PCSS = '.ex-p{columns:3;column-gap:12mm;padding-left:24px;font:17px/1 monospace}.ex-p li{margin:0 0 7mm;break-inside:avoid}.ex-p.c{columns:5}' +
      '.ex-p .v{display:inline-grid;justify-items:end;gap:3px}.ex-p .v i{font-style:normal;margin-right:6px}.ex-p .l{min-width:16mm;border-top:1.5px solid #1B1D2E;padding-top:3px;text-align:right}';
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'make') make();
      if (a === 'check') check();
      if (a === 'print') printHtml('Примеры', sheet(false), PCSS);
      if (a === 'print-ans') printHtml('Примеры', sheet(false) + '<div class="pb"></div>' + sheet(true), PCSS);
    });
    root.addEventListener('change', function (e) { if (!e.target.closest('[data-o="list"]') && e.target.name !== 'title') make(); });
    listEl.addEventListener('input', function (e) { e.target.classList.remove('is-ok', 'is-no'); });
    listEl.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var all = $$('input', listEl), k = all.indexOf(e.target);
      if (all[k + 1]) all[k + 1].focus(); else check();
    });
    make();
  };

  /* ---------- таблица умножения: таблица и тренажер ---------- */
  tools['tablica-umnozheniya'] = function (root) {
    var tbl = $('[data-o="table"]', root), q = $('[data-o="q"]', root), inp = root.querySelector('[name="ans"]'), fb = $('[data-o="fb"]', root);
    var res = $('[data-o="res"]', root), prog = $('[data-o="prog"]', root), stage = $('[data-o="stage"]', root);
    var h = '<tr><th aria-hidden="true">×</th>';
    for (var c = 1; c <= 10; c++) h += '<th scope="col">' + c + '</th>';
    h += '</tr>';
    for (var r = 1; r <= 10; r++) {
      h += '<tr><th scope="row">' + r + '</th>';
      for (var c2 = 1; c2 <= 10; c2++) h += '<td data-r="' + r + '" data-c="' + c2 + '" tabindex="-1">' + r * c2 + '</td>';
      h += '</tr>';
    }
    tbl.innerHTML = h;
    var hint = $('[data-o="hint"]', root);
    function lightOn(rr, cc) {
      $$('.is-row,.is-col,.is-hit', tbl).forEach(function (x) { x.classList.remove('is-row', 'is-col', 'is-hit'); });
      if (!rr) return;
      $$('td[data-r="' + rr + '"]', tbl).forEach(function (x) { if (+x.getAttribute('data-c') <= cc) x.classList.add('is-row'); });
      $$('td[data-c="' + cc + '"]', tbl).forEach(function (x) { if (+x.getAttribute('data-r') <= rr) x.classList.add('is-col'); });
      var t = $('td[data-r="' + rr + '"][data-c="' + cc + '"]', tbl);
      if (t) t.classList.add('is-hit');
      if (hint) hint.textContent = rr + ' × ' + cc + ' = ' + rr * cc;
    }
    tbl.addEventListener('pointerover', function (e) { var t = e.target.closest('td'); if (t) lightOn(+t.getAttribute('data-r'), +t.getAttribute('data-c')); });
    tbl.addEventListener('pointerleave', function () { lightOn(0); if (hint) hint.textContent = 'Наведите на клетку или нажмите на нее'; });
    tbl.addEventListener('click', function (e) { var t = e.target.closest('td'); if (t) lightOn(+t.getAttribute('data-r'), +t.getAttribute('data-c')); });

    var qs = [], k = 0, ok = 0, errs = [], t0 = 0, cur = null;
    function begin() {
      var ns = $$('[name="n"]:checked', root).map(function (x) { return +x.value; });
      if (!ns.length) { fb.textContent = 'Отметьте хотя бы одно число.'; return; }
      var n = clamp(Math.round(num(val(root, 'count'), 20)), 5, 100), all = [];
      ns.forEach(function (a) { for (var b = 2; b <= 10; b++) all.push([a, b]); });
      qs = [];
      if (val(root, 'order') === 'seq') { qs = all.slice(0, n); while (qs.length < n) qs = qs.concat(all).slice(0, n); }
      else { while (qs.length < n) qs = qs.concat(shuffle(all)); qs = qs.slice(0, n).map(function (p) { return rnd(2) ? p : [p[1], p[0]]; }); }
      k = 0; ok = 0; errs = []; t0 = Date.now();
      root.classList.add('is-quiz');
      root.classList.remove('is-over');
      res.hidden = true;
      stage.hidden = false;
      ask();
    }
    function ask() {
      if (k >= qs.length) return over();
      cur = qs[k];
      q.textContent = cur[0] + ' × ' + cur[1] + ' =';
      inp.value = '';
      inp.classList.remove('is-ok', 'is-no');
      prog.textContent = (k + 1) + ' из ' + qs.length;
      inp.focus();
    }
    function submit() {
      if (!cur || inp.value.trim() === '') return;
      var right = cur[0] * cur[1], good = num(inp.value, NaN) === right;
      if (good) { ok++; fb.textContent = 'Верно'; }
      else { errs.push(cur[0] + ' × ' + cur[1] + ' = ' + right); fb.textContent = 'Правильно: ' + right; }
      fb.className = 'tmu__fb ' + (good ? 'is-ok' : 'is-no');
      inp.classList.add(good ? 'is-ok' : 'is-no');
      k++;
      setTimeout(ask, good ? 350 : 1100);
    }
    function over() {
      cur = null;
      root.classList.remove('is-quiz');
      root.classList.add('is-over');
      stage.hidden = true;
      res.hidden = false;
      var sec = Math.round((Date.now() - t0) / 1000);
      $('[data-o="score"]', root).textContent = ok + ' из ' + qs.length;
      $('[data-o="time"]', root).textContent = pn(sec, 'секунда', 'секунды', 'секунд') + ', в среднем ' + (sec / qs.length).toFixed(1).replace('.', ',') + ' с на пример';
      $('[data-o="errs"]', root).textContent = errs.length ? 'Ошибки: ' + errs.join('; ') + '.' : 'Ни одной ошибки.';
      fb.textContent = '';
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'start') begin();
      if (a === 'ok') submit();
      if (a === 'stop') over();
      if (a === 'print') {
        var cols = '';
        for (var x = 2; x <= 9; x++) {
          cols += '<div class="mt"><b>× ' + x + '</b>';
          for (var y = 1; y <= 10; y++) cols += '<span>' + x + ' × ' + y + ' = ' + x * y + '</span>';
          cols += '</div>';
        }
        printHtml('Таблица умножения', '<h1>Таблица умножения</h1><div class="mg">' + cols + '</div>',
          '.mg{display:grid;grid-template-columns:repeat(4,1fr);gap:8mm 6mm;margin-top:8mm}.mt{display:grid;gap:3px;padding:4mm;border:1.5px solid #445BF6;border-radius:3mm;font:15px/1.3 monospace}.mt b{font:700 18px/1 sans-serif;color:#445BF6;margin-bottom:4px}');
      }
    });
  };

  /* ---------- таблицы Шульте ---------- */
  var SH_LET = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ';
  var SH_KEY = 'td-shulte';
  tools['tablicy-shulte'] = function (root) {
    var gridEl = $('[data-o="grid"]', root), target = $('[data-o="target"]', root), timeEl = $('[data-o="time"]', root), bestEl = $('[data-o="best"]', root), note = $('[data-o="note"]', root);
    var seq = [], k = 0, t0 = 0, timer = 0, run = false, N = 5, kind = 'num';
    function best(key, v) {
      try {
        var all = JSON.parse(w.localStorage.getItem(SH_KEY) || '{}');
        if (v != null) { all[key] = v; w.localStorage.setItem(SH_KEY, JSON.stringify(all)); }
        return all[key];
      } catch (e) { return null; }
    }
    function key() { return N + kind; }
    function showBest() { var b = best(key()); bestEl.textContent = b ? (b / 1000).toFixed(1).replace('.', ',') + ' с' : 'нет'; }
    function build() {
      N = clamp(Math.round(num(val(root, 'size'), 5)), 3, 7);
      kind = val(root, 'kind') || 'num';
      if (kind === 'let' && N * N > SH_LET.length) { kind = 'num'; note.textContent = 'Буквенная таблица бывает до 5 × 5, для большой взяты числа.'; } else note.textContent = '';
      seq = [];
      for (var i = 0; i < N * N; i++) seq.push(kind === 'let' ? SH_LET[i] : String(i + 1));
      var cells = shuffle(seq);
      gridEl.style.setProperty('--n', N);
      gridEl.classList.toggle('is-color', !!val(root, 'color'));
      gridEl.innerHTML = cells.map(function (c) { return '<button type="button" data-v="' + c + '" data-col="' + rnd(5) + '">' + c + '</button>'; }).join('');
      k = 0;
      run = false;
      clearInterval(timer);
      timeEl.textContent = '0,0';
      target.textContent = seq[0];
      root.classList.remove('is-run', 'is-over');
      showBest();
    }
    function tick() { timeEl.textContent = ((Date.now() - t0) / 1000).toFixed(1).replace('.', ','); }
    gridEl.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || root.classList.contains('is-over')) return;
      if (!run) { run = true; t0 = Date.now(); timer = setInterval(tick, 100); root.classList.add('is-run'); }
      if (b.getAttribute('data-v') === seq[k]) {
        b.classList.add('is-hit');
        if (val(root, 'hide')) b.classList.add('is-gone');
        k++;
        if (k >= seq.length) return finish();
        target.textContent = seq[k];
        pop(target);
      } else {
        b.classList.remove('is-miss');
        void b.offsetWidth;
        b.classList.add('is-miss');
      }
    });
    function finish() {
      clearInterval(timer);
      run = false;
      var t = Date.now() - t0, b = best(key());
      tick();
      root.classList.add('is-over');
      root.classList.remove('is-run');
      target.textContent = 'Готово';
      if (!b || t < b) { best(key(), t); note.textContent = 'Новый личный рекорд для таблицы ' + N + ' × ' + N + '.'; }
      else note.textContent = 'Рекорд ' + (b / 1000).toFixed(1).replace('.', ',') + ' с. Попробуйте еще раз.';
      showBest();
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'new') build();
      if (a === 'full') fullscreen(root);
      if (a === 'print') {
        var html = '';
        for (var t = 0; t < 4; t++) {
          var cells = shuffle(seq), rows = '';
          for (var r = 0; r < N; r++) { rows += '<tr>'; for (var c = 0; c < N; c++) rows += '<td>' + cells[r * N + c] + '</td>'; rows += '</tr>'; }
          html += '<table class="sh">' + rows + '</table>';
        }
        printHtml('Таблицы Шульте', '<h1>Таблицы Шульте ' + N + ' × ' + N + '</h1><p class="muted">Найдите по порядку все ' + (kind === 'let' ? 'буквы' : 'числа') + ', глядя в центр таблицы.</p><div class="shw">' + html + '</div>',
          '.shw{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-top:6mm}.sh{table-layout:fixed}.sh td{height:' + (80 / N).toFixed(1) + 'mm;text-align:center;vertical-align:middle;font-size:' + (N > 5 ? 16 : 22) + 'px;font-weight:600;border:1.5px solid #1B1D2E}');
      }
    });
    root.addEventListener('change', function (e) { if (/^(size|kind|color)$/.test(e.target.name)) build(); });
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) {
      d.addEventListener(ev, function () { root.classList.toggle('is-fs', (d.fullscreenElement || d.webkitFullscreenElement) === root); });
    });
    build();
  };

  /* ---------- средний балл ---------- */
  tools['srednij-ball'] = function (root) {
    var list = $('[data-o="list"]', root), avgEl = $('[data-o="avg"]', root), gradeEl = $('[data-o="grade"]', root), need = $('[data-o="need"]', root), note = $('[data-o="note"]', root);
    var marks = [];
    var src = root.querySelector('[name="paste"]');
    function parse(s) {
      return String(s || '').split(/[\s,;]+/).map(function (x) {
        var m = x.match(/^([2-5])(?:[x×*](\d))?$/i);
        return m ? { v: +m[1], w: m[2] ? +m[2] : 1 } : null;
      }).filter(Boolean);
    }
    function th() { return val(root, 'round') === '6' ? 0.6 : 0.5; }
    function grade(a) {
      if (!a) return '-';
      var t = th();
      return a >= 4 + t ? 5 : a >= 3 + t ? 4 : a >= 2 + t ? 3 : 2;
    }
    function stats() {
      var s = 0, W = 0;
      marks.forEach(function (m) { s += m.v * m.w; W += m.w; });
      return { s: s, W: W, a: W ? s / W : 0 };
    }
    function paint() {
      list.innerHTML = marks.map(function (m, i) {
        return '<li><button type="button" class="sb__m sb__m--' + m.v + '" data-del="' + i + '" aria-label="Удалить оценку ' + m.v + (m.w > 1 ? ' с весом ' + m.w : '') + '">' + m.v + (m.w > 1 ? '<sub>×' + m.w + '</sub>' : '') + '</button></li>';
      }).join('');
      var st = stats(), t = th();
      avgEl.textContent = st.W ? st.a.toFixed(2).replace('.', ',') : '0';
      var g = grade(st.a);
      gradeEl.textContent = g;
      gradeEl.className = 'sb__g sb__g--' + g;
      if (st.W) pop(gradeEl);
      if (src && d.activeElement !== src) src.value = marks.map(function (m) { return m.v + (m.w > 1 ? 'x' + m.w : ''); }).join(' ');
      var out = [];
      if (st.W) {
        [3, 4, 5].forEach(function (target) {
          if (g >= target) return;
          var thr = target - 1 + t, x = 0;
          while ((st.s + 5 * x) / (st.W + x) < thr - 1e-9 && x < 100) x++;
          out.push('<li>Чтобы вышла <b>' + target + '</b>, нужно еще <b>' + pn(x, 'пятерка', 'пятерки', 'пятерок') + '</b>.</li>');
        });
        if (g > 2) {
          var thrD = g - 1 + t, y = 0;
          while ((st.s + 2 * (y + 1)) / (st.W + y + 1) >= thrD - 1e-9 && y < 100) y++;
          out.push('<li>' + (y ? 'Оценка ' + g + ' выдержит еще ' + pn(y, 'двойку', 'двойки', 'двоек') + '.' : 'Одна двойка сейчас снизит оценку до ' + (g - 1) + '.') + '</li>');
        }
      }
      need.innerHTML = out.join('') || '<li>Добавьте оценки, и здесь появится расчет.</li>';
      note.textContent = st.W ? pn(marks.length, 'оценка', 'оценки', 'оценок') + ', порог округления ' + (2 + t).toFixed(1).replace('.', ',') + ' / ' + (3 + t).toFixed(1).replace('.', ',') + ' / ' + (4 + t).toFixed(1).replace('.', ',') + '.' : '';
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-add')) { marks.push({ v: +b.getAttribute('data-add'), w: Math.max(1, Math.round(num(val(root, 'weight'), 1))) }); paint(); }
      if (b.hasAttribute('data-del')) { marks.splice(+b.getAttribute('data-del'), 1); paint(); }
      if (b.getAttribute('data-act') === 'clear') { marks = []; paint(); }
    });
    if (src) src.addEventListener('input', function () { marks = parse(src.value); paint(); });
    root.addEventListener('change', function (e) { if (e.target.name === 'round') paint(); });
    marks = parse(src ? src.value : '');
    paint();
  };

  /* ---------- сколько дней до экзамена ---------- */
  tools['do-ekzamena'] = function (root) {
    var dEl = $('[data-o="days"]', root), plan = $('[data-o="plan"]', root), sum = $('[data-o="sum"]', root);
    var STAGES = [[0.15, 'Диагностика и пробелы'], [0.6, 'Новые темы и задания'], [0.85, 'Отработка сложных заданий'], [1, 'Пробные варианты и повторение']];
    function upd() {
      var exam = val(root, 'date'), per = clamp(Math.round(num(val(root, 'per'), 2)), 1, 7), hol = val(root, 'hol');
      var m = String(exam).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) { dEl.textContent = '?'; plan.innerHTML = ''; sum.textContent = 'Укажите дату экзамена.'; return; }
      var end = new Date(+m[1], +m[2] - 1, +m[3]), now = new Date();
      now = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      var days = Math.round((end - now) / 864e5);
      countTo(dEl, Math.max(0, days));
      $('[data-o="dword"]', root).textContent = plural(Math.max(0, days), 'день', 'дня', 'дней');
      if (days <= 0) { plan.innerHTML = ''; sum.textContent = days === 0 ? 'Экзамен сегодня. Удачи.' : 'Эта дата уже прошла. Укажите дату следующего экзамена.'; return; }
      /* уроки по неделям с учетом каникул 1-8 января */
      var months = {}, order = [], total = 0;
      for (var t = new Date(now); t < end; t.setDate(t.getDate() + 7)) {
        var nyWeek = hol && t.getMonth() === 0 && t.getDate() <= 8;
        var key = t.getFullYear() + '-' + t.getMonth();
        if (!months[key]) { months[key] = { y: t.getFullYear(), m: t.getMonth(), n: 0 }; order.push(key); }
        if (nyWeek) continue;
        var weekLeft = Math.min(7, Math.round((end - t) / 864e5));
        var n2 = weekLeft >= 7 ? per : Math.round(per * weekLeft / 7);
        months[key].n += n2;
        total += n2;
      }
      var acc = 0;
      plan.innerHTML = order.map(function (k) {
        var mo = months[k];
        var mid = total ? (acc + mo.n / 2) / total : 0;
        acc += mo.n;
        var stage = STAGES.filter(function (s) { return mid <= s[0]; })[0] || STAGES[3];
        var si = STAGES.indexOf(stage);
        return '<li class="dx__m dx__m--' + si + '"><span class="dx__mn">' + MONTHS1[mo.m] + (mo.m === 0 || k === order[0] ? ' ' + mo.y : '') + '</span><span class="dx__bar"><i style="width:' + (total ? Math.max(4, mo.n / Math.max.apply(null, order.map(function (q) { return months[q].n; })) * 100) : 0).toFixed(0) + '%"></i></span><b>' + mo.n + '</b><span class="dx__st">' + stage[1] + '</span></li>';
      }).join('');
      var hours = total * num(val(root, 'len'), 60) / 60;
      sum.textContent = 'До экзамена ' + pn(Math.floor(days / 7), 'неделя', 'недели', 'недель') + ' и около ' + pn(total, 'урока', 'уроков', 'уроков') + ', это ' + String(Math.round(hours * 10) / 10).replace('.', ',') + ' ч занятий.';
    }
    function text() {
      var lines2 = $$('li', plan).map(function (li) { return $('.dx__mn', li).textContent + ': ' + $('b', li).textContent + ' ур. · ' + $('.dx__st', li).textContent; });
      return sum.textContent + '\n' + lines2.join('\n');
    }
    root.addEventListener('change', function (e) {
      if (e.target.name === 'exam') {
        var inp = root.querySelector('[name="date"]'), def = e.target.getAttribute('data-date');
        if (def && inp) inp.value = def;
      }
      if (e.target.name === 'date') {
        var own = root.querySelector('[name="exam"][value="own"]'), cur = root.querySelector('[name="exam"]:checked');
        if (own && cur && cur.getAttribute('data-date') !== e.target.value) own.checked = true;
      }
    });
    on(root, upd);
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (b && b.getAttribute('data-act') === 'copy') copy(text(), b);
    });
    upd();
  };

  /* @@TOOLS@@ */

  /* ---------- запуск ---------- */
  $$('[data-w]').forEach(function (el) {
    var f = tools[el.getAttribute('data-w')];
    if (!f) return;
    try { f(el); el.classList.add('is-ready'); } catch (e) { if (w.console) console.error(e); }
  });
})();
