import io, hashlib
for f in ("轮次05_战前.txt", "轮次05_战后.txt"):
    s = io.open(f, encoding="utf-8").read()
    print("=== %s (%d 字) ===" % (f, len(s)))
    print("  首行:", s.split(chr(10))[0][:50])