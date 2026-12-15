'use strict';
const $=id=>document.getElementById(id), Core=window.HACore, HF=window.HAHF, Gemini=window.HAGemini, Projects=window.HAProjects;
const state={imageBlob:null,imageMeta:null,imageUrl:'',videoBlob:null,videoUrl:'',sourceMeta:null,lastMode:'hf',lastImportFile:null,abort:null,jobCancel:null,generating:false,wakeLock:null,partial:null,segmentReview:null,tokenState:'missing',tokenAccount:'',projects:[],project:null,imageDirty:false,geminiBusy:false,geminiKeyState:'missing'};
let toastTimer;
function toast(msg,ms=4200){const e=$('toast');if(e.classList.contains('show')&&e.textContent===msg)return;e.textContent=msg;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),ms)}
function status(msg=''){if($('status').textContent!==msg)$('status').textContent=msg}
function showError(e){const msg=cleanStatus(e?.message||e);status(msg);if(e?.showToast!==false&&msg!==$('status').dataset.lastToast){$('status').dataset.lastToast=msg;toast(msg,8000)}}
function setTokenUi(stateName,detail=''){state.tokenState=stateName;const labels={missing:'HF token FREE · Chưa lưu',unsaved:'HF token FREE · Chưa lưu thay đổi',unchecked:'HF token FREE · Đã lưu, chưa kiểm tra',checking:'HF token FREE · Đang kiểm tra…',valid:'HF token FREE · Đã kiểm tra ✓',invalid:'HF token FREE · Token lỗi',forbidden:'HF token FREE · Token thiếu quyền',malformed:'HF token FREE · Token sai dạng',network:'HF token FREE · Chưa kiểm tra được',unknown:'HF token FREE · Chưa kiểm tra được'};$('tokenSummary').textContent=labels[stateName]||labels.unchecked;if(detail)$('tokenStatus').textContent=detail}
function cleanStatus(msg){return String(msg||'').replace(/\{.*\}/s,'').replace(/\s+/g,' ').trim()}
async function decodeImage(blob){
 const url=URL.createObjectURL(blob);
 try{
  const img=new Image();img.src=url;await img.decode();
  const width=img.naturalWidth,height=img.naturalHeight;
  if(!width||!height)throw new Error('Không đọc được kích thước ảnh.');
  if(Math.max(width,height)>1920&&window.createImageBitmap){
   try{
    const opts={imageOrientation:'from-image',resizeQuality:'high'};
    if(width>=height)opts.resizeWidth=1920;else opts.resizeHeight=1920;
    const bmp=await createImageBitmap(blob,opts);URL.revokeObjectURL(url);
    return{source:bmp,width,height,cleanup:()=>{try{bmp.close()}catch{}}};
   }catch{}
  }
  return{source:img,width,height,cleanup:()=>URL.revokeObjectURL(url)};
 }catch(e){
  URL.revokeObjectURL(url);
  if(window.createImageBitmap){
   const bmp=await createImageBitmap(blob,{imageOrientation:'from-image'}).catch(()=>createImageBitmap(blob));
   return{source:bmp,width:bmp.width,height:bmp.height,cleanup:()=>{try{bmp.close()}catch{}}};
  }
  throw new Error('Không xử lý được ảnh. HEIC này Safari chưa đọc được, hãy chọn ảnh JPG/PNG hoặc chụp màn hình ảnh.');
 }
}
function composeImage(source,sw,sh,targetWidth){
 const W=targetWidth,H=Math.round(W*16/9);
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw new Error('Safari không tạo được khung ảnh 9:16.');
 ctx.fillStyle='#120d24';ctx.fillRect(0,0,W,H);
 // Nền màu trung bình + gradient, tuyệt đối không vẽ lại ảnh nền:
 // Safari cũ có thể bỏ qua ctx.filter, còn nền ảnh mờ vẫn trông như nhân vật bị lặp/xếp đoạn.
 let avg=[24,17,45];
 try{
  const sample=document.createElement('canvas');sample.width=1;sample.height=1;
  const sctx=sample.getContext('2d',{willReadFrequently:true});
  if(sctx){sctx.drawImage(source,0,0,1,1);avg=[...sctx.getImageData(0,0,1,1).data].slice(0,3)}
 }catch{}
 const shade=f=>`rgb(${avg.map(v=>Math.max(8,Math.min(72,Math.round(v*f)))).join(',')})`;
 const gradient=ctx.createLinearGradient(0,0,0,H);
 gradient.addColorStop(0,shade(.42));gradient.addColorStop(.5,shade(.28));gradient.addColorStop(1,shade(.38));
 ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
 const fit=Math.min(W/sw,H/sh),fw=sw*fit,fh=sh*fit,fx=(W-fw)/2,fy=(H-fh)/2;
 ctx.save();ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=Math.max(18,W*.025);ctx.fillStyle='#120d24';ctx.fillRect(fx,fy,fw,fh);ctx.restore();
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 ctx.drawImage(source,fx,fy,fw,fh);
 return canvas;
}
async function canvasJpeg(canvas,maxBytes){
 let out=null;
 for(const q of[.94,.9,.86,.8,.72]){
  out=await new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(new Error('Không xử lý được ảnh. HEIC này Safari chưa đọc được, hãy chọn ảnh JPG/PNG hoặc chụp màn hình ảnh.')),'image/jpeg',q));
  if(out.size<=maxBytes)break;
 }
 return out;
}
async function processImage(blob){
 if(!String(blob.type||'').startsWith('image/'))throw new Error('File này không phải ảnh.');
 if(blob.size>25*1024*1024)throw new Error('Ảnh trên 25MB, chọn ảnh nhỏ hơn.');
 const decoded=await decodeImage(blob),sw=decoded.width,sh=decoded.height;
 let canvas=null;
 try{
  canvas=composeImage(decoded.source,sw,sh,1080);
  const standard=await canvasJpeg(canvas,2.2*1024*1024);
  canvas.width=0;canvas.height=0;canvas=composeImage(decoded.source,sw,sh,540);
  const preview=await canvasJpeg(canvas,.7*1024*1024);
  return{blob:standard,preview,width:sw,height:sh};
 }finally{if(canvas){canvas.width=0;canvas.height=0}decoded.cleanup()}
}
function clearVideo(){const v=$('resultVideo');try{v.pause();v.removeAttribute('src');v.load()}catch{}if(state.videoUrl)URL.revokeObjectURL(state.videoUrl);state.videoUrl='';state.videoBlob=null;$('resultCard').hidden=true}
// Project/hàng đợi v2.0: metadata + nội dung chữ ở store "projects", ảnh 9:16 đã nén ở store "images".
// Tuyệt đối không lưu clip/video lớn vào IndexedDB để tránh đầy bộ nhớ/sập Safari.
function appDb(){return new Promise((res,rej)=>{const r=indexedDB.open('huy-affiliate-v2',1);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains('projects'))db.createObjectStore('projects',{keyPath:'id'});if(!db.objectStoreNames.contains('images'))db.createObjectStore('images')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function idb(req){return new Promise((res,rej)=>{req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error)})}
async function dbTx(stores,mode,fn){const db=await appDb();try{const tx=db.transaction(stores,mode);const out=fn(tx);await new Promise((res,rej)=>{tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)});return out}catch(e){throw e}finally{db.close()}}
function collectInput(){const p=state.project;if(!p)return;p.input={link:$('productLink').value.trim(),productName:$('productName').value.trim(),price:$('productPrice').value.trim(),commission:$('productCommission').value.trim(),details:$('productDetails').value.trim(),command:$('command').value.trim(),seconds:Number($('exportDuration').value),quality:Number($('exportQuality').value)};p.metaPrompt=$('metaPrompt').value.trim();p.title=p.input.productName||(p.content&&p.content.productName)||p.title||'';
 if(!$('contentCard').hidden){const c=p.content||(p.content={});c.analysis=$('contentAnalysis').value.trim();c.hooks=$('contentHooks').value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,3);c.script=$('contentScript').value.trim();c.caption=$('contentCaption').value.trim();c.hashtags=$('contentHashtags').value.trim();c.scheduleText=$('contentSchedule').value.trim();c.contentCheckText=$('contentCheck').value.trim();if($('metaPrompt').value.trim())c.metaPromptEn=$('metaPrompt').value.trim()}
 if(state.imageBlob||p.input.productName||p.input.link){if(p.steps.input.state!=='done')Projects.setStep(p,'input','done',state.imageBlob?'Đã có ảnh 9:16':'Đã nhập thông tin sản phẩm')}}
let persistTimer=null;
function saveDraft(){clearTimeout(persistTimer);persistTimer=setTimeout(()=>persistProject().catch(()=>{}),350)}
async function persistProject(){const p=state.project;if(!p)return;collectInput();p.updatedAt=new Date().toISOString();localStorage.setItem('ha_current_project',p.id);
 await dbTx(['projects','images'],'readwrite',tx=>{tx.objectStore('projects').put(JSON.parse(JSON.stringify(p)));if(state.imageDirty){if(state.imageBlob)tx.objectStore('images').put({blob:state.imageBlob,meta:state.imageMeta},p.id);else tx.objectStore('images').delete(p.id)}});
 state.imageDirty=false;renderQueue()}
function renderSteps(){const p=state.project;if(!p)return;$('stepBar').innerHTML=Projects.STEPS.map(s=>{const st=p.steps[s.id]||{state:'pending'};const icon=st.state==='done'?'✓ ':st.state==='doing'?'… ':st.state==='error'?'! ':'';return `<span class="step ${st.state}" title="${escapeHtml(st.note||'')}">${icon}${s.label}</span>`}).join('')}
function escapeHtml(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderQueue(){renderSteps();const list=Projects.queueOrder(state.projects);$('projectList').innerHTML=list.map(p=>{const pr=Projects.progress(p);const active=state.project&&p.id===state.project.id;return `<button type="button" class="projectItem${active?' active':''}" data-project="${p.id}"><span class="pTitle">${escapeHtml(Projects.projectTitle(p))}<span class="pMeta">Bước tiếp: ${escapeHtml(pr.currentLabel)}</span></span><span class="pBadge">${pr.done}/${pr.total}</span></button>`}).join('')||'<p class="hint">Chưa có project.</p>';
 for(const btn of $('projectList').querySelectorAll('[data-project]'))btn.onclick=()=>switchProject(btn.dataset.project)}
async function loadProjectImage(p){state.imageBlob=null;state.imageMeta=null;if(state.imageUrl)URL.revokeObjectURL(state.imageUrl);state.imageUrl='';
 const db=await appDb();let saved=null;try{saved=await idb(db.transaction('images').objectStore('images').get(p.id))}catch{}db.close();
 const pv=$('imagePreview');
 if(saved&&saved.blob){state.imageBlob=saved.blob;state.imageMeta=saved.meta;state.imageUrl=URL.createObjectURL(saved.blob);pv.src=state.imageUrl;pv.hidden=false;$('dropEmpty').hidden=true;$('frameBadge').hidden=false;$('imageInfo').textContent='Đã khôi phục ảnh 9:16 của project này (1080×1920, giữ trọn nhân vật/sản phẩm).'}
 else{pv.hidden=true;pv.removeAttribute('src');$('dropEmpty').hidden=false;$('frameBadge').hidden=true;$('imageInfo').textContent='Ảnh sẽ tự chuẩn bị khung dọc 9:16, giữ trọn nhân vật và sản phẩm. Ảnh nhân vật mặc/cầm đúng sản phẩm cho kết quả Meta AI tốt nhất.'}}
function applyContent(c){const has=!!c;$('contentCard').hidden=!has;if(!has)return;$('contentAnalysis').value=c.analysis||'';$('contentHooks').value=(c.hooks||[]).join('\n');$('contentScript').value=c.script||'';$('contentCaption').value=c.caption||'';$('contentHashtags').value=c.hashtags||'';$('contentSchedule').value=c.scheduleText||Projects.scheduleText(c);$('contentCheck').value=c.contentCheckText||Projects.contentCheckText(c)}
async function applyProject(p){state.project=p;clearVideo();state.lastImportFile=null;state.partial=null;$('partialActions').hidden=true;
 $('productLink').value=p.input.link||'';$('productName').value=p.input.productName||'';$('productPrice').value=p.input.price||'';$('productCommission').value=p.input.commission||'';$('productDetails').value=p.input.details||'';$('command').value=p.input.command||'';
 $('exportDuration').value=String(p.input.seconds||15);$('exportQuality').value=String(p.input.quality||1080);$('metaPrompt').value=p.metaPrompt||(p.content&&p.content.metaPromptEn)||'';
 applyContent(p.content);await loadProjectImage(p);renderQueue();
 const clip=p.clipMeta;$('clipInfo').textContent=clip?`Project này đã nhập clip ${clip.name||''} (${clip.width||'?'}×${clip.height||'?'}, khoảng ${Number(clip.duration||0).toFixed(1)} giây) ở phiên trước. Clip không lưu trong project, Huy nhập lại file để xuất tiếp.`:'Clip ngắn hơn thời lượng chọn sẽ được lặp nối tiếp cho đủ giây. Clip chỉ giữ trong phiên mở app, không lưu vào project.'}
async function switchProject(id){if(state.generating||state.geminiBusy){toast('Đang xử lý, chờ xong rồi chuyển project nhé Huy.');return}await persistProject().catch(()=>{});const p=state.projects.find(x=>x.id===id);if(!p)return;await applyProject(p);localStorage.setItem('ha_current_project',p.id);status('')}
async function newProject(){if(state.generating||state.geminiBusy){toast('Đang xử lý, chờ xong rồi tạo project mới nhé Huy.');return}
 if(state.projects.length>=Projects.MAX_PROJECTS){const ordered=Projects.queueOrder(state.projects);const victim=[...ordered].reverse().find(p=>Projects.progress(p).done===Projects.STEPS.length&&(!state.project||p.id!==state.project.id));
  if(!victim){toast(`Hàng đợi đã đủ ${Projects.MAX_PROJECTS} project để tránh đầy bộ nhớ iPhone. Huy xóa bớt project cũ rồi tạo mới.`);return}
  await deleteProjectById(victim.id);toast('Đã tự xóa project cũ nhất đã hoàn thành để nhường chỗ.')}
 await persistProject().catch(()=>{});const p=Projects.createProject();state.projects.push(p);await applyProject(p);await persistProject().catch(()=>{});$('productLink').focus()}
async function deleteProjectById(id){await dbTx(['projects','images'],'readwrite',tx=>{tx.objectStore('projects').delete(id);tx.objectStore('images').delete(id)});state.projects=state.projects.filter(p=>p.id!==id)}
async function deleteCurrentProject(){const p=state.project;if(!p||state.generating||state.geminiBusy)return;if(!confirm(`Xóa project "${Projects.projectTitle(p)}" khỏi iPhone này?`))return;await deleteProjectById(p.id);state.project=null;
 if(!state.projects.length)state.projects.push(Projects.createProject());await applyProject(Projects.queueOrder(state.projects)[0]);await persistProject().catch(()=>{});toast('Đã xóa project.')}
async function restoreDraft(){try{
 const crashed=localStorage.getItem('ha_exporting');if(crashed)localStorage.removeItem('ha_exporting');
 const db=await appDb();let all=[];try{all=await idb(db.transaction('projects').objectStore('projects').getAll())}catch{}db.close();
 state.projects=Array.isArray(all)?all:[];
 for(const p of state.projects){if(!p.steps)p.steps=Projects.createProject().steps;if(Projects.recoverInterrupted(p))setTimeout(()=>persistProject().catch(()=>{}),600)}
 if(!state.projects.length){
  const p=Projects.createProject({input:{command:localStorage.getItem('ha_command')||'',seconds:Number(localStorage.getItem('ha_duration')||15),quality:Number(localStorage.getItem('ha_quality')||1080)}});
  state.projects.push(p);
  // Migrate ảnh nháp v1.5.x nếu còn.
  try{const old=await new Promise(res=>{const r=indexedDB.open('huy-affiliate-draft',1);r.onsuccess=()=>{try{const rq=r.result.transaction('draft').objectStore('draft').get('image');rq.onsuccess=()=>res(rq.result);rq.onerror=()=>res(null)}catch{res(null)}};r.onerror=()=>res(null)});
   if(old&&old.blob){state.project=p;state.imageBlob=old.blob;state.imageMeta=old.meta;state.imageDirty=true;Projects.setStep(p,'input','done','Khôi phục từ bản cũ')}}catch{}
 }
 const currentId=localStorage.getItem('ha_current_project');
 const current=state.projects.find(p=>p.id===currentId)||Projects.queueOrder(state.projects)[0];
 const keepImage=state.imageBlob,keepMeta=state.imageMeta,keepDirty=state.imageDirty;
 await applyProject(current);
 if(keepDirty&&keepImage&&!state.imageBlob){state.imageBlob=keepImage;state.imageMeta=keepMeta;state.imageDirty=true;state.imageUrl=URL.createObjectURL(keepImage);const pv=$('imagePreview');pv.src=state.imageUrl;pv.hidden=false;$('dropEmpty').hidden=true;$('frameBadge').hidden=false}
 if(crashed){$('exportQuality').value='1080';if(state.project)state.project.input.quality=1080;status('Safari vừa tải lại lúc xuất. App đã khôi phục project và tự xuống 1080×1920 để tránh sập trang.')}
 await persistProject().catch(()=>{});
}catch(e){if(!state.project){state.projects=[Projects.createProject()];await applyProject(state.projects[0]).catch(()=>{})}}}
async function setImage(blob){try{status('Đang chuẩn bị ảnh 9:16...');clearVideo();const p=await processImage(blob);state.imageBlob=p.blob;state.imageMeta={width:p.width,height:p.height};state.imageDirty=true;if(state.project)Projects.setStep(state.project,'input','done','Đã có ảnh 9:16');renderQueue();if(state.imageUrl)URL.revokeObjectURL(state.imageUrl);state.imageUrl=URL.createObjectURL(p.preview||p.blob);const preview=$('imagePreview');preview.src=state.imageUrl;preview.hidden=false;$('dropEmpty').hidden=true;$('frameBadge').hidden=false;$('imageInfo').textContent=`Đã nhận ảnh ${p.width}×${p.height} · đã giữ trọn nhân vật/sản phẩm trong khung 9:16.`;status('');saveDraft()}catch(e){status('');$('imageInfo').textContent=e.message}}
async function pasteImage(){try{if(!navigator.clipboard?.read)throw new Error('Safari không cho nút này đọc ảnh.');for(const item of await navigator.clipboard.read()){const type=item.types.find(t=>t.startsWith('image/'));if(type){await setImage(await item.getType(type));return}}toast('Clipboard chưa có ảnh.')}catch(e){toast('Copy ảnh rồi chạm giữ để dán, hoặc bấm Chọn ảnh. '+e.message,6500)}}
function tokenValue(){return $('hfToken').value.trim()||localStorage.getItem('ha_hf_token')||''}
async function checkToken(){const t=tokenValue();if(!t){setTokenUi('missing','Chưa lưu token: app dùng quota ẩn danh, dễ hết hơn. Dán token Read rồi bấm Lưu token; app tự kiểm tra.');return{status:'missing',valid:false}}setTokenUi('checking','Đang kiểm tra token với Hugging Face...');const r=await HF.validateToken(t);state.tokenAccount=r.account||'';setTokenUi(r.valid?'valid':r.status,r.valid?`✅ ${r.detail}${r.account?' Tài khoản: '+r.account+'.':''} Nếu tạo video vẫn báo hết quota thì đó là quota ZeroGPU hôm nay, không phải token sai.`:`⚠️ ${r.detail}`);return r}
async function wake(on){try{if(on&&navigator.wakeLock)state.wakeLock=await navigator.wakeLock.request('screen');if(!on){await state.wakeLock?.release();state.wakeLock=null}}catch{}}
function setVideo(blob,info){state.videoBlob=blob;if(state.videoUrl)URL.revokeObjectURL(state.videoUrl);state.videoUrl=URL.createObjectURL(blob);const v=$('resultVideo');v.src=state.videoUrl;v.muted=true;v.loop=true;$('resultCard').hidden=false;$('videoInfo').textContent=info;$('resultCard').scrollIntoView({behavior:'smooth'});v.play().catch(()=>{})}
function drawCover(ctx,video,W,H,alpha=1){const sw=video.videoWidth||720,sh=video.videoHeight||1280,s=Math.max(W/sw,H/sh);ctx.save();ctx.globalAlpha=alpha;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(video,(W-sw*s)/2,(H-sh*s)/2,sw*s,sh*s);ctx.restore()}
async function videoMetadata(blob){
 const url=URL.createObjectURL(blob);
 try{
  return await new Promise((res,rej)=>{
   const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='metadata';v.src=url;
   const timer=setTimeout(()=>rej(new Error('Không kiểm tra được file video vừa xuất.')),6000);
   v.onloadedmetadata=()=>{clearTimeout(timer);res({width:v.videoWidth,height:v.videoHeight,duration:v.duration})};
   v.onerror=()=>{clearTimeout(timer);rej(new Error('File video vừa xuất không đọc được.'))};
  });
 }finally{URL.revokeObjectURL(url)}
}
function isIOS(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
async function renderExport(sourceInput,seconds,quality,opts={}){
 const sourceBlobs=Array.isArray(sourceInput)?sourceInput:[sourceInput];
 // iOS PWA đã crash thật với canvas 2160×3840 + MediaRecorder: chặn trước khi cấp phát, không probe nặng.
 if(quality>=2160&&isIOS())throw new Error('FALLBACK_1080:Safari iPhone xuất 4K trong app dễ sập trang do bộ nhớ.');
 clearVideo();
 const W=quality,H=Math.round(quality*16/9),urls=sourceBlobs.map(b=>URL.createObjectURL(b));let url=urls[0];
 const video=document.createElement('video');video.src=url;video.muted=true;video.playsInline=true;video.loop=false;video.preload='auto';
 let canvas=null,stream=null,chunks=[];
 const onVis=()=>{if(document.hidden)hiddenAt=performance.now();else if(hiddenAt){hiddenMs+=performance.now()-hiddenAt;hiddenAt=0}};
 let hiddenAt=0,hiddenMs=0;
 try{
  const metas=[];for(const b of sourceBlobs)metas.push(await videoMetadata(b));
  const srcDur=metas.reduce((a,m)=>a+(m.duration||5),0),srcW=metas[0].width,srcH=metas[0].height;state.sourceMeta={width:srcW,height:srcH,duration:srcDur};
  await new Promise((res,rej)=>{video.onloadedmetadata=res;video.onerror=()=>rej(new Error('Không đọc được clip nguồn.'))});
  canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  if(!canvas.captureStream||!window.MediaRecorder)throw new Error('Safari chưa hỗ trợ xuất video trong app.');
  const mimes=['video/mp4;codecs=avc1.640028','video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'];
  const mime=mimes.find(m=>MediaRecorder.isTypeSupported(m))||'';
  const bitrate=quality>=2160?18000000:quality===1080?10000000:6000000;
  stream=canvas.captureStream(24);
  const rec=new MediaRecorder(stream,{mimeType:mime||undefined,videoBitsPerSecond:bitrate});
  let recError=null;rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onerror=e=>{recError=e.error||new Error('MediaRecorder lỗi')};
  const stopped=new Promise(r=>rec.onstop=r);
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('Safari không tạo được khung xuất video.');
  document.addEventListener('visibilitychange',onVis);
  localStorage.setItem('ha_exporting',String(Date.now()));await saveDraft();
  video.currentTime=0;await video.play();const start=performance.now();rec.start(500);
  let lastStatus=-1,segIndex=0,segStart=0,switching=false,freezeCanvas=null,freezeUntil=0;
  await new Promise(resolve=>{const draw=()=>{const t=(performance.now()-start)/1000;if(t>=seconds){resolve();return}
    const segDur=metas[segIndex]?.duration||5;
    if(!switching&&t-segStart>=segDur-.03){
      const nextIndex=segIndex+1<sourceBlobs.length?segIndex+1:(opts.loopLast?sourceBlobs.length-1:-1);
      if(nextIndex>=0&&(nextIndex!==segIndex||opts.loopLast)){switching=true;segIndex=nextIndex;segStart=t;try{freezeCanvas=document.createElement('canvas');freezeCanvas.width=360;freezeCanvas.height=640;freezeCanvas.getContext('2d').drawImage(canvas,0,0,360,640);freezeUntil=t+.25}catch{freezeCanvas=null}video.pause();video.src=urls[segIndex];video.load();video.onloadeddata=()=>{video.currentTime=0;video.play().catch(()=>{});switching=false};video.onerror=()=>{switching=false}}
    }
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);if(video.readyState>=2)drawCover(ctx,video,W,H);
    if(freezeCanvas&&t<freezeUntil){ctx.save();ctx.globalAlpha=Math.max(0,(freezeUntil-t)/.25);ctx.drawImage(freezeCanvas,0,0,W,H);ctx.restore()}else if(freezeCanvas){freezeCanvas.width=0;freezeCanvas.height=0;freezeCanvas=null}
    const sec=Math.min(seconds,Math.ceil(t));if(sec!==lastStatus){lastStatus=sec;status(`Đang ghép/xuất ${seconds} giây · ${W}×${H} · ${sec}/${seconds} giây...`)}
    requestAnimationFrame(draw)};draw()});
  rec.stop();await stopped;
  if(recError)throw new Error(quality>=2160?'FALLBACK_1080:Safari không ghi được 4K dọc 2160×3840 trên máy này.':'Safari ghi video bị lỗi.');
  if(hiddenMs>1200)throw new Error('App bị khóa/chuyển nền lúc xuất nên video có đoạn đứng hình.');
  const type=rec.mimeType||mime||'video/mp4',blob=new Blob(chunks,{type});chunks.length=0;
  if(blob.size<1024)throw new Error(quality>=2160?'FALLBACK_1080:Safari xuất 4K dọc 2160×3840 bị rỗng.':'File video xuất ra bị rỗng.');
  const meta=await videoMetadata(blob);
  if(meta.width!==W||meta.height!==H)throw new Error(quality>=2160?`FALLBACK_1080:Safari không xuất đúng 4K dọc 2160×3840 (file ra ${meta.width}×${meta.height}).`:`File xuất ra không đúng ${W}×${H} (file ra ${meta.width}×${meta.height}).`);
  return{blob,type,width:W,height:H,sourceWidth:srcW,sourceHeight:srcH,sourceDuration:srcDur,bitrate};
 }finally{
  localStorage.removeItem('ha_exporting');
  document.removeEventListener('visibilitychange',onVis);
  try{video.pause();video.removeAttribute('src');video.load()}catch{}
  if(stream)stream.getTracks().forEach(t=>t.stop());
  if(canvas){canvas.width=0;canvas.height=0}
  chunks.length=0;urls.forEach(u=>URL.revokeObjectURL(u));
 }
}
async function exportWithFallback(sourceBlob,seconds,quality,opts={}){
 const renderOnce=async q=>{
  try{return await renderExport(sourceBlob,seconds,q,opts)}
  catch(e){
   if(!/khóa\/chuyển nền/.test(e.message))throw e;
   status('App vừa bị chuyển nền. Đang xuất lại, giữ app mở...');
   return renderExport(sourceBlob,seconds,q,opts);
  }
 };
 try{return await renderOnce(quality)}
 catch(e){
  if(quality<2160||!/FALLBACK_1080/.test(e.message))throw e;
  const reason=e.message.replace('FALLBACK_1080:','');
  status(`${reason} App tự chuyển xuống 1080×1920 để không xuất file hỏng...`);
  const out=await renderOnce(1080);
  out.fallbackFrom=2160;out.fallbackReason=reason;
  return out;
 }
}
function exportNote(out){
 if(out.fallbackFrom===2160)return ` ${out.fallbackReason} App đã tự xuất 1080×1920 để không hỏng file.`;
 if(out.width>=2160&&out.sourceHeight<out.height)return ' Đây là phóng/nâng nét từ clip AI nguồn thấp hơn 4K, không tạo thêm chi tiết thật; file 4K sẽ lớn và xuất chậm hơn.';
 if(out.sourceHeight<out.height)return ' Nguồn thấp hơn chất lượng xuất nên có thể mờ.';
 return '';
}

function segmentCount(seconds){return Math.max(1,Math.ceil(seconds/5))}
async function extractLastFrame(blob){
 const url=URL.createObjectURL(blob),video=document.createElement('video');
 video.muted=true;video.playsInline=true;video.preload='auto';video.src=url;
 let canvas=null;
 try{
  await new Promise((res,rej)=>{video.onloadedmetadata=res;video.onerror=()=>rej(new Error('Không đọc được khung cuối đoạn trước.'))});
  const target=Math.max(0,(video.duration||5)-.08);
  await new Promise((res,rej)=>{video.onseeked=res;video.onerror=()=>rej(new Error('Không lấy được khung cuối đoạn trước.'));video.currentTime=target});
  canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const ctx=canvas.getContext('2d',{alpha:false});drawCover(ctx,video,720,1280);
  return await canvasJpeg(canvas,1.6*1024*1024);
 }finally{try{video.pause();video.removeAttribute('src');video.load()}catch{}if(canvas){canvas.width=0;canvas.height=0}URL.revokeObjectURL(url)}
}
async function finishSegments(segments,seconds,quality,note='',loopLast=false){
 const out=await exportWithFallback(segments,seconds,quality,{loopLast});
 const ext=out.type.includes('webm')?'webm':'mp4';state.filename=`huy-affiliate-${seconds}s-${out.width}x${out.height}.${ext}`;
 if(state.project){state.project.exportMeta={seconds,width:out.width,height:out.height,size:out.blob.size,type:out.type,at:new Date().toISOString()};Projects.setStep(state.project,'export','done',`${seconds}s ${out.width}x${out.height}`);saveDraft()}setVideo(out.blob,`Video ${seconds} giây · ${out.width}×${out.height} · 9:16 · ${(out.blob.size/1024/1024).toFixed(1)}MB. ${note}${exportNote(out)}${ext==='webm'?' Safari xuất WebM trên máy này.':''}`);
 return out;
}
async function finishPartial(loopLast){
 const part=state.partial;if(!part||state.generating)return;
 state.generating=true;$('generateBtn').disabled=true;$('partialActions').hidden=true;await wake(true);
 try{
  let seconds=part.seconds;
  if(!loopLast){const metas=[];for(const b of part.segments)metas.push(await videoMetadata(b));seconds=Math.max(1,Math.floor(metas.reduce((a,m)=>a+(m.duration||5),0)))}
  status(loopLast?'Đang ghép các đoạn thật và lặp đoạn cuối cho đủ thời lượng...':'Đang ghép phần chuyển động thật đã có...');
  await finishSegments(part.segments,seconds,part.quality,loopLast?`Đã có ${part.segments.length}/${part.total} đoạn chuyển động thật; phần còn lại lặp đoạn cuối, không phải chuyển động thật toàn bộ.`:`Chỉ xuất ${part.segments.length}/${part.total} đoạn chuyển động thật đã tạo xong.`,loopLast);
  state.partial=null;status('Xong rồi Huy.');toast('Xuất video xong!');
 }catch(e){showError(e);$('partialActions').hidden=false}
 finally{state.generating=false;$('generateBtn').disabled=false;await wake(false)}
}

function reviewSegment(blob,index,total){
 return new Promise((resolve,reject)=>{
  const card=$('segmentCard'),video=$('segmentVideo'),url=URL.createObjectURL(blob);
  $('segmentTitle').textContent=`Xem mẫu Đoạn ${index+1}/${total}`;
  card.hidden=false;video.src=url;video.muted=true;video.loop=true;video.play().catch(()=>{});
  card.scrollIntoView({behavior:'smooth'});
  const done=value=>{state.segmentReview=null;try{video.pause();video.removeAttribute('src');video.load()}catch{}URL.revokeObjectURL(url);card.hidden=true;resolve(value)};
  state.segmentReview={approve:()=>done(true),regen:()=>done(false),cancel:()=>{try{video.pause();video.removeAttribute('src');video.load()}catch{}URL.revokeObjectURL(url);card.hidden=true;state.segmentReview=null;reject(new Error('Đã hủy tạo video.'))}};
 });
}
async function generate(){
 if(state.generating)return;
 if(!state.imageBlob){toast('Nhập ảnh trước đã Huy.');$('dropZone').scrollIntoView({behavior:'smooth'});return}
 const command=$('command').value.trim();if(!command){toast('Nhập lệnh tiếng Việt hoặc English trước đã Huy.');$('command').focus();return}
 const token=tokenValue();if(token&&!/^hf_[A-Za-z0-9]{8,}$/.test(token)){setTokenUi('malformed','Token không đúng dạng hf_... Kiểm tra copy thiếu/thừa ký tự rồi bấm Lưu token.');status('HF token sai dạng. Mở mục “HF token FREE” để sửa, hoặc xóa token để thử ẩn danh.');$('tokenDetails').open=true;return}
 if(token&&$('hfToken').value.trim()&&$('hfToken').value.trim()!==(localStorage.getItem('ha_hf_token')||'')){setTokenUi('unsaved','Token trong ô chưa được lưu. Bấm Lưu token để app kiểm tra và dùng token này.');$('tokenDetails').open=true;status('Token chưa được lưu. Bấm “Lưu token” trong mục HF token FREE, app sẽ tự kiểm tra rồi Huy tạo lại.');return}
 if(token&&state.tokenState!=='valid'){status('Đang kiểm tra HF token trước khi tạo...');const checked=await checkToken();if(checked&&!checked.valid&&['invalid','forbidden','malformed'].includes(checked.status)){$('tokenDetails').open=true;status('HF token chưa dùng được. Sửa token trong mục “HF token FREE”, hoặc bấm “Tạo bằng Meta AI”.');return}}
 if(!token)setTokenUi('missing','Chưa lưu token: app dùng quota ẩn danh, dễ hết hơn. Dán token Read rồi bấm Lưu token; app tự kiểm tra.');
 const seconds=Number($('exportDuration').value),quality=Number($('exportQuality').value);state.lastMode='hf';
 state.generating=true;state.abort=new AbortController();$('generateBtn').disabled=true;$('cancelBtn').hidden=false;await wake(true);
 try{
  state.partial=null;$('partialActions').hidden=true;clearVideo();
  const total=segmentCount(seconds),basePrompt=Core.buildPrompt({command}),segments=[];
  let inputImage=state.imageBlob;
  for(let i=0;i<total;i++){
   const phase=i===0?'begin the action naturally':(i===total-1?'finish the same action naturally':'continue the middle of the same action');
   const prompt=`${basePrompt} Continuity lock, segment ${i+1} of ${total}: ${phase}. Start exactly from the provided first frame${i>0?' which is the final frame of the previous segment':''}. Keep the identical adult person, face, hairstyle, body, outfit, product, colors, background, lighting, camera angle, framing and distance. One continuous shot only. No scene cut, no new person, no extra person, no outfit/product/background change, no pose reset, no camera jump, no random new action.`;
   status(`Đoạn ${i+1}/${total}: đang tạo chuyển động thật khoảng 5 giây...`);
   try{
    let approved=false;
    while(!approved){
     const result=await HF.generateWithFailover({imageBlob:inputImage,filename:`huy-affiliate-doan-${i+1}-9x16.jpg`,prompt,negativePrompt:Core.NEGATIVE_PROMPT,duration:5,token,tokenState:state.tokenState,spaceId:'auto',signal:state.abort.signal,stopAfterGpuError:false,onStatus:m=>status(`Đoạn ${i+1}/${total}: ${cleanStatus(m)}`),onJob:j=>state.jobCancel=j.cancel});
     status(`Đoạn ${i+1}/${total} xong. Huy xem mẫu: đạt thì tiếp tục, lệch mặt/đồ/sản phẩm/bối cảnh thì tạo lại đoạn này.`);
     approved=await reviewSegment(result.blob,i,total);
     if(approved)segments.push(result.blob);
     else status(`Đoạn ${i+1}/${total} chưa đạt. Đang tạo lại đoạn này, sẽ tốn thêm lượt/quota FREE...`);
    }
   }catch(e){
    if(i===0||state.abort.signal.aborted)throw e;
    state.partial={segments,seconds,quality,total};
    $('partialActions').hidden=false;
    status(`Đoạn ${i+1}/${total} lỗi/hết quota: ${cleanStatus(e.message)} Đã giữ ${segments.length} đoạn thật. Huy chọn xuất phần đã có hoặc lặp đoạn cuối đủ ${seconds} giây.`);
    return;
   }
   if(i<total-1){status(`Đoạn ${i+1}/${total} xong. Đang lấy khung cuối để tạo đoạn ${i+2}/${total}...`);inputImage=await extractLastFrame(segments[i])}
  }
  status(`Đủ ${total} đoạn chuyển động thật. Đang ghép và xuất ${seconds} giây...`);
  try{
   await finishSegments(segments,seconds,quality,total>1?`Gồm ${total} đoạn chuyển động thật nối tiếp, không lặp clip 5 giây.`:'Một đoạn chuyển động thật.');
  }catch(e){
   state.partial={segments,seconds,quality,total};$('partialActions').hidden=false;
   status(`Đã tạo đủ ${total} đoạn nhưng ghép/xuất lỗi: ${cleanStatus(e.message)} Huy bấm xuất phần đã có để thử lại.`);
   return;
  }
  segments.length=0;status('Xong rồi Huy.');toast('Tạo video xong!');
 }catch(e){showError(e)}
 finally{state.generating=false;state.abort=null;state.jobCancel=null;$('generateBtn').disabled=false;$('cancelBtn').hidden=true;await wake(false)}
}
function download(){if(!state.videoBlob)return;const url=URL.createObjectURL(state.videoBlob),a=document.createElement('a');a.href=url;a.download=state.filename||'huy-affiliate-video.mp4';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000)}
async function share(){if(!state.videoBlob)return;const file=new File([state.videoBlob],state.filename||'huy-affiliate-video.mp4',{type:state.videoBlob.type});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'Huy Affiliate Studio'});else{download();toast('Safari không hỗ trợ chia sẻ file, app đã tải video xuống.')}}
function currentMetaPrompt(){let prompt=$('metaPrompt').value.trim();
 if(!prompt){const command=$('command').value.trim();if(command)prompt=Core.buildPrompt({command,productName:$('productName').value.trim()})}
 if(prompt)$('metaPrompt').value=prompt;return prompt}
async function copyText(text,okMsg){try{await navigator.clipboard.writeText(text);if(okMsg)toast(okMsg);return true}catch{toast('Safari không cho copy tự động. Huy chạm giữ vào ô chữ để copy tay nhé.');return false}}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)}
async function metaPrepare(){
 if(!state.imageBlob){toast('Nhập ảnh sản phẩm/nhân vật trước đã Huy.');$('dropZone').scrollIntoView({behavior:'smooth'});return}
 const prompt=currentMetaPrompt();
 if(!prompt){toast('Nhập lệnh hành động hoặc bấm Gemini phân tích trước đã Huy.');$('command').focus();return}
 const copied=await copyText(prompt);
 downloadBlob(state.imageBlob,'huy-affiliate-anh-9x16.jpg');
 if(state.project){Projects.setStep(state.project,'meta','done','Đã copy lệnh + lưu ảnh 9:16');saveDraft();renderQueue()}
 status(`Đã ${copied?'copy lệnh Meta AI và ':''}lưu ảnh 9:16. Bấm "Mở meta.ai": tải ảnh lên → dán lệnh → bấm Animate. Tạo xong tải clip về rồi nhập ở bước 4.`);
}
async function metaShare(){
 if(!state.imageBlob){toast('Nhập ảnh trước đã Huy.');return}
 const prompt=currentMetaPrompt();if(!prompt){toast('Chưa có lệnh Meta AI. Bấm Gemini hoặc nhập lệnh hành động trước.');return}
 const file=new File([state.imageBlob],'huy-affiliate-anh-9x16.jpg',{type:'image/jpeg'});
 try{
  if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Ảnh 9:16 cho Meta AI',text:prompt});
   if(state.project){Projects.setStep(state.project,'meta','done','Đã chia sẻ ảnh + lệnh');saveDraft();renderQueue()}return}
  throw new Error('no-share');
 }catch(e){if(e&&e.name==='AbortError')return;await metaPrepare()}
}
function metaOpen(){const win=window.open('https://www.meta.ai/','_blank','noopener');if(!win)location.href='https://www.meta.ai/'}
// ---- Gemini FREE ----
function geminiKeyValue(){return $('geminiKey').value.trim()||localStorage.getItem('ha_gemini_key')||''}
function geminiModelValue(){const v=$('geminiModel').value;return Gemini.isWhitelisted(v)?v:Gemini.DEFAULT_MODEL}
function setGeminiUi(stateName,detail=''){state.geminiKeyState=stateName;const labels={missing:'Gemini API key FREE · Chưa lưu',unsaved:'Gemini API key FREE · Chưa lưu thay đổi',unchecked:'Gemini API key FREE · Đã lưu, chưa kiểm tra',checking:'Gemini API key FREE · Đang kiểm tra…',valid:'Gemini API key FREE · Kết nối OK ✓',invalid:'Gemini API key FREE · Key lỗi',quota:'Gemini API key FREE · Hết quota tạm thời'};$('geminiSummary').textContent=labels[stateName]||labels.unchecked;if(detail)$('geminiKeyStatus').textContent=detail}
function geminiCallsToday(){try{const j=JSON.parse(localStorage.getItem('ha_gemini_calls')||'{}');const today=new Date().toISOString().slice(0,10);return j.date===today?Number(j.count||0):0}catch{return 0}}
function bumpGeminiCalls(){const today=new Date().toISOString().slice(0,10);const n=geminiCallsToday()+1;try{localStorage.setItem('ha_gemini_calls',JSON.stringify({date:today,count:n}))}catch{}updateGeminiQuotaNote();return n}
function updateGeminiQuotaNote(){$('geminiQuotaNote').textContent=`Đã gọi Gemini ${geminiCallsToday()} lần hôm nay trên máy này. Quota FREE thật tính theo project Google và xem trong AI Studio; app chỉ dùng model free-tier, không tự chuyển sang trả phí.`}
async function checkGemini(){const key=geminiKeyValue(),model=geminiModelValue();
 if(!key){setGeminiUi('missing','Chưa lưu key. Lấy key miễn phí ở aistudio.google.com/apikey rồi dán vào đây.');$('geminiDetails').open=true;return null}
 setGeminiUi('checking','Đang kiểm tra key + model với Google (không tốn lượt tạo nội dung)…');
 try{const r=await Gemini.checkConnection({key,model});setGeminiUi('valid',`✅ Kết nối OK với ${r.displayName}. Kiểm tra này chưa nói lên quota còn lại; hết quota app sẽ báo rõ khi phân tích.`);return r}
 catch(e){setGeminiUi(e.code==='GEMINI_QUOTA'?'quota':'invalid','⚠️ '+e.message);return null}}
async function blobToBase64(blob){const buf=new Uint8Array(await blob.arrayBuffer());let bin='';const chunk=0x8000;for(let i=0;i<buf.length;i+=chunk)bin+=String.fromCharCode.apply(null,buf.subarray(i,i+chunk));return btoa(bin)}
async function geminiImagePart(){if(!state.imageBlob)return null;let blob=state.imageBlob;
 // Ảnh gửi Gemini thu nhỏ để nhẹ mạng/bộ nhớ Safari; ảnh Meta AI vẫn giữ 1080×1920.
 if(blob.size>900*1024){try{const decoded=await decodeImage(blob);let canvas=null;try{canvas=composeImage(decoded.source,decoded.width,decoded.height,540);blob=await canvasJpeg(canvas,700*1024)}finally{if(canvas){canvas.width=0;canvas.height=0}decoded.cleanup()}}catch{}}
 return{mimeType:'image/jpeg',data:await blobToBase64(blob)}}
async function runGemini(){
 if(state.geminiBusy||state.generating)return;
 const key=geminiKeyValue();
 if(!key){setGeminiUi('missing','Chưa lưu Gemini key FREE. Lấy key ở aistudio.google.com/apikey rồi dán vào mục này.');$('geminiDetails').open=true;$('geminiKey').focus();return}
 if($('geminiKey').value.trim()&&$('geminiKey').value.trim()!==(localStorage.getItem('ha_gemini_key')||'')){setGeminiUi('unsaved','Key trong ô chưa được lưu. Bấm Lưu key để app kiểm tra rồi phân tích.');$('geminiDetails').open=true;return}
 collectInput();const p=state.project;
 if(!state.imageBlob&&!p.input.productName&&!p.input.details&&!p.input.link){toast('Nhập ảnh sản phẩm hoặc tên/chi tiết sản phẩm trước đã Huy.');return}
 state.geminiBusy=true;$('geminiBtn').disabled=true;
 if(p){Projects.setStep(p,'gemini','doing','Đang gọi Gemini FREE');renderQueue();saveDraft()}
 $('geminiStatus').textContent='Gemini đang phân tích sản phẩm và viết hook/kịch bản/caption/prompt/lịch đăng…';
 try{
  const imagePart=await geminiImagePart();
  bumpGeminiCalls();
  const result=await Gemini.analyze({key,model:geminiModelValue(),imagePart,input:{link:p.input.link,productName:p.input.productName,price:p.input.price,commission:p.input.commission,details:p.input.details,command:p.input.command,seconds:p.input.seconds}});
  if(p){p.content=result;if(result.productName&&!p.input.productName){p.input.productName=result.productName;$('productName').value=result.productName}
   if(result.actionVi&&!p.input.command){p.input.command=result.actionVi;$('command').value=result.actionVi}
   p.metaPrompt=result.metaPromptEn||p.metaPrompt;$('metaPrompt').value=p.metaPrompt;
   Projects.setStep(p,'gemini','done','Đã có hook/kịch bản/caption/prompt');}
  applyContent(result);setGeminiUi('valid','✅ Gemini trả nội dung xong. Huy kiểm tra giá/hoa hồng và sửa chữ theo gu trước khi qua Meta AI.');
  $('geminiStatus').textContent='Xong rồi Huy: kiểm tra nội dung bên dưới, rồi bấm Chuẩn bị ảnh 9:16 + copy lệnh Meta AI ở bước 3.';
  await persistProject().catch(()=>{});
 }catch(e){
  if(p){Projects.setStep(p,'gemini','error',cleanStatus(e.message));renderQueue();saveDraft()}
  $('geminiStatus').textContent=e.message;
  if(e.code==='GEMINI_QUOTA')setGeminiUi('quota','⚠️ '+e.message);
  else if(/KEY|FORBIDDEN|MODEL/.test(e.code||'')){setGeminiUi('invalid','⚠️ '+e.message);$('geminiDetails').open=true}
 }finally{state.geminiBusy=false;$('geminiBtn').disabled=false}
}
// ---- Gói đăng bài ZIP ----
async function buildZip(){
 const p=state.project;collectInput();const c=(p&&p.content)||{};
 const name=Core.safeFileName((p&&Projects.projectTitle(p))||'huy-affiliate');
 const files=[];let videoNote='';
 if(state.videoBlob){
  if(state.videoBlob.size<=90*1024*1024)files.push({name:`video-${name}.${state.videoBlob.type.includes('webm')?'webm':'mp4'}`,data:state.videoBlob});
  else videoNote='Video lớn hơn 90MB nên không đưa vào ZIP để tránh sập Safari; Huy tải/chia sẻ video riêng rồi ghép kèm gói này.';
 }else videoNote='Chưa có video trong phiên này (video không lưu trong project). ZIP gồm ảnh + toàn bộ nội dung chữ.';
 if(state.imageBlob)files.push({name:'anh-9x16.jpg',data:state.imageBlob});
 const hooks=(c.hooks||[]).join('\n');
 files.push({name:'caption.txt',data:[c.caption||'',c.hashtags||''].filter(Boolean).join('\n')});
 files.push({name:'hook-kich-ban.txt',data:[hooks?'HOOK:\n'+hooks:'',c.script?'KỊCH BẢN ĐỌC:\n'+c.script:'',c.cta?'CTA: '+c.cta:''].filter(Boolean).join('\n\n')});
 files.push({name:'hashtag.txt',data:c.hashtags||''});
 files.push({name:'prompt-meta-ai.txt',data:$('metaPrompt').value.trim()||c.metaPromptEn||''});
 files.push({name:'lich-dang.txt',data:c.scheduleText||Projects.scheduleText(c)});
 files.push({name:'kiem-tra-noi-dung.txt',data:c.contentCheckText||Projects.contentCheckText(c)});
 files.push({name:'thong-tin-san-pham.txt',data:[`Tên: ${(p&&p.input.productName)||c.productName||''}`,`Link: ${(p&&p.input.link)||''}`,`Giá Huy nhập: ${(p&&p.input.price)||'(chưa nhập)'}`,`Hoa hồng Huy nhập: ${(p&&p.input.commission)||'(chưa nhập)'}`,`Chi tiết: ${(p&&p.input.details)||''}`,c.analysis?`Phân tích Gemini: ${c.analysis}`:'',videoNote].filter(Boolean).join('\n')});
 files.push({name:'checklist-truoc-khi-dang.txt',data:['[ ] Kiểm tra giá + hoa hồng trong tài khoản TikTok của Huy','[ ] Ghim đúng sản phẩm của video này','[ ] Bật nhãn nội dung AI + tiếp thị liên kết','[ ] Xem lại video: mặt/trang phục/sản phẩm không lệch, không logo/watermark lạ','[ ] Caption đã có khai báo AI + tiếp thị liên kết'].join('\n')});
 if(p)files.push({name:'project.json',data:JSON.stringify(Projects.sanitizeForExport(p),null,2)});
 return{zip:await Core.makeZip(files),name:`goi-dang-bai-${name}.zip`,videoNote};
}
async function exportZip(){
 if(state.generating||state.geminiBusy)return;
 try{status('Đang đóng gói đăng bài ZIP…');const{zip,name,videoNote}=await buildZip();
  const file=new File([zip],name,{type:'application/zip'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'Gói đăng bài Huy Affiliate'});status('Đã chia sẻ gói ZIP. '+videoNote)}catch(e){if(e&&e.name==='AbortError'){status('Huy đã hủy chia sẻ ZIP.');return}downloadBlob(zip,name);status('Đã tải gói ZIP. '+videoNote)}}
  else{downloadBlob(zip,name);status('Đã tải gói ZIP. '+videoNote)}
  if(state.project){Projects.setStep(state.project,'package','done',videoNote||'ZIP gồm video + nội dung');saveDraft();renderQueue()}
 }catch(e){showError(e)}
}
async function importAndExport(file){
 if(!file||state.generating)return;
 if(file.size>300*1024*1024){status('Clip trên 300MB, Safari dễ sập khi dựng. Huy nén/tải bản nhẹ hơn từ Meta AI rồi nhập lại.');return}
 state.lastMode='import';state.lastImportFile=file;
 if(state.project){Projects.setStep(state.project,'clip','doing','Đang đọc clip '+file.name);renderQueue()}
 const seconds=Number($('exportDuration').value),quality=Number($('exportQuality').value);
 state.generating=true;$('generateBtn').disabled=true;await wake(true);
 try{status(`Đang kéo dài video và xuất ${seconds} giây ${quality}×${Math.round(quality*16/9)}...`);
  const out=await exportWithFallback(file,seconds,quality,{loopLast:true});
  const ext=out.type.includes('webm')?'webm':'mp4';state.filename=`huy-affiliate-meta-ai-${seconds}s-${out.width}x${out.height}.${ext}`;
  if(state.project){state.project.exportMeta={seconds,width:out.width,height:out.height,size:out.blob.size,type:out.type,at:new Date().toISOString()};Projects.setStep(state.project,'export','done',`${seconds}s ${out.width}x${out.height}`);saveDraft()}setVideo(out.blob,`Video ${seconds} giây · ${out.width}×${out.height} · 9:16 · ${(out.blob.size/1024/1024).toFixed(1)}MB. Video nhập vào ${out.sourceWidth}×${out.sourceHeight}, khoảng ${out.sourceDuration.toFixed(1)} giây, đã lặp để đủ thời lượng.${exportNote(out)}`);
  status('Xong rồi Huy.');toast('Xuất video xong!');
 }catch(e){if(state.project){Projects.setStep(state.project,'clip','error',cleanStatus(e.message));renderQueue();saveDraft()}showError(e)}
 finally{state.generating=false;$('generateBtn').disabled=false;await wake(false)}
}
function bind(){
 const input=$('imageInput'),zone=$('dropZone');
 input.onclick=e=>e.stopPropagation();zone.onclick=()=>input.click();zone.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')input.click()};
 $('chooseImage').onclick=()=>input.click();$('pasteImage').onclick=pasteImage;
 input.onchange=()=>input.files[0]&&setImage(input.files[0]);
 for(const ev of['dragenter','dragover']){zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.add('drag')});document.addEventListener(ev,e=>e.preventDefault())}
 for(const ev of['dragleave','drop']){zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.remove('drag')})}
 zone.addEventListener('drop',e=>{const f=[...e.dataTransfer.files].find(x=>x.type.startsWith('image/'));if(f)setImage(f)});
 document.addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])].find(x=>x.type.startsWith('image/'));if(f)setImage(f)});
 const qualitySelect=$('exportQuality'),qualityHint=$('qualityHint');
 const updateQualityHint=()=>{qualityHint.textContent=Number(qualitySelect.value)>=2160?'iPhone sẽ tự xuất 1080×1920 để tránh sập trang.':'9:16 · bitrate cao';saveDraft()};
 qualitySelect.onchange=updateQualityHint;updateQualityHint();
 $('generateBtn').onclick=generate;$('importVideo').onclick=()=>$('videoInput').click();$('videoInput').onchange=e=>importAndExport(e.target.files[0]);
 $('cancelBtn').onclick=()=>{state.segmentReview?.cancel();state.jobCancel?.();state.abort?.abort();status('Đang hủy...')};
 $('downloadVideo').onclick=download;
 $('fullscreenVideo').onclick=()=>{const v=$('resultVideo');if(v.requestFullscreen)v.requestFullscreen().catch(()=>toast('Safari không mở toàn màn hình được.'));else if(v.webkitEnterFullscreen)v.webkitEnterFullscreen();else toast('Safari không hỗ trợ toàn màn hình cho video này.')};
 $('recreateVideo').onclick=()=>{if(state.lastMode==='import'&&state.lastImportFile)importAndExport(state.lastImportFile);else generate()};$('shareVideo').onclick=()=>share().catch(e=>toast(e.message,6000));
 $('checkToken').onclick=()=>checkToken();
 $('saveToken').onclick=async()=>{const t=$('hfToken').value.trim();if(t&&!/^hf_[A-Za-z0-9]{8,}$/.test(t)){setTokenUi('malformed','Token không đúng dạng hf_... Kiểm tra copy thiếu/thừa ký tự.');return}if(t)localStorage.setItem('ha_hf_token',t);else localStorage.removeItem('ha_hf_token');if(t){setTokenUi('unchecked','Đã lưu token trên iPhone. Đang kiểm tra...');await checkToken()}else setTokenUi('missing','Đã xóa token. App sẽ thử ẩn danh, quota thấp hơn.')};
 $('hfToken').addEventListener('input',()=>{const saved=localStorage.getItem('ha_hf_token')||'',cur=$('hfToken').value.trim();if(cur!==saved)setTokenUi(cur?'unsaved':'missing',cur?'Token trong ô chưa được lưu. Bấm Lưu token để app kiểm tra và dùng token này.':'Chưa lưu token: app dùng quota ẩn danh, dễ hết hơn.')});
 $('command').addEventListener('input',()=>saveDraft());
 const updateDurationHint=()=>{const sec=Number($('exportDuration').value),n=segmentCount(sec);$('durationHint').textContent=`Xuất ${sec} giây: clip Meta AI ngắn hơn sẽ lặp nối tiếp cho đủ. (Đường phụ HF FREE: ${n} đoạn chuyển động thật, tốn khoảng ${n} lượt quota.)`;saveDraft()};
 $('exportDuration').addEventListener('change',updateDurationHint);updateDurationHint();
 $('exportPartial').onclick=()=>finishPartial(false);$('loopPartial').onclick=()=>finishPartial(true);$('approveSegment').onclick=()=>state.segmentReview?.approve();$('regenSegment').onclick=()=>state.segmentReview?.regen();restoreDraft().then(()=>updateQualityHint());
 const saved=localStorage.getItem('ha_hf_token');if(saved){$('hfToken').value=saved;setTokenUi('unchecked','Đã có token lưu trên iPhone nhưng chưa kiểm tra trong lần mở app này. Bấm “Kiểm tra kết nối”, hoặc bấm Tạo video để app tự kiểm tra trước.')}else setTokenUi('missing','Chưa lưu token: app dùng quota ẩn danh, dễ hết hơn. Dán token Read rồi bấm Lưu token; app tự kiểm tra.')
 // v2.0 Gemini + Meta AI + project queue
 const modelSelect=$('geminiModel');modelSelect.innerHTML=Gemini.MODELS.map(m=>`<option value="${m.id}">${m.label}</option>`).join('');
 const savedModel=localStorage.getItem('ha_gemini_model');modelSelect.value=Gemini.isWhitelisted(savedModel)?savedModel:Gemini.DEFAULT_MODEL;
 const updateModelNote=()=>{const m=Gemini.MODELS.find(x=>x.id===modelSelect.value);$('geminiModelNote').textContent=m?m.note:'';localStorage.setItem('ha_gemini_model',modelSelect.value)};
 modelSelect.onchange=updateModelNote;updateModelNote();updateGeminiQuotaNote();
 const savedGeminiKey=localStorage.getItem('ha_gemini_key');
 if(savedGeminiKey){$('geminiKey').value=savedGeminiKey;setGeminiUi('unchecked','Đã có key lưu trên iPhone này nhưng chưa kiểm tra trong lần mở app này. Bấm Kiểm tra kết nối, hoặc bấm Gemini phân tích luôn.')}
 else setGeminiUi('missing','Chưa lưu key. Lấy key FREE ở aistudio.google.com/apikey (không cần thẻ), dán vào đây rồi bấm Lưu key.');
 $('saveGeminiKey').onclick=async()=>{const k=$('geminiKey').value.trim();if(k&&!Gemini.keyLooksValid(k)){setGeminiUi('invalid','Key trông chưa đúng (quá ngắn hoặc có khoảng trắng). Copy lại toàn bộ key từ AI Studio.');return}
  if(k){localStorage.setItem('ha_gemini_key',k);setGeminiUi('unchecked','Đã lưu key trên iPhone này. Đang kiểm tra…');await checkGemini()}else{localStorage.removeItem('ha_gemini_key');setGeminiUi('missing','Đã xóa key khỏi máy.')}};
 $('checkGemini').onclick=()=>checkGemini();
 $('deleteGeminiKey').onclick=()=>{localStorage.removeItem('ha_gemini_key');$('geminiKey').value='';setGeminiUi('missing','Đã xóa Gemini key khỏi iPhone này.');toast('Đã xóa Gemini key khỏi máy.')};
 $('geminiKey').addEventListener('input',()=>{const saved=localStorage.getItem('ha_gemini_key')||'',cur=$('geminiKey').value.trim();if(cur!==saved)setGeminiUi(cur?'unsaved':'missing',cur?'Key trong ô chưa được lưu. Bấm Lưu key để app kiểm tra và dùng key này.':'Chưa lưu key.')});
 $('geminiBtn').onclick=runGemini;
 $('metaPrepare').onclick=metaPrepare;$('metaShare').onclick=metaShare;$('metaOpen').onclick=metaOpen;
 $('zipBtn').onclick=exportZip;$('zipBtn2').onclick=exportZip;
 $('copyCaption').onclick=()=>copyText([$('contentCaption').value.trim(),$('contentHashtags').value.trim()].filter(Boolean).join('\n'),'Đã copy caption + hashtag.');
 $('copyScript').onclick=()=>copyText($('contentScript').value.trim(),'Đã copy kịch bản.');
 $('newProject').onclick=newProject;$('deleteProject').onclick=deleteCurrentProject;
 for(const id of['productLink','productName','productPrice','productCommission','productDetails','metaPrompt','contentAnalysis','contentHooks','contentScript','contentCaption','contentHashtags','contentSchedule','contentCheck']){const el=$(id);if(el)el.addEventListener('input',()=>{saveDraft();renderSteps()})}
 document.addEventListener('ha-use-winwin-product',e=>{
  const {product:p,content:c}=e.detail||{};if(!p||!c)return;
  $('productLink').value=p.link||'';$('productName').value=p.name||'';
  $('productPrice').value=p.price||'';
  $('productCommission').value=p.commissionAmount?String(p.commissionAmount):(p.commissionRate?String(p.commissionRate)+'%':'');
  $('productDetails').value=[p.category,p.details,p.notes].filter(Boolean).join(' · ');
  $('command').value=c.actionVi||'';$('metaPrompt').value=c.metaPromptEn||'';
  const content={productName:p.name,category:p.category,analysis:`Win-Win ${c.score.grade} ${c.score.total}/100 — ${c.score.verdict}. Số liệu cần xác nhận lại trong tài khoản TikTok trước khi đăng.`,hooks:c.hooks,script:c.script,caption:c.caption,hashtags:c.hashtags,metaPromptEn:c.metaPromptEn,actionVi:c.actionVi,schedule:[],contentCheck:{ok:true,warnings:[],fixes:[]},needsCheck:c.score.missing};
  if(state.project){state.project.content=content;state.project.title=p.name;Projects.setStep(state.project,'input','done','Đã chọn từ Win-Win thời trang nữ');Projects.setStep(state.project,'gemini','done','Đã có hook/kịch bản/lệnh dự phòng; có thể bấm Gemini viết lại hay hơn')}
  applyContent(content);collectInput();saveDraft();renderQueue();
  $('queueCard').scrollIntoView({behavior:'smooth'});
  status('Đã đưa sản phẩm Win-Win vào studio. Huy chọn ảnh nhân vật mặc đúng nguyên bộ đồ, rồi bấm Gemini viết lại hoặc Chuẩn bị Meta AI.');
 });
 if('serviceWorker'in navigator&&location.protocol==='https:'){let refreshed=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(refreshed||state.generating||sessionStorage.getItem('ha_sw_reloaded'))return;refreshed=true;sessionStorage.setItem('ha_sw_reloaded','1');location.reload()});navigator.serviceWorker.register('sw.js').then(r=>r.update()).catch(()=>{})}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state.generating)wake(true)});
}
document.addEventListener('DOMContentLoaded',bind);
