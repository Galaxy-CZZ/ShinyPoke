import { globalScene } from "#app/global-scene";
import { PLAYER_PARTY_MAX_SIZE } from "#app/constants";
import { Button } from "#enums/buttons";
import { Gender } from "#data/gender";
import { PokeballType } from "#enums/pokeball";
import { TextStyle } from "#enums/text-style";
import { UiMode } from "#enums/ui-mode";
import { SummaryUiMode } from "#ui/handlers/summary-ui-handler";
import type { Pokemon } from "#field/pokemon";
import { addTextObject } from "#ui/text";
import { UiHandler } from "#ui/ui-handler";
import { addWindow } from "#ui/ui-theme";
import i18next from "i18next";
import Phaser from "phaser";

/**
 * 偶像战之后「从对方队伍挑一只」的界面。
 *
 * 布局：2 列 × 3 行的格子，每格一只对方宝可梦（图标 + 名字 + 等级）。
 * 光标停在格子上按 Z 弹出菜单：选择 / 概要 / 图鉴 / 取消。
 *   - 概要 → 打开 SummaryUiHandler（player=false，显示对方宝可梦的数据）
 *   - 图鉴 → 打开 PokedexPage（定位到该 species）
 *   - 选择 → 队伍未满直接入队；满了则先挑一只放生，也可以放弃获得
 */

/** SummaryUiHandler 内 Page.PROFILE 的值（该 enum 未导出） */
const SUMMARY_PAGE_PROFILE = 0;

const COLS = 2;
const ROWS = 3;
const CELL_W = 138;
const CELL_H = 42;
const GRID_X = 8;
const GRID_Y = 22;
const WIN_W = 300;
const WIN_H = 170;

export class IdolRecruitUiHandler extends UiHandler {
  private foes: Pokemon[] = [];
  private container: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.NineSlice;
  private titleText: Phaser.GameObjects.Text;
  private cellIcons: Phaser.GameObjects.Container[] = [];
  /** 每个格子当前图标对应哪只宝可梦。换了对象就要重建图标，否则会显示上一批的。 */
  private cellIconFoeIds: number[] = [];
  private cellNames: Phaser.GameObjects.Text[] = [];
  private cellLevels: Phaser.GameObjects.Text[] = [];
  private cursorObj: Phaser.GameObjects.Image | null = null;

  /** 菜单状态 */

  private built = false;
  private onPicked: ((foe: Pokemon | null) => void) | null = null;

  setup(): void {
    const ui = this.getUi();

    this.container = globalScene.add.container(8, -WIN_H - 4).setVisible(false);
    this.container.setName("idol-recruit-window");
    ui.add(this.container);

    this.bg = addWindow(0, 0, WIN_W, WIN_H).setOrigin(0, 0);
    this.container.add(this.bg);

    this.titleText = addTextObject(8, 5, "收服对手的宝可梦", TextStyle.SUMMARY);
    this.container.add(this.titleText);

    for (let i = 0; i < COLS * ROWS; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = GRID_X + col * CELL_W;
      const y = GRID_Y + row * CELL_H;

      const name = addTextObject(x + 20, y + 6, "", TextStyle.WINDOW);
      name.setName(`recruit-name-${i}`);

      const level = addTextObject(x + CELL_W - 8, y + 6, "", TextStyle.WINDOW);
      level.setName(`recruit-level-${i}`);
      level.setOrigin(1, 0);

      this.cellNames.push(name);
      this.cellLevels.push(level);
      this.container.add(name);
      this.container.add(level);
    }

    this.built = true;
  }

  /**
   * args[0] = 对方宝可梦列表
   * args[1] = 选完（或取消）后的回调
   */
  override show(args: any[]): boolean {
    super.show(args);

    /* revertMode 回来时会用空 args 调 show()，这时要保留原来的 foes / 回调，
       否则列表会被清空。 */
    if (Array.isArray(args?.[0])) {
      this.foes = args[0] as Pokemon[];
    }
    if (typeof args?.[1] === "function") {
      this.onPicked = args[1] as (foe: Pokemon | null) => void;
    }

    if (this.foes.length === 0) {
      return false;
    }

    this.refreshCells();
    this.container?.setVisible(true);
    this.setCursor(Math.min(this.cursor, this.foes.length - 1));
    return true;
  }

  private cellPos(index: number): { x: number; y: number } {
    const col = index % COLS;
    const row = Math.floor(index / COLS);
    return { x: GRID_X + col * CELL_W, y: GRID_Y + row * CELL_H };
  }

  private refreshCells(): void {
    if (!this.built) {
      return;
    }
    for (let i = 0; i < COLS * ROWS; i++) {
      const foe = this.foes[i];
      const name = this.cellNames[i];
      const level = this.cellLevels[i];
      const icon = this.cellIcons[i];

      if (!foe) {
        name.setText("").setVisible(false);
        level.setText("").setVisible(false);
        icon?.setVisible(false);
        this.cellIconFoeIds[i] = -1;
        continue;
      }

      const label = foe.name ?? foe.species?.name ?? `#${i + 1}`;
      name.setText(label).setVisible(true);
      level.setText(`Lv.${foe.level ?? 1}`).setVisible(true);

      const pos = this.cellPos(i);
      /* 图标绑定的是具体某只宝可梦。这一格换成别的敌人时必须销毁重建，
         只 setVisible(true) 会一直显示上一次那批的图标。 */
      if (!icon || this.cellIconFoeIds[i] !== foe.id) {
        icon?.destroy();
        const c = globalScene.addPokemonIcon(foe, pos.x + 10, pos.y + 20, 0.5, 0.5, true);
        c.setName(`recruit-icon-${i}`);
        this.container.add(c);
        this.cellIcons[i] = c;
        this.cellIconFoeIds[i] = foe.id;
      }
      this.cellIcons[i].setVisible(true);
    }
  }

  override setCursor(cursor: number): boolean {
    const changed = super.setCursor(cursor);
    const idx = Math.max(0, Math.min(cursor, Math.max(0, this.foes.length - 1)));
    const pos = this.cellPos(idx);
    if (!this.cursorObj && this.container) {
      this.cursorObj = globalScene.add.image(pos.x + 2, pos.y + CELL_H / 2, "cursor");
      this.container.add(this.cursorObj);
    }
    this.cursorObj?.setPosition(pos.x + 2, pos.y + CELL_H / 2);
    return changed;
  }

  processInput(button: Button): boolean {
    if (!this.built) {
      return false;
    }

    const count = this.foes.length;
    if (count === 0) {
      return false;
    }

    if (button === Button.CANCEL) {
      /* 偶像战是一场一场递进的，第 5 波真乃战必须带走豆豆鸽 ——
         后面双打和剧情都靠它，不允许跳过。 */
      const waveIndex = globalScene.currentBattle?.waveIndex ?? 0;
      if (waveIndex === 5) {
        globalScene.ui.setOverlayMode(UiMode.CONFIRM, {
          prompt: "这次必须带走一只宝可梦，无法跳过。",
          yesHandler: () => {
            globalScene.ui.revertMode();
          },
          noHandler: () => {
            globalScene.ui.revertMode();
          },
        });
        return true;
      }

      /* 其余偶像战允许放弃，但先确认，免得误触把打过的偶像白打。 */
      globalScene.ui.setOverlayMode(UiMode.CONFIRM, {
        prompt: "确定要放弃获得宝可梦吗？",
        yesHandler: () => {
          globalScene.ui.revertMode();
          this.finish(null);
        },
        noHandler: () => {
          /* revertMode 才会把 overlay 弹栈关掉，漏了会卡死 */
          globalScene.ui.revertMode();
        },
      });
      return true;
    }

    if (button === Button.ACTION) {
      this.openMenu();
      return true;
    }

    const cur = this.cursor;
    const col = cur % COLS;
    const row = Math.floor(cur / COLS);

    if (button === Button.LEFT && col > 0) {
      this.setCursor(cur - 1);
      return true;
    }
    if (button === Button.RIGHT && col < COLS - 1 && cur + 1 < count) {
      this.setCursor(cur + 1);
      return true;
    }
    if (button === Button.UP && row > 0 && cur - COLS >= 0) {
      this.setCursor(cur - COLS);
      return true;
    }
    if (button === Button.DOWN && row < ROWS - 1 && cur + COLS < count) {
      this.setCursor(cur + COLS);
      return true;
    }
    return false;
  }

  // ── 菜单 ──────────────────────────────────────────────

  /** 菜单交给原生 OPTION_SELECT，输入链路可靠 */
  private openMenu(): void {
    const ui = this.getUi();
    const foe = this.foes[this.cursor];
    if (!foe) {
      return;
    }

    const backToGrid = () => {
      ui.setMode(UiMode.IDOL_RECRUIT, this.foes, this.onPicked);
    };

    const options = [
      {
        label: "选择",
        handler: () => {
          this.finish(foe);
          return true;
        },
      },
      {
        label: "概要",
        handler: () => {
          this.showSummary(foe);
          return true;
        },
      },
      {
        label: "图鉴",
        handler: () => {
          this.showPokedex(foe);
          return true;
        },
      },
      {
        label: "取消",
        handler: () => {
          backToGrid();
          return true;
        },
      },
    ];

    ui.setModeWithoutClear(UiMode.OPTION_SELECT, { options, maxOptions: options.length });
  }

  /** 菜单已交给原生组件，这些成员保留为空实现以免影响其它代码 */
  private updateMenuCursor(): void {
    /* noop */
  }

  private showSummary(foe: Pokemon): void {
    const ui = this.getUi();
    ui.playSelect();
    /* SummaryUiHandler 的 CANCEL 分支是硬编码的（源码 L729-733）：
         if (fromPartyMode) ui.setMode(UiMode.PARTY);
         else ui.setMode(UiMode.MESSAGE);
       它不会走 revertMode，所以光靠 overlay 压栈回不来。
       这里用 selectCallback 兜住：Summary 在切模式之前会先调它（L723-727），
       我们延后一帧再切回本界面，等那边的 setMode(MESSAGE) 走完。
       参数顺序：[pokemon, uiMode, startPage, selectCallback, player] */
    ui.setOverlayMode(
      UiMode.SUMMARY,
      foe,
      SummaryUiMode.DEFAULT,
      SUMMARY_PAGE_PROFILE,
      () => {
        this.scheduleRestore();
      },
      false,
    );
  }

  /** revertMode 回到本界面时重建状态（详见 ui.ts 的 doRevertMode） */
  onRevert(): void {
    if (this.foes.length === 0) {
      return;
    }
    this.show([this.foes, this.onPicked]);
  }

  /** 从子界面恢复本界面 */
  private scheduleRestore(delay = 300): void {
    const ui = this.getUi();
    setTimeout(() => {
      if (ui.mode === UiMode.IDOL_RECRUIT) {
        return;
      }
      ui.setMode(UiMode.IDOL_RECRUIT, this.foes, this.onPicked);
    }, delay);
  }


  private showPokedex(foe: Pokemon): void {
    const ui = this.getUi();
    ui.playSelect();
    const attributes = {
      shiny: foe.shiny,
      variant: foe.variant,
      form: foe.formIndex,
      female: foe.gender === Gender.FEMALE,
    };
    /* 图鉴是多级页面：按 X 时可能只是退出 stats 或回到上一只，
       真正退出时才走 revertMode。用它的 exitCallback（args[4]）兜底，
       和概要页同一个思路：退出后强制切回本界面，不赌 revertMode 的落点。 */
    ui.setOverlayMode(
      UiMode.POKEDEX_PAGE,
      foe.species,
      attributes,
      undefined,
      undefined,
      () => {
        this.scheduleRestore();
      },
    );
  }

  private finish(foe: Pokemon | null): void {
    this.hideWindow();
    const cb = this.onPicked;
    this.onPicked = null;
    cb?.(foe);
  }

  clear(): void {
    /* 菜单切到 OPTION_SELECT 时会触发 clear，这里只收光标，不藏窗口 */
    this.eraseCursor();
    super.clear();
  }

  /** 真正离开这个界面时才由 finish() 隐藏窗口 */
  hideWindow(): void {
    this.container?.setVisible(false);
    this.eraseCursor();
  }

  eraseCursor(): void {
    this.cursorObj?.destroy();
    this.cursorObj = null;
  }
}