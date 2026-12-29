import { esc } from "./html.js";
import { BLOCKS, getBlockDef, resolveProps } from "./registry.js";
import { themeCss } from "./theme.js";
import type { Block, RenderContext, SiteTheme } from "./types.js";

/**
 * Базовые стили сайта. Все селекторы ограничены классом .sb-site, поэтому на холсте
 * редактора они не влияют на интерфейс самой платформы.
 * container: sbsite — блоки подстраиваются под ширину контейнера (а не окна браузера),
 * благодаря этому переключатель «компьютер / планшет / смартфон» в редакторе показывает
 * ровно ту же раскладку, что будет на реальном устройстве (UC-5).
 */
export const BASE_CSS = `
.sb-site{container:sbsite/inline-size;font-family:var(--sb-font);color:var(--sb-text);background:var(--sb-bg);line-height:1.5;-webkit-font-smoothing:antialiased;font-size:16px}
.sb-site *,.sb-site *::before,.sb-site *::after{box-sizing:border-box}
.sb-site h1,.sb-site h2,.sb-site h3,.sb-site p,.sb-site figure,.sb-site blockquote{margin:0}
.sb-site img{max-width:100%}
.sb-site a{color:var(--sb-primary)}
.sb-site .sb-wrap{max-width:1140px;margin:0 auto;padding:0 24px}
.sb-site .sb-h2{font-size:clamp(26px,3.5vw,38px);line-height:1.2;margin-bottom:32px}
.sb-site .sb-btn{display:inline-block;padding:14px 28px;border-radius:var(--sb-radius);font:inherit;font-weight:600;text-decoration:none;border:0;cursor:pointer}
.sb-site .sb-btn-primary{background:var(--sb-primary);color:#fff}
.sb-block-override{color:inherit}
.sb-block-override h1,.sb-block-override h2,.sb-block-override h3,.sb-block-override h4,.sb-block-override p,.sb-block-override span,.sb-block-override .sb-hero.is-dark,.sb-block-override .sb-hero h1,.sb-block-override .sb-hero p{color:inherit !important}
@container sbsite (max-width:767px){.sb-site .sb-wrap{padding:0 16px}.sb-site .sb-hide-mobile{display:none!important}}
@container sbsite (min-width:768px){.sb-site .sb-hide-desktop{display:none!important}}

/* Универсальная корзина покупок (Cart Drawer, Floating Button, Toast) */
.sb-cart-drawer-overlay{
  position:fixed;inset:0;background:rgba(15,23,42,.6);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
  z-index:99999;display:none;opacity:0;transition:opacity .25s ease;
}
.sb-cart-drawer-overlay.sb-open{display:block !important;opacity:1}
.sb-cart-drawer{
  position:fixed;top:0;right:0;bottom:0;width:min(440px,100vw);background:#ffffff;
  box-shadow:-12px 0 40px rgba(0,0,0,.15);z-index:100000;display:flex;flex-direction:column;
  transform:translateX(100%);transition:transform .28s cubic-bezier(.16,1,.3,1);color:#0f172a;
}
.sb-cart-drawer-overlay.sb-open .sb-cart-drawer{transform:translateX(0)}
.sb-cart-drawer-head{
  display:flex;align-items:center;justify-content:space-between;padding:22px 26px;
  border-bottom:1px solid rgba(0,0,0,.08);background:#fff;
}
.sb-cart-main-title{margin:0;font-size:20px;font-weight:700;letter-spacing:-0.01em;color:#0f172a}
.sb-cart-drawer-close{
  border:0;background:none;font-size:22px;cursor:pointer;color:#0f172a;line-height:1;padding:4px;
  transition:opacity .15s ease;
}
.sb-cart-drawer-close:hover{opacity:.6}
.sb-cart-drawer-body{flex:1;overflow-y:auto;padding:16px 26px}
.sb-cart-empty{text-align:center;padding:60px 16px;color:#64748b}
.sb-cart-empty-icon{font-size:44px;margin-bottom:12px}
.sb-cart-empty h4{margin:0 0 6px;font-size:17px;color:#0f172a}
.sb-cart-empty p{margin:0;font-size:14px}
.sb-cart-item-row{
  display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid rgba(0,0,0,.06);
}
.sb-cart-item-img{width:56px;height:56px;border-radius:4px;object-fit:cover;flex-shrink:0;background:#f5f5f5}
.sb-cart-item-info{flex:1;min-width:0}
.sb-cart-item-name{font-weight:600;font-size:14.5px;color:#0f172a;margin:0;line-height:1.3}
.sb-cart-stepper{
  display:inline-flex;align-items:center;gap:6px;user-select:none;
}
.sb-cart-step-btn{border:0;background:none;font-size:18px;cursor:pointer;color:#0f172a;line-height:1;padding:0 2px;transition:opacity .15s}
.sb-cart-step-btn:hover{opacity:.6}
.sb-cart-step-val{font-size:14px;font-weight:600;min-width:18px;text-align:center;color:#0f172a}
.sb-cart-item-price{font-size:14.5px;color:#0f172a;font-weight:600;white-space:nowrap}
.sb-cart-item-del{border:0;background:none;color:#94a3b8;cursor:pointer;font-size:16px;line-height:1;padding:4px;transition:color .15s}
.sb-cart-item-del:hover{color:#ef4444}
.sb-cart-drawer-foot{padding:20px 26px;border-top:1px solid rgba(0,0,0,.08);background:#fff}
.sb-cart-summary{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
.sb-cart-sum-lbl{font-size:15px;font-weight:600;color:#0f172a}
.sb-cart-sum-val{font-size:18px;font-weight:700;color:#0f172a}
.sb-cart-checkout-fields{margin-bottom:14px;animation:sb-fade-in .2s ease-out}
@keyframes sb-fade-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}
.sb-cart-fields{display:grid;gap:8px;margin-bottom:12px}
.sb-cart-inp{
  width:100%;padding:10px 12px;border:1px solid rgba(0,0,0,.15);border-radius:4px;font:inherit;font-size:14px;
  background:#fff;color:#0f172a;box-sizing:border-box;
}
.sb-cart-inp:focus{outline:none;border-color:#0f172a}
.sb-cart-checkout-btn{
  width:100%;padding:14px 20px;border:0;border-radius:2px;background:#000;color:#fff;
  font:inherit;font-weight:600;font-size:15px;cursor:pointer;display:flex;justify-content:center;
  align-items:center;gap:8px;box-shadow:none;transition:background .15s ease;
}
.sb-cart-checkout-btn:hover{background:#262626}
.sb-cart-safe-note{text-align:center;font-size:12px;color:#64748b;margin-top:10px}

/* Плавающая кнопка корзины */
.sb-cart-float{
  position:fixed;bottom:24px;right:24px;z-index:9990;
}
.sb-cart-float-btn{
  display:flex;align-items:center;gap:10px;padding:12px 20px;border-radius:999px;border:0;
  background:#000;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer;
  font:inherit;font-weight:600;font-size:14.5px;transition:all .2s ease;
}
.sb-cart-float-btn:hover{transform:translateY(-2px);background:#222}
.sb-cart-float-count{
  background:rgba(255,255,255,.2);padding:2px 8px;border-radius:999px;font-size:12px;
}

/* Всплывающий тост о добавлении */
.sb-cart-toast{
  position:fixed;top:20px;right:20px;background:#0f172a;color:#fff;padding:12px 20px;border-radius:6px;
  font-weight:600;font-size:14px;box-shadow:0 10px 25px rgba(0,0,0,.25);z-index:100010;
  display:none;animation:sb-toast-in .2s ease-out;
}
@keyframes sb-toast-in{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}

/* Выбор способа доставки и промокод в корзине */
.sb-cart-deliv-group{margin-bottom:12px}
.sb-cart-deliv-title{font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px}
.sb-cart-deliv-options{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.sb-cart-deliv-lbl{
  display:flex;align-items:center;justify-content:center;gap:6px;padding:8px 10px;
  border:1px solid rgba(0,0,0,.15);border-radius:4px;font-size:13px;font-weight:600;
  cursor:pointer;background:#fff;transition:all .15s ease;user-select:none;
}
.sb-cart-deliv-lbl input{display:none}
.sb-cart-deliv-lbl.sb-active{border-color:#000;background:#000;color:#fff}

.sb-cart-promo-box{margin-bottom:12px;background:rgba(0,0,0,.03);padding:8px 10px;border-radius:4px}
.sb-cart-promo-row{display:flex;gap:6px}
.sb-cart-promo-inp{
  flex:1;padding:7px 9px;border:1px solid rgba(0,0,0,.15);border-radius:3px;font:inherit;font-size:13px;
  text-transform:uppercase;background:#fff;
}
.sb-cart-promo-btn{
  padding:7px 12px;background:#000;color:#fff;border:0;border-radius:3px;font:inherit;font-size:12px;
  font-weight:600;cursor:pointer;transition:background .15s ease;
}
.sb-cart-promo-btn:hover{background:#333}
.sb-cart-promo-msg{font-size:12px;font-weight:600;margin-top:6px;color:#10b981}
.sb-cart-promo-msg.sb-err{color:#ef4444}
.sb-cart-discount-row{display:flex;justify-content:space-between;font-size:13px;color:#10b981;font-weight:600;margin-bottom:8px}

/* Всплывающее модальное окно товара (Product Quick View Modal) */
.sb-product-modal-overlay{
  position:fixed;inset:0;background:rgba(15,23,42,.65);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
  z-index:100020;display:none;opacity:0;transition:opacity .2s ease;place-items:center;padding:16px;box-sizing:border-box;
}
.sb-product-modal-overlay.sb-open{display:grid !important;opacity:1}
.sb-product-modal{
  background:#fff;width:100%;max-width:840px;max-height:92vh;border-radius:4px;
  box-shadow:0 24px 60px rgba(0,0,0,.25);overflow:hidden;position:relative;display:flex;flex-direction:column;
  color:#0f172a;
}
.sb-product-modal-topbar{
  display:flex;align-items:center;justify-content:space-between;padding:16px 24px;border-bottom:1px solid rgba(0,0,0,.06);background:#fff;
}
.sb-product-modal-back{
  border:0;background:none;font:inherit;font-size:14px;font-weight:500;color:#0f172a;cursor:pointer;padding:0;
  display:flex;align-items:center;gap:6px;
}
.sb-product-modal-back:hover{color:#64748b}
.sb-product-modal-close{
  border:0;background:none;font-size:22px;cursor:pointer;color:#0f172a;line-height:1;padding:4px;
}
.sb-product-modal-close:hover{opacity:.6}
.sb-product-modal-grid{display:grid;grid-template-columns:1.1fr 1fr;overflow-y:auto}
@media (max-width:720px){.sb-product-modal-grid{grid-template-columns:1fr}}
.sb-product-modal-media{position:relative;background:#f8fafc;min-height:360px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.sb-product-modal-img{width:100%;height:100%;object-fit:cover;display:block}
.sb-product-modal-info{padding:32px 28px;display:flex;flex-direction:column}
.sb-product-modal-title{font-size:24px;font-weight:600;margin:0 0 14px;line-height:1.2;color:#0f172a}
.sb-product-modal-prices{display:flex;align-items:baseline;gap:12px;margin-bottom:20px}
.sb-product-modal-prices .sb-product-price{font-size:20px;font-weight:600;color:#0f172a}
.sb-product-modal-prices .sb-product-old-price{font-size:16px;color:#94a3b8;text-decoration:line-through}
.sb-modal-buy-btn{
  width:100%;padding:14px 24px;background:#000;color:#fff;border:0;border-radius:2px;
  font:inherit;font-weight:600;font-size:14.5px;cursor:pointer;text-align:center;transition:background .15s ease;
}
.sb-modal-buy-btn:hover{background:#262626}
.sb-product-modal-desc{font-size:14.5px;line-height:1.6;color:#475569;margin:22px 0 0}
`;

/** Полный CSS сайта: переменные темы + базовые стили + стили использованных типов блоков. */
export function siteCss(theme: SiteTheme, blocks?: Block[]): string {
  const used = blocks ? new Set(blocks.map((b) => b.type)) : null;
  // классы блоков уникальны (sb-hero, sb-faq…), поэтому их стили не пересекаются с интерфейсом платформы
  const blockCss = BLOCKS.filter((d) => !used || used.has(d.type))
    .map((d) => d.css.trim())
    .join("\n");
  return `${themeCss(theme)}\n${BASE_CSS.trim()}\n${blockCss}\n`;
}

/** Стили всех блоков без переменных темы — подключаются в редакторе один раз для всех холстов и миниатюр. */
export function blocksCss(): string {
  return `${BASE_CSS.trim()}\n${BLOCKS.map((d) => d.css.trim()).join("\n")}\n`;
}

/** HTML одного блока; скрытые для устройства блоки получают служебный класс (FR5-2). */
export function renderBlock(block: Block, ctx: RenderContext): string {
  const def = getBlockDef(block.type);
  if (!def) return "";
  let html = def.render(resolveProps(block), { ...ctx, blockId: block.id });
  const hide = [block.hidden?.mobile ? "sb-hide-mobile" : "", block.hidden?.desktop ? "sb-hide-desktop" : ""]
    .filter(Boolean)
    .join(" ");
  if (hide) {
    html = `<div class="${hide}">${html}</div>`;
  }
  if (block.styles) {
    const s = block.styles;
    const styles: string[] = [];
    if (s.customBg) styles.push(`background-color:${s.customBg} !important`);
    if (s.customTextColor) styles.push(`color:${s.customTextColor} !important`);
    if (typeof s.paddingTop === "number") styles.push(`padding-top:${s.paddingTop}px !important`);
    if (typeof s.paddingBottom === "number") styles.push(`padding-bottom:${s.paddingBottom}px !important`);
    if (styles.length > 0) {
      html = `<div class="sb-block-override" style="${styles.join(";")}">${html}</div>`;
    }
  }
  return html;
}

function hasCommerceBlocks(blocks: Block[]): boolean {
  return blocks.some((b) => getBlockDef(b.type)?.category === "commerce");
}

export function renderBlocks(blocks: Block[], ctx: RenderContext): string {
  const fullCtx = ctx.hasCommerce === undefined ? { ...ctx, hasCommerce: hasCommerceBlocks(blocks) } : ctx;
  return blocks.map((b) => renderBlock(b, fullCtx)).join("\n");
}

export interface PageSeo {
  title?: string;
  description?: string;
  ogImage?: string;
}

export interface RenderPageOptions {
  siteName: string;
  siteId: string;
  pageTitle: string;
  seo?: PageSeo | null;
  blocks: Block[];
  /** Путь к файлу стилей относительно страницы, например "styles.css" или "../styles.css" */
  cssHref: string;
  formEndpoint: string;
  /** Канонический адрес страницы для meta og:url (необязательно) */
  canonicalUrl?: string;
}

/**
 * Небольшой скрипт отправки форм без перезагрузки страницы. Подключается только если на
 * странице есть форма; без JavaScript форма тоже работает (обычная отправка POST).
 */
export const FORM_SCRIPT = `document.querySelectorAll("form[data-sb-form]").forEach(function(f){f.addEventListener("submit",function(e){e.preventDefault();var b=f.querySelector("button[type=submit]"),m=f.querySelector(".sb-form-msg"),d={};new FormData(f).forEach(function(v,k){d[k]=v});b.disabled=true;fetch(f.action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||"Ошибка");m.textContent=f.dataset.success;m.hidden=false;f.reset()})}).catch(function(err){m.textContent=err.message||"Не удалось отправить заявку";m.hidden=false}).finally(function(){b.disabled=false})})});`;

/**
 * Интерактивная корзина покупок (Shopping Cart):
 * - сохранение в localStorage;
 * - добавление товаров из каталога (+ или «В корзину»);
 * - управление количеством;
 * - подсчет итоговой суммы;
 * - оформление сборного заказа и переход к онлайн-оплате.
 */
export const CART_SCRIPT = `(function(){var sid=document.body.dataset.siteId||"default",sk="sb_cart_"+sid;var promoDisc=0,promoCodeApplied="";function hesc(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function gc(){try{return JSON.parse(localStorage.getItem(sk)||"[]")}catch(e){return[]}}function sc(c){try{localStorage.setItem(sk,JSON.stringify(c))}catch(e){}render()}function pp(s){var n=parseInt(String(s||"").replace(/[^\\d]/g,""),10);return isNaN(n)?0:n}function fp(n){return Math.max(0,n).toLocaleString("ru-RU")+" ₽"}var dr=document.getElementById("sb-cart-drawer-overlay"),ic=document.getElementById("sb-cart-items"),en=document.getElementById("sb-cart-empty"),fs=document.getElementById("sb-cart-drawer-foot"),fb=document.getElementById("sb-cart-float"),tt=document.getElementById("sb-cart-toast"),cf=document.getElementById("sb-cart-checkout-form"),ii=document.getElementById("sb-cart-input-items"),ici=document.getElementById("sb-cart-input-cart-items"),it=document.getElementById("sb-cart-input-total"),id=document.getElementById("sb-cart-input-delivery"),ip=document.getElementById("sb-cart-input-promocode"),ia=document.getElementById("sb-cart-input-address"),pmo=document.getElementById("sb-product-modal-overlay"),ttm;var mImg=document.getElementById("sb-modal-prod-img"),mBadge=document.getElementById("sb-modal-prod-badge"),mTitle=document.getElementById("sb-modal-prod-title"),mPrice=document.getElementById("sb-modal-prod-price"),mOldPrice=document.getElementById("sb-modal-prod-old-price"),mDesc=document.getElementById("sb-modal-prod-desc"),curModalProduct=null;function openDr(){if(dr){dr.style.display="block";void dr.offsetWidth;dr.classList.add("sb-open");dr.setAttribute("aria-hidden","false")}}function closeDr(){if(dr){dr.classList.remove("sb-open");dr.setAttribute("aria-hidden","true");setTimeout(function(){if(!dr.classList.contains("sb-open"))dr.style.display="none"},260)}}function toast(t){if(!tt)return;tt.textContent=t||"✓ Добавлено в заказ";tt.style.display="block";clearTimeout(ttm);ttm=setTimeout(function(){tt.style.display="none"},2200)}function openModal(prod){if(!pmo)return;curModalProduct=prod;if(mImg){mImg.src=prod.image||"";mImg.alt=prod.name||"";mImg.style.display=prod.image?"block":"none"}if(mBadge){mBadge.textContent=prod.badge||"";mBadge.style.display=prod.badge?"inline-block":"none"}if(mTitle){mTitle.textContent=prod.name||""}if(mPrice){mPrice.textContent=prod.price||""}if(mOldPrice){mOldPrice.textContent=prod.oldPrice||"";mOldPrice.style.display=prod.oldPrice?"inline-block":"none"}if(mDesc){mDesc.textContent=prod.desc||""}pmo.style.display="grid";void pmo.offsetWidth;pmo.classList.add("sb-open");pmo.setAttribute("aria-hidden","false")}function closeModal(){if(!pmo)return;pmo.classList.remove("sb-open");pmo.setAttribute("aria-hidden","true");pmo.style.display="none";curModalProduct=null}function render(){var c=gc(),cnt=0,subTot=0;c.forEach(function(x){var q=x.qty||1;cnt+=q;subTot+=pp(x.price)*q});var discount=0;if(promoDisc>0){discount=promoDisc<1?Math.round(subTot*promoDisc):promoDisc}var finalTot=Math.max(0,subTot-discount);document.querySelectorAll(".sb-cart-count").forEach(function(e){e.textContent=cnt});document.querySelectorAll(".sb-cart-total").forEach(function(e){e.textContent=fp(finalTot)});if(fb)fb.style.display=cnt>0?"block":"none";if(!ic)return;if(c.length===0){en.style.display="block";ic.innerHTML="";if(fs)fs.style.display="none";return}en.style.display="none";if(fs)fs.style.display="block";var h="";c.forEach(function(x,i){h+='<div class="sb-cart-item-row">'+(x.image?'<img src="'+hesc(x.image)+'" alt="" class="sb-cart-item-img">':'<div class="sb-cart-item-img"></div>')+'<div class="sb-cart-item-info"><div class="sb-cart-item-name">'+hesc(x.name)+'</div></div><div class="sb-cart-stepper"><button type="button" class="sb-cart-step-btn" data-step-idx="'+i+'" data-delta="-1" title="Уменьшить">⊖</button><span class="sb-cart-step-val">'+(x.qty||1)+'</span><button type="button" class="sb-cart-step-btn" data-step-idx="'+i+'" data-delta="1" title="Увеличить">⊕</button></div><div class="sb-cart-item-price">'+hesc(x.price)+'</div><button type="button" class="sb-cart-item-del" data-del-idx="'+i+'" aria-label="Удалить">✕</button></div>'});if(discount>0){h+='<div class="sb-cart-discount-row"><span>Скидка ('+hesc(promoCodeApplied)+'):</span><strong>−'+fp(discount)+'</strong></div>'}ic.innerHTML=h}document.addEventListener("click",function(e){var ab=e.target.closest(".sb-add-cart-btn");if(ab){e.preventDefault();var n=ab.dataset.itemName||"Товар",p=ab.dataset.itemPrice||"0 ₽",im=ab.dataset.itemImage||"",c=gc(),ex=c.find(function(x){return x.name===n});if(ex){ex.qty=(ex.qty||1)+1}else{c.push({name:n,price:p,image:im,qty:1})}sc(c);toast("✓ "+n+" добавлен в заказ");openDr();return}var vt=e.target.closest(".sb-product-view-trigger");if(vt&&!e.target.closest(".sb-add-cart-btn")&&!e.target.closest(".sb-product-plus-btn")){var card=vt.closest(".sb-product-card");if(card){openModal({name:card.dataset.productName,price:card.dataset.productPrice,oldPrice:card.dataset.productOldPrice,image:card.dataset.productImage,desc:card.dataset.productDesc,badge:card.dataset.productBadge,cat:card.dataset.productCat});return}}if(e.target.closest(".sb-cart-toggle")){e.preventDefault();openDr();return}if(e.target.closest(".sb-cart-drawer-close")||e.target===dr){e.preventDefault();closeDr();return}if(e.target.closest(".sb-product-modal-close")||e.target.closest(".sb-product-modal-back")||e.target===pmo){e.preventDefault();closeModal();return}if(e.target.id==="sb-modal-add-btn"&&curModalProduct){var c=gc(),ex=c.find(function(x){return x.name===curModalProduct.name});if(ex){ex.qty=(ex.qty||1)+1}else{c.push({name:curModalProduct.name,price:curModalProduct.price,image:curModalProduct.image,qty:1})}sc(c);toast("✓ "+curModalProduct.name+" в заказе");closeModal();openDr();return}var sb=e.target.closest(".sb-cart-step-btn");if(sb&&!sb.id){var i=parseInt(sb.dataset.stepIdx,10),d=parseInt(sb.dataset.delta,10),c=gc();if(c[i]){c[i].qty=(c[i].qty||1)+d;if(c[i].qty<=0)c.splice(i,1);sc(c)}return}var db=e.target.closest(".sb-cart-item-del");if(db){var i=parseInt(db.dataset.delIdx,10),c=gc();c.splice(i,1);sc(c);return}var dl=e.target.closest(".sb-cart-deliv-lbl");if(dl){document.querySelectorAll(".sb-cart-deliv-lbl").forEach(function(x){x.classList.remove("sb-active")});dl.classList.add("sb-active");var rad=dl.querySelector("input[type=radio]");if(rad){rad.checked=true;if(id)id.value=rad.value;if(ia){ia.placeholder=rad.value==="Самовывоз"?"Комментарий к заказу (необязательно)":"Адрес доставки (улица, дом, кв.) *";ia.required=rad.value!=="Самовывоз"}}return}if(e.target.id==="sb-cart-promo-btn"){var inp=document.getElementById("sb-cart-promo-input"),msg=document.getElementById("sb-cart-promo-msg");if(inp&&msg){var code=(inp.value||"").trim().toUpperCase();if(code==="START10"||code==="TILDA10"||code==="SALE10"){promoDisc=0.10;promoCodeApplied=code+" (-10%)";if(ip)ip.value=code;msg.textContent="✓ Промокод применен: скидка 10%";msg.className="sb-cart-promo-msg";msg.style.display="block";render()}else if(code==="COFFEE"||code==="FORMA"||code==="BONUS"){promoDisc=200;promoCodeApplied=code+" (-200 ₽)";if(ip)ip.value=code;msg.textContent="✓ Промокод применен: скидка 200 ₽";msg.className="sb-cart-promo-msg";msg.style.display="block";render()}else{msg.textContent="Промокод не найден или устарел";msg.className="sb-cart-promo-msg sb-err";msg.style.display="block"}}return}var cc=e.target.closest(".sb-cat-chip");if(cc){var cat=cc.dataset.category,sec=cc.closest(".sb-catalog");if(sec){sec.querySelectorAll(".sb-cat-chip").forEach(function(x){x.classList.remove("sb-active")});cc.classList.add("sb-active");sec.querySelectorAll(".sb-product-card").forEach(function(card){var ccat=card.dataset.productCat||"";card.style.display=(!cat||cat==="Все"||cat==="all"||ccat===cat)?"":"none"})}}});document.addEventListener("keydown",function(e){if(e.key==="Escape"){closeModal();closeDr()}});if(cf){cf.addEventListener("submit",function(e){var c=gc();if(c.length===0){e.preventDefault();return}var fieldsBox=document.getElementById("sb-cart-checkout-fields");var submitBtn=document.getElementById("sb-cart-submit-btn");var nameInp=document.getElementById("sb-cart-inp-name");var phoneInp=document.getElementById("sb-cart-inp-phone");var addrInp=document.getElementById("sb-cart-input-address");if(fieldsBox&&fieldsBox.style.display==="none"){e.preventDefault();fieldsBox.style.display="block";if(nameInp){nameInp.required=true;nameInp.focus()}if(phoneInp)phoneInp.required=true;if(addrInp&&(!id||id.value!=="Самовывоз"))addrInp.required=true;if(submitBtn)submitBtn.querySelector("span").textContent="Перейти к оплате ➔";return}var desc=c.map(function(x){return x.name+" x"+(x.qty||1)}).join(", ");var subTot=0;c.forEach(function(x){subTot+=pp(x.price)*(x.qty||1)});var discount=0;if(promoDisc>0){discount=promoDisc<1?Math.round(subTot*promoDisc):promoDisc}var tot=Math.max(0,subTot-discount);if(ii)ii.value="Заказ ("+c.length+" поз.): "+desc;if(ici)ici.value=JSON.stringify(c.map(function(x){return{name:x.name,qty:x.qty||1}}));if(it)it.value=fp(tot);try{localStorage.removeItem(sk)}catch(err){}})}render()})();`;

/** Полный HTML-документ страницы для публикации и экспорта (FR6-2: валидный HTML5). */
export function renderPage(o: RenderPageOptions): string {
  const hasCommerce = hasCommerceBlocks(o.blocks);
  const ctx: RenderContext = { mode: "publish", siteName: o.siteName, siteId: o.siteId, formEndpoint: o.formEndpoint, hasCommerce };
  const title = o.seo?.title?.trim() || (o.pageTitle === o.siteName ? o.siteName : `${o.pageTitle} — ${o.siteName}`);
  const description = o.seo?.description?.trim();
  const hasForm = o.blocks.some((b) => getBlockDef(b.type)?.category === "forms");
  const forceHeaderCart = o.blocks.some(
    (b) => getBlockDef(b.type)?.category === "header" && (b.props["showCart"] === true || b.props["showCart"] === "always"),
  );
  const hasCart = hasCommerce || forceHeaderCart;
  const meta = [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${esc(title)}</title>`,
    description ? `<meta name="description" content="${esc(description)}">` : "",
    `<meta property="og:title" content="${esc(title)}">`,
    description ? `<meta property="og:description" content="${esc(description)}">` : "",
    o.seo?.ogImage && /^https?:\/\//.test(o.seo.ogImage) ? `<meta property="og:image" content="${esc(o.seo.ogImage)}">` : "",
    o.canonicalUrl ? `<link rel="canonical" href="${esc(o.canonicalUrl)}">` : "",
    `<meta name="generator" content="SiteBlocks">`,
    `<link rel="stylesheet" href="${esc(o.cssHref)}">`,
  ]
    .filter(Boolean)
    .join("\n    ");

  const cartDrawerHtml = hasCart ? `
    <!-- Интерактивная боковая панель «Ваш заказ» -->
    <div class="sb-cart-drawer-overlay" id="sb-cart-drawer-overlay" aria-hidden="true" style="display:none">
      <div class="sb-cart-drawer" role="dialog" aria-labelledby="sb-cart-title">
        <div class="sb-cart-drawer-head">
          <h3 id="sb-cart-title" class="sb-cart-main-title">Ваш заказ</h3>
          <button type="button" class="sb-cart-drawer-close" aria-label="Закрыть">✕</button>
        </div>
        <div class="sb-cart-drawer-body">
          <div class="sb-cart-empty" id="sb-cart-empty">
            <div class="sb-cart-empty-icon" aria-hidden="true">🛒</div>
            <h4>В заказе пока пусто</h4>
            <p>Выберите понравившиеся товары в каталоге и добавьте их в заказ</p>
          </div>
          <div class="sb-cart-items" id="sb-cart-items"></div>
        </div>
        <div class="sb-cart-drawer-foot" id="sb-cart-drawer-foot" style="display:none">
          <div class="sb-cart-summary">
            <span class="sb-cart-sum-lbl">Сумма</span>
            <strong class="sb-cart-sum-val sb-cart-total">0 ₽</strong>
          </div>
          <form method="post" action="${o.formEndpoint}/order/${esc(o.siteId)}" id="sb-cart-checkout-form">
            <input type="hidden" name="product_name" id="sb-cart-input-items" value="">
            <input type="hidden" name="cart_items" id="sb-cart-input-cart-items" value="">
            <input type="hidden" name="product_price" id="sb-cart-input-total" value="">
            <input type="hidden" name="customer_delivery" id="sb-cart-input-delivery" value="Курьерская доставка">
            <input type="hidden" name="customer_promocode" id="sb-cart-input-promocode" value="">
            <input type="hidden" name="_block" value="cart">
            
            <div class="sb-cart-checkout-fields" id="sb-cart-checkout-fields" style="display:none">
              <div class="sb-cart-deliv-group">
                <div class="sb-cart-deliv-title">Способ получения:</div>
                <div class="sb-cart-deliv-options">
                  <label class="sb-cart-deliv-lbl sb-active">
                    <input type="radio" name="_deliv" value="Курьерская доставка" checked>
                    <span>🚚 Доставка</span>
                  </label>
                  <label class="sb-cart-deliv-lbl">
                    <input type="radio" name="_deliv" value="Самовывоз">
                    <span>🏪 Самовывоз</span>
                  </label>
                </div>
              </div>

              <div class="sb-cart-promo-box">
                <div class="sb-cart-promo-row">
                  <input type="text" id="sb-cart-promo-input" placeholder="Промокод (START10)" class="sb-cart-promo-inp">
                  <button type="button" id="sb-cart-promo-btn" class="sb-cart-promo-btn">Применить</button>
                </div>
                <div id="sb-cart-promo-msg" class="sb-cart-promo-msg" style="display:none"></div>
              </div>

              <div class="sb-cart-fields">
                <input type="text" name="customer_name" id="sb-cart-inp-name" placeholder="Ваше имя *" class="sb-cart-inp">
                <input type="tel" name="customer_phone" id="sb-cart-inp-phone" placeholder="Контактный телефон *" class="sb-cart-inp">
                <input type="text" name="customer_address" id="sb-cart-input-address" placeholder="Адрес доставки (улица, дом, кв.) *" class="sb-cart-inp">
              </div>
            </div>

            <button type="submit" class="sb-cart-checkout-btn" id="sb-cart-submit-btn">
              <span>Оформить заказ</span>
            </button>
          </form>
          <div class="sb-cart-safe-note">🔒 Безопасная онлайн-оплата картой или СБП</div>
        </div>
      </div>
    </div>
    <!-- Всплывающее модальное окно товара (Quick View Modal) -->
    <div class="sb-product-modal-overlay" id="sb-product-modal-overlay" aria-hidden="true" style="display:none">
      <div class="sb-product-modal" role="dialog" aria-labelledby="sb-modal-prod-title">
        <div class="sb-product-modal-topbar">
          <button type="button" class="sb-product-modal-back" id="sb-modal-back-btn">← Все товары</button>
          <button type="button" class="sb-product-modal-close" aria-label="Закрыть">✕</button>
        </div>
        <div class="sb-product-modal-grid">
          <div class="sb-product-modal-media">
            <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E" alt="" id="sb-modal-prod-img" class="sb-product-modal-img">
            <span id="sb-modal-prod-badge" class="sb-product-badge" style="display:none"></span>
          </div>
          <div class="sb-product-modal-info">
            <h3 id="sb-modal-prod-title" class="sb-product-modal-title"></h3>
            <div class="sb-product-modal-prices">
              <span id="sb-modal-prod-price" class="sb-product-price"></span>
              <span id="sb-modal-prod-old-price" class="sb-product-old-price" style="display:none"></span>
            </div>
            <div class="sb-product-modal-action">
              <button type="button" id="sb-modal-add-btn" class="sb-modal-buy-btn">Добавить в корзину</button>
            </div>
            <p id="sb-modal-prod-desc" class="sb-product-modal-desc"></p>
          </div>
        </div>
      </div>
    </div>
    <div class="sb-cart-float" id="sb-cart-float" style="display:none">
      <button type="button" class="sb-cart-float-btn sb-cart-toggle" aria-label="Открыть корзину">
        <span style="font-size:18px" aria-hidden="true">🛍</span>
        <span>Корзина</span>
        <span class="sb-cart-float-count sb-cart-count">0</span>
        <span class="sb-cart-total">0 ₽</span>
      </button>
    </div>
    <div class="sb-cart-toast" id="sb-cart-toast" role="status" aria-live="polite" style="display:none">✓ Добавлено в заказ</div>
  ` : "";

  return `<!doctype html>
<html lang="ru">
  <head>
    ${meta}
  </head>
  <body class="sb-site" data-site-id="${esc(o.siteId)}" style="margin:0">
${renderBlocks(o.blocks, ctx)}
${cartDrawerHtml}
${hasForm ? `<script>${FORM_SCRIPT}</script>\n` : ""}${hasCart ? `<script>${CART_SCRIPT}</script>\n` : ""}  </body>
</html>
`;
}
