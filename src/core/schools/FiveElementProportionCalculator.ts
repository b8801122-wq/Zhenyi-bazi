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
 * 四季旺相休囚死動態修正係數（依月令當令五行決定）
 * - 旺（當令）：×1.40
 * - 相（次旺）：×1.20
 * - 休（退氣）：×0.90
 * - 囚（受困）：×0.70
 * - 死（極衰）：×0.50
 */
export const SEASONAL_STATE_MULTIPLIER: Record<SeasonalState, number> = {
  旺: 1.4,
  相: 1.2,
  休: 0.9,
  囚: 0.7,
  死: 0.5,
};

/** 靜態天干基準權重（每干 10 分，四干合計 40 分；六字模式三干合計 30 分） */
export const STATIC_STEM_WEIGHTS: Record<PillarKey, number> = {
  year: 10,
  month: 10,
  day: 10,
  hour: 10,
};

/** 靜態地支基準權重（月令提綱 30 分、其餘三支各 15 分，合計 75 分；六字模式合計 60 分） */
export const STATIC_BRANCH_WEIGHTS: Record<PillarKey, number> = {
  year: 15,
  month: 30,
  day: 15,
  hour: 15,
};

const STORAGE_BRANCHES = new Set(['辰', '戌', '丑', '未']);

/**
 * 藏干（本氣／中氣／餘氣）靜態分配比例，嚴格對應《子平真詮》十二支人元 30 日分野配額：
 * - 單藏干（子卯酉）：100%
 * - 雙藏干（午亥）：70% / 30%
 * - 三藏干四墓庫（辰戌丑未）：60% (18日) / 30% (9日) / 10% (3日)
 * - 三藏干四生支（寅巳申）：60% (18日) / 23.33% (7日) / 16.67% (5日)
 */
export function getHiddenStemRatios(branch: string, count: number): number[] {
  if (count <= 1) return [1.0];
  if (count === 2) return [0.7, 0.3];
  if (STORAGE_BRANCHES.has(branch)) return [0.6, 0.3, 0.1];
  return [0.6, 7 / 30, 5 / 30];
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
    clashFactor: number;
    hiddenStems: Array<{
      stem: string;
      role: string;
      element: WuXingElement;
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
    seasonalMultipliers: Record<SeasonalState, number>;
    branchClashFactor: string;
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
  let deficit = 1000 - scaled.reduce((acc, x) => acc + x.floored, 0);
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
 * 計算八字（含六字模式）五行金木水火土精確比例：
 * 1. 靜態分：逐柱計入天干＋地支藏干（本氣／中氣／餘氣，依 30 日人元比例拆解），不混入納音。
 * 2. 動態修正：嚴格套用月令四季「旺相休囚死」法則權重係數（旺×1.40／相×1.20／休×0.90／囚×0.70／死×0.50），
 *    並對非月令地支逢六沖施加 0.85 減力修正。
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

    // 1) 天干靜態與動態分
    const sw = STATIC_STEM_WEIGHTS[key];
    const stemState = getSeasonalState(monthBranch, stemEl);
    const stemMult = SEASONAL_STATE_MULTIPLIER[stemState];
    const stemDyn = sw * stemMult;
    acc[stemEl].surfaceCount += 1;
    acc[stemEl].staticStem += sw;
    acc[stemEl].dynamic += stemDyn;
    acc[stemEl].sources.push(`${pLabel}干${p.stem}（靜${sw} × ${stemState}${stemMult.toFixed(2)} = 動${stemDyn.toFixed(2)}）`);

    // 2) 地支藏干（本氣／中氣／餘氣）靜態與動態分
    acc[branchEl].surfaceCount += 1;
    const bw = STATIC_BRANCH_WEIGHTS[key];
    const isNonMonthClashed =
      key !== 'month' &&
      activeKeys.some((other) => other !== key && branchesClash(p.branch, pillars[other].branch));
    const clashFactor = isNonMonthClashed ? 0.85 : 1.0;

    const hiddens = p.hiddenStems;
    const ratios = getHiddenStemRatios(p.branch, hiddens.length);
    const hiddenDetails: PillarProportionBreakdown['branch']['hiddenStems'] = [];

    hiddens.forEach((h, idx) => {
      const ratio = ratios[idx] ?? 0.1;
      const role = toTraditional(h.label || (idx === 0 ? '本氣' : idx === 1 ? '中氣' : '餘氣'));
      const hEl = h.element;
      const hStatic = bw * ratio;
      const hState = getSeasonalState(monthBranch, hEl);
      const hMult = SEASONAL_STATE_MULTIPLIER[hState];
      const hDyn = hStatic * hMult * clashFactor;

      if (idx === 0) acc[hEl].staticMain += hStatic;
      else if (idx === 1) acc[hEl].staticMid += hStatic;
      else acc[hEl].staticRes += hStatic;

      acc[hEl].dynamic += hDyn;
      acc[hEl].sources.push(
        `${pLabel}支${p.branch}・${role}${h.stem}（靜${hStatic.toFixed(2)} × ${hState}${hMult.toFixed(2)}${clashFactor < 1 ? ` × 沖${clashFactor}` : ''} = 動${hDyn.toFixed(2)}）`
      );

      hiddenDetails.push({
        stem: h.stem,
        role,
        element: hEl,
        ratio: Number(ratio.toFixed(4)),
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
    `【靜態→動態五行比例${hourUnknown ? '（六字模式）' : ''}】${monthBranch}月（${seasonRule}）：${breakdownText}。` +
    `動態最旺為「${dominantElement}（${elements[dominantElement].dynamicPercentage.toFixed(1)}%）」、最弱為「${weakestElement}（${elements[weakestElement].dynamicPercentage.toFixed(1)}%）」` +
    `${missingElements.length ? `；原局干支藏干皆缺【${missingElements.join('、')}】` : '；計入藏干後五行俱全'}。`;

  return {
    model: '靜態（天干＋地支藏干本／中／餘氣）× 動態（四季旺相休囚死權重調整）',
    monthBranch,
    monthElement,
    seasonRule,
    hourUnknown,
    weightsSpec: {
      stems: '年干10／月干10／日干10／時干10（六字模式略去時干）',
      branches: '月支提綱30／年支15／日支15／時支15（六字模式略去時支）',
      hiddenStemRatios: '依《子平真詮》30日人元配額：單藏100%；雙藏70%/30%；四墓庫60%/30%/10%；四生支60%/23.3%/16.7%',
      seasonalMultipliers: { ...SEASONAL_STATE_MULTIPLIER },
      branchClashFactor: '非月令地支逢六沖施以 ×0.85 減力修正',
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
