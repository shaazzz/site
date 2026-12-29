import csv
import html
import io
import json
import re
import shutil
from pathlib import Path
from urllib.parse import quote

NATIONAL_FIRST_YEAR = 1369
FIRST_SORTED_YEAR = 1386
CODEFORCES_URL = 'https://codeforces.com/profile/'
MEDALS = ['🥇', '🥈', '🥉', '🎖']
MEDAL_TEXTS = ['🥇 طلا', '🥈 نقره', '🥉 برنز', '🎖 دیپلم افتخار', 'عضو تیم']
CATEGORIES = ['gold', 'silver', 'bronze', 'honorable_mention']
# Columns of person_extra.csv, in file order.
EXTRA_FIELDS = {
    'highschool': 'دبیرستان',
    'university': 'رشته و دانشگاه',
    'codeforces': 'Codeforces',
    'linkedin': 'لینکدین',
    'note': 'یادداشت',
    'atcoder': 'AtCoder',
    'quera': 'Quera',
    'leetcode': 'LeetCode',
    'codechef': 'CodeChef',
    'github': 'گیت‌هاب',
    'website': 'وب‌سایت',
    'telegram': 'کانال تلگرام',
    'blog': 'بلاگ',
}
# Fields holding a list. The value is an account name appended to the address, or a full address when it is ''.
LIST_FIELDS = {
    'codeforces': CODEFORCES_URL,
    'atcoder': 'https://atcoder.jp/users/',
    'quera': 'https://quera.org/profile/',
    'leetcode': 'https://leetcode.com/u/',
    'codechef': 'https://www.codechef.com/users/',
    'github': 'https://github.com/',
    'website': '',
    'telegram': 'https://t.me/',
    'blog': '',
}
NAMED_LINK_FIELDS = ['quera']
SECTIONS = [
    ('اطلاعات', ['highschool', 'university', 'note']),
    ('حساب‌های جاج', ['codeforces', 'atcoder', 'quera', 'leetcode', 'codechef']),
    ('لینک‌ها', ['linkedin', 'github', 'website', 'telegram', 'blog']),
]
COUNTRY_CODES = {
    'Argentina': 'AR', 'Australia': 'AU', 'Azerbaijan': 'AZ', 'Bolivia': 'BO',
    'Bulgaria': 'BG', 'Canada': 'CA', 'China': 'CN', 'Croatia': 'HR',
    'Egypt': 'EG', 'Finland': 'FI', 'Germany': 'DE', 'Greece': 'GR',
    'Hungary': 'HU', 'Indonesia': 'ID', 'Iran': 'IR', 'Italy': 'IT',
    'Japan': 'JP', 'Kazakhstan': 'KZ', 'Mexico': 'MX', 'Netherlands': 'NL',
    'Poland': 'PL', 'Portugal': 'PT', 'Russia': 'RU', 'Singapore': 'SG',
    'South Africa': 'ZA', 'South Korea': 'KR', 'Sweden': 'SE', 'Taiwan': 'TW',
    'Thailand': 'TH', 'Turkey': 'TR', 'United States': 'US', 'Uzbekistan': 'UZ',
}
ENGLISH_DIGITS = str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789')
PERSIAN_DIGITS = str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹')
SEARCH_FORM = (
    '<form class="results-form" data-results-form="search">'
    '<input class="results-input" type="search" name="q" '
    'placeholder="نام فرد (بخشی از نام هم کافی است)" aria-label="جستجوی نام" autocomplete="off">'
    '<button class="md-button md-button--primary" type="submit">جستجو</button>'
    '</form><div class="results-matches"></div>'
)


def normalize(text):
    return str(text).translate(ENGLISH_DIGITS).strip(' ')


def fa(text):
    return str(text).translate(PERSIAN_DIGITS)


def esc(text):
    return html.escape(str(text), quote=True)


def slug(name):
    return re.sub(r'\s+', '-', name)


def number(value):
    try:
        return int(float(value))
    except ValueError:
        return 0


def read_csv(text):
    return list(csv.DictReader(io.StringIO(text.lstrip('\ufeff'))))


class Records:
    def __init__(self, files):
        self.people = {}
        self.national = {}
        self.ioi = {}

        for row in read_csv(files['national']):
            year = normalize(row['year'])
            medal = CATEGORIES.index(row['category']) if row['category'] in CATEGORIES else -1
            data = self.national.setdefault(year, {'people': [], 'counts': [0, 0, 0, 0]})
            data['people'].append((normalize(row['name']), medal))
            if medal != -1:
                data['counts'][medal] += 1
            self.person(row['name'])['national'].append((year, medal, len(data['people'])))
        for row in read_csv(files['ioi']):
            year = normalize(row['year'])
            data = self.ioi.setdefault(year, {'people': []})
            for key, value in row.items():
                if not key.startswith('team_member_') or not normalize(value or ''):
                    continue
                text = normalize(value)
                medal = MEDALS.index(text[0]) if text[0] in MEDALS else len(MEDALS)
                name = normalize(text[1:]) if medal < len(MEDALS) else text
                data['people'].append((name, medal))
                self.person(name)['ioi'].append((year, medal))
        for row in read_csv(files['history']):
            data = self.ioi.setdefault(normalize(row['Year']), {'people': []})
            ranked = bool(row['Gold'])
            data['host'] = row['Host']
            data['count'] = number(row['Countries'])
            data['counts'] = [number(row[key]) if ranked else 0 for key in ('Gold', 'Silver', 'Bronze')]
            data['medal_rank'] = number(row['Medal Rank']) if ranked else 0
            data['score_rank'] = number(row['Score Rank']) if ranked else 0
            data['note'] = normalize(row['Notes'])
        for row in read_csv(files['medals']):
            self.person(row['name'])['extra_medals'].append(
                (normalize(row['year']), int(row['medal_index']), row['title'], normalize(row.get('rank') or '')))
        for row in read_csv(files['extra']):
            data = self.person(row['name'])
            for field in EXTRA_FIELDS:
                data[field] = normalize(row.get(field) or '')
                if field in LIST_FIELDS:
                    data[field] = list(dict.fromkeys(item for item in re.split(r'[\s,،]+', data[field]) if item))

    def person(self, name):
        return self.people.setdefault(normalize(name), {'national': [], 'ioi': [], 'extra_medals': []})

    def national_rank(self, medal):
        year, index, rank = medal
        if int(year) < FIRST_SORTED_YEAR:
            return None
        return rank - sum(self.national[year]['counts'][:index])

    def extra(self, name):
        data = self.people[name]
        return {field: data.get(field) or ([] if field in LIST_FIELDS else '') for field in EXTRA_FIELDS}


def table(head, rows):
    return (
        '<div class="md-typeset__scrollwrap"><div class="md-typeset__table"><table><thead><tr>'
        + ''.join(f'<th>{cell}</th>' for cell in head)
        + '</tr></thead><tbody>'
        + ''.join('<tr>' + ''.join(f'<td>{cell}</td>' for cell in row) + '</tr>' for row in rows)
        + '</tbody></table></div></div>'
    )


def facts(items):
    if not items:
        return ''
    return '<dl class="results-facts">' + ''.join(f'<dt>{label}</dt><dd>{value}</dd>' for label, value in items) + '</dl>'


def link(target, text):
    return f'<a href="{esc(quote(target))}">{text}</a>'


def round_text(year):
    return 'دورهٔ ' + fa(int(year) - NATIONAL_FIRST_YEAR)


def medal_counts(counts):
    return '<span class="results-counts">' + ''.join(
        f'<span class="results-count" title="{MEDAL_TEXTS[index].split(" ", 1)[1]}">'
        f'{MEDALS[index]} <strong>{fa(count)}</strong></span>'
        for index, count in enumerate(counts)) + '</span>'


def people_table(people, root):
    return table(['مدال', 'نام'], [
        [MEDAL_TEXTS[medal] if medal != -1 else '', link(f'{root}person/{slug(name)}/', esc(name))]
        for name, medal in people])


def field_value(field, value, name):
    if field in LIST_FIELDS:
        base = LIST_FIELDS[field]
        return '<span class="results-links">' + ''.join(
            outer_link(base + quote(item, safe='') if base else item, link_text(field, item, index, name),
                       'rtl' if field in NAMED_LINK_FIELDS else 'ltr')
            for index, item in enumerate(value)) + '</span>'
    if field == 'linkedin' and re.fullmatch(r'https?://\S+', value, re.I):
        return outer_link(value, short_url(value))
    return esc(fa(value))


def link_text(field, item, index, name):
    # a Quera handle is an opaque id, so the link shows the person's name instead
    if field in NAMED_LINK_FIELDS:
        return name + (fa(f' ({index + 1})') if index else '')
    return item if LIST_FIELDS[field] else short_url(item)


def short_url(url):
    return re.sub(r'^https?://(www\.)?', '', url, flags=re.I).rstrip('/')


def outer_link(url, text, direction='ltr'):
    if not re.fullmatch(r'https?://\S+', url, re.I):
        return f'<span dir="{direction}">{esc(text)}</span>'
    return f'<a href="{esc(url)}" target="_blank" rel="noopener" dir="{direction}">{esc(text)}</a>'


def page(title, body):
    return f'---\ntitle: {json.dumps(title, ensure_ascii=False)}\ntemplate: results.html\n---\n\n<div id="results-app">{body}</div>\n'


def years_html(records, competition):
    years = sorted(records.ioi if competition == 'ioi' else records.national, reverse=True)
    return '<div class="results-years">' + ''.join(
        f'<a class="md-button" href="{competition}/{year}/">{fa(year)}'
        + (f' <small>{round_text(year)}</small>' if competition == 'national' else '') + '</a>'
        for year in years) + '</div>'


TAB_IDS = ['search', 'national', 'ioi']


def index_page(records):
    tabs = [('جستجو', SEARCH_FORM), ('ملی', years_html(records, 'national')), ('جهانی', years_html(records, 'ioi'))]
    count = range(1, len(tabs) + 1)
    body = (
        f'<div class="tabbed-set tabbed-alternate" data-tabs="1:{len(tabs)}">'
        + ''.join(f'<input id="{TAB_IDS[index - 1]}" name="__tabbed_1" type="radio"{" checked" if index == 1 else ""}>' for index in count)
        + '<div class="tabbed-labels">'
        + ''.join(f'<label for="{TAB_IDS[index - 1]}">{tabs[index - 1][0]}</label>' for index in count)
        + '</div><div class="tabbed-content">'
        + ''.join(f'<div class="tabbed-block">{content}</div>' for _, content in tabs) + '</div></div>')
    return (
        '---\ntitle: نتایج المپیاد\ntemplate: results.html\n---\n\n'
        '# نتایج المپیاد کامپیوتر ایران\n\n'
        f'<div id="results-app">{body}</div>\n'
    )


def back_link(tab, text):
    return f'<p><a href="../../#{tab}">{text}</a></p>'


def national_page(records, year):
    data = records.national[year]
    title = f'نتایج INOI ملی {fa(year)} ({round_text(year)})'
    return page(title, (
        f'<h1>{title}</h1>'
        f'<p class="results-summary"><strong>مدال‌ها:</strong> {medal_counts(data["counts"])}</p>'
        + people_table(data['people'], '../../') + back_link('national', 'بازگشت به سال‌ها')))


def ioi_page(records, year):
    data = records.ioi[year]
    title = f'نتایج IOI بین‌المللی {fa(year)}'
    items = []
    if data.get('host'):
        code = COUNTRY_CODES.get(normalize(data['host']))
        flag = ''.join(chr(0x1f1e6 + ord(letter) - 65) for letter in code) if code else '🌍'
        items.append(('میزبان', f'{flag} <span dir="ltr">{esc(data["host"])}</span>'))
    if data.get('count'):
        items.append(('کشورها', fa(data['count'])))
    if data.get('medal_rank', 0) > 0:
        items += [('مدال‌ها', medal_counts(data['counts'])),
                  ('رتبهٔ مدال', fa(data['medal_rank'])), ('رتبهٔ امتیاز', fa(data['score_rank']))]
    if data.get('note'):
        items.append(('یادداشت', esc(fa(data['note']))))
    return page(title, f'<h1>{title}</h1>' + people_table(data['people'], '../../') + facts(items)
                + back_link('ioi', 'بازگشت به سال‌ها'))


def person_page(records, name):
    data = records.people[name]
    rows = []
    for medal in data['national']:
        rank = records.national_rank(medal)
        rows.append([link(f'../../national/{medal[0]}/', fa(medal[0])) + f' ({round_text(medal[0])})',
                     'INOI', MEDAL_TEXTS[medal[1]] if medal[1] != -1 else '', '' if rank is None else fa(rank)])
    for year, medal in data['ioi']:
        rows.append([link(f'../../ioi/{year}/', fa(year)), 'IOI', MEDAL_TEXTS[medal], ''])
    for year, medal, title, rank in data['extra_medals']:
        rows.append([fa(year), esc(title), MEDAL_TEXTS[medal], fa(rank)])
    ranked = any(row[3] for row in rows)
    if not ranked:
        rows = [row[:3] for row in rows]
    extra = records.extra(name)
    body = f'<h1>{esc(name)}</h1>'
    if rows:
        body += '<h2>نتایج</h2>' + table(['سال', 'مسابقه', 'مدال'] + (['رتبه'] if ranked else []), rows)
    for title, fields in SECTIONS:
        items = [(EXTRA_FIELDS[field], field_value(field, extra[field], name)) for field in fields if extra[field]]
        if items:
            body += f'<h2>{title}</h2>' + facts(items)
    body += (
        f'<p><a class="md-button" href="../../edit/?name={esc(quote(name))}" data-results-profile '
        f'data-extra="{esc(json.dumps(extra, ensure_ascii=False))}" '
        f'data-medals="{esc(json.dumps([[year, medal, title] + ([rank] if rank else []) for year, medal, title, rank in data["extra_medals"]], ensure_ascii=False))}">ویرایش اطلاعات</a></p>'
        + back_link('search', 'جستجوی فرد دیگر'))
    return page(name, body)


DATA_FILES = {
    'national': 'national_records.csv',
    'ioi': 'ioi_records.csv',
    'history': 'ioi_history.csv',
    'extra': 'person_extra.csv',
    'medals': 'extra_medals.csv',
}


def init(parser):
    parser.add_argument('-s', '--source', default='data/results')
    parser.add_argument('-d', '--destination', default='docs/results')
    parser.set_defaults(func=main)


def main(args):
    records = Records({key: (Path(args.source) / name).read_text(encoding='utf-8') for key, name in DATA_FILES.items()})

    names = sorted(records.people)
    slugs = {slug(name) for name in names}
    if len(slugs) != len(names) or any('/' in name for name in names):
        raise SystemExit('person names do not map to unique page addresses')

    root = Path(args.destination)
    shutil.rmtree(root, ignore_errors=True)
    pages = {'index.md': index_page(records), 'names.json': json.dumps(names, ensure_ascii=False)}
    pages['edit.md'] = page('ویرایش اطلاعات', '<div data-results-edit-page><h1>ویرایش اطلاعات</h1></div>')
    for year in records.national:
        pages[f'national/{year}.md'] = national_page(records, year)
    for year in records.ioi:
        pages[f'ioi/{year}.md'] = ioi_page(records, year)
    for name in names:
        pages[f'person/{slug(name)}.md'] = person_page(records, name)
    for path, content in pages.items():
        (root / path).parent.mkdir(parents=True, exist_ok=True)
        (root / path).write_text(content, encoding='utf-8')
