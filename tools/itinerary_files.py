"""Build itinerary-template.docx and .csv from itinerary-template.md. Run after editing the .md: python tools/itinerary_files.py"""
import csv
import os

from docx import Document  # pip install python-docx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, "itinerary-template")


def blocks():
    """(kind, value) per .md block: h1, h2, bullet, text, or table (list of rows)."""
    out = []
    lines = open(BASE + ".md", encoding="utf-8").read().split("---\n", 2)[-1].splitlines()
    for line in map(str.strip, lines):
        if not line:
            continue
        if line.startswith("|"):
            if "-" in line and set(line) <= set("|-: "):  # the header separator, not an empty row
                continue
            row = [c.strip() for c in line.strip("|").split("|")]
            if out[-1][0] != "table":
                out.append(("table", []))
            out[-1][1].append(row)
            continue
        for mark, kind in (("# ", "h1"), ("## ", "h2"), ("- ", "bullet")):
            if line.startswith(mark):
                out.append((kind, line[len(mark):]))
                break
        else:
            out.append(("text", line))
    return out


def main():
    doc = Document()
    rows = []
    for kind, value in blocks():
        if kind == "table":
            table = doc.add_table(rows=len(value), cols=len(value[0]), style="Table Grid")
            for tr, cells in zip(table.rows, value):
                for cell, text in zip(tr.cells, cells):
                    cell.text = text
            for run in (r for c in table.rows[0].cells for p in c.paragraphs for r in p.runs):
                run.bold = True
            rows += value
        elif kind in ("h1", "h2"):
            doc.add_heading(value, level=int(kind[1]))
            if kind == "h2":
                rows.append([""])
            rows.append([value])
        else:
            doc.add_paragraph(value, style="List Bullet" if kind == "bullet" else None)
            rows.append([value])
    doc.core_properties.author = "NomadSwipe"
    doc.core_properties.title = "Travel itinerary template"
    doc.save(BASE + ".docx")
    width = max(map(len, rows))
    with open(BASE + ".csv", "w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerows(r + [""] * (width - len(r)) for r in rows)
    print(f"wrote docx and csv: {len(rows)} csv rows, {width} columns")


if __name__ == "__main__":
    main()
