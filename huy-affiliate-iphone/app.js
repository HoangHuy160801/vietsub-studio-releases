'use strict';
const $=id=>document.getElementById(id), Core=window.HACore, HF=window.HAHF;
const state={imageBlob:null,imageMeta:null,imageUrl:'',videoBlob:null,videoUrl:'',sourceMeta:null,lastMode:'hf',lastImportFile:null,abort:null,jobCancel:null,generating:false,wakeLock:null,partial:null,segmentReview:null,tokenState:'missing',tokenAccount:''};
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
// Lưu nháp nhẹ để Safari reload/crash vẫn khôi phục ảnh 1080 + lệnh, không lưu ảnh gốc/4K.
function draftDb(){return new Promise((res,rej)=>{const r=indexedDB.open('huy-affiliate-draft',1);r.onupgradeneeded=()=>r.result.createObjectStore('draft');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function saveDraft(){try{localStorage.setItem('ha_command',$('command').value);localStorage.setItem('ha_duration',$('exportDuration').value);localStorage.setItem('ha_quality',$('exportQuality').value);if(state.imageBlob){const db=await draftDb();await new Promise((res,rej)=>{const tx=db.transaction('draft','readwrite');tx.objectStore('draft').put({blob:state.imageBlob,meta:state.imageMeta},'image');tx.oncomplete=res;tx.onerror=()=>rej(tx.error)});db.close()}}catch{}}
async function restoreDraft(){try{
 const cmd=localStorage.getItem('ha_command');if(cmd)$('command').value=cmd;
 const dur=localStorage.getItem('ha_duration');if(dur)$('exportDuration').value=dur;
 const q=localStorage.getItem('ha_quality');if(q)$('exportQuality').value=q;
 const crashed=localStorage.getItem('ha_exporting');
 if(crashed){localStorage.removeItem('ha_exporting');$('exportQuality').value='1080';status('Safari vừa tải lại lúc xuất. App đã khôi phục ảnh/lệnh và tự xuống 1080×1920 để tránh sập trang.')}
 const db=await draftDb();const saved=await new Promise(res=>{const rq=db.transaction('draft').objectStore('draft').get('image');rq.onsuccess=()=>res(rq.result);rq.onerror=()=>res(null)});db.close();
 if(saved?.blob&&!state.imageBlob){state.imageBlob=saved.blob;state.imageMeta=saved.meta;state.imageUrl=URL.createObjectURL(saved.blob);const pv=$('imagePreview');pv.src=state.imageUrl;pv.hidden=false;$('dropEmpty').hidden=true;$('frameBadge').hidden=false;$('imageInfo').textContent='Đã khôi phục ảnh/lệnh. Ảnh đã chuẩn bị 1080×1920, giữ trọn nhân vật/sản phẩm.'}
}catch{}}
async function setImage(blob){try{status('Đang chuẩn bị ảnh 9:16...');clearVideo();const p=await processImage(blob);state.imageBlob=p.blob;state.imageMeta={width:p.width,height:p.height};if(state.imageUrl)URL.revokeObjectURL(state.imageUrl);state.imageUrl=URL.createObjectURL(p.preview||p.blob);const preview=$('imagePreview');preview.src=state.imageUrl;preview.hidden=false;$('dropEmpty').hidden=true;$('frameBadge').hidden=false;$('imageInfo').textContent=`Đã nhận ảnh ${p.width}×${p.height} · đã giữ trọn nhân vật/sản phẩm trong khung 9:16.`;status('');saveDraft()}catch(e){status('');$('imageInfo').textContent=e.message}}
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
 setVideo(out.blob,`Video ${seconds} giây · ${out.width}×${out.height} · 9:16 · ${(out.blob.size/1024/1024).toFixed(1)}MB. ${note}${exportNote(out)}${ext==='webm'?' Safari xuất WebM trên máy này.':''}`);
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
async function metaAI(){
 if(!state.imageBlob){toast('Nhập ảnh trước đã Huy.');return}
 const command=$('command').value.trim();if(!command){toast('Nhập lệnh tiếng Việt hoặc English trước đã Huy.');return}
 const win=window.open('about:blank','_blank');
 const prompt=Core.buildPrompt({command});
 try{await navigator.clipboard.writeText(prompt)}catch{}
 const url=URL.createObjectURL(state.imageBlob),a=document.createElement('a');a.href=url;a.download='huy-affiliate-anh-9x16.jpg';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 status('Đã copy lệnh và lưu ảnh. Trong Meta AI: tải ảnh lên → dán lệnh → bấm Animate.');
 if(win)win.location.href='https://www.meta.ai/';else location.href='https://www.meta.ai/';
}
async function importAndExport(file){
 if(!file||state.generating)return;state.lastMode='import';state.lastImportFile=file;
 const seconds=Number($('exportDuration').value),quality=Number($('exportQuality').value);
 state.generating=true;$('generateBtn').disabled=true;await wake(true);
 try{status(`Đang kéo dài video và xuất ${seconds} giây ${quality}×${Math.round(quality*16/9)}...`);
  const out=await exportWithFallback(file,seconds,quality,{loopLast:true});
  const ext=out.type.includes('webm')?'webm':'mp4';state.filename=`huy-affiliate-meta-ai-${seconds}s-${out.width}x${out.height}.${ext}`;
  setVideo(out.blob,`Video ${seconds} giây · ${out.width}×${out.height} · 9:16 · ${(out.blob.size/1024/1024).toFixed(1)}MB. Video nhập vào ${out.sourceWidth}×${out.sourceHeight}, khoảng ${out.sourceDuration.toFixed(1)} giây, đã lặp để đủ thời lượng.${exportNote(out)}`);
  status('Xong rồi Huy.');toast('Xuất video xong!');
 }catch(e){showError(e)}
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
 $('generateBtn').onclick=generate;$('metaBtn').onclick=metaAI;$('importVideo').onclick=()=>$('videoInput').click();$('videoInput').onchange=e=>importAndExport(e.target.files[0]);
 $('cancelBtn').onclick=()=>{state.segmentReview?.cancel();state.jobCancel?.();state.abort?.abort();status('Đang hủy...')};
 $('downloadVideo').onclick=download;
 $('fullscreenVideo').onclick=()=>{const v=$('resultVideo');if(v.requestFullscreen)v.requestFullscreen().catch(()=>toast('Safari không mở toàn màn hình được.'));else if(v.webkitEnterFullscreen)v.webkitEnterFullscreen();else toast('Safari không hỗ trợ toàn màn hình cho video này.')};
 $('recreateVideo').onclick=()=>{if(state.lastMode==='import'&&state.lastImportFile)importAndExport(state.lastImportFile);else generate()};$('shareVideo').onclick=()=>share().catch(e=>toast(e.message,6000));
 $('checkToken').onclick=()=>checkToken();
 $('saveToken').onclick=async()=>{const t=$('hfToken').value.trim();if(t&&!/^hf_[A-Za-z0-9]{8,}$/.test(t)){setTokenUi('malformed','Token không đúng dạng hf_... Kiểm tra copy thiếu/thừa ký tự.');return}if(t)localStorage.setItem('ha_hf_token',t);else localStorage.removeItem('ha_hf_token');if(t){setTokenUi('unchecked','Đã lưu token trên iPhone. Đang kiểm tra...');await checkToken()}else setTokenUi('missing','Đã xóa token. App sẽ thử ẩn danh, quota thấp hơn.')};
 $('hfToken').addEventListener('input',()=>{const saved=localStorage.getItem('ha_hf_token')||'',cur=$('hfToken').value.trim();if(cur!==saved)setTokenUi(cur?'unsaved':'missing',cur?'Token trong ô chưa được lưu. Bấm Lưu token để app kiểm tra và dùng token này.':'Chưa lưu token: app dùng quota ẩn danh, dễ hết hơn.')});
 $('command').addEventListener('input',()=>saveDraft());
 const updateDurationHint=()=>{const sec=Number($('exportDuration').value),n=segmentCount(sec);$('durationHint').textContent=n>1?`${sec} giây = ${n} đoạn chuyển động thật nối tiếp, tốn khoảng ${n} lượt/quota FREE và lâu hơn.`:'5 giây đầu là một đoạn chuyển động thật.';saveDraft()};
 $('exportDuration').addEventListener('change',updateDurationHint);updateDurationHint();
 $('exportPartial').onclick=()=>finishPartial(false);$('loopPartial').onclick=()=>finishPartial(true);$('approveSegment').onclick=()=>state.segmentReview?.approve();$('regenSegment').onclick=()=>state.segmentReview?.regen();restoreDraft().then(()=>updateQualityHint());
 const saved=localStorage.getItem('ha_hf_token');if(saved){$('hfToken').value=saved;setTokenUi('unchecked','Đã có token lưu trên iPhone nhưng chưa kiểm tra trong lần mở app này. Bấm “Kiểm tra kết nối”, hoặc bấm Tạo video để app tự kiểm tra trước.')}else setTokenUi('missing','Chưa lưu token: app dùng quota ẩn danh, dễ hết hơn. Dán token Read rồi bấm Lưu token; app tự kiểm tra.')
 if('serviceWorker'in navigator&&location.protocol==='https:'){let refreshed=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(refreshed||state.generating||sessionStorage.getItem('ha_sw_reloaded'))return;refreshed=true;sessionStorage.setItem('ha_sw_reloaded','1');location.reload()});navigator.serviceWorker.register('sw.js').then(r=>r.update()).catch(()=>{})}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state.generating)wake(true)});
}
document.addEventListener('DOMContentLoaded',bind);
