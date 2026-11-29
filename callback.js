// Spotify sign-in callback page logic (no inline script: the page's CSP only allows 'self' scripts).
(function(){
'use strict';
var msg=document.getElementById('msg'),link=document.getElementById('link');
var C=window.CALLBACK,cfg=window.CALLBACK_CONFIG||{};
function fail(text){msg.textContent=text;link.hidden=true;link.removeAttribute('href');}
if(!C){fail('This page is missing a file. Start the sign-in again from Streamer.');return;}
var r=C.forwardUrl(location.search,Array.isArray(cfg.tailscaleHosts)?cfg.tailscaleHosts:[],{allowLoopback:cfg.allowLoopback===true});
if(r&&r.url){
  msg.textContent='Returning to Streamer…';
  link.href=r.url;
  link.textContent='Tap here if nothing happens';
  link.hidden=false;
  location.replace(r.url);
}else{
  fail((r&&C.MESSAGES[r.error])||C.MESSAGES.host_not_allowed);
}
})();
