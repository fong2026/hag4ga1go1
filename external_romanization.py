"""Lookup for Hailu pinyin to the user-provided Suno external notation."""
from __future__ import annotations

import logging
import re
from pathlib import Path

logger = logging.getLogger("hakka-studio.external-romanization")
_PIECE = re.compile(r"(\s+|[，。！？、；：,.!?;:（）()「」『』《》])")


class ExternalRomanization:
    def __init__(self, table_path: Path):
        self.table_path = table_path
        self.mapping: dict[str, str] = {}
        self.status: dict = {"source": "missing", "entries": 0}

    def load(self) -> None:
        if not self.table_path.is_file():
            self.mapping = {}
            self.status = {"source": "missing", "entries": 0, "message": "找不到域外拼音對照表"}
            logger.warning("External romanization table not found: %s", self.table_path)
            return

        mapping: dict[str, str] = {}
        malformed = 0
        for line_number, line in enumerate(self.table_path.read_text(encoding="utf-8-sig").splitlines(), 1):
            if not line.strip():
                continue
            if "\t" not in line:
                malformed += 1
                logger.warning("Ignoring malformed external romanization row %d", line_number)
                continue
            source, target = line.split("\t", 1)
            source, target = source.strip(), target.strip()
            if line_number == 1 and ("HL音節" in source or "域外轉譯" in target):
                continue
            if not source or not target:
                malformed += 1
                continue
            mapping.setdefault(source, target)

        self.mapping = mapping
        self.status = {"source": self.table_path.name, "entries": len(mapping), "malformed_rows": malformed}
        logger.info("Loaded external romanization table: %s", self.status)

    def convert_line(self, text: str) -> dict:
        output: list[str] = []
        oov: list[str] = []
        for piece in _PIECE.split(text):
            if not piece:
                continue
            if piece.isspace() or len(piece) == 1 and not piece.isalnum():
                output.append(piece)
                continue
            replacement = self.mapping.get(piece)
            if replacement is None:
                output.append(piece)
                oov.append(piece)
            else:
                output.append(replacement)
        return {"text": "".join(output), "oov": list(dict.fromkeys(oov))}
