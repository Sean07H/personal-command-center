const icons={
 search:'M20 20l-4.6-4.6 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
 directory:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 route:'M7 18h9a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h9M7 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M22 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14M12 17v.15',
 orbit:'M2 5l6-2 8 2 6-2v16l-6 2-8-2-6 2zM8 3v16m8 2V5',
 walk:'M15 3a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 1 1 2.8 0M6 13l1.2-4 5-2.5L16 11l3 1M12 7l-2 7 5 3 1 5M10 14l-1 4-4 4',
 fly:'M21 3L3 10l7 3.5L14 21zM10 13.5L21 3',tour:'M3 6h12v12H3zM15 10l6-3v10l-6-3',
 locate:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 2v4m0 12v4M2 12h4m12 0h4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18L18 6',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12l2 2M20 4l-2 2M6 18l-2 2',moon:'M21 14A10 10 0 0 1 10 3a9 9 0 1 0 11 11',
 play:'M7 4l12 8-12 8z',pause:'M9 5v14m6-14v14',map:'M2 5l6-2 8 2 6-2v16l-6 2-8-2-6 2zM8 3v16m8 2V5',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',back:'M19 12H5m6-6l-6 6 6 6'
};
export function hud(R,ctrl){
 const {map,mode,stage,nav,open,panel,setPanel,toggle,setDirectory,help,stats,mini,setMini,clock,playing,play,hour,time,season}=ctrl;
 const el=R.jsx,all=R.jsxs;
 const icon=(key,size=20)=>el('svg',{viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor',strokeWidth:1.85,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,children:el('path',{d:icons[key]})});
 const button=(name,title,onClick,label='',active=false)=>all('button',{type:'button',title,'aria-label':title,className:active?'active':'',onClick,children:[icon(name),label&&el('span',{children:label})]},name);
 const zone=(className,children)=>all('div',{className:'hud '+className,children});
 const menu=v=>{setPanel(v);toggle(!open||panel!==v)};
 const zoom=f=>{if(map.mode!=='orbit')map.setMode('orbit');const c=map.camera.position,t=map.controls.target;map.anim=null;c.sub(t).multiplyScalar(f).add(t);map.controls.update()};
 const north=()=>{if(map.mode!=='orbit')map.setMode('orbit');let c=map.camera.position,t=map.controls.target;map.animateTo(c.clone().set(t.x,c.y,t.z+Math.hypot(c.x-t.x,c.z-t.z)),t.clone())};
 return all(R.Fragment,{children:[
 zone('identity',[
 el('a',{href:'./index.html?view=home',title:'Back to Command Center',children:el('img',{src:'./osu-mark-reference.png',alt:'OSU'})}),all('div',{children:[el('strong',{children:'Campus Explorer'}),el('small',{children:'Oklahoma State University'})]}),
 el('a',{href:'./index.html?view=home',title:'Back to Command Center','aria-label':'Back to Command Center',children:icon('back',18)})]),
 zone('lookup',[button(open?'close':'search',open?'Close panel':'Search campus',()=>open?toggle(false):menu('places'),open?'Close panel':'Search campus…'),button('directory','Open campus directory',()=>setDirectory(true))]),
 zone('actions',[button('layers','Layers',()=>menu('view'),'Layers',open&&panel==='view'),button('route','Route',()=>stage!=='idle'?map.cancelNavPick():map.setNavStage(nav?.start?'end':'start'),'Route',stage!=='idle'),button('help','Help',()=>help(true))]),
 zone('dock',['orbit','walk','fly','tour'].map((m,i)=>{let label=['Aerial','Walk','Fly','Tour'][i];return button(m,label,()=>m==='tour'?map.startTour():map.setMode(m),label,m===mode)})),
 zone('tools',[
 all('button',{title:'Face north',className:'compass',onClick:north,children:[el('b',{children:'N'}),el('i',{style:{transform:`rotate(${-(stats?.yaw||0)}rad)`}})]}),
 zone('zoom',[button('plus','Zoom in',()=>zoom(.78)),button('minus','Zoom out',()=>zoom(1.27))]),button('locate','Find me',()=>map.locateMe()),button('reset','Reset view',()=>map.resetView()),button('map','Minimap and performance',()=>setMini(!mini),'',mini),button('expand','Fullscreen',()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>window.open('./campus-explorer.html','_blank'))})]),
 zone('daylight',[all('div',{children:[icon(hour>=6&&hour<19?'sun':'moon',22),el('strong',{children:time}),el('small',{children:season}),button(playing?'pause':'play',playing?'Pause day':'Play day',()=>play(!playing))]}),el('input',{type:'range',min:0,max:24,step:.05,value:hour,'aria-label':'Time of day',onChange:e=>clock(+e.target.value),style:{'--time':hour/24*100+'%'}})]),
 el('div',{className:'credits',children:'© OpenStreetMap contributors  ·  Imagery © Esri  ·  USGS'})
 ]});
}
