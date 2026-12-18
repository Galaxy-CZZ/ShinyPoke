import io
a = io.open("轮次05_战前.txt", encoding="utf-8").read()
b = io.open("轮次05_战后.txt", encoding="utf-8").read()
io.open("_chapter_dump.txt", "w", encoding="utf-8").write("=== 战前 ===\n" + a + "\n=== 战后 ===\n" + b)
print("ok")