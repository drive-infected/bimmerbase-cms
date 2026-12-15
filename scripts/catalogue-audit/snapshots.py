"""Parse saved public tables. Preserve labels and raw values for offline reconciliation."""
from html.parser import HTMLParser
import argparse
import json
from pathlib import Path
from audit import registry, require

HEADERS = {
    'de': 'Baujahr|Typschlüssel|Modell|Karosserie|Motor|Leistung|Antrieb|Lenkung|Region',
    'en': 'Production dates|Production Code|Model|Chassis|Engine|Power|Drivetrain|Steering|Region',
}


class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables = []
        self.table = self.row = self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == 'table':
            self.table = []
        elif tag == 'tr' and self.table is not None:
            self.row = []
        elif tag in ('td', 'th') and self.row is not None:
            self.cell = []

    def handle_data(self, text):
        if self.cell is not None:
            self.cell.append(text)

    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self.cell is not None:
            self.row.append(' '.join(''.join(self.cell).split()))
            self.cell = None
        elif tag == 'tr' and self.row is not None:
            if self.row:
                self.table.append(self.row)
            self.row = None
        elif tag == 'table' and self.table is not None:
            self.tables.append(self.table)
            self.table = None


def extract(source, lang, html):
    parser = Tables()
    parser.feed(html)
    parser.close()
    tables = [t[1:] for t in parser.tables if t and t[0] == HEADERS[lang].split('|')]
    require(len(tables) == 1, 'Missing or ambiguous table ' + source['url'])
    require(len(tables[0]) == int(source['rows']), 'Changed counts ' + source['url'])
    return [[source['archive_label'], *r] for r in tables[0]]


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('cache', type=Path)
    args = parser.parse_args()
    outputs = {'de': [], 'en': []}
    for s in registry():
        if s['access'] != 'table':
            continue
        lang = 'de' if 'bimmerarchiv.de/' in s['url'] else 'en'
        html = (args.cache / (s['id']+'.html')).read_text(encoding='utf8')
        outputs[lang].extend(extract(s,lang,html))
    for lang, batch in outputs.items():
        with (args.cache / (lang+'.jsonl')).open('x', encoding='utf8') as f:
            for row in batch:
                f.write(json.dumps(row, ensure_ascii=False)+'\n')
