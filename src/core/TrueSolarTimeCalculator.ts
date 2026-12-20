import eotRows from '../data/eot.json';

const EOT_SECONDS_MAP:Map<string,number>=new Map(
  (eotRows as any[]).map((row)=>{
    const [h,m,s]=String(row[1]).split(':').map(Number);
    return [String(row[0]),(h*3600+m*60+s)*Number(row[2])];
  })
);
const TIMEZONE_FORMATTER_CACHE=new Map<string,Intl.DateTimeFormat>();
const MAX_TZ_CACHE_SIZE=256;

export interface SolarResult {
  date:string;
  time:string;
  offset_seconds:number;
  description:string;
  parts:number[];
  utc_epoch_ms?:number;
  beijing_parts?:number[];
  timezone_id?:string;
  utc_offset_minutes?:number;
  civil_time_ambiguous?:boolean;
  civil_time_candidates?:string[];
}

export interface ZonedCivilResolution {
  utc_epoch_ms:number;
  utc_offset_minutes:number;
  timezone_id:string;
  ambiguous:boolean;
  candidates:number[];
}

export class TrueSolarTimeCalculator {
  static resolveBirthLongitude(profile:any):number|null {
    const v=profile?.birth_longitude;
    if(v===null||v===undefined||v==='')return null;
    const n=Number(v);
    return Number.isFinite(n)&&n>=-180&&n<=180?n:null;
  }
  private static pad(n:number){return String(n).padStart(2,'0');}
  private static isLeapYear(year:number):boolean{return year%400===0||(year%4===0&&year%100!==0);}
  private static daysInMonth(year:number,month:number):number{return [31,this.isLeapYear(year)?29:28,31,30,31,30,31,31,30,31,30,31][month-1]??0;}
  static isValidCivilDate(year:number,month:number,day:number):boolean {
    return Number.isInteger(year)&&Number.isInteger(month)&&Number.isInteger(day)&&year>=1&&year<=9999&&month>=1&&month<=12&&day>=1&&day<=this.daysInMonth(year,month);
  }
  private static getZoneFormatter(timeZone:string):Intl.DateTimeFormat {
    let fmt=TIMEZONE_FORMATTER_CACHE.get(timeZone);
    if(!fmt){
      fmt=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
      if(TIMEZONE_FORMATTER_CACHE.size>=MAX_TZ_CACHE_SIZE){
        const oldestKey=TIMEZONE_FORMATTER_CACHE.keys().next().value;
        if(oldestKey!==undefined)TIMEZONE_FORMATTER_CACHE.delete(oldestKey);
      }
      TIMEZONE_FORMATTER_CACHE.set(timeZone,fmt);
    }
    return fmt;
  }
  static isValidTimeZone(timeZone:string):boolean {
    if(!timeZone)return false;
    if(TIMEZONE_FORMATTER_CACHE.has(timeZone))return true;
    try{this.getZoneFormatter(timeZone);return true;}catch{return false;}
  }
  private static formatInZone(epochMs:number,timeZone:string):number[]{
    const fmt=this.getZoneFormatter(timeZone),parts:any={};
    for(const p of fmt.formatToParts(new Date(epochMs)))if(p.type!=='literal')parts[p.type]=Number(p.value);
    return [parts.year,parts.month,parts.day,parts.hour,parts.minute,parts.second];
  }
  private static sameCivil(a:number[],b:number[]):boolean{return a.slice(0,5).every((v,i)=>v===b[i]);}
  private static offsetAtInstant(epochMs:number,timeZone:string):number{
    const p=this.formatInZone(epochMs,timeZone),wall=Date.UTC(p[0],p[1]-1,p[2],p[3],p[4],p[5]||0),rounded=Math.floor(epochMs/1000)*1000;
    return Math.round((wall-rounded)/60000);
  }
  static resolveZonedCivilTime(birthday:string,birthTime:string,timeZone:string):ZonedCivilResolution {
    if(!this.isValidTimeZone(timeZone))throw new Error(`无效 IANA 时区：${timeZone}`);
    const dm=/^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday),tm=/^(\d{2}):(\d{2})$/.exec(birthTime);
    if(!dm||!tm)throw new Error('出生日期或时间格式无效');
    const local=[+dm[1],+dm[2],+dm[3],+tm[1],+tm[2],0];
    const pseudo=Date.UTC(local[0],local[1]-1,local[2],local[3],local[4],0);
    let guess=pseudo;
    for(let i=0;i<4;i++){const off=this.offsetAtInstant(guess,timeZone);guess=pseudo-off*60000;}
    const candidates:number[]=[];
    for(let delta=-180;delta<=180;delta+=15){const c=guess+delta*60000;if(this.sameCivil(this.formatInZone(c,timeZone),local)&&!candidates.includes(c))candidates.push(c);}
    if(!candidates.length)throw new Error(`出生时间 ${birthday} ${birthTime} 在 ${timeZone} 不存在，可能处于夏令时跳时区间，请核对原始出生记录`);
    candidates.sort((a,b)=>a-b);
    const chosen=candidates[0],offset=this.offsetAtInstant(chosen,timeZone);
    return {utc_epoch_ms:chosen,utc_offset_minutes:offset,timezone_id:timeZone,ambiguous:candidates.length>1,candidates};
  }
  static calculate(birthday:string,birthTime:string,longitude:number,timezone:number|string=8):SolarResult {
    const dm=/^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday),tm=/^(\d{2}):(\d{2})$/.exec(birthTime);
    if(!dm||!tm)throw new Error('出生日期或时间格式无效');
    const y=+dm[1],m=+dm[2],d=+dm[3],hh=+tm[1],mi=+tm[2];
    if(!this.isValidCivilDate(y,m,d))throw new Error('出生日期无效');
    if(hh<0||hh>23||mi<0||mi>59)throw new Error('出生时间无效');
    if(!Number.isFinite(longitude)||longitude<-180||longitude>180)throw new Error('出生地经度无效');

    let utcEpochMs:number,offsetMinutes:number,timeZoneId='',ambiguous=false,candidates:number[]=[];
    if(typeof timezone==='string'){
      const z=this.resolveZonedCivilTime(birthday,birthTime,timezone);utcEpochMs=z.utc_epoch_ms;offsetMinutes=z.utc_offset_minutes;timeZoneId=z.timezone_id;ambiguous=z.ambiguous;candidates=z.candidates;
    }else{
      if(!Number.isFinite(timezone)||timezone<-14||timezone>14)throw new Error('出生地时区偏移无效');
      offsetMinutes=Math.round(timezone*60);utcEpochMs=Date.UTC(y,m-1,d,hh,mi,0)-offsetMinutes*60000;
    }

    const eot=this.computeAstronomicalEotSeconds(utcEpochMs),solarEpochMs=utcEpochMs+(longitude*4*60+eot)*1000,dt=new Date(solarEpochMs);
    const parts=[dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate(),dt.getUTCHours(),dt.getUTCMinutes(),dt.getUTCSeconds()];
    const bjDt=new Date(utcEpochMs+8*3600*1000);
    const beijingParts=[bjDt.getUTCFullYear(),bjDt.getUTCMonth()+1,bjDt.getUTCDate(),bjDt.getUTCHours(),bjDt.getUTCMinutes(),bjDt.getUTCSeconds()];
    const civilPseudo=Date.UTC(y,m-1,d,hh,mi,0),offset=Math.round((solarEpochMs-civilPseudo)/1000),absMin=Math.floor(Math.abs(offset)/60),absSec=Math.abs(offset)%60,sign=offset>=0?'+':'-';
    const tzText=timeZoneId?`${timeZoneId}（UTC${offsetMinutes>=0?'+':''}${(offsetMinutes/60).toFixed(offsetMinutes%60===0?0:2)}）`:`UTC${offsetMinutes>=0?'+':''}${(offsetMinutes/60).toFixed(offsetMinutes%60===0?0:2)}`;
    return {
      date:`${parts[0]}-${this.pad(parts[1])}-${this.pad(parts[2])}`,
      time:`${this.pad(parts[3])}:${this.pad(parts[4])}`,
      offset_seconds:offset,
      description:`当地民用时间 ${tzText} → 真太阳时${sign}${absMin}分${absSec}秒${ambiguous?'；该民用时刻存在夏令时重复，本系统采用较早一次并标记歧义':''}`,
      parts,utc_epoch_ms:utcEpochMs,beijing_parts:beijingParts,timezone_id:timeZoneId||undefined,utc_offset_minutes:offsetMinutes,civil_time_ambiguous:ambiguous,
      civil_time_candidates:candidates.map(ms=>new Date(ms).toISOString())
    };
  }
  static resolveBeijingParts(birthday:string,birthTime:string,timezone:number|string=8):{utc_epoch_ms:number;beijing_parts:number[];utc_offset_minutes:number} {
    const dm=/^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday),tm=/^(\d{2}):(\d{2})$/.exec(birthTime);
    if(!dm||!tm)throw new Error('出生日期或时间格式无效');
    const y=+dm[1],m=+dm[2],d=+dm[3],hh=+tm[1],mi=+tm[2];
    let utcEpochMs:number,offsetMinutes:number;
    if(typeof timezone==='string'){
      const z=this.resolveZonedCivilTime(birthday,birthTime,timezone);utcEpochMs=z.utc_epoch_ms;offsetMinutes=z.utc_offset_minutes;
    }else{
      offsetMinutes=Math.round((Number.isFinite(timezone)?timezone:8)*60);utcEpochMs=Date.UTC(y,m-1,d,hh,mi,0)-offsetMinutes*60000;
    }
    const bjDt=new Date(utcEpochMs+8*3600*1000);
    return {
      utc_epoch_ms:utcEpochMs,
      utc_offset_minutes:offsetMinutes,
      beijing_parts:[bjDt.getUTCFullYear(),bjDt.getUTCMonth()+1,bjDt.getUTCDate(),bjDt.getUTCHours(),bjDt.getUTCMinutes(),bjDt.getUTCSeconds()]
    };
  }
  /**
   * High-precision NOAA / Jean Meeus Equation of Time (in seconds) at exact UTC epoch.
   * Replaces legacy static lookup table (which had zero-crossing sign flips & typos) with ±3s accuracy across 1900-2100.
   */
  static computeAstronomicalEotSeconds(utcEpochMs:number):number {
    const jd=utcEpochMs/86400000+2440587.5;
    const T=(jd-2451545.0)/36525.0;
    const L0=((280.46646+36000.76983*T+0.0003032*T*T)%360+360)%360;
    const M=(357.52911+35999.05029*T-0.0001537*T*T)*Math.PI/180;
    const e=0.016708634-0.000042037*T-0.0000001267*T*T;
    const eps=(23.439291-0.0130042*T)*Math.PI/180;
    const y=Math.tan(eps/2)**2;
    const L0r=L0*Math.PI/180;
    const E=y*Math.sin(2*L0r)-2*e*Math.sin(M)+4*e*y*Math.sin(M)*Math.cos(2*L0r)-0.5*y*y*Math.sin(4*L0r)-1.25*e*e*Math.sin(2*M);
    return Math.round(E*4*180/Math.PI*60);
  }
  private static getEotCorrection(month:number,day:number):number {return EOT_SECONDS_MAP.get(`${month}月${day}日`)??0;}
}
