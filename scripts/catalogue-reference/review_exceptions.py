"""Reproduce the two review queues. No catalogue writes or production inference."""
from collections import Counter
from ingest import HERE, read, require, save, unique_index
from review_production import REVIEW, review

FIELDS = ('series', 'model', 'body', 'market', 'drive', 'doors', 'steering')
RAW = ('archive_model','ista_model','vin_model','market','ista_market','vin_market',
       'steer','ista_steer','vin_steer','ista_trans','vin_trans','parts_engine')
SPECIAL = {
    'E12/DF38':'Проверить 518 I по прайсу для правого руля.',
    'E12/DF48':'Сохранить 518 E буквально. Нужна расшифровка по документу BMW.',
    'E23/FD71':'Проверить 725 без добавления i и без переноса с E38.',
    'E23/6689':'732 I и 733i. Найти японскую спецификацию с кодом и объёмом.',
    'E28/4099':'518 и 518i. Проверить систему питания японской версии.',
    'E30/1384':'Расходятся и регион, и руль. Нужна заводская запись с рынком и стороной руля.',
    'E30/1394':'MECH и Auto. Нужна запись комплектации с указанием КПП.',
    'E30/1411':'RL и LHD. Проверить по заводской комплектации, без вывода по последней цифре.',
    'E30/1569':'325I и 325e. Проверить по японской омологации двигателя.',
}


def adjacent(r, rows, obs):
    k = r['key']
    require(r['gear_group'] in ('MECH','AUT') and k[-2].isdigit(), k)
    delta = 1 if r['gear_group']=='MECH' else -1
    other = k[:-2] + str((int(k[-2])+delta)%10) + k[-1]
    if other not in rows:
        return '', 'absent', ''
    b = rows[other]
    diff = [f for f in FIELDS if not r[f] or r[f]!=b[f]]
    if b['gear_group'] != ('AUT' if delta==1 else 'MECH'):
        diff.append('gear_group')
    if diff == ['model'] and obs[k]['ista_model'] and obs[k]['ista_model']==obs[other]['ista_model']:
        return other, 'ista_alias', 'model'
    if diff:
        return other, 'mismatch', ' '.join(diff)
    require(b['evidence']=='I', k)
    return other, 'both_technical', ''


def conflict(k,r):
    if k in SPECIAL:
        return 'open', SPECIAL[k]
    if k.endswith('/EA81'):
        return 'identity', 'Раздельные ключи. Для одиночного EA81 требовать индекс.'
    if k=='E26/5991':
        return 'model_engine', 'M88 у M1. Не заменять обозначение запчастей и не выводить компоновку по нему.'
    if k.startswith('E12/47'):
        return 'designation', 'M535i для показа после редакционной проверки. Сохранить 535i для поиска.'
    if k.startswith('E36/'):
        return 'coding_region', 'ЮАР в ZCS. Нужен документ о поставке. Метка CKD не доказывает стадию сборки.'
    require('market' in r['review'], k)
    return 'open', 'Сверить код и название по местному каталогу ' + {'JAP':'Японии','ZA':'ЮАР'}[r['vin_market']]+'.'


def queues():
    rows = unique_index([r for p in (HERE/'catalogue').glob('*.csv') for r in read(p)],lambda r:r['key'])
    obs = unique_index([r for p in (HERE/'observations').glob('*.csv') for r in read(p)],lambda r:r['group']+'/'+r['code'])
    coding = unique_index(read(REVIEW/'coding.csv'),lambda r:r['key'])
    resolved = {r['key'] for r in read(REVIEW/'resolutions.csv')}
    technical, conflicts = [], []
    for m in review():
        k=m['key']
        r,o=rows[k],obs[k]
        z=coding.get(k)
        if z:
            require(z['steer']==o['ista_steer'] and z['region']==('ZAF' if k.startswith('E36/') and r['status']=='conflict' else r['market']),k)
            require(z['model']=={'540i Protection':'540i','528iP':'528i'}.get(r['model'],r['model']), k)
            require('src-918bc36f274b' in m['cases'].split(), k)
        if r['evidence']=='I' and not m['check_next_to']:
            other,reason,diff=adjacent(r,rows,obs)
            action='Проверить поставку по коду и рынку.' if z else 'Найти независимый документ с кодом.'
            context=''
            if k.startswith('E60/N') and r['model'].endswith('Li'):
                action='BMW описывает Китай. Нужна связь конкретного EUR-кода с рынком.'
                context='src-fb43f3cce94f'
            if k.startswith('E39/') and r['model']=='518i':
                action='Проверить 518i именно E39 по программе выпуска. Не переносить данные E34.'
            if k=='E84/VP21':
                action='Проверить xDrive18d для VP11 и VP21 по омологации. В ETK различается КПП.'
                context=m['cases']
            if reason=='ista_alias':
                action='Сверить имя ISTA с соседним ключом. Не переносить тираж.'
            if r['status']=='scope':
                action='Classic без принятой модели. Уточнить границы охвата.'
            technical.append(dict(key=k,ista_model=o['ista_model'],page=o['ista_page'],region=r['market'],
                gear=r['gear_group'],candidate=other,reason=reason,differences=diff,
                gm=z['gm'] if z else '',context=context,next_check=action))
        if r['status']=='conflict' and k not in resolved:
            item=dict(key=k,review=r['review'],**{f:o[f] for f in RAW})
            field,action=conflict(k,item)
            if field!='open':
                require(field+'=' in m['checks'], k)
            refs=[o[f] for f in ('archive','vin_source','parts_source') if o[f]]
            if o['ista_page']:
                refs.append('src-313c2a4334a9')
            conflicts.append(dict(**item,field=field,next_check=action,
                                  sources=' '.join(sorted(set(refs+m['cases'].split())))))
    require(set(coding)<={r['key'] for r in technical+conflicts}, 'orphan coding')
    return technical,conflicts


if __name__=='__main__':
    tech,issues=queues()
    save(REVIEW/'unpaired.csv',tech)
    save(REVIEW/'disputes.csv',issues)
    print(Counter(r['reason'] for r in tech),Counter(r['field'] for r in issues))
