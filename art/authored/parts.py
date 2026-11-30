"""Hand-authored pixel parts for the two heroes. Every pixel below is placed by hand as a palette letter.
Rows marked sym() are authored as the left half and mirrored to keep faces and robes symmetric."""

def sym(rows, odd=False):
    return [r + (r[-2::-1] if odd else r[::-1]) for r in rows]

PAL_COMMON = {
    'O': '#1a1423', 'E': '#1a1423', 'W': '#ffffff',
    'p': '#f7e8a8', 'P': '#d4483b', 'y': '#fff6c8', 'j': '#7ef0c8',
}
PAL = {
 'nam': {**PAL_COMMON,
    'e': '#17131f', 'h': '#2a2238', 'H': '#4b3d63',
    's': '#f4cfa6', 'S': '#d9a07c', 'k': '#a86a58', 'm': '#c4645e',
    'r': '#d23c40', 'R': '#8a2433', 'q': '#ff7a6a',
    'U': '#14404a', 'T': '#1f6766', 't': '#2f9e8f', 'l': '#7fdcc0',
    'g': '#f0c04e', 'G': '#a8702c',
    'w': '#efe9da', 'v': '#b6ab9e',
    'b': '#6a4630', 'B': '#3c2620', 'n': '#9a6336', 'N': '#5c3a22'},
 'nu': {**PAL_COMMON,
    'e': '#1d1526', 'h': '#3d2c43', 'H': '#6b5577',
    's': '#fbd7bc', 'S': '#e3a98e', 'k': '#b5786a', 'm': '#f08a9a',
    'r': '#ec7f97', 'R': '#a8456a', 'q': '#ffc4d2',
    'U': '#561a3e', 'T': '#8c2a5a', 't': '#c23f78', 'l': '#ee7aa8',
    'g': '#f7d28a', 'G': '#b07a3a',
    'w': '#f6f0f2', 'v': '#cbb8c4',
    'b': '#7f275d', 'B': '#4a1838', 'n': '#f7d28a', 'N': '#b07a3a'},
}
GLOW_KEYS = 'pyj'

# ============================== MALE ==============================
NAM = {}
NAM['head_side'] = [
"......ehhe........",
".....ehHHhe.......",
".....ehHhhe.......",
".....rRgggr.......",
"...eehhhhhhee.....",
"..ehhhHHHHhhhhe...",
".ehhHHHhhhhhhhhe..",
".ehHHhhhhhhhhhhhe.",
"ehhHhhhhhhhhhhhhhe",
"ehhhhhhhhhhhhhhhhe",
"ehhhhhhhhhhhhhhhhs",
"ehhhhhhhhhhhhhhess",
"ehhhhhhhkSshhhesss",
"ehhhhhhkSkshsssEss",
"ehhhhhhhkSsssssEsS",
".ehhhhhhhssssssssk",
".ehhhhhhSssssssms.",
"..ehhhhhkSSsssss..",
"...eehhh.kSSSsS...",
]
NAM['head_front'] = sym([
".......eh",
"......ehH",
"......ehh",
"......rRg",
"....eehhh",
"..eehhhHH",
".ehhhhHHh",
".ehhhHhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhss",
"ehhhhshss",
"ehhheesss",
"kShsEEsss",
"kShsEEsss",
".ehssssss",
".eSssssss",
"..eSsssss",
"...eSSSss",
])
NAM['head_front_fix'] = [(5, 14, 'W'), (11, 14, 'W'), (8, 17, 'm'), (9, 17, 'm')]
NAM['head_back'] = sym([
".......eh",
"......ehH",
"......ehh",
"......rRg",
"....eehhh",
"..eehhhhH",
".ehhhhHHH",
".ehhhHHhh",
"ehhhhHhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"kehhhhhhh",
"kehhhhhhh",
".ehhhhhhh",
".eehhhhhh",
"..eeehhhh",
"....eekSS",
])
NAM['torso_side'] = [
".....sS......",
"..rrrrrrr....",
".rRrrqqrrr...",
".TRRrrrrRtt..",
"TTtttttwwwtl.",
"TTttnttwwtlt.",
"TTttNnttwwlt.",
"TTtttNnttlwt.",
"TTttttNnttlt.",
"TTtttttNnttl.",
"BbbbGgggbbbB.",
"TTtttttgtttl.",
]
NAM['torso_front'] = sym([
"......sS",
"...rrrrr",
"..rRrqqr",
".TtRrrrr",
"TTttnlww",
"TTttNnlw",
"TTtttNnl",
"TTttttNl",
"TTtttttl",
"TTtttttt",
"BBbbbbgG",
"TTtttttt",
])
NAM['torso_back'] = sym([
"......kS",
"...rrrrr",
"..rRrrrr",
".TtRRrrr",
"TTtttttt",
"TTtttttt",
"TTttttTt",
"TTtttttT",
"TTtttttt",
"TTtttttt",
"BBbbbbbb",
"TTtttttt",
])
# hem variants: 0 stand, 1 stride, 2 wide stance
NAM['skirt_side'] = {
0: ["TTtttttttltl.", "TTtttttttltl.", "TTttttttttlt.", "TTttttttttlt.", "GGgggggggggg."],
1: ["TTtttttttltl.", "TTtttttttltl.", "TTttttttttltl", "TTtttttttttlt", "GGggggggggggg"],
2: ["TTtttttttltl.", "TTttttttttlt.", "TTtttttttttlt", "UTTtttttttttl", "GGGgggggggggg"],
}
NAM['skirt_front'] = {
0: sym(["TTtttttl", "TTtttttl", "TTttttlw", "TTttttlw", "GGgggggw"]),
1: sym(["TTtttttl", "TTtttttl", "TTttttlw", "TTtttlww", "GGgggglw"]),
}
NAM['skirt_back'] = {
0: sym(["TTtttttt", "TTtttttt", "TTtttttT", "TTtttttT", "GGgggggG"]),
1: sym(["TTtttttt", "TTtttttt", "TTttttTt", "TTtttTtt", "GGgggGgg"]),
}
NAM['scarf_tail'] = [
["rrr.......", "RrrRr.....", "..RRrrr...", "....RRrr..", "......RR.."],
["rrrr......", "RRrrrr....", "...RRrrr..", ".....RRrr.", "......RR.."],
["rrrrr.....", "RRRrrrr...", "....RRrrrr", ".......RRr"],
]
NAM['scarf_back'] = [
["rr", "Rr", "rR", "Rr", ".R"],
["rr", "rR", "Rr", "rR", "R."],
["rr", "Rr", "Rr", "rR", "rR"],
]
NAM['bag_side'] = ["NnnN", "nnnn", "NgnN", "NNNN"]

# ============================== FEMALE ==============================
NU = {}
NU['head_side'] = [
"..ehhe............",
".ehHHhe...........",
".ehHhhegG.........",
"..ehhhe.Gg........",
"...eehhhhhhee.....",
"..ehhhHHHHhhhhe...",
".ehhHHHhhhhhhhhe..",
".ehHHhhhhhhhhhhhe.",
"ehhHhhhhhhhhhhhhhe",
"ehhhhhhhhhhhhhhhhe",
"ehhhhhhhhhhhhhhhhs",
"ehhhhhhhhhhhhhhess",
"ehhhhhhhhhhhhheess",
"ehhhhhhhhrhhhssEss",
"ehhhhhhhrqrhhssEsS",
"ehhhhhhhhrhhhsmssk",
"ehhhhhhhhhhhsssss.",
"ehhhhhhhhhhkSsss..",
"ehhhhhhh..kSSSs...",
]
NU['head_front'] = sym([
"........e",
"......eeh",
"....eehhH",
"...ehhhHH",
"..ehhhHHh",
".ehhhHHhh",
".ehhHhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhs",
"ehhhhhhss",
"ehhhhshss",
"ehheessss",
"ehhsEEsss",
"ehhsEEsss",
"ehhsmssss",
"ehhSsssss",
"ehheSssss",
"ehh.eSSss",
])
NU['head_front_fix'] = [(5, 14, 'W'), (11, 14, 'W'), (8, 17, 'k'), (9, 17, 'k'), (14, 2, 'G'), (15, 3, 'g'), (13, 2, 'r'), (12, 3, 'q'), (13, 3, 'r')]
NU['head_back'] = sym([
"........e",
"......eeh",
"....eehhh",
"...ehhhhH",
"..ehhhhHH",
".ehhhhHHh",
".ehhhHhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhgGg",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
"ehhhhhhhh",
])
NU['head_back_fix'] = [(13, 2, 'r'), (12, 3, 'q'), (13, 3, 'r'), (14, 2, 'G')]
# long hair hanging behind the body (side view), sways via variant
NU['hair_side'] = [
["ehhh.", "ehhh.", "ehHh.", "ehHh.", "ehhh.", "ehhh.", "ehhHh", "ehhHh", ".ehhh", ".ehhh", ".ehhe", "..ehe", "..ee."],
["ehhh.", "ehhh.", "ehHh.", "ehHh.", "ehhh.", "eehhh", "eehHh", ".ehHh", ".ehhh", "..ehh", "..ehe", "...ee", "....."],
["ehhh.", "ehhh.", "ehHh.", "ehHh.", "ehhh.", "ehhh.", "ehhh.", "ehHh.", "ehHh.", "ehhh.", "ehhe.", ".ehe.", ".ee.."],
]
# long hair seen from behind (drawn over the back)
NU['hair_back'] = [
sym(["ehhhhhhh", "ehhhHhhh", "ehhhHhhh", "ehhhhHhh", "ehhhhHhh", "ehhhhhhh", "ehhhhhhh", "ehhhhhhh", ".ehhhhhh", ".ehhhhhh", "..ehhhhh", "...eehhh", ".....eee"]),
sym(["ehhhhhhh", "ehhhHhhh", "ehhhHhhh", "ehhhhHhh", "ehhhhHhh", "ehhhhhhh", "ehhhhhhh", ".ehhhhhh", ".ehhhhhh", "..ehhhhh", "...ehhhh", "....eehh", "......ee"]),
]
NU['hair_front_strands'] = ["eh", "eh", "eh", "eh", "eh", "e."]
NU['torso_side'] = [
".....sS......",
"....ggg......",
"...TwwwGt....",
"..TTtwwwgt...",
"TTttttwwgtl..",
"TTtttttwgtlt.",
"TTttttttwglt.",
"TTttttttgwlt.",
"TTtttttttgwt.",
"TTttttttttgl.",
"GGggggqggggG.",
"RRrrrrqrrrrR.",
"TTttttqttttl.",
]
NU['torso_front'] = sym([
"......sS",
".....ggw",
"...TTtgw",
"..TTtttg",
"TTttttgw",
"TTtttttg",
"TTtttttt",
"TTtttttl",
"TTtttttl",
"TTtttttl",
"GGgggggq",
"RRrrrrrq",
"TTtttttl",
])
NU['torso_back'] = sym([
"......kS",
".....ggg",
"...TTttt",
"..TTtttt",
"TTtttttt",
"TTtttttt",
"TTtttttt",
"TTtttttt",
"TTtttttt",
"TTtttttt",
"GGgggggg",
"RRrrrrqq",
"TTtttttt",
])
_ns = ["TTtttttttltl.", "TTtttttttltl.", "TTtttttttltl.", "TTttttttttlt.", "TTttttttttlt.", "TTttttttttlt.", "TTtttttttttl."]
NU['skirt_side'] = {
0: _ns + ["TTtttttttttl.", "TTtttttttttl.", "GGggggggggggg"],
1: _ns + ["TTttttttttttl", "TTttttttttttl", "GGggggggggggg"],
2: _ns + ["TTttttttttttl", "UTTtttttttttl", "GGGgggggggggg"],
}
NU['skirt_front'] = {
0: sym(["TTtttttl", "TTtttttl", "TTttttlw", "TTttttlw", "TTttttlw", "TTtttlww", "TTtttlww", "TTtttlww", "TTttlwww", "GGgggwww"]),
1: sym(["TTtttttl", "TTtttttl", "TTttttlw", "TTttttlw", "TTttttlw", "TTtttlww", "TTtttlww", "TTttlwww", "TTtlwwww", "GGgwwwww"]),
}
NU['skirt_back'] = {
0: sym(["TTtttttt", "TTtttttt", "TTtttttT", "TTtttttT", "TTtttttT", "TTttttTt", "TTttttTt", "TTttttTt", "TTttttTt", "GGggggGg"]),
1: sym(["TTtttttt", "TTtttttt", "TTttttTt", "TTttttTt", "TTtttTtt", "TTtttTtt", "TTttTttt", "TTttTttt", "TTttTttt", "GGggGggg"]),
}
NU['ribbon_tail'] = [
["qr..", "rR..", ".rR.", ".Rr.", "..R."],
["qr..", "rR..", "rR..", ".rR.", ".rR."],
["qr..", "Rr..", ".rr.", "..rR", "...R"],
]

CHARS = {'nam': NAM, 'nu': NU}

TALIS = ["OOOO", "OppO", "OPpO", "OpPO", "OppO", "OOOO"]
GLOW = ["..y..", ".yyy.", "yyjyy", ".yyy.", "..y.."]
GLOW_BIG = ["...y...", "..yjy..", ".yjjjy.", "yjjpjjy", ".yjjjy.", "..yjy..", "...y..."]

def check():
    for cn, C in CHARS.items():
        for k, v in C.items():
            if k.endswith('_fix'): continue
            groups = v.values() if isinstance(v, dict) else (v if v and isinstance(v[0], list) else [v])
            for g in groups:
                ws = {len(r) for r in g}
                if len(ws) != 1: print('WIDTH MISMATCH', cn, k, [len(r) for r in g])
                for r in g:
                    for ch in r:
                        if ch not in '. ' and ch not in PAL[cn]: print('BAD LETTER', cn, k, ch)
if __name__ == '__main__': check(); print('ok')
