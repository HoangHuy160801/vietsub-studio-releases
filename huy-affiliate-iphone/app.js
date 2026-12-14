'use strict';
const $=id=>document.getElementById(id), Core=window.HACore, HF=window.HAHF;
const state={imageBlob:null,imageUrl:'',videoBlob:null,videoUrl:'',sourceMeta:null,lastMode:'hf',lastImportFile:null,abort:null,jobCancel:null,generating:false,wakeLock:null};
let toastTimer;
function toast(msg,ms=4200){const e=$('toast');e.textContent=msg;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),ms)}
function status(msg=''){$('status').textContent=msg}
function cleanStatus(msg){return String(msg||'').replace(/\{.*\}/s,'').replace(/\s+/g,' ').trim()}
async function loadBitmap(blob){if(window.createImageBitmap){try{return await createImageBitmap(blob,{imageOrientation:'from-image',resizeWidth:1920,resizeHeight:1920,resizeQuality:'high'})}catch{}try{return await createImageBitmap(blob,{imageOrientation:'from-image'})}catch{}try{return await createImageBitmap(blob)}catch{}}const url=URL.createObjectURL(blob);try{const img=new Image();img.src=url;await img.decode();return img}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}}
async function processImage(blob){
 if(!String(blob.type||'').startsWith('image/'))throw new Error('File này không phải ảnh.');
 if(blob.size>25*1024*1024)throw new Error('Ảnh trên 25MB, chọn ảnh nhỏ hơn.');
 const bmp=await loadBitmap(blob),sw=bmp.width||bmp.naturalWidth,sh=bmp.height||bmp.naturalHeight,W=1080,H=1920;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d',{alpha:false});
 const cover=Math.max(W/sw,H/sh)*1.12;ctx.filter='blur(38px) brightness(.72) saturate(1.15)';ctx.drawImage(bmp,(W-sw*cover)/2,(H-sh*cover)/2,sw*cover,sh*cover);ctx.filter='none';
 const fit=Math.min(W/sw,H/sh);ctx.drawImage(bmp,(W-sw*fit)/2,(H-sh*fit)/2,sw*fit,sh*fit);if(bmp.close)bmp.close();
 let out=null;for(const q of[.92,.86,.8,.72]){out=await new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(new Error('Không xử lý được ảnh. HEIC này Safari chưa đọc được, hãy chọn ảnh JPG/PNG hoặc chụp màn hình ảnh.')),'image/jpeg',q));if(out.size<=2.8*1024*1024)break}
 return{blob:out,width:sw,height:sh};
}
async function setImage(blob){try{status('Đang chuẩn bị ảnh 9:16...');const p=await processImage(blob);state.imageBlob=p.blob;if(state.imageUrl)URL.revokeObjectURL(state.imageUrl);state.imageUrl=URL.createObjectURL(p.blob);$('imagePreview').src=state.imageUrl;$('imagePreview').hidden=false;$('dropEmpty').hidden=true;$('frameBadge').hidden=false;$('imageInfo').textContent=`Ảnh gốc ${p.width}×${p.height} · đã giữ trọn nhân vật/sản phẩm trong khung 9:16.`;status('');toast('Đã nhận ảnh.')}catch(e){status(e.message);toast(e.message,6000)}}
async function pasteImage(){try{if(!navigator.clipboard?.read)throw new Error('Safari không cho nút này đọc ảnh.');for(const item of await navigator.clipboard.read()){const type=item.types.find(t=>t.startsWith('image/'));if(type){await setImage(await item.getType(type));return}}toast('Clipboard chưa có ảnh.')}catch(e){toast('Copy ảnh rồi chạm giữ để dán, hoặc bấm Chọn ảnh. '+e.message,6500)}}
function tokenValue(){return $('hfToken').value.trim()||localStorage.getItem('ha_hf_token')||''}
async function wake(on){try{if(on&&navigator.wakeLock)state.wakeLock=await navigator.wakeLock.request('screen');if(!on){await state.wakeLock?.release();state.wakeLock=null}}catch{}}
function setVideo(blob,info){state.videoBlob=blob;if(state.videoUrl)URL.revokeObjectURL(state.videoUrl);state.videoUrl=URL.createObjectURL(blob);const v=$('resultVideo');v.src=state.videoUrl;v.muted=true;v.loop=true;$('resultCard').hidden=false;$('videoInfo').textContent=info;$('resultCard').scrollIntoView({behavior:'smooth'});v.play().catch(()=>{})}
function drawCover(ctx,video,W,H,alpha=1){const sw=video.videoWidth||720,sh=video.videoHeight||1280,s=Math.max(W/sw,H/sh);ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(video,(W-sw*s)/2,(H-sh*s)/2,sw*s,sh*s);ctx.restore()}
async function renderExport(sourceBlob,seconds,quality){
 const W=quality,H=Math.round(quality*16/9),url=URL.createObjectURL(sourceBlob);
 const makeVideo=()=>{const v=document.createElement('video');v.src=url;v.muted=true;v.playsInline=true;v.preload='auto';return v};
 const a=makeVideo(),b=makeVideo();
 try{
  await Promise.all([a,b].map(v=>new Promise((res,rej)=>{v.onloadedmetadata=res;v.onerror=()=>rej(new Error('Không đọc được clip nguồn.'))})));
  const srcDur=a.duration||5,srcW=a.videoWidth,srcH=a.videoHeight;state.sourceMeta={width:srcW,height:srcH,duration:srcDur};
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  if(!canvas.captureStream||!window.MediaRecorder)throw new Error('Safari chưa hỗ trợ xuất video trong app.');
  const mimes=['video/mp4;codecs=avc1.640028','video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'];
  const mime=mimes.find(m=>MediaRecorder.isTypeSupported(m))||'';
  const stream=canvas.captureStream(30),rec=new MediaRecorder(stream,{mimeType:mime||undefined,videoBitsPerSecond:quality===1080?14000000:8000000});
  const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};const stopped=new Promise(r=>rec.onstop=r);
  const ctx=canvas.getContext('2d',{alpha:false});a.currentTime=0;await a.play();const start=performance.now();rec.start(250);
  let active=a,next=b,nextStarted=false,hiddenAt=0,hiddenMs=0;const onVis=()=>{if(document.hidden)hiddenAt=performance.now();else if(hiddenAt){hiddenMs+=performance.now()-hiddenAt;hiddenAt=0}};document.addEventListener('visibilitychange',onVis);
  await new Promise(resolve=>{const draw=()=>{const t=(performance.now()-start)/1000;if(t>=seconds){resolve();return}
    const pos=t%srcDur,fade=.45;
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);drawCover(ctx,active,W,H);
    if(pos>srcDur-fade&&t+fade<seconds){if(!nextStarted){next.currentTime=0;next.play().catch(()=>{});nextStarted=true}drawCover(ctx,next,W,H,Math.min(1,(pos-(srcDur-fade))/fade))}
    if(pos<fade&&nextStarted&&t>srcDur){const old=active;active=next;next=old;next.pause();nextStarted=false}
    status(`Đang xuất ${seconds} giây · ${W}×${H} · ${Math.min(seconds,Math.ceil(t))}/${seconds} giây...`);
    requestAnimationFrame(draw)};draw()});
  rec.stop();await stopped;document.removeEventListener('visibilitychange',onVis);a.pause();b.pause();stream.getTracks().forEach(t=>t.stop());if(hiddenMs>1200)throw new Error('App bị khóa/chuyển nền lúc xuất nên video có đoạn đứng hình.');
  const type=rec.mimeType||mime||'video/mp4';
  return{blob:new Blob(chunks,{type}),type,width:W,height:H,sourceWidth:srcW,sourceHeight:srcH,sourceDuration:srcDur};
 }finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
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
  const result=await HF.generateWithFailover({imageBlob:state.imageBlob,filename:'huy-affiliate-9x16.jpg',prompt:Core.buildPrompt({command}),negativePrompt:Core.NEGATIVE_PROMPT,duration:5,token,spaceId:'auto',signal:state.abort.signal,stopAfterGpuError:false,onStatus:m=>status(cleanStatus(m)),onJob:j=>state.jobCancel=j.cancel});
  status(`Clip AI xong. Đang lặp/nối mượt và xuất ${seconds} giây ${quality}×${Math.round(quality*16/9)}...`);
  try{
   let out;try{out=await renderExport(result.blob,seconds,quality)}catch(e){if(!/khóa\/chuyển nền/.test(e.message))throw e;status('App vừa bị chuyển nền. Đang xuất lại, giữ app mở...');out=await renderExport(result.blob,seconds,quality)}
   const ext=out.type.includes('webm')?'webm':'mp4';state.filename=`huy-affiliate-${seconds}s-${out.width}x${out.height}.${ext}`;
   setVideo(out.blob,`Video ${seconds} giây · ${out.width}×${out.height} · 9:16 · ${(out.blob.size/1024/1024).toFixed(1)}MB. Clip AI nguồn ${out.sourceWidth}×${out.sourceHeight}, khoảng ${out.sourceDuration.toFixed(1)} giây, đã lặp/nối mượt.${out.sourceHeight<out.height?' Nguồn thấp hơn chất lượng xuất nên có thể mờ.':''}${ext==='webm'?' Safari xuất WebM trên máy này.':''}`);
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
 const url=URL.createObjectURL(state.imageBlob),a=document.createElement('a');a.href=url;a.download='huy-affiliate-anh-9x16.jpg';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 status('Đã copy lệnh và lưu ảnh. Trong Meta AI: tải ảnh lên → dán lệnh → bấm Animate.');
 if(win)win.location.href='https://www.meta.ai/';else location.href='https://www.meta.ai/';
}
async function importAndExport(file){
 if(!file||state.generating)return;state.lastMode='import';state.lastImportFile=file;
 const seconds=Number($('exportDuration').value),quality=Number($('exportQuality').value);
 state.generating=true;$('generateBtn').disabled=true;await wake(true);
 try{status(`Đang kéo dài video và xuất ${seconds} giây ${quality}×${Math.round(quality*16/9)}...`);
  let out;try{out=await renderExport(file,seconds,quality)}catch(e){if(!/khóa\/chuyển nền/.test(e.message))throw e;status('App vừa bị chuyển nền. Đang xuất lại, giữ app mở...');out=await renderExport(file,seconds,quality)}
  const ext=out.type.includes('webm')?'webm':'mp4';state.filename=`huy-affiliate-meta-ai-${seconds}s-${out.width}x${out.height}.${ext}`;
  setVideo(out.blob,`Video ${seconds} giây · ${out.width}×${out.height} · 9:16 · ${(out.blob.size/1024/1024).toFixed(1)}MB. Video nhập vào ${out.sourceWidth}×${out.sourceHeight}, khoảng ${out.sourceDuration.toFixed(1)} giây, đã lặp/nối mượt.${out.sourceHeight<out.height?' Nguồn thấp hơn chất lượng xuất nên có thể mờ.':''}`);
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
