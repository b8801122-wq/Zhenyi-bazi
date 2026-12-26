import {LocalChartAdapter} from './core/LocalChartAdapter';
import {TrueSolarTimeCalculator} from './core/TrueSolarTimeCalculator';
import {LocalPaipan} from './core/LocalPaipan';
import {BlindJudgmentEngine} from './core/judgment/BlindJudgmentEngine';
import {MultiSchoolJudgmentEngine} from './core/schools/MultiSchoolJudgmentEngine';

export interface ApiResponse { ok:boolean; data?:any; message?:string }

function parseBooleanLike(value:any,fallback=false):boolean{
  if(value===undefined||value===null||value==='')return fallback;
  if(typeof value==='boolean')return value;
  if(typeof value==='number'){
    if(value===1)return true;
    if(value===0)return false;
  }
  if(typeof value==='string'){
    const s=value.trim().toLowerCase();
    if(['true','1','yes','y'].includes(s))return true;
    if(['false','0','no','n'].includes(s))return false;
  }
  throw new Error('布尔参数格式无效');
}

function parseGender(value:any):'male'|'female'{
  if(value===undefined||value===null||value==='')return 'male';
  if(value==='male'||value===0||value==='0')return 'male';
  if(value==='female'||value===1||value==='1')return 'female';
  const s=String(value).trim().toLowerCase();
  if(['male','man','m','男'].includes(s))return 'male';
  if(['female','woman','f','女'].includes(s))return 'female';
  throw new Error('性别参数无效');
}

function attachShenSha(adapter:LocalChartAdapter,chart:any,gender:'male'|'female'){
  const shenSha=adapter.computeShenSha(chart,gender==='male'?1:2);
  chart.shen_sha_full=shenSha.main??[];chart.shen_sha={year:[],month:[],day:[],hour:[]};
  const pillarMap:Record<string,string>={'年柱':'year','月柱':'month','日柱':'day','时柱':'hour'};
  for(const rule of chart.shen_sha_full)for(const match of rule.matches??[]){
    const key=pillarMap[match.target_pillar??''],name=String(rule.name??'').trim();
    if(key&&name&&!chart.shen_sha[key].includes(name))chart.shen_sha[key].push(name);
  }
  for(let i=0;i<(chart.da_yun??[]).length;i++){
    const step=chart.da_yun[i];
    step.shen_sha=shenSha.dayun?.[i]?.[1]??[];
    for(const ln of step.liu_nian??[]){
      const flow=shenSha.liunian?.[i]?.[Number(ln.year)];
      ln.shen_sha=flow?.[1]??[];
    }
  }
}

function attachBlindJudgment(chart:any,nowIso?:string){
  try{
    const engine=new BlindJudgmentEngine();
    chart.blind_judgment=nowIso?engine.analyze(chart,{now:nowIso}):engine.analyze(chart);
  }catch(e:any){
    chart.blind_judgment={ok:false,engine_version:'error',message:e?.message??String(e),warnings:['判盘引擎暂未生成结果，基础排盘不受影响。']};
  }
}

function attachMultiSchoolAnalysis(chart:any,nowIso?:string){
  try{
    const multiEngine=new MultiSchoolJudgmentEngine();
    chart.multi_school_analysis=multiEngine.analyze(chart,nowIso?{now:nowIso}:{});
    const prop=chart.multi_school_analysis?.wangshuai?.quantitative?.wuxingProportions;
    if(prop)chart.wu_xing_proportion=prop;
  }catch(e:any){
    chart.multi_school_analysis={ok:false,engine_version:'error',message:e?.message??String(e)};
  }
}

function applyHourUnknownMask(chart:any){
  chart.hour_unknown=true;
  chart.bazi.hour_pillar={heavenly_stem:'',earthly_branch:'',unknown:true};
  if(chart.shi_shen){chart.shi_shen.hour_stem='未知';chart.shi_shen.hour_branch='未知';}
  if(chart.hidden_stems){chart.hidden_stems.hour=[];}
  if(chart.nayin){chart.nayin.hour='未知';}
  if(chart.kong_wang){chart.kong_wang.hour='';}
  if(chart.zi_zuo){chart.zi_zuo.hour='';}
  if(chart.xing_yun){chart.xing_yun.hour='';}
  chart.minggong='';chart.shenggong='';chart.minggong_nayin='';chart.shenggong_nayin='';
  if(chart.lunar){chart.lunar.hour='时辰未知';}
  chart.true_solar_time='';chart.solar_time='';
  chart.civil_time=`${chart.solar_date}（时辰未知）`;
  chart.effective_time=`${chart.solar_date}（时辰未知）`;
  chart.use_true_solar_time=false;
  chart.time_basis='six_pillars';
  chart.zi_hour_variant='';
  // 依年月日六字重算五行统计
  const stemEl:Record<string,string>={甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水'};
  const brEl:Record<string,string>={子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水'};
  const cnt:Record<string,number>={金:0,木:0,水:0,火:0,土:0};
  for(const k of ['year_pillar','month_pillar','day_pillar']){
    const p=chart.bazi[k];
    if(p?.heavenly_stem&&stemEl[p.heavenly_stem])cnt[stemEl[p.heavenly_stem]]++;
    if(p?.earthly_branch&&brEl[p.earthly_branch])cnt[brEl[p.earthly_branch]]++;
  }
  const missing=Object.entries(cnt).filter(([,v])=>v===0).map(([k])=>k);
  chart.five_elements={metal:cnt.金,wood:cnt.木,water:cnt.水,fire:cnt.火,earth:cnt.土,summary:`（六字统计）${missing.length?'五行缺'+missing.join('、'):'五行俱全'}`};
}

function applyDeceasedYearCutoff(chart:any,deceasedYear:number){
  chart.deceased_year=deceasedYear;
  if(Array.isArray(chart.da_yun)){
    const kept:any[]=[];
    for(const dy of chart.da_yun){
      const startY=Number(dy.start_year||0);
      if(startY&&startY>deceasedYear)continue;
      if(Array.isArray(dy.liu_nian)){
        dy.liu_nian=dy.liu_nian.filter((ln:any)=>Number(ln.year)<=deceasedYear);
      }
      kept.push(dy);
    }
    chart.da_yun=kept;
  }
}

function finalizeHourUnknown(chart:any){
  applyHourUnknownMask(chart);
  if(chart.shen_sha){
    chart.shen_sha.hour=[];
  }
  if(Array.isArray(chart.shen_sha_full)){
    chart.shen_sha_full=chart.shen_sha_full
      .map((rule:any)=>({
        ...rule,
        matches:(rule.matches??[]).filter(
          (m:any)=>m?.target_pillar!=='时柱'&&m?.source_pillar!=='时柱'
        ),
      }))
      .filter((rule:any)=>rule.matches.length>0);
    // 依過濾後之 shen_sha_full 重建年/月/日三柱 shen_sha 列表，杜絕假時柱神煞外洩
    chart.shen_sha={year:[],month:[],day:[],hour:[]};
    const pm:Record<string,string>={'年柱':'year','月柱':'month','日柱':'day'};
    for(const rule of chart.shen_sha_full)for(const match of rule.matches??[]){
      const k=pm[match.target_pillar??''],nm=String(rule.name??'').trim();
      if(k&&nm&&!chart.shen_sha[k].includes(nm))chart.shen_sha[k].push(nm);
    }
  }
  chart.blind_judgment={
    ok:true,
    engine_version:'zhenyi-blind-six-pillars-guard',
    warnings:['未提供出生時辰（六字模式）：真一盲派重視主位（日柱＋時柱）收功，缺時柱時不虛構時柱做功主線，請先參年月日三柱結構與其餘四派分析。'],
    primary_path:{title:'六字模式（缺時柱，不虛構時柱做功）',status:'incomplete',ownership:'待時柱確認'},
  };
}

export function computePaipan(input:any):ApiResponse {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {ok:false,message:'请求数据格式无效'};
  let gender:'male'|'female'='male';
  try{ gender=parseGender(input.gender); }
  catch(e:any){ return {ok:false,message:e?.message??String(e)}; }

  let deceasedYear:number|null=null;
  const deceasedRaw=input.deceased_year??null;
  if(deceasedRaw!==null&&deceasedRaw!==undefined&&String(deceasedRaw).trim()!==''){
    const dyNum=Number(deceasedRaw);
    if(!Number.isInteger(dyNum)||dyNum<1600||dyNum>2200)return {ok:false,message:'已故截止年份 deceased_year 应为 1600—2200 之间的整数'};
    deceasedYear=dyNum;
  }

  let nowIso:string|undefined;
  const nowRaw=input.now??input.at??null;
  if(nowRaw!==null&&nowRaw!==undefined&&String(nowRaw).trim()!==''){
    const dt=new Date(String(nowRaw));
    if(Number.isNaN(dt.getTime()))return {ok:false,message:'岁运定位时间格式无效'};
    nowIso=dt.toISOString();
  }
  if(deceasedYear!==null){
    const deceasedAnchor=`${deceasedYear}-06-15T12:00:00.000Z`;
    if(!nowIso||new Date(nowIso).getUTCFullYear()>deceasedYear){
      nowIso=deceasedAnchor;
    }
  }

  const inputMode=String(input.input_mode??input.mode??'').trim().toLowerCase();
  if(inputMode==='pillars'||inputMode==='four-pillars'||inputMode==='sizhu'){
    try{
      const adapter=new LocalChartAdapter();
      let pillarsHourUnknown=false;
      try{ pillarsHourUnknown=parseBooleanLike(input.hour_unknown,false); }catch(e:any){ return {ok:false,message:e?.message??String(e)}; }
      const profile={
        id:0,
        name:String(input.name??'').trim(),
        gender,
        input_mode:'pillars',
        hour_unknown:pillarsHourUnknown,
        direct_pillars:input.direct_pillars??input.pillars??{},
        direct_birth_year:input.direct_birth_year??input.birth_year??'',
        direct_qiyun_year:input.direct_qiyun_year??input.qiyun_year??'',
        direct_qiyun_month:input.direct_qiyun_month??input.qiyun_month??'',
        birth_region:'四柱直排'
      };
      const chart=adapter.computeFromPillars(profile);
      if(deceasedYear!==null){
        if(chart.birth_year&&deceasedYear<Number(chart.birth_year))return {ok:false,message:'已故截止年份不能早于出生年份'};
        applyDeceasedYearCutoff(chart,deceasedYear);
      }
      attachShenSha(adapter,chart,gender);
      if(chart.hour_unknown){
        finalizeHourUnknown(chart);
        chart.civil_time='';
        chart.effective_time='';
      }else{
        attachBlindJudgment(chart,nowIso);
      }
      attachMultiSchoolAnalysis(chart,nowIso);
      return {ok:true,data:chart};
    }catch(e:any){return {ok:false,message:e?.message??String(e)};}
  }

  const date=String(input.birthday??'').trim(),rawTime=String(input.birth_time??'').trim(),longitudeRaw=input.longitude,longitude=(longitudeRaw===null||longitudeRaw===undefined||longitudeRaw==='')?null:Number(longitudeRaw),timezoneId=String(input.timezone_id??input.birth_timezone_id??'').trim(),timezoneOffsetRaw=input.timezone_offset??input.birth_timezone_offset;
  let hourUnknown=false;
  try{
    hourUnknown=parseBooleanLike(input.hour_unknown,false);
  }catch(e:any){ return {ok:false,message:e?.message??String(e)}; }
  if(!rawTime||['未知','unknown','none','null','na','n/a','不詳','不详'].includes(rawTime.toLowerCase())){
    hourUnknown=true;
  }

  const dm=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if(!dm)return {ok:false,message:'请填写完整的出生日期和时间'};
  const time=hourUnknown?'12:00':rawTime;
  const tm=/^(\d{2}):(\d{2})$/.exec(time);
  if(!tm)return {ok:false,message:'请填写完整的出生日期和时间'};
  const y=Number(dm[1]),m=Number(dm[2]),d=Number(dm[3]),hh=Number(tm[1]),mi=Number(tm[2]);
  if(hh<0||hh>23||mi<0||mi>59)return {ok:false,message:'出生时间无效'};
  let isLunar=false,isLeap=false,useTrueSolarTime=true;
  try{
    isLunar=parseBooleanLike(input.is_lunar,false);
    isLeap=parseBooleanLike(input.is_leap,false);
    useTrueSolarTime=hourUnknown?false:parseBooleanLike(input.use_true_solar_time,true);
  }catch(e:any){ return {ok:false,message:e?.message??String(e)}; }
  if(!isLunar&&!TrueSolarTimeCalculator.isValidCivilDate(y,m,d))return {ok:false,message:'出生日期无效'};
  if(isLunar){
    if(m<1||m>12||d<1||d>30)return {ok:false,message:'农历出生日期无效'};
    const lunarEngine=new LocalPaipan(),leapMonth=lunarEngine.GetLeap(y),days=lunarEngine.GetLunarDays(y,m,isLeap?1:0);
    if((isLeap&&leapMonth!==m)||days<=0||d>days)return {ok:false,message:'农历出生日期无效'};
  }
  if(useTrueSolarTime&&(longitude===null||!Number.isFinite(longitude)||longitude<-180||longitude>180))return {ok:false,message:'启用真太阳时时，请填写 -180—180 之间的有效出生地经度'};
  if(useTrueSolarTime&&longitude===0&&!timezoneId&&(timezoneOffsetRaw===null||timezoneOffsetRaw===undefined||timezoneOffsetRaw===''))return {ok:false,message:'启用真太阳时时，请填写有效的出生地经度'};
  if(!useTrueSolarTime&&longitude!==null&&(!Number.isFinite(longitude)||longitude<-180||longitude>180))return {ok:false,message:'出生地经度无效'};
  if(timezoneId&&!TrueSolarTimeCalculator.isValidTimeZone(timezoneId))return {ok:false,message:'出生地 IANA 时区无效，例如 Asia/Shanghai、America/New_York'};
  const timezoneOffset=(timezoneOffsetRaw===null||timezoneOffsetRaw===undefined||timezoneOffsetRaw==='')?8:Number(timezoneOffsetRaw);
  if(!timezoneId&&(!Number.isFinite(timezoneOffset)||timezoneOffset<-14||timezoneOffset>14))return {ok:false,message:'出生地 UTC 时区偏移应在 -14 到 +14 之间'};
  try{
    const profile={id:0,name:String(input.name??'').trim(),birthday:date,birth_time:time,gender,is_lunar:isLunar?1:0,is_leap:isLeap?1:0,use_true_solar_time:useTrueSolarTime,birth_longitude:longitude,birth_region:String(input.birth_region??'').trim(),birth_timezone_id:timezoneId,birth_timezone_offset:timezoneOffset};
    const adapter=new LocalChartAdapter(),chart=adapter.compute(profile);
    if(deceasedYear!==null){
      if(chart.birth_year&&deceasedYear<Number(chart.birth_year))return {ok:false,message:'已故截止年份不能早于出生年份'};
      applyDeceasedYearCutoff(chart,deceasedYear);
    }
    attachShenSha(adapter,chart,gender);
    if(hourUnknown){
      finalizeHourUnknown(chart);
    }else{
      attachBlindJudgment(chart,nowIso);
    }
    attachMultiSchoolAnalysis(chart,nowIso);
    return {ok:true,data:chart};
  }catch(e:any){return {ok:false,message:e?.message??String(e)};}
}
