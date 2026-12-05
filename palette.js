"use strict";
(() => {
  // id, label, page, panel, accent, write. Presets affect no workload state.
  const groups = [
    ["Phosphor on black", [
      ["crt-green","CRT Green","#000000","#050805","#56FF00","#FF7200"],
      ["crt-amber","Amber CRT","#000000","#0B0700","#FFB000","#F0FF00"],
      ["crt-ice","Ice Cyan","#000000","#001014","#00F6FF","#FF6300"],
      ["crt-white","White Phosphor","#000000","#101010","#FFFFFF","#FF4E00"],
      ["crt-magenta","Hot Magenta","#000000","#160013","#FF39EE","#E8FF00"],
      ["crt-red","Red Screen","#000000","#170000","#FF5151","#FFBA00"],
      ["crt-violet","UV Terminal","#000000","#100019","#D575FF","#00FFFF"],
    ]],
    ["Classic clashes", [
      ["dos-blue","DOS Blue","#00008B","#00005D","#FFFF00","#00FFFF"],
      ["c64","C64 Blue","#2013A0","#180D69","#9EBBFF","#FF83F3"],
      ["arcade","Arcade Cyan","#00151D","#002332","#26EEFF","#FF2EF2"],
      ["hazard","Hazard Yellow","#161100","#201800","#F2FF00","#FF4F00"],
      ["matrix","Matrix Lime","#001400","#071B03","#B5FF00","#FF009C"],
      ["teletext","Teletext","#160034","#230046","#FFE600","#00FFFF"],
      ["fire-ice","Fire / Ice","#220600","#2D0C01","#FF7A25","#00F7FF"],
    ]],
    ["Reverse video", [
      ["reverse-lime","Reverse Lime","#91FF00","#C2FF39","#141414","#9A2500"],
      ["reverse-yellow","Reverse Yellow","#FFE600","#FFF44B","#000000","#9B2100"],
      ["reverse-cyan","Reverse Cyan","#00F5FF","#74FFFF","#000B16","#92006E"],
      ["reverse-pink","Reverse Pink","#FF60DD","#FF9EEB","#16001F","#3427B1"],
      ["reverse-orange","Reverse Orange","#FF672A","#FFA765","#180700","#001B80"],
      ["reverse-paper","Black on White","#FFFFFF","#F0F0F0","#000000","#B12300"],
    ]],
  ];
  const presets = groups.flatMap(([,items])=>items);
  const storageKey = "unboxed.checkpoint.terminal.v1";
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
    const light=inkOn(bg)==="#000000", ink=inkOn(panel);
    const well=bg, raised=mix(panel,ink,light?.1:.12);
    const accentWell=accent;
    const writeWell=write;
    const successWell=accent;
    const values={
      bg,panel,well,raised,text:ink,muted:readable(mix(ink,panel,.17),panel,ink),
      subtle:readable(mix(ink,panel,.28),panel,ink),line:readable(mix(panel,ink,.40),panel,ink,3.05),
      edge:readable(mix(panel,ink,.39),panel,ink,3.05),
      accent,focus:readable(accent,panel,ink,3.4),
      "accent-ink":inkOn(accent),"accent-fg":readable(accent,panel,ink),
      "accent-well":accentWell,"accent-well-fg":inkOn(accentWell),
      "accent-edge":readable(accent,panel,ink,3.1),
      "accent-hover":mix(accent,light?"#000000":"#ffffff",.08),
      write:inkOn(writeWell),"write-bg":writeWell,
      "write-edge":readable(write,panel,ink,3.1),
      success:inkOn(successWell),
      "success-well":successWell,"success-edge":readable(accent,panel,ink,3.1),
    };
    root.dataset.checkpointTheme=key;
    root.classList.add("theme-alternate");
    Object.entries(values).forEach(([name,value])=>root.style.setProperty("--"+name,value));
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
