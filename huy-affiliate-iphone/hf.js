'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.HAHF = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const SPACES = [
    {id:'r3gm/wan2-2-fp8da-aoti-preview', label:'Wan2.2 nhanh — r3gm', quality:'Ưu tiên chất lượng/chuyển động', endpoint:'generate_video'},
    {id:'Upsampler/wan-2-2-14b-image-to-video', label:'Wan2.2 14B — Upsampler', quality:'Wan2.2 dự phòng', endpoint:'generate_video'},
    {id:'prashant-AI-ML/Wan-2.2-pro-Superb', label:'Wan2.2 Pro — prashant-AI-ML', quality:'Wan2.2 dự phòng', endpoint:'generate_video'},
    {id:'Lightricks/ltx-video-distilled', label:'LTX-Video distilled — Lightricks', quality:'Dự phòng LTX', endpoint:'generate_video'},
    {id:'Lightricks/LTX-2.5', label:'LTX-2.5 — Lightricks', quality:'Dự phòng LTX', endpoint:'generate_video'},
    {id:'Lightricks/LTX-2-3', label:'LTX-2.3 — Lightricks', quality:'Dự phòng LTX chính thức', endpoint:'generate_video'},
    {id:'alexnasa/ltx-2-TURBO', label:'LTX-2 Turbo — alexnasa', quality:'Dự phòng LTX', endpoint:'generate_video'},
    {id:'techfreakworm/LTX2.3-Studio', label:'LTX-2.3 Studio — techfreakworm', quality:'Dự phòng LTX', endpoint:'handler_1'},
    {id:'deamicis/wan2', label:'Wan2.2 — deamicis', quality:'Wan2.2 dự phòng', endpoint:'generate_video'},
    {id:'petrovic111/wanvideo-studio-i2v14b', label:'Wan2.2 Lightning — petrovic111', quality:'Wan2.2 dự phòng', endpoint:'generate_video'},
    {id:'Saravutw/WAN2.2_I2V_LIGHTNING_4-8step_custom', label:'Wan2.2 Lightning — Saravutw', quality:'Dự phòng Wan2.2', endpoint:'generate_video'},
    {id:'zerogpu-aoti/wan2-2-fp8da-aoti-faster', label:'Wan2.2 — zerogpu-aoti', quality:'Dự phòng cuối', endpoint:'generate_video'}
  ];
  function spaceBaseUrl(id){
    if(!/^[\w.-]+\/[\w.-]+$/.test(String(id||''))) throw new Error('Tên Space chưa đúng.');
    return 'https://'+String(id).replace(/[/_.]/g,'-').toLowerCase()+'.hf.space';
  }
  function normalizeLabel(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
  function clamp(v,props={}){
    let n=Number(v); if(!Number.isFinite(n)) n=Number(props.value ?? 0);
    if(props.minimum!=null) n=Math.max(Number(props.minimum),n);
    if(props.maximum!=null) n=Math.min(Number(props.maximum),n);
    if(props.step){const base=Number(props.minimum||0); n=base+Math.round((n-base)/Number(props.step))*Number(props.step); n=Math.round(n*10000)/10000;}
    return n;
  }
  function componentMap(config){const m=new Map(); for(const c of (config&&config.components)||[]) m.set(c.id,c); return m;}
  function pickDependency(config,info,preferredEndpoint=''){
    const deps=(config&&config.dependencies)||[], comps=componentMap(config);
    const compOf=input=>comps.get(typeof input==='object'?input.id:input)||{};
    const hasImageInput=dep=>(dep.inputs||[]).some(input=>{const c=compOf(input),label=normalizeLabel((c.props&&(c.props.label||c.props.name))||''); return String(c.type||'').toLowerCase().includes('image')||/input image|source image|first frame|gambar awal/.test(label);});
    const hasVideoOutput=dep=>(dep.outputs||[]).some(output=>String(compOf(output).type||'').toLowerCase().includes('video'));
    const usable=dep=>dep&&dep.api_name&&hasImageInput(dep)&&hasVideoOutput(dep)&&!/extract|load_example|enhance|on_|apply_|lambda|startup|status/.test(String(dep.api_name));
    let dep=preferredEndpoint?deps.find(d=>d.api_name===preferredEndpoint&&usable(d)):null;
    if(!dep){
      const priority=['generate_video','image_to_video','handler_1','generate','video','handler','run'];
      for(const name of priority){dep=deps.find(d=>d.api_name===name&&usable(d)); if(dep)break;}
    }
    if(!dep)dep=deps.find(d=>usable(d)&&/generate.*video|video.*generate|image.*video/.test(String(d.api_name||'')));
    if(!dep){
      const priority=[preferredEndpoint,'generate_video','image_to_video','handler_1','generate','video','handler','run'].filter(Boolean);
      for(const name of priority){dep=deps.find(d=>d.api_name===name&&hasImageInput(d)&&!/extract|load_example|enhance|on_|apply_|lambda|startup|status/.test(String(d.api_name))); if(dep)break;}
    }
    if(!dep&&info&&info.named_endpoints){
      const name=Object.keys(info.named_endpoints).find(k=>/generate_video|image_to_video|handler_1/.test(k));
      if(name) dep=deps.find(d=>d.api_name===name.replace(/^\//,'')&&usable(d));
    }
    if(!dep) throw new Error('schema: Space không còn endpoint tạo video tương thích.');
    return dep;
  }
  function bestPortraitChoice(choices=[]){
    const list=choices.map(choice=>{const value=Array.isArray(choice)?choice[1]:choice; const label=Array.isArray(choice)?choice[0]:choice; return {value,texts:[normalizeLabel(label),normalizeLabel(value)]};});
    const score=x=>x.texts.reduce((n,t)=>{
      if(/(^| )9 16( |$)|9x16|portrait|vertical/.test(t))n+=100;
      if(/1080.*1920|1920/.test(t))n+=80; else if(/720.*1280|1280/.test(t))n+=70; else if(/832|854/.test(t))n+=40;
      if(/highest|best|high quality|quality/.test(t))n+=30;
      if(/landscape|horizontal|(^| )16 9( |$)|square|(^| )1 1( |$)/.test(t))n-=100;
      return n;
    },0);
    return list.sort((a,b)=>score(b)-score(a))[0]?.value;
  }
  function choiceValues(choices=[]){return choices.map(choice=>Array.isArray(choice)?choice[1]:choice);}
  function nearestChoice(choices,target,{atLeast=false}={}){
    const values=choiceValues(choices).filter(v=>Number.isFinite(Number(v))).map(Number).sort((a,b)=>a-b);
    if(!values.length)return undefined;
    if(atLeast)return values.find(v=>v>=target)??values[values.length-1];
    return values.reduce((best,v)=>Math.abs(v-target)<Math.abs(best-target)?v:best,values[0]);
  }
  function buildArgs({config,info,fileData,prompt,negativePrompt,duration=5,seed=null,profile=null,space=null}){
    const dep=pickDependency(config,info,space?.endpoint||''), comps=componentMap(config);
    const eps=(info&&info.named_endpoints)||{};
    const key=Object.keys(eps).find(k=>k.replace(/^\//,'')===dep.api_name)||'/generate_video';
    const rawParams=(eps[key]&&eps[key].parameters)||[];
    // Một số Space (LTX Turbo) bỏ component state khỏi /info; chỉ dùng params khi khớp số input.
    const params=rawParams.length===(dep.inputs||[]).length?rawParams:[];
    const chosenSeed=seed==null?Math.floor(Math.random()*2147483647):seed;
    let imageSeen=0;
    const args=(dep.inputs||[]).map((input,i)=>{
      const comp=comps.get(typeof input==='object'?input.id:input)||{}, props=comp.props||{}, param=params[i]||{};
      const label=normalizeLabel([props.label||props.name||'',param.parameter_name||'',param.label||''].join(' '));
      const type=String(comp.type||param.component||'').toLowerCase();
      const fallback=props.value!==undefined?props.value:(param.parameter_default!==undefined?param.parameter_default:null);
      const isChoice=type.includes('dropdown')||type.includes('radio');
      if(type.includes('image')||/input image|source image|first frame|gambar awal|image|photo/.test(label)){imageSeen++; return imageSeen===1?fileData:null;}
      if(type.includes('file')||type.includes('audio')||type.includes('video')||type.includes('state'))return fallback??null;
      if(/negative/.test(label)) return negativePrompt;
      if(/enhance prompt|prompt rewrite|rewrite prompt/.test(label)) return false;
      if(/prompt|description/.test(label)) return prompt;
      if(/safe mode|safety filter/.test(label)) return true;
      if(/rife|super resolution|frame interpolation|ic lora detailer|detailer|pose control|auto length/.test(label)&&type.includes('checkbox')) return false;
      if(profile&&/improve texture|multi scale/.test(label)&&type.includes('checkbox')) return false;
      if(/randomize.*seed|seed.*random/.test(label)) return true;
      if(/\bseed\b/.test(label)) return clamp(chosenSeed,props);
      if(isChoice&&/fps|fluidity|frame rate|frames per second/.test(label)){
        const target=profile?16:24;
        return nearestChoice(props.choices,target,{atLeast:!profile})??fallback;
      }
      if((/duration|seconds/.test(label))&&(type.includes('slider')||type.includes('number'))) return clamp(duration,props);
      if(/jumlah frame|frame count|num frames|number of frames|total frames/.test(label)||normalizeLabel(param.parameter_name||'')==='frames') return clamp(Math.round(duration*16+1),props);
      if(/\blength\b/.test(label)&&(type.includes('slider')||type.includes('number'))) return clamp(Number(fallback)>20?Math.round(duration*24+1):duration,props);
      if(/guidance|cfg/.test(label)) return clamp(Number(fallback)>0?fallback:1,props);
      if(/steps|step/.test(label)){
        const target=profile?.steps??8;
        return isChoice?(nearestChoice(props.choices,target)??fallback):clamp(target,props);
      }
      if(/fps|fluidity|frame rate|frames per second/.test(label)){
        const target=profile?16:24;
        return clamp(Math.max(Number(fallback)||0,target),props);
      }
      if(/width/.test(label)){const target=Math.floor((profile?.width??720)/32)*32; return clamp(target,props);}
      if(/height/.test(label)){const target=Math.floor((profile?.height??1280)/32)*32; return clamp(target,props);}
      if(/video quality|\bquality\b/.test(label)&&(type.includes('slider')||type.includes('number')))return clamp(profile?4:(Number(fallback)||6),props);
      if(isChoice&&/resolution|aspect|ratio|orientation|size/.test(label)) return bestPortraitChoice(props.choices||[])??fallback;
      if(isChoice&&/preset/.test(label)){
        const values=choiceValues(props.choices||[]);
        return profile&&values.includes('Fast')?'Fast':(fallback??values[0]);
      }
      if(isChoice&&/ic lora/.test(label)){
        const values=choiceValues(props.choices||[]);
        return values.includes('none')?'none':fallback;
      }
      if(type.includes('checkbox')) return fallback!==undefined&&fallback!==null?fallback:false;
      if(isChoice){
        if(fallback!==undefined&&fallback!==null)return fallback;
        const first=(props.choices||[])[0]; return Array.isArray(first)?first[1]:first;
      }
      if(type.includes('slider')||type.includes('number')) return clamp(fallback??0,props);
      if(type.includes('textbox')) return fallback||'';
      return fallback;
    });
    return {args,dep,seed:chosenSeed};
  }
  function findVideoOutput(data,base,apiPrefix){
    let found=null;
    const visit=v=>{
      if(found||v==null)return;
      if(typeof v==='string'){if(/\.mp4($|\?)/i.test(v))found=v.startsWith('http')?v:`${base}${apiPrefix}/file=${encodeURI(v)}`; return;}
      if(Array.isArray(v)){v.forEach(visit);return;}
      if(typeof v==='object'){
        const c=v.video||v.url||v.path;
        if(typeof c==='string'&&(/\.mp4($|\?)/i.test(c)||v.video)){found=c.startsWith('http')?c:`${base}${apiPrefix}/file=${encodeURI(c)}`;return;}
        Object.values(v).forEach(visit);
      }
    };
    visit(data); return found;
  }
  function classifyError(err){
    const raw=String((err&&err.message)||err||'').toLowerCase();
    if(/guardrail|sensitive or explicit|explicit content|content.*blocked|blocked.*content|nsfw|safety filter/.test(raw))return'guardrail';
    if(/quota|runs limit|exceeded.*gpu|gpu.*exceeded|zerogpu.*(limit|quota)|daily.*limit|limit.*reached|too little gpu|signed-out visitors|sign in to hugging face|free account covers|đã hết token/.test(raw))return'quota';
    if(/no gpu|gpu.*not available/.test(raw))return'no-gpu';
    if(/401|invalid token|token.*(invalid|expired|revoked)/.test(raw))return'auth';
    if(/403|unauthorized|forbidden/.test(raw))return'forbidden';
    if(/503|sleeping|building|starting|paused|runtime/.test(raw))return'sleeping';
    if(/schema|endpoint|fn_index|404|not found/.test(raw))return'schema';
    if(/cuda out of memory|out of memory|oom|too large|payload|413|dimension/.test(raw))return'too-large';
    if(/abort|cancel|terminated/.test(raw))return'cancel';
    if(/failed to fetch|network|cors|load failed|timeout|timed out/.test(raw))return'network';
    return'other';
  }
  function friendly(err,space){
    const kind=classifyError(err); let raw=String((err&&err.message)||err||''); try{const parsed=JSON.parse(raw); raw=parsed.error||parsed.message||parsed.detail||raw;}catch{} raw=raw.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,180);
    const label=space?.label||space?.id||'Hugging Face';
    if(kind==='guardrail')return new Error(`${label} chặn nhầm nội dung. App tự thử nguồn FREE khác với lệnh an toàn hơn.`);
    if(kind==='quota'){const e=new Error(`${label}: đã hết token hôm nay (hết quota ZeroGPU).`);e.kind='quota';e.code='HF_QUOTA';return e;}
    if(kind==='no-gpu')return new Error(`${label}: đã hết token hôm nay / không có GPU trống lúc này.`);
    if(kind==='auth')return new Error('HF token sai, hết hạn hoặc đã bị thu hồi. Tạo token Read mới rồi dán lại trong app.');
    if(kind==='forbidden')return new Error(`${label} từ chối phiên này (403). App thử nguồn FREE khác; nếu token vừa tạo, kiểm tra token loại Read.`);
    if(kind==='sleeping')return new Error(`${label} đang ngủ/khởi động hoặc tạm lỗi (503).`);
    if(kind==='schema')return new Error(`${label} có thể đã đổi schema API.`);
    if(kind==='network')return new Error(`${label}: mạng/CORS/kết nối bị gián đoạn. Kiểm tra Wi-Fi/4G rồi thử lại.`);
    if(kind==='cancel')return new Error(`${label} tự hủy lượt này. App thử nguồn FREE khác.`);
    if(kind==='too-large')return new Error(`${label} từ chối kích thước/cấu hình này. App thử cấu hình nhẹ hơn hoặc nguồn FREE khác.`);
    return new Error(`${label}: ${raw||'lỗi chưa rõ'}`);
  }
  class Client{
    constructor(space,token='',fetchImpl=null){this.space=space;this.token=String(token||'').trim();this.base=spaceBaseUrl(space.id);this.fetchImpl=fetchImpl||((...a)=>fetch(...a));this.config=null;this.info=null;this.apiPrefix='/gradio_api';}
    headers(extra={}){const h={Accept:'application/json',...extra}; if(this.token)h.Authorization='Bearer '+this.token; return h;}
    async json(url,opts={}){
      const res=await this.fetchImpl(url,{credentials:'omit',...opts,headers:this.headers(opts.headers||{})});
      const text=await res.text(); let data=null; try{data=JSON.parse(text);}catch{}
      if(!res.ok)throw new Error(`HTTP ${res.status}: ${(data&&(data.error||data.detail||data.message))||text.slice(0,300)}`);
      if(data===null)throw new Error(`HTTP ${res.status}: phản hồi không phải JSON`);
      return data;
    }
    async loadSchema(signal){
      this.config=await this.json(`${this.base}/config`,{signal});
      this.apiPrefix=this.config.api_prefix||'/gradio_api';
      try{this.info=await this.json(`${this.base}${this.apiPrefix}/info`,{signal});}catch{this.info=null;}
      const dep=pickDependency(this.config,this.info,this.space.endpoint||'');
      return {apiName:dep.api_name,fnIndex:dep.id,apiPrefix:this.apiPrefix};
    }
    async upload(blob,filename,signal){
      if(!blob||!blob.size)throw new Error('Ảnh bị rỗng.');
      if(blob.size>15*1024*1024)throw new Error('Ảnh trên 15MB, hãy chọn ảnh nhỏ hơn.');
      const form=new FormData(); form.append('files',blob,filename||'huy-affiliate-9x16.jpg');
      const uploadId=Math.random().toString(16).slice(2)+Date.now().toString(16);
      let data;try{data=await this.json(`${this.base}${this.apiPrefix}/upload?upload_id=${uploadId}`,{method:'POST',body:form,signal,headers:{Accept:'application/json'}});}
      catch(e){if(signal?.aborted)throw e;await new Promise(r=>setTimeout(r,800));const form2=new FormData();form2.append('files',blob,filename||'huy-affiliate-9x16.jpg');data=await this.json(`${this.base}${this.apiPrefix}/upload?upload_id=${uploadId}r`,{method:'POST',body:form2,signal,headers:{Accept:'application/json'}});}
      const path=Array.isArray(data)?data[0]:(data.path||data[0]);
      if(!path)throw new Error('schema: Space không trả đường dẫn ảnh đã tải lên.');
      return {path,orig_name:filename||'huy-affiliate-9x16.jpg',mime_type:blob.type||'image/jpeg',meta:{_type:'gradio.FileData'}};
    }
    async cancel(sessionHash,eventId){
      try{await this.fetchImpl(`${this.base}${this.apiPrefix}/cancel`,{method:'POST',credentials:'omit',headers:this.headers({'Content-Type':'application/json'}),body:JSON.stringify({session_hash:sessionHash,event_id:eventId})});}catch{}
    }
    async runQueue(dep,args,{signal,onStatus,onStage,onJob}={}){
      const sessionHash=Math.random().toString(16).slice(2,12)+Date.now().toString(16).slice(-8);
      onStage&&onStage('queued'); onStatus&&onStatus(`Đang xếp hàng trên ${this.space.label}...`);
      const join=await this.json(`${this.base}${this.apiPrefix}/queue/join`,{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({data:args,fn_index:dep.id,event_data:null,trigger_id:null,session_hash:sessionHash})});
      const eventId=join.event_id||null; onJob&&onJob({sessionHash,eventId,cancel:()=>this.cancel(sessionHash,eventId)});
      const queueController=new AbortController();
      const onAbort=()=>queueController.abort();
      if(signal){if(signal.aborted)queueController.abort();else signal.addEventListener('abort',onAbort,{once:true});}
      const queueStarted=Date.now(); let gpuStarted=false;
      const heartbeat=setInterval(()=>{
        const sec=Math.round((Date.now()-queueStarted)/1000);
        onStatus&&onStatus(gpuStarted?`GPU đang tạo video thật... đã chờ ${sec} giây, giữ app mở.`:`Đang chờ hàng đợi ZeroGPU... đã chờ ${sec} giây.`);
        if(!gpuStarted&&sec>=360)queueController.abort(new Error('timeout chờ hàng đợi quá 6 phút'));
        if(gpuStarted&&sec>=900)queueController.abort(new Error('timeout GPU quá 15 phút'));
      },30000);
      let res;
      try{res=await this.fetchImpl(`${this.base}${this.apiPrefix}/queue/data?session_hash=${encodeURIComponent(sessionHash)}`,{credentials:'omit',signal:queueController.signal,headers:this.headers({Accept:'text/event-stream'})});}
      catch(e){clearInterval(heartbeat);if(signal)signal.removeEventListener('abort',onAbort);throw e;}
      let output=null,lastError=null;
      try{
      if(!res.ok)throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0,300)}`);
      if(!res.body||!res.body.getReader)throw new Error('Trình duyệt không hỗ trợ đọc hàng đợi trực tiếp. Hãy cập nhật iOS/Safari hoặc gửi gói sang PC.');
      const reader=res.body.getReader(), decoder=new TextDecoder(); let buf='';
      for(;;){
        const {done,value}=await reader.read(); if(done)break;
        buf+=decoder.decode(value,{stream:true}); let idx;
        while((idx=buf.indexOf('\n'))>=0){
          const line=buf.slice(0,idx).replace(/\r$/,''); buf=buf.slice(idx+1);
          if(!line.startsWith('data:'))continue;
          let msg; try{msg=JSON.parse(line.slice(5).trim());}catch{continue;}
          if(msg.msg==='estimation'){
            const rank=msg.rank!=null?` vị trí ${msg.rank}`:'';
            const eta=msg.rank_eta!=null?`, ước tính chờ ${Math.ceil(msg.rank_eta)} giây`:'';
            onStatus&&onStatus(`Đang chờ ZeroGPU${rank}${eta}...`);
          }else if(msg.msg==='process_starts'){gpuStarted=true;onStage&&onStage('gpu');onStatus&&onStatus('GPU đang tạo video thật, giữ app mở và đừng khóa màn hình...');}
          else if(msg.msg==='progress')onStatus&&onStatus('Đang tạo chuyển động thật...');
          else if(msg.msg==='process_completed'){
            if(msg.success===false)lastError=new Error(JSON.stringify(msg.output||msg).slice(0,600));
            else output=(msg.output&&msg.output.data)||msg.output;
          }else if(msg.msg==='unexpected_error')lastError=new Error(msg.message||JSON.stringify(msg).slice(0,600));
        }
      }
      }finally{clearInterval(heartbeat); if(signal)signal.removeEventListener('abort',onAbort);}
      if(lastError)throw lastError;
      if(!output)throw new Error('Space đóng kết nối nhưng không trả video. Thử lại hoặc đổi nguồn FREE.');
      return output;
    }
    async generate({imageBlob,filename,prompt,negativePrompt,duration=5,signal,onStatus,onStage,onJob,profile=null}){
      try{
        if(!this.config)await this.loadSchema(signal);
        onStatus&&onStatus(`Đang tải ảnh 9:16 lên ${this.space.label}...`);
        const fileData=await this.upload(imageBlob,filename,signal);
        const {args,dep}=buildArgs({config:this.config,info:this.info,fileData,prompt,negativePrompt,duration,profile,space:this.space});
        const output=await this.runQueue(dep,args,{signal,onStatus,onStage,onJob});
        const outputText=JSON.stringify(output||'');
        if(/quota|runs limit|too little gpu|signed-out visitors|sign in to hugging face|free account covers/i.test(outputText))throw new Error('quota: ZeroGPU quota exceeded / signed-out visitors get too little GPU time');
        const videoUrl=findVideoOutput(output,this.base,this.apiPrefix);
        if(!videoUrl)throw new Error('schema: Space trả kết quả nhưng không tìm thấy MP4.');
        onStatus&&onStatus('Đang tải video về iPhone...');
        const blob=await this.download(videoUrl,signal);
        return {blob,videoUrl,space:this.space};
      }catch(e){
        if(signal&&signal.aborted)throw new Error('Đã hủy tạo video.');
        throw friendly(e,this.space);
      }
    }
    async download(url,signal){
      const parsed=new URL(url),host=parsed.hostname.toLowerCase();
      if(parsed.protocol!=='https:'||!(host.endsWith('.hf.space')||host==='huggingface.co'||host.endsWith('.huggingface.co')))throw new Error('Space trả file từ máy chủ lạ nên app không tải.');
      let last=null;
      for(let i=0;i<5;i++){
        try{
          const res=await this.fetchImpl(url,{credentials:'omit',signal,headers:this.headers({Accept:'video/mp4,*/*'})});
          if(res.ok){const blob=await res.blob(); if(blob.size>1000)return blob; last=new Error('File video tải về quá nhỏ.');}
          else{last=new Error(`HTTP ${res.status} khi tải video`); if(![403,404,503].includes(res.status))break;}
        }catch(e){last=e; if(signal&&signal.aborted)throw e;}
        await new Promise(r=>setTimeout(r,1500));
      }
      throw last||new Error('Không tải được video từ Space.');
    }
  }
  async function validateToken(token,fetchImpl=null){
    const clean=String(token||'').trim();
    if(!clean)return{status:'missing',valid:false,detail:'Chưa dán HF token; app dùng quota ẩn danh nhỏ hơn.'};
    if(!/^hf_[A-Za-z0-9]{8,}$/.test(clean))return{status:'malformed',valid:false,detail:'Token không đúng dạng hf_... Kiểm tra copy thiếu/thừa ký tự.'};
    const doFetch=fetchImpl||((...a)=>fetch(...a));
    try{
      const res=await doFetch('https://huggingface.co/api/whoami-v2',{credentials:'omit',headers:{Authorization:'Bearer '+clean,Accept:'application/json'}});
      const text=await res.text(); let data=null;try{data=JSON.parse(text);}catch{}
      if(res.ok)return{status:'valid',valid:true,account:data&&(data.name||data.fullname),detail:'Token Read hợp lệ.'};
      if(res.status===401)return{status:'invalid',valid:false,detail:'Token sai/hết hạn/đã bị thu hồi.'};
      if(res.status===403)return{status:'forbidden',valid:false,detail:'Token có thể thiếu quyền hoặc tài khoản bị giới hạn. Hãy tạo token classic loại Read.'};
      return{status:'unknown',valid:false,detail:`Chưa xác thực được token: HTTP ${res.status}.`};
    }catch{return{status:'network',valid:false,detail:'Không nối được Hugging Face để kiểm tra token.'};}
  }
  function quotaCircuitError(tokenState='unchecked',count=3){
    let message;
    if(tokenState==='missing')message='Chưa lưu HF token và quota ẩn danh hôm nay đã hết. Mở mục “HF token FREE” → dán token Read → bấm Lưu token (app tự kiểm tra), rồi tạo lại. Hoặc dùng bước 3 Meta AI ở trên / chờ quota reset.';
    else if(tokenState==='valid')message='Token HF hợp lệ nhưng quota ZeroGPU của tài khoản hôm nay đã hết. App đã dừng sớm, không thử hết các nguồn. Bấm “Tạo bằng Meta AI” hoặc chờ quota reset rồi tạo lại.';
    else if(tokenState==='invalid'||tokenState==='forbidden'||tokenState==='malformed')message='HF token chưa dùng được và các nguồn FREE đều báo hết quota. Mở mục “HF token FREE” → kiểm tra/tạo token Read mới → bấm Lưu token. Hoặc dùng bước 3 Meta AI ở trên / chờ quota reset.';
    else message='Các nguồn FREE cùng báo hết quota ZeroGPU. Token đã lưu nhưng chưa được xác nhận trong lần mở app này: mở mục “HF token FREE” → bấm “Kiểm tra kết nối”. Nếu báo hợp lệ mà vẫn hết quota thì chờ quota reset hoặc dùng bước 3 Meta AI ở trên.';
    const e=new Error(message);e.kind='quota';e.code='HF_QUOTA_CIRCUIT';e.quotaCount=count;e.tokenState=tokenState;e.showToast=false;return e;
  }
  async function generateWithFailover({imageBlob,filename,prompt,negativePrompt,duration=5,token='',tokenState='',spaceId='auto',signal,onStatus,onJob,stopAfterGpuError=false,fetchImpl=null,clientFactory=null,quotaLimit=3}){
    const chain=spaceId==='auto'?SPACES:[...SPACES.filter(s=>s.id===spaceId),...SPACES.filter(s=>s.id!==spaceId)];
    const effectiveTokenState=tokenState||(String(token||'').trim()?'unchecked':'missing');
    let last=null,quotaCount=0;
    for(let i=0;i<chain.length;i++){
      const space=chain[i]; let stage='pre-gpu';
      try{
        onStatus&&onStatus(`Đang thử nguồn FREE ${i+1}/${chain.length}: ${space.label}`);
        const client=clientFactory?clientFactory(space,token,fetchImpl):new Client(space,token,fetchImpl);
        try{return await client.generate({imageBlob,filename,prompt,negativePrompt,duration,signal,onStatus,onJob,onStage:s=>{stage=s;}});}
        catch(e1){
          const k1=classifyError(e1);
          if(signal?.aborted||stage==='gpu'||!['schema','network','too-large','other'].includes(k1))throw e1;
          onStatus&&onStatus(`${space.label} chưa nhận cấu hình thường, app thử lại nhẹ hơn (ít steps, khung nhỏ hơn)...`);
          stage='pre-gpu';
          return await client.generate({imageBlob,filename,prompt,negativePrompt,duration:Math.min(duration,3.5),signal,onStatus,onJob,profile:{steps:4,width:480,height:832},onStage:s=>{stage=s;}});
        }
      }catch(e){
        last=e; const kind=e.kind||classifyError(e);
        if(signal&&signal.aborted)throw e;
        if(kind==='auth')throw e;
        if(kind==='quota'){
          quotaCount++;
          if(quotaCount>=Math.max(1,quotaLimit))throw quotaCircuitError(effectiveTokenState,quotaCount);
          onStatus&&onStatus(`Nguồn ${i+1} báo hết quota ZeroGPU (${quotaCount}/${quotaLimit} nguồn xác nhận). App thử nguồn khác để chắc chắn không phải lỗi riêng của một Space...`);
          continue;
        }
        onStatus&&onStatus(e.message+(i<chain.length-1?' Đang tự chuyển nguồn FREE khác, không mất tiến độ...':''));
      }
    }
    throw last||new Error('Tất cả nguồn FREE đều chưa tạo được video. Thử lại sau hoặc gửi gói sang PC.');
  }
  return {SPACES,spaceBaseUrl,pickDependency,bestPortraitChoice,buildArgs,findVideoOutput,classifyError,friendly,quotaCircuitError,Client,validateToken,generateWithFailover};
});
