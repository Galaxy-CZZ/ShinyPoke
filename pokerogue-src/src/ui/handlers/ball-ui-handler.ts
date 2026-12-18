import { globalScene } from "#app/global-scene";
import { Button } from "#enums/buttons";
import { UiMode } from "#enums/ui-mode";
import { TextStyle } from "#enums/text-style";
import { getModifierTypeFuncById } from "#modifiers/modifier-type";
import type { CommandPhase } from "#phases/command-phase";
import { addTextObject } from "#ui/text";
import { UiHandler } from "#ui/ui-handler";
import { addWindow } from "#ui/ui-theme";
import i18next from "i18next";
import Phaser from "phaser";

/**
 * 本项目的「道具」界面（占原版精灵球的位置）。
 *
 * 坐标用 PokéRogue 的游戏内单位；UI 原点在画布左下角，所以容器 y 为负。
 * 布局：3 列 × 3 行网格，每格 = 图标 + 名称 + 数量。
 * 道具多于 9 个时自动分页，用 L / R 翻页。
 */

interface BattleItemDef {
  key: string;
  name: string;
  desc: string;
  /** items atlas 里的图标 frame */
  icon: string;
  /** 单体复活：只有濒死的宝可梦能选 */
  revive?: boolean;
  /**
   * 全队生效，不需要选目标。
   *
   * 圣灰对应的 modifier 是 `PokemonHpRestoreModifier(this, -1, ...)`，
   * `pokemonId = -1` 本身就代表「全队」。原来没标这个字段，它被当成单体道具，
   * `usable` 走的是「没濒死的才能选」那支，于是只能对着活着的宝可梦点 ——
   * 恰好和它「复活全队」的用途相反。
   */
  allParty?: boolean;
}

const BATTLE_ITEMS: BattleItemDef[] = [
  /* 每一轮结束都会自动回复 HP 和 PP，所以不再提供 PP 类道具；
     这里只保留战斗中真正有用的一次性补给。 */
  { key: "POTION", name: "伤药", desc: "回复一只宝可梦 20 点 HP。", icon: "potion" },
  { key: "SUPER_POTION", name: "好伤药", desc: "回复一只宝可梦 60 点 HP。", icon: "super_potion" },
  { key: "HYPER_POTION", name: "厉害伤药", desc: "回复一只宝可梦 120 点 HP。", icon: "hyper_potion" },
  { key: "MAX_POTION", name: "全满药", desc: "把一只宝可梦的 HP 回满。", icon: "max_potion" },
  { key: "REVIVE", name: "活力碎片", desc: "让一只倒下的宝可梦复活。", icon: "revive", revive: true },
  { key: "MAX_REVIVE", name: "活力块", desc: "让一只倒下的宝可梦满血复活。", icon: "max_revive", revive: true },
  { key: "FULL_HEAL", name: "万灵药", desc: "解除一只宝可梦的异常状态。", icon: "full_heal" },
  { key: "FULL_RESTORE", name: "全复药", desc: "回满 HP 并解除异常状态。", icon: "full_restore" },
  { key: "SACRED_ASH", name: "圣灰", desc: "让全队倒下的宝可梦复活。", icon: "sacred_ash", allParty: true },
];

const WIN_W = 300;
const WIN_H = 170;
const COLS = 3;
const ROWS = 3;
const PER_PAGE = COLS * ROWS;
const CELL_W = 94;
const CELL_H = 26;
const GRID_X = 10;
const GRID_Y = 26;
const ICON_SIZE = 16;

export class BallUiHandler extends UiHandler {
  private container: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.NineSlice;
  private titleText: Phaser.GameObjects.Text;
  private pageText: Phaser.GameObjects.Text;
  private cellTexts: Phaser.GameObjects.Text[] = [];
  private cellCounts: Phaser.GameObjects.Text[] = [];
  private cellIcons: Phaser.GameObjects.Image[] = [];
  private descTitle: Phaser.GameObjects.Text;
  private descBody: Phaser.GameObjects.Text;
  private cursorObj: Phaser.GameObjects.Image | null = null;
  private built = false;
  private cursorIndex = 0;
  private page = 0;
  private busy = false;

  setup() {
    const ui = this.getUi();

    this.container = globalScene.add.container(8, -WIN_H - 4).setVisible(false);
    this.container.setName("item-window");
    ui.add(this.container);

    this.bg = addWindow(0, 0, WIN_W, WIN_H).setOrigin(0, 0);
    this.bg.setName("item-bg");
    this.container.add(this.bg);

    this.titleText = addTextObject(8, 6, "道 具", TextStyle.SUMMARY);
    this.titleText.setName("item-title");
    this.container.add(this.titleText);

    this.pageText = addTextObject(WIN_W - 10, 8, "", TextStyle.WINDOW);
    this.pageText.setName("item-page");
    this.pageText.setOrigin(1, 0);
    this.container.add(this.pageText);

    /* 固定 3×3 个格子，翻页时只换内容，不重建对象 */
    for (let i = 0; i < PER_PAGE; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = GRID_X + col * CELL_W;
      const y = GRID_Y + row * CELL_H;

      const icon = globalScene.add.image(x + ICON_SIZE / 2 + 2, y + CELL_H / 2, "items", "potion")
        .setScale(0.3)
        .setVisible(false);
      icon.setName(`item-icon-${i}`);

      const nameText = addTextObject(x + ICON_SIZE + 8, y + 4, "", TextStyle.WINDOW);
      nameText.setName(`item-name-${i}`);

      const countText = addTextObject(x + CELL_W - 2, y + 4, "", TextStyle.WINDOW);
      countText.setName(`item-count-${i}`);
      countText.setOrigin(1, 0);

      this.cellIcons.push(icon);
      this.cellTexts.push(nameText);
      this.cellCounts.push(countText);

      this.container.add(icon);
      this.container.add(nameText);
      this.container.add(countText);
    }

    this.descTitle = addTextObject(GRID_X, 112, "", TextStyle.SUMMARY);
    this.container.add(this.descTitle);

    this.descBody = addTextObject(GRID_X, 128, "", TextStyle.WINDOW, { maxLines: 2 });
    this.descBody.setWordWrapWidth(WIN_W - GRID_X * 2);
    this.container.add(this.descBody);

    this.built = true;
  }

  /** 道具次数；只有从奖励里拿到过的才会 > 0 */
  private getCharges(): Record<string, number> {
    const gd: any = globalScene.gameData;
    if (!gd) {
      return {};
    }
    if (!gd.itemCharges) {
      gd.itemCharges = {};
      for (const it of BATTLE_ITEMS) {
        gd.itemCharges[it.key] = 0;
      }
    }
    return gd.itemCharges;
  }

  /** 只列出真正拥有的道具（次数 > 0） */
  private get ownedItems(): BattleItemDef[] {
    const charges = this.getCharges();
    return BATTLE_ITEMS.filter(it => (charges[it.key] ?? 0) > 0);
  }

  /** 有效条目 = 道具 + 末尾的「取消」 */
  private get totalEntries(): number {
    return this.ownedItems.length + 1;
  }

  private get pageCount(): number {
    return Math.max(1, Math.ceil(this.totalEntries / PER_PAGE));
  }

  private slotOf(entryIndex: number): number {
    return entryIndex % PER_PAGE;
  }

  private cellPos(slot: number): { x: number; y: number } {
    const col = slot % COLS;
    const row = Math.floor(slot / COLS);
    return { x: GRID_X + col * CELL_W, y: GRID_Y + row * CELL_H };
  }

  /** 把页码对应的条目刷到 9 个格子里 */
  private refresh(): void {
    if (!this.built) {
      return;
    }
    const charges = this.getCharges();
    const base = this.page * PER_PAGE;

    const owned = this.ownedItems;
    for (let slot = 0; slot < PER_PAGE; slot++) {
      const idx = base + slot;
      const nameText = this.cellTexts[slot];
      const countText = this.cellCounts[slot];
      const icon = this.cellIcons[slot];

      if (idx < owned.length) {
        const def = owned[idx];
        nameText.setText(def.name).setVisible(true);
        countText.setText(`×${charges[def.key] ?? 0}`).setVisible(true);
        icon.setFrame(def.icon).setVisible(true);
      } else if (idx === owned.length) {
        nameText.setText(i18next.t("commandUiHandler:ballCancel")).setVisible(true);
        countText.setText("").setVisible(false);
        icon.setVisible(false);
      } else {
        nameText.setVisible(false);
        countText.setVisible(false);
        icon.setVisible(false);
      }
    }

    this.pageText.setText(this.pageCount > 1 ? `${this.page + 1}/${this.pageCount}` : "");

    /* 说明栏跟着光标走 */
    const sel = this.page * PER_PAGE + this.slotOfCursor();
    const def = owned[sel];
    if (def) {
      this.descTitle.setText(def.name);
      this.descBody.setText(`${def.desc}  剩余 ${charges[def.key] ?? 0} 次`);
    } else if (sel === owned.length) {
      this.descTitle.setText(i18next.t("commandUiHandler:ballCancel"));
      this.descBody.setText("返回战斗。");
    } else {
      this.descTitle.setText("");
      this.descBody.setText("");
    }
  }

  /** 光标在「当前页」里的格子序号 */
  private slotOfCursor(): number {
    const base = this.page * PER_PAGE;
    const slot = this.cursorIndex - base;
    if (slot >= 0 && slot < PER_PAGE) {
      return slot;
    }
    return 0;
  }

  show(_args: any[]): boolean {
    super.show(_args);
    this.page = 0;
    this.busy = false;
    this.cursorIndex = 0;
    this.refresh();
    this.container.setVisible(true);
    this.setCursor(0);
    return true;
  }

  processInput(button: Button): boolean {
    if (this.busy) {
      return false;
    }

    if (button === Button.CANCEL) {
      this.exitToCommand();
      return true;
    }
    if (button === Button.ACTION) {
      return this.useItem();
    }

    const base = this.page * PER_PAGE;
    const pageStart = base;
    const pageEnd = Math.min(base + PER_PAGE, this.totalEntries) - 1;

    if (button === Button.LEFT) {
      if (this.cursorIndex > pageStart) {
        this.cursorIndex--;
      } else if (this.page > 0) {
        this.page--;
        this.cursorIndex = Math.min((this.page + 1) * PER_PAGE, this.totalEntries) - 1;
      }
      this.refresh();
      this.setCursor(this.cursorIndex);
      return true;
    }
    if (button === Button.RIGHT) {
      if (this.cursorIndex < pageEnd) {
        this.cursorIndex++;
      } else if (this.page < this.pageCount - 1) {
        this.page++;
        this.cursorIndex = this.page * PER_PAGE;
      }
      this.refresh();
      this.setCursor(this.cursorIndex);
      return true;
    }
    if (button === Button.UP) {
      const next = this.cursorIndex - COLS;
      if (next >= pageStart) {
        this.cursorIndex = next;
      } else if (this.page > 0) {
        this.page--;
        this.cursorIndex = Math.min(this.cursorIndex, Math.min((this.page + 1) * PER_PAGE, this.totalEntries) - 1);
      }
      this.refresh();
      this.setCursor(this.cursorIndex);
      return true;
    }
    if (button === Button.DOWN) {
      const next = this.cursorIndex + COLS;
      if (next <= pageEnd) {
        this.cursorIndex = next;
      } else if (this.page < this.pageCount - 1) {
        this.page++;
        this.cursorIndex = Math.min(this.cursorIndex, Math.min((this.page + 1) * PER_PAGE, this.totalEntries) - 1);
      }
      this.refresh();
      this.setCursor(this.cursorIndex);
      return true;
    }
    return false;
  }

  override setCursor(cursor: number): boolean {
    const changed = super.setCursor(cursor);
    this.cursorIndex = this.cursor;
    const slot = this.slotOfCursor();
    const pos = this.cellPos(slot);
    if (!this.cursorObj && this.container) {
      this.cursorObj = globalScene.add.image(pos.x + 2, pos.y + CELL_H / 2, "cursor");
      this.container.add(this.cursorObj);
    }
    this.cursorObj?.setPosition(pos.x + 2, pos.y + CELL_H / 2);
    return changed;
  }

  private useItem(): boolean {
    const ui = this.getUi();
    const def = this.ownedItems[this.cursorIndex];

    if (!def) {
      this.exitToCommand();
      return true;
    }

    const charges = this.getCharges();
    if ((charges[def.key] ?? 0) <= 0) {
      ui.playError();
      return false;
    }

    const party = globalScene.getPlayerParty();
    if (!party.length) {
      return false;
    }

    /* 全队道具不选目标，直接生效。 */
    if (def.allParty) {
      this.applyTo(def, undefined, charges);
      return true;
    }

    const isRevive = !!def.revive;
    const targets = party.map(p => {
      const fainted = p.isFainted() || p.hp <= 0;
      const usable = isRevive ? fainted : !fainted;
      const hpText = fainted ? "倒下" : `${p.hp}/${p.getMaxHp()}`;
      return {
        label: `${p.name}　${hpText}`,
        disabled: !usable,
        handler: () => {
          if (!usable) {
            /* disabled 只负责变灰，确认键照样会进 handler。
               这里必须 return false 留在选择界面 —— 返回 true 会让
               OPTION_SELECT 关掉、道具窗口也已经隐藏，界面就卡在
               既没有窗口也没有命令菜单的状态。 */
            ui.playError();
            return false;
          }
          this.applyTo(def, p, charges);
          return true;
        },
      };
    });

    targets.push({
      label: i18next.t("commandUiHandler:ballCancel"),
      handler: () => {
        ui.setMode(UiMode.BALL);
        return true;
      },
    } as any);

    this.busy = true;
    ui.setModeWithoutClear(UiMode.OPTION_SELECT, { options: targets });
    return true;
  }

  private applyTo(def: BattleItemDef, target: any, charges: Record<string, number>): void {
    try {
      const func = getModifierTypeFuncById(def.key);
      const generated: any = func?.();
      if (generated) {
        const modifier = generated.newModifier ? generated.newModifier(target) : null;
        if (modifier) {
          globalScene.addModifier(modifier, false, true);
        }
        charges[def.key] = (charges[def.key] ?? 0) - 1;
        this.getUi().playSelect();
      }
    } catch (e) {
      console.warn("[items] 使用失败", e);
    }
    /* 用道具要占掉一个回合：先藏窗口，再结束 CommandPhase */
    this.container?.setVisible(false);
    this.eraseCursor();
    this.busy = true;
    setTimeout(() => {
      this.busy = false;
      this.consumeTurn();
    }, 0);
  }

  /** 用道具占掉这个回合：写 turnCommands.skip，对方照常行动 */
  private consumeTurn(): void {
    try {
      const battle = globalScene.currentBattle;
      const phase = globalScene.phaseManager.getCurrentPhase();
      if (!battle || !phase.is("CommandPhase")) {
        /* 窗口已经隐藏了，这里不把界面还回去就会卡在没有 UI 的状态。 */
        this.exitToCommand();
        return;
      }
      const idx = (phase as CommandPhase).getFieldIndex();
      if (idx < 0) {
        this.exitToCommand();
        return;
      }
      /* 用道具占掉整个回合：玩家侧所有在场槽位都标 skip。
         TurnStartPhase 看到 skip 就跳过行动。

         双打时如果只标当前索引，第一只（fieldIndex 0）用完道具后
         CommandPhase 会把 this.fieldIndex 推进到 1，第二只仍然被要求
         选技能 —— 结果就是第一只不动、第二只照打，和「用道具跳过
         我方回合」的预期不符。原版扔精灵球也是整回合跳过，这里对齐。 */
      const fieldCount = globalScene.getPlayerField().length;
      for (let i = 0; i < fieldCount; i++) {
        battle.turnCommands[i] = { command: 0, skip: true } as any;
      }
      battle.turnCommands[idx] = { command: 0, skip: true } as any;
      (phase as CommandPhase).end();
    } catch (e) {
      console.warn("[items] 占用回合失败", e);
    }
  }

  private exitToCommand(): void {
    /* 必须自己隐藏窗口：setMode 只会 clear 当前 handler，
       而这时当前 handler 是 OPTION_SELECT，不是本 handler，
       所以道具窗口会一直留在屏幕上。 */
    this.container?.setVisible(false);
    this.eraseCursor();

    const ui = this.getUi();
    const phase = globalScene.phaseManager.getCurrentPhase();
    if (phase.is("CommandPhase")) {
      ui.setMode(UiMode.COMMAND, (phase as CommandPhase).getFieldIndex());
    } else {
      ui.setMode(UiMode.MESSAGE);
    }
  }

  clear(): void {
    this.container?.setVisible(false);
    this.eraseCursor();
    this.busy = false;
    super.clear();
  }

  eraseCursor(): void {
    this.cursorObj?.destroy();
    this.cursorObj = null;
  }
}