"use strict";
const initialStudy = {id:"corbridge",name:"Corbridge", description:"Market Cross, Northumberland",lat:54.97405015,lon:-2.01982526,radius:5,gridReference:"NY 98829 64382",source:"https://historicengland.org.uk/listing/the-list/list-entry/1155090"};
const storageKey = "mappingdiscovery.studies.v1";
const periods = ["All periods","Ice Age","Prehistoric","Roman","Medieval","1500–1799","1800–1899","1900–1949","1950–1999","2000–present"];
const el = id => document.getElementById(id);
const cleanStudy = s => s && typeof s.name === "string" && s.name.trim() && typeof s.id === "string" && Number.isFinite(s.lat) && s.lat >= 49 && s.lat <= 61 && Number.isFinite(s.lon) && s.lon >= -9 && s.lon <= 3 && Number.isFinite(s.radius) && s.radius >= 1 && s.radius <= 20;
function validDate(value){
 if(typeof value!=="string"||!/^[1-9][0-9]{3}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(value))return false;
 const d=new Date(value+"T00:00:00Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
const validResidency=(from,to)=>validDate(from)&&(to==null||(validDate(to)&&to>=from));
function parseDateInput(value){
 const text=value.trim();
 if(!text)return {date:null,dayKnown:null};
 const match=text.match(/^(?:(\d{1,2})[-/])?(\d{1,2})[-/](\d{4})$/);
 if(!match)return null;
 const day=match[1]||"1",iso=match[3]+"-"+match[2].padStart(2,"0")+"-"+day.padStart(2,"0");
 return validDate(iso)?{date:iso,dayKnown:!!match[1]}:null;
}
const dateLabel=(value,dayKnown)=>validDate(value)?value.split("-").reverse().join("-")+(dayKnown===false?" (day assumed)":""):"";
const residencyLabel=s=>validDate(s.fromDate)?dateLabel(s.fromDate,s.fromDayKnown)+" – "+(s.toDate?dateLabel(s.toDate,s.toDayKnown):"Present"):"";
let studies = [initialStudy], selectedId = initialStudy.id;
let storedSelection = "", sharedIds = new Set(), sharedRadii = {};
try {
 const saved = JSON.parse(localStorage.getItem(storageKey)||"null");
 if(saved && Array.isArray(saved.studies)) {
   const valid = saved.studies.filter(cleanStudy);
   studies = [initialStudy, ...valid.filter(x => x.id !== initialStudy.id)];
   const c = valid.find(x=>x.id===initialStudy.id); if(c) studies[0] = {...initialStudy,radius:c.radius};
   if(typeof saved.selectedId==="string")storedSelection=saved.selectedId;
   if(studies.some(s=>s.id===storedSelection))selectedId=storedSelection;
   if(saved.sharedRadii&&typeof saved.sharedRadii==="object")sharedRadii=saved.sharedRadii;
 }
} catch(e) { console.warn("Study preferences could not be read",e); }
function saveStudies(){
 try{
   for(const s of studies)if(sharedIds.has(s.id))sharedRadii[s.id]=s.radius;
   localStorage.setItem(storageKey,JSON.stringify({studies:studies.filter(s=>!sharedIds.has(s.id)),selectedId,sharedRadii}));
 }catch(e){console.warn("Study preferences could not be saved",e);}
}
async function loadSharedCatalogue(){
 const status=el("catalogue-status");
 const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),5000);
 try {
   const response=await fetch("/api/study-locations",{cache:"no-store",signal:controller.signal});
   if(!response.ok)throw Error("Catalogue unavailable");
   const data=await response.json();
   if(data.schemaVersion!==1||!Array.isArray(data.locations))throw Error("Invalid catalogue");
   const seen=new Set(["corbridge"]), shared=[];
   for(const item of data.locations){
     if(!cleanStudy(item)||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(item.id)||seen.has(item.id)||!validResidency(item.fromDate,item.toDate))continue;
     seen.add(item.id);
     const s={id:item.id,name:item.name,lat:item.lat,lon:item.lon,radius:item.radius,
       description:typeof item.description==="string"?item.description:"Shared study location",
       what3words:typeof item.what3words==="string"?item.what3words:"",
       fromDate:item.fromDate,fromDayKnown:item.fromDayKnown!==false,toDate:item.toDate??null,toDayKnown:item.toDate?item.toDayKnown!==false:null,
       source:"User-supplied coordinates"};
     const existing=studies.find(x=>x.id===s.id||(x.id!=="corbridge"&&x.name.toLowerCase()===s.name.toLowerCase()&&Math.abs(x.lat-s.lat)<.0001&&Math.abs(x.lon-s.lon)<.0001));
     if(existing){
       if(storedSelection===existing.id)storedSelection=s.id;
       studies=studies.filter(x=>x.id!==existing.id);
     }
     const radius=sharedRadii[s.id]??existing?.radius;
     if(Number.isFinite(radius)&&radius>=1&&radius<=20)s.radius=radius;
     sharedIds.add(s.id);shared.push(s);
   }
   if(!shared.length)throw Error("No shared study locations");
   // A configured personal catalogue replaces the generic public fallback.
   shared.sort((a,b)=>Number(a.toDate!==null)-Number(b.toDate!==null)||b.fromDate.localeCompare(a.fromDate));
   studies=[...shared,...studies.filter(x=>x.id!==initialStudy.id)];
   if(studies.some(x=>x.id===storedSelection))selectedId=storedSelection;
   else if(studies.some(x=>x.id===data.defaultId))selectedId=data.defaultId;
   else selectedId=shared[0].id;
   status.textContent=shared.length+" shared location"+(shared.length===1?"":"s")+" · available on all devices";
 }catch(_){
   status.textContent="Shared catalogue unavailable · browser locations only";
 }finally{clearTimeout(timeout);}
}
function current(){return studies.find(s=>s.id===selectedId)||studies[0];}
let map, boundary, marker, basemap, historyController, sourceRows=[], activePeriod=periods[0];
const fmt = n=>n.toLocaleString("en-GB",{maximumFractionDigits:2,minimumFractionDigits:2});
function updateStudies(){
 el("study-select").replaceChildren(...studies.map(s=>{const o=document.createElement("option");o.value=s.id;o.textContent=s.name;return o;}));
 el("study-select").value=selectedId;
}
function refreshStudy(fit=false){
 const s=current();
 el("study-title").textContent=s.name;el("centre-description").textContent=[s.description||"Custom study centre",residencyLabel(s),s.what3words?"///"+s.what3words:""].filter(Boolean).join(" · ");
 el("radius").value=s.radius;el("radius-output").textContent=s.radius+" km";
 el("area-output").textContent=fmt(Math.PI*s.radius*s.radius)+" km²";
 el("coordinate-output").textContent=(s.gridReference?s.gridReference+" · ":"")+s.lat.toFixed(5)+", "+s.lon.toFixed(5);
 if(map && boundary){
   boundary.setLatLng([s.lat,s.lon]).setRadius(s.radius*1000);
   marker.setLatLng([s.lat,s.lon]).unbindTooltip().bindTooltip(document.createTextNode(s.name+" study centre"),{direction:"top"});
   if(fit) map.fitBounds(boundary.getBounds(),{padding:[32,32],maxZoom:14});
   historyController?.setStudy(s);
 }
 saveStudies();
 if(sourceRows.length)renderSources();
}
function initialiseMap(){
 if(!window.L){el("map-message").hidden=false;el("map-message").textContent="Map library could not load. Study settings and source catalogue remain available.";return;}
 map=L.map("map",{minZoom:5,maxZoom:19,zoomAnimation:false,worldCopyJump:true,zoomControl:true,attributionControl:true}).setView([current().lat,current().lon],12);
 basemap=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,zIndex:1,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Report a map issue</a>'});
 let tileFailures=0;
 basemap.on("tileerror",()=>{tileFailures++;if(tileFailures>=3){el("map-message").hidden=false;el("map-message").textContent="Modern map tiles could not load. Check internet access and the map service. The study boundary is still available.";}});
 basemap.on("load",()=>{if(tileFailures===0)el("map-message").hidden=true;tileFailures=0;});
 basemap.addTo(map);
 boundary=L.circle([current().lat,current().lon],{radius:current().radius*1000,color:"#176645",weight:2.5,fillColor:"#64b485",fillOpacity:0.04,interactive:false}).addTo(map);
 marker=L.circleMarker([current().lat,current().lon],{radius:7,color:"#fff",weight:2,fillColor:"#176645",fillOpacity:1}).addTo(map);
 L.control.scale({imperial:false,metric:true,maxWidth:130}).addTo(map);
 historyController=window.MappingDiscoveryHistory?.initialise(map,L,document,window.fetch.bind(window));
 historyController?.setStudy(current());
 el("basemap-toggle").addEventListener("change",e=>e.target.checked?basemap.addTo(map):map.removeLayer(basemap));
 el("boundary-toggle").addEventListener("change",e=>e.target.checked?boundary.addTo(map):map.removeLayer(boundary));
 setTimeout(()=>{map.invalidateSize();refreshStudy(true);},25);
}
function drawPeriods(){
 const list=el("timeline");
 list.replaceChildren(...periods.map(period=>{const b=document.createElement("button");b.type="button";b.className="period-btn";b.textContent=period;b.setAttribute("aria-pressed",String(period===activePeriod));b.addEventListener("click",()=>{activePeriod=period;drawPeriods();renderSources();});return b;}));
}
function renderSources(){
 const q=el("source-search").value.trim().toLowerCase();
 const s=current();const nearCorbridge=Math.abs(s.lat-54.97405)<.15&&Math.abs(s.lon+2.01983)<.25;
 const rows=sourceRows.filter(r=>(r.region!=="Corbridge"||nearCorbridge)&&(activePeriod==="All periods"||r.periods.includes(activePeriod))&&(!q||[r.title,r.description,r.category,r.region,r.access].join(" ").toLowerCase().includes(q)));
 el("source-count").textContent=rows.length+" of "+sourceRows.length+" sources";
 const nodes=rows.map(r=>{
   const a=document.createElement("a");a.href=r.url;a.target="_blank";a.rel="noopener noreferrer";a.className="source-card";
   const title=document.createElement("span");title.className="source-name";title.textContent=r.title+" ↗";
   const desc=document.createElement("p");desc.textContent=r.description;
   const tags=document.createElement("div");tags.className="source-meta";
   for(const x of [r.category,r.region,r.access]){const tag=document.createElement("span");tag.className="source-tag";tag.textContent=x;tags.append(tag);}
   a.append(title,desc,tags);return a;
 });
 if(!nodes.length){const p=document.createElement("p");p.className="empty";p.textContent="No matching source references. Try a different period or search.";nodes.push(p);}
 el("source-list").replaceChildren(...nodes);
}
async function fetchSources(){
 try{const response=await fetch("sources.json");if(!response.ok) throw Error("HTTP "+response.status);const body=await response.json();if(!Array.isArray(body)) throw Error("Invalid catalogue");sourceRows=body.filter(r=>typeof r.title==="string"&&typeof r.url==="string"&&/^https:\/\//.test(r.url)&&Array.isArray(r.periods));renderSources();}
 catch(e){el("source-count").textContent="Catalogue unavailable";el("source-list").textContent="The catalogue could not be loaded. Reload the page to try again.";console.error(e);}
}
function pointAtBearing(lat,lon,bearing,meters){
 const d=meters/6371008.8, b=bearing*Math.PI/180, p=lat*Math.PI/180,l=lon*Math.PI/180;
 const q=Math.asin(Math.sin(p)*Math.cos(d)+Math.cos(p)*Math.sin(d)*Math.cos(b));
 const a=l+Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(p),Math.cos(d)-Math.sin(p)*Math.sin(q));
 return [((a*180/Math.PI+540)%360)-180,q*180/Math.PI];
}
function exportArea(){
 const s=current(),ring=[];
 for(let i=0;i<72;i++)ring.push(pointAtBearing(s.lat,s.lon,360-i*5,s.radius*1000));ring.push(ring[0]);
 const collection={type:"FeatureCollection",features:[{type:"Feature",properties:{name:s.name,radius_km:s.radius,area_km2:Math.PI*s.radius*s.radius,centre_source:s.source||"User-defined",what3words:s.what3words||null,residence_from:s.fromDate||null,residence_from_day_known:s.fromDayKnown??null,residence_to:s.toDate||null,residence_to_day_known:s.toDayKnown??null},geometry:{type:"Polygon",coordinates:[ring]}},{type:"Feature",properties:{name:s.name+" centre",grid_reference:s.gridReference||null},geometry:{type:"Point",coordinates:[s.lon,s.lat]}}]};
 const blob=new Blob([JSON.stringify(collection,null,2)],{type:"application/geo+json"});
 const link=document.createElement("a");const url=URL.createObjectURL(blob);link.href=url;link.download=s.name.trim().replace(/[^a-z0-9]+/gi,"-").toLowerCase()+"-"+s.radius+"km.geojson";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function fillCentre(){const p=map?map.getCenter():{lat:current().lat,lng:current().lon};el("latitude").value=p.lat.toFixed(6);el("longitude").value=p.lng.toFixed(6);}
el("study-select").addEventListener("change",e=>{selectedId=e.target.value;refreshStudy(true);});
el("radius").addEventListener("input",e=>{current().radius=Number(e.target.value);refreshStudy(false);});
el("radius").addEventListener("change",()=>refreshStudy(true));
el("fit-house").addEventListener("click",()=>{if(map)map.setView([current().lat,current().lon],18);});
el("fit-study").addEventListener("click",()=>refreshStudy(true));
el("export-area").addEventListener("click",exportArea);
el("source-search").addEventListener("input",renderSources);
el("add-study").addEventListener("click",()=>{el("study-form").reset();el("form-error").textContent="";fillCentre();el("study-dialog").showModal();});
el("cancel-study").addEventListener("click",()=>el("study-dialog").close());
el("use-map-centre").addEventListener("click",fillCentre);
el("study-form").addEventListener("submit",e=>{
 e.preventDefault();const name=el("location-name").value.trim(),lat=Number(el("latitude").value),lon=Number(el("longitude").value),from=parseDateInput(el("from-date").value),to=parseDateInput(el("to-date").value);
 if(!name||!Number.isFinite(lat)||!Number.isFinite(lon)||lat<49||lat>61||lon< -9||lon>3){el("form-error").textContent="Enter a valid study name and Great Britain coordinates.";return;}
 if(!from||!to||!validResidency(from.date,to.date)){el("form-error").textContent="Enter valid DD-MM-YYYY or MM-YYYY dates. The To date must not precede the From date; leave it blank for a current home.";return;}
 if(studies.some(s=>s.name.toLowerCase()===name.toLowerCase())){el("form-error").textContent="A study location with that name already exists.";return;}
 const s={id:"study-"+Date.now(),name,description:"Custom study centre",lat,lon,radius:5,fromDate:from.date,fromDayKnown:from.dayKnown,toDate:to.date,toDayKnown:to.dayKnown};
 studies.push(s);selectedId=s.id;updateStudies();refreshStudy(true);el("study-dialog").close();
});
drawPeriods();fetchSources();
(async()=>{await loadSharedCatalogue();updateStudies();refreshStudy();initialiseMap();})();
fetch("release.json").then(r=>r.ok?r.json():null).then(r=>{if(r&&typeof r.version==="string")el("version").textContent="v"+r.version;}).catch(()=>{});
