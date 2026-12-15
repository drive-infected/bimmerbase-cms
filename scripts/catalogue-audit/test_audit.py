import json
import tempfile
import unittest
from pathlib import Path
from audit import check_report, HERE, load_archive, registry
from snapshots import extract, HEADERS


class Checks(unittest.TestCase):
    def setUp(self):
        self.page = dict(archive_label='E39',url='https://www.bimmerarchiv.de/e-code/e39.html',rows=1)
        self.row = ['E39','2000-09 - 2002-09','DT65','530I','Limousine','M54','170kW',
                    'Heckantrieb','links','Russland']

    def read(self, records):
        with tempfile.TemporaryDirectory() as td:
            f = Path(td)/'test.jsonl'
            f.write_text(''.join(json.dumps(r)+'\n' for r in records))
            return load_archive(f,[self.page],'bimmerarchiv.de')

    def test_registry(self):
        check_report(json.loads((HERE/'coverage.json').read_text(encoding='utf8')),registry())

    def test_row(self):
        self.assertEqual(self.read([self.row])['DT65'],self.row)

    def test_drift(self):
        for records in [[], [self.row,self.row], [self.row[1:]]]:
            with self.assertRaises(ValueError):
                self.read(records)

    def test_dates(self):
        for date in ['2000-01-01','2000-00 - 2002-09','2002-09 - 2000-09']:
            with self.assertRaises(ValueError):
                self.read([['E39',date,*self.row[2:]]])

    def test_cross_group_conflict(self):
        from crosscheck import compare, parse
        text = "EA81,P,BMW PKW,6',E63,635d,COU,,,EUR,LL,RWD,2,AUT,,,,"
        rows = parse(text)
        table, conflicts = compare({'EA81':['E24']}, rows)
        self.assertEqual(conflicts, ['EA81'])
        self.assertIn('TOTAL,1,1,0,1,1',table)
        with self.assertRaises(ValueError):
            parse(text+text)

    def test_html(self):
        for lang,head in HEADERS.items():
            html = '<table><tr><th>'+head.replace('|','</th><th>')+'</th></tr>'
            html += '<tr><td>'+'</td><td>'.join(self.row[1:])+'</td></tr></table>'
            self.assertEqual(extract(self.page,lang,html),[self.row])
            with self.assertRaises(ValueError):
                extract(self.page,lang,html+html)

if __name__ == '__main__':
    unittest.main()
