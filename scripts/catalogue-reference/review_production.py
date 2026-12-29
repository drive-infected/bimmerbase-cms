"""Reconcile evidence about production without changing catalogue rows or calling a CMS."""
import re
from collections import Counter, defaultdict

from ingest import HERE, read, require, save, unique_index

REVIEW = HERE / 'release'
STAGES = ('recall', 'registry', 'vehicle', 'offer', 'range_dates',
          'other', 'technical', 'scope')


def neighbour(row, catalogue):
    """Review hint only. Never copy a field from the other code."""
    key = row['key']
    if row['evidence'] != 'I' or not key[-2].isdigit():
        return ''
    fields = ('series', 'model', 'body', 'market', 'drive', 'doors', 'steering')
    delta = -1 if row['gear_group'] == 'AUT' else 1
    other = catalogue.get(key[:-2] + str((int(key[-2]) + delta) % 10) + key[-1])
    if not other or other['evidence'] == 'I':
        return ''
    if {row['gear_group'], other['gear_group']} != {'AUT', 'MECH'}:
        return ''
    if all(row[k] and row[k] == other[k] for k in fields):
        return other['key']
    return ''


def stage(row, recalls, registry, vehicle, offers):
    if row['status'] == 'scope':
        return 'scope'
    if recalls:
        return 'recall'
    if registry:
        return 'registry'
    if vehicle:
        return 'vehicle'
    if offers:
        return 'offer'
    if row['evidence'] == 'I':
        return 'technical'
    if row['first'] and row['last'] and row['allocated']:
        return 'range_dates'
    return 'other'


def check_dates(value):
    for period in value.split():
        span = period.split('/')
        require(len(span) == 2 and span[0] <= span[1], value)
        for month in span:
            require(re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', month), month)


def review():
    catalogue = unique_index(
        [r for f in sorted((HERE/'catalogue').glob('*.csv')) for r in read(f)],
        lambda r: r['key'])
    sources = unique_index(read(HERE/'sources.csv'), lambda r: r['id'])
    index = defaultdict(lambda: defaultdict(set))
    quarantine = {(r['source'], r['token']) for r in read(REVIEW/'quarantine.csv')}
    for source, token in quarantine:
        require(source in sources and re.fullmatch('[A-Z0-9]{4}', token), token)
    for r in read(REVIEW/'programmes.csv'):
        require(r['source'] in sources and 'key' not in r, r)
        check_dates(r['as_of'] + '/' + r['as_of'])
    for table in ('recalls', 'offers', 'registry', 'cases'):
        evidence = read(REVIEW/(table + '.csv'))
        unique_index(evidence, lambda r: tuple(r.values()))
        for r in evidence:
            refs = (r['sources'] if table == 'cases' else r['source']).split()
            require(refs and set(refs) <= sources.keys(), r)
            keys = (r['keys'] if table == 'registry' else r['key']).split()
            require(keys and len(keys) == len(set(keys)) and set(keys) <= catalogue.keys(), r)
            if table == 'registry':
                require(int(r['reported_units']) > 0, r)
                check_dates(r['reported_months'])
                require(len({(k[:3], catalogue[k]['model']) for k in keys}) == 1, r)
            if table == 'recalls':
                require(re.fullmatch('[A-Z0-9]{7}', r['prefix'])
                        and r['prefix'][3:] == r['key'][4:], r)
            if table == 'offers' and r['edition']:
                check_dates(r['edition'] + '/' + r['edition'])
            if table == 'cases':
                require(r['grade'] in ('A','B','C','D','E'), r)
            for k in keys:
                if table in ('offers','recalls'):
                    require((r['source'], k[4:]) not in quarantine, r)
                data = index[k]
                data[table].update(refs)
                if table == 'offers':
                    data['sa'].update(r['sa_suffix'].split())
                if table == 'cases':
                    data['checks'].add(r['field'] + '=' + r['grade'])
                    if r['field'] == 'code_link' and r['grade'] in ('A','B'):
                        data['vehicle'].update(refs)

    resolutions = unique_index(read(REVIEW/'resolutions.csv'), lambda r: r['key'])
    for k, item in resolutions.items():
        require(k in catalogue and catalogue[k]['status'] == 'conflict', k)
        require(item['approval_field'] in ('market', 'model_market'), item)
        require(not item['commercial_model'] or item['approval_field'] == 'model_market'
                or item['commercial_model'] == catalogue[k]['model'], item)
        grades = {g for g in index[k]['checks'] if g.startswith(item['approval_field'] + '=')}
        require(grades in ({item['approval_field']+'=B'}, {item['approval_field']+'=A'}), item)
    result = []
    for k, row in sorted(catalogue.items()):
        evidence = index[k]
        category = stage(row, evidence['recalls'], evidence['registry'],
                         evidence['vehicle'], evidence['offers'])
        change = resolutions.get(k, {})
        result.append(dict(key=k, series=row['series'], model_v1=row['model'],
                           reviewed_name=change.get('commercial_model', ''),
                           reviewed_sales_market=change.get('sales_market', ''),
                           evidence_stage=category, baseline=row['status'],
                           check_next_to=neighbour(row, catalogue),
                           **{name: ' '.join(sorted(evidence[name])) for name in
                              ('recalls', 'registry', 'offers', 'sa', 'checks', 'cases')}))
    return result


def main():
    rows = review()
    summary = []
    for group in sorted({r['key'][:3] for r in rows}) + ['TOTAL']:
        batch = [r for r in rows if group == 'TOTAL' or r['key'][:3] == group]
        states = Counter(r['evidence_stage'] for r in batch)
        require(set(states) <= set(STAGES), group)
        summary.append(dict(group=group, total=len(batch), **{s:states[s] for s in STAGES},
                            neighbours=sum(bool(r['check_next_to']) for r in batch),
                            baseline_conflicts=sum(r['baseline']=='conflict' for r in batch)))
    save(REVIEW/'matrix.csv', rows)
    save(REVIEW/'summary.csv', summary)
    print(summary[-1])


if __name__ == '__main__':
    main()
