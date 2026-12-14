'use strict';
const $=id=>document.getElementById(id), Core=window.HACore, HF=window.HAHF;
const state={imageBlob:null,imageBlobHigh:null,imageUrl:'',videoBlob:null,videoUrl:'',sourceMeta:null,lastMode:'hf',lastImportFile:null,abort:null,jobCancel:null,generating:false,wakeLock:null};
let toastTimer;
function toast(msg,ms=4200){const e=$('toast');e.textContent=msg;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),ms)}
function status(msg=''){$('status').textContent=msg}
function cleanStatus(msg){return String(msg||'').replace(/\{.*\}/s,'').replace(/\s+/g,' ').trim()}
async function decodeImage(blob){
 const url=URL.createObjectURL(blob);
 try{
  const img=new Image();img.src=url;await img.decode();
  const width=img.naturalWidth,height=img.naturalHeight;
  if(!width||!height)throw new Error('Không đọc được kích thước ảnh.');
  if(Math.max(width,height)>3840&&window.createImageBitmap){
   try{
    const opts={imageOrientation:'from-image',resizeQuality:'high'};
    if(width>=height)opts.resizeWidth=3840;else opts.resizeHeight=3840;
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
 try{
  const standard=await canvasJpeg(composeImage(decoded.source,sw,sh,1080),2.8*1024*1024);
  // Giữ tối đa pixel ngang của nhân vật/sản phẩm, tối đa khung 2160×3840, khi gửi nguồn tạo video.
  const desiredForegroundWidth=Math.min(sw,2160);
  const foregroundRatio=Math.min(1,(16*sw)/(9*sh));
  const highWidth=Math.max(1080,Math.min(2160,Math.round(desiredForegroundWidth/foregroundRatio)));
  const highBlob=highWidth>1080?await canvasJpeg(composeImage(decoded.source,sw,sh,highWidth),7*1024*1024):standard;
  return{blob:standard,highBlob,width:sw,height:sh,highWidth,highHeight:Math.round(highWidth*16/9)};
 }finally{decoded.cleanup()}
}
async function setImage(blob){try{status('Đang chuẩn bị ảnh 9:16...');const p=await processImage(blob);state.imageBlob=p.blob;state.imageBlobHigh=p.highBlob;if(state.imageUrl)URL.revokeObjectURL(state.imageUrl);state.imageUrl=URL.createObjectURL(p.highBlob);const preview=$('imagePreview');preview.src=state.imageUrl;preview.hidden=false;$('dropEmpty').hidden=true;$('frameBadge').hidden=false;$('imageInfo').textContent=`Đã nhận ảnh ${p.width}×${p.height} · đã giữ trọn nhân vật/sản phẩm trong khung 9:16.`;status('')}catch(e){status('');$('imageInfo').textContent=e.message}}
async function pasteImage(){try{if(!navigator.clipboard?.read)throw new Error('Safari không cho nút này đọc ảnh.');for(const item of await navigator.clipboard.read()){const type=item.types.find(t=>t.startsWith('image/'));if(type){await setImage(await item.getType(type));return}}toast('Clipboard chưa có ảnh.')}catch(e){toast('Copy ảnh rồi chạm giữ để dán, hoặc bấm Chọn ảnh. '+e.message,6500)}}
function tokenValue(){return $('hfToken').value.trim()||localStorage.getItem('ha_hf_token')||''}
async function wake(on){try{if(on&&navigator.wakeLock)state.wakeLock=await navigator.wakeLock.request('screen');if(!on){await state.wakeLock?.release();state.wakeLock=null}}catch{}}
function setVideo(blob,info){state.videoBlob=blob;if(state.videoUrl)URL.revokeObjectURL(state.videoUrl);state.videoUrl=URL.createObjectURL(blob);const v=$('resultVideo');v.src=state.videoUrl;v.muted=true;v.loop=true;$('resultCard').hidden=false;$('videoInfo').textContent=info;$('resultCard').scrollIntoView({behavior:'smooth'});v.play().catch(()=>{})}
function drawCover(ctx,video,W,H,alpha=1){const sw=video.videoWidth||720,sh=video.videoHeight||1280,s=Math.max(W/sw,H/sh);ctx.save();ctx.globalAlpha=alpha;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';try{ctx.filter=W>=2160?'contrast(1.04) saturate(1.04)':'none'}catch{}ctx.drawImage(video,(W-sw*s)/2,(H-sh*s)/2,sw*s,sh*s);ctx.restore()}
async function canRecordSize(W,H,mime,bitrate){
 try{
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx||!canvas.captureStream||!window.MediaRecorder)return false;
  const stream=canvas.captureStream(30),track=stream.getVideoTracks()[0],settings=track?.getSettings?.()||{};
  if((settings.width&&settings.width!==W)||(settings.height&&settings.height!==H)){stream.getTracks().forEach(t=>t.stop());return false}
  const rec=new MediaRecorder(stream,{mimeType:mime||undefined,videoBitsPerSecond:bitrate});
  const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  const stopped=new Promise((res,rej)=>{rec.onstop=res;rec.onerror=()=>rej(new Error('recorder error'))});
  rec.start(100);
  const start=performance.now();
  await new Promise(done=>{const draw=()=>{const t=performance.now()-start;ctx.fillStyle=t<225?'#120d24':'#2b1b55';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.fillRect((t/450)*(W*.7),H*.45,W*.2,H*.1);if(t>=450){done();return}requestAnimationFrame(draw)};draw()});
  rec.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
  const blob=new Blob(chunks,{type:rec.mimeType||mime||'video/mp4'});
  if(blob.size<1024)return false;
  const meta=await videoMetadata(blob);
  return meta.width===W&&meta.height===H;
 }catch{return false}
}
async function videoMetadata(blob){
 const url=URL.createObjectURL(blob);
 try{
  return await new Promise((res,rej)=>{
   const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='metadata';v.src=url;
   const timer=setTimeout(()=>rej(new Error('Không kiểm tra được file video vừa xuất.')),6000);
   v.onloadedmetadata=()=>{clearTimeout(timer);res({width:v.videoWidth,height:v.videoHeight,duration:v.duration})};
   v.onerror=()=>{clearTimeout(timer);rej(new Error('File video vừa xuất không đọc được.'))};
  });
 }finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
async function renderExport(sourceBlob,seconds,quality){
 const W=quality,H=Math.round(quality*16/9),url=URL.createObjectURL(sourceBlob);
 const makeVideo=()=>{const v=document.createElement('video');v.src=url;v.muted=true;v.playsInline=true;v.preload='auto';return v};
 const a=makeVideo(),b=makeVideo();
 try{
  await Promise.all([a,b].map(v=>new Promise((res,rej)=>{v.onloadedmetadata=res;v.onerror=()=>rej(new Error('Không đọc được clip nguồn.'))})));
  const srcDur=a.duration||5,srcW=a.videoWidth,srcH=a.videoHeight;state.sourceMeta={width:srcW,height:srcH,duration:srcDur};
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  if(!canvas.captureStream||!window.MediaRecorder)throw new Error('Safari chưa hỗ trợ xuất video trong app.');
  const mimes=quality>=2160
   ?['video/mp4;codecs=avc1.640035','video/mp4;codecs=avc1.640034','video/mp4;codecs=avc1.640033','video/mp4','video/webm;codecs=vp9','video/webm']
   :['video/mp4;codecs=avc1.640028','video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'];
  const supported=mimes.filter(m=>MediaRecorder.isTypeSupported(m));
  const bitrate=quality>=2160?35000000:quality===1080?14000000:8000000;
  let mime=supported[0]||'';
  if(quality>=2160){
   mime='';
   for(const candidate of supported){if(await canRecordSize(W,H,candidate,bitrate)){mime=candidate;break}}
   if(!mime)throw new Error('FALLBACK_1080:Safari không ghi được 4K dọc 2160×3840 trên máy này.');
  }
  const stream=canvas.captureStream(30),rec=new MediaRecorder(stream,{mimeType:mime||undefined,videoBitsPerSecond:bitrate});
  const chunks=[];let recError=null;rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onerror=e=>{recError=e.error||new Error('MediaRecorder lỗi')};const stopped=new Promise(r=>rec.onstop=r);
  const ctx=canvas.getContext('2d',{alpha:false});a.currentTime=0;await a.play();const start=performance.now();rec.start(250);
  let active=a,next=b,nextStarted=false,hiddenAt=0,hiddenMs=0;const onVis=()=>{if(document.hidden)hiddenAt=performance.now();else if(hiddenAt){hiddenMs+=performance.now()-hiddenAt;hiddenAt=0}};document.addEventListener('visibilitychange',onVis);
  await new Promise(resolve=>{const draw=()=>{const t=(performance.now()-start)/1000;if(t>=seconds){resolve();return}
    const pos=t%srcDur,fade=.45;
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);drawCover(ctx,active,W,H);
    if(pos>srcDur-fade&&t+fade<seconds){if(!nextStarted){next.currentTime=0;next.play().catch(()=>{});nextStarted=true}drawCover(ctx,next,W,H,Math.min(1,(pos-(srcDur-fade))/fade))}
    if(pos<fade&&nextStarted&&t>srcDur){const old=active;active=next;next=old;next.pause();nextStarted=false}
    status(`Đang xuất ${seconds} giây · ${W}×${H} · ${Math.min(seconds,Math.ceil(t))}/${seconds} giây...`);
    requestAnimationFrame(draw)};draw()});
  rec.stop();await stopped;if(recError)throw new Error(quality>=2160?'FALLBACK_1080:Safari không ghi được 4K dọc 2160×3840 trên máy này.':'Safari ghi video bị lỗi.');document.removeEventListener('visibilitychange',onVis);a.pause();b.pause();stream.getTracks().forEach(t=>t.stop());if(hiddenMs>1200)throw new Error('App bị khóa/chuyển nền lúc xuất nên video có đoạn đứng hình.');
  const type=rec.mimeType||mime||'video/mp4',blob=new Blob(chunks,{type});
  if(blob.size<1024)throw new Error(quality>=2160?'FALLBACK_1080:Safari xuất 4K dọc 2160×3840 bị rỗng.':'File video xuất ra bị rỗng.');
  const meta=await videoMetadata(blob);
  if(meta.width!==W||meta.height!==H)throw new Error(quality>=2160?`FALLBACK_1080:Safari không xuất đúng 4K dọc 2160×3840 (file ra ${meta.width}×${meta.height}).`:`File xuất ra không đúng ${W}×${H} (file ra ${meta.width}×${meta.height}).`);
  return{blob,type,width:W,height:H,sourceWidth:srcW,sourceHeight:srcH,sourceDuration:srcDur,bitrate};
 }finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
async function exportWithFallback(sourceBlob,seconds,quality){
 const renderOnce=async q=>{
  try{return await renderExport(sourceBlob,seconds,q)}
  catch(e){
   if(!/khóa\/chuyển nền/.test(e.message))throw e;
   status('App vừa bị chuyển nền. Đang xuất lại, giữ app mở...');
   return renderExport(sourceBlob,seconds,q);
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
async function generate(){
 if(state.generating)return;
 if(!state.imageBlob){toast('Nhập ảnh trước đã Huy.');$('dropZone').scrollIntoView({behavior:'smooth'});return}
 const command=$('command').value.trim();if(!command){toast('Nhập lệnh tiếng Việt hoặc English trước đã Huy.');$('command').focus();return}
 const token=tokenValue();if(token&&!/^hf_[A-Za-z0-9]{8,}$/.test(token)){toast('HF token không đúng dạng hf_...',6000);return}
 const seconds=Number($('exportDuration').value),quality=Number($('exportQuality').value);state.lastMode='hf';
 state.generating=true;state.abort=new AbortController();$('generateBtn').disabled=true;$('cancelBtn').hidden=false;await wake(true);
 try{
  status('Đang tạo clip AI 9:16 từ nguồn FREE...');
  const prompt=Core.buildPrompt({command});
  const runHF=imageBlob=>HF.generateWithFailover({imageBlob,filename:'huy-affiliate-9x16.jpg',prompt,negativePrompt:Core.NEGATIVE_PROMPT,duration:5,token,spaceId:'auto',signal:state.abort.signal,stopAfterGpuError:false,onStatus:m=>status(cleanStatus(m)),onJob:j=>state.jobCancel=j.cancel});
  let result;
  try{result=await runHF(state.imageBlobHigh||state.imageBlob)}
  catch(e){
   if(!state.imageBlobHigh||state.imageBlobHigh===state.imageBlob||state.abort.signal.aborted||!/too large|payload|file size|image.{0,24}size|413|request entity|dimension/i.test(e.message))throw e;
   status('Nguồn FREE không nhận ảnh độ phân giải cao, app tự gửi bản 1080×1920...');
   result=await runHF(state.imageBlob);
  }
  status(`Clip AI xong. Đang lặp/nối mượt và xuất ${seconds} giây ${quality}×${Math.round(quality*16/9)}...`);
  try{
   const out=await exportWithFallback(result.blob,seconds,quality);
   const ext=out.type.includes('webm')?'webm':'mp4';state.filename=`huy-affiliate-${seconds}s-${out.width}x${out.height}.${ext}`;
   setVideo(out.blob,`Video ${seconds} giây · ${out.width}×${out.height} · 9:16 · ${(out.blob.size/1024/1024).toFixed(1)}MB. Clip AI nguồn ${out.sourceWidth}×${out.sourceHeight}, khoảng ${out.sourceDuration.toFixed(1)} giây, đã lặp/nối mượt.${exportNote(out)}${ext==='webm'?' Safari xuất WebM trên máy này.':''}`);
  }catch(e){
   state.filename='huy-affiliate-clip-ai-9x16.mp4';setVideo(result.blob,`Clip AI nguồn khoảng 5 giây. Chưa xuất được ${seconds} giây trên Safari: ${e.message}`);
  }
  status('Xong rồi Huy.');toast('Tạo video xong!');
 }catch(e){status(cleanStatus(e.message));toast(cleanStatus(e.message),8000)}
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
 const url=URL.createObjectURL(state.imageBlobHigh||state.imageBlob),a=document.createElement('a');a.href=url;a.download='huy-affiliate-anh-9x16.jpg';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 status('Đã copy lệnh và lưu ảnh. Trong Meta AI: tải ảnh lên → dán lệnh → bấm Animate.');
 if(win)win.location.href='https://www.meta.ai/';else location.href='https://www.meta.ai/';
}
async function importAndExport(file){
 if(!file||state.generating)return;state.lastMode='import';state.lastImportFile=file;
 const seconds=Number($('exportDuration').value),quality=Number($('exportQuality').value);
 state.generating=true;$('generateBtn').disabled=true;await wake(true);
 try{status(`Đang kéo dài video và xuất ${seconds} giây ${quality}×${Math.round(quality*16/9)}...`);
  const out=await exportWithFallback(file,seconds,quality);
  const ext=out.type.includes('webm')?'webm':'mp4';state.filename=`huy-affiliate-meta-ai-${seconds}s-${out.width}x${out.height}.${ext}`;
  setVideo(out.blob,`Video ${seconds} giây · ${out.width}×${out.height} · 9:16 · ${(out.blob.size/1024/1024).toFixed(1)}MB. Video nhập vào ${out.sourceWidth}×${out.sourceHeight}, khoảng ${out.sourceDuration.toFixed(1)} giây, đã lặp/nối mượt.${exportNote(out)}`);
  status('Xong rồi Huy.');toast('Xuất video xong!');
 }catch(e){status(cleanStatus(e.message));toast(cleanStatus(e.message),8000)}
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
 const updateQualityHint=()=>{qualityHint.textContent=Number(qualitySelect.value)>=2160?'4K dọc 9:16 · bitrate cao · file lớn/chậm hơn. Clip nguồn thấp hơn 4K chỉ được phóng/nâng nét, không thêm chi tiết thật. Safari không ghi được sẽ tự xuống 1080×1920.':'9:16 · bitrate cao'};
 qualitySelect.onchange=updateQualityHint;updateQualityHint();
 $('generateBtn').onclick=generate;$('metaBtn').onclick=metaAI;$('importVideo').onclick=()=>$('videoInput').click();$('videoInput').onchange=e=>importAndExport(e.target.files[0]);
 $('cancelBtn').onclick=()=>{state.jobCancel?.();state.abort?.abort();status('Đang hủy...')};
 $('downloadVideo').onclick=download;
 $('fullscreenVideo').onclick=()=>{const v=$('resultVideo');if(v.requestFullscreen)v.requestFullscreen().catch(()=>toast('Safari không mở toàn màn hình được.'));else if(v.webkitEnterFullscreen)v.webkitEnterFullscreen();else toast('Safari không hỗ trợ toàn màn hình cho video này.')};
 $('recreateVideo').onclick=()=>{if(state.lastMode==='import'&&state.lastImportFile)importAndExport(state.lastImportFile);else generate()};$('shareVideo').onclick=()=>share().catch(e=>toast(e.message,6000));
 $('saveToken').onclick=()=>{const t=$('hfToken').value.trim();if(t&&!/^hf_[A-Za-z0-9]{8,}$/.test(t)){$('tokenStatus').textContent='Token không đúng dạng hf_...';return}if(t)localStorage.setItem('ha_hf_token',t);else localStorage.removeItem('ha_hf_token');$('tokenStatus').textContent=t?'Đã lưu token trên iPhone này.':'Đã xóa token.'};
 const saved=localStorage.getItem('ha_hf_token');if(saved){$('hfToken').value=saved;$('tokenStatus').textContent='Đã có token lưu trên iPhone này.'}
 if('serviceWorker'in navigator&&location.protocol==='https:'){let refreshed=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(refreshed||state.generating)return;refreshed=true;location.reload()});navigator.serviceWorker.register('sw.js').then(r=>r.update()).catch(()=>{})}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state.generating)wake(true)});
}
document.addEventListener('DOMContentLoaded',bind);
