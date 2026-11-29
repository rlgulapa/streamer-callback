// Spotify sign-in callback: decides whether ?code&state may be forwarded, and where to.
// Deployed alone on GitHub Pages, so it has no dependencies (its own base64url and UTF-8 decoding).
// Browser: window.CALLBACK. Node tests: require. Nothing here throws on bad input.
(function(root){
'use strict';
const DEFAULT_HOSTS=['192.168.68.120','moode.local','172.24.1.1'];
const LOOPBACK=['localhost','127.0.0.1','[::1]'];
const MAX=2048;
const TOKEN=/^[A-Za-z0-9._~-]+$/;
const HOSTNAME=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

// Human-readable reasons for the callback page (plain text, shown with textContent).
const MESSAGES={
  missing_state:"This sign-in link is incomplete. Start the sign-in again from Streamer.",
  bad_state:"This sign-in link is damaged. Start the sign-in again from Streamer.",
  host_not_allowed:"This sign-in link isn't for a known Streamer address.",
  missing_code:"Spotify didn't send a sign-in code. Start the sign-in again from Streamer.",
  bad_code:"The sign-in code from Spotify looks wrong. Start the sign-in again from Streamer.",
  bad_query:"This sign-in link is damaged. Start the sign-in again from Streamer."
};

function normHost(h){
  if(typeof h!=='string')return '';
  h=h.toLowerCase();
  if(h.endsWith('.'))h=h.slice(0,-1);
  return h;
}
function validHost(h){return h.length>0&&h.length<=253&&HOSTNAME.test(h);}

// Returns 'http(s)://host[:port]/path' or null. Parsed by hand (not with URL()) so that inputs a
// browser would silently "fix" (backslashes, %2e, tabs, IDN) are refused instead of normalised.
// opts.allowLoopback: also accept localhost / 127.0.0.1 / [::1] on any port. Off by default, so the published
// page never forwards a code to a loopback address (security S15); only the mock server's config turns it on.
function checkReturn(returnTo,extraHosts,opts){
  if(typeof returnTo!=='string'||!returnTo||returnTo.length>MAX)return null;
  if(!/^[\x21-\x7e]+$/.test(returnTo)||returnTo.includes('\\'))return null; // no spaces, controls, non-ASCII, backslash
  const m=/^(https?):\/\/([^/?#]*)([^?#]*)(?:[?#].*)?$/i.exec(returnTo);
  if(!m)return null;
  const scheme=m[1].toLowerCase(),auth=m[2];let path=m[3]||'/';
  if(!auth||auth.includes('@')||auth.includes('%'))return null;
  let host,port='';
  if(auth[0]==='['){
    const v6=/^(\[[^\]]*\])(?::(\d{1,5}))?$/.exec(auth);
    if(!v6||v6[1].toLowerCase()!=='[::1]')return null;
    host='[::1]';port=v6[2]||'';
  }else{
    const hm=/^([A-Za-z0-9.-]+)(?::(\d{1,5}))?$/.exec(auth);
    if(!hm)return null;
    host=normHost(hm[1]);port=hm[2]||'';
    if(!validHost(host))return null;
  }
  if(port!==''){
    const p=Number(port);
    if(!(p>=1&&p<=65535))return null;
    port=String(p);
    if((scheme==='http'&&p===80)||(scheme==='https'&&p===443))port='';
  }
  const extra=(Array.isArray(extraHosts)?extraHosts:[]).map(normHost).filter(validHost);
  const loop=!!(opts&&opts.allowLoopback)&&LOOPBACK.includes(host);
  if(!loop&&!DEFAULT_HOSTS.includes(host)&&!extra.includes(host))return null;
  if(!loop&&port!=='')return null;
  if(!/^\/[A-Za-z0-9._~/-]*$/.test(path)||path.includes('//'))return null;
  if(path.split('/').some(seg=>seg==='..'||seg==='.'))return null;
  return scheme+'://'+host+(port?':'+port:'')+path;
}

// ---------- state decoding (same format as spotify.js: 'nonce.base64url(utf8(returnTo))') ----------
const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function unbase64url(s){
  if(typeof s!=='string'||!/^[A-Za-z0-9_-]*$/.test(s)||s.length%4===1)return null;
  const out=[];let acc=0,bits=0;
  for(let i=0;i<s.length;i++){
    acc=(acc<<6|B64.indexOf(s[i]))&0xffffff;bits+=6;
    if(bits>=8){bits-=8;out.push(acc>>bits&255);}
  }
  if(bits>0&&(acc&((1<<bits)-1)))return null;
  return out;
}
function fromUtf8(b){
  let s='';
  for(let i=0;i<b.length;){
    const c=b[i];let cp,n;
    if(c<0x80){cp=c;n=0;}
    else if(c>=0xC2&&c<=0xDF){cp=c&31;n=1;}
    else if(c>=0xE0&&c<=0xEF){cp=c&15;n=2;}
    else if(c>=0xF0&&c<=0xF4){cp=c&7;n=3;}
    else return null;
    if(i+n>=b.length&&n>0)return null;
    for(let k=1;k<=n;k++){const d=b[i+k];if((d&0xC0)!==0x80)return null;cp=cp<<6|d&63;}
    if((n===2&&(cp<0x800||(cp>=0xD800&&cp<=0xDFFF)))||(n===3&&(cp<0x10000||cp>0x10FFFF)))return null;
    s+=String.fromCodePoint(cp);i+=n+1;
  }
  return s;
}
function stateReturn(state){
  const i=state.lastIndexOf('.');if(i<1)return null;
  const b=unbase64url(state.slice(i+1));if(!b||!b.length)return null;
  return fromUtf8(b);
}

// Reads code/state/error from a query string. Returns {url} or {error: key of MESSAGES}.
function forwardUrl(search,extraHosts,opts){
  if(typeof search!=='string'||search.length>8192)return {error:'bad_query'};
  const q=search[0]==='?'?search.slice(1):search,p={};
  for(const part of q.split('&')){
    if(!part)continue;
    const eq=part.indexOf('='),k=eq<0?part:part.slice(0,eq);let v=eq<0?'':part.slice(eq+1);
    if(k!=='code'&&k!=='state'&&k!=='error')continue;
    if(Object.prototype.hasOwnProperty.call(p,k))return {error:'bad_query'}; // duplicate parameter
    try{v=decodeURIComponent(v.replace(/\+/g,' '));}catch(e){return {error:'bad_query'};}
    p[k]=v;
  }
  if(!p.state)return {error:'missing_state'};
  if(p.state.length>MAX||!TOKEN.test(p.state))return {error:'bad_state'};
  const rt=stateReturn(p.state);if(rt==null)return {error:'bad_state'};
  const base=checkReturn(rt,extraHosts,opts);if(!base)return {error:'host_not_allowed'};
  if(p.error!=null&&p.code!=null)return {error:'bad_query'};
  if(p.error!=null){
    if(!p.error||p.error.length>MAX||!TOKEN.test(p.error))return {error:'bad_query'};
    return {url:base+'?error='+p.error+'&state='+p.state};
  }
  if(!p.code)return {error:'missing_code'};
  if(p.code.length>MAX||!TOKEN.test(p.code))return {error:'bad_code'};
  return {url:base+'?code='+p.code+'&state='+p.state};
}

const CALLBACK={DEFAULT_HOSTS,LOOPBACK,MESSAGES,checkReturn,forwardUrl};
if(typeof module!=='undefined'&&module.exports)module.exports=CALLBACK;else root.CALLBACK=CALLBACK;
})(typeof globalThis!=='undefined'?globalThis:this);
