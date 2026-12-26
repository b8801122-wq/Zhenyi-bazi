import {
  BRANCH_ELEMENT,
  WUXING_LIST,
  branchesClash,
  getActivePillarKeys,
  getSeasonalState,
} from './shared';
import { toTraditional } from './classics-citations';
import type {
  PillarKey,
  SchoolPillarInfo,
  SeasonalState,
  WuXingElement,
} from './types';

/**
 * 四季旺相休囚死動態修正係數（v3.2.0 選項 A，依月令當令五行決定）
 * - 旺（當令）：×1.50
 * - 相（令生）：×1.20
 * - 休（生令）：×1.00（中性基準）
 * - 囚（克令）：×0.80
 * - 死（令克）：×0.60
 */
export const SEASONAL_STATE_MULTIPLIER: Record<SeasonalState, number> = {
  旺: 1.5,
  相: 1.2,
  休: 1.0,
  囚: 0.8,
  死: 0.6,
};

/** 靜態天干基準權重（平權每干 30 分，四干合計 120 分；六字模式三干合計 90 分） */
export const STATIC_STEM_WEIGHTS: Record<PillarKey, number> = {
  year: 30,
  month: 30,
  day: 30,
  hour: 30,
};

/** 靜態地支基準權重（平權每支 30 分代表每月 30 日人元分野，四支合計 120 分；六字模式合計 90 分） */
export const STATIC_BRANCH_WEIGHTS: Record<PillarKey, number> = {
  year: 30,
  month: 30,
  day: 30,
  hour: 30,
};

/** 動態階段「月令提綱」加權倍率（僅於動態修正時施加於月支藏干，靜態階段保持平權） */
export const MONTH_BRANCH_DYNAMIC_MULTIPLIER = 2.0;

/**
 * 十二地支「三十日人元司令分野」精確天數對照表（對齊 shared.ts MONTH_COMMANDER_SCHEDULE 及
 * 《淵海子平》《三命通會》《子平真詮》《易經基礎掌》《中國古代算命術》）：
 * - 單五行專氣支（子卯酉）：同氣合併為 30 日（子：壬10+癸20=水30；卯：甲10+乙20=木30；酉：庚10+辛20=金30）
 * - 四墓庫（辰戌丑未）：本氣 18 日、中氣 9 日、餘氣 3 日
 * - 四長生（寅巳申）：寅（甲16/丙7/戊7）、巳（丙16/庚9/戊5）、申（庚17/戊10/壬3，原典己7+戊3併計土10）
 * - 午（丁21/己9，原典丙10+丁11併計火21）、亥（壬21/甲9，對應通行雙藏干 70%/30% 配額）
 */
export const BRANCH_30_DAY_ALLOCATION: Record<
  string,
  Record<string, { days: number; role: '本氣' | '中氣' | '餘氣' }>
> = {
  子: { 癸: { days: 30, role: '本氣' } },
  丑: {
    己: { days: 18, role: '本氣' },
    癸: { days: 9, role: '中氣' },
    辛: { days: 3, role: '餘氣' },
  },
  寅: {
    甲: { days: 16, role: '本氣' },
    丙: { days: 7, role: '中氣' },
    戊: { days: 7, role: '餘氣' },
  },
  卯: { 乙: { days: 30, role: '本氣' } },
  辰: {
    戊: { days: 18, role: '本氣' },
    乙: { days: 9, role: '中氣' },
    癸: { days: 3, role: '餘氣' },
  },
  巳: {
    丙: { days: 16, role: '本氣' },
    庚: { days: 9, role: '中氣' },
    戊: { days: 5, role: '餘氣' },
  },
  午: {
    丁: { days: 21, role: '本氣' },
    己: { days: 9, role: '中氣' },
  },
  未: {
    己: { days: 18, role: '本氣' },
    丁: { days: 9, role: '中氣' },
    乙: { days: 3, role: '餘氣' },
  },
  申: {
    庚: { days: 17, role: '本氣' },
    戊: { days: 10, role: '中氣' },
    壬: { days: 3, role: '餘氣' },
  },
  酉: { 辛: { days: 30, role: '本氣' } },
  戌: {
    戊: { days: 18, role: '本氣' },
    辛: { days: 9, role: '中氣' },
    丁: { days: 3, role: '餘氣' },
  },
  亥: {
    壬: { days: 21, role: '本氣' },
    甲: { days: 9, role: '中氣' },
  },
};

const STORAGE_BRANCHES = new Set(['辰', '戌', '丑', '未']);

/**
 * 查詢單一地支藏干對應的 30 日分野天數與角色（優先按「地支 × 藏干字」精確對應，避免陣列順序錯位）。
 */
export function getHiddenStemAllocation(
  branch: string,
  stem: string,
  fallbackCount: number,
  fallbackIdx: number
): { days: number; ratio: number; role: '本氣' | '中氣' | '餘氣' } {
  const entry = BRANCH_30_DAY_ALLOCATION[branch]?.[stem];
  if (entry) {
    return {
      days: entry.days,
      ratio: entry.days / 30,
      role: entry.role,
    };
  }
  const ratios = getHiddenStemRatios(branch, fallbackCount);
  const ratio = ratios[fallbackIdx] ?? 0.1;
  const role: '本氣' | '中氣' | '餘氣' =
    fallbackIdx === 0 ? '本氣' : fallbackIdx === 1 ? '中氣' : '餘氣';
  return {
    days: Number((ratio * 30).toFixed(2)),
    ratio,
    role,
  };
}

/**
 * 向後相容輔助函式：依地支與藏干個數回傳比例陣列。
 */
export function getHiddenStemRatios(branch: string, count: number): number[] {
  const table = BRANCH_30_DAY_ALLOCATION[branch];
  if (table) {
    const vals = Object.values(table).map((v) => v.days / 30);
    if (vals.length === count) return vals;
  }
  if (count <= 1) return [1.0];
  if (count === 2) return [0.7, 0.3];
  if (STORAGE_BRANCHES.has(branch)) return [0.6, 0.3, 0.1];
  return [16 / 30, 7 / 30, 7 / 30];
}

const MONTH_SEASON_DESC: Record<string, string> = {
  寅: '孟春・木旺火相水休金囚土死',
  卯: '仲春・木旺火相水休金囚土死',
  辰: '季春（四季土月）・土旺金相火休木囚水死',
  巳: '孟夏・火旺土相木休水囚金死',
  午: '仲夏・火旺土相木休水囚金死',
  未: '季夏（四季土月）・土旺金相火休木囚水死',
  申: '孟秋・金旺水相土休火囚木死',
  酉: '仲秋・金旺水相土休火囚木死',
  戌: '季秋（四季土月）・土旺金相火休木囚水死',
  亥: '孟冬・水旺木相金休土囚火死',
  子: '仲冬・水旺木相金休土囚火死',
  丑: '季冬（四季土月）・土旺金相火休木囚水死',
};

export interface ElementProportionDetail {
  element: WuXingElement;
  surfaceCount: number;
  staticStemScore: number;
  staticBranchMainScore: number;
  staticBranchMidScore: number;
  staticBranchResidueScore: number;
  staticTotalScore: number;
  staticPercentage: number;
  seasonalState: SeasonalState;
  seasonalMultiplier: number;
  dynamicScore: number;
  dynamicPercentage: number;
  deltaPercentage: number;
  sources: string[];
}

export interface PillarProportionBreakdown {
  pillar: PillarKey;
  label: string;
  ganzhi: string;
  stem: {
    char: string;
    element: WuXingElement;
    staticScore: number;
    seasonalState: SeasonalState;
    seasonalMultiplier: number;
    dynamicScore: number;
  };
  branch: {
    char: string;
    element: WuXingElement;
    baseWeight: number;
    monthBranchMultiplier: number;
    clashFactor: number;
    hiddenStems: Array<{
      stem: string;
      role: '本氣' | '中氣' | '餘氣';
      element: WuXingElement;
      days: number;
      ratio: number;
      staticScore: number;
      seasonalState: SeasonalState;
      seasonalMultiplier: number;
      dynamicScore: number;
    }>;
  };
}

export interface FiveElementProportionResult {
  model: string;
  monthBranch: string;
  monthElement: WuXingElement;
  seasonRule: string;
  hourUnknown: boolean;
  weightsSpec: {
    stems: string;
    branches: string;
    hiddenStemRatios: string;
    monthBranchDynamicMultiplier: number;
    seasonalMultipliers: Record<SeasonalState, number>;
    branchClashFactor: string;
  };
  methodologyBoundary: {
    classicalBasis: string[];
    modernQuantificationCoefficients: string[];
    usageNote: string;
  };
  seasonalRuleTable: Array<{
    element: WuXingElement;
    state: SeasonalState;
    multiplier: number;
  }>;
  staticTotal: number;
  dynamicTotal: number;
  staticPercentages: Record<WuXingElement, number>;
  dynamicPercentages: Record<WuXingElement, number>;
  elements: Record<WuXingElement, ElementProportionDetail>;
  pillarBreakdown: PillarProportionBreakdown[];
  dominantElement: WuXingElement;
  weakestElement: WuXingElement;
  missingElements: WuXingElement[];
  summary: string;
}

/** 將五項原始分數轉換為精確合計 100.0%（小數 1 位）之百分比字典（最大餘數法，消除四捨五入誤差） */
function toExactPercentages(scores: Record<WuXingElement, number>): Record<WuXingElement, number> {
  const total = WUXING_LIST.reduce((acc, el) => acc + scores[el], 0);
  if (total <= 0) {
    return { 木: 20, 火: 20, 土: 20, 金: 20, 水: 20 };
  }
  const scaled = WUXING_LIST.map((el) => {
    const exact = (scores[el] / total) * 1000; // 單位：0.1%
    const floored = Math.floor(exact);
    return { el, floored, remainder: exact - floored };
  });
  const deficit = 1000 - scaled.reduce((acc, x) => acc + x.floored, 0);
  const byRem = [...scaled].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < deficit; i++) {
    byRem[i % byRem.length].floored += 1;
  }
  const out = {} as Record<WuXingElement, number>;
  for (const item of scaled) {
    out[item.el] = Number((item.floored / 10).toFixed(1));
  }
  return out;
}

/**
 * 計算八字（含六字模式）五行金木水火土精確比例（v3.2.0 選項 A）：
 * 1. 純靜態分（平權 30／30）：每干 30 分、每支 30 分依十二地支「30 日人元司令分野」精確拆算本／中／餘氣，不混入納音亦不預先放大月令。
 * 2. 動態修正：於動態階段施加「月令提綱 ×2.0」＋四季「旺相休囚死」倍率（旺×1.50／相×1.20／休×1.00／囚×0.80／死×0.60），
 *    並對非月令地支逢六沖施加 ×0.85 減力修正。
 */
export function computeFiveElementProportions(
  pillars: Record<PillarKey, SchoolPillarInfo>,
  hourUnknownFlag?: boolean
): FiveElementProportionResult {
  const activeKeys = getActivePillarKeys(pillars);
  const hourUnknown = Boolean(hourUnknownFlag) || !activeKeys.includes('hour');
  const monthBranch = pillars.month.branch;
  const monthElement: WuXingElement = BRANCH_ELEMENT[monthBranch] ?? '土';

  const acc: Record<
    WuXingElement,
    {
      surfaceCount: number;
      staticStem: number;
      staticMain: number;
      staticMid: number;
      staticRes: number;
      dynamic: number;
      sources: string[];
    }
  > = {
    木: { surfaceCount: 0, staticStem: 0, staticMain: 0, staticMid: 0, staticRes: 0, dynamic: 0, sources: [] },
    火: { surfaceCount: 0, staticStem: 0, staticMain: 0, staticMid: 0, staticRes: 0, dynamic: 0, sources: [] },
    土: { surfaceCount: 0, staticStem: 0, staticMain: 0, staticMid: 0, staticRes: 0, dynamic: 0, sources: [] },
    金: { surfaceCount: 0, staticStem: 0, staticMain: 0, staticMid: 0, staticRes: 0, dynamic: 0, sources: [] },
    水: { surfaceCount: 0, staticStem: 0, staticMain: 0, staticMid: 0, staticRes: 0, dynamic: 0, sources: [] },
  };

  const pillarBreakdown: PillarProportionBreakdown[] = [];

  for (const key of activeKeys) {
    const p = pillars[key];
    const pLabel = toTraditional(p.label);
    const stemEl = p.stemElement;
    const branchEl = p.branchElement;

    // 1) 天干靜態（平權 30 分）與動態分（× 旺相休囚死）
    const sw = STATIC_STEM_WEIGHTS[key];
    const stemState = getSeasonalState(monthBranch, stemEl);
    const stemMult = SEASONAL_STATE_MULTIPLIER[stemState];
    const stemDyn = sw * stemMult;
    acc[stemEl].surfaceCount += 1;
    acc[stemEl].staticStem += sw;
    acc[stemEl].dynamic += stemDyn;
    acc[stemEl].sources.push(
      `${pLabel}干${p.stem}（靜${sw} × ${stemState}${stemMult.toFixed(2)} = 動${stemDyn.toFixed(2)}）`
    );

    // 2) 地支藏干（靜態平權 30 分依 30 日分野拆算；動態施加月令提綱 ×2.0 × 旺相休囚死 × 沖減力）
    acc[branchEl].surfaceCount += 1;
    const bw = STATIC_BRANCH_WEIGHTS[key];
    const monthFactor = key === 'month' ? MONTH_BRANCH_DYNAMIC_MULTIPLIER : 1.0;
    const isNonMonthClashed =
      key !== 'month' &&
      activeKeys.some((other) => other !== key && branchesClash(p.branch, pillars[other].branch));
    const clashFactor = isNonMonthClashed ? 0.85 : 1.0;

    const hiddens = p.hiddenStems;
    const hiddenDetails: PillarProportionBreakdown['branch']['hiddenStems'] = [];

    hiddens.forEach((h, idx) => {
      const alloc = getHiddenStemAllocation(p.branch, h.stem, hiddens.length, idx);
      const role = alloc.role;
      const hEl = h.element;
      const hStatic = bw * alloc.ratio;
      const hState = getSeasonalState(monthBranch, hEl);
      const hMult = SEASONAL_STATE_MULTIPLIER[hState];
      const hDyn = hStatic * monthFactor * hMult * clashFactor;

      if (role === '本氣') acc[hEl].staticMain += hStatic;
      else if (role === '中氣') acc[hEl].staticMid += hStatic;
      else acc[hEl].staticRes += hStatic;

      acc[hEl].dynamic += hDyn;
      acc[hEl].sources.push(
        `${pLabel}支${p.branch}・${role}${h.stem}（靜${alloc.days}日` +
          `${monthFactor > 1 ? ` × 月令${monthFactor.toFixed(1)}` : ''}` +
          ` × ${hState}${hMult.toFixed(2)}` +
          `${clashFactor < 1 ? ` × 沖${clashFactor}` : ''} = 動${hDyn.toFixed(2)}）`
      );

      hiddenDetails.push({
        stem: h.stem,
        role,
        element: hEl,
        days: alloc.days,
        ratio: Number(alloc.ratio.toFixed(4)),
        staticScore: Number(hStatic.toFixed(2)),
        seasonalState: hState,
        seasonalMultiplier: hMult,
        dynamicScore: Number(hDyn.toFixed(2)),
      });
    });

    pillarBreakdown.push({
      pillar: key,
      label: pLabel,
      ganzhi: p.ganzhi,
      stem: {
        char: p.stem,
        element: stemEl,
        staticScore: sw,
        seasonalState: stemState,
        seasonalMultiplier: stemMult,
        dynamicScore: Number(stemDyn.toFixed(2)),
      },
      branch: {
        char: p.branch,
        element: branchEl,
        baseWeight: bw,
        monthBranchMultiplier: monthFactor,
        clashFactor,
        hiddenStems: hiddenDetails,
      },
    });
  }

  const staticRaw: Record<WuXingElement, number> = {
    木: acc.木.staticStem + acc.木.staticMain + acc.木.staticMid + acc.木.staticRes,
    火: acc.火.staticStem + acc.火.staticMain + acc.火.staticMid + acc.火.staticRes,
    土: acc.土.staticStem + acc.土.staticMain + acc.土.staticMid + acc.土.staticRes,
    金: acc.金.staticStem + acc.金.staticMain + acc.金.staticMid + acc.金.staticRes,
    水: acc.水.staticStem + acc.水.staticMain + acc.水.staticMid + acc.水.staticRes,
  };
  const dynamicRaw: Record<WuXingElement, number> = {
    木: acc.木.dynamic,
    火: acc.火.dynamic,
    土: acc.土.dynamic,
    金: acc.金.dynamic,
    水: acc.水.dynamic,
  };

  const staticPercentages = toExactPercentages(staticRaw);
  const dynamicPercentages = toExactPercentages(dynamicRaw);

  const elements = {} as Record<WuXingElement, ElementProportionDetail>;
  const seasonalRuleTable: FiveElementProportionResult['seasonalRuleTable'] = [];

  for (const el of WUXING_LIST) {
    const state = getSeasonalState(monthBranch, el);
    const mult = SEASONAL_STATE_MULTIPLIER[state];
    seasonalRuleTable.push({ element: el, state, multiplier: mult });

    const sTotal = Number(staticRaw[el].toFixed(2));
    const dTotal = Number(dynamicRaw[el].toFixed(2));
    elements[el] = {
      element: el,
      surfaceCount: acc[el].surfaceCount,
      staticStemScore: Number(acc[el].staticStem.toFixed(2)),
      staticBranchMainScore: Number(acc[el].staticMain.toFixed(2)),
      staticBranchMidScore: Number(acc[el].staticMid.toFixed(2)),
      staticBranchResidueScore: Number(acc[el].staticRes.toFixed(2)),
      staticTotalScore: sTotal,
      staticPercentage: staticPercentages[el],
      seasonalState: state,
      seasonalMultiplier: mult,
      dynamicScore: dTotal,
      dynamicPercentage: dynamicPercentages[el],
      deltaPercentage: Number((dynamicPercentages[el] - staticPercentages[el]).toFixed(1)),
      sources: acc[el].sources,
    };
  }

  const staticTotal = Number(WUXING_LIST.reduce((sum, el) => sum + staticRaw[el], 0).toFixed(2));
  const dynamicTotal = Number(WUXING_LIST.reduce((sum, el) => sum + dynamicRaw[el], 0).toFixed(2));

  const sortedByDynamic = [...WUXING_LIST].sort((a, b) => dynamicRaw[b] - dynamicRaw[a]);
  const dominantElement = sortedByDynamic[0];
  const weakestElement = sortedByDynamic[sortedByDynamic.length - 1];
  const missingElements = WUXING_LIST.filter((el) => staticRaw[el] < 0.01);

  const displayOrder: WuXingElement[] = ['金', '木', '水', '火', '土'];
  const breakdownText = displayOrder
    .map((el) => {
      const e = elements[el];
      return `${el} ${e.staticPercentage.toFixed(1)}%→${e.dynamicPercentage.toFixed(1)}%（${e.seasonalState}×${e.seasonalMultiplier.toFixed(2)}）`;
    })
    .join('、');

  const seasonRule = MONTH_SEASON_DESC[monthBranch] ?? `${monthBranch}月（${monthElement}當令）`;
  const summary =
    `【靜態平權→動態季氣五行比例${hourUnknown ? '（六字模式）' : ''}】${monthBranch}月（${seasonRule}）：${breakdownText}。` +
    `動態最旺為「${dominantElement}（${elements[dominantElement].dynamicPercentage.toFixed(1)}%）」、最弱為「${weakestElement}（${elements[weakestElement].dynamicPercentage.toFixed(1)}%）」` +
    `${missingElements.length ? `；原局干支藏干皆缺【${missingElements.join('、')}】` : '；計入藏干後五行俱全'}。`;

  return {
    model: '純靜態（平權每干30／每支30依30日人元分野拆算本中餘氣）× 動態（月令提綱×2.0＋四季旺相休囚死）',
    monthBranch,
    monthElement,
    seasonRule,
    hourUnknown,
    weightsSpec: {
      stems: '靜態平權：年干30／月干30／日干30／時干30（四干合計120分；六字模式略去時干合計90分）',
      branches: '靜態平權：每支各30分代表30日人元分野（四支合計120分；六字模式合計90分），動態階段再將月支提綱乘以 ×2.0',
      hiddenStemRatios:
        '精確對齊十二地支30日人元司令分野：子卯酉30日專氣；辰戌丑未18/9/3日；寅16/7/7日；巳丙16/庚9/戊5日；申庚17/戊10/壬3日；午丁21/己9日；亥壬21/甲9日',
      monthBranchDynamicMultiplier: MONTH_BRANCH_DYNAMIC_MULTIPLIER,
      seasonalMultipliers: { ...SEASONAL_STATE_MULTIPLIER },
      branchClashFactor: '非月令地支逢六沖於動態階段施以 ×0.85 減力修正',
    },
    methodologyBoundary: {
      classicalBasis: [
        '十二地支「三十日人元司令分野」天數配額（源自《淵海子平》《三命通會》《子平真詮》《易經基礎掌》《中國古代算命術》）。',
        '「月令為提綱」原則（源自《子平真詮》《子平正宗》《易經基礎掌》：五行旺衰以得令、失令為首重）。',
        '四季「旺、相、休、囚、死」五階強弱排序（當令者旺、令生者相、生令者休、克令者囚、令克者死）。',
      ],
      modernQuantificationCoefficients: [
        '靜態平權基準分：每干 30 分、每支 30 分（四柱合計 240 分；六字模式 180 分），先呈現原局干支與藏干的純靜態分佈。',
        '動態換算係數：月令提綱動態加權 ×2.0、四季旺相休囚死倍率（旺 1.50／相 1.20／休 1.00／囚 0.80／死 0.60）與非月支逢六沖 ×0.85，屬現代命理量化估算係數，而非古籍硬性數字。',
      ],
      usageNote:
        '本靜態與動態百分比適合快速掌握原局五行的過與不及及得令後的氣勢傾斜方向；最終定格取用、用神喜忌與吉凶判斷，仍須回歸天干地支的生剋制化、刑沖合害與五派合參。',
    },
    seasonalRuleTable,
    staticTotal,
    dynamicTotal,
    staticPercentages,
    dynamicPercentages,
    elements,
    pillarBreakdown,
    dominantElement,
    weakestElement,
    missingElements,
    summary,
  };
}

