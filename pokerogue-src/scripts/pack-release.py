#!/usr/bin/env python3
"""把 pokerogue-src/dist 打成可发布的压缩包。

用法：
    python pack-release.py                  # 默认：全量重建 + 保守精简 + 打 zip
    python pack-release.py --incremental    # 只同步变化的文件（改代码后调试用）
    python pack-release.py --full           # 完整包，不做任何裁剪
    python pack-release.py --aggressive     # 连技能动画一起砍
    python pack-release.py --zip-only       # 只压缩现有的 release/ 目录
    python pack-release.py --no-zip         # 只生成目录，不压缩

产出：
    ../battle/release/      解包后的发布目录
    ../battle/release.zip   压缩包
"""

import argparse
import os
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent      # pokerogue-src
DIST = ROOT / "dist"
OUT = ROOT.parent / "battle" / "release"
ZIP = ROOT.parent / "battle" / "release.zip"

# ── 裁剪规则 ────────────────────────────────────────────────
# 保守档：明确不影响玩法的东西
SAFE_TRIM = [
    "locales",          # 单独处理，只留中文和英文
    "images/events",    # 节日活动图
    "audio/bgm/events", # 活动 BGM
    "test",             # 构建残留的测试资源
]

# 激进档：在保守基础上再砍视觉/听觉表现
AGGRESSIVE_TRIM = SAFE_TRIM + [
    "battle-anims",        # 技能命中特效的 JSON 数据
    "audio/battle_anims",  # 技能音效
    "audio/bgm/bw",        # 黑白世代 BGM
]

KEEP_LOCALES = {"zh-Hans", "en"}


def dir_size(p: Path) -> int:
    if not p.exists():
        return 0
    if p.is_file():
        return p.stat().st_size
    return sum(f.stat().st_size for f in p.rglob("*") if f.is_file())


def human(n: int) -> str:
    return f"{n / 1024 / 1024:.1f} MB"


def _needs_copy(src: Path, dst: Path) -> bool:
    """源比目标新或大小不同就认为需要复制。"""
    if not dst.exists():
        return True
    try:
        s, d = src.stat(), dst.stat()
    except OSError:
        return True
    return s.st_size != d.st_size or s.st_mtime > d.st_mtime + 1


def build_release_incremental(scan_all: bool = False) -> None:
    """只把 dist 里新增/变化的文件复制到 release，不动其它内容。

    改一两行 TS 只会让 dist/assets 里的部分 chunk 和 index.html 变化，
    全量重建要清空并复制 723 MB，增量通常只碰几 MB。

    默认只扫 `assets/` 和根目录（构建产物的实际变化范围）。
    图片、音频、字体这些静态资源不参与构建，除非换了素材，
    那时用 `--incremental --all` 强制全扫。
    """
    if not DIST.exists():
        sys.exit(f"找不到 {DIST}，先跑 pnpm build")
    if not OUT.exists():
        print(f"{OUT} 不存在，改用全量构建")
        build_release(full=False, aggressive=False)
        return

    # 构建只会产出 assets/ 和根目录的 html/json，其余目录是静态素材
    STATIC_DIRS = {"images", "audio", "fonts", "battle-anims", "locales"}
    if scan_all:
        candidates = [p for p in DIST.rglob("*") if p.is_file()]
    else:
        candidates = [p for p in DIST.iterdir() if p.is_file()]
        assets = DIST / "assets"
        if assets.exists():
            candidates.extend(p for p in assets.rglob("*") if p.is_file())

    copied = 0
    copied_bytes = 0
    skipped = 0

    for src in candidates:
        rel = src.relative_to(DIST)
        top = rel.parts[0] if rel.parts else ""
        if not scan_all and top in STATIC_DIRS:
            continue
        if top in ("images/events", "audio/bgm/events", "test"):
            continue
        if top == "locales" and len(rel.parts) > 1 and rel.parts[1] not in KEEP_LOCALES:
            continue

        # 图片哈希表由 release 自己维护，不要被 vite 的 build manifest 顶掉
        if rel.as_posix() == "manifest.json":
            continue

        dst = OUT / rel
        if not _needs_copy(src, dst):
            skipped += 1
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        copied += 1
        copied_bytes += src.stat().st_size

    scope = "全部文件" if scan_all else "assets/ 和根目录"
    print(f"增量同步（{scope}）：复制 {copied} 个文件（{human(copied_bytes)}），跳过 {skipped} 个")
    print(f"\n发布目录：{OUT}")
    print(f"体积：{human(dir_size(OUT))}")


def build_release(full: bool, aggressive: bool) -> None:
    if not DIST.exists():
        sys.exit(f"找不到 {DIST}，先跑 pnpm build")

    # 保留目录本身：Windows 上目录被当成 cwd 时删不掉，
    # 只清内容可以避免整个打包流程失败。
    if OUT.exists():
        for child in OUT.iterdir():
            if child.is_dir():
                shutil.rmtree(child, ignore_errors=True)
            else:
                try:
                    child.unlink()
                except PermissionError:
                    pass
    else:
        OUT.mkdir(parents=True)

    print(f"复制 {DIST} → {OUT} …")
    shutil.copytree(DIST, OUT, dirs_exist_ok=True)

    if full:
        print("完整包，不做裁剪")
    else:
        rules = AGGRESSIVE_TRIM if aggressive else SAFE_TRIM

        # 语言包单独处理
        loc = OUT / "locales"
        if loc.exists():
            removed = 0
            for child in loc.iterdir():
                if child.name not in KEEP_LOCALES:
                    removed += dir_size(child)
                    shutil.rmtree(child) if child.is_dir() else child.unlink()
            print(f"  语言包：保留 {', '.join(sorted(KEEP_LOCALES))}，省 {human(removed)}")

        for rel in rules:
            if rel == "locales":
                continue
            target = OUT / rel
            if target.exists():
                saved = dir_size(target)
                shutil.rmtree(target) if target.is_dir() else target.unlink()
                print(f"  删除 {rel:<22} 省 {human(saved)}")

    # 把启动器复制进去（跳过只用于本机调试的 bat）
    launcher = ROOT / "scripts" / "launcher"
    SKIP = {"launch.bat", "启动游戏.bat"}
    if launcher.exists():
        for f in launcher.iterdir():
            if f.is_file() and f.name not in SKIP:
                shutil.copy2(f, OUT / f.name)
        print("  [launcher] copied %d files" % len(list(launcher.iterdir())))

        # 生成带图标的快捷方式（.vbs 本身不能设图标）
        lnk_path = OUT / "ShinyPoke.lnk"
        vbs = OUT / "start-game.vbs"
        ico = OUT / "shinypoke.ico"
        if vbs.exists() and os.name == "nt":
            ps = (
                "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%s');"
                "$s.TargetPath='wscript.exe';"
                "$s.Arguments='\"%s\"';"
                "$s.WorkingDirectory='%s';"
                "$s.Description='ShinyPoke';"
                "%s"
                "$s.Save()"
            ) % (
                str(lnk_path),
                str(vbs),
                str(OUT),
                ("$s.IconLocation='%s,0';" % str(ico)) if ico.exists() else "",
            )
            rc = os.system('powershell -NoProfile -ExecutionPolicy Bypass -Command "%s"' % ps)
            print("  [shortcut] ShinyPoke.lnk %s" % ("ok" if rc == 0 else "failed"))

    total = dir_size(OUT)
    print(f"\n发布目录：{OUT}")
    print(f"体积：{human(total)}")

    write_manifest()


def make_zip() -> None:
    if not OUT.exists():
        sys.exit(f"找不到 {OUT}，先跑不带 --zip-only 的构建")
    if ZIP.exists():
        ZIP.unlink()

    print(f"\n压缩 → {ZIP} …")
    files = [f for f in OUT.rglob("*") if f.is_file()]
    with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for i, f in enumerate(files, 1):
            zf.write(f, f.relative_to(OUT))
            if i % 5000 == 0:
                print(f"  {i}/{len(files)} …")
    print(f"完成：{ZIP}  {human(ZIP.stat().st_size)}")


# ── 生成 manifest.json ──
# 游戏启动时会 fetch("/manifest.json")，用它给每张图加 ?t=<hash> 绕缓存。
# 没有这个文件时 getCachedUrl 直接返回原 URL，换了图但文件名不变就永远是旧的。
def write_manifest() -> None:
    """全量遍历 release 里的图片，算 md5 写进 manifest.json。

    这个操作要读 17000 多个文件，只在全量构建时跑；
    增量模式图片没变就不重算，避免每次改代码都等这一轮。
    """
    import hashlib
    import json

    manifest = {}
    exts = {".png", ".jpg", ".jpeg", ".webp"}
    skip_tops = {"assets", "locales", "fonts"}

    for root, _dirs, files in os.walk(str(OUT)):
        relpath = os.path.relpath(root, str(OUT)).replace("\\", "/")
        if relpath == ".":
            relpath = ""
        top = relpath.split("/")[0] if relpath else ""
        if top in skip_tops:
            continue
        for fn in files:
            ext = os.path.splitext(fn)[1].lower()
            if ext not in exts:
                continue
            full = os.path.join(root, fn)
            url = "/" + (relpath + "/" + fn if relpath else fn)
            try:
                with open(full, "rb") as fh:
                    manifest[url] = hashlib.md5(fh.read()).hexdigest()[:10]
            except OSError:
                continue

    out = os.path.join(str(OUT), "manifest.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump({"manifest": manifest}, fh, ensure_ascii=False)
    print("manifest.json: %d 条目" % len(manifest))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--full", action="store_true", help="不裁剪")
    ap.add_argument("--aggressive", action="store_true", help="连技能动画一起砍")
    ap.add_argument("--zip-only", action="store_true", help="只压缩已有 release 目录")
    ap.add_argument("--no-zip", action="store_true", help="只生成目录，不压缩")
    ap.add_argument(
        "--incremental",
        action="store_true",
        help="只同步 dist 里变化的文件到 release（改代码后调试用，不清空、不裁剪、不重写 manifest）",
    )
    ap.add_argument(
        "--all",
        action="store_true",
        help="配合 --incremental：连图片/音频/字体一起扫，换了素材时用",
    )
    args = ap.parse_args()

    if args.incremental:
        build_release_incremental(scan_all=args.all)
        if not args.no_zip:
            make_zip()
        return

    if not args.zip_only:
        build_release(args.full, args.aggressive)
    if not args.no_zip:
        make_zip()


if __name__ == "__main__":
    main()
