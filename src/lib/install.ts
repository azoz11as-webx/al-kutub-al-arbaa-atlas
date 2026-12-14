import { useEffect, useState } from "react";
import { Platform } from "react-native";

/** The browser's own install prompt (Chrome, Edge, Samsung Internet on Android and desktop). The event is caught by an inline
 *  script in +html.tsx before the bundle loads, so it is not lost; Safari has none, and gets the Add-to-Home-Screen hint instead. */
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type W = Window & { __bip?: BIP | null; __bipListeners?: Array<() => void>; __kutubInstallSent?: number; __kutubLoadSent?: number };

export function isStandalone(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return true;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function isIos(): boolean {
  return Platform.OS === "web" && typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function useInstallPrompt() {
  const [can, setCan] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const w = window as W;
    const sync = () => setCan(!!w.__bip);
    sync();
    (w.__bipListeners ??= []).push(sync);
    const installed = () => {
      w.__bip = null;
      setCan(false);
      setDone(true);
    };
    window.addEventListener("appinstalled", installed);
    return () => {
      w.__bipListeners = (w.__bipListeners ?? []).filter((f) => f !== sync);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  const prompt = async () => {
    const w = window as W;
    const e = w.__bip;
    if (!e) return false;
    await e.prompt();
    const choice = await e.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    w.__bip = null;
    setCan(false);
    if (choice.outcome === "accepted") setDone(true);
    return choice.outcome === "accepted";
  };
  return { canPrompt: can, installed: done || isStandalone(), ios: isIos(), prompt };
}

/** Inline head script: keep the install prompt, and send aggregate-only load/install beacons. No identifiers. Single-quoted only so inject-head can extract the template literal. */
export const INSTALL_CAPTURE = `window.__bip=null;window.__bipListeners=[];window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__bip=e;(window.__bipListeners||[]).forEach(function(f){try{f()}catch(_){}})});
(function(){
  function send(t){
    try{
      var body=JSON.stringify({t:t});
      var blob=new Blob([body],{type:'application/json'});
      if(!navigator.sendBeacon||!navigator.sendBeacon('/api/event',blob)){
        fetch('/api/event',{method:'POST',body:blob,keepalive:true,credentials:'omit',headers:{'content-type':'application/json'}}).catch(function(){});
      }
    }catch(_){}
  }
  window.addEventListener('appinstalled',function(){
    if(window.__kutubInstallSent)return;
    window.__kutubInstallSent=1;
    send('install');
  });
  if(!window.__kutubLoadSent){
    window.__kutubLoadSent=1;
    var stand=false;
    try{stand=!!(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||!!navigator.standalone;}catch(_){}
    send(stand?'standalone':'load');
  }
})();`;
