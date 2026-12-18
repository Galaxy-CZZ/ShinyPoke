import { globalScene } from "#app/global-scene";
import { Phase } from "#app/phase";
import { IDOL_ENDINGS } from "#data/idol-endings";
import { UiMode } from "#enums/ui-mode";
import type { IdolEnding } from "#system/idol-run-flags";
import Phaser from "phaser";

/** 立绘加载的最长等待时间，超时就只出文字 */
const SPRITE_LOAD_TIMEOUT = 3000;

/**
 * 结局里出现的高清立绘，key 是台词里的说话人名。
 *
 * 名字要和 `TrainerType.IDOL_XXX` 转小写后一致（比如 `IDOL_MANO` → `idol_mano`），
 * `CharSprite.showCharacter` 内部会自动再补 `_hd` 后缀去加载对话立绘。
 */
/**
 * 「现实世界」版本的立绘：`idol_<名字>_ending_hd`。
 *
 * 由 `battle/_import_ending_portraits.py` 从 eidolon-sc 的立绘库按 enza 编号生成，
 * 和默认立绘并存，互不覆盖。
 */
const REAL_WORLD_SPRITES: Readonly<Record<string, string>> = {
  真乃: "idol_mano_ending",
  灯织: "idol_hiori_ending",
  巡: "idol_meguru_ending",
  甘奈: "idol_amana_ending",
  甜花: "idol_tenka_ending",
  千雪: "idol_chiyuki_ending",
  冬优子: "idol_fuyuko_ending",
  叶月: "idol_hazuki_ending",
  日花: "idol_nichika_ending",
  小糸: "idol_koito_ending",
  円香: "idol_madoka_ending",
  圆香: "idol_madoka_ending",
  透: "idol_toru_ending",
  雏菜: "idol_hinana_ending",
  恋钟: "idol_kogane_ending",
  摩美美: "idol_mamimi_ending",
  咲耶: "idol_sakuya_ending",
  结华: "idol_yuika_ending",
  雾子: "idol_kiriko_ending",
  树里: "idol_juri_ending",
  凛世: "idol_rinze_ending",
  夏叶: "idol_natsuha_ending",
  智代子: "idol_chiyoko_ending",
  果穗: "idol_kaho_ending",
  路加: "idol_luca_ending",
  朝日: "idol_asahi_ending",
  阳希: "idol_haruki_ending",
  羽那: "idol_hana_ending",
  美琴: "idol_mikoto_ending",
  爱依: "idol_mei_ending",
};

const SPEAKER_SPRITES: Readonly<Record<string, string>> = {
  真乃: "idol_mano",
  灯织: "idol_hiori",
  巡: "idol_meguru",
  甘奈: "idol_amana",
  甜花: "idol_tenka",
  千雪: "idol_chiyuki",
  冬优子: "idol_fuyuko",
  叶月: "idol_hazuki",
  日花: "idol_nichika",
  小糸: "idol_koito",
  円香: "idol_madoka",
  圆香: "idol_madoka",
  透: "idol_toru",
  雏菜: "idol_hinana",
  恋钟: "idol_kogane",
  摩美美: "idol_mamimi",
  咲耶: "idol_sakuya",
  结华: "idol_yuika",
  雾子: "idol_kiriko",
  树里: "idol_juri",
  凛世: "idol_rinze",
  夏叶: "idol_natsuha",
  智代子: "idol_chiyoko",
  果穗: "idol_kaho",
  路加: "idol_luca",
  朝日: "idol_asahi",
  阳希: "idol_haruki",
  羽那: "idol_hana",
  美琴: "idol_mikoto",
  爱依: "idol_mei",
};

/**
 * 结局剧情。
 *
 * 打赢 100 层之后播一段，然后交给 `EndCardPhase` 显示通关 CG。
 *
 * 表现上照 `PlayerDefeatPhase` 那套：
 *   - 藏掉战斗场地（`arenaBg` / `arenaBgTransition`）
 *   - 纯黑背景播放对白，结束后才进入通关 CG
 *   - 按说话人切换高清立绘，说话的人高亮、其他人压暗
 *
 * 三条必须守住，否则会黑屏或残影：
 *   1. 开头必须 `ui.fadeIn()` —— `GameOverPhase` 用 `fadeOut` 淡黑并把
 *      `overlayActive` 置 true，不收回来既黑屏又吞按键。
 *   2. 异步加载都要有超时兜底，卡住就降级，不能挡住 `end()`。
 *   3. 结束时要隐藏说话人名字框，否则会残留到主菜单。
 */
export class IdolEndingPhase extends Phase {
  public readonly phaseName = "IdolEndingPhase";

  private readonly ending: IdolEnding;

  constructor(ending: IdolEnding) {
    super();
    this.ending = ending;
  }

  start() {
    super.start();
    void this.play().finally(() => this.end());
  }

  /**
   * 确保某个立绘纹理可用。
   *
   * 平时由各个剧情自己加载，但 `?wave=` 跳层测试会跳过那些流程，
   * 这里补一次。加载失败或超时都返回 false，调用方降级成纯文字。
   */
  private ensureSprite(key: string): Promise<boolean> {
    /* 偶像的对话立绘是单独的 _hd 资源，和 CharSprite 内部的处理保持一致 */
    const textureKey = key.startsWith("idol_") && !key.endsWith("_hd") ? `${key}_hd` : key;
    if (globalScene.textures.exists(textureKey)) {
      return Promise.resolve(true);
    }
    return new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => finish(globalScene.textures.exists(textureKey)), SPRITE_LOAD_TIMEOUT);
      try {
        globalScene.loadAtlas(textureKey, "trainer");
        globalScene.load.once(Phaser.Loader.Events.COMPLETE, () => finish(globalScene.textures.exists(textureKey)));
        if (!globalScene.load.isLoading()) {
          globalScene.load.start();
        }
      } catch {
        finish(false);
      }
    });
  }

  private async play(): Promise<void> {
    globalScene.hideEndingBattleInfo();
    const data = IDOL_ENDINGS[this.ending];
    if (!data || data.lines.length === 0) {
      return;
    }

    /* 结局剧情用纯黑打底，不用通关 CG —— 那张图是 EndCardPhase 的，
       两边撞图的话玩家分不清剧情结束没有。 */
    let backdrop: Phaser.GameObjects.Rectangle | null = null;

    try {
      globalScene.disableMenu = true;

      /* 藏掉战斗场地：GameOverPhase 只隐藏了场上的宝可梦 */
      globalScene.arenaBg?.setVisible(false);
      globalScene.arenaBgTransition?.setVisible(false);

      /* 纯黑背景铺满，盖掉残留的战斗场地。scaledCanvas 是 320x180，
         放大一倍画足够覆盖。必须 bringToTop，否则会被场地背景盖住。 */
      backdrop = globalScene.add
        .rectangle(0, 0, globalScene.scaledCanvas.width * 2, globalScene.scaledCanvas.height * 2, 0x000000)
        .setOrigin(0);
      globalScene.field.add(backdrop);
      globalScene.field.bringToTop(backdrop);

      // 黑底完全盖住战场后再撤掉通关黑幕，避免两次淡入之间露出战场。
      await globalScene.ui.fadeIn(600);
      globalScene.ui.resetModeChain();
      await globalScene.ui.setMode(UiMode.MESSAGE);

      /* 立绘：按说话人切换。先确认「我」和自己要用的纹理。
         ?test=1 跳层时 player_hd 可能没加载过。 */
      const hasPlayer = await this.ensureSprite("player_hd");

      const player = globalScene.playerCharSprite;
      const idol = globalScene.charSprite;
      let currentIdol: string | null = null;
      let currentSpeaker = "";
      if (hasPlayer) {
        const entering = player.showCharacter("player");
        player.setLit(false);
        await entering;
      }

      for (const [lineIndex, [speaker, text, cue]] of data.lines.entries()) {
        const stage = typeof cue === "object" ? cue : undefined;
        const override = typeof cue === "string" ? cue : undefined;
        const inRealWorld = data.realWorldFrom != null && lineIndex >= data.realWorldFrom;
        const target = stage?.show?.find(name => name !== "我") ?? speaker;
        // 结局 4 延续旧会场的眼镜立绘，不依赖进入结局前的层数或纹理缓存。
        const portrait = this.ending === "fake4" && target === "灯织" ? "idol_hiori_99" : SPEAKER_SPRITES[target];
        const key = override ?? (inRealWorld ? REAL_WORLD_SPRITES[target] : undefined) ?? portrait;

        // 画外独白不能把已经离场的制作人召回。现实中再次出现由剧本指定。
        if (hasPlayer && stage?.show?.includes("我") && !player.shown) {
          const entering = player.showCharacter("player");
          player.setLit(speaker === "我");
          await entering;
        }
        if (hasPlayer) player.setLit(speaker === "我");
        if (key && key !== currentIdol && (await this.ensureSprite(key))) {
          if (currentIdol) await idol.hide();
          const entering = idol.showCharacter(key, "0001.png");
          // 旁白触发的登场也要从第一帧起保持暗色。
          idol.setLit(speaker === target);
          await entering;
          currentIdol = key;
          currentSpeaker = target;
        }
        if (currentIdol) idol.setLit(speaker === currentSpeaker);
        await new Promise<void>(r => globalScene.ui.showDialogue(text, speaker || undefined, null, () => r()));

        // 标记所在行确认完毕才退场，之后的旁白不会重新召回立绘。
        const exits: Promise<void>[] = [];
        if (hasPlayer && stage?.hide?.includes("我")) exits.push(player.hide());
        if (currentIdol && stage?.hide?.some(name => name === currentSpeaker || name === "idol")) {
          exits.push(idol.hide());
          currentIdol = null;
          currentSpeaker = "";
        }
        await Promise.all(exits);
      }

      /* 收尾：立绘收掉，然后淡黑。
         必须真的 fadeOut —— 不黑下来 EndCardPhase 的 fadeIn 会因为
         overlayActive 为 false 而瞬间完成，CG 一闪就过去了。 */
      if (hasPlayer) {
        await globalScene.playerCharSprite.hide();
      }
      if (currentIdol) {
        await globalScene.charSprite.hide();
      }
      globalScene.ui.getMessageHandler().hideNameText();
      await globalScene.ui.fadeOut(500);
      globalScene.ui.clearText();
    } finally {
      globalScene.disableMenu = false;
      globalScene.arenaBg?.setVisible(true);
      globalScene.arenaBgTransition?.setVisible(true);
      backdrop?.destroy();
    }
  }
}
