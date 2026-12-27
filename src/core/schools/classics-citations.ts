import verifiedClassicsJson from '../../data/verified-classics.json';
import { BRANCH_SANHE_GROUPS, PILLAR_KEYS } from './shared';
import type {
  CitationSourceType,
  ClassicalCitation,
  GeJuResult,
  MatchedBranchQuote,
  PillarKey,
  SchoolPillarInfo,
  TiaoHouEntry,
  TiaoHouResult,
  WangShuaiResult,
  WuXingElement,
  XinPaiWuXingResult,
} from './types';

interface QiongTongBranchPredicate {
  visibleStems?: string[];
  hiddenStems?: string[];
  anyStems?: string[];
  absentStems?: string[];
  sanHeElement?: WuXingElement;
  minStemCount?: { stem: string; count: number };
  requirePureYin?: boolean;
  requirePureYang?: boolean;
}

interface QiongTongBranchSpec {
  quote: string;
  predicate: QiongTongBranchPredicate;
}

interface VerifiedQiongTongEntry {
  id: string;
  source: string;
  edition?: string;
  chapter: string;
  sourceType: CitationSourceType;
  generalRule: string;
  branches: QiongTongBranchSpec[];
  exceptions: string[];
  applicableConditions: string;
}

interface VerifiedCuratedEntry {
  id: string;
  source: string;
  edition?: string;
  chapter: string;
  sourceType: CitationSourceType;
  quote: string;
  explanation: string;
  applicableConditions: string;
  exceptions: string[];
}

interface VerifiedClassicsCorpus {
  schemaVersion: string;
  corpusPolicy: Record<CitationSourceType, string>;
  qiongtong: Record<string, VerifiedQiongTongEntry>;
  entries: Record<string, VerifiedCuratedEntry>;
}

const CORPUS = verifiedClassicsJson as unknown as VerifiedClassicsCorpus;

export function getVerifiedClassicsCorpus(): VerifiedClassicsCorpus {
  return CORPUS;
}

/**
 * 將動態嵌入典籍說明（relevance / explanation）的簡體命理用字統一轉為正體中文，避免引文說明出現簡繁混雜。
 * 注意：原典 quote 本身一律直接取自 verified-classics.json，不做任何改字或動態拼接。
 */
const SIMPLIFIED_TO_TRADITIONAL: Record<string, string> = {
  运: '運', 气: '氣', 势: '勢', 强: '強', 伤: '傷', 杀: '殺', 财: '財', 阳: '陽', 阴: '陰',
  冲: '沖', 决: '決', 虚: '虛', 实: '實', 断: '斷', 论: '論', 机: '機', 过: '過', 赢: '贏',
  输: '輸', 湿: '濕', 温: '溫', 严: '嚴', 调: '調', 穷: '窮', 鉴: '鑑', 栏: '欄', 诠: '詮',
  阐: '闡', 诀: '訣', 盘: '盤', 门: '門', 级: '級', 紧: '緊', 贴: '貼', 补: '補', 应: '應',
  岁: '歲', 节: '節', 纳: '納', 库: '庫', 闭: '閉', 开: '開', 药: '藥', 疗: '療', 卫: '衛',
  护: '護', 关: '關', 转: '轉', 顺: '順', 专: '專', 从: '從', 极: '極', 杂: '雜', 损: '損',
  败: '敗', 纯: '純', 贵: '貴', 禄: '祿', 寿: '壽', 灾: '災', 祸: '禍', 难: '難', 险: '險',
  压: '壓', 劳: '勞', 扰: '擾', 显: '顯', 现: '現', 见: '見', 观: '觀', 视: '視', 觉: '覺',
  识: '識', 评: '評', 证: '證', 说: '說', 话: '話', 语: '語', 释: '釋', 义: '義', 点: '點',
  条: '條', 项: '項', 类: '類', 别: '別', 对: '對', 与: '與', 为: '為', 无: '無', 当: '當',
  时: '時', 间: '間', 须: '須', 虽: '雖', 则: '則', 仅: '僅', 复: '復', 还: '還', 进: '進',
  达: '達', 远: '遠', 边: '邊', 处: '處', 属: '屬', 层: '層', 体: '體', 宾: '賓', 归: '歸',
  结: '結', 构: '構', 统: '統', 综: '綜', 总: '總', 线: '線', 经: '經', 纲: '綱', 组: '組',
  织: '織', 续: '續', 细: '細', 终: '終', 给: '給', 维: '維', 带: '帶', 帮: '幫', 广: '廣',
  场: '場', 块: '塊', 坏: '壞', 坚: '堅', 执: '執', 报: '報', 择: '擇', 担: '擔', 换: '換',
  扩: '擴', 扬: '揚', 数: '數', 权: '權', 标: '標', 检: '檢', 残: '殘', 毕: '畢', 汇: '匯',
  济: '濟', 泽: '澤', 洁: '潔', 浊: '濁', 测: '測', 浑: '渾', 润: '潤', 渊: '淵', 渐: '漸',
  满: '滿', 滥: '濫', 灭: '滅', 灵: '靈', 炼: '煉', 炽: '熾', 烧: '燒', 热: '熱', 独: '獨',
  环: '環', 产: '產', 畅: '暢', 发: '發', 盖: '蓋', 尽: '盡', 稳: '穩', 积: '積', 称: '稱',
  竞: '競', 简: '簡', 荣: '榮', 获: '獲', 营: '營', 规: '規', 触: '觸', 计: '計', 认: '認',
  议: '議', 讯: '訊', 记: '記', 讲: '講', 许: '許', 设: '設', 详: '詳', 误: '誤', 请: '請',
  诸: '諸', 读: '讀', 谋: '謀', 谓: '謂', 贫: '貧', 贯: '貫', 责: '責', 贤: '賢', 质: '質',
  贪: '貪', 资: '資', 赋: '賦', 赖: '賴', 趋: '趨', 跃: '躍', 软: '軟', 轻: '輕', 载: '載',
  较: '較', 辅: '輔', 辉: '輝', 迁: '遷', 这: '這', 连: '連', 适: '適', 选: '選', 递: '遞',
  遗: '遺', 遥: '遙', 邻: '鄰', 郁: '鬱', 钟: '鐘', 钢: '鋼', 铁: '鐵', 锁: '鎖', 锋: '鋒',
  错: '錯', 锻: '鍛', 镇: '鎮', 长: '長', 问: '問', 闰: '閏', 闲: '閒', 闷: '悶', 闻: '聞',
  阁: '閣', 阅: '閱', 阔: '闊', 阶: '階', 际: '際', 陆: '陸', 随: '隨', 隐: '隱', 离: '離',
  静: '靜', 顶: '頂', 顽: '頑', 顾: '顧', 顿: '頓', 预: '預', 领: '領', 颇: '頗', 频: '頻',
  题: '題', 颠: '顛', 风: '風', 飞: '飛', 养: '養', 馆: '館', 马: '馬', 驭: '馭', 驱: '驅',
  驾: '駕', 验: '驗', 骑: '騎', 鲜: '鮮', 凤: '鳳', 齐: '齊', 龄: '齡', 龙: '龍', 龟: '龜',
  绶: '綬', 枭: '梟', 泄: '洩', 克: '剋', 个: '個', 众: '眾', 优: '優', 会: '會', 传: '傳',
  伦: '倫', 余: '餘', 侧: '側', 债: '債', 倾: '傾', 仪: '儀', 储: '儲', 儿: '兒', 党: '黨',
  兰: '蘭', 兴: '興', 内: '內', 农: '農', 况: '況', 冻: '凍', 净: '淨', 准: '準', 减: '減',
  几: '幾', 凭: '憑', 击: '擊', 刚: '剛', 创: '創', 剂: '劑', 剑: '劍', 剧: '劇', 劝: '勸',
  办: '辦', 务: '務', 动: '動', 励: '勵', 劲: '勁', 区: '區', 医: '醫', 华: '華', 协: '協',
  单: '單', 却: '卻', 历: '歷', 厉: '厲', 参: '參', 双: '雙', 变: '變', 叠: '疊', 叶: '葉',
  号: '號', 听: '聽', 启: '啟', 员: '員', 响: '響', 团: '團', 园: '園', 围: '圍', 国: '國',
  图: '圖', 圆: '圓', 圣: '聖', 夺: '奪', 奋: '奮', 奖: '獎', 奥: '奧', 妇: '婦', 婚: '婚',
  学: '學', 宁: '寧', 宝: '寶', 审: '審', 宫: '宮', 宽: '寬', 导: '導', 将: '將', 尔: '爾',
  尘: '塵', 尝: '嘗', 届: '屆', 屡: '屢', 岂: '豈', 岭: '嶺', 师: '師', 庄: '莊', 庆: '慶',
  废: '廢', 异: '異', 弃: '棄', 张: '張', 弥: '彌', 录: '錄', 彻: '徹', 径: '徑', 忧: '憂',
  怀: '懷', 态: '態', 恋: '戀', 恶: '惡', 恼: '惱', 悬: '懸', 惊: '驚', 惧: '懼', 惨: '慘',
  惯: '慣', 愿: '願', 战: '戰', 抛: '拋', 拥: '擁', 拦: '攔', 拨: '撥', 挂: '掛', 挡: '擋',
  挥: '揮', 舍: '捨', 据: '據', 携: '攜', 摆: '擺', 摇: '搖', 摊: '攤', 撑: '撐', 敛: '斂',
  斩: '斬', 旧: '舊', 旷: '曠', 昼: '晝', 晓: '曉', 书: '書', 术: '術', 栋: '棟', 树: '樹',
  样: '樣', 桥: '橋', 档: '檔', 梦: '夢', 楼: '樓', 横: '橫', 毁: '毀', 汤: '湯', 沟: '溝',
  没: '沒', 沧: '滄', 泪: '淚', 洒: '灑', 浇: '澆', 涂: '塗', 涌: '湧', 涛: '濤', 涨: '漲',
  游: '遊', 湾: '灣', 溃: '潰', 滩: '灘', 灯: '燈', 灿: '燦', 炉: '爐', 烛: '燭', 烟: '煙',
  牵: '牽', 状: '狀', 犹: '猶', 狭: '狹', 狱: '獄', 猪: '豬', 琐: '瑣', 琼: '瓊', 硕: '碩',
  确: '確', 礼: '禮', 种: '種', 筑: '築', 筹: '籌', 签: '簽', 粮: '糧', 红: '紅', 纤: '纖',
  约: '約', 纪: '紀', 纵: '縱', 纷: '紛', 纸: '紙', 练: '練', 绊: '絆', 绕: '繞', 绘: '繪',
  络: '絡', 绝: '絕', 继: '繼', 绩: '績', 绪: '緒', 绵: '綿', 绿: '綠', 缓: '緩', 编: '編',
  缘: '緣', 缚: '縛', 缠: '纏', 缩: '縮', 网: '網', 罗: '羅', 罚: '罰', 罢: '罷', 联: '聯',
  聪: '聰', 声: '聲', 职: '職', 肃: '肅', 肤: '膚', 肾: '腎', 胆: '膽', 胜: '勝', 脉: '脈',
  脏: '臟', 脑: '腦', 脚: '腳', 脱: '脫', 脸: '臉', 腊: '臘', 腾: '騰', 临: '臨', 艰: '艱',
  艺: '藝', 苍: '蒼', 苏: '蘇', 荐: '薦', 莲: '蓮', 萧: '蕭', 蚀: '蝕', 装: '裝', 誉: '譽',
  丰: '豐', 贝: '貝', 贞: '貞', 负: '負', 买: '買', 费: '費', 贸: '貿', 贺: '賀', 贼: '賊',
  赏: '賞', 赐: '賜', 赔: '賠', 赚: '賺', 赛: '賽', 赞: '贊', 赠: '贈', 赶: '趕', 躯: '軀',
  车: '車', 轨: '軌', 轮: '輪', 辞: '辭', 辟: '闢', 辩: '辯', 酿: '釀', 里: '裡', 钥: '鑰',
  铭: '銘', 锐: '銳', 银: '銀', 铸: '鑄', 链: '鏈', 销: '銷', 镜: '鏡', 阵: '陣', 韵: '韻',
  页: '頁', 饱: '飽', 鱼: '魚', 鸟: '鳥', 鸣: '鳴', 鸿: '鴻', 齿: '齒', 东: '東', 业: '業',
  丝: '絲', 两: '兩', 丧: '喪', 丽: '麗', 举: '舉', 么: '麼', 乌: '烏', 乐: '樂', 习: '習',
  乡: '鄉', 乱: '亂', 争: '爭', 亏: '虧', 云: '雲', 亚: '亞', 亲: '親', 们: '們', 价: '價',
  伟: '偉', 伪: '偽', 偿: '償', 兑: '兌', 兽: '獸', 写: '寫', 军: '軍', 凉: '涼', 划: '劃',
  刘: '劉', 删: '刪', 卖: '賣', 厅: '廳', 厌: '厭', 县: '縣', 叙: '敘', 叹: '嘆', 吗: '嗎',
  吴: '吳', 唤: '喚', 墙: '牆', 够: '夠', 夹: '夾', 妈: '媽', 孙: '孫', 寻: '尋', 岛: '島',
  帅: '帥', 帐: '帳', 庙: '廟', 弯: '彎', 弹: '彈', 忆: '憶', 戏: '戲', 扑: '撲', 扫: '掃',
  抚: '撫', 拟: '擬', 拢: '攏', 拣: '揀', 挣: '掙', 挤: '擠', 捣: '搗', 掷: '擲', 摄: '攝',
  敌: '敵', 斋: '齋', 斗: '鬥', 晒: '曬', 晕: '暈', 暂: '暫', 柜: '櫃', 栈: '棧', 欢: '歡',
  欧: '歐', 壳: '殼', 洼: '窪', 滚: '滾', 滤: '濾', 滨: '濱', 烦: '煩', 爱: '愛', 爷: '爺',
  牺: '犧', 献: '獻', 码: '碼', 祷: '禱', 禅: '禪', 窃: '竊', 窝: '窩', 窥: '窺', 篮: '籃',
  纠: '糾', 纹: '紋', 纺: '紡', 纽: '紐', 绅: '紳', 缝: '縫', 缴: '繳', 卧: '臥', 舰: '艦',
  舱: '艙', 艳: '豔', 蓝: '藍', 袭: '襲', 裤: '褲', 贩: '販', 贿: '賄', 赌: '賭', 轰: '轟',
  辆: '輛', 辑: '輯', 钱: '錢', 钻: '鑽', 铜: '銅', 铺: '鋪', 键: '鍵', 闪: '閃', 闯: '闖',
  闹: '鬧', 队: '隊', 颁: '頒', 颂: '頌', 颗: '顆', 额: '額', 饥: '飢', 饭: '飯', 饮: '飲',
  饰: '飾', 驰: '馳', 驻: '駐', 骗: '騙', 骤: '驟', 鲁: '魯', 鹏: '鵬', 鹰: '鷹', 钺: '鉞',
  穑: '穡', 煅: '煆', 于: '於', 并: '並', 备: '備', 滞: '滯', 碍: '礙', 锚: '錨', 绑: '綁',
  迟: '遲', 违: '違', 迈: '邁', 译: '譯', 试: '試', 诗: '詩', 询: '詢', 该: '該', 谈: '談',
  谨: '謹', 谢: '謝', 谦: '謙', 贷: '貸', 逻: '邏', 户: '戶', 占: '佔', 蛰: '蟄',
};

const PHRASE_TO_TRADITIONAL: Array<[RegExp, string]> = [
  [/前后/g, '前後'],
  [/之后/g, '之後'],
  [/而后/g, '而後'],
  [/随后/g, '隨後'],
  [/然后/g, '然後'],
  [/最后/g, '最後'],
  [/今后/g, '今後'],
  [/以后/g, '以後'],
  [/往后/g, '往後'],
  [/日后/g, '日後'],
  [/身后/g, '身後'],
  [/滞后/g, '滯後'],
  [/后劲/g, '後勁'],
  [/后运/g, '後運'],
  [/后五/g, '後五'],
  [/后半/g, '後半'],
  [/后以/g, '後以'],
  [/后扶/g, '後扶'],
  [/后通/g, '後通'],
  [/后见/g, '後見'],
  [/后有/g, '後有'],
  [/先([財财印食傷伤官殺杀])([財财印食傷伤官殺杀])后/g, '先$1$2後'],
  [/([財财印食傷伤官殺杀])先([財财印食傷伤官殺杀])后/g, '$1先$2後'],
  [/(立春|驚蟄|惊蛰|清明|立夏|芒種|芒种|小暑|立秋|白露|寒露|立冬|大雪|小寒|交節|交节|大寒)后/g, '$1後'],
  [/着眼/g, '著眼'],
  [/着重/g, '著重'],
  [/顯着|显着/g, '顯著'],
  [/后(\s*\d|\s*天)/g, '後$1'],
  [/([\u4e00-\u9fff])后([，。；、）】」])/g, '$1後$2'],
];

export function toTraditional(text: string): string {
  let out = '';
  for (const ch of text) {
    out += SIMPLIFIED_TO_TRADITIONAL[ch] ?? ch;
  }
  for (const [re, rep] of PHRASE_TO_TRADITIONAL) {
    out = out.replace(re, rep);
  }
  return out;
}

const SKIP_TRADITIONAL_KEYS = new Set([
  'citationId',
  'claimId',
  'code',
  'schoolKey',
  'sourceType',
  'version',
  'engine_version',
  'rule_version',
  'urgency',
  'confidence',
  'generated_at',
  'firstHandoverDate',
  'nextHandoverDate',
  'time_basis',
  'input_mode',
  'key',
]);

export function deepToTraditional<T>(value: T): T {
  if (typeof value === 'string') return toTraditional(value) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => deepToTraditional(item)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SKIP_TRADITIONAL_KEYS.has(k) ? v : deepToTraditional(v);
    }
    return out as T;
  }
  return value;
}

/**
 * 嚴格從 verified-classics.json 載入已核校引文，禁止於程式中動態合成偽古籍原文。
 */
function resolveCuratedCitation(
  entryId: string,
  relevance: string,
  explanationOverride?: string
): ClassicalCitation {
  const entry = CORPUS.entries[entryId];
  if (!entry) {
    throw new Error(`Verified classic entry not found: ${entryId}`);
  }
  return {
    citationId: entry.id,
    sourceType: entry.sourceType,
    source: entry.source,
    ...(entry.edition ? { edition: entry.edition } : {}),
    chapter: entry.chapter,
    quote: entry.quote,
    applicableConditions: entry.applicableConditions,
    exceptions: [...entry.exceptions],
    explanation: explanationOverride ? toTraditional(explanationOverride) : entry.explanation,
    relevance: toTraditional(relevance),
  };
}

/**
 * 選項 A（精準分段法）：
 * 依實際四柱干支核對《窮通寶鑑》120 格內各條條件分支，只挑出「本盤真正命中條件」的逐字原文。
 */
function matchQiongTongBranches(
  qt: VerifiedQiongTongEntry,
  pillars?: Record<PillarKey, SchoolPillarInfo>
): MatchedBranchQuote[] {
  if (!pillars || !qt.branches.length) return [];

  const visiblePosMap = new Map<string, string[]>();
  const hiddenPosMap = new Map<string, string[]>();
  const allBranches = new Set<string>();

  const activeKeys = PILLAR_KEYS.filter((k) => Boolean(pillars[k].stem && pillars[k].branch));
  for (const k of activeKeys) {
    const p = pillars[k];
    allBranches.add(p.branch);
    if (k !== 'day') {
      const list = visiblePosMap.get(p.stem) ?? [];
      list.push(`${toTraditional(p.label)}干${p.stem}`);
      visiblePosMap.set(p.stem, list);
    }
    for (const h of p.hiddenStems) {
      const list = hiddenPosMap.get(h.stem) ?? [];
      list.push(`${toTraditional(p.label)}支${p.branch}藏${h.stem}`);
      hiddenPosMap.set(h.stem, list);
    }
  }

  const matchedSanHeElements = new Set<WuXingElement>();
  const sanHeDesc = new Map<WuXingElement, string>();
  for (const grp of BRANCH_SANHE_GROUPS) {
    if (grp.branches.every((b) => allBranches.has(b))) {
      matchedSanHeElements.add(grp.result);
      sanHeDesc.set(grp.result, `${grp.branches.join('')}三合${grp.result}局`);
    }
  }

  const YIN_STEMS = new Set(['乙', '丁', '己', '辛', '癸']);
  const YIN_BRANCHES = new Set(['丑', '卯', '巳', '未', '酉', '亥']);
  const isPureYin =
    activeKeys.length === 4 &&
    activeKeys.every((k) => YIN_STEMS.has(pillars[k].stem) && YIN_BRANCHES.has(pillars[k].branch));
  const isPureYang =
    activeKeys.length === 4 &&
    activeKeys.every((k) => !YIN_STEMS.has(pillars[k].stem) && !YIN_BRANCHES.has(pillars[k].branch));

  // 統計各天干於「四柱天干＋地支本氣」之實質強出現次數（不把單一中餘氣誤當作「一派／多」）
  const strongStemCount = new Map<string, number>();
  for (const k of activeKeys) {
    const p = pillars[k];
    strongStemCount.set(p.stem, (strongStemCount.get(p.stem) ?? 0) + 1);
    const mainHidden = p.hiddenStems[0]?.stem;
    if (mainHidden) {
      strongStemCount.set(mainHidden, (strongStemCount.get(mainHidden) ?? 0) + 1);
    }
  }

  const matched: MatchedBranchQuote[] = [];
  for (const br of qt.branches) {
    const pred = br.predicate;
    const reasons: string[] = [];
    let ok = true;

    if (pred.requirePureYin) {
      if (!isPureYin) continue;
      reasons.push('四柱干支皆屬純陰');
    }
    if (pred.requirePureYang) {
      if (!isPureYang) continue;
      reasons.push('四柱干支皆屬純陽');
    }

    if (pred.minStemCount) {
      const cnt = strongStemCount.get(pred.minStemCount.stem) ?? 0;
      if (cnt < pred.minStemCount.count) continue;
      reasons.push(`四柱天干與地支本氣共見 ${cnt} 處「${pred.minStemCount.stem}」（達≥${pred.minStemCount.count}成勢門檻）`);
    }

    if (pred.visibleStems?.length) {
      for (const s of pred.visibleStems) {
        const pos = visiblePosMap.get(s);
        if (!pos || pos.length === 0) {
          ok = false;
          break;
        }
        reasons.push(`透干見${pos.join('、')}`);
      }
    }
    if (!ok) continue;

    if (pred.hiddenStems?.length) {
      for (const s of pred.hiddenStems) {
        const hpos = hiddenPosMap.get(s);
        const vpos = visiblePosMap.get(s);
        // 要求該干至少藏於地支；若同時標明「X藏Y透」，偏重藏而未透，若支中有藏亦標明
        if (!hpos || hpos.length === 0 || (vpos && vpos.length > 0 && pred.visibleStems && !pred.visibleStems.includes(s))) {
          ok = false;
          break;
        }
        reasons.push(`地支藏${hpos.join('、')}`);
      }
    }
    if (!ok) continue;

    if (pred.anyStems?.length) {
      for (const s of pred.anyStems) {
        const vpos = visiblePosMap.get(s) ?? [];
        const hpos = hiddenPosMap.get(s) ?? [];
        if (vpos.length === 0 && hpos.length === 0) {
          ok = false;
          break;
        }
        reasons.push(vpos.length ? `干見${vpos.join('、')}` : `支藏${hpos.join('、')}`);
      }
    }
    if (!ok) continue;

    if (pred.absentStems?.length) {
      for (const s of pred.absentStems) {
        const vpos = visiblePosMap.get(s) ?? [];
        const hpos = hiddenPosMap.get(s) ?? [];
        if (vpos.length > 0 || hpos.length > 0) {
          ok = false;
          break;
        }
        reasons.push(`原局干支俱無${s}`);
      }
    }
    if (!ok) continue;

    if (pred.sanHeElement) {
      if (!matchedSanHeElements.has(pred.sanHeElement)) {
        ok = false;
      } else {
        reasons.push(`地支成${sanHeDesc.get(pred.sanHeElement)}`);
      }
    }
    if (!ok) continue;

    if (reasons.length > 0) {
      matched.push({
        quote: br.quote,
        matchedCondition: `原局實盤命中：${reasons.join('；')}`,
      });
    }
    if (matched.length >= 3) break;
  }

  return matched;
}

export function buildTiaoHouCitations(
  entry: TiaoHouEntry,
  grade: TiaoHouResult['grade'],
  climateSummary: string,
  pillars?: Record<PillarKey, SchoolPillarInfo>
): ClassicalCitation[] {
  const key = `${entry.stem}${entry.monthBranch}`;
  const qt = CORPUS.qiongtong[key];
  if (!qt) {
    throw new Error(`Missing verified QiongTong entry for ${key}`);
  }

  const matchedBranchQuotes = matchQiongTongBranches(qt, pillars);
  const citations: ClassicalCitation[] = [
    {
      citationId: qt.id,
      sourceType: qt.sourceType,
      source: qt.source,
      ...(qt.edition ? { edition: qt.edition } : {}),
      chapter: qt.chapter,
      quote: qt.generalRule,
      ...(matchedBranchQuotes.length ? { matchedBranchQuotes } : {}),
      applicableConditions: qt.applicableConditions,
      exceptions: [...qt.exceptions],
      explanation: toTraditional(`${entry.principle}。${entry.classicNote}。`),
      relevance: toTraditional(
        `${climateSummary}本盤調候評定為「${grade}」${matchedBranchQuotes.length ? `，並逐字命中 ${matchedBranchQuotes.length} 條原典分支條件` : '（原局以月令總論與例外但書為準，未命中特定雙透／三合分支）'}。`
      ),
    },
  ];

  // 冬月木／冬月水補充公共領域《窮通寶鑑》五行冬令總論
  const winterBranches = new Set(['亥', '子', '丑']);
  if (winterBranches.has(entry.monthBranch) && (entry.stem === '甲' || entry.stem === '乙')) {
    citations.push(
      resolveCuratedCitation(
        'qt_general_wood_winter',
        `本命「${entry.stem}」日主生於冬月（${entry.monthBranch}月），先以冬木暖局固根為急。`
      )
    );
  } else if (winterBranches.has(entry.monthBranch) && (entry.stem === '壬' || entry.stem === '癸')) {
    citations.push(
      resolveCuratedCitation(
        'qt_general_water_winter',
        `本命「${entry.stem}」日主生於冬月（${entry.monthBranch}月），先以冬水除寒止泛為急。`
      )
    );
  }

  if (entry.urgency === 'critical' || entry.urgency === 'high') {
    citations.push(
      resolveCuratedCitation(
        'qt_general_climate_priority',
        `本盤調候急迫度為「${entry.urgency}」，須將調候藥神「${entry.primaryStems.concat(entry.secondaryStems).join('、')}」與月令格局互參。`
      )
    );
  }

  const LIANG_SPECIAL_KEYS = new Set(['乙巳', '乙子', '乙丑', '辛巳', '辛申', '辛寅']);
  if (LIANG_SPECIAL_KEYS.has(key)) {
    citations.push(
      resolveCuratedCitation(
        'liang_qiongtong_duyi',
        `本組合「${key}」正屬梁湘潤《評注》特別標舉之獨一用神／辛日寅月用己特例結構。`
      )
    );
  }

  return citations;
}

export function buildWangShuaiCitations(
  dayStem: string,
  strengthLevel: WangShuaiResult['strengthLevel'],
  strategy: WangShuaiResult['strategy'],
  flowStatus: WangShuaiResult['flowAndMediation']['status'],
  hasConflicts: boolean,
  options: {
    clarity?: '一清到底' | '澄浊求清' | '半浊半清' | '满盘浊气';
    hasHiddenArch?: boolean;
    hasHeavyOfficer?: boolean;
  } = {}
): ClassicalCitation[] {
  const citations: ClassicalCitation[] = [];
  const stemId = `dts_stem_${dayStem}`;
  if (CORPUS.entries[stemId]) {
    citations.push(
      resolveCuratedCitation(
        stemId,
        `闡明本命日主「${dayStem}」之先天五行性情與喜忌本質。`
      )
    );
  }

  const tradLevel = toTraditional(strengthLevel);
  const tradStrategy = toTraditional(strategy);

  if (strategy === '扶抑·抑旺' || strategy === '扶抑·扶弱') {
    citations.push(
      resolveCuratedCitation(
        'dts_shuaiwang',
        `本命定性為「${tradLevel}」，採「${tradStrategy}」策略以求中和。`
      )
    );
  } else if (strategy === '顺势·从旺') {
    citations.push(
      resolveCuratedCitation(
        'dts_shunni',
        `本命定性為「${tradLevel}」，須順其旺勢、忌逆犯旺神。`
      )
    );
  } else if (strategy === '顺势·从弱') {
    citations.push(
      resolveCuratedCitation(
        'dts_cong_zhen',
        `本命定性為「${tradLevel}」，宜檢核真從／假從並順從全局旺勢。`
      )
    );
  } else {
    citations.push(
      resolveCuratedCitation(
        'dts_zhonghe',
        `本命定性為「${tradLevel}」，策略為「${tradStrategy}」，重在去病歸於中和。`
      )
    );
  }

  if (options.hasHeavyOfficer) {
    citations.push(
      resolveCuratedCitation(
        'qlmg_shazhong_huazhi',
        '本盤官殺權重偏高而日主承壓，依《千里命稿》實例原則優先取印化殺或食傷制殺，忌再以財黨殺。'
      )
    );
  }

  if (hasConflicts || flowStatus === '两行交战需通关') {
    citations.push(
      resolveCuratedCitation(
        'dts_tongge',
        '本盤檢出兩行交戰，通關藥神於原局與歲運中具備關鍵化解力。'
      )
    );
  } else if (flowStatus === '顺生流通') {
    citations.push(
      resolveCuratedCitation(
        'dts_yuanliu',
        '對應本盤「順生流通」之五行源流特徵。'
      )
    );
  }

  if (options.clarity) {
    const isClearTier = options.clarity === '一清到底' || options.clarity === '澄浊求清';
    citations.push(
      resolveCuratedCitation(
        isClearTier ? 'dts_qingzhuo_clear' : 'dts_qingzhuo_turbid',
        `本盤依《滴天髓・清濁論》嚴格校準為「${toTraditional(options.clarity)}」。`
      )
    );
  }

  if (options.hasHiddenArch) {
    citations.push(
      resolveCuratedCitation(
        'dts_dizhi_anchong',
        '本盤相鄰地支檢出暗拱／暗夾之支，補充明盤之外的隱性五行援氣。'
      )
    );
  }

  return citations;
}

const GEJU_PATTERN_TO_ID: Record<string, string> = {
  正官格: 'zp_zhengguan',
  '七杀格（偏官格）': 'zp_qisha',
  正财格: 'zp_cai',
  偏财格: 'zp_cai',
  正印格: 'zp_yinshou',
  '偏印格（枭神格）': 'zp_yinshou',
  食神格: 'zp_shishen',
  伤官格: 'zp_shangguan',
  建禄格: 'zp_jianlu',
  阳刃格: 'zp_yangren',
  月劫格: 'zp_jianlu',
};

export function buildGeJuCitations(
  patternName: string,
  patternStatus: GeJuResult['patternStatus'],
  hasSpecial: boolean,
  options: {
    basePatternName?: string;
    isZaQi?: boolean;
    hasBranchClashOrPunishment?: boolean;
    hasTransformation?: boolean;
    hasPositionOrderFinding?: boolean;
    hasLuckChange?: boolean;
    subPattern?: string;
    isJinShuiShangGuan?: boolean;
    isCaiPeiYin?: boolean;
    hasShiShenQiLu?: boolean;
  } = {}
): ClassicalCitation[] {
  const tradPattern = toTraditional(patternName);
  const tradStatus = toTraditional(patternStatus);
  const tradSub = options.subPattern ? toTraditional(options.subPattern) : '';

  const citations: ClassicalCitation[] = [
    resolveCuratedCitation(
      'zp_yongshen',
      `本命立為「${tradPattern}」${tradSub ? `（子格：${tradSub}）` : ''}，據此判別順用／逆用方向與相神喜忌。`
    ),
  ];

  if (options.isZaQi) {
    citations.push(
      resolveCuratedCitation(
        'zp_zaqi',
        `本命生於辰戌丑未四墓庫月令，立為「${tradPattern}」，須嚴格核對透干會支之有情無情與清濁度。`
      )
    );
    if (options.hasBranchClashOrPunishment) {
      citations.push(
        resolveCuratedCitation(
          'zp_muku',
          '釐清子平格局派對墓庫刑沖之立場（不以逢沖即發一概而論），避免與盲派開庫混為一談。'
        )
      );
    }
  }

  if (options.hasTransformation) {
    citations.push(
      resolveCuratedCitation(
        'zp_bianhua',
        '本盤月令參與原局三合／三會成局，觸發《子平真詮》用神變化規則。'
      )
    );
  }

  const lookupKey = options.basePatternName || patternName;
  const patternEntryId = GEJU_PATTERN_TO_ID[patternName] ?? GEJU_PATTERN_TO_ID[lookupKey];
  if (patternEntryId) {
    citations.push(
      resolveCuratedCitation(
        patternEntryId,
        `直接印證本盤主格「${tradPattern}」之成敗核心、相神配置與例外但書。`
      )
    );
  } else if (hasSpecial) {
    citations.push(
      resolveCuratedCitation(
        'zp_waige',
        `本盤立為特殊格局「${tradPattern}」，依外格用舍原則裁定。`
      )
    );
  }

  if (options.isCaiPeiYin) {
    citations.push(
      resolveCuratedCitation(
        'zp_cai_peiyin',
        '本盤財格身弱或兼見七殺而有印星透護，依「財格佩印／財用煞印」專條定格取相。'
      )
    );
  }

  if (options.isJinShuiShangGuan) {
    citations.push(
      resolveCuratedCitation(
        'zp_qihou_shangguan',
        '本盤屬金水傷官結構，必須引用《論用神配氣候得失》金水見官反為秀氣特例，嚴防斷章取義妄斷為禍百端。'
      )
    );
  }

  if (options.hasShiShenQiLu) {
    citations.push(
      resolveCuratedCitation(
        'liujun_shishenqilu',
        '本盤檢出食神騎祿外格兼象，並同步附註原書「忌梟印、怕沖祿」之限制但書。'
      )
    );
  }

  if (options.hasPositionOrderFinding) {
    citations.push(
      resolveCuratedCitation(
        'zp_xianhou',
        '對應本盤天干阻隔與生剋先後次序審核。'
      )
    );
  }

  if (options.hasBranchClashOrPunishment) {
    citations.push(
      resolveCuratedCitation(
        'zp_xingchong',
        '本盤地支檢出刑沖交戰，故嚴格排除「清純無瑕」評級並同步稽核會合解沖機制。'
      )
    );
    citations.push(
      resolveCuratedCitation(
        'zz_xingchong_poge',
        '【他造舉例・僅借理法，非指本盤有卯／戌字眼】依黃大陸《子平正宗》嚴格審格口徑，兼驗刑沖穿害之合解與相神完好度以定成格有救應或破格。'
      )
    );
  }

  if (
    options.hasBranchClashOrPunishment ||
    patternStatus === '成格有救应' ||
    patternStatus === '破格待救' ||
    patternStatus === '成中有瑕'
  ) {
    citations.push(
      resolveCuratedCitation(
        'zp_chengbai',
        `本盤格局評定為「${tradStatus}」，重在逐項核對原局帶忌與救應機制。`
      )
    );
  } else {
    citations.push(
      resolveCuratedCitation(
        'zp_xiangshen',
        `本盤格局「${tradStatus}」，關鍵在護持相神完好無破。`
      )
    );
  }

  if (options.hasLuckChange) {
    citations.push(
      resolveCuratedCitation(
        'zp_xingyun_touqing',
        '本盤當前歲運觸發行運透清成格／會局變格／解沖變動訊號。'
      )
    );
  }

  return citations;
}

export function buildBlindCitations(chart: any): ClassicalCitation[] {
  const blind = chart?.blind_judgment;
  const mainlineTitle = String(blind?.presentation?.title || blind?.mainline?.primary?.title || '');
  const tradMainline = toTraditional(mainlineTitle);

  const citations: ClassicalCitation[] = [
    resolveCuratedCitation(
      'axiom_blind_tiyong',
      `本盤真一盲派第一主線定為「${tradMainline || '原局做功主線'}」（現代盲派實作法則，非古籍刊本）。`
    ),
  ];

  if (mainlineTitle.includes('制财')) {
    citations.push(
      resolveCuratedCitation(
        'axiom_blind_zhicai',
        `直接對應本盤「${tradMainline}」之做功結構與成果歸屬判讀。`
      )
    );
  } else if (mainlineTitle.includes('制杀') || mainlineTitle.includes('制官')) {
    citations.push(
      resolveCuratedCitation(
        'axiom_blind_zhiguan',
        `直接對應本盤「${tradMainline}」之做功主線。`
      )
    );
  } else if (mainlineTitle.includes('合官') || mainlineTitle.includes('合财')) {
    citations.push(
      resolveCuratedCitation(
        'axiom_blind_hegong',
        '對應本盤主位合功結構。'
      )
    );
  }

  const hasTomb = Array.isArray(blind?.timing?.tomb_states) && blind.timing.tomb_states.length > 0;
  if (hasTomb) {
    citations.push(
      resolveCuratedCitation(
        'axiom_blind_muku',
        '本盤存在動態墓庫狀態，歲運逢沖合墓庫之年為關鍵變動應期。'
      )
    );
  }

  citations.push(
    resolveCuratedCitation(
      'axiom_blind_dayun5yr',
      '對應本盤大運干支五年分運與年命納音交運節點推演規則。'
    )
  );

  return citations;
}

export function buildXinPaiWuXingCitations(
  xinpai: XinPaiWuXingResult['xinpai'],
  wuxingPai: XinPaiWuXingResult['wuxingPai']
): ClassicalCitation[] {
  const citations: ClassicalCitation[] = [];

  if (xinpai.monthBranchVoid) {
    citations.push(
      resolveCuratedCitation('axiom_xinpai_kongwang', xinpai.strengthBasis)
    );
  } else {
    citations.push(
      resolveCuratedCitation('axiom_xinpai_jintie', xinpai.strengthBasis)
    );
  }

  if (xinpai.adjacentThreeChars.some((a) => a.role === '反断候选')) {
    citations.push(
      resolveCuratedCitation(
        'axiom_xinpai_fanduan',
        `本盤緊貼三字中存在反斷候選：${xinpai.adjacentThreeChars
          .filter((a) => a.role === '反断候选')
          .map((a) => `${a.position}${a.char}(${a.tenGod})`)
          .join('、')}。`
      )
    );
  }

  citations.push(
    resolveCuratedCitation(
      'xinpai_neiwai',
      '對應本盤月柱與時柱之六維內外環境推演（現代新派專著原文）。'
    )
  );

  if (xinpai.liuyueRuleGuidance?.available) {
    citations.push(
      resolveCuratedCitation('xinpai_liuyue', xinpai.liuyueRuleGuidance.ruleSummary)
    );
  }

  citations.push(
    resolveCuratedCitation('axiom_wuxing_liuzhuan', wuxingPai.prescription.summary)
  );

  if (wuxingPai.natalStemFlow.dayMasterUnderAttack) {
    citations.push(
      resolveCuratedCitation(
        'axiom_wuxing_rizhushouke',
        '本盤天干流轉觸發「日主受剋」，須優先採用印星通關方案。'
      )
    );
  }

  return citations;
}
