const WRAP_SPACES = /([ \u200b\u3000])/u;
const SPECIAL_WRAP_SPACES = /[\u200b\u3000]/u;

export function hasSpecialWrapSpace(text: string): boolean {
  return SPECIAL_WRAP_SPACES.test(text);
}

export function wrapTextAtSpaces(text: string, maxWidth: number, measureLine: (line: string) => number): string {
  const wrapLine = (line: string) => {
    const parts = line.split(WRAP_SPACES);
    const wrappedLines: string[] = [];
    let outputLine = "";
    let currentLine = "";
    let separator = "";

    for (const part of parts) {
      if (part === " " || part === "\u200b" || part === "\u3000") {
        separator += part;
        continue;
      }

      const nextLine = currentLine ? `${currentLine}${separator}${part}` : part;
      if (currentLine && measureLine(nextLine) > maxWidth) {
        wrappedLines.push(outputLine);
        outputLine = part;
        currentLine = part;
      } else {
        outputLine += `${separator}${part}`;
        currentLine = nextLine;
      }
      separator = "";
    }

    wrappedLines.push(`${outputLine}${separator}`);
    return wrappedLines;
  };

  return text.split("\n").flatMap(wrapLine).join("\n");
}

/** 中日文字符范围 */
const CJK_CHAR = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]/;

/**
 * 含中日文时按**逐字**断行，其他语言仍走按空格断行。
 *
 * Phaser 的 wordWrap 只会切空格，中文整段没有空格就会被当成一个超长单词，
 * 结果整行溢出容器。这里先判断有没有 CJK 字符，有就逐字测量着断。
 *
 * @param text - 原始文本
 * @param maxWidth - 允许的最大行宽（和 wordWrap.width 同一坐标系）
 * @param measureLine - 测量一段文本宽度的函数，通常传 `ctx.measureText(...).width`
 * @returns 已插入 \n 的文本
 */
export function wrapCjkText(text: string, maxWidth: number, measureLine: (line: string) => number): string {
  if (!CJK_CHAR.test(text) || maxWidth <= 0) {
    return wrapTextAtSpaces(text, maxWidth, measureLine);
  }

  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const ch of para) {
      const test = line + ch;
      if (line.length > 0 && measureLine(test) > maxWidth) {
        out.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    out.push(line);
  }
  return out.join("\n");
}
