"use client";
import {useEffect,type RefObject} from "react";
import {gsap} from "gsap";

export function useOpportunityMotion(root:RefObject<HTMLElement|null>,view:string,ready:boolean){
 useEffect(()=>{
  if(!ready||!root.current)return;
  const media=gsap.matchMedia();
  media.add("(prefers-reduced-motion: no-preference)",()=>{
    gsap.from(".masthead h1, .masthead p, .page-intro",{y:10,opacity:0,duration:.35,stagger:.06});
  },root.current);
  return ()=>media.revert();
 },[root,view,ready]);
}
