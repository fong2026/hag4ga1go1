from pathlib import Path
from openpyxl import Workbook

DATA=Path(__file__).parent/"data"
DATA.mkdir(exist_ok=True)
samples={
"hakka_hanzi_to_pinyin.xlsx":("hanzi","pinyin",[("月","ngiˇ"),("光","gongˋ"),("照","zhiau"),("在","cai"),("床","congˋ"),("前","cien"),("明","min"),("天","tien"),("上","songˋ"),("山","sanˋ"),("唱","chong"),("客","hag"),("家","gaˋ"),("人","ngin"),("花","fa"),("開","koi"),("香","hiongˋ"),("心","simˋ"),("肚","duˋ"),("想","siongˋ"),("你","ngi"),("好","hoˋ"),("來","loi"),("去","hi"),("聽","tang"),("雨","rhiˋ"),("落","log"),("桐花","tung fa"),("月光","ngiˇ gongˋ")]),
"hakka_pinyin_to_viet.xlsx":("pinyin","viet",[("ngiˇ","ngi"),("gongˋ","gong"),("zhiau","ziau"),("cai","cai"),("congˋ","cong"),("cien","zien"),("min","min"),("tien","tien"),("songˋ","song"),("sanˋ","san"),("chong","chong"),("hag","hak"),("gaˋ","ga"),("ngin","ngin"),("fa","fa"),("tung","tung"),("koi","koi"),("hiongˋ","hiong"),("simˋ","sim"),("duˋ","du"),("siongˋ","siong"),("ngi","ngi"),("hoˋ","ho"),("loi","loi"),("hi","hi"),("tang","tang"),("rhiˋ","ri"),("log","lok")])}
for name,(a,b,rows) in samples.items():
    path=DATA/name
    if path.exists(): continue
    wb=Workbook(); ws=wb.active; ws.title="hailu"; ws.append([a,b,"accent"])
    for x,y in rows: ws.append([x,y,"海陸腔"])
    wb.save(path); print(f"Created {path} ({len(rows)} rows)")
