/**
 * 偶像战剧情里的选项。
 *
 * 只有两处：25 层灯织（战后）、75 层巡（战前）。选择结果写进 `idolRunFlags`，
 * 结局判定（`resolveIdolEnding`）会读它。
 *
 * 和 `idol-battle-scripts.ts` 分开是因为那个文件由 `_gen_scripts.py`
 * 从 txt 生成，会把整个文件覆盖掉；选项是结构化数据，txt 表达不了。
 *
 * 选项框直接用引擎现成的 `UiMode.OPTION_SELECT`（`OptionSelectUiHandler`），
 * 不自己画界面 —— 之前自绘提示条、确认框都出过 UI bug。
 */
import { globalScene } from "#app/global-scene";
import { UiMode } from "#enums/ui-mode";
import type { IdolScriptLine } from "#data/trainers/idol-battle-scripts";
import { idolRunFlags } from "#system/idol-run-flags";
import type { OptionSelectModeConfig } from "#types/ui-types";

export interface IdolChoiceOption {
  /** 选项文本，单行 */
  readonly label: string;
  /** 是否算「正确」选项，决定结局分支 */
  readonly correct: boolean;
  /** 选完之后追加的台词，支持和战斗剧情一样的演出指令 */
  readonly followUp?: readonly IdolScriptLine[];
}

export interface IdolChoiceScript {
  /** 记录到 idolRunFlags 的哪个字段 */
  readonly target: "techI" | "jun";
  /**
   * 选项出现的时机。
   * - `"before"`：战斗前，播完战前台词就弹（巡）
   * - `"after"`：战斗后，招募界面播完战后台词再弹（灯织）
   */
  readonly timing: "before" | "after";
  /** 选项框上方的一句话提示 */
  readonly prompt: string;
  readonly options: readonly IdolChoiceOption[];
}

/** 按波次索引的选项配置 */
export const IDOL_CHOICES: Readonly<Record<number, IdolChoiceScript>> = {
  25: {
    target: "techI",
    timing: "after",
    prompt: "灯织似乎在等你的回答。",
    options: [
      {
        label: "好吧，那我就去道馆找找线索吧",
        correct: true,
        followUp: [
          ["灯织", "……嗯。谢谢你，制作人。"],
          ["我", "怎么反倒是你跟我道谢啊……"],
          ["灯织", "还有，这个。是我准备的便当。太晶珠也放在里面了，制作人收好。"],
          ["", "（我接过包裹，解开上面的结。里面是一份摆得整整齐齐的便当，旁边还单独包着一颗太晶珠）"],
          ["灯织", "便当……本来是想让你趁热吃的。"],
          ["我", "连在这里都有灯织做的便当吃啊。我今天走了这么远，还是头一回碰上这么好的事。"],
          ["灯织", "……呵呵。"],
          ["灯织", "制作人，那张纸……"],
          ["我", "嗯，收好了。旧会场见，灯织。"],
          ["", "（灯织这才放心地点了点头，转身离开了）", { hide: ["灯织"] }],
          ["我", "（“老大哥”啊……明天的事明天再想吧）"],
          ["我", "P酱，把头拿开。这个不能再让给你吃了。"],
        ],
      },
      {
        label: "既然灯织你知道，为什么不告诉我？",
        correct: false,
        followUp: [
          ["灯织", "…………"],
          ["我", "我连这里叫什么，都是今天早上才听甘奈说的。好不容易碰上一个知道怎么回事的人……"],
          ["我", "换成灯织，你能忍住不问吗？"],
          ["灯织", "……忍不住。"],
          ["灯织", "我大概，会一直问到对方肯告诉我为止。"],
          ["我", "那……"],
          ["灯织", "对不起，制作人。"],
          ["", "（灯织把手里的包裹递给我）"],
          ["灯织", "里面有便当，还有一颗太晶珠。便当趁早吃，已经有些凉了。"],
          ["灯织", "……那张纸，你也先留着吧。那天我会去的。"],
          ["", "（灯织朝我低了低头，转身离开了）", { hide: ["灯织"] }],
          ["我", "灯织？等一下！"],
          ["我", "…………"],
          ["", "（我解开包裹。便当盒里连配菜都摆得整整齐齐）"],
          ["我", "唉……连我晚上没饭吃都替我想到了，偏偏一个名字不肯说。"],
          ["", "（我看了看纸上的日子，还是把它收进了口袋）"],
          ["我", "……总之先吃饭吧。明天进城以后，我再自己找人问。"],
        ],
      },
    ],
  },

  75: {
    target: "jun",
    timing: "before",
    prompt: "巡歪着头看着你。",
    options: [
      {
        label: "还想在这里多待一会儿",
        correct: false,
        followUp: [
          ["巡", "嗯～看来制作人真的很喜欢这里呢。"],
          ["我", "是啊。刚来的时候还以为自己肯定一天都待不下去。"],
          ["巡", "啊哈哈，那等下次碰见我的时候，也要把后面的事讲给我听哦！"],
          ["我", "好啊。说起来，刚才光顾着讲我的事了。巡今天本来是要去哪里？"],
          ["巡", "嗯……这个嘛……"],
          ["巡", "刚才一看见制作人，就想着要跟你打一场，原本要去哪里的事已经放到一边啦！"],
          ["我", "哈哈，那还真是让你等了挺久的。来吧，巡。"],
        ],
      },
      {
        label: "我要赶紧回去，担当偶像们还在等着我呢",
        correct: true,
        followUp: [
          ["巡", "嗯～很有制作人风格的回答呢！"],
          ["我", "听你说她们都挺好的，我心里踏实多了。谢谢你，巡。可还是想早点亲自见到她们啊。"],
          ["巡", "那，在你赶回去见大家之前……制作人，今天能留一点时间给我吗？"],
          ["我", "当然。巡有什么事？"],
          ["巡", "我想和你对战！"],
          ["我", "好啊。不过怎么突然想跟我对战了？"],
          ["巡", "因为刚才制作人一直在问别人的事情嘛。"],
          ["巡", "我也想让制作人好好看看我呀！"],
          ["我", "……哈哈，说得也是。那就让我见识一下巡的宝〇梦吧。"],
          ["巡", "嗯！要好好看着哦，制作人！"],
        ],
      },
    ],
  },
};

/**
 * 弹出剧情选项，把结果写进 `idolRunFlags`，再播选完的追加台词。
 *
 * 用 `setMode` 而不是 `setOverlayMode`：
 * `OptionSelectUiHandler` 的 handler 返回 true 后会自己 `clear()`，
 * 但 `clear()` 不会回退 overlay 栈，用 overlay 的话选项框会留在屏幕上，
 * 而且后续 `showDialogue` 找不到 `MessageUiHandler`，整段剧情就卡死了。
 *
 * 所以走原版剧情确认框的老路（`GameOverPhase` 的重试框就是这么写的）：
 * `setMode(OPTION_SELECT)` 弹出，handler 里 `setMode(MESSAGE)` 切回来，
 * 切换是异步的，等它 resolve 之后再继续播台词。
 */
export async function playIdolChoice(choice: IdolChoiceScript): Promise<void> {
  const ui = globalScene.ui;
  console.error("[Choice] 弹出选项:", choice.target, "选项数 =", choice.options.length);

  const picked = await new Promise<IdolChoiceOption>(resolve => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let committed = false;
    const finish = (opt: IdolChoiceOption, why: string) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
      }
      console.error("[Choice] 已选择:", opt.label, "原因:", why);
      resolve(opt);
    };

    ui.setMode(UiMode.OPTION_SELECT, {
      /* 剧情选项不能跳过：默认按取消键会把光标推到最后一个选项并直接执行，
         玩家随手一按就把分支定死了。这里关掉取消键。 */
      blockCancelButton: true,
      options: choice.options.map(opt => ({
        label: opt.label,
        handler: () => {
          if (committed) return true;
          committed = true;
          if (choice.target === "techI") {
            idolRunFlags.techIChoice = opt.correct ? "correct" : "wrong";
          } else {
            idolRunFlags.junChoice = opt.correct ? "correct" : "wrong";
          }
          /* 兜底计时从「玩家点选之后」才开始 —— 玩家思考期间不能计时，
             否则会被自动选中第一个选项 */
          timer = setTimeout(() => finish(opt, "setMode 超时"), 3000);
          /* 切回消息模式再继续，否则 showDialogue 没有 handler 可用 */
          void ui
            .setMode(UiMode.MESSAGE)
            .then(() => {
              console.error("[Choice] 已切回 MESSAGE, mode =", (ui as any)._mode);
              finish(opt, "setMode 完成");
            })
            .catch(() => finish(opt, "setMode 失败"));
          return true;
        },
      })),
    } as OptionSelectModeConfig);
  });

  if (picked.followUp) {
    /* 选项后的台词也按演出指令控制偶像立绘；玩家始终在场 */
    /* 和战斗剧情一致：滑入滑出，参数取自引擎的 showCharacter / hide */
/* 记录目标显示状态，给重复调用短路 */
    const slideState = new Map<Phaser.GameObjects.Container, boolean>();

    const homeX = new Map<Phaser.GameObjects.Container, number>();
    homeX.set(globalScene.charSprite, globalScene.charSprite.x);
    slideState.set(globalScene.charSprite, globalScene.charSprite.visible);
    homeX.set(globalScene.partnerCharSprite, globalScene.partnerCharSprite.x);
    slideState.set(globalScene.partnerCharSprite, globalScene.partnerCharSprite.visible);

    const setIdolShown = (which: "main" | "partner", shown: boolean): Promise<void> =>
      new Promise<void>(resolve => {
        const sprite = which === "main" ? globalScene.charSprite : globalScene.partnerCharSprite;
        const offX = globalScene.scaledCanvas.width + 32;
        const home = homeX.get(sprite) ?? globalScene.scaledCanvas.width - 80;

        /* 用目标状态短路，避免动画途中被再次触发 */
        if (slideState.get(sprite) === shown) {
          resolve();
          return;
        }
        slideState.set(sprite, shown);

        if (shown) {
          sprite.setVisible(true);
          sprite.x = offX;
          globalScene.tweens.add({
            targets: sprite,
            x: home,
            duration: 750,
            ease: "Cubic.easeOut",
            onComplete: () => resolve(),
          });
        } else {
          if (!sprite.visible) {
            resolve();
            return;
          }
          globalScene.tweens.add({
            targets: sprite,
            x: offX,
            duration: 750,
            ease: "Cubic.easeIn",
            onComplete: () => {
              sprite.setVisible(false);
              sprite.x = home;
              resolve();
            },
          });
        }
      });

    for (const [speaker, text, stage] of picked.followUp) {
      // 25 和 75 层都是制作人与一位偶像的对话。旁白时两人都压暗。
      const tokens = speaker.split("&").map(t => t.trim()).filter(Boolean);
      const idolSpeaking = tokens.some(t => t !== "我" && t !== "player");
      globalScene.playerCharSprite.setLit(tokens.includes("我") || tokens.includes("player"));
      globalScene.charSprite.setLit(idolSpeaking);
      for (const who of stage?.show ?? []) {
        const w = who.trim();
        if (w && w !== "我" && w !== "player") {
          await setIdolShown(w === "partner" ? "partner" : "main", true);
        }
      }

      if (idolSpeaking) {
        await setIdolShown("main", true);
      }

      await new Promise<void>(r => ui.showDialogue(text, speaker || undefined, null, () => r()));

      for (const who of stage?.hide ?? []) {
        const w = who.trim();
        if (w && w !== "我" && w !== "player") {
          await setIdolShown(w === "partner" ? "partner" : "main", false);
        }
      }
    }
  }
  console.error("[Choice] 选项流程结束");
}
