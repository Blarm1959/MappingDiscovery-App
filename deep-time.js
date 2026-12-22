"use strict";
(function(global){
 const MAX_AGE=4.54e9, MODEL_OLDEST=1.8e9, MODEL_YOUNGEST=100000;
 // Each segment is [oldest age, youngest age, years per second at ×1].
 const BANDS=Object.freeze([[MAX_AGE,1e6,1e9],[1e6,1e5,1e5],[1e5,1e4,1e4],[1e4,1000,1000],[1000,100,100],[100,10,10],[10,0,1]].map(Object.freeze));
 const DURATION=BANDS.reduce((total,[old,young,rate])=>total+(old-young)/rate,0);
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 function timeAtAge(age){
   age=clamp(age,0,MAX_AGE);let time=0;
   for(const [old,young,rate] of BANDS){
     if(age>=young)return time+(old-age)/rate;
     time+=(old-young)/rate;
   }
   return DURATION;
 }
 function ageAtTime(time){
   time=clamp(time,0,DURATION);
   if(time>=DURATION)return 0;
   for(const [old,young,rate] of BANDS){
     const duration=(old-young)/rate;
     if(time<duration)return clamp(old-time*rate,young,old);
     time-=duration;
   }
   return 0;
 }
 function rateAtAge(age){return (BANDS.find(([old,young])=>age<=old&&age>young)||BANDS.at(-1))[2];}
 function advance(time,seconds,speed,direction=1){return clamp(time+Math.max(0,seconds)*speed*direction,0,DURATION);}
 function clockAge(time){const a=ageAtTime(time);return Math.min(MAX_AGE,Math.max(0,Math.ceil(a-1e-6)));}
 const model="CAO2024",base="https://gws.gplates.org/reconstruct/";
 const video="https://www.youtube.com/watch?v=PA8r3FVw46c";
 const links={
   earth:["USGS · Age of Earth","https://pubs.usgs.gov/gip/geotime/age.html"],
   chart:["International geological time chart","https://stratigraphy.org/chart"],
   plates:["GPlates · CAO2024 reconstruction model","https://gwsdoc.gplates.org/models/#cao2024"],
   film:["EarthByte · 1.8 billion years of plate motion (play video)",video],
   bgs:["BGS · Geological timechart","https://www.bgs.ac.uk/discovering-geology/fossils-and-geological-time/geological-timechart/"],
   ice:["BRITICE Glacial Mapping Project","https://sheffield.ac.uk/geography-planning/research/geography/projects/britice"],
   iceChrono:["BRITICE-CHRONO · 31,000–15,000 years ago (maps, slideshow and movie)","https://onlinelibrary.wiley.com/doi/full/10.1111/bor.12594"],
   iceMap:["BRITICE · mapped glacial landforms","https://shefuni.maps.arcgis.com/apps/webappviewer/index.html?id=fd78b03a74bb477c906c5d4e0ba9abaf"],
   humanOrigins:["Smithsonian · Homo sapiens origins","https://humanorigins.si.edu/research/whats-hot-human-origins/our-species-arose-least-300000-years-ago"],
   earlyBritain:["Natural History Museum · early humans in Britain","https://www.nhm.ac.uk/discover/the-oldest-human-footprints-in-europe.html"],
   modernBritain:["Natural History Museum · arrival of Homo sapiens","https://www.nhm.ac.uk/discover/when-how-did-modern-humans-homo-sapiens-spread-out-of-africa.html"],
   farming:["Historic England · ancient land use","https://historicengland.org.uk/whats-new/research/back-issues/biodiversity-and-land-use-how-ancient-practices-shaped-britain"],
   archaeology:["Historic England · Aerial Archaeology Mapping Explorer","https://historicengland.org.uk/research/results/aerial-archaeology-mapping-explorer/"]
 };
 const stages=[
   [4.54e9,"Earth forms","Earth forms from material orbiting the young Sun. There is no reliable reconstruction of this modern region at that time."],
   [4e9,"Early crust","Early crust and oceans develop; surviving geological evidence is fragmentary. The onset of modern-style plate tectonics is debated."],
   [1.8e9,"Modelled continental evolution","Earliest boundary of this global plate model. The modern study region may not yet have a valid modelled position."],
   [1e9,"Ancient continental assembly","Reconstructed continents change configuration. The model is global and highly uncertain in deep time."],
   [600e6,"Late Precambrian","Continents are reorganising; the modern British landscape does not yet exist."],
   [450e6,"Ordovician","Ancient oceans and continental fragments change configuration; regional bedrock preserves part of this history."],
   [330e6,"Carboniferous","Changing seas, land and sedimentary basins leave geological evidence across Britain."],
   [250e6,"Early Triassic","The continents are assembled broadly into Pangaea. Local geology is not a literal map of the ancient land surface."],
   [150e6,"Jurassic","Continents are separating. The global model is a reconstruction, not a surveyed map."],
   [66e6,"Cretaceous–Palaeogene boundary","Continental movement continues; present-day relief develops much later."],
   [2.58e6,"Quaternary begins","Repeated glaciations reshape British landscapes. Plate positions alone cannot reconstruct ice, rivers or topography."],
   [900000,"Early human presence in Britain","Footprints of earlier human species at Happisburgh date to roughly 900,000 years ago. This does not establish continuous occupation or human alteration of the selected study area."],
   [300000,"Early Homo sapiens in Africa","The earliest known fossils of our species are approximately 300,000 years old. Human-driven landscape change did not begin everywhere at that date."],
   [100000,"Last glacial cycle","Repeated cold and warmer phases change regional environments. Modern LiDAR and superficial geology provide surviving evidence."],
   [40000,"Early Homo sapiens in Britain","Fossil evidence places our species in Britain roughly 40,000 years ago; occupation was interrupted by glaciation."],
   [30000,"Last British–Irish Ice Sheet","Regional ice-sheet history and mapped glacial landforms are available from BRITICE; the modern map is a reference only."],
   [20000,"Last glacial maximum period","The British–Irish Ice Sheet had grown substantially. BRITICE-CHRONO reconstructs changing regional ice extent; it does not establish the exact condition of each property."],
   [15000,"Ice-sheet retreat","Regional ice retreat and changing coastlines reshape Britain; see the published BRITICE-CHRONO reconstruction and mapped landforms."],
   [10000,"Early Holocene","Ice has retreated from most of Britain. Rivers and soils evolve; archaeology supplies evidence for human activity."],
   [6000,"Farming in Britain","Around 4000 BC the arrival of farming began to change woodland and land use much more extensively. Date is approximate."],
   [0,"Present landscape","Compare modern aerial imagery, LiDAR, geology and historical maps at the selected house."]
 ];
 function dateFromAge(age,now=new Date().getFullYear()){
   if(!Number.isFinite(age)||age<0||age>MAX_AGE)return null;
   const astronomical=now-Math.round(age),year=astronomical>0?astronomical:astronomical-1;
   return {age,year,label:age===0?"Present":age>=1e9?(age/1e9).toLocaleString("en-GB",{maximumFractionDigits:6})+" billion years ago":age>=1e6?(age/1e6).toLocaleString("en-GB",{maximumFractionDigits:6})+" million years ago":age.toLocaleString("en-GB")+" years ago"};
 }
 function parse(raw,now=new Date().getFullYear()){
   if(typeof raw!=="string")return null;
   const s=raw.trim().toLowerCase().replace(/,/g,"").replace(/\s+/g," ");
   if(!s)return null;
   if(s==="present"||s==="now")return dateFromAge(0,now);
   const a=s.match(/^(\d+(?:\.\d+)?)\s*(?:(ka|ma|ga)|(?:(thousand|million|billion)\s+)?(?:years?|yrs?)\s+ago)$/);
   if(a){const mult={ka:1e3,ma:1e6,ga:1e9,thousand:1e3,million:1e6,billion:1e9}[a[2]||a[3]]||1;return dateFromAge(Number(a[1])*mult,now);}
   const m=s.match(/^(-?\d+)\s*(bc|bce|ad|ce)?$/);
   if(!m)return null;
   let year=Number(m[1]);if(!Number.isSafeInteger(year)||year===0||year<0&&m[2])return null;
   if(m[2]==="bc"||m[2]==="bce")year=-year;
   const age=now-(year<0?year+1:year);
   if(age>MAX_AGE||year>2100)return null;
   return {year,age:Math.max(0,age),label:year<0?(-year).toLocaleString("en-GB")+" BC":String(year)};
 }
 function period(age){
   const periods=[[4e9,"Hadean"],[2.5e9,"Archean"],[538.8e6,"Proterozoic"],[485.4e6,"Cambrian"],[443.8e6,"Ordovician"],[419.6e6,"Silurian"],[358.9e6,"Devonian"],[298.9e6,"Carboniferous"],[251.9e6,"Permian"],[201.4e6,"Triassic"],[145e6,"Jurassic"],[66e6,"Cretaceous"],[23.03e6,"Palaeogene"],[2.58e6,"Neogene"],[11700,"Pleistocene"],[0,"Holocene"]];
   return periods.find(([limit])=>age>=limit)?.[1]||"";
 }
 function pointFrom(data){
   const f=data?.type==="FeatureCollection"&&data.features?.length===1?data.features[0]:null;
   const g=f?.geometry;
   if(g?.type!=="Point"||!Array.isArray(g.coordinates)||g.coordinates.length<2)return null;
   const [lon,lat]=g.coordinates;
   return Number.isFinite(lon)&&Number.isFinite(lat)&&Math.abs(lon)<=180&&Math.abs(lat)<=90?[lat,lon]:null;
 }
 // Orthographic globe, drawing only supplied coastlines. The front hemisphere
 // is clipped at its horizon; uncatalogued ages show a graticule without invented land.
 function unit(lon,lat){
   const r=Math.PI/180,a=lon*r,b=lat*r,c=Math.cos(b);
   return [c*Math.cos(a),c*Math.sin(a),Math.sin(b)];
 }
 function frame(lon,lat){
   const r=Math.PI/180,a=lon*r,b=lat*r;
   return {east:[-Math.sin(a),Math.cos(a),0],north:[-Math.sin(b)*Math.cos(a),-Math.sin(b)*Math.sin(a),Math.cos(b)],front:unit(lon,lat)};
 }
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 function projection(v,f){return [dot(v,f.east),dot(v,f.north),dot(v,f.front)];}
 function visibleSegment(a,b){
   if(a[2]<0&&b[2]<0)return null;
   if(a[2]>=0&&b[2]>=0)return [a,b];
   const t=a[2]/(a[2]-b[2]),x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,n=Math.hypot(x,y);
   if(n<1e-9)return null;
   const edge=[x/n,y/n,0];
   return a[2]>=0?[a,edge]:[edge,b];
 }
 function extractLines(data){
   const lines=[];
   function add(line){
     if(!Array.isArray(line)||line.length<2)return;
     let points=[];
     for(const c of line){
       if(Array.isArray(c)&&Number.isFinite(c[0])&&Number.isFinite(c[1])&&Math.abs(c[0])<=360&&Math.abs(c[1])<=90){
         points.push(unit(c[0],c[1]));
       }else{if(points.length>1)lines.push(points);points=[];}
     }
     if(points.length>1)lines.push(points);
   }
   for(const f of data.features||[]){
     const g=f.geometry,c=g?.coordinates;
     if(g?.type==="LineString")add(c);
     if((g?.type==="Polygon"||g?.type==="MultiLineString")&&Array.isArray(c))c.forEach(add);
     if(g?.type==="MultiPolygon"&&Array.isArray(c))for(const polygon of c)if(Array.isArray(polygon))polygon.forEach(add);
   }
   return lines;
 }
 function createGlobe(canvas,document){
   let centre=[-15,30],zoom=1,lines=[],pt=null,drag=null,scheduled=false;
   const grid=[];
   for(let lat=-60;lat<=60;lat+=30){
     const line=[];for(let lon=-180;lon<=180;lon+=3)line.push(unit(lon,lat));grid.push(line);
   }
   for(let lon=-180;lon<180;lon+=30){
     const line=[];for(let lat=-90;lat<=90;lat+=3)line.push(unit(lon,lat));grid.push(line);
   }
   function draw(){
     scheduled=false;
     if(canvas.closest("[hidden]"))return;const ctx=canvas.getContext("2d");if(!ctx)return;
     const w=canvas.clientWidth||600,h=canvas.clientHeight||360,dpr=Math.min(global.devicePixelRatio||1,2);
     const px=Math.round(w*dpr),py=Math.round(h*dpr);
     if(canvas.width!==px||canvas.height!==py){canvas.width=px;canvas.height=py;}
     ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
     const cx=w/2,cy=h/2,r=Math.min(w,h)*.46*zoom,f=frame(...centre);
     const shade=ctx.createRadialGradient(cx-r*.3,cy-r*.35,r*.05,cx,cy,r);
     shade.addColorStop(0,"#366477");shade.addColorStop(.78,"#19404e");shade.addColorStop(1,"#102f3c");
     ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.fillStyle=shade;ctx.fill();ctx.strokeStyle="#7597a4";ctx.lineWidth=1;ctx.stroke();
     ctx.save();ctx.clip();
     function drawLines(source,colour,width){
       ctx.beginPath();ctx.strokeStyle=colour;ctx.lineWidth=width;
       for(const line of source){
         let a=projection(line[0],f);
         for(let i=1;i<line.length;i++){
           const b=projection(line[i],f),seg=visibleSegment(a,b);
           if(seg){const [from,to]=seg;ctx.moveTo(cx+from[0]*r,cy-from[1]*r);ctx.lineTo(cx+to[0]*r,cy-to[1]*r);}
           a=b;
         }
       }
       ctx.stroke();
     }
     drawLines(grid,"rgba(192,222,227,.24)",.7);
     drawLines(lines,"#e2d5a2",1.35);
     if(pt){
       const [x,y,z]=projection(unit(pt[1],pt[0]),f);
       if(z>=0){
         ctx.beginPath();ctx.arc(cx+x*r,cy-y*r,5.5,0,Math.PI*2);ctx.fillStyle="#f5a34f";ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=1.7;ctx.stroke();
       }
     }
     ctx.restore();
   }
   function schedule(){if(!scheduled){scheduled=true;global.requestAnimationFrame(draw);}}
   function rotate(dx,dy){centre[0]=(centre[0]+dx+540)%360-180;centre[1]=clamp(centre[1]+dy,-89.9,89.9);schedule();}
   canvas.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture?.(e.pointerId);});
   canvas.addEventListener("pointermove",e=>{if(drag){rotate((drag.x-e.clientX)*.35/zoom,(e.clientY-drag.y)*.35/zoom);drag={x:e.clientX,y:e.clientY};}});
   for(const name of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(name,()=>{drag=null;});
   canvas.addEventListener("keydown",e=>{
     const dirs={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,10],ArrowDown:[0,-10]};
     if(dirs[e.key]){e.preventDefault();rotate(...dirs[e.key]);}
   });
   global.addEventListener("resize",schedule);
   if(typeof global.ResizeObserver==="function")new global.ResizeObserver(schedule).observe(canvas);
   return {
     setFrame(data,value){
       const replacement=extractLines(data);
       if(!replacement.length)return false;
       // Change coastlines and their matching point together, without drawing a blank frame.
       lines=replacement;pt=value;
       if(pt)centre=[pt[1],pt[0]];
       schedule();return true;
     },
     clear(){lines=[];pt=null;schedule();},
     reset(){zoom=1;centre=pt?[pt[1],pt[0]]:[-15,30];document.getElementById("globe-zoom").value="1";schedule();},
     setZoom(value){zoom=clamp(value,1,3);schedule();},
     redraw:schedule
   };
 }
 function initialise(L,document,fetcher,applyDate,onLocalVisibility=()=>{},onPlacesChanged=()=>{}){
   const get=id=>document.getElementById(id),panel=get("deep-time-panel"),world=get("tectonic-map");
   let study=null,current=null,sequence=[],index=-1,playing=false,timer=null,serial=0,request=null,snapshot=null,pendingAge=null,modelError="",localVisible=true;
   let explorePoint=null,savedHouseDate=null,exploreMap=null,exploreMarker=null,lastExplorerVisible=false,centreExplorer=false;
   const exploreArea=get("earth-explorer"),exploreMapWrap=get("explore-map-wrap"),exploreForm=get("explore-form");
   const saveRow=get("explore-save-row"),saveButton=get("explore-save");
   let savedAvailable=false,saving=false;
   function updateSaved(data,selectId=null){
     if(![2,3].includes(data?.schemaVersion)||!Array.isArray(data.places))throw Error("Invalid places response.");
     savedAvailable=true;onPlacesChanged(data,selectId);
     saveButton.disabled=saving||!savedAvailable||!explorePoint||!!explorePoint.studyId;
   }
   async function readSaved(){
     try{
       const r=await fetcher("/api/saved-places",{cache:"no-store"});
       if(!r.ok)throw Error("Unavailable");
       updateSaved(await r.json());
     }catch(_){savedAvailable=false;saveButton.disabled=true;}
   }
   async function saveCurrent(){
     if(saving||!explorePoint||explorePoint.studyId)return;
     if(!savedAvailable){get("explore-save-status").textContent="Shared places unavailable. Check the LXC service.";return;}
     const name=get("saved-point-name").value.trim(),point=explorePoint,status=get("explore-save-status");
     if(!name||name.length>80){status.textContent="Enter a name for this place.";return;}
     saving=true;saveButton.disabled=true;status.textContent="Saving…";
     try{
       const response=await fetcher("/api/saved-places",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({action:"add",kind:"place",permanent:get("save-permanent").checked,name,lat:point.lat,lon:point.lon})});
       const data=await response.json();
       if(!response.ok)throw Error(typeof data.error==="string"?data.error:"Unable to save place.");
       const saved=data.places.find(p=>p.name===name);
       if(!saved)throw Error("Place not returned by server.");
       if(explorePoint===point){closeExplorer();updateSaved(data,saved.id);applyDate("present");}
       else updateSaved(data);
     }catch(error){status.textContent=error.message||"Unable to save place."; }
     finally{saving=false;saveButton.disabled=!savedAvailable||!explorePoint||!!explorePoint.studyId;}
   }
   saveButton.onclick=()=>void saveCurrent();
   get("explore-open-top").onclick=openExplorer;
   const readPoint=()=>{
     const rawLat=get("explore-lat").value.trim(),rawLon=get("explore-lon").value.trim();
     if(!rawLat||!rawLon)return null;
     const lat=Number(rawLat),lon=Number(rawLon);
     return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180?{lat,lon}:null;
   };
   function showPointOnMap(pt,centre=false){
     if(!exploreMap||!pt)return;
     // The web map is Mercator; the original latitude is retained even at the poles.
     const lon=centre?pt.lon:pt.lon+360*Math.round((exploreMap.getCenter().lng-pt.lon)/360);
     const location=[clamp(pt.lat,-85.0511,85.0511),lon];
     if(exploreMarker)exploreMarker.setLatLng(location);
     else exploreMarker=L.marker(location,{interactive:false,keyboard:false,
       icon:L.icon({iconUrl:"vendor/leaflet/images/marker-icon.png",iconRetinaUrl:"vendor/leaflet/images/marker-icon-2x.png",iconSize:[25,41],iconAnchor:[12,41],shadowUrl:"vendor/leaflet/images/marker-shadow.png",shadowSize:[41,41]})}).addTo(exploreMap);
     if(centre)exploreMap.setView(location,Math.max(exploreMap.getZoom(),2),{animate:false});
     exploreMarker.getElement()?.setAttribute("alt",pt.name||"Selected point");
   }
   function ensureExplorer(){
     if(!exploreMap){
       exploreMap=L.map(get("explore-map"),{worldCopyJump:true,minZoom:1,maxZoom:19}).setView([20,0],2);
       L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(exploreMap);
       exploreMap.on("click",e=>{
         if(!explorePoint||exploreMapWrap.hidden)return;
         const p=e.latlng.wrap();
         activatePoint({lat:Number(p.lat.toFixed(5)),lon:Number(p.lng.toFixed(5)),name:""},false);
       });
     }
     global.requestAnimationFrame(()=>{
       if(!exploreMapWrap.hidden&&explorePoint){
         exploreMap.invalidateSize({pan:false});
         showPointOnMap(explorePoint,centreExplorer);
         centreExplorer=false;
       }
     });
   }
   function setDate(raw,playback=false){
     if(explorePoint)render(parse(raw));
     else applyDate(raw,playback);
   }
   function studyPoint(s){
     return {lat:s.lat,lon:s.lon,name:s.name,kind:s.kind,studyId:s.id};
   }
   function activatePoint(point,centre=true){
     stop();
     if(!explorePoint)savedHouseDate=current;
     const named=point.name||point.lat.toFixed(3)+", "+point.lon.toFixed(3);
     explorePoint={...point,name:named};
     get("explore-lat").value=String(point.lat);get("explore-lon").value=String(point.lon);
     get("explore-name").value=point.name||"";
     get("explore-error").textContent="";
     get("save-permanent").checked=false;
     get("saved-point-name").value=point.name||"";
     get("explore-save-status").textContent="";
     centreExplorer=centre;panel.open=true;viewControl.value="auto";
     clearWorld();setDate("present");syncView();
   }
   function openExplorer(){
     if(study)activatePoint(studyPoint(study));
   }
   function closeExplorer(){
     if(!explorePoint)return;
     stop();const old=savedHouseDate;explorePoint=null;savedHouseDate=null;centreExplorer=false;
     viewControl.value="auto";clearWorld();render(old);syncView();
   }
   function pickDate(){
     const raw=get("deep-jump").value,info=parse(raw);
     if(!info){get("deep-jump-error").textContent="Enter a calendar year, BC date, or geological age.";return;}
     stop();setDate(raw);get("deep-jump-error").textContent="";
   }
   get("deep-jump-go").onclick=pickDate;
   get("deep-jump").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();pickDate();}});
   get("explore-open").onclick=openExplorer;
   get("explore-close").onclick=closeExplorer;
   exploreForm.addEventListener("submit",e=>{
     e.preventDefault();const point=readPoint();
     if(!point){get("explore-error").textContent="Choose a point on the map or enter valid coordinates (latitude −90 to 90, longitude −180 to 180).";return;}
     const name=get("explore-name").value.trim().slice(0,80);
     // A selected residence must keep whole-degree privacy even when the form is submitted.
     if(study&&point.lat===study.lat&&point.lon===study.lon&&(!name||name===study.name)){
       activatePoint(studyPoint(study));return;
     }
     activatePoint({...point,name});
   });
   const globe=createGlobe(get("globe-canvas"),document),viewControl=get("deep-view"),thresholdControl=get("globe-transition");
   function syncView(){
     const choice=viewControl.value,exploring=!!explorePoint;
     const show=panel.open&&(choice==="globe"||(choice==="auto"&&!!current&&current.age>Number(thresholdControl.value)));
     const wasHidden=world.hidden;world.hidden=!show;
     const explorerVisible=panel.open&&exploring;
     exploreArea.hidden=!explorerVisible;exploreMapWrap.hidden=!explorerVisible||show;
     exploreForm.hidden=!explorerVisible||show;
     get("explore-close").hidden=!explorerVisible;
     get("explore-heading").textContent=explorePoint?"Exploring "+explorePoint.name:"";
     get("explore-open").textContent=explorerVisible?"Use selected place":"Explore Earth";
     saveRow.hidden=!explorerVisible||!explorePoint||!!explorePoint.studyId;
     saveButton.disabled=saving||!savedAvailable||!explorePoint||!!explorePoint.studyId;
     
     get("explore-map-note").textContent="Choose another saved place from Places above, or click or tap anywhere on the map. The pin marks its present-day position.";
     const visible=!show&&!explorerVisible;
     if(visible!==localVisible||explorerVisible!==lastExplorerVisible){localVisible=visible;lastExplorerVisible=explorerVisible;onLocalVisibility(visible,explorerVisible);}
     if(explorerVisible&&!show)ensureExplorer();
     if(show&&wasHidden)globe.redraw();
     get("deep-view-status").textContent=show
       ?"Earth globe · reconstruction snapshots are individually dated."
       :panel.open?(choice==="auto"&&current&&current.age<=Number(thresholdControl.value)
         ?"Local reference map"+(exploring?"":" below the timeline")+" · automatic globe-to-map transition at "+Number(thresholdControl.value).toLocaleString("en-GB")+" years ago."
         :"Local reference map."):"";
     get("tectonic-status").hidden=!show;
     updateModelText();
     updateLoadButton();
   }
   viewControl.addEventListener("change",syncView);
   thresholdControl.addEventListener("change",syncView);
   panel.addEventListener("toggle",()=>{if(!panel.open&&explorePoint){closeExplorer();panel.open=false;syncView();}else syncView();});
   get("globe-reset").onclick=()=>globe.reset();
   get("globe-zoom").addEventListener("input",()=>globe.setZoom(Number(get("globe-zoom").value)));
   let position=DURATION,direction=1,speed=1,lastTime=0,lastCommit=-Infinity,lastModel=-Infinity,committing=false,lastRenderedAge=null;
   const slider=get("deep-position"),speedControl=get("deep-speed"),play=get("deep-play"),reverse=get("deep-reverse");
   slider.max=String(DURATION);
   function now(){return global.performance.now();}
   function showClock(){
     const info=dateFromAge(clockAge(position));
     const yearText=info.age>0&&info.age<=10000?" · "+(info.year<0?(-info.year).toLocaleString("en-GB")+" BC":info.year+" AD"):"";
     get("deep-clock").textContent=info.label+yearText;
     slider.value=String(position);
     slider.setAttribute("aria-valuetext",info.label);
     get("deep-time-elapsed").textContent=position.toFixed(2)+" / "+DURATION.toFixed(2)+" s at ×1";
     get("deep-rate").textContent=(rateAtAge(info.age)*speed).toLocaleString("en-GB",{maximumFractionDigits:3})+" years / second";
   }
   function syncButtons(){play.textContent=playing&&direction===1?"Pause":"Play forward";reverse.textContent=playing&&direction===-1?"Pause":"Play backward";}
   function commitPosition(){
     const age=clockAge(position);
     if(age===lastRenderedAge)return;
     committing=true;
     try{setDate(age===0?"present":age+" years ago",true);}finally{committing=false;}
     lastRenderedAge=age;
   }
   function steps(){
     const now=new Date().getFullYear();
     return [...stages.slice(0,-1).map(([age,title,summary])=>({...dateFromAge(age,now),input:age+" years ago",title,summary})),
       ...[496,1200,1841,1900,1950,2000].filter(y=>y<now).map(year=>({...parse(String(year),now),input:String(year),title:"Historical evidence",summary:"Compare the written, archaeological or mapped evidence available for the selected study area."})),
       {...dateFromAge(0,now),input:"present",title:stages.at(-1)[1],summary:stages.at(-1)[2]}].sort((a,b)=>b.age-a.age);
   }
   function addLinks(items){const host=get("deep-links");host.replaceChildren(...items.map(([name,url])=>{const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=name;return a;}));}
   function stop(){if(timer!==null)clearInterval(timer);timer=null;playing=false;syncButtons();}
   function pause(){
     if(!playing)return;
     position=advance(position,(now()-lastTime)/1000,speed,direction);
     stop();showClock();commitPosition();
   }
   function cancelRequest(){
     serial++;if(request)request.abort();request=null;pendingAge=null;
   }
   function clearWorld(){
     cancelRequest();snapshot=null;modelError="";globe.clear();syncView();
   }
   function canModel(){return !!current&&current.age>=MODEL_YOUNGEST&&current.age<=MODEL_OLDEST;}
   function targetAge(info=current){
     return info?clamp(info.age,MODEL_YOUNGEST,MODEL_OLDEST)/1e6:null;
   }
   function canLoadSnapshot(){
     return !!current&&(current.age>=MODEL_YOUNGEST||viewControl.value==="globe");
   }
   function ageLabel(ma){return ma.toLocaleString("en-GB",{maximumFractionDigits:6})+" Ma";}
   function updateLoadButton(){
     const button=get("deep-load");
     button.disabled=!canLoadSnapshot();
     button.textContent=current&&current.age>MODEL_OLDEST?"Load earliest reconstruction":"Load reconstruction";
   }
   function updateModelText(){
     const caption=get("globe-caption"),status=get("tectonic-status"),parts=[];
     if(snapshot){
       const mismatch=!!current&&Math.abs(snapshot.age-current.age/1e6)>1e-7;
       caption.textContent="Modelled coastlines at "+ageLabel(snapshot.age)+(mismatch?" · reference snapshot, not the clock date.":".")+" "+snapshot.pointNote;
       caption.dataset.mismatch=String(mismatch);
       if(current&&current.age>MODEL_OLDEST)parts.push("The clock predates this model. Its earliest supported reconstruction is 1,800 Ma; the displayed snapshot is later than the clock.");
       else if(current&&current.age<MODEL_YOUNGEST)parts.push("The clock is newer than the app’s global-model interval; use the modern/local reference map for detail.");
       else if(mismatch)parts.push("Holding the last successful reconstruction as the clock advances.");
     }else{
       caption.textContent="Reference sphere only · no ancient coastline data loaded.";
       caption.dataset.mismatch="false";
       if(current&&current.age>MODEL_OLDEST)parts.push("No reconstruction exists in this model for the clock date. Earliest supported snapshot: 1,800 Ma (a later reference).");
     }
     if(pendingAge!==null)parts.push("Loading scientific reconstruction at "+ageLabel(pendingAge)+"…"+(snapshot?" Keeping the displayed snapshot until it is ready.":""));
     if(modelError)parts.push(modelError+(snapshot?" The last successful snapshot is retained.":" Use the published EarthByte animation or retry; no substitute geography has been invented."));
     if(snapshot)parts.push("Snapshot: modelled coastlines at "+ageLabel(snapshot.age)+". "+snapshot.pointNote);
     status.textContent=parts.join(" ");
   }
   function render(info){
     const changed=!current||current.age!==info?.age;
     // Manual jumps may cancel an irrelevant in-flight request, but never erase a valid frame.
     if(changed&&!playing&&!committing&&request&&targetAge(info)!==pendingAge)cancelRequest();
     current=info;lastRenderedAge=info?.age??null;
     if(!committing&&!playing){position=info?timeAtAge(info.age):DURATION;showClock();}
     if(!info){get("deep-clock").textContent="Choose a date";}
     if(!info){
       for(const id of ["deep-start","deep-present","deep-play","deep-reverse","deep-position","deep-jump-go"])get(id).disabled=false;
       get("deep-current").textContent="Choose a year or start at Earth's formation";
       get("deep-summary").textContent="";get("deep-evidence").textContent="";
       get("deep-load").disabled=true;get("deep-forward").disabled=true;get("deep-back").disabled=false;addLinks([links.film]);syncView();return;
     }
     sequence=steps();index=sequence.findIndex(x=>x.age===info.age);
     if(playing&&index<0){
       // Use the latest passed milestone as context, not an exact ancient map.
       index=sequence.findLastIndex(x=>x.age>=info.age);
     }
     get("deep-current").textContent=info.label+" · "+period(info.age);
     const stage=sequence[index];
     let message=stage?.summary;
     if(!message)message=info.age>1.8e9?"The selected age predates this global plate model. Only broad geological context is available.":info.age>=2.58e6?"A reconstructed global plate position may be available. Today's terrain and property boundaries are not representations of this landscape.":info.age>=11700?"Ice-age evidence, not a site-level reconstruction. Compare mapped glacial landforms with today's geology and relief.":"Use archaeology, documents and surviving landforms where dated maps do not exist.";
     get("deep-summary").textContent=message;
     get("deep-evidence").textContent=info.age>1.8e9?"Evidence: broad Earth history":info.age>=2.58e6&&canModel()?"Evidence: global tectonic model · approximate":info.age>=11700?"Evidence: glacial / geological research":"Evidence: local research and available historical maps";
     addLinks(info.age>1.8e9?[links.earth,links.chart,links.film]:info.age>=2.58e6&&canModel()?[links.plates,links.film,links.bgs,links.chart]:[links.humanOrigins,links.earlyBritain,links.modernBritain,links.farming,links.iceChrono,links.ice,links.iceMap,links.bgs,links.archaeology]);
     updateLoadButton();
     for(const id of ["deep-start","deep-present","deep-play","deep-reverse","deep-position","deep-jump-go"])get(id).disabled=false;
     get("deep-forward").disabled=info.age===0;
     get("deep-back").disabled=info.age>=MAX_AGE;
     if(info.age>=10000&&!playing)panel.open=true;syncView();
   }
   async function getJson(url,signal){
     const r=await fetcher(url,{signal,mode:"cors",cache:"no-store",referrerPolicy:"no-referrer"});
     if(!r.ok)throw Error("HTTP "+r.status);
     return r.json();
   }
   async function loadWorld({force=false}={}){
     if(!canLoadSnapshot())return;
     const age=targetAge();
     if(request){if(!force||pendingAge===age)return;cancelRequest();}
     if(snapshot?.age===age&&!force)return;
     const generation=++serial,controller=new AbortController();request=controller;pendingAge=age;modelError="";
     const localStudy=explorePoint||study,arbitrary=explorePoint?(!explorePoint.studyId||explorePoint.kind==="place"):study?.kind==="place";
     const timeout=setTimeout(()=>controller.abort(),20000);
     updateModelText();
     try{
       // Fetch matching coastlines and optional coarse regional position concurrently.
       // Publish a single complete frame; no blank canvas between requests.
       const coastline=getJson(base+"coastlines/?time="+age+"&model="+model+"&wrap=true",controller.signal);
       let marker=Promise.resolve({pt:null,note:"No regional point selected."});
       if(localStudy){
         const precision=arbitrary?10:1,lat=Math.round(localStudy.lat*precision)/precision,lon=Math.round(localStudy.lon*precision)/precision;
         marker=getJson(base+"reconstruct_points/?lats="+lat+"&lons="+lon+"&time="+age+"&model="+model+"&fc",controller.signal)
           .then(result=>{const pt=pointFrom(result);return {pt,note:pt?"Orange marker: approximate reconstructed regional position ("+(arbitrary?"selected point":"house region")+"), with model uncertainty.":"No valid reconstructed regional position returned."};})
           .catch(()=>({pt:null,note:"Regional position unavailable."}));
       }
       const [data,point]=await Promise.all([coastline,marker]);
       if(generation!==serial)return;
       if(data?.type!=="FeatureCollection"||!Array.isArray(data.features)||!data.features.length)throw Error("No coastline data");
       const valid=data.features.filter(x=>["Polygon","MultiPolygon","LineString","MultiLineString"].includes(x?.geometry?.type));
       if(!valid.length||!globe.setFrame({type:"FeatureCollection",features:valid},point.pt))throw Error("No usable coastline geometry");
       snapshot={age,pointNote:point.note};modelError="";
     }catch(error){
       if(generation===serial){controller.abort();modelError="Live GPlates reconstruction unavailable.";}
     }finally{
       clearTimeout(timeout);
       if(request===controller){request=null;pendingAge=null;updateModelText();}
     }
   }
   function requestAutomatic(instant){
     if(!get("deep-auto").checked||world.hidden||!canLoadSnapshot()||request||instant-lastModel<5000)return;
     if(snapshot?.age===targetAge())return;
     // A failed remote request is retried at a bounded cadence, never every clock tick.
     lastModel=instant;void loadWorld();
   }
   function go(direction){
     sequence=steps();
     const age=current?.age??0;
     const step=direction>0?sequence.find(s=>s.age<age):[...sequence].reverse().find(s=>s.age>age);
     if(!step){stop();return false;}
     setDate(step.input);
     return true;
   }
   function tick(){
     if(!playing)return;
     const instant=now(),elapsed=(instant-lastTime)/1000;lastTime=instant;
     position=advance(position,elapsed,speed,direction);
     showClock();
     // Update local selection at a bounded cadence. Map requests never slow the clock.
     if(instant-lastCommit>=250||position===0||position===DURATION){
       commitPosition();lastCommit=instant;
     }
     requestAutomatic(instant);
     if(position===0||position===DURATION){stop();commitPosition();}
   }
   function startPlayback(dir){
     panel.open=true;
     if(playing){
       if(direction===dir){pause();return;}
       pause();
     }
     if(!current||(dir>0&&position>=DURATION)||(dir<0&&position<=0)){
       position=dir>0?0:DURATION;
       lastRenderedAge=null;commitPosition();showClock();
     }
     direction=dir;playing=true;lastTime=now();lastCommit=-Infinity;lastModel=-Infinity;syncButtons();
     timer=setInterval(tick,100);
     requestAutomatic(lastTime);
   }
   get("deep-start").onclick=()=>{
     stop();setDate(MAX_AGE+" years ago");panel.open=true;syncView();
     // Explicit Earth forms selection permits early loading before Play is pressed.
     if(get("deep-auto").checked&&!world.hidden&&!request&&snapshot?.age!==targetAge()){
       lastModel=now();void loadWorld();
     }
   };
   get("deep-back").onclick=()=>{pause();go(-1);};
   get("deep-forward").onclick=()=>{pause();go(1);};
   play.onclick=()=>startPlayback(1);
   reverse.onclick=()=>startPlayback(-1);
   get("deep-present").onclick=()=>{stop();setDate("present");panel.open=true;};
   slider.addEventListener("input",()=>{
     stop();
     position=clamp(Number(slider.value),0,DURATION);
     showClock();commitPosition();
   });
   speedControl.addEventListener("change",()=>{
     if(playing){position=advance(position,(now()-lastTime)/1000,speed,direction);lastTime=now();}
     const next=Number(speedControl.value);
     if(Number.isFinite(next)&&next>0)speed=next;
     showClock();
   });
   get("deep-load").onclick=()=>{pause();if(canLoadSnapshot()){if(viewControl.value==="local"||current.age<=Number(thresholdControl.value))viewControl.value="globe";panel.open=true;syncView();void loadWorld({force:true});}};
   get("deep-auto").onchange=()=>{if(!get("deep-auto").checked)cancelRequest();else{lastModel=-Infinity;if(playing)requestAutomatic(now());}updateModelText();};
   showClock();void readSaved();
   return {render(info){if(explorePoint)savedHouseDate=info;else render(info);},stop,closeExplorer,setStudy(s){
     const changed=study&&(study.id!==s.id||study.lat!==s.lat||study.lon!==s.lon);
     study=s;
     if(changed){
       if(explorePoint)activatePoint(studyPoint(s));
       else{stop();clearWorld();}
     }
   }};
 }
 const api={parse,dateFromAge,period,pointFrom,stages,BANDS,DURATION,timeAtAge,ageAtTime,rateAtAge,advance,clockAge,unit,frame,projection,visibleSegment,extractLines,initialise};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(global)global.MappingDiscoveryDeepTime=api;
})(typeof window!=="undefined"?window:null);
