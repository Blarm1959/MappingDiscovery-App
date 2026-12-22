"use strict";
(function(global){
 const editions=Object.freeze([
   {id:"uk-osgb10k1888",year:1913,label:"1888–1913 · OS six-inch (1:10,560)",description:"Detailed second-edition County Series mapping. Individual sheets are from different survey and publication dates."},
   {id:"uk-osgb1919",year:1947,label:"1919–1947 · OS historical series",description:"Multi-scale historic mosaic: England and Wales includes quarter-inch mapping from 1919–1921 and one-inch New Popular sheets from 1945–1947."},
   {id:"uk-osgb25k1937",year:1961,label:"1937–1961 · OS Provisional (1:25,000)",description:"Provisional edition mapping; sheet date and coverage vary."},
   {id:"uk-osgb63k1955",year:1961,label:"1955–1961 · OS Seventh Series (1:63,360)",description:"One-inch Seventh Series mapping; smaller scale than the six-inch and 1:25,000 editions."}
 ]);
 const maptilerAttribution='© <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">MapTiler</a>';
 const attribution='Historic maps courtesy of the <a href="https://maps.nls.uk/" target="_blank" rel="noopener">National Library of Scotland</a> · '+maptilerAttribution;
 const dtmUrl="https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/wms";
 const dsmUrl="https://environment.data.gov.uk/spatialdata/lidar-composite-digital-surface-model-last-return-dsm-1m/wms";
 const eaAttribution='© <a href="https://environment.data.gov.uk/dataset/13787b9a-26a4-4775-8523-806d13af58fc" target="_blank" rel="noopener">Environment Agency</a> copyright and/or database right 2022 · <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noopener">OGL v3</a>';
 const dsmAttribution=eaAttribution.replace("13787b9a-26a4-4775-8523-806d13af58fc","9ba4d5ac-d596-445a-9056-dae3ddec0178");
 const bgs="https://map.bgs.ac.uk/arcgis/services/BGS_Detailed_Geology/MapServer/WMSServer";
 const bgsCredit='© UKRI <a href="https://www.bgs.ac.uk/technologies/web-map-services-wms/web-map-services-geology-50k/" target="_blank" rel="noopener">British Geological Survey</a>';
 const landscapeLayers=Object.freeze([
   {id:"satellite-v2",kind:"xyz",label:"Modern aerial / satellite imagery",description:"MapTiler aerial and satellite mosaic. Acquisition date and detail vary by location; it is not a dated historical photograph."},
   {id:"dtm-hillshade",kind:"wms",url:dtmUrl,wmsLayer:"Lidar_Composite_Hillshade_DTM_1m",label:"LiDAR · bare-earth hillshade (1 m)",description:"Environment Agency 2022 composite: relief of the ground with most buildings and vegetation removed. England coverage; survey dates vary.",credit:eaAttribution},
   {id:"dsm-hillshade",kind:"wms",url:dsmUrl,wmsLayer:"Lidar_Composite_Hillshade_LZ_DSM_1m",label:"LiDAR · surface hillshade (1 m)",description:"Environment Agency 2022 composite: relief of the ground, buildings and vegetation. England coverage; survey dates vary.",credit:dsmAttribution},
   {id:"dtm-elevation",kind:"wms",url:dtmUrl,wmsLayer:"Lidar_Composite_Elevation_DTM_1m",label:"LiDAR · coloured ground elevation (1 m)",description:"Environment Agency 2022 bare-earth elevation colours. Open the source legend for interpretation. England coverage; survey dates vary.",credit:eaAttribution},
   ...[["Bedrock","Bedrock geology"],["Superficial.deposits","Surface geology / ice-age deposits"],["Artificial.ground","Artificial ground / quarry & fill"]].map(([name,label])=>({id:"bgs-"+name,kind:"wms",url:bgs,wmsLayer:"BGS.50k."+name,label:"BGS · "+label,description:"British Geological Survey 1:50,000 mapping. Generalised, not a plot-level ground survey; unmapped features may exist. Zoom in if no coverage is visible.",credit:bgsCredit,bgs:true}))
 ]);
 const keyOK=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{10,200}$/.test(value);
 const endpoint=(id,key)=>"https://api.maptiler.com/tiles/"+id+"/tiles.json?key="+encodeURIComponent(key);
 function tileOptions(metadata,opacity,zIndex=3,credit=attribution){
   if(!metadata||!Array.isArray(metadata.tiles)||!metadata.tiles.length)throw new Error("Invalid tile metadata");
   const options={maxZoom:19,zIndex,opacity,crossOrigin:"anonymous",attribution:credit,noWrap:true};
   if(Number.isInteger(metadata.maxzoom)&&metadata.maxzoom>=5&&metadata.maxzoom<=22)options.maxNativeZoom=Math.min(metadata.maxzoom,19);
   if(Number.isInteger(metadata.minzoom)&&metadata.minzoom>=0&&metadata.minzoom<=19&&metadata.minzoom<=(options.maxNativeZoom??19))options.minNativeZoom=metadata.minzoom;
   return options;
 }
 function satelliteCredit(meta,document){
   // Preserve provider credit links, but allow only text and safe HTTP(S) anchors.
   const raw=typeof meta.attribution==="string"?meta.attribution.slice(0,2000):"";
   const template=document.createElement("template");template.innerHTML=raw;
   const safe=document.createElement("span");
   function copy(node,parent){
     if(node.nodeType===3){parent.append(document.createTextNode(node.textContent));return;}
     if(node.nodeType!==1)return;
     if(node.tagName==="SCRIPT"||node.tagName==="STYLE")return;
     let target=parent;
     if(node.tagName==="A"){
       try{
         const url=new URL(node.getAttribute("href"));
         if(url.protocol==="https:"||url.protocol==="http:"){
           target=document.createElement("a");target.href=url.href;target.target="_blank";target.rel="noopener noreferrer";parent.append(target);
         }
       }catch(_){}
     }
     for(const child of node.childNodes)copy(child,target);
   }
   for(const node of template.content.childNodes)copy(node,safe);
   return maptilerAttribution+(safe.textContent.trim()?" · "+safe.innerHTML:" · satellite/aerial imagery providers");
 }
 function initialise(map,L,document,fetcher,onPlacesChanged=()=>{}){
   const get=id=>document.getElementById(id);
   let apiKey="",credit=null,creditUsers=new Set();
   const archive=global.MappingDiscoveryArchive;
   let scans=[],currentStudy=null;
   try{scans=JSON.parse(global.localStorage.getItem("mappingdiscovery.scans.v1")||"[]").filter(archive.valid);}catch(_){}
   let customScans=scans.slice();
   map.createPane("historicalPane").style.zIndex=350;
   const swipe=get("historical-reveal");
   const clip=()=>{const pane=map.getPane("historicalPane"),v=Number(swipe.value);get("historical-reveal-output").textContent=v+"%";if(v>=100){pane.style.clipPath="none";return;}const a=map.containerPointToLayerPoint([0,0]),b=map.containerPointToLayerPoint([map.getSize().x*v/100,map.getSize().y]);pane.style.clipPath=`polygon(${a.x}px ${a.y}px,${b.x}px ${a.y}px,${b.x}px ${b.y}px,${a.x}px ${b.y}px)`;};
   swipe.addEventListener("input",clip);map.on("move zoom resize",clip);
   function setCredit(id,active){
     if(active)creditUsers.add(id);else creditUsers.delete(id);
     if(creditUsers.size&&!credit){
       credit=L.control({position:"bottomleft"});
       credit.onAdd=()=>{
         const link=document.createElement("a");link.className="maptiler-credit";link.href="https://www.maptiler.com/";link.target="_blank";link.rel="noopener";
         const logo=document.createElement("img");logo.src="https://api.maptiler.com/resources/logo.svg";logo.alt="MapTiler";link.append(logo);
         L.DomEvent.disableClickPropagation(link);return link;
       };
       credit.addTo(map);
     }else if(!creditUsers.size&&credit){map.removeControl(credit);credit=null;}
   }
   const deepAPI=global.MappingDiscoveryDeepTime;
   const deep=deepAPI.initialise(L,document,fetcher,(raw,playback=false)=>{get("history-year").value=raw;chooseYear(playback);},(visible,exploring)=>{ 
     get("map").hidden=!visible;
     for(const control of document.querySelectorAll(".map-toolbar,.historical-controls,.alignment-panel,.map-footer,.map-navigation"))control.hidden=exploring;
     if(visible)global.requestAnimationFrame(()=>map.invalidateSize({pan:false}));
   },onPlacesChanged);
   function requestedDate(){return deepAPI.parse(get("history-year").value);}
   function requestedYear(){return requestedDate()?.year??null;}
   function updateMapDate(item){
     const box=get("map-date-found"),year=requestedYear(),later=!!item&&year!==null&&item.year>year;
     box.textContent=item?item.label.split(" · ")[0]:"—";
     box.dataset.later=String(later);
     box.title=later?"Selected map is later than the requested time ("+requestedDate()?.label+").":"";
     syncMapNavigation();
   }
   function createController(prefix,items,zIndex){
     const select=get(prefix+"-select"),slider=get(prefix+"-opacity"),output=get(prefix+"-opacity-output"),status=get(prefix+"-status");
     const historic=prefix==="historical",legend=get("elevation-legend");
     let serial=0,layer=null,request=null;
     const show=(message,error=false)=>{status.textContent=message;status.dataset.error=String(error);};
     for(const item of items){
       const option=document.createElement("option");option.value=item.id;option.textContent=item.label;
       if(historic||item.kind==="xyz")option.disabled=true;
       select.append(option);
     }
     function clear(){
       if(request){request.abort();request=null;}
       if(layer){map.removeLayer(layer);layer=null;}
       setCredit(prefix,false);slider.disabled=true;
       if(!historic)legend.hidden=true;else get("archive-source").hidden=true;
     }
     slider.addEventListener("input",()=>{output.textContent=slider.value+"%";if(layer)layer.setOpacity(Number(slider.value)/100);});
     function watchTiles(layer,item,generation){
       let failures=0,successes=0;
       layer.on("loading",()=>{if(generation===serial){failures=0;successes=0;}});
       layer.on("tileerror",()=>{if(generation!==serial)return;failures++;if(failures>=3)show("Some overlay tiles are unavailable. Check coverage, connection or provider access.",true);});
       layer.on("tileload",()=>{if(generation===serial){successes++;if(failures===0)show(item.description);}});
       layer.on("load",()=>{if(generation===serial){if(failures===0&&successes>0)show(item.description);else if(failures>0)show("Some or all overlay tiles did not load. Check coverage, connection and provider access.",true);}});
     }
     async function change(){
       const generation=++serial;clear();
       const item=items.find(x=>x.id===select.value);
       if(historic)updateMapDate(item);
       if(!item){show(historic?"No historical overlay selected.":"No aerial or terrain overlay selected.");return;}
       const isWms=item.kind==="wms";
       if(!isWms&&item.kind!=="scan"&&!keyOK(apiKey)){show("MapTiler is not configured on this server.",true);return;}
       show("Loading "+item.label+"…");
       let controller,timeout;
       try{
         if(item.kind==="scan"){
           layer=archive.layer(L,item,Number(slider.value)/100);
           layer.on("error",()=>{if(generation===serial)show("Archive image could not load. Open the original source link or retry.",true);});
           layer.addTo(map);slider.disabled=false;show(item.description);
           const link=get("archive-source");link.href=item.source;link.hidden=false;return;
         }else if(isWms){
           layer=L.tileLayer.wms(item.url,{
             layers:item.wmsLayer,styles:"",format:"image/png",transparent:true,version:"1.3.0",uppercase:true,crs:L.CRS.EPSG3857,
             maxZoom:19,maxNativeZoom:item.bgs?15:18,zIndex,opacity:Number(slider.value)/100,noWrap:true,
             bounds:item.bgs?L.latLngBounds([49,-9],[61,3]):L.latLngBounds([49.943,-6.236],[55.816,2.072]),attribution:item.credit
           });
         }else{
           controller=new AbortController();request=controller;timeout=setTimeout(()=>controller.abort(),15000);
           const response=await fetcher(endpoint(item.id,apiKey),{signal:controller.signal,mode:"cors",referrerPolicy:"strict-origin-when-cross-origin",cache:"no-store"});
           if(generation!==serial)return;
           if(!response.ok){
             if(response.status===401||response.status===403)throw new Error("MapTiler denied access. Check API key, allowed HTTP origin and whether this map is included in your plan.");
             if(response.status===429)throw new Error("MapTiler request limit reached. Check your account usage.");
             throw new Error("Map edition is unavailable (HTTP "+response.status+").");
           }
           const meta=await response.json();if(generation!==serial)return;
           const options=tileOptions(meta,Number(slider.value)/100,zIndex,historic?attribution:satelliteCredit(meta,document));if(historic)options.pane="historicalPane";
           // Fixed HTTPS host and known tileset IDs.
           layer=L.tileLayer("https://api.maptiler.com/tiles/"+item.id+"/{z}/{x}/{y}.jpg?key="+encodeURIComponent(apiKey),options);
         }
         watchTiles(layer,item,generation);layer.addTo(map);
         if(!isWms)setCredit(prefix,true);
         slider.disabled=false;
         if(!historic)legend.hidden=item.id!=="dtm-elevation";
         show(item.description);
       }catch(error){
         if(generation!==serial)return;
         clear();show(error?.name==="AbortError"?"Map request timed out. Select the layer again.":(error instanceof Error&&/^(MapTiler|Map edition|Invalid tile)/.test(error.message)?error.message:"Unable to load this overlay. Check your connection and provider configuration."),true);
       }finally{if(timeout)clearTimeout(timeout);if(request===controller)request=null;}
     }
     select.addEventListener("change",()=>{void change();});
     return {select,show,change,items};
   }
   const historic=createController("historical",Array.from(editions),3),landscape=createController("landscape",landscapeLayers,2);
   // Use the available, chronologically sorted editions, not timeline milestones.
   // Present is the final entry; it has no historical overlay.
   function navigableEditions(){return historic.items.filter(x=>x.kind==="scan"||keyOK(apiKey));}
   function neighbours(){
     const available=navigableEditions(),index=available.findIndex(x=>x.id===historic.select.value);
     return {current:index<0?null:available[index],earlier:index<0?available.at(-1):available[index-1],later:index<0?undefined:(available[index+1]??null)};
   }
   function editionDate(item){return item===null?"Present":item?.label.split(" · ")[0]||"";}
   function syncMapNavigation(){
     const {current,earlier,later}=neighbours();
     get("map-current-edition").textContent=current?.label||"Present-day map";
     for(const [id,item] of [["map-earlier",earlier],["map-later",later]]){
       const button=get(id);button.disabled=item===undefined;
       get(id+"-date").textContent=editionDate(item);
       button.title=item===undefined?"":item===null?"Present-day map":item.label;
     }
   }
   function stepMap(direction){
     const target=neighbours()[direction];if(target===undefined)return;
     deep.stop();
     get("history-year").value=target===null?"present":String(target.year);
     deep.render(requestedDate());
     rebuild();
     // Keep the exact edition even when two editions have the same date.
     historic.select.value=target?.id||"";
     void historic.change();
     get("year-status").textContent=target?"Map navigation · selected "+target.label+".":"Present-day landscape. Historical maps remain available in the dropdown.";
   }
   get("map-earlier").onclick=()=>stepMap("earlier");
   get("map-later").onclick=()=>stepMap("later");
   function rebuild(){
     const old=historic.select.value;const local=currentStudy?scans.filter(s=>archive.covers(s,currentStudy.lat,currentStudy.lon,L)):[];
     const britain=!currentStudy||currentStudy.lat>=49&&currentStudy.lat<=61&&currentStudy.lon>=-9&&currentStudy.lon<=3;
     historic.items.splice(0,historic.items.length,...[...(britain?editions:[]),...local].sort((a,b)=>a.year-b.year));
     historic.select.replaceChildren();const none=document.createElement("option");none.value="";none.textContent="None – no historical map";historic.select.append(none);
     const year=requestedYear();for(const s of historic.items){const o=document.createElement("option");o.value=s.id;o.textContent=s.label+(year&&s.year>year?" (later)":"");o.disabled=s.kind!=="scan"&&!keyOK(apiKey);historic.select.append(o);}
     historic.select.disabled=false;historic.select.value=historic.items.some(s=>s.id===old)?old:"";
     syncMapNavigation();
   }
   function chooseYear(playback=false){
     const raw=get("history-year").value,info=requestedDate(),year=info?.year??null,status=get("year-status");
     deep.render(info);
     if(year===null){
       rebuild();updateMapDate(historic.items.find(x=>x.id===historic.select.value));
       status.textContent=raw?"Enter a year or BC date (e.g. 496, 8000 BC) or an age within the last 300,000 years (e.g. 10,000 years ago).":"Enter a year to select the closest map on or before it, or the earliest later map.";return;
     }
     rebuild();
     if(info.label==="Present"){historic.select.value="";void historic.change();status.textContent="Present-day landscape. Historical maps remain available in the dropdown.";return;}
     const item=archive.selectForYear(historic.items.filter(x=>x.kind==="scan"||keyOK(apiKey)),year);
     const old=historic.select.value;
     historic.select.value=item?.id||"";
     if(old!==historic.select.value||(!playback&&(!item||get("historical-opacity").disabled)))void historic.change();else updateMapDate(item);
     if(!item){status.textContent="No mapped source available for this study location. Use archaeological, geological and documentary research sources instead.";return;}
     status.textContent=item.year>year
       ?"No available map on or before "+info.label+". Showing the earliest available later map: "+item.label+". It does not depict the requested year."
       :"Requested "+info.label+" · selected "+item.label+". Later maps remain in the list; dates for map series are conservative end dates.";
   }
   get("year-apply").onclick=()=>{deep.stop();chooseYear();};get("history-year").addEventListener("change",()=>{deep.stop();chooseYear();});get("history-year").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();deep.stop();chooseYear();}});
   historic.select.addEventListener("change",()=>{
     deep.stop();
     const item=historic.items.find(x=>x.id===historic.select.value),year=requestedYear();
     get("year-status").textContent=item&&year!==null&&item.year>year
       ?"Manual selection: this map is later than the requested time ("+requestedDate()?.label+")."
       :"Manual map selection · select a year again to auto-select.";
   });
   archive.alignmentUI(map,L,document,s=>{customScans.push(s);try{global.localStorage.setItem("mappingdiscovery.scans.v1",JSON.stringify(customScans));}catch(_){customScans.pop();throw Error("Browser storage unavailable; map not saved.");}scans.push(s);rebuild();});
   const archiveReady=(async()=>{try{const r=await fetcher("archive-scans.json");const rows=await r.json();if(Array.isArray(rows))scans=[...rows.filter(archive.valid),...customScans];rebuild();if(get("history-year").value)chooseYear();}catch(_){rebuild();}})();
   const ready=(async()=>{
     try{
       const r=await fetcher("/api/maptiler-config",{cache:"no-store"});
       if(!r.ok)throw new Error("Unconfigured");
       const config=await r.json();
       if(!keyOK(config.key))throw new Error("Unconfigured");
       apiKey=config.key;rebuild();if(get("history-year").value)chooseYear();
       landscape.select.querySelector('option[value="satellite-v2"]').disabled=false;
       historic.show("Select a historical edition. Historical mapping is drawn above aerial and terrain overlays.");
     }catch(_){
       historic.show("Regional historical maps and satellite imagery require a configured MapTiler key. Local scans, street map and LiDAR remain available.",true);
       if(!landscape.select.value)landscape.show("LiDAR layers are available without a MapTiler key. Configure MapTiler for aerial imagery.");
     }
   })();
   return {ready:Promise.all([ready,archiveReady]),changeEdition:historic.change,changeLandscape:landscape.change,closeExplorer:deep.closeExplorer,setStudy(s){deep.setStudy(s);if(currentStudy&&currentStudy.id===s.id&&currentStudy.lat===s.lat&&currentStudy.lon===s.lon)return;currentStudy={...s};
     const britain=s.lat>=49&&s.lat<=61&&s.lon>=-9&&s.lon<=3;
     for(const item of landscape.items)if(item.kind==="wms"){const option=Array.from(landscape.select.options).find(o=>o.value===item.id);if(option)option.disabled=!britain;}
     if(!britain&&landscape.items.some(x=>x.id===landscape.select.value&&x.kind==="wms")){landscape.select.value="";void landscape.change();}
     const old=historic.select.value;rebuild();if(get("history-year").value)chooseYear();else if(old!==historic.select.value)void historic.change();}};
 }
 const api={editions,landscapeLayers,initialise,tileOptions,keyOK};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(global)global.MappingDiscoveryHistory=api;
})(typeof window!=="undefined"?window:null);
