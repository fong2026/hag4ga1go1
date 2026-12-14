TERMS = {
"warm acoustic guitar":"溫暖木吉他伴奏", "modern Hakka pop ballad":"現代客語流行抒情曲風", "clear female vocals":"清亮女聲演繹",
"piano":"鋼琴伴奏", "intimate vocals":"親密人聲", "upbeat EDM":"輕快電音", "festival synths":"節慶合成器", "joyful vocals":"歡樂人聲",
"folk melody":"民謠旋律", "rock band":"搖滾樂團", "children's song":"親子兒歌", "fresh acoustic folk":"清新民謠", "slow tempo":"慢板", "mid tempo":"中板", "fast tempo":"快板", "Hakka":"客家"
}
def translate_style_zh(prompt: str) -> str:
    pieces=[p.strip() for p in prompt.split(",") if p.strip()]
    translated=[]
    for piece in pieces:
        match=next((zh for en,zh in TERMS.items() if en.lower() in piece.lower()), None)
        translated.append(match or piece)
    return "、".join(dict.fromkeys(translated))
