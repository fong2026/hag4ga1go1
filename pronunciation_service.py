"""Exact lookup against the user-provided Hailu Hanzi–pinyin table."""
from __future__ import annotations

import logging
import unicodedata
from pathlib import Path

logger = logging.getLogger("hakka-studio.pronunciation")


def _is_han_character(char: str) -> bool:
    name = unicodedata.name(char, "")
    return name.startswith("CJK UNIFIED IDEOGRAPH") or name.startswith("CJK COMPATIBILITY IDEOGRAPH")


class HailuPronunciation:
    def __init__(self, table_path: Path):
        self.table_path = table_path
        self.trie: dict = {}
        self.status: dict = {"source": "missing", "entries": 0}

    def load(self) -> None:
        if not self.table_path.is_file():
            self.trie = {}
            self.status = {"source": "missing", "entries": 0, "message": "找不到海陸客語字音表"}
            logger.warning("Hailu pinyin table not found: %s", self.table_path)
            return

        unique: dict[str, tuple[str, ...]] = {}
        conflicts: set[str] = set()
        duplicate_rows = 0
        malformed_rows = 0
        alignment_exceptions = 0

        for line_number, line in enumerate(self.table_path.read_text(encoding="utf-8-sig").splitlines(), 1):
            if not line.strip():
                continue
            if "\t" not in line:
                malformed_rows += 1
                logger.warning("Ignoring malformed Hailu table row %d", line_number)
                continue
            hanzi, pinyin_text = line.split("\t", 1)
            hanzi = hanzi.strip()
            syllables = tuple(pinyin_text.split())
            if not hanzi or not syllables:
                malformed_rows += 1
                logger.warning("Ignoring empty Hailu table row %d", line_number)
                continue
            if sum(_is_han_character(ch) for ch in hanzi) != len(syllables):
                alignment_exceptions += 1
            previous = unique.get(hanzi)
            if previous is not None:
                duplicate_rows += 1
                if previous != syllables:
                    conflicts.add(hanzi)
                continue
            unique[hanzi] = syllables

        trie: dict = {}
        for hanzi, syllables in unique.items():
            node = trie
            for char in hanzi:
                node = node.setdefault(char, {})
            # Keep conflicting entries in the trie as an explicit ambiguity;
            # never choose one pronunciation by row order.
            node[None] = None if hanzi in conflicts else syllables

        self.trie = trie
        self.status = {
            "source": self.table_path.name,
            "entries": len(unique),
            "duplicate_rows": duplicate_rows,
            "conflicting_entries": len(conflicts),
            "alignment_exceptions": alignment_exceptions,
            "malformed_rows": malformed_rows,
        }
        logger.info("Loaded Hailu pinyin table: %s", self.status)

    def convert_line(self, text: str) -> dict:
        output: list[str] = []
        oov: list[str] = []
        ambiguous: list[str] = []
        alignment_warnings: list[dict] = []
        pos = 0
        last_was_romanization = False

        def append_romanization(value: str) -> None:
            nonlocal last_was_romanization
            if last_was_romanization or (output and output[-1] and output[-1][-1].isalnum() and value and value[0].isalnum()):
                output.append(" ")
            output.append(value)
            last_was_romanization = True

        while pos < len(text):
            node = self.trie
            cursor = pos
            best: tuple[int, tuple[str, ...] | None] | None = None
            while cursor < len(text) and text[cursor] in node:
                node = node[text[cursor]]
                cursor += 1
                if None in node:
                    best = (cursor, node[None])

            if best is not None:
                end, syllables = best
                phrase = text[pos:end]
                if syllables is None:
                    ambiguous.append(phrase)
                    append_romanization(f"〔異讀待確認：{phrase}〕")
                else:
                    append_romanization(" ".join(syllables))
                    if sum(_is_han_character(ch) for ch in phrase) != len(syllables):
                        alignment_warnings.append({"text": phrase, "message": "字數與表內音節數不同，請人工確認對齊"})
                pos = end
                continue

            char = text[pos]
            if _is_han_character(char):
                oov.append(char)
                append_romanization(f"〔未收錄字：{char}〕")
            else:
                output.append(char)
                last_was_romanization = False
            pos += 1

        return {
            "text": "".join(output),
            "oov": list(dict.fromkeys(oov)),
            "ambiguous": list(dict.fromkeys(ambiguous)),
            "alignment_warnings": alignment_warnings,
        }
