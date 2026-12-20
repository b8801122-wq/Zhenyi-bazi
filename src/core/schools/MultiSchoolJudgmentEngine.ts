import { buildBlindCitations } from './classics-citations';
import { GeJuAnalyzer } from './GeJuAnalyzer';
import { TiaoHouAnalyzer } from './TiaoHouAnalyzer';
import { WangShuaiAnalyzer } from './WangShuaiAnalyzer';
import { XinPaiWuXingAnalyzer } from './XinPaiWuXingAnalyzer';
import { WUXING_LIST, extractPillars, extractTimingContext, unique } from './shared';
import type {
  GeJuResult,
  MultiSchoolAnalysisResult,
  MultiSchoolSynthesis,
  SchoolVerdictItem,
  TiaoHouResult,
  TimingContext,
  WangShuaiResult,
  WuXingElement,
  XinPaiWuXingResult,
} from './types';

const ENGINE_VERSION = 'zhenyi-multischool-2.3.4';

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
    const geju = this.geju.analyze(pillars, wangshuai, timing);
    const xinpaiWuxing = this.xinpaiWuxing.analyze(pillars, wangshuai, timing);
    const synthesis = this.buildSynthesis(chart, timing, tiaohou, geju, wangshuai, xinpaiWuxing);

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
      },
      {
        schoolKey: 'wangshuai',
        schoolName: '旺衰平衡派（强弱派）',
        classics: '《滴天髓阐微》陈素庵《滴天髓辑要》韦千里《千里命稿》李铭城《子平命学计量奥秘》',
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
        name: '新派/五行派',
        weight: 1.0,
        fav: xinpaiWuxing.favorableElements,
        unfav: xinpaiWuxing.unfavorableElements,
      },
    ];

    for (const spec of votingSpecs) {
      for (const el of spec.fav) {
        if (!votes[el].favorableBy.includes(spec.name)) {
          votes[el].favorableBy.push(spec.name);
          votes[el].netScore = +(votes[el].netScore + spec.weight).toFixed(2);
        }
      }
      for (const el of spec.unfav) {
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
    for (const el of WUXING_LIST) {
      const v = votes[el];
      if (v.favorableBy.length > 0 && v.unfavorableBy.length > 0) {
        let reconciliation = `「${el}」在不同门派视角下角色不同：`;
        if (v.favorableBy.includes('调候派') && v.unfavorableBy.includes('旺衰派')) {
          reconciliation += `调候派取${el}救寒暖燥湿（急迫度：${tiaohou.climateDiagnosis.urgency}），旺衰派则虑其失衡；实务上遇冬夏极端气候须「先调候、后扶抑」，以适量${el}为贵，忌过旺失控。`;
        } else if (v.favorableBy.includes('格局派') && v.unfavorableBy.includes('旺衰派')) {
          reconciliation += `格局派取${el}为相神护格（利事业名位），旺衰派嫌其偏颇（易劳累承压）；属于「贵而辛苦／名利需代价」之象，宜搭配通关或印比养护体力。`;
        } else if (v.favorableBy.includes('新派/五行派')) {
          reconciliation += `五行派取${el}作当下流通通关药神，可优先用于化解眼前克伤与流年压力，中长期仍须兼顾格局与旺衰底盘。`;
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

    const timingConsensus = {
      available: timing.available,
      targetYear: timing.targetYear,
      dayunPillar: timing.dayunPillar,
      liunianPillar: timing.liunianPillar,
      schoolSignals,
      overallAdvice: timing.available
        ? `当前定位 ${timing.targetYear ?? ''} 年（大运 ${timing.dayunPillar ?? '-'} / 流年 ${timing.liunianPillar ?? '-'}），已同步完成五大门派岁运联动推演；实务建议先避五行派受克警讯与新派空亡反断风险，再借高度共识喜神【${consensusFavorable.join('、') || wangshuai.fiveGodsRoles.yongShen.join('、')}】所对应之方位、行业与贵人顺势推进。`
        : '当前未指定具体岁运年份（如四柱直排缺年份），仅提供原局五派会诊总论。',
    };

    const executiveSummary =
      `【五派会诊总论】` +
      `① 真一盲派：${blindTitle}；` +
      `② 传统格局派：${geju.primaryPattern.name}（${geju.patternStatus}・${geju.purityLevel}）；` +
      `③ 旺衰平衡派：${wangshuai.strengthLevel}（${wangshuai.strategy}，用神${wangshuai.fiveGodsRoles.yongShen.join('、')}）；` +
      `④ 调候穷通派：${tiaohou.climateDiagnosis.temperature}/${tiaohou.climateDiagnosis.humidity}，${tiaohou.grade}（主药${tiaohou.qiongtongRule.primaryStems.join('、') || '无'}）；` +
      `⑤ 现代新派／五行派：${xinpaiWuxing.xinpai.xinpaiStrength}，${xinpaiWuxing.wuxingPai.prescription.combinedMedicine.length ? `开方药神${xinpaiWuxing.wuxingPai.prescription.combinedMedicine.join('、')}` : '原局流转无伤'}。` +
      `高度共识喜用五行：【${consensusFavorable.join('、') || '视流年动态取用'}】；高度共识忌神五行：【${consensusUnfavorable.join('、') || '无绝对忌行'}】${disputedElements.length ? `；门派分歧五行：${disputedElements.map((d) => d.element).join('、')}（详见冲突调解）` : ''}。`;

    const citationGuidance =
      '【典籍引用輸出指引】本報告已為五大門派各自匹配對應本命盤的典籍原文與白話釋義（見各派 classicalCitations 及 synthesis.schoolVerdicts[*].classicalCitations）。呈現批命內容時，請在每一門派段落中直接引用其典籍出處（source・chapter）、原文（quote）並結合白話釋義（explanation）與本盤對應點（relevance）詳加解說，以強化專業說服力，勿省略典籍引文。';

    return {
      citationGuidance,
      blindCitations,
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
