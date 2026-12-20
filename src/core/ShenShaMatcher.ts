import rulesJson from '../data/shensha-rules.json';
import nayinRows from '../data/nayin.json';

export type NormalizedPillar = {name:string;gan:string;zhi:string;ganzhi:string;nayin:string|null;wuxing:string|null};
type Rule = {id:number;name:string;main:string;tags:string;sex:string;data:Record<string,any>};

interface CompiledZhiEntry {
  ganzhiList:string[];
  zhiList:string[];
  ganList:string[];
}

interface CompiledRule {
  raw:Rule;
  id:number;
  name:string;
  sex:string;
  type:string;
  keys:string[];
  allowedTargets:string[];
  allowedTargetSet:Set<string>|null;
  canMatchDayun:boolean;
  canMatchLiunian:boolean;
  hasMainCodes:boolean;
  mainGanPillars:string[];
  mainZhiPillars:string[];
  mainPillars:string[];
  zhiFallbackTargets:string[];
  ganToZhi:Record<string,string[]>;
  zhiToEntry:Record<string,CompiledZhiEntry>;
  ganzhiExactSet:Set<string>;
  ganzhiToZhi:Record<string,string[]>;
  comboStems:Array<{combo:string;need:string[]}>;
  wuxingToZhi:Record<string,string[]>;
}

const GAN=['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const ZHI=['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const GAN_SET=new Set(GAN);
const ZHI_SET=new Set(ZHI);
const WUXING_SET=new Set(['金','木','水','火','土']);
const NAYIN:Record<string,string>=Object.fromEntries(Object.entries(nayinRows as unknown as Record<string,[string,number,number]>).map(([pillar,row])=>[pillar,row[0]]));

const TAG_TARGET_MAP:Record<string,string[]>={'7':['年柱'],'8':['月柱'],'9':['日柱'],'10':['时柱'],'11':['纳音'],'12':['大运','流年'],'13':['年柱'],'15':['日柱'],'16':['月柱']};
const TAG_ZHI_GANZHI_MAP:Record<string,string>={'13':'年柱','15':'日柱','16':'月柱'};
const MAIN_GAN_MAP:Record<string,string>={'1':'年柱','3':'日柱','5':'月柱'};
const MAIN_ZHI_MAP:Record<string,string>={'7':'年柱','8':'月柱','9':'日柱','10':'时柱'};
const MAIN_PILLAR_MAP:Record<string,string>={'13':'年柱','15':'日柱','16':'月柱','25':'日柱','26':'年柱'};

function isGan(v:string){return GAN_SET.has(v);}
function isZhi(v:string){return ZHI_SET.has(v);}
function isGanzhi(v:string){const c=Array.from(v);return c.length===2&&isGan(c[0])&&isZhi(c[1]);}
function splitZhiValues(v:string){return [...new Set(Array.from(v).filter(c=>ZHI_SET.has(c)))];}
function splitGanValues(v:string){return [...new Set(Array.from(v).filter(c=>GAN_SET.has(c)))];}
function extractGanzhiList(v:string):string[]{
  const cs=Array.from(v),list:string[]=[];let i=0;
  while(i<cs.length-1){if(isGan(cs[i])&&isZhi(cs[i+1])){list.push(cs[i]+cs[i+1]);i+=2;}else return [];}
  if(i!==cs.length)return [];
  return [...new Set(list)];
}
function detectRuleType(keys:string[]):string{
  const f=keys[0];
  if(isGan(f))return 'gan_to_zhi';
  if(isZhi(f))return 'zhi_to_zhi';
  if(WUXING_SET.has(f))return 'wuxing_to_zhi';
  const gl=splitGanValues(f);
  if(gl.length>=2&&gl.join('')===f)return 'combo_stems';
  if(isGanzhi(f))return 'ganzhi_exact';
  return 'unknown';
}
function refineGanzhiSubtype(data:Record<string,any>):string{
  const first=Object.values(data)[0];
  if(first===null||first===''||first===false)return 'ganzhi_exact';
  const v=String(first);
  return splitZhiValues(v).length&&!splitGanValues(v).length?'ganzhi_to_zhi':'ganzhi_exact';
}
function ganWuxing(g:string){
  if(g==='庚'||g==='辛')return '金';
  if(g==='甲'||g==='乙')return '木';
  if(g==='壬'||g==='癸')return '水';
  if(g==='丙'||g==='丁')return '火';
  if(g==='戊'||g==='己')return '土';
  throw new Error(`未知天干：${g}`);
}
function nayinWuxing(n:string){
  for(const x of ['金','木','水','火','土'])if(n.includes(x))return x;
  throw new Error(`未知纳音：${n}`);
}

function compileRule(rule:Rule):CompiledRule{
  const data=rule.data||{},keys=Object.keys(data);
  let type=keys.length?detectRuleType(keys):'unknown';
  if(type==='ganzhi_exact')type=refineGanzhiSubtype(data);

  const tagCodes=String(rule.tags??'').split(',').map(s=>s.trim()).filter(Boolean);
  const allowedTargets=(!tagCodes.length||tagCodes.includes('0'))?[]:[...new Set(tagCodes.flatMap(c=>TAG_TARGET_MAP[c]??[]))];
  const allowedTargetSet=allowedTargets.length?new Set(allowedTargets):null;

  const mainCodes=String(rule.main??'').split(',').map(s=>s.trim()).filter(Boolean);
  const mainGanPillars:string[]=[],mainZhiPillars:string[]=[],mainPillarsRaw:string[]=[];
  for(const c of mainCodes){
    if(MAIN_GAN_MAP[c]&&!mainGanPillars.includes(MAIN_GAN_MAP[c]))mainGanPillars.push(MAIN_GAN_MAP[c]);
    if(MAIN_ZHI_MAP[c]&&!mainZhiPillars.includes(MAIN_ZHI_MAP[c]))mainZhiPillars.push(MAIN_ZHI_MAP[c]);
    if(MAIN_PILLAR_MAP[c]&&!mainPillarsRaw.includes(MAIN_PILLAR_MAP[c]))mainPillarsRaw.push(MAIN_PILLAR_MAP[c]);
  }
  const hasMainCodes=mainCodes.length>0;

  let zhiFallbackTargets=tagCodes.map(t=>TAG_ZHI_GANZHI_MAP[t]).filter(Boolean);
  if(!zhiFallbackTargets.length)zhiFallbackTargets=['日柱'];

  const ganToZhi:Record<string,string[]>={};
  const zhiToEntry:Record<string,CompiledZhiEntry>={};
  const ganzhiExactSet=new Set<string>();
  const ganzhiToZhi:Record<string,string[]>={};
  const comboStems:Array<{combo:string;need:string[]}>=[];
  const wuxingToZhi:Record<string,string[]>={};

  if(type==='gan_to_zhi'){
    for(const k of keys)ganToZhi[k]=splitZhiValues(String(data[k]));
  }else if(type==='zhi_to_zhi'){
    for(const k of keys){
      const val=String(data[k]);
      const ganzhiList=extractGanzhiList(val);
      if(ganzhiList.length){
        zhiToEntry[k]={ganzhiList,zhiList:[],ganList:[]};
      }else{
        const zhiList=splitZhiValues(val);
        zhiToEntry[k]={ganzhiList:[],zhiList,ganList:zhiList.length?[]:splitGanValues(val)};
      }
    }
  }else if(type==='ganzhi_exact'){
    for(const k of keys)ganzhiExactSet.add(k);
  }else if(type==='ganzhi_to_zhi'){
    for(const k of keys)ganzhiToZhi[k]=splitZhiValues(String(data[k]));
  }else if(type==='combo_stems'){
    for(const k of keys)comboStems.push({combo:k,need:splitGanValues(k)});
  }else if(type==='wuxing_to_zhi'){
    for(const k of keys)wuxingToZhi[k]=splitZhiValues(String(data[k]));
  }

  const canMatchDayun=type!=='combo_stems'&&(!allowedTargetSet||allowedTargetSet.has('大运'));
  const canMatchLiunian=type!=='combo_stems'&&(!allowedTargetSet||allowedTargetSet.has('流年'));

  return {
    raw:rule,id:rule.id,name:rule.name,sex:String(rule.sex),type,keys,
    allowedTargets,allowedTargetSet,canMatchDayun,canMatchLiunian,
    hasMainCodes,mainGanPillars,mainZhiPillars,mainPillars:mainPillarsRaw,zhiFallbackTargets,
    ganToZhi,zhiToEntry,ganzhiExactSet,ganzhiToZhi,comboStems,wuxingToZhi
  };
}

const COMPILED_RULES:CompiledRule[]=(rulesJson as Rule[]).map(compileRule).sort((a,b)=>a.id-b.id);
const DAYUN_CANDIDATE_RULES:CompiledRule[]=COMPILED_RULES.filter(r=>r.canMatchDayun);
const LIUNIAN_CANDIDATE_RULES:CompiledRule[]=COMPILED_RULES.filter(r=>r.canMatchLiunian);

export class ShenShaMatcher {
  normalizeSinglePillar(name:string,item:any):NormalizedPillar{
    const gan=String(item?.gan??'').trim(),zhi=String(item?.zhi??'').trim();
    if(!isGan(gan)||!isZhi(zhi))throw new Error(`柱 ${name} 的 gan/zhi 不合法：${gan}${zhi}`);
    const ganzhi=gan+zhi,nayin=NAYIN[ganzhi]??null;
    return {name,gan,zhi,ganzhi,nayin,wuxing:nayin?nayinWuxing(nayin):null};
  }
  normalizePillars(bazi:Record<string,any>,extra:Record<string,any>={}):Record<string,NormalizedPillar>{
    const out:Record<string,NormalizedPillar>={};
    for(const [name,item] of Object.entries(bazi))out[name]=this.normalizeSinglePillar(name,item);
    for(const [name,item] of Object.entries(extra))out[name]=this.normalizeSinglePillar(name,item);
    return out;
  }
  matchAll(bazi:Record<string,any>,extra:Record<string,any>={},options:Record<string,any>={}):any[]{
    const gender=String(options.gender??'0'),includeDuplicates=!!options.include_duplicates,wuxingSource=String(options.wuxing_source??'nayin_first');
    const pillars=this.normalizePillars(bazi,extra),pillarList=Object.values(pillars),pillarNames=Object.keys(pillars);
    const dayGan=pillars['日柱']?.gan??null,dayGanWuxing=dayGan?ganWuxing(dayGan):null,results:any[]=[];
    for(const rule of COMPILED_RULES){
      if(rule.sex!=='0'&&rule.sex!==gender)continue;
      let matched=this.matchRule(rule,pillars,pillarList,pillarNames,dayGanWuxing,wuxingSource);
      if(!matched.length)continue;
      if(!includeDuplicates){
        const seen=new Set<string>();
        matched=matched.filter(r=>{
          const k=`${r.rule_type}|${r.source_pillar}|${r.source_value}|${r.target_pillar}|${r.target_value}|${r.target_ganzhi}`;
          if(seen.has(k))return false;
          seen.add(k);
          return true;
        });
      }
      const raw=rule.raw;
      results.push({id:raw.id,name:raw.name,main:raw.main,tags:raw.tags,sex:raw.sex,matches:matched});
    }
    return results;
  }
  /**
   * Fast path for computeShenSha on 大运 / 流年: checks only rules capable of hitting `targetPillarName`
   * and short-circuits each rule on the first matching hit, returning unique rule names in rule-id order.
   */
  matchTargetPillarNames(
    pillars:Record<string,NormalizedPillar>,
    pillarList:NormalizedPillar[],
    pillarNames:string[],
    dayGanWuxing:string|null,
    targetPillarName:'大运'|'流年',
    gender:string
  ):string[]{
    const target=pillars[targetPillarName];
    if(!target)return [];
    const candidateRules=targetPillarName==='大运'?DAYUN_CANDIDATE_RULES:LIUNIAN_CANDIDATE_RULES;
    const names:string[]=[];
    const nameSet=new Set<string>();
    for(const rule of candidateRules){
      if(rule.sex!=='0'&&rule.sex!==gender)continue;
      if(!rule.name||nameSet.has(rule.name))continue;
      if(this.ruleHitsSingleTarget(rule,pillars,pillarList,pillarNames,dayGanWuxing,target,targetPillarName)){
        nameSet.add(rule.name);
        names.push(rule.name);
      }
    }
    return names;
  }
  private resolveMainSources(rule:CompiledRule,pillars:Record<string,NormalizedPillar>,pillarNames:string[]):{gan:Array<[string,string]>;zhi:Array<[string,string]>;pillars:string[]}{
    if(!rule.hasMainCodes){
      const gan:Array<[string,string]>=[],zhi:Array<[string,string]>=[];
      for(const n of pillarNames){const p=pillars[n];gan.push([n,p.gan]);zhi.push([n,p.zhi]);}
      return {gan,zhi,pillars:pillarNames};
    }
    const gan:Array<[string,string]>=[],zhi:Array<[string,string]>=[];
    for(const n of rule.mainGanPillars){const p=pillars[n];if(p)gan.push([n,p.gan]);}
    for(const n of rule.mainZhiPillars){const p=pillars[n];if(p)zhi.push([n,p.zhi]);}
    const ps=rule.mainPillars;
    if(!gan.length&&!zhi.length&&!ps.length){
      for(const n of pillarNames){const p=pillars[n];gan.push([n,p.gan]);zhi.push([n,p.zhi]);}
      return {gan,zhi,pillars:pillarNames};
    }
    return {gan,zhi,pillars:ps};
  }
  private ruleHitsSingleTarget(
    rule:CompiledRule,
    pillars:Record<string,NormalizedPillar>,
    pillarList:NormalizedPillar[],
    pillarNames:string[],
    dayGanWuxing:string|null,
    target:NormalizedPillar,
    targetName:string
  ):boolean{
    if(!rule.keys.length)return false;
    const type=rule.type;
    const main=this.resolveMainSources(rule,pillars,pillarNames);
    if(type==='gan_to_zhi'){
      for(let i=0;i<main.gan.length;i++){
        const zhis=rule.ganToZhi[main.gan[i][1]];
        if(zhis&&zhis.includes(target.zhi))return true;
      }
      return false;
    }
    if(type==='zhi_to_zhi'){
      for(let i=0;i<main.zhi.length;i++){
        const entry=rule.zhiToEntry[main.zhi[i][1]];
        if(!entry)continue;
        if(entry.ganzhiList.length){
          const targets=main.pillars.length?main.pillars:rule.zhiFallbackTargets;
          if(targets.includes(targetName)&&entry.ganzhiList.includes(target.ganzhi))return true;
          continue;
        }
        if(entry.zhiList.length){
          if(entry.zhiList.includes(target.zhi))return true;
        }else if(entry.ganList.includes(target.gan)){
          return true;
        }
      }
      return false;
    }
    if(type==='ganzhi_exact'){
      const targets=main.pillars.length?main.pillars:pillarNames;
      return targets.includes(targetName)&&rule.ganzhiExactSet.has(target.ganzhi);
    }
    if(type==='ganzhi_to_zhi'){
      const sources=main.pillars.length?main.pillars:pillarNames;
      for(let i=0;i<sources.length;i++){
        const p=pillars[sources[i]];
        if(!p)continue;
        const zhis=rule.ganzhiToZhi[p.ganzhi];
        if(zhis&&zhis.includes(target.zhi))return true;
      }
      return false;
    }
    if(type==='wuxing_to_zhi'){
      for(let i=0;i<pillarList.length;i++){
        const wx=pillarList[i].wuxing;
        if(wx){
          const zhis=rule.wuxingToZhi[wx];
          if(zhis&&zhis.includes(target.zhi))return true;
        }
      }
      if(dayGanWuxing){
        const zhis=rule.wuxingToZhi[dayGanWuxing];
        if(zhis&&zhis.includes(target.zhi))return true;
      }
      return false;
    }
    return false;
  }
  private matchRule(
    rule:CompiledRule,
    pillars:Record<string,NormalizedPillar>,
    pillarList:NormalizedPillar[],
    pillarNames:string[],
    dayGanWuxing:string|null,
    wuxingSource:string
  ):any[]{
    if(!rule.keys.length)return [];
    const type=rule.type;
    let hits:any[]=[];
    const main=this.resolveMainSources(rule,pillars,pillarNames);
    if(type==='gan_to_zhi'){
      for(const [sourceName,gan] of main.gan){
        const targetZhis=rule.ganToZhi[gan];
        if(!targetZhis)continue;
        for(const targetZhi of targetZhis){
          for(const target of pillarList){
            if(target.zhi===targetZhi)hits.push(this.hit(type,sourceName,gan,target.name,targetZhi,target.ganzhi));
          }
        }
      }
    }else if(type==='zhi_to_zhi'){
      for(const [sourceName,zhi] of main.zhi){
        const entry=rule.zhiToEntry[zhi];
        if(!entry)continue;
        if(entry.ganzhiList.length){
          const targets=main.pillars.length?main.pillars:rule.zhiFallbackTargets;
          for(const gz of entry.ganzhiList){
            for(const targetName of targets){
              const target=pillars[targetName];
              if(target&&target.ganzhi===gz)hits.push(this.hit('zhi_to_ganzhi',sourceName,zhi,targetName,gz,target.ganzhi));
            }
          }
          continue;
        }
        if(entry.zhiList.length){
          for(const targetZhi of entry.zhiList){
            for(const target of pillarList)if(target.zhi===targetZhi)hits.push(this.hit(type,sourceName,zhi,target.name,targetZhi,target.ganzhi));
          }
        }else{
          for(const targetGan of entry.ganList){
            for(const target of pillarList)if(target.gan===targetGan)hits.push(this.hit('zhi_to_gan',sourceName,zhi,target.name,targetGan,target.ganzhi));
          }
        }
      }
    }else if(type==='ganzhi_exact'){
      const targets=main.pillars.length?main.pillars:pillarNames;
      for(const key of rule.keys){
        for(const pn of targets){
          const p=pillars[pn];
          if(p&&p.ganzhi===key)hits.push(this.hit(type,pn,key,pn,key,p.ganzhi));
        }
      }
    }else if(type==='ganzhi_to_zhi'){
      const sources=main.pillars.length?main.pillars:pillarNames;
      for(const sourceName of sources){
        const p=pillars[sourceName];
        if(!p)continue;
        const targetZhis=rule.ganzhiToZhi[p.ganzhi];
        if(!targetZhis)continue;
        for(const targetZhi of targetZhis){
          for(const target of pillarList)if(target.zhi===targetZhi)hits.push(this.hit(type,sourceName,p.ganzhi,target.name,targetZhi,target.ganzhi));
        }
      }
    }else if(type==='combo_stems'){
      for(const {need} of rule.comboStems){
        const found:Array<{pillar:string;gan:string;ganzhi:string}>=[];
        for(const gan of need){
          for(const p of pillarList){if(p.gan===gan){found.push({pillar:p.name,gan,ganzhi:p.ganzhi});break;}}
        }
        if(found.length===need.length){
          hits.push({rule_type:type,source_pillar:found.map(x=>x.pillar).join(','),source_value:need.join(''),target_pillar:found.map(x=>x.pillar).join(','),target_value:need.join(''),target_ganzhi:found.map(x=>x.ganzhi).join(',')});
        }
      }
    }else if(type==='wuxing_to_zhi'){
      const contexts:Array<{source_pillar:string;source_value:string}>=[];
      if(wuxingSource==='nayin_first'){
        for(const p of pillarList)if(p.wuxing)contexts.push({source_pillar:p.name,source_value:p.wuxing});
        if(dayGanWuxing)contexts.push({source_pillar:'日干',source_value:dayGanWuxing});
      }else if(dayGanWuxing){
        contexts.push({source_pillar:'日干',source_value:dayGanWuxing});
      }
      for(const ctx of contexts){
        const targetZhis=rule.wuxingToZhi[ctx.source_value];
        if(!targetZhis)continue;
        for(const z of targetZhis){
          for(const p of pillarList)if(p.zhi===z)hits.push(this.hit(type,ctx.source_pillar,ctx.source_value,p.name,z,p.ganzhi));
        }
      }
    }
    if(rule.allowedTargetSet)hits=hits.filter(h=>rule.allowedTargetSet!.has(h.target_pillar??''));
    return hits;
  }
  private hit(type:string,sp:string,sv:string,tp:string,tv:string,tg:string){return {rule_type:type,source_pillar:sp,source_value:sv,target_pillar:tp,target_value:tv,target_ganzhi:tg};}
}
