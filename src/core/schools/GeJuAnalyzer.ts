import sanMingRaw from '../../data/sanming-dayhour.json';
import { buildGeJuCitations } from './classics-citations';
import { buildGeJuVerifiedClaims } from './evidence-builder';
import {
  BRANCH_ELEMENT,
  BRANCH_SANHE_GROUPS,
  BRANCH_SANHUI_GROUPS,
  CONTROLLED_BY,
  CONTROLS,
  GENERATED_BY,
  GENERATES,
  PILLAR_KEYS,
  STEM_ELEMENT,
  branchesClash,
  branchesSixCombine,
  branchesSixHarm,
  computeMonthCommander,
  getActivePillarKeys,
  getElementForTenGodGroup,
  getTenGod,
  getTenGodGroupForElement,
  stemsCombine,
  unique,
} from './shared';
import type {
  GeJuResult,
  PillarKey,
  SchoolPillarInfo,
  SpecialPatternCandidate,
  TimingContext,
  WangShuaiResult,
  WuXingElement,
} from './types';

const SPECIAL_ZHUANWANG_NAME: Record<WuXingElement, string> = {
  木: '曲直仁寿格',
  火: '炎上格',
  土: '稼穑格',
  金: '从革格',
  水: '润下格',
};

const ZAQI_BRANCHES = new Set(['辰', '戌', '丑', '未']);
const KUIGANG_PILLARS = new Set(['庚辰', '庚戌', '壬辰', '戊戌']);
const JINSHEN_HOURS = new Set(['乙丑', '己巳', '癸酉']);
const SHISHEN_QILU_MAP: Record<string, string> = {
  甲: '丙寅',
  乙: '丁卯',
  庚: '壬申',
  辛: '癸酉',
};
const YANG_REN_BRANCH: Record<string, string> = {
  甲: '卯',
  丙: '午',
  戊: '午',
  庚: '酉',
  壬: '子',
};

function tenGodToPatternName(tenGod: string, dayStem: string, monthBranch: string): {
  name: string;
  direction: GeJuResult['primaryPattern']['direction'];
} {
  switch (tenGod) {
    case '正官': return { name: '正官格', direction: '顺用（吉神）' };
    case '七杀': return { name: '七杀格（偏官格）', direction: '逆用（凶神）' };
    case '正财': return { name: '正财格', direction: '顺用（吉神）' };
    case '偏财': return { name: '偏财格', direction: '顺用（吉神）' };
    case '正印': return { name: '正印格', direction: '顺用（吉神）' };
    case '偏印': return { name: '偏印格（枭神格）', direction: '逆用（凶神）' };
    case '食神': return { name: '食神格', direction: '顺用（吉神）' };
    case '伤官': return { name: '伤官格', direction: '逆用（凶神）' };
    case '比肩': return { name: '建禄格', direction: '月令无用・待透取用' };
    case '劫财':
      return YANG_REN_BRANCH[dayStem] === monthBranch
        ? { name: '阳刃格', direction: '逆用（凶神）' }
        : { name: '月劫格', direction: '月令无用・待透取用' };
    default: return { name: '杂气格', direction: '顺用（吉神）' };
  }
}

export class GeJuAnalyzer {
  analyze(
    pillars: Record<PillarKey, SchoolPillarInfo>,
    wangshuai: WangShuaiResult,
    timing: TimingContext,
    chart?: any
  ): GeJuResult {
    const activeKeys = getActivePillarKeys(pillars);
    const hasHour = activeKeys.includes('hour');
    const nonDayKeys: PillarKey[] = activeKeys.filter((k) => k !== 'day');
    const nonMonthKeys: PillarKey[] = activeKeys.filter((k) => k !== 'month');
    const dayStem = pillars.day.stem;
    const dayElement = pillars.day.stemElement;
    const monthBranch = pillars.month.branch;
    const isZaQiMonth = ZAQI_BRANCHES.has(monthBranch);
    const otherStems = nonDayKeys.map((k) => pillars[k].stem);
    const allBranches = activeKeys.map((k) => pillars[k].branch);
    const monthCommander = computeMonthCommander(chart, pillars);

    // 统计透干十神与地支本气十神
    const visibleTenGods = nonDayKeys.map((k) => pillars[k].tenGod);
    const allTenGods = [
      ...visibleTenGods,
      ...activeKeys.map((k) => pillars[k].branchMainTenGod),
    ];
    const hasVisible = (...gods: string[]) => visibleTenGods.some((g) => gods.includes(g));
    const hasAny = (...gods: string[]) => allTenGods.some((g) => gods.includes(g));

    // 1. 月令藏干透干分析（《子平真诠》取格正法，含辰戌丑未杂气辨识与人元司令分野）
    const monthHiddenStems = pillars.month.hiddenStems.map((h) => ({
      stem: h.stem,
      label: h.label,
      tenGod: h.shi_shen,
      transparent: otherStems.includes(h.stem),
    }));

    const mainHidden = monthHiddenStems[0];
    const transparentEntries = monthHiddenStems.filter((h) => h.transparent);
    const companionPatterns: string[] = [];
    const purityFlaws: string[] = [];

    let ordinaryBaseName: string;
    let ordinaryName: string;
    let ordinaryTenGod: string;
    let ordinaryDirection: GeJuResult['primaryPattern']['direction'];
    let ordinarySource: string;
    let ordinaryBasis: string;

    const withZaQiPrefix = (baseName: string, isBiJiePattern: boolean): string => {
      if (!isZaQiMonth || isBiJiePattern || baseName.startsWith('杂气')) return baseName;
      return `杂气${baseName}`;
    };

    const patternTransparentEntries = transparentEntries.filter(
      (t) => t.tenGod !== '比肩' && t.tenGod !== '劫财'
    );
    const leakedBiJieEntries = transparentEntries.filter(
      (t) => t.tenGod === '比肩' || t.tenGod === '劫财'
    );

    const PATTERN_PRIORITY: Record<string, number> = {
      正官: 1,
      七杀: 2,
      正财: 3,
      偏财: 3,
      正印: 4,
      偏印: 4,
      食神: 5,
      伤官: 6,
    };

    const pickBestTransparent = (entries: typeof patternTransparentEntries) => {
      if (entries.length <= 1) return entries[0];
      const otherBranches = nonMonthKeys.map((k) => pillars[k].branch);
      return [...entries].sort((a, b) => {
        // 1) 司令真神透出最优先
        const aCmd = monthCommander.available && monthCommander.commanderStem === a.stem ? 0 : 1;
        const bCmd = monthCommander.available && monthCommander.commanderStem === b.stem ? 0 : 1;
        if (aCmd !== bCmd) return aCmd - bCmd;
        // 2) 透干兼有地支同类会支得根次之（如乙正官坐卯会未）
        const aRoot = otherBranches.some((br) => BRANCH_ELEMENT[br] === STEM_ELEMENT[a.stem]) ? 0 : 1;
        const bRoot = otherBranches.some((br) => BRANCH_ELEMENT[br] === STEM_ELEMENT[b.stem]) ? 0 : 1;
        if (aRoot !== bRoot) return aRoot - bRoot;
        // 3) 《子平真诠》官杀财印食伤立格序位
        return (PATTERN_PRIORITY[a.tenGod] ?? 9) - (PATTERN_PRIORITY[b.tenGod] ?? 9);
      })[0];
    };

    // 1a. 非杂气月本气为比劫（建禄／阳刃／月劫），或杂气月本气比劫且无任何财官印食伤透干
    if (
      mainHidden &&
      (mainHidden.tenGod === '比肩' || mainHidden.tenGod === '劫财') &&
      (!isZaQiMonth || patternTransparentEntries.length === 0)
    ) {
      const mapped = tenGodToPatternName(mainHidden.tenGod, dayStem, monthBranch);
      ordinaryBaseName = mapped.name;
      ordinaryName = mapped.name;
      ordinaryTenGod = mainHidden.tenGod;
      ordinaryDirection = mapped.direction;
      ordinarySource = isZaQiMonth ? '杂气月令比劫立格' : '月令比劫立格';
      ordinaryBasis = `月支${monthBranch}本气${mainHidden.stem}为日主${mainHidden.tenGod}，依《子平真诠》立「${mapped.name}」，重在透出财官食伤以取用`;
      for (const t of transparentEntries) {
        if (t.tenGod !== '比肩' && t.tenGod !== '劫财') {
          companionPatterns.push(`兼透${t.tenGod}（${t.stem}）`);
        }
      }
    } else if (mainHidden?.transparent && mainHidden.tenGod !== '比肩' && mainHidden.tenGod !== '劫财') {
      const mapped = tenGodToPatternName(mainHidden.tenGod, dayStem, monthBranch);
      ordinaryBaseName = mapped.name;
      ordinaryName = withZaQiPrefix(mapped.name, false);
      ordinaryTenGod = mainHidden.tenGod;
      ordinaryDirection = mapped.direction;
      ordinarySource = isZaQiMonth ? '杂气月令本气透干' : '月令本气透干';
      ordinaryBasis = `月支${monthBranch}${isZaQiMonth ? '（杂气四墓库）' : ''}本气${mainHidden.stem}(${mainHidden.tenGod})清透于天干，立「${ordinaryName}」`;
      for (const t of patternTransparentEntries) {
        if (t.tenGod !== mainHidden.tenGod) {
          companionPatterns.push(`兼格：${tenGodToPatternName(t.tenGod, dayStem, monthBranch).name}`);
        }
      }
    } else if (!isZaQiMonth && mainHidden && mainHidden.tenGod === '正官') {
      // 《子平真诠》正法：非杂气月本气为正官（如乙生申月庚官、己生寅月甲官、丁生亥月壬官），虽不透干仍以本气立正官格，中余气透出之财印作相神
      const mapped = tenGodToPatternName('正官', dayStem, monthBranch);
      ordinaryBaseName = mapped.name;
      ordinaryName = mapped.name;
      ordinaryTenGod = '正官';
      ordinaryDirection = mapped.direction;
      ordinarySource = '月令本气正官当令';
      const supportText = patternTransparentEntries.map((t) => `${t.stem}(${t.tenGod})`).join('、');
      ordinaryBasis = `月支${monthBranch}本气${mainHidden.stem}(正官)当令，依《子平真诠》月令本气正官不透亦专立「正官格」${supportText ? `，月令透出之${supportText}作相神配用` : ''}`;
      for (const t of patternTransparentEntries) {
        companionPatterns.push(`兼透相神：${t.stem}(${t.tenGod})`);
      }
    } else if (patternTransparentEntries.length > 0) {
      const nonBiJie = pickBestTransparent(patternTransparentEntries);
      const mapped = tenGodToPatternName(nonBiJie.tenGod, dayStem, monthBranch);
      ordinaryBaseName = mapped.name;
      ordinaryName = withZaQiPrefix(mapped.name, false);
      ordinaryTenGod = nonBiJie.tenGod;
      ordinaryDirection = mapped.direction;
      ordinarySource = isZaQiMonth ? `杂气月令${nonBiJie.label}透干` : `月令${nonBiJie.label}透干`;
      ordinaryBasis = `月支${monthBranch}${isZaQiMonth ? '（杂气四墓库）' : ''}本气${mainHidden?.tenGod === '比肩' || mainHidden?.tenGod === '劫财' ? '为比劫不立正格，' : '未透，'}由${nonBiJie.label}${nonBiJie.stem}(${nonBiJie.tenGod})透干清显，依《子平真诠》立「${ordinaryName}」`;
      if (mainHidden && mainHidden.tenGod !== '比肩' && mainHidden.tenGod !== '劫财') {
        companionPatterns.push(`月令本气潜在：${tenGodToPatternName(mainHidden.tenGod, dayStem, monthBranch).name}`);
      }
      if (!isZaQiMonth) {
        purityFlaws.push(`月令本气未透而借${nonBiJie.label}立格，气势不如本气清透专一`);
      }
    } else {
      const fallbackGod = mainHidden?.tenGod ?? pillars.month.branchMainTenGod;
      const mapped = tenGodToPatternName(fallbackGod, dayStem, monthBranch);
      ordinaryBaseName = mapped.name;
      ordinaryName = withZaQiPrefix(mapped.name, false);
      ordinaryTenGod = fallbackGod;
      ordinaryDirection = mapped.direction;
      ordinarySource = isZaQiMonth ? '杂气月令本气藏而不透' : '月令本气藏而不透';
      ordinaryBasis = isZaQiMonth
        ? `月支${monthBranch}属四墓库杂气，${leakedBiJieEntries.length > 0 ? '虽透比劫但不作建禄／月劫格论，' : '所藏干皆未透出天干；'}《子平真诠》严格以透干会支为正，此局依后世通融之法径以月支本气${mainHidden?.stem ?? ''}(${fallbackGod})立「${ordinaryName}」`
        : `月支${monthBranch}${leakedBiJieEntries.length > 0 ? '虽透比劫但不作建禄／月劫格论，' : '所藏皆未透干，'}依《子平真诠》径以月支本气${mainHidden?.stem ?? ''}(${fallbackGod})立「${ordinaryName}」`;
      if (isZaQiMonth) {
        purityFlaws.push(`月令${monthBranch}为四墓库杂气且藏干皆未透出天干（后世通融径取本气立格），格神气杂未显清透`);
      }
    }

    // 1b. 月令会合用神变化（《子平真诠·论用神变化》＋《子平正宗》三合/三会变格法则）
    let patternTransformation: GeJuResult['patternTransformation'];
    const monthElBase = BRANCH_ELEMENT[monthBranch];
    const allComboGroups = [...BRANCH_SANHE_GROUPS, ...BRANCH_SANHUI_GROUPS];
    const matchedMonthGroup = allComboGroups.find(
      (g) =>
        g.branches.includes(monthBranch) &&
        g.result !== monthElBase &&
        g.branches.every((b) => allBranches.includes(b))
    );
    if (matchedMonthGroup) {
      const toElement = matchedMonthGroup.result;
      const transparentOfTarget = nonDayKeys
        .map((k) => pillars[k])
        .find((p) => p.stemElement === toElement);
      const toTenGod = transparentOfTarget
        ? transparentOfTarget.tenGod
        : getTenGodGroupForElement(dayElement, toElement);
      const isGoodTenGod = ['正官', '正财', '偏财', '正印', '食神', '财星', '印枭'].includes(toTenGod);
      const isBadFrom = ['伤官', '劫财', '比肩', '七杀', '偏印'].includes(ordinaryTenGod);
      const quality: NonNullable<GeJuResult['patternTransformation']>['quality'] = mainHidden?.transparent
        ? '变而不失本格'
        : isBadFrom && isGoodTenGod
          ? '变之而善'
          : !isGoodTenGod
            ? '变之不善'
            : '变之而善';
      patternTransformation = {
        triggered: true,
        groupLabel: matchedMonthGroup.label,
        fromTenGod: ordinaryTenGod,
        toTenGod,
        toElement,
        quality,
        note: `原局地支全见「${matchedMonthGroup.label}」引动月令${monthBranch}化气为${toElement}（${toTenGod}），依《子平真诠·论用神变化》属「${quality}」${transparentOfTarget ? `且天干透${transparentOfTarget.stem}(${transparentOfTarget.tenGod})清引` : ''}`,
      };
      companionPatterns.push(`会局变格：${matchedMonthGroup.label}化${toTenGod}`);
    }

    // 2. 特殊格与外格检核（化气、专旺、从格、魁罡、金神、食神骑禄）
    const specialPatterns: SpecialPatternCandidate[] = [];

    // 2a. 五合化气格
    const adjCombineKeys: PillarKey[] = hasHour ? ['month', 'hour'] : ['month'];
    for (const adjKey of adjCombineKeys) {
      const combo = stemsCombine(dayStem, pillars[adjKey].stem);
      if (combo) {
        const monthEl = BRANCH_ELEMENT[monthBranch];
        const monthSupports = monthEl === combo.result || GENERATES[monthEl] === combo.result;
        const noCrusher = !otherStems.some((s) => STEM_ELEMENT[s] === CONTROLLED_BY[combo.result]);
        if (monthSupports) {
          specialPatterns.push({
            name: `化${combo.result}格（${combo.label}）`,
            category: '化气格',
            status: noCrusher ? '成立' : '假成/条件成立',
            basis: `日干${dayStem}与${pillars[adjKey].label}干${pillars[adjKey].stem}贴合构成${combo.label}，月令${monthBranch}(${monthEl})助化${noCrusher ? '且无克化之神' : '但原局尚见克化之字，作假化论'}`,
            favorableElements: [combo.result, GENERATED_BY[combo.result], GENERATES[combo.result]],
            unfavorableElements: [CONTROLLED_BY[combo.result]],
          });
        }
      }
    }

    // 2b. 专旺格
    const hasSanHuiSelf = BRANCH_SANHUI_GROUPS.some(
      (g) => g.result === dayElement && g.branches.every((b) => allBranches.includes(b))
    );
    const hasSanHeSelf = BRANCH_SANHE_GROUPS.some(
      (g) => g.result === dayElement && g.branches.every((b) => allBranches.includes(b))
    );
    if (
      wangshuai.strengthLevel === '极旺（专旺候选）' ||
      (wangshuai.quantitative.selfRatio >= 0.76 && (hasSanHuiSelf || hasSanHeSelf))
    ) {
      const noOfficer = wangshuai.quantitative.officerElementScore < 0.5;
      specialPatterns.push({
        name: SPECIAL_ZHUANWANG_NAME[dayElement],
        category: '专旺格',
        status: noOfficer ? '成立' : '假成/条件成立',
        basis: `日主${dayElement}气势专旺（自党占比 ${(wangshuai.quantitative.selfRatio * 100).toFixed(1)}%${hasSanHuiSelf ? '、成三会方局' : hasSanHeSelf ? '、成三合局' : ''}），${noOfficer ? '无官杀逆破' : '略见官杀杂气作假专旺论'}`,
        favorableElements: [dayElement, GENERATED_BY[dayElement], GENERATES[dayElement]],
        unfavorableElements: [CONTROLLED_BY[dayElement]],
      });
    }

    // 2c. 从格（通用护栏：凡地支印星本气支 ≥ 2 柱或天干透印生身，绝不立从弱；从儿格尤忌印绶，凡见印星本气支或透印绝不立从儿格）
    const resourceElement = GENERATED_BY[dayElement];
    const resourceMainBranchCount = activeKeys.filter((k) => pillars[k].branchElement === resourceElement).length;
    const hasVisibleResourceStem = hasVisible('正印', '偏印');
    if (
      wangshuai.strengthLevel === '极弱（从格候选）' &&
      resourceMainBranchCount < 2 &&
      !hasVisibleResourceStem
    ) {
      const q = wangshuai.quantitative;
      let congName = '从势格';
      let favs: WuXingElement[] = [GENERATES[dayElement], CONTROLS[dayElement], CONTROLLED_BY[dayElement]];
      if (q.wealthElementScore >= q.officerElementScore * 1.25 && q.wealthElementScore >= q.outputElementScore * 1.25) {
        congName = '从财格';
        favs = [CONTROLS[dayElement], GENERATES[dayElement]];
      } else if (q.officerElementScore >= q.wealthElementScore * 1.25 && q.officerElementScore >= q.outputElementScore * 1.25) {
        congName = '从杀格（从官格）';
        favs = [CONTROLLED_BY[dayElement], CONTROLS[dayElement]];
      } else if (
        resourceMainBranchCount === 0 &&
        q.outputElementScore >= q.wealthElementScore * 1.25 &&
        q.outputElementScore >= q.officerElementScore * 1.25
      ) {
        // 《千里命稿·从儿格》：日主衰弱、无印生身、伤食当旺方立从儿格，最忌印绶克制伤食
        congName = '从儿格';
        favs = [GENERATES[dayElement], CONTROLS[dayElement]];
      }
      specialPatterns.push({
        name: congName,
        category: '从格',
        status: wangshuai.threeGains.deDi.rootCount === 0 && resourceMainBranchCount === 0 ? '成立' : '假成/条件成立',
        basis: `日主失令无强根且无印星结党护身（自党占比 ${(q.selfRatio * 100).toFixed(1)}%），弃命顺从全局旺势立「${congName}」`,
        favorableElements: favs,
        unfavorableElements: [dayElement, GENERATED_BY[dayElement]],
      });
    }

    // 2d. 外格兼象（魁罡格、金神格、食神骑禄）
    if (KUIGANG_PILLARS.has(pillars.day.ganzhi)) {
      specialPatterns.push({
        name: '魁罡格',
        category: '外格兼象',
        status: '兼象',
        basis: `日柱为「${pillars.day.ganzhi}」临魁罡，主性格刚毅果决、不畏权势，喜身旺与食伤制杀，忌财官杂乱与刑冲`,
        favorableElements: [dayElement, GENERATED_BY[dayElement]],
        unfavorableElements: [CONTROLS[dayElement]],
      });
    }
    if (hasHour && JINSHEN_HOURS.has(pillars.hour.ganzhi) && (dayStem === '甲' || dayStem === '己')) {
      specialPatterns.push({
        name: '金神格',
        category: '外格兼象',
        status: hasAny('正官', '七杀', '食神', '伤官') && (allBranches.includes('巳') || allBranches.includes('午') || otherStems.includes('丙') || otherStems.includes('丁')) ? '成立' : '兼象',
        basis: `${dayStem}日生于${pillars.hour.ganzhi}时犯金神，须行火乡或原局有丙丁火制伏方发大贵`,
        favorableElements: ['火', '木'],
        unfavorableElements: ['水'],
      });
    }
    const qiluTarget = SHISHEN_QILU_MAP[dayStem];
    if (qiluTarget) {
      const qiluPillar = nonDayKeys
        .map((k) => pillars[k])
        .find((p) => p.ganzhi === qiluTarget);
      if (qiluPillar) {
        const qiluClashed = activeKeys.some(
          (k) => k !== qiluPillar.key && branchesClash(qiluPillar.branch, pillars[k].branch)
        );
        const hasXiao = hasVisible('偏印');
        specialPatterns.push({
          name: '食神骑禄',
          category: '外格兼象',
          status: !qiluClashed && !hasXiao ? '成立' : '兼象',
          basis: `${dayStem}日见${qiluPillar.label}「${qiluTarget}」构成食神骑禄（甲丙寅／乙丁卯／庚壬申／辛癸酉四干独具），主衣食福禄丰厚；${qiluClashed ? '惜禄支逢冲破象' : hasXiao ? '须防偏印夺食' : '无冲无枭，贵秀可期'}`,
          favorableElements: [GENERATES[dayElement], CONTROLS[dayElement]],
          unfavorableElements: [GENERATED_BY[dayElement]],
        });
      }
    }

    // 3. 格局成败、破格与救应分析（《子平真诠》与《子平正宗》严格审格体系）
    const primarySpecial = specialPatterns.find((s) => s.category !== '外格兼象' && s.status === '成立');
    const finalPattern: GeJuResult['primaryPattern'] = primarySpecial
      ? {
          name: primarySpecial.name,
          tenGodCategory: primarySpecial.category,
          source: `${primarySpecial.category}条件成立`,
          direction: '特殊顺势' as const,
          ruleBasis: `${primarySpecial.basis}（普通月令参考：${ordinaryName}）`,
        }
      : {
          name: ordinaryName,
          tenGodCategory: ordinaryTenGod,
          source: ordinarySource,
          direction: ordinaryDirection,
          ruleBasis: ordinaryBasis,
        };

    const chengGeFactors: string[] = [];
    const poGeFactors: string[] = [];
    const jiuYingFactors: string[] = [];
    let xiangTenGods: string[] = [];
    let xiangElements: WuXingElement[] = [];
    let jiTenGods: string[] = [];
    let jiElements: WuXingElement[] = [];
    let xiangExplanation = '';
    let jiExplanation = '';

    const elOf = (g: '比劫' | '印枭' | '食伤' | '财星' | '官杀') => getElementForTenGodGroup(dayElement, g);
    const isStrongChart = ['极旺（专旺候选）', '身强', '偏强'].includes(wangshuai.strengthLevel);

    if (primarySpecial) {
      chengGeFactors.push(`${primarySpecial.name}气势纯一，顺势取用格局层次高`);
      xiangElements = primarySpecial.favorableElements;
      jiElements = primarySpecial.unfavorableElements;
      xiangTenGods = ['顺势相神'];
      jiTenGods = ['逆势破格之神'];
      xiangExplanation = `特殊格局顺其旺势，以「${xiangElements.join('、')}」护格成象`;
      jiExplanation = `最忌「${jiElements.join('、')}」逆势犯旺破格`;
    } else {
      switch (ordinaryTenGod) {
        case '正官': {
          xiangTenGods = ['正财', '偏财', '正印'];
          xiangElements = unique([elOf('财星'), elOf('印枭')]);
          jiTenGods = ['伤官', '七杀'];
          jiElements = unique([elOf('食伤')]);
          xiangExplanation = '正官为吉神宜顺用：喜财星生官、印星护官，形成财官印相生';
          jiExplanation = '最忌伤官见官、官杀混杂、食神合官、比劫分福及刑冲破害月官';
          if (hasVisible('正财', '偏财')) chengGeFactors.push('财星透干生官，官星有源（财官双美）');
          if (hasVisible('正印', '偏印')) chengGeFactors.push('印星透干护官，官印相生清贵');
          if (hasVisible('伤官')) {
            poGeFactors.push('原局透伤官见官，有破正官格之虞');
            if (hasAny('正印', '偏印')) jiuYingFactors.push('原局有印星制伤护官（伤官佩印救应）');
            else if (hasAny('正财', '偏财')) jiuYingFactors.push('原局有财星通关化伤生官（以财救应）');
          }
          if (hasVisible('七杀')) {
            poGeFactors.push('官杀并透混杂，格局清纯度下降');
            if (hasAny('食神', '伤官') || hasAny('比肩', '劫财')) {
              jiuYingFactors.push('局中有食伤或合杀之字，具备去杀留官取清条件');
            }
          }
          // 《子平正宗》正官格九怕补审：食神合官、比劫合官分福、地支六害穿官
          const visibleOfficials = nonDayKeys
            .map((k) => pillars[k])
            .filter((p) => p.tenGod === '正官');
          for (const off of visibleOfficials) {
            for (const otherK of nonDayKeys) {
              if (otherK === off.key) continue;
              const otherP = pillars[otherK];
              const combo = stemsCombine(off.stem, otherP.stem);
              if (combo && otherP.tenGod === '食神') {
                poGeFactors.push(`正官格见${otherP.label}干${otherP.stem}(食神)与${off.label}干${off.stem}(正官)${combo.label}，属「食神合官」减贵破格`);
              } else if (combo && (otherP.tenGod === '比肩' || otherP.tenGod === '劫财')) {
                poGeFactors.push(`正官格见${otherP.label}干${otherP.stem}(${otherP.tenGod})与${off.label}干${off.stem}(正官)${combo.label}，属「比劫合官分福」`);
              }
            }
          }
          const monthHarmPairs = nonMonthKeys
            .map((k) => ({ p: pillars[k], harm: branchesSixHarm(monthBranch, pillars[k].branch) }))
            .filter((x) => Boolean(x.harm));
          if (monthHarmPairs.length > 0) {
            poGeFactors.push(
              `正官月令逢地支相害（${monthHarmPairs.map((x) => `${x.p.label}支${x.p.branch}与月令${monthBranch}${x.harm}`).join('、')}），依《子平正宗》穿克月官损贵气`
            );
          }
          break;
        }
        case '七杀': {
          xiangTenGods = ['食神', '正印', '偏印'];
          xiangElements = unique([elOf('食伤'), elOf('印枭')]);
          jiTenGods = ['正财', '偏财'];
          jiElements = unique([elOf('财星')]);
          xiangExplanation = '七杀为凶神宜逆用：最喜食神制杀（以武建功）或印星化杀（杀印相生）';
          jiExplanation = '忌财星党杀攻身、亦忌制化并用互相打架（枭神夺食）';
          if (hasAny('食神')) chengGeFactors.push('局见食神制杀，煞有制伏可掌权柄');
          if (hasAny('正印', '偏印')) chengGeFactors.push('局见印星化杀生身，构成杀印相生');
          if (hasVisible('食神') && hasVisible('偏印')) {
            poGeFactors.push('食神制杀兼见偏印透干，防枭神夺食破制');
            if (hasAny('正财', '偏财')) jiuYingFactors.push('局中有财星制枭护食');
          }
          if (!hasAny('食神', '伤官', '正印', '偏印')) {
            poGeFactors.push('七杀无食伤制伏亦无印星化泄，凶神无制易压力过重');
          }
          if (hasVisible('正财', '偏财') && !hasAny('正印', '比肩')) {
            poGeFactors.push('财星透干党杀，加重七杀攻身之势');
          }
          break;
        }
        case '正财':
        case '偏财': {
          xiangTenGods = ['食神', '伤官', '正官'];
          xiangElements = unique([elOf('食伤'), elOf('官杀')]);
          jiTenGods = ['比肩', '劫财'];
          jiElements = unique([elOf('比劫')]);
          xiangExplanation = '财星为吉神宜顺用：喜食伤生财（源远流长）、官星护财（制劫卫财），身弱须印比助身任财';
          jiExplanation = '最忌比劫无制夺财，亦忌七杀泄财攻身';
          if (hasAny('食神', '伤官')) chengGeFactors.push('食伤生财，财源不绝');
          if (hasAny('正官')) chengGeFactors.push('正官护财，财官相生且能制比劫');
          if (hasVisible('比肩', '劫财')) {
            poGeFactors.push('天干透比劫，有分财夺财之象');
            if (hasAny('正官', '七杀')) jiuYingFactors.push('局中有官杀制伏比劫护财');
            else if (hasAny('食神', '伤官')) jiuYingFactors.push('局中有食伤化劫生财，反为救应');
          }
          if (wangshuai.strengthLevel === '身弱' || wangshuai.strengthLevel === '偏弱') {
            xiangElements = unique([...xiangElements, elOf('比劫'), elOf('印枭')]);
            jiuYingFactors.push('身偏弱须兼用印比扶身，方能真正担财');
          }
          break;
        }
        case '正印': {
          const hasVisibleWealth = hasVisible('正财', '偏财');
          const hasVisibleOutput = hasVisible('食神', '伤官');
          const hasVisibleShangGuan = hasVisible('伤官');
          if (isStrongChart && !hasVisibleWealth) {
            if (hasVisibleShangGuan) {
              // 原局天干已透伤官时，再见正官易触「伤官见官」冲突，故以七杀（杀印相生兼伤官制杀）与食伤泄秀分论，不将正官与伤官混列
              xiangTenGods = ['七杀', '食神', '伤官'];
              xiangElements = unique([elOf('官杀'), elOf('食伤')]);
              xiangExplanation =
                '正印格身强、天干无财星明克且原局已透伤官：首喜七杀生印（杀印相生且兼伤官制杀）、兼喜食伤泄秀吐华，逢正官须防「伤官见官」冲突故不与七杀混列；比劫仅于原局或岁运见财攻印时作救应护印之用，非身强时之无条件喜神';
            } else {
              xiangTenGods = hasVisibleOutput ? ['正官', '七杀', '食神', '伤官'] : ['正官', '七杀', '食神'];
              xiangElements = unique([elOf('官杀'), elOf('食伤')]);
              xiangExplanation = hasVisibleOutput
                ? '正印格身强且天干无财星明克，依《子平真诠》首喜官杀生印、兼喜食伤泄秀吐华；比劫仅于原局或岁运见财攻印时作救应护印之用，非身强时之无条件喜神'
                : '正印格身强且天干无财星破印，首喜官杀生印清纯、次喜食神泄秀；比劫仅作遇财攻印时之护印救应，身强不宜再重见比劫夺财';
            }
          } else {
            xiangTenGods = ['正官', '七杀', '比肩'];
            xiangElements = unique([elOf('官杀'), elOf('比劫')]);
            xiangExplanation = '正印为吉神宜顺用：首喜官杀生印（官印相生／杀印相生），逢财破印或身偏弱时喜比劫制财护印';
          }
          jiTenGods = ['正财', '偏财'];
          jiElements = unique([elOf('财星')]);
          jiExplanation = '最忌财星克印（贪财坏印），亦忌身弱印轻时伤官食神无制暗生财星、泄气碍官';
          if (hasAny('正官', '七杀')) chengGeFactors.push('局见官杀生印，贵气有源');

          // 1) 天干透财：明克印星
          const visibleShiShang = nonDayKeys
            .map((k) => pillars[k])
            .filter((p) => p.tenGod === '伤官' || p.tenGod === '食神');
          const hasVisibleBiJie = hasVisible('比肩', '劫财');
          const isWeakLayeredDamage = !isStrongChart && hasVisibleWealth && visibleShiShang.length >= 2 && !hasVisibleBiJie;
          let addedGuanShaTongGuan = false;

          if (hasVisibleWealth) {
            poGeFactors.push('财星透干克印，构成贪财坏印之嫌');
            if (hasVisibleBiJie) {
              jiuYingFactors.push('局中有比劫透干制财护印');
            } else if (hasAny('正官', '七杀') && !isWeakLayeredDamage) {
              jiuYingFactors.push('局中有官杀通关，化财生印');
              addedGuanShaTongGuan = true;
            }
          }

          // 2) 地支财星贴克／暗损月令印星（如日支寅木偏财紧贴克月支未土正印）
          const branchWealthAttackers = nonMonthKeys
            .map((k) => pillars[k])
            .filter(
              (p) =>
                (p.branchMainTenGod === '正财' || p.branchMainTenGod === '偏财') &&
                CONTROLS[p.branchElement] === pillars.month.branchElement
            );
          if (branchWealthAttackers.length > 0) {
            const labels = branchWealthAttackers.map((p) => `${p.label}支${p.branch}(${p.branchMainTenGod})`).join('、');
            poGeFactors.push(`地支${labels}暗克月令${monthBranch}印星，虽未透干仍损印格清纯`);
            const clashingBiJie = activeKeys.map((k) => pillars[k]).filter(
              (p) =>
                (p.branchMainTenGod === '比肩' || p.branchMainTenGod === '劫财') &&
                branchWealthAttackers.some((w) => branchesClash(p.branch, w.branch))
            );
            if (clashingBiJie.length > 0) {
              jiuYingFactors.push(
                `局见${clashingBiJie.map((p) => `${p.label}支${p.branch}(${p.branchMainTenGod})`).join('、')}冲制财星护印，减轻暗财损印之患`
              );
            } else if (hasVisibleBiJie) {
              jiuYingFactors.push('局中有比劫帮身制财护印');
            }
            if (hasAny('正官', '七杀') && !addedGuanShaTongGuan && !isWeakLayeredDamage) {
              jiuYingFactors.push('局中见官杀通关（财生官杀、官杀生印），化解地支财克印，属于破中有救');
              addedGuanShaTongGuan = true;
            }
          }

          // 3) 印格透伤官／食神（依《子平真诠》：身旺可借泄秀但损清纯，身弱则泄气生财损印）
          if (visibleShiShang.length > 0) {
            const ssText = visibleShiShang.map((p) => `${p.label}干${p.stem}(${p.tenGod})`).join('、');
            const hasShangGuan = visibleShiShang.some((p) => p.tenGod === '伤官');
            companionPatterns.push(hasShangGuan ? '带伤官泄秀' : '带食神泄秀');
            if (isStrongChart) {
              purityFlaws.push(
                `印格透${ssText}：身强虽可借其泄秀展才，但依《子平真诠》正印本喜官印纯粹，伤食既泄气又暗生财星且碍官杀，减损格局清纯度`
              );
            } else if (visibleShiShang.length >= 2 && !hasVisibleBiJie) {
              poGeFactors.push(
                `身偏弱而印格透${ssText}（层层伤食泄气生财且天干无比劫护印），依《子平真诠·论印绶》属印浅身轻而用层层伤食之病，明显损正印格清贵`
              );
            } else {
              poGeFactors.push(`身偏弱而印格透${ssText}，既泄印气又暗生财星，损正印格清用`);
              if (hasVisibleBiJie || hasVisible('正官')) {
                jiuYingFactors.push('局中有比劫或正官扶护，可局部缓冲伤食泄气');
              }
            }
          }
          break;
        }
        case '偏印': {
          xiangTenGods = ['偏财', '正财', '正官'];
          xiangElements = unique([elOf('财星'), elOf('官杀')]);
          jiTenGods = ['食神'];
          jiElements = unique([elOf('食伤')]);
          xiangExplanation = '偏印（枭神）为凶神宜逆用：喜财星制枭留清、官杀生印或身印两旺见伤官泄秀，忌食神无财护卫';
          jiExplanation = '最忌见食神无财护卫，形成枭神夺食破格';
          if (hasAny('偏财', '正财')) chengGeFactors.push('财星制枭，偏印有制转化为专业谋略');
          if (hasAny('正官', '七杀')) chengGeFactors.push('官杀生印，偏印有源可成清贵（官印／杀印相生）');
          if (!hasAny('食神') && hasAny('伤官') && isStrongChart) {
            chengGeFactors.push('身印两旺而见伤官泄秀，且局中不见食神夺食');
          } else if (!hasAny('食神') && mainHidden?.transparent) {
            chengGeFactors.push('偏印透干清显且无食神夺食之患');
          }
          if (hasAny('食神')) {
            poGeFactors.push('偏印格逢食神，易触发枭神夺食');
            if (hasAny('偏财', '正财')) jiuYingFactors.push('局中有财星制枭护食，转凶为吉');
          }
          break;
        }
        case '食神': {
          const isSevereWeak = wangshuai.strengthLevel === '身弱' || wangshuai.strengthLevel === '极弱（从格候选）';
          const isSummerHeat = ['巳', '午', '未'].includes(monthBranch);
          if (isSevereWeak) {
            xiangTenGods = ['比肩', '劫财', '正印'];
            xiangElements = unique([elOf('比劫'), elOf('印枭')]);
            jiTenGods = ['七杀', '偏印'];
            jiElements = unique([elOf('官杀')]);
            xiangExplanation = isSummerHeat
              ? '食神格本宜顺用生财，惟《子平真诠》明言「用食神必须身旺」；本命身弱难任满盘食伤财杀泄耗，急需比劫、正印扶身任泄（夏月燥热轻用正印兼调候不忌夺食）'
              : '食神格本宜顺用生财，惟《子平真诠》明言「用食神必须身旺」；本命身弱难任食伤财杀泄耗，先喜比劫、正印扶身任泄，方能承接食神生财之福';
            jiExplanation = '身弱最忌七杀攻身与财杀过重泄耗，亦忌无制偏印夺食';
            poGeFactors.push(
              `身弱而食伤财杀泄耗过重，依《子平真诠》用食神须身旺任泄，当前难任食神生财，急需${elOf('印枭')}${elOf('比劫')}（印比）扶助`
            );
            if (hasAny('正财', '偏财')) {
              chengGeFactors.push('食神生财结构初具，惟身弱须待岁运印比扶身方能任财');
            }
            if (hasAny('七杀')) {
              poGeFactors.push('身弱又见七杀与食神并存，克泄交加增重日主负担');
            }
          } else {
            xiangTenGods = ['正财', '偏财', '比肩'];
            xiangElements = unique([elOf('财星'), elOf('比劫')]);
            jiTenGods = ['偏印'];
            jiElements = unique([elOf('印枭')]);
            xiangExplanation = '食神为吉神宜顺用：最喜食神生财（富贵双全），见杀则喜食神制杀';
            jiExplanation = '最忌偏印夺食（枭神夺食）';
            if (hasAny('正财', '偏财')) chengGeFactors.push('食神生财，福禄丰厚');
            if (hasAny('七杀')) chengGeFactors.push('食神制杀，化险为权');
          }
          if (hasVisible('偏印')) {
            poGeFactors.push('偏印透干夺食，损福寿与发挥');
            if (hasAny('正财', '偏财')) jiuYingFactors.push('局中有财星制枭护食救应');
          }
          break;
        }
        case '伤官': {
          xiangTenGods = ['正印', '正财', '偏财'];
          xiangElements = unique([elOf('印枭'), elOf('财星')]);
          jiTenGods = ['正官'];
          jiElements = unique([elOf('官杀')]);
          xiangExplanation = '伤官为凶神宜逆用：身弱喜伤官配印（权威名望），身旺喜伤官生财（智巧生财）';
          jiExplanation = '忌伤官见官无化解，易生是非官非与事业波折';
          if (hasAny('正印', '偏印')) chengGeFactors.push('伤官配印，才华受规矩雕琢可成大名');
          if (hasAny('正财', '偏财')) chengGeFactors.push('伤官生财，擅长以技能创意变现');

          const branchOfficials = activeKeys
            .filter((k) => k !== 'month' && pillars[k].branchMainTenGod === '正官')
            .map((k) => pillars[k]);
          const branchOfficialHarms = branchOfficials
            .map((p) => ({ p, harm: branchesSixHarm(monthBranch, p.branch) }))
            .filter((x) => Boolean(x.harm));

          if (hasVisible('正官')) {
            poGeFactors.push('伤官见官，为格局大忌（金水伤官见官调候例外）');
            if (hasAny('正财', '偏财')) jiuYingFactors.push('局中有财星通关，化伤生官');
            else if (hasAny('正印')) jiuYingFactors.push('局中有正印制伤护官');
          } else if (branchOfficials.length > 0) {
            const offDesc = branchOfficials.map((p) => `${p.label}支${p.branch}(正官)`).join('、');
            if (branchOfficialHarms.length > 0) {
              const harmLabel = unique(branchOfficialHarms.map((x) => x.harm!)).join('、');
              poGeFactors.push(
                `地支见${offDesc}与月令${monthBranch}(伤官)构成「${harmLabel}（穿害）」兼地支「伤官见官」，内在牵扯明显，不可评为清纯无瑕`
              );
            } else {
              poGeFactors.push(
                `地支见${offDesc}暗藏「伤官见官」之势，减损伤官格清纯度`
              );
            }
            if (hasVisible('正财', '偏财')) {
              jiuYingFactors.push('天干透财星可局部化伤生官通关（破中有救，惟地支穿害牵扯犹存）');
            } else if (hasAny('正印')) {
              jiuYingFactors.push('局中有正印制伤护官，可局部缓解');
            }
          } else if (!hasAny('正官', '七杀')) {
            chengGeFactors.push('局中不见官杀，构成「伤官伤尽」清贵之象');
          }
          break;
        }
        default: {
          xiangTenGods = ['正官', '七杀', '正财', '偏财', '食神', '伤官'];
          xiangElements = unique([elOf('官杀'), elOf('财星'), elOf('食伤')]);
          jiTenGods = ['比肩', '劫财', '偏印'];
          jiElements = unique([elOf('比劫')]);
          xiangExplanation = '建禄／阳刃／月劫格以月令帮身，全赖透出财、官、杀、食伤立用（如刃喜杀制、禄喜财官）';
          jiExplanation = '忌满盘比劫无财官食伤出干，致劳碌而难聚大成';
          if (ordinaryName === '阳刃格' && hasAny('七杀', '正官')) {
            chengGeFactors.push('阳刃驾杀／用官，主威权魄力与大事业格局');
          } else if (hasVisible('正官', '七杀', '正财', '偏财')) {
            chengGeFactors.push('财官透干有情，建禄／月劫格用神得立');
          } else if (hasVisible('食神', '伤官')) {
            chengGeFactors.push('食伤透干泄秀，以专业才艺立身');
          } else {
            poGeFactors.push('禄劫无财官食伤透出，格局尚未明显展开，须待岁运引动财官食伤');
          }
          break;
        }
      }
    }

    // 3b. 全盘地支刑冲穿害严格审格（《子平真诠》《子平正宗》审清纯要义）
    const branchSet = new Set(allBranches);
    const hasYinSiShen = branchSet.has('寅') && branchSet.has('巳') && branchSet.has('申');
    const hasChouXuWei = branchSet.has('丑') && branchSet.has('戌') && branchSet.has('未');
    const hasZiMao = branchSet.has('子') && branchSet.has('卯');

    const clashPairs: Array<{ a: SchoolPillarInfo; b: SchoolPillarInfo; hitsMonth: boolean }> = [];
    for (let i = 0; i < activeKeys.length; i++) {
      for (let j = i + 1; j < activeKeys.length; j++) {
        const a = pillars[activeKeys[i]];
        const b = pillars[activeKeys[j]];
        if (branchesClash(a.branch, b.branch)) {
          clashPairs.push({ a, b, hitsMonth: a.key === 'month' || b.key === 'month' });
        }
      }
    }

    const harmPairs: Array<{ a: SchoolPillarInfo; b: SchoolPillarInfo; label: string; hitsMonth: boolean }> = [];
    for (let i = 0; i < activeKeys.length; i++) {
      for (let j = i + 1; j < activeKeys.length; j++) {
        const a = pillars[activeKeys[i]];
        const b = pillars[activeKeys[j]];
        const harm = branchesSixHarm(a.branch, b.branch);
        if (harm) {
          harmPairs.push({ a, b, label: harm, hitsMonth: a.key === 'month' || b.key === 'month' });
        }
      }
    }

    const sixCombos: Array<{ a: SchoolPillarInfo; b: SchoolPillarInfo; label: string }> = [];
    for (let i = 0; i < activeKeys.length; i++) {
      for (let j = i + 1; j < activeKeys.length; j++) {
        const a = pillars[activeKeys[i]];
        const b = pillars[activeKeys[j]];
        const combo = branchesSixCombine(a.branch, b.branch);
        if (combo) sixCombos.push({ a, b, label: combo.label });
      }
    }

    let hasBranchClashOrPunishment = false;
    const hasSiShenXingHe = branchSet.has('巳') && branchSet.has('申') && !hasYinSiShen;
    const monthInDayVoid = Boolean(pillars.day.kongWang && pillars.day.kongWang.includes(monthBranch));

    if (hasYinSiShen) {
      hasBranchClashOrPunishment = true;
      poGeFactors.push('原局地支全见「寅巳申三刑」，刑冲交战、气机折腾，难评为清纯无瑕之贵格');
    }
    if (hasChouXuWei) {
      hasBranchClashOrPunishment = true;
      poGeFactors.push('原局地支全见「丑戌未三刑」，四库刑动杂乱，明显减损格局清纯度');
    }
    if (hasZiMao) {
      hasBranchClashOrPunishment = true;
      purityFlaws.push('原局地支见「子卯相刑」，气机略有牵扯');
    }
    if (hasSiShenXingHe && (monthBranch === '巳' || monthBranch === '申')) {
      hasBranchClashOrPunishment = true;
      poGeFactors.push(`地支见「巳申刑合」（牵动月令${monthBranch}提纲），合中带刑破，损格局清纯`);
    }
    const monthHarmAll = harmPairs.filter((h) => h.hitsMonth);
    const alreadyHasMonthHarmMsg = poGeFactors.some((f) => f.includes('相害') || f.includes('穿害'));
    if (monthHarmAll.length > 0) {
      hasBranchClashOrPunishment = true;
      if (!alreadyHasMonthHarmMsg) {
        const desc = unique(monthHarmAll.map((h) => `${h.a.label}支${h.a.branch}与${h.b.label}支${h.b.branch}${h.label}`)).join('、');
        poGeFactors.push(`月令提纲逢地支相害（${desc}），穿动格根、减损格局清纯度`);
      }
    }
    if (monthInDayVoid) {
      if (!isStrongChart || hasVisible('正财', '偏财')) {
        poGeFactors.push(
          `月令${monthBranch}落日柱旬空（${pillars.day.kongWang}空），格根气力减损（正印／月令忌见空亡克破，须待岁运填实）`
        );
      } else {
        purityFlaws.push(`月令${monthBranch}落日柱旬空（${pillars.day.kongWang}空），格根略受牵制，逢岁运填实方显全功`);
      }
    }

    for (const pair of clashPairs) {
      hasBranchClashOrPunishment = true;
      const desc = `${pair.a.label}支${pair.a.branch}(${pair.a.branchMainTenGod})冲${pair.b.label}支${pair.b.branch}(${pair.b.branchMainTenGod})`;
      if (pair.hitsMonth) {
        poGeFactors.push(`月令提纲逢冲（${desc}），格根受动摇`);
      } else {
        poGeFactors.push(`原局地支相冲（${desc}），刑冲交战损格局安稳与清纯`);
      }
    }

    const hasMajorClashOrThreePunish = hasYinSiShen || hasChouXuWei || clashPairs.length > 0;
    if (hasMajorClashOrThreePunish && sixCombos.length > 0) {
      const involvedBranches = new Set<string>([
        ...(hasYinSiShen ? ['寅', '巳', '申'] : []),
        ...(hasChouXuWei ? ['丑', '戌', '未'] : []),
        ...clashPairs.flatMap((p) => [p.a.branch, p.b.branch]),
      ]);
      const mitigating = sixCombos.filter((c) => involvedBranches.has(c.a.branch) || involvedBranches.has(c.b.branch));
      if (mitigating.length > 0) {
        const comboText = mitigating.map((m) => `${m.a.label}${m.a.branch}与${m.b.label}${m.b.branch}成「${m.label}」`).join('、');
        if (clashPairs.length >= 2 && clashPairs.length > mitigating.length) {
          jiuYingFactors.push(
            `地支见${comboText}可局部牵制冲势，惟多柱相冲（如双冲提纲）单合难以全解，仍须岁运化解`
          );
        } else {
          jiuYingFactors.push(
            `地支见${comboText}合绊牵制刑冲之势，构成破中有救、历练成器之象`
          );
        }
      }
    }

    // 3c. 天干生克先后与位置阻隔审格（《子平真诠·论生克先后分吉凶》）
    const positionAndOrderAudit: string[] = [];
    const orderedStemNodes: Array<{ idx: number; key: PillarKey; label: string; stem: string; tenGod: string }> = [
      { idx: 0, key: 'year', label: '年干', stem: pillars.year.stem, tenGod: pillars.year.tenGod },
      { idx: 1, key: 'month', label: '月干', stem: pillars.month.stem, tenGod: pillars.month.tenGod },
      { idx: 2, key: 'day', label: '日干', stem: pillars.day.stem, tenGod: '日元' },
      ...(hasHour
        ? [{ idx: 3, key: 'hour' as PillarKey, label: '时干', stem: pillars.hour.stem, tenGod: pillars.hour.tenGod }]
        : []),
    ];
    const findStemNodes = (...gods: string[]) => orderedStemNodes.filter((n) => gods.includes(n.tenGod));

    const wealthNodes = findStemNodes('正财', '偏财');
    const yinNodes = findStemNodes('正印', '偏印');
    const guanNodes = findStemNodes('正官');
    const shangNodes = findStemNodes('伤官');
    const shiNodes = findStemNodes('食神');

    if (wealthNodes.length > 0 && yinNodes.length > 0) {
      const hasAdjacentConflict = wealthNodes.some((w) => yinNodes.some((y) => Math.abs(w.idx - y.idx) === 1));
      if (hasAdjacentConflict) {
        positionAndOrderAudit.push('财印紧贴于年月干头，依《子平真诠》财印互碍，易损清纯贵气');
        if (ordinaryTenGod === '正官' || ordinaryTenGod === '正印') {
          purityFlaws.push('财印紧贴互碍（《子平真诠·论生克先后分吉凶》），减损格局清纯');
        }
      } else {
        positionAndOrderAudit.push('财印分居干头且中有阻隔（两不相碍），合《子平真诠》「财印两清」之贵法');
        if (ordinaryTenGod === '正官' || ordinaryTenGod === '伤官') {
          chengGeFactors.push('财印分居两清而不相碍，提高格局清贵层次');
        }
      }
      if (ordinaryTenGod === '正印') {
        const minW = Math.min(...wealthNodes.map((n) => n.idx));
        const maxY = Math.max(...yinNodes.map((n) => n.idx));
        if (minW < maxY) {
          positionAndOrderAudit.push('印格见财先印后：先见财忌而后有印救，依《子平真诠》主晚境渐顺');
        } else {
          positionAndOrderAudit.push('印格见印先财后：财落时干破印，须防中晚年贪财坏印波折');
        }
      }
    }

    const usesOfficialAsMain =
      ordinaryTenGod === '正官' ||
      ((ordinaryTenGod === '比肩' || ordinaryTenGod === '劫财') && hasVisible('正官'));
    if (usesOfficialAsMain && shangNodes.length > 0) {
      if (wealthNodes.length > 0) {
        const minShang = Math.min(...shangNodes.map((n) => n.idx));
        const maxWealth = Math.max(...wealthNodes.map((n) => n.idx));
        positionAndOrderAudit.push(
          minShang < maxWealth
            ? '用官而财伤并透且「伤先财后」：后以财星化伤解救，主先阻后通、晚运有结局'
            : '用官而财伤并透且「财先伤后」：财生官后仍遭时干伤官破局，须防晚运生变'
        );
      }
      if (guanNodes.length > 0) {
        const shangAdjGuan = shangNodes.some((s) => guanNodes.some((g) => Math.abs(s.idx - g.idx) === 1));
        positionAndOrderAudit.push(
          shangAdjGuan
            ? '伤官与正官紧贴直克，破格压力最直接'
            : '伤官与正官隔位相望，直克之力较缓'
        );
      }
    }

    if (ordinaryTenGod === '七杀' && wealthNodes.length > 0 && shiNodes.length > 0) {
      const minW = Math.min(...wealthNodes.map((n) => n.idx));
      const maxS = Math.max(...shiNodes.map((n) => n.idx));
      positionAndOrderAudit.push(
        minW < maxS
          ? '七杀格财食并透且「财先食后」：财先助煞而后食神制伏，依《子平真诠》可成大贵'
          : '七杀格财食并透且「食先财后」：时财转食党煞，须防后运泄制失衡'
      );
    }

    // 3d. 子格局定名（《子平真诠》＋《子平正宗》细分成局标识）
    let subPattern = '';
    let subPatternLuckRule = '';
    if (primarySpecial) {
      subPattern = primarySpecial.name;
      subPatternLuckRule = `特殊格「${primarySpecial.name}」取运以顺势护旺为本，喜行【${xiangElements.join('、')}】乡，切忌【${jiElements.join('、')}】逆破气势。`;
    } else {
      switch (ordinaryTenGod) {
        case '正官':
          if (hasVisible('伤官') && hasAny('正印', '偏印')) {
            subPattern = '正官带伤用印救应';
            subPatternLuckRule = '《子平真诠·论正官取运》：正官带伤食而用印制，运喜官旺印旺之乡，切忌财运坏印（印重叠出者方不碍财）。';
          } else if (hasVisible('正财', '偏财') && hasVisible('正印', '偏印')) {
            subPattern = '正官财印双全';
            subPatternLuckRule = '《子平真诠·论正官取运》：正官用财印，身稍轻助身、官稍轻助官；切忌官露逢合、混煞、重官及地支刑冲。';
          } else if (hasVisible('正印', '偏印') && !isStrongChart) {
            subPattern = '正官佩印';
            subPatternLuckRule = '《子平真诠·论正官取运》：正官佩印，印重者运喜财乡与伤食；若官重身轻而佩印，则以身旺印地为宜。';
          } else if (hasVisible('正财', '偏财')) {
            subPattern = '财旺生官';
            subPatternLuckRule = '《子平真诠·论正官取运》：正官用财，运喜印绶身旺之地，切忌食伤；身旺财轻官弱者仍喜财官运。';
          } else {
            subPattern = '正官独清';
            subPatternLuckRule = '《子平真诠·论正官取运》：官格最尊，喜财生印护、忌伤克煞混与刑冲破害。';
          }
          break;
        case '七杀':
          if (hasAny('食神') && !hasVisible('偏印')) {
            subPattern = '食神制杀';
            subPatternLuckRule = '《子平真诠·论偏官取运》：煞用食制，煞重食轻喜助食、煞轻食重喜助煞、煞食均而身轻喜助身；忌正官混杂与印绶夺食。';
          } else if (hasAny('正印', '偏印')) {
            subPattern = '杀印相生';
            subPatternLuckRule = '《子平真诠·论偏官取运》：煞用印绶，运喜印绶与身旺福地，伤官亦美，最忌财乡破印党煞。';
          } else if (hasAny('正财', '偏财')) {
            subPattern = '财滋弱杀';
            subPatternLuckRule = '《子平真诠·论偏官取运》：煞格用财须辨身杀轻重，财足喜食印帮身，财轻喜财旺露煞。';
          } else {
            subPattern = '偏官待制';
            subPatternLuckRule = '《子平真诠·论偏官取运》：七煞无制宜行食伤制伏或印绶化煞之运。';
          }
          break;
        case '正财':
        case '偏财':
          if (
            !isStrongChart &&
            hasVisible('正印', '偏印') &&
            (hasAny('七杀') || wangshuai.quantitative.selfRatio < 0.35)
          ) {
            subPattern = '财格佩印';
            subPatternLuckRule = '《子平真诠·论财取运》：财重身轻或财党七煞而佩印护身化煞，运喜印绶比劫与官乡通关，忌再逢旺财破印党煞。';
          } else if (hasAny('正官') && !hasVisible('伤官')) {
            subPattern = '财旺生官';
            subPatternLuckRule = '《子平真诠·论财取运》：财旺生官，运喜身旺印绶，不利七煞伤官；若生官兼透印则伤官不甚为害。';
          } else if (hasAny('食神', '伤官')) {
            subPattern = '财逢食生';
            subPatternLuckRule = '《子平真诠·论财取运》：财用食生，财食重身轻喜助身，财食轻身重仍喜财食；煞运不忌，官印反晦。';
          } else if (hasAny('正印', '偏印')) {
            subPattern = '财格佩印';
            subPatternLuckRule = '《子平真诠·论财取运》：财格佩印，运喜官乡通关，身弱最喜印旺。';
          } else {
            subPattern = `${ordinaryTenGod}本格`;
            subPatternLuckRule = '《子平真诠·论财取运》：财喜根深护卫，忌比劫夺财、喜食伤化劫或官星卫财。';
          }
          break;
        case '正印':
          if (hasAny('正官', '七杀') && hasVisible('伤官', '食神')) {
            subPattern = '官杀生印带伤食泄秀';
            subPatternLuckRule = '《子平真诠·论印绶取运》：印用官杀兼带伤食，身旺印足者运喜官杀印绶与伤食顺泄，最忌再行旺财破印党杀。';
          } else if (hasAny('正官')) {
            subPattern = '官印相生';
            subPatternLuckRule = '《子平真诠·论印绶取运》：印绶用官，官露印重者财运反吉、伤食亦利；若用官兼带伤食则喜官旺印旺之乡。';
          } else if (hasAny('七杀')) {
            subPattern = '杀印相生';
            subPatternLuckRule = '《子平真诠·论印绶取运》：印用七煞，运喜伤食与身旺美地，一见财乡破印党煞则凶立至。';
          } else if (hasVisible('伤官', '食神')) {
            subPattern = '印用伤食泄秀';
            subPatternLuckRule = '《子平真诠·论印绶取运》：身强印旺用伤食泄秀，运喜伤食与财运，反忌官运克身碍秀（印轻者仍忌见财）。';
          } else if (hasVisible('正财', '偏财')) {
            subPattern = '印多用财（防坏印）';
            subPatternLuckRule = '《子平真诠·论印绶取运》：印绶遇财，运喜劫地护印、官印亦亨，财乡则忌。';
          } else {
            subPattern = '正印本格';
            subPatternLuckRule = '《子平真诠·论印绶取运》：正印喜官杀生源，身印两旺喜食伤泄秀，最忌贪财坏印。';
          }
          break;
        case '偏印':
          subPattern = hasAny('偏财', '正财')
            ? '财星制枭'
            : hasAny('食神')
              ? '枭神夺食待救'
              : hasAny('正官', '七杀') && hasAny('伤官')
                ? '偏印用官带伤官泄秀'
                : hasAny('正官', '七杀')
                  ? '偏印用官（官印相生）'
                  : hasAny('伤官')
                    ? '偏印印旺泄秀'
                    : '偏印本格';
          subPatternLuckRule = '《子平真诠·论印绶取运》：偏印喜财星制枭、官杀生印或身旺伤官泄秀，切忌见无财护卫之食神运（防枭神夺食）。';
          break;
        case '食神':
          if (hasAny('七杀') && !hasVisible('正财', '偏财')) {
            subPattern = '食神制杀';
            subPatternLuckRule = '《子平真诠·论食神取运》：食神带煞，运喜印绶身旺与食伤，最忌财乡党煞；若食太重煞轻则印运最利。';
          } else if (hasAny('正财', '偏财')) {
            subPattern = '食神生财';
            subPatternLuckRule = '《子平真诠·论食神取运》：食神生财，财重食轻喜财食，财食重身轻喜帮身，官煞之方俱为不美。';
          } else {
            subPattern = '食神吐秀';
            subPatternLuckRule = '《子平真诠·论食神取运》：单用食神有气，行财运则富，切忌偏印夺食。';
          }
          break;
        case '伤官':
          if ((dayElement === '金' && ['亥', '子', '丑'].includes(monthBranch)) && hasAny('正官')) {
            subPattern = '金水伤官见官（调候特例）';
            subPatternLuckRule = '《子平真诠·论伤官取运》：金水伤官用官，运喜财印调候护官，不利食伤再重。';
          } else if (
            isStrongChart &&
            hasVisible('正财', '偏财') &&
            !hasVisible('正印', '偏印') &&
            resourceMainBranchCount < 2
          ) {
            // 身强财透且印星非主势者，顺以「伤官生财」论
            subPattern = '伤官生财';
            subPatternLuckRule = '《子平真诠·论伤官取运》：伤官用财，财旺身轻利印比，身强财浅喜财运与伤官。';
          } else if (hasAny('正印', '偏印')) {
            subPattern = '伤官佩印';
            subPatternLuckRule = '《子平真诠·论伤官取运》：伤官佩印，运行官煞为宜、印运亦吉、伤食不碍，唯财地破印为凶。';
          } else if (hasAny('正财', '偏财')) {
            subPattern = '伤官生财';
            subPatternLuckRule = '《子平真诠·论伤官取运》：伤官用财，财旺身轻利印比，身强财浅喜财运与伤官。';
          } else if (hasAny('七杀')) {
            subPattern = '伤官驾杀';
            subPatternLuckRule = '《子平真诠·论伤官取运》：伤官带煞，喜印忌财；煞重则喜伤食印旺，逢财为凶。';
          } else {
            subPattern = '伤官吐秀';
            subPatternLuckRule = '《子平真诠·论伤官取运》：伤官伤尽清贵，喜财星化秀或印星制衡。';
          }
          if ((hasVisible('正印', '偏印') || resourceMainBranchCount >= 2) && hasVisible('正财', '偏财')) {
            purityFlaws.push(
              '伤官格财印兼带（《子平真诠》《鸿福齐天》：伤官用印忌财破印、用财忌重印夺食，兼带则清纯度下降，须视柱位远近与护卫取舍）'
            );
          }
          break;
        default: {
          if (ordinaryName === '阳刃格') {
            if (hasVisible('七杀')) {
              subPattern = '阳刃驾杀';
            } else if (hasVisible('正官')) {
              subPattern = '阳刃用官';
            } else if (hasAny('七杀')) {
              subPattern = '阳刃驾杀';
            } else if (hasAny('正官')) {
              subPattern = '阳刃用官';
            } else {
              subPattern = '阳刃待制';
            }
            subPatternLuckRule = '《子平真诠·论阳刃取运》：阳刃用官喜助官、忌伤食合官；阳刃用煞，煞轻喜助煞、煞重喜身旺印绶。';
          } else if (
            dayElement === '木' &&
            ['寅', '卯'].includes(monthBranch) &&
            hasVisible('食神', '伤官') &&
            !hasVisible('正官', '七杀')
          ) {
            subPattern = '木火通明';
            subPatternLuckRule = '《子平真诠·论建禄月劫取运》：春木见火为木火通明，运喜食伤财运，不利见官。';
          } else if (
            dayElement === '金' &&
            ['申', '酉'].includes(monthBranch) &&
            hasVisible('食神', '伤官') &&
            !hasVisible('正官', '七杀')
          ) {
            subPattern = '金水相涵';
            subPatternLuckRule = '《子平真诠·论建禄月劫取运》：秋金遇水为金水相涵，运喜食伤财地，见官调候无碍。';
          } else if (hasVisible('正官')) {
            subPattern = '禄劫用官';
            subPatternLuckRule = '《子平真诠·论建禄月劫取运》：禄劫用官，印护者喜财、怕官逢合与混煞；财生者喜印与官星植根，畏伤食相侮。';
          } else if (hasVisible('正财', '偏财')) {
            subPattern = hasAny('食神', '伤官') ? '禄劫用财带食伤' : '禄劫用财';
            subPatternLuckRule = '《子平真诠·论建禄月劫取运》：禄劫用财带食伤，财食重喜印绶、财食轻喜助财食，遇官非福。';
          } else if (hasVisible('七杀')) {
            subPattern = '禄劫用煞';
            subPatternLuckRule = '《子平真诠·论建禄月劫取运》：禄劫用煞，喜食神制伏或印绶化煞；煞轻喜助煞，煞重喜身旺与食制，最忌财星党煞无制。';
          } else if (hasVisible('食神', '伤官')) {
            subPattern = '禄劫用食伤泄秀';
            subPatternLuckRule = '《子平真诠·论建禄月劫取运》：禄劫外取食伤泄秀，喜财星引化秀气，最忌偏印夺食克伤。';
          } else {
            subPattern = `${ordinaryName}（待透取用）`;
            subPatternLuckRule = '《子平真诠·论建禄月劫取运》：禄劫本无定用，须依岁运透出之财官食伤定喜忌。';
          }
          break;
        }
      }
    }
    finalPattern.subPattern = subPattern;

    // 3e. 子格局相神／忌神自洽校準通則（確保《子平真詮》成格路線與相神／忌神嚴格一致，涵蓋全正格與建祿／月劫／陽刃格）
    if (!primarySpecial) {
      if (ordinaryTenGod === '伤官') {
        if (subPattern === '伤官佩印') {
          xiangTenGods = ['正印', '偏印', '正官', '七杀'];
          xiangElements = unique([elOf('印枭'), elOf('官杀')]);
          jiTenGods = ['正财', '偏财'];
          jiElements = unique([elOf('财星')]);
          xiangExplanation =
            '依《子平真诠·论伤官取运》：伤官佩印以印制伤护身，首喜印星（正偏印）、兼喜官杀生印（运行官煞为宜、印运亦吉），食伤亦不甚碍';
          jiExplanation = '伤官佩印最忌财星破印（财地则凶），切忌财印兼带互碍';
        } else if (subPattern === '金水伤官见官（调候特例）') {
          xiangTenGods = isStrongChart ? ['正官', '七杀', '正财', '偏财'] : ['正官', '七杀', '正印', '偏印'];
          xiangElements = isStrongChart
            ? unique([elOf('官杀'), elOf('财星')])
            : unique([elOf('官杀'), elOf('印枭')]);
          jiTenGods = ['伤官', '食神'];
          jiElements = unique([elOf('食伤')]);
          xiangExplanation =
            '依《子平真诠·论用神配气候得失》：金水伤官调候为急，反喜官杀（火）暖局成秀，身弱配印护身、身旺配财生官';
          jiExplanation = '忌寒水食伤再重克熄调候官星，亦忌湿寒无火';
        } else if (subPattern === '伤官生财') {
          xiangTenGods = isStrongChart ? ['正财', '偏财', '食神', '伤官'] : ['正财', '偏财', '比肩', '劫财'];
          xiangElements = isStrongChart
            ? unique([elOf('财星'), elOf('食伤')])
            : unique([elOf('财星'), elOf('比劫')]);
          jiTenGods = ['正官', '偏印', '正印'];
          jiElements = unique([elOf('官杀'), elOf('印枭')]);
          xiangExplanation =
            '依《子平真诠·论伤官取运》：伤官生财以财化秀，身强喜财星与食伤顺泄，身偏弱则兼喜比劫帮身任财';
          jiExplanation = '伤官生财忌无化解之正官（伤官见官），亦忌重印夺食克伤断财源';
        } else if (subPattern === '伤官驾杀') {
          xiangTenGods = isStrongChart ? ['七杀', '食神', '伤官'] : ['正印', '偏印', '七杀'];
          xiangElements = isStrongChart
            ? unique([elOf('官杀'), elOf('食伤')])
            : unique([elOf('印枭'), elOf('官杀')]);
          jiTenGods = ['正财', '偏财', '正官'];
          jiElements = unique([elOf('财星')]);
          xiangExplanation =
            '依《子平真诠·论伤官取运》：伤官带煞喜印化煞兼制伤，或以食伤制煞均衡';
          jiExplanation = '忌财星党煞破印，亦忌正官混煞';
        } else {
          xiangTenGods = isStrongChart ? ['正财', '偏财', '比肩'] : ['正印', '偏印', '比肩'];
          xiangElements = isStrongChart
            ? unique([elOf('财星'), elOf('比劫')])
            : unique([elOf('印枭'), elOf('比劫')]);
          jiTenGods = ['正官'];
          jiElements = unique([elOf('官杀')]);
        }
      } else if (ordinaryTenGod === '食神' && subPattern === '食神制杀') {
        xiangTenGods = isStrongChart ? ['食神', '比肩'] : ['食神', '比肩', '正印'];
        xiangElements = isStrongChart
          ? unique([elOf('食伤'), elOf('比劫')])
          : unique([elOf('食伤'), elOf('比劫'), elOf('印枭')]);
        jiTenGods = ['正财', '偏财', '偏印'];
        jiElements = unique([elOf('财星')]);
        xiangExplanation =
          '依《子平真诠·论食神取运》：食神制杀以食伏煞，喜食神与比劫助身，身弱或食过重煞轻时可轻用正印调衡';
        jiExplanation = '食神制杀最忌财星党煞攻身，亦忌偏印夺食破制';
      } else if (ordinaryTenGod === '七杀') {
        if (subPattern === '食神制杀') {
          xiangTenGods = isStrongChart ? ['食神', '比肩'] : ['食神', '比肩', '劫财'];
          xiangElements = unique([elOf('食伤'), elOf('比劫')]);
          jiTenGods = ['正财', '偏财', '偏印', '正官'];
          jiElements = unique([elOf('财星'), elOf('印枭')]);
          xiangExplanation = '依《子平真诠·论偏官取运》：煞用食制以食神制伏七杀为要，身轻兼喜比劫帮身';
          jiExplanation = '食神制杀忌财星党煞、忌印绶夺食（制化并用打架）、忌正官混煞';
        } else if (subPattern === '杀印相生') {
          xiangTenGods = ['正印', '偏印', '比肩'];
          xiangElements = unique([elOf('印枭'), elOf('比劫')]);
          jiTenGods = ['正财', '偏财'];
          jiElements = unique([elOf('财星')]);
          xiangExplanation = '依《子平真诠·论偏官取运》：煞用印绶（杀印相生），最喜印绶化煞生身与身旺比劫福地';
          jiExplanation = '杀印相生最忌财乡破印党煞';
        }
      } else if ((ordinaryTenGod === '正财' || ordinaryTenGod === '偏财') && subPattern === '财格佩印') {
        xiangTenGods = ['正印', '比肩', '正官'];
        xiangElements = unique([elOf('印枭'), elOf('比劫'), elOf('官杀')]);
        jiTenGods = ['七杀', '正财', '偏财'];
        jiElements = unique([elOf('财星')]);
        xiangExplanation =
          '依《子平真诠·论财取运》：财格佩印（身弱财重或财党七煞），首喜印绶比劫扶身、官星通关化财生印';
        jiExplanation = '财格佩印忌再逢旺财破印党煞，亦忌七杀无制攻身';
      } else if (ordinaryTenGod === '比肩' || ordinaryTenGod === '劫财') {
        // 《子平真诠·论建禄月劫》《论阳刃》通用法则：
        // 阳刃格属凶神逆用；建禄／月劫属「月令非用而即用神」，顺逆、相神／忌神与破格审查皆须严格依外取之用神（财官煞食）定夺！
        if (subPattern === '阳刃驾杀') {
          finalPattern.direction = '逆用（凶神）';
          xiangTenGods = isStrongChart ? ['七杀', '正财', '偏财'] : ['七杀', '正印', '偏印'];
          xiangElements = isStrongChart
            ? unique([elOf('官杀'), elOf('财星')])
            : unique([elOf('官杀'), elOf('印枭')]);
          jiTenGods = ['伤官', '食神', '正官'];
          jiElements = unique([elOf('食伤')]);
          xiangExplanation =
            '依《子平真诠·论阳刃取运》：阳刃驾杀以七杀逆用制刃，刃旺煞轻喜财生煞助威，煞重则喜印绶化煞护身';
          jiExplanation = '阳刃驾杀忌食伤过度制煞失权，亦忌正官混煞';
          if (hasVisible('正官')) {
            poGeFactors.push('阳刃驾杀兼透正官，构成「官杀混杂」，减损清纯度');
          }
          if (hasVisible('伤官') && !hasAny('正财', '偏财', '正印', '偏印')) {
            poGeFactors.push('阳刃驾杀透伤官而无财印调停，恐制煞太过或生是非');
          }
        } else if (subPattern === '阳刃用官') {
          finalPattern.direction = '逆用（凶神）';
          xiangTenGods = ['正官', '正财', '偏财', '正印'];
          xiangElements = unique([elOf('官杀'), elOf('财星'), elOf('印枭')]);
          jiTenGods = ['伤官', '食神', '七杀'];
          jiElements = unique([elOf('食伤')]);
          xiangExplanation =
            '依《子平真诠·论阳刃取运》：阳刃用官以正官制刃，喜财星生官、印绶护官与官星得根';
          jiExplanation = '阳刃用官最忌伤官食神克合正官（伤官见官），亦忌七杀混杂';
          if (hasVisible('伤官')) {
            poGeFactors.push('阳刃用官而天干透伤官，构成「伤官见官」，克损制刃之官星');
            if (hasVisible('正财', '偏财')) {
              jiuYingFactors.push('天干透财星通关，化伤生官救应（破中有救，惟仍非清纯无瑕）');
            } else if (hasAny('正财', '偏财')) {
              jiuYingFactors.push('地支藏有财星局部化伤生官，略具救应');
            } else if (hasAny('正印')) {
              jiuYingFactors.push('局中有正印制伤护官救应');
            }
          } else if (activeKeys.some((k) => k !== 'month' && pillars[k].branchMainTenGod === '伤官')) {
            poGeFactors.push('阳刃用官而地支见伤官本气暗伏，略损官星清纯度');
            if (hasAny('正财', '偏财', '正印')) jiuYingFactors.push('局中有财印护官调和');
          }
          if (hasVisible('七杀')) {
            poGeFactors.push('阳刃用官兼透七杀，构成「官杀混杂」，格局不纯');
          } else if (activeKeys.some((k) => k !== 'month' && pillars[k].branchMainTenGod === '七杀')) {
            poGeFactors.push('阳刃用官而地支另见七杀本气，略见「官杀混杂」之象，减损清纯度');
          }
        } else if (subPattern === '阳刃待制') {
          finalPattern.direction = '逆用（凶神）';
          xiangTenGods = ['七杀', '正官'];
          xiangElements = unique([elOf('官杀')]);
          jiTenGods = ['劫财', '比肩', '正财', '偏财'];
          jiElements = unique([elOf('比劫')]);
          xiangExplanation = '依《子平真诠·论阳刃》：阳刃刚烈无制，急喜岁运透出七杀或正官制刃成器';
          jiExplanation = '阳刃无官杀制伏时忌再重见比劫夺财';
          poGeFactors.push('阳刃格无官杀制刃，刚烈未伏须待岁运见官杀立功');
        } else if (subPattern === '木火通明') {
          finalPattern.direction = '月令非用・外取吉神顺用';
          xiangTenGods = ['食神', '伤官', '正财', '偏财'];
          xiangElements = unique([elOf('食伤'), elOf('财星')]);
          jiTenGods = ['正官', '七杀', '偏印'];
          jiElements = unique([elOf('官杀'), elOf('印枭')]);
          xiangExplanation =
            '依《子平真诠·论建禄月劫取运》：春木见火成「木火通明」，外取食伤泄秀顺用，喜食伤与财星流通';
          jiExplanation = '木火通明忌官杀克身混格，亦忌偏印夺食晦火';
          if (hasAny('正官', '七杀')) {
            poGeFactors.push('木火通明而地支暗见官杀，略损通明清纯之气');
          }
          if (hasVisible('偏印')) {
            poGeFactors.push('木火通明透偏印克损食伤秀气');
          }
        } else if (subPattern === '金水相涵') {
          finalPattern.direction = '月令非用・外取吉神顺用';
          xiangTenGods = ['食神', '伤官', '正财', '偏财'];
          xiangElements = unique([elOf('食伤'), elOf('财星')]);
          jiTenGods = ['偏印', '正印'];
          jiElements = unique([elOf('印枭')]);
          xiangExplanation =
            '依《子平真诠·论建禄月劫取运》：秋金遇水成「金水相涵」，外取食伤吐秀顺用，喜食伤与财星流通';
          jiExplanation = '金水相涵忌重土印星克水埋金';
          if (hasVisible('偏印')) {
            poGeFactors.push('金水相涵透偏印夺食，减损清秀之气');
          }
        } else if (subPattern === '禄劫用官') {
          finalPattern.direction = '月令非用・外取吉神顺用';
          const needsYinGuard = !isStrongChart || hasAny('伤官');
          xiangTenGods = needsYinGuard ? ['正官', '正财', '偏财', '正印'] : ['正官', '正财', '偏财'];
          xiangElements = needsYinGuard
            ? unique([elOf('官杀'), elOf('财星'), elOf('印枭')])
            : unique([elOf('官杀'), elOf('财星')]);
          jiTenGods = ['伤官', '食神', '七杀'];
          jiElements = unique([elOf('食伤')]);
          xiangExplanation =
            '依《子平真诠·论建禄月劫取运》：月令禄劫非用，外取正官吉神顺用，喜财星生官、官星植根；见伤官破官时兼喜正印制伤护官';
          jiExplanation = '禄劫用官最忌伤官食神相侮破官（伤官见官），亦忌七杀混杂或官星逢合';
          if (hasVisible('伤官')) {
            poGeFactors.push('建禄／月劫外取正官而天干透伤官，构成「伤官见官」，克损官星清纯度');
            if (hasVisible('正财', '偏财')) {
              jiuYingFactors.push('天干透财星通关，化伤生官救应（破中有救，惟仍非清纯无瑕）');
            } else if (hasAny('正财', '偏财')) {
              jiuYingFactors.push('地支藏有财星局部化伤生官，略具救应');
            } else if (hasAny('正印')) {
              jiuYingFactors.push('局中有正印制伤护官救应');
            }
          } else if (activeKeys.some((k) => k !== 'month' && pillars[k].branchMainTenGod === '伤官')) {
            poGeFactors.push('建禄／月劫用官而地支见伤官本气暗伏，略损官星清纯度');
            if (hasAny('正财', '偏财', '正印')) jiuYingFactors.push('局中有财印护官调和');
          }
          if (hasVisible('食神') && !hasVisible('伤官') && !hasVisible('正财', '偏财')) {
            purityFlaws.push('禄劫用官见食神泄身牵制官星且无财通关，清纯度略减');
          }
          if (hasVisible('七杀')) {
            poGeFactors.push('建禄／月劫用官兼透七杀，构成「官杀混杂」，格局不纯');
            if (hasAny('食神', '伤官')) jiuYingFactors.push('局中见食伤可去留舒配，待岁运去煞留官');
          } else if (activeKeys.some((k) => k !== 'month' && pillars[k].branchMainTenGod === '七杀')) {
            poGeFactors.push('建禄／月劫用官而地支另见七杀本气，略见「官杀混杂」之象，减损清纯度');
          }
        } else if (subPattern === '禄劫用财带食伤') {
          finalPattern.direction = '月令非用・外取吉神顺用';
          xiangTenGods = ['正财', '偏财', '食神', '伤官'];
          xiangElements = unique([elOf('财星'), elOf('食伤')]);
          jiTenGods = ['比肩', '劫财', '偏印', '正官'];
          jiElements = unique([elOf('比劫'), elOf('印枭')]);
          xiangExplanation =
            '依《子平真诠·论建禄月劫取运》：禄劫外取财星顺用兼带食伤化劫生财，喜财星与食伤流通';
          jiExplanation = '忌比劫重见夺财、偏印夺食断财源；带食伤见正官反生是非';
          if (hasVisible('偏印')) {
            poGeFactors.push('禄劫用财带食伤而透偏印，防枭神夺食断财源');
            if (hasVisible('正财', '偏财')) jiuYingFactors.push('财星透干制枭护食，破中有救');
          }
        } else if (subPattern === '禄劫用财') {
          finalPattern.direction = '月令非用・外取吉神顺用';
          xiangTenGods = ['正财', '偏财', '食神', '伤官', '正官'];
          xiangElements = unique([elOf('财星'), elOf('食伤'), elOf('官杀')]);
          jiTenGods = ['比肩', '劫财'];
          jiElements = unique([elOf('比劫')]);
          xiangExplanation =
            '依《子平真诠·论建禄月劫取运》：禄劫外取财星顺用，须防月令比劫夺财，首喜食伤化劫生财或官星制劫护财';
          jiExplanation = '最忌比劫无制直接夺财';
          if (!hasAny('正官', '七杀', '食神', '伤官')) {
            poGeFactors.push('禄劫用财而局中无食伤化劫、亦无官杀护财，月令比劫旺极恐夺财');
          } else if (hasVisible('比肩', '劫财')) {
            poGeFactors.push('禄劫用财又透比劫，分财竞夺明显');
            if (hasAny('正官', '七杀')) jiuYingFactors.push('局中有官杀制伏比劫护财');
          }
        } else if (subPattern === '禄劫用煞') {
          finalPattern.direction = '月令非用・外取凶神逆用';
          if (hasAny('食神')) {
            xiangTenGods = ['食神', '七杀', '比肩'];
            xiangElements = unique([elOf('食伤'), elOf('官杀')]);
            jiTenGods = ['正财', '偏财', '偏印'];
            jiElements = unique([elOf('财星')]);
            xiangExplanation =
              '依《子平真诠·论建禄月劫取运》：禄劫外取七杀逆用且见食神制煞，喜食神制伏与七杀均衡';
            jiExplanation = '禄劫用煞带食制忌财星党煞，亦忌偏印夺食破制';
            if (hasVisible('偏印')) poGeFactors.push('禄劫用煞带食制而透偏印，防枭神夺食破制');
          } else if (hasAny('正印', '偏印')) {
            xiangTenGods = ['七杀', '正印', '偏印'];
            xiangElements = unique([elOf('官杀'), elOf('印枭')]);
            jiTenGods = ['正财', '偏财'];
            jiElements = unique([elOf('财星')]);
            xiangExplanation =
              '依《子平真诠·论建禄月劫取运》：禄劫外取七杀逆用且见印绶化煞，喜印化煞生身';
            jiExplanation = '禄劫用煞配印最忌财星破印党煞';
          } else {
            xiangTenGods = ['食神', '正印', '七杀'];
            xiangElements = unique([elOf('食伤'), elOf('印枭'), elOf('官杀')]);
            jiTenGods = ['正财', '偏财'];
            jiElements = unique([elOf('财星')]);
            xiangExplanation =
              '依《子平真诠·论建禄月劫取运》：禄劫外取七杀逆用，急喜食神制伏或印绶化煞';
            jiExplanation = '七杀无制忌财星党煞攻身';
            poGeFactors.push('禄劫用煞而局中缺食伤制伏亦无印星化煞，七杀无制压力偏重');
          }
        } else if (subPattern === '禄劫用食伤泄秀') {
          finalPattern.direction = hasVisible('食神') ? '月令非用・外取吉神顺用' : '月令非用・外取凶神逆用';
          xiangTenGods = ['食神', '伤官', '正财', '偏财'];
          xiangElements = unique([elOf('食伤'), elOf('财星')]);
          jiTenGods = ['偏印', '正官'];
          jiElements = unique([elOf('印枭')]);
          xiangExplanation =
            '依《子平真诠·论建禄月劫取运》：禄劫外取食伤泄秀，喜食伤吐秀与财星转化';
          jiExplanation = '禄劫用食伤忌偏印夺食克伤，透伤官者亦忌无化解之正官';
          if (hasVisible('偏印')) poGeFactors.push('禄劫用食伤泄秀而透偏印，防枭神夺食损秀');
        } else {
          finalPattern.direction = '月令无用・待透取用';
          xiangTenGods = ['正官', '正财', '偏财', '食神'];
          xiangElements = unique([elOf('官杀'), elOf('财星'), elOf('食伤')]);
          jiTenGods = ['比肩', '劫财', '偏印'];
          jiElements = unique([elOf('比劫')]);
          xiangExplanation =
            '依《子平真诠·论建禄月劫》：月令比劫本身非用神，原局尚无财官煞食透出，须待岁运引透财官食伤以立用';
          jiExplanation = '忌满盘比劫无财官食伤出干，致劳碌难聚大成';
        }
      }
    }

    // 去重整理各因子列表
    const finalChengGe = unique(chengGeFactors);
    const finalPoGe = unique([...poGeFactors, ...purityFlaws]);
    const finalJiuYing = unique(jiuYingFactors);

    // 4. 严格综合成败与清纯度评定
    let patternStatus: GeJuResult['patternStatus'];
    let purityLevel: GeJuResult['purityLevel'];
    const isSevereWeakShiShen =
      !primarySpecial &&
      ordinaryTenGod === '食神' &&
      (wangshuai.strengthLevel === '身弱' || wangshuai.strengthLevel === '极弱（从格候选）');
    const isWeakYinLayeredDamage =
      !primarySpecial &&
      ordinaryTenGod === '正印' &&
      !isStrongChart &&
      hasVisible('正财', '偏财') &&
      nonDayKeys.filter((k) => pillars[k].tenGod === '伤官' || pillars[k].tenGod === '食神').length >= 2 &&
      !hasVisible('比肩', '劫财');
    const hasHeavyUnmitigatedFlaw =
      (poGeFactors.length >= 3 && finalJiuYing.length <= 1) ||
      (isSevereWeakShiShen && finalJiuYing.length <= 1) ||
      isWeakYinLayeredDamage ||
      (clashPairs.length >= 2 && finalJiuYing.length < clashPairs.length);

    if (poGeFactors.length === 0 && purityFlaws.length === 0 && finalChengGe.length > 0) {
      patternStatus = '成格清纯';
      purityLevel = finalChengGe.length >= 2 && !isZaQiMonth ? '上清' : '清纯';
    } else if (
      (poGeFactors.length > 0 || purityFlaws.length > 0) &&
      finalJiuYing.length > 0 &&
      finalChengGe.length > 0 &&
      !hasHeavyUnmitigatedFlaw
    ) {
      patternStatus = '成格有救应';
      purityLevel = '次清';
    } else if ((poGeFactors.length > 0 || purityFlaws.length > 0) && finalChengGe.length > 0) {
      patternStatus = '成中有瑕';
      purityLevel = poGeFactors.length > 0 ? '混杂' : '次清';
    } else if (poGeFactors.length > 0) {
      patternStatus = '破格待救';
      purityLevel = '破损';
    } else if (purityFlaws.length > 0) {
      patternStatus = '成中有瑕';
      purityLevel = '次清';
    } else {
      patternStatus = '杂格/未定';
      purityLevel = '次清';
    }

    // 5. 岁运对格局成败之动态影响（含《子平真诠》行运成格变格・支中喜忌逢运透清）
    const luckPatternChange: string[] = [];
    const inspectLuckTransform = (label: string, stem: string | null, branch: string | null) => {
      if (!stem || !branch) return;
      // 5a. 支中喜忌逢运透清：原局月令藏干未透，而大运／流年天干恰好引透
      const hiddenHit = monthHiddenStems.find((h) => !h.transparent && h.stem === stem);
      if (hiddenHit) {
        luckPatternChange.push(
          `${label}干「${stem}」引透月令${monthBranch}所藏${hiddenHit.label}（${hiddenHit.tenGod}），属《子平真诠·论支中喜忌逢运透清》之行运透清成格／变格节点`
        );
      }
      // 5b. 岁运地支与原局月令凑成三合／三会局
      const combinedBranches = unique([...allBranches, branch]);
      for (const g of allComboGroups) {
        if (
          g.branches.includes(monthBranch) &&
          g.branches.includes(branch) &&
          !g.branches.every((b) => allBranches.includes(b)) &&
          g.branches.every((b) => combinedBranches.includes(b))
        ) {
          luckPatternChange.push(
            `${label}支「${branch}」与原局凑成「${g.label}」引动月令变格（《子平真诠·论行运成格变格》）`
          );
        }
      }
      // 5c. 岁运冲月令提纲或六合解原局刑冲
      if (branchesClash(branch, monthBranch)) {
        luckPatternChange.push(`${label}支「${branch}」直冲月令提纲${monthBranch}，主事业框架或环境显着变动`);
      } else if (hasBranchClashOrPunishment) {
        const clashedBranches = new Set(clashPairs.flatMap((p) => [p.a.branch, p.b.branch]));
        for (const cb of clashedBranches) {
          const solveCombo = branchesSixCombine(branch, cb);
          if (solveCombo) {
            luckPatternChange.push(
              `${label}支「${branch}」与原局受冲支${cb}成「${solveCombo.label}」，具会合解冲救应之效`
            );
            break;
          }
        }
      }
    };

    const evalGeJuLuck = (label: string, stem: string | null, branch: string | null): string => {
      if (!stem || !branch) return `${label}未定位`;
      const sGod = getTenGod(dayStem, stem);
      const sEl = STEM_ELEMENT[stem];
      const bEl = BRANCH_ELEMENT[branch];
      const hitsXiang = xiangTenGods.includes(sGod) || xiangElements.includes(sEl) || xiangElements.includes(bEl);
      const hitsJi = jiTenGods.includes(sGod) || jiElements.includes(sEl) || jiElements.includes(bEl);
      if (hitsXiang && !hitsJi) {
        return `${label}${stem}${branch}（天干${sGod}）助旺格局相神，有利地位跃升、事业框架扩展与成格发挥`;
      }
      if (hitsJi && !hitsXiang) {
        return `${label}${stem}${branch}（天干${sGod}）触及格局忌神，须防破格干扰、变动或名利耗损`;
      }
      if (hitsXiang && hitsJi) {
        return `${label}${stem}${branch}（天干${sGod}）成败互见，机会与竞争并存，宜把握主业合规守正`;
      }
      return `${label}${stem}${branch}（天干${sGod}）对主格局呈中性过渡`;
    };

    if (timing.available) {
      inspectLuckTransform('大运', timing.dayunStem, timing.dayunBranch);
      inspectLuckTransform(`${timing.targetYear ?? ''}流年`, timing.liunianStem, timing.liunianBranch);
    }

    const timingAssessment: GeJuResult['timingAssessment'] = timing.available
      ? {
          available: true,
          dayunEffect: evalGeJuLuck('当前大运', timing.dayunStem, timing.dayunBranch),
          liunianEffect: evalGeJuLuck(`${timing.targetYear ?? ''}流年`, timing.liunianStem, timing.liunianBranch),
          summary: `${evalGeJuLuck('大运', timing.dayunStem, timing.dayunBranch)}；${evalGeJuLuck('流年', timing.liunianStem, timing.liunianBranch)}。${luckPatternChange.length ? `【行运成格变格】${luckPatternChange.join('；')}。` : ''}`,
          subPatternLuckRule,
          luckPatternChange: unique(luckPatternChange),
        }
      : {
          available: false,
          dayunEffect: '未提供岁运定位',
          liunianEffect: '未提供岁运定位',
          summary: '当前未定位具体岁运，仅评估原局格局成败。',
          subPatternLuckRule,
          luckPatternChange: [],
        };

    const uniqueCompanions = unique(companionPatterns);
    const careerAndHierarchyNote =
      patternStatus === '成格清纯'
        ? `主格「${finalPattern.name}」（子格：${subPattern}）${purityLevel}成格、原局安稳无刑冲破损，社会角色清晰，具备较佳的事业框架与层次上升空间。`
        : patternStatus === '成格有救应'
          ? `主格「${finalPattern.name}」（子格：${subPattern}）虽有${hasBranchClashOrPunishment ? '地支刑冲交战' : '格局瑕疵'}${uniqueCompanions.length ? `，兼见「${uniqueCompanions.join('、')}」` : ''}，不属清纯无瑕之贵格，但原局具备救应机制，属于「破中有救、历练成器」之象——非坐享其成之清贵，而是在变动磨砺与实务整合中建立专业权威与事业地位。`
          : patternStatus === '成中有瑕'
            ? `主格「${finalPattern.name}」（子格：${subPattern}）成败并见，并非纯粹清格，宜在岁运逢相神「${xiangTenGods.slice(0, 3).join('、')}」去病取清时发力。`
            : `主格「${finalPattern.name}」（子格：${subPattern}）当前偏弱或破格待救，重在行运补足相神「${xiangElements.join('、')}」以稳固职业与平台。`;

    const classicalCitations = buildGeJuCitations(
      finalPattern.name,
      patternStatus,
      Boolean(primarySpecial),
      {
        basePatternName: ordinaryBaseName,
        isZaQi: isZaQiMonth && !primarySpecial,
        hasBranchClashOrPunishment,
        hasTransformation: Boolean(patternTransformation?.triggered),
        hasPositionOrderFinding: positionAndOrderAudit.length > 0,
        hasLuckChange: luckPatternChange.length > 0,
        subPattern,
        isJinShuiShangGuan:
          dayElement === '金' &&
          (ordinaryBaseName === '伤官格' ||
            finalPattern.name.includes('伤官') ||
            (new Set(['亥', '子']).has(monthBranch) && hasVisible('伤官'))),
        isCaiPeiYin:
          (ordinaryBaseName === '正财格' || ordinaryBaseName === '偏财格') &&
          (subPattern.includes('佩印') || subPattern.includes('煞印') || subPattern.includes('杀印')),
        hasShiShenQiLu: specialPatterns.some((s) => s.name.includes('食神骑禄')),
      }
    );

    const formatTenGodsWithEl = (
      gods: string[],
      allowedEls: WuXingElement[],
      noteOnExcluded?: string,
      xiangEls: WuXingElement[] = []
    ): string => {
      const mapEl = (g: string): WuXingElement | '' => {
        if (g === '比肩' || g === '劫财') return dayElement;
        if (g === '正印' || g === '偏印') return GENERATED_BY[dayElement];
        if (g === '食神' || g === '伤官') return GENERATES[dayElement];
        if (g === '正财' || g === '偏财') return CONTROLS[dayElement];
        if (g === '正官' || g === '七杀') return CONTROLLED_BY[dayElement];
        return '';
      };
      return gods
        .map((g) => {
          const el = mapEl(g);
          if (!el) return g;
          if (noteOnExcluded && !allowedEls.includes(el)) {
            const reason = xiangEls.includes(el) ? '同属相神五行、唯忌无制夺食或失衡' : noteOnExcluded;
            return `${g}(${el}・${reason})`;
          }
          return `${g}(${el})`;
        })
        .join('、');
    };

    const smKey = hasHour ? `${dayStem}日${pillars.hour.ganzhi}` : '';
    const smEntry = hasHour
      ? (sanMingRaw.entries as Record<string, {
          generalPoem: string;
          generalProse: string;
          dayPillarClauses: Record<string, string>;
        }>)[smKey]
      : undefined;
    const sanMingDayHour: GeJuResult['sanMingDayHour'] = hasHour && smEntry
      ? {
          source: sanMingRaw.source,
          chapter: sanMingRaw.chapter,
          sourceType: 'verbatim_classic',
          auxiliaryOnly: true,
          key: smKey,
          dayPillar: pillars.day.ganzhi,
          hourPillar: pillars.hour.ganzhi,
          generalPoem: smEntry.generalPoem,
          generalProse: smEntry.generalProse,
          ...(smEntry.dayPillarClauses?.[pillars.day.ganzhi]
            ? { dayPillarClause: smEntry.dayPillarClauses[pillars.day.ganzhi] }
            : {}),
          applicableConditions: sanMingRaw.applicableConditions,
          exceptions: [...sanMingRaw.exceptions],
        }
      : undefined;

    const baseResult: Omit<GeJuResult, 'verifiedClaims'> = {
      school: '传统格局派（书房派／子平派）',
      classics: ['《子平真诠》', '《子平正宗》', '《神峰通考》', '《三命通会》（论十干坐十二时辰辅助参考）'],
      monthBranch,
      monthHiddenStems,
      monthCommander,
      primaryPattern: finalPattern,
      patternTransformation,
      positionAndOrderAudit,
      companionPatterns: uniqueCompanions,
      specialPatterns,
      patternStatus,
      purityLevel,
      chengGeFactors: finalChengGe,
      poGeFactors: finalPoGe,
      jiuYingFactors: finalJiuYing,
      xiangShen: {
        tenGods: xiangTenGods,
        elements: xiangElements,
        explanation: xiangExplanation,
      },
      jiShen: {
        tenGods: jiTenGods,
        elements: jiElements,
        explanation: jiExplanation,
      },
      careerAndHierarchyNote,
      ...(sanMingDayHour ? { sanMingDayHour } : {}),
      timingAssessment,
      classicalCitations,
      detailedSummary: `依《子平真诠》《子平正宗》定为「${finalPattern.name}」（子格：${subPattern}，${finalPattern.direction}），格局评定「${patternStatus}・${purityLevel}」。${finalPattern.ruleBasis}。相神喜【${formatTenGodsWithEl(xiangTenGods, xiangElements)}】，忌【${formatTenGodsWithEl(jiTenGods, jiElements, '同属格局五行、忌混杂', xiangElements)}】。${careerAndHierarchyNote}`,
    };
    return {
      ...baseResult,
      verifiedClaims: buildGeJuVerifiedClaims(pillars, baseResult, classicalCitations),
    };
  }
}
