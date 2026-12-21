"use strict";
(function(global){
 const editions = Object.freeze([
   {id:"uk-osgb10k1888",label:"1888–1913 · OS six-inch (1:10,560)",description:"Detailed second-edition County Series mapping. Individual sheets are from different survey and publication dates."},
   {id:"uk-osgb1919",label:"1919–1947 · OS historical series",description:"Multi-scale historic mosaic: England and Wales includes quarter-inch mapping from 1919–1921 and one-inch New Popular sheets from 1945–1947."},
   {id:"uk-osgb25k1937",label:"1937–1961 · OS Provisional (1:25,000)",description:"Provisional edition mapping; sheet date and coverage vary."},
   {id:"uk-osgb63k1955",label:"1955–1961 · OS Seventh Series (1:63,360)",description:"One-inch Seventh Series mapping; smaller scale than the six-inch and 1:25,000 editions."}
 ]);
 const attribution='Historic maps courtesy of the <a href="https://maps.nls.uk/" target="_blank" rel="noopener">National Library of Scotland</a> · © <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">MapTiler</a>';
 const keyOK=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{10,200}$/.test(value);
 const endpoint=(id,key)=>"https://api.maptiler.com/tiles/"+id+"/tiles.json?key="+encodeURIComponent(key);
 function tileOptions(metadata,opacity){
   if(!metadata||!Array.isArray(metadata.tiles)||!metadata.tiles.length)throw new Error("Invalid tile metadata");
   const options={maxZoom:19,zIndex:2,opacity,crossOrigin:"anonymous",attribution,noWrap:true};
   if(Number.isInteger(metadata.maxzoom)&&metadata.maxzoom>=5&&metadata.maxzoom<=22)options.maxNativeZoom=Math.min(metadata.maxzoom,19);
   if(Number.isInteger(metadata.minzoom)&&metadata.minzoom>=0&&metadata.minzoom<=19&&metadata.minzoom<=(options.maxNativeZoom??19))options.minNativeZoom=metadata.minzoom;
   return options;
 }
 function initialise(map,L,document,fetcher){
   const get=id=>document.getElementById(id);
   const select=get("historical-select"),slider=get("historical-opacity"),output=get("historical-opacity-output"),status=get("historical-status");
   let apiKey="",serial=0,layer=null,credit=null,request=null;
   const show=(message,error=false)=>{status.textContent=message;status.dataset.error=String(error);};
   for(const ed of editions){const option=document.createElement("option");option.value=ed.id;option.textContent=ed.label;select.append(option);}
   function clear(){
     if(request){request.abort();request=null;}
     if(layer){map.removeLayer(layer);layer=null;}
     if(credit){map.removeControl(credit);credit=null;}
     slider.disabled=true;
   }
   function setOpacity(){output.textContent=slider.value+"%";if(layer)layer.setOpacity(Number(slider.value)/100);}
   slider.addEventListener("input",setOpacity);
   function addCredit(){
     credit=L.control({position:"bottomleft"});
     credit.onAdd=()=>{
       const link=document.createElement("a");link.className="maptiler-credit";link.href="https://www.maptiler.com/";link.target="_blank";link.rel="noopener";
       const logo=document.createElement("img");logo.src="https://api.maptiler.com/resources/logo.svg";logo.alt="MapTiler";link.append(logo);
       L.DomEvent.disableClickPropagation(link);return link;
     };
     credit.addTo(map);
   }
   async function changeEdition(){
     const generation=++serial;
     clear();
     const ed=editions.find(x=>x.id===select.value);
     if(!ed){show("Modern map only. Select a historical edition to compare.");return;}
     if(!keyOK(apiKey)){show("Historic maps are not configured on this server.",true);return;}
     show("Loading the selected map edition…");
     const controller=new AbortController();request=controller;
     const timeout=setTimeout(()=>controller.abort(),15000);
     try{
       const response=await fetcher(endpoint(ed.id,apiKey),{signal:controller.signal,mode:"cors",referrerPolicy:"strict-origin-when-cross-origin",cache:"no-store"});
       if(generation!==serial)return;
       if(!response.ok){
         if(response.status===401||response.status===403)throw new Error("MapTiler denied access. Check API key, allowed HTTP origin and whether this map is included in your plan.");
         if(response.status===429)throw new Error("MapTiler request limit reached. Check your account usage.");
         throw new Error("Map edition is unavailable (HTTP "+response.status+").");
       }
       const meta=await response.json();
       if(generation!==serial)return;
       const options=tileOptions(meta,Number(slider.value)/100);
       // Fixed HTTPS host and known tileset IDs; do not follow arbitrary URLs from metadata.
       const url="https://api.maptiler.com/tiles/"+ed.id+"/{z}/{x}/{y}.jpg?key="+encodeURIComponent(apiKey);
       let failures=0,successes=0;
       layer=L.tileLayer(url,options);
       layer.on("loading",()=>{if(generation===serial){failures=0;successes=0;}});
       layer.on("tileerror",()=>{if(generation!==serial)return;failures++;if(failures>=3)show("Some historical map tiles are unavailable. Check coverage, connection, API access or usage limit.",true);});
       layer.on("tileload",()=>{if(generation===serial){successes++;if(failures===0)show(ed.description);}});
       layer.on("load",()=>{if(generation===serial){if(failures===0&&successes>0)show(ed.description);else if(failures>0)show("Some or all historical map tiles did not load. Check coverage, connection and API access.",true);}});
       layer.addTo(map);addCredit();slider.disabled=false;
       show(ed.description);
     }catch(error){
       if(generation!==serial)return;
       clear();
       show(error?.name==="AbortError"?"Map request timed out. Try selecting the edition again.":(error instanceof Error&&/^(MapTiler|Map edition|Invalid tile)/.test(error.message)?error.message:"Unable to load the historical map. Check your connection and MapTiler configuration."),true);
     }finally{clearTimeout(timeout);if(request===controller)request=null;}
   }
   select.addEventListener("change",()=>{void changeEdition();});
   const ready=(async()=>{
     try{
       const r=await fetcher("/api/maptiler-config",{cache:"no-store"});
       if(!r.ok)throw new Error("Unconfigured");
       const config=await r.json();
       if(!keyOK(config.key))throw new Error("Unconfigured");
       apiKey=config.key;select.disabled=false;
       show("Select a historical map edition. Adjust opacity to compare it with today's map.");
     }catch(_){
       show("Historical maps are not configured. Modern mapping remains available. Set the restricted MapTiler key on the LXC.",true);
     }
   })();
   return {ready,changeEdition};
 }
 const api={editions,initialise,tileOptions,keyOK};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(global)global.MappingDiscoveryHistory=api;
})(typeof window!=="undefined"?window:null);
