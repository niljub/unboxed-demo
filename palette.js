"use strict";
(() => {
  // id, label, page, panel, accent, write. Presets affect no workload state.
  const groups = [
    ["Dark essentials", [
      ["bento-mint","Bento Mint","#0B0D0C","#171A18","#82F7B8","#FFC39C"],
      ["blueprint","Blueprint Blue","#0B1422","#142338","#7CC7FF","#FFC290"],
      ["forest","Forest Moss","#11160F","#1C271B","#B9DE8D","#FFBD95"],
      ["copper","Copper Ember","#1A1210","#291C18","#FFB689","#FFCE78"],
      ["twilight","Twilight","#131327","#201E38","#BBAFFF","#F7AFD3"],
      ["saffron","Ink & Saffron","#131613","#242820","#F8D56E","#F6AEA0"],
      ["tidepool","Tidepool","#091719","#13262B","#79EDDB","#FFA98F"],
      ["plum","Plum Smoke","#1A111D","#2B2031","#ECA4E5","#FFD0A1"],
    ]],
    ["High impact", [
      ["acid","Acid Lime","#111310","#21271D","#D5FF5D","#FFA285"],
      ["coral","Solar Coral","#181112","#2A191A","#FFAC9B","#FFD27C"],
      ["orchid","Neon Orchid","#140C22","#231736","#D19DFF","#FFAD9E"],
      ["cyan","Electric Cyan","#08131A","#13242D","#65E6FF","#FACB86"],
      ["sunburst","Sunburst","#191408","#2C2414","#FFCE57","#FF986F"],
      ["pink","Hot Pink","#1C0A17","#30142A","#FF9CDB","#FFCD8C"],
    ]],
    ["Light editions", [
      ["paper","Paper Mint","#EDF4EF","#FFFFFF","#2B956C","#BD663A"],
      ["clay","Warm Clay","#F5EBE4","#FFF8F2","#B95E49","#A66C20"],
      ["cloud","Cloud Blue","#EAF0F8","#F9FCFF","#416FBC","#AC5A2D"],
      ["lilac","Lilac Mist","#F1ECF8","#FCF7FF","#8260BE","#B55A81"],
      ["sand","Golden Sand","#F5F0E3","#FFFAEF","#92701D","#AE512F"],
      ["mono","Monochrome","#EFEFEF","#FFFFFF","#525252","#955927"],
    ]],
  ];
  const presets = groups.flatMap(([,items])=>items);
  const fallback = presets[0][0];
  const storageKey = "unboxed.checkpoint.theme.v1";
  const root = document.documentElement;
  const read = () => {try{return localStorage.getItem(storageKey);}catch{return null;}};
  const channels = c => c.slice(1).match(/../g).map(s=>parseInt(s,16));
  const mix = (a,b,t) => "#"+channels(a).map((v,i)=>Math.round(v+(channels(b)[i]-v)*t).toString(16).padStart(2,"0")).join("");
  const luminance = c => channels(c).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    .reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
  const contrast = (a,b) => {const pair=[luminance(a),luminance(b)].sort((x,y)=>x-y);return (pair[1]+.05)/(pair[0]+.05);};
  const inkOn = bg => contrast("#000000",bg)>contrast("#ffffff",bg)?"#000000":"#ffffff";
  const readable = (color,bg,toward,minimum=4.8) => {
    for(let i=0;i<20;i++){const c=mix(color,toward,i/20);if(contrast(c,bg)>=minimum)return c;}
    return toward;
  };
  let selected,menu;
  function apply(id,save=false){
    const p=presets.find(item=>item[0]===id)||presets[0];
    const [key,name,bg,panel,accent,write]=p;
    const light=luminance(bg)>.48, ink=light?"#18231c":"#f2f7f3";
    const well=mix(bg,panel,.45), raised=mix(panel,ink,light?.08:.07);
    const accentWell=mix(panel,accent,light?.14:.18);
    const writeWell=mix(panel,write,light?.15:.19);
    const successWell=mix(panel,light?"#389867":"#78efad",.19);
    const values={
      bg,panel,well,raised,text:ink,muted:readable(mix(ink,panel,.25),panel,ink),
      subtle:readable(mix(ink,panel,.34),panel,ink),line:mix(panel,ink,.18),
      edge:readable(mix(panel,ink,.39),panel,ink,3.05),
      accent,focus:readable(accent,panel,ink,3.4),
      "accent-ink":inkOn(accent),"accent-fg":readable(accent,panel,ink),
      "accent-well":accentWell,"accent-well-fg":readable(accent,accentWell,ink),
      "accent-edge":readable(accent,panel,ink,3.1),
      "accent-hover":mix(accent,light?"#000000":"#ffffff",.08),
      write:readable(write,writeWell,ink),"write-bg":writeWell,
      "write-edge":readable(write,writeWell,ink,3.1),
      success:readable(light?"#20663e":"#bbffcf",successWell,ink),
      "success-well":successWell,"success-edge":readable(light?"#478564":"#79e5a5",successWell,ink,3.1),
    };
    root.dataset.checkpointTheme=key;
    root.classList.toggle("theme-alternate",key!==fallback);
    Object.entries(values).forEach(([name,value])=>{
      if(key===fallback)root.style.removeProperty("--"+name);
      else root.style.setProperty("--"+name,value);
    });
    root.style.colorScheme=light?"light":"dark";
    if(save){try{localStorage.setItem(storageKey,key);}catch{}}
    selected=p;
    if(menu){sync();if(save)menu.querySelector(".theme-announcer").textContent=name+" applied.";}
    const color=document.querySelector('meta[name="theme-color"]');
    if(color)color.content=bg;
  }
  function sync(){
    menu.querySelectorAll("button[data-preset]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.preset===selected[0])));
    menu.querySelector(".theme-now").textContent=selected[1];
    menu.querySelector(".theme-trigger").style.setProperty("--theme-dot",selected[4]);
  }
  function setup(){
    menu=document.querySelector(".theme-menu");if(!menu)return;
    const list=menu.querySelector(".theme-list"), trigger=menu.querySelector(".theme-trigger");
    groups.forEach(([heading,items])=>{
      const section=document.createElement("section"), h=document.createElement("h3"), grid=document.createElement("div");
      h.textContent=heading;grid.className="theme-grid";
      for(const [id,name,bg,panel,accent,write] of items){
        const button=document.createElement("button"), sample=document.createElement("span");
        button.className="theme-option";button.type="button";button.dataset.preset=id;
        sample.className="theme-sample";sample.setAttribute("aria-hidden","true");
        for(const [i,c] of [bg,panel,accent,write].entries()){
          const part=document.createElement("i");part.style.backgroundColor=c;part.dataset.sample=String(i);sample.append(part);
        }
        const label=document.createElement("span");label.textContent=name;
        button.append(sample,label);button.addEventListener("click",()=>apply(id,true));grid.append(button);
      }
      section.append(h,grid);list.append(section);
    });
    const close = focus=>{menu.open=false;if(focus)trigger.focus();};
    menu.querySelector(".theme-done").addEventListener("click",()=>close(true));
    document.addEventListener("keydown",event=>{if(menu.open&&event.key==="Escape"){event.preventDefault();close(true);}});
    document.addEventListener("click",event=>{if(menu.open&&!menu.contains(event.target))close(false);});
    apply(selected[0]);menu.hidden=false;
  }
  apply(read());
  document.addEventListener("DOMContentLoaded",setup,{once:true});
  window.addEventListener("storage",event=>{if(event.key===storageKey||event.key===null)apply(read());});
})();
