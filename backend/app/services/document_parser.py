from __future__ import annotations

import csv
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from docx import Document as DocxDocument
from openpyxl import load_workbook
from pypdf import PdfReader


@dataclass
class TextBlock:
    text: str
    page: int | None = None
    section: str = ""
    sheet: str = ""


@dataclass
class ParsedDocument:
    blocks: list[TextBlock]
    page_count: int
    delivery_items: list[dict[str, Any]] = field(default_factory=list)

    @property
    def character_count(self) -> int:
        return sum(len(block.text) for block in self.blocks)


class UnsupportedDocumentError(ValueError):
    pass


class EmptyDocumentError(ValueError):
    pass


SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md", ".csv", ".xlsx"}


class DocumentParser:
    def parse(self, path: Path) -> ParsedDocument:
        extension = path.suffix.lower()
        if extension not in SUPPORTED_EXTENSIONS:
            raise UnsupportedDocumentError(
                f"Aina ya faili {extension or '(haijulikani)'} haitumiki. Tumia PDF, DOCX, TXT, MD, CSV au XLSX."
            )
        parser = {
            ".pdf": self._parse_pdf,
            ".docx": self._parse_docx,
            ".txt": self._parse_text,
            ".md": self._parse_text,
            ".csv": self._parse_csv,
            ".xlsx": self._parse_xlsx,
        }[extension]
        result = parser(path)
        result.blocks = [
            TextBlock(
                text=self._clean_text(block.text),
                page=block.page,
                section=block.section,
                sheet=block.sheet,
            )
            for block in result.blocks
            if self._clean_text(block.text)
        ]
        if not result.blocks:
            raise EmptyDocumentError(
                "Hakuna maandishi yaliyosomeka. Ikiwa ni PDF iliyoskanwa, ifanyie OCR kwanza."
            )
        return result

    @staticmethod
    def _clean_text(text: str) -> str:
        text = text.replace("\x00", " ").replace("\u00a0", " ")
        text = re.sub(r"[ \t]+", " ", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()

    def _parse_pdf(self, path: Path) -> ParsedDocument:
        reader = PdfReader(str(path))
        blocks: list[TextBlock] = []
        for page_number, page in enumerate(reader.pages, start=1):
            text = page.extract_text() or ""
            if text.strip():
                blocks.append(TextBlock(text=text, page=page_number, section=f"Ukurasa {page_number}"))
        return ParsedDocument(blocks=blocks, page_count=len(reader.pages))

    def _parse_docx(self, path: Path) -> ParsedDocument:
        document = DocxDocument(str(path))
        blocks: list[TextBlock] = []
        current_heading = ""
        buffer: list[str] = []

        def flush() -> None:
            if buffer:
                blocks.append(TextBlock(text="\n".join(buffer), section=current_heading))
                buffer.clear()

        for paragraph in document.paragraphs:
            text = paragraph.text.strip()
            if not text:
                continue
            style_name = (paragraph.style.name or "").lower() if paragraph.style else ""
            if style_name.startswith("heading") or style_name.startswith("kichwa"):
                flush()
                current_heading = text
            else:
                buffer.append(text)
        flush()

        # Include meaningful table rows because many MDA reports are tabular.
        for index, table in enumerate(document.tables, start=1):
            rows = []
            for row in table.rows:
                values = [cell.text.strip() for cell in row.cells]
                if any(values):
                    rows.append(" | ".join(values))
            if rows:
                blocks.append(TextBlock(text="\n".join(rows), section=f"Jedwali {index}"))
        return ParsedDocument(blocks=blocks, page_count=max(1, len(blocks)))

    def _parse_text(self, path: Path) -> ParsedDocument:
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            text = path.read_text(encoding="latin-1")
        sections: list[TextBlock] = []
        current_title = ""
        buffer: list[str] = []
        for line in text.splitlines():
            stripped = line.strip()
            is_heading = stripped.startswith("#") or (
                stripped and len(stripped) < 100 and stripped.upper() == stripped and any(c.isalpha() for c in stripped)
            )
            if is_heading:
                if buffer:
                    sections.append(TextBlock(text="\n".join(buffer), section=current_title))
                    buffer = []
                current_title = stripped.lstrip("# ")
            else:
                buffer.append(line)
        if buffer:
            sections.append(TextBlock(text="\n".join(buffer), section=current_title))
        if not sections and text.strip():
            sections = [TextBlock(text=text)]
        return ParsedDocument(blocks=sections, page_count=1)

    def _parse_csv(self, path: Path) -> ParsedDocument:
        raw = path.read_text(encoding="utf-8-sig", errors="replace")
        try:
            dialect = csv.Sniffer().sniff(raw[:4096], delimiters=",;\t|")
        except csv.Error:
            dialect = csv.excel
        reader = csv.DictReader(raw.splitlines(), dialect=dialect)
        rows = [dict(row) for row in reader]
        text_rows = []
        if reader.fieldnames:
            text_rows.append(" | ".join(str(name) for name in reader.fieldnames))
        for row in rows:
            text_rows.append(" | ".join(f"{key}: {value}" for key, value in row.items() if value not in (None, "")))
        delivery = self._delivery_from_rows(rows)
        return ParsedDocument(
            blocks=[TextBlock(text="\n".join(text_rows), section="Jedwali la CSV")],
            page_count=1,
            delivery_items=delivery,
        )

    def _parse_xlsx(self, path: Path) -> ParsedDocument:
        workbook = load_workbook(filename=str(path), read_only=True, data_only=True)
        blocks: list[TextBlock] = []
        all_delivery: list[dict[str, Any]] = []
        for sheet in workbook.worksheets:
            values = list(sheet.iter_rows(values_only=True))
            if not values:
                continue
            headers = [str(value or "").strip() for value in values[0]]
            rows = [
                {headers[index]: value for index, value in enumerate(row) if index < len(headers)}
                for row in values[1:]
                if any(value not in (None, "") for value in row)
            ]
            lines = [" | ".join(headers)]
            lines.extend(
                " | ".join(f"{key}: {value}" for key, value in row.items() if value not in (None, ""))
                for row in rows
            )
            blocks.append(TextBlock(text="\n".join(lines), section=sheet.title, sheet=sheet.title))
            all_delivery.extend(self._delivery_from_rows(rows))
        workbook.close()
        return ParsedDocument(blocks=blocks, page_count=max(1, len(blocks)), delivery_items=all_delivery)

    @staticmethod
    def _normalise_header(value: str) -> str:
        return re.sub(r"[^a-z0-9]", "", str(value).lower())

    def _delivery_from_rows(self, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not rows:
            return []
        aliases = {
            "mda": {"mda", "wizara", "taasisi", "ministry", "agency"},
            "initiative": {"initiative", "mradi", "juhudi", "agizo", "priority", "kipaumbele"},
            "indicator": {"indicator", "kiashiria", "kipimo", "kpi"},
            "target": {"target", "lengo", "planned", "mpango"},
            "actual": {"actual", "halisi", "achieved", "imefikiwa", "utekelezaji"},
            "unit": {"unit", "kipimocha", "aina"},
            "status": {"status", "hali"},
            "due_date": {"duedate", "tareheya mwisho", "deadline", "tarehe"},
            "owner": {"owner", "mhusika", "responsible", "afisa"},
        }
        headers = {self._normalise_header(key): key for key in rows[0].keys()}
        mapping: dict[str, str] = {}
        for canonical, candidates in aliases.items():
            normalised_candidates = {self._normalise_header(candidate) for candidate in candidates}
            for normalised, original in headers.items():
                if normalised in normalised_candidates:
                    mapping[canonical] = original
                    break

        required = {"mda", "initiative", "indicator", "target", "actual"}
        if not required.issubset(mapping):
            return []

        status_aliases = {
            "on track": "on_track",
            "on_track": "on_track",
            "vizuri": "on_track",
            "kawaida": "on_track",
            "at risk": "at_risk",
            "at_risk": "at_risk",
            "hatarini": "at_risk",
            "critical": "critical",
            "muhimu": "critical",
            "imechelewa": "critical",
        }
        parsed: list[dict[str, Any]] = []
        for row in rows:
            try:
                target = float(str(row.get(mapping["target"], 0)).replace(",", "").replace("%", "") or 0)
                actual = float(str(row.get(mapping["actual"], 0)).replace(",", "").replace("%", "") or 0)
            except (TypeError, ValueError):
                continue
            raw_status = str(row.get(mapping.get("status", ""), "")).strip().lower()
            if raw_status:
                status = status_aliases.get(raw_status, raw_status.replace(" ", "_"))
            else:
                ratio = actual / target if target else 0
                status = "on_track" if ratio >= 0.75 else "at_risk" if ratio >= 0.5 else "critical"
            if status not in {"on_track", "at_risk", "critical"}:
                status = "at_risk"
            parsed.append(
                {
                    "mda": str(row.get(mapping["mda"], "Haijabainishwa")),
                    "initiative": str(row.get(mapping["initiative"], "")),
                    "indicator": str(row.get(mapping["indicator"], "")),
                    "target": target,
                    "actual": actual,
                    "unit": str(row.get(mapping.get("unit", ""), "%") or "%"),
                    "status": status,
                    "due_date": str(row.get(mapping.get("due_date", ""), "") or ""),
                    "owner": str(row.get(mapping.get("owner", ""), "") or ""),
                }
            )
        return parsed
