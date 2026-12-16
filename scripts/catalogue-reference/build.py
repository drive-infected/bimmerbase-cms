"""Deterministic, offline working catalogue. No external calls or publication."""
import re
from collections import Counter, defaultdict

from ingest import HERE, read, require, save, unique_index

MARKET = dict(zip('Europa USA Südafrika Thailand Russland Malaysia China Indonesien Ägypten Indien Philippinen Vietnam Mexiko Brasilien'.split(),
                  'EUR USA ZAF THA RUS MYS CHN IDN EGY IND PHL VNM MEX BRA'.split(), strict=True))
MARKET['ZA'] = 'ZAF'
BODY = {'Limousine':'LIM','Touring':'TOU','Coupé':'COU','Cabriolet':'CAB',
        'Sports Activity Vehicle':'SAV','Roadster':'ROA','Compact':'COM',
        'Sports Hatch':'SHA','Sports Activity Coupé':'SAC','Hatch Coupé':'SHA',
        'Sedan':'LIM','Coupe':'COU','Convertible':'CAB','SUV':'SAV','5 doors':'SHA'}
STEER = {'links':'LHD','rechts':'RHD','LL':'LHD','RL':'RHD'}
GEAR = {'Manual':'MECH','Auto':'AUT','MANUAL':'MECH','AUTO':'AUT'}
DRIVE = {'Heckantrieb':'RWD','Allrad':'AWD'}
SITES = {'E39/DT65':('Avtotor Kaliningrad','indirect'),
         'E30/BA91':('Munich','Z1'),
         'E26/5991':('Baur Stuttgart','M1 mechanical assembly')}
EXCEPTIONS = {'E68': 'Hydrogen 7', 'E72': 'ActiveHybrid X6','E20':'2002 turbo'}


def normalized(s):
    return re.sub(r'[ .-]','',s.casefold().replace('é','e'))


def label(r):
    g=r['group']
    raw=r['ista_model'] or r['vin_model'] or r['parts_model'] or r['archive_model']
    if g=='E90' and r['code'] in ('PK91','PK92'):
        return 'M3 CRT'
    if g in EXCEPTIONS:
        return EXCEPTIONS[g]
    if g=='E36' and raw=='Z3 M 3.2':
        return {'ROA':'M Roadster','COU':'M Coupé'}[r['ista_body']]
    if g=='E82' and raw=='M Coupe':
        return '1 Series M Coupé'
    if g=='E39' and raw=='540iP':
        return '540i Protection'
    if g=='E38' and raw=='750ixL':
        return 'L7'
    if g in ('E85','E86') and raw=='Z4 M 3.2':
        return 'Z4 M Roadster' if g=='E85' else 'Z4 M Coupé'
    if g=='E12' and raw=='535i':
        return 'M535i'
    if g=='E36' and raw in ['Z3 2.2','Z3 2.5']:
        return raw+'i'
    if g=='E31' and raw.casefold()=='850csi':
        return '850CSi'
    if g=='E31' and raw.casefold()=='840ci':
        return '840Ci'
    if raw in ('518 E','Classic'):
        return ''
    if re.fullmatch(r'\d{3} ?[IiDd]|\d{3} ?[Tt][Dd]|\d{3} ?[Ee]',raw):
        return raw.replace(' ','').lower()
    if g=='E28' and not r['ista_model']:
        return re.sub(r' (A|RL|LL|US|K)$','',raw,flags=re.I).replace(' ','').lower()
    return raw.replace('X3.2.5i','X3 2.5i').replace('sDrive 20d','sDrive20d')


def series(group, model, mapping):
    if group=='E30':
        return 'Z1' if model=='Z1' else '3'
    if group=='E36':
        return 'Z3' if model.startswith(('Z3','M Roadster','M Coupé')) else '3'
    return mapping[group]


def card_label(title):
    s=title.split(' (')[0].removeprefix('BMW ')
    if 'Series' in s or s in ('Z4','Z3 Coupé','Z4 Coupé','Z3 Roadster','Z4 Roadster','Z3 M'):
        return ''
    if s in ('M Roadster','M roadster','Z3 M Roadster'):
        return 'M Roadster'
    if s in ('M Coupé','Z3 M Coupé'):
        return 'M Coupé'
    if s.startswith(('Z4 M','Z1','Z8')):
        return s if s.startswith('Z4 M') else s.split()[0]
    return re.sub(' +',' ',re.sub(r'\b(Sedan|Touring|Convertible|Compact|Coupé|Roadster|Biodiesel)\b','',s,flags=re.I)).strip()


def transform(r,mapping,repeats):
    g,c = r['group'],r['code']
    key=g+'/'+c
    flags=[]
    def agree(name,names,translate):
        values={translate.get(r[n],r[n]) for n in names.split() if r[n]}
        if len(values)>1:
            flags.append(name)
            return ''
        return next(iter(values),'')
    model=label(r)
    branch=series(g,model,mapping)
    if c in repeats:
        flags.append('reused_code')
    if not model:
        flags.append('unresolved_label')
    observed={normalized(r[f+'_model'].replace('TOURIN','').replace('tourin',''))
              for f in ('archive','ista','vin','parts') if r[f+'_model']}
    if len(observed)>1:
        flags.append('labels')
    if 'alpina' in model.lower():
        flags.append('scope')
    if key=='E26/5991':
        flags.extend(['engine','layout_review'])
    if key in ('E23/FD71','E24/5519'):
        flags.append('historic_label')
    if g=='E31' and model=='850Ci':
        flags.append('rename')
    if key=='E20/2291':
        flags.append('alias')
    if key in ['E12/DF48','E12/DF38'] or (g=='E12' and '535i' in model):
        flags.append('historic_label')
    if key=='E30/ST99':
        flags.append('scope')
    market=agree('market','market ista_market vin_market parts_market',MARKET)
    steering=agree('steering','steer ista_steer vin_steer',STEER)
    drive=agree('drive','drive ista_drive',DRIVE)
    # Door counts in a part record do not determine body shape.
    body=agree('body','body ista_body vin_body'+(' parts_body' if r['parts_body']!='2 doors' else ''),BODY)
    gear=agree('trans','ista_trans vin_trans parts_trans',GEAR)
    if g=='E30' and 'body' in flags and r['doors']=='2' and r['ista_body']=='LIM' and r['vin_body']=='Coupe':
        flags.remove('body')
        flags.append('body_alias')
        body='LIM'
    if model in ('ActiveE','M3 CSL','M3 CRT'):
        flags.append('gear_class')
    if r['first'] and r['vin_from'] and (r['first'][:4],r['last'][:4])!=(r['vin_from'],r['vin_to']):
        flags.append('period')
    if key=='E39/DE91':
        flags.append('serial_start')
    basis=''.join(x for x,f in [('A','archive'),('I','ista_page'),('V','vin_source'),('P','parts_source')] if r[f])
    if basis=='I':
        flags.append('type_only')
    if key in SITES:
        site,scope=SITES[key]
    elif g=='E53':
        site,scope='Spartanburg','X5 E53'
    elif g=='E39' and model=='M5':
        site,scope='Dingolfing','M5 E39'
    else:
        site,scope='',''
    ps=round(int(r['kw'])/0.73549875) if r['kw'] else ''
    if model=='M3 CSL':
        ps=360
        flags.append('power_corrected')
    doors=r['doors']
    power_basis='archive_kw' if ps else ''
    if model=='M3 CSL':
        power_basis='m3'
    if key=='E20/2291':
        power_basis='turbo'
        drive,doors,ps='RWD','2',170
    if key=='E26/5991':
        power_basis='m1card'
        body,steering,drive,doors,ps='COU','LHD','RWD','2',277
    return dict(key=key,series=branch,model=model,body=body,market=market,
                steering=steering,drive=drive,doors=doors,gear_group=gear,
                gearbox={'M3 CSL':'SMG II','M3 CRT':'M DCT'}.get(model,''),
                power_ps=ps,power_basis=power_basis,first=r['first'],last=r['last'],allocated=r['vin_count'],
                assembly=site,site_scope=scope,evidence=basis,review='|'.join(flags))


def run():
    generation=read(HERE/'generation.csv')
    mapping={r['group']:r['series'] for r in generation}
    links={(r['series'],r['group']):r['generation'] for r in generation}
    records=[row for path in sorted((HERE/'observations').glob('*.csv')) for row in read(path)]
    unique_index(records,lambda r:(r['group'],r['code']))
    repeats={c for c,n in Counter(r['code'] for r in records).items() if n>1}
    catalogue=[transform(r,mapping,repeats) for r in records]
    # Preserve a distinct data state for technical-only candidates and disputed fields.
    for r in catalogue:
        flags=set(r['review'].split('|'))
        if 'scope' in flags:
            state='scope'
        elif flags & {'market','body','steering','drive','trans','reused_code','engine','unresolved_label','historic_label'}:
            state='conflict'
        elif 'type_only' in flags:
            state='type_only'
        elif 'V' in r['evidence']:
            state='vin'
        elif 'A' in r['evidence'] and r['first']:
            state='dated'
        else:
            state='reference'
        r['status']=state
    models=defaultdict(list)
    counts=defaultdict(list)
    for r in catalogue:
        g=r['key'].split('/')[0]
        s=r['series']
        require((s,g) in links,r)
        counts[s,g].append(r)
        if r['model']:
            models[s,g,normalized(r['model'])].append(r)
    cards=defaultdict(list)
    for r in read(HERE/'classic.csv'):
        name=card_label(r['card'])
        group=r['group']
        if name:
            cards[series(group,name,mapping),group,normalized(name)].append((name,r['src']))
    model_index=[]
    for s,g,m in sorted(models.keys()|cards.keys()):
        matched=models[s,g,m]
        candidates=cards[s,g,m]
        model=candidates[0][0] if candidates else matched[0]['model']
        model_index.append(dict(series=s,generation=links[s,g],group=g,model=model,
            types=len(matched),only_ista=sum(x['evidence']=='I' for x in matched),
            vin_rows=sum(bool(x['allocated']) for x in matched),
            body_groups=' '.join(sorted({r['body']for r in matched if r['body']})),
            classic_refs=' '.join(t for name,t in candidates)))
    save(HERE/'models.csv',model_index)
    print('States:',dict(Counter(r['status'] for r in catalogue)))
    coverage=[]
    for key,rs in sorted(counts.items()):
        s,g=key
        row=dict(series=s,generation=links[key],group=g,types=len(rs),
                 only_ista=sum(x['evidence']=='I' for x in rs))
        for field in 'model body market steering drive doors gear_group power_ps first allocated assembly review'.split():
            row[field]=sum(bool(x[field])for x in rs)
        coverage.append(row)
    save(HERE/'coverage.csv',coverage)
    for g in sorted(mapping):
        save(HERE/'catalogue'/(g+'.csv'),[r for r in catalogue if r['key'].startswith(g+'/')])
    print('Series, generations, groups, branches, model labels, codes:',
          len(set(s for s,g in links)),len(set(links.values())),len(mapping),len(links),len(model_index),len(catalogue))
    print('Coverage:',{x:sum(v[x] for v in coverage) for x in list(coverage[0])[3:]})
    print('Flags:',dict(Counter(y for r in catalogue for y in r['review'].split('|') if y)))


if __name__=='__main__':
    run()
