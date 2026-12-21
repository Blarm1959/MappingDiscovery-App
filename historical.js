"use strict";
(function(global){
 const editions=Object.freeze([
   {id:"uk-osgb10k1888",label:"1888–1913 · OS six-inch (1:10,560)",description:"Detailed second-edition County Series mapping. Individual sheets are from different survey and publication dates."},
   {id:"uk-osgb1919",label:"1919–1947 · OS historical series",description:"Multi-scale historic mosaic: England and Wales includes quarter-inch mapping from 1919–1921 and one-inch New Popular sheets from 1945–1947."},
   {id:"uk-osgb25k1937",label:"1937–1961 · OS Provisional (1:25,000)",description:"Provisional edition mapping; sheet date and coverage vary."},
   {id:"uk-osgb63k1955",label:"1955–1961 · OS Seventh Series (1:63,360)",description:"One-inch Seventh Series mapping; smaller scale than the six-inch and 1:25,000 editions."}
 ]);
 const maptilerAttribution='© <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">MapTiler</a>';
 const attribution='Historic maps courtesy of the <a href="https://maps.nls.uk/" target="_blank" rel="noopener">National Library of Scotland</a> · '+maptilerAttribution;
 const dtmUrl="https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/wms";
 const dsmUrl="https://environment.data.gov.uk/spatialdata/lidar-composite-digital-surface-model-last-return-dsm-1m/wms";
 const eaAttribution='© <a href="https://environment.data.gov.uk/dataset/13787b9a-26a4-4775-8523-806d13af58fc" target="_blank" rel="noopener">Environment Agency</a> copyright and/or database right 2022 · <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noopener">OGL v3</a>';
 const dsmAttribution=eaAttribution.replace("13787b9a-26a4-4775-8523-806d13af58fc","9ba4d5ac-d596-445a-9056-dae3ddec0178");
 const landscapeLayers=Object.freeze([
   {id:"satellite-v2",kind:"xyz",label:"Modern aerial / satellite imagery",description:"MapTiler aerial and satellite mosaic. Acquisition date and detail vary by location; it is not a dated historical photograph."},
   {id:"dtm-hillshade",kind:"wms",url:dtmUrl,wmsLayer:"Lidar_Composite_Hillshade_DTM_1m",label:"LiDAR · bare-earth hillshade (1 m)",description:"Environment Agency 2022 composite: relief of the ground with most buildings and vegetation removed. England coverage; survey dates vary.",credit:eaAttribution},
   {id:"dsm-hillshade",kind:"wms",url:dsmUrl,wmsLayer:"Lidar_Composite_Hillshade_LZ_DSM_1m",label:"LiDAR · surface hillshade (1 m)",description:"Environment Agency 2022 composite: relief of the ground, buildings and vegetation. England coverage; survey dates vary.",credit:dsmAttribution},
   {id:"dtm-elevation",kind:"wms",url:dtmUrl,wmsLayer:"Lidar_Composite_Elevation_DTM_1m",label:"LiDAR · coloured ground elevation (1 m)",description:"Environment Agency 2022 bare-earth elevation colours. Open the source legend for interpretation. England coverage; survey dates vary.",credit:eaAttribution}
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
 function initialise(map,L,document,fetcher){
   const get=id=>document.getElementById(id);
   let apiKey="",credit=null,creditUsers=new Set();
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
   function createController(prefix,items,zIndex){
     const select=get(prefix+"-select"),slider=get(prefix+"-opacity"),output=get(prefix+"-opacity-output"),status=get(prefix+"-status");
     const historic=prefix==="historical",legend=get("elevation-legend");
     let serial=0,layer=null,request=null;
     const show=(message,error=false)=>{status.textContent=message;status.dataset.error=String(error);};
     for(const item of items){
       const option=document.createElement("option");option.value=item.id;option.textContent=item.label;
       if(!historic&&item.kind==="xyz")option.disabled=true;
       select.append(option);
     }
     function clear(){
       if(request){request.abort();request=null;}
       if(layer){map.removeLayer(layer);layer=null;}
       setCredit(prefix,false);slider.disabled=true;
       if(!historic)legend.hidden=true;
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
       if(!item){show(historic?"No historical overlay selected.":"No aerial or terrain overlay selected.");return;}
       const isWms=item.kind==="wms";
       if(!isWms&&!keyOK(apiKey)){show("MapTiler is not configured on this server.",true);return;}
       show("Loading "+item.label+"…");
       let controller,timeout;
       try{
         if(isWms){
           layer=L.tileLayer.wms(item.url,{
             layers:item.wmsLayer,styles:"",format:"image/png",transparent:true,version:"1.3.0",uppercase:true,crs:L.CRS.EPSG3857,
             maxZoom:19,maxNativeZoom:18,zIndex,opacity:Number(slider.value)/100,noWrap:true,
             bounds:L.latLngBounds([49.943,-6.236],[55.816,2.072]),attribution:item.credit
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
           const options=tileOptions(meta,Number(slider.value)/100,zIndex,historic?attribution:satelliteCredit(meta,document));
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
     return {select,show,change};
   }
   const historic=createController("historical",editions,3),landscape=createController("landscape",landscapeLayers,2);
   const ready=(async()=>{
     try{
       const r=await fetcher("/api/maptiler-config",{cache:"no-store"});
       if(!r.ok)throw new Error("Unconfigured");
       const config=await r.json();
       if(!keyOK(config.key))throw new Error("Unconfigured");
       apiKey=config.key;historic.select.disabled=false;
       landscape.select.querySelector('option[value="satellite-v2"]').disabled=false;
       historic.show("Select a historical edition. Historical mapping is drawn above aerial and terrain overlays.");
     }catch(_){
       historic.show("Historical maps and satellite imagery require a configured MapTiler key. Street map and LiDAR remain available.",true);
       if(!landscape.select.value)landscape.show("LiDAR layers are available without a MapTiler key. Configure MapTiler for aerial imagery.");
     }
   })();
   return {ready,changeEdition:historic.change,changeLandscape:landscape.change};
 }
 const api={editions,landscapeLayers,initialise,tileOptions,keyOK};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(global)global.MappingDiscoveryHistory=api;
})(typeof window!=="undefined"?window:null);
