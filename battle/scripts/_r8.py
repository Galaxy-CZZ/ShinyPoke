import io
out = []
for f in ("轮次08_战前.txt", "轮次08_战后.txt", "轮次05_战后.txt"):
    out.append("=== %s ===" % f)
    out.append(io.open(f, encoding="utf-8").read())
    out.append("")
io.open("_d8.txt", "w", encoding="utf-8").write("\n".join(out))
print("ok")