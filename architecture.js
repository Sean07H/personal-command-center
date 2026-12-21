// Dimensions in metres. Inferred details, not survey data. Local +z points out from a wall.
const ivory=[.83,.74,.57],stone=[.52,.45,.35],slate=[.09,.105,.12],bronze=[.11,.066,.035],glass=[.032,.066,.083],white=[.96,.94,.86],copper=[.08,.18,.16];
export function profile(b,p){
 if(b.cat!=='osu')return p;
 if(wings[b.n])return {style:/Student Union|Whitehurst|Spears/.test(b.n)?'osuArch':'osuBrick',roof:'flat',roofMat:'flat',pitch:0};
 let modern=/Research|Technology|Sciences|Engineering North|Annex|Kerr|Drummond|Wentz|Parker|Scott|Lab/.test(b.n);
 const utility=/Storage|Warehouse|Plant|Maintenance/.test(b.n);
 return {...p,style:utility?'metal':/McKnight/.test(b.n)?'glass':modern?'osuBrickDark':/Whitehurst|Union|Morrill|Willard|Stout|Business|Bennett/.test(b.n)?'osuArch':'osuBrick',roof:modern||b.h>25?'flat':'hip',roofMat:utility?'metal':'shingle',pitch:.45};
}
export function wall(builder,a,b,lo,hi,key,base,tint,id){
 const style=builder.style(key),group=builder.g('w:'+key),dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<.05)return;
 const bays=Math.max(1,Math.round(length*style.bays/style.tw));
 const floors=builder.levels||Math.max(1,Math.round((hi-base)*style.floors/style.th));
 const v=floors/style.floors,u=bays/style.bays;
 const normal=[dz/length,0,-dx/length];
 function band(y,h,V,T){group.quad([a[0],y,a[1]],[b[0],y,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],[0,V],[u,V],[u,T],[0,T],normal,tint,id)}
 if(base>lo+.01&&base<hi){band(lo,base,0,.035);band(base,hi,0,v)}else band(lo,hi,0,v);
}
function frame(batch,id,x,z,angle,base){
 const co=Math.cos(angle),si=Math.sin(angle),at=(u,v,y)=>[x+u*co+v*si,base+y,z+u*si-v*co];
 const uv=[0,0],face=(a,b,c,d,color,normal)=>batch.quad(a,b,c,d,uv,uv,uv,uv,normal,color,id);
 function box(u,v,y,w,d,h,color){
  const l=u-w/2,r=u+w/2,f=v+d/2,b=v-d/2;
  const a=at(l,f,y),e=at(r,f,y),g=at(r,b,y),j=at(l,b,y),A=at(l,f,y+h),E=at(r,f,y+h),G=at(r,b,y+h),J=at(l,b,y+h);
  face(a,e,E,A,color,[si,0,-co]);face(e,g,G,E,color,[co,0,si]);face(g,j,J,G,color,[-si,0,co]);face(j,a,A,J,color,[-co,0,-si]);face(A,E,G,J,color,[0,1,0]);face(a,j,g,e,color,[0,-1,0]);
 }
 function taper(u,v,y,r,R,h,color,count=12){
  const point=(i,s,H)=>at(u+Math.sin(Math.PI*2*(i+.5)/count)*s,v+Math.cos(Math.PI*2*(i+.5)/count)*s,H);
  for(let i=0;i<count;i++){const angle2=(i+1)*2*Math.PI/count+angle;face(point(i,r,y),point(i+1,r,y),point(i+1,R,y+h),point(i,R,y+h),color,[Math.sin(angle2),0,-Math.cos(angle2)]);batch.tri(point(i,R,y+h),point(i+1,R,y+h),at(u,v,y+h),uv,uv,uv,[0,1,0],color,id)}
 }
 return {box,taper,at};
}
export function architecture(b,builder,Batch,Material,library=false){
 const {ring,base,id,obb}=b,H=library?26.9:b.h,academic=b.cat==='osu',house=b.cat==='house',classical=academic&&!/metal|glass|Dark/.test(b.style),flat=b.roofKind==='flat';
 if(b.a<35||b.cat==='canopy'||b.cat==='shed')return;
 const core=library||/^(Student Union|Henry Bellmon Research Center)$/.test(b.n);
 const regions=builder.regions??=new Map();
 const radius=academic?510:house?170:265;
 const index=[radius,Math.floor(b.cx/200),Math.floor(b.cz/200)].join(':');
 if(!core&&!regions.has(index))regions.set(index,{batch:new Batch(index),radius});
 const group=core?(builder.detail??=new Batch('architecture')):regions.get(index).batch;
 const edges=ring.map(([x,z],i)=>{const [X,Z]=ring[(i+1)%ring.length];return {x:(x+X)/2,z:(z+Z)/2,len:Math.hypot(X-x,Z-z),angle:Math.atan2(Z-z,X-x)}}).sort((a,b)=>b.len-a.len);
 const entry=edges.find(e=>-Math.cos(e.angle)>.8&&e.len>edges[0].len*.5)||edges[0];
 const floors=builder.levels||Math.max(1,Math.round(H/4.4));
 for(const edge of edges){
  const {x,z,len,angle}=edge;if(len<1.4)continue;
  const {box,taper}=frame(group,id,x,z,angle,base);
  if(library&&edge===entry)continue;
  if(!house||edge===entry)box(0,.03,H-.16,len+.28,.46,.23,house?white:ivory);
  if(academic||b.cat==='greek'||b.cat==='civic'){
   box(0,.04,-.8,len+.15,.28,1.45,stone);
   box(0,.1,H-.62,len+.25,.42,.27,stone);
   box(0,.15,H-.39,len+.52,.74,.23,ivory);
   if(flat)box(0,0,H+.04,len+.32,.48,.95,ivory);
   if(floors>=3)box(0,.05,H/floors-.12,len+.22,.46,.3,ivory);
   if(len>6&&classical){
    const count=Math.round(len/4),spacing=len/count;
    for(let j=0;j<=count;j+=3){const u=-len/2+j*spacing;box(u,.06,.55,.46,.36,H-1.1,library?ivory:stone);box(u,.13,H-1.1,.75,.55,.52,ivory)}
    const cell=Math.floor(x/160)+':'+Math.floor(z/160),cells=builder.cells??=new Map();if(!cells.has(cell))cells.set(cell,new Batch(cell));
    const detail=frame(cells.get(cell),id,x,z,angle,base);
    for(let j=0;j<count;j++)for(let level=0;level<floors;level++){
     const u=(j+.5)*spacing-len/2,dy=H/floors;
     detail.box(u,.1,(level+.19)*dy-.14,spacing*.55,.32,.14,ivory);
    }
   }
  }
  if(edge!==entry||len<4||H<3)continue;
  const wide=classical&&len>13&&H>7,span=library?27:wide?Math.min(12,len*.7):house?2.4:3.8,depth=library?5:wide?2.55:1.3,top=library?H-2:wide?Math.min(H-1,8.4):2.74;
  for(let j=0;j<4;j++)box(0,depth/2,.15*j-.65,span+1.5-j*.35,depth+3.6-j*.8,.8,stone);
  const doors=library?3:1;
  for(let j=0;j<doors;j++){
   const u=(j-(doors-1)/2)*7.4,W=house?1.15:library?3.5:2.34;
   box(u,.19,.6,W+.4,.5,library?5:2.8,ivory);box(u,.48,.6,W,.14,library?4.7:2.52,bronze);
   for(const k of [-1,1])box(u+k*W*.245,.57,1.16,W*.42,.08,library?3.6:1.64,glass);
  }
  box(0,depth/2,top,span+.5,depth+.6,.44,ivory);box(0,depth/2,top+.44,span+.86,depth+.9,.21,slate);
  const cols=library?8:wide?4:2,r=library?.6:wide?.29:.105;
  for(let j=0;j<cols;j++){
   const u=(j/(cols-1)-.5)*(span-2*r);
   if(wide)taper(u,depth,.6,r,r*.86,top-.6,ivory,8);else box(u,depth,.6,.19,.19,top-.6,ivory);
   if(wide)for(const y of [.6,top-.59])box(u,depth,y,r*2.6,r*2.6,.6,white);
  }
  if(library){box(0,depth/2,top+.65,span,depth+.4,1.5,ivory);box(0,depth/2,top+2.15,span+1,depth+1,.45,white)}
 }
 if(library)libraryFront(builder,group,b);else namedRoofs(b,builder,group);
 if(library||/^(Student Union|Henry Bellmon Research Center)$/.test(b.n)){
  const s=library?1:.56,angle=obb.ang,x=library?387.5:b.n==='Student Union'?470:231,z=library?290:b.n==='Student Union'?482:158,{box,taper}=frame(group,id,x,z,angle,base+H);
  for(const [w,y,h,c] of [[15,0,1.4,stone],[13,1.4,5,ivory],[14,6.4,.8,white],[11,7.2,7.5,ivory],[12,14.7,.7,white],[10,15.4,.7,stone]])if(!library||y>8)box(0,0,y*s,w*s,w*s,h*s,c);
  for(let i=0;i<4;i++){
   const side=frame(group,id,x,z,angle+i*Math.PI/2,base+H);
   if(!library)for(const u of [-3.4,0,3.4])side.box(u*s,6.53*s,2*s,1.55*s,.12*s,3.65*s,slate);
   if(!library){side.box(0,5.56*s,8*s,4.5*s,.2*s,5.6*s,slate);
   for(let k=0;k<10;k++)side.box(0,5.72*s,(8+k*.56)*s,4.65*s,.35*s,.16*s,stone);
   for(const u of [-4.5,-3.2,3.2,4.5])side.box(u*s,5.6*s,7.2*s,.7*s,.68*s,7.5*s,white);}
  }
  for(const [y,r,R,h,c] of [[16,6,4.3,2,copper],[18,4,4,5,white],[23,4.5,4.5,.6,ivory],[23.6,4.4,2.8,2.6,copper],[26.2,2.8,2.2,3,white],[29.2,2.65,2.65,.54,ivory],[29.74,2.55,.14,12,white],[41.74,.16,.08,3,bronze]])taper(0,0,y*s,r*s,R*s,h*s,c,8);
  for(let j=0;j<8;j++){const side=frame(group,id,x,z,angle+j*Math.PI/4,base+H);side.box(0,3.72*s,18.6*s,1.5*s,.15*s,3.9*s,slate)}
  b.top=base+H+44.74*s;
 }
}
export function finish(builder,meshes,Material){
 const mat=new Material({vertexColors:true,roughness:.82});
 const add=(batch,near)=>{const mesh=batch?.build(mat);if(!mesh)return;mesh.name='stonework';if(near){mesh.castShadow=near===510;mesh.userData.near=(near+mesh.geometry.boundingSphere.radius)**2}meshes.push(mesh)};
 add(builder.detail,false);builder.cells?.forEach(b=>add(b,155));builder.regions?.forEach(({batch,radius})=>add(batch,radius));
}

// A second skin around the existing superellipse bowl, with a glazed concourse.
export function stadium(builder, Batch, owner, ringAt, cx,cz,base,cos,sin){
 const batch=builder.detail??=new Batch('architecture');
 const ring=[];
 for(let n=0;n<240;n++){
  const [x,z]=ringAt(0,n*Math.PI/120);
  ring.push([cx+(x*cos-z*sin)*1.012,cz+(x*sin+z*cos)*1.012]);
 }
 builder.levels=4;builder.ring(ring,base-1.5,base+20,'osuArch',base,[1,.95,.9],owner);
 builder.levels=1;builder.ring(ring,base+20,base+25,'glass',base+20,[.5,.6,.66],owner);
 for(let i=0;i<ring.length;i++){
  const [x,z]=ring[i],[X,Z]=ring[(i+1)%ring.length],a=Math.atan2(Z-z,X-x),w=Math.hypot(X-x,Z-z);
  const {box}=frame(batch,owner,(x+X)/2,(z+Z)/2,a,base);
  for(const h of [1,19.8,24.9])box(0,0,h,w+.2,1.7,.7,ivory);
  if(i%3===0||w>5)box(-w/2,0,0,1.5,1.8,26,stone);
  for(let j=4;j<w-1;j+=4)box(j-w/2,0,0,.72,1.5,25,ivory);
 }
}
// South elevation: three Roman arches with recessed doors, mullioned reading room
// windows and a separate dormered roof over the original front wing.
function libraryFront(builder,group,b){
 const id=b.id,base=b.base,x=387.5,z=299.43;
 const front=frame(group,id,x,z,Math.PI,base),{box,at}=front;
 const brick=[.41,.117,.059],red=[.32,.082,.04],dark=[.026,.04,.052];
 const masonry=builder.g('w:masonry'),whiteUV=[0,0];
 function quad(a,c,d,e,color,normal){group.quad(a,c,d,e,whiteUV,whiteUV,whiteUV,whiteUV,normal,color,id)}
 function brickwork(u,v,y,w,d,h){
  const rect=[[x-u-w/2,z+v-d/2],[x-u+w/2,z+v-d/2],[x-u+w/2,z+v+d/2],[x-u-w/2,z+v+d/2]];
  for(let i=0;i<4;i++){
   const [X,Z]=rect[i],[Y,W]=rect[(i+1)%4],L=Math.hypot(X-Y,Z-W);
   masonry.quad([X,base+y,Z],[Y,base+y,W],[Y,base+y+h,W],[X,base+y+h,Z],[0,0],[L/8,0],[L/8,h/6],[0,h/6],[W-Z,0,X-Y],[1,1,1],id);
  }
  box(u,v,y+h-.045,w,d,.05,red);
 }
 function panes(u,v,y,w,h,n,m){
  box(u,v,y,w,.23,h,dark);
  for(let a=0;a<n;a++)for(let k=0;k<m;k++)box(u+w*((a+.5)/n-.5),v+.13,y+(k+.05)*h/m,w/n-.075,.08,h/m-.087,k<m*.34?[.056,.065,.076]:[.115+.01*k,.152+.012*k,.18+.015*k]);
 }
 brickwork(0,-.35,0,75.32,1,26.91);
 for(const side of [-1,1]){
  for(let i=0;i<7;i++){
   const u=side*(12+i*3.92);
   box(u,.2,1.4,2.98,.18,18.36,stone);
   panes(u,.39,1.65,2.54,17.86,4,14);
   box(u,.68,7.3,2.6,.18,1.05,dark);
   box(u,.68,18.2,2.6,.18,1.05,dark);
   box(u,.27,21.5,2.16,.36,2.78,ivory);
   panes(u,.49,21.71,1.76,2.36,3,4);
   for(const a of [-1,1])box(u+a*1.57,.39,1,.41,.51,18.7,brick);
   if(i<6){box(u,-2.8,26.74,1.75,2.4,1.96,slate);box(u,-1.55,26.95,1.35,.19,1.4,stone);panes(u,-1.42,27,1.09,1.25,2,2);box(u,-2.73,28.71,2.02,2.94,.29,dark)}
  }
  brickwork(side*32,-9,27,1.64,3.1,6.7);box(side*32,-9,33.7,1.95,3.47,.35,ivory);
 }
 for(const h of [1.22,19.72,25.19])box(0,.27,h,75.8,.96,.54,ivory);
 box(0,0,25.94,75.91,1.58,.3,stone);
 box(0,0,26.28,75.74,1.27,.59,brick);
 builder.gable(x,z-10.6,37.25,10,0,26.94,6.69,.34,'shingle','masonry',base,[1,1,1],[.47,.5,.53],id,true);
 builder.gable(x,270,24.9,24.8,0,26.98,5.02,.08,'shingle','masonry',base,[1,1,1],[.58,.6,.61],id,true);
 // Entrance and terrace
 box(0,4,.02,75.7,8,1.32,stone);brickwork(0,7.95,0,75.8,.5,1.25);
 box(0,8,1.25,76,.77,.2,ivory);
 for(let j=0;j<8;j++)box(0,8+j*.48,-.4,22+j*.15,1.05,1.86-j*.18,stone);
 for(const side of [-1,1])brickwork(9.6*side,2.55,1.36,2.8,5.1,22.82);
 for(const u of [-7.8,-2.6,2.6,7.8]){
  brickwork(u,4.05,1.41,1.05,2.05,17.1);
  for(const y of [1.4,17.42,18.03])box(u,4.05,y,1.5,2.5,.54,ivory);
 }
 for(const u of [-5.2,0,5.2]){
  panes(u,.68,1.42,4,17,5,13);
  box(u,1,1.43,3.91,.8,5.35,ivory);box(u,1.53,1.46,3.2,.46,4.9,bronze);
  for(const offset of [-.74,.74])panes(u+offset,1.84,1.89,1.26,4,2,5);
  group.tri(at(u-2.18,1.66,6.71),at(u+2.18,1.66,6.71),at(u,1.66,8.24),whiteUV,whiteUV,whiteUV,[0,0,1],ivory,id);
  const pt=(j,v)=>at(u+Math.cos(Math.PI*j/18)*2.08,v,18.54+Math.sin(Math.PI*j/18)*2.08);
  for(let j=0;j<18;j++){
   const A=pt(j,5.1),B=pt(j+1,5.1),U=pt(j,3),V=pt(j+1,3);
   quad(A,B,[B[0],base+21,B[2]],[A[0],base+21,A[2]],j===9?ivory:brick,[0,0,1]);
   quad(A,U,V,B,red,[0,-1,0]);
  }
 }
 brickwork(0,2.51,21,22,5.1,4.8);
 for(const y of [21.42,22.02,24.49,25.78])box(0,2.55,y,22.6,5.72,.45,ivory);
 brickwork(0,0,26,16,8,1.71);box(0,0,27.71,16.4,8.6,.42,ivory);
 // Brick drum and stone-framed circular windows below the white belfry.
 brickwork(0,-9.43,26.9,13.7,13.7,9.1);
 for(const y of [35.65,36.46,37.7])box(0,-9.43,y,14.67,14.67,.47,ivory);
 box(0,-9.43,36,14,14,1.86,brick);
 for(let i=0;i<4;i++){
  const side=frame(group,id,x,290,i*Math.PI/2,base);
  function circle(j,r,v){return side.at(Math.cos(j*Math.PI/12)*r,v,32.53+Math.sin(j*Math.PI/12)*r)}
  for(let j=0;j<24;j++){
   quad(circle(j,1.29,6.93),circle(j+1,1.29,6.93),circle(j+1,1.67,6.93),circle(j,1.67,6.93),ivory,null);
   group.tri(circle(j,1.31,6.92),circle(j+1,1.31,6.92),side.at(0,6.92,32.53),whiteUV,whiteUV,whiteUV,null,dark,id);
  }
  for(const u of [-.61,0,.61]){side.box(u,7,31.3,.075,.07,2.46,stone);side.box(0,7,32.5+u,2.45,.07,.075,stone)}
  for(let j=0;j<14;j++)side.box(j-6.5,7,36.9,.13,.14,.8,ivory);
  for(const u of [-6.58,6.58]){side.box(u,6.58,37,1.08,1.08,1.6,ivory);side.taper(u,6.58,38.6,.54,.12,.82,white)}
  side.box(0,5.5,37.9,11,1,3.72,white);panesOnTower(side);
 }
 function panesOnTower(side){side.box(0,6.11,38.21,3,.12,2.96,glass);for(let i=-2;i<=2;i++){side.box(i*.57,6.21,38.2,.09,.08,2.97,ivory);side.box(0,6.21,39.66+i*.57,3,.08,.08,ivory)}}
}
// Roof rectangles are selected in the same local metre grid as the OSM rings.
const wings={
 'Student Union':[[435,441,485,456,5],[439,450,459,523,6],[436,514,488,527,4],[458,508,480,587,6.6],[458,453,483,515,7],[484,441,549,461,6],[493,423,518,447,6.8],[509,485,553,502,5]],
 'Henry Bellmon Research Center':[[217,119,246,212,6.5],[222,109,238,145,4]],
 'Life Sciences East':[[264,244,336,264,5.1],[260,241,276,267,5],[325,240,341,267,5]],
 'Whitehurst':[[264,378,338,400,5.3],[260,378,277,403,5],[325,378,342,403,5]],
 'Engineering South':[[440,243,533,263,5.5],[433,241,450,266,5.1],[498,241,517,266,5]],
 'Physical Sciences':[[248,149,331,168,4.7],[324,140,344,218,5.5]],
 'Morrill Hall':[[647,360,698,382,6.2],[665,370,680,386,5]],
 'Spears School of Business':[[581,289,611,309,5.2],[582,336,611,358,5.2]]
};
function namedRoofs(b,builder,batch){
 const sections=wings[b.n];if(!sections)return;
 const y=b.base+b.h,roofColor=[.52,.55,.58];
 b.roofKind='hip';
 for(const [x,z,X,Z,h] of sections){
  const angle=X-x>Z-z?0:Math.PI/2,half=Math.max(X-x,Z-z)/2,depth=Math.min(X-x,Z-z)/2;
  builder.gable((X+x)/2,(Z+z)/2,half,depth,angle,y+.51,h,.28,'shingle','masonry',b.base,ivory,roofColor,b.id,true);
  b.top=Math.max(b.top,y+h+.51);
  const {box}=frame(batch,b.id,(X+x)/2,(Z+z)/2,angle,y);
  for(const side of [-1,1]){
   for(let offset=-half+6;offset<half-4;offset+=6.2){
    box(offset,side*(depth-2.4),.94,1.96,2.8,1.76,slate);
    box(offset,side*(depth-.95),1.13,1.5,.18,1.36,ivory);
    box(offset,side*(depth-.82),1.25,1.22,.14,1.11,glass);
    box(offset,side*(depth-.72),1.25,.08,.08,1.11,white);
    box(offset,side*(depth-2.22),2.68,2.17,3.28,.16,slate);
   }
   if(half>22){box((half-depth)*side,0,1,1.53,2.9,h+1.5,[.33,.093,.057]);box((half-depth)*side,0,h+2.43,1.86,3.2,.41,ivory)}
  }
 }
 if(b.n==='Spears School of Business'){
  const roof=builder.g('r:shingle'),point=(i,r,H)=>[607.5+r*Math.cos(i*Math.PI/28),y+H,322.7+r*Math.sin(i*Math.PI/28)];
  for(let i=-14;i<14;i++)for(const radius of [12.6,34.4]){
   roof.quad(point(i,radius,.4),point(i+1,radius,.4),point(i+1,23,5.8),point(i,23,5.8),[i/2,0],[(i+1)/2,0],[(i+1)/2,2],[i/2,2],[0,1,0],roofColor,b.id);
   const p=point(i,radius===12.6?12.1:34.9,0),a=i*Math.PI/28;
   frame(batch,b.id,p[0],p[2],a,b.base).box(0,0,.6,1.1,.72,b.h-.6,stone);
  }
 }
}
export const hasCustomRoof=name=>Object.hasOwn(wings,name);
