import {
  BRANCHES,
  BRANCH_CLASH_MAP,
  BRANCH_ELEMENT,
  BRANCH_HIDDEN_STEMS,
  BRANCH_SANHE_GROUPS,
  BRANCH_SANHUI_GROUPS,
  CONTROLLED_BY,
  CONTROLS,
  GENERATED_BY,
  GENERATES,
  STEMS,
  STEM_ELEMENT,
  branchesClash,
  extractPillars,
  getActivePillarKeys,
  getTenGod,
  unique,
} from './shared';
import { toTraditional } from './classics-citations';
import { runWuXingFlow, type FlowNodeInput } from './XinPaiWuXingAnalyzer';
import type {
  AnnualLiuYueScanResult,
  DaYunTimelineResult,
  DaYunTimelineStep,
  GeJuResult,
  LiuYueMultiSchoolItem,
  MultiSchoolAnalysisResult,
  PillarKey,
  SchoolPillarInfo,
  TiaoHouResult,
  TimingContext,
  WangShuaiResult,
  WuXingElement,
  XinPaiWuXingResult,
} from './types';

const SEASONAL_PEAK_BRANCHES: Record<WuXingElement, string[]> = {
  木: ['寅', '卯', '辰'],
  火: ['巳', '午', '未'],
  土: ['辰', '戌', '丑', '未'],
  金: ['申', '酉', '戌'],
  水: ['亥', '子', '丑'],
};

function buildNatalFlowNodes(pillars: Record<PillarKey, SchoolPillarInfo>): {
  stemNodes: FlowNodeInput[];
  branchNodes: FlowNodeInput[];
} {
  const activeKeys = getActivePillarKeys(pillars);
  const hasHour = activeKeys.includes('hour');
  const stemNodes: FlowNodeInput[] = [
    { pillar: '年干', char: pillars.year.stem, element: pillars.year.stemElement, tenGod: pillars.year.tenGod },
    { pillar: '月干', char: pillars.month.stem, element: pillars.month.stemElement, tenGod: pillars.month.tenGod },
    { pillar: '日干', char: pillars.day.stem, element: pillars.day.stemElement, tenGod: '日元', isDayMaster: true },
    ...(hasHour
      ? [{ pillar: '時干', char: pillars.hour.stem, element: pillars.hour.stemElement, tenGod: pillars.hour.tenGod }]
      : []),
  ];
  const branchNodes: FlowNodeInput[] = activeKeys.map((k) => ({
    pillar: `${toTraditional(pillars[k].label)}支`,
    char: pillars[k].branch,
    element: pillars[k].branchElement,
    tenGod: toTraditional(pillars[k].branchMainTenGod),
  }));
  return { stemNodes, branchNodes };
}

/**
 * 十二大運全生命週期五派走勢總覽（v3.0.0）
 * 逐一對每步大運（已依 deceased_year 截斷）執行調候、格局、旺衰、五行派確定性評核。
 */
export function buildDaYunTimeline(
  chart: any,
  pillars: Record<PillarKey, SchoolPillarInfo>,
  timing: TimingContext,
  tiaohou: TiaoHouResult,
  geju: GeJuResult,
  wangshuai: WangShuaiResult,
  _xinpaiWuxing: XinPaiWuXingResult
): DaYunTimelineResult {
  const daYunList: any[] = Array.isArray(chart?.da_yun) ? chart.da_yun : [];
  const deceasedYear = Number.isInteger(chart?.deceased_year) ? Number(chart.deceased_year) : null;

  if (daYunList.length === 0) {
    return {
      available: false,
      totalSteps: 0,
      truncatedAtDeceasedYear: deceasedYear,
      bestSteps: [],
      cautionSteps: [],
      summary: '原局暫無大運序列，不生成全週期大運五派走勢總覽。',
      steps: [],
    };
  }

  const activeKeys = getActivePillarKeys(pillars);
  const allNatalBranches = activeKeys.map((k) => pillars[k].branch);
  const dayStem = pillars.day.stem;
  const dayElement = pillars.day.stemElement;
  const monthBranch = pillars.month.branch;
  const { stemNodes: natalStemNodes, branchNodes: natalBranchNodes } = buildNatalFlowNodes(pillars);
  const allComboGroups = [...BRANCH_SANHE_GROUPS, ...BRANCH_SANHUI_GROUPS];

  const thFav = tiaohou.favorableElements;
  const thUnfav = tiaohou.unfavorableElements;
  const thUrgencyWeight = tiaohou.climateDiagnosis.urgency === 'critical' ? 1.5 : tiaohou.climateDiagnosis.urgency === 'high' ? 1.2 : 0.9;
  const jbh = tiaohou.jinBuHuanDayun;

  const wsFav = unique([...wangshuai.fiveGodsRoles.yongShen, ...wangshuai.fiveGodsRoles.xiShen]);
  const wsUnfav = unique([...wangshuai.fiveGodsRoles.jiShen, ...wangshuai.fiveGodsRoles.chouShen]);

  const gjXiangEls = geju.xiangShen.elements;
  const gjXiangGods = geju.xiangShen.tenGods;
  const gjJiEls = geju.jiShen.elements;
  const gjJiGods = geju.jiShen.tenGods;

  const tradTiming = timing.traditionalPrecisionTiming;
  const firstHandoverParts =
    tradTiming?.available && typeof tradTiming.firstHandoverDate === 'string'
      ? tradTiming.firstHandoverDate.split('-').map((x) => parseInt(x, 10))
      : null;
  const hasTradHandover = Boolean(
    firstHandoverParts && firstHandoverParts.length === 3 && firstHandoverParts.every((n) => Number.isFinite(n))
  );
  const pad2 = (n: number) => String(n).padStart(2, '0');

  const steps: DaYunTimelineStep[] = [];

  for (let i = 0; i < daYunList.length; i++) {
    const dy = daYunList[i];
    const pillar = String(dy?.pillar ?? '');
    const chars = Array.from(pillar);
    if (chars.length < 2) continue;
    const [st, br] = chars;
    const sEl = STEM_ELEMENT[st];
    const bEl = BRANCH_ELEMENT[br];
    if (!sEl || !bEl) continue;

    const stemTenGod = toTraditional(getTenGod(dayStem, st));
    const branchTenGod = toTraditional(getTenGod(dayStem, BRANCH_HIDDEN_STEMS[br]?.[0] ?? ''));
    const startYear = Number(dy.start_year || 0) || null;
    const rawEndYear = startYear ? startYear + 9 : null;
    const endYear = rawEndYear && deceasedYear ? Math.min(rawEndYear, deceasedYear) : rawEndYear;
    const blindRange = startYear && endYear ? `${startYear}–${endYear}` : null;

    let traditionalStartDate: string | null = null;
    let traditionalEndDate: string | null = null;
    let traditionalRange: string | null = null;
    if (hasTradHandover && firstHandoverParts) {
      const [hY, hM, hD] = firstHandoverParts;
      const tStartY = hY + i * 10;
      const rawTEndY = hY + (i + 1) * 10;
      const tEndY = deceasedYear ? Math.min(rawTEndY, deceasedYear) : rawTEndY;
      traditionalStartDate = `${tStartY}-${pad2(hM)}-${pad2(hD)}`;
      traditionalEndDate =
        deceasedYear && rawTEndY > deceasedYear
          ? `${deceasedYear}-12-31`
          : `${tEndY}-${pad2(hM)}-${pad2(hD)}`;
      traditionalRange =
        deceasedYear && rawTEndY > deceasedYear
          ? `${tStartY}-${pad2(hM)} ~ ${deceasedYear}`
          : `${tStartY}-${pad2(hM)} ~ ${tEndY}-${pad2(hM)}`;
    }

    const startAge = Number(dy.start_age || 0) || null;
    const endAge = Number(dy.end_age || (startAge ? startAge + 9 : 0)) || null;
    const isCurrentBlind = Boolean(timing.available && timing.dayunPillar === pillar);
    const isCurrentTraditional = Boolean(tradTiming?.available && tradTiming.dayunPillar === pillar);
    const isCurrent = isCurrentBlind || isCurrentTraditional;

    let netScore = 0;

    // 1. 調候派＋《金不換大運》地支對照
    const thSFav = thFav.includes(sEl);
    const thBFav = thFav.includes(bEl);
    const thSUnfav = thUnfav.includes(sEl);
    const thBUnfav = thUnfav.includes(bEl);
    const thHitCount = (thSFav ? 1 : 0) + (thBFav ? 1 : 0);
    const thBadCount = (thSUnfav ? 1 : 0) + (thBUnfav ? 1 : 0);
    let thAlign: DaYunTimelineStep['tiaohou']['alignment'] = '中性';
    let thNote = `干${sEl}、支${bEl}對氣候呈中性過渡`;
    if (thHitCount > 0 && thBadCount === 0) {
      thAlign = '順助調候';
      thNote = `助益調候五行（${[thSFav ? sEl : '', thBFav ? bEl : ''].filter(Boolean).join('、')}），氣候舒暢、貴人助力較顯`;
      netScore += thUrgencyWeight * (thHitCount === 2 ? 1.2 : 0.8);
    } else if (thBadCount > 0 && thHitCount === 0) {
      thAlign = '逆犯調候';
      thNote = `觸犯調候忌神（${[thSUnfav ? sEl : '', thBUnfav ? bEl : ''].filter(Boolean).join('、')}），環境偏燥寒或易感操勞`;
      netScore -= thUrgencyWeight * (thBadCount === 2 ? 1.1 : 0.7);
    } else if (thHitCount > 0 && thBadCount > 0) {
      thAlign = '半助半忌';
      thNote = `干支寒暖喜忌參半（干${sEl}、支${bEl}），前後五年體感有別`;
    }

    let jbhAlign: DaYunTimelineStep['tiaohou']['jinBuHuanAlignment'] = null;
    if (jbh) {
      if (jbh.favorableDayunBranches.includes(br)) {
        jbhAlign = '喜行大運支';
        netScore += 0.35;
      } else if (jbh.unfavorableDayunBranches.includes(br)) {
        jbhAlign = '忌行大運支';
        netScore -= 0.35;
      } else {
        jbhAlign = '中性大運支';
      }
    }

    // 2. 傳統格局派
    const sGodRaw = getTenGod(dayStem, st);
    const hitsXiang = gjXiangGods.includes(sGodRaw) || gjXiangEls.includes(sEl) || gjXiangEls.includes(bEl);
    const hitsJi = gjJiGods.includes(sGodRaw) || gjJiEls.includes(sEl) || gjJiEls.includes(bEl);
    const triggers: string[] = [];
    const hiddenReveal = geju.monthHiddenStems.find((h) => !h.transparent && h.stem === st);
    if (hiddenReveal) {
      triggers.push(`透清月令藏干${st}（${toTraditional(hiddenReveal.tenGod)}）`);
    }
    if (branchesClash(br, monthBranch)) {
      triggers.push(`沖月令提綱${monthBranch}`);
      netScore -= 0.35;
    }
    const combinedBranches = unique([...allNatalBranches, br]);
    for (const g of allComboGroups) {
      if (
        g.branches.includes(monthBranch) &&
        g.branches.includes(br) &&
        !g.branches.every((b) => allNatalBranches.includes(b)) &&
        g.branches.every((b) => combinedBranches.includes(b))
      ) {
        triggers.push(`湊成${toTraditional(g.label)}引動月令`);
      }
    }
    let gjAlign: DaYunTimelineStep['geju']['alignment'] = '中性過渡';
    let gjNote = `天干${stemTenGod}對主格呈中性過渡`;
    if (hitsXiang && !hitsJi) {
      gjAlign = '助旺相神';
      gjNote = `助旺格局相神（干${stemTenGod}／支${bEl}），利事業框架擴展與地位提升`;
      netScore += 1.0;
    } else if (hitsJi && !hitsXiang) {
      gjAlign = '觸犯忌神';
      gjNote = `觸及格局忌神（干${stemTenGod}／支${bEl}），須防破格干擾或名利耗損`;
      netScore -= 1.0;
    } else if (hitsXiang && hitsJi) {
      gjAlign = '成敗互見';
      gjNote = `相神與忌神並見（干${stemTenGod}／支${bEl}），機會與競爭並存`;
    }

    // 3. 旺衰平衡派
    const wsSFav = wsFav.includes(sEl);
    const wsBFav = wsFav.includes(bEl);
    const wsSUnfav = wsUnfav.includes(sEl);
    const wsBUnfav = wsUnfav.includes(bEl);
    let wsAlign: DaYunTimelineStep['wangshuai']['alignment'] = '喜忌參半';
    let wsNote = `干${sEl}、支${bEl}喜忌參半，平中求進`;
    if (wsSFav && wsBFav) {
      wsAlign = '干支皆喜用';
      wsNote = `干支皆落喜用（${sEl}/${bEl}），平衡得力、推進順遂`;
      netScore += 1.2;
    } else if (wsBFav && wsSUnfav) {
      wsAlign = '蓋頭截腳（支喜干忌）';
      wsNote = `地支${br}(${bEl})為喜用而天干${st}(${sEl})偏忌，裡順外勞，後五年較展`;
      netScore += 0.25;
    } else if (wsSFav && wsBUnfav) {
      wsAlign = '干喜支忌';
      wsNote = `天干${st}(${sEl})為喜用但地支${br}(${bEl})偏忌，前五年較順、後五年須穩底盤`;
      netScore -= 0.15;
    } else if (wsSUnfav && wsBUnfav) {
      wsAlign = '干支皆忌仇';
      wsNote = `干支皆落忌仇（${sEl}/${bEl}），失衡承壓，宜穩健防守`;
      netScore -= 1.2;
    }

    // 4. 台灣現代五行派（實跑原局＋該步大運流轉）
    const dyStemFlow = runWuXingFlow(
      [...natalStemNodes, { pillar: '大運干', char: st, element: sEl, tenGod: stemTenGod }],
      'stem',
      dayElement
    );
    const dyBranchFlow = runWuXingFlow(
      [...natalBranchNodes, { pillar: '大運支', char: br, element: bEl, tenGod: branchTenGod }],
      'branch',
      dayElement
    );
    const stemInjured = unique(dyStemFlow.injuredNodes.map((n) => n.element));
    const branchInjured = unique(dyBranchFlow.injuredNodes.map((n) => n.element));
    const medicine = unique([...dyStemFlow.prescriptionElements, ...dyBranchFlow.prescriptionElements]);
    const dmUnderAttack = dyStemFlow.dayMasterUnderAttack;
    if (dmUnderAttack) netScore -= 0.9;
    else if (stemInjured.length === 0 && branchInjured.length === 0) netScore += 0.5;
    else netScore -= 0.3 * (stemInjured.length + branchInjured.length > 2 ? 2 : 1);

    const wxNote = dmUnderAttack
      ? `⚠️ 天干觸發日主受剋，急取通關藥神【${medicine.join('、') || '印星'}】護身`
      : medicine.length > 0
        ? `受剋五行【${unique([...stemInjured, ...branchInjured]).join('、')}】，通關藥神【${medicine.join('、')}】`
        : '干支五行流轉順暢，無直接受剋點';

    const roundedScore = Number(Math.max(-4, Math.min(4, netScore)).toFixed(2));
    let tier: DaYunTimelineStep['tier'];
    if (roundedScore >= 1.8) tier = '上佳・多派共振';
    else if (roundedScore >= 0.45) tier = '偏吉・順勢推進';
    else if (roundedScore > -1.0) tier = '平中求進・喜忌參半';
    else tier = '承壓・宜守成調度';

    const spanLabel =
      traditionalRange && blindRange
        ? `傳統精算 ${traditionalRange} ｜ 盲派 ${blindRange}`
        : blindRange ?? `第${i + 1}運`;
    const summary =
      `${pillar}大運（${spanLabel}${startAge ? `・${startAge}–${endAge}虛歲` : ''}）評為「${tier}」：` +
      `調候${thAlign}${jbhAlign ? `（金不換：${jbhAlign}）` : ''}、格局${gjAlign}、旺衰${wsAlign}` +
      `${dmUnderAttack ? '、五行派警訊日主受剋' : medicine.length ? `、五行派藥神【${medicine.join('、')}】` : '、五行派流通無傷'}` +
      `${triggers.length ? `；特殊觸發：${triggers.join('、')}` : ''}。`;

    steps.push({
      stepIndex: i + 1,
      pillar,
      startYear,
      endYear,
      blindRange,
      traditionalStartDate,
      traditionalEndDate,
      traditionalRange,
      startAge,
      endAge,
      stemTenGod,
      branchTenGod,
      isCurrent,
      isCurrentBlind,
      isCurrentTraditional,
      tiaohou: { alignment: thAlign, jinBuHuanAlignment: jbhAlign, note: thNote },
      geju: { alignment: gjAlign, triggers, note: gjNote },
      wangshuai: { alignment: wsAlign, note: wsNote },
      wuxingPai: {
        stemInjured,
        branchInjured,
        dayMasterUnderAttack: dmUnderAttack,
        medicine,
        note: wxNote,
      },
      netScore: roundedScore,
      tier,
      summary,
    });
  }

  const rankedBest = [...steps]
    .filter((s) => s.netScore >= 0.45)
    .sort((a, b) => b.netScore - a.netScore)
    .slice(0, 3)
    .map((s) => `${s.pillar}${s.traditionalRange ? `(傳統${s.traditionalRange}/盲派${s.blindRange ?? '-'})` : s.startYear ? `(${s.startYear}–${s.endYear})` : ''}`);

  const rankedCaution = [...steps]
    .filter((s) => s.netScore <= -0.8)
    .sort((a, b) => a.netScore - b.netScore)
    .slice(0, 3)
    .map((s) => `${s.pillar}${s.traditionalRange ? `(傳統${s.traditionalRange}/盲派${s.blindRange ?? '-'})` : s.startYear ? `(${s.startYear}–${s.endYear})` : ''}`);

  const dualTrackNote = hasTradHandover
    ? '每步大運均同步列出「傳統子平精算區間（traditionalRange）」與「真一盲派納音交運區間（blindRange）」雙軌對照，呈現大運表時請並列兩軌年份，切勿僅單列盲派年分致與開頭傳統精算起運打架。'
    : '本盤未提供完整出生時刻以精算傳統起運日，僅列盲派大運區間。';

  const summary =
    `全週期共 ${steps.length} 步大運${deceasedYear ? `（已依 deceased_year 截斷至 ${deceasedYear} 年）` : ''}：` +
    `${rankedBest.length ? `多派共振較佳大運為【${rankedBest.join('、')}】` : '各步大運以平穩過渡為主'}；` +
    `${rankedCaution.length ? `承壓宜守成大運為【${rankedCaution.join('、')}】` : '暫無極端多派共忌之大運'}。`;

  return {
    available: true,
    totalSteps: steps.length,
    truncatedAtDeceasedYear: deceasedYear,
    dualTrackNote,
    bestSteps: rankedBest,
    cautionSteps: rankedCaution,
    summary,
    steps,
  };
}

/**
 * 全年 12 流月五派節奏掃描（v3.0.0）
 * 結合：台灣現代五行派（原局＋大運＋流年＋流月動態合剋開方）＋李涵辰新派斷流月法（以年為本・印比財旺／官食沖衰）＋五派共識喜忌。
 */
export function analyzeAnnualLiuYue(
  chart: any,
  targetYear: number,
  baseFlowMonths: any[]
): AnnualLiuYueScanResult {
  const pillars = extractPillars(chart);
  const ms: MultiSchoolAnalysisResult | undefined = chart?.multi_school_analysis;
  const dayStem = pillars.day.stem;
  const dayElement = pillars.day.stemElement;
  const hourUnknown = Boolean(chart?.hour_unknown);

  const lnStem = STEMS[((targetYear - 4) % 10 + 10) % 10];
  const lnBranch = BRANCHES[((targetYear - 4) % 12 + 12) % 12];
  const liunianPillar = `${lnStem}${lnBranch}`;
  const lnStemEl = STEM_ELEMENT[lnStem];
  const lnBranchEl = BRANCH_ELEMENT[lnBranch];
  const taiSuiClashBranch = BRANCH_CLASH_MAP[lnBranch] ?? '';

  // 定位目標年份對應之大運（優先從 chart.da_yun 精準比對）
  let dayunPillar: string | null = null;
  let dayunStem: string | null = null;
  let dayunBranch: string | null = null;
  const daYunList: any[] = Array.isArray(chart?.da_yun) ? chart.da_yun : [];
  for (const dy of daYunList) {
    const matchLn = (dy.liu_nian ?? []).some((ln: any) => Number(ln.year) === targetYear);
    const startY = Number(dy.start_year || 0);
    if (matchLn || (startY > 0 && targetYear >= startY && targetYear <= startY + 9)) {
      const p = String(dy.pillar ?? '');
      const cs = Array.from(p);
      if (cs.length >= 2) {
        dayunPillar = p;
        dayunStem = cs[0];
        dayunBranch = cs[1];
      }
      break;
    }
  }

  const { stemNodes: natalStemNodes, branchNodes: natalBranchNodes } = buildNatalFlowNodes(pillars);
  const baseStemNodes: FlowNodeInput[] = [
    ...natalStemNodes,
    ...(dayunStem
      ? [{ pillar: '大運干', char: dayunStem, element: STEM_ELEMENT[dayunStem], tenGod: toTraditional(getTenGod(dayStem, dayunStem)) }]
      : []),
    { pillar: `${targetYear}流年干`, char: lnStem, element: lnStemEl, tenGod: toTraditional(getTenGod(dayStem, lnStem)) },
  ];
  const baseBranchNodes: FlowNodeInput[] = [
    ...natalBranchNodes,
    ...(dayunBranch
      ? [{ pillar: '大運支', char: dayunBranch, element: BRANCH_ELEMENT[dayunBranch], tenGod: toTraditional(getTenGod(dayStem, BRANCH_HIDDEN_STEMS[dayunBranch]?.[0] ?? '')) }]
      : []),
    { pillar: `${targetYear}流年支`, char: lnBranch, element: lnBranchEl, tenGod: toTraditional(getTenGod(dayStem, BRANCH_HIDDEN_STEMS[lnBranch]?.[0] ?? '')) },
  ];

  const consensusFav: WuXingElement[] = ms?.synthesis?.elementConsensus?.consensusFavorable ?? [];
  const consensusUnfav: WuXingElement[] = ms?.synthesis?.elementConsensus?.consensusUnfavorable ?? [];
  const xinpaiFav: WuXingElement[] = ms?.xinpai_wuxing?.xinpai?.favorableElements ?? [];
  const lnIsXinpaiFav = xinpaiFav.includes(lnStemEl) || xinpaiFav.includes(lnBranchEl);
  const lnStrongElements = unique([lnStemEl, GENERATED_BY[lnStemEl], CONTROLS[lnStemEl]]);
  const peakSeasonBranches = SEASONAL_PEAK_BRANCHES[lnStemEl] ?? [];
  const dayVoidSet = new Set(Array.from(pillars.day.kongWang || ''));

  const months: LiuYueMultiSchoolItem[] = [];

  for (const m of baseFlowMonths) {
    const mStem = String(m.heavenly_stem ?? '');
    const mBranch = String(m.earthly_branch ?? '');
    const mPillar = String(m.pillar ?? `${mStem}${mBranch}`);
    const mStemEl = STEM_ELEMENT[mStem];
    const mBranchEl = BRANCH_ELEMENT[mBranch];
    if (!mStemEl || !mBranchEl) continue;

    const stemTenGod = toTraditional(String(m.stem_shi_shen ?? getTenGod(dayStem, mStem)));
    const branchTenGod = toTraditional(String(m.branch_shi_shen ?? getTenGod(dayStem, BRANCH_HIDDEN_STEMS[mBranch]?.[0] ?? '')));

    // 1. 台灣現代五行派流月動態流轉（原局＋大運＋流年＋流月）
    const sFlow = runWuXingFlow(
      [...baseStemNodes, { pillar: `${m.index}流月干`, char: mStem, element: mStemEl, tenGod: stemTenGod }],
      'stem',
      dayElement
    );
    const bFlow = runWuXingFlow(
      [...baseBranchNodes, { pillar: `${m.index}流月支`, char: mBranch, element: mBranchEl, tenGod: branchTenGod }],
      'branch',
      dayElement
    );
    const stemInjured = unique(sFlow.injuredNodes.map((n) => n.element));
    const branchInjured = unique(bFlow.injuredNodes.map((n) => n.element));
    const medicine = unique([...sFlow.prescriptionElements, ...bFlow.prescriptionElements]);
    const dmUnderAttack = sFlow.dayMasterUnderAttack;
    const wxNote = dmUnderAttack
      ? `⚠️ 觸發「日主受剋」，優先取通關藥神【${medicine.join('、') || '印星'}】穩住節奏`
      : medicine.length > 0
        ? `受剋五行【${unique([...stemInjured, ...branchInjured]).join('、')}】，通關藥神【${medicine.join('、')}】`
        : '干支五行流轉無直接受剋點，氣機順暢';

    // 2. 李涵辰新派斷流月法（以年為本）
    let xpCategory: LiuYueMultiSchoolItem['xinpaiRole']['category'];
    let xpImpact: string;
    let score = 0;

    if (mBranch === taiSuiClashBranch) {
      xpCategory = '沖太歲月（動盪轉折）';
      xpImpact = `月支${mBranch}直沖${targetYear}流年支${lnBranch}（沖太歲），流年事件易突發轉折或變動`;
      score -= 1.0;
    } else if (peakSeasonBranches.includes(mBranch)) {
      xpCategory = '本旺居季（流年最強）';
      xpImpact = lnIsXinpaiFav
        ? `流年干${lnStem}(${lnStemEl})得本旺居季，喜用力量放大、利實質推進`
        : `流年干${lnStem}(${lnStemEl})得本旺居季，忌神承壓放大、宜謹慎降噪`;
      score += lnIsXinpaiFav ? 1.0 : -0.8;
    } else if (lnStrongElements.includes(mBranchEl)) {
      xpCategory = '印比財旺月';
      xpImpact = lnIsXinpaiFav
        ? `助旺流年氣勢（${mBranchEl}），偏利順勢發揮`
        : `助旺流年忌氣（${mBranchEl}），須留意壓力累積`;
      score += lnIsXinpaiFav ? 0.5 : -0.4;
    } else {
      xpCategory = '官食衰月';
      xpImpact = lnIsXinpaiFav
        ? `流年氣勢暫歇（${mBranchEl}），適合整理節奏與打底`
        : `制洩流年忌氣（${mBranchEl}），壓力相對舒緩`;
      score += lnIsXinpaiFav ? -0.2 : 0.4;
    }

    // 3. 五派共識喜忌命中與原局觸發
    const favorableHits = unique([mStemEl, mBranchEl].filter((el) => consensusFav.includes(el)));
    const unfavorableHits = unique([mStemEl, mBranchEl].filter((el) => consensusUnfav.includes(el)));
    score += favorableHits.length * 0.85 - unfavorableHits.length * 0.8;

    if (dmUnderAttack) score -= 1.6;
    else if (stemInjured.length === 0 && branchInjured.length === 0) score += 0.6;
    else score -= 0.35 * Math.min(2, stemInjured.length + branchInjured.length);

    const natalTriggers: string[] = [];
    if (branchesClash(mBranch, pillars.month.branch)) {
      natalTriggers.push(`沖月令提綱${pillars.month.branch}（職場／環境變動）`);
      score -= 0.4;
    }
    if (branchesClash(mBranch, pillars.day.branch)) {
      natalTriggers.push(`沖日支夫妻宮${pillars.day.branch}（伴侶／內在波動）`);
      score -= 0.4;
    }
    if (dayVoidSet.has(mBranch)) {
      natalTriggers.push(`填實日柱旬空「${mBranch}」（空亡應事引動）`);
    }
    if (mPillar === pillars.day.ganzhi) {
      natalTriggers.push(`與日柱${pillars.day.ganzhi}伏吟重疊`);
    }

    const roundedScore = Number(Math.max(-4, Math.min(4, score)).toFixed(2));
    let tier: LiuYueMultiSchoolItem['tier'];
    if (dmUnderAttack || roundedScore <= -1.2) tier = '留意・受剋或沖動';
    else if (roundedScore >= 1.5) tier = '上佳・多派順助';
    else if (roundedScore >= 0.4) tier = '偏吉・穩步推進';
    else tier = '中性・平穩過渡';

    const advice =
      dmUnderAttack
        ? `本月觸發日主受剋，決策宜緩、重視情緒與體力調養，多借「${medicine.join('、') || '印星'}」緩解壓力。`
        : tier === '上佳・多派順助'
          ? `多派喜用與五行流通共振，適合推進關鍵專案、談判或重要計畫。`
          : tier === '偏吉・穩步推進'
            ? `整體順勢偏吉，按既定節奏穩步落實即可。`
            : tier === '留意・受剋或沖動'
              ? `本月逢沖動或五行受剋${natalTriggers.length ? `（${natalTriggers[0]}）` : ''}，重大變動宜先評估風險並留緩衝。`
              : `氣場中性平穩，宜日常經營與階段性復盤。`;

    months.push({
      index: Number(m.index),
      pillar: mPillar,
      heavenly_stem: mStem,
      earthly_branch: mBranch,
      start_term: toTraditional(String(m.start_term ?? '')),
      end_term: toTraditional(String(m.end_term ?? '')),
      window_start: String(m.start_event?.window_start ?? ''),
      window_end: String(m.end_event?.window_start ?? ''),
      stem_ten_god: stemTenGod,
      branch_ten_god: branchTenGod,
      nayin: toTraditional(String(m.nayin ?? '')),
      wuxingFlow: {
        stemInjured,
        branchInjured,
        dayMasterUnderAttack: dmUnderAttack,
        medicine,
        note: wxNote,
      },
      xinpaiRole: {
        category: xpCategory,
        impact: xpImpact,
      },
      consensusHit: {
        favorableHits,
        unfavorableHits,
      },
      natalTriggers,
      score: roundedScore,
      tier,
      advice,
    });
  }

  const fmtMonth = (m: LiuYueMultiSchoolItem) => `${m.start_term}月（${m.pillar}・${m.window_start.slice(5, 10)}起）`;
  const favorableMonths = months
    .filter((m) => m.tier === '上佳・多派順助' || m.tier === '偏吉・穩步推進')
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(fmtMonth);
  const cautionMonths = months
    .filter((m) => m.tier === '留意・受剋或沖動')
    .sort((a, b) => a.score - b.score)
    .map(fmtMonth);
  const dayMasterAttackMonths = months.filter((m) => m.wuxingFlow.dayMasterUnderAttack).map(fmtMonth);
  const taiSuiMonthObj = months.find((m) => m.earthly_branch === taiSuiClashBranch);
  const taiSuiClashMonth = taiSuiMonthObj ? fmtMonth(taiSuiMonthObj) : null;

  const summary =
    `${targetYear} 年（流年 ${liunianPillar}${dayunPillar ? `／大運 ${dayunPillar}` : ''}）12 流月五派掃描：` +
    `${favorableMonths.length ? `較順遂有利月份為【${favorableMonths.join('、')}】` : '全年節奏偏平穩'}；` +
    `${cautionMonths.length ? `需留意受剋或沖動月份為【${cautionMonths.join('、')}】` : '全年無明顯高壓受剋月'}` +
    `${dayMasterAttackMonths.length ? `（其中【${dayMasterAttackMonths.join('、')}】觸發日主受剋警訊）` : ''}` +
    `${taiSuiClashMonth ? `；沖太歲月為【${taiSuiClashMonth}】` : ''}。`;

  return {
    available: true,
    targetYear,
    liunianPillar,
    dayunPillar,
    dayMaster: dayStem,
    hourUnknown,
    annualSummary: {
      favorableMonths,
      cautionMonths,
      dayMasterAttackMonths,
      taiSuiClashMonth,
      summary,
    },
    months,
  };
}
