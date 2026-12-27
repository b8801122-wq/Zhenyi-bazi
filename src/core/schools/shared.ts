import type {
  PillarKey,
  SchoolPillarInfo,
  SeasonalState,
  TimingContext,
  TraditionalPrecisionTiming,
  WuXingElement,
} from './types';

export const WUXING_LIST: WuXingElement[] = ['木', '火', '土', '金', '水'];

export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const;
export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;

export const STEM_ELEMENT: Record<string, WuXingElement> = {
  甲: '木', 乙: '木',
  丙: '火', 丁: '火',
  戊: '土', 己: '土',
  庚: '金', 辛: '金',
  壬: '水', 癸: '水',
};

export const STEM_YINYANG: Record<string, '阳' | '阴'> = {
  甲: '阳', 乙: '阴',
  丙: '阳', 丁: '阴',
  戊: '阳', 己: '阴',
  庚: '阳', 辛: '阴',
  壬: '阳', 癸: '阴',
};

export const BRANCH_ELEMENT: Record<string, WuXingElement> = {
  寅: '木', 卯: '木',
  巳: '火', 午: '火',
  辰: '土', 戌: '土', 丑: '土', 未: '土',
  申: '金', 酉: '金',
  亥: '水', 子: '水',
};

export const BRANCH_HIDDEN_STEMS: Record<string, string[]> = {
  子: ['癸'],
  丑: ['己', '癸', '辛'],
  寅: ['甲', '丙', '戊'],
  卯: ['乙'],
  辰: ['戊', '乙', '癸'],
  巳: ['丙', '戊', '庚'],
  午: ['丁', '己'],
  未: ['己', '丁', '乙'],
  申: ['庚', '戊', '壬'],
  酉: ['辛'],
  戌: ['戊', '辛', '丁'],
  亥: ['壬', '甲'],
};

export const GENERATES: Record<WuXingElement, WuXingElement> = {
  木: '火',
  火: '土',
  土: '金',
  金: '水',
  水: '木',
};

export const GENERATED_BY: Record<WuXingElement, WuXingElement> = {
  木: '水',
  火: '木',
  土: '火',
  金: '土',
  水: '金',
};

export const CONTROLS: Record<WuXingElement, WuXingElement> = {
  木: '土',
  土: '水',
  水: '火',
  火: '金',
  金: '木',
};

export const CONTROLLED_BY: Record<WuXingElement, WuXingElement> = {
  木: '金',
  火: '水',
  土: '木',
  金: '火',
  水: '土',
};

export const STEM_COMBO_PAIRS: Array<{ pair: [string, string]; result: WuXingElement; label: string }> = [
  { pair: ['甲', '己'], result: '土', label: '甲己合化土' },
  { pair: ['乙', '庚'], result: '金', label: '乙庚合化金' },
  { pair: ['丙', '辛'], result: '水', label: '丙辛合化水' },
  { pair: ['丁', '壬'], result: '木', label: '丁壬合化木' },
  { pair: ['戊', '癸'], result: '火', label: '戊癸合化火' },
];

export const BRANCH_CLASH_MAP: Record<string, string> = {
  子: '午', 午: '子',
  丑: '未', 未: '丑',
  寅: '申', 申: '寅',
  卯: '酉', 酉: '卯',
  辰: '戌', 戌: '辰',
  巳: '亥', 亥: '巳',
};

export const BRANCH_SIX_COMBO_PAIRS: Array<{ pair: [string, string]; result: WuXingElement; label: string }> = [
  { pair: ['子', '丑'], result: '土', label: '子丑合土' },
  { pair: ['寅', '亥'], result: '木', label: '寅亥合木' },
  { pair: ['卯', '戌'], result: '火', label: '卯戌合火' },
  { pair: ['辰', '酉'], result: '金', label: '辰酉合金' },
  { pair: ['巳', '申'], result: '水', label: '巳申合水' },
  { pair: ['午', '未'], result: '土', label: '午未合土' },
];

export const BRANCH_SANHE_GROUPS: Array<{ branches: [string, string, string]; result: WuXingElement; label: string }> = [
  { branches: ['亥', '卯', '未'], result: '木', label: '亥卯未三合木局' },
  { branches: ['寅', '午', '戌'], result: '火', label: '寅午戌三合火局' },
  { branches: ['巳', '酉', '丑'], result: '金', label: '巳酉丑三合金局' },
  { branches: ['申', '子', '辰'], result: '水', label: '申子辰三合水局' },
];

export const BRANCH_SANHUI_GROUPS: Array<{ branches: [string, string, string]; result: WuXingElement; label: string }> = [
  { branches: ['寅', '卯', '辰'], result: '木', label: '寅卯辰三会东方木' },
  { branches: ['巳', '午', '未'], result: '火', label: '巳午未三会南方火' },
  { branches: ['申', '酉', '戌'], result: '金', label: '申酉戌三会西方金' },
  { branches: ['亥', '子', '丑'], result: '水', label: '亥子丑三会北方水' },
];

export const PILLAR_KEYS: PillarKey[] = ['year', 'month', 'day', 'hour'];
export const PILLAR_LABELS: Record<PillarKey, string> = {
  year: '年柱',
  month: '月柱',
  day: '日柱',
  hour: '时柱',
};

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

export function getTenGod(dayStem: string, targetStem: string): string {
  const dayEl = STEM_ELEMENT[dayStem];
  const targetEl = STEM_ELEMENT[targetStem];
  if (!dayEl || !targetEl) return '';
  const sameYinYang = STEM_YINYANG[dayStem] === STEM_YINYANG[targetStem];
  if (targetEl === dayEl) return sameYinYang ? '比肩' : '劫财';
  if (GENERATES[dayEl] === targetEl) return sameYinYang ? '食神' : '伤官';
  if (CONTROLS[dayEl] === targetEl) return sameYinYang ? '偏财' : '正财';
  if (CONTROLLED_BY[dayEl] === targetEl) return sameYinYang ? '七杀' : '正官';
  if (GENERATED_BY[dayEl] === targetEl) return sameYinYang ? '偏印' : '正印';
  return '';
}

export function getElementForTenGodGroup(
  dayElement: WuXingElement,
  group: '比劫' | '印枭' | '食伤' | '财星' | '官杀'
): WuXingElement {
  switch (group) {
    case '比劫': return dayElement;
    case '印枭': return GENERATED_BY[dayElement];
    case '食伤': return GENERATES[dayElement];
    case '财星': return CONTROLS[dayElement];
    case '官杀': return CONTROLLED_BY[dayElement];
  }
}

export function getTenGodGroupForElement(
  dayElement: WuXingElement,
  element: WuXingElement
): '比劫' | '印枭' | '食伤' | '财星' | '官杀' {
  if (element === dayElement) return '比劫';
  if (element === GENERATED_BY[dayElement]) return '印枭';
  if (element === GENERATES[dayElement]) return '食伤';
  if (element === CONTROLS[dayElement]) return '财星';
  return '官杀';
}

export function getSeasonalState(monthBranch: string, element: WuXingElement): SeasonalState {
  const monthEl = BRANCH_ELEMENT[monthBranch];
  if (!monthEl) return '休';
  if (element === monthEl) return '旺';
  if (GENERATES[monthEl] === element) return '相';
  if (GENERATED_BY[monthEl] === element) return '休';
  if (CONTROLLED_BY[monthEl] === element) return '囚';
  return '死';
}

export function stemsCombine(a: string, b: string): { result: WuXingElement; label: string } | null {
  for (const item of STEM_COMBO_PAIRS) {
    if ((item.pair[0] === a && item.pair[1] === b) || (item.pair[1] === a && item.pair[0] === b)) {
      return { result: item.result, label: item.label };
    }
  }
  return null;
}

export function branchesSixCombine(a: string, b: string): { result: WuXingElement; label: string } | null {
  for (const item of BRANCH_SIX_COMBO_PAIRS) {
    if ((item.pair[0] === a && item.pair[1] === b) || (item.pair[1] === a && item.pair[0] === b)) {
      return { result: item.result, label: item.label };
    }
  }
  return null;
}

export const BRANCH_SIX_HARM_PAIRS: Array<{ pair: [string, string]; label: string }> = [
  { pair: ['子', '未'], label: '子未相害' },
  { pair: ['丑', '午'], label: '丑午相害' },
  { pair: ['寅', '巳'], label: '寅巳相害' },
  { pair: ['卯', '辰'], label: '卯辰相害' },
  { pair: ['申', '亥'], label: '申亥相害' },
  { pair: ['酉', '戌'], label: '酉戌相害' },
];

export const BRANCH_ARCH_SPECS: Array<{
  pair: [string, string];
  arched: string;
  element: WuXingElement;
  kind: '三合暗拱' | '三会暗夹';
}> = [
  { pair: ['寅', '戌'], arched: '午', element: '火', kind: '三合暗拱' },
  { pair: ['巳', '丑'], arched: '酉', element: '金', kind: '三合暗拱' },
  { pair: ['申', '辰'], arched: '子', element: '水', kind: '三合暗拱' },
  { pair: ['亥', '未'], arched: '卯', element: '木', kind: '三合暗拱' },
  { pair: ['寅', '辰'], arched: '卯', element: '木', kind: '三会暗夹' },
  { pair: ['巳', '未'], arched: '午', element: '火', kind: '三会暗夹' },
  { pair: ['申', '戌'], arched: '酉', element: '金', kind: '三会暗夹' },
  { pair: ['亥', '丑'], arched: '子', element: '水', kind: '三会暗夹' },
];

export function branchesSixHarm(a: string, b: string): string | null {
  for (const item of BRANCH_SIX_HARM_PAIRS) {
    if ((item.pair[0] === a && item.pair[1] === b) || (item.pair[1] === a && item.pair[0] === b)) {
      return item.label;
    }
  }
  return null;
}

export function detectHiddenArches(
  orderedBranches: Array<{ label: string; branch: string }>
): Array<{ pair: string; archedBranch: string; archedElement: WuXingElement; kind: '三合暗拱' | '三会暗夹' }> {
  const allSet = new Set(orderedBranches.map((x) => x.branch));
  const results: Array<{ pair: string; archedBranch: string; archedElement: WuXingElement; kind: '三合暗拱' | '三会暗夹' }> = [];
  const seen = new Set<string>();
  for (let i = 0; i < orderedBranches.length - 1; i++) {
    const a = orderedBranches[i];
    const b = orderedBranches[i + 1];
    for (const spec of BRANCH_ARCH_SPECS) {
      const match =
        (spec.pair[0] === a.branch && spec.pair[1] === b.branch) ||
        (spec.pair[1] === a.branch && spec.pair[0] === b.branch);
      if (match && !allSet.has(spec.arched)) {
        const key = `${a.label}${a.branch}-${b.label}${b.branch}-${spec.arched}`;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            pair: `${a.label}${a.branch}与${b.label}${b.branch}`,
            archedBranch: spec.arched,
            archedElement: spec.element,
            kind: spec.kind,
          });
        }
      }
    }
  }
  return results;
}

export function branchesClash(a: string, b: string): boolean {
  return BRANCH_CLASH_MAP[a] === b;
}

export function extractPillars(chart: any): Record<PillarKey, SchoolPillarInfo> {
  const bazi = chart?.bazi ?? {};
  const dayStem = String(bazi.day_pillar?.heavenly_stem ?? '');
  const hiddenMap = chart?.hidden_stems ?? {};
  const xingYun = chart?.xing_yun ?? {};
  const kongWang = chart?.kong_wang ?? {};
  const nayin = chart?.nayin ?? {};

  const build = (key: PillarKey, rawKey: string): SchoolPillarInfo => {
    const raw = bazi[rawKey] ?? {};
    const stem = String(raw.heavenly_stem ?? '');
    const branch = String(raw.earthly_branch ?? '');
    const rawHidden: any[] = Array.isArray(hiddenMap[key]) && hiddenMap[key].length
      ? hiddenMap[key]
      : (BRANCH_HIDDEN_STEMS[branch] ?? []).map((st, idx) => ({
          stem: st,
          label: ['本气', '中气', '余气'][idx] ?? '',
          element: STEM_ELEMENT[st],
          shi_shen: getTenGod(dayStem, st),
        }));
    const hiddenStems = rawHidden.map((h) => ({
      stem: String(h.stem ?? ''),
      label: String(h.label ?? ''),
      element: (h.element || STEM_ELEMENT[String(h.stem ?? '')]) as WuXingElement,
      shi_shen: String(h.shi_shen || getTenGod(dayStem, String(h.stem ?? ''))),
    }));
    return {
      key,
      label: PILLAR_LABELS[key],
      stem,
      branch,
      ganzhi: stem + branch,
      stemElement: STEM_ELEMENT[stem],
      branchElement: BRANCH_ELEMENT[branch],
      stemYinYang: STEM_YINYANG[stem] ?? '阳',
      tenGod: key === 'day' ? '日元' : getTenGod(dayStem, stem),
      branchMainTenGod: hiddenStems[0]?.shi_shen ?? '',
      hiddenStems,
      lifeStage: String(xingYun[key] ?? ''),
      kongWang: String(kongWang[key] ?? ''),
      nayin: String(nayin[key] ?? ''),
    };
  };

  return {
    year: build('year', 'year_pillar'),
    month: build('month', 'month_pillar'),
    day: build('day', 'day_pillar'),
    hour: build('hour', 'hour_pillar'),
  };
}

function formatUtcDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeTraditionalPrecisionTiming(
  chart: any,
  blindDayunPillar: string | null,
  nowIso?: string
): TraditionalPrecisionTiming | undefined {
  const ref = chart?.qiyun?.precision_reference;
  const daYun: any[] = Array.isArray(chart?.da_yun) ? chart.da_yun : [];
  const rawDate = String(chart?.solar_date || chart?.true_solar_time || '').slice(0, 10);
  const m = rawDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!ref || !daYun.length || !m) return undefined;

  const birthY = Number(m[1]);
  const birthM = Number(m[2]);
  const birthD = Number(m[3]);
  const addY = Number(ref.year ?? 0);
  const addM = Number(ref.month ?? 0);
  const addD = Number(ref.day ?? 0);
  if (!Number.isFinite(birthY) || !Number.isFinite(addY)) return undefined;

  const firstMs = Date.UTC(birthY + addY, birthM - 1 + addM, birthD + addD);
  const firstDateObj = new Date(firstMs);
  const hY = firstDateObj.getUTCFullYear();
  const hM = firstDateObj.getUTCMonth();
  const hD = firstDateObj.getUTCDate();
  const firstHandoverDate = formatUtcDate(firstMs);

  const targetDate = nowIso ? new Date(nowIso) : new Date();
  const targetMs = Number.isNaN(targetDate.getTime()) ? Date.now() : targetDate.getTime();
  const qiyunSpanText = `出生後 ${addY} 年 ${addM} 個月${addD > 0 ? ` ${addD} 天` : ''}`;

  let dayunPillar: string | null = null;
  let currentRange = '';
  let nextDayunPillar: string | null = null;
  let nextHandoverDate: string | null = null;
  let activeIdx = -1;

  if (targetMs < firstMs) {
    dayunPillar = null;
    currentRange = `${rawDate} 至 ${firstHandoverDate}（傳統童限，尚未起大運）`;
    nextDayunPillar = daYun[0]?.pillar ? String(daYun[0].pillar) : null;
    nextHandoverDate = firstHandoverDate;
  } else {
    for (let k = 0; k < daYun.length; k++) {
      const startMs = Date.UTC(hY + k * 10, hM, hD);
      const endMs = Date.UTC(hY + (k + 1) * 10, hM, hD);
      if (targetMs >= startMs && targetMs < endMs) {
        activeIdx = k;
        dayunPillar = daYun[k]?.pillar ? String(daYun[k].pillar) : null;
        currentRange = `${formatUtcDate(startMs)} 至 ${formatUtcDate(endMs)}`;
        nextDayunPillar = daYun[k + 1]?.pillar ? String(daYun[k + 1].pillar) : null;
        nextHandoverDate = formatUtcDate(endMs);
        break;
      }
    }
    if (activeIdx === -1 && daYun.length > 0) {
      const last = daYun.length - 1;
      activeIdx = last;
      const startMs = Date.UTC(hY + last * 10, hM, hD);
      const endMs = Date.UTC(hY + (last + 1) * 10, hM, hD);
      dayunPillar = daYun[last]?.pillar ? String(daYun[last].pillar) : null;
      currentRange = `${formatUtcDate(startMs)} 至 ${formatUtcDate(endMs)}`;
      nextDayunPillar = null;
      nextHandoverDate = formatUtcDate(endMs);
    }
  }

  const dyChars = dayunPillar ? Array.from(dayunPillar) : [];
  const divergesFromBlindDayun = Boolean(blindDayunPillar && dayunPillar !== blindDayunPillar);

  let calibrationHint: string;
  if (divergesFromBlindDayun && dayunPillar) {
    const blindSameDy = daYun.find((d) => String(d.pillar) === dayunPillar);
    const blindStartYear = blindSameDy?.start_year ?? null;
    const tradStartStr = currentRange.split(' 至 ')[0];
    const blindNextDy = daYun.find((d) => String(d.pillar) === blindDayunPillar);
    const blindNextStartYear = blindNextDy?.start_year ?? null;
    calibrationHint =
      blindStartYear && tradStartStr
        ? `目前正值兩套交運制度重疊過渡窗：真一盲派於 ${blindNextStartYear ?? '今年'} 年交入「${blindDayunPillar}」，傳統子平精算則在「${dayunPillar}」尾聲（預計 ${nextHandoverDate ?? ''} 交入「${nextDayunPillar ?? blindDayunPillar}」）。建議回測上一步「${dayunPillar}」交接體感（盲派 ${blindStartYear} 年 vs 傳統 ${tradStartStr}），以親身換檔節點定軌。`
        : `目前處於盲派「${blindDayunPillar}」與傳統精算「${dayunPillar}」交運過渡窗，建議對照十年前換運體感校準。`;
  } else if (divergesFromBlindDayun && !dayunPillar) {
    calibrationHint = `真一盲派已交入首運「${blindDayunPillar}」，傳統子平精算仍處童限（預計 ${firstHandoverDate} 起運），兩法處於起運過渡窗。`;
  } else {
    calibrationHint = `目前目標時點下，真一盲派納音交運與傳統子平精算起運均指向「${dayunPillar ?? '童限'}」，兩法同步無分歧。`;
  }

  return {
    available: true,
    qiyunSpanText,
    firstHandoverDate,
    dayunPillar,
    dayunStem: dyChars[0] ?? null,
    dayunBranch: dyChars[1] ?? null,
    currentRange,
    nextDayunPillar,
    nextHandoverDate,
    divergesFromBlindDayun,
    calibrationHint,
  };
}

export function extractTimingContext(chart: any, nowIso?: string): TimingContext {
  const deceasedYear = Number.isInteger(chart?.deceased_year) ? Number(chart.deceased_year) : null;
  const blindTiming = chart?.blind_judgment?.timing;
  if (blindTiming?.available && (blindTiming.dayun || blindTiming.liunian)) {
    const dyPillar = blindTiming.dayun?.pillar ? String(blindTiming.dayun.pillar) : null;
    const lnPillar = blindTiming.liunian?.ganzhi ? String(blindTiming.liunian.ganzhi) : null;
    const dyChars = dyPillar ? Array.from(dyPillar) : [];
    const lnChars = lnPillar ? Array.from(lnPillar) : [];
    const traditionalPrecisionTiming = computeTraditionalPrecisionTiming(chart, dyPillar, nowIso);
    return {
      available: true,
      targetYear: Number(blindTiming.current_year || blindTiming.liunian?.year || 0) || null,
      dayunPillar: dyPillar,
      dayunStem: dyChars[0] ?? null,
      dayunBranch: dyChars[1] ?? null,
      dayunPhase: blindTiming.dayun?.phase_label ?? blindTiming.dayun?.active_phase ?? null,
      activeDayunComponent:
        blindTiming.dayun?.active_component === 'stem' || blindTiming.dayun?.active_component === 'branch'
          ? blindTiming.dayun.active_component
          : null,
      liunianPillar: lnPillar,
      liunianStem: lnChars[0] ?? null,
      liunianBranch: lnChars[1] ?? null,
      ...(deceasedYear !== null ? { deceasedYear } : {}),
      ...(traditionalPrecisionTiming ? { traditionalPrecisionTiming } : {}),
    };
  }

  const daYun: any[] = Array.isArray(chart?.da_yun) ? chart.da_yun : [];
  if (!daYun.length) {
    return {
      available: false,
      targetYear: null,
      dayunPillar: null,
      dayunStem: null,
      dayunBranch: null,
      dayunPhase: null,
      activeDayunComponent: null,
      liunianPillar: null,
      liunianStem: null,
      liunianBranch: null,
      ...(deceasedYear !== null ? { deceasedYear } : {}),
    };
  }

  const targetDate = nowIso ? new Date(nowIso) : new Date();
  const targetYear = Number.isNaN(targetDate.getTime()) ? new Date().getUTCFullYear() : targetDate.getUTCFullYear();

  for (const dy of daYun) {
    for (const ln of dy.liu_nian ?? []) {
      if (Number(ln.year) === targetYear) {
        const dyPillar = String(dy.pillar ?? '');
        const dyChars = Array.from(dyPillar);
        const lnChars = Array.from(String(ln.ganzhi ?? ''));
        const traditionalPrecisionTiming = computeTraditionalPrecisionTiming(chart, dyPillar || null, nowIso);
        return {
          available: true,
          targetYear,
          dayunPillar: dyPillar,
          dayunStem: dyChars[0] ?? null,
          dayunBranch: dyChars[1] ?? null,
          dayunPhase: String(ln.dayun_phase ?? ''),
          activeDayunComponent:
            ln.active_dayun_component === 'stem' || ln.active_dayun_component === 'branch'
              ? ln.active_dayun_component
              : null,
          liunianPillar: String(ln.ganzhi ?? ''),
          liunianStem: lnChars[0] ?? null,
          liunianBranch: lnChars[1] ?? null,
          ...(chart?.deceased_year ? { deceasedYear: Number(chart.deceased_year) } : {}),
          ...(traditionalPrecisionTiming ? { traditionalPrecisionTiming } : {}),
        };
      }
    }
  }

  return {
    available: false,
    targetYear,
    dayunPillar: null,
    dayunStem: null,
    dayunBranch: null,
    dayunPhase: null,
    activeDayunComponent: null,
    liunianPillar: null,
    liunianStem: null,
    liunianBranch: null,
    ...(chart?.deceased_year ? { deceasedYear: Number(chart.deceased_year) } : {}),
  };
}

export function getActivePillarKeys(pillars: Record<PillarKey, SchoolPillarInfo>): PillarKey[] {
  return pillars.hour?.stem && pillars.hour?.branch ? PILLAR_KEYS : ['year', 'month', 'day'];
}

export function buildHistoricalCalibration(
  chart: any,
  pillars: Record<PillarKey, SchoolPillarInfo>,
  timing: TimingContext
): {
  available: boolean;
  anchorYear: number | null;
  summary: string;
  checkpoints: Array<{
    year: number;
    age: number;
    liunianPillar: string;
    dayunPillar: string;
    traditionalHandoverDate?: string | null;
    category: '大運交接轉折' | '歲運沖提綱／夫妻宮' | '原局伏吟／主線引動' | '歲運干支並沖';
    triggerBasis: string;
    verificationPrompt: string;
  }>;
} {
  const birthYear = Number(chart?.birth_year || String(chart?.solar_date || '').slice(0, 4) || 0);
  const anchorYear = Number(chart?.deceased_year || timing.targetYear || 0) || null;
  const daYun: any[] = Array.isArray(chart?.da_yun) ? chart.da_yun : [];

  if (!timing.available || !anchorYear || !birthYear || daYun.length === 0) {
    return {
      available: false,
      anchorYear,
      summary: '未提供完整出生年份或歲運定位，暫不生成過去歷史事件回測校準清單。',
      checkpoints: [],
    };
  }

  const currentAge = anchorYear - birthYear + 1;
  if (currentAge < 12) {
    return {
      available: false,
      anchorYear,
      summary: `命主截至 ${anchorYear} 年僅約 ${currentAge} 虛歲，年齡尚幼，暫不生成過往人生轉折回測題。`,
      checkpoints: [],
    };
  }

  const tradFirst = timing.traditionalPrecisionTiming?.available
    ? timing.traditionalPrecisionTiming.firstHandoverDate
    : null;
  const tradParts =
    typeof tradFirst === 'string' ? tradFirst.split('-').map((x) => parseInt(x, 10)) : null;
  const hasTrad = Boolean(tradParts && tradParts.length === 3 && tradParts.every((n) => Number.isFinite(n)));
  const pad2 = (n: number) => String(n).padStart(2, '0');

  const minAge = currentAge >= 22 ? 15 : 8;
  const candidates: Array<{
    score: number;
    year: number;
    age: number;
    liunianPillar: string;
    dayunPillar: string;
    traditionalHandoverDate?: string | null;
    category: '大運交接轉折' | '歲運沖提綱／夫妻宮' | '原局伏吟／主線引動' | '歲運干支並沖';
    triggerBasis: string;
    verificationPrompt: string;
  }> = [];

  for (let dyIdx = 0; dyIdx < daYun.length; dyIdx++) {
    const dy = daYun[dyIdx];
    const dyPillar = String(dy.pillar ?? '');
    const dyChars = Array.from(dyPillar);
    const dyStartYear = Number(dy.start_year || 0);
    const tradHandoverDate =
      hasTrad && tradParts ? `${tradParts[0] + dyIdx * 10}-${pad2(tradParts[1])}-${pad2(tradParts[2])}` : null;
    const tradHandoverYm =
      hasTrad && tradParts ? `${tradParts[0] + dyIdx * 10}-${pad2(tradParts[1])}` : null;

    for (const ln of dy.liu_nian ?? []) {
      const y = Number(ln.year || 0);
      const parsedLnAge = typeof ln.age === 'number' ? ln.age : parseInt(String(ln.age ?? ''), 10);
      const age = Number.isFinite(parsedLnAge) && parsedLnAge > 0 ? parsedLnAge : (birthYear ? y - birthYear + 1 : 0);
      if (!y || y >= anchorYear || age < minAge) continue;
      const lnGz = String(ln.ganzhi ?? '');
      const lnChars = Array.from(lnGz);
      if (lnChars.length < 2) continue;
      const [lnStem, lnBranch] = lnChars;
      const lnStemEl = STEM_ELEMENT[lnStem];

      let score = 0;
      const reasons: string[] = [];
      let category: '大運交接轉折' | '歲運沖提綱／夫妻宮' | '原局伏吟／主線引動' | '歲運干支並沖' = '大運交接轉折';

      const isHandover = dyStartYear > 0 && y === dyStartYear;
      if (isHandover) {
        score += 5;
        reasons.push(
          tradHandoverYm
            ? `盲派交入「${dyPillar}」大運首年（${y}年；傳統子平精算則於 ${tradHandoverYm} 交入，兩軌交運窗適合對照實際換檔體感）`
            : `交入「${dyPillar}」大運首年（換運轉折點）`
        );
        category = '大運交接轉折';
      }

      const clashesMonth = branchesClash(lnBranch, pillars.month.branch);
      const clashesDay = branchesClash(lnBranch, pillars.day.branch);
      const stemClashesMonth =
        Boolean(lnStemEl) &&
        (CONTROLS[lnStemEl] === pillars.month.stemElement || CONTROLLED_BY[lnStemEl] === pillars.month.stemElement);
      const stemClashesDay =
        Boolean(lnStemEl) &&
        (CONTROLS[lnStemEl] === pillars.day.stemElement || CONTROLLED_BY[lnStemEl] === pillars.day.stemElement);

      if (clashesMonth) {
        score += stemClashesMonth ? 6 : 4;
        reasons.push(
          stemClashesMonth
            ? `流年${lnGz}與月柱${pillars.month.ganzhi}天剋地沖（提綱／事業環境大變動）`
            : `流年支${lnBranch}沖月柱支${pillars.month.branch}（提綱／事業環境變動）`
        );
        if (!isHandover) category = stemClashesMonth ? '歲運干支並沖' : '歲運沖提綱／夫妻宮';
      }
      if (clashesDay) {
        score += stemClashesDay ? 6 : 4;
        reasons.push(
          stemClashesDay
            ? `流年${lnGz}與日柱${pillars.day.ganzhi}天剋地沖（日支夫妻宮／根基引動）`
            : `流年支${lnBranch}沖日柱支${pillars.day.branch}（日支夫妻宮／內在根基引動）`
        );
        if (!isHandover && !clashesMonth) category = stemClashesDay ? '歲運干支並沖' : '歲運沖提綱／夫妻宮';
      }
      if (lnGz === pillars.day.ganzhi || lnGz === pillars.month.ganzhi) {
        score += 4;
        reasons.push(`流年${lnGz}與原局${lnGz === pillars.day.ganzhi ? '日柱' : '月柱'}伏吟重疊`);
        if (!isHandover && !clashesMonth && !clashesDay) category = '原局伏吟／主線引動';
      }
      if (dyChars[1] && branchesClash(lnBranch, dyChars[1])) {
        score += 2.5;
        reasons.push(`流年支${lnBranch}沖當運大運支${dyChars[1]}（歲運相沖）`);
      }

      if (score < 4) continue;
      // 偏好近 18 年內較具記憶點之年份
      const yearsAgo = anchorYear - y;
      if (yearsAgo <= 18) score += 1.5;
      else if (yearsAgo <= 28) score += 0.5;

      const focusHint = isHandover
        ? '職涯角色切換、生活環境調整或內在節奏換檔'
        : clashesMonth
          ? '工作平台、上司／家庭環境或事業方向變動'
          : clashesDay
            ? '伴侶關係、核心合作、財務資源或居住遷移變動'
            : '階段性關鍵決策或身心節奏調整';

      candidates.push({
        score,
        year: y,
        age,
        liunianPillar: lnGz,
        dayunPillar: dyPillar,
        ...(isHandover && tradHandoverDate ? { traditionalHandoverDate: tradHandoverDate } : {}),
        category,
        triggerBasis: reasons.join('；'),
        verificationPrompt:
          isHandover && tradHandoverYm
            ? `請對照盲派 ${y} 年（${lnGz}年）與傳統子平精算 ${tradHandoverYm} 兩個交運節點前後，哪一個時間點在${focusHint}上換檔感最為鮮明？`
            : `請回顧 ${y} 年（${age} 虛歲，${dyPillar}大運／${lnGz}流年）前後，是否在${focusHint}上出現較明顯的轉折？`,
      });
    }
  }

  // 按權重排序並確保各回測點至少間隔 2 年，最多挑 3 個最具代表性的過去節點
  candidates.sort((a, b) => b.score - a.score || b.year - a.year);
  const picked: typeof candidates = [];
  for (const c of candidates) {
    if (picked.some((p) => Math.abs(p.year - c.year) < 2)) continue;
    picked.push(c);
    if (picked.length >= 3) break;
  }
  picked.sort((a, b) => a.year - b.year);

  const checkpoints = picked.map(({ score: _score, ...rest }) => rest);
  return {
    available: checkpoints.length > 0,
    anchorYear,
    summary: checkpoints.length
      ? `已從 ${anchorYear} 年之前的過往歲運中，依換運交接與提綱／日支沖合篩選出 ${checkpoints.length} 個前事驗盤節點（${checkpoints.map((c) => `${c.year}年`).join('、')}），建議請命主核對過往實際經歷以校準定盤。`
      : `截至 ${anchorYear} 年前尚無高強度沖合換運節點可回測。`,
    checkpoints,
  };
}

/**
 * 月令人元司令分野表（分日用事，《渊海子平》《三命通会》《子平真诠》通行三十日配额）。
 * 每个区间按交节后累计天数切分（末段本气覆盖至下一交节）。
 */
export interface MonthCommanderSegment {
  stem: string;
  days: number;
  phaseLabel: '余气司令' | '中气司令' | '本气司令';
}

export const MONTH_COMMANDER_SCHEDULE: Record<
  string,
  { jie: string; segments: MonthCommanderSegment[]; scheduleText: string }
> = {
  寅: {
    jie: '立春',
    segments: [
      { stem: '戊', days: 7, phaseLabel: '余气司令' },
      { stem: '丙', days: 7, phaseLabel: '中气司令' },
      { stem: '甲', days: 16, phaseLabel: '本气司令' },
    ],
    scheduleText: '立春后戊土7日、丙火7日、甲木16日',
  },
  卯: {
    jie: '惊蛰',
    segments: [
      { stem: '甲', days: 10, phaseLabel: '余气司令' },
      { stem: '乙', days: 20, phaseLabel: '本气司令' },
    ],
    scheduleText: '惊蛰后甲木10日、乙木20日',
  },
  辰: {
    jie: '清明',
    segments: [
      { stem: '乙', days: 9, phaseLabel: '余气司令' },
      { stem: '癸', days: 3, phaseLabel: '中气司令' },
      { stem: '戊', days: 18, phaseLabel: '本气司令' },
    ],
    scheduleText: '清明后乙木9日、癸水3日、戊土18日',
  },
  巳: {
    jie: '立夏',
    segments: [
      { stem: '戊', days: 5, phaseLabel: '余气司令' },
      { stem: '庚', days: 9, phaseLabel: '中气司令' },
      { stem: '丙', days: 16, phaseLabel: '本气司令' },
    ],
    scheduleText: '立夏后戊土5日、庚金9日、丙火16日',
  },
  午: {
    jie: '芒种',
    segments: [
      { stem: '丙', days: 10, phaseLabel: '余气司令' },
      { stem: '己', days: 9, phaseLabel: '中气司令' },
      { stem: '丁', days: 11, phaseLabel: '本气司令' },
    ],
    scheduleText: '芒种后丙火10日、己土9日、丁火11日',
  },
  未: {
    jie: '小暑',
    segments: [
      { stem: '丁', days: 9, phaseLabel: '余气司令' },
      { stem: '乙', days: 3, phaseLabel: '中气司令' },
      { stem: '己', days: 18, phaseLabel: '本气司令' },
    ],
    scheduleText: '小暑后丁火9日、乙木3日、己土18日',
  },
  申: {
    jie: '立秋',
    segments: [
      { stem: '戊', days: 10, phaseLabel: '余气司令' },
      { stem: '壬', days: 3, phaseLabel: '中气司令' },
      { stem: '庚', days: 17, phaseLabel: '本气司令' },
    ],
    scheduleText: '立秋后戊土10日、壬水3日、庚金17日',
  },
  酉: {
    jie: '白露',
    segments: [
      { stem: '庚', days: 10, phaseLabel: '余气司令' },
      { stem: '辛', days: 20, phaseLabel: '本气司令' },
    ],
    scheduleText: '白露后庚金10日、辛金20日',
  },
  戌: {
    jie: '寒露',
    segments: [
      { stem: '辛', days: 9, phaseLabel: '余气司令' },
      { stem: '丁', days: 3, phaseLabel: '中气司令' },
      { stem: '戊', days: 18, phaseLabel: '本气司令' },
    ],
    scheduleText: '寒露后辛金9日、丁火3日、戊土18日',
  },
  亥: {
    jie: '立冬',
    segments: [
      { stem: '戊', days: 7, phaseLabel: '余气司令' },
      { stem: '甲', days: 5, phaseLabel: '中气司令' },
      { stem: '壬', days: 18, phaseLabel: '本气司令' },
    ],
    scheduleText: '立冬后戊土7日、甲木5日、壬水18日',
  },
  子: {
    jie: '大雪',
    segments: [
      { stem: '壬', days: 10, phaseLabel: '余气司令' },
      { stem: '癸', days: 20, phaseLabel: '本气司令' },
    ],
    scheduleText: '大雪后壬水10日、癸水20日',
  },
  丑: {
    jie: '小寒',
    segments: [
      { stem: '癸', days: 9, phaseLabel: '余气司令' },
      { stem: '辛', days: 3, phaseLabel: '中气司令' },
      { stem: '己', days: 18, phaseLabel: '本气司令' },
    ],
    scheduleText: '小寒后癸水9日、辛金3日、己土18日',
  },
};

export function extractJieDistances(chart: any): {
  prevJieName: string | null;
  nextJieName: string | null;
  daysSincePrevJie: number | null;
  daysToNextJie: number | null;
} {
  const prevName = chart?.jieqi?.prev_jie?.name ?? chart?.prev_jie?.name ?? null;
  const nextName = chart?.jieqi?.next_jie?.name ?? chart?.next_jie?.name ?? null;
  let daysSincePrev: number | null =
    typeof chart?.jieqi?.days_since_prev_jie === 'number' && Number.isFinite(chart.jieqi.days_since_prev_jie)
      ? chart.jieqi.days_since_prev_jie
      : null;
  let daysToNext: number | null =
    typeof chart?.jieqi?.days_to_next_jie === 'number' && Number.isFinite(chart.jieqi.days_to_next_jie)
      ? chart.jieqi.days_to_next_jie
      : null;

  const desc = String(chart?.jieqi?.jieqi_desc ?? chart?.jieqi_desc ?? '');
  if (daysSincePrev === null && desc) {
    const m = desc.match(/后(\d+)天(\d+)小时/);
    if (m) daysSincePrev = Number(m[1]) + Number(m[2]) / 24;
  }
  if (daysToNext === null && desc) {
    const m = desc.match(/前(\d+)天(\d+)小时/);
    if (m) daysToNext = Number(m[1]) + Number(m[2]) / 24;
  }

  return {
    prevJieName: prevName ? String(prevName) : null,
    nextJieName: nextName ? String(nextName) : null,
    daysSincePrevJie: daysSincePrev,
    daysToNextJie: daysToNext,
  };
}

export function computeMonthCommander(
  chart: any,
  pillars: Record<PillarKey, SchoolPillarInfo>
): import('./types').MonthCommanderInfo {
  const monthBranch = pillars.month.branch;
  const spec = MONTH_COMMANDER_SCHEDULE[monthBranch];
  const scheduleText = spec?.scheduleText ?? '';
  const { prevJieName, daysSincePrevJie } = extractJieDistances(chart);

  if (!spec || chart?.input_mode === 'pillars' || daysSincePrevJie === null || daysSincePrevJie < 0) {
    return {
      available: false,
      monthBranch,
      jieName: spec?.jie ?? prevJieName,
      daysSinceJie: null,
      commanderStem: null,
      commanderElement: null,
      commanderTenGod: null,
      phaseLabel: null,
      transparentInStems: false,
      scheduleText,
      note: '四柱直排或未提供交节精确日数，不推算月令人元司令分野。',
    };
  }

  let acc = 0;
  let chosen = spec.segments[spec.segments.length - 1];
  for (const seg of spec.segments) {
    acc += seg.days;
    if (daysSincePrevJie < acc) {
      chosen = seg;
      break;
    }
  }

  const dayStem = pillars.day.stem;
  const otherStems = [pillars.year.stem, pillars.month.stem, pillars.hour.stem];
  const commanderElement = STEM_ELEMENT[chosen.stem] ?? null;
  const commanderTenGod = getTenGod(dayStem, chosen.stem);
  const transparentInStems = otherStems.includes(chosen.stem);
  const roundedDays = Number(daysSincePrevJie.toFixed(2));
  const jieLabel = prevJieName || spec.jie;

  return {
    available: true,
    monthBranch,
    jieName: jieLabel,
    daysSinceJie: roundedDays,
    commanderStem: chosen.stem,
    commanderElement,
    commanderTenGod,
    phaseLabel: chosen.phaseLabel,
    transparentInStems,
    scheduleText,
    note: `生于「${jieLabel}」后 ${roundedDays} 天，依《子平真诠》月令人元司令分野（${scheduleText}），当令主事为「${chosen.stem}（${commanderElement}・${commanderTenGod}・${chosen.phaseLabel}）」${transparentInStems ? '，且天干透出，属真神得用之象' : '，藏于月令待引'}。`,
  };
}

