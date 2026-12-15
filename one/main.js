// One 2.0.1（封面修复：只用明文图床 flutter_img/resource，image/image_low/flutter_enc_img 池是加密图，哈希上去封面空白）
// One 2.0.0（2026-12-15 由 idjplugin 1.0.38 重构为小果影视模块）
// 站点：One（YG.ONE），纯 JSON 接口，POST 表单 AES-128-CBC 加密 + md5 签名，
// bootstrap 游客登录下发 domain 域名池（api/图片/视频/HLS 全套最新域名）。
// 全自动找线：缓存会话 -> 学到的 api 池 -> 种子 api，bootstrap 验签成功才采用，
// 每次 bootstrap 从 domain 学新 api/图片/视频域名持久缓存；接口失败换线重试，
// token 失效自动重新 bootstrap。播放 MP4 直链（HLS 清单为加密二进制不可用）。
// 分类保留原 id：m3影视/m6点播/m1图文/m2阅读/m5电台/m41写真/m42漫画。
"use strict";

var siteName = "One";
var userAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
var seedApis = ["https://api.3459381.com","https://api.em1oifd0.com","https://api.61c76a0.com","https://api.43b8477.com","https://api.35a46dd.com","https://api.j7y675.com","https://api.2b37894.com","https://api.632d809.com","https://api.5ce3771.com"];
var APP_VER = "2.6.4.1";
var sessKey = "one:sess", poolKey = "one:pool", learnedKey = "one:learned";
var listPrefix = "one:list201:", detailPrefix = "one:detail201:", suggestKey = "one:suggest";
var baseTtlMs = 6*60*60*1000, poolTtlMs = 12*60*60*1000, learnedTtlMs = 30*24*60*60*1000;
var listTtlMs = 5*60*1000, detailTtlMs = 15*60*1000;
var sess = null;

function isRecord(v){return v!==null&&typeof v==="object"&&!Array.isArray(v);}
function cacheRead(key){try{var raw=host.cacheGet(key);if(raw===null||raw===undefined)return null;var v=JSON.parse(raw);if(isRecord(v)&&typeof v.exp==="number"&&v.exp<Date.now())return null;return v;}catch(e){return null;}}
function cacheWrite(key,value,ttl){try{var v=isRecord(value)?value:{value:value};v.exp=Date.now()+ttl;host.cacheSet(key,JSON.stringify(v),ttl);}catch(e){}}
function cleanText(s){return String(s||"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();}
function normHost(h){h=String(h||"").trim().replace(/\/$/,"");if(!h)return "";if(!/^https?:\/\//.test(h))h="https://"+h;return h;}
function hostOf(url){var m=/^https?:\/\/([a-z0-9.\-]+)/i.exec(String(url||""));return m?m[1].toLowerCase():"";}

// ---- AES-128 纯 JS（加密请求/解密响应，宿主无 aes 加密）----
var __sbox=null,__invSbox=null;
function __initSbox(){if(__sbox)return;__sbox=new Array(256);__invSbox=new Array(256);var p=1,q=1;
  do{p=p^((p<<1)&0xff)^(p&0x80?0x1b:0);q^=(q<<1)&0xff;q^=(q<<2)&0xff;q^=(q<<4)&0xff;q&=0xff;
    if(q&0x80)q^=0x09;q&=0xff;var x=q,s=q;
    for(var i=0;i<4;i++){x=((x<<1)|(x>>7))&0xff;s^=x;}
    s=(s^0x63)&0xff;__sbox[p]=s;__invSbox[s]=p;}while(p!==1);
  __sbox[0]=0x63;__invSbox[0x63]=0;}
function __expandKey(key){__initSbox();var w=new Array(176);var i,j;
  for(i=0;i<16;i++)w[i]=key[i];var rcon=1;
  for(i=16;i<176;i+=4){var t=[w[i-4],w[i-3],w[i-2],w[i-1]];
    if(i%16===0){t=[__sbox[t[1]]^rcon,__sbox[t[2]],__sbox[t[3]],__sbox[t[0]]];rcon=((rcon<<1)^(rcon&0x80?0x1b:0))&0xff;}
    for(j=0;j<4;j++)w[i+j]=w[i-16+j]^t[j];}
  return w;}
function __xtime(a){return ((a<<1)^(a&0x80?0x1b:0))&0xff;}
function __mul(a,b){var r=0;while(b){if(b&1)r^=a;a=__xtime(a);b>>=1;}return r;}
function __encBlock(block,w){var s=block.slice(),i,r,c;
  function addRound(rd){for(var i2=0;i2<16;i2++)s[i2]^=w[rd*16+i2];}
  function sub(){for(var i2=0;i2<16;i2++)s[i2]=__sbox[s[i2]];}
  function shift(){var t=s.slice();for(var r2=0;r2<4;r2++)for(var c2=0;c2<4;c2++){var r=r2,c=c2;s[c*4+r]=t[((c+r)%4)*4+r];}}
  function mix(){for(var c=0;c<4;c++){var a=s.slice(c*4,c*4+4);
    s[c*4]=__mul(a[0],2)^__mul(a[1],3)^a[2]^a[3];
    s[c*4+1]=a[0]^__mul(a[1],2)^__mul(a[2],3)^a[3];
    s[c*4+2]=a[0]^a[1]^__mul(a[2],2)^__mul(a[3],3);
    s[c*4+3]=__mul(a[0],3)^a[1]^a[2]^__mul(a[3],2);}}
  addRound(0);
  for(r=1;r<=9;r++){sub();shift();mix();addRound(r);}
  sub();shift();addRound(10);return s;}
function __decBlock(block,w){var s=block.slice(),r,c;
  function addRound(rd){for(var i=0;i<16;i++)s[i]^=w[rd*16+i];}
  function invShift(){var t=s.slice();for(var r=0;r<4;r++)for(var c=0;c<4;c++)s[c*4+r]=t[((c-r+4)%4)*4+r];}
  function invSub(){for(var i=0;i<16;i++)s[i]=__invSbox[s[i]];}
  function invMix(){for(var c=0;c<4;c++){var a=s.slice(c*4,c*4+4);
    s[c*4]=__mul(a[0],14)^__mul(a[1],11)^__mul(a[2],13)^__mul(a[3],9);
    s[c*4+1]=__mul(a[0],9)^__mul(a[1],14)^__mul(a[2],11)^__mul(a[3],13);
    s[c*4+2]=__mul(a[0],13)^__mul(a[1],9)^__mul(a[2],14)^__mul(a[3],11);
    s[c*4+3]=__mul(a[0],11)^__mul(a[1],13)^__mul(a[2],9)^__mul(a[3],14);}}
  addRound(10);
  for(r=9;r>=1;r--){invShift();invSub();addRound(r);invMix();}
  invShift();invSub();addRound(0);return s;}
var KEY_B=[],IV_B=[];
(function(){var k="l*bv%Ziq000Biaog",v="8597506002939249",i;
  for(i=0;i<16;i++){KEY_B.push(k.charCodeAt(i)&0xff);IV_B.push(v.charCodeAt(i)&0xff);}})();
function aesCbcEncrypt(data){var w=__expandKey(KEY_B);var pad=16-(data.length%16);
  var buf=Array.prototype.slice.call(data);for(var i=0;i<pad;i++)buf.push(pad);
  var out=[],prev=IV_B.slice();
  for(var off=0;off<buf.length;off+=16){var block=buf.slice(off,off+16);
    for(var j=0;j<16;j++)block[j]^=prev[j];
    var enc=__encBlock(block,w);out=out.concat(enc);prev=enc;}
  return out;}
function aesCbcDecryptPure(data){var w=__expandKey(KEY_B);var out=[],prev=IV_B.slice();
  for(var off=0;off+16<=data.length;off+=16){var block=Array.prototype.slice.call(data.slice(off,off+16));
    var dec=__decBlock(block,w);
    for(var j=0;j<16;j++)out.push(dec[j]^prev[j]);prev=block;}
  var pad=out[out.length-1];if(pad>=1&&pad<=16)out.length-=pad;return out;}
function bytesToBase64(bytes){var chars="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";var out="";
  for(var i=0;i<bytes.length;i+=3){var a=bytes[i],b=i+1<bytes.length?bytes[i+1]:0,c=i+2<bytes.length?bytes[i+2]:0;
    out+=chars[a>>2]+chars[((a&3)<<4)|(b>>4)]+(i+1<bytes.length?chars[((b&15)<<2)|(c>>6)]:"=")+(i+2<bytes.length?chars[c&63]:"=");}
  return out;}
function md5Hex(text){return host.hexEncode(host.md5(host.utf8Encode(text)));}
function encForm(obj){var parts=[];Object.keys(obj||{}).forEach(function(k){
    parts.push(encodeURIComponent(k).replace(/%20/g,"+")+"="+encodeURIComponent(String(obj[k])).replace(/%20/g,"+"));});
  return bytesToBase64(aesCbcEncrypt(host.utf8Encode(parts.join("&"))));}
function decBody(text){var t=String(text||"").trim();if(!t)throw new Error("空响应");
  if(t.charAt(0)==="{")return JSON.parse(host.preserveIntegers?host.preserveIntegers(t):t);
  var sealed=host.base64Decode(t.replace(/ /g,"+"));var plain;
  if(typeof host.aesCbcDecrypt==="function"){
    var raw=host.aesCbcDecrypt(new Uint8Array(KEY_B),new Uint8Array(IV_B),sealed);
    var pad=raw[raw.length-1];if(pad>=1&&pad<=16)raw=raw.subarray(0,raw.length-pad);
    plain=host.utf8Decode(raw);
  }else plain=host.utf8Decode(new Uint8Array(aesCbcDecryptPure(sealed)));
  return JSON.parse(host.preserveIntegers?host.preserveIntegers(plain):plain);}

// ---- 线路：bootstrap 域名池自学习 ----
function looksApi(url){var h=hostOf(url);if(!h)return false;
  if(/game|sensors|vip|feedback|newbie|launch/.test(h))return false;
  return /(^|\.)api[0-9a-z]*\.|api\./.test(h)||seedApis.indexOf(normHost(url))>=0;}
function learnedApis(){var c=cacheRead(learnedKey);return c&&Array.isArray(c.apis)?c.apis:[];}
function learnDomain(domain){
  if(!isRecord(domain))return;
  var apis=learnedApis();
  ["api","flutter_api"].forEach(function(k){var arr=domain[k];(Array.isArray(arr)?arr:[arr]).forEach(function(h){
    h=normHost(h);if(h&&looksApi(h)&&apis.indexOf(h)<0)apis.push(h);});});
  if(apis.length>30)apis=apis.slice(-30);
  cacheWrite(learnedKey,{apis:apis},learnedTtlMs);
  cacheWrite(poolKey,{domain:domain},poolTtlMs);
}
function apiCandidates(){var out=[],seen={};
  function push(h){h=normHost(h);if(h&&!seen[h]){seen[h]=1;out.push(h);}}
  if(sess&&sess.api)push(sess.api);
  learnedApis().forEach(push);seedApis.forEach(push);
  return out.slice(0,16);}
function uuid(){var b=host.randomBytes(16);var hex=host.hexEncode(b);
  return hex.slice(0,8)+"-"+hex.slice(8,12)+"-4"+hex.slice(13,16)+"-"+((parseInt(hex[16],16)&3)|8).toString(16)+hex.slice(17,20)+"-"+hex.slice(20,32);}
function rawReq(api,path,obj,token,userKey,uid,timeoutMs,ver){
  var ts=String(Math.floor(Date.now()/1000));
  var sign=md5Hex(md5Hex("0.0.0.0.3."+ts+"."+userKey+"."+uid)+"m4n2hjPeYWkD6tFpqKF^3HO^h24P@idT");
  var res=host.fetch({method:"POST",url:api+path,body:encForm(obj),timeoutMs:timeoutMs||12000,followRedirects:true,
    headers:{"User-Agent":userAgent,"platform":"3","uuid":uid,"timestamp":ts,"token":token||"",
      "app-version":ver||APP_VER,"sign":sign,"user-key":userKey,"ip":"0.0.0.0",
      "Content-Type":"application/x-www-form-urlencoded"}});
  if(!res||!res.body)throw new Error("无响应 "+api);
  return decBody(res.body);
}
function bootstrap(){
  var uid=uuid(),userKey=md5Hex(uid),lastErr=null;
  var cands=apiCandidates().slice(0,10);
  for(var i=0;i<cands.length;i++){
    try{var b=rawReq(cands[i],"/v2.5/bootstrap",{},"",userKey,uid,i===0?15000:8000);
      if(b&&b.code===200&&b.data&&b.data.user&&b.data.user.token){
        sess={api:cands[i],uid:uid,userKey:userKey,token:b.data.user.token,domain:b.data.domain||{},ts:Date.now()};
        learnDomain(sess.domain);cacheWrite(sessKey,{sess:sess},baseTtlMs);return sess;}
      lastErr=new Error((b&&b.message)||"bootstrap 失败");
    }catch(e){lastErr=e;}
  }
  throw new Error(siteName+" 连接失败："+(lastErr&&lastErr.message||""));
}
function session(force){
  if(sess&&!force&&Date.now()-(sess.ts||0)<baseTtlMs)return sess;
  if(!force){var c=cacheRead(sessKey);
    if(c&&c.sess&&c.sess.token&&Date.now()-(c.sess.ts||0)<baseTtlMs){sess=c.sess;return sess;}}
  return bootstrap();
}
function apiCall(path,obj,ver){
  var s=session(false),r=null;
  try{r=rawReq(s.api,path,obj,s.token,s.userKey,s.uid,20000,ver);}
  catch(e){
    var cands=apiCandidates().filter(function(a){return a!==s.api;}).slice(0,4);
    for(var i=0;i<cands.length&&!r;i++){
      try{var rr=rawReq(cands[i],path,obj,s.token,s.userKey,s.uid,10000,ver);
        if(rr&&rr.code===200){s.api=cands[i];sess=s;cacheWrite(sessKey,{sess:s},baseTtlMs);r=rr;}
      }catch(e2){}
    }
    if(!r){s=session(true);r=rawReq(s.api,path,obj,s.token,s.userKey,s.uid,20000,ver);}
  }
  if(r&&(r.code===401||r.code===450||r.code===451||r.code===454)){
    s=session(true);r=rawReq(s.api,path,obj,s.token,s.userKey,s.uid,20000,ver);}
  if(!r||r.code!==200)throw new Error(siteName+" 接口错误："+((r&&r.message)||path));
  return r.data;
}
function domainHosts(keys){var d=(sess&&sess.domain)||{};var out=[];
  if(!Object.keys(d).length){var p=cacheRead(poolKey);if(p&&p.domain)d=p.domain;}
  keys.forEach(function(k){var arr=d[k]||[];(Array.isArray(arr)?arr:[arr]).forEach(function(h){
    h=normHost(h);if(h&&out.indexOf(h)<0)out.push(h);});});
  return out;}

// ---- 封面（2026-12-15 实查：只有 flutter_img/resource 池是明文图；
// image/image_low/flutter_enc_img 池返回加密字节，app 解不出封面空白。
// 所有封面路径统一改写到明文图床，路径在各池通用）----
function imgHosts(){var hosts=domainHosts(["flutter_img","resource"]);
  return hosts.length?hosts:["https://imgpw807.s7n7ue8.com","https://imgpw807.2u7qzt7.com",
    "https://img807.hkq57tt.com","https://imgsu807.hkq57tt.com"];}
function hashStr(s){var h=0;s=String(s);for(var i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))|0;return h>>>0;}
function mediaUrl(path){path=String(path||"").trim();if(!path)return "";
  var m=path.match(/^https?:\/\/[^/]+(\/.*)$/);
  var suffix=m?m[1]:(path.charAt(0)==="/"?path:"/"+path);
  var hs=imgHosts();
  return hs[hashStr(suffix)%hs.length]+suffix;}
function picList(v){if(Array.isArray(v))return v.filter(Boolean);
  var m=String(v||"").match(/\/storage\/[^'",\]]+/g);return m||[];}
function isGif(p){return /\.gif(\?|$)/i.test(String(p||""));}
function coverOf(a){var cands=picList(a.multi_pic_thumbnail).slice();
  [a.thumbnail,a.thumb,a.video_cover,a.multiple_pic,a.multi_pic_thumbnail800,
   a.pic,a.cover,a.image,a.images,a.poster].forEach(function(p){
    if(Array.isArray(p))p.forEach(function(x){if(x)cands.push(x);});
    else if(p)cands.push(p);});
  if(!cands.length)return "";
  for(var i=0;i<cands.length;i++)if(!isGif(cands[i]))return mediaUrl(cands[i]);
  return mediaUrl(cands[0]);}

// ---- 分类 / 列表 / 搜索 ----
var MODEL={1:"图文",2:"阅读",3:"影视",5:"电台",4:"写真",6:"点播"};
var CATS=[{id:"m3",name:"影视"},{id:"m6",name:"点播"},{id:"m1",name:"图文"},
  {id:"m2",name:"阅读"},{id:"m5",name:"电台"},{id:"m41",name:"写真"},{id:"m42",name:"漫画"}];
var LEGACY={"home":"m3","day":"m1","m4":"m42","d3":"m3","d1":"m3","d2":"m3","d6":"m3"};
function categories(){return CATS.slice();}
function validCategory(id){id=LEGACY[id]||id;return CATS.some(function(c){return c.id===id;});}
function toDrama(a){if(!a||!a.id)return null;var id=String(a.id);var cover=coverOf(a);
  var label=Number(a.model_id)===4?(Number(a.series_category)===2?"漫画":"写真"):(MODEL[a.model_id]||"");
  var remark=[a.published_at?String(a.published_at).slice(0,10):"",a.length||a.video_length||""].filter(Boolean).join(" · ");
  return {id:host.dramaId(id),source:host.source,sourceId:id,title:cleanText(a.title)||id,name:cleanText(a.title)||id,
    cover:cover,coverUrl:cover,badge:label,remark:remark,categoryName:label,channelName:siteName,
    episodeCount:1,totalEpisode:1,desc:cleanText(a.description||"").slice(0,200),intro:"",
    tags:(Array.isArray(a.tags)?a.tags.map(function(t){return cleanText(t&&(t.name||t.title||t));}).filter(Boolean):[]).slice(0,12)};}
function itemsOf(arr){var seen={},out=[];(arr||[]).forEach(function(a){var d=toDrama(a);
  if(d&&!seen[d.sourceId]){seen[d.sourceId]=1;out.push(d);}});return out;}
function monthStr(offset){var d=new Date();d.setDate(1);d.setMonth(d.getMonth()-offset);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");}
var DISC={};
function discoveryPage(mid,mo,mp,sc){
  var key=mid+"|"+(sc||"")+"|"+monthStr(mo)+"|"+mp;
  if(DISC[key])return DISC[key];
  var params={model_id:mid,demand_tag_id:"",published_at:monthStr(mo),page:mp,size:20,sort:"published_at"};
  if(sc)params.series_category=sc;
  var d=apiCall("/v2.5/article/discovery",params);
  var arr=Array.isArray(d)?d:[];DISC[key]=arr;return arr;}
function listDiscovery(mid,p,sc){
  var PAGE=20,skip=(p-1)*PAGE,need=PAGE,out=[],mo=0,scanned=0;
  while(need>0&&mo<48&&scanned<16){
    var mp=Math.floor(skip/PAGE)+1,within=skip%PAGE;
    var arr=discoveryPage(mid,mo,mp,sc);scanned++;
    if(arr.length>within){
      var take=arr.slice(within,within+need);
      out=out.concat(take);need-=take.length;
      if(need===0)return {items:itemsOf(out),page:p,hasMore:true};
      if(arr.length>=PAGE){skip+=take.length;continue;}
      mo++;skip=0;continue;}
    // 本月不足 skip：估算本月总数后跨月
    var total=0;
    for(var q=Math.max(1,mp);q>=1;q--){var a2=discoveryPage(mid,mo,q,sc);
      if(a2.length>=PAGE){total=q*PAGE;break;}
      if(a2.length){total=(q-1)*PAGE+a2.length;break;}
      if(q===1)total=0;}
    skip=Math.max(0,skip-total);mo++;}
  return {items:itemsOf(out),page:p,hasMore:out.length>=PAGE};}
function catalogPage(page,categoryId){
  page=Math.max(1,parseInt(page,10)||1);
  var cid=LEGACY[String(categoryId||"m3")]||String(categoryId||"m3");
  if(!validCategory(cid))cid="m3";
  var key=listPrefix+cid+":"+page;var cached=cacheRead(key);
  if(cached&&Array.isArray(cached.items))return {items:cached.items,page:page,hasMore:!!cached.hasMore};
  session(false);
  var sc=cid==="m41"?1:(cid==="m42"?2:0);
  var mid=sc?4:(Number(cid.slice(1))||3);
  var r=listDiscovery(mid,page,sc);
  if(r.items.length)cacheWrite(key,{items:r.items,hasMore:r.hasMore},listTtlMs);
  rememberSuggest(r.items);
  return r;}
function search(page,keyword){
  page=Math.max(1,parseInt(page,10)||1);
  var kw=String(keyword||"").trim();
  if(!kw)return {items:[],page:page,hasMore:false};
  var key=listPrefix+"search:"+kw+":"+page;var cached=cacheRead(key);
  if(cached&&Array.isArray(cached.items))return {items:cached.items,page:page,hasMore:!!cached.hasMore};
  session(false);
  var all=[];
  [3,6,1,2,5,4].forEach(function(mid){
    try{var d=apiCall("/v2.5/article/search",{keyword:kw,model_id:mid,series_category:0,page:page,size:10});
      if(Array.isArray(d))all=all.concat(d);}catch(e){}});
  var its=itemsOf(all);
  var r={items:its,page:page,hasMore:its.length>=10};
  if(its.length)cacheWrite(key,{items:its,hasMore:r.hasMore},listTtlMs);
  rememberSuggest(its);
  return r;}
function rememberSuggest(items){try{var c=cacheRead(suggestKey);
  var titles=c&&Array.isArray(c.titles)?c.titles:[];
  items.forEach(function(d){if(titles.indexOf(d.title)<0)titles.unshift(d.title);});
  cacheWrite(suggestKey,{titles:titles.slice(0,60)},poolTtlMs);}catch(e){}}
function suggestions(keyword){var kw=String(keyword||"").trim();
  var c=cacheRead(suggestKey);var titles=c&&Array.isArray(c.titles)?c.titles:[];
  if(!kw)return titles.slice(0,10);
  return titles.filter(function(t){return t.indexOf(kw)>=0;}).slice(0,10);}
function validRecommendation(genre,cursor){return true;}
function recommendations(genre,cursor,seen){
  var exclude={};
  if(seen&&typeof seen==="object")for(var k in seen)if(Object.prototype.hasOwnProperty.call(seen,k))exclude[k]=true;
  var page=catalogPage(1,"m6");var items=[];
  page.items.forEach(function(d){if(!exclude[d.id]&&!exclude[d.sourceId])items.push(d);});
  return {items:items,hasMore:false};}

// ---- 详情 / 播放 ----
function streamsOf(a){var out=[],seen={};
  function add(label,path,keys){path=String(path||"");if(!path)return;
    if(/^https?:\/\//.test(path)){if(!seen[path]){seen[path]=1;out.push({name:label,url:path});}return;}
    var hosts=domainHosts(keys).slice(0,5);
    if(!hosts.length)return;
    hosts.forEach(function(h,i){var u=h+(path.charAt(0)==="/"?path:"/"+path);
      if(!seen[u]){seen[u]=1;out.push({name:hosts.length>1?label+" 线路"+(i+1):label,url:u});}});}
  add("MP4",a.video_download,["flutter_video_download","video","flutter_video_play"]);
  if(a.video_file&&a.video_file!==a.preview_video)add("MP4",a.video_file,["video","flutter_video_play"]);
  if(!out.length)add("预览",a.preview_video,["flutter_video_download","video","flutter_video_play"]);
  add("音频",a.audio_file,["flutter_audio_download","audio"]);
  return out;}
function detailFull(id){
  var key=detailPrefix+id;var cached=cacheRead(key);
  if(cached&&cached.data)return cached.data;
  var data=apiCall("/v2.5/article/detail",{id:id},"2.1.1");
  if(data)cacheWrite(key,{data:data},detailTtlMs);
  return data;}
function detail(sourceId){
  var id=String(sourceId||"").replace(/^one:/,"").split(":")[0];
  if(!/^[1-9][0-9]{0,17}$/.test(id))throw new Error(siteName+" 内容不存在");
  session(false);
  var a=detailFull(id);
  if(!a)throw new Error(siteName+" 详情为空");
  var drama=toDrama(a);
  var streams=streamsOf(a);
  var introParts=[];
  var author=cleanText(a.author||a.actor||"");
  if(author)introParts.push("作者："+author);
  if(a.published_at)introParts.push("发布："+String(a.published_at).slice(0,10));
  if(a.length||a.video_length)introParts.push("时长："+(a.length||a.video_length));
  var desc=cleanText(a.description||"");
  if(desc&&desc!==drama.title)introParts.push(desc.slice(0,800));
  drama.intro=introParts.join("\n");drama.desc=drama.intro;
  if(!streams.length)drama.badge=drama.badge||"图文";
  var title=streams.length?(streams[0].name.indexOf("音频")===0?"音频":"播放"):"内容";
  var chapters=[{id:host.chapterId(drama.id,"1"),source:host.source,title:title,name:title,
    currentEpisode:1,videoUrl:"one-play://"+id,url:"one-play://"+id}];
  return {drama:drama,chapters:chapters};}
function resolveMedia(task){
  var dramaId=task&&task.dramaId?String(task.dramaId):"";
  var sep=dramaId.indexOf(":");
  var id=sep>=0?dramaId.slice(sep+1):dramaId;
  var chapter=task&&task.chapter&&typeof task.chapter==="object"?task.chapter:{};
  var vu=String(chapter.videoUrl||chapter.url||"");
  if(vu.indexOf("one-play://")===0)id=vu.slice(11);
  id=String(id).split(":")[0].split("#")[0];
  if(!/^[1-9][0-9]{0,17}$/.test(id))throw new Error(siteName+" 播放信息无效，请刷新详情");
  session(false);
  var a=detailFull(id);
  var streams=streamsOf(a||{});
  if(!streams.length)throw new Error(siteName+" 该内容暂无可播放视频，可能是图文/阅读/写真");
  var url=streams[0].url;
  var referer=normHost(url)+"/";
  var media={kind:/\.m3u8(\?|$)/i.test(url)?"hls":"mp4",url:url,referer:referer,
    headers:{"User-Agent":userAgent,"Referer":referer}};
  try{var prepared=host.prepareWebMedia(media,siteName);
    if(prepared&&typeof prepared==="object"){var out={};
      for(var k in prepared){try{out[k]=prepared[k];}catch(e){}}
      out.url=url;out.referer=referer;
      if(!out.headers)out.headers=media.headers;
      if(!out.kind)out.kind=media.kind;
      return out;}}catch(e){}
  return media;}
function coverAddress(drama,id){
  if(drama&&typeof drama==="object"&&typeof drama.cover==="string"&&drama.cover)return mediaUrl(drama.cover);
  var n=String(id||(drama&&drama.sourceId)||"").replace(/^one:/,"").trim();
  if(!/^[1-9][0-9]{0,17}$/.test(n))throw new Error(siteName+" 片源标识无效");
  return detail(n).drama.cover;}
function needsExtraMetadata(drama){return !(drama&&drama.intro);}
function extraMetadata(drama,id){
  var n=String(id||(drama&&drama.sourceId)||"").replace(/^one:/,"").trim();
  if(!/^[1-9][0-9]{0,17}$/.test(n))return null;
  try{var d=detail(n).drama;
    return {id:d.id,sourceId:d.sourceId,source:host.source,desc:d.intro,intro:d.intro,
      cover:d.cover,coverUrl:d.coverUrl,tags:d.tags};}catch(e){return null;}}
function catalogState(){return {};}
function restoreCatalogState(raw){return;}
function lines(){var c=cacheRead(sessKey);
  return {current:c&&c.sess?c.sess.api:"",all:apiCandidates(),
    fastest:c&&c.sess?[{url:c.sess.api,ms:0}]:[]};}

module.exports={categories:categories,validCategory:validCategory,catalogPage:catalogPage,
  search:search,detail:detail,resolveMedia:resolveMedia,suggestions:suggestions,
  validRecommendation:validRecommendation,recommendations:recommendations,
  coverAddress:coverAddress,needsExtraMetadata:needsExtraMetadata,extraMetadata:extraMetadata,
  catalogState:catalogState,restoreCatalogState:restoreCatalogState,lines:lines};
