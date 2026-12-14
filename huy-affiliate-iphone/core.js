'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.HACore = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const TEMPLATES = [
    { id:'mirror', icon:'🪞', label:'Cầm điện thoại trước gương', command:'Nhân vật cầm điện thoại chụp trước gương, điện thoại để lệch một bên không che mặt và sản phẩm, xoay nhẹ, chỉnh trang phục, cười nhìn vào gương, khoe rõ sản phẩm', action:'mirror selfie in front of a full-length mirror, holding a smartphone off to one side without covering the face or product, gently turning, adjusting the outfit, smiling into the mirror and clearly showing the product' },
    { id:'trend', icon:'🔥', label:'Nhảy trend nhẹ', command:'Nhân vật nhảy trend TikTok nhẹ theo nhịp, nhún vai, bước ngang, chỉ vào sản phẩm, cười tươi, giữ sản phẩm rõ trong khung hình', action:'doing a light, simple TikTok trend dance to the beat, shoulder groove, side step, pointing at the product, smiling brightly and keeping the product clearly visible' },
    { id:'spin', icon:'🌀', label:'Xoay khoe đồ', command:'Nhân vật xoay người nhẹ một vòng để khoe form trang phục và sản phẩm, tóc chuyển động tự nhiên, dừng lại cười nhìn camera', action:'slowly turning around once to show the outfit silhouette and product, hair moving naturally, then stopping and smiling at the camera' },
    { id:'walk', icon:'🚶', label:'Bước đi thời trang', command:'Nhân vật bước đi thời trang về phía camera, dáng tự tin, trang phục chuyển động tự nhiên, sản phẩm luôn rõ nét', action:'walking confidently toward the camera like a fashion model, outfit moving naturally, product remaining sharp and clearly visible' },
    { id:'hold', icon:'🛍️', label:'Cầm sản phẩm giới thiệu', command:'Nhân vật cầm sản phẩm cạnh mặt, đưa gần camera một chút, chỉ vào sản phẩm, gật đầu cười và giới thiệu tự nhiên', action:'holding the product beside the face, bringing it slightly closer to the camera, pointing at it, nodding and smiling while presenting it naturally' },
    { id:'hair', icon:'💇', label:'Vuốt tóc khoe sản phẩm', command:'Nhân vật vuốt tóc bóng mượt, hất tóc nhẹ, cầm sản phẩm cạnh mặt, cười tự tin nhìn camera', action:'running fingers through smooth shiny hair, gently flipping the hair, holding the product beside the face and smiling confidently at the camera' }
  ];

  const PHRASES = [
    [/cam dien thoai.*truoc guong|chup guong|mirror selfie/, 'mirror selfie in front of a full-length mirror, holding a smartphone off to one side without covering the face or product'],
    [/khong che mat/, 'the phone must not cover the face'],
    [/khong che san pham/, 'the phone must not cover the product'],
    [/nhay trend|nhay tiktok|nhay theo nhac/, 'doing a light, simple TikTok trend dance to the beat'],
    [/nhun vai/, 'gentle shoulder groove'],
    [/buoc ngang/, 'small side steps'],
    [/xoay.*mot vong|xoay nguoi|xoay nhe/, 'slowly turning around once with natural body movement'],
    [/buoc di|di ve phia camera|catwalk/, 'walking confidently toward the camera like a fashion model'],
    [/cam san pham|dua san pham/, 'holding the exact product clearly toward the camera'],
    [/chi vao san pham|chi san pham/, 'pointing at the product'],
    [/vuot toc/, 'running fingers through smooth hair'],
    [/hat toc/, 'gently flipping the hair'],
    [/chinh trang phuc|chinh ao|chinh do/, 'gently adjusting the outfit'],
    [/cuoi|mim cuoi/, 'smiling naturally'],
    [/nhay mat| nháy mat/, 'playfully winking once'],
    [/gat dau/, 'nodding naturally'],
    [/vay tay/, 'waving naturally'],
    [/nhin camera|nhin vao camera/, 'looking at the camera'],
    [/nhin vao guong|nhin guong/, 'looking into the mirror'],
    [/can mat|gan mat/, 'beside the face'],
    [/can canh|can san pham|zoom san pham/, 'ending with a brief close-up of the exact product'],
    [/mo hop|unbox/, 'opening the product box naturally'],
    [/dung thu|su dung san pham|thoa|xit/, 'demonstrating the product naturally without exaggerated effects'],
    [/toan than/, 'full-body framing'],
    [/nua nguoi|ban than/, 'half-body framing'],
    [/phong ngu/, 'in a bright tidy bedroom'],
    [/phong khach/, 'in a bright modern living room'],
    [/quan ca phe|cafe/, 'in a bright modern cafe'],
    [/ngoai duong|duong pho/, 'on a bright clean city street'],
    [/studio/, 'in a clean bright studio'],
    [/tet|nam moi/, 'with subtle elegant Vietnamese Tet decorations in the background'],
    [/goc may tinh|setup|ban lam viec/, 'beside a tidy computer desk setup'],
    [/cham|tu tu/, 'slow graceful movement'],
    [/nhanh|soi dong|nang dong/, 'energetic but controlled movement'],
    [/tu tin/, 'confident posture and expression'],
    [/de thuong/, 'cute friendly expression'],
    [/sang trong|cao cap/, 'elegant premium mood'],
    [/tu nhien/, 'natural realistic movement'],
    [/giu nguyen mat|khong doi mat/, 'keep the exact same face and identity'],
    [/giu nguyen san pham|khong doi san pham/, 'keep the exact same product design, color and details'],
    [/giu nguyen trang phuc|khong doi do/, 'keep the exact same outfit design, color and pattern']
  ];

  const WORDS = {
    'nhan vat':'the person','co gai':'the adult woman','chang trai':'the adult man','nguoi mau':'the model',
    'mac':'wearing','ao dai':'a Vietnamese ao dai','ao':'the top','vay':'the skirt or dress','dam':'the dress','quan':'the pants',
    'giay':'the shoes','tui':'the bag','dien thoai':'a smartphone','guong':'a mirror','san pham':'the product',
    'dung':'standing','ngoi':'sitting','di':'walking','chay':'running','nhay':'dancing','xoay':'turning','cuoi':'smiling',
    'cam':'holding','chi':'pointing','vuot':'stroking','hat':'flipping','chinh':'adjusting','khoe':'showing',
    'dep':'elegant','xinh':'elegant','sang':'bright','net':'sharp','ro':'clear','nhe':'gently','cham':'slowly'
  };

  function stripAccents(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
  }
  function cleanText(s, max=1200) {
    return String(s || '').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
  }
  function sanitizeAction(text) {
    return String(text||'')
      .replace(/\b(sexy|sensual|seductive|revealing|hot girl|hot boy|young girl|young boy|teen|schoolgirl|bikini|lingerie|nude|naked|explicit)\b/gi,'elegant')
      .replace(/\b(bodycon|tight dress|mini skirt|crop top)\b/gi,'modest outfit')
      .replace(/\s+/g,' ').trim();
  }
  function translateCommand(command) {
    const original = cleanText(command, 800);
    const plain = stripAccents(original);
    const clauses = [];
    for (const [re, en] of PHRASES) if (re.test(plain) && !clauses.includes(en)) clauses.push(en);
    if (!clauses.length) {
      let fallback = plain;
      const keys = Object.keys(WORDS).sort((a,b)=>b.length-a.length);
      for (const k of keys) fallback = fallback.replace(new RegExp('\\b'+k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','g'), WORDS[k]);
      fallback = fallback.replace(/\b(la|va|voi|cho|de|roi|mot|cac|nhung|that|rat|hay|di|nhe|nha|a|o|trong|tren|duoi|khi|luc)\b/g,' ').replace(/\s+/g,' ').trim();
      if (fallback) clauses.push(fallback);
    }
    return sanitizeAction(clauses.join(', '));
  }
  function detectLanguage(command='') {
    const text=cleanText(command,800), plain=stripAccents(text);
    if(/[à-ỹđ]/i.test(text)) return 'vi';
    const vi=(plain.match(/\b(nhan vat|co gai|chang trai|nguoi mau|mac|cam|dien thoai|truoc guong|xoay|cuoi|san pham|trang phuc|nhay|buoc|vuot toc|khoe|giu nguyen|khong|va|roi|nhe|dep)\b/g)||[]).length;
    const en=(plain.match(/\b(the|a|an|woman|man|model|person|wearing|holding|phone|mirror|turn|turning|smile|smiling|product|outfit|dance|dancing|walk|walking|show|showing|keep|same|look|looking|camera|gently|slowly)\b/g)||[]).length;
    return vi>en?'vi':'en';
  }
  function buildPrompt({command='', templateId='', productName=''}={}) {
    const template = TEMPLATES.find(t=>t.id===templateId);
    const action = sanitizeAction(cleanText(command) ? (detectLanguage(command)==='en' ? cleanText(command,800) : translateCommand(command)) : (template ? template.action : 'presenting the product naturally with gentle continuous movement'));
    const product = cleanText(productName,160);
    return [
      'Photorealistic vertical 9:16 family-friendly fashion advertisement video, adult person over 25 years old, modest fully clothed outfit, tasteful and non-sensual presentation, shot on a real camera, sharp detailed, high resolution, natural skin texture, realistic lighting and shadows.',
      'Use the uploaded image as the exact first frame. Keep the same person, face, hairstyle, body proportions, outfit and background identity throughout.',
      product ? `The featured product is: ${product}. Keep its exact shape, color, pattern, material and visible details unchanged; do not redesign or replace it.` : 'Keep the exact product, outfit, colors, patterns and visible details unchanged; do not redesign or replace anything.',
      `Action: ${action}.`,
      'Continuous natural motion from start to end, never frozen, realistic hands with five fingers, natural hair and fabric movement, product clearly visible and in focus.',
      'No text, no captions, no logo, no watermark, no brand marks added, no collage, no slideshow.'
    ].join(' ');
  }
  const NEGATIVE_PROMPT = 'static image, slideshow, frozen pose, deformed face, distorted eyes, asymmetric face, plastic skin, cartoon, CGI look, deformed hands, extra fingers, missing fingers, fused fingers, morphing clothes, changing outfit, changing product, distorted product, unreadable logo, text, captions, watermark, blurry, low resolution, noisy, flickering, duplicated person, distorted mirror reflection';

  function cleanDetails(details) {
    const junk = /(tim kiem|freeship|voucher|gio hang|giao hang|ma san pham|danh gia|da ban|them vao|mua ngay|flash sale|shopee|tiktok shop|http|www\.|₫|vnd)/i;
    return String(details || '').split(/[\n\r.;•|]+/).map(x=>cleanText(x,180)).filter(x=>{
      if (x.length < 8) return false;
      const plain = stripAccents(x);
      if (junk.test(plain)) return false;
      if (/(%{2,}|simply|dau an|ssee|q dau|\^|<<|>>|£)/.test(plain)) return false;
      const letters = (x.match(/[A-Za-zÀ-ỹ]/g)||[]).length;
      const symbols = (x.match(/[^A-Za-zÀ-ỹ0-9\s,()/-]/g)||[]).length;
      return letters / Math.max(1,x.length) > 0.45 && symbols / Math.max(1,x.length) < 0.12;
    }).slice(0,4);
  }
  function detectCategory(name='', details='', command='') {
    const s = stripAccents(`${name} ${details} ${command}`);
    if (/(ao dai|dam|vay|set nu|chan vay|ao kieu)/.test(s)) return 'fashion-women';
    if (/(polo|so mi nam|ao thun nam|quan jean nam|thoi trang nam)/.test(s)) return 'fashion-men';
    if (/(dau goi|sua tam|sua rua mat|son duong|lan khu mui|cham soc|my pham|kem|serum)/.test(s)) return 'personal-care';
    if (/(ban phim|chuot|man hinh|den led|setup|goc may tinh|tai nghe|loa)/.test(s)) return 'pc-setup';
    if (/(nuoc giat|tay rua|nha bep|gia dung|hop dung|may xay|noi|chao)/.test(s)) return 'home';
    if (/(qua tet|hop qua|gio qua|tet)/.test(s)) return 'tet-gift';
    if (/(ao|quan|giay|tui|thoi trang)/.test(s)) return 'fashion';
    return 'other';
  }
  function formatPrice(price) {
    const raw = cleanText(price,80);
    if (!raw) return '';
    const n = Number(raw.replace(/[^\d]/g,''));
    if (n >= 1000) return n.toLocaleString('vi-VN') + 'đ';
    return raw;
  }
  function shortName(name) {
    const s = cleanText(name,140).replace(/\[[^\]]*\]/g,'').trim();
    return s.length > 72 ? s.slice(0,69).trim() + '…' : s;
  }
  function generateContent(input={}) {
    const name = shortName(input.productName || 'Sản phẩm này');
    const price = formatPrice(input.price);
    const category = input.category && input.category !== 'auto' ? input.category : detectCategory(name, input.details, input.command);
    const details = cleanDetails(input.details);
    const byCat = {
      'fashion-women': {pain:'Mặc đi chơi hay chúc Tết mà vẫn muốn gọn gàng, nổi bật?', benefit:'form và màu lên hình rõ, dễ phối cho dịp Tết', tags:['#aodai','#thoitrangnu','#tet2027','#phoidotet']},
      'fashion-men': {pain:'Muốn mặc gọn gàng, lịch sự mà không cần phối cầu kỳ?', benefit:'form dễ mặc, nhìn sạch và nam tính', tags:['#thoitrangnam','#phoidonam','#tet2027']},
      'fashion': {pain:'Đang tìm một món dễ mặc, dễ phối cho mùa Tết?', benefit:'thiết kế gọn, lên hình rõ form và màu', tags:['#thoitrang','#phoido','#tet2027']},
      'personal-care': {pain:'Muốn chăm sóc bản thân gọn nhẹ mỗi ngày?', benefit:'dễ đưa vào routine hằng ngày, tiện mang theo', tags:['#chamsoccanhan','#reviewthat','#tiktokshop']},
      'home': {pain:'Nhà cửa bừa bộn mà dọn hoài vẫn chưa gọn?', benefit:'thiết kế tiện dụng cho sinh hoạt hằng ngày', tags:['#dogiadung','#meonhacua','#tienich']},
      'pc-setup': {pain:'Góc máy tính nhìn chưa gọn và chưa có điểm nhấn?', benefit:'hợp setup bàn làm việc, lên hình đẹp và tiện dùng', tags:['#setuppc','#gocmaytinh','#phukienpc']},
      'tet-gift': {pain:'Chưa biết chọn quà Tết sao cho lịch sự mà không quá tốn kém?', benefit:'hình thức chỉn chu, hợp biếu tặng dịp Tết', tags:['#quatet','#tet2027','#goiyquatang']},
      'other': {pain:'Món này đang được nhiều người để ý, xem có hợp với bạn không?', benefit:'thiết kế thực tế, dễ dùng trong đời sống hằng ngày', tags:['#reviewthat','#tiktokshop','#sanphamtienich']}
    };
    const c = byCat[category] || byCat.other;
    const highlight = details.length ? details.slice(0,2).join(', ') : c.benefit;
    const hooks = [
      c.pain,
      `${name} nhìn vậy thôi mà lên hình cuốn lắm nè!`,
      price ? `Chỉ ${price} cho ${name}, đáng xem thử không?` : `${name} có gì mà nhiều người đang xem vậy?`
    ];
    const scriptParts = [hooks[0], `Đây là ${name}.`, `Điểm mình thấy ổn là ${highlight}.`];
    if (price) scriptParts.push(`Giá đang khoảng ${price}, bạn bấm giỏ hàng để xem giá và ưu đãi hiện tại.`);
    else scriptParts.push('Bạn bấm giỏ hàng để xem giá, màu và thông tin chi tiết hiện tại.');
    scriptParts.push('Thấy hợp thì chốt sớm kẻo hết mẫu đẹp nha!');
    const script = scriptParts.join(' ');
    const cta = price ? `Bấm giỏ hàng xem ${name} — khoảng ${price}` : 'Bấm giỏ hàng xem chi tiết và giá hiện tại';
    const hashtags = [...new Set([...c.tags,'#affiliate','#muasamthongminh'])].join(' ');
    const caption = `${hooks[1]}\n${name}${price ? ` — khoảng ${price}` : ''}. ${highlight}. Bấm giỏ hàng để xem chi tiết nha!\nNhân vật minh họa bằng AI · Tiếp thị liên kết\n${hashtags}`;
    return {category, hooks, highlight, script, cta, caption, hashtags};
  }

  // ZIP không nén (store) đủ cho gói đăng bài, chạy offline trên iPhone.
  const CRC_TABLE = (()=>{ const t=[]; for(let n=0;n<256;n++){let c=n; for(let k=0;k<8;k++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1); t[n]=c>>>0;} return t; })();
  function crc32(bytes){ let c=0xffffffff; for(let i=0;i<bytes.length;i++) c=CRC_TABLE[(c^bytes[i])&0xff]^(c>>>8); return (c^0xffffffff)>>>0; }
  function dosDateTime(d=new Date()){
    const date=((Math.max(1980,d.getFullYear())-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
    const time=(d.getHours()<<11)|(d.getMinutes()<<5)|Math.floor(d.getSeconds()/2);
    return {date,time};
  }
  async function makeZip(files){
    const enc=new TextEncoder(); const chunks=[]; const central=[]; let offset=0; const {date,time}=dosDateTime();
    for(const f of files){
      const nameBytes=enc.encode(f.name.replace(/^\/+/,'')); let data;
      if(f.data instanceof Blob) data=new Uint8Array(await f.data.arrayBuffer());
      else if(f.data instanceof Uint8Array) data=f.data;
      else data=enc.encode(String(f.data ?? ''));
      const crc=crc32(data); const local=new DataView(new ArrayBuffer(30));
      local.setUint32(0,0x04034b50,true); local.setUint16(4,20,true); local.setUint16(6,0x0800,true);
      local.setUint16(8,0,true); local.setUint16(10,time,true); local.setUint16(12,date,true);
      local.setUint32(14,crc,true); local.setUint32(18,data.length,true); local.setUint32(22,data.length,true);
      local.setUint16(26,nameBytes.length,true); local.setUint16(28,0,true);
      chunks.push(new Uint8Array(local.buffer),nameBytes,data);
      const cen=new DataView(new ArrayBuffer(46));
      cen.setUint32(0,0x02014b50,true); cen.setUint16(4,20,true); cen.setUint16(6,20,true); cen.setUint16(8,0x0800,true);
      cen.setUint16(10,0,true); cen.setUint16(12,time,true); cen.setUint16(14,date,true); cen.setUint32(16,crc,true);
      cen.setUint32(20,data.length,true); cen.setUint32(24,data.length,true); cen.setUint16(28,nameBytes.length,true);
      cen.setUint32(42,offset,true); central.push(new Uint8Array(cen.buffer),nameBytes);
      offset += 30+nameBytes.length+data.length;
    }
    const centralSize=central.reduce((a,b)=>a+b.length,0); const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true); end.setUint16(8,files.length,true); end.setUint16(10,files.length,true);
    end.setUint32(12,centralSize,true); end.setUint32(16,offset,true);
    return new Blob([...chunks,...central,new Uint8Array(end.buffer)],{type:'application/zip'});
  }
  function safeFileName(s, fallback='huy-affiliate'){
    const out=stripAccents(s).replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70);
    return out || fallback;
  }
  return {TEMPLATES, NEGATIVE_PROMPT, stripAccents, cleanText, sanitizeAction, detectLanguage, translateCommand, buildPrompt, cleanDetails, detectCategory, formatPrice, generateContent, crc32, makeZip, safeFileName};
});
