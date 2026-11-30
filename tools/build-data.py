#!/usr/bin/env python3
"""Natural Earth の admin-1 GeoJSON から js/data.js を生成する。

使い方:
  curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
  python3 tools/build-data.py ne_10m_admin_1_states_provinces.geojson js/data.js

地図データ: Natural Earth (public domain) https://www.naturalearthdata.com/
"""
import json
import math
import sys

# code, 都道府県名, よみ, 県庁所在地, よみ, 緯度, 経度（都道府県庁の位置）
PREFS = [
    (1, "北海道", "ほっかいどう", "札幌市", "さっぽろし", 43.0642, 141.3469),
    (2, "青森県", "あおもりけん", "青森市", "あおもりし", 40.8244, 140.7400),
    (3, "岩手県", "いわてけん", "盛岡市", "もりおかし", 39.7036, 141.1527),
    (4, "宮城県", "みやぎけん", "仙台市", "せんだいし", 38.2688, 140.8721),
    (5, "秋田県", "あきたけん", "秋田市", "あきたし", 39.7186, 140.1024),
    (6, "山形県", "やまがたけん", "山形市", "やまがたし", 38.2404, 140.3633),
    (7, "福島県", "ふくしまけん", "福島市", "ふくしまし", 37.7503, 140.4676),
    (8, "茨城県", "いばらきけん", "水戸市", "みとし", 36.3418, 140.4468),
    (9, "栃木県", "とちぎけん", "宇都宮市", "うつのみやし", 36.5657, 139.8836),
    (10, "群馬県", "ぐんまけん", "前橋市", "まえばしし", 36.3911, 139.0608),
    (11, "埼玉県", "さいたまけん", "さいたま市", "さいたまし", 35.8570, 139.6489),
    (12, "千葉県", "ちばけん", "千葉市", "ちばし", 35.6047, 140.1233),
    (13, "東京都", "とうきょうと", "東京（新宿区）", "とうきょう（しんじゅくく）", 35.6895, 139.6917),
    (14, "神奈川県", "かながわけん", "横浜市", "よこはまし", 35.4478, 139.6425),
    (15, "新潟県", "にいがたけん", "新潟市", "にいがたし", 37.9026, 139.0232),
    (16, "富山県", "とやまけん", "富山市", "とやまし", 36.6953, 137.2113),
    (17, "石川県", "いしかわけん", "金沢市", "かなざわし", 36.5947, 136.6256),
    (18, "福井県", "ふくいけん", "福井市", "ふくいし", 36.0652, 136.2216),
    (19, "山梨県", "やまなしけん", "甲府市", "こうふし", 35.6642, 138.5684),
    (20, "長野県", "ながのけん", "長野市", "ながのし", 36.6513, 138.1810),
    (21, "岐阜県", "ぎふけん", "岐阜市", "ぎふし", 35.3912, 136.7223),
    (22, "静岡県", "しずおかけん", "静岡市", "しずおかし", 34.9769, 138.3831),
    (23, "愛知県", "あいちけん", "名古屋市", "なごやし", 35.1802, 136.9066),
    (24, "三重県", "みえけん", "津市", "つし", 34.7303, 136.5086),
    (25, "滋賀県", "しがけん", "大津市", "おおつし", 35.0045, 135.8686),
    (26, "京都府", "きょうとふ", "京都市", "きょうとし", 35.0214, 135.7556),
    (27, "大阪府", "おおさかふ", "大阪市", "おおさかし", 34.6863, 135.5200),
    (28, "兵庫県", "ひょうごけん", "神戸市", "こうべし", 34.6913, 135.1830),
    (29, "奈良県", "ならけん", "奈良市", "ならし", 34.6853, 135.8327),
    (30, "和歌山県", "わかやまけん", "和歌山市", "わかやまし", 34.2260, 135.1675),
    (31, "鳥取県", "とっとりけん", "鳥取市", "とっとりし", 35.5039, 134.2377),
    (32, "島根県", "しまねけん", "松江市", "まつえし", 35.4723, 133.0505),
    (33, "岡山県", "おかやまけん", "岡山市", "おかやまし", 34.6618, 133.9344),
    (34, "広島県", "ひろしまけん", "広島市", "ひろしまし", 34.3966, 132.4596),
    (35, "山口県", "やまぐちけん", "山口市", "やまぐちし", 34.1859, 131.4714),
    (36, "徳島県", "とくしまけん", "徳島市", "とくしまし", 34.0658, 134.5593),
    (37, "香川県", "かがわけん", "高松市", "たかまつし", 34.3401, 134.0434),
    (38, "愛媛県", "えひめけん", "松山市", "まつやまし", 33.8416, 132.7657),
    (39, "高知県", "こうちけん", "高知市", "こうちし", 33.5597, 133.5311),
    (40, "福岡県", "ふくおかけん", "福岡市", "ふくおかし", 33.6064, 130.4181),
    (41, "佐賀県", "さがけん", "佐賀市", "さがし", 33.2494, 130.2988),
    (42, "長崎県", "ながさきけん", "長崎市", "ながさきし", 32.7448, 129.8737),
    (43, "熊本県", "くまもとけん", "熊本市", "くまもとし", 32.7898, 130.7417),
    (44, "大分県", "おおいたけん", "大分市", "おおいたし", 33.2382, 131.6126),
    (45, "宮崎県", "みやざきけん", "宮崎市", "みやざきし", 31.9111, 131.4239),
    (46, "鹿児島県", "かごしまけん", "鹿児島市", "かごしまし", 31.5602, 130.5581),
    (47, "沖縄県", "おきなわけん", "那覇市", "なはし", 26.2124, 127.6809),
]

REGIONS = [
    ("tohoku", "北海道・東北", "ほっかいどう・とうほく", range(1, 8)),
    ("kanto", "関東", "かんとう", range(8, 15)),
    ("chubu", "中部", "ちゅうぶ", range(15, 24)),
    ("kinki", "近畿", "きんき", range(24, 31)),
    ("chushikoku", "中国・四国", "ちゅうごく・しこく", range(31, 40)),
    ("kyushu", "九州・沖縄", "きゅうしゅう・おきなわ", range(40, 48)),
]

SCALE = 100.0  # 1度(経度) = 100 単位
LON0 = 122.0
Y0 = 46.0


def merc_y(lat):
    return math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))


def project(lon, lat):
    return ((lon - LON0) * SCALE, (merc_y(Y0) - merc_y(lat)) * SCALE)


def ring_area(ring):
    a = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        a += x1 * y2 - x2 * y1
    return abs(a) / 2


def fmt(v):
    s = f"{v:.1f}"
    return s[:-2] if s.endswith(".0") else s


def main(src, dst):
    with open(src) as f:
        features = json.load(f)["features"]
    geoms = {}
    for ft in features:
        p = ft["properties"]
        code = p.get("iso_3166_2") or ""
        if p.get("iso_a2") == "JP" and code.startswith("JP-"):
            geoms[int(code[3:])] = ft["geometry"]
    assert len(geoms) == 47, len(geoms)

    out = []
    for code, name, kana, cap, cap_kana, lat, lon in PREFS:
        g = geoms[code]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        proj = [[[project(x, y) for x, y in ring] for ring in poly] for poly in polys]
        main_poly = max(proj, key=lambda poly: ring_area(poly[0]))
        xs = [x for x, _ in main_poly[0]]
        ys = [y for _, y in main_poly[0]]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        w, h = x1 - x0, y1 - y0

        parts = []
        for poly in proj:
            for ring in poly:
                pts = []
                for x, y in ring:
                    s = f"{fmt(x)},{fmt(y)}"
                    if not pts or pts[-1] != s:
                        pts.append(s)
                if len(pts) > 1 and pts[0] == pts[-1]:
                    pts.pop()
                if len(pts) >= 3:
                    parts.append("M" + "L".join(pts) + "Z")
        cx, cy = project(lon, lat)
        region = next(r[0] for r in REGIONS if code in r[3])
        out.append({
            "code": code,
            "name": name,
            "kana": kana,
            "capital": cap,
            "capitalKana": cap_kana,
            "region": region,
            "pt": [round(cx, 1), round(cy, 1)],
            "box": [round(x0, 1), round(y0, 1), round(w, 1), round(h, 1)],
            "tol": round(0.14 * math.sqrt(w * h), 1),
            "d": "".join(parts),
        })

    regions = [{"id": r[0], "name": r[1], "kana": r[2]} for r in REGIONS]
    with open(dst, "w") as f:
        f.write("// 自動生成ファイル (tools/build-data.py)。地図データ: Natural Earth (public domain)\n")
        f.write("window.REGIONS = " + json.dumps(regions, ensure_ascii=False) + ";\n")
        f.write("window.PREFS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"wrote {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
