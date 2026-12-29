"""Create the public review tables from the committed, normalized source observations."""
from collections import Counter
from urllib.parse import urldefrag
from ingest import AUDIT, HERE, read, save, require, unique_index


def report():
    src = {}
    def register(key, origin, url, caption, when):
        raw=urldefrag(url).url
        if key in src:
            require(src[key]['url']==raw,key)
            return
        src[key]=dict(id=key,origin=origin,url=raw,first_review=when,description=caption)
    for row in read(AUDIT/'sources.csv'):
        register(row['id'],row['origin'],row['url'],row['scope'],row['reviewed'])
    for row in read(HERE/'etk-sources.csv'):
        register(row['id'],'etk',row['url'],row['scope'],row['checked'])
    classic=read(HERE/'classic.csv')
    for row in classic:
        register(row['src'],'bmw',row['url'],row['card'],'2026-12-16')
    others={'ea81':'etk','m1cat':'etk','ea81c':'ajdepla','turbolayout':'museumofeveryth.ing',
            'turboaxle':'automobile-catalog','m1layout':'bmwcarmodels.ee'}
    for row in read(HERE/'research.csv'):
        register(row['source'],others.get(row['key'],'bmw'),row['url'],row['key'],'2026-12-16')
    for row in read(HERE/'release'/'documents.csv'):
        register(row['id'],row['origin'],row['url'],row['description'],row['first_review'])
    save(HERE/'sources.csv',[src[key] for key in sorted(src)])

    old={(r['group'],r['code'])for r in read(AUDIT/'early-candidates.csv')}
    rows=[r for f in sorted((HERE/'catalogue').glob('*.csv')) for r in read(f)]
    new=[r for r in rows if 'A' not in r['evidence'] and 'I' not in r['evidence']
         and tuple(r['key'].split('/')) not in old]
    save(HERE/'additions.csv',new)
    save(HERE/'conflicts.csv',[r for r in rows if r['status']=='conflict'])
    cards=unique_index(classic,lambda r:r['src'])
    # A match is a lead only, deliberately no backfill from broad model data.
    models=read(HERE/'models.csv')
    issues=[]
    for m in models:
        label=m['model']
        if not m['classic_refs'] and m['types']!=m['only_ista']:
            continue
        codes=[r for r in rows if r['series']==m['series'] and r['key'].startswith(m['group']+'/')
               and r['model'].casefold()==label.casefold()]
        values=sorted({int(r['power_ps']) for r in codes if r['power_ps']})
        nominal=sorted({int(cards[k]['rated_hp_as_listed']) for k in m['classic_refs'].split()
                        if cards[k]['rated_hp_as_listed']})
        reason=''
        if m['types']=='0':
            reason='no_code_match'
        elif m['types']==m['only_ista']:
            reason='type_list_only'
        elif values and nominal and any(all(abs(v-n)>1 for n in nominal)for v in values):
            reason='check_output_scope'
        if reason:
            issues.append(dict(group=m['group'],model=label,reason=reason,
                               type_ps=' '.join(map(str,values)),classic_hp=' '.join(map(str,nominal)),
                               refs=m['classic_refs']))
    save(HERE/'model-review.csv',issues)

    coverage=read(HERE/'coverage.csv')
    title=['# Перечень по сериям и индексам разработки','',
           'Столбец «Коды» ведёт к сводной таблице индекса, последний столбец — к исходным наблюдениям. Для E30 и E36 таблица общая, строки разделяет поле series. Прочерк означает отсутствие сведений.','',
           '| Серия | Поколение | Индекс | Коды | Только ISTA | Месяцы | Диапазоны VIN | Мощность | Источники |',
           '|---|---|---|---:|---:|---:|---:|---:|---|']
    generations={(r['series'],r['group']):r for r in read(HERE/'generation.csv')}
    for x in coverage:
        s,g=x['series'],x['group']
        number=generations[s,g]['ordinal'] or '—'
        title.append(f"| {s} | {number} | {g} | [{x['types']}](catalogue/{g}.csv) | {x['only_ista']} | {x['first']} | {x['allocated']} | {x['power_ps']} | [Открыть](observations/{g}.csv) |")
    totals=[sum(int(x[k]) for x in coverage) for k in ['types','only_ista','first','allocated','power_ps']]
    title.append('| **Всего** | | | '+' | '.join(map(str,totals))+' | |')
    (HERE/'index.md').write_text('\n'.join(title)+'\n',encoding='utf8')
    print(len(src),'unique URLs,',len(new),'new research keys,',Counter(r['reason']for r in issues))


if __name__=='__main__':
    report()
