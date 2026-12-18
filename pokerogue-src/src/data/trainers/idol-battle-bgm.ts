/**
 * 每场偶像战的战斗 BGM，由编排表的「背景音乐名称」列生成。
 *
 * 同一个偶像在不同波次可能是不同的曲子（灯织 25 / 99、巡 75 / 98、真乃 5 / 100），
 * 所以按波次索引而不是按训练家。Trainer 的三个 BGM getter 都会优先查这张表。
 *
 * 由 `battle/_gen_bgm.py` 生成，不要手改。
 */
export const IDOL_BGM_BY_WAVE: Readonly<Record<number, string>> = {
  5: "idols/櫻木真乃 (CV.関根 瞳) - MAGICAL FOREST",
  8: "idols/アルストロメリア - ハピリリ",
  15: "idols/幸村恵理 - SOS",
  20: "idols/紫月杏朱彩 - フェアリー・ガール",
  25: "idols/近藤玲奈 - スローモーション",
  30: "idols/小澤麗那 - 夢模様キャンバス",
  35: "idols/田中有紀 - 星をめざして",
  40: "idols/希水しお - プラスチック・アンブレラ (2022 Ver.)",
  43: "idols/結名美月 - 雪・月・風・花",
  47: "idols/八巻アンナ - 千夜アリア",
  50: "idols/田中摩美々 (CV.菅沼千紗) - 正解な不正解",
  54: "idols/川口莉奈 - 13",
  60: "idols/涼本あきほ - Damascus Cocktail",
  62: "idols/丸岡和佳奈 - 常咲の庭",
  65: "idols/永井真里子 - パラボラ",
  68: "idols/園田智代子 (CV.白石晴香) - ナイススパイス研究会",
  70: "idols/小宮果穂 (CV.河野ひより) - ハグルマヒマワリ",
  75: "idols/峯田茉優 - HAREBARE!!",
  82: "idols/福丸小糸 (CV.田嶌紗蘭) - Here for you",
  84: "idols/樋口円香 (CV.土屋李央) - ダミーガール",
  86: "idols/和久井優 - Paradox",
  88: "idols/岡咲美保 - あおぞらサイダー",
  93: "idols/礒部花凜 - アポイント・シグナル",
  98: "idols/峯田茉優 - Take Ur Time",
  99: "idols/近藤玲奈 - Embers glow",
  100: "idols/関根瞳 - ありったけの輝きで",
};
