'use strict';
const $=id=>document.getElementById(id);
const Core=window.HACore, HF=window.HAHF;
const state={
  templateId:'mirror', originalImageBlob:null, processedImageBlob:null, imageUrl:'', imageMeta:null,
  videoBlob:null, videoUrl:'', videoMeta:null, finalBlob:null, finalUrl:'',
  currentProjectId:null, promptDirty:false, abort:null, jobCancel:null, generating:false, wakeLock:null
};
const FIELD_IDS=['command','prompt','negative','duration','spaceSelect','stopAfterGpu','imageFit','productName','price','commission','details','category','hook','script','cta','caption','hashtags','projectName','pcUrl'];
let toastTimer=null, draftTimer=null;

function toast(msg,ms=3600){
  const el=$('toast'); el.textContent=msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),ms);
}
function log(msg){
  const el=$('log'); el.classList.add('show');
  const time=new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  el.textContent += `[${time}] ${msg}\n`; el.scrollTop=el.scrollHeight;
}
function setProgress(msg){
  $('progressBox').hidden=!msg; if(msg)$('progressText').textContent=msg;
}
function fields(){
  const out={templateId:state.templateId};
  for(const id of FIELD_IDS){const el=$(id); out[id]=el.type==='checkbox'?el.checked:el.value;}
  return out;
}
function applyFields(data={}){
  state.templateId=data.templateId||'mirror';
  for(const id of FIELD_IDS){
    if(data[id]===undefined)continue;
    const el=$(id); if(el.type==='checkbox')el.checked=!!data[id]; else el.value=data[id];
  }
  renderTemplates(); updatePrompt(false);
}
function downloadBlob(blob,filename){
  const url=URL.createObjectURL(blob); const a=document.createElement('a');
  a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}
async function shareBlob(blob,filename,title){
  const file=new File([blob],filename,{type:blob.type||'application/octet-stream'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    await navigator.share({files:[file],title,text:title});
    return true;
  }
  downloadBlob(blob,filename);
  toast('Safari không hỗ trợ chia sẻ file này, app đã tải file xuống.');
  return false;
}
async function copyText(text,label){
  try{await navigator.clipboard.writeText(text); toast(`Đã copy ${label}.`);}
  catch{
    const ta=document.createElement('textarea'); ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast(`Đã copy ${label}.`);
  }
}

// IndexedDB: project + ảnh/video nằm trên iPhone, không gửi lên máy chủ của app.
function openDb(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('huy-affiliate-iphone',1);
    req.onupgradeneeded=()=>{const db=req.result; if(!db.objectStoreNames.contains('projects'))db.createObjectStore('projects',{keyPath:'id'});};
    req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
  });
}
async function idb(mode,fn){
  const db=await openDb();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('projects',mode), store=tx.objectStore('projects');
    let req; try{req=fn(store);}catch(e){reject(e);return;}
    if(req){req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);}
    tx.oncomplete=()=>{db.close(); if(!req)resolve();};
    tx.onerror=()=>{db.close(); reject(tx.error);};
  });
}
const idbPut=record=>idb('readwrite',s=>s.put(record));
const idbGet=id=>idb('readonly',s=>s.get(id));
const idbAll=()=>idb('readonly',s=>s.getAll());
const idbDelete=id=>idb('readwrite',s=>s.delete(id));

function projectRecord(id,name){
  return {id,name,createdAt:Date.now(),updatedAt:Date.now(),fields:fields(),
    originalImageBlob:state.originalImageBlob,processedImageBlob:state.processedImageBlob,imageMeta:state.imageMeta,
    videoBlob:state.videoBlob,videoMeta:state.videoMeta,finalBlob:state.finalBlob};
}
function scheduleDraft(){
  clearTimeout(draftTimer);
  draftTimer=setTimeout(async()=>{
    try{await idbPut(projectRecord('__draft__','Bản nháp tự lưu'));}catch(e){console.warn('draft',e);}
  },700);
}
async function restoreDraft(){
  try{
    const draft=await idbGet('__draft__');
    if(!draft)return;
    applyFields(draft.fields||{});
    if(draft.originalImageBlob)await setImageBlob(draft.originalImageBlob,{processed:draft.processedImageBlob,meta:draft.imageMeta,quiet:true});
    if(draft.videoBlob)setVideoBlob(draft.videoBlob,draft.videoMeta);
    if(draft.finalBlob)setFinalBlob(draft.finalBlob);
  }catch(e){console.warn(e);}
}

function renderTemplates(){
  const box=$('templates'); box.innerHTML='';
  for(const t of Core.TEMPLATES){
    const b=document.createElement('button'); b.type='button'; b.className='chip'+(state.templateId===t.id?' active':'');
    b.textContent=`${t.icon} ${t.label}`;
    b.onclick=()=>{
      state.templateId=t.id; $('command').value=t.command; state.promptDirty=false;
      renderTemplates(); updatePrompt(true); scheduleDraft();
    };
    box.appendChild(b);
  }
}
function updatePrompt(force=false){
  if(state.promptDirty&&!force)return;
  $('prompt').value=Core.buildPrompt({command:$('command').value,templateId:state.templateId,productName:$('productName').value});
  if(!$('negative').value)$('negative').value=Core.NEGATIVE_PROMPT;
}
async function loadBitmap(blob){
  if(window.createImageBitmap){
    try{return await createImageBitmap(blob,{imageOrientation:'from-image'});}catch{}
    try{return await createImageBitmap(blob);}catch{}
  }
  const url=URL.createObjectURL(blob);
  try{
    const img=new Image(); img.decoding='async'; img.src=url; await img.decode(); return img;
  }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
async function processImage(blob,fit){
  const bmp=await loadBitmap(blob);
  const sw=bmp.width||bmp.naturalWidth, sh=bmp.height||bmp.naturalHeight;
  const W=1080,H=1920, canvas=document.createElement('canvas'); canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#111'; ctx.fillRect(0,0,W,H);
  const coverScale=Math.max(W/sw,H/sh), cw=sw*coverScale, ch=sh*coverScale;
  if(fit==='contain'){
    ctx.save(); ctx.filter='blur(38px) brightness(0.72) saturate(1.15)';
    const bs=coverScale*1.12; ctx.drawImage(bmp,(W-sw*bs)/2,(H-sh*bs)/2,sw*bs,sh*bs); ctx.restore();
    const s=Math.min(W/sw,H/sh); ctx.drawImage(bmp,(W-sw*s)/2,(H-sh*s)/2,sw*s,sh*s);
  }else{
    ctx.drawImage(bmp,(W-cw)/2,(H-ch)/2,cw,ch);
  }
  if(bmp.close)bmp.close();
  const out=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Không xử lý được ảnh.')),'image/jpeg',0.92));
  return {blob:out,width:sw,height:sh};
}
async function setImageBlob(blob,{processed=null,meta=null,quiet=false}={}){
  if(!blob)return;
  if(!String(blob.type||'').startsWith('image/')){toast('File này không phải ảnh.');return;}
  if(blob.size>25*1024*1024){toast('Ảnh trên 25MB, hãy chọn ảnh nhỏ hơn.');return;}
  try{
    state.originalImageBlob=blob;
    if(processed&&meta){state.processedImageBlob=processed;state.imageMeta=meta;}
    else{
      const p=await processImage(blob,$('imageFit').value);
      state.processedImageBlob=p.blob; state.imageMeta={width:p.width,height:p.height,originalSize:blob.size,processedSize:p.blob.size,fit:$('imageFit').value};
    }
    if(state.imageUrl)URL.revokeObjectURL(state.imageUrl);
    state.imageUrl=URL.createObjectURL(state.processedImageBlob);
    $('imagePreview').src=state.imageUrl; $('imagePreview').hidden=false; $('dropEmpty').hidden=true;
    $('frameBadge').hidden=false; $('removeImage').hidden=false;
    $('imageInfo').textContent=`Ảnh gốc ${state.imageMeta.width}×${state.imageMeta.height} · đã chuẩn bị 1080×1920 JPEG ${(state.processedImageBlob.size/1024/1024).toFixed(2)}MB · ${$('imageFit').value==='fill'?'lấp đầy khung':'giữ trọn ảnh nền mờ'}.`;
    if(!quiet)toast('Đã nhận ảnh và chuẩn bị khung 9:16.');
    scheduleDraft();
  }catch(e){toast('Không đọc được ảnh: '+e.message,6000); log('Lỗi ảnh: '+e.message);}
}
function clearImage(){
  state.originalImageBlob=null;state.processedImageBlob=null;state.imageMeta=null;
  if(state.imageUrl)URL.revokeObjectURL(state.imageUrl); state.imageUrl='';
  $('imagePreview').hidden=true;$('imagePreview').removeAttribute('src');$('dropEmpty').hidden=false;
  $('frameBadge').hidden=true;$('removeImage').hidden=true;$('imageInput').value='';
  $('imageInfo').textContent='Chưa có ảnh. App sẽ chuẩn bị ảnh 1080×1920 JPEG chất lượng cao để gửi tạo video.';
  scheduleDraft();
}
async function pasteImageFromClipboard(){
  try{
    if(!navigator.clipboard||!navigator.clipboard.read)throw new Error('Safari không cho nút này đọc ảnh trực tiếp.');
    const items=await navigator.clipboard.read();
    for(const item of items){
      const type=item.types.find(t=>t.startsWith('image/'));
      if(type){await setImageBlob(await item.getType(type));return;}
    }
    toast('Clipboard chưa có ảnh.');
  }catch(e){
    toast('Hãy copy ảnh rồi chạm giữ vào ô lệnh/chọn Dán, hoặc bấm Chọn ảnh. '+e.message,6500);
  }
}

function generateContent(selectFirst=true){
  const c=Core.generateContent({productName:$('productName').value,price:$('price').value,details:$('details').value,category:$('category').value,command:$('command').value});
  // Giữ nguyên "Tự nhận dạng" để đổi tên sản phẩm là app nhận dạng lại, không khóa nhầm ngành cũ.
  const box=$('hooks'); box.innerHTML='';
  c.hooks.forEach((hook,i)=>{
    const b=document.createElement('button'); b.type='button'; b.className='hook'+((selectFirst&&i===0)||$('hook').value===hook?' active':'');
    b.textContent=`Hook ${'ABC'[i]}: ${hook}`;
    b.onclick=()=>{$('hook').value=hook; [...box.children].forEach(x=>x.classList.remove('active')); b.classList.add('active'); scheduleDraft();};
    box.appendChild(b);
  });
  if(selectFirst||!$('hook').value)$('hook').value=c.hooks[0];
  $('script').value=c.script; $('cta').value=c.cta; $('caption').value=c.caption; $('hashtags').value=c.hashtags;
  updatePrompt(false); scheduleDraft();
  return c;
}
function ensureContent(){
  if(!$('script').value||!$('caption').value)generateContent(false);
}
function setVideoBlob(blob,meta=null){
  state.videoBlob=blob; state.videoMeta=meta;
  if(state.videoUrl)URL.revokeObjectURL(state.videoUrl);
  state.videoUrl=blob?URL.createObjectURL(blob):'';
  const v=$('resultVideo');
  if(blob){v.src=state.videoUrl;v.hidden=false;$('videoEmpty').hidden=true;}
  else{v.removeAttribute('src');v.hidden=true;$('videoEmpty').hidden=false;}
  $('downloadVideo').disabled=!blob;$('shareVideo').disabled=!blob;$('renderFinal').disabled=!blob;
  if(blob&&!meta){
    v.onloadedmetadata=()=>{
      state.videoMeta={width:v.videoWidth,height:v.videoHeight,duration:v.duration,size:blob.size};
      $('videoInfo').textContent=`Clip AI ${v.videoWidth}×${v.videoHeight} · ${v.duration.toFixed(1)} giây · ${(blob.size/1024/1024).toFixed(2)}MB.${v.videoHeight<1280?' Nguồn trả độ phân giải thấp hơn 720×1280, xuất PC sẽ phóng nét nhưng không tạo thêm chi tiết thật.':' Đạt chuẩn dọc rõ nét.'}`;
      scheduleDraft();
    };
  }else if(meta){
    $('videoInfo').textContent=`Clip AI ${meta.width||'?'}×${meta.height||'?'} · ${meta.duration?meta.duration.toFixed(1)+' giây':'?'} · ${(blob.size/1024/1024).toFixed(2)}MB.`;
  }
}
function setFinalBlob(blob){
  state.finalBlob=blob;
  if(state.finalUrl)URL.revokeObjectURL(state.finalUrl);
  state.finalUrl=blob?URL.createObjectURL(blob):'';
  const v=$('finalVideo'); v.hidden=!blob; if(blob)v.src=state.finalUrl; else v.removeAttribute('src');
  $('downloadFinal').disabled=!blob;$('shareFinal').disabled=!blob;
}
function tokenValue(){return $('hfToken').value.trim()||localStorage.getItem('ha_hf_token')||'';}
async function requestWakeLock(){
  try{if(navigator.wakeLock)state.wakeLock=await navigator.wakeLock.request('screen');}catch{}
}
async function releaseWakeLock(){try{await state.wakeLock?.release();}catch{} state.wakeLock=null;}
async function generateVideo(){
  if(state.generating)return;
  if(!state.processedImageBlob){toast('Bỏ ảnh vào trước đã Huy.');$('create').scrollIntoView({behavior:'smooth'});return;}
  if(!$('command').value.trim()){toast('Nhập lệnh tạo video trước đã Huy.');$('command').focus();return;}
  const token=tokenValue();
  if(token&&!/^hf_[A-Za-z0-9]{8,}$/.test(token)){toast('HF token không đúng dạng hf_... Kiểm tra lại trong Cài đặt.',6000);return;}
  updatePrompt(false); ensureContent();
  state.generating=true; state.abort=new AbortController();
  $('generateBtn').disabled=true;$('bottomGenerate').disabled=true;$('cancelBtn').hidden=false;
  setProgress('Đang chuẩn bị tạo video FREE...'); log('Bắt đầu tạo video 9:16 từ ảnh + lệnh tiếng Việt.');
  await requestWakeLock();
  try{
    const result=await HF.generateWithFailover({
      imageBlob:state.processedImageBlob,filename:'huy-affiliate-9x16.jpg',
      prompt:$('prompt').value,negativePrompt:$('negative').value||Core.NEGATIVE_PROMPT,
      duration:Number($('duration').value),token,spaceId:$('spaceSelect').value,
      signal:state.abort.signal,stopAfterGpuError:$('stopAfterGpu').checked,
      onStatus:msg=>{setProgress(msg);log(msg);},
      onJob:job=>{state.jobCancel=job.cancel;}
    });
    setVideoBlob(result.blob,{size:result.blob.size,space:result.space.id});
    setProgress(''); log(`Tạo video xong bằng ${result.space.label}.`);
    toast('Tạo video xong rồi Huy!');
    $('result').scrollIntoView({behavior:'smooth'});
    scheduleDraft();
  }catch(e){
    setProgress(''); log('Lỗi: '+e.message); toast(e.message,8000);
  }finally{
    state.generating=false;state.abort=null;state.jobCancel=null;
    $('generateBtn').disabled=false;$('bottomGenerate').disabled=false;$('cancelBtn').hidden=true;
    await releaseWakeLock();
  }
}
function roundRectPath(ctx,x,y,w,h,r){
  ctx.beginPath();
  if(ctx.roundRect){ctx.roundRect(x,y,w,h,r);return;}
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function wrapText(ctx,text,x,y,maxWidth,lineHeight,maxLines=3){
  const words=String(text||'').split(/\s+/); let line='',lines=[];
  for(const w of words){
    const test=line?line+' '+w:w;
    if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=w;if(lines.length>=maxLines)break;}
    else line=test;
  }
  if(line&&lines.length<maxLines)lines.push(line);
  lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineHeight));
  return lines.length;
}
async function renderFinal(){
  if(!state.videoBlob)return;
  const canvas=document.createElement('canvas'); canvas.width=1080;canvas.height=1920;
  if(!canvas.captureStream||!window.MediaRecorder){toast('Safari trên máy này không hỗ trợ dựng video trong trình duyệt. Hãy xuất gói sang PC.',7000);return;}
  ensureContent();
  const video=document.createElement('video'); video.src=state.videoUrl;video.muted=true;video.loop=true;video.playsInline=true;video.preload='auto';
  try{
    setProgress('Đang dựng bản đăng 15 giây trên iPhone, giữ app mở...');
    await video.play();
    const stream=canvas.captureStream(30);
    const mimes=['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'];
    const mime=mimes.find(m=>MediaRecorder.isTypeSupported(m))||'';
    const rec=new MediaRecorder(stream,{mimeType:mime||undefined,videoBitsPerSecond:14000000});
    const chunks=[]; rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    const stopped=new Promise(r=>rec.onstop=r);
    const ctx=canvas.getContext('2d'); const start=performance.now(); rec.start(250);
    await new Promise(resolve=>{
      const draw=()=>{
        const t=(performance.now()-start)/1000;
        if(t>=15){resolve();return;}
        const sw=video.videoWidth||720,sh=video.videoHeight||1280,s=Math.max(1080/sw,1920/sh);
        ctx.fillStyle='#000';ctx.fillRect(0,0,1080,1920);
        ctx.drawImage(video,(1080-sw*s)/2,(1920-sh*s)/2,sw*s,sh*s);
        ctx.textAlign='center';ctx.textBaseline='middle';
        if(t<2.8&&$('hook').value){
          ctx.fillStyle='rgba(0,0,0,.58)';roundRectPath(ctx,54,120,972,250,34);ctx.fill();
          ctx.fillStyle='#fff';ctx.font='800 58px -apple-system, sans-serif';ctx.shadowColor='rgba(0,0,0,.8)';ctx.shadowBlur=12;
          wrapText(ctx,$('hook').value,540,205,900,68,3);ctx.shadowBlur=0;
        }
        if(t>11.5){
          ctx.fillStyle='rgba(0,0,0,.62)';roundRectPath(ctx,54,1510,972,240,34);ctx.fill();
          ctx.fillStyle='#fff';ctx.font='850 54px -apple-system, sans-serif';
          wrapText(ctx,$('cta').value||'Bấm giỏ hàng xem chi tiết',540,1605,900,64,3);
        }
        ctx.fillStyle='rgba(0,0,0,.5)';roundRectPath(ctx,330,1818,420,52,26);ctx.fill();
        ctx.fillStyle='#fff';ctx.font='700 27px -apple-system, sans-serif';ctx.fillText('AI · Tiếp thị liên kết',540,1845);
        requestAnimationFrame(draw);
      }; draw();
    });
    rec.stop(); await stopped; video.pause(); stream.getTracks().forEach(t=>t.stop());
    const type=rec.mimeType||mime||'video/mp4';
    setFinalBlob(new Blob(chunks,{type}));
    setProgress(''); toast('Dựng bản đăng 15 giây xong.');
    log(`Dựng bản 15s xong (${type}, ${(state.finalBlob.size/1024/1024).toFixed(2)}MB).`);
    scheduleDraft();
  }catch(e){setProgress('');toast('Không dựng được trên iPhone: '+e.message,7000);log('Lỗi dựng 15s: '+e.message);}
}
function packageFiles(){
  ensureContent();
  const name=$('productName').value.trim()||'san-pham';
  const project={app:'Huy Affiliate Studio iPhone PWA',version:'1.0.0',exportedAt:new Date().toISOString(),fields:fields(),imageMeta:state.imageMeta,videoMeta:state.videoMeta};
  const files=[
    {name:'00-DOC-TRUOC.txt',data:'GÓI ĐĂNG BÀI HUY AFFILIATE STUDIO\n\n1. Kiểm tra giá/hoa hồng trong TikTok.\n2. Ghim đúng sản phẩm.\n3. Bật nhãn AI-generated content + tiếp thị liên kết.\n4. Không nói đã dùng thử nếu chưa dùng.\n5. Nếu dựng trên PC: nhập anh-khung-dau-9x16.jpg, dán prompt.txt, ghép giọng đọc từ kich-ban-giong-doc.txt.\n'},
    {name:'project.json',data:JSON.stringify(project,null,2)},
    {name:'lenh-tieng-viet.txt',data:$('command').value},
    {name:'prompt.txt',data:$('prompt').value},
    {name:'negative-prompt.txt',data:$('negative').value},
    {name:'thong-tin-san-pham.txt',data:`Tên: ${$('productName').value}\nGiá: ${$('price').value}\nHoa hồng/đơn: ${$('commission').value}\nChi tiết: ${$('details').value}\nNgành: ${$('category').value}\n`},
    {name:'hook.txt',data:$('hook').value},
    {name:'kich-ban-giong-doc.txt',data:$('script').value},
    {name:'cta.txt',data:$('cta').value},
    {name:'caption.txt',data:$('caption').value},
    {name:'hashtag.txt',data:$('hashtags').value},
    {name:'checklist-dang-bai.txt',data:'[ ] Đúng sản phẩm/màu/form\n[ ] Giá và hoa hồng đã kiểm tra\n[ ] Ghim đúng sản phẩm\n[ ] Bật nhãn AI + tiếp thị liên kết\n[ ] Video không logo/watermark lạ\n[ ] Hook rõ 2 giây đầu\n[ ] Giá/CTA rõ cuối video\n'}
  ];
  if(state.processedImageBlob)files.push({name:'anh-khung-dau-9x16.jpg',data:state.processedImageBlob});
  if(state.originalImageBlob&&state.originalImageBlob!==state.processedImageBlob)files.push({name:'anh-goc.'+(state.originalImageBlob.type.includes('png')?'png':'jpg'),data:state.originalImageBlob});
  if(state.videoBlob)files.push({name:'clip-ai-9x16.mp4',data:state.videoBlob});
  if(state.finalBlob)files.push({name:'ban-dang-15s.'+(state.finalBlob.type.includes('webm')?'webm':'mp4'),data:state.finalBlob});
  return {files,filename:`huy-affiliate-${Core.safeFileName(name)}-goi-dang-bai.zip`};
}
async function makePackage(){const p=packageFiles(); return {blob:await Core.makeZip(p.files),filename:p.filename};}
async function exportPackage(){
  const p=await makePackage(); downloadBlob(p.blob,p.filename); toast('Đã xuất gói đăng bài ZIP.');
}
async function sharePackage(){
  const p=await makePackage(); await shareBlob(p.blob,p.filename,'Gói đăng bài Huy Affiliate Studio');
}
async function renderProjects(){
  const list=(await idbAll()).filter(p=>p.id!=='__draft__').sort((a,b)=>b.updatedAt-a.updatedAt);
  const box=$('projectList'); box.innerHTML=list.length?'':'<p class="hint">Chưa có project đã lưu.</p>';
  for(const p of list){
    const div=document.createElement('div');div.className='project';
    div.innerHTML=`<strong></strong><span>${new Date(p.updatedAt).toLocaleString('vi-VN')} · ${p.videoBlob?'có video':'chưa có video'}</span>`;
    div.querySelector('strong').textContent=p.name;
    const actions=document.createElement('div');actions.className='project-actions';
    const open=document.createElement('button');open.textContent='Mở';open.onclick=()=>loadProject(p.id);
    const dup=document.createElement('button');dup.textContent='Nhân bản';dup.onclick=async()=>{const copy={...p,id:crypto.randomUUID(),name:p.name+' (bản sao)',updatedAt:Date.now()};await idbPut(copy);renderProjects();};
    const del=document.createElement('button');del.textContent='Xóa';del.onclick=async()=>{if(confirm('Xóa project này trên iPhone?')){await idbDelete(p.id);if(state.currentProjectId===p.id)state.currentProjectId=null;renderProjects();updateStorage();}};
    actions.append(open,dup,del);div.appendChild(actions);box.appendChild(div);
  }
  updateStorage();
}
async function loadProject(id){
  const p=await idbGet(id); if(!p)return;
  state.currentProjectId=id; applyFields(p.fields||{}); $('projectName').value=p.name;
  clearImage(); setVideoBlob(null); setFinalBlob(null);
  if(p.originalImageBlob)await setImageBlob(p.originalImageBlob,{processed:p.processedImageBlob,meta:p.imageMeta,quiet:true});
  if(p.videoBlob)setVideoBlob(p.videoBlob,p.videoMeta);
  if(p.finalBlob)setFinalBlob(p.finalBlob);
  if(!$('script').value||!$('caption').value)generateContent(false);
  toast('Đã mở project '+p.name); window.scrollTo({top:0,behavior:'smooth'});
}
async function saveProject(){
  const name=$('projectName').value.trim()||$('productName').value.trim()||'Project affiliate '+new Date().toLocaleDateString('vi-VN');
  $('projectName').value=name;
  const id=state.currentProjectId||crypto.randomUUID(); state.currentProjectId=id;
  const old=await idbGet(id).catch(()=>null);
  const rec=projectRecord(id,name); if(old)rec.createdAt=old.createdAt;
  await idbPut(rec); await renderProjects(); toast('Đã lưu project trên iPhone.');
}
async function updateStorage(){
  try{
    if(navigator.storage&&navigator.storage.estimate){
      const e=await navigator.storage.estimate();
      $('storageInfo').textContent=`Dung lượng app đang dùng khoảng ${((e.usage||0)/1024/1024).toFixed(1)}MB / hạn mức trình duyệt ${((e.quota||0)/1024/1024).toFixed(0)}MB. Xuất ZIP sao lưu project quan trọng.`;
    }
  }catch{}
}
async function testPc(){
  const base=$('pcUrl').value.trim().replace(/\/$/,'');
  if(!base){toast('Nhập địa chỉ PC trước.');return false;}
  try{
    const res=await fetch(base+'/api/health',{headers:{'x-pairing-code':$('pcCode').value.trim()}});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||('HTTP '+res.status));
    $('pcStatus').textContent='Đã kết nối PC nhận gói. Có thể bấm Gửi gói sang PC.';
    toast('Kết nối PC thành công.'); return true;
  }catch(e){
    $('pcStatus').textContent='Chưa kết nối được PC: '+e.message+'. Kiểm tra cùng Wi-Fi, địa chỉ/mã ghép nối. Nếu app đang mở HTTPS, Safari có thể chặn gửi tới PC HTTP; hãy mở bản LAN từ PC hoặc chia sẻ ZIP.';
    toast('Chưa kết nối được PC.',6000); return false;
  }
}
async function sendPc(){
  if(!await testPc())return;
  const base=$('pcUrl').value.trim().replace(/\/$/,'');
  const p=await makePackage();
  try{
    setProgress('Đang gửi gói ZIP sang PC...');
    const res=await fetch(base+'/api/inbox?name='+encodeURIComponent(p.filename),{method:'POST',headers:{'Content-Type':'application/zip','x-pairing-code':$('pcCode').value.trim()},body:p.blob});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||('HTTP '+res.status));
    setProgress(''); $('pcStatus').textContent='Đã gửi sang PC: '+(data.file||p.filename); toast('Đã gửi gói sang PC.');
  }catch(e){setProgress('');$('pcStatus').textContent='Gửi PC lỗi: '+e.message;toast('Gửi PC lỗi.',6000);}
}

function bind(){
  const dz=$('dropZone'), input=$('imageInput');
  dz.addEventListener('click',e=>{if(e.target!==input)input.click();});
  dz.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click();}});
  input.addEventListener('change',()=>setImageBlob(input.files[0]));
  $('chooseImage').onclick=()=>input.click();
  $('pasteImage').onclick=pasteImageFromClipboard;
  $('removeImage').onclick=clearImage;
  ['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('drag');}));
  ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('drag');}));
  dz.addEventListener('drop',e=>setImageBlob(e.dataTransfer.files[0]));
  document.addEventListener('paste',e=>{
    const file=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));
    if(file){e.preventDefault();setImageBlob(file);}
  });
  $('imageFit').onchange=async()=>{if(state.originalImageBlob)await setImageBlob(state.originalImageBlob);scheduleDraft();};
  $('command').addEventListener('input',()=>{state.promptDirty=false;updatePrompt(true);scheduleDraft();});
  $('productName').addEventListener('input',()=>{updatePrompt(false);scheduleDraft();});
  $('prompt').addEventListener('input',()=>{state.promptDirty=true;scheduleDraft();});
  $('rebuildPrompt').onclick=()=>{state.promptDirty=false;updatePrompt(true);toast('Đã tạo lại prompt tiếng Anh.');};
  $('generateBtn').onclick=generateVideo; $('bottomGenerate').onclick=generateVideo;
  $('cancelBtn').onclick=async()=>{state.abort?.abort();await state.jobCancel?.();toast('Đang hủy tạo video...');};
  $('contentBtn').onclick=()=>{generateContent(true);toast('Đã viết hook, kịch bản, CTA và caption.');};
  $('copyCaption').onclick=()=>copyText($('caption').value,'caption');
  $('copyScript').onclick=()=>copyText($('script').value,'kịch bản');
  $('downloadVideo').onclick=()=>state.videoBlob&&downloadBlob(state.videoBlob,'huy-affiliate-clip-ai-9x16.mp4');
  $('shareVideo').onclick=()=>state.videoBlob&&shareBlob(state.videoBlob,'huy-affiliate-clip-ai-9x16.mp4','Clip AI Huy Affiliate Studio');
  $('renderFinal').onclick=renderFinal;
  $('downloadFinal').onclick=()=>state.finalBlob&&downloadBlob(state.finalBlob,'huy-affiliate-ban-dang-15s.'+(state.finalBlob.type.includes('webm')?'webm':'mp4'));
  $('shareFinal').onclick=()=>state.finalBlob&&shareBlob(state.finalBlob,'huy-affiliate-ban-dang-15s.'+(state.finalBlob.type.includes('webm')?'webm':'mp4'),'Video đăng bài 15 giây');
  $('exportPackage').onclick=exportPackage; $('bottomExport').onclick=exportPackage; $('sharePackage').onclick=sharePackage;
  $('exportPrompt').onclick=()=>downloadBlob(new Blob([$('prompt').value+'\n\nNegative: '+$('negative').value],{type:'text/plain;charset=utf-8'}),'prompt-video.txt');
  $('saveProject').onclick=saveProject;
  $('persistStorage').onclick=async()=>{
    try{const ok=await navigator.storage?.persist?.();toast(ok?'Safari đã đồng ý giữ dữ liệu lâu hơn.':'Safari chưa cấp quyền giữ lâu; hãy xuất ZIP sao lưu.',6000);}
    catch{toast('Không xin được quyền giữ dữ liệu.');}
  };
  $('saveToken').onclick=()=>{
    const token=$('hfToken').value.trim();
    if(token&&!/^hf_[A-Za-z0-9]{8,}$/.test(token)){toast('Token không đúng dạng hf_...',6000);return;}
    if($('rememberToken').checked&&token)localStorage.setItem('ha_hf_token',token);else localStorage.removeItem('ha_hf_token');
    $('tokenStatus').textContent=token?($('rememberToken').checked?'Đã lưu token local trên iPhone này. Bấm Kiểm tra token để xác thực.':'Token chỉ dùng trong phiên này, không lưu lâu.'):'Đã xóa token.';
    toast('Đã lưu trạng thái token.');
  };
  $('clearToken').onclick=()=>{$('hfToken').value='';localStorage.removeItem('ha_hf_token');$('tokenStatus').textContent='Đã xóa token khỏi iPhone này.';};
  $('checkToken').onclick=async()=>{
    $('tokenStatus').textContent='Đang kiểm tra token với Hugging Face...';
    const r=await HF.validateToken(tokenValue());
    $('tokenStatus').textContent=r.detail+(r.account?` Tài khoản: ${r.account}.`:'');
    toast(r.detail,6000);
  };
  $('testPc').onclick=testPc; $('sendPc').onclick=sendPc;
  $('installBtn').onclick=()=>{
    document.querySelector('.install-card').scrollIntoView({behavior:'smooth'});
    toast('Safari → Chia sẻ → Thêm vào Màn hình chính.',6500);
  };
  for(const id of FIELD_IDS){
    const el=$(id); el.addEventListener('input',scheduleDraft); el.addEventListener('change',scheduleDraft);
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&state.generating)log('App bị ẩn/khóa màn hình: Safari có thể tạm dừng kết nối tạo video.');
  });
}
async function init(){
  renderTemplates();
  const sel=$('spaceSelect');
  for(const s of HF.SPACES){const o=document.createElement('option');o.value=s.id;o.textContent=s.label;sel.appendChild(o);}
  $('command').value=Core.TEMPLATES[0].command;
  $('negative').value=Core.NEGATIVE_PROMPT;
  updatePrompt(true); bind();
  const savedToken=localStorage.getItem('ha_hf_token')||'';
  if(savedToken){$('hfToken').value=savedToken;$('tokenStatus').textContent='Đã có token lưu local. Bấm Kiểm tra token để xác thực.';}
  await restoreDraft();
  if(!$('command').value)$('command').value=Core.TEMPLATES[0].command;
  updatePrompt(false);
  if(!$('script').value)generateContent(true);
  await renderProjects();
  if('serviceWorker' in navigator&&window.isSecureContext){
    try{await navigator.serviceWorker.register('sw.js');}catch(e){console.warn('SW',e);}
  }
  setTimeout(()=>$('splash').classList.add('hide'),850);
}
document.addEventListener('DOMContentLoaded',init);
