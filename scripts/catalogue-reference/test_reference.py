import hashlib
import unittest
from collections import Counter

from ingest import AUDIT, HERE, read, unique_index


def table(directory):
    return [r for p in sorted((HERE/directory).glob('*.csv')) for r in read(p)]


class Reference(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw=unique_index(table('observations'),lambda r:r['group']+'/'+r['code'])
        cls.catalogue=unique_index(table('catalogue'),lambda r:r['key'])
        cls.sources=unique_index(read(HERE/'sources.csv'),lambda r:r['id'])
        cls.aliases={r['key']:r['source'] for r in read(HERE/'research.csv')}

    def test_complete_set(self):
        self.assertEqual(set(self.catalogue),set(self.raw))
        self.assertEqual(len(self.raw),4467)
        self.assertEqual(len(set(k.split('/')[1] for k in self.raw)),4466)
        self.assertEqual(set(r['group']for r in self.raw.values()),
                         {x['group']for x in read(AUDIT/'crosscheck.csv') if x['group']!='TOTAL'})
        self.assertEqual(Counter(x for r in self.catalogue.values() for x in r['evidence']),
                         dict(A=2702,I=3910,V=2174,P=550))

    def test_historical_scope(self):
        keys={r['group']+'/'+r['code'] for r in read(AUDIT/'early-candidates.csv')}
        keys.update(k for k,x in self.raw.items() if x['archive'] or x['ista_page'])
        self.assertEqual(len(keys),4268)
        self.assertEqual(set(self.raw)-keys,{r['key']for r in read(HERE/'additions.csv')})
        self.assertFalse(keys-set(self.raw))
        for r in read(AUDIT/'crosscheck.csv'):
            if r['group']=='TOTAL':
                continue
            batch=[x for x in self.raw.values() if x['group']==r['group']]
            for field,col in [('archive','archive'),('type_list','ista_page')]:
                self.assertEqual(sum(bool(x[col])for x in batch),int(r[field]))

    def test_sourcing(self):
        for key,src in self.sources.items():
            self.assertEqual(key,'src-'+hashlib.sha256(src['url'].encode()).hexdigest()[:12])
        for x in self.raw.values():
            for field in ('archive','vin_source','parts_source'):
                if x[field]:
                    self.assertIn(x[field],self.sources)
            if x['ista_page']:
                self.assertTrue(all(1<=int(p)<=177 for p in x['ista_page'].split('-')))
                self.assertIn('src-313c2a4334a9',self.sources)
            self.assertTrue(x['archive'] or x['ista_page'] or x['vin_source'] or x['parts_source'])
        for filename,column in [('generation','reference'),('decisions','reference'),('production','source')]:
            for r in read(HERE/(filename+'.csv')):
                for k in r[column].split('|'):
                    if k=='classic':
                        self.assertTrue(any(v['group']==r['group'] for v in read(HERE/'classic.csv')))
                    else:
                        self.assertIn(self.aliases.get(k,k),self.sources)
        for r in read(HERE/'models.csv'):
            for key in r['classic_refs'].split():
                self.assertIn(key,self.sources)

    def test_periods(self):
        for r in self.catalogue.values():
            self.assertEqual(bool(r['first']),bool(r['last']))
            if r['first']:
                for value in (r['first'],r['last']):
                    self.assertRegex(value,r'^\d{4}-(0[1-9]|1[0-2])$')
                self.assertLessEqual(r['first'],r['last'])
            if r['allocated']:
                self.assertGreater(int(r['allocated']),0)
                raw=self.raw[r['key']]
                self.assertTrue(raw['vin_source'] and raw['vin_from']<=raw['vin_to'])
            self.assertNotIn('production_count',r)
            self.assertNotIn('vin',r)
        self.assertFalse(any(x['measure']=='built' and x['scope']=='type' for x in read(HERE/'production.csv')))

    def test_pilot(self):
        dt=self.catalogue['E39/DT65']
        for k,v in dict(series='5',model='530i',market='RUS',steering='LHD',drive='RWD',body='LIM',
                        gear_group='AUT',power_ps='231',first='2000-09',last='2002-09',allocated='684').items():
            self.assertEqual(dt[k],v)
        self.assertEqual(self.catalogue['E39/DT55']['status'],'type_only')
        self.assertEqual(self.catalogue['E39/DT45']['model'],'525i')
        self.assertFalse(self.catalogue['E39/DT55']['assembly'])
        e39=[r for key,r in self.catalogue.items() if key.startswith('E39/')]
        self.assertEqual(len(e39),202)
        self.assertEqual(sum(r['evidence']=='I' for r in e39),22)
        self.assertEqual(sum('A' not in r['evidence'] and 'V' in r['evidence'] for r in e39),7)

    def test_codes_and_markets(self):
        for g in ['E63','E24']:
            self.assertEqual(self.catalogue[g+'/EA81']['status'],'conflict')
        self.assertEqual(self.catalogue['E30/BA91']['series'],'Z1')
        self.assertEqual(self.catalogue['E36/CH03']['series'],'Z3')
        self.assertEqual(self.catalogue['E30/1384']['market'],'')
        self.assertEqual(self.catalogue['E30/1394']['gear_group'],'')
        self.assertEqual(self.catalogue['E30/1001']['body'],'LIM')
        self.assertEqual(self.catalogue['E30/1001']['doors'],'2')
        self.assertTrue(any(r['model']=='333i' and r['types']=='0' for r in read(HERE/'models.csv')))

    def test_technical_labels(self):
        for code in ('BL95','BL96'):
            r=self.catalogue['E46/'+code]
            self.assertEqual((r['gear_group'],r['gearbox'],r['power_ps']),('MECH','SMG II','360'))
            self.assertEqual(self.raw[r['key']]['kw'],'261')
        for code in ('PK91','PK92'):
            self.assertEqual(self.catalogue['E90/'+code]['model'],'M3 CRT')
        self.assertEqual(sum(int(self.catalogue['E90/'+c]['allocated'])for c in ['PK91','PK92']),68)
        self.assertEqual(self.catalogue['E26/5991']['status'],'conflict')
        self.assertEqual(len(read(HERE/'classic.csv')),339)

    def test_relation_counts(self):
        expected=Counter((r['series'],r['key'].split('/')[0]) for r in self.catalogue.values())
        self.assertEqual(dict(expected),{(r['series'],r['group']):int(r['types']) for r in read(HERE/'coverage.csv')})
        self.assertEqual(sum(int(r['types']) for r in read(HERE/'models.csv')),sum(bool(r['model']) for r in self.catalogue.values()))
        self.assertTrue(all(set(x['review'].split('|')).isdisjoint({'body','drive','steering','market','trans'})
                            for x in self.catalogue.values() if x['status'] not in ('conflict','scope')))

if __name__=='__main__':
    unittest.main()
