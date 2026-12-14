import json
import sqlite3
from pathlib import Path

SAMPLES = [
    {"title":"靜夜思（海陸民謠版）","icon":"🌙","hanzi":"月光照在床前\n舉頭望明月","pinyin":"ngiˇ gongˋ zhiau cai congˋ cien\ngiˋ teu mongˇ min ngiˇ","style_prompt":"warm acoustic guitar, modern Hakka folk ballad, intimate vocals","lyric_prompt":"[Verse 1]\nngiˇ gongˋ zhiau cai congˋ cien","style_zh":"溫暖木吉他、現代客家民謠、親密人聲","view_count":128},
    {"title":"桐花五月雪（現代抒情）","icon":"🌸","hanzi":"桐花開香\n心肚想家人","pinyin":"tung fa koi hiongˋ\nsimˋ duˋ siongˋ gaˋ ngin","style_prompt":"modern Hakka pop ballad, piano, clear female vocals","lyric_prompt":"[Chorus]\ntung fa koi hiong","style_zh":"現代客語流行抒情、鋼琴、清亮女聲","view_count":86},
    {"title":"客家山歌電音派對","icon":"🎧","hanzi":"上山唱个山歌\n大家行來跳舞","pinyin":"songˋ sanˋ chong ge sanˋ go\nda gaˋ hang loi tiau vu","style_prompt":"Hakka folk melody, upbeat EDM, festival synths, joyful vocals","lyric_prompt":"[Chorus]\nsong san chong ge","style_zh":"客家山歌旋律、輕快電音、節慶合成器、歡樂人聲","view_count":54}
]

class WorksDB:
    def __init__(self, path: Path): self.path = path
    def connect(self):
        c=sqlite3.connect(self.path); c.row_factory=sqlite3.Row; return c
    def initialize(self):
        with self.connect() as c:
            c.execute("""CREATE TABLE IF NOT EXISTS works(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,creator_name TEXT NOT NULL DEFAULT '',icon TEXT,audio_url TEXT,hanzi TEXT,pinyin TEXT,suno_romanization TEXT NOT NULL DEFAULT '',style_prompt TEXT,lyric_prompt TEXT,style_zh TEXT,view_count INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP)""")
            columns = {row[1] for row in c.execute("PRAGMA table_info(works)")}
            if "creator_name" not in columns:
                c.execute("ALTER TABLE works ADD COLUMN creator_name TEXT NOT NULL DEFAULT ''")
            if "suno_romanization" not in columns:
                c.execute("ALTER TABLE works ADD COLUMN suno_romanization TEXT NOT NULL DEFAULT ''")
            if c.execute("SELECT COUNT(*) FROM works").fetchone()[0] == 0:
                for s in SAMPLES:
                    fields = "title,icon,audio_url,hanzi,pinyin,style_prompt,lyric_prompt,style_zh,view_count"
                    values = [s.get(k, "") for k in fields.split(",")]
                    c.execute(f"INSERT INTO works({fields}) VALUES ({','.join('?' for _ in values)})", values)
    def list_works(self):
        with self.connect() as c: return [dict(r) for r in c.execute("SELECT * FROM works ORDER BY view_count DESC,created_at DESC,id DESC")]
    def get_work(self, work_id, increment=False):
        with self.connect() as c:
            if increment: c.execute("UPDATE works SET view_count=view_count+1 WHERE id=?", (work_id,))
            row=c.execute("SELECT * FROM works WHERE id=?",(work_id,)).fetchone()
            return dict(row) if row else None
    def create_work(self, item):
        keys=("title","creator_name","icon","audio_url","hanzi","pinyin","suno_romanization","style_prompt","lyric_prompt","style_zh")
        with self.connect() as c:
            cur=c.execute(f"INSERT INTO works({','.join(keys)}) VALUES ({','.join('?' for _ in keys)})",[item.get(k,"") for k in keys])
            return dict(c.execute("SELECT * FROM works WHERE id=?",(cur.lastrowid,)).fetchone())
