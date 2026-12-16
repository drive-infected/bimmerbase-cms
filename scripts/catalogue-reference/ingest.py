"""Normalize source observations into per-code research rows. No CMS access."""
import csv
import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path
from urllib.parse import parse_qs, urlparse, urldefrag

HERE = Path(__file__).resolve().parent
AUDIT = HERE.parent/'catalogue-audit'


def read(path):
    with path.open(encoding='utf8', newline='') as f:
        return list(csv.DictReader(f))


def save(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('w', encoding='utf8', newline='') as f:
        out = csv.DictWriter(f, rows[0].keys(), lineterminator='\n')
        out.writeheader()
        out.writerows(rows)


def require(ok, detail):
    if not ok:
        raise ValueError(str(detail))


def lines(path):
    with path.open(encoding='utf8') as file:
        for line in file:
            yield json.loads(line)


def quantity(text):
    if not text:
        return 0
    require(re.fullmatch(r"\d{1,3}([,. '’]\d{3})*|\d+", text), text)
    return int(re.sub(r'\D','',text))


def lookup(url):
    q = parse_qs(urlparse(url).query)
    return q['series'][0], q['model'][0]


def read_allocations(paths, groups):
    # Different language mirrors use different thousands separators.
    evidence = defaultdict(lambda: defaultdict(list))
    headers = defaultdict(set)
    raw = [row for p in paths for row in lines(p)]
    for u, h, line in raw:
        if h:
            headers[lookup(u), len(h.split('|'))].add(h)
    for u, h, line in raw:
        group, model = lookup(u)
        g = {'Z3':'E36','Z1':'E30','114':'E20'}.get(group, group.removesuffix('N'))
        if g not in groups:
            continue
        cells = [v.strip() for v in line.split('|')]
        # Only repair a lost header if the same series, model and layout agree.
        if not h:
            alternatives = headers[(group,model),len(cells)]
            if len(alternatives) != 1:
                continue
            h = next(iter(alternatives))
        years = list(map(int,re.findall(r'\b(?:19|20)\d\d\b',h)))
        if not years or len(years)+7 != len(cells):
            continue
        code, body, market, motor, steering, trans = cells[:6]
        if not re.fullmatch('[0-9A-Z]{4}',code) or steering not in ('LHD','RHD'):
            continue
        try:
            numbers = list(map(quantity,cells[6:]))
        except ValueError:
            continue
        if sum(numbers[:-1]) != numbers[-1] or not numbers[-1]:
            continue
        positive = [y for y,n in zip(years,numbers) if n]
        record = (group,model,body,market,motor,steering,trans,
                  min(positive),max(positive),numbers[-1])
        evidence[g,code][record].append(u)
    return evidence


def read_parts(path):
    parts = defaultdict(lambda: defaultdict(list))
    for r in read(AUDIT/'early-candidates.csv'):
        parts[r['group'],r['code']][r['label'],'',r['engine_raw'],r['transmission'],r['market']].extend(r['sources'].split())
    for group,model,body,motor,gear,market,code,url in lines(path):
        group = {'Z3':'E36'}.get(group,group)
        parts[group,code][model,body,motor,gear,market].append(url)
    return parts


def prefer(urls):
    return min(urls,key=lambda u: ('&type=' in u,'/en/' not in u,'/enUS/' not in u,len(u),u))


class Registry:
    def __init__(self):
        self.old = {s['id']:s for s in read(AUDIT/'sources.csv')}
        self.more = {}

    def add(self,url,origin,purpose):
        if url in self.old:
            return url
        url = urldefrag(url).url
        require(url.startswith('https://'),url)
        key = 'src-'+hashlib.sha256(url.encode()).hexdigest()[:12]
        if key not in self.old:
            self.more.setdefault(key,dict(id=key,origin=origin,scope=purpose,checked='2026-12-16',url=url))
        return key


def unique_index(records,key):
    result = {}
    for r in records:
        k = key(r)
        require(k not in result,('duplicate', k))
        result[k] = r
    return result


def collect(folder,registry):
    archive = unique_index(lines(folder/'de-obs.jsonl'),lambda r:(r[0][:3],r[2]))
    types = unique_index(lines(folder/'ista.jsonl'),lambda r:(r[2],r[0]))
    pages = {s['archive_label']:k for k,s in registry.old.items()
             if s['archive_label'] and 'bimmerarchiv.de/' in s['url']}
    groups = {r['group'] for r in read(AUDIT/'crosscheck.csv')} - {'TOTAL'}
    parts = read_parts(folder/'xref.jsonl')
    vin = read_allocations([folder/p for p in ('ro.jsonl','rn.jsonl','rx.jsonl')],groups)
    output = []
    keys = archive.keys() | types.keys() | parts.keys() | vin.keys()
    for g,c in sorted(keys):
        key = g,c
        require(g in groups and re.fullmatch('[0-9A-Z]{4}',c),key)
        d = archive.get(key,['']*10)
        i = types.get(key,['']*13)
        page = '-'.join(str(1+int(v)) for v in i[12].split('-')) if i[12] else ''
        start,end = d[1].split(' - ') if d[1] not in ('','- - -') else ('','')
        r = dict(group=g,code=c,archive=pages.get(d[0],''),ista_page=page,
                 archive_model=d[3],ista_model=i[3].strip(),archive_engine=d[5],
                 kw=d[6][:-2] if d[6] and d[6]!='0kW' else '',first=start,last=end,
                 body=d[4],ista_body=i[4],market=d[9],ista_market=i[7],
                 drive=d[7],ista_drive=i[9],steer=d[8],ista_steer=i[8],
                 doors=i[10],ista_trans=i[11])
        if key in vin:
            require(len(vin[key])==1,('inconsistent allocations',key))
            fact,urls = next(iter(vin[key].items()))
            ref = registry.add(prefer(urls),'etk','RealOEM · VIN '+fact[0]+' '+fact[1])
        else:
            fact,ref = ['']*10,''
        r.update(dict(zip('vin_group vin_model vin_body vin_market vin_engine vin_steer vin_trans vin_from vin_to vin_count'.split(),fact,strict=True)),vin_source=ref)
        if key in parts:
            variants = parts[key]
            require(len({(v[0],*v[2:]) for v in variants})==1,('parts conflict',key))
            item = min(variants,key=lambda v:(not v[1],v[1]!='Sedan',v))
            source = registry.add(prefer(variants[item]),'etk','RealOEM · применяемость '+g)
        else:
            item,source = ['']*5,''
        r.update(dict(zip('parts_model parts_body parts_engine parts_trans parts_market'.split(),item,strict=True)),parts_source=source)
        output.append(r)
    return output


if __name__=='__main__':
    import sys
    reg = Registry()
    records = collect(Path(sys.argv[1]),reg)
    for g in sorted({r['group']for r in records}):
        save(HERE/'observations'/(g+'.csv'),[r for r in records if r['group']==g])
    save(HERE/'etk-sources.csv',sorted(reg.more.values(),key=lambda r:r['id']))
    print(len(records),'research keys')
