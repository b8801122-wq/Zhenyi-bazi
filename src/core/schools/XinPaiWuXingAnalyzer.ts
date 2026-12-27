import { buildXinPaiWuXingCitations } from './classics-citations';
import { buildXinPaiWuXingVerifiedClaims } from './evidence-builder';
import {
  BRANCH_CLASH_MAP,
  BRANCH_ELEMENT,
  BRANCH_HIDDEN_STEMS,
  CONTROLLED_BY,
  CONTROLS,
  GENERATED_BY,
  GENERATES,
  PILLAR_KEYS,
  STEMS,
  STEM_ELEMENT,
  STEM_YINYANG,
  branchesClash,
  branchesSixCombine,
  getActivePillarKeys,
  getTenGod,
  stemsCombine,
  unique,
} from './shared';
import type {
  PillarKey,
  SchoolPillarInfo,
  TimingContext,
  WangShuaiResult,
  WuXingElement,
  WuXingFlowResult,
  XinPaiWuXingResult,
} from './types';

const SUPPORT_TEN_GODS = new Set(['比肩', '劫财', '正印', '偏印']);

export interface FlowNodeInput {
  pillar: string;
  char: string;
  element: WuXingElement;
  tenGod: string;
  isDayMaster?: boolean;
}

/**
 * 台湾现代五行派核心流转引擎：
 * 干支分论 → 合先论合 → 连续相生 → 最终相克定位受克点 → 依受克点开通关/护卫药方。
 */
export function runWuXingFlow(
  nodes: FlowNodeInput[],
  mode: 'stem' | 'branch',
  dayElement: WuXingElement
): WuXingFlowResult {
  const combinations: string[] = [];
  const activeIndices = new Set<number>(nodes.map((_, i) => i));
  let dayMasterCombined = false;

  // Step 1: 合先论合（天干五合 / 地支六合；若日主参与天干五合，他干合走退场，日主受合牵制不主动生他干，仍保留检核日主受克）
  for (let i = 0; i < nodes.length; i++) {
    if (!activeIndices.has(i)) continue;
    for (let j = i + 1; j < nodes.length; j++) {
      if (!activeIndices.has(j)) continue;
      const a = nodes[i];
      const b = nodes[j];
      const combo = mode === 'stem' ? stemsCombine(a.char, b.char) : branchesSixCombine(a.char, b.char);
      if (combo) {
        const involvesDm = mode === 'stem' && (Boolean(a.isDayMaster) || Boolean(b.isDayMaster));
        if (involvesDm) {
          dayMasterCombined = true;
          combinations.push(
            `${a.pillar}${a.char}与${b.pillar}${b.char}构成${combo.label}（他干合走退场；日主受合牵制不主动生他干，仍保留检核日主受克）`
          );
        } else {
          combinations.push(`${a.pillar}${a.char}与${b.pillar}${b.char}构成${combo.label}（合绊退场）`);
        }
        if (!a.isDayMaster) activeIndices.delete(i);
        if (!b.isDayMaster) activeIndices.delete(j);
        break;
      }
    }
  }

  const remaining = nodes.filter((_, idx) => activeIndices.has(idx));
  // 日主受五合牵制时，不以其五行参与主动相生链或主动克他干，避免一面标合绊退场、一面仍算日主生他干的自相矛盾
  const activeFlowNodes = dayMasterCombined
    ? remaining.filter((n) => !n.isDayMaster)
    : remaining;

  const elemCount = new Map<WuXingElement, FlowNodeInput[]>();
  for (const n of activeFlowNodes) {
    const arr = elemCount.get(n.element) ?? [];
    arr.push(n);
    elemCount.set(n.element, arr);
  }
  const presentElements = [...elemCount.keys()];

  // Step 2: 连续相生链识别（仅以有效流通节点计算）
  const generationChains: string[] = [];
  const visitedChains = new Set<string>();
  for (const start of presentElements) {
    if (presentElements.includes(GENERATED_BY[start])) continue;
    const chain: WuXingElement[] = [start];
    let cur = start;
    while (presentElements.includes(GENERATES[cur]) && !chain.includes(GENERATES[cur])) {
      cur = GENERATES[cur];
      chain.push(cur);
    }
    if (chain.length >= 2) {
      const text = chain.join('生');
      if (!visitedChains.has(text)) {
        visitedChains.add(text);
        generationChains.push(text);
      }
    }
  }

  // Step 3: 最终相克判定（若 A 克 B，但局中存在 A→M→B 的通关五行 M，则以贪生忘克论通关；否则 B 受克）
  const clashesAndControls: string[] = [];
  const injuredNodes: WuXingFlowResult['injuredNodes'] = [];
  const injuredElements = new Set<WuXingElement>();

  // 地支额外记录六冲
  if (mode === 'branch') {
    for (let i = 0; i < remaining.length; i++) {
      for (let j = i + 1; j < remaining.length; j++) {
        if (branchesClash(remaining[i].char, remaining[j].char)) {
          clashesAndControls.push(
            `${remaining[i].pillar}${remaining[i].char}(${remaining[i].element})与${remaining[j].pillar}${remaining[j].char}(${remaining[j].element})相冲`
          );
        }
      }
    }
  }

  // 若日主因五合未在 activeFlowNodes 中，仍须检核剩余有效节点是否直接克日主（且无印星通关）
  const victimElemMap = new Map<WuXingElement, FlowNodeInput[]>(elemCount);
  if (dayMasterCombined && mode === 'stem') {
    const dmNode = remaining.find((n) => n.isDayMaster);
    if (dmNode) {
      const existing = victimElemMap.get(dmNode.element) ?? [];
      victimElemMap.set(dmNode.element, [...existing, dmNode]);
    }
  }

  for (const attackerEl of presentElements) {
    const victimEl = CONTROLS[attackerEl];
    if (!victimElemMap.has(victimEl)) continue;
    const mediatorEl = GENERATES[attackerEl]; // attackerEl生mediatorEl，mediatorEl生victimEl
    if (elemCount.has(mediatorEl)) {
      clashesAndControls.push(
        `${attackerEl}欲克${victimEl}，幸有「${mediatorEl}」通关（${attackerEl}生${mediatorEl}生${victimEl}），化克为生`
      );
      continue;
    }

    const attackers = elemCount.get(attackerEl)!;
    const victims = victimElemMap.get(victimEl)!;
    const attackerText = attackers.map((a) => `${a.pillar}${a.char}(${a.tenGod})`).join('、');
    clashesAndControls.push(
      `${attackerEl}直接克伤${victimEl}（攻方：${attackerText} → 受克：${victims.map((v) => `${v.pillar}${v.char}`).join('、')}）`
    );
    injuredElements.add(victimEl);
    for (const v of victims) {
      injuredNodes.push({
        pillar: v.pillar,
        char: v.char,
        element: v.element,
        tenGod: v.tenGod,
        attackedBy: attackerText,
      });
    }
  }

  const dayMasterUnderAttack =
    mode === 'stem'
      ? injuredNodes.some((n) => n.pillar === '日干' || n.tenGod === '日元')
      : injuredElements.has(dayElement);

  const survivingElements = presentElements.filter((el) => !injuredElements.has(el));

  // Step 4: 开药方（逐对拆列受克与通关药神；若触发天干「日主受克」，印星护身为绝对第一优先，严禁混入助旺攻身官杀之五行）
  const modeLabel = mode === 'stem' ? '天干' : '地支';
  let uniqueMedicine: WuXingElement[] = [];
  let prescriptionNote: string;

  if (injuredElements.size === 0) {
    prescriptionNote = `${modeLabel}流转顺畅无直接受克点，维持现有流通势能即可`;
  } else if (mode === 'stem' && dayMasterUnderAttack) {
    const dmAttacker = CONTROLLED_BY[dayElement]; // 攻身官杀五行
    const dmRescue = GENERATED_BY[dayElement]; // 护身印星五行（火生土、土生金）
    const harmfulBoost = GENERATED_BY[dmAttacker]; // 生助官杀攻身之五行（如火克金时之木）
    const otherMedPairs: Array<{ injuredEl: WuXingElement; attackerEl: WuXingElement; mediator: WuXingElement }> = [];
    for (const injuredEl of injuredElements) {
      if (injuredEl === dayElement) continue;
      const attackerEl = CONTROLLED_BY[injuredEl];
      otherMedPairs.push({ injuredEl, attackerEl, mediator: GENERATES[attackerEl] });
    }
    const safeOthers = otherMedPairs
      .map((p) => p.mediator)
      .filter((m) => m !== harmfulBoost && m !== dmAttacker);
    uniqueMedicine = unique([dmRescue, ...safeOthers]);

    const blockedPairs = otherMedPairs.filter((p) => p.mediator === harmfulBoost);
    const blockedHint = blockedPairs.length
      ? `；另虽见${blockedPairs.map((p) => `${p.attackerEl}克${p.injuredEl}`).join('、')}，惟日主受克期间严禁先补【${harmfulBoost}】以免生旺${dmAttacker}加重克身`
      : '';
    const dmOutput = GENERATES[dayElement]; // 食伤五行，五行铁则必克官杀（CONTROLS[GENERATES[x]] === CONTROLLED_BY[x]）
    const counterNodes = elemCount.get(dmOutput) ?? [];
    const counterAttackHint =
      counterNodes.length > 0
        ? `（并陈说明：原局天干同时见食伤【${dmOutput}：${counterNodes.map((n) => `${n.pillar}${n.char}(${n.tenGod})`).join('、')}】反制官杀【${dmAttacker}】，属传统十神「食伤制杀护身」与五行派「官杀直克日主」攻守并见之象，并非孤立无救；惟五行派仍以印星【${dmRescue}】通关化杀生身为最稳妥解方。）`
        : '';
    prescriptionNote =
      `⚠️ 天干触发「日主受克」（${dmAttacker}克日主${dayElement}），首取印星【${dmRescue}】通关护身（${dmAttacker}生${dmRescue}、${dmRescue}生${dayElement}）` +
      `${safeOthers.length ? `；次要受克另辅【${safeOthers.join('、')}】` : ''}${blockedHint}。${counterAttackHint}`;
  } else {
    const pairDetails: string[] = [];
    const meds: WuXingElement[] = [];
    for (const injuredEl of injuredElements) {
      const attackerEl = CONTROLLED_BY[injuredEl];
      const mediator = GENERATES[attackerEl];
      meds.push(mediator);
      pairDetails.push(`${attackerEl}克${injuredEl}→取【${mediator}】通关`);
    }
    uniqueMedicine = unique(meds);
    prescriptionNote = `${modeLabel}受克明细：${pairDetails.join('；')}；综合通关药神【${uniqueMedicine.join('、')}】化克为生${dayMasterUnderAttack ? '（⚠️ 涉及日主五行受克，优先以印星护卫）' : ''}`;
  }

  return {
    nodes: nodes.map(({ pillar, char, element, tenGod }) => ({ pillar, char, element, tenGod })),
    combinations,
    generationChains,
    clashesAndControls,
    injuredNodes,
    dayMasterUnderAttack,
    survivingElements,
    prescriptionElements: uniqueMedicine,
    prescriptionNote,
  };
}

export class XinPaiWuXingAnalyzer {
  analyze(
    pillars: Record<PillarKey, SchoolPillarInfo>,
    wangshuai: WangShuaiResult,
    timing: TimingContext
  ): XinPaiWuXingResult {
    const activeKeys = getActivePillarKeys(pillars);
    const hasHour = activeKeys.includes('hour');
    const nonDayKeys: PillarKey[] = activeKeys.filter((k) => k !== 'day');
    const dayStem = pillars.day.stem;
    const dayElement = pillars.day.stemElement;
    const supportElements: WuXingElement[] = [dayElement, GENERATED_BY[dayElement]];
    const drainElements: WuXingElement[] = [GENERATES[dayElement], CONTROLS[dayElement], CONTROLLED_BY[dayElement]];

    // ==================== Sub-engine A: 李涵辰新派 ====================
    // 新派铁则：空亡一律以「日柱旬空」查验（年柱空亡仅作资讯保留，不套用于日支反断）
    const dayKongWang = Array.from(pillars.day.kongWang || '');
    const yearKongWang = Array.from(pillars.year.kongWang || '');
    const dayVoidSet = new Set(dayKongWang);

    const voidHits: string[] = [];
    for (const key of activeKeys) {
      if (key === 'day') continue; // 日支永不落日柱旬空
      const zhi = pillars[key].branch;
      if (dayVoidSet.has(zhi)) voidHits.push(`${pillars[key].label}支${zhi}（落日空）`);
    }

    const monthBranchVoid = dayVoidSet.has(pillars.month.branch);
    const yearBranchVoid = dayVoidSet.has(pillars.year.branch);
    const hourBranchVoid = hasHour ? dayVoidSet.has(pillars.hour.branch) : false;
    const dayBranchVoid = false; // 依李涵辰新派只查日柱旬空，日支不因年空论反断

    const tradStrong = ['极旺（专旺候选）', '身强', '偏强'].includes(wangshuai.strengthLevel);
    const tradWeak = ['极弱（从格候选）', '身弱', '偏弱'].includes(wangshuai.strengthLevel);

    let xinpaiStrength: XinPaiWuXingResult['xinpai']['xinpaiStrength'];
    let strengthBasis: string;
    let strengthReversed = false;

    if (monthBranchVoid) {
      // 新派核心规则：月令空亡不决定旺衰，改以年支为主、结合日支与月时天干重算；
      // 若月令落日空后，全盘实神已无印比根气有力帮扶，则依新派法则定为「新派从弱」（反之无泄耗则「新派从旺」）
      const ySupport = SUPPORT_TEN_GODS.has(pillars.year.branchMainTenGod);
      const dSupport = SUPPORT_TEN_GODS.has(pillars.day.branchMainTenGod);
      const msSupport = SUPPORT_TEN_GODS.has(pillars.month.tenGod);
      const hsScore = hasHour
        ? (SUPPORT_TEN_GODS.has(pillars.hour.tenGod) ? 1 : -1) * (hourBranchVoid ? 0.5 : 1.0)
        : 0;
      const score =
        (ySupport ? 1 : -1) * (yearBranchVoid ? 1.1 : 2.2) +
        (dSupport ? 1 : -1) * 1.4 +
        (msSupport ? 0.6 : -0.6) +
        hsScore;

      const nonVoidBranches = activeKeys.filter((k) => k !== 'month' && !dayVoidSet.has(pillars[k].branch));
      const realSupportBranches = nonVoidBranches.filter((k) => SUPPORT_TEN_GODS.has(pillars[k].branchMainTenGod));
      const realDrainBranches = nonVoidBranches.filter((k) => !SUPPORT_TEN_GODS.has(pillars[k].branchMainTenGod));
      const realSupportStems = nonDayKeys.filter((k) => SUPPORT_TEN_GODS.has(pillars[k].tenGod));
      const realDrainStems = nonDayKeys.filter((k) => !SUPPORT_TEN_GODS.has(pillars[k].tenGod));

      const noRealSupport =
        realSupportBranches.length === 0 &&
        (realSupportStems.length === 0 ||
          (realSupportStems.length === 1 && realSupportStems.every((k) => dayVoidSet.has(pillars[k].branch))));
      const noRealDrain =
        realDrainBranches.length === 0 &&
        (realDrainStems.length === 0 ||
          (realDrainStems.length === 1 && realDrainStems.every((k) => dayVoidSet.has(pillars[k].branch))));

      if (noRealSupport && realDrainBranches.length >= 2 && score <= -3.0) {
        xinpaiStrength = '新派从弱';
        strengthReversed = tradWeak || tradStrong;
        strengthBasis = `月支${pillars.month.branch}落日空（${dayKongWang.join('')}空）：新派以月令空亡不决定旺衰，改由年支${pillars.year.branch}(${pillars.year.branchMainTenGod})主导重算，且余下实神干支全无印比有力生扶，依新派从格铁则定为「新派从弱」（以${drainElements.join('、')}为用神、${supportElements.join('、')}为忌神${tradWeak ? `，与传统「${wangshuai.strengthLevel}」用忌反转` : ''}）`;
      } else if (noRealDrain && realSupportBranches.length >= 2 && score >= 3.0) {
        xinpaiStrength = '新派从旺';
        strengthReversed = tradStrong || tradWeak;
        strengthBasis = `月支${pillars.month.branch}落日空（${dayKongWang.join('')}空）：新派以月令空亡不决定旺衰，改由年支${pillars.year.branch}(${pillars.year.branchMainTenGod})主导重算，且余下实神全为印比帮扶无有力克泄，依新派法则定为「新派从旺」`;
      } else {
        xinpaiStrength = score >= 0.8 ? '新派身旺' : score <= -0.8 ? '新派身弱' : '新派中和';
        strengthReversed =
          (tradStrong && xinpaiStrength === '新派身弱') ||
          (tradWeak && xinpaiStrength === '新派身旺');
        strengthBasis = `月支${pillars.month.branch}落日空（${dayKongWang.join('')}空）：新派以月令空亡不决定旺衰，改由年支${pillars.year.branch}(${pillars.year.branchMainTenGod})主导重算为「${xinpaiStrength}」${strengthReversed ? `（与传统「${wangshuai.strengthLevel}」发生旺衰反转）` : ''}`;
      }
    } else if (wangshuai.strengthLevel === '极旺（专旺候选）') {
      xinpaiStrength = '新派从旺';
      strengthBasis = `月令「${pillars.month.branch}」不落日空（实神有效）且印比极旺，新派定为「新派从旺」`;
    } else if (wangshuai.strengthLevel === '极弱（从格候选）') {
      xinpaiStrength = '新派从弱';
      strengthBasis = `月令「${pillars.month.branch}」不落日空（实神有效）且日主孤弱无依，新派定为「新派从弱」`;
    } else if (tradStrong) {
      xinpaiStrength = '新派身旺';
      strengthBasis = `月令「${pillars.month.branch}」不落日空（实神有效），沿月令权重定为「新派身旺」`;
    } else if (tradWeak) {
      xinpaiStrength = '新派身弱';
      strengthBasis = `月令「${pillars.month.branch}」不落日空（实神有效），沿月令权重定为「新派身弱」`;
    } else {
      xinpaiStrength = '新派中和';
      strengthBasis = `月令「${pillars.month.branch}」不落日空（实神有效）且强弱均衡，新派定为「新派中和」`;
    }

    const followStrong = xinpaiStrength === '新派从旺';
    const followWeak = xinpaiStrength === '新派从弱';
    const favSupport = xinpaiStrength === '新派身弱' || followStrong;
    const xinpaiFavElements = favSupport ? supportElements : drainElements;
    const xinpaiUnfavElements = favSupport ? drainElements : supportElements;

    // 紧贴三字（月干、日支、时干；六字模式仅核月干、日支）用忌与反断论检查
    const hasBranchRoot = (el: WuXingElement) =>
      activeKeys.some(
        (k) =>
          BRANCH_ELEMENT[pillars[k].branch] === el ||
          pillars[k].hiddenStems.some((h) => h.element === el)
      );

    const evaluateAdjacent = (
      position: string,
      char: string,
      tenGod: string,
      element: WuXingElement,
      isVoid: boolean,
      isFloating: boolean
    ) => {
      const isSupport = SUPPORT_TEN_GODS.has(tenGod);
      const nominalFav = favSupport ? isSupport : !isSupport;
      const baseRole: '用神' | '忌神' = nominalFav ? '用神' : '忌神';
      const triggerReverse = isVoid || isFloating;
      const role: '用神' | '忌神' | '反断候选' = triggerReverse ? '反断候选' : baseRole;
      const reasons: string[] = [];
      if (isVoid) reasons.push('坐空亡');
      if (isFloating) reasons.push('虚浮无根');
      const reverseNote = triggerReverse
        ? `原判紧贴${baseRole}，但因「${reasons.join('、')}」，依新派反断论易反转为${baseRole === '用神' ? '忌神作用' : '用神作用'}（岁运填实则还原）`
        : `根气或实位成立，稳定发挥紧贴「${baseRole}」效用`;
      return { position, char, tenGod, element, role, isVoid, isFloating, reverseNote };
    };

    const adjacentThreeChars = [
      evaluateAdjacent(
        '月干',
        pillars.month.stem,
        pillars.month.tenGod,
        pillars.month.stemElement,
        monthBranchVoid,
        !hasBranchRoot(pillars.month.stemElement)
      ),
      evaluateAdjacent(
        '日支',
        pillars.day.branch,
        pillars.day.branchMainTenGod,
        pillars.day.branchElement,
        dayBranchVoid,
        false
      ),
      ...(hasHour
        ? [
            evaluateAdjacent(
              '时干',
              pillars.hour.stem,
              pillars.hour.tenGod,
              pillars.hour.stemElement,
              hourBranchVoid,
              !hasBranchRoot(pillars.hour.stemElement)
            ),
          ]
        : []),
    ];

    // 百神论：原局天干未现之关键六亲十神，以坐下或偏正代位推演
    const visibleTenGodSet = new Set(nonDayKeys.map((k) => pillars[k].tenGod));
    const baishenTargets: Array<{ tenGod: string; meaning: string; fallbackPillar: PillarKey }> = [
      { tenGod: '偏财', meaning: '父亲／偏财运', fallbackPillar: 'year' },
      { tenGod: '正印', meaning: '母亲／学业靠山', fallbackPillar: 'month' },
      { tenGod: '正财', meaning: '男命妻星／稳定财源', fallbackPillar: 'day' },
      { tenGod: '正官', meaning: '女命夫星／正职事业', fallbackPillar: 'month' },
    ];
    const baishenSubstitutions: XinPaiWuXingResult['xinpai']['baishenSubstitutions'] = [];
    for (const target of baishenTargets) {
      if (!visibleTenGodSet.has(target.tenGod)) {
        const proxy = pillars[target.fallbackPillar];
        const proxyChar = target.fallbackPillar === 'day' ? proxy.branch : proxy.stem;
        const proxyTenGod = target.fallbackPillar === 'day' ? proxy.branchMainTenGod : proxy.tenGod;
        baishenSubstitutions.push({
          missingRole: target.tenGod,
          meaning: target.meaning,
          proxyPillar: proxy.label,
          proxyChar,
          proxyTenGod,
          rule: `原局天干不见「${target.tenGod}」，依新派百神论借看${proxy.label}${target.fallbackPillar === 'day' ? '支' : '干'}「${proxyChar}（${proxyTenGod}）」之用忌状态与受制情况以论${target.meaning}`,
        });
      }
    }

    const realStemsInChart = unique(activeKeys.map((k) => pillars[k].stem));
    const virtualStemsNotInChart = STEMS.filter((s) => !realStemsInChart.includes(s));

    const xinpaiNotes: string[] = [strengthBasis];
    if (!hasHour) xinpaiNotes.push('目前為時辰未知六字模式，時干／時支暫不列入空亡與反斷推演');
    if (voidHits.length) xinpaiNotes.push(`空亡落位：${voidHits.join('、')}`);
    else xinpaiNotes.push('已排地支皆未落日空，原局实神较稳');
    if (followWeak) xinpaiNotes.push('从弱格局忌见印比帮身，岁运逢财官食伤为佳');
    if (followStrong) xinpaiNotes.push('从旺格局顺势喜印比，忌见官杀逆势');

    // ==================== Sub-engine B: 台湾现代五行派 ====================
    const natalStemNodes: FlowNodeInput[] = [
      { pillar: '年干', char: pillars.year.stem, element: pillars.year.stemElement, tenGod: pillars.year.tenGod },
      { pillar: '月干', char: pillars.month.stem, element: pillars.month.stemElement, tenGod: pillars.month.tenGod },
      { pillar: '日干', char: pillars.day.stem, element: pillars.day.stemElement, tenGod: '日元', isDayMaster: true },
      ...(hasHour
        ? [{ pillar: '时干', char: pillars.hour.stem, element: pillars.hour.stemElement, tenGod: pillars.hour.tenGod }]
        : []),
    ];
    const natalBranchNodes: FlowNodeInput[] = activeKeys.map((k) => ({
      pillar: `${pillars[k].label}支`,
      char: pillars[k].branch,
      element: pillars[k].branchElement,
      tenGod: pillars[k].branchMainTenGod,
    }));

    const natalStemFlow = runWuXingFlow(natalStemNodes, 'stem', dayElement);
    const natalBranchFlow = runWuXingFlow(natalBranchNodes, 'branch', dayElement);

    const riskAlerts: string[] = [];
    if (natalStemFlow.dayMasterUnderAttack) {
      riskAlerts.push('⚠️ 本命天干出现「日主受克」（官杀直克日主且缺印通关），压力大、易焦虑，开方急取印星通关');
    }
    for (const inj of natalStemFlow.injuredNodes) {
      if (inj.pillar !== '日干') {
        riskAlerts.push(`天干${inj.pillar}${inj.char}（${inj.tenGod}·${inj.element}）受克于${inj.attackedBy}`);
      }
    }
    for (const inj of natalBranchFlow.injuredNodes) {
      riskAlerts.push(`地支${inj.pillar}${inj.char}（${inj.tenGod}·${inj.element}）受克于${inj.attackedBy}`);
    }

    const stemMedicine = natalStemFlow.prescriptionElements;
    const branchMedicine = natalBranchFlow.prescriptionElements;
    const combinedMedicine = unique([...stemMedicine, ...branchMedicine]);
    const avoidElements = unique([
      ...natalStemFlow.injuredNodes.map((n) => CONTROLLED_BY[n.element]),
      ...natalBranchFlow.injuredNodes.map((n) => CONTROLLED_BY[n.element]),
    ].filter((el) => !combinedMedicine.includes(el)));

    const prescriptionSummary = combinedMedicine.length
      ? `五行派开药方：天干治疗用神【${stemMedicine.join('、') || '无受克'}】、地支治疗用神【${branchMedicine.join('、') || '无受克'}】；综合通关药神【${combinedMedicine.join('、')}】，忌再加重【${avoidElements.join('、') || '无'}】以防扩大受克。`
      : '本命天干与地支皆无明显受克破损，流通状态良好，以大运流年介入后的动态合克为实战重心。';

    // 岁运动态合克推演（原局 + 大运 + 流年）
    let timingFlow: XinPaiWuXingResult['wuxingPai']['timingFlow'];
    if (timing.available && timing.dayunStem && timing.dayunBranch) {
      const dyStemNodes: FlowNodeInput[] = [
        ...natalStemNodes,
        {
          pillar: '大运干',
          char: timing.dayunStem,
          element: STEM_ELEMENT[timing.dayunStem],
          tenGod: getTenGod(dayStem, timing.dayunStem),
        },
      ];
      const dyBranchNodes: FlowNodeInput[] = [
        ...natalBranchNodes,
        {
          pillar: '大运支',
          char: timing.dayunBranch,
          element: BRANCH_ELEMENT[timing.dayunBranch],
          tenGod: getTenGod(dayStem, BRANCH_HIDDEN_STEMS[timing.dayunBranch]?.[0] ?? ''),
        },
      ];
      const dayunStemFlow = runWuXingFlow(dyStemNodes, 'stem', dayElement);
      const dayunBranchFlow = runWuXingFlow(dyBranchNodes, 'branch', dayElement);

      let liunianStemFlow: WuXingFlowResult | undefined;
      let liunianBranchFlow: WuXingFlowResult | undefined;
      const summaryParts: string[] = [
        `大运${timing.dayunPillar}介入：${dayunStemFlow.prescriptionNote}；${dayunBranchFlow.prescriptionNote}`,
      ];

      if (timing.liunianStem && timing.liunianBranch) {
        const lnStemNodes: FlowNodeInput[] = [
          ...dyStemNodes,
          {
            pillar: `${timing.targetYear ?? ''}流年干`,
            char: timing.liunianStem,
            element: STEM_ELEMENT[timing.liunianStem],
            tenGod: getTenGod(dayStem, timing.liunianStem),
          },
        ];
        const lnBranchNodes: FlowNodeInput[] = [
          ...dyBranchNodes,
          {
            pillar: `${timing.targetYear ?? ''}流年支`,
            char: timing.liunianBranch,
            element: BRANCH_ELEMENT[timing.liunianBranch],
            tenGod: getTenGod(dayStem, BRANCH_HIDDEN_STEMS[timing.liunianBranch]?.[0] ?? ''),
          },
        ];
        liunianStemFlow = runWuXingFlow(lnStemNodes, 'stem', dayElement);
        liunianBranchFlow = runWuXingFlow(lnBranchNodes, 'branch', dayElement);
        summaryParts.push(
          `${timing.targetYear ?? ''}流年${timing.liunianPillar}叠加：${liunianStemFlow.prescriptionNote}；${liunianBranchFlow.prescriptionNote}`
        );
      }

      timingFlow = {
        available: true,
        dayunStemFlow,
        dayunBranchFlow,
        liunianStemFlow,
        liunianBranchFlow,
        summary: summaryParts.join('。'),
      };
    } else {
      timingFlow = {
        available: false,
        summary: '未定位具体岁运，仅完成原局天干／地支五行生克流转与开方。',
      };
    }

    // 新派《内外环境论》：月柱与时柱六维内外左右环境分析
    const describePairPolarity = (a: string, b: string): string => {
      const same = STEM_YINYANG[a] === STEM_YINYANG[b];
      return same ? '同性作用力大' : '异性作用力较缓';
    };
    const neiwaiEnvironment: NonNullable<XinPaiWuXingResult['xinpai']['neiwaiEnvironment']> = [
      {
        pillar: '月柱（核心事务／正职与平台）',
        outerStem: `月干${pillars.month.stem}（${pillars.month.tenGod}·外环境：外在名位／形式状态）`,
        innerBranch: `月支${pillars.month.branch}（${pillars.month.branchMainTenGod}·内环境：实质质量／实权基础${monthBranchVoid ? '·坐空减力' : ''}）`,
        leftOuter: `年干${pillars.year.stem}（${pillars.year.tenGod}，${describePairPolarity(pillars.year.stem, pillars.month.stem)}）`,
        leftInner: `年支${pillars.year.branch}（${pillars.year.branchMainTenGod}）`,
        rightOuter: `日干${pillars.day.stem}（日元，${describePairPolarity(pillars.day.stem, pillars.month.stem)}）`,
        rightInner: `日支${pillars.day.branch}（${pillars.day.branchMainTenGod}）`,
        interpretation: `以月柱${pillars.month.ganzhi}论核心事业与平台：外看月干${pillars.month.stem}(${pillars.month.tenGod})受年干${pillars.year.stem}与日干${pillars.day.stem}之增减力；内看月支${pillars.month.branch}(${pillars.month.branchMainTenGod})受年支${pillars.year.branch}与日支${pillars.day.branch}之实权增减。`,
      },
      ...(hasHour
        ? [
            {
              pillar: '时柱（偏项事务／新事业与晚运）',
              outerStem: `时干${pillars.hour.stem}（${pillars.hour.tenGod}·外环境：外在表征／发展方向）`,
              innerBranch: `时支${pillars.hour.branch}（${pillars.hour.branchMainTenGod}·内环境：实际成果／后劲质量${hourBranchVoid ? '·坐空减力' : ''}）`,
              leftOuter: `日干${pillars.day.stem}（日元，${describePairPolarity(pillars.day.stem, pillars.hour.stem)}）`,
              leftInner: `日支${pillars.day.branch}（${pillars.day.branchMainTenGod}）`,
              rightOuter: `日干${pillars.day.stem}（时干左右环境均以日干为主）`,
              rightInner: `日支${pillars.day.branch}（时支左右环境均以日支为主）`,
              interpretation: `以时柱${pillars.hour.ganzhi}论副业、新赛道与中晚年成果：外环境看时干${pillars.hour.stem}(${pillars.hour.tenGod})，内环境看时支${pillars.hour.branch}(${pillars.hour.branchMainTenGod})，岁运同性生克引发应事最速。`,
            },
          ]
        : []),
    ];

    // 新派《断流月流日流时的技巧》：以年为本，印比财月为旺、官杀食伤冲月为衰
    const ELEMENT_PEAK_SEASON_MONTHS: Record<WuXingElement, string> = {
      木: '寅、卯、辰月（春季木旺）',
      火: '巳、午、未月（夏季火旺）',
      土: '辰、戌、丑、未月（四季土旺）',
      金: '申、酉、戌月（秋季金旺）',
      水: '亥、子、丑月（冬季水旺）',
    };
    let liuyueRuleGuidance: XinPaiWuXingResult['xinpai']['liuyueRuleGuidance'];
    if (timing.available && timing.liunianStem && timing.liunianBranch) {
      const lnStemEl = STEM_ELEMENT[timing.liunianStem];
      const lnBranchEl = BRANCH_ELEMENT[timing.liunianBranch];
      const stemStrongElements = unique([lnStemEl, GENERATED_BY[lnStemEl], CONTROLS[lnStemEl]]);
      const stemWeakElements = unique([CONTROLLED_BY[lnStemEl], GENERATES[lnStemEl]]);
      const clashBranch = BRANCH_CLASH_MAP[timing.liunianBranch] ?? '';
      const lnIsFav = xinpaiFavElements.includes(lnStemEl) || xinpaiFavElements.includes(lnBranchEl);
      liuyueRuleGuidance = {
        available: true,
        targetYear: timing.targetYear,
        liunianPillar: timing.liunianPillar,
        stemStrongElements,
        stemWeakElements,
        peakMonthsHint: `流年干${timing.liunianStem}(${lnStemEl})首选本旺居季【${ELEMENT_PEAK_SEASON_MONTHS[lnStemEl]}】，次选印比财五行（${stemStrongElements.join('、')}）且同性力大之流月`,
        weakMonthsHint: `逢官杀／食伤五行（${stemWeakElements.join('、')}）及冲太岁「${clashBranch}月」为流年干支转衰／变动之月`,
        ruleSummary: `依新派「断流月以年为本（印比财月为旺、官食冲月为衰，首选本旺居季、次选同性力大）」：${timing.targetYear ?? ''}年${timing.liunianPillar}整体偏${lnIsFav ? '喜用助力' : '忌神承压'}，${lnIsFav ? '在流年旺月应吉最显' : '须在流年旺月严防压力或变动应验，冲月留意突发波折'}。`,
      };
    } else {
      liuyueRuleGuidance = {
        available: false,
        targetYear: null,
        liunianPillar: null,
        stemStrongElements: [],
        stemWeakElements: [],
        peakMonthsHint: '未定位流年，暂不展开流月旺衰推演',
        weakMonthsHint: '未定位流年',
        ruleSummary: '断流月以年为本：年干支逢印、比、财月为旺，逢官、食、冲月为衰；首选本旺之居季，次选同性之力大。',
      };
    }

    const favorableElements = unique(
      combinedMedicine.length ? [...combinedMedicine, ...xinpaiFavElements] : xinpaiFavElements
    );
    const unfavorableElements = unique(
      (avoidElements.length ? avoidElements : xinpaiUnfavElements).filter((e) => !combinedMedicine.includes(e))
    );

    const xinpaiObj: XinPaiWuXingResult['xinpai'] = {
      subSchool: '李涵辰新派（空亡论・反断论・百神论・内外环境论）',
      dayKongWang,
      yearKongWang,
      voidHits,
      monthBranchVoid,
      strengthBasis,
      xinpaiStrength,
      strengthReversedFromTraditional: strengthReversed,
      adjacentThreeChars,
      neiwaiEnvironment,
      liuyueRuleGuidance,
      baishenSubstitutions,
      realStemsInChart,
      virtualStemsNotInChart,
      favorableElements: xinpaiFavElements,
      unfavorableElements: xinpaiUnfavElements,
      notes: xinpaiNotes,
    };

    const wuxingPaiObj: XinPaiWuXingResult['wuxingPai'] = {
      subSchool: '台湾现代五行派（干支分论・生克流转・病药开方）',
      natalStemFlow,
      natalBranchFlow,
      prescription: {
        stemMedicine,
        branchMedicine,
        combinedMedicine,
        avoidElements,
        riskAlerts,
        summary: prescriptionSummary,
      },
      timingFlow,
    };

    const classicalCitations = buildXinPaiWuXingCitations(xinpaiObj, wuxingPaiObj);
    return {
      school: '现代新派／五行派',
      classics: [
        '李涵辰新派八字（空亡论・反断论・百神论・内外环境论・断流月法）',
        '台湾现代五行派（干支分论・生克流转・病药开方）',
      ],
      xinpai: xinpaiObj,
      wuxingPai: wuxingPaiObj,
      favorableElements,
      unfavorableElements,
      classicalCitations,
      verifiedClaims: buildXinPaiWuXingVerifiedClaims(pillars, xinpaiObj, wuxingPaiObj, classicalCitations),
      detailedSummary: `【新派】${strengthBasis}；紧贴三字：${adjacentThreeChars.map((a) => `${a.position}${a.char}(${a.role})`).join('、')}。${liuyueRuleGuidance.available ? liuyueRuleGuidance.ruleSummary : ''}【五行派】${prescriptionSummary}`,
    };
  }
}
