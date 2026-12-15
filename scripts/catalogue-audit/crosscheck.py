"""Cross-check an ISTA type list against observations. Never join by code alone."""
from collections import Counter
from pathlib import Path
import csv
import io
import re
import sys
from audit import registry, load_archive, require, DRIVE

MARKET = dict(zip('Europa USA Südafrika Thailand Russland Malaysia China Indonesien Ägypten Indien Philippinen Vietnam Mexiko Brasilien'.split(),
                  'EUR USA ZAF THA RUS MYS CHN IDN EGY IND PHL VNM MEX BRA'.split(), strict=True))
BODY = {'Limousine':'LIM','Touring':'TOU','Coupé':'COU','Cabriolet':'CAB',
        'Sports Activity Vehicle':'SAV','Roadster':'ROA','Compact':'COM',
        'Sports Hatch':'SHA','Sports Activity Coupé':'SAC','Hatch Coupé':'SHA'}
STEER = {'links':'LL','rechts':'RL'}
TYPE = re.compile(r"([A-Z0-9]{4}),P,BMW PKW,([^,]*),(E\d\d),"+r"([^,]*),"*9)


def parse(text):
    records = {}
    text = re.sub(r'[\r\n\f]', '', text)
    for m in TYPE.finditer(text):
        vals = m.groups()
        code, group = vals[0], vals[2]
        require((group,code) not in records, 'Repeated type '+code)
        records[group,code] = vals
    hits = len(re.findall(r',P,BMW PKW,[^,]*,E\d\d,', text))
    require(hits == len(records) and hits > 0, 'Check PDF extraction or list layout')
    return records


def compare(de, ista):
    # Group here is the original three-character archive bucket, not a canonical identity.
    archive = {(v[0][:3], k):v for k,v in de.items()}
    match = archive.keys() & ista.keys()
    collisions = set(de) & {c for g,c in ista if (g,c) not in archive}
    stats = {}
    for group in sorted({g for g,k in archive.keys() | ista.keys()} | {'E20','E26'}):
        a = {k for k in archive if k[0]==group}
        b = {k for k in ista if k[0]==group}
        errors = Counter()
        for key in a & b:
            x,y = archive[key],ista[key]
            for field,i,j,norm in [('drive',7,9,DRIVE),('steering',8,8,STEER),
                                   ('market',9,7,MARKET),('body_group',4,4,BODY)]:
                errors[field] += int(norm[x[i]] != y[j])
        stats[group] = [len(a),len(b),len(a & b),len(a-b),len(b-a),
                        *(errors[k] for k in ['drive','steering','market','body_group'])]
    out = io.StringIO()
    writer = csv.writer(out, lineterminator='\n')
    writer.writerow('group archive type_list shared archive_only list_only drive_diff steering_diff market_diff body_group_diff'.split())
    for group, counts in stats.items():
        writer.writerow([group,*counts])
    writer.writerow(['TOTAL',*map(sum,zip(*stats.values()))])
    require(sum(v[2] for v in stats.values()) == len(match), 'Aggregate drift')
    return out.getvalue(), sorted(collisions)


if __name__ == '__main__':
    de = load_archive(Path(sys.argv[1]),registry(),'bimmerarchiv.de')
    table, collisions = compare(de,parse(Path(sys.argv[2]).read_text(encoding='utf8')))
    print('Cross-group conflicts:',collisions,file=sys.stderr)
    sys.stdout.write(table)
