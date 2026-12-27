export type WuXingElement = '木' | '火' | '土' | '金' | '水';
export type PillarKey = 'year' | 'month' | 'day' | 'hour';
export type SeasonalState = '旺' | '相' | '休' | '囚' | '死';

export type CitationSourceType = 'verbatim_classic' | 'verbatim_modern_book' | 'school_axiom';

export interface MatchedBranchQuote {
  quote: string;
  matchedCondition: string;
}

export interface ClassicalCitation {
  citationId: string;
  sourceType: CitationSourceType;
  source: string;
  edition?: string;
  chapter: string;
  quote: string;
  matchedBranchQuotes?: MatchedBranchQuote[];
  applicableConditions: string;
  exceptions: string[];
  explanation: string;
  relevance: string;
}

export type SchoolKey = 'blind' | 'tiaohou' | 'geju' | 'wangshuai' | 'xinpai_wuxing';

export interface VerifiedClaim {
  claimId: string;
  schoolKey: SchoolKey;
  claim: string;
  chartEvidence: string[];
  conditionAudit: string[];
  citationIds: string[];
  confidence: 'high' | 'medium' | 'conditional';
}

export interface EpistemicBoundaries {
  schoolConflicts: Array<{
    topic: string;
    positions: Array<{ school: string; stance: string }>;
    resolutionNote: string;
  }>;
  uncertaintyFlags: Array<{
    code: string;
    severity: 'high' | 'medium' | 'low';
    description: string;
    impact: string;
  }>;
  nonInferableLimits: string[];
  boundaryGuidance: string;
}

export interface GroundingContract {
  version: string;
  mode: 'closed_world_strict';
  allowedCitationIds: string[];
  verifiedClaimIds: string[];
  sourceTierSummary: {
    verbatim_classic: number;
    verbatim_modern_book: number;
    school_axiom: number;
  };
  mandatoryRules: string[];
  prohibitedBehaviors: string[];
  citationRenderingFormat: string;
}

export interface SchoolPillarInfo {
  key: PillarKey;
  label: string;
  stem: string;
  branch: string;
  ganzhi: string;
  stemElement: WuXingElement;
  branchElement: WuXingElement;
  stemYinYang: '阳' | '阴';
  tenGod: string;
  branchMainTenGod: string;
  hiddenStems: Array<{
    stem: string;
    label: string;
    element: WuXingElement;
    shi_shen: string;
  }>;
  lifeStage: string;
  kongWang: string;
  nayin: string;
}

export interface TraditionalPrecisionTiming {
  available: boolean;
  qiyunSpanText: string;
  firstHandoverDate: string;
  dayunPillar: string | null;
  dayunStem: string | null;
  dayunBranch: string | null;
  currentRange: string;
  nextDayunPillar: string | null;
  nextHandoverDate: string | null;
  divergesFromBlindDayun: boolean;
  calibrationHint: string;
}

export interface TimingContext {
  available: boolean;
  targetYear: number | null;
  dayunPillar: string | null;
  dayunStem: string | null;
  dayunBranch: string | null;
  dayunPhase: string | null;
  activeDayunComponent: 'stem' | 'branch' | null;
  liunianPillar: string | null;
  liunianStem: string | null;
  liunianBranch: string | null;
  deceasedYear?: number | null;
  traditionalPrecisionTiming?: TraditionalPrecisionTiming;
}

export interface TiaoHouEntry {
  stem: string;
  monthBranch: string;
  season: string;
  climateProfile: string;
  urgency: 'critical' | 'high' | 'moderate' | 'low';
  primaryStems: string[];
  secondaryStems: string[];
  tertiaryStems: string[];
  avoidStems: string[];
  principle: string;
  classicNote: string;
}

export interface TiaoHouStemAudit {
  stem: string;
  element: WuXingElement;
  priority: 'primary' | 'secondary' | 'tertiary' | 'avoid';
  status: '透干有力' | '透干虚浮' | '透干受制' | '藏干得气' | '原局缺如';
  visiblePositions: string[];
  hiddenPositions: string[];
  interference: string[];
}

export interface TiaoHouResult {
  school: '调候派（穷通派）';
  classics: string[];
  dayMaster: string;
  monthBranch: string;
  season: string;
  climateDiagnosis: {
    temperature: '严寒' | '偏寒' | '平和' | '偏暖' | '炎热';
    humidity: '极燥' | '偏燥' | '中和' | '偏湿' | '寒湿';
    summary: string;
    fireEarthIndex: number;
    waterColdIndex: number;
    dryScore?: number;
    wetScore?: number;
    urgency: 'critical' | 'high' | 'moderate' | 'low';
    monthInnateUrgency?: 'critical' | 'high' | 'moderate' | 'low';
    effectiveUrgency?: 'critical' | 'high' | 'moderate' | 'low';
    urgencyNote?: string;
  };
  qiongtongRule: {
    key: string;
    primaryStems: string[];
    secondaryStems: string[];
    tertiaryStems: string[];
    avoidStems: string[];
    principle: string;
    classicNote: string;
  };
  qiongtongStructure?: {
    mode: '独一用神' | '双用神·分势/四时配用' | '主次兼用';
    liangNote: string;
  };
  medicineAudit: TiaoHouStemAudit[];
  grade: '上格·调候得力' | '中上·主药可用' | '中平·藏而待透' | '偏弱·调候受制' | '欠缺·急需岁运调候';
  favorableStems: string[];
  unfavorableStems: string[];
  favorableElements: WuXingElement[];
  unfavorableElements: WuXingElement[];
  jinBuHuanDayun?: {
    source: string;
    sourceType: 'verbatim_modern_book';
    key: string;
    tiaoHouPreferStems: string[];
    tiaoHouAvoidStems: string[];
    favorableDayunBranches: string[];
    unfavorableDayunBranches: string[];
    structuralNote: string;
    currentDayunBranchHit?: {
      dayunBranch: string;
      alignment: '喜行地支' | '忌行地支' | '中性地支';
      note: string;
    };
    caveat: string;
  };
  timingAssessment: {
    available: boolean;
    summary: string;
    dayunEffect: string;
    liunianEffect: string;
  };
  classicalCitations: ClassicalCitation[];
  verifiedClaims: VerifiedClaim[];
  detailedSummary: string;
}

export interface RootDetail {
  pillar: PillarKey;
  pillarLabel: string;
  branch: string;
  stem: string;
  hiddenRole: string;
  strengthType: '本气禄旺根' | '长生正根' | '墓库根' | '中气根' | '余气根';
  weight: number;
  clashStatus: string;
  clashedBy: string[];
  effectiveWeight: number;
}

export interface WangShuaiResult {
  school: '旺衰平衡派（强弱派）';
  classics: string[];
  dayMaster: string;
  dayElement: WuXingElement;
  monthBranch: string;
  seasonalState: SeasonalState;
  threeGains: {
    deLing: { obtained: boolean; status: string; weight: number; detail: string };
    deDi: { obtained: boolean; rootCount: number; effectiveRootScore: number; roots: RootDetail[]; detail: string };
    deShi: { obtained: boolean; supportStems: string[]; drainStems: string[]; weight: number; detail: string };
  };
  quantitative: {
    wuxingScores: Record<WuXingElement, number>;
    wuxingProportions?: import('./FiveElementProportionCalculator').FiveElementProportionResult;
    selfScore: number;
    otherScore: number;
    totalScore: number;
    selfRatio: number;
    sameElementScore: number;
    resourceElementScore: number;
    outputElementScore: number;
    wealthElementScore: number;
    officerElementScore: number;
  };
  strengthLevel: '极旺（专旺候选）' | '身强' | '偏强' | '中和' | '偏弱' | '身弱' | '极弱（从格候选）';
  strengthSummary: string;
  strategy: '扶抑·抑旺' | '扶抑·扶弱' | '顺势·从旺' | '顺势·从弱' | '通关调和' | '平衡随运';
  hiddenArches?: Array<{
    pair: string;
    archedBranch: string;
    archedElement: WuXingElement;
    kind: '三合暗拱' | '三会暗夹';
    roleForDayMaster: string;
    note: string;
  }>;
  clarityAndTruth?: {
    clarity: '一清到底' | '澄浊求清' | '半浊半清' | '满盘浊气';
    note: string;
  };
  flowAndMediation: {
    status: '顺生流通' | '两行交战需通关' | '五行偏枯' | '基本平衡';
    dominantElements: WuXingElement[];
    missingElements: WuXingElement[];
    conflicts: Array<{ pair: string; mediator: WuXingElement; presentInChart: boolean; note: string }>;
    chains: string[];
  };
  fiveGodsRoles: {
    yongShen: WuXingElement[];
    xiShen: WuXingElement[];
    jiShen: WuXingElement[];
    chouShen: WuXingElement[];
    xianShen: WuXingElement[];
    tenGodPreference: { favorable: string[]; unfavorable: string[] };
  };
  timingAssessment: {
    available: boolean;
    summary: string;
    dayunEffect: string;
    liunianEffect: string;
  };
  classicalCitations: ClassicalCitation[];
  verifiedClaims: VerifiedClaim[];
  detailedSummary: string;
}

export interface SpecialPatternCandidate {
  name: string;
  category: '化气格' | '专旺格' | '从格' | '外格兼象';
  status: '成立' | '假成/条件成立' | '兼象';
  basis: string;
  favorableElements: WuXingElement[];
  unfavorableElements: WuXingElement[];
}

export interface MonthCommanderInfo {
  available: boolean;
  monthBranch: string;
  jieName: string | null;
  daysSinceJie: number | null;
  commanderStem: string | null;
  commanderElement: WuXingElement | null;
  commanderTenGod: string | null;
  phaseLabel: '余气司令' | '中气司令' | '本气司令' | null;
  transparentInStems: boolean;
  scheduleText: string;
  note: string;
}

export interface GeJuResult {
  school: '传统格局派（书房派／子平派）';
  classics: string[];
  monthBranch: string;
  monthHiddenStems: Array<{ stem: string; label: string; tenGod: string; transparent: boolean }>;
  monthCommander?: MonthCommanderInfo;
  primaryPattern: {
    name: string;
    subPattern?: string;
    tenGodCategory: string;
    source: string;
    direction: '顺用（吉神）' | '逆用（凶神）' | '月令非用・外取吉神顺用' | '月令非用・外取凶神逆用' | '月令无用・待透取用' | '特殊顺势';
    ruleBasis: string;
  };
  patternTransformation?: {
    triggered: boolean;
    groupLabel: string;
    fromTenGod: string;
    toTenGod: string;
    toElement: WuXingElement;
    quality: '变之而善' | '变之不善' | '变而不失本格';
    note: string;
  };
  positionAndOrderAudit?: string[];
  companionPatterns: string[];
  specialPatterns: SpecialPatternCandidate[];
  patternStatus: '成格清纯' | '成格有救应' | '成中有瑕' | '破格待救' | '杂格/未定';
  purityLevel: '上清' | '清纯' | '次清' | '混杂' | '破损';
  chengGeFactors: string[];
  poGeFactors: string[];
  jiuYingFactors: string[];
  xiangShen: {
    tenGods: string[];
    elements: WuXingElement[];
    explanation: string;
  };
  jiShen: {
    tenGods: string[];
    elements: WuXingElement[];
    explanation: string;
  };
  careerAndHierarchyNote: string;
  sanMingDayHour?: {
    source: string;
    chapter: string;
    sourceType: 'verbatim_classic';
    auxiliaryOnly: true;
    key: string;
    dayPillar: string;
    hourPillar: string;
    generalPoem: string;
    generalProse: string;
    dayPillarClause?: string;
    applicableConditions: string;
    exceptions: string[];
  };
  timingAssessment: {
    available: boolean;
    summary: string;
    dayunEffect: string;
    liunianEffect: string;
    subPatternLuckRule?: string;
    luckPatternChange?: string[];
  };
  classicalCitations: ClassicalCitation[];
  verifiedClaims: VerifiedClaim[];
  detailedSummary: string;
}

export interface WuXingFlowResult {
  nodes: Array<{ pillar: string; char: string; element: WuXingElement; tenGod: string }>;
  combinations: string[];
  generationChains: string[];
  clashesAndControls: string[];
  injuredNodes: Array<{ pillar: string; char: string; element: WuXingElement; tenGod: string; attackedBy: string }>;
  dayMasterUnderAttack: boolean;
  survivingElements: WuXingElement[];
  prescriptionElements: WuXingElement[];
  prescriptionNote: string;
}

export interface XinPaiWuXingResult {
  school: '现代新派／五行派';
  classics: string[];
  xinpai: {
    subSchool: '李涵辰新派（空亡论・反断论・百神论・内外环境论）';
    dayKongWang: string[];
    yearKongWang: string[];
    voidHits: string[];
    monthBranchVoid: boolean;
    strengthBasis: string;
    xinpaiStrength: '新派身旺' | '新派身弱' | '新派中和' | '新派从旺' | '新派从弱';
    strengthReversedFromTraditional: boolean;
    adjacentThreeChars: Array<{
      position: string;
      char: string;
      tenGod: string;
      element: WuXingElement;
      role: '用神' | '忌神' | '反断候选';
      isVoid: boolean;
      isFloating: boolean;
      reverseNote: string;
    }>;
    neiwaiEnvironment?: Array<{
      pillar: string;
      outerStem: string;
      innerBranch: string;
      leftOuter: string;
      leftInner: string;
      rightOuter: string;
      rightInner: string;
      interpretation: string;
    }>;
    liuyueRuleGuidance?: {
      available: boolean;
      targetYear: number | null;
      liunianPillar: string | null;
      stemStrongElements: WuXingElement[];
      stemWeakElements: WuXingElement[];
      peakMonthsHint: string;
      weakMonthsHint: string;
      ruleSummary: string;
    };
    baishenSubstitutions: Array<{
      missingRole: string;
      meaning: string;
      proxyPillar: string;
      proxyChar: string;
      proxyTenGod: string;
      rule: string;
    }>;
    realStemsInChart: string[];
    virtualStemsNotInChart: string[];
    favorableElements: WuXingElement[];
    unfavorableElements: WuXingElement[];
    notes: string[];
  };
  wuxingPai: {
    subSchool: '台湾现代五行派（干支分论・生克流转・病药开方）';
    natalStemFlow: WuXingFlowResult;
    natalBranchFlow: WuXingFlowResult;
    prescription: {
      stemMedicine: WuXingElement[];
      branchMedicine: WuXingElement[];
      combinedMedicine: WuXingElement[];
      avoidElements: WuXingElement[];
      riskAlerts: string[];
      summary: string;
    };
    timingFlow: {
      available: boolean;
      dayunStemFlow?: WuXingFlowResult;
      dayunBranchFlow?: WuXingFlowResult;
      liunianStemFlow?: WuXingFlowResult;
      liunianBranchFlow?: WuXingFlowResult;
      summary: string;
    };
  };
  favorableElements: WuXingElement[];
  unfavorableElements: WuXingElement[];
  classicalCitations: ClassicalCitation[];
  verifiedClaims: VerifiedClaim[];
  detailedSummary: string;
}

export interface SchoolVerdictItem {
  schoolKey: SchoolKey;
  schoolName: string;
  classics: string;
  bestFor: string;
  headline: string;
  favorableElements: WuXingElement[];
  unfavorableElements: WuXingElement[];
  keyTakeaways: string[];
  classicalCitations: ClassicalCitation[];
  verifiedClaims: VerifiedClaim[];
}

export interface MultiSchoolSynthesis {
  citationGuidance: string;
  groundingContract: GroundingContract;
  epistemicBoundaries: EpistemicBoundaries;
  blindCitations: ClassicalCitation[];
  blindVerifiedClaims: VerifiedClaim[];
  schoolVerdicts: SchoolVerdictItem[];
  elementConsensus: {
    votes: Record<WuXingElement, { favorableBy: string[]; unfavorableBy: string[]; netScore: number }>;
    consensusFavorable: WuXingElement[];
    consensusUnfavorable: WuXingElement[];
    disputedElements: Array<{
      element: WuXingElement;
      favorableSchools: string[];
      unfavorableSchools: string[];
      reconciliation: string;
    }>;
    priorityResolution: string;
  };
  applicationMatrix: {
    careerAndStatus: string;
    wealthAndBalance: string;
    smoothnessAndBenefactors: string;
    concreteEventsAndRelationships: string;
    practicalRiskAndPrescription: string;
  };
  timingConsensus: {
    available: boolean;
    targetYear: number | null;
    dayunPillar: string | null;
    liunianPillar: string | null;
    schoolSignals: Array<{ school: string; signal: string }>;
    dualTrackComparison?: {
      active: boolean;
      blindDayunPillar: string | null;
      traditionalDayunPillar: string | null;
      blindTrackSummary: string;
      traditionalTrackSummary: string;
      traditionalSchoolSignals: Array<{ school: string; signal: string }>;
      calibrationAdvice: string;
    };
    historicalCalibration?: {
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
    };
    dayunTimeline?: DaYunTimelineResult;
    overallAdvice: string;
  };
  executiveSummary: string;
}

export interface DaYunTimelineStep {
  stepIndex: number;
  pillar: string;
  startYear: number | null;
  endYear: number | null;
  blindRange?: string | null;
  traditionalStartDate?: string | null;
  traditionalEndDate?: string | null;
  traditionalRange?: string | null;
  startAge: number | null;
  endAge: number | null;
  stemTenGod: string;
  branchTenGod: string;
  isCurrent: boolean;
  isCurrentBlind?: boolean;
  isCurrentTraditional?: boolean;
  tiaohou: {
    alignment: '順助調候' | '半助半忌' | '逆犯調候' | '中性';
    jinBuHuanAlignment: '喜行大運支' | '忌行大運支' | '中性大運支' | null;
    note: string;
  };
  geju: {
    alignment: '助旺相神' | '成敗互見' | '觸犯忌神' | '中性過渡';
    triggers: string[];
    note: string;
  };
  wangshuai: {
    alignment: '干支皆喜用' | '蓋頭截腳（支喜干忌）' | '干喜支忌' | '干支皆忌仇' | '喜忌參半';
    note: string;
  };
  wuxingPai: {
    stemInjured: WuXingElement[];
    branchInjured: WuXingElement[];
    dayMasterUnderAttack: boolean;
    medicine: WuXingElement[];
    note: string;
  };
  netScore: number;
  tier: '上佳・多派共振' | '偏吉・順勢推進' | '平中求進・喜忌參半' | '承壓・宜守成調度';
  summary: string;
}

export interface DaYunTimelineResult {
  available: boolean;
  totalSteps: number;
  truncatedAtDeceasedYear: number | null;
  dualTrackNote?: string;
  bestSteps: string[];
  cautionSteps: string[];
  summary: string;
  steps: DaYunTimelineStep[];
}

export interface LiuYueMultiSchoolItem {
  index: number;
  pillar: string;
  heavenly_stem: string;
  earthly_branch: string;
  start_term: string;
  end_term: string;
  window_start: string;
  window_end: string;
  stem_ten_god: string;
  branch_ten_god: string;
  nayin: string;
  wuxingFlow: {
    stemInjured: WuXingElement[];
    branchInjured: WuXingElement[];
    dayMasterUnderAttack: boolean;
    medicine: WuXingElement[];
    note: string;
  };
  xinpaiRole: {
    category: '本旺居季（流年最強）' | '印比財旺月' | '官食衰月' | '沖太歲月（動盪轉折）';
    impact: string;
  };
  consensusHit: {
    favorableHits: WuXingElement[];
    unfavorableHits: WuXingElement[];
  };
  natalTriggers: string[];
  score: number;
  tier: '上佳・多派順助' | '偏吉・穩步推進' | '中性・平穩過渡' | '留意・受剋或沖動';
  advice: string;
}

export interface AnnualLiuYueScanResult {
  available: boolean;
  targetYear: number;
  liunianPillar: string;
  dayunPillar: string | null;
  dayMaster: string;
  hourUnknown: boolean;
  annualSummary: {
    favorableMonths: string[];
    cautionMonths: string[];
    dayMasterAttackMonths: string[];
    taiSuiClashMonth: string | null;
    summary: string;
  };
  months: LiuYueMultiSchoolItem[];
}

export interface MultiSchoolAnalysisResult {
  ok: true;
  engine_version: string;
  generated_at: string;
  timing_context: TimingContext;
  tiaohou: TiaoHouResult;
  geju: GeJuResult;
  wangshuai: WangShuaiResult;
  xinpai_wuxing: XinPaiWuXingResult;
  synthesis: MultiSchoolSynthesis;
}
