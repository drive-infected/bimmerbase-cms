import unittest
from collections import Counter
from review_exceptions import queues
from review_production import REVIEW, review
from ingest import read


class ExceptionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tech, cls.issues = queues()
        cls.matrix = {r['key']:r for r in review()}

    def test_snapshot(self):
        self.assertEqual(self.tech, read(REVIEW/'unpaired.csv'))
        self.assertEqual(self.issues, read(REVIEW/'disputes.csv'))
        self.assertEqual(len({r['key'] for r in self.tech+self.issues}),181)
        self.assertEqual(Counter(r['field'] for r in self.issues),
                         dict(open=27,identity=2,designation=2,model_engine=1,coding_region=5))

    def test_pairs_are_reciprocal_and_still_technical(self):
        self.assertEqual(Counter(r['reason'] for r in self.tech),
                         dict(absent=59,both_technical=80,mismatch=3,ista_alias=2))
        pairs={r['key']:r['candidate'] for r in self.tech if r['reason']=='both_technical'}
        for k,b in pairs.items():
            self.assertEqual(pairs[b],k)
        for r in self.tech:
            m=self.matrix[r['key']]
            self.assertIn(m['evidence_stage'],('technical','scope'))
            self.assertFalse(m['check_next_to'])
            self.assertFalse(m['registry'] or m['reviewed_name'] or m['reviewed_sales_market'])

    def test_coding_is_not_sales(self):
        self.assertEqual(sum(bool(r['gm']) for r in self.tech),30)
        for r in self.issues:
            self.assertFalse(self.matrix[r['key']]['reviewed_sales_market'])
        self.assertIn('parts_fitment=C',self.matrix['E84/VP21']['checks'])
        self.assertEqual(self.matrix['E39/DT55']['check_next_to'],'E39/DT65')
        self.assertEqual(self.matrix['E39/DT65']['evidence_stage'],'vehicle')
