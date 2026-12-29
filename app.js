/* قصر العطور — كتالوج قابل للتصفية (RTL / عربي)
   مصدر البيانات: products.json — ملف البيانات الوحيد، يُحرَّر هنا مباشرة */

(() => {
  'use strict';

  /* ---------- أدوات مساعدة ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  // Google Analytics 4 helper (safe if gtag is blocked or absent).
  const track = (event, params) => {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', event, params);
    } catch {}
  };
  const gaCurrency = () => String((DATA.meta && DATA.meta.currency) || 'ILS').toUpperCase();
  const gaItem = (p, qty = 1) => {
    const item = {
      item_id: String(p.sku || p.id),
      item_name: String(p.name || ''),
      item_brand: String(p.brand || ''),
      item_category: String(p.category || ''),
      quantity: qty,
    };
    if (p.price != null) item.price = Number(p.price);
    return item;
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // تطبيع النص العربي لتحسين البحث: إزالة التشكيل وتوحيد الألف والياء والتاء المربوطة.
  const norm = (s) => String(s)
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();

  const locale = () => (DATA.meta && DATA.meta.locale) || 'ar-EG-u-nu-latn';

  // كسور عند الحاجة فقط: 140 ₪ و 140.50 ₪ في التنسيق نفسه.
  const money = (n) =>
    new Intl.NumberFormat(locale(), {
      style: 'currency',
      currency: DATA.meta.currency || 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(n);

  // null في price يعني «السعر عند الطلب» ولا يدخل في مؤشر السعر.
  const priceText = (p) => (p.price == null ? 'السعر عند الطلب' : money(p.price));

  const label = (key) => String(key).replace(/-/g, ' ');

  const stars = (r) => {
    const full = Math.round(r);
    return '★★★★★'.slice(0, full) + '☆☆☆☆☆'.slice(0, 5 - full);
  };

  const isSale = (p) => p.compare_at_price != null && p.price != null && p.compare_at_price > p.price;
  const discount = (p) => isSale(p) ? Math.round((1 - p.price / p.compare_at_price) * 100) : 0;

  // الحزم: منتج يضم عدة منتجات بسعر واحد. BY_ID يُبنى بعد تحميل الكتالوج.
  let BY_ID = new Map();
  const isBundle = (p) => Array.isArray(p.bundle) && p.bundle.length > 0;
  const bundleMembers = (p) => (p.bundle || []).map((id) => BY_ID.get(String(id))).filter(Boolean);

  // صورة الحزمة: كولاج من صور المنتجات داخلها، يتغير التصميم حسب العدد.
  function collageHtml(p) {
    const imgs = bundleMembers(p).map((m) => m.images && m.images[0]).filter(Boolean).slice(0, 6);
    const n = imgs.length;
    if (!n) return imgTag(p);
    const cell = (src) => `<div class="cell"><img src="${esc(src)}" alt="" loading="lazy"></div>`;
    const blurCell = (src, cls) => `<div class="cell${cls ? ' ' + cls : ''}"><img class="fill" src="${esc(src)}" alt="" loading="lazy"><img class="photo" src="${esc(src)}" alt="" loading="lazy"></div>`;
    let inner;
    if (n === 1) inner = blurCell(imgs[0]);
    else if (n === 2) inner = imgs.map((s) => cell(s)).join('');
    else if (n === 3) inner = blurCell(imgs[0], 'big') + imgs.slice(1).map((s) => cell(s)).join('');
    else if (n === 5) inner = `<div class="col1">${imgs.slice(0, 3).map((s) => cell(s)).join('')}</div>`
      + `<div class="col2">${imgs.slice(3, 5).map((s) => cell(s)).join('')}</div>`;
    else inner = imgs.map((s) => cell(s)).join('');
    return `<div class="collage c${Math.min(Math.max(n, 2), 6)}">${inner}</div>`;
  }

  // الكمية: 0 = نفدت، null = متوفرة بكمية غير معلنة.
  const soldOut = (p) => p.stock === 0 || p.stock === '0';
  const lowStock = (p) => typeof p.stock === 'number' && p.stock > 0 && p.stock <= 8;

  // قواعد إظهار المنتجات نفسها الموجودة في visibility.py، حتى يتفق ما تعرضه الصفحة
  // مع ما يُرسل إلى كتالوج Meta. «visible» للمنتج يتقدّم على مفتاح meta.show_out_of_stock.
  const OFF_WORDS = new Set(['false', '0', 'no', 'off', '']);
  const truthy = (v) => (typeof v === 'string' ? !OFF_WORDS.has(v.trim().toLowerCase()) : Boolean(v));
  const isShown = (p, meta) => {
    if (p.visible != null) return truthy(p.visible);
    if (soldOut(p)) return truthy(meta.show_out_of_stock ?? true);
    return true;
  };

  // بديل محلي آمن إذا فشل رابط الصورة.
  const placeholder = (p) => {
    const hue = [...p.name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
    const initials = p.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${hue},32%,80%)"/><stop offset="1" stop-color="hsl(${(hue + 45) % 360},30%,62%)"/>
      </linearGradient></defs>
      <rect width="400" height="400" fill="url(#g)"/>
      <text x="200" y="220" font-family="Georgia,serif" font-size="110" fill="rgba(255,255,255,.72)"
            text-anchor="middle">${initials}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  const imgTag = (p, cls = '', eager = false) =>
    `<img class="${cls}" src="${esc(p.images[0])}" alt="${esc(p.name)}" loading="${eager ? 'eager' : 'lazy'}"${eager ? ' fetchpriority="high"' : ''}
      data-fallback="${esc(placeholder(p))}"
      onerror="this.onerror=null;this.src=this.dataset.fallback">`;

  // مصغّرة لمنتج له عدة صور: إطاران متطابقان نبدّل بينهما بتلاشٍ ناعم، وتُحمَّل كل صورة عند الطلب فقط.
  const rotThumb = (p) =>
    `<span class="thumb-rot" data-imgs="${esc(p.images.join('|'))}" data-idx="0" data-cur="0">
      ${imgTag(p, 'thumb-frame is-on')}
      <img class="thumb-frame" alt="" aria-hidden="true" loading="lazy"
        data-fallback="${esc(placeholder(p))}" onerror="this.onerror=null;this.src=this.dataset.fallback">
    </span>`;

  /* ---------- الحالة ---------- */
  const state = {
    q: '',
    brands: new Set(),
    categories: new Set(),
    attrs: {},          // مفتاح الخاصية -> مجموعة القيم
    min: 0,
    max: 0,
    sale: false,
    bundlesOnly: false,
    newOnly: false,
    alt: '',
    inStock: false,
    minRating: 0,
    sort: 'newest',
    view: 'grid',
  };

  let DATA = { meta: {}, products: [] };
  let FACETS = {};
  let ALT_INDEX = [];
  let ALT_BY_KEY = new Map();
  let bounds = { min: 0, max: 0 };
  let hasRatings = false;   // بعض المتاجر لا تحمل أي تقييمات — تُخفى مجموعة التقييم
  let newestAdded = '';     // مرجع شارة «جديد»: أحدث منتج في الكتالوج
  const CART_KEY = 'northline_cart';
  const MAX_QTY = 99;

  // السلة: معرّف المنتج -> الكمية. تُحفظ في التخزين المحلي وتُعاد قراءتها عند التشغيل.
  function readCart() {
    const map = new Map();
    try {
      const raw = JSON.parse(localStorage.getItem(CART_KEY) || '{}');
      Object.entries(raw).forEach(([id, qty]) => {
        const n = Math.round(Number(qty));
        if (Number.isFinite(n) && n > 0) map.set(Number(id), Math.min(MAX_QTY, n));
      });
    } catch { map.clear(); }
    localStorage.removeItem('northline_cart_count'); // نسخة قديمة كانت تخزن عدداً فقط
    return map;
  }

  let cart = readCart();

  // الخاصية قد تحمل أكثر من قيمة (منتج معروض بحجمين) فتُحفظ كمصفوفة في JSON.
  const attrValues = (p, key) => {
    const v = p.attributes && p.attributes[key];
    if (v == null) return [];
    return Array.isArray(v) ? v : [v];
  };
  const attrDisplay = (p, key) => attrValues(p, key).join('، ');

  /* ---------- اكتشاف عوامل التصفية من البيانات ---------- */
  function buildFacets() {
    const products = DATA.products;

    const count = (predicate) => {
      const map = new Map();
      for (const p of products) {
        const key = predicate(p);
        if (key == null) continue;
        (Array.isArray(key) ? key : [key]).forEach((k) => map.set(k, (map.get(k) || 0) + 1));
      }
      return map;
    };

    FACETS.brand = count((p) => p.brand);
    FACETS.category = count((p) => p.category);

    // كل مفتاح خصائص موجود في JSON يصبح مجموعة تصفية مستقلة.
    const keys = new Map();
    for (const p of products) {
      for (const k of Object.keys(p.attributes || {})) {
        keys.set(k, (keys.get(k) || 0) + 1);
      }
    }
    FACETS.attrKeys = [...keys.entries()]
      .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), locale()))
      .map(([k]) => k);

    FACETS.attrs = {};
    for (const k of FACETS.attrKeys) {
      FACETS.attrs[k] = count((p) => (p.attributes && p.attributes[k]) || null);
    }
    // الخاصية ذات القيمة الواحدة لا تصفي شيئاً — تُتجاهل.
    FACETS.attrKeys = FACETS.attrKeys.filter((k) => FACETS.attrs[k].size > 1);

    for (const k of FACETS.attrKeys) {
      if (!state.attrs[k]) state.attrs[k] = new Set();
    }

    const prices = products.map((p) => p.price).filter((n) => typeof n === 'number');
    const lo = prices.length ? Math.floor(Math.min(...prices) / 10) * 10 : 0;
    const hi = prices.length ? Math.ceil(Math.max(...prices) / 10) * 10 : 0;
    bounds = { min: lo, max: hi };
    state.min = lo;
    state.max = hi;

    hasRatings = products.some((p) => Number(p.reviews) > 0);
    newestAdded = products.map((p) => p.added).filter(Boolean).sort().reverse()[0]
      || DATA.meta.updated || '';
  }

  /* ---------- التصفية ---------- */
  function textMatch(p) {
    const attrs = Object.keys(p.attributes || {}).flatMap((k) => attrValues(p, k));
    const parts = [p.name, p.brand, p.category, p.sku, p.description, ...(p.tags || []), ...attrs];
    // الحزمة تُوجد بالبحث عن أي منتج داخلها.
    if (isBundle(p)) for (const m of bundleMembers(p)) parts.push(m.name, m.brand);
    const hay = norm(parts.join(' '));
    return norm(state.q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
  }

  // skip: اسم المجموعة التي يتم تجاهلها في الحساب، لتظهر الأعداد «ماذا سيحدث لو اخترت هذا».
  function matches(p, skip) {
    if (skip !== 'brand' && state.brands.size && !state.brands.has(p.brand)) return false;
    if (skip !== 'category' && state.categories.size && !state.categories.has(p.category)) return false;

    for (const [key, set] of Object.entries(state.attrs)) {
      if (key === skip || !set.size) continue;
      if (!attrValues(p, key).some((v) => set.has(v))) return false;
    }

    const priced = typeof p.price === 'number';
    if (skip !== 'price' && priced && (p.price < state.min || p.price > state.max)) return false;
    if (skip !== 'sale' && state.sale && !isSale(p)) return false;
    if (skip !== 'bundles' && state.bundlesOnly && !isBundle(p)) return false;
    if (skip !== 'new' && state.newOnly && !isNew(p)) return false;
    if (skip !== 'alt' && state.alt && !matchesAltFilter(p, state.alt)) return false;
    if (skip !== 'stock' && state.inStock && soldOut(p)) return false;
    if (skip !== 'rating' && state.minRating && p.rating < state.minRating) return false;
    if (state.q && !textMatch(p)) return false;
    return true;
  }

  function sortProducts(list) {
    const added = (p) => String(p.added || '');
    const by = {
      'price-asc': (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
      'price-desc': (a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity),
      rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviews || 0) - (a.reviews || 0),
      newest: (a, b) => added(b).localeCompare(added(a)),
      name: (a, b) => String(a.name).localeCompare(String(b.name), locale()),
      featured: (a, b) =>
        (Number(isSale(b)) - Number(isSale(a))) ||
        ((b.rating || 0) * Math.log10((b.reviews || 0) + 1) - (a.rating || 0) * Math.log10((a.reviews || 0) + 1)) ||
        added(b).localeCompare(added(a)),
    };
    return list.sort(by[state.sort] || by.featured);
  }

  /* ---------- واجهة التصفية ---------- */
  function chevron() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  }

  function facetShell(title, key, bodyHtml, collapsed = false) {
    return `<div class="facet${collapsed ? ' collapsed' : ''}" data-facet="${esc(key)}">
      <button class="facet-head" type="button" aria-expanded="${collapsed ? 'false' : 'true'}">
        <span class="facet-title">${esc(title)}</span>${chevron()}
      </button>
      <div class="facet-body">${bodyHtml}</div>
    </div>`;
  }

  function facetCount(group, value) {
    if (group === 'brand') return DATA.products.filter((p) => p.brand === value && matches(p, 'brand')).length;
    if (group === 'category') return DATA.products.filter((p) => p.category === value && matches(p, 'category')).length;
    if (group.startsWith('attr:')) {
      const key = group.slice(5);
      return DATA.products.filter((p) => attrValues(p, key).includes(value) && matches(p, key)).length;
    }
    if (group === 'sale') return DATA.products.filter((p) => isSale(p) && matches(p, 'sale')).length;
    if (group === 'stock') return DATA.products.filter((p) => !soldOut(p) && matches(p, 'stock')).length;
    if (group === 'rating') return DATA.products.filter((p) => p.rating >= Number(value) && matches(p, 'rating')).length;
    return 0;
  }

  function checkRow(group, value, n, checked, extra = false) {
    return `<label class="check${extra ? ' facet-extra' : ''}${n === 0 && !checked ? ' is-empty' : ''}"${extra ? ' hidden' : ''}>
      <input type="checkbox" data-group="${esc(group)}" value="${esc(value)}" ${checked ? 'checked' : ''}>
      <span>${esc(value)}</span><span class="n">${n}</span>
    </label>`;
  }

  // المجموعات الطويلة مثل العلامات التجارية (49 قيمة): بحث داخل المجموعة + زر «عرض المزيد».
  const LONG_GROUP = 12;
  const FACET_VISIBLE = 10;
  const facetSearch = (placeholder) =>
    `<input class="facet-search" type="search" placeholder="${esc(placeholder)}"
      aria-label="${esc(placeholder)}" autocomplete="off">
     <p class="facet-empty" hidden>لا تطابق في هذه المجموعة</p>`;

  function facetMore(hiddenCount) {
    return `<button class="facet-more" type="button" aria-expanded="false">
      <span class="facet-more-label">عرض المزيد</span>
      <span class="facet-more-n">+${hiddenCount}</span>
    </button>`;
  }

  // القيم بعد FACET_VISIBLE تبقى مخفية حتى يضغط المستخدم «عرض المزيد» أو يبحث داخل المجموعة.
  function valueRows(group, values, selected, searchPlaceholder) {
    const long = values.length > LONG_GROUP;
    const rows = values.map((v, i) =>
      checkRow(group, v, facetCount(group, v), selected.has(v), long && i >= FACET_VISIBLE)).join('');
    return (long ? facetSearch(searchPlaceholder) : '') + rows + (long ? facetMore(values.length - FACET_VISIBLE) : '');
  }

  // مجموعات التصفية المعروضة: العلامة التجارية، السعر، وخصائص المنتج (التصنيف).
  // الباقي مُخفى بطلب من المتجر ويمكن إعادته بحذف اسمه من هذه القائمة.
  // الموسم والاستعمال والاتجاه حُذفوا من البيانات نفسها، لا من الواجهة فقط.
  const HIDDEN_FACETS = new Set(['الفئة', 'التوفر', 'الحجم']);

  function renderFilters() {
    const groups = [];
    // يضيف مجموعة إلى الواجهة إلا إذا كانت مطلوباً إخفاؤها.
    const addFacet = (title, key, bodyHtml, collapsed = false) => {
      if (!HIDDEN_FACETS.has(title)) groups.push(facetShell(title, key, bodyHtml, collapsed));
    };

    // العلامات الأكثر منتجاتٍ أولاً ثم أبجدياً (باستثناء «حزمة» و«غير محدد» لأن للحزم زراً مستقلاً).
    const brandValues = [...FACETS.brand.keys()]
      .filter((b) => b !== 'حزمة' && b !== 'غير محدد')
      .sort((a, b) =>
        (FACETS.brand.get(b) - FACETS.brand.get(a)) || String(a).localeCompare(String(b), locale()));
    addFacet('العلامة التجارية', 'brand',
      valueRows('brand', brandValues, state.brands, 'بحث في العلامات التجارية'));

    const categoryValues = [...FACETS.category.keys()]
      .sort((a, b) => String(a).localeCompare(String(b), locale()));
    addFacet('الفئة', 'category',
      valueRows('category', categoryValues, state.categories, 'بحث في الفئات'));

    const priceBody = `
      <div class="price-ui">
        <div class="price-values"><b id="pv-min"></b><b id="pv-max"></b></div>
        <div class="range">
          <div class="track"></div><div class="fill" id="p-fill"></div>
          <input id="price-min" type="range" min="${bounds.min}" max="${bounds.max}" step="5" value="${state.min}" aria-label="أقل سعر">
          <input id="price-max" type="range" min="${bounds.min}" max="${bounds.max}" step="5" value="${state.max}" aria-label="أعلى سعر">
        </div>
        <div class="price-inputs">
          <label class="price-field"><span>من</span><input id="price-min-field" type="number" min="${bounds.min}" max="${bounds.max}" step="1" value="${state.min}" aria-label="أقل سعر"></label>
          <label class="price-field"><span>إلى</span><input id="price-max-field" type="number" min="${bounds.min}" max="${bounds.max}" step="1" value="${state.max}" aria-label="أعلى سعر"></label>
        </div>
      </div>`;
    addFacet('السعر', 'price', priceBody);

    // خيار المخزون لا معنى له إذا لم تكن هناك منتجات قد نفدت أصلاً.
    const stockRow = DATA.products.some(soldOut) ? `
      <label class="check"><input type="checkbox" data-group="stock" ${state.inStock ? 'checked' : ''}><span>متوفر في المخزون</span>
        <span class="n">${facetCount('stock', '')}</span></label>` : '';
    const availBody = `
      <label class="check"><input type="checkbox" data-group="sale" ${state.sale ? 'checked' : ''}><span>عليها تخفيضات</span>
        <span class="n">${facetCount('sale', '')}</span></label>${stockRow}`;
    addFacet('التوفر', 'availability', availBody);

    if (hasRatings) {
      const ratingBody = [4.5, 4.0, 3.5].map((r) => `
        <label class="check"><input type="checkbox" data-group="rating" value="${r}" ${state.minRating === r ? 'checked' : ''}>
          <span>${r.toFixed(1)} وأعلى ★</span>
          <span class="n">${facetCount('rating', r)}</span></label>`).join('');
      addFacet('التقييم', 'rating', ratingBody);
    }

    // الخصائص المخصصة مأخوذة مباشرة من JSON.
    for (let i = 0; i < FACETS.attrKeys.length; i++) {
      const key = FACETS.attrKeys[i];
      const values = [...FACETS.attrs[key].keys()].sort((a, b) =>
        String(a).localeCompare(String(b), locale(), { numeric: true }));
      const body = valueRows('attr:' + key, values, state.attrs[key], `بحث في ${label(key)}`);
      const collapsed = i >= 6 || values.length > 14;
      addFacet(label(key), key, body, collapsed);
    }

    $('#facet-groups').innerHTML = groups.join('');
    syncPriceUI();
  }

  function refreshFacets() {
    $$('#facet-groups input[type=checkbox]').forEach((input) => {
      const group = input.dataset.group;
      const value = input.value;
      let on = false;
      if (group === 'brand') on = state.brands.has(value);
      else if (group === 'category') on = state.categories.has(value);
      else if (group.startsWith('attr:')) on = !!state.attrs[group.slice(5)]?.has(value);
      else if (group === 'sale') on = state.sale;
      else if (group === 'stock') on = state.inStock;
      else if (group === 'rating') on = state.minRating === Number(value);
      input.checked = on;
      const row = input.closest('.check');
      if (row) {
        const n = row.querySelector('.n');
        const total = facetCount(group, value);
        if (n) n.textContent = total;
        row.classList.toggle('is-empty', total === 0 && !on);
      }
    });

    // لو كان أحد الفلاتر المختارة مخفياً خلف «عرض المزيد» نفتح المجموعة تلقائياً.
    $$('#facet-groups .facet').forEach((facet) => {
      if ($$('.facet-extra input:checked', facet).length) setFacetExpanded(facet, true);
    });
  }

  function syncPriceUI() {
    const pvMin = $('#pv-min'), pvMax = $('#pv-max');
    if (pvMin) pvMin.textContent = money(state.min);
    if (pvMax) pvMax.textContent = money(state.max);
    const lo = $('#price-min'), hi = $('#price-max');
    if (lo) lo.value = state.min;
    if (hi) hi.value = state.max;
    const fMin = $('#price-min-field'), fMax = $('#price-max-field');
    if (fMin) fMin.value = state.min;
    if (fMax) fMax.value = state.max;
    const fill = $('#p-fill');
    if (fill) {
      const span = bounds.max - bounds.min || 1;
      // خصائص منطقية حتى يعمل المؤشر بشكل صحيح في الاتجاهين LTR و RTL.
      fill.style.insetInlineStart = ((state.min - bounds.min) / span * 100) + '%';
      fill.style.insetInlineEnd = ((bounds.max - state.max) / span * 100) + '%';
    }
  }

  function activeFilters() {
    const chips = [];
    state.brands.forEach((v) => chips.push({ group: 'brand', value: v, text: v }));
    state.categories.forEach((v) => chips.push({ group: 'category', value: v, text: v }));
    for (const [key, set] of Object.entries(state.attrs)) {
      set.forEach((v) => chips.push({ group: 'attr:' + key, value: v, text: `${label(key)}: ${v}` }));
    }
    if (state.min > bounds.min || state.max < bounds.max) {
      chips.push({ group: 'price', value: '', text: `${money(state.min)} – ${money(state.max)}` });
    }
    if (state.sale) chips.push({ group: 'sale', value: '', text: 'عليها تخفيضات' });
    if (state.bundlesOnly) chips.push({ group: 'bundles', value: '', text: 'الحزم' });
    if (state.newOnly) chips.push({ group: 'new', value: '', text: 'جديد' });
    if (state.alt) chips.push({ group: 'alt', value: '', text: `بديل: ${state.alt}` });
    if (state.inStock) chips.push({ group: 'stock', value: '', text: 'متوفر' });
    if (state.minRating) chips.push({ group: 'rating', value: String(state.minRating), text: `${state.minRating.toFixed(1)} وأعلى ★` });
    if (state.q) chips.push({ group: 'q', value: '', text: `«${state.q}»` });
    return chips;
  }

  function renderChips() {
    const chips = activeFilters();
    $('#active-chips').innerHTML = chips.map((c) =>
      `<span class="chip">${esc(c.text)}<button type="button" data-group="${esc(c.group)}" data-value="${esc(c.value)}" aria-label="إزالة التصفية">
        <svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></span>`).join('');
    // الرقائق مثبَّتة في الشريط؛ يظهر زر «مسح الكل» معها فقط.
    $('.chips-row').hidden = chips.length === 0;
    $('#chips-clear').hidden = chips.length === 0;
    const fBadge = $('#filters-badge');
    if (fBadge) {
      fBadge.textContent = String(chips.length);
      fBadge.classList.toggle('is-empty', chips.length === 0);
    }
  }

  function renderQuickPills() {
    const host = $('#quick-pills');
    if (!host) return;
    const allCount = DATA.products.length;
    const bundleCount = DATA.products.filter(isBundle).length;
    const newCount = DATA.products.filter(isNew).length;
    const cats = FACETS.attrs && FACETS.attrs['التصنيف'] ? [...FACETS.attrs['التصنيف'].entries()] : [];
    const selectedCats = state.attrs['التصنيف'] || new Set();
    const isAllActive = !state.bundlesOnly && !state.newOnly && !selectedCats.size;

    const pills = [
      `<button type="button" class="quick-pill qp-alt${state.alt ? ' is-active' : ''}" data-open-alt><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.8 4.8L18.5 9.5l-4.7 1.7L12 16l-1.8-4.8-4.7-1.7 4.7-1.7Z"/></svg>ابحث عن بديل</button>`,
      `<button type="button" class="quick-pill${isAllActive && !state.alt ? ' is-active' : ''}" data-qp="all">الكل <span class="qp-n">${allCount}</span></button>`,
    ];
    if (bundleCount) {
      pills.push(`<button type="button" class="quick-pill${state.bundlesOnly ? ' is-active' : ''}" data-qp="bundles">الحزم <span class="qp-n">${bundleCount}</span></button>`);
    }
    if (newCount) {
      pills.push(`<button type="button" class="quick-pill${state.newOnly ? ' is-active' : ''}" data-qp="new">جديد <span class="qp-n">${newCount}</span></button>`);
    }
    for (const [val, n] of cats) {
      const on = selectedCats.has(val);
      pills.push(`<button type="button" class="quick-pill${on ? ' is-active' : ''}" data-qp="cat" data-qp-val="${esc(val)}">${esc(val)} <span class="qp-n">${n}</span></button>`);
    }
    host.innerHTML = pills.join('');
  }

  /* ---------- بطاقات المنتجات ---------- */
  function isNew(p) {
    // المتجر يؤرّخ المنتج برفع صورته، فالمرجع هو أحدث منتج في الكتالوج لا تاريخ بناء الملف.
    const days = (new Date(newestAdded) - new Date(p.added)) / 86400000;
    return days <= 30;
  }

  function cardHtml(p) {
    const specs = Object.keys(p.attributes || {}).slice(0, 3)
      .map((k) => `<li>${esc(label(k))}: ${esc(attrDisplay(p, k))}</li>`).join('');
    const badges = [];
    const badgesEnd = [];
    const disc = discount(p);
    if (isSale(p)) badges.push(`<span class="badge sale">خصم ${disc}%</span>`);
    if (soldOut(p)) badges.push('<span class="badge sold">نفدت الكمية</span>');
    else if (lowStock(p)) badges.push(`<span class="badge low">بقي ${p.stock} فقط</span>`);
    if (isBundle(p)) badgesEnd.push(`<span class="badge bundle">حزمة ×${bundleMembers(p).length}</span>`);

    const hotSale = isSale(p) && disc >= 25;

    return `<article class="card${isBundle(p) ? ' bundle' : ''}${isSale(p) ? ' onsale' : ''}${hotSale ? ' hot-sale' : ''}" data-id="${p.id}">
      <div class="card-media">
        <button class="media-open" type="button" data-quick="${p.id}"
                aria-label="عرض تفاصيل «${esc(p.name)}»">
          ${isBundle(p) ? collageHtml(p) : (p.images && p.images.length > 1 ? rotThumb(p) : imgTag(p))}
          <span class="quick" aria-hidden="true">عرض تفاصيل المنتج</span>
        </button>
        ${badges.length ? `<div class="badges">${badges.join('')}</div>` : ''}
        ${badgesEnd.length ? `<div class="badges-end">${badgesEnd.join('')}</div>` : ''}
        ${!isBundle(p) && p.images && p.images.length > 1 ? `<span class="photo-count" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/></svg>${p.images.length}</span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-meta">
          <p class="brand">${esc(p.brand)}</p>
          ${isNew(p) ? '<span class="new-pill">جديد</span>' : ''}
        </div>
        <h3 class="title">${esc(p.name)}</h3>
        ${hasRatings ? `<div class="stars"><span class="glyph">${stars(p.rating)}</span> ${p.rating.toFixed(1)} · ${p.reviews} تقييم</div>` : ''}
        <ul class="specs">${specs}</ul>
        <p class="desc">${esc(String(p.description || '').replace(/\s+:/g, ':'))}</p>
        <div class="card-foot">
          <div class="price">
            <span class="now${p.price == null ? ' on-request' : ''}">${priceText(p)}</span>
            ${isSale(p) ? `<span class="was">${money(p.compare_at_price)}</span>` : ''}
          </div>
          <button class="add" type="button" data-add="${p.id}" ${soldOut(p) ? 'disabled title="نفدت الكمية"' : ''}>
            <svg class="add-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="20" r="1.6"/><circle cx="17.5" cy="20" r="1.6"/><path d="M3 3h2.6l2.5 11.2a1.8 1.8 0 0 0 1.8 1.4h7.6a1.8 1.8 0 0 0 1.8-1.4L20.8 7H6.2"/></svg>
            <span class="add-label">${soldOut(p) ? 'نفدت الكمية' : 'أضف'}</span>
            <span class="add-qty" hidden></span>
          </button>
        </div>
      </div>
    </article>`;
  }

  function skeleton() {
    return `<div class="skeleton"><div class="sk-img"></div><div class="sk-line" style="width:45%"></div>
      <div class="sk-line" style="width:80%"></div><div class="sk-line" style="width:60%"></div></div>`;
  }

  function render() {
    const list = sortProducts(DATA.products.filter((p) => matches(p)));
    const grid = $('#grid');
    grid.className = 'grid' + (state.view === 'list' ? ' list-view' : '');
    grid.innerHTML = list.map(cardHtml).join('');

    const empty = $('#empty');
    empty.hidden = list.length > 0;

    const saleCount = list.filter(isSale).length;
    $('#count').innerHTML = `<b>${list.length}</b> منتج${saleCount ? ` · منها <b>${saleCount}</b> بتخفيضات` : ''}`;
    renderQuickPills();
    renderChips();
    persistState();
    syncAddButtons();
    initRotation();
  }

  /* ---------- تدوير صور المصغّرة ---------- */
  // المنتجات ذات الصور المتعددة تُبدّل صورتها: ببطء تلقائياً، وبسرعة عند مرور المؤشر أو التركيز.
  const ROTATE_TICK = 800;     // إيقاع الفحص بالمللي ثانية
  const ROTATE_EVERY = 4;      // كم فحصاً بين صورتين في الوضع العادي (≈3.2 ثانية)
  const ROTATE_MARGIN = 160;   // هامش فوق/تحت الشاشة تُعتبر به البطاقة ظاهرة
  let rotCards = [];
  let rotTimer = 0;
  let rotTick = 0;

  // ينقل المصغّرة إلى الصورة التالية: تُحمَّل في الإطار المخفي أولاً ثم يبدأ التلاشي (بلا وميض).
  function advanceThumb(el) {
    const urls = el.dataset.imgs ? el.dataset.imgs.split('|') : [];
    const frames = $$('.thumb-frame', el);
    if (urls.length < 2 || frames.length < 2) return;
    const cur = Number(el.dataset.cur) || 0;
    const nextFrame = frames[1 - cur];
    const nextIdx = (Number(el.dataset.idx) + 1) % urls.length;
    const seq = (el._rotSeq = (el._rotSeq || 0) + 1);
    const swap = () => {
      if (el._rotSeq !== seq) return;    // جاءت دورة أحدث — نتجاهل هذه
      el.dataset.cur = String(1 - cur);
      el.dataset.idx = String(nextIdx);
      frames[cur].classList.remove('is-on');
      nextFrame.classList.add('is-on');
    };
    // الصورة التالية محمّلة سلفاً (مجموعة من صورتين مثلاً) — لا داعي لانتظار التحميل.
    if (nextFrame.getAttribute('src') === urls[nextIdx]) { swap(); return; }
    nextFrame.onload = swap;
    nextFrame.src = urls[nextIdx];
  }

  function rotationTick() {
    const modal = $('#modal');
    // بلا تدوير في تبويب مخفي أو خلف نافذة التفاصيل.
    if (document.hidden || (modal && !modal.hidden)) return;
    // البطاقات الظاهرة فقط (بهامش) — القراءة أولاً ثم التعديل، بلا إجهاد للتخطيط.
    const top = -ROTATE_MARGIN, bottom = window.innerHeight + ROTATE_MARGIN;
    const visible = [];
    for (const el of rotCards) {
      const r = el.getBoundingClientRect();
      if (r.bottom > top && r.top < bottom) visible.push(el);
    }
    if (!visible.length) return;
    rotTick++;
    visible.forEach((el, i) => {
      const every = el._hot ? 1 : ROTATE_EVERY;   // أسرع مع التحويم
      if ((rotTick + i) % every === 0) advanceThumb(el);
    });
  }

  function initRotation() {
    rotCards = reducedMotion() ? [] : $$('#grid .thumb-rot');
    rotTick = 0;
    if (!rotTimer && rotCards.length) rotTimer = setInterval(rotationTick, ROTATE_TICK);
  }

  /* ---------- نافذة التفاصيل ---------- */
  // الرابط دائماً قابل للمشاركة: عند فتح نافذة منتج يُضاف p=<id> إلى الهاش،
  // وزر الرجوع في المتصفح يغلق النافذة، وفتح رابط منتج يفتح النافذة مباشرة.
  function pFromHash() {
    const q = new URLSearchParams(location.hash.replace(/^#/, ''));
    const id = Number(q.get('p'));
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  const DEFAULT_TITLE = document.title;

  function productSlug(p) {
    const pid = String(p.id || '').trim();
    const isB = isBundle(p);
    let s = String(p.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64).replace(/-+$/g, '');
    if (!s) s = isB ? 'bundle' : 'perfume';
    if (s.endsWith('-' + pid) || s === pid) return s;
    return `${s}-${pid}`;
  }

  function productPagePath(p) {
    return `/p/${productSlug(p)}/`;
  }

  function storeName() {
    return (DATA && DATA.meta && DATA.meta.store) || 'قصر العطور';
  }

  // معرّف المنتج المعروض حالياً في النافذة (أو null).
  let openProductId = null;

  const safeFragranticaUrl = (u) => {
    const s = String(u || '').trim();
    if (/^https:\/\/(www\.)?fragranticarabia\.com\/perfumes?\/[^\s"'<>]+$/i.test(s)) {
      return s.replace(/^https:\/\/(www\.)?fragranticarabia\.com\/perfumes?\//i, 'https://www.fragranticarabia.com/perfumes/');
    }
    if (/^https:\/\/(www\.)?fragrantica\.com\/perfumes?\/[^\s"'<>]+$/i.test(s)) {
      return s.replace(/^https:\/\/(www\.)?fragrantica\.com\/perfumes?\//i, 'https://www.fragranticarabia.com/perfumes/');
    }
    return '';
  };

  function openModal(id, push = true) {
    const p = DATA.products.find((x) => x.id === Number(id));
    if (!p) return;
    if (isBundle(p)) return openBundleModal(p, push);
    openProductId = Number(p.id);
    const images = p.images && p.images.length ? p.images : [null];
    const rows = Object.keys(p.attributes || {})
      .map((k) => `<tr><th>${esc(label(k))}</th><td>${esc(attrDisplay(p, k))}</td></tr>`).join('');
    const meta = DATA.meta || {};
    const waDigits = meta.whatsapp ? String(meta.whatsapp).replace(/\D/g, '') : '';
    const fragUrl = safeFragranticaUrl(p.fragrantica);
    const subActions = [];
    if (waDigits) subActions.push(`<a class="modal-sub-btn wa" href="https://wa.me/${esc(waDigits)}?text=${encodeURIComponent(`مرحباً، أستفسر عن: ${p.name}`)}" target="_blank" rel="noopener noreferrer">اطلب عبر واتساب</a>`);
    subActions.push(`<button type="button" class="modal-sub-btn" data-share-url>نسخ رابط المنتج</button>`);
    subActions.push(`<a class="modal-sub-btn" href="${esc(productPagePath(p))}">صفحة المنتج</a>`);
    const fragBtn = fragUrl
      ? `<a class="modal-sub-btn frag" href="${esc(fragUrl)}" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/></svg>
          عرض العطر على Fragrantica
        </a>` : '';
    const descClean = String(p.description || '').replace(/\s+:/g, ':');

    $('#modal-body').innerHTML = `<div class="modal-grid">
      <div class="gallery">
        <div class="main">
          ${imgTag(p)}
          ${images.length > 1 ? `
            <button type="button" class="gallery-nav prev" data-gallery-nav="-1" aria-label="الصورة السابقة"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>
            <button type="button" class="gallery-nav next" data-gallery-nav="1" aria-label="الصورة التالية"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button>
            <span class="gallery-counter" id="gallery-counter">1 / ${images.length}</span>` : ''}
        </div>
        ${images.length > 1 ? `<div class="thumbs">${images.map((src, i) =>
          `<button type="button" data-thumb="${i}" class="${i === 0 ? 'is-active' : ''}" aria-label="صورة ${i + 1}">
            <img src="${esc(src)}" alt="" loading="lazy" data-fallback="${esc(placeholder(p))}"
              onerror="this.onerror=null;this.src=this.dataset.fallback"></button>`).join('')}</div>` : ''}
      </div>
      <div class="detail">
        <p class="brand">${esc(p.brand)} · <span class="sku">${esc(p.sku)}</span></p>
        <h2 id="modal-title">${esc(p.name)}</h2>
        ${hasRatings ? `<div class="stars"><span class="glyph">${stars(p.rating)}</span> ${p.rating.toFixed(1)} من ${p.reviews} تقييماً</div>` : ''}
        <p class="desc">${esc(descClean)}</p>
        <div class="price">
          <span class="now${p.price == null ? ' on-request' : ''}">${priceText(p)}</span>
          ${isSale(p) ? `<span class="was">${money(p.compare_at_price)}</span>
            <span class="badge sale">خصم ${discount(p)}%</span>` : ''}
        </div>
        <p class="stock-line ${soldOut(p) ? 'out' : ''}"><span class="dot"></span>${
          soldOut(p) ? 'نفدت الكمية' : (p.stock == null ? 'متوفر' : `متوفر (${p.stock})`)}</p>
        <table class="spec-table"><tbody>${rows}</tbody></table>
        <div class="tags">${(p.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
        <div class="modal-actions">
          <button class="btn wide" type="button" data-add="${p.id}" ${soldOut(p) ? 'disabled' : ''}>
            ${soldOut(p) ? 'نفدت الكمية' : 'أضف إلى السلة'}</button>
          <div class="modal-sub-actions">${subActions.join('')}</div>
          ${fragBtn}
        </div>
      </div>
    </div>`;

    $('#modal').hidden = false;
    syncAddButtons();
    lockScroll();
    track('view_item', {
      currency: gaCurrency(),
      value: p.price != null ? Number(p.price) : 0,
      items: [gaItem(p, 1)],
    });

    // رابط المشاركة: الهاش الحالي بعد إضافة p=<id> (يدخل سجل الرجوع كي يغلقه زر الرجوع).
    if (push) {
      const q = new URLSearchParams(location.hash.replace(/^#/, ''));
      q.set('p', String(openProductId));
      try { history.pushState(null, '', '#' + q.toString()); }
      catch { location.hash = 'p=' + openProductId; }
    }
    document.title = `${p.name} — ${storeName()}`;

    const selectGalleryIdx = (idx) => {
      const i = (idx + images.length) % images.length;
      const main = $('#modal .gallery .main img');
      main.src = images[i];
      main.onerror = () => { main.src = placeholder(p); };
      $$('#modal .thumbs button').forEach((b, k) => b.classList.toggle('is-active', k === i));
      const ctr = $('#gallery-counter');
      if (ctr) ctr.textContent = `${i + 1} / ${images.length}`;
    };
    $$('#modal .thumbs button').forEach((btn) => {
      btn.addEventListener('click', () => selectGalleryIdx(Number(btn.dataset.thumb)));
    });
    $$('#modal [data-gallery-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = $$('#modal .thumbs button').findIndex((b) => b.classList.contains('is-active'));
        selectGalleryIdx((cur < 0 ? 0 : cur) + Number(btn.dataset.galleryNav));
      });
    });
  }

  function openBundleModal(p, push) {
    const members = bundleMembers(p);
    const sum = members.reduce((a, m) => a + (m.price ?? 0), 0);
    const rows = members.map((m) => `
      <button type="button" class="bundle-row" data-quick="${m.id}" title="عرض تفاصيل ${esc(m.name)}">
        <img src="${esc(m.images && m.images[0] || placeholder(m))}" alt="" loading="lazy">
        <span class="bundle-row-name">${esc(m.name)}</span>
        ${m.price != null ? `<span class="bundle-row-price">${money(m.price)}</span>` : ''}
      </button>`).join('');
    const wa = String((DATA.meta || {}).whatsapp || '').replace(/\D/g, '');
    const bundleSub = [];
    if (wa) bundleSub.push(`<a class="modal-sub-btn wa" href="https://wa.me/${esc(wa)}?text=${encodeURIComponent(`مرحباً، أستفسر عن حزمة: ${p.name}`)}" target="_blank" rel="noopener noreferrer">اطلب عبر واتساب</a>`);
    bundleSub.push(`<button type="button" class="modal-sub-btn" data-share-url>نسخ رابط الحزمة</button>`);
    bundleSub.push(`<a class="modal-sub-btn" href="${esc(productPagePath(p))}">صفحة الحزمة</a>`);

    $('#modal-body').innerHTML = `<div class="modal-grid">
      <div class="gallery">
        <div class="main bundle-main">${collageHtml(p)}</div>
      </div>
      <div class="detail">
        <p class="brand">${esc(p.brand)} · <span class="sku">${esc(p.sku || '')}</span></p>
        <h2 id="modal-title">${esc(p.name)}</h2>
        <p class="desc">حزمة تضم ${members.length} منتجات أصلية بسعر واحد:</p>
        <div class="bundle-rows">${rows}</div>
        <div class="price">
          <span class="now">${priceText(p)}</span>
          ${sum > 0 && p.price != null && sum > p.price ? `<span class="was">${money(sum)}</span>
            <span class="badge sale">وفّر ${money(sum - p.price)}</span>` : ''}
        </div>
        <p class="stock-line ${soldOut(p) ? 'out' : ''}"><span class="dot"></span>${
          soldOut(p) ? 'نفدت الكمية' : 'الحزمة متوفرة'}</p>
        <div class="modal-actions">
          <button class="btn wide" type="button" data-add="${p.id}" ${soldOut(p) ? 'disabled' : ''}>
            ${soldOut(p) ? 'نفدت الكمية' : 'أضف الحزمة إلى السلة'}</button>
          <div class="modal-sub-actions">${bundleSub.join('')}</div>
        </div>
      </div>
    </div>`;

    $('#modal').hidden = false;
    openProductId = Number(p.id);
    syncAddButtons();
    lockScroll();
    track('view_item', {
      currency: gaCurrency(),
      value: p.price != null ? Number(p.price) : 0,
      items: [gaItem(p, 1)],
    });
    if (push) {
      const q = new URLSearchParams(location.hash.replace(/^#/, ''));
      q.set('p', String(p.id));
      try { history.pushState(null, '', '#' + q.toString()); }
      catch { location.hash = 'p=' + p.id; }
    }
    document.title = `${p.name} — ${storeName()}`;
  }

  function closeModal(fromPop) {
    const wasOpen = !$('#modal').hidden;
    $('#modal').hidden = true;
    openProductId = null;
    lockScroll();
    if (wasOpen && !fromPop) {
      document.title = DEFAULT_TITLE;
      // الرجوع بخطوة واحدة كي يستهلك سجل الرجوع الذي أنشأه فتح النافذة.
      if (pFromHash() != null) history.back();
    }
  }

  // زر الرجوع / زر التقدّم: اقرأ الهاش وافتح أو أغلق النافذة تبعاً له.
  addEventListener('popstate', () => {
    const id = pFromHash();
    if (id != null && DATA && DATA.products.some((x) => x.id === id)) {
      openModal(id, false);
    } else {
      closeModal(true);
    }
  });

  /* ---------- السلة ---------- */
  const cartUnits = () => [...cart.values()].reduce((a, b) => a + b, 0);

  function cartLines() {
    const lines = [];
    cart.forEach((qty, id) => {
      const p = DATA.products.find((x) => x.id === id);
      if (p) lines.push({ p, qty });
    });
    return lines;
  }

  function updateCartBadge() {
    // لا تظهر الشارة إلا عندما يوجد منتجات في السلة.
    const n = cartUnits();
    const el = $('#cart-count');
    el.textContent = String(n);
    el.classList.toggle('is-empty', n === 0);
  }

  function saveCart() {
    const obj = {};
    cart.forEach((qty, id) => { obj[id] = qty; });
    localStorage.setItem(CART_KEY, JSON.stringify(obj));
    updateCartBadge();
    syncAddButtons();
    renderCart();
  }

  function addToCart(id, delta = 1) {
    const p = DATA.products.find((x) => x.id === Number(id));
    if (!p || soldOut(p)) return;
    const prev = cart.get(p.id) || 0;
    const qty = prev + delta;
    if (qty <= 0) cart.delete(p.id);
    else cart.set(p.id, Math.min(MAX_QTY, qty));
    saveCart();
    const diff = (cart.get(p.id) || 0) - prev;
    if (diff > 0) {
      track('add_to_cart', {
        currency: gaCurrency(),
        value: p.price != null ? Number(p.price) * diff : 0,
        items: [gaItem(p, diff)],
      });
    } else if (diff < 0) {
      const removed = Math.abs(diff);
      track('remove_from_cart', {
        currency: gaCurrency(),
        value: p.price != null ? Number(p.price) * removed : 0,
        items: [gaItem(p, removed)],
      });
    }
    if (delta > 0) {
      toast(`تمت إضافة «${p.name}» إلى السلة`);
      $$(`[data-add="${p.id}"].add`).forEach((btn) => {
        btn.classList.remove('is-pop');
        void btn.offsetWidth;
        btn.classList.add('is-pop');
      });
    }
  }

  function removeLine(id) {
    const numId = Number(id);
    const p = DATA.products.find((x) => x.id === numId);
    const prev = cart.get(numId) || 0;
    cart.delete(numId);
    saveCart();
    if (p && prev > 0) {
      track('remove_from_cart', {
        currency: gaCurrency(),
        value: p.price != null ? Number(p.price) * prev : 0,
        items: [gaItem(p, prev)],
      });
    }
    if (p) toast(`أُزيل «${p.name}» من السلة`);
  }

  function clearCart() {
    if (!cart.size) return;
    cart.clear();
    saveCart();
    toast('مسحت السلة');
  }

  // أزرار «أضف» تعكس محتوى السلة الحالي.
  function syncAddButtons() {
    $$('[data-add]').forEach((btn) => {
      const qty = cart.get(Number(btn.dataset.add)) || 0;
      const inCart = qty > 0;
      btn.classList.toggle('has-qty', inCart);
      if (btn.disabled) return;
      const base = btn.closest('.card') ? 'أضف' : 'أضف إلى السلة';
      const text = inCart ? `في السلة (${qty})` : base;
      const label = btn.querySelector('.add-label');
      if (label) label.textContent = text; else btn.textContent = text;
      const qtyEl = btn.querySelector('.add-qty');
      if (qtyEl) { qtyEl.textContent = String(qty); qtyEl.hidden = !inCart; }
    });
  }

  function cartWhatsAppUrl(lines, total) {
    const meta = DATA.meta || {};
    const digits = String(meta.whatsapp || '').replace(/\D/g, '');
    if (!digits || !lines.length) return '';
    const rows = lines.map(({ p, qty }) =>
      `• ${p.name} (${p.sku}) × ${qty} — ${p.price == null ? 'السعر عند الطلب' : money(p.price * qty)}`);
    const text = `طلب من كتالوج ${meta.store || 'الكتالوج'}:\n${rows.join('\n')}\n`
      + `الإجمالي: ${money(total)} · عدد القطع: ${cartUnits()}`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  function renderCart() {
    const lines = cartLines();
    const body = $('#cart-body');

    body.innerHTML = lines.length ? lines.map(({ p, qty }) => `
      <div class="cart-line">
        <button class="cart-thumb" type="button" data-quick="${p.id}"
                aria-label="عرض تفاصيل «${esc(p.name)}»">${imgTag(p)}</button>
        <div class="cart-info">
          <p class="name">${esc(p.name)}</p>
          <p class="meta">${esc(p.brand)}${isBundle(p)
            ? ` · حزمة من ${bundleMembers(p).length}`
            : ` · <span class="sku">${esc(p.sku)}</span>`}</p>
          <p class="unit">${priceText(p)}${isSale(p) ? ` <span class="was">${money(p.compare_at_price)}</span>` : ''}</p>
        </div>
        <div class="cart-side">
          <div class="qty">
            <button type="button" data-cart-dec="${p.id}" aria-label="تقليل الكمية">&minus;</button>
            <span>${qty}</span>
            <button type="button" data-cart-inc="${p.id}" aria-label="زيادة الكمية">+</button>
          </div>
          <p class="line-total">${p.price == null ? '—' : money(p.price * qty)}</p>
          <button class="remove" type="button" data-cart-remove="${p.id}">إزالة</button>
        </div>
      </div>`).join('')
      : `<div class="cart-blank">
           <span class="cart-blank-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="20" r="1.6"/><circle cx="17.5" cy="20" r="1.6"/><path d="M3 3h2.6l2.5 11.2a1.8 1.8 0 0 0 1.8 1.4h7.6a1.8 1.8 0 0 0 1.8-1.4L20.8 7H6.2"/></svg></span>
           <p>السلة فارغة حالياً</p>
           <p class="hint">اختر عطرك المفضل من الكتالوج واضغط زر السلة لإضافته.</p>
           <button type="button" class="btn" data-cart-close>تصفّح الكتالوج</button>
         </div>`;

    const priced = lines.filter((l) => l.p.price != null);
    const total = priced.reduce((a, l) => a + l.p.price * l.qty, 0);
    const saved = priced.reduce((a, l) => a + (isSale(l.p) ? (l.p.compare_at_price - l.p.price) * l.qty : 0), 0);
    const onRequest = lines.length - priced.length;

    $('#cart-lines-label').textContent = lines.length ? `· ${lines.length} منتج` : '';
    $('#cart-units').textContent = cartUnits();
    $('#cart-total').textContent = priced.length ? money(total) : '—';
    $('#cart-save').textContent = money(saved);
    $('#cart-save-row').hidden = saved <= 0;
    $('#cart-request').textContent = `${onRequest} منتج`;
    $('#cart-request-row').hidden = onRequest === 0;

    const url = cartWhatsAppUrl(lines, total);
    const checkout = $('#cart-checkout');
    checkout.href = url;
    checkout.hidden = !url;
    $('#cart-clear').hidden = lines.length === 0;
    $('.cart-foot').hidden = lines.length === 0;
    $('#cart-note').textContent = lines.length
      ? 'يُرسل الطلب إلى المتجر عبر واتساب ليؤكد البائع السعر والتوفر قبل الدفع.' : '';
  }

  function openCart() {
    renderCart();
    $('#cart-drawer').hidden = false;
    lockScroll();
    const lines = cartLines();
    if (lines.length) {
      const total = lines.reduce((a, l) => a + (l.p.price != null ? l.p.price * l.qty : 0), 0);
      track('view_cart', {
        currency: gaCurrency(),
        value: total,
        items: lines.map(({ p, qty }) => gaItem(p, qty)),
      });
    }
  }

  function closeCart() {
    $('#cart-drawer').hidden = true;
    lockScroll();
  }

  // التمرير مقفل ما دامت نافذة التفاصيل أو السلة أو مساعد البدائل مفتوحة.
  function lockScroll() {
    const open = !$('#modal').hidden || !$('#cart-drawer').hidden || !$('#alt-modal').hidden;
    document.body.style.overflow = open ? 'hidden' : '';
  }

  /* ---------- ابحث عن بديل (Find Alternative) ---------- */
  const stripAccents = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const normAlt = (s) => norm(stripAccents(s))
    .replace(/[’'`´"]/g, '')
    .replace(/[^a-z0-9\u0621-\u064A]+/g, ' ')
    .trim();

  // قاموس مرادفات عربي/إنجليزي لأشهر الدور والعطور لتسهيل البحث بأي لغة أو تهجئة.
  const ALT_ALIASES = [
    ['creed', 'كريد'],
    ['aventus', 'افنتوس افينتوس أفنتوس أفينتوس افنتس'],
    ['absolu', 'ابسولو أبسولو'],
    ['green irish tweed', 'جرين ايرش تويد غرين ايرش'],
    ['silver mountain water', 'سلفر ماونتن سيلفر ماونتن'],
    ['centaurus', 'سينتاوروس سنتوروس'],
    ['louis vuitton', 'لويس فيتون لوي فيتون lv'],
    ['imagination', 'ايماجنيشن اماجنيشن ايماجينيشن'],
    ['afternoon swim', 'افترنون سويم'],
    ['pacific chill', 'باسيفيك تشيل'],
    ['ombre nomade', 'امبري نوماد نوماد عود نوماد'],
    ['xerjoff', 'زيرجوف زيرجف سيرجوف'],
    ['erba pura', 'ايربا بورا ايربا بيورا اربا بورا'],
    ['naxos', 'ناكسوس نكسوس'],
    ['torino21', 'تورينو 21 تورينو21 torino 21'],
    ['alexandria', 'الكسندريا اسكندرية'],
    ['40 knots', '40 نوتس فورتي نوتس'],
    ['paco rabanne', 'باكو رابان'],
    ['invictus', 'انفكتس انفيكتوس انفكتوس'],
    ['chanel', 'شانيل'],
    ['bleu de chanel', 'بلو دي شانيل بلو شانيل'],
    ['dior', 'ديور'],
    ['sauvage', 'سوفاج سافاج'],
    ['homme intense', 'هوم انتنس'],
    ['giorgio armani', 'ارماني أرماني جورجيو ارماني'],
    ['stronger with you', 'سترونغر سترونجر سترونغر وذ يو swy'],
    ['acqua di gio', 'اكوا دي جيو اكوا ديجيو'],
    ['baccarat rouge', 'بكرات روج بكارات روج باكارا روج br540 mfk maison francis kurkdjian'],
    ['parfums de marly', 'دي مارلي ديمارلي بارفيومز دي مارلي pdm'],
    ['althair', 'التير التاير ألتير ألتايار'],
    ['layton', 'ليتون لايتون'],
    ['greenley', 'جرينلي غرينلي'],
    ['perseus', 'برسيوس بيرسيوس'],
    ['kilian', 'كيليان'],
    ['angels share', 'انجلز شير انجل شير أنجلز شير'],
    ['smoking hot', 'سموكينج هوت'],
    ['tom ford', 'توم فورد tf'],
    ['ombre leather', 'امبري ليذر أومبري ليذر'],
    ['tobacco vanille', 'توباكو فانيل توباكو فانيلا'],
    ['tuscan leather', 'توسكان ليذر'],
    ['bvlgari', 'بولغاري بولغري بلغاري bulgari'],
    ['tygar', 'تايجر تايغر تيغر'],
    ['ysl', 'واي اس ال سان لوران ايف سان لوران yves saint laurent'],
    ['myslf', 'ماي سلف مايسلف myself'],
    ['jean paul gaultier', 'جان بول غوتييه جان بول jpg'],
    ['le male', 'لو مال لي ميل'],
    ['ultra male', 'الترا ميل الترا مال'],
    ['scandal', 'سكاندال سكاندل'],
    ['le beau', 'لو بو لي بو'],
    ['amouage', 'امواج أمواج'],
    ['reflection', 'رفلكشن ريفلكشن'],
    ['orto parisi', 'اورتو باريسي'],
    ['megamare', 'ميجامير ميغامير ميجامار'],
    ['byredo', 'بايريدو بيريدو'],
    ['bal d afrique', 'بال دافريك بال دي افريك افريك'],
    ['god of fire', 'جود اوف فاير قود اوف فاير اله النار shl stephane humbert lucas'],
    ['sun gria', 'سنغريا سانغريا sungria'],
    ['lorenzo pazzaglia', 'لورينزو بازاليا'],
    ['initio', 'انيشيو انيتيو'],
    ['side effect', 'سايد افكت'],
    ['nishane', 'نيشاني'],
    ['hacivat', 'هاشيفات هاسيفات'],
    ['ganymede', 'جانيميد غانيميد'],
    ['bois imperial', 'بويس امبريال بوا امبريال'],
    ['black afgano', 'بلاك افغانو بلاك افغاني'],
    ['arabians tonka', 'اريبيان تونكا عربيان تونكا'],
    ['halfeti', 'هالفيتي حالفيتي'],
    ['gris charnel', 'جري شارنيل غري شارنيل'],
    ['the one', 'ذا ون dolce gabbana d&g'],
    ['born in roma', 'بورن ان روما فالنتينو'],
    ['givenchy', 'جيفنشي'],
    ['gentleman', 'جنتلمان'],
    ['gucci', 'غوتشي قوتشي'],
    ['vanilla powder', 'فانيلا باودر'],
    ['jazz club', 'جاز كلوب'],
    ['never ending summer', 'نيفر ايندنج سمر'],
    ['blonde amber', 'بلوند عنبر'],
    ['thomas kosmala', 'توماس كوسمالا no 4'],
  ];

  const ALT_CANON = new Map([
    ['mfk baccarat rouge 540', 'MFK Baccarat Rouge 540'],
    ['maison francis kurkdjian baccarat rouge 540', 'MFK Baccarat Rouge 540'],
    ['ysl myself', 'YSL MYSLF'],
    ['ysl myslf', 'YSL MYSLF'],
    ['thomas kosmala no 4', 'Thomas Kosmala No. 4 Apres L\'Amour'],
    ['thomas kosmala no 4 apres l amour', 'Thomas Kosmala No. 4 Apres L\'Amour'],
    ['parfums de marly althair', 'Parfums de Marly Althaïr'],
    ['penhaligons halfeti cedar', 'Penhaligon\'s Halfeti Cedar'],
    ['penhaligon s halfeti cedar', 'Penhaligon\'s Halfeti Cedar'],
  ]);

  function canonicalOriginal(raw) {
    const clean = String(raw || '').trim().replace(/[.\s]+$/, '').replace(/’/g, '\'');
    const key = normAlt(clean);
    const display = ALT_CANON.get(key) || clean;
    return { key: normAlt(display), name: display };
  }

  function extractOriginals(p) {
    if (isBundle(p)) return [];
    const desc = String(p.description || '');
    const out = [];
    const seen = new Set();
    const re = /مشابه\s*لـ?\s*:\s*([^\n]+)/g;
    let m;
    while ((m = re.exec(desc)) !== null) {
      for (const part of m[1].split(/\s*\+\s*/)) {
        const c = canonicalOriginal(part);
        if (c.key && !seen.has(c.key)) {
          seen.add(c.key);
          out.push(c);
        }
      }
    }
    return out;
  }

  function buildAltIndex() {
    const map = new Map();
    for (const p of DATA.products) {
      const origs = extractOriginals(p);
      p._inspiredBy = origs.map((o) => o.name);
      for (const o of origs) {
        if (!map.has(o.key)) {
          map.set(o.key, { key: o.key, name: o.name, products: [], bundles: [], origProduct: null });
        }
        map.get(o.key).products.push(p);
      }
    }

    const bundles = DATA.products.filter(isBundle);
    const nonAlts = DATA.products.filter((p) => !isBundle(p) && (!p._inspiredBy || !p._inspiredBy.length));

    for (const entry of map.values()) {
      const prodIds = new Set(entry.products.map((p) => String(p.id)));
      entry.bundles = bundles.filter((b) => (b.bundle || []).some((id) => prodIds.has(String(id))));

      // ابحث إن كان العطر الأصلي نفسه متوفراً في الكتالوج (نفضّل أقرب مطابقة بعدد الكلمات الإنجليزية).
      const nameTokens = entry.key.split(' ').filter((w) => w.length > 1);
      const origCandidates = nonAlts
        .map((p) => {
          const hay = normAlt(`${p.brand || ''} ${p.name || ''}`);
          if (nameTokens.length < 2 || !nameTokens.every((t) => hay.includes(t))) return null;
          const enWords = hay.split(' ').filter((w) => /^[a-z0-9]+$/.test(w));
          const extra = enWords.filter((w) => !nameTokens.includes(w)).length;
          return { p, extra };
        })
        .filter(Boolean)
        .sort((a, b) => a.extra - b.extra);
      entry.origProduct = origCandidates.length && origCandidates[0].extra <= 1 ? origCandidates[0].p : null;

      // اجمع نصاً نظيفاً للبحث من اسم العطر الأصلي + المرادفات العربية/الإنجليزية فقط (بلا ضوضاء من أوصاف المنتجات).
      const extra = [];
      for (const [en, ar] of ALT_ALIASES) {
        if (entry.key.includes(en)) extra.push(ar);
      }
      entry.searchBlob = normAlt(`${entry.name} ${extra.join(' ')}`);
      entry.tokens = [...new Set(entry.searchBlob.split(' ').filter(Boolean))];
      entry.keyTokens = entry.key.split(' ').filter(Boolean);
    }

    ALT_INDEX = [...map.values()].sort((a, b) =>
      (b.products.length - a.products.length) || a.name.localeCompare(b.name, 'en'));
    ALT_BY_KEY = new Map(ALT_INDEX.map((e) => [e.key, e]));
  }

  // مسافة تحرير صغيرة لتجاوز الأخطاء الإملائية البسيطة مثل aventos / imagintion.
  function editDist(a, b, max = 2) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const curr = [i];
      let rowMin = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr.push(v);
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev = curr;
    }
    return prev[b.length];
  }

  const ALT_STOP_WORDS = new Set(['بديل', 'عطر', 'عن', 'ل', 'مشابه', 'شبيه', 'alternative', 'for', 'similar', 'to', 'inspired', 'by', 'clone', 'dupe', 'perfume', 'fragrance']);

  function cleanAltQuery(raw) {
    const words = normAlt(raw).split(' ').filter(Boolean);
    const filtered = words.filter((w) => !ALT_STOP_WORDS.has(w));
    return (filtered.length ? filtered : words).join(' ');
  }

  function scoreAltEntry(entry, cleanQ) {
    if (!cleanQ) return 0;
    if (entry.key === cleanQ) return 2000;

    const qTokens = cleanQ.split(' ').filter(Boolean);
    let score = 0;
    let exactCount = 0;

    for (const qt of qTokens) {
      if (entry.keyTokens.includes(qt)) {
        score += 220; exactCount++; continue;
      }
      if (entry.tokens.includes(qt)) {
        score += 190; exactCount++; continue;
      }
      if (qt.length >= 3 && entry.tokens.some((t) => t.startsWith(qt) || (qt.length >= 4 && t.includes(qt)))) {
        score += 130; continue;
      }
      if (qt.length >= 4) {
        const limit = qt.length >= 8 ? 2 : 1;
        const fuzzy = entry.tokens.some((t) => t.length >= 4 && Math.abs(t.length - qt.length) <= limit && editDist(qt, t, limit) <= limit);
        if (fuzzy) { score += 75; continue; }
      }
      // كل كلمات البحث يجب أن تطابق العطر الأصلي كي لا تظهر عطور غير ذات صلة.
      return 0;
    }

    // مكافأة للمطابقة الدقيقة لعدد الكلمات (مثلاً Creed Aventus يتقدم على Creed Aventus Absolu)
    if (exactCount === qTokens.length && qTokens.length === entry.keyTokens.length) score += 900;
    else if (entry.key.includes(cleanQ)) score += 300;
    return score + entry.products.length * 3;
  }

  function findAltEntries(rawQuery) {
    const exact = ALT_BY_KEY.get(normAlt(rawQuery));
    const cleanQ = cleanAltQuery(rawQuery);
    if (!cleanQ) return ALT_INDEX.slice(0, 12);
    const scored = ALT_INDEX
      .map((entry) => ({ entry, score: entry === exact ? 3000 : scoreAltEntry(entry, cleanQ) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.entry.products.length - a.entry.products.length);
    return scored.map((x) => x.entry);
  }

  function matchesAltFilter(p, altValue) {
    const exact = ALT_BY_KEY.get(normAlt(altValue));
    const entries = exact ? [exact] : findAltEntries(altValue);
    if (!entries.length) return false;
    const ids = new Set();
    for (const e of entries) {
      e.products.forEach((x) => ids.add(x.id));
      e.bundles.forEach((b) => ids.add(b.id));
    }
    return ids.has(p.id);
  }

  const altUI = { query: '', selectedKey: '' };

  function openAltModal(initialQuery = '') {
    const modal = $('#alt-modal');
    if (!modal) return;
    altUI.query = initialQuery || state.alt || '';
    const exact = ALT_BY_KEY.get(normAlt(altUI.query));
    altUI.selectedKey = exact ? exact.key : '';
    const input = $('#alt-search');
    if (input) input.value = altUI.query;
    const clr = $('#alt-clear');
    if (clr) clr.hidden = !altUI.query;
    renderAltModal();
    modal.hidden = false;
    lockScroll();
    if (input) setTimeout(() => { input.focus(); input.select(); }, 30);
  }

  function closeAltModal() {
    const modal = $('#alt-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    lockScroll();
  }

  function altItemHtml(p, matchLabel) {
    const qty = cart.get(p.id) || 0;
    const inCart = qty > 0;
    return `<article class="alt-item">
      <button type="button" class="alt-thumb" data-quick="${p.id}" aria-label="عرض تفاصيل «${esc(p.name)}»">
        ${isBundle(p) ? collageHtml(p) : imgTag(p)}
      </button>
      <div class="alt-info">
        ${matchLabel ? `<span class="alt-match-tag">${esc(matchLabel)}</span>` : ''}
        <p class="alt-item-brand">${esc(p.brand)}</p>
        <h4 class="alt-item-name"><button type="button" data-quick="${p.id}">${esc(p.name)}</button></h4>
        <div class="alt-item-foot">
          <div class="alt-item-price">
            <span>${priceText(p)}</span>
            ${isSale(p) ? `<s>${money(p.compare_at_price)}</s>` : ''}
          </div>
          <button type="button" class="alt-item-add${inCart ? ' has-qty' : ''}" data-add="${p.id}" ${soldOut(p) ? 'disabled' : ''}>
            ${soldOut(p) ? 'نفدت' : (inCart ? `في السلة (${qty})` : 'أضف للسلة')}
          </button>
        </div>
      </div>
    </article>`;
  }

  function renderAltModal() {
    const sugHost = $('#alt-suggestions');
    const resHost = $('#alt-results');
    if (!sugHost || !resHost) return;

    const rawQ = altUI.query.trim();
    const matches = rawQ ? findAltEntries(rawQ) : ALT_INDEX.slice(0, 12);
    const topScore = rawQ && matches.length ? scoreAltEntry(matches[0], cleanAltQuery(rawQ)) : 0;
    const autoExact = rawQ && matches.length && (matches.length === 1 || topScore >= 1200) && altUI.selectedKey !== '__all__';
    const activeEntry = altUI.selectedKey && altUI.selectedKey !== '__all__'
      ? ALT_BY_KEY.get(altUI.selectedKey)
      : (autoExact ? matches[0] : null);
    resHost.scrollTop = 0;

    // شريط اقتراحات العطور الأصلية
    if (!rawQ) {
      sugHost.innerHTML = `<span class="alt-sug-label">الأكثر طلباً — اختر عطراً أصلياً:</span>` +
        matches.map((e) => `<button type="button" class="alt-pill${altUI.selectedKey === e.key ? ' is-active' : ''}" data-alt-pick="${esc(e.key)}">${esc(e.name)} <span class="ap-n">${e.products.length}</span></button>`).join('');
    } else if (matches.length) {
      const showAllBtn = matches.length > 1
        ? `<button type="button" class="alt-pill${!activeEntry ? ' is-active' : ''}" data-alt-pick="__all__">كل المطابقات <span class="ap-n">${matches.length}</span></button>` : '';
      sugHost.innerHTML = `<span class="alt-sug-label">عطور أصلية مطابقة:</span>` + showAllBtn +
        matches.slice(0, 10).map((e) => `<button type="button" class="alt-pill${activeEntry && activeEntry.key === e.key ? ' is-active' : ''}" data-alt-pick="${esc(e.key)}">${esc(e.name)} <span class="ap-n">${e.products.length}</span></button>`).join('');
    } else {
      sugHost.innerHTML = '';
    }

    // حالة البداية (لا يوجد بحث ولا اختيار بعد): نعرض نبذة عن أشهر البدائل فور الفتح
    if (!rawQ && !activeEntry) {
      const featured = ALT_INDEX.slice(0, 4);
      const cards = [];
      const seen = new Set();
      for (const e of featured) {
        for (const p of e.products.slice(0, 2)) {
          if (seen.has(p.id)) continue;
          seen.add(p.id);
          cards.push(altItemHtml(p, `بديل ${e.name}`));
        }
      }
      resHost.innerHTML = `
        <p class="alt-section-title">أشهر البدائل في الكتالوج (${ALT_INDEX.length} عطراً أصلياً متوفراً له بدائل)</p>
        <div class="alt-grid">${cards.slice(0, 6).join('')}</div>`;
      return;
    }

    // لا توجد نتائج مطابقة → زر واتساب لطلب البديل
    if (!matches.length) {
      const waDigits = String((DATA.meta || {}).whatsapp || '').replace(/\D/g, '');
      const waUrl = waDigits
        ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`مرحباً، أبحث عن بديل لعطر: ${rawQ}`)}` : '';
      resHost.innerHTML = `<div class="alt-empty">
        <h3>لم نجد بديلاً مطابقاً لـ «${esc(rawQ)}» حالياً</h3>
        <p>جرّب كتابة اسم الدار أو جزء من الاسم (مثل Aventus أو كريد أو Imagination)، أو راسلنا مباشرة وسنقترح لك أقرب بديل متوفر لدينا.</p>
        ${waUrl ? `<a class="btn wa-checkout" href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer">اسألنا عن بديل عبر واتساب</a>` : ''}
      </div>`;
      return;
    }

    const entriesToShow = activeEntry ? [activeEntry] : matches;
    const altProducts = [];
    const seenProd = new Set();
    for (const e of entriesToShow) {
      for (const p of e.products) {
        if (seenProd.has(p.id)) continue;
        seenProd.add(p.id);
        altProducts.push({ p, label: `بديل ${e.name}` });
      }
    }
    altProducts.sort((a, b) => (a.p.price ?? Infinity) - (b.p.price ?? Infinity));

    const bundleList = [];
    const seenBundle = new Set();
    for (const e of entriesToShow) {
      for (const b of e.bundles) {
        if (seenBundle.has(b.id)) continue;
        seenBundle.add(b.id);
        bundleList.push(b);
      }
    }

    const priced = altProducts.map((x) => x.p.price).filter((n) => typeof n === 'number');
    const minPrice = priced.length ? Math.min(...priced) : null;
    const origP = activeEntry && activeEntry.origProduct;
    let saveLine = '';
    if (origP && typeof origP.price === 'number' && minPrice != null && origP.price > minPrice) {
      saveLine = `تبدأ من ${money(minPrice)} · وفّر حتى ${money(origP.price - minPrice)} مقارنة بالأصلي (${money(origP.price)})`;
    } else if (minPrice != null) {
      saveLine = `البدائل تبدأ من ${money(minPrice)}`;
    }

    const applyVal = activeEntry ? activeEntry.name : rawQ;
    const heading = activeEntry
      ? `بدائل ${activeEntry.name} (${altProducts.length})`
      : `وجدنا ${altProducts.length} بديلاً مطابقاً لـ «${rawQ}»`;

    resHost.innerHTML = `
      <div class="alt-summary">
        <div class="alt-summary-text">
          <p class="alt-summary-title">${esc(heading)}</p>
          ${saveLine ? `<p class="alt-summary-save">${esc(saveLine)}</p>` : ''}
        </div>
        <div class="alt-summary-actions">
          ${origP ? `<button type="button" class="alt-orig-btn" data-quick="${origP.id}">العطر الأصلي (${priceText(origP)})</button>` : ''}
          <button type="button" class="alt-apply-btn" data-alt-apply="${esc(applyVal)}">عرض النتائج في الكتالوج</button>
        </div>
      </div>
      <div class="alt-grid">${altProducts.map(({ p, label }) => altItemHtml(p, label)).join('')}</div>
      ${bundleList.length ? `
        <p class="alt-section-title">حزم توفيرية تحتوي على هذه البدائل (${bundleList.length})</p>
        <div class="alt-grid">${bundleList.map((b) => altItemHtml(b, `حزمة ×${bundleMembers(b).length}`)).join('')}</div>` : ''}`;
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  function legacyCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }

  function copyProductLink() {
    // رابط صفحة المنتج الثابتة ليظهر اسم المنتج وصورته وسعره في معاينات واتساب ومواقع التواصل.
    const base = location.origin && location.origin !== 'null'
      ? location.origin
      : location.href.split('#')[0].replace(/\/$/, '');
    const p = openProductId ? BY_ID.get(String(openProductId)) : null;
    const url = p ? `${base}${productPagePath(p)}` : location.href.split('#')[0];
    const done = () => {
      toast('تم نسخ رابط المنتج');
      track('share', { method: 'copy_link', content_type: 'product', item_id: String(p ? (p.sku || p.id) : '') });
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, () => { if (legacyCopy(url)) done(); });
    } else if (legacyCopy(url)) {
      done();
    }
  }

  /* ---------- حالة الرابط ---------- */
  function persistState() {
    const q = new URLSearchParams();
    if (state.q) q.set('q', state.q);
    if (state.brands.size) q.set('brand', [...state.brands].join('|'));
    if (state.categories.size) q.set('cat', [...state.categories].join('|'));
    for (const [k, set] of Object.entries(state.attrs)) {
      if (set.size) q.set('attr.' + k, [...set].join('|'));
    }
    if (state.min > bounds.min) q.set('min', state.min);
    if (state.max < bounds.max) q.set('max', state.max);
    if (state.sale) q.set('sale', '1');
    if (state.bundlesOnly) q.set('bundles', '1');
    if (state.newOnly) q.set('new', '1');
    if (state.alt) q.set('alt', state.alt);
    if (state.inStock) q.set('stock', '1');
    if (state.minRating) q.set('rating', state.minRating);
    if (state.sort !== 'featured') q.set('sort', state.sort);
    if (state.view !== 'grid') q.set('view', state.view);
    // رابط المنتج المفتوح يبقى في الهاش كي لا تكسره تغييرات الفلاتر.
    const pid = openProductId ?? pFromHash();
    if (pid) q.set('p', String(pid));

    const s = q.toString();
    const base = location.href.split('#')[0];
    try { history.replaceState(null, '', s ? '#' + s : base); }
    catch { location.replace(s ? '#' + s : base); }
  }

  function readState() {
    const q = new URLSearchParams(location.hash.replace(/^#/, ''));
    state.q = q.get('q') || '';
    (q.get('brand') || '').split('|').filter(Boolean).forEach((v) => state.brands.add(v));
    (q.get('cat') || '').split('|').filter(Boolean).forEach((v) => state.categories.add(v));
    for (const [k, v] of q.entries()) {
      if (!k.startsWith('attr.')) continue;
      const key = k.slice(5);
      if (!state.attrs[key]) state.attrs[key] = new Set();
      v.split('|').filter(Boolean).forEach((x) => state.attrs[key].add(x));
    }
    if (q.has('min')) state.min = Number(q.get('min'));
    if (q.has('max')) state.max = Number(q.get('max'));
    state.sale = q.get('sale') === '1';
    state.bundlesOnly = q.get('bundles') === '1';
    state.newOnly = q.get('new') === '1';
    state.alt = q.get('alt') || '';
    state.inStock = q.get('stock') === '1';
    state.minRating = Number(q.get('rating') || 0);
    state.sort = q.get('sort') || 'newest';
    state.view = q.get('view') || 'grid';
  }

  /* ---------- الشريط المثبَّت ---------- */
  // ارتفاع الشريط العلوي يتغيّر عند التفافه في الشاشات الضيقة، فيُحسب ويُمرَّر إلى CSS.
  function syncStickyOffset() {
    const bar = $('.topbar');
    const strip = $('#sale-strip');
    const stripSticky = strip && !strip.hidden && getComputedStyle(strip).position === 'sticky';
    const stripH = stripSticky ? strip.getBoundingClientRect().height : 0;
    document.documentElement.style.setProperty('--sale-h', Math.round(stripH) + 'px');
    if (bar) document.documentElement.style.setProperty('--stick', Math.round(bar.getBoundingClientRect().height + stripH) + 'px');
    watchStuck();
  }

  // «is-stuck» عندما يتجاوز المؤشرُ حدَّ التثبيت — يعطي الشريط حداً فاصلاً وظلاً داخل عمود النتائج فقط.
  function watchStuck() {
    const head = $('#results-head'), sentinel = $('.stuck-sentinel');
    if (!head || !sentinel) return;
    const limit = parseFloat(getComputedStyle(head).top) || 0;
    const stuck = sentinel.getBoundingClientRect().top < limit - 1;
    head.classList.toggle('is-stuck', stuck);
  }

  /* ---------- الواجهة العلوية المتحركة ---------- */
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // كلمات الدوّار مشتقة من جملة المتجر نفسها (meta.tagline) بدل نص ثابت.
  function splitTagline(tagline) {
    const text = String(tagline || '').trim();
    const [main, rest] = text.split(/\s+—\s+/);
    const words = (rest || '')
      .split(/[،]\s*و?|\s+و/)
      .map((w) => w.replace(/\s+متوفرة\.?$/, '').replace(/[.،]$/, '').trim())
      .filter((w) => w.length > 1);
    return { main: (main || text || 'عطور أصلية').trim(), words: words.slice(0, 4) };
  }

  // خلط ترتيب مصفوفة في مكانها (Fisher–Yates).
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const HERO_SLIDES = 5;

  // صور الواجهة: اختيار عشوائي من المنتجات المتوفرة التي لها صور وسعر،
  // بعلامة تجارية مختلفة لكل شريحة. صور المعارض تأتي أولاً داخل العشوائية لأنها أوضح.
  function heroPicks() {
    const eligible = DATA.products.filter((p) => p.images && p.images.length && p.price != null && !soldOut(p));
    const galleries = shuffle(eligible.filter((p) => p.images.length > 1));
    const singles = shuffle(eligible.filter((p) => p.images.length === 1));
    const seen = new Set();
    const picks = [];
    const take = (list) => {
      for (const p of list) {
        if (picks.length >= HERO_SLIDES) return;
        if (seen.has(p.brand)) continue;
        seen.add(p.brand);
        picks.push(p);
      }
    };
    take(galleries);
    take(singles);
    return picks;
  }

  function heroStats() {
    const products = DATA.products;
    const prices = products.map((p) => p.price).filter((n) => typeof n === 'number' && n > 0);
    return [
      { label: 'منتج في الكتالوج', count: products.length },
      { label: 'علامة تجارية', count: FACETS.brand ? FACETS.brand.size : 0 },
      { label: 'عليها تخفيضات', count: products.filter(isSale).length },
      { label: 'تبدأ من', text: prices.length ? money(Math.min(...prices)) : '—' },
    ];
  }

  // تصاعد الأرقام عند بناء الإحصاءات.
  function countUp(el, target) {
    if (reducedMotion()) { el.textContent = target; return; }
    const dur = 900, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function renderHero() {
    const meta = DATA.meta || {};
    const { main, words } = splitTagline(meta.tagline);

    $('#h1-main').textContent = main;
    if (meta.tagline) $('.hero h1').setAttribute('aria-label', meta.tagline);
    const rot = $('#h1-rot');
    const list = reducedMotion() || words.length < 2 ? words.slice(0, 1) : words;
    rot.innerHTML = list.map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join('');

    $('#hero-stats').innerHTML = heroStats().map((s) =>
      `<div><dt>${esc(s.label)}</dt><dd${s.count != null ? ` data-count="${s.count}"` : ''}>${esc(s.text || '0')}</dd></div>`
    ).join('');
    $$('#hero-stats dd[data-count]').forEach((dd) => countUp(dd, Number(dd.dataset.count)));

    // شريط العلامات: نسختان من العناصر حتى يكون التمرير مستمراً بلا قفزات (باستثناء «حزمة» و«غير محدد»).
    const brands = [...FACETS.brand.keys()]
      .filter((b) => b !== 'حزمة' && b !== 'غير محدد')
      .slice(0, 18);
    const items = brands.map((b) => `<button type="button" class="marquee-item" data-marquee-brand="${esc(b)}">${esc(b)}</button>`).join('');
    const dupes = brands.map((b) => `<button type="button" class="marquee-item" data-marquee-brand="${esc(b)}" tabindex="-1" aria-hidden="true">${esc(b)}</button>`).join('');
    $('#marquee-track').innerHTML = items + dupes;

    renderHeroSlides();
  }

  function renderHeroSlides() {
    const picks = heroPicks();
    $('#hero-stage').innerHTML = picks.map((p, i) => `
      <button class="hero-slide${i === 0 ? ' is-active' : ''}" type="button" data-quick="${p.id}"
        ${i ? 'tabindex="-1" aria-hidden="true"' : ''} aria-label="عرض تفاصيل «${esc(p.name)}»">
        ${imgTag(p, 'hero-img', i === 0)}
        ${isSale(p) ? `<span class="badge sale">خصم ${discount(p)}%</span>` : ''}
        <span class="hero-caption">
          <span class="hero-cap-brand">${esc(p.brand)}</span>
          <span class="hero-cap-name">${esc(p.name)}</span>
          <span class="hero-cap-price">${priceText(p)}${isSale(p) ? `<s>${money(p.compare_at_price)}</s>` : ''}</span>
        </span>
      </button>`).join('')
      + (picks.length > 1 ? `
      <button type="button" class="hero-nav prev" data-hero-nav="-1" aria-label="العطر السابق"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>
      <button type="button" class="hero-nav next" data-hero-nav="1" aria-label="العطر التالي"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button>` : '');

    $('#hero-dots').innerHTML = picks.map((p, i) =>
      `<button type="button" class="${i === 0 ? 'is-active' : ''}" data-hero-slide="${i}"
        aria-label="الصورة ${i + 1}: ${esc(p.name)}"></button>`).join('');

    startHeroCarousel();
  }

  // حالة الشريط تبقى هنا لأن الصور تُعاد خلطها دون إعادة ربط الأحداث.
  const heroCarousel = { timer: null, queue: [], current: 0, hovered: false, outOfView: false };

  function heroShow(index) {
    const slides = $$('#hero-stage .hero-slide');
    const dots = $$('#hero-dots button');
    const n = slides.length;
    if (!n) return;
    heroCarousel.current = (index + n) % n;
    slides.forEach((s, k) => {
      s.classList.toggle('is-active', k === heroCarousel.current);
      if (k === heroCarousel.current) { s.removeAttribute('aria-hidden'); s.removeAttribute('tabindex'); }
      else { s.setAttribute('aria-hidden', 'true'); s.tabIndex = -1; }
    });
    dots.forEach((d, k) => d.classList.toggle('is-active', k === heroCarousel.current));
  }

  // الدور التالي عشوائي: طابور من الفهارس المخلوطة يُعاد خلطه كلما فرغ.
  function heroNext() {
    const n = $$('#hero-stage .hero-slide').length;
    if (n < 2) return;
    const queue = heroCarousel.queue;
    if (!queue.length) {
      for (let k = 0; k < n; k++) if (k !== heroCarousel.current) queue.push(k);
      shuffle(queue);
    }
    heroShow(queue.pop());
  }

  // تبديل كل 5.2 ثانية، يتوقف عند التحويم أو الخروج من الشاشة أو إخفاء التبويب.
  function startHeroCarousel() {
    clearInterval(heroCarousel.timer);
    heroCarousel.queue = [];
    heroShow(0);
    const n = $$('#hero-stage .hero-slide').length;
    if (n < 2 || reducedMotion()) return;
    heroCarousel.timer = setInterval(() => {
      if (!heroCarousel.outOfView && !heroCarousel.hovered && !document.hidden) heroNext();
    }, 5200);
  }

  // تحريك الخلفية والصور مع المؤشر (بارالاكس خفيف).
  function bindHeroParallax() {
    if (reducedMotion() || !matchMedia('(pointer: fine)').matches) return;
    const hero = $('#hero');
    let raf = 0, mx = 0, my = 0;

    const apply = () => {
      raf = 0;
      hero.style.setProperty('--mx', mx.toFixed(3));
      hero.style.setProperty('--my', my.toFixed(3));
    };

    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      mx = (e.clientX - r.left) / r.width - 0.5;
      my = (e.clientY - r.top) / r.height - 0.5;
      if (!raf) raf = requestAnimationFrame(apply);
    });
    hero.addEventListener('pointerleave', () => { mx = 0; my = 0; if (!raf) raf = requestAnimationFrame(apply); });
  }

  function jumpToResults() {
    $('.results').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  /* ---------- الأحداث ---------- */
  // تصفية صفوف المجموعة نفسها (بحث داخل قائمة العلامات التجارية مثلاً).
  function filterFacetRows(input) {
    const needle = norm(input.value);
    const facet = input.closest('.facet');
    const body = input.closest('.facet-body');
    if (!body) return;
    const open = !!facet && facet.classList.contains('is-expanded');
    let shown = 0;
    $$('.check', body).forEach((row) => {
      const hit = !needle || norm(row.textContent).includes(needle);
      // أثناء البحث تظهر كل النتائج ولو كانت مخفية خلف «عرض المزيد»، وبدونه تعود للاختفاء.
      const beyond = row.classList.contains('facet-extra') && !needle && !open;
      row.hidden = !hit || beyond;
      if (hit) shown++;
    });
    if (facet) facet.classList.toggle('is-searching', !!needle);
    const note = $('.facet-empty', body);
    if (note) note.hidden = shown > 0;
  }

  // فتح/إغلاق بقية قيم المجموعة الطويلة («عرض المزيد» / «عرض أقل»).
  function setFacetExpanded(facet, open) {
    facet.classList.toggle('is-expanded', open);
    $$('.facet-extra', facet).forEach((row) => { row.hidden = !open; });
    const btn = $('.facet-more', facet);
    if (!btn) return;
    btn.setAttribute('aria-expanded', String(open));
    const label = $('.facet-more-label', btn);
    const count = $('.facet-more-n', btn);
    if (label) label.textContent = open ? 'عرض أقل' : 'عرض المزيد';
    if (count) count.hidden = open;
  }

  function bind() {
    let debounce;

    const search = $('#search');
    const searchClear = $('#search-clear');
    const searchToggle = $('#search-toggle');
    const topbar = $('.topbar');
    const setSearchOpen = (open) => {
      if (!topbar) return;
      topbar.classList.toggle('search-open', open);
      if (searchToggle) {
        searchToggle.setAttribute('aria-expanded', String(open));
        searchToggle.classList.toggle('is-active', open || !!state.q);
      }
      syncStickyOffset();
      if (open) search.focus();
    };
    const syncSearchClear = () => {
      if (searchClear) searchClear.hidden = !search.value;
      if (searchToggle && topbar) {
        searchToggle.classList.toggle('is-active', topbar.classList.contains('search-open') || !!search.value);
      }
    };
    search.value = state.q;
    if (state.q && topbar) topbar.classList.add('search-open');
    syncSearchClear();
    if (searchToggle) {
      searchToggle.addEventListener('click', () => setSearchOpen(!topbar.classList.contains('search-open')));
    }
    let searchTrackDeb;
    let lastTrackedQ = '';
    search.addEventListener('input', () => {
      syncSearchClear();
      clearTimeout(debounce);
      debounce = setTimeout(() => { state.q = search.value.trim(); render(); }, 180);
      clearTimeout(searchTrackDeb);
      searchTrackDeb = setTimeout(() => {
        const q = search.value.trim();
        if (q.length >= 2 && q !== lastTrackedQ) {
          lastTrackedQ = q;
          track('search', { search_term: q, source: 'catalog' });
        }
      }, 900);
    });
    if (searchClear) {
      searchClear.addEventListener('click', () => {
        search.value = '';
        state.q = '';
        syncSearchClear();
        search.focus();
        update();
      });
    }

    $('#sort').value = state.sort;
    $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; render(); });

    // تدوير صور المصغّرة يتسارع عندما يمر المؤشر على البطاقة أو يصلها التركيز.
    const markHot = (e, hot) => {
      const card = e.target.closest ? e.target.closest('.card') : null;
      const thumb = card && card.querySelector('.thumb-rot');
      if (thumb) thumb._hot = hot;
    };
    const gridRoot = $('#grid');
    gridRoot.addEventListener('pointerover', (e) => markHot(e, true));
    gridRoot.addEventListener('pointerout', (e) => markHot(e, false));
    gridRoot.addEventListener('focusin', (e) => markHot(e, true));
    gridRoot.addEventListener('focusout', (e) => markHot(e, false));

    $$('.view-toggle button').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.view === state.view);
      b.addEventListener('click', () => {
        state.view = b.dataset.view;
        $$('.view-toggle button').forEach((x) => x.classList.toggle('is-active', x === b));
        render();
      });
    });

    // تفاعلات التصفية (نيابةً عن الأحداث لأن المحتوى يُعاد رسمه).
    const facetRoot = $('#facet-groups');

    facetRoot.addEventListener('change', (e) => {
      const input = e.target;
      if (input.type !== 'checkbox') return;
      const group = input.dataset.group;

      if (group === 'brand') toggleSet(state.brands, input.value, input.checked);
      else if (group === 'category') toggleSet(state.categories, input.value, input.checked);
      else if (group.startsWith('attr:')) {
        const key = group.slice(5);
        if (!state.attrs[key]) state.attrs[key] = new Set();
        toggleSet(state.attrs[key], input.value, input.checked);
      } else if (group === 'sale') state.sale = input.checked;
      else if (group === 'stock') state.inStock = input.checked;
      else if (group === 'rating') {
        state.minRating = input.checked ? Number(input.value) : 0;
      }
      update();
    });

    facetRoot.addEventListener('click', (e) => {
      const more = e.target.closest('.facet-more');
      if (more) {
        const facet = more.closest('.facet');
        setFacetExpanded(facet, !facet.classList.contains('is-expanded'));
        return;
      }

      const head = e.target.closest('.facet-head');
      if (!head) return;
      const facet = head.closest('.facet');
      facet.classList.toggle('collapsed');
      head.setAttribute('aria-expanded', facet.classList.contains('collapsed') ? 'false' : 'true');
    });

    // مؤشرات السعر وحقول البحث داخل المجموعات الطويلة.
    facetRoot.addEventListener('input', (e) => {
      const box = e.target.closest('.facet-search');
      if (box) { filterFacetRows(box); return; }

      const id = e.target.id;
      if (!id || !id.startsWith('price-')) return;
      if (id === 'price-min' || id === 'price-max') {
        let lo = Number($('#price-min').value);
        let hi = Number($('#price-max').value);
        if (lo > hi) [lo, hi] = [hi, lo];
        state.min = lo; state.max = hi;
        syncPriceUI();
      } else {
        const v = Number(e.target.value);
        if (Number.isNaN(v)) return;
        if (id === 'price-min-field') state.min = Math.max(bounds.min, Math.min(v, state.max));
        else state.max = Math.min(bounds.max, Math.max(v, state.min));
        syncPriceUI();
      }
      clearTimeout(debounce);
      debounce = setTimeout(render, 140);
    });

    // الرقائق والبطاقات والنافذة — على مستوى المستند ليبقى الاتصال بعد إعادة الرسم.
    document.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip button');
      if (chip) { removeFilter(chip.dataset.group, chip.dataset.value); return; }

      if (e.target.closest('[data-open-alt]')) { openAltModal(); return; }
      if (e.target.closest('[data-alt-close]')) { closeAltModal(); return; }

      const altPick = e.target.closest('[data-alt-pick]');
      if (altPick) {
        const key = altPick.dataset.altPick;
        altUI.selectedKey = key;
        if (key && ALT_BY_KEY.has(key)) {
          altUI.query = ALT_BY_KEY.get(key).name;
          const inp = $('#alt-search');
          if (inp) inp.value = altUI.query;
          if ($('#alt-clear')) $('#alt-clear').hidden = false;
          track('search', { search_term: altUI.query, source: 'alternative_finder' });
        }
        renderAltModal();
        return;
      }

      const altApply = e.target.closest('[data-alt-apply]');
      if (altApply) {
        state.alt = altApply.dataset.altApply;
        track('search', { search_term: state.alt, source: 'alternative_finder_apply' });
        closeAltModal();
        update();
        jumpToResults();
        toast(`عرض بدائل: ${state.alt}`);
        return;
      }

      const qp = e.target.closest('[data-qp]');
      if (qp) {
        const kind = qp.dataset.qp;
        const cats = state.attrs['التصنيف'] || (state.attrs['التصنيف'] = new Set());
        const wasSame =
          (kind === 'bundles' && state.bundlesOnly && !state.newOnly && !cats.size) ||
          (kind === 'new' && state.newOnly && !state.bundlesOnly && !cats.size) ||
          (kind === 'cat' && !state.bundlesOnly && !state.newOnly && cats.size === 1 && cats.has(qp.dataset.qpVal));

        state.bundlesOnly = false;
        state.newOnly = false;
        cats.clear();
        if (kind === 'all') state.alt = '';

        if (!wasSame) {
          if (kind === 'bundles') state.bundlesOnly = true;
          else if (kind === 'new') state.newOnly = true;
          else if (kind === 'cat') cats.add(qp.dataset.qpVal);
        }
        update();
        return;
      }

      const mb = e.target.closest('[data-marquee-brand]');
      if (mb) {
        const brand = mb.dataset.marqueeBrand;
        state.brands.clear();
        state.brands.add(brand);
        update();
        jumpToResults();
        toast(`تصفية حسب العلامة: ${brand}`);
        return;
      }

      const hNav = e.target.closest('[data-hero-nav]');
      if (hNav) { heroShow(heroCarousel.current + Number(hNav.dataset.heroNav)); return; }

      const fAct = e.target.closest('[data-footer-action]');
      if (fAct) {
        const act = fAct.dataset.footerAction;
        if (act === 'top') {
          window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
        } else if (act === 'alt') {
          openAltModal();
        } else if (act === 'bundles') {
          state.bundlesOnly = true; state.newOnly = false;
          if (state.attrs['التصنيف']) state.attrs['التصنيف'].clear();
          update(); jumpToResults();
        } else if (act === 'sale') {
          state.sale = true; update(); jumpToResults();
        }
        return;
      }

      const waLink = e.target.closest('a[href*="wa.me/"]');
      if (waLink) {
        if (waLink.id === 'cart-checkout') {
          const lines = cartLines();
          const total = lines.reduce((a, l) => a + (l.p.price != null ? l.p.price * l.qty : 0), 0);
          track('begin_checkout', {
            currency: gaCurrency(),
            value: total,
            method: 'whatsapp',
            items: lines.map(({ p, qty }) => gaItem(p, qty)),
          });
          track('whatsapp_click', { source: 'cart_checkout', value: total, item_count: cartUnits() });
        } else if (waLink.classList.contains('modal-sub-btn') && openProductId != null) {
          const p = BY_ID.get(String(openProductId));
          if (p) {
            track('begin_checkout', {
              currency: gaCurrency(),
              value: p.price != null ? Number(p.price) : 0,
              method: 'whatsapp',
              items: [gaItem(p, 1)],
            });
          }
          track('whatsapp_click', { source: 'product_modal', item_name: p ? p.name : '' });
        } else if (waLink.closest('#alt-modal')) {
          track('whatsapp_click', { source: 'alternative_finder', search_term: altUI.query.trim() });
        } else if (waLink.id === 'wa-chat') {
          track('whatsapp_click', { source: 'header' });
        } else if (waLink.id === 'footer-wa') {
          track('whatsapp_click', { source: 'footer' });
        } else {
          track('whatsapp_click', { source: 'catalog' });
        }
      }

      const quick = e.target.closest('[data-quick]');
      if (quick) { openModal(quick.dataset.quick); return; }

      const add = e.target.closest('[data-add]');
      if (add) { addToCart(add.dataset.add); return; }

      const share = e.target.closest('[data-share-url]');
      if (share) { copyProductLink(); return; }

      const inc = e.target.closest('[data-cart-inc]');
      if (inc) { addToCart(inc.dataset.cartInc); return; }

      const dec = e.target.closest('[data-cart-dec]');
      if (dec) { addToCart(dec.dataset.cartDec, -1); return; }

      const remove = e.target.closest('[data-cart-remove]');
      if (remove) { removeLine(remove.dataset.cartRemove); return; }

      if (e.target.closest('[data-cart-close]')) { closeCart(); return; }

      if (e.target.closest('[data-close]')) closeModal();
    });

    $('#cart').addEventListener('click', openCart);
    $('#cart-clear').addEventListener('click', clearCart);

    $('#clear-all').addEventListener('click', clearAll);
    $('#empty-clear').addEventListener('click', clearAll);
    $('#chips-clear').addEventListener('click', clearAll);

    // أزرار الواجهة العلوية ومساعد البدائل
    $('#hero-browse').addEventListener('click', jumpToResults);
    if ($('#hero-alt')) $('#hero-alt').addEventListener('click', () => openAltModal());
    if ($('#alt-open')) $('#alt-open').addEventListener('click', () => openAltModal());
    const altInput = $('#alt-search');
    const altClear = $('#alt-clear');
    if (altInput) {
      let altDeb;
      let altTrackDeb;
      let lastAltQ = '';
      altInput.addEventListener('input', () => {
        altUI.query = altInput.value;
        altUI.selectedKey = '';
        if (altClear) altClear.hidden = !altInput.value;
        clearTimeout(altDeb);
        altDeb = setTimeout(renderAltModal, 100);
        clearTimeout(altTrackDeb);
        altTrackDeb = setTimeout(() => {
          const q = altInput.value.trim();
          if (q.length >= 2 && q !== lastAltQ) {
            lastAltQ = q;
            track('search', { search_term: q, source: 'alternative_finder' });
          }
        }, 900);
      });
    }
    if (altClear && altInput) {
      altClear.addEventListener('click', () => {
        altInput.value = '';
        altUI.query = '';
        altUI.selectedKey = '';
        altClear.hidden = true;
        renderAltModal();
        altInput.focus();
      });
    }
    $('#hero-sale').addEventListener('click', () => {
      state.sale = true;
      update();
      jumpToResults();
      toast('طبّقت التصفية: منتجات عليها تخفيضات');
    });

    // أزرار نقاط الصور + زر الخلط (نيابةً عن الأحداث لأن الصور تُعاد بناءها عند الخلط).
    $('#hero-dots').addEventListener('click', (e) => {
      const dot = e.target.closest('[data-hero-slide]');
      if (dot) heroShow(Number(dot.dataset.heroSlide));
    });
    $('#hero-shuffle').addEventListener('click', () => {
      renderHeroSlides();
      toast('خلطنا صور الواجهة');
    });

    // إيقاف التشغيل التلقائي عند التحويم أو خروج القسم من الشاشة.
    const stage = $('#hero-stage');
    const pause = () => { heroCarousel.hovered = true; };
    const resume = () => { heroCarousel.hovered = false; };
    stage.addEventListener('pointerenter', pause);
    stage.addEventListener('pointerleave', resume);
    stage.addEventListener('focusin', pause);
    stage.addEventListener('focusout', resume);
    new IntersectionObserver(([entry]) => { heroCarousel.outOfView = !entry.isIntersecting; }, { threshold: 0 })
      .observe($('#hero'));

    const backTop = $('#back-to-top');
    const syncBackTop = () => { if (backTop) backTop.hidden = window.scrollY < 600; };
    if (backTop) {
      backTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
      });
    }
    addEventListener('scroll', () => { watchStuck(); syncBackTop(); }, { passive: true });
    addEventListener('resize', syncStickyOffset);
    syncBackTop();

    const setFiltersOpen = (open) => {
      $('#filters').classList.toggle('open', open);
      const bd = $('#filters-backdrop');
      if (bd) bd.hidden = !open;
    };
    $('#filters-toggle').addEventListener('click', () => setFiltersOpen(!$('#filters').classList.contains('open')));
    const fClose = $('#filters-close');
    if (fClose) fClose.addEventListener('click', () => setFiltersOpen(false));
    const fBackdrop = $('#filters-backdrop');
    if (fBackdrop) fBackdrop.addEventListener('click', () => setFiltersOpen(false));

    $('#theme').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      localStorage.setItem('northline_theme', next);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('#modal').hidden) { closeModal(); return; }
        closeCart();
        closeAltModal();
        setFiltersOpen(false);
        if (topbar && topbar.classList.contains('search-open')) setSearchOpen(false);
      }
      if (!$('#modal').hidden && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const thumbs = $$('#modal .thumbs button');
        if (thumbs.length > 1) {
          const cur = thumbs.findIndex((b) => b.classList.contains('is-active'));
          const rtl = document.documentElement.dir === 'rtl';
          const dir = (e.key === 'ArrowRight' ? 1 : -1) * (rtl ? -1 : 1);
          thumbs[(cur + dir + thumbs.length) % thumbs.length].click();
        }
      }
      if (e.key === '/' && document.activeElement !== $('#search')) {
        e.preventDefault();
        $('#search').focus();
      }
    });
  }

  function toggleSet(set, value, on) {
    if (on) set.add(value); else set.delete(value);
  }

  function removeFilter(group, value) {
    if (group === 'brand') state.brands.delete(value);
    else if (group === 'category') state.categories.delete(value);
    else if (group.startsWith('attr:')) state.attrs[group.slice(5)]?.delete(value);
    else if (group === 'sale') state.sale = false;
    else if (group === 'bundles') state.bundlesOnly = false;
    else if (group === 'new') state.newOnly = false;
    else if (group === 'alt') state.alt = '';
    else if (group === 'stock') state.inStock = false;
    else if (group === 'rating') state.minRating = 0;
    else if (group === 'price') { state.min = bounds.min; state.max = bounds.max; }
    else if (group === 'q') {
      state.q = '';
      $('#search').value = '';
      if ($('#search-clear')) $('#search-clear').hidden = true;
    }
    update();
  }

  function clearAll() {
    state.q = '';
    state.brands.clear();
    state.categories.clear();
    Object.values(state.attrs).forEach((s) => s.clear());
    state.min = bounds.min;
    state.max = bounds.max;
    state.sale = false;
    state.bundlesOnly = false;
    state.newOnly = false;
    state.alt = '';
    state.inStock = false;
    state.minRating = 0;
    $('#search').value = '';
    if ($('#search-clear')) $('#search-clear').hidden = true;
    update();
  }

  function update() {
    refreshFacets();
    syncPriceUI();
    render();
  }

  /* ---------- التشغيل ---------- */
  // فحص الإصدار: لو نُشر تحديث جديد، أعد تحميل الصفحة مرة واحدة كي لا يرى الزائر نسخة قديمة.
  async function checkVersion() {
    try {
      // ?t= makes every request a unique URL, so GitHub Pages' CDN cache cannot serve a stale version.json.
      const res = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const { v } = await res.json();
      const mine = document.querySelector('meta[name="app-version"]');
      const current = mine ? mine.content : '';
      if (!v || !current || v === current) return;
      if (sessionStorage.getItem('app_version_seen') === v) return;
      sessionStorage.setItem('app_version_seen', v);
      const url = new URL(location.href);
      url.searchParams.set('appv', v);
      location.replace(url.toString());
    } catch (e) { /* الفحص اختياري */ }
  }

  // ثيم حملة التخفيضات: sale-theme.json يقرر إن كان مفعّلاً. لا ملف أو خطأ = لا شيء يظهر.
  async function applySaleTheme() {
    let cfg = null;
    try {
      const res = await fetch('sale-theme.json', { cache: 'no-store' });
      if (res.ok) cfg = await res.json();
    } catch (e) { /* الملف اختياري */ }
    if (!cfg || !cfg.enabled) return;

    const endsAt = cfg.endsAt ? new Date(cfg.endsAt) : null;
    if (endsAt && isNaN(endsAt)) return;
    if (endsAt && endsAt.getTime() < Date.now()) return;   // الحملة انتهت

    const root = document.documentElement;
    root.dataset.saleTheme = cfg.theme || 'neon';

    const strip = $('#sale-strip');
    if (strip && cfg.strip && sessionStorage.getItem('sale_strip_dismissed') !== '1') {
      strip.innerHTML = `
        <span class="sale-text">${esc(cfg.strip)}</span>
        ${endsAt ? `<span class="sale-count" aria-hidden="true"></span>` : ''}
        <button class="sale-link" type="button">شوف العروض</button>
        <button class="sale-close" type="button" aria-label="إخفاء شريط التخفيضات">✕</button>`;
      strip.hidden = false;

      if (endsAt) {
        const tick = () => {
          const left = endsAt.getTime() - Date.now();
          const box = strip.querySelector('.sale-count');
          if (!box) return;
          if (left <= 0) { location.reload(); return; }
          const s = Math.floor(left / 1000);
          const pad = (n) => String(n).padStart(2, '0');
          box.textContent = `⏱ تنتهي بعد ${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
        };
        tick();
        setInterval(tick, 1000);
      }

      strip.querySelector('.sale-link').addEventListener('click', () => {
        state.sale = true;
        update();
        jumpToResults();
        toast('طبّقت التصفية: منتجات عليها تخفيضات');
      });
      strip.querySelector('.sale-close').addEventListener('click', () => {
        sessionStorage.setItem('sale_strip_dismissed', '1');
        strip.hidden = true;
        syncStickyOffset();
      });

      syncStickyOffset();
    }
  }

  async function load() {
    const res = await fetch('products.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('products.json أعاد الخطأ ' + res.status);
    const data = await res.json();
    if (!Array.isArray(data.products)) throw new Error('لا بد أن يحتوي products.json على مصفوفة products');
    // المنتجات المخفية بإعدادات الكتالوج لا تُعرض أصلاً: لا في القائمة ولا في أعداد الفلاتر
    // ولا في السلة، تماماً كما هي الحال في كتالوج Meta.
    const meta = data.meta || {};
    const total = data.products.length;
    data.products = data.products.filter((p) => isShown(p, meta));
    if (data.products.length !== total) {
      console.info(`${total - data.products.length} من ${total} منتجاً مخفية بإعدادات الكتالوج`);
    }
    return data;
  }

  async function init() {
    const savedTheme = localStorage.getItem('northline_theme');
    if (savedTheme) document.documentElement.dataset.theme = savedTheme;
    checkVersion();
    applySaleTheme();
    updateCartBadge();
    $('#grid').innerHTML = skeleton().repeat(8);

    try {
      DATA = await load();
    } catch (err) {
      $('#count').textContent = 'تعذّر تحميل الكتالوج';
      $('#grid').innerHTML = `<div class="empty"><h3>تعذّر تحميل الكتالوج</h3>
        <p>يبدو أن هناك خللاً مؤقتاً. أعد تحميل الصفحة بعد قليل، أو تصفّح العطور مباشرة في
        <a href="https://perfumespalace.store">متجر قصر العطور</a>.</p></div>`;
      console.error('load failed:', err);
      return;
    }

    const meta = DATA.meta || {};
    // تنظيف السلة من منتجات لم تعد في الكتالوج بعد تحديث البيانات.
    const known = new Set(DATA.products.map((p) => p.id));
    [...cart.keys()].forEach((id) => { if (!known.has(id)) cart.delete(id); });
    saveCart();
    BY_ID = new Map(DATA.products.map((x) => [String(x.id), x]));

    // اسم المتجر يبقى موصولاً بالبيانات، مع الحفاظ على عنوان SEO المحسّن في index.html.
    const storeName = meta.store || 'قصر العطور';
    if (!DEFAULT_TITLE || DEFAULT_TITLE === `${storeName} — الكتالوج`) {
      document.title = `${storeName} — عطور أصلية في فلسطين | Perfumes Palace`;
    }
    $$('.logo').forEach((el) => el.setAttribute('aria-label', `${storeName} — Perfumes Palace`));
    $('#updated').textContent = new Date(meta.updated || Date.now())
      .toLocaleDateString(locale(), { month: 'long', day: 'numeric', year: 'numeric' });

    // زر واتساب في الشريط العلوي: الرقم يُقرأ من بيانات الكتالوج حتى لا يتكرر في مكانين.
    const waDigits = String(meta.whatsapp || '').replace(/\D/g, '');
    const waBtn = $('#wa-chat');
    const waHref = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent('مرحباً، لدي استفسار عن منتجات قصر العطور')}` : '';
    if (waBtn && waHref) {
      waBtn.href = waHref;
      waBtn.hidden = false;
    }
    const footerWa = $('#footer-wa');
    if (footerWa && waHref) {
      footerWa.href = waHref;
      footerWa.hidden = false;
    }

    buildFacets();
    buildAltIndex();
    readState();
    state.min = Math.max(bounds.min, Math.min(state.min, bounds.max));
    state.max = Math.min(bounds.max, Math.max(state.max, bounds.min));
    FACETS.attrKeys.forEach((k) => { if (!state.attrs[k]) state.attrs[k] = new Set(); });

    renderFilters();
    bind();
    update();
    renderHero();
    bindHeroParallax();
    syncStickyOffset();

    // رابط مشاركة منتج (#p=<id>) يفتح النافذة مباشرة بعد تحميل الكتالوج.
    const sharedId = pFromHash();
    if (sharedId != null && DATA.products.some((x) => x.id === sharedId)) {
      openModal(sharedId, false);
      jumpToResults();
    }
  }

  init();
})();
