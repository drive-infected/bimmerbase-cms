import re
import unittest
from collections import Counter
from unittest.mock import patch

from ingest import HERE, read
from review_production import REVIEW, review


class Production(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = {r['key']: r for r in review()}

    def test_reproducible_complete_review(self):
        self.assertEqual(list(self.rows.values()), read(REVIEW/'matrix.csv'))
        self.assertEqual(len(self.rows), 4467)
        for group in read(REVIEW/'summary.csv'):
            counts = Counter(r['evidence_stage'] for k, r in self.rows.items()
                             if group['group'] == 'TOTAL' or k.startswith(group['group'] + '/'))
            self.assertEqual(int(group['total']), sum(counts.values()))
            for stage, count in counts.items():
                self.assertEqual(count, int(group[stage]))
        self.assertEqual(len(read(REVIEW/'summary.csv')), 42)

    def test_all_sources_and_no_personal_vins(self):
        sources = {r['id']:r['url'] for r in read(HERE/'sources.csv')}
        for r in read(REVIEW/'documents.csv'):
            self.assertEqual(r['url'], sources[r['id']])
        for file in REVIEW.glob('*.csv'):
            self.assertIsNone(re.search(r'\b[A-HJ-NPR-Z0-9]{17}\b', file.read_text(encoding='utf8')))

    def test_technical_is_not_a_release_decision(self):
        ru = self.rows['E39/DT55']
        self.assertEqual((ru['evidence_stage'], ru['check_next_to']), ('technical', 'E39/DT65'))
        self.assertIn('code_link=C', ru['checks'])
        self.assertEqual(self.rows['E39/DT65']['evidence_stage'], 'vehicle')
        self.assertTrue(any(r['model']=='530i' and r['gear']=='manual'
                            for r in read(REVIEW/'programmes.csv')))
        self.assertEqual(self.rows['E63/EA81']['check_next_to'], 'E63/EA71')
        self.assertFalse(self.rows['E24/EA81']['offers'])
        self.assertEqual(self.rows['E63/EA71']['sa'], '2TB')

    def test_price_list_scope(self):
        offers = read(REVIEW/'offers.csv')
        self.assertTrue(any(r['key']=='E82/UC31' and r['market']=='AT'
                            and r['edition']=='2008-03' and r['also_plain']=='1'
                            and '205' in r['sa_suffix'] for r in offers))
        self.assertFalse(self.rows['E82/UC41']['offers'])
        self.assertFalse(self.rows['E63/EH41']['offers'])
        self.assertTrue(self.rows['E39/DN81']['offers'])

    def test_production_scope(self):
        amounts = read(REVIEW/'registry.csv')
        def total(keys):
            return sum(int(r['reported_units']) for r in amounts if r['keys'] in keys)
        self.assertEqual(total({'E39/DE91','E39/DE92','E39/DE93'}), 20482)
        self.assertEqual(total({'E39/DE92'}), 2595)
        self.assertIn('output_split=D', self.rows['E39/DE92']['checks'])
        self.assertEqual(total({'E36/CD98'}), 700)
        self.assertEqual(total({'E90/VA91 E90/PM91'}), 1835)
        self.assertEqual(total({'E90/VA91','E90/PM91'}), 0)
        self.assertEqual(total({'E90/PK91','E90/PK92'}), 68)
        self.assertIn('output_split=D', self.rows['E90/PK91']['checks'])
        self.assertNotIn('production_count', self.rows['E90/PK91'])

    def test_market_resolution_preserves_conflicts(self):
        self.assertEqual(self.rows['E24/5519']['reviewed_name'], 'M6')
        self.assertEqual(self.rows['E24/5519']['reviewed_sales_market'], 'JPN')
        self.assertEqual(self.rows['E36/CD98']['reviewed_sales_market'], 'ZAF')
        self.assertIn('assembly_stage=D', self.rows['E36/CD98']['checks'])
        self.assertEqual(sum(r['baseline']=='conflict' for r in self.rows.values()),43)

    def test_bad_evidence_fails_closed(self):
        for name, changes in [('recalls', {'prefix':'WBAZZ00'}),
                              ('offers', {'source':'missing'}),
                              ('offers', {'key':'E63/EH41', 'source':'src-11848252fef0'}),
                              ('registry', {'reported_months':'2009-13/2009-14'}),
                              ('registry', {'keys':'E39/DE91 E28/DC91'}),
                              ('resolutions', {'key':'E39/DT55'})]:
            def bad_read(path):
                records = read(path)
                if path == REVIEW/(name+'.csv'):
                    records[0].update(changes)
                return records
            with self.subTest(name=name, changes=changes), patch('review_production.read', bad_read):
                with self.assertRaises(ValueError):
                    review()
