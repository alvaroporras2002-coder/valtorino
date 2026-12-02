(() => {
  'use strict';
  const products = window.valtorinoCatalog;
  const get = id => products.find(p => p.id === id);
  const doc = document;
  const content = doc.getElementById('content');
  const bag = doc.getElementById('bag');
  const $ = id => doc.getElementById(id);
  const instagram = 'https://www.instagram.com/valtorino_/';
  const sizes = ['S', 'M', 'L', 'XL'];
  const shippingCRC = 3500;
  const pickupMinimum = 45000;
  const demoRate = 510;
  const blank = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 10 10%22/%3E';
  function restore(key, normal) {
    try { return JSON.parse(localStorage.getItem('valtorino:'+key)) ?? normal; }
    catch { return normal; }
  }
  function persist() {
    for (const [key, data] of Object.entries({lang, currency, cart, garage: [...garage]})) {
      try { localStorage.setItem('valtorino:'+key, JSON.stringify(data)); } catch { /* Local persistence is optional. */ }
    }
  }
  let lang = restore('lang','es') === 'en' ? 'en' : 'es';
  let currency = restore('currency','CRC') === 'USD' ? 'USD' : 'CRC';
  function cleanCart(input) {
    if (!Array.isArray(input)) return [];
    const lines = new Map();
    for (const line of input) {
      const p = get(line?.id);
      if (!p || p.state === 'soldout' || !p.colors[line.color] || !Number.isInteger(line.color)) continue;
      if (p.sized ? !sizes.includes(line.size) : line.size !== 'one') continue;
      if (!Number.isInteger(line.qty) || line.qty < 1) continue;
      const key = p.id+'-'+line.color+'-'+line.size;
      const prior = lines.get(key);
      lines.set(key,{id:p.id,color:line.color,size:line.size,qty:Math.min(9,line.qty+(prior?.qty || 0))});
    }
    return [...lines.values()];
  }
  let cart = cleanCart(restore('cart',[]));
  const storedGarage = restore('garage', []);
  const garage = new Set(Array.isArray(storedGarage) ? storedGarage.filter(id => typeof id === 'string' && get(id)) : []);
  let selected = {id:'',color:0,size:'',view:0};
  const defaultFilters = {q:'',category:'',state:'',sort:'featured'};
  let filters = {...defaultFilters};
  let checkout = {name:'', email:'', method:'ship', province:'', address:'', agreed:false};
  let receipt = null;
  let toastTimer;
  const t = (es, en) => lang === 'es' ? es : en;
  const name = p => p[lang];
  const sizeText = sz => sz === 'one' ? t('Única','One size') : sz;
  const categories = {
    shirts:['Camisetas','Tops'], knits:['Sudaderas y tejidos','Sweats & knits'],
    jackets:['Chaquetas','Jackets'], accessories:['Gorras y accesorios','Caps & accessories'],
    objects:['Objetos','Objects'], caps:['Gorras','Caps']
  };
  const states = {stock:['Disponible','In stock'],preorder:['Preventa','Preorder'],soldout:['Agotado','Sold out']};
  const label = kind => t(...states[kind]);
  const category = kind => t(...categories[kind]);
  const categoryShortcuts = ['shirts','knits','jackets','accessories','objects'];
  const caps = new Set(['22','23','24']);
  const views = () => [t('Vista principal','Main view'),t('Otra perspectiva','Alternate view'),t('Detalle revelado','Hidden detail')];
  const locale = () => t('es-CR','en-US');
  const money = n => new Intl.NumberFormat(locale(), {style:'currency',currency,maximumFractionDigits:currency === 'CRC' ? 0 : 2,minimumFractionDigits:currency === 'CRC' ? 0 : 2}).format(currency === 'USD' ? n/demoRate : n);
  const crc = n => new Intl.NumberFormat(locale(),{style:'currency',currency:'CRC',maximumFractionDigits:0,minimumFractionDigits:0}).format(n);
  const total = () => cart.reduce((sum,x) => sum+get(x.id).price*x.qty,0);
  const count = () => cart.reduce((sum,x) => sum+x.qty,0);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const heading = (eyebrow,title,intro='') => `<div class="page-head shell"><p class="eyebrow">${eyebrow}</p><h1>${title}</h1>${intro ? `<p>${intro}</p>` : ''}</div>`;
  const badge = p => `<span class="status ${p.state}">${label(p.state)}</span>`;
  const formatDate = (year,month,day) => new Intl.DateTimeFormat(locale(),{dateStyle:'long',timeZone:'UTC'}).format(new Date(Date.UTC(year,month-1,day)));
  const clubEvents = [{
    id:'primera-salida',
    date:[2027,1,17],
    confirmed:false,
    title:['Primera salida del club','First club drive'],
    intro:['Una mañana de clásicos, café y conversación.','A morning of classic cars, coffee and conversation.'],
    logistics:['Lugar y hora por anunciar.','Location and time to be announced.'],
    photos:[]
  }];
  const eventDay = ([year,month,day]) => Date.UTC(year,month-1,day);
  const isoDay = date => new Date(eventDay(date)).toISOString().slice(0,10);
  function nextDrive() {
    const todayInCostaRica = new Date(Date.now()-6*60*60*1000).toISOString().slice(0,10);
    return clubEvents.filter(event=>isoDay(event.date)>=todayInCostaRica)
      .sort((a,b)=>eventDay(a.date)-eventDay(b.date))[0];
  }
  const driveStatus = event => event.confirmed ? t('Fecha confirmada','Confirmed date') : t('Fecha propuesta','Proposed date');
  const driveDate = event => formatDate(...event.date);
  function calendarLink(event) {
    const stamp = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/, 'Z');
    const day = isoDay(event.date).replace(/-/g,'');
    const summary = event.confirmed ? t(...event.title) : t('Salida tentativa de Valtorino','Tentative Valtorino drive');
    const data = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Valtorino//Drivers Club//EN','BEGIN:VEVENT',
      'UID:'+event.id+'@alvaroporras2002-coder.github.io','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+day,
      'SUMMARY:'+summary,'STATUS:'+(event.confirmed?'CONFIRMED':'TENTATIVE'),
      'URL:https://alvaroporras2002-coder.github.io/valtorino/#club','END:VEVENT','END:VCALENDAR',''].join('\r\n');
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(data)}`;
  }
  const igLink = `<a href="${instagram}" target="_blank" rel="noopener noreferrer">@valtorino_</a>`;
  function showToast(message) {
    $('toast').textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').textContent = ''; },3600);
  }
  function navLink(route, text, active) {
    return `<a href="#${route}"${active === route ? ' aria-current="page"' : ''}>${text}</a>`;
  }
  function header(route) {
    const active = route.startsWith('producto/') ? 'tienda' : route;
    $('header').className = 'navbar';
    $('header').innerHTML = `<div class="shell navinner">
      <a href="#inicio" class="logo" aria-label="Valtorino"><img src="./assets/Firma-hueso.svg" alt="Valtorino" width="135" height="38"></a>
      <nav class="mainnav" id="mainnav" aria-label="${t('Navegación principal','Main navigation')}">
        <div class="navlinks">${navLink('tienda',t('Tienda','Shop'),active)}${navLink('historia',t('Nuestra historia','Our story'),active)}
        ${navLink('ruta',t('La ruta','The route'),active)}${navLink('club','Drivers Club',active)}${navLink('garaje',t('Mi Garaje','My Garage'),active)}${navLink('novedades',t('Novedades','News'),active)}</div>
        <div class="nav-preferences">
          <label><span>${t('Idioma','Language')}</span><select id="language" aria-label="${t('Idioma','Language')}"><option value="es"${lang==='es'?' selected':''}>ES</option><option value="en"${lang==='en'?' selected':''}>EN</option></select></label>
          <label><span>${t('Moneda','Currency')}</span><select id="currency" aria-label="${t('Moneda','Currency')}"><option value="CRC"${currency==='CRC'?' selected':''}>CRC</option><option value="USD"${currency==='USD'?' selected':''}>USD</option></select></label>
        </div>
      </nav><div class="navtools">
        <button type="button" class="mobile-menu" id="menu-toggle" aria-expanded="false" aria-controls="mainnav">${t('Menú','Menu')}</button>
        <button type="button" class="bag-trigger" id="bag-open">${t('Bolsa','Bag')} <span id="bag-count">(${count()})</span></button>
      </div></div>`;
  }
  function footer() {
    $('footer').innerHTML = `<div class="shell footer-inner">
      <div class="footer-brand"><a href="#inicio"><img src="./assets/Firma-hueso.svg" alt="Valtorino" width="155" height="43"></a><p>The Art of Dressing as you Drive</p><p>Costa Rica</p></div>
      <div><h2>${t('Colección','Collection')}</h2><a href="#tienda">${t('Tienda','Shop')}</a><a href="#lookbook">Lookbook</a><a href="#historia">${t('Nuestra historia','Our story')}</a><a href="#ruta">${t('La ruta','The route')}</a><a href="#club">Drivers Club</a><a href="#garaje">${t('Mi Garaje','My Garage')}</a><a href="#novedades">${t('Novedades','News')}</a></div>
      <div><h2>${t('Información','Information')}</h2><a href="#ayuda">${t('Ayuda para comprar','Shopping help')}</a><a href="#tallas">${t('Guía de tallas','Size guide')}</a><a href="#cuidados">${t('Cuidados','Care')}</a><a href="#envios">${t('Envíos y cambios','Shipping & returns')}</a><a href="#contacto">${t('Contacto','Contact')}</a></div>
      <div><h2>Instagram</h2>${igLink}</div>
    </div><div class="shell footer-note"><span>© ${new Date().getFullYear()} Valtorino</span><span>${t('Muestrario · Pedidos de demostración','Showroom · Demo orders')}${currency==='USD' ? ' · '+t('USD aproximados','Approximate USD') : ''}</span></div>`;
  }
  function card(p) {
    return `<article class="card"><a class="card-link" href="#producto/${p.id}">
      <div class="card-image"><img data-cover="${p.id}" src="${window.valtorinoCovers[p.id] || blank}" alt="${esc(name(p))}" width="400" height="460" loading="lazy">${badge(p)}</div>
      <div class="card-meta"><h3>${esc(name(p))}</h3><p class="card-car">${esc(p.car)}</p><strong>${money(p.price)}</strong></div></a></article>`;
  }
  const selection = ['01','15','22','24'];
  const catalogOrder = [...new Set([...selection,...products.filter(p=>p.featured).map(p=>p.id),...products.map(p=>p.id)])];
  function news() {
    const drive = nextDrive();
    return `<div class="news">
      ${editorialPhoto({file:'editorial/return',alt:t('Un clásico junto a una entrada iluminada al caer la tarde.','A classic car outside a warmly lit entrance at dusk.')})}
      <div class="news-list">
        ${drive?`<article class="news-entry"><h3>${t(...drive.title)}</h3><p>${t(...drive.intro)} ${esc(t(...drive.logistics))}</p><p class="news-date">${driveDate(drive)}</p><span class="status ${drive.confirmed?'stock':'preorder'}">${driveStatus(drive)}</span> <a class="text-link" href="#club">${t('Ver encuentro','See the drive')}</a></article>`:''}
        <article class="news-entry"><p class="eyebrow">${t('Vista previa','Preview')}</p><h3>${t('Sobrecamisa Paso Alto','High Pass overshirt')}</h3><p>${t('Sarga color piedra y bolsillos amplios. Un adelanto de una pieza futura.','Stone twill and roomy pockets. A preview of a future piece.')}</p><span class="news-date">${formatDate(2027,2,7)}</span></article>
        <p>${t('Seguí los anuncios en','Follow announcements on')} ${igLink}.</p>
      </div></div>`;
  }
  function home() {
    return `<section class="hero">
      <div class="hero-copy"><p class="eyebrow">Collection 001 · Costa Rica</p>
        <h1>Puerto de <em>Montaña.</em></h1><p>${t('Ropa y cultura automovilística.','Clothing and automotive culture.')}</p>
        <div class="hero-actions"><a href="#tienda" class="button light">${t('Ver colección','Shop collection')}</a><a class="text-link" href="#club">Drivers Club</a></div>
      </div>
      <a class="hero-picture" href="#tienda/gorras" aria-label="${t('Gorras de Valtorino','Valtorino caps')}">
        <video id="hero-video" src="./assets/puerto-de-montana-hero.mp4" poster="./assets/puerto-de-montana-poster.webp" width="1280" height="720"
          muted loop playsinline preload="metadata" aria-hidden="true"></video>
      </a>
    </section>
    <section class="shell section selection"><div class="section-head"><div><p class="eyebrow">Valtorino · Collection 001</p><h2>${t('La selección.','The selection.')}</h2></div><a class="text-link" href="#tienda">${t('Explorá las 35 piezas','Browse all 35 pieces')}</a></div>
      <div class="product-grid">${selection.map(id=>card(get(id))).join('')}</div>
    </section>
    <section class="shell story-split">
      ${editorialPhoto({file:'collection/ruta',width:1440,height:810,alt:t('Un gran turismo verde junto a un mirador en la montaña.','A forest-green grand tourer at a mountain viewpoint.')})}
      <div class="story-copy"><p class="eyebrow">Puerto de Montaña</p><h2>${t('Vestirse para el trayecto.','Dress for the drive.')}</h2>
      <p>${t('De la primera curva a la última parada. Conocé las piezas, los detalles y el paisaje detrás de la colección.','From the first bend to the last stop. Discover the pieces, the details and the landscape behind the collection.')}</p>
      <div class="button-row"><a href="#lookbook" class="button light">${t('Ver lookbook','Explore the lookbook')}</a><a href="#ruta" class="text-link">${t('Leer La Ruta','Read The Route')}</a></div></div>
    </section>
    <section class="section upcoming"><div class="shell"><div class="section-head"><div><p class="eyebrow">${t('En preparación','In the works')}</p><h2>${t('Lo que viene.','What’s next.')}</h2></div><a class="text-link" href="#novedades">${t('Ver novedades','See what’s new')}</a></div>${news()}</div></section>`;
  }
  function option(value,text,current) {
    return `<option value="${value}"${value===current?' selected':''}>${text}</option>`;
  }
  function filterProducts() {
    const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const q = normalize(filters.q.trim());
    const list = products.filter(p => (!filters.category || filters.category===p.category || filters.category==='caps' && caps.has(p.id))
      && (!filters.state || filters.state===p.state) && (!q || normalize(`${p.es} ${p.en} ${p.car}`).includes(q)));
    if (filters.sort === 'price-up') list.sort((a,b) => a.price-b.price);
    if (filters.sort === 'price-down') list.sort((a,b) => b.price-a.price);
    if (filters.sort === 'featured') list.sort((a,b) => catalogOrder.indexOf(a.id)-catalogOrder.indexOf(b.id));
    return list;
  }
  function catalogPage() {
    return heading(t('Colección 001','Collection 001'),t('La tienda.','The shop.'),t('35 piezas de Puerto de Montaña. Elegí una para ver sus colores, tallas y el detalle que esconde.','35 pieces from Puerto de Montaña. Open a product to see its colors, sizes and hidden detail.'))+
      `<section class="shell catalog-main">
        <div class="filters" id="shop-filters" data-open="false">
          <label class="field filter-search">${t('Buscar','Search')}<input id="catalog-search" type="search" value="${esc(filters.q)}" placeholder="${t('Prenda o modelo de auto','Garment or car model')}"></label>
          <div class="filter-bar">
            <div class="category-shortcuts" role="group" aria-label="${t('Categorías de la tienda','Shop categories')}">
              ${['',...categoryShortcuts,'caps'].map(c=>`<button type="button" data-category="${c}" aria-pressed="${filters.category===c}">${c ? category(c) : t('Todo','All')}</button>`).join('')}
            </div>
            <button class="button clear filter-toggle" id="filter-toggle" type="button" aria-expanded="false" aria-controls="filter-panel">${t('Filtrar y ordenar','Filter & sort')}</button>
          </div>
          <div class="filter-panel" id="filter-panel">
            <label class="field">${t('Categoría','Category')}<select id="filter-category">${option('',t('Todas','All'),filters.category)}${Object.keys(categories).map(c=>option(c,category(c),filters.category)).join('')}</select></label>
            <label class="field">${t('Disponibilidad','Availability')}<select id="filter-state">${option('',t('Todas','All'),filters.state)}${Object.keys(states).map(s=>option(s,label(s),filters.state)).join('')}</select></label>
            <label class="field">${t('Ordenar','Sort')}<select id="filter-sort">${option('featured',t('Destacados','Featured'),filters.sort)}${option('price-up',t('Menor precio','Price: low to high'),filters.sort)}${option('price-down',t('Mayor precio','Price: high to low'),filters.sort)}</select></label>
            <button class="button filter-done" id="filter-done" type="button">${t('Ver resultados','See results')}</button>
          </div>
        </div><div id="active-filters" class="active-filters"></div><div id="catalog-results"></div></section>`;
  }
  function catalogFilterState() {
    const active = [
      ['category', filters.category && category(filters.category)],
      ['state', filters.state && label(filters.state)],
      ['sort', filters.sort==='price-up' ? t('Menor precio','Price: low to high') : filters.sort==='price-down' ? t('Mayor precio','Price: high to low') : ''],
      ['q', filters.q.trim()]
    ].filter(([,value])=>value);
    $('active-filters').innerHTML = active.map(([field,value])=>`<button type="button" data-remove-filter="${field}" aria-label="${t('Quitar filtro','Remove filter')} ${esc(value)}">${esc(value)} <span aria-hidden="true">×</span></button>`).join('');
    content.querySelectorAll('[data-category]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.category===filters.category)));
  }
  function setFilter(field, value) {
    filters[field] = value;
    if (field==='category' && value!=='caps' && location.hash==='#tienda/gorras') {
      window.history.replaceState(window.history.state,'','#tienda');
    }
    const control = $(field==='q' ? 'catalog-search' : 'filter-'+field);
    if (control && control.value!==value) control.value=value;
    catalogResults();
  }
  function toggleFilters(open) {
    $('shop-filters').dataset.open = String(open);
    $('filter-toggle').setAttribute('aria-expanded',String(open));
    if (!open) $('filter-toggle').focus();
  }
  function catalogResults() {
    if (!$('catalog-results')) return;
    const list = filterProducts();
    catalogFilterState();
    $('catalog-results').innerHTML = `<div class="result-bar"><span role="status">${list.length} ${list.length===1?t('producto','product'):t('productos','products')}</span><span>${currency}${currency==='USD' ? ' · '+t('aproximados','approx.') : ''}</span></div>
      ${list.length ? `<div class="product-grid">${list.map(card).join('')}</div>` : `<div class="empty-state"><h2>${t('Sin resultados','No results')}</h2><p>${t('Quitá un filtro para ver más piezas.','Remove a filter to see more pieces.')}</p><button class="button clear" id="clear-filters" type="button">${t('Limpiar filtros','Clear filters')}</button></div>`}`;
    syncCovers();
    window.valtorinoMotion?.observe($('catalog-results'));
  }
  function productPage(p) {
    if (selected.id !== p.id) selected = {id:p.id,color:0,size:p.sized?'':'one',view:0};
    const photos = window.valtorinoGallery[p.id]?.[selected.color];
    const photo = photos?.[selected.view] || window.valtorinoCovers[p.id] || blank;
    const addLabel = p.state==='soldout' ? label(p.state) : purchaseLabel(p);
    const displayName = p.id==='01' && lang==='es' ? 'Camiseta boxy <em>Ala Baja</em>' : esc(name(p));
    return `<div class="shell"><p class="breadcrumb"><a href="#tienda">${t('Tienda','Shop')}</a> / ${category(p.category)}</p><div class="product-layout">
      <div class="product-gallery">
        <div class="thumbs" role="group" aria-label="${t('Vistas de la pieza','Product views')}">${views().map((view,i)=>`<button class="thumb" type="button" data-view="${i}" aria-pressed="${!selected.model&&selected.view===i}"><img src="${photos?.[i] || blank}" alt="" width="110" height="110"><span>${view}</span></button>`).join('')}
          <button class="thumb thumb-model" id="model-open" type="button" aria-controls="product-model" aria-pressed="false"><span class="model-thumb-art" aria-hidden="true">3D</span><span>${t('Vista 3D','3D view')}</span></button>
        </div>
        <div class="gallery-stage"><img class="product-main-photo" id="product-photo" src="${photo}" width="550" height="595" alt="${esc(name(p)+' · '+views()[selected.view])}">
          <button class="image-zoom" type="button" id="zoom-open" aria-haspopup="dialog">${t('Ampliar foto','Enlarge photo')}</button>
          <p class="meta-note" id="gallery-message" role="status"></p>${modelPanel(p)}</div>
      </div>
      <div class="product-info">${badge(p)}<h1>${displayName}</h1><p class="car">${esc(p.car)}</p><p class="price">${money(p.price)}${currency==='USD'?' <small>· '+t('aprox.','approx.')+'</small>':''}</p>
        <details class="product-detail" id="product-detail"${selected.view===2?' open':''}>
          <summary>${t('Descubrí el detalle','Discover the detail')}</summary>
          <p class="description">${esc(t(p.descEs,p.descEn))}</p>
        </details>
        <fieldset class="choice"><legend>${t('Color','Color')} · <span id="product-color" aria-live="polite">${esc(p.colors[selected.color][lang])}</span></legend><div class="swatches">${p.colors.map((c,i)=>`<button type="button" class="swatch" data-color="${i}" aria-label="${esc(c[lang])}" title="${esc(c[lang])}" aria-pressed="${selected.color===i}"><span class="dot" style="--swatch:${c.hex}"></span></button>`).join('')}</div></fieldset>
        <fieldset class="choice"><legend>${t('Talla','Size')}</legend><div class="size-actions"><div class="sizes">${(p.sized?sizes:['one']).map(s=>`<button type="button" class="size" data-size="${s}" aria-pressed="${selected.size===s}">${sizeText(s)}</button>`).join('')}</div>
        ${p.sized?`<button class="inline-action" id="size-guide-open" type="button" aria-haspopup="dialog">${t('Guía de tallas','Size guide')}</button>`:''}</div></fieldset>
        <button class="button" id="add-product" type="button"${p.state==='soldout'?' disabled':''}>${addLabel}</button>
        <p class="error" id="product-error" role="alert"></p>
        ${garageButton(p)}
        ${p.state==='preorder'?`<p class="meta-note">${t('Preventa de muestra. Plazo de producción por confirmar.','Sample preorder. Production lead time to be confirmed.')}</p>`:''}
        <p class="meta-note">${t('Imágenes conceptuales del muestrario. Los pedidos en esta tienda son simulados.','Concept imagery for the showroom. Orders in this shop are simulated.')}</p>
      </div></div></div>
      ${p.state!=='soldout'?`<div class="product-dock" id="product-dock" hidden><strong>${money(p.price)}</strong><button class="button" type="button" id="dock-add">${dockLabel(p)}</button></div>`:''}
      <dialog class="shop-dialog zoom-dialog" id="zoom-dialog" aria-labelledby="zoom-title">
        <div class="dialog-heading"><h2 id="zoom-title">${esc(name(p))}</h2><button class="icon-button" type="button" data-close-dialog="zoom-dialog" aria-label="${t('Cerrar foto','Close photo')}">×</button></div>
        <div class="zoom-viewport" id="zoom-viewport"><img id="zoom-photo" width="550" height="595" alt=""></div>
        <div class="zoom-tools"><button class="button clear" type="button" id="zoom-factor" aria-pressed="false">${t('Acercar','Zoom in')}</button>
          <button class="button clear" type="button" data-cycle="-1">${t('Anterior','Previous')}</button><button class="button clear" type="button" data-cycle="1">${t('Siguiente','Next')}</button></div>
      </dialog>
      ${p.sized?`<dialog class="shop-dialog size-dialog" id="size-dialog" aria-labelledby="size-title">
        <div class="dialog-heading"><h2 id="size-title">${t('Guía de tallas','Size guide')}</h2><button class="icon-button" type="button" data-close-dialog="size-dialog" aria-label="${t('Cerrar guía','Close guide')}">×</button></div>
        ${sizeGuide()}
      </dialog>`:''}`;
  }
  function purchaseLabel(p) {
    return p.state==='preorder' ? t('Añadir preventa a la bolsa','Add preorder to bag') : t('Añadir a la bolsa','Add to bag');
  }
  function dockLabel(p) {
    if (!selected.size) return t('Elegir talla','Choose size');
    return p.state==='preorder' ? t('Añadir preventa','Add preorder') : purchaseLabel(p);
  }
  function modelPanel(p) {
    return `<section id="product-model" class="model-panel" aria-labelledby="model-heading" hidden>
      <div class="model-heading"><h2 id="model-heading">${t('Vista 3D','3D view')}</h2><span id="model-color">${esc(p.colors[selected.color][lang])}</span></div>
      <p class="model-status" id="model-status" role="status"></p>
      <div class="model-stage" id="model-stage" hidden>
        <canvas id="model-canvas" tabindex="0" width="600" height="640" aria-label="${t('Modelo 3D de','3D model of')} ${esc(name(p))}" aria-describedby="model-hint"></canvas>
      </div>
      <div class="model-toolbar" id="model-controls" hidden>
        <button type="button" data-model-action="front">${t('Frente','Front')}</button>
        <button type="button" data-model-action="back">${t('Espalda','Back')}</button>
        <button type="button" data-model-action="top">${t('Arriba','Top')}</button>
        <button type="button" data-model-action="zoomOut" aria-label="${t('Alejar','Zoom out')}">−</button>
        <button type="button" data-model-action="zoomIn" aria-label="${t('Acercar','Zoom in')}">+</button>
        <button type="button" data-model-action="reset">${t('Restablecer','Reset')}</button>
      </div>
      <p id="model-hint" class="model-note" hidden>${t('Arrastrá o usá las flechas para rotar la pieza. Usá + y − para acercar y alejar.','Drag or use the arrow keys to rotate the piece. Use + and − to zoom.')}</p>
      <p class="model-note">${t('Representación conceptual. Los acabados y las medidas pueden variar.','Concept model. Finishes and measurements may vary.')}</p>
      <div class="model-footer">
        <button type="button" id="model-save" class="inline-action" disabled>${t('Descargar modelo · GLB','Download model · GLB')}</button>
        <button type="button" id="model-close" class="inline-action">${t('Volver a las fotos','Back to photos')}</button>
      </div>
    </section>`;
  }
  const modelScripts = new Map();
  let modelSession = null;
  function fetchModelScript(file,api) {
    if(window[api])return Promise.resolve();
    if(!modelScripts.has(file))modelScripts.set(file,new Promise((resolve,reject)=>{
      const script=doc.createElement('script');
      script.src=`./${file}.js?v=coleccion-3d`;
      script.onload=resolve;
      script.onerror=()=>{modelScripts.delete(file);script.remove();reject(Error(file));};
      doc.head.append(script);
    }));
    return modelScripts.get(file);
  }
  function releaseModel() {
    modelSession?.viewer?.dispose();
    modelSession=null;
  }
  function modelMode(active) {
    selected.model=active;
    $('product-model').hidden=!active;
    $('product-photo').hidden=active;
    $('zoom-open').hidden=active;
    $('gallery-message').hidden=active;
    $('model-open').setAttribute('aria-pressed',String(active));
    content.querySelectorAll('[data-view]').forEach((button,i)=>button.setAttribute('aria-pressed',String(!active&&i===selected.view)));
  }
  async function openModel(p) {
    if(modelSession)return;
    modelMode(true);
    const status=$('model-status');
    status.textContent=t('Cargando la vista 3D…','Loading the 3D view…');
    const session={viewer:null,model:null};
    modelSession=session;
    try {
      await Promise.all([fetchModelScript('product-models','valtorinoModels'),fetchModelScript('product-viewer','valtorinoViewer')]);
      if(modelSession!==session)return;
      session.model=window.valtorinoModels.create(p,selected.color);
      $('model-save').disabled=false;
      const unavailable=()=>{
        if(modelSession!==session)return;
        $('model-stage').hidden=true;
        $('model-controls').hidden=true;
        $('model-hint').hidden=true;
        status.textContent=t('Este navegador no pudo mostrar la vista 3D. Podés descargar el modelo o volver a las fotos.','This browser could not display the 3D view. You can download the model or return to the photos.');
      };
      try {
        session.viewer=window.valtorinoViewer.mount($('model-canvas'),session.model,unavailable);
        $('model-stage').hidden=false;
        $('model-controls').hidden=false;
        $('model-hint').hidden=false;
        status.textContent='';
      }catch{unavailable();}
    }catch{
      if(modelSession===session) status.textContent=t('No se pudo cargar el modelo. Volvé a las fotos para reintentar.','The model could not load. Return to photos to retry.');
    }
  }
  function recolorModel(p) {
    if(!selected.model)return;
    $('model-color').textContent=p.colors[selected.color][lang];
    if(!modelSession?.model)return;
    modelSession.model=window.valtorinoModels.create(p,selected.color);
    modelSession.viewer?.setModel(modelSession.model);
  }
  function saveModel(p) {
    if(!modelSession?.model)return;
    const label=`${name(p)} · ${p.colors[selected.color][lang]}`;
    const bytes=window.valtorinoModels.glb(modelSession.model,label);
    const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
    const link=doc.createElement('a');
    link.href=url;
    link.download=`valtorino-${p.id}-${selected.color+1}.glb`;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  let purchaseObserver;
  function mountProduct(p) {
    const photo = $('product-photo');
    let start;
    photo.addEventListener('pointerdown', event=>{
      if (event.isPrimary && event.pointerType!=='mouse') start={x:event.clientX,y:event.clientY};
    });
    photo.addEventListener('pointercancel', ()=>{start=null;});
    photo.addEventListener('pointerup', event=>{
      if (!start || !event.isPrimary) return;
      const dx=event.clientX-start.x;
      const dy=event.clientY-start.y;
      start=null;
      if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.4) cycleView(p, dx<0?1:-1);
    });
    const dock = $('product-dock');
    if (!dock || !('IntersectionObserver' in window)) return;
    purchaseObserver = new IntersectionObserver(([entry])=>{
      const hide = entry.intersectionRatio>=.85;
      if (hide && dock.contains(doc.activeElement)) $('add-product').focus({preventScroll:true});
      dock.hidden = hide;
    }, {threshold:[0,.85], rootMargin:'-60px 0px 0px 0px'});
    purchaseObserver.observe($('add-product'));
  }
  function chooseView(p, index) {
    selected.view = index;
    if(selected.model){
      releaseModel();
      modelMode(false);
      $('model-stage').hidden=true;
      $('model-controls').hidden=true;
      $('model-hint').hidden=true;
      $('model-save').disabled=true;
    }
    $('product-detail').open = index===2;
    applyGallery(p);
  }
  function cycleView(p, step) {
    chooseView(p, (selected.view+step+views().length)%views().length);
  }
  function setZoom(expanded) {
    const viewport = $('zoom-viewport');
    viewport.classList.toggle('expanded',expanded);
    if (!expanded) { viewport.scrollTop=0; viewport.scrollLeft=0; }
    const button = $('zoom-factor');
    button.setAttribute('aria-pressed',String(expanded));
    button.textContent=expanded ? t('Alejar','Zoom out') : t('Acercar','Zoom in');
  }
  function syncZoom(photo) {
    const zoom = $('zoom-photo');
    zoom.src=photo.getAttribute('src') || blank;
    zoom.alt=photo.alt;
  }
  const galleryLoads = new Map();
  function fetchGallery(p) {
    if (window.valtorinoGallery[p.id]) return Promise.resolve();
    if (!galleryLoads.has(p.id)) {
      galleryLoads.set(p.id,new Promise((resolve,reject) => {
        const script = doc.createElement('script');
        script.src = './assets/gallery/'+p.id+'.js';
        script.onload = resolve;
        script.onerror = () => { galleryLoads.delete(p.id); script.remove(); reject(new Error('Gallery')); };
        doc.head.append(script);
      }));
    }
    return galleryLoads.get(p.id);
  }
  function applyGallery(p) {
    if (selected.id !== p.id || current() !== 'producto/'+p.id) return;
    const row = window.valtorinoGallery[p.id]?.[selected.color];
    if (!row || !$('product-photo')) return;
    const photo = $('product-photo');
    if (photo.getAttribute('src') !== row[selected.view]) {
      photo.src = row[selected.view];
      window.valtorinoMotion?.photo(photo);
    }
    photo.alt = name(p)+' · '+p.colors[selected.color][lang]+' · '+views()[selected.view];
    if ($('zoom-dialog')?.open) syncZoom(photo);
    content.querySelectorAll('[data-view]').forEach((button,i) => {
      button.querySelector('img').src = row[i];
      button.setAttribute('aria-pressed',String(!selected.model&&i===selected.view));
    });
    if ($('gallery-message')) $('gallery-message').textContent = '';
  }
  function syncCovers() {
    doc.querySelectorAll('img[data-cover]').forEach(img => {
      if (img.getAttribute('src') === blank && window.valtorinoCovers[img.dataset.cover]) img.src = window.valtorinoCovers[img.dataset.cover];
    });
  }
  function garageLabel(saved) {
    return saved ? t('Guardado en Mi Garaje', 'Saved to My Garage') : t('Guardar en Mi Garaje', 'Save to My Garage');
  }
  function garageButton(p) {
    const saved = garage.has(p.id);
    return `<button class="save-piece" type="button" data-garage="${p.id}" aria-pressed="${saved}">${garageLabel(saved)}</button>`;
  }
  function garagePage() {
    const saved = [...garage].map(get);
    return heading('Drivers Club', t('Mi Garaje.', 'My Garage.'),
      t('Tus piezas guardadas para volver a verlas después. Se guardan en este navegador.', 'Your saved pieces are here when you want another look. They are stored in this browser.')) +
      `<section class="shell catalog-main" aria-label="${t('Piezas guardadas', 'Saved pieces')}">
        ${saved.length ? `<div class="product-grid">${saved.map(p=>`<div>${card(p)}<button class="save-piece" type="button" data-garage="${p.id}">${t('Quitar del garaje', 'Remove from garage')}</button></div>`).join('')}</div>` :
          `<p class="meta-note">${t('Abrí una ficha en la tienda y elegí «Guardar en Mi Garaje».', 'Open a product in the shop and select “Save to My Garage”.')}</p>`}
        <div class="button-row"><a class="button" id="garage-shop" href="#tienda">${t('Explorar la tienda', 'Explore the shop')}</a>
        <a class="text-link" href="#club">Drivers Club</a></div>
      </section>`;
  }
  function editorialPhoto({file,alt,width=1440,height=960}, eager = false) {
    return `<img src="./assets/${file}.webp" width="${width}" height="${height}" ${eager?'fetchpriority="high"':'loading="lazy"'} decoding="async" alt="${esc(alt)}">`;
  }
  function storyChapters(title, chapters, note = '') {
    return `<section class="shell story-chapters">
      <div class="section-head"><h2>${title}</h2>${note ? `<p class="chapter-note">${note}</p>` : ''}</div>
      <div class="chapter-grid">${chapters.map(chapter => `<article class="editorial-chapter">
        ${editorialPhoto(chapter)}
        <h3>${chapter.title}</h3><p>${chapter.body}</p>
        ${chapter.link ? `<a class="text-link" href="${chapter.link.href}">${chapter.link.label}</a>` : ''}
      </article>`).join('')}</div></section>`;
  }
  const collectionPDF = () => `./assets/docs/puerto-de-montana-${lang}.pdf`;
  function lookbookPage() {
    const frames = [
      {file:'collection/llegada',width:867,height:1300,alt:t('Una chaqueta verde bosque a la entrada de un restaurante.','A forest-green jacket outside a restaurant.'),label:t('La llegada','The arrival')},
      {file:'collection/visera-356',alt:t('Bordado del 356 escondido bajo la visera de una gorra azul.','356 embroidery hidden beneath the brim of a blue cap.'),label:t('Debajo de la visera','Beneath the brim'),href:'#producto/23'},
      {file:'collection/sesion',alt:t('Modelo con camiseta hueso junto a un clásico verde durante una sesión.','Model in a bone tee beside a green classic during a shoot.'),label:t('La sesión','On set')},
      {file:'collection/moodboard',alt:t('Fotos de una carretera y un 300 SL junto a muestras de tela y café.','Photos of a road and a 300 SL beside fabric swatches and coffee.'),label:t('La mesa de referencias','The reference table')},
      {file:'collection/archivo',alt:t('Cámara de película junto a impresiones de un bordado y una ruta.','Film camera beside prints of embroidery and a road.'),label:t('El archivo visual','From the archive')}
    ];
    return heading('Valtorino · Collection 001','Lookbook.',t('Del taller a la carretera, y de la carretera a la mesa.','From the studio to the road, and from the road to the table.'))+
      `<section class="shell lookbook-cover">
        ${editorialPhoto({file:'collection/lookbook',width:867,height:1300,alt:t('Un modelo viste camiseta hueso y pantalón carbón en un café de montaña.','A model wears a bone tee and charcoal trousers at a mountain café.')},true)}
        <div class="lookbook-copy"><img src="./assets/Firma-hueso.svg" width="220" height="60" alt="Valtorino">
          <h2>Puerto de <em>Montaña.</em></h2><p>${t('Cortes actuales, algodón lavado y guiños discretos a los clásicos europeos.','Contemporary cuts, washed cotton and quiet references to European classics.')}</p>
          <a class="button light" href="${collectionPDF()}" download>${t('Descargar edición en PDF','Download the PDF edition')}</a>
        </div>
      </section>
      <section class="shell section"><div class="section-head"><h2>${t('Escenas de colección.','Scenes from the collection.')}</h2><a class="text-link" href="#tienda">${t('Ver la tienda','Explore the shop')}</a></div>
        <div class="lookbook-grid">${frames.map(frame=>`<figure>${editorialPhoto(frame)}<figcaption>${frame.href?`<a class="text-link" href="${frame.href}">${frame.label}</a>`:frame.label}</figcaption></figure>`).join('')}</div>
        <p class="meta-note">${t('Fotografía conceptual de Puerto de Montaña.','Concept photography for Puerto de Montaña.')}</p>
      </section>`;
  }
  function historyPage() {
    return heading(t('Sobre Valtorino', 'About Valtorino'), t('Nuestra historia.', 'Our story.')) +
      `<section class="shell editorial editorial-lead">
        ${editorialPhoto({file:'collection/taller',alt:t('Manos trazando la solapa de Ala Baja con tiza en el taller.', 'Hands tracing the Ala Baja pocket flap with tailor’s chalk.')}, true)}
        <div class="editorial-copy">
          <h2>${t('Vestirse para el trayecto.', 'Dress for the drive.')}</h2>
          <p>${t('Valtorino nace en Costa Rica de una idea: vestir una misma pieza para un encuentro de autos, una parada por café y una cena al volver a la ciudad.', 'Valtorino began in Costa Rica with one idea: a piece of clothing that feels at home at a car meet, a coffee stop and dinner back in town.')}</p>
          <p>${t('En Puerto de Montaña, cada referencia toma una forma distinta. Una puerta se vuelve solapa. Una línea de carrocería se vuelve costura. La firma queda en un lugar que se descubre al usar la prenda.', 'In Puerto de Montaña, each reference takes a different form. A door becomes a flap. A body line becomes a seam. The signature stays in a place you discover by wearing the piece.')}</p>
          <a class="button" href="#tienda">${t('Ver la colección', 'See the collection')}</a>
        </div>
      </section>` +
      storyChapters(t('Del boceto al detalle.', 'From sketch to detail.'), [
        {file:'collection/patron',alt:t('Un boceto de carrocería y muestras de tela sobre la mesa del taller.', 'A car body sketch and fabric swatches on the studio table.'),
          title:t('El patrón', 'The pattern'),
          body:t('La solapa de Ala Baja parte de la apertura del 300 SL. El arco se lleva al bolsillo bajo de una camiseta boxy: se puede levantar con una mano y queda plano al cerrarlo.', 'The Ala Baja flap starts with the opening of the 300 SL door. The curve moves to a boxy tee’s low pocket: it lifts with one hand and sits flat when closed.')},
        {file:'collection/bordado',alt:t('Firma de hilo tono sobre tono debajo de un puño levantado.', 'Tonal stitching of the signature under a folded cuff.'),
          title:t('El bordado', 'The embroidery'),
          body:t('El contraste de hilo se plantea sobre hueso, verde y carbón. La cadeneta acentúa la forma del detalle. Debajo de la solapa queda la firma, visible solo al levantarla.', 'The concept explores thread contrast on bone, green and charcoal. Chain stitch emphasizes the shape. The signature sits beneath the flap, visible when it is lifted.')},
        {file:'collection/ala-baja',alt:t('La camiseta Ala Baja en hueso con la solapa levantada.', 'The bone Ala Baja tee with its pocket flap lifted.'),
          title:t('La prenda', 'The finished concept'),
          body:t('La tercera foto de la ficha muestra el gesto completo. Cambiá el color para ver cómo se lee el mismo detalle en cada variante.', 'The third product photo shows the full reveal. Change the color to see how the same detail reads on each variant.'),
          link:{href:'#producto/01',label:t('Explorar Ala Baja', 'Explore Ala Baja')}}
      ], t('Imágenes conceptuales de diseño.', 'Conceptual design photography.'));
  }
  function routePage() {
    return heading('Puerto de Montaña', t('La ruta.', 'The route.')) +
      `<section class="shell editorial editorial-lead route-lead">
        ${editorialPhoto({file:'collection/ruta',width:1440,height:810,alt:t('Gran turismo verde en un mirador de montaña después de la lluvia.', 'Green grand tourer at a mountain viewpoint after the rain.')}, true)}
        <div class="editorial-copy">
          <h2>${t('Neblina, café y la vuelta.', 'Mist, coffee and the drive back.')}</h2>
          <p>${t('Puerto de Montaña imagina una salida de madrugada entre curvas, bosque húmedo y el primer café del día. El camino marca los colores: verde bosque, hueso y negro lavado.', 'Puerto de Montaña imagines an early drive through bends, wet forest and the first coffee of the day. The road sets the colors: forest green, bone and washed black.')}</p>
          <p>${t('Recorré las tres escenas que dieron forma a la colección. Las salidas propuestas del Drivers Club se anuncian en la agenda.', 'Explore the three scenes that shaped the collection. Proposed Drivers Club drives are listed in the calendar.')}</p>
          <a class="button" href="#novedades">${t('Ver la agenda', 'See the calendar')}</a>
        </div>
      </section>` +
      storyChapters(t('Tres momentos del camino.', 'Three moments on the road.'), [
        {file:'editorial/dawn',alt:t('Un gran turismo clásico se detiene junto al bosque de montaña.', 'A classic grand tourer stopped beside a mountain forest.'),
          title:t('La salida', 'The departure'),
          body:t('El cielo frío y el asfalto húmedo llevan al azul tinta y al gris oscuro de Línea de Aire. El cierre permite usarla en capas al salir temprano.', 'The cool sky and wet pavement guide the ink blue and dark gray of the Air Line. The zip makes it easy to layer for an early start.'),
          link:{href:'#producto/10',label:t('Ver sudadera Línea de Aire','See the Air Line quarter zip')}},
        {file:'editorial/coffee',alt:t('Tazas de café y una camiseta doblada en un mostrador de madera.', 'Coffee cups and a folded tee on a wooden counter.'),
          title:t('La parada por café', 'The coffee stop'),
          body:t('La cerámica clara de la primera parada se traduce en el algodón hueso de Ala Baja. Con el carro estacionado, podés levantar la solapa y ver la puerta bordada.', 'Pale ceramics at the first stop carry into the bone cotton of Ala Baja. With the car parked, lift the flap to see the embroidered door.'),
          link:{href:'#producto/01',label:t('Ver camiseta Ala Baja','See the Ala Baja tee')}},
        {file:'editorial/return',alt:t('Un clásico estacionado cerca de una entrada iluminada al caer la tarde.', 'A classic parked near a warmly lit entrance at dusk.'),
          title:t('La vuelta a la ciudad', 'The return to town'),
          body:t('La gabardina arena de Doble Vista toma el tono de las entradas iluminadas al caer la tarde. Su corte de paseo sirve para la última curva y para quedarse a cenar.', 'The sand gabardine of Double View borrows from warmly lit doorways at dusk. Its driving-jacket cut works for the last bend and for staying for dinner.'),
          link:{href:'#producto/19',label:t('Ver chaqueta Doble Vista','See the Double View jacket')}}
      ], t('Recorrido editorial inspirado en Costa Rica.', 'An editorial route inspired by Costa Rica.'));
  }
  function clubPage() {
    const drive = nextDrive();
    const albums = clubEvents.filter(event=>event.photos.length);
    const saved = [...garage].slice(0,2).map(get);
    return heading(t('La comunidad de Valtorino', 'The Valtorino community'), 'Drivers Club.') +
      `<div class="shell club-dashboard">
      <section class="club-drive">
        <p class="eyebrow">${t('Próximo encuentro','Next meet')}</p>
        <h2>${drive?t(...drive.title):t('Agenda por anunciar','Schedule to be announced')}</h2>
        ${drive?`<div class="drive-date"><span class="status ${drive.confirmed?'stock':'preorder'}">${driveStatus(drive)}</span><time datetime="${isoDay(drive.date)}">${driveDate(drive)}</time>
        <p>${esc(t(...drive.logistics))}</p>
        <a class="button" href="${calendarLink(drive)}" download="valtorino-${drive.id}.ics">${t('Guardar en calendario','Save to calendar')}</a></div>`:
        `<p>${t('Las próximas fechas se anunciarán en @valtorino_.','New dates will be shared on @valtorino_.')}</p>`}
        ${editorialPhoto({file:'collection/encuentro',alt:t('Invitación de Drivers Club junto a una llave de clásico y café.','Drivers Club invitation beside a classic car key and coffee.')})}
      </section>
      <section class="garage-preview">
        <h2>${t('Mi Garaje.', 'My Garage.')}</h2>
        <p>${saved.length?t('Volvé a tus piezas guardadas.','Return to your saved pieces.'):t('Guardá las piezas que querés volver a ver desde este navegador.','Save pieces you’d like to see again in this browser.')}</p>
        ${saved.length?`<div class="product-grid">${saved.map(card).join('')}</div>`:`<div class="empty-state"><a class="button clear" href="#tienda">${t('Explorar las piezas','Explore the pieces')}</a></div>`}
        <a class="text-link" href="#garaje">${t('Abrir Mi Garaje', 'Open My Garage')} (${garage.size})</a>
      </section></div>
      <section class="shell editorial editorial-lead club-story">
        ${editorialPhoto({file:'collection/drivers-club',width:1440,height:810,alt:t('Un grupo conversa con café en una terraza, junto a un Jaguar clásico.','A group talks over coffee on a terrace near a classic Jaguar.')})}
        <div class="editorial-copy"><h2>${t('Una buena razón para manejar.', 'A good reason to drive.')}</h2>
          <p>${t('Salidas cortas, café y rutas para quienes disfrutan los clásicos.','Short drives, coffee and routes for people who enjoy classics.')}</p>
          <div class="button-row"><a class="button" href="#ruta">${t('Leer La Ruta', 'Read The Route')}</a>
            <a class="text-link" href="${instagram}" target="_blank" rel="noopener noreferrer">@valtorino_</a></div>
        </div>
      </section>
      <section class="shell club-album"><h2>${t('Álbum de salidas','Drive albums')}</h2>
        ${albums.length ? albums.map(event=>`<article><h3>${t(...event.title)}</h3><p>${driveDate(event)}</p>
          <div class="chapter-grid">${event.photos.map(photo=>editorialPhoto({file:photo.file,alt:t(...photo.alt)})).join('')}</div></article>`).join('') :
          `<p>${t('Acá aparecerán las fotos después de cada encuentro.','Photos will appear here after each meet.')}</p>
          <a class="text-link" href="#ruta">${t('Mientras tanto, recorré Puerto de Montaña','Explore Puerto de Montaña in the meantime')}</a>`}
      </section>`;
  }
  function sizeGuide() {
    return `<div class="size-guide">
      <p>${t('Medidas de referencia del contorno del cuerpo, en centímetros. Las medidas finales de las piezas quedan por verificar con muestras.','Body measurement references in centimeters. Final garment measurements are to be verified against samples.')}</p>
      <table><thead><tr><th scope="col">${t('Talla','Size')}</th><th scope="col">${t('Pecho','Chest')}</th><th scope="col">${t('Cintura','Waist')}</th></tr></thead><tbody>
      ${[['S','88–94','74–80'],['M','95–101','81–87'],['L','102–108','88–94'],['XL','109–116','95–102']].map(row=>`<tr><th scope="row">${row[0]}</th><td>${row[1]}</td><td>${row[2]}</td></tr>`).join('')}
      </tbody></table><p>${t('Medí el contorno con la cinta horizontal y sin apretarla. Si estás entre dos tallas y preferís un calce más suelto, considerá la mayor.','Measure with the tape level and relaxed. Between sizes? Consider the larger size for a looser fit.')}</p></div>`;
  }
  function helpPage() {
    return heading(t('Guías y atención','Guides & support'),t('Ayuda para comprar.','Shopping help.'),t('Tallas, cuidados, envíos, cambios y contacto.','Sizing, care, delivery, returns and contact.'))+
      `<div class="shell help-grid">
        <section class="paper-panel"><h2>${t('Guía de tallas','Size guide')}</h2>${sizeGuide()}
          <a class="text-link" href="${collectionPDF()}" download>${t('Descargar guía y lookbook (PDF)','Download the guide and lookbook (PDF)')}</a>
          ${editorialPhoto({file:'collection/medidas',alt:t('Una camiseta hueso se mide sobre una mesa de taller.', 'A bone tee is measured on a worktable.')})}
        </section>
        <div class="help-topics">
          <section class="paper-panel"><h2>${t('Cuidados','Care')}</h2><p>${t('Lavá del revés y cuidá el bordado.','Wash inside out and protect the embroidery.')}</p><a class="text-link" href="#cuidados">${t('Ver cuidados','View care guide')}</a></section>
          <section class="paper-panel"><h2>${t('Envíos y cambios','Shipping & returns')}</h2><p>${t('Envío a todo Costa Rica y retiro coordinado desde','Shipping across Costa Rica and coordinated pickup from')} ${money(pickupMinimum)}.</p><a class="text-link" href="#envios">${t('Ver condiciones','View terms')}</a></section>
          <section class="paper-panel"><h2>${t('Contacto','Contact')}</h2><p>${t('Escribinos por Instagram a','Find us on Instagram at')} ${igLink}.</p><a class="text-link" href="#contacto">${t('Ver contacto','View contact details')}</a></section>
        </div>
      </div>`;
  }
  function policyPage(route) {
    if (route==='tallas') return heading(t('Información','Information'),t('Guía de tallas.','Size guide.'),t('S a XL en prendas. Las gorras y varios accesorios usan talla única.','S to XL for clothing. Caps and several accessories come in one size.'))+
      `<div class="shell policy"><h2>${t('Medidas orientativas','Indicative measurements')}</h2>${sizeGuide()}</div>`;
    if (route==='cuidados') return heading(t('Información','Information'),t('Cuidados.','Care.'))+
      `<div class="shell policy"><h2>${t('Ropa y bordados','Clothing and embroidery')}</h2><p>${t('Lavá del revés con agua fría y colores similares. Secá a la sombra y evitá planchar directamente sobre el bordado. Seguí la etiqueta final de cada pieza.','Wash inside out with cold water and similar colors. Dry in the shade and avoid ironing on embroidery. Follow the final care label for each piece.')}</p><h2>${t('Chaquetas, gorras y accesorios','Jackets, caps and accessories')}</h2><p>${t('Limpiá las manchas con un paño suave. Mantené el cuero y la gamuza lejos del exceso de humedad y empleá productos compatibles con el acabado.','Spot clean with a soft cloth. Keep leather and suede away from excess moisture and use products suited to the finish.')}</p><h2>${t('Piezas metálicas y textiles para casa','Metal goods and home textiles')}</h2><p>${t('Usá un paño seco para metal grabado. En textiles tejidos, evitá el roce fuerte sobre las zonas de detalle.','Use a dry cloth on engraved metal. Avoid heavy rubbing over detailed areas on woven textiles.')}</p></div>`;
    if (route==='contacto') return heading(t('Valtorino · Costa Rica','Valtorino · Costa Rica'),t('Contacto.','Contact.'),t('Para preguntas sobre la colección, pedidos o el Drivers Club, escribinos por Instagram.','For questions about the collection, orders or the Drivers Club, message us on Instagram.'))+
      `<div class="shell policy"><h2>Instagram</h2><p>${igLink}</p><a class="button" href="${instagram}" target="_blank" rel="noopener noreferrer">${t('Abrir Instagram','Open Instagram')}</a></div>`;
    return heading(t('Información','Information'),t('Envíos y cambios.','Shipping & returns.'),t('Condiciones propuestas para el lanzamiento. En el muestrario podés probar el recorrido de un pedido.','Proposed launch terms. The showroom lets you test the order flow.'))+
      `<div class="shell policy">
      <h2>${t('Entregas y retiro','Shipping and pickup')}</h2>
      <p>${t('Envío a todo Costa Rica por una tarifa de muestra de','Shipping across Costa Rica at a sample rate of')} ${money(shippingCRC)}. ${t('El retiro coordinado es gratuito desde','Coordinated pickup is free from')} ${money(pickupMinimum)} ${t('en productos. El punto y horario se coordinan por mensaje.','in products. Pickup location and time will be coordinated by message.')}</p>
      <p>${t('Plazo orientativo para piezas disponibles: de 2 a 5 días hábiles tras el despacho. En preventa, la fecha se informará antes de confirmar un pedido real. En pedidos mixtos el plazo se coordina según la pieza de preventa.','Indicative time for available items: 2–5 business days after dispatch. Preorder dates will be provided before a real order is confirmed. Mixed order timing is coordinated around the preorder item.')}</p>
      <h2>${t('Cambios voluntarios','Voluntary exchanges')}</h2>
      <p>${t('Solicitá un cambio de talla o color dentro de 15 días naturales desde la entrega. Enviá el número de pedido, la variante y el cambio solicitado. Conservá la prenda sin uso, con etiquetas y comprobante. Los cambios dependen de disponibilidad. Si procede un cambio voluntario, se acuerda el costo de transporte antes de recibir la pieza.','Request a size or color exchange within 15 calendar days of delivery. Include the order number, item variant and requested exchange. Keep the item unworn, with tags and proof of purchase. Exchanges depend on availability. Transport costs for an eligible voluntary exchange are agreed in advance.')}</p>
      <h2>${t('Retracto y reintegros','Withdrawal and refunds')}</h2>
      <p>${t('Cuando corresponda el derecho de retracto, se puede ejercer dentro de ocho días hábiles desde el perfeccionamiento de la venta, por el medio de la contratación. Si ya recibiste el producto, conservá su estado y el comprobante. Se restituye el importe por el medio de pago en el plazo legal aplicable.','Where the right of withdrawal applies, it may be exercised within eight business days from conclusion of the sale through the purchase channel. If you already received the product, keep it in its original condition and retain proof of purchase. Refunds are issued through the payment method within the applicable legal period.')}</p>
      <h2>${t('Garantía y errores de entrega','Warranty and delivery issues')}</h2>
      <p>${t('Si recibís una pieza defectuosa o distinta a la que pediste, escribinos con tu comprobante y fotos del problema. Valtorino coordinará la revisión y, cuando corresponda, la corrección, el cambio o el reintegro sin costo de transporte por el error. Se respetan la garantía legal y tus derechos como consumidor.','If the item arrives defective or differs from your order, contact us with your receipt and photos of the issue. Valtorino will arrange review and, where appropriate, correction, replacement or refund without charging transport for the error. Statutory warranty and consumer rights apply.')}</p>
      <h2>${t('Cómo solicitar ayuda','How to ask for help')}</h2>
      <p>${t('Escribinos a','Message')} ${igLink} ${t('con el número de pedido. Te indicaremos dónde entregar o enviar la pieza y los pasos aplicables.','with your order number. We will explain where to deliver or send the item and the applicable next steps.')}</p>
      <p><a href="https://www.meic.go.cr/wp-content/uploads/2025/06/CharlaComercio-electronico-2025.pdf" target="_blank" rel="noopener noreferrer">${t('Guía de comercio electrónico del MEIC','MEIC e-commerce guidance')}</a></p></div>`;
  }
  function orderTotal(method, subtotal) { return subtotal+(method==='ship'?shippingCRC:0); }
  function displaySummary(method) {
    const subtotal = total();
    return `<div class="order-summary"><div><span>${t('Subtotal','Subtotal')}</span><span>${money(subtotal)}</span></div>
      <div><span>${method==='ship'?t('Envío','Shipping'):t('Retiro','Pickup')}</span><span>${method==='ship'?money(shippingCRC):t('Gratis','Free')}</span></div>
      <div><span>${t('Total de muestra','Demo total')}</span><span>${money(orderTotal(method, subtotal))}</span></div></div>`;
  }
  function checkoutPage() {
    if (receipt) {
      return heading(t('Pedido simulado','Simulated order'),t('Pedido registrado.','Order recorded.'),t('La simulación se completó en este dispositivo.','The simulation completed on this device.'))+
        `<div class="shell receipt-layout"><section class="paper-panel"><span class="status stock">${t('Confirmado','Confirmed')}</span>
          <h2>${t('Referencia','Reference')} ${esc(receipt.id)}</h2><p>${receipt.method==='pickup'?t('Retiro coordinado','Coordinated pickup'):t('Envío a Costa Rica','Shipping within Costa Rica')}</p>
          <p class="receipt-total">${t('Total de muestra','Demo total')} <strong>${money(receipt.total)}</strong></p>
          <p class="demo-note">${t('Esta referencia sirve para probar la tienda. No se cobró dinero ni se enviaron datos.','This reference is for testing the shop. No payment was taken and no data was sent.')}</p>
          <div class="button-row"><a class="button clear" href="#tienda">${t('Volver a la tienda','Back to the shop')}</a></div>
        </section>${editorialPhoto({file:'collection/empaque',alt:t('Una prenda verde envuelta en papel hueso con su etiqueta de Valtorino.','A forest-green garment wrapped in bone tissue with a Valtorino hangtag.')})}</div>`;
    }
    if (!cart.length) return heading(t('Bolsa','Bag'),t('Tu bolsa está vacía.','Your bag is empty.'))+
      `<div class="shell policy"><a class="button" href="#tienda">${t('Ver la colección','Browse the collection')}</a></div>`;
    if (total()<pickupMinimum) checkout.method='ship';
    const delivery = checkout.method==='ship';
    const provinces = [['San José','San José'],['Alajuela','Alajuela'],['Cartago','Cartago'],['Heredia','Heredia'],['Guanacaste','Guanacaste'],['Puntarenas','Puntarenas'],['Limón','Limón']];
    return heading(t('Modo de demostración','Demo mode'),t('Tu pedido.','Your order.'),t('Revisá los artículos, elegí la entrega y probá la confirmación.','Review the items, select delivery and test the confirmation.'))+
      `<div class="shell checkout"><aside class="paper-panel order-box"><h2>${t('Tu bolsa','Your bag')}</h2>
        ${cart.map(x=>`<p class="order-line">${x.qty} × ${esc(name(get(x.id)))} · ${esc(get(x.id).colors[x.color][lang])} · ${sizeText(x.size)}</p>`).join('')}
        ${cart.some(x=>get(x.id).state==='preorder')?`<p class="meta-note">${t('Incluye preventa. Plazo de producción por confirmar.','Includes a preorder item. Production lead time to be confirmed.')}</p>`:''}
        ${displaySummary(checkout.method)}${currency==='USD'?`<p class="meta-note">${t('Conversión de muestra','Demo conversion')}: ₡${demoRate} / USD.</p>`:''}
      </aside><form class="paper-panel" id="checkout-form"><h2>${t('Entrega','Delivery')}</h2>
        <label class="field">${t('Nombre de prueba','Test name')}<input name="name" type="text" required maxlength="80" autocomplete="off" value="${esc(checkout.name)}"></label>
        <label class="field">${t('Correo de prueba (opcional)','Test email (optional)')}<input name="email" type="email" maxlength="120" autocomplete="off" value="${esc(checkout.email)}" placeholder="prueba@example.com"></label>
        <fieldset class="choice"><legend>${t('Método de entrega','Delivery method')}</legend><div class="delivery-options">
          <label><input type="radio" name="method" value="ship"${delivery?' checked':''}><span>${t('Envío a todo Costa Rica','Shipping across Costa Rica')} · ${money(shippingCRC)}</span></label>
          <label><input type="radio" name="method" value="pickup"${!delivery?' checked':''}${total()<pickupMinimum?' disabled':''}><span>${t('Retiro coordinado en persona','Coordinated in-person pickup')} · ${t('Desde','From')} ${money(pickupMinimum)}</span></label>
        </div></fieldset>
        ${delivery?`<label class="field">${t('Provincia','Province')}<select name="province" required>${option('',t('Elegí una provincia','Choose a province'),checkout.province)}${provinces.map(([value,label])=>option(value,label,checkout.province)).join('')}</select></label>
        <label class="field">${t('Dirección de prueba','Test address')}<input name="address" type="text" required maxlength="160" autocomplete="off" value="${esc(checkout.address)}"></label>`:`<p class="meta-note">${t('El punto de retiro se coordinaría después de confirmar un pedido real.','The pickup point would be coordinated after confirming a real order.')}</p>`}
        <label><input name="agreed" type="checkbox" required${checkout.agreed?' checked':''}> ${t('Revisé las','I reviewed the')} <a class="text-link" href="#envios">${t('condiciones de envío y cambios','shipping and return terms')}</a>.</label>
      </form><section class="paper-panel confirm-box"><h2>${t('Confirmación','Confirmation')}</h2>
        <p>${t('Usá datos de prueba. El pedido se simula en este navegador y no se cobra.','Use test details. The order is simulated in this browser and no payment is taken.')}</p>
        <button class="button" type="submit" form="checkout-form">${t('Confirmar pedido simulado','Confirm simulated order')}</button>
      </section></div>`;
  }
  function drawBag() {
    bag.innerHTML = `<div class="bag-inner"><div class="bag-head"><h2 id="bag-title">${t('Tu bolsa','Your bag')}</h2><button class="icon-button" id="bag-close" type="button" aria-label="${t('Cerrar bolsa','Close bag')}">×</button></div>
      <div class="cart-items">${cart.length ? cart.map((line,i) => {
      const p=get(line.id);
      const photo = window.valtorinoGallery[p.id]?.[line.color]?.[0] || (line.color===0 ? window.valtorinoCovers[p.id] : null) || blank;
      return `<div class="cart-item"><img data-cart-product="${p.id}" data-cart-color="${line.color}" src="${photo}" alt="" width="63" height="63"><div><a href="#producto/${p.id}" data-bag-link><h3>${esc(name(p))}</h3></a>
      <p>${esc(p.colors[line.color][lang])} · ${sizeText(line.size)}${p.state==='preorder'?' · '+label(p.state):''}</p><div class="row-tools">
      <button class="icon-button" data-cart="${i}" data-change="-1" aria-label="${t('Quitar una unidad','Remove one unit')}">−</button><span>${line.qty}</span>
      <button class="icon-button" data-cart="${i}" data-change="1" aria-label="${t('Agregar una unidad','Add one unit')}"${line.qty>=9?' disabled':''}>+</button><button class="remove" data-cart="${i}" data-change="remove">${t('Quitar','Remove')}</button></div></div><strong>${money(p.price*line.qty)}</strong></div>`;
    }).join(''):`<p>${t('Todavía no hay productos en tu bolsa.','There are no items in your bag yet.')}</p>`}</div>
      <div class="bag-footer">${cart.length?bagSummary():`<a href="#tienda" data-bag-link class="button">${t('Explorar tienda','Explore shop')}</a>`}</div></div>`;
    if (bag.open) loadBagPhotos();
  }
  function bagSummary() {
    const subtotal = total();
    const remaining = pickupMinimum-subtotal;
    const pickup = remaining>0 ? t(`Te faltan ${money(remaining)} para habilitar el retiro gratis.`, `You’re ${money(remaining)} away from free pickup.`) :
      t('Tu bolsa ya califica para retiro gratis.','Your bag qualifies for free pickup.');
    return `<p class="pickup-note">${pickup}</p>
      ${cart.some(line=>get(line.id).state==='preorder')?`<p class="meta-note">${t('Incluye preventa. Fecha de entrega por confirmar.','Includes a preorder. Delivery date to be confirmed.')}</p>`:''}
      ${displaySummary('ship')}
      <a href="#pedido" data-bag-link class="button">${t('Continuar al pedido','Continue to order')}</a>`;
  }
  function loadBagPhotos() {
    for (const image of bag.querySelectorAll('[data-cart-product]')) {
      if (image.getAttribute('src')!==blank) continue;
      const {cartProduct,cartColor} = image.dataset;
      fetchGallery(get(cartProduct)).then(()=>{
        if (image.isConnected) image.src=window.valtorinoGallery[cartProduct][cartColor][0];
      }).catch(()=>{ /* The color label remains available if the image fails. */ });
    }
  }
  function openBag() {
    if (!bag.open) bag.showModal();
    loadBagPhotos();
  }
  function refreshCart() {
    persist();
    $('bag-count').textContent = '('+count()+')';
    window.valtorinoMotion?.pulse($('bag-count'));
    if (current()==='pedido' && !receipt) render(false);
    else drawBag();
  }
  function addProduct(p) {
    if (p.state==='soldout') return;
    if (!selected.size) {
      $('product-error').textContent=t('Elegí una talla para continuar.','Choose a size to continue.');
      content.querySelector('[data-size]')?.focus();
      return;
    }
    const existing=cart.find(x=>x.id===p.id && x.color===selected.color && x.size===selected.size);
    if (existing?.qty>=9) {
      $('product-error').textContent=t('Máximo de 9 unidades por variante en la demo.','Maximum 9 units per variant in this demo.');
      return;
    }
    if (existing) existing.qty+=1;
    else cart.push({id:p.id,color:selected.color,size:selected.size,qty:1});
    receipt=null;
    $('product-error').textContent='';
    refreshCart();
    openBag();
  }
  const current = () => location.hash==='#tienda/gorras' ? 'tienda' : location.hash.slice(1) || 'inicio';
  function applyCatalogLink() {
    if (location.hash==='#tienda/gorras') filters={...defaultFilters,category:'caps'};
  }
  function render(scroll = true) {
    const route = current();
    if (route==='content') return;
    releaseModel();
    const p = route.startsWith('producto/') ? get(route.split('/')[1]) : null;
    doc.documentElement.lang=t('es-CR','en');
    doc.title=(p?name(p)+' | Valtorino':'Valtorino | Puerto de Montaña');
    doc.querySelector('.skip-link').textContent=t('Ir al contenido','Skip to content');
    const keepMenu = !scroll && $('menu-toggle')?.getAttribute('aria-expanded')==='true';
    header(route);
    if (keepMenu) setMenu(true);
    purchaseObserver?.disconnect();
    if (p) {
      content.innerHTML=productPage(p);
      mountProduct(p);
      if(selected.model)openModel(p);
      fetchGallery(p).then(()=>applyGallery(p)).catch(()=>{
        if (current()==='producto/'+p.id && $('gallery-message')) $('gallery-message').textContent=t('No se pudo cargar esta galería. Recargá la página para reintentar.','The gallery failed to load. Reload the page to retry.');
      });
    } else if (route==='inicio') content.innerHTML=home();
    else if (route==='tienda') {content.innerHTML=catalogPage();catalogResults();}
    else if (route==='novedades') content.innerHTML=heading(t('Valtorino','Valtorino'),t('Novedades.','News.'),t('Agenda del club y próximas piezas.','Club calendar and upcoming pieces.'))+`<div class="shell catalog-main">${news()}</div>`;
    else if (route==='historia') content.innerHTML=historyPage();
    else if (route==='lookbook') content.innerHTML=lookbookPage();
    else if (route==='ruta') content.innerHTML=routePage();
    else if (route==='club') content.innerHTML=clubPage();
    else if (route==='garaje') content.innerHTML=garagePage();
    else if (route==='ayuda') content.innerHTML=helpPage();
    else if (['tallas','cuidados','envios','contacto'].includes(route)) content.innerHTML=policyPage(route);
    else if (route==='pedido') content.innerHTML=checkoutPage();
    else content.innerHTML=heading('Valtorino',t('Página no disponible.','Page unavailable.'))+`<div class="shell policy"><a class="button" href="#tienda">${t('Regresar a la tienda','Back to shop')}</a></div>`;
    footer();
    drawBag();
    syncCovers();
    if (scroll) { window.scrollTo(0,0); content.focus({preventScroll:true}); }
    window.valtorinoMotion?.mount(content, $('footer'), scroll);
  }
  function setMenu(open) {
    $('mainnav').classList.toggle('open',open);
    $('menu-toggle').setAttribute('aria-expanded',String(open));
  }
  doc.addEventListener('click',event=>{
    const element=event.target.closest('button,a,summary');
    if (!element) return;
    if (element.matches('.skip-link')) { event.preventDefault(); content.focus(); return; }
    if (element.id==='menu-toggle') {
      const open=element.getAttribute('aria-expanded')!=='true';
      setMenu(open);
      if (open) $('mainnav').querySelector('a')?.focus();
    }
    if (element.matches('.navlinks a') && $('menu-toggle').getAttribute('aria-expanded')==='true') setMenu(false);
    if (element.id==='bag-open') { drawBag(); openBag(); }
    if (element.id==='bag-close') bag.close();
    if (element.matches('[data-bag-link]')) bag.close();
    if (element.id==='clear-filters') { filters={...defaultFilters}; render(false); $('catalog-search').focus(); }
    if (element.id==='filter-toggle') toggleFilters(element.getAttribute('aria-expanded')!=='true');
    if (element.id==='filter-done') toggleFilters(false);
    if (element.hasAttribute('data-category')) setFilter('category',element.dataset.category);
    if (element.hasAttribute('data-remove-filter')) {
      const field=element.dataset.removeFilter;
      setFilter(field, defaultFilters[field]);
      (content.querySelector('[data-remove-filter]') || $('catalog-search')).focus();
    }
    const p=get(selected.id);
    if (p && current()==='producto/'+p.id) {
      if (element.hasAttribute('data-view')) chooseView(p, Number(element.dataset.view));
      if (element.id==='model-open')openModel(p);
      if (element.id==='model-close'){
        chooseView(p,selected.view);
        $('model-open').focus();
      }
      if (element.id==='model-save')saveModel(p);
      if (element.hasAttribute('data-model-action') && modelSession?.viewer){
        const action=element.dataset.modelAction;
        if(action==='zoomIn')modelSession.viewer.zoomIn();
        else if(action==='zoomOut')modelSession.viewer.zoomOut();
        else modelSession.viewer.pose(action);
      }
      if (element.matches('#product-detail > summary') && !$('product-detail').open) {
        event.preventDefault();
        chooseView(p,2);
        const photo=$('product-photo');
        if (photo.getBoundingClientRect().bottom<60) photo.scrollIntoView({block:'start'});
      }
      if (element.hasAttribute('data-color')) {
        selected.color=Number(element.dataset.color);
        content.querySelectorAll('[data-color]').forEach(button=>button.setAttribute('aria-pressed',String(button===element)));
        $('product-color').textContent=p.colors[selected.color][lang];
        applyGallery(p);
        recolorModel(p);
      }
      if (element.hasAttribute('data-size')) {
        selected.size=element.dataset.size;
        content.querySelectorAll('[data-size]').forEach(button=>button.setAttribute('aria-pressed',String(button===element)));
        $('product-error').textContent='';
        if (p.state!=='soldout') $('dock-add').textContent=dockLabel(p);
      }
      if (element.id==='add-product' || element.id==='dock-add') addProduct(p);
      if (element.id==='size-guide-open') $('size-dialog').showModal();
      if (element.id==='zoom-open') {
        setZoom(false);
        syncZoom($('product-photo'));
        $('zoom-dialog').showModal();
      }
      if (element.id==='zoom-factor') setZoom(element.getAttribute('aria-pressed')!=='true');
      if (element.hasAttribute('data-cycle')) { setZoom(false); cycleView(p, Number(element.dataset.cycle)); }
      if (element.hasAttribute('data-close-dialog')) $(element.dataset.closeDialog).close();
    }
    if (element.hasAttribute('data-garage') && get(element.dataset.garage)) {
      const id = element.dataset.garage;
      const wasSaved = garage.delete(id);
      if (!wasSaved) garage.add(id);
      persist();
      if (current() === 'garaje') {
        content.innerHTML = garagePage();
        syncCovers();
        window.valtorinoMotion?.observe(content);
        (content.querySelector('[data-garage]') || $('garage-shop')).focus();
      } else {
        element.setAttribute('aria-pressed', String(!wasSaved));
        element.textContent = garageLabel(!wasSaved);
        window.valtorinoMotion?.pulse(element);
      }
      showToast(wasSaved ? t('Pieza quitada de Mi Garaje', 'Piece removed from My Garage') : t('Pieza guardada en Mi Garaje', 'Piece saved to My Garage'));
    }
    if (element.hasAttribute('data-cart')) {
      const i=Number(element.dataset.cart);
      const line=cart[i];
      if (!line) return;
      if (element.dataset.change==='remove') cart.splice(i,1);
      else {
        line.qty=Math.min(9,line.qty+Number(element.dataset.change));
        if (line.qty<=0) cart.splice(i,1);
      }
      const change=element.dataset.change;
      refreshCart();
      const same=bag.querySelector(`[data-cart="${i}"][data-change="${change}"]:not(:disabled)`);
      (same || $('bag-close')).focus();
    }
  });
  doc.addEventListener('input',event=>{
    const target=event.target;
    if (target.id==='catalog-search') setFilter('q',target.value);
    if (target.form?.id==='checkout-form' && ['name','email','address'].includes(target.name)) checkout[target.name]=target.value;
  });
  doc.addEventListener('change',event=>{
    const target=event.target;
    if (target.id==='language' || target.id==='currency') {
      if (target.id==='language') lang=target.value;
      else currency=target.value;
      persist();
      render(false);
      $(target.id).focus();
    }
    if (target.id.startsWith('filter-')) setFilter(target.id.slice(7),target.value);
    if (target.form?.id==='checkout-form') {
      if (target.name==='agreed') checkout.agreed=target.checked;
      if (target.name==='province') checkout.province=target.value;
      if (target.name==='method') {
        checkout.method=target.value;
        render(false);
        doc.querySelector('[name="method"]:checked')?.focus();
      }
    }
  });
  doc.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || bag.open || content.querySelector('dialog[open]')) return;
    const menu=$('menu-toggle');
    if (menu?.getAttribute('aria-expanded')!=='true') return;
    setMenu(false);
    menu.focus();
  });
  doc.addEventListener('submit',event=>{
    if (event.target.id!=='checkout-form') return;
    event.preventDefault();
    if (!cart.length || !event.target.reportValidity()) return;
    const method=checkout.method==='pickup' && total()>=pickupMinimum?'pickup':'ship';
    receipt={id:'VAL-DEMO-'+Math.random().toString(36).slice(2,8).toUpperCase(),method,total:orderTotal(method,total())};
    cart=[];
    checkout={name:'',email:'',method:'ship',province:'',address:'',agreed:false};
    persist();
    render();
    showToast(t('Simulación completada','Simulation complete'));
  });
  bag.addEventListener('click',event=>{if (event.target===bag) bag.close();});
  window.addEventListener('hashchange',()=>{
    if (bag.open) bag.close();
    if (current()!=='pedido') receipt=null;
    applyCatalogLink();
    render();
  });
  applyCatalogLink();
  render(false);
  for (let part=1;part<=5;part+=1) {
    const script=doc.createElement('script');
    script.src='./assets/covers-'+part+'.js';
    script.onload=syncCovers;
    doc.head.append(script);
  }
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const loader = doc.querySelector('.loader');
    loader.classList.add('done');
    loader.setAttribute('aria-hidden', 'true');
  }));
})();
