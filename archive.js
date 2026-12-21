"use strict";
// Geographic raster corners are public landmark-based control, never residence coordinates.
(function(global){
 const https=v=>{try{return new URL(v).protocol==="https:"}catch(_){return false}};
 const valid=s=>s&&typeof s.id==="string"&&typeof s.label==="string"&&Number.isInteger(s.year)&&s.year>=1000&&s.year<=2100&&https(s.image)&&https(s.source)&&typeof s.credit==="string"&&typeof s.description==="string"&&Number.isFinite(s.width)&&s.width>0&&Number.isFinite(s.height)&&s.height>0&&Array.isArray(s.corners)&&s.corners.length===3&&s.corners.every(a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)&&a[0]>=49&&a[0]<=61&&a[1]>=-9&&a[1]<=3);
 function covers(s,lat,lon,L){
   if(!valid(s))return false;
   const [a,b,c]=s.corners.map(p=>L.CRS.EPSG3857.project(L.latLng(p))), p=L.CRS.EPSG3857.project(L.latLng(lat,lon));
   const ux=b.x-a.x,uy=b.y-a.y,vx=c.x-a.x,vy=c.y-a.y,det=ux*vy-uy*vx;
   if(Math.abs(det)<1)return false;
   const x=p.x-a.x,y=p.y-a.y,u=(x*vy-y*vx)/det,v=(ux*y-uy*x)/det;
   return u>=0&&u<=1&&v>=0&&v<=1;
 }
 function fitCorners(points,w,h,L){
   // Least-squares affine transform; normalized image coordinates improve conditioning.
   if(points.length<3)throw Error("Choose at least three corresponding points.");
   const A=Array.from({length:3},()=>[0,0,0]), B=Array.from({length:3},()=>[0,0]);
   const ref=L.CRS.EPSG3857.project(L.latLng(points[0].lat,points[0].lon));
   for(const p of points){const row=[p.x/w,p.y/h,1], q=L.CRS.EPSG3857.project(L.latLng(p.lat,p.lon));
     for(let i=0;i<3;i++){for(let j=0;j<3;j++)A[i][j]+=row[i]*row[j];B[i][0]+=row[i]*(q.x-ref.x);B[i][1]+=row[i]*(q.y-ref.y);}}
   const aug=A.map((r,i)=>[...r,...B[i]]);
   for(let i=0;i<3;i++){let k=i;for(let j=i+1;j<3;j++)if(Math.abs(aug[j][i])>Math.abs(aug[k][i]))k=j;
     if(Math.abs(aug[k][i])<1e-8)throw Error("Points must be well separated and not in a straight line.");
     [aug[i],aug[k]]=[aug[k],aug[i]];const f=aug[i][i];aug[i]=aug[i].map(v=>v/f);
     for(let j=0;j<3;j++)if(j!==i){const d=aug[j][i];aug[j]=aug[j].map((v,k)=>v-d*aug[i][k]);}}
   const projected=(x,y)=>L.point(ref.x+x*aug[0][3]+y*aug[1][3]+aug[2][3],ref.y+x*aug[0][4]+y*aug[1][4]+aug[2][4]);
   const corners=[[0,0],[1,0],[0,1]].map(([x,y])=>{const ll=L.CRS.EPSG3857.unproject(projected(x,y));return [ll.lat,ll.lng]});
   return corners;
 }
 function credit(s){const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));return 'Historic scan: <a href="'+esc(s.source)+'" target="_blank" rel="noopener noreferrer">'+esc(s.credit)+'</a>';}
 function layer(L,s,opacity){
   const Scan=L.Layer.extend({options:{pane:"historicalPane",attribution:credit(s)},onAdd(map){this._map=map;this._img=document.createElement("img");this._img.className="archive-raster";this._img.alt="";this._img.src=s.image;this._img.width=s.width;this._img.height=s.height;this._img.style.opacity=opacity;this._img.onload=()=>this.fire("load");this._img.onerror=()=>this.fire("error");this.getPane().appendChild(this._img);this._update();map.on("zoom viewreset moveend",this._update,this);},onRemove(map){map.off("zoom viewreset moveend",this._update,this);this._img.remove();},setOpacity(v){if(this._img)this._img.style.opacity=v;return this;},_update(){const [a,b,c]=s.corners.map(p=>this._map.latLngToLayerPoint(p));this._img.style.transform=`matrix(${(b.x-a.x)/s.width},${(b.y-a.y)/s.width},${(c.x-a.x)/s.height},${(c.y-a.y)/s.height},${a.x},${a.y})`;}});
   return new Scan();
 }
 function selectForYear(items,year){
   const dated=items.filter(s=>Number.isFinite(s.year));
   const preferScan=(a,b)=>Number(b.kind==="scan")-Number(a.kind==="scan");
   return dated.filter(s=>s.year<=year).sort((a,b)=>b.year-a.year||preferScan(a,b))[0]
       ||dated.filter(s=>s.year>year).sort((a,b)=>a.year-b.year||preferScan(a,b))[0]||null;
 }
 function alignmentUI(map,L,d,add){
   const get=id=>d.getElementById(id),preview=get("align-preview"),status=get("align-status");let points=[],pending=null;
   const reset=()=>{points=[];pending=null;status.textContent="Click a landmark in the scan, then its corresponding place on the main map. Repeat with at least three well-separated landmarks (four or more preferred).";};
   get("align-load").onclick=()=>{const url=get("align-image").value.trim();if(!https(url)){status.textContent="Enter an HTTPS image URL.";return;}reset();preview.src=url;preview.hidden=false;};
   preview.onerror=()=>{status.textContent="Image could not be loaded. Check the image URL.";};
   preview.onclick=e=>{if(!preview.naturalWidth)return;const r=preview.getBoundingClientRect();pending={x:(e.clientX-r.left)*preview.naturalWidth/r.width,y:(e.clientY-r.top)*preview.naturalHeight/r.height};status.textContent="Now click the matching landmark on the main modern map.";};
   map.on("click",e=>{if(!pending||!get("alignment-panel").open)return;points.push({...pending,lat:e.latlng.lat,lon:e.latlng.lng});pending=null;status.textContent=points.length+" control points recorded. Click another landmark in the scan or Save aligned map.";});
   get("align-reset").onclick=reset;
   get("align-save").onclick=()=>{try{const year=Number(get("align-year").value),label=get("align-title").value.trim(),source=get("align-source").value.trim(),credit=get("align-credit").value.trim();if(!label||!credit||!https(source)||!Number.isInteger(year)||year<1000||year>2100||!preview.naturalWidth)throw Error("Enter title, year, credit, HTTPS source and load the image first.");
     const s={id:"custom-"+Date.now(),kind:"scan",label:year+" · "+label,year,description:"User-aligned scan; location accuracy is provisional. Check original source and control points.",image:preview.src,source,credit,width:preview.naturalWidth,height:preview.naturalHeight,corners:fitCorners(points,preview.naturalWidth,preview.naturalHeight,L),approximate:false};if(!valid(s))throw Error("Alignment falls outside supported Great Britain bounds.");add(s);status.textContent="Aligned map saved in this browser. Select it from the historical map list.";points=[];pending=null;
   }catch(e){status.textContent=e.message;}};
 }
 const api={valid,covers,fitCorners,layer,selectForYear,alignmentUI};if(typeof module!=="undefined"&&module.exports)module.exports=api;if(global)global.MappingDiscoveryArchive=api;
})(typeof window!=="undefined"?window:null);
