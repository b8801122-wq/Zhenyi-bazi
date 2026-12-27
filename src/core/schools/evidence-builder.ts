import { toTraditional } from './classics-citations';
import { CONTROLLED_BY, CONTROLS, GENERATED_BY, GENERATES, PILLAR_KEYS, extractJieDistances, unique } from './shared';
import type {
  ClassicalCitation,
  EpistemicBoundaries,
  GeJuResult,
  MultiSchoolSynthesis,
  PillarKey,
  SchoolPillarInfo,
  TiaoHouResult,
  TimingContext,
  VerifiedClaim,
  WangShuaiResult,
  XinPaiWuXingResult,
} from './types';

function pickValidCitationIds(citations: ClassicalCitation[], preferredIds: string[]): string[] {
  const available = new Set(citations.map((c) => c.citationId));
  const picked = preferredIds.filter((id) => available.has(id));
  if (picked.length > 0) return unique(picked);
  return citations.length > 0 ? [citations[0].citationId] : [];
}

function formatFourPillarsEvidence(pillars: Record<PillarKey, SchoolPillarInfo>): string {
  const parts = PILLAR_KEYS.map((k) =>
    pillars[k].stem && pillars[k].branch
      ? `${toTraditional(pillars[k].label)}${pillars[k].ganzhi}`
      : `${toTraditional(pillars[k].label)}未知（六字模式）`
  );
  return `${pillars.hour?.stem ? '四柱' : '六字三柱'}實盤：${parts.join('、')}`;
}

export function buildTiaoHouVerifiedClaims(
  pillars: Record<PillarKey, SchoolPillarInfo>,
  tiaohou: Omit<TiaoHouResult, 'verifiedClaims'>,
  citations: ClassicalCitation[]
): VerifiedClaim[] {
  const qtCit = citations[0];
  const qtId = qtCit?.citationId ?? `qt_${pillars.day.stem}${pillars.month.branch}`;

  const primaryEvidence: string[] = [
    `日主：日柱干${pillars.day.stem}（${pillars.day.stemElement}）；月令：月柱支${pillars.month.branch}（${toTraditional(tiaohou.season)}）`,
    `寒暖燥濕指標：暖燥分 ${tiaohou.climateDiagnosis.fireEarthIndex} vs 寒濕分 ${tiaohou.climateDiagnosis.waterColdIndex}（判定「${toTraditional(tiaohou.climateDiagnosis.temperature)}・${toTraditional(tiaohou.climateDiagnosis.humidity)}」，急迫度 ${tiaohou.climateDiagnosis.urgency}）`,
  ];

  const primaryAudit: string[] = [
    `《窮通寶鑑》對應月令主藥【${tiaohou.qiongtongRule.primaryStems.join('、') || '無'}】、輔藥【${tiaohou.qiongtongRule.secondaryStems.join('、') || '無'}】、忌神【${tiaohou.qiongtongRule.avoidStems.join('、') || '無'}】`,
    ...(tiaohou.qiongtongStructure ? [`配用結構：${toTraditional(tiaohou.qiongtongStructure.mode)}`] : []),
    ...(qtCit?.exceptions?.length ? [`原典但書核驗：${qtCit.exceptions[0]}`] : []),
  ];

  const medicineEvidence: string[] = tiaohou.medicineAudit.map((m) => {
    const pos: string[] = [];
    if (m.visiblePositions.length) pos.push(`透於${m.visiblePositions.map(toTraditional).join('、')}`);
    if (m.hiddenPositions.length) pos.push(`藏於${m.hiddenPositions.map(toTraditional).join('、')}`);
    const loc = pos.length ? pos.join('；') : '四柱干支俱無';
    const roleLabel =
      m.priority === 'primary'
        ? '主藥'
        : m.priority === 'secondary'
          ? '輔藥'
          : m.priority === 'tertiary'
            ? '次藥'
            : '忌神';
    return `${roleLabel}${m.stem}（${m.element}）：${toTraditional(m.status)}（${loc}）`;
  });

  const medicineAuditConditions: string[] = [
    `原局調候等級評定：${toTraditional(tiaohou.grade)}`,
  ];
  for (const m of tiaohou.medicineAudit) {
    if (m.interference.length) {
      medicineAuditConditions.push(`干擾核驗（${m.stem}）：${m.interference.map(toTraditional).join('；')}`);
    }
  }
  if (qtCit?.matchedBranchQuotes?.length) {
    for (const mb of qtCit.matchedBranchQuotes) {
      medicineAuditConditions.push(`命中原典分支：${mb.matchedCondition}`);
    }
  } else {
    medicineAuditConditions.push('原局未命中特定雙透／三合分支，以月令總論與例外但書為主');
  }
  if (tiaohou.jinBuHuanDayun) {
    const jbh = tiaohou.jinBuHuanDayun;
    const favTxt = jbh.favorableDayunBranches.join('、') || '視原局權衡';
    const unfavTxt = jbh.unfavorableDayunBranches.join('、') || '視原局權衡';
    const hitTxt = jbh.currentDayunBranchHit
      ? `；當前大運支「${jbh.currentDayunBranchHit.dayunBranch}」屬【${jbh.currentDayunBranchHit.alignment}】`
      : '';
    medicineAuditConditions.push(
      `梁湘潤《金不換大運》輔助對照（現代專著）：喜行地支【${favTxt}】、忌行地支【${unfavTxt}】${hitTxt}`
    );
  }

  return [
    {
      claimId: 'claim_tiaohou_climate',
      schoolKey: 'tiaohou',
      claim: toTraditional(
        `${pillars.day.stem}日主生於${pillars.month.branch}月，氣場偏「${tiaohou.climateDiagnosis.temperature}・${tiaohou.climateDiagnosis.humidity}」，調候喜用【${tiaohou.favorableElements.join('、')}】，忌【${tiaohou.unfavorableElements.join('、') || '無絕對忌行'}】。`
      ),
      chartEvidence: primaryEvidence,
      conditionAudit: primaryAudit,
      citationIds: pickValidCitationIds(citations, [
        qtId,
        'qt_general_wood_winter',
        'qt_general_water_winter',
        'qt_general_climate_priority',
      ]),
      confidence: tiaohou.climateDiagnosis.urgency === 'critical' || tiaohou.climateDiagnosis.urgency === 'high' ? 'high' : 'medium',
    },
    {
      claimId: 'claim_tiaohou_medicine',
      schoolKey: 'tiaohou',
      claim: toTraditional(`原局調候藥神透藏核驗評為「${tiaohou.grade}」。`),
      chartEvidence: medicineEvidence.length ? medicineEvidence : [formatFourPillarsEvidence(pillars)],
      conditionAudit: medicineAuditConditions,
      citationIds: pickValidCitationIds(citations, [qtId, 'liang_qiongtong_duyi']),
      confidence:
        tiaohou.grade === '上格·调候得力' || tiaohou.grade === '欠缺·急需岁运调候' ? 'high' : 'conditional',
    },
  ];
}

export function buildGeJuVerifiedClaims(
  pillars: Record<PillarKey, SchoolPillarInfo>,
  geju: Omit<GeJuResult, 'verifiedClaims'>,
  citations: ClassicalCitation[]
): VerifiedClaim[] {
  const monthHiddenSummary = geju.monthHiddenStems
    .map((h) => `${h.stem}(${toTraditional(h.label)}/${toTraditional(h.tenGod)}/${h.transparent ? '已透干' : '未透干'})`)
    .join('、');

  const hourStemPart = pillars.hour?.stem
    ? `、時柱干${pillars.hour.stem}(${toTraditional(pillars.hour.tenGod)})`
    : '、時柱干未知（六字模式）';
  const visibleStemsEvidence = `他柱天干：年柱干${pillars.year.stem}(${toTraditional(pillars.year.tenGod)})、月柱干${pillars.month.stem}(${toTraditional(pillars.month.tenGod)})${hourStemPart}`;

  const patternEvidence = [
    `月令：月柱支${pillars.month.branch}藏干【${monthHiddenSummary}】`,
    ...(geju.monthCommander?.available
      ? [
          `人元司令分野：生於「${toTraditional(geju.monthCommander.jieName ?? '')}」後 ${geju.monthCommander.daysSinceJie} 天，當令主事「${geju.monthCommander.commanderStem}（${geju.monthCommander.commanderElement}・${toTraditional(geju.monthCommander.commanderTenGod ?? '')}・${toTraditional(geju.monthCommander.phaseLabel ?? '')}）」${geju.monthCommander.transparentInStems ? '（已透干・真神得用）' : '（未透干）'}`,
        ]
      : []),
    visibleStemsEvidence,
    ...(geju.patternTransformation?.triggered ? [`會合變化：${toTraditional(geju.patternTransformation.note)}`] : []),
    ...(geju.specialPatterns.length
      ? [`外格／特殊格檢核：${geju.specialPatterns.map((s) => `${toTraditional(s.name)}(${toTraditional(s.status)})`).join('、')}`]
      : []),
  ];

  const formatGodsWithEl = (
    gods: string[],
    allowedEls: string[],
    noteOnExcluded?: string,
    xiangEls: string[] = []
  ): string => {
    const dayEl = pillars.day.stemElement;
    const mapGodEl = (g: string): string => {
      if (g === '比肩' || g === '劫财' || g === '劫財') return dayEl;
      if (g === '正印' || g === '偏印') return GENERATED_BY[dayEl];
      if (g === '食神' || g === '伤官' || g === '傷官') return GENERATES[dayEl];
      if (g === '正财' || g === '偏财' || g === '正財' || g === '偏財') return CONTROLS[dayEl];
      if (g === '正官' || g === '七杀' || g === '七殺') return CONTROLLED_BY[dayEl];
      return '';
    };
    return gods
      .map((g) => {
        const tg = toTraditional(g);
        const el = mapGodEl(g);
        if (!el) return tg;
        if (noteOnExcluded && !allowedEls.includes(el)) {
          const reason = xiangEls.includes(el) ? '同屬相神五行、唯忌無制奪食或失衡' : noteOnExcluded;
          return `${tg}（${el}・${reason}）`;
        }
        return `${tg}（${el}）`;
      })
      .join('、');
  };

  const patternAudit = [
    `立格口徑：${toTraditional(geju.primaryPattern.source)}（${toTraditional(geju.primaryPattern.direction)}）`,
    `相神取用：${formatGodsWithEl(geju.xiangShen.tenGods, geju.xiangShen.elements)}`,
    `格局忌神：${formatGodsWithEl(geju.jiShen.tenGods, geju.jiShen.elements, '同屬格局五行、忌混雜破清', geju.xiangShen.elements)}`,
  ];

  const statusEvidence: string[] = [
    formatFourPillarsEvidence(pillars),
    ...(geju.chengGeFactors.length ? [`成格要素：${geju.chengGeFactors.map(toTraditional).join('；')}`] : []),
    ...(geju.poGeFactors.length ? [`破格／瑕疵要素：${geju.poGeFactors.map(toTraditional).join('；')}`] : []),
    ...(geju.jiuYingFactors.length ? [`救應要素：${geju.jiuYingFactors.map(toTraditional).join('；')}`] : []),
    ...(geju.positionAndOrderAudit?.length ? [`天干位置先後：${geju.positionAndOrderAudit.map(toTraditional).join('；')}`] : []),
  ];

  const statusAudit = [
    `成敗評定：${toTraditional(geju.patternStatus)}（清純度：${toTraditional(geju.purityLevel)}）`,
    ...(geju.patternStatus === '成格有救应'
      ? ['破中有救：存在瑕疵但原局具救應機制，不評清純無瑕']
      : geju.poGeFactors.length > 0 && geju.jiuYingFactors.length > 0
        ? ['病重救輕：雖見局部合解，惟原局破格／身弱瑕疵偏重難以全解，須待歲運去病扶助']
        : geju.poGeFactors.length === 0
          ? ['原局未檢出刑沖破格因子']
          : ['存在破格瑕疵且原局救應不足，須待歲運去病']),
  ];

  const patternCitIds = pickValidCitationIds(citations, [
    'zp_yongshen',
    'zp_zaqi',
    'zp_bianhua',
    'zp_zhengguan',
    'zp_qisha',
    'zp_cai',
    'zp_cai_peiyin',
    'zp_yinshou',
    'zp_shishen',
    'zp_shangguan',
    'zp_yangren',
    'zp_jianlu',
    'zp_waige',
    'liujun_shishenqilu',
  ]);

  const statusCitIds = pickValidCitationIds(citations, [
    'zp_chengbai',
    'zp_xingchong',
    'zz_xingchong_poge',
    'zp_qihou_shangguan',
    'zp_muku',
    'zp_xianhou',
    'zp_xiangshen',
    'zp_xingyun_touqing',
  ]);

  return [
    {
      claimId: 'claim_geju_pattern',
      schoolKey: 'geju',
      claim: toTraditional(
        `依月令立為「${geju.primaryPattern.name}」${geju.primaryPattern.subPattern ? `（子格：${geju.primaryPattern.subPattern}）` : ''}，屬${geju.primaryPattern.direction}，相神喜【${geju.xiangShen.elements.join('、')}】、忌【${geju.jiShen.elements.join('、')}】。`
      ),
      chartEvidence: patternEvidence,
      conditionAudit: patternAudit,
      citationIds: patternCitIds,
      confidence: geju.patternTransformation?.triggered ? 'conditional' : 'high',
    },
    {
      claimId: 'claim_geju_status',
      schoolKey: 'geju',
      claim: toTraditional(`本盤格局成敗評為「${geju.patternStatus}・${geju.purityLevel}」。`),
      chartEvidence: statusEvidence,
      conditionAudit: statusAudit,
      citationIds: statusCitIds,
      confidence: geju.patternStatus === '成格清纯' || geju.patternStatus === '破格待救' ? 'high' : 'medium',
    },
  ];
}

export function buildWangShuaiVerifiedClaims(
  pillars: Record<PillarKey, SchoolPillarInfo>,
  ws: Omit<WangShuaiResult, 'verifiedClaims'>,
  citations: ClassicalCitation[]
): VerifiedClaim[] {
  const rootEvidence = ws.threeGains.deDi.roots.length
    ? ws.threeGains.deDi.roots
        .map(
          (r) =>
            `${toTraditional(r.pillarLabel)}支${r.branch}藏${r.stem}（${toTraditional(r.strengthType)}，有效根分${r.effectiveWeight}，${toTraditional(r.clashStatus)}）`
        )
        .join('；')
    : '四柱地支無日主同類通根';

  const strengthEvidence = [
    `得令核驗：日主${pillars.day.stem}（${pillars.day.stemElement}）生於月柱支${pillars.month.branch}處「${ws.seasonalState}」地（${ws.threeGains.deLing.obtained ? '得令' : '失令'}）`,
    `得地核驗：${rootEvidence}（總有效根分 ${ws.threeGains.deDi.effectiveRootScore}）`,
    `得勢核驗：天干生扶【${ws.threeGains.deShi.supportStems.map(toTraditional).join('、') || '無'}】 vs 剋洩耗【${ws.threeGains.deShi.drainStems.map(toTraditional).join('、') || '無'}】`,
    `量化比例：自黨 ${(ws.quantitative.selfRatio * 100).toFixed(1)}%（生扶 ${ws.quantitative.selfScore} vs 剋洩耗 ${ws.quantitative.otherScore}）`,
  ];

  const isBorderline = ws.quantitative.selfRatio >= 0.42 && ws.quantitative.selfRatio <= 0.58;
  const strengthAudit = [
    `強弱定性：${toTraditional(ws.strengthLevel)}；策略：${toTraditional(ws.strategy)}`,
    `五神取用：用神【${ws.fiveGodsRoles.yongShen.join('、') || '隨運'}】、喜神【${ws.fiveGodsRoles.xiShen.join('、') || '無'}】、忌神【${ws.fiveGodsRoles.jiShen.join('、') || '無'}】`,
    ...(isBorderline ? ['臨界區間提醒：自黨比例落於 42%–58% 臨界區，不同權重流派對強弱邊界可能有細微差異'] : ['強弱傾向明確，無明顯臨界模糊']),
  ];

  const flowEvidence = [
    ...(ws.quantitative.wuxingProportions ? [ws.quantitative.wuxingProportions.summary] : []),
    `五行量化分（旺衰自黨口徑）：木 ${ws.quantitative.wuxingScores.木}、火 ${ws.quantitative.wuxingScores.火}、土 ${ws.quantitative.wuxingScores.土}、金 ${ws.quantitative.wuxingScores.金}、水 ${ws.quantitative.wuxingScores.水}`,
    ...(ws.flowAndMediation.chains.length ? [`相生流通鏈：${ws.flowAndMediation.chains.join('；')}`] : []),
    ...(ws.flowAndMediation.conflicts.length
      ? [`交戰核驗：${ws.flowAndMediation.conflicts.map((c) => `${toTraditional(c.pair)}（通關：${c.mediator}，${c.presentInChart ? '原局已見' : '原局缺如'}）`).join('；')}`]
      : ['原局未檢出嚴重兩行交戰']),
    ...(ws.hiddenArches?.length
      ? [`暗拱暗會：${ws.hiddenArches.map((a) => `${a.pair}${toTraditional(a.kind)}${a.archedBranch}(${a.archedElement})`).join('、')}`]
      : []),
  ];

  const flowAudit = [
    `流通狀態：${toTraditional(ws.flowAndMediation.status)}`,
    ...(ws.clarityAndTruth ? [`清濁校準：${toTraditional(ws.clarityAndTruth.clarity)}（${toTraditional(ws.clarityAndTruth.note)}）`] : []),
  ];

  return [
    {
      claimId: 'claim_wangshuai_strength',
      schoolKey: 'wangshuai',
      claim: toTraditional(
        `旺衰平衡派定為「${ws.strengthLevel}」（自黨 ${(ws.quantitative.selfRatio * 100).toFixed(1)}%），採「${ws.strategy}」，用神【${ws.fiveGodsRoles.yongShen.join('、') || '隨運'}】、喜神【${ws.fiveGodsRoles.xiShen.join('、') || '無'}】。`
      ),
      chartEvidence: strengthEvidence,
      conditionAudit: strengthAudit,
      citationIds: pickValidCitationIds(citations, [
        `dts_stem_${pillars.day.stem}`,
        'dts_shuaiwang',
        'dts_zhonghe',
        'dts_shunni',
        'dts_cong_zhen',
        'qlmg_shazhong_huazhi',
      ]),
      confidence: isBorderline ? 'conditional' : 'high',
    },
    {
      claimId: 'claim_wangshuai_flow_clarity',
      schoolKey: 'wangshuai',
      claim: toTraditional(
        `五行流通為「${ws.flowAndMediation.status}」${ws.clarityAndTruth ? `，清濁評級「${ws.clarityAndTruth.clarity}」` : ''}。`
      ),
      chartEvidence: flowEvidence,
      conditionAudit: flowAudit,
      citationIds: pickValidCitationIds(citations, [
        'dts_tongge',
        'dts_yuanliu',
        'dts_qingzhuo_clear',
        'dts_qingzhuo_turbid',
        'dts_dizhi_anchong',
      ]),
      confidence: 'high',
    },
  ];
}

export function buildXinPaiWuXingVerifiedClaims(
  pillars: Record<PillarKey, SchoolPillarInfo>,
  xp: XinPaiWuXingResult['xinpai'],
  wx: XinPaiWuXingResult['wuxingPai'],
  citations: ClassicalCitation[]
): VerifiedClaim[] {
  const xinpaiEvidence = [
    `日柱${pillars.day.ganzhi}旬空：${xp.dayKongWang.join('、')}；月柱支${pillars.month.branch}${xp.monthBranchVoid ? `（落入日空，改由年柱支${pillars.year.branch}主導重算）` : '（不落日空，實神有效）'}`,
    `緊貼三字實盤：${xp.adjacentThreeChars.map((a) => `${toTraditional(a.position)}${a.char}(${toTraditional(a.tenGod)}/${toTraditional(a.role)})`).join('、')}`,
    ...(xp.voidHits.length ? [`原局日空命中：${xp.voidHits.map(toTraditional).join('、')}`] : ['原局四柱他支皆不落日空']),
  ];

  const fanDuanList = xp.adjacentThreeChars.filter((a) => a.role === '反断候选');
  const xinpaiAudit = [
    `新派強弱結論：${toTraditional(xp.xinpaiStrength)}${xp.strengthReversedFromTraditional ? '（與傳統旺衰方向反轉）' : '（與傳統旺衰方向一致）'}`,
    fanDuanList.length
      ? `反斷預警：${fanDuanList.map((a) => `${toTraditional(a.position)}${a.char}（${toTraditional(a.reverseNote)}）`).join('；')}`
      : '緊貼三字暫無空亡／虛浮反斷候選',
    '流派邊界標示：屬現代李涵辰新派法則，供風險預警與對照參考',
  ];

  const wxEvidence = [
    `本命天干組：${wx.natalStemFlow.nodes.map((n) => `${toTraditional(n.pillar)}${n.char}(${n.element})`).join('、')}`,
    `本命地支組：${wx.natalBranchFlow.nodes.map((n) => `${toTraditional(n.pillar)}${n.char}(${n.element})`).join('、')}`,
    ...(wx.natalStemFlow.combinations.length ? [`天干合絆：${wx.natalStemFlow.combinations.map(toTraditional).join('；')}`] : []),
    ...(wx.natalBranchFlow.combinations.length ? [`地支合絆：${wx.natalBranchFlow.combinations.map(toTraditional).join('；')}`] : []),
    ...(wx.natalStemFlow.injuredNodes.length
      ? [`天干受剋：${wx.natalStemFlow.injuredNodes.map((n) => `${toTraditional(n.pillar)}${n.char}(${toTraditional(n.tenGod)})被${toTraditional(n.attackedBy)}剋`).join('；')}`]
      : ['天干流轉無直接受剋']),
    ...(wx.natalBranchFlow.injuredNodes.length
      ? [`地支受剋：${wx.natalBranchFlow.injuredNodes.map((n) => `${toTraditional(n.pillar)}${n.char}(${toTraditional(n.tenGod)})被${toTraditional(n.attackedBy)}剋`).join('；')}`]
      : ['地支流轉無直接受剋']),
  ];

  const wxAudit = [
    `開藥方結論：${wx.prescription.combinedMedicine.length ? `通關藥神【${wx.prescription.combinedMedicine.join('、')}】` : '原局流轉無直接受剋點，無須急開通關藥'}`,
    ...(wx.natalStemFlow.dayMasterUnderAttack ? ['第一級預警：檢出「日主受剋」，優先取印星通關'] : ['天干未觸發日主受剋']),
    '流派邊界標示：屬台灣現代五行派干支分論法則',
  ];

  return [
    {
      claimId: 'claim_xinpai_kongwang_fanduan',
      schoolKey: 'xinpai_wuxing',
      claim: toTraditional(
        `李涵辰新派定為「${xp.xinpaiStrength}」${xp.monthBranchVoid ? `（月支${pillars.month.branch}落日空，改論年支${pillars.year.branch}）` : ''}${fanDuanList.length ? `，並檢出反斷候選：${fanDuanList.map((a) => `${a.position}${a.char}`).join('、')}` : ''}。`
      ),
      chartEvidence: xinpaiEvidence,
      conditionAudit: xinpaiAudit,
      citationIds: pickValidCitationIds(citations, [
        'axiom_xinpai_kongwang',
        'axiom_xinpai_jintie',
        'axiom_xinpai_fanduan',
        'xinpai_neiwai',
        'xinpai_liuyue',
      ]),
      confidence: 'conditional',
    },
    {
      claimId: 'claim_wuxing_flow_prescription',
      schoolKey: 'xinpai_wuxing',
      claim: toTraditional(wx.prescription.summary),
      chartEvidence: wxEvidence,
      conditionAudit: wxAudit,
      citationIds: pickValidCitationIds(citations, ['axiom_wuxing_liuzhuan', 'axiom_wuxing_rizhushouke']),
      confidence: 'high',
    },
  ];
}

export function buildBlindVerifiedClaims(
  chart: any,
  pillars: Record<PillarKey, SchoolPillarInfo>,
  citations: ClassicalCitation[]
): VerifiedClaim[] {
  const blind = chart?.blind_judgment;
  const title = toTraditional(String(blind?.presentation?.title || blind?.mainline?.primary?.title || '盲派做功判盤'));
  const statusLabel = toTraditional(String(blind?.presentation?.status_label || blind?.mainline?.status || '已判定'));
  const ownershipLabel = toTraditional(String(blind?.presentation?.ownership_label || '依主賓結構判讀'));
  const tier = String(blind?.mainline?.primary?.tier || blind?.mainline?.tier || '');
  const tombStates: any[] = Array.isArray(blind?.timing?.tomb_states) ? blind.timing.tomb_states : [];

  const hostText = pillars.hour?.stem
    ? `主位（日柱${pillars.day.ganzhi}、時柱${pillars.hour.ganzhi}）`
    : `主位（日柱${pillars.day.ganzhi}；時柱未知・六字模式）`;
  const evidence: string[] = [
    formatFourPillarsEvidence(pillars),
    `賓主劃分：賓位（年柱${pillars.year.ganzhi}、月柱${pillars.month.ganzhi}） vs ${hostText}`,
    ...(tombStates.length
      ? [`原局墓庫狀態：${tombStates.map((t) => toTraditional(`${t.tomb_branch || t.tomb || ''}庫（${t.state || t.status || '動態對應'}）`)).join('、')}`]
      : []),
  ];

  const audit: string[] = [
    `第一做功主線：${title}（狀態：${statusLabel}${tier ? `；層級：${tier}` : ''}）`,
    `成果歸屬：${ownershipLabel}`,
    '流派邊界標示：屬真一盲派現代實作法則（school_axiom），主論事件與歸屬，不等同古籍子平清濁論',
  ];

  return [
    {
      claimId: 'claim_blind_mainline',
      schoolKey: 'blind',
      claim: `真一盲派第一主線定為「${title}」（${statusLabel}），成果歸屬為「${ownershipLabel}」。`,
      chartEvidence: evidence,
      conditionAudit: audit,
      citationIds: pickValidCitationIds(citations, [
        'axiom_blind_tiyong',
        'axiom_blind_zhicai',
        'axiom_blind_zhiguan',
        'axiom_blind_hegong',
        'axiom_blind_muku',
        'axiom_blind_dayun5yr',
      ]),
      confidence: statusLabel.includes('有效') || statusLabel.includes('成立') ? 'high' : 'conditional',
    },
  ];
}

export function buildEpistemicBoundaries(
  chart: any,
  pillars: Record<PillarKey, SchoolPillarInfo>,
  timing: TimingContext,
  tiaohou: TiaoHouResult,
  geju: GeJuResult,
  wangshuai: WangShuaiResult,
  xinpaiWuxing: XinPaiWuXingResult,
  disputedElements: MultiSchoolSynthesis['elementConsensus']['disputedElements']
): EpistemicBoundaries {
  const schoolConflicts: EpistemicBoundaries['schoolConflicts'] = [];
  const uncertaintyFlags: EpistemicBoundaries['uncertaintyFlags'] = [];

  // 1. 喜忌五行門派衝突
  for (const d of disputedElements) {
    schoolConflicts.push({
      topic: `五行「${d.element}」之喜忌分歧`,
      positions: [
        { school: d.favorableSchools.map(toTraditional).join('、'), stance: `視「${d.element}」為喜用／通關藥神` },
        { school: d.unfavorableSchools.map(toTraditional).join('、'), stance: `視「${d.element}」為忌神／破格或避忌因子` },
      ],
      resolutionNote: toTraditional(d.reconciliation),
    });
  }

  // 2. 傳統旺衰 vs 李涵辰新派月令空亡反轉衝突
  if (xinpaiWuxing.xinpai.strengthReversedFromTraditional) {
    schoolConflicts.push({
      topic: '日主強弱定性衝突（傳統旺衰 vs 李涵辰新派月令空亡）',
      positions: [
        {
          school: '旺衰平衡派（《滴天髓》）',
          stance: `以月支${pillars.month.branch}計分，定性為「${toTraditional(wangshuai.strengthLevel)}」（自黨 ${(wangshuai.quantitative.selfRatio * 100).toFixed(1)}%）`,
        },
        {
          school: '李涵辰新派八字',
          stance: `因月支${pillars.month.branch}落日空（${xinpaiWuxing.xinpai.dayKongWang.join('、')}），改由年支${pillars.year.branch}主導，反轉定為「${toTraditional(xinpaiWuxing.xinpai.xinpaiStrength)}」`,
        },
      ],
      resolutionNote: '兩派立論前提不同（是否因日空廢除月令權重），實務建議並列對照並以過往已驗證歲運流年回測哪一派更貼合個人經歷，切忌強行抹平分歧。',
    });
    uncertaintyFlags.push({
      code: 'XINPAI_STRENGTH_REVERSAL',
      severity: 'high',
      description: `月支${pillars.month.branch}落入日空，導致新派強弱結論與傳統旺衰派相反。`,
      impact: '用神取向出現流派分岔，解讀時須並陳兩派觀點並提示以過往流年實證校驗。',
    });
  }

  // 3. 真一盲派墓庫開合 vs 《子平真詮》四墓不忌刑沖衝突
  const hasBlindTomb = Array.isArray(chart?.blind_judgment?.timing?.tomb_states) && chart.blind_judgment.timing.tomb_states.length > 0;
  const isZaQi = new Set(['辰', '戌', '丑', '未']).has(pillars.month.branch);
  if (hasBlindTomb || (isZaQi && geju.poGeFactors.some((p) => p.includes('刑') || p.includes('冲')))) {
    schoolConflicts.push({
      topic: '四墓庫刑沖理法邊界（盲派開庫論 vs 《子平真詮》四墓論）',
      positions: [
        { school: '真一盲派', stance: '重視墓庫開閉，逢歲運刑沖鑰匙到位視為資源釋放或變動應期' },
        { school: '傳統格局派（《子平真詮》）', stance: '明言「四墓不忌刑沖，刑沖未必成格」，仍以透干會支取清與救應為主，忌刑沖傷損月令清氣' },
      ],
      resolutionNote: '論「具體變動應期與資源調動」參盲派墓庫；論「長期事業層次與格局清濁」守子平透干會支原則，兩派各自獨立不混用。',
    });
  }

  // 4. 身強／身弱臨界值不確定性
  const ratio = wangshuai.quantitative.selfRatio;
  if (ratio >= 0.42 && ratio <= 0.58) {
    uncertaintyFlags.push({
      code: 'MARGINAL_STRENGTH_THRESHOLD',
      severity: 'medium',
      description: `旺衰派自黨占比為 ${(ratio * 100).toFixed(1)}%，落於 42%–58% 中和／臨界區間。`,
      impact: '不同派別的量化權重可能對偏強／中和／偏弱有微調，取用宜同時檢核原局官殺／食傷病點與實際大運走勢，切忌僵化貼標籤。',
    });
  } else if (
    (ratio < 0.28 && (ratio > 0.15 || wangshuai.strengthLevel !== '极弱（从格候选）')) ||
    (ratio > 0.72 && (ratio < 0.85 || wangshuai.strengthLevel !== '极旺（专旺候选）'))
  ) {
    uncertaintyFlags.push({
      code: 'SPECIAL_PATTERN_BOUNDARY',
      severity: 'medium',
      description: `自黨占比為 ${(ratio * 100).toFixed(1)}%，鄰近普通扶抑格與從格／專旺格之交界區間（目前依多印／坐根不從護欄定為「${toTraditional(wangshuai.strengthLevel)}」）。`,
      impact: '真從／假從／身弱佩印之喜忌方向截然不同，須嚴格檢核地支印星與藏根實氣，並以前運實際體感反推校準。',
    });
  }

  // 5. 調候藥神未透或受制不確定性
  if (
    tiaohou.grade === '中平·藏而待透' ||
    tiaohou.grade === '偏弱·调候受制' ||
    tiaohou.grade === '欠缺·急需岁运调候'
  ) {
    uncertaintyFlags.push({
      code: 'TIAOHOU_LATENT_OR_DEFICIENT',
      severity: tiaohou.climateDiagnosis.urgency === 'critical' ? 'high' : 'low',
      description: `調候派評定為「${toTraditional(tiaohou.grade)}」（急迫度：${tiaohou.climateDiagnosis.urgency}），原局主藥未明透有力。`,
      impact: '原局順遂度高度仰賴大運與流年引透調候五行，不宜僅憑原局靜態結構斷定一生起伏。',
    });
  }

  // 6. 新派反斷候選不確定性
  const fanDuan = xinpaiWuxing.xinpai.adjacentThreeChars.filter((a) => a.role === '反断候选');
  if (fanDuan.length > 0) {
    uncertaintyFlags.push({
      code: 'XINPAI_FANDUAN_CANDIDATE',
      severity: 'low',
      description: `新派標記緊貼三字反斷候選：${fanDuan.map((a) => `${toTraditional(a.position)}${a.char}`).join('、')}。`,
      impact: '「反斷論」屬現代新派特有假說而非傳統古籍通論，宜作歲運填實風險提醒，不應當作絕對鐵口。',
    });
  }

  // 7. 真一盲派納音交運 vs 傳統子平精算起運大運過渡窗分歧
  const tradTiming = timing.traditionalPrecisionTiming;
  if (timing.available && tradTiming?.available && tradTiming.divergesFromBlindDayun) {
    schoolConflicts.push({
      topic: '大運交運時間點分歧（真一盲派納音交運 vs 傳統子平精算起運）',
      positions: [
        {
          school: '真一盲派（三日一歲餘一捨餘二進＋納音節氣交運）',
          stance: `當前定位已進入「${timing.dayunPillar ?? '-'}」大運${timing.dayunPhase ? `（${toTraditional(timing.dayunPhase)}）` : ''}`,
        },
        {
          school: `傳統子平精算起運（${tradTiming.qiyunSpanText}，首運 ${tradTiming.firstHandoverDate}）`,
          stance: tradTiming.dayunPillar
            ? `當前仍在「${tradTiming.dayunPillar}」大運區間（${tradTiming.currentRange}），預計 ${tradTiming.nextHandoverDate ?? ''} 才交入「${tradTiming.nextDayunPillar ?? timing.dayunPillar ?? ''}」`
            : `當前仍處童限（${tradTiming.currentRange}），預計 ${tradTiming.firstHandoverDate} 起運`,
        },
      ],
      resolutionNote: tradTiming.calibrationHint,
    });
    uncertaintyFlags.push({
      code: 'DAYUN_TRANSITION_WINDOW_DIVERGENCE',
      severity: 'high',
      description: `目標年份（${timing.targetYear ?? ''}）正處於真一盲派大運「${timing.dayunPillar ?? '-'}」與傳統子平精算大運「${tradTiming.dayunPillar ?? '童限'}」之交運過渡重疊窗。`,
      impact: '兩套交運制度對當前大運背景判斷不同，解讀今年歲運必須並列雙軌視角（見 timingConsensus.dualTrackComparison），並建議以十年前換運實感回測定軌。',
    });
  }

  // 8. 未定位歲運（四柱直排缺年份）
  if (!timing.available) {
    uncertaintyFlags.push({
      code: 'TIMING_UNANCHORED',
      severity: 'medium',
      description: '目前為無出生年份／未指定目標歲運之靜態排盤模式。',
      impact: '僅能論原局靜態結構，無法推算具體大運交運年份與流年應期。',
    });
  }

  // 9. 交節／立春 24 小時內邊界預警（防止出生分鐘誤差導致換月／換年）
  if (chart?.input_mode !== 'pillars') {
    const jieDist = extractJieDistances(chart);
    const hoursFromPrev = jieDist.daysSincePrevJie !== null ? jieDist.daysSincePrevJie * 24 : null;
    const hoursToNext = jieDist.daysToNextJie !== null ? jieDist.daysToNextJie * 24 : null;
    let closestJieName: string | null = null;
    let closestHours: number | null = null;
    let directionText = '';

    if (hoursFromPrev !== null && hoursFromPrev >= 0 && hoursFromPrev <= 24) {
      closestJieName = jieDist.prevJieName;
      closestHours = hoursFromPrev;
      directionText = '後';
    }
    if (
      hoursToNext !== null &&
      hoursToNext >= 0 &&
      hoursToNext <= 24 &&
      (closestHours === null || hoursToNext < closestHours)
    ) {
      closestJieName = jieDist.nextJieName;
      closestHours = hoursToNext;
      directionText = '前';
    }

    if (closestJieName && closestHours !== null) {
      const wholeH = Math.floor(closestHours);
      const wholeM = Math.round((closestHours - wholeH) * 60);
      const isLiChun = closestJieName === '立春';
      uncertaintyFlags.push({
        code: 'SOLAR_TERM_BOUNDARY_WARNING',
        severity: closestHours <= 6 || isLiChun ? 'high' : 'medium',
        description: isLiChun
          ? `出生時刻落於「立春」${directionText}僅 ${wholeH} 小時 ${wholeM} 分，屬立春換年換月高度敏感窗口。`
          : `出生時刻落於「${toTraditional(closestJieName)}」交節${directionText}僅 ${wholeH} 小時 ${wholeM} 分（24 小時以內）。`,
        impact: isLiChun
          ? '若實際出生時間或真太陽時有數分鐘～數小時誤差跨越立春，將同時改變年柱、月柱與大運順逆方向，請務必以出生證明核實精確分秒。'
          : '若實際出生時間誤差跨越交節時刻，將改變月柱、主格局、月令人元司令與起運歲數，建議核實精確出生分鐘。',
      });
    }

    // 10. 時辰交界 ±15 分鐘預警（含 23:00／00:00 子時日界；六字模式略過）
    if (!chart?.hour_unknown) {
      const effTime = String(chart?.effective_time ?? chart?.true_solar_time ?? '');
      const tm = effTime.match(/(\d{2}):(\d{2})/);
      if (tm) {
        const hh = Number(tm[1]);
        const mm = Number(tm[2]);
        const totalMin = hh * 60 + mm;
        const boundaries: Array<{ min: number; label: string; isZi: boolean }> = [
          { min: 0, label: '00:00（早晚子時日界）', isZi: true },
          { min: 60, label: '01:00（子丑交界）', isZi: false },
          { min: 180, label: '03:00（丑寅交界）', isZi: false },
          { min: 300, label: '05:00（寅卯交界）', isZi: false },
          { min: 420, label: '07:00（卯辰交界）', isZi: false },
          { min: 540, label: '09:00（辰巳交界）', isZi: false },
          { min: 660, label: '11:00（巳午交界）', isZi: false },
          { min: 780, label: '13:00（午未交界）', isZi: false },
          { min: 900, label: '15:00（未申交界）', isZi: false },
          { min: 1020, label: '17:00（申酉交界）', isZi: false },
          { min: 1140, label: '19:00（酉戌交界）', isZi: false },
          { min: 1260, label: '21:00（戌亥交界）', isZi: false },
          { min: 1380, label: '23:00（亥子交界／夜子時起點）', isZi: true },
          { min: 1440, label: '00:00（早晚子時日界）', isZi: true },
        ];
        let best = boundaries[0];
        let bestDist = Infinity;
        for (const b of boundaries) {
          const d = Math.abs(totalMin - b.min);
          if (d < bestDist) {
            bestDist = d;
            best = b;
          }
        }
        if (bestDist <= 15) {
          uncertaintyFlags.push({
            code: 'SHICHEN_BOUNDARY_WARNING',
            severity: bestDist <= 5 || best.isZi ? 'high' : 'medium',
            description: `排盤採計時刻（${tm[1]}:${tm[2]}）距離換時辰界線「${best.label}」僅 ${bestDist} 分鐘（±15 分鐘內）。`,
            impact: best.isZi
              ? '子時交界處若出生記錄有幾分鐘誤差，可能同時牽動日柱與時柱（早晚子時日界），建議以過往重大事件回測雙盤定盤。'
              : '若出生證明記錄時間與當地真太陽時存在數分鐘誤差，可能跨入相鄰時辰並改變時柱（連帶影響時柱神煞與盲派主位做功），建議核實精確分鐘。',
          });
        }
      }
    }
  }

  // 11. 時辰未知（六字模式）預警
  if (chart?.hour_unknown) {
    uncertaintyFlags.push({
      code: 'HOUR_PILLAR_UNKNOWN',
      severity: 'high',
      description: '本命盤採「時辰未知（六字模式）」排算，僅依年、月、日三柱六字論斷，不猜測時柱。',
      impact:
        '凡依賴時柱的細項（含時柱十神與通根、盲派主位時柱做功、命宮／身宮、《三命通會》十干坐十二時辰、子女與晚運歸宿）均已自動保留不推演；若日後補齊出生時辰可再重排完整八字。',
    });
  }

  // 12. 已故年份截止錨定（歷史人物／生平復盤模式）
  if (Number.isInteger(chart?.deceased_year)) {
    uncertaintyFlags.push({
      code: 'DECEASED_YEAR_ANCHORED',
      severity: 'low',
      description: `已指定已故截止年份「${chart.deceased_year} 年」，大運流年列表與歲運分析已自動截斷至 ${chart.deceased_year} 年止。`,
      impact: '所有歲運重演與歷史回測節點均嚴格限定於生平區間（≤ 已故年份），不推演身後流年。',
    });
  }

  const nonInferableLimits = [
    '【不可推演醫療與壽限】八字模型僅呈現五行寒暖燥濕與受剋風險傾向，絕不能取代醫學診斷，禁止推斷具體疾病名稱、手術日期或壽命終點。',
    '【不可推演精確現實事件與金額】無法由四柱唯一推算出具體婚姻次數、離婚年份、投資盈虧金額、考試錄取名次或特定人際是非。',
    '【非命理外生變數未納入】個人自由意志、教育背景、家庭資源、時代產業週期與居住地域環境，均不在干支模型內，實務論斷須保留現實彈性。',
  ];

  const boundaryGuidance =
    '【認知邊界揭露指引】輸出深度批命時，請誠實呈現 epistemicBoundaries 中的門派衝突（schoolConflicts）與臨界不確定性（uncertaintyFlags），切勿強行圓說；並嚴守 nonInferableLimits，絕不對醫療、壽限或具體個人事故做無根據之鐵口直斷。';

  return {
    schoolConflicts,
    uncertaintyFlags,
    nonInferableLimits,
    boundaryGuidance,
  };
}
