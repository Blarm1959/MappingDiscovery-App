"use strict";
(function(global){
 const MAX_AGE=300000;
 // Each segment is [oldest age, youngest age, years per second at ×1].
 const BANDS=Object.freeze([[MAX_AGE,1e5,1e5],[1e5,1e4,1e4],[1e4,1000,1000],[1000,100,100],[100,10,10],[10,0,1]].map(Object.freeze));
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
 const links={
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
 // These are broad, sourced research milestones, never evidence of occupation
 // at an individual property. British-specific dates are only used for Britain.
 const stages=[
   [300000,"Early Homo sapiens in Africa","Fossils document our species in Africa around 300,000 years ago. Earlier human species existed before this timeline; the date does not establish occupation of the selected place."],
   [100000,"Late Pleistocene","Human populations and environments changed through repeated climatic cycles. Use archaeological and environmental evidence, not a reconstructed property map."],
   [20000,"Last glacial period","Ice sheets, sea levels and environments differed from today. The modern reference map does not depict these ancient conditions."],
   [11700,"Beginning of the Holocene","Climate, coastlines and landscapes changed after the last glacial period. Human activity varied by region."],
   [0,"Present landscape","Compare modern aerial imagery, terrain relief and available historical maps at the selected place."]
 ];
 const britishStages=[
   [40000,"Early Homo sapiens in Britain","Evidence places our species in Britain roughly 40,000 years ago; occupation was interrupted by glaciation."],
   [31000,"British–Irish Ice Sheet","BRITICE-CHRONO publishes regional ice-sheet histories; these do not reconstruct individual properties."],
   [15000,"Ice-sheet retreat in Britain","Retreating ice and changing coastlines reshaped Britain; modern LiDAR and mapped glacial landforms provide surviving regional evidence."],
   [10000,"Mesolithic Britain","After the last glacial period, hunter-gatherer communities used changing landscapes. Evidence varies locally."]
 ];
 const britishYears=[
   ["4000 BC","Neolithic Britain","Farming and settled land use spread in Britain around this period; archaeological evidence is local and incomplete."],
   ["2000 BC","Bronze Age Britain","Metalworking and changing settlement and farming practices; approximate regional period, not a claim about the selected place."],
   ["700 BC","Iron Age Britain","Ironworking and regional settlement patterns developed; use dated archaeological evidence."],
   ["43","Roman Britain","Roman occupation began in AD 43; its extent and survival varied across Britain."],
   ["410","Early medieval Britain","After Roman rule, settlements and land use changed regionally."],
   ["1066","Medieval Britain","Documents, field systems, earthworks and later maps may preserve evidence of medieval land use."],
   ["1500","Post-medieval Britain","Estate, parish and early printed maps may provide documentary and cartographic evidence."]
 ];
 function dateFromAge(age,now=new Date().getFullYear()){
   if(!Number.isFinite(age)||age<0||age>MAX_AGE)return null;
   const astronomical=now-Math.round(age),year=astronomical>0?astronomical:astronomical-1;
   return {age,year,label:age===0?"Present":age.toLocaleString("en-GB")+" years ago"};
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
   if(age>MAX_AGE||year>now)return null;
   return {year,age:Math.max(0,age),label:year<0?(-year).toLocaleString("en-GB")+" BC":String(year)};
 }
 function period(age){return age>=11700?"Pleistocene":"Holocene";}
 function initialise(L,document,fetcher,applyDate,onLocalVisibility=()=>{},onPlacesChanged=()=>{}){
   const get=id=>document.getElementById(id),panel=get("deep-time-panel");
   let study=null,current=null,sequence=[],playing=false,timer=null,localVisible=true;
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
     centreExplorer=centre;panel.open=true;setDate("present");syncView();
   }
   function openExplorer(){
     if(study)activatePoint(studyPoint(study));
   }
   function closeExplorer(){
     if(!explorePoint)return;
     stop();const old=savedHouseDate;explorePoint=null;savedHouseDate=null;centreExplorer=false;
     render(old);syncView();
   }
   function pickDate(){
     const raw=get("deep-jump").value,info=parse(raw);
     if(!info){get("deep-jump-error").textContent="Enter a year, BC date or age within the last 300,000 years.";return;}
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
     // Keep the existing saved-place identity when its coordinates are submitted unchanged.
     if(study&&point.lat===study.lat&&point.lon===study.lon&&(!name||name===study.name)){
       activatePoint(studyPoint(study));return;
     }
     activatePoint({...point,name});
   });
   function syncView(){
     const explorerVisible=panel.open&&!!explorePoint;
     exploreArea.hidden=!explorerVisible;
     exploreMapWrap.hidden=!explorerVisible;exploreForm.hidden=!explorerVisible;
     get("explore-close").hidden=!explorerVisible;
     get("explore-heading").textContent=explorePoint?"Exploring "+explorePoint.name:"";
     get("explore-open").textContent=explorerVisible?"Use selected place":"Explore places";
     saveRow.hidden=!explorerVisible||!explorePoint||!!explorePoint.studyId;
     saveButton.disabled=saving||!savedAvailable||!explorePoint||!!explorePoint.studyId;
     get("explore-map-note").textContent="Choose a saved place above or click or tap anywhere. This is a present-day reference map; save a new point or return to the local map for available historical layers.";
     const visible=!explorerVisible;
     if(visible!==localVisible||explorerVisible!==lastExplorerVisible){localVisible=visible;lastExplorerVisible=explorerVisible;onLocalVisibility(visible,explorerVisible);}
     if(explorerVisible)ensureExplorer();
   }
   panel.addEventListener("toggle",()=>{
     if(!panel.open){stop();if(explorePoint){closeExplorer();panel.open=false;}}
     syncView();
   });
   let position=DURATION,direction=1,speed=1,lastTime=0,lastCommit=-Infinity,committing=false,lastRenderedAge=null;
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
   function inBritain(){
     const p=explorePoint||study;
     return !!p&&p.lat>=49&&p.lat<=61&&p.lon>=-9&&p.lon<=3;
   }
   function steps(){
     const now=new Date().getFullYear();
     const ages=[...stages,...(inBritain()?britishStages:[])].map(([age,title,summary])=>({...dateFromAge(age,now),input:age===0?"present":age+" years ago",title,summary}));
     const years=[...(inBritain()?britishYears:[]),...["1800","1850","1900","1950","2000"].map(y=>[y,"Documentary and mapped evidence","Compare dated records and map editions where coverage is available."])];
     return [...ages,...years.map(([input,title,summary])=>({...parse(input,now),input,title,summary})).filter(x=>Number.isFinite(x.age)&&x.age>0)].sort((a,b)=>b.age-a.age);
   }
   function addLinks(items){const host=get("deep-links");host.replaceChildren(...items.map(([name,url])=>{const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=name;return a;}));}
   function stop(){if(timer!==null)clearInterval(timer);timer=null;playing=false;syncButtons();}
   function pause(){
     if(!playing)return;
     position=advance(position,(now()-lastTime)/1000,speed,direction);
     stop();showClock();commitPosition();
   }
   function render(info){
     current=info;lastRenderedAge=info?.age??null;
     if(!committing&&!playing){position=info?timeAtAge(info.age):DURATION;showClock();}
     if(!info){
       get("deep-clock").textContent="Choose a date";
       get("deep-current").textContent="Choose a date in human history";
       get("deep-summary").textContent="";get("deep-evidence").textContent="";
       get("deep-forward").disabled=true;get("deep-back").disabled=false;
       addLinks([links.humanOrigins]);syncView();return;
     }
     sequence=steps();
     const stage=sequence.findLast(s=>s.age>=info.age);
     get("deep-current").textContent=info.label+" · "+(stage?.title||period(info.age));
     get("deep-summary").textContent=stage?.summary||"Compare available dated evidence for this place.";
     get("deep-evidence").textContent=info.age>=11700?"Evidence: prehistoric archaeology and environmental research · modern map is a reference":info.age>=6000?"Evidence: archaeological and landscape research":"Evidence: archaeology, documents and available historical maps";
     const general=[links.humanOrigins,links.modernBritain];
     addLinks(inBritain()?(info.age>=11700?[...general,links.iceChrono,links.iceMap,links.bgs,links.archaeology]:[links.farming,links.archaeology,links.bgs,...general]):general);
     for(const id of ["deep-start","deep-present","deep-play","deep-reverse","deep-position","deep-jump-go"])get(id).disabled=false;
     get("deep-forward").disabled=info.age===0;
     get("deep-back").disabled=info.age>=MAX_AGE;
     if(info.age>=10000&&!playing)panel.open=true;syncView();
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
     direction=dir;playing=true;lastTime=now();lastCommit=-Infinity;syncButtons();
     timer=setInterval(tick,100);
   }
   get("deep-start").onclick=()=>{stop();setDate(MAX_AGE+" years ago");panel.open=true;syncView();};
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
   showClock();void readSaved();
   return {render(info){if(explorePoint)savedHouseDate=info;else render(info);},stop,closeExplorer,setStudy(s){
     const changed=study&&(study.id!==s.id||study.lat!==s.lat||study.lon!==s.lon);
     study=s;
     if(changed){
       if(explorePoint)activatePoint(studyPoint(s));
       else{stop();render(current);}
     }
   }};
 }
 const api={parse,dateFromAge,period,stages,BANDS,DURATION,timeAtAge,ageAtTime,rateAtAge,advance,clockAge,initialise};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(global)global.MappingDiscoveryDeepTime=api;
})(typeof window!=="undefined"?window:null);
