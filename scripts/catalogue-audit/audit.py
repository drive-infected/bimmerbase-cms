"""Read-only checks. No CMS, credentials or network needed. Python 3.10+."""
import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urldefrag

HERE = Path(__file__).resolve().parent
TRANSLATE = {
    4: {'Limousine': 'Sedan', 'Cabriolet': 'Convertible', 'Coupé': 'Coupe',
        'Hatch Coupé': 'Hatch Coupe', 'Sports Activity Coupé': 'Sports Activity Coupe'},
    7: {'Heckantrieb': 'Rear-Wheel Drive', 'Allrad': 'All Wheel-Drive'},
    8: {'links': 'left', 'rechts': 'right'},
    9: {'Brasilien': 'Brasil', 'Europa': 'Europe', 'Indonesien': 'Indonesia',
        'Mexiko': 'Mexico', 'Philippinen': 'Philippines', 'Russland': 'Russia',
        'Südafrika': 'South Africa', 'Ägypten': 'Egypt'},
}
DRIVE = {'Heckantrieb': 'RWD', 'Allrad': 'AWD'}
STEERING = {'links': 'LHD', 'rechts': 'RHD'}
MONTH = r'\d{4}-(?:0[1-9]|1[0-2])'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def rows(filename):
    with (HERE / filename).open(encoding='utf8', newline='') as file:
        return list(csv.DictReader(file))


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def registry():
    sources = rows('sources.csv')
    ids = set()
    for s in sources:
        url = s['url']
        require(s['id'] == 'src-' + digest(url)[:12] and s['id'] not in ids, url)
        require(url.startswith('https://') and s['origin'] and s['reviewed'], url)
        require(s['access'] in {'table','empty','indexed','asset','read','check','redirect'}, url)
        if s['archive_label']:
            require(s['origin'] == 'bimmerarchiv' and int(s['rows']) >= 0, url)
        ids.add(s['id'])
    for c in rows('early-candidates.csv'):
        require(c['sources'] and set(c['sources'].split()) <= ids, c['code'])
    for f in rows('files.csv'):
        require(re.fullmatch('[0-9a-f]{64}', f['sha256']), f['file'])
    return sources


def load_archive(path, sources, host):
    pages = {s['archive_label']: int(s['rows']) for s in sources
             if host in s['url'] and s['archive_label']}
    records, seen = {}, Counter()
    for line in path.read_text(encoding='utf8').splitlines():
        r = json.loads(line)
        require(isinstance(r, list) and len(r) == 10, 'Column count')
        page, dates, code, model, body, engine, power, drive, steering, market = r
        require(page in pages and re.fullmatch('[0-9A-Z]{4}', code), r)
        require(code not in records, 'Duplicate or reused type — review ' + code)
        require(all([model, body, engine, drive, steering, market]), code)
        require(re.fullmatch(r'\d+kW', power), code)
        if dates not in ('', '- - -'):
            require(re.fullmatch(f'{MONTH} - {MONTH}', dates) and dates[:7] <= dates[-7:], code)
        seen[page] += 1
        records[code] = r
    for page, expected in pages.items():
        require(seen[page] == expected, f'{page} changed: {expected} -> {seen[page]}')
    return records


def summarize(data):
    return dict(
        codes=len(data), labels=len({r[3].casefold() for r in data}),
        label_pairs=len({(r[0][:3], r[3].casefold()) for r in data}),
        engine_tokens=len({r[5] for r in data}), bodies=len({r[4] for r in data}),
        markets=len({r[9] for r in data}), RWD=sum(r[7] == 'Heckantrieb' for r in data),
        AWD=sum(r[7] == 'Allrad' for r in data), LHD=sum(r[8] == 'links' for r in data),
        RHD=sum(r[8] == 'rechts' for r in data),
        missing_period=sum(r[1] in ('', '- - -') for r in data),
        missing_kw=sum(int(r[6][:-2]) == 0 for r in data),
        missing_both=sum(r[1] in ('','- - -') and int(r[6][:-2]) == 0 for r in data))


def compare(sources, old, de, en):
    raw = json.loads(old.read_text(encoding='utf8'))
    legacy = {r['code']: (k.upper(),r) for k,items in raw.items() for r in items}
    require(len(legacy) == sum(map(len, raw.values())), 'Duplicate in legacy input')
    german = load_archive(de, sources, 'bimmerarchiv.de')
    english = load_archive(en, sources, 'bimmerarchive.org')
    require(legacy.keys() == german.keys() == english.keys(), 'Type sets differ')
    diff = Counter()
    for c, row in german.items():
        page, dates, code, model, body, engine, power, drive, steering, market = row
        translated = [TRANSLATE.get(i, {}).get(v, v) for i, v in enumerate(row)]
        require(translated == english[c], 'Locale mismatch ' + c)
        group, record = legacy[c]
        require(group == page[:3], 'Unexpected group ' + c)
        start, end = (None, None) if dates in ('','- - -') else dates.split(' - ')
        expected = dict(model=model, engine_index=engine, market_raw=market, body_raw=body,
                        power=power, drivetrain=DRIVE[drive], steering=STEERING[steering],
                        production_start=start, production_end=end)
        for field, target in expected.items():
            actual = record[field]
            if field.startswith('production_') and actual:
                actual = actual[:7]
            if actual != target:
                diff[field] += 1
    groups = {s['archive_label'][:3] for s in sources if s['archive_label']}
    require(groups == {x.upper() for x in raw}, 'Group coverage changed')
    for c in rows('early-candidates.csv'):
        require((c['code'] in german) == (c['state']=='overlap'), c['code'])
        if c['code'] in german:
            require(german[c['code']][0][:3] == c['group'], c['code'])
    return dict(legacy_sha256=hashlib.sha256(old.read_bytes()).hexdigest(),
                old_differences=dict(diff), totals=summarize(german.values()),
                groups={k:summarize([r for r in german.values() if r[0][:3]==k])
                        for k in sorted(groups)},
                page_hashes={page:digest(json.dumps(sorted(r for r in german.values()
                    if r[0]==page),ensure_ascii=False)) for page in sorted({r[0] for r in german.values()})})


def check_report(report, sources):
    require(report['legacy_sha256']==next(x['sha256'] for x in rows('files.csv')
                                         if x['file']=='all-model-codes-v2.json'), 'Wrong input')
    groups = report['groups']
    for group, counts in groups.items():
        for host in ('bimmerarchiv.de','bimmerarchive.org'):
            require(sum(int(s['rows']) for s in sources if host in s['url'] and
                        s['archive_label'].startswith(group)) == counts['codes'], group)
        for left,right in [('RWD','AWD'), ('LHD','RHD')]:
            require(counts[left]+counts[right] == counts['codes'], group)
    for key in ['codes','RWD','AWD','LHD','RHD','missing_period','missing_kw','missing_both','label_pairs']:
        require(sum(c[key] for c in groups.values()) == report['totals'][key], key)
    require(set(report['page_hashes']) == {s['archive_label'] for s in sources
            if s['access']=='table' and 'bimmerarchiv.de' in s['url']}, 'Page coverage')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--compare', nargs=3, type=Path, metavar=('OLD','DE','EN'))
    parser.add_argument('--fixture', type=Path, help='JSON output of dt65-v3/run.mjs')
    args = parser.parse_args()
    sources = registry()
    saved = json.loads((HERE/'coverage.json').read_text(encoding='utf8'))
    check_report(saved,sources)
    if args.fixture:
        pilot = json.loads(args.fixture.read_text(encoding='utf8'))['rows']['source']
        require({s['catalogue_key']:(urldefrag(s['url']).url,s['origin']) for s in pilot} ==
                {s['pilot_key']:(s['url'],s['origin']) for s in sources if s['pilot_key']},'Pilot drift')
    if args.compare:
        current = compare(sources,*args.compare)
        require(current == saved, 'Audit changed — review observations and baseline before approving')
    print('OK', dict(Counter(s['access'] for s in sources)), saved['totals'], saved['old_differences'])
