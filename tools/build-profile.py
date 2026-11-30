#!/usr/bin/env python3
"""Webクリップ配布用の構成プロファイル (todoufukenquiz.mobileconfig) を生成する。

使い方:
  python3 tools/build-profile.py

公開URLやアイコンを変えたら実行しなおしてコミットする。
"""
import plistlib
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL = "https://yusukeiwaki.github.io/todoufukenquiz/"
IDENTIFIER = "io.github.yusukeiwaki.todoufukenquiz"
LABEL = "県庁クイズ"


def stable_uuid(name):
    # 同じIDで作りなおすと、端末では「更新」として上書きインストールされる
    return str(uuid.uuid5(uuid.NAMESPACE_URL, URL + "#" + name)).upper()


profile = {
    "PayloadType": "Configuration",
    "PayloadVersion": 1,
    "PayloadIdentifier": IDENTIFIER,
    "PayloadUUID": stable_uuid("profile"),
    "PayloadDisplayName": "県庁所在地クイズ",
    "PayloadDescription": "ホーム画面に「県庁クイズ」のアイコンを追加します。",
    "PayloadContent": [
        {
            "PayloadType": "com.apple.webClip.managed",
            "PayloadVersion": 1,
            "PayloadIdentifier": IDENTIFIER + ".webclip",
            "PayloadUUID": stable_uuid("webclip"),
            "PayloadDisplayName": "県庁所在地クイズ",
            "Label": LABEL,
            "URL": URL,
            "Icon": (ROOT / "icons/icon-180.png").read_bytes(),
            "FullScreen": True,
            "IsRemovable": True,
            "Precomposed": True,
        }
    ],
}

out = ROOT / "todoufukenquiz.mobileconfig"
out.write_bytes(plistlib.dumps(profile, fmt=plistlib.FMT_XML, sort_keys=False))
print(f"wrote {out}")
