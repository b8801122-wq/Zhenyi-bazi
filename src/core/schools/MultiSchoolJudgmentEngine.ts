import { buildBlindCitations } from './classics-citations';
import { buildBlindVerifiedClaims, buildEpistemicBoundaries } from './evidence-builder';
import { GeJuAnalyzer } from './GeJuAnalyzer';
import { TiaoHouAnalyzer } from './TiaoHouAnalyzer';
import { WangShuaiAnalyzer } from './WangShuaiAnalyzer';
import { XinPaiWuXingAnalyzer } from './XinPaiWuXingAnalyzer';
import { buildDaYunTimeline } from './TimelineAnalyzer';
import { WUXING_LIST, buildHistoricalCalibration, extractPillars, extractTimingContext, unique } from './shared';
import type {
  GeJuResult,
  GroundingContract,
  MultiSchoolAnalysisResult,
  MultiSchoolSynthesis,
  PillarKey,
  SchoolPillarInfo,
  SchoolVerdictItem,
  TiaoHouResult,
  TimingContext,
  WangShuaiResult,
  WuXingElement,
  XinPaiWuXingResult,
} from './types';

const ENGINE_VERSION = 'zhenyi-multischool-3.5.1';

export class MultiSchoolJudgmentEngine {
  private tiaohou = new TiaoHouAnalyzer();
  private wangshuai = new WangShuaiAnalyzer();
  private geju = new GeJuAnalyzer();
  private xinpaiWuxing = new XinPaiWuXingAnalyzer();

  analyze(chart: any, options: { now?: string } = {}): MultiSchoolAnalysisResult {
    const pillars = extractPillars(chart);
    const timing = extractTimingContext(chart, options.now);

    const tiaohou = this.tiaohou.analyze(pillars, timing);
    const wangshuai = this.wangshuai.analyze(chart, pillars, timing);
    const geju = this.geju.analyze(pillars, wangshuai, timing, chart);
    const xinpaiWuxing = this.xinpaiWuxing.analyze(pillars, wangshuai, timing);
    const synthesis = this.buildSynthesis(chart, pillars, timing, tiaohou, geju, wangshuai, xinpaiWuxing);

    return {
      ok: true,
      engine_version: ENGINE_VERSION,
      generated_at: new Date().toISOString(),
      timing_context: timing,
      tiaohou,
      geju,
      wangshuai,
      xinpai_wuxing: xinpaiWuxing,
      synthesis,
    };
  }

  private buildSynthesis(
    chart: any,
    pillars: Record<PillarKey, SchoolPillarInfo>,
    timing: TimingContext,
    tiaohou: TiaoHouResult,
    geju: GeJuResult,
    wangshuai: WangShuaiResult,
    xinpaiWuxing: XinPaiWuXingResult
  ): MultiSchoolSynthesis {
    const blind = chart?.blind_judgment;
    const blindTitle = blind?.presentation?.title || blind?.mainline?.primary?.title || '盲派做功判盘';
    const blindSummary = blind?.presentation?.summary || blind?.mainline?.reason || '以宾主、宫位、体用与刑冲合害做功取象';
    const blindTiming = blind?.presentation?.timing_label || blind?.timing?.note || '';

    const wangshuaiFav = unique([...wangshuai.fiveGodsRoles.yongShen, ...wangshuai.fiveGodsRoles.xiShen]);
    const wangshuaiUnfav = unique([...wangshuai.fiveGodsRoles.jiShen, ...wangshuai.fiveGodsRoles.chouShen]);
    const blindCitations = buildBlindCitations(chart);
    const blindVerifiedClaims = buildBlindVerifiedClaims(chart, pillars, blindCitations);

    const schoolVerdicts: SchoolVerdictItem[] = [
      {
        schoolKey: 'blind',
        schoolName: '真一盲派八字',
        classics: '郝金阳一脉盲派口诀 / 真一盲派做功判盘体系',
        bestFor: '具体事件推算、婚姻细节、职业取象、宾主成果归属与流年精准应期',
        headline: `${blindTitle}${blind?.presentation?.status_label ? `（${blind.presentation.status_label}）` : ''}`,
        favorableElements: [],
        unfavorableElements: [],
        keyTakeaways: [
          blindSummary,
          ...(blind?.presentation?.ownership_label ? [`成果归属：${blind.presentation.ownership_label}`] : []),
          ...(blindTiming ? [`岁运重演：${blindTiming}`] : []),
        ],
        classicalCitations: blindCitations,
        verifiedClaims: blindVerifiedClaims,
      },
      {
        schoolKey: 'tiaohou',
        schoolName: '调候派（穷通派）',
        classics: '《穷通宝鉴》（栏江网）・梁湘润《评注》',
        bestFor: '人生顺遂度、贵人运、环境舒适度与寒暖燥湿优先调理',
        headline: `${tiaohou.climateDiagnosis.temperature}・${tiaohou.climateDiagnosis.humidity}｜${tiaohou.grade}`,
        favorableElements: tiaohou.favorableElements,
        unfavorableElements: tiaohou.unfavorableElements,
        keyTakeaways: [
          `主调候用神天干：【${tiaohou.qiongtongRule.primaryStems.join('、') || '无'}】，辅佐：【${tiaohou.qiongtongRule.secondaryStems.join('、') || '无'}】${tiaohou.qiongtongStructure ? `（${tiaohou.qiongtongStructure.mode}）` : ''}`,
          `取用口诀：${tiaohou.qiongtongRule.principle}`,
          `急迫度：${tiaohou.climateDiagnosis.urgency}`,
        ],
        classicalCitations: tiaohou.classicalCitations,
        verifiedClaims: tiaohou.verifiedClaims,
      },
      {
        schoolKey: 'geju',
        schoolName: '传统格局派（书房派／子平派）',
        classics: '《子平真诠》《子平正宗》《神峰通考》',
        bestFor: '富贵层次、社会地位、职业定位与事业框架成败',
        headline: `${geju.primaryPattern.name}${geju.primaryPattern.subPattern ? `（${geju.primaryPattern.subPattern}）` : ''}｜${geju.patternStatus}（${geju.purityLevel}）`,
        favorableElements: geju.xiangShen.elements,
        unfavorableElements: geju.jiShen.elements,
        keyTakeaways: [
          `立格依据：${geju.primaryPattern.source}（${geju.primaryPattern.direction}）`,
          `相神喜【${geju.xiangShen.tenGods.join('、')}】，忌【${geju.jiShen.tenGods.join('、')}】`,
          ...(geju.patternTransformation?.triggered ? [`用神变化：${geju.patternTransformation.note}`] : []),
          ...(geju.specialPatterns.length ? [`特殊／外格检核：${geju.specialPatterns.map((s) => `${s.name}(${s.status})`).join('、')}`] : []),
        ],
        classicalCitations: geju.classicalCitations,
        verifiedClaims: geju.verifiedClaims,
      },
      {
        schoolKey: 'wangshuai',
        schoolName: '旺衰平衡派（强弱派）',
        classics: '《滴天髓》（原著・刘伯温原注／任铁樵《滴天髓阐微》）韦千里《千里命稿》李铭城《子平命学计量奥秘》',
        bestFor: '日主强弱底盘、五行中庸平衡、通关流通与长远大运起伏',
        headline: `${wangshuai.strengthLevel}（自党 ${(wangshuai.quantitative.selfRatio * 100).toFixed(1)}%）｜${wangshuai.strategy}`,
        favorableElements: wangshuaiFav,
        unfavorableElements: wangshuaiUnfav,
        keyTakeaways: [
          `三得：${wangshuai.threeGains.deLing.obtained ? '得令' : '失令'}(${wangshuai.seasonalState}) / ${wangshuai.threeGains.deDi.obtained ? '得地' : '失地'}(根分${wangshuai.threeGains.deDi.effectiveRootScore}) / ${wangshuai.threeGains.deShi.obtained ? '得势' : '失势'}`,
          `用神【${wangshuai.fiveGodsRoles.yongShen.join('、')}】、喜神【${wangshuai.fiveGodsRoles.xiShen.join('、') || '无'}】、忌神【${wangshuai.fiveGodsRoles.jiShen.join('、') || '无'}】`,
          `五行流通：${wangshuai.flowAndMediation.status}${wangshuai.clarityAndTruth ? `（清浊：${wangshuai.clarityAndTruth.clarity}）` : ''}`,
          ...(wangshuai.hiddenArches?.length ? [`暗拱暗会：${wangshuai.hiddenArches.map((a) => `${a.pair}${a.kind}${a.archedBranch}(${a.archedElement})`).join('、')}`] : []),
        ],
        classicalCitations: wangshuai.classicalCitations,
        verifiedClaims: wangshuai.verifiedClaims,
      },
      {
        schoolKey: 'xinpai_wuxing',
        schoolName: '现代新派／五行派',
        classics: '李涵辰新派八字（含内外环境论・断流月法）＋ 台湾现代五行派',
        bestFor: '空亡反断预警、内外环境六维定位、日主受克风险排查、干支分论生克流转与实战开药方',
        headline: `${xinpaiWuxing.xinpai.xinpaiStrength}${xinpaiWuxing.xinpai.strengthReversedFromTraditional ? '（月空反算反转）' : ''}｜${xinpaiWuxing.wuxingPai.prescription.combinedMedicine.length ? `药神【${xinpaiWuxing.wuxingPai.prescription.combinedMedicine.join('、')}】` : '原局流转无伤'}`,
        favorableElements: xinpaiWuxing.favorableElements,
        unfavorableElements: xinpaiWuxing.unfavorableElements,
        keyTakeaways: [
          xinpaiWuxing.xinpai.strengthBasis,
          ...(xinpaiWuxing.xinpai.liuyueRuleGuidance?.available ? [xinpaiWuxing.xinpai.liuyueRuleGuidance.ruleSummary] : []),
          xinpaiWuxing.wuxingPai.prescription.summary,
          ...(xinpaiWuxing.wuxingPai.prescription.riskAlerts.slice(0, 2)),
        ],
        classicalCitations: xinpaiWuxing.classicalCitations,
        verifiedClaims: xinpaiWuxing.verifiedClaims,
      },
    ];

    // 喜忌五行共计数与冲突调解矩阵（纳入 4 个以五行为用神核心的门派）
    const votes: Record<WuXingElement, { favorableBy: string[]; unfavorableBy: string[]; netScore: number }> = {
      木: { favorableBy: [], unfavorableBy: [], netScore: 0 },
      火: { favorableBy: [], unfavorableBy: [], netScore: 0 },
      土: { favorableBy: [], unfavorableBy: [], netScore: 0 },
      金: { favorableBy: [], unfavorableBy: [], netScore: 0 },
      水: { favorableBy: [], unfavorableBy: [], netScore: 0 },
    };

    const votingSpecs: Array<{ name: string; weight: number; fav: WuXingElement[]; unfav: WuXingElement[] }> = [
      {
        name: '调候派',
        weight: tiaohou.climateDiagnosis.urgency === 'critical' ? 1.5 : tiaohou.climateDiagnosis.urgency === 'high' ? 1.2 : 1.0,
        fav: tiaohou.favorableElements,
        unfav: tiaohou.unfavorableElements,
      },
      {
        name: '格局派',
        weight: 1.2,
        fav: geju.xiangShen.elements,
        unfav: geju.jiShen.elements,
      },
      {
        name: '旺衰派',
        weight: 1.2,
        fav: wangshuaiFav,
        unfav: wangshuaiUnfav,
      },
      {
        name: '李涵辰新派',
        weight: 0.6,
        fav: xinpaiWuxing.xinpai.favorableElements,
        unfav: xinpaiWuxing.xinpai.unfavorableElements,
      },
      {
        name: '台湾五行派',
        weight: 0.6,
        fav: xinpaiWuxing.wuxingPai.prescription.combinedMedicine,
        unfav: xinpaiWuxing.wuxingPai.prescription.avoidElements,
      },
    ];

    for (const spec of votingSpecs) {
      const favSet = new Set(spec.fav);
      for (const el of spec.fav) {
        if (!votes[el].favorableBy.includes(spec.name)) {
          votes[el].favorableBy.push(spec.name);
          votes[el].netScore = +(votes[el].netScore + spec.weight).toFixed(2);
        }
      }
      for (const el of spec.unfav) {
        if (favSet.has(el)) continue;
        if (!votes[el].unfavorableBy.includes(spec.name)) {
          votes[el].unfavorableBy.push(spec.name);
          votes[el].netScore = +(votes[el].netScore - spec.weight).toFixed(2);
        }
      }
    }

    const consensusFavorable = WUXING_LIST
      .filter((el) => votes[el].favorableBy.length >= 2 && votes[el].netScore > 0)
      .sort((a, b) => votes[b].netScore - votes[a].netScore);

    const consensusUnfavorable = WUXING_LIST
      .filter((el) => votes[el].unfavorableBy.length >= 2 && votes[el].netScore < 0)
      .sort((a, b) => votes[a].netScore - votes[b].netScore);

    const disputedElements: MultiSchoolSynthesis['elementConsensus']['disputedElements'] = [];
    const wxMedicine = xinpaiWuxing.wuxingPai.prescription.combinedMedicine;
    for (const el of WUXING_LIST) {
      const v = votes[el];
      if (v.favorableBy.length > 0 && v.unfavorableBy.length > 0) {
        let reconciliation = `「${el}」在不同门派视角下角色不同：`;
        if (v.favorableBy.includes('调候派') && v.unfavorableBy.includes('旺衰派')) {
          reconciliation += `调候派取${el}救寒暖燥湿（急迫度：${tiaohou.climateDiagnosis.urgency}），旺衰派则虑其失衡；实务上遇冬夏极端气候须「先调候、后扶抑」，以适量${el}为贵，忌过旺失控。`;
        } else if (v.favorableBy.includes('格局派') && v.unfavorableBy.includes('旺衰派')) {
          reconciliation += `格局派取${el}为相神护格（利事业名位），旺衰派嫌其偏颇（易劳累承压）；属于「贵而辛苦／名利需代价」之象，宜搭配通关或印比养护体力。`;
        } else if (v.favorableBy.includes('台湾五行派') && wxMedicine.includes(el)) {
          reconciliation += `台湾五行派取${el}作当下流通通关药神，可优先用于化解眼前克伤与流年压力，中长期仍须兼顾格局与旺衰底盘。`;
        } else if (v.unfavorableBy.includes('台湾五行派')) {
          reconciliation += `喜方（${v.favorableBy.join('、')}）着眼长远调候或扶抑，但台湾五行派与忌方（${v.unfavorableBy.join('、')}）警示${el}在原局易引动克伤；实务上短期宜防过度加重${el}${wxMedicine.length ? `，并搭配通关药神「${wxMedicine.join('、')}」化克为生` : ''}。`;
        } else {
          reconciliation += `喜方（${v.favorableBy.join('、')}）与忌方（${v.unfavorableBy.join('、')}）各有侧重，论具体领域时按对应门派取用。`;
        }
        disputedElements.push({
          element: el,
          favorableSchools: v.favorableBy,
          unfavorableSchools: v.unfavorableBy,
          reconciliation,
        });
      }
    }

    const priorityResolution =
      tiaohou.climateDiagnosis.urgency === 'critical'
        ? `本命生于极端气候月令（${tiaohou.monthBranch}月・${tiaohou.climateDiagnosis.temperature}/${tiaohou.climateDiagnosis.humidity}），合参排序建议：调候暖润（${tiaohou.favorableElements.join('、')}）第一优先 → 格局相神（${geju.xiangShen.elements.join('、')}）定层次 → 旺衰平衡（${wangshuai.fiveGodsRoles.yongShen.join('、')}）稳底盘 → 盲派做功与五行派开方断流年具体应事。`
        : geju.specialPatterns.some((s) => s.category !== '外格兼象' && s.status === '成立')
          ? `本命具备特殊格局（${geju.primaryPattern.name}），合参排序建议：先尊特殊格局顺势方向（${geju.xiangShen.elements.join('、')}），切忌机械套用普通身强身弱扶抑，再结合盲派做功与五行派流转细断岁运事件。`
          : `本命气候非极端冬夏，合参排序建议：以「格局成败（${geju.primaryPattern.name}）× 旺衰扶抑（${wangshuai.strategy}）」为主轴，调候（${tiaohou.favorableElements.join('、')}）定顺遂度，真一盲派定具体事件与成果归属，现代新派／五行派排查空亡反断与日主受克风险。`;

    const applicationMatrix = {
      careerAndStatus: `【传统格局派主导】${geju.primaryPattern.name}（${geju.patternStatus}・${geju.purityLevel}）：${geju.careerAndHierarchyNote}`,
      wealthAndBalance: `【旺衰平衡派主导】${wangshuai.strengthLevel}（${wangshuai.strategy}）：用神【${wangshuai.fiveGodsRoles.yongShen.join('、')}】、喜神【${wangshuai.fiveGodsRoles.xiShen.join('、') || '无'}】，${wangshuai.flowAndMediation.status}。`,
      smoothnessAndBenefactors: `【调候派主导】${tiaohou.grade}：${tiaohou.qiongtongRule.principle}；${tiaohou.qiongtongRule.classicNote}。`,
      concreteEventsAndRelationships: `【真一盲派主导】${blindTitle}：${blindSummary}`,
      practicalRiskAndPrescription: `【现代新派／五行派主导】${xinpaiWuxing.xinpai.strengthBasis}；${xinpaiWuxing.wuxingPai.prescription.summary}`,
    };

    const schoolSignals: Array<{ school: string; signal: string }> = [];
    if (timing.available) {
      if (blindTiming) schoolSignals.push({ school: '真一盲派', signal: blindTiming });
      schoolSignals.push({ school: '调候派', signal: tiaohou.timingAssessment.summary });
      schoolSignals.push({ school: '传统格局派', signal: geju.timingAssessment.summary });
      schoolSignals.push({ school: '旺衰平衡派', signal: wangshuai.timingAssessment.summary });
      schoolSignals.push({ school: '现代五行派', signal: xinpaiWuxing.wuxingPai.timingFlow.summary });
    }

    const tradTiming = timing.traditionalPrecisionTiming;
    let dualTrackComparison: MultiSchoolSynthesis['timingConsensus']['dualTrackComparison'];
    if (timing.available && tradTiming?.available && tradTiming.divergesFromBlindDayun) {
      const traditionalSchoolSignals: Array<{ school: string; signal: string }> = [];
      if (tradTiming.dayunPillar && tradTiming.dayunStem && tradTiming.dayunBranch) {
        const tradContext: TimingContext = {
          available: true,
          targetYear: timing.targetYear,
          dayunPillar: tradTiming.dayunPillar,
          dayunStem: tradTiming.dayunStem,
          dayunBranch: tradTiming.dayunBranch,
          dayunPhase: `${tradTiming.dayunPillar}运（传统精算）`,
          activeDayunComponent: null,
          liunianPillar: timing.liunianPillar,
          liunianStem: timing.liunianStem,
          liunianBranch: timing.liunianBranch,
        };
        const tradTiaoHou = this.tiaohou.analyze(pillars, tradContext);
        const tradWangShuai = this.wangshuai.analyze(chart, pillars, tradContext);
        const tradGeJu = this.geju.analyze(pillars, tradWangShuai, tradContext, chart);
        const tradXinPai = this.xinpaiWuxing.analyze(pillars, tradWangShuai, tradContext);
        traditionalSchoolSignals.push(
          { school: '调候派（传统精算大运）', signal: tradTiaoHou.timingAssessment.summary },
          { school: '传统格局派（传统精算大运）', signal: tradGeJu.timingAssessment.summary },
          { school: '旺衰平衡派（传统精算大运）', signal: tradWangShuai.timingAssessment.summary },
          { school: '现代五行派（传统精算大运）', signal: tradXinPai.wuxingPai.timingFlow.summary }
        );
      }
      dualTrackComparison = {
        active: true,
        blindDayunPillar: timing.dayunPillar,
        traditionalDayunPillar: tradTiming.dayunPillar,
        blindTrackSummary: `真一盲派（三日一岁＋纳音节气交运）：${timing.targetYear ?? ''}年已处于「${timing.dayunPillar ?? '-'}」大运 × 「${timing.liunianPillar ?? '-'}」流年。`,
        traditionalTrackSummary: tradTiming.dayunPillar
          ? `传统子平精算起运（${tradTiming.qiyunSpanText}，首运 ${tradTiming.firstHandoverDate}）：${timing.targetYear ?? ''}年仍处于「${tradTiming.dayunPillar}」大运（${tradTiming.currentRange}）× 「${timing.liunianPillar ?? '-'}」流年，预计 ${tradTiming.nextHandoverDate ?? ''} 交入「${tradTiming.nextDayunPillar ?? timing.dayunPillar ?? ''}」。`
          : `传统子平精算起运（${tradTiming.qiyunSpanText}）：${timing.targetYear ?? ''}年仍处童限（预计 ${tradTiming.firstHandoverDate} 起运）。`,
        traditionalSchoolSignals,
        calibrationAdvice: tradTiming.calibrationHint,
      };
    }

    const historicalCalibration = buildHistoricalCalibration(chart, pillars, timing);
    const dayunTimeline = buildDaYunTimeline(chart, pillars, timing, tiaohou, geju, wangshuai, xinpaiWuxing);

    const timingConsensus: MultiSchoolSynthesis['timingConsensus'] = {
      available: timing.available,
      targetYear: timing.targetYear,
      dayunPillar: timing.dayunPillar,
      liunianPillar: timing.liunianPillar,
      schoolSignals,
      ...(dualTrackComparison ? { dualTrackComparison } : {}),
      historicalCalibration,
      dayunTimeline,
      overallAdvice: timing.available
        ? `當前定位 ${timing.targetYear ?? ''} 年${timing.deceasedYear ? `（已故截止年份錨定至 ${timing.deceasedYear} 年）` : ''}（盲派大運 ${timing.dayunPillar ?? '-'} / 流年 ${timing.liunianPillar ?? '-'}${dualTrackComparison ? `；傳統子平精算大運仍在 ${dualTrackComparison.traditionalDayunPillar ?? '童限'}，正值雙軌交運過渡窗` : ''}），已完成五大門派歲運聯動推演與全週期大運走勢總覽；實務建議先避五行派受剋警訊與新派空亡反斷風險，再借高度共識喜神【${consensusFavorable.join('、') || wangshuai.fiveGodsRoles.yongShen.join('、')}】順勢推進${dualTrackComparison ? `。${dualTrackComparison.calibrationAdvice}` : '。'}`
        : '當前未指定具體歲運年份（如四柱直排缺年份），僅提供原局五派會診總論與大運干支走勢參考。',
    };

    const executiveSummary =
      `【五派会诊总论】` +
      `① 真一盲派：${blindTitle}；` +
      `② 传统格局派：${geju.primaryPattern.name}（${geju.patternStatus}・${geju.purityLevel}）；` +
      `③ 旺衰平衡派：${wangshuai.strengthLevel}（${wangshuai.strategy}，用神${wangshuai.fiveGodsRoles.yongShen.join('、')}）；` +
      `④ 调候穷通派：${tiaohou.climateDiagnosis.temperature}/${tiaohou.climateDiagnosis.humidity}，${tiaohou.grade}（主药${tiaohou.qiongtongRule.primaryStems.join('、') || '无'}）；` +
      `⑤ 现代新派／五行派：${xinpaiWuxing.xinpai.xinpaiStrength}，${xinpaiWuxing.wuxingPai.prescription.combinedMedicine.length ? `开方药神${xinpaiWuxing.wuxingPai.prescription.combinedMedicine.join('、')}` : '原局流转无伤'}。` +
      `高度共识喜用五行：【${consensusFavorable.join('、') || '视流年动态取用'}】；高度共识忌神五行：【${consensusUnfavorable.join('、') || '无绝对忌行'}】${disputedElements.length ? `；门派分歧五行：${disputedElements.map((d) => d.element).join('、')}（详见冲突调解）` : ''}。`;

    const allCitations = [
      ...blindCitations,
      ...tiaohou.classicalCitations,
      ...geju.classicalCitations,
      ...wangshuai.classicalCitations,
      ...xinpaiWuxing.classicalCitations,
    ];
    const allVerifiedClaims = [
      ...blindVerifiedClaims,
      ...tiaohou.verifiedClaims,
      ...geju.verifiedClaims,
      ...wangshuai.verifiedClaims,
      ...xinpaiWuxing.verifiedClaims,
    ];
    const allowedCitationIds = unique(allCitations.map((c) => c.citationId));
    const verifiedClaimIds = unique(allVerifiedClaims.map((c) => c.claimId));
    const sourceTierSummary = {
      verbatim_classic: 0,
      verbatim_modern_book: 0,
      school_axiom: 0,
    };
    const countedIds = new Set<string>();
    for (const c of allCitations) {
      if (countedIds.has(c.citationId)) continue;
      countedIds.add(c.citationId);
      sourceTierSummary[c.sourceType] += 1;
    }

    const epistemicBoundaries = buildEpistemicBoundaries(
      chart,
      pillars,
      timing,
      tiaohou,
      geju,
      wangshuai,
      xinpaiWuxing,
      disputedElements
    );

    const groundingContract: GroundingContract = {
      version: '3.5.1',
      mode: 'closed_world_strict',
      allowedCitationIds,
      verifiedClaimIds,
      sourceTierSummary,
      mandatoryRules: [
        '【命主性別與大運順逆必標（嚴禁自行心算）】報告開頭基本資料必須逐字照抄本工具回傳之性別（chart_profile.gender_label：乾造／男命 或 坤造／女命）與大運順逆（chart_profile.dayun_direction 與 dayun_direction_basis），嚴禁模型自行心算「陽男陰女順行、陰男陽女逆行」導致順逆文字寫反；呈現十二大運表（dayunTimeline）與換運驗盤（historicalCalibration）時，必須並列「傳統子平精算區間（traditionalRange）」與「真一盲派區間（blindRange）」，切勿前後標準打架。',
        '【封閉事實集合】論斷涉及的所有四柱干支、十神、藏干、神煞、刑沖合害、空亡、人元司令分野、靜態平權（30日分野）→動態季氣（月令提綱×2＋四季旺相休囚死）五行比例（wu_xing_proportion / wuxingProportions，含 methodologyBoundary 典籍與現代量化係數邊界）、十二大運全週期走勢（dayunTimeline）與歲運節點，必須嚴格取自本工具回傳之 JSON 欄位，不得憑記憶補算或虛構不存在的盤面字眼。',
        '【原子證據鏈綁定】五大門派之核心論斷須對應 verifiedClaims（每條論斷皆附實盤 chartEvidence、條件核驗 conditionAudit 與 citationIds），不得脫離實盤證據空口論斷。',
        '【封閉典籍引文集合】引用典籍原文時，只能逐字引用本報告各派 classicalCitations（含 matchedBranchQuotes）、jinBuHuanDayun 與 sanMingDayHour 內已提供之內容，嚴禁從模型訓練記憶背誦或自行拼湊未出現在回傳資料中的古籍句子；若條目標註「他造舉例（如 zz_xingchong_poge）」，必須明示僅取其審格理法，切勿將例題地支誤當本盤字眼。',
        '【三級來源誠實標示】呈現引文時必須依 sourceType 明確區分層級：verbatim_classic 標為「古籍原典原文」、verbatim_modern_book 標為「現代專著原文」、school_axiom 標為「現代流派法則／口訣」，嚴禁將現代流派口訣偽裝為古籍原文。',
        '【輔助參考限定界線】梁湘潤《金不換大運》（jinBuHuanDayun，現代專著）與《三命通會》十干坐十二時辰（sanMingDayHour，auxiliaryOnly）僅限作為輔助象義與大運地支參考，引用時必須一併交代其 caveat／exceptions 但書，絕不可單憑日時一柱覆蓋全局五派共識。',
        '【反斷章取義但書】凡引用任一典籍條文，必須一併呈現其適用條件（applicableConditions）與關鍵例外／但書（exceptions）；《窮通寶鑑》須先引總論原文（quote），再優先引用本盤實際命中之分支原文（matchedBranchQuotes），並明確交代未命中或忌神但書。',
        '【認知邊界與前事驗盤】必須誠實呈現 epistemicBoundaries 中的門派衝突（schoolConflicts）、臨界不確定性（uncertaintyFlags，含交節／時辰邊界、六字模式 HOUR_PILLAR_UNKNOWN、已故年份 DECEASED_YEAR_ANCHORED 與雙軌交運過渡窗）與不可推演邊界（nonInferableLimits），並依 wu_xing_proportion.methodologyBoundary 區分古籍依據與現代量化估算係數；若 timingConsensus.historicalCalibration.available 為 true，宜於報告末尾提供 2–3 個歷史驗盤節點協助命主對照定盤。',
      ],
      prohibitedBehaviors: [
        '禁止自行心算性別或大運順逆方向（必須直接照抄 chart_profile.gender_label 與 chart_profile.dayun_direction／dayun_direction_basis）。',
        '禁止憑記憶背誦回傳 JSON 以外的《窮通寶鑑》《子平真詮》《滴天髓》《三命通會》原文或口訣。',
        '禁止對命盤中並不存在的天干、地支、藏干、合化、三刑或神煞進行推論（時辰未知六字模式下嚴禁瞎猜時柱）。',
        '禁止隱匿 exceptions 例外但書而斷章取義（例如對金水傷官妄引「傷官見官，為禍百端」卻漏提調候特例）。',
        '禁止隱匿 epistemicBoundaries 中的門派分歧與臨界值不確定性。',
        '禁止無中生有鐵口直斷具體個人事件（如具體疾病名稱、死亡年份、離婚次數、投資金額或特定人際是非）。',
      ],
      citationRenderingFormat:
        '開頭須照抄性別（gender_label）與大運順逆（dayun_direction／dayun_direction_basis）→ 呈現五行靜態平權→動態季氣比例（wu_xing_proportion，附 methodologyBoundary）→ 每派輸出：核心論斷＋實盤證據（verifiedClaims）→ [來源分級] 書名・篇名→「逐字原文」→（若有 matchedBranchQuotes 則列命中分支原文）→ 適用條件與但書（exceptions）→ 十二大運走勢並列傳統精算與盲派雙軌區間（timingConsensus.dayunTimeline）→ 最後統一附「門派衝突與認知邊界（epistemicBoundaries）」及「前事驗盤校準節點（historicalCalibration）」。',
    };

    const citationGuidance =
      '【五層防幻覺與典籍引用協議（v3.5.1）】本報告已完備：(1) verified-classics.json 三級逐字核校典籍庫（classicalCitations，含他造舉例防誤讀標記）、(2) 確定性性別與大運順逆欄位（gender_label／dayun_direction／dayun_direction_basis）及靜態平權×動態季氣五行比例（附 methodologyBoundary）、(3) 五派原子證據鏈（verifiedClaims，含全正格與建祿／月劫／陽刃子格局喜忌自洽＋外取用神破格審查通則、多印不從護欄、兩層氣候對照與五行派攻守並見註記）、(4) 門派衝突與認知邊界（epistemicBoundaries）、(5) 雙軌十二大運全週期走勢（dayunTimeline）與前事驗盤（historicalCalibration）。';

    return {
      citationGuidance,
      groundingContract,
      epistemicBoundaries,
      blindCitations,
      blindVerifiedClaims,
      schoolVerdicts,
      elementConsensus: {
        votes,
        consensusFavorable,
        consensusUnfavorable,
        disputedElements,
        priorityResolution,
      },
      applicationMatrix,
      timingConsensus,
      executiveSummary,
    };
  }
}
