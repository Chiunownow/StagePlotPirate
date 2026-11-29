import json
import re
import struct
from pathlib import Path

import cv2
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
IMAGE_ROOT = ROOT / "src" / "img"
OUTPUT = ROOT / "app" / "assets.json"
ARTWORK_OUTPUT = ROOT / "app" / "artwork"
UPSCALE = 2
TONAL_LAYERS = (
    (250, "#d0d0d0"),
    (205, "#a0a0a0"),
    (160, "#686868"),
    (110, "#303030"),
)

CATEGORIES = {
    "agt": ("Acoustic guitar", "木吉他", "instrument"),
    "artist": ("Performers", "演奏者", "performer"),
    "bass": ("Bass & bass amps", "贝斯与贝斯音箱", "bass"),
    "choir": ("Choirs & risers", "合唱团与升高台", "riser"),
    "device": ("Audio devices", "音频设备", "audio"),
    "dj": ("DJ equipment", "DJ 设备", "dj"),
    "drum": ("Drum kits", "鼓组", "drums"),
    "egt": ("Electric guitar & guitar amps", "电吉他与吉他音箱", "guitar"),
    "equipment": ("Stage & rigging", "舞台与吊挂设备", "stage"),
    "gt_stand": ("Guitar stands", "吉他架", "stand"),
    "io": ("Audio & video connectors", "音视频接口", "connector"),
    "keyborad": ("Keyboards", "键盘乐器", "keyboard"),
    "mic": ("Microphones", "麦克风", "mic"),
    "mic_stand": ("Microphone stands", "话筒架", "stand"),
    "monitor": ("Stage monitors", "舞台返听", "monitor"),
    "music_stand": ("Music stands", "乐谱架", "stand"),
    "pedal": ("Effects & pedalboards", "效果器与踏板", "pedal"),
    "percussion": ("Percussion instruments", "打击乐器", "percussion"),
    "piano": ("Pianos & organs", "钢琴与风琴", "piano"),
    "pluck": ("Plucked string instruments", "拨弦乐器", "instrument"),
    "power": ("Power & electrical", "电源与电气", "power"),
    "saxphone": ("Saxophones", "萨克斯", "sax"),
    "seat": ("Seating", "座椅", "seat"),
    "singer": ("Singers", "歌手", "vocals"),
    "speaker": ("Speakers & PA", "音箱与扩声", "speaker"),
    "string": ("Bowed string instruments", "弓弦乐器", "strings"),
    "synth": ("Synthesizers", "合成器", "keyboard"),
    "table": ("Tables & stage items", "桌子与舞台用品", "table"),
    "wind": ("Wind instruments", "管乐器", "wind"),
}

ORIENTATION_SUFFIXES = ("Back", "LA", "LB", "RA", "RB", "L", "R", "A", "B")
DISPLAY_OVERRIDES = {
    "acouseated": "Seated Acoustic Guitarist",
    "acousticguitar": "Acoustic Guitar",
    "acousticguitarist": "Acoustic Guitarist",
    "dobroplayer": "Dobro Player",
    "femacostand": "Female Acoustic Guitarist",
    "femacoustic": "Female Acoustic Guitarist",
    "twelvestring": "12-String Guitar",
    "keytarplayer": "Keytar Player",
    "femseated": "Seated Performer",
    "bassist": "Bass Player",
    "beguitarist": "Bass Guitarist",
    "ebassist": "Electric Bass Player",
    "choir": "Choir",
    "mchoir": "Medium Choir",
    "smchoir": "Small Choir",
    "choralriser2": "2-Tier Choir Riser",
    "choralriser3": "3-Tier Choir Riser",
    "choralriser6": "6-Tier Choir Riser",
    "choralriser8": "8-Tier Choir Riser",
    "cdplayer": "CD Player",
    "fan": "Fan",
    "ipad": "iPad",
    "mackie402": "Mackie 402 Mixer",
    "mixer": "Audio Mixer",
    "sampler": "Sampler",
    "djsetup": "DJ Setup",
    "bassdrum": "Bass Drum",
    "crash": "Crash Cymbal",
    "cymbal": "Cymbal",
    "doublekick": "Double Kick Drum",
    "drummat": "Drum Mat",
    "drummer": "Drummer",
    "drummerafrican": "African Drummer",
    "drumshieldone": "Single-Panel Drum Shield",
    "drumshieldtwo": "2-Panel Drum Shield",
    "drumshieldthree": "3-Panel Drum Shield",
    "drumshield_one": "Single-Panel Drum Shield",
    "drumshield_two": "2-Panel Drum Shield",
    "drumshield_three": "3-Panel Drum Shield",
    "edrums": "Electronic Drum Kit",
    "floortom": "Floor Tom",
    "hihat": "Hi-Hat",
    "rototomset": "Rototom Set",
    "throne": "Drum Throne",
    "tom1": "Single Tom",
    "tom2": "Pair of Toms",
    "eguitarist": "Electric Guitarist",
    "electricguitar": "Electric Guitar",
    "femguitarist": "Female Guitarist",
    "nashville": "Nashville Guitar Amp",
    "vox": "Vox Guitar Amp",
    "barricade": "Stage Barricade",
    "bigband": "Big Band",
    "bigbandw": "Big Band with Risers",
    "curtainold": "Curtain",
    "flightcase": "Flight Case",
    "frontto": "Front of Stage",
    "legwing": "Stage Leg and Wing",
    "projectionscreen": "Projection Screen",
    "projectionscreenwider": "Wide Projection Screen",
    "projectionscreenwidest": "Extra-Wide Projection Screen",
    "projectortruss": "Projector Truss",
    "riserfront": "Riser Front",
    "stagedgef": "Stage Edge (Full)",
    "stagedge": "Stage Edge",
    "stagefront": "Stage Front",
    "trussq": "Square Truss",
    "wingright": "Stage Right Wing",
    "doublestand": "Double Guitar Stand",
    "guitaronstand": "Guitar on Stand",
    "guitarron": "Guitarrón",
    "guitarstand": "Guitar Stand",
    "triplestand": "Triple Guitar Stand",
    "doublefemalex": "Dual Female XLR",
    "doublemalex": "Dual Male XLR",
    "femalexlrtoquarter": "Female XLR to 1/4-Inch",
    "femalexlrtoquartertrs": "Female XLR to 1/4-Inch TRS",
    "maletodoublefemale": "Male to Dual Female",
    "quartermale": "1/4-Inch Male Connector",
    "quartermalex": "1/4-Inch Male to XLR",
    "quartertrstomalex": "1/4-Inch TRS to XLR",
    "stagebox12": "12-Channel Stage Box",
    "stagebox16": "16-Channel Stage Box",
    "stagebox24": "24-Channel Stage Box",
    "stagebox8": "8-Channel Stage Box",
    "xlrmerge": "XLR Merger",
    "xlrpowered": "Powered XLR",
    "xlrsplitter": "XLR Splitter",
    "accordionist": "Accordion Player",
    "clavinet": "Clavinet",
    "doublekey": "Dual Keyboard",
    "doublekeystand": "Dual Keyboard Stand",
    "femkeystand": "Female Keyboardist",
    "keyboardist": "Keyboardist",
    "keynostand": "Keyboard without Stand",
    "keystand": "Keyboard Stand",
    "rhodeslegs": "Rhodes Piano with Legs",
    "yamahaCP70": "Yamaha CP-70",
    "yamahaGT2": "Yamaha GT-2",
    "clipon": "Clip-On Microphone",
    "headsetmic": "Headset Microphone",
    "boom57": "Boom Stand with SM57",
    "boomlshort": "Short Left Boom Stand",
    "boomrshort": "Short Right Boom Stand",
    "drumoverhead": "Drum Overhead Microphone",
    "k-mstand": "K&M Microphone Stand",
    "overhead": "Overhead Microphone",
    "stand-no-mic": "Stand without Microphone",
    "standstraight-no-mic": "Straight Stand without Microphone",
    "personal-sys": "Personal Monitor System",
    "iemwired": "Wired In-Ear Monitor",
    "in-ear": "In-Ear Monitor",
    "in_ear": "In-Ear Monitor",
    "personal_sys": "Personal Monitor System",
    "wired_mic": "Wired Microphone",
    "wireless_mic": "Wireless Microphone",
    "linearray": "Line Array",
    "CDplayer": "CD Player",
    "musicstand": "Music Stand",
    "standw2lamps": "Music Stand with Two Lamps",
    "standwlamp": "Music Stand with Lamp",
    "vocal2": "Two Vocalists",
    "pedalboard": "Effects Pedalboard",
    "cajavallenata": "Vallenato Caja",
    "cajon": "Cajón",
    "femperc": "Female Percussionist",
    "guiradomenicana": "Dominican Güira",
    "percussionist": "Percussionist",
    "percussionistone": "Single Percussionist",
    "percussionpad": "Electronic Percussion Pad",
    "sixbass": "Six Bass Drums",
    "steelpan": "Steel Pan",
    "timpaniset": "Timpani Set",
    "tubularbells": "Tubular Bells",
    "timpani1": "Single Timpani",
    "timpani2": "Pair of Timpani",
    "timpani3": "Three Timpani",
    "timpani4": "Four Timpani",
    "grandpiano": "Grand Piano",
    "grandpiano1": "Grand Piano",
    "pplayer": "Piano Player",
    "upright": "Upright Piano",
    "acouwhite": "White Acoustic Guitar",
    "acubassist": "Acoustic Bass Player",
    "azerisaz": "Azeri Saz",
    "banjoguy": "Banjo Player",
    "dulcimerplayer": "Dulcimer Player",
    "lapsteel": "Lap Steel Guitar",
    "mandoman": "Mandolin Player",
    "zinfoniaplayer": "Zinfonia Player",
    "electric240uk": "UK 240V Power Outlet",
    "electric240uk4": "Four UK 240V Power Outlets",
    "electric4": "Four Power Outlets",
    "euro4": "Four European Power Outlets",
    "altosax": "Alto Saxophone",
    "baritonesax": "Baritone Saxophone",
    "saxman": "Saxophone Player",
    "saxophonist": "Saxophonist",
    "sopranosax": "Soprano Saxophone",
    "sopranosaxplayer": "Soprano Saxophonist",
    "barstool": "Bar Stool",
    "orchseat": "Orchestra Seat",
    "pianobench": "Piano Bench",
    "smallermains": "Compact Main Speakers",
    "speaknsubwstand": "Speaker and Subwoofer Stand",
    "speakwstand": "Speaker with Stand",
    "stageplotproleft": "StagePlotPro Left Speaker",
    "stageplotprologo": "StagePlotPro Logo",
    "stringbass": "Double Bass",
    "violinist": "Violinist",
    "guitarsynth": "Guitar Synthesizer",
    "podium": "Lectern",
    "podium-mic": "Lectern with Microphone",
    "rectable": "Rectangular Table",
    "roundtable": "Round Table",
    "tamboradomenicana": "Dominican Tambora",
    "tamboralegre": "Tambora Alegre",
    "trumpetplayer": "Trumpet Player",
    "bassclarinet": "Bass Clarinet",
    "contrabassoon": "Contrabassoon",
    "contraclarinet": "Contrabass Clarinet",
    "DI": "DI Box",
    "DJM800": "Pioneer DJM-800",
    "DJsetup": "DJ Setup",
    "DJsetup3": "Three-Deck DJ Setup",
    "Fantom": "Roland Fantom",
    "HammondB3": "Hammond B-3",
    "HammondC": "Hammond C-3",
    "KorgSV-1": "Korg SV-1",
    "Marshall412A": "Marshall 4x12 Cabinet",
    "MarshallCabs": "Marshall Speaker Cabinets",
    "marshall": "Marshall Guitar Amp",
    "marshallhead": "Marshall Amp Head",
    "eighttens": "Ampeg 8x10 Cabinet",
    "fourtens": "Ampeg 4x10 Cabinet",
    "NeumannU87": "Neumann U87",
    "P_Bass": "Precision Bass",
    "PioneerCDJ2000": "Pioneer CDJ-2000",
    "SL1200": "Technics SL-1200",
    "XLR": "XLR Connector",
    "XLRmale": "XLR Male Connector",
    "BoseB2": "Bose B2 Bass Module",
    "BoseL1": "Bose L1 PA",
    "FenderAmp": "Fender Guitar Amp",
    "Ampeg": "Ampeg Bass Amp",
    "BassAmp": "Bass Amp",
    "BlondeBassman": "Fender Bassman Amp",
    "Marshall412": "Marshall Guitar Amp",
    "Nashville": "Nashville Guitar Amp",
    "vox": "Vox Guitar Amp",
}
DISPLAY_OVERRIDES_CASEFOLD = {
    key.casefold(): value for key, value in DISPLAY_OVERRIDES.items()
}

CATEGORY_SEARCH_TERMS_ZH = {
    "agt": ["木吉他", "原声吉他", "民谣吉他", "吉他"],
    "artist": ["乐手", "人物", "演奏者"],
    "bass": ["贝斯", "低音吉他", "贝斯音箱"],
    "choir": ["合唱", "合唱团", "合唱台"],
    "device": ["音频设备", "调音台", "混音器"],
    "dj": ["DJ", "打碟", "唱盘"],
    "drum": ["鼓", "鼓组", "架子鼓", "鼓手"],
    "egt": ["电吉他", "吉他", "吉他音箱"],
    "equipment": ["舞台", "舞台设备", "桁架"],
    "gt_stand": ["吉他架", "吉他支架"],
    "io": ["接口", "接头", "线缆", "卡侬", "XLR"],
    "keyborad": ["键盘", "键盘乐器", "电子琴"],
    "mic": ["麦克风", "话筒", "麦"],
    "mic_stand": ["话筒架", "麦克风架", "支架"],
    "monitor": ["返听", "监听", "监听音箱"],
    "music_stand": ["乐谱架", "谱架"],
    "pedal": ["效果器", "踏板", "吉他踏板"],
    "percussion": ["打击乐", "打击乐器"],
    "piano": ["钢琴", "风琴", "键盘"],
    "pluck": ["拨弦乐器", "吉他", "弦乐器"],
    "power": ["电源", "插座", "电力"],
    "saxphone": ["萨克斯", "萨克斯风"],
    "seat": ["座椅", "椅子", "凳子"],
    "singer": ["歌手", "主唱", "人声"],
    "speaker": ["音箱", "音响", "扩声", "PA"],
    "string": ["弦乐", "弦乐器", "小提琴", "大提琴"],
    "synth": ["合成器", "鼓机"],
    "table": ["桌子", "舞台用品", "讲台"],
    "wind": ["管乐", "管乐器", "长笛", "萨克斯"],
}

ITEM_SEARCH_TERMS_ZH = {
    "FenderAmp": ["芬达", "吉他音箱"],
    "Marshall412": ["马歇尔", "吉他音箱"],
    "Marshall412A": ["马歇尔", "音箱箱体"],
    "MarshallCabs": ["马歇尔", "音箱箱体"],
    "Marshall": ["马歇尔", "吉他音箱"],
    "Ampeg": ["阿姆佩格", "贝斯音箱"],
    "BoseB2": ["博士", "低音音箱"],
    "BoseL1": ["博士", "线阵音箱"],
    "P_Bass": ["贝斯", "电贝斯"],
    "electricguitar": ["电吉他"],
    "acousticguitar": ["木吉他", "原声吉他"],
    "edrums": ["电子鼓", "鼓组"],
    "Fantom": ["罗兰", "合成器"],
    "HammondB3": ["哈蒙德", "风琴"],
    "HammondC": ["哈蒙德", "风琴"],
    "KorgSV-1": ["科克", "键盘"],
    "PioneerCDJ2000": ["先锋", "打碟机"],
    "DJM800": ["先锋", "调音台"],
    "SL1200": ["铁三角", "唱盘"],
    "NeumannU87": ["纽曼", "电容麦克风"],
}
ITEM_SEARCH_TERMS_ZH_CASEFOLD = {
    key.casefold(): value for key, value in ITEM_SEARCH_TERMS_ZH.items()
}


def canonical_name(stem, available):
    name = stem
    changed = True
    while changed:
        changed = False
        for suffix in ORIENTATION_SUFFIXES:
            matches = name.lower().endswith("back") if suffix == "Back" else name.endswith(suffix)
            if not matches:
                continue
            base = name[:-len(suffix)]
            if not base:
                continue
            if suffix.upper() not in ("A", "B") or base.casefold() in available:
                name = base
                changed = True
                break
    return name


def display_name(stem):
    if stem.casefold() in DISPLAY_OVERRIDES_CASEFOLD:
        return DISPLAY_OVERRIDES_CASEFOLD[stem.casefold()]
    value = re.sub(r"([a-z])([A-Z])", r"\1 \2", stem)
    value = re.sub(r"([A-Z])([A-Z][a-z])", r"\1 \2", value)
    value = re.sub(r"([0-9])([A-Za-z])", r"\1 \2", value)
    value = re.sub(r"[_-]+", " ", value)
    value = " ".join(value.split())
    if value.casefold() == stem.casefold() and " " not in value:
        value = value.title()
    return value.title()


def equipment_type(folder, stem, default):
    label = display_name(stem).casefold()
    if folder in {"egt", "bass"} and (
        re.search(r"\b(?:amp|amplifier|cabinet|cabinets|cabs)\b", label)
        or stem.casefold() in {"eighttens", "fourtens"}
    ):
        return "amp"
    if folder == "device":
        if re.search(r"\bdi\b", label):
            return "di"
        if "mixer" in label or label == "mackie402":
            return "mixer"
    return default


def image_dimensions(path):
    with path.open("rb") as image:
        header = image.read(24)
    if header[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"Not a PNG file: {path}")
    return struct.unpack(">II", header[16:24])


def contour_path(contour):
    points = cv2.approxPolyDP(contour, 3.2, True)[:, 0, :].astype(float)
    if len(points) < 3:
        return ""

    def format_point(point):
        return f"{point[0]:.0f} {point[1]:.0f}"

    commands = [f"M {format_point(points[0])}"]
    count = len(points)
    for index in range(count):
        previous = points[(index - 1) % count]
        start = points[index]
        end = points[(index + 1) % count]
        following = points[(index + 2) % count]

        start_tangent = (end - previous) / 6
        end_tangent = (following - start) / 6
        start_before = previous - start
        start_after = end - start
        end_before = start - end
        end_after = following - end
        start_corner = np.dot(start_before, start_after) > (
            -0.65 * np.linalg.norm(start_before) * np.linalg.norm(start_after)
        )
        end_corner = np.dot(end_before, end_after) > (
            -0.65 * np.linalg.norm(end_before) * np.linalg.norm(end_after)
        )
        control1 = start if start_corner else start + start_tangent
        control2 = end if end_corner else end - end_tangent
        if index and not start_corner:
            commands.append(f"S {format_point(control2)} {format_point(end)}")
        else:
            commands.append(
                f"C {format_point(control1)} {format_point(control2)} {format_point(end)}"
            )

    commands.append("Z")
    return " ".join(commands)


def generate_artwork(source, destination):
    image = cv2.imread(str(source), cv2.IMREAD_UNCHANGED)
    if image is None:
        raise ValueError(f"Could not read source artwork: {source}")
    height, width = image.shape[:2]
    alpha = image[:, :, 3] if image.ndim == 3 and image.shape[2] == 4 else None
    gray = cv2.cvtColor(image[:, :, :3], cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image

    size = (width * UPSCALE, height * UPSCALE)
    gray = cv2.resize(gray, size, interpolation=cv2.INTER_CUBIC)
    gray = cv2.GaussianBlur(gray, (5, 5), 0.9)
    if alpha is not None:
        alpha = cv2.resize(alpha, size, interpolation=cv2.INTER_CUBIC)
        alpha = cv2.GaussianBlur(alpha, (5, 5), 0.7)

    svg = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {size[0]} {size[1]}">'
    ]
    previous_mask = None
    path_count = 0
    for threshold, color in TONAL_LAYERS:
        mask = cv2.inRange(gray, 0, threshold)
        if alpha is not None:
            mask = cv2.bitwise_and(mask, cv2.inRange(alpha, 50, 255))
        if previous_mask is not None and np.array_equal(mask, previous_mask):
            continue
        previous_mask = mask.copy()

        contours, _ = cv2.findContours(mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
        paths = [
            contour_path(contour)
            for contour in contours
            if abs(cv2.contourArea(contour)) >= 20
        ]
        paths = [path for path in paths if path]
        if paths:
            path_count += len(paths)
            svg.append(
                f'<path fill="{color}" fill-rule="evenodd" d="{" ".join(paths)}"/>'
            )
    if not path_count:
        raise ValueError(f"No vector paths were generated for {source}")
    svg.append("</svg>")
    destination.write_text("".join(svg), encoding="utf-8")


def generate():
    assets = []
    source_total_bytes = 0
    vector_total_bytes = 0
    total_paths = 0
    for folder, (category_en, category_zh, item_type) in CATEGORIES.items():
        directory = IMAGE_ROOT / folder
        paths = sorted(directory.glob("*.png"), key=lambda path: path.name.casefold())
        stems = {path.stem.casefold() for path in paths}
        groups = {}
        for path in paths:
            name = canonical_name(path.stem, stems)
            key = name.casefold()
            if key not in groups or path.stem.casefold() == key:
                groups[key] = (name, path)

        for name, representative in groups.values():
            if representative is None:
                continue
            width, height = image_dimensions(representative)
            asset_id = re.sub(r"[^a-z0-9]+", "-", f"{folder}-{name}".lower()).strip("-")
            label = display_name(name)
            source_total_bytes += representative.stat().st_size
            vector_path = ARTWORK_OUTPUT / f"{asset_id}.svg"
            ARTWORK_OUTPUT.mkdir(parents=True, exist_ok=True)
            generate_artwork(representative, vector_path)
            total_paths += vector_path.read_text(encoding="utf-8").count("<path")
            vector_total_bytes += vector_path.stat().st_size
            assets.append({
                "id": asset_id,
                "type": equipment_type(folder, name, item_type),
                "label": label,
                "labelZh": label,
                "searchTerms": sorted(set(
                    CATEGORY_SEARCH_TERMS_ZH.get(folder, [])
                    + ITEM_SEARCH_TERMS_ZH_CASEFOLD.get(name.casefold(), [])
                )),
                "category": folder,
                "categoryLabel": category_en,
                "categoryLabelZh": category_zh,
                "src": vector_path.relative_to(ROOT).as_posix(),
                "width": width,
                "height": height,
            })

    OUTPUT.write_text(json.dumps(assets, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Generated {len(assets)} vector assets in {ARTWORK_OUTPUT.relative_to(ROOT)}")
    print(f"Generated catalog in {OUTPUT.relative_to(ROOT)}")
    print(f"Artwork size: {source_total_bytes:,} PNG bytes -> {vector_total_bytes:,} SVG bytes")
    print(f"Generated {total_paths:,} simplified paths across {len(assets)} illustrations")


if __name__ == "__main__":
    generate()
