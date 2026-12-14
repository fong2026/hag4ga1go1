from pathlib import Path
import logging
import re

from openpyxl import load_workbook

logger = logging.getLogger("hakka-studio.excel")

class ExcelLookup:
    def __init__(self, data_dir: Path):
        self.data_dir = data_dir
        self.hanzi = {}
        self.viet = {}
        self.status = {}

    def _read(self, filename: str, key_candidates: tuple[str, ...], value_candidates: tuple[str, ...], fallback: dict):
        path = self.data_dir / filename
        if not path.exists():
            logger.warning("%s not found; using built-in demo map (%d entries)", filename, len(fallback))
            return fallback, {"source": "demo", "columns": [], "rows": len(fallback)}
        ws = load_workbook(path, read_only=True, data_only=True).active
        rows = ws.iter_rows(values_only=True)
        headers = [str(x).strip() if x is not None else "" for x in next(rows, ())]
        norm = {h.lower(): i for i, h in enumerate(headers)}
        ki = next((norm[x] for x in key_candidates if x in norm), None)
        vi = next((norm[x] for x in value_candidates if x in norm), None)
        if ki is None or vi is None:
            logger.warning("%s has unsupported columns %s; using demo map", filename, headers)
            return fallback, {"source": "demo", "columns": headers, "rows": 0, "warning": "欄位名稱不符合預期"}
        result = {}
        for row in rows:
            if len(row) > max(ki, vi) and row[ki] is not None and row[vi] is not None:
                result[str(row[ki]).strip()] = str(row[vi]).strip()
        logger.info("Loaded %s columns=%s rows=%d", filename, headers, len(result))
        return result or fallback, {"source": "excel" if result else "demo", "columns": headers, "rows": len(result)}

    def load(self):
        hanzi_demo = {"月": "ngiˇ", "光": "gongˋ", "照": "zhiau", "在": "cai", "床": "congˋ", "前": "cien", "明": "min", "天": "tien", "上": "songˋ", "山": "sanˋ", "唱": "chong", "个": "ge", "客": "hag", "家": "gaˋ", "人": "ngin", "行": "hang", "路": "lu", "花": "fa", "開": "koi", "香": "hiongˋ", "心": "simˋ", "肚": "duˋ", "想": "siongˋ", "你": "ngi", "好": "hoˋ", "來": "loi", "去": "hi", "聽": "tang", "雨": "rhiˋ", "落": "log", "个": "ge"}
        viet_demo = {"ngiˇ": "ngi", "gongˋ": "gong", "zhiau": "ziau", "cai": "cai", "congˋ": "cong", "cien": "zien", "min": "min", "tien": "tien", "songˋ": "song", "sanˋ": "san", "chong": "chong", "ge": "ge", "hag": "hak", "gaˋ": "ga", "ngin": "ngin", "hang": "hang", "lu": "lu", "fa": "fa", "koi": "koi", "hiongˋ": "hiong", "simˋ": "sim", "duˋ": "du", "siongˋ": "siong", "ngi": "ngi", "hoˋ": "ho", "loi": "loi", "hi": "hi", "tang": "tang", "rhiˋ": "ri", "log": "lok"}
        self.hanzi, hs = self._read("hakka_hanzi_to_pinyin.xlsx", ("hanzi", "漢字", "客語漢字", "詞語"), ("pinyin", "客語拼音", "海陸腔拼音"), hanzi_demo)
        self.viet, vs = self._read("hakka_pinyin_to_viet.xlsx", ("pinyin", "客語拼音", "海陸腔拼音"), ("viet", "vietnamese", "越語標音", "越南語"), viet_demo)
        self.status = {"hanzi_to_pinyin": hs, "pinyin_to_viet": vs}

    @staticmethod
    def _tokens(text: str):
        return re.findall(r"[\u3400-\u9fff]+|[A-Za-zÀ-ỹ]+[ˊˇˋ˙]?|[^\w\s]|\s+", text, re.UNICODE)

    def _convert(self, text: str, mapping: dict, syllable_mode=False):
        keys = sorted(mapping, key=len, reverse=True)
        out, oov = [], []
        for token in self._tokens(text):
            if token.isspace() or not token[0].isalnum():
                out.append(token); continue
            result = []
            pos = 0
            while pos < len(token):
                match = next((k for k in keys if token.startswith(k, pos)), None)
                if match:
                    result.append(mapping[match]); pos += len(match)
                else:
                    # Hanzi falls back one code point at a time. For romanized
                    # input, keep an unregistered syllable together as one OOV.
                    unknown = token[pos:] if syllable_mode else token[pos]
                    result.append(f"[需手動校對]{unknown}"); oov.append(unknown); pos = len(token) if syllable_mode else pos + 1
            out.append(" ".join(result) if len(result) > 1 and not token.startswith(tuple("\u3400")) else "".join(result))
        return {"text": "".join(out), "oov": oov}

    def hanzi_line(self, text: str): return self._convert(text, self.hanzi)
    def viet_line(self, text: str): return self._convert(text, self.viet, syllable_mode=True)
