"""Extract production types from the archive pages selected for a generation."""
import argparse
import json
import re
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.request import urlopen

ARCHIVE_PAGES = {
    "e38": {
        "e38": "E38",
        "e38-2": "E38 (2)",
        "e38-2-pl": "E38 (2 PL)",
        "e38-3": "E38 (3)",
        "e38-l7": "E38 (L7)",
    },
    "e39": {"e39": "E39", "e39-2": "E39 (2)"},
}
EXPECTED_COUNTS = {"e38": 70, "e39": 173}
HEADERS = ["Baujahr", "Typschlüssel", "Modell", "Karosserie", "Motor",
           "Leistung", "Antrieb", "Lenkung", "Region"]
MARKETS = {"Europa": "Europe", "USA": "USA", "Südafrika": "South Africa",
           "Vietnam": "Vietnam", "Japan": "Japan", "Mexiko": "Mexico", "Thailand": "Thailand",
           "Malaysia": "Malaysia", "Indonesien": "Indonesia", "Russland": "Russia",
           "China": "China", "Philippinen": "Philippines", "Ägypten": "Egypt"}


class TableRows(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        if tag in ("td", "th") and self.row is not None:
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        if tag == "tr" and self.row:
            self.rows.append(self.row)
            self.row = None


def extract(generation, page, execution):
    url = f"https://www.bimmerarchiv.de/e-code/{page}.html"
    with urlopen(url, timeout=30) as result:
        html = result.read().decode("utf-8")
    parser = TableRows()
    parser.feed(html.split("Typschlüssel und Varianten", 1)[1].split("</table>", 1)[0])
    if not parser.rows or parser.rows[0] != HEADERS:
        raise ValueError(f"Unexpected table header at {url}")
    for raw in parser.rows[1:]:
        period, code, model, body, engine, power, drive, steering, market = raw
        if not re.fullmatch(r"[A-Z0-9]{4}", code):
            raise ValueError(f"Invalid type code at {url}: {code}")
        dates = re.fullmatch(r"(\d{4}-(?:0[1-9]|1[0-2])) - (\d{4}-(?:0[1-9]|1[0-2]))", period)
        rating = re.fullmatch(r"(\d+)\s*kW", power)
        if (period and not dates) or (dates and dates[1] > dates[2]) or (power and not rating):
            raise ValueError(f"Invalid period or power for {code}: {period!r}, {power!r}")
        yield {
            "catalogue_key": f"bmw-{generation}-{code.lower()}",
            "development_code": generation.upper(), "archive_execution": execution,
            "type_code": code, "model_designation": model, "body_style": {"Limousine": "Sedan", "Touring": "Touring"}[body],
            "drivetrain": {"Heckantrieb": "RWD", "Allradantrieb": "AWD", "Frontantrieb": "FWD"}[drive],
            "steering": {"links": "LHD", "rechts": "RHD"}[steering],
            "market_label": MARKETS[market],
            "production_start_month": dates[1] if dates else None,
            "production_end_month": dates[2] if dates else None,
            "engine_index_raw": engine or None, "power_kw": (int(rating[1]) or None) if rating else None,
            "source_url": url, "source_values": dict(zip(HEADERS, raw)),
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("generation", choices=ARCHIVE_PAGES)
    generation = parser.parse_args().generation
    pages = ARCHIVE_PAGES[generation]
    with ThreadPoolExecutor(max_workers=len(pages)) as executor:
        results = executor.map(lambda page: list(extract(generation, page, pages[page])), pages)
        rows = [row for page_rows in results for row in page_rows]
    if len(rows) != EXPECTED_COUNTS[generation] or len({row["type_code"] for row in rows}) != len(rows):
        raise ValueError(f"Unexpected count or duplicate {generation.upper()} type code")
    print(json.dumps(rows, ensure_ascii=False, indent=2))
