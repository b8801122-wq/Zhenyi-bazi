import { buildGeJuCitations } from './classics-citations';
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
  getElementForTenGodGroup,
  getTenGod,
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
const YANG_REN_BRANCH: Record<string, string> = {
  甲: '卯',
  丙: '午',
  戊: '午',
  庚: '酉',
  壬: '子',
};

function tenGodToPatternName(tenGod: string, dayStem: string, monthBranch: string): {
  name: string;
  direction: '顺用（吉神）' | '逆用（凶神）';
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
    case '比肩': return { name: '建禄格', direction: '逆用（凶神）' };
    case '劫财':
      return YANG_REN_BRANCH[dayStem] === monthBranch
        ? { name: '阳刃格', direction: '逆用（凶神）' }
        : { name: '月劫格', direction: '逆用（凶神）' };
    default: return { name: '杂气格', direction: '顺用（吉神）' };
  }
}

export class GeJuAnalyzer {
  analyze(
    pillars: Record<PillarKey, SchoolPillarInfo>,
    wangshuai: WangShuaiResult,
    timing: TimingContext
  ): GeJuResult {
    const dayStem = pillars.day.stem;
    const dayElement = pillars.day.stemElement;
    const monthBranch = pillars.month.branch;
    const isZaQiMonth = ZAQI_BRANCHES.has(monthBranch);
    const otherStems = [pillars.year.stem, pillars.month.stem, pillars.hour.stem];
    const allBranches = PILLAR_KEYS.map((k) => pillars[k].branch);

    // 统计透干十神与地支本气十神
    const visibleTenGods = [pillars.year.tenGod, pillars.month.tenGod, pillars.hour.tenGod];
    const allTenGods = [
      ...visibleTenGods,
      ...PILLAR_KEYS.map((k) => pillars[k].branchMainTenGod),
    ];
    const hasVisible = (...gods: string[]) => visibleTenGods.some((g) => gods.includes(g));
    const hasAny = (...gods: string[]) => allTenGods.some((g) => gods.includes(g));

    // 1. 月令藏干透干分析（《子平真诠》取格正法，含辰戌丑未杂气辨识）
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
    let ordinaryDirection: '顺用（吉神）' | '逆用（凶神）' | '特殊顺势';
    let ordinarySource: string;
    let ordinaryBasis: string;

    const withZaQiPrefix = (baseName: string, isBiJiePattern: boolean): string => {
      if (!isZaQiMonth || isBiJiePattern || baseName.startsWith('杂气')) return baseName;
      return `杂气${baseName}`;
    };

    if (mainHidden && (mainHidden.tenGod === '比肩' || mainHidden.tenGod === '劫财')) {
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
    } else if (mainHidden?.transparent) {
      const mapped = tenGodToPatternName(mainHidden.tenGod, dayStem, monthBranch);
      ordinaryBaseName = mapped.name;
      ordinaryName = withZaQiPrefix(mapped.name, false);
      ordinaryTenGod = mainHidden.tenGod;
      ordinaryDirection = mapped.direction;
      ordinarySource = isZaQiMonth ? '杂气月令本气透干' : '月令本气透干';
      ordinaryBasis = `月支${monthBranch}${isZaQiMonth ? '（杂气四墓库）' : ''}本气${mainHidden.stem}(${mainHidden.tenGod})清透于天干，立「${ordinaryName}」`;
      for (const t of transparentEntries.slice(1)) {
        if (t.tenGod !== mainHidden.tenGod) {
          companionPatterns.push(`兼格：${tenGodToPatternName(t.tenGod, dayStem, monthBranch).name}`);
        }
      }
    } else if (transparentEntries.length > 0) {
      const nonBiJie = transparentEntries.find((t) => t.tenGod !== '比肩' && t.tenGod !== '劫财') ?? transparentEntries[0];
      const mapped = tenGodToPatternName(nonBiJie.tenGod, dayStem, monthBranch);
      ordinaryBaseName = mapped.name;
      ordinaryName = withZaQiPrefix(mapped.name, false);
      ordinaryTenGod = nonBiJie.tenGod;
      ordinaryDirection = mapped.direction;
      ordinarySource = isZaQiMonth ? `杂气月令${nonBiJie.label}透干` : `月令${nonBiJie.label}透干`;
      ordinaryBasis = `月支${monthBranch}${isZaQiMonth ? '（杂气四墓库）' : ''}本气未透，由${nonBiJie.label}${nonBiJie.stem}(${nonBiJie.tenGod})透干立「${ordinaryName}」`;
      if (mainHidden) {
        companionPatterns.push(`月令本气潜在：${tenGodToPatternName(mainHidden.tenGod, dayStem, monthBranch).name}`);
      }
      purityFlaws.push(`月令本气未透而借${nonBiJie.label}立格，气势不如本气清透专一`);
    } else {
      const fallbackGod = mainHidden?.tenGod ?? pillars.month.branchMainTenGod;
      const mapped = tenGodToPatternName(fallbackGod, dayStem, monthBranch);
      ordinaryBaseName = mapped.name;
      ordinaryName = withZaQiPrefix(mapped.name, false);
      ordinaryTenGod = fallbackGod;
      ordinaryDirection = mapped.direction;
      ordinarySource = isZaQiMonth ? '杂气月令本气藏而不透' : '月令本气藏而不透';
      ordinaryBasis = `月支${monthBranch}${isZaQiMonth ? '属四墓库杂气，' : ''}所藏皆未透干，依《子平真诠》径以月支本气${mainHidden?.stem ?? ''}(${fallbackGod})立「${ordinaryName}」`;
      if (isZaQiMonth) {
        purityFlaws.push(`月令${monthBranch}为四墓库杂气且藏干皆未透出天干，格神气杂未显清透`);
      }
    }

    // 2. 特殊格与外格检核（化气、专旺、从格、魁罡、金神）
    const specialPatterns: SpecialPatternCandidate[] = [];

    // 2a. 五合化气格
    for (const adjKey of ['month', 'hour'] as const) {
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

    // 2c. 从格
    if (wangshuai.strengthLevel === '极弱（从格候选）') {
      const q = wangshuai.quantitative;
      let congName = '从势格';
      let favs: WuXingElement[] = [GENERATES[dayElement], CONTROLS[dayElement], CONTROLLED_BY[dayElement]];
      if (q.wealthElementScore >= q.officerElementScore * 1.25 && q.wealthElementScore >= q.outputElementScore * 1.25) {
        congName = '从财格';
        favs = [CONTROLS[dayElement], GENERATES[dayElement]];
      } else if (q.officerElementScore >= q.wealthElementScore * 1.25 && q.officerElementScore >= q.outputElementScore * 1.25) {
        congName = '从杀格（从官格）';
        favs = [CONTROLLED_BY[dayElement], CONTROLS[dayElement]];
      } else if (q.outputElementScore >= q.wealthElementScore * 1.25 && q.outputElementScore >= q.officerElementScore * 1.25) {
        congName = '从儿格';
        favs = [GENERATES[dayElement], CONTROLS[dayElement]];
      }
      specialPatterns.push({
        name: congName,
        category: '从格',
        status: wangshuai.threeGains.deDi.rootCount === 0 ? '成立' : '假成/条件成立',
        basis: `日主失令无根（自党占比 ${(q.selfRatio * 100).toFixed(1)}%），弃命顺从全局旺势立「${congName}」`,
        favorableElements: favs,
        unfavorableElements: [dayElement, GENERATED_BY[dayElement]],
      });
    }

    // 2d. 外格兼象（魁罡格、金神格）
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
    if (JINSHEN_HOURS.has(pillars.hour.ganzhi) && (dayStem === '甲' || dayStem === '己')) {
      specialPatterns.push({
        name: '金神格',
        category: '外格兼象',
        status: hasAny('正官', '七杀', '食神', '伤官') && (allBranches.includes('巳') || allBranches.includes('午') || otherStems.includes('丙') || otherStems.includes('丁')) ? '成立' : '兼象',
        basis: `${dayStem}日生于${pillars.hour.ganzhi}时犯金神，须行火乡或原局有丙丁火制伏方发大贵`,
        favorableElements: ['火', '木'],
        unfavorableElements: ['水'],
      });
    }

    // 3. 格局成败、破格与救应分析（《子平真诠》与《子平正宗》严格审格体系）
    const primarySpecial = specialPatterns.find((s) => s.category !== '外格兼象' && s.status === '成立');
    const finalPattern = primarySpecial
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
          jiExplanation = '最忌伤官见官破格，次忌七杀混杂官星';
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
          xiangTenGods = ['正官', '七杀', '比肩'];
          xiangElements = unique([elOf('官杀'), elOf('比劫')]);
          jiTenGods = ['正财', '偏财'];
          jiElements = unique([elOf('财星')]);
          xiangExplanation = '正印为吉神宜顺用：首喜官杀生印（官印相生／杀印相生），身旺印足方可兼配食伤泄秀';
          jiExplanation = '最忌财星克印（贪财坏印），亦忌伤官食神无制暗生财星、泄气碍官';
          if (hasAny('正官', '七杀')) chengGeFactors.push('局见官杀生印，贵气有源');

          // 1) 天干透财：明克印星
          if (hasVisible('正财', '偏财')) {
            poGeFactors.push('财星透干克印，构成贪财坏印之嫌');
            if (hasAny('比肩', '劫财')) jiuYingFactors.push('局中有比劫制财护印');
            else if (hasAny('正官', '七杀')) jiuYingFactors.push('局中有官杀通关，化财生印');
          }

          // 2) 地支财星贴克／暗损月令印星（如日支寅木偏财紧贴克月支未土正印）
          const branchWealthAttackers = (['year', 'day', 'hour'] as const)
            .map((k) => pillars[k])
            .filter(
              (p) =>
                (p.branchMainTenGod === '正财' || p.branchMainTenGod === '偏财') &&
                CONTROLS[p.branchElement] === pillars.month.branchElement
            );
          if (branchWealthAttackers.length > 0) {
            const labels = branchWealthAttackers.map((p) => `${p.label}支${p.branch}(${p.branchMainTenGod})`).join('、');
            poGeFactors.push(`地支${labels}暗克月令${monthBranch}印星，虽未透干仍损印格清纯`);
            const clashingBiJie = PILLAR_KEYS.map((k) => pillars[k]).filter(
              (p) =>
                (p.branchMainTenGod === '比肩' || p.branchMainTenGod === '劫财') &&
                branchWealthAttackers.some((w) => branchesClash(p.branch, w.branch))
            );
            if (clashingBiJie.length > 0) {
              jiuYingFactors.push(
                `局见${clashingBiJie.map((p) => `${p.label}支${p.branch}(${p.branchMainTenGod})`).join('、')}冲制财星护印，减轻暗财损印之患`
              );
            } else if (hasAny('比肩', '劫财')) {
              jiuYingFactors.push('局中有比劫帮身制财护印');
            }
            if (hasAny('正官', '七杀')) {
              jiuYingFactors.push('局中见官杀通关（财生官杀、官杀生印），化解地支财克印，属于破中有救');
            }
          }

          // 3) 印格透伤官／食神（依《子平真诠》：身旺可借泄秀但损清纯，身弱则泄气生财损印）
          const visibleShiShang = (['year', 'month', 'hour'] as const)
            .map((k) => pillars[k])
            .filter((p) => p.tenGod === '伤官' || p.tenGod === '食神');
          if (visibleShiShang.length > 0) {
            const ssText = visibleShiShang.map((p) => `${p.label}干${p.stem}(${p.tenGod})`).join('、');
            const hasShangGuan = visibleShiShang.some((p) => p.tenGod === '伤官');
            companionPatterns.push(hasShangGuan ? '带伤官泄秀' : '带食神泄秀');
            if (isStrongChart) {
              purityFlaws.push(
                `印格透${ssText}：身强虽可借其泄秀展才，但依《子平真诠》正印本喜官印纯粹，伤食既泄气又暗生财星且碍官杀，减损格局清纯度`
              );
            } else {
              poGeFactors.push(`身偏弱而印格透${ssText}，既泄印气又暗生财星，损正印格清用`);
              if (hasAny('正官', '七杀') || hasAny('比肩', '劫财')) {
                jiuYingFactors.push('局中有印比或官杀扶护，可缓冲伤食泄气');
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
          xiangExplanation = '偏印（枭神）为凶神宜逆用：喜财星制枭留清，或身弱以枭化杀';
          jiExplanation = '最忌见食神无财护卫，形成枭神夺食破格';
          if (hasAny('偏财', '正财')) chengGeFactors.push('财星制枭，偏印有制转化为专业谋略');
          if (hasAny('食神')) {
            poGeFactors.push('偏印格逢食神，易触发枭神夺食');
            if (hasAny('偏财', '正财')) jiuYingFactors.push('局中有财星制枭护食，转凶为吉');
          }
          break;
        }
        case '食神': {
          xiangTenGods = ['正财', '偏财', '比肩'];
          xiangElements = unique([elOf('财星'), elOf('比劫')]);
          jiTenGods = ['偏印'];
          jiElements = unique([elOf('印枭')]);
          xiangExplanation = '食神为吉神宜顺用：最喜食神生财（富贵双全），见杀则喜食神制杀';
          jiExplanation = '最忌偏印夺食（枭神夺食）';
          if (hasAny('正财', '偏财')) chengGeFactors.push('食神生财，福禄丰厚');
          if (hasAny('七杀')) chengGeFactors.push('食神制杀，化险为权');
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
          if (hasVisible('正官')) {
            poGeFactors.push('伤官见官，为格局大忌（金水伤官见官调候例外）');
            if (hasAny('正财', '偏财')) jiuYingFactors.push('局中有财星通关，化伤生官');
            else if (hasAny('正印')) jiuYingFactors.push('局中有正印制伤护官');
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

    // 3b. 全盘地支刑冲交战严格审格（《子平真诠》《子平正宗》审清纯要义）
    const branchSet = new Set(allBranches);
    const hasYinSiShen = branchSet.has('寅') && branchSet.has('巳') && branchSet.has('申');
    const hasChouXuWei = branchSet.has('丑') && branchSet.has('戌') && branchSet.has('未');
    const hasZiMao = branchSet.has('子') && branchSet.has('卯');

    const clashPairs: Array<{ a: SchoolPillarInfo; b: SchoolPillarInfo; hitsMonth: boolean }> = [];
    for (let i = 0; i < PILLAR_KEYS.length; i++) {
      for (let j = i + 1; j < PILLAR_KEYS.length; j++) {
        const a = pillars[PILLAR_KEYS[i]];
        const b = pillars[PILLAR_KEYS[j]];
        if (branchesClash(a.branch, b.branch)) {
          clashPairs.push({ a, b, hitsMonth: a.key === 'month' || b.key === 'month' });
        }
      }
    }

    const sixCombos: Array<{ a: SchoolPillarInfo; b: SchoolPillarInfo; label: string }> = [];
    for (let i = 0; i < PILLAR_KEYS.length; i++) {
      for (let j = i + 1; j < PILLAR_KEYS.length; j++) {
        const a = pillars[PILLAR_KEYS[i]];
        const b = pillars[PILLAR_KEYS[j]];
        const combo = branchesSixCombine(a.branch, b.branch);
        if (combo) sixCombos.push({ a, b, label: combo.label });
      }
    }

    let hasBranchClashOrPunishment = false;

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

    for (const pair of clashPairs) {
      hasBranchClashOrPunishment = true;
      const desc = `${pair.a.label}支${pair.a.branch}(${pair.a.branchMainTenGod})冲${pair.b.label}支${pair.b.branch}(${pair.b.branchMainTenGod})`;
      if (pair.hitsMonth) {
        poGeFactors.push(`月令提纲逢冲（${desc}），格根受动摇`);
      } else {
        poGeFactors.push(`原局地支相冲（${desc}），刑冲交战损格局安稳与清纯`);
      }
    }

    if (hasBranchClashOrPunishment && sixCombos.length > 0) {
      const involvedBranches = new Set<string>([
        ...(hasYinSiShen ? ['寅', '巳', '申'] : []),
        ...(hasChouXuWei ? ['丑', '戌', '未'] : []),
        ...clashPairs.flatMap((p) => [p.a.branch, p.b.branch]),
      ]);
      const mitigating = sixCombos.filter((c) => involvedBranches.has(c.a.branch) || involvedBranches.has(c.b.branch));
      if (mitigating.length > 0) {
        jiuYingFactors.push(
          `地支见${mitigating.map((m) => `${m.a.label}${m.a.branch}与${m.b.label}${m.b.branch}成「${m.label}」`).join('、')}合绊牵制刑冲之势，构成破中有救、历练成器之象`
        );
      }
    }

    // 去重整理各因子列表
    const finalChengGe = unique(chengGeFactors);
    const finalPoGe = unique([...poGeFactors, ...purityFlaws]);
    const finalJiuYing = unique(jiuYingFactors);

    // 4. 严格综合成败与清纯度评定
    let patternStatus: GeJuResult['patternStatus'];
    let purityLevel: GeJuResult['purityLevel'];

    if (poGeFactors.length === 0 && purityFlaws.length === 0 && finalChengGe.length > 0) {
      patternStatus = '成格清纯';
      purityLevel = finalChengGe.length >= 2 && !isZaQiMonth ? '上清' : '清纯';
    } else if ((poGeFactors.length > 0 || purityFlaws.length > 0) && finalJiuYing.length > 0 && finalChengGe.length > 0) {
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

    // 5. 岁运对格局成败之动态影响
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

    const timingAssessment = timing.available
      ? {
          available: true,
          dayunEffect: evalGeJuLuck('当前大运', timing.dayunStem, timing.dayunBranch),
          liunianEffect: evalGeJuLuck(`${timing.targetYear ?? ''}流年`, timing.liunianStem, timing.liunianBranch),
          summary: `${evalGeJuLuck('大运', timing.dayunStem, timing.dayunBranch)}；${evalGeJuLuck('流年', timing.liunianStem, timing.liunianBranch)}。`,
        }
      : {
          available: false,
          dayunEffect: '未提供岁运定位',
          liunianEffect: '未提供岁运定位',
          summary: '当前未定位具体岁运，仅评估原局格局成败。',
        };

    const uniqueCompanions = unique(companionPatterns);
    const careerAndHierarchyNote =
      patternStatus === '成格清纯'
        ? `主格「${finalPattern.name}」${purityLevel}成格、原局安稳无刑冲破损，社会角色清晰，具备较佳的事业框架与层次上升空间。`
        : patternStatus === '成格有救应'
          ? `主格「${finalPattern.name}」虽有${hasBranchClashOrPunishment ? '地支刑冲交战' : '格局瑕疵'}${uniqueCompanions.length ? `，兼见「${uniqueCompanions.join('、')}」` : ''}，不属清纯无瑕之贵格，但原局具备救应机制，属于「破中有救、历练成器」之象——非坐享其成之清贵，而是在变动磨砺与实务整合中建立专业权威与事业地位。`
          : patternStatus === '成中有瑕'
            ? `主格「${finalPattern.name}」成败并见，并非纯粹清格，宜在岁运逢相神「${xiangTenGods.slice(0, 3).join('、')}」去病取清时发力。`
            : `主格「${finalPattern.name}」当前偏弱或破格待救，重在行运补足相神「${xiangElements.join('、')}」以稳固职业与平台。`;

    return {
      school: '传统格局派（书房派／子平派）',
      classics: ['《子平真诠》', '《神峰通考》'],
      monthBranch,
      monthHiddenStems,
      primaryPattern: finalPattern,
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
      timingAssessment,
      classicalCitations: buildGeJuCitations(
        finalPattern.name,
        patternStatus,
        Boolean(primarySpecial),
        {
          basePatternName: ordinaryBaseName,
          isZaQi: isZaQiMonth && !primarySpecial,
          hasBranchClashOrPunishment,
        }
      ),
      detailedSummary: `依《子平真诠》定为「${finalPattern.name}」（${finalPattern.direction}），格局评定「${patternStatus}・${purityLevel}」。${finalPattern.ruleBasis}。相神喜【${xiangTenGods.join('、')}（${xiangElements.join('、')}）】，忌【${jiTenGods.join('、')}（${jiElements.join('、')}）】。${careerAndHierarchyNote}`,
    };
  }
}
