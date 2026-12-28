/* FramX Shared Storefront Engine
 * Single source of truth: data/config.json & data/products.json
 * Edit prices anytime in data/products.json (or via manage.html) and every page updates automatically.
 */

const FramX = (() => {
  const CACHE_BUST = () => `?v=${Date.now()}`;
  let state = { config: null, data: null };

  const LOGO_SVG = `<img src="assets/logo.jpg" alt="FramX Logo" class="brand-mark" />`;

  const WA_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L.06 24l6.3-1.65a11.87 11.87 0 0 0 5.7 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.9 9.89Zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg>`;

  const MENU_ICON = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatPrice(amount, config = state.config) {
    const sym = config?.currencySymbol || '₹';
    const num = Number(amount);
    if (Number.isNaN(num)) return `${sym}${amount}`;
    return `${sym}${num.toLocaleString('en-IN')}`;
  }

  function getStockMeta(status) {
    switch (status) {
      case 'out_of_stock':
        return { label: 'Out of Stock', cls: 'badge-stock-out', available: false };
      case 'made_to_order':
        return { label: 'Made to Order', cls: 'badge-stock-order', available: true };
      default:
        return { label: 'In Stock', cls: 'badge-stock-in', available: true };
    }
  }

  function getMinPrice(product) {
    if (Array.isArray(product.sizes) && product.sizes.length) {
      const prices = product.sizes
        .map(s => Number(s.price ?? product.price))
        .filter(n => !Number.isNaN(n));
      if (prices.length) return Math.min(...prices);
    }
    return Number(product.price) || 0;
  }

  function hasMultiplePrices(product) {
    if (!Array.isArray(product.sizes) || product.sizes.length < 2) return false;
    const unique = new Set(product.sizes.map(s => Number(s.price ?? product.price)));
    return unique.size > 1;
  }

  function buildWhatsAppOrderMessage({ product, sizeLabel, unitPrice, quantity = 1, config = state.config }) {
    const qty = Math.max(1, Number(quantity) || 1);
    const priceText = formatPrice(unitPrice, config);
    const lines = [
      'FRAMX ORDER REQUEST',
      'Hello FramX! I want to order this product.',
      `Product: ${product.name}`,
      `Product ID: ${product.id}`,
      `Size: ${sizeLabel}`,
      `Price: ${priceText}`,
      `Quantity: ${qty}`,
    ];
    if (qty > 1) {
      lines.push(`Total: ${formatPrice(Number(unitPrice) * qty, config)}`);
    }
    lines.push('Please confirm availability and delivery time.');
    lines.push('Thank you!');
    return lines.join('\n');
  }

  function buildWhatsAppUrl(message, config = state.config) {
    const raw = (config?.whatsappNumber || '918054608268').replace(/[^\d]/g, '');
    return `https://wa.me/${raw}?text=${encodeURIComponent(message)}`;
  }

  function resolveImageUrl(url) {
    if (!url) return 'assets/images/hero-banner.jpg';
    // Convert standard Google Drive sharing link to direct thumbnail/view URL automatically
    const driveMatch = String(url).match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (driveMatch) {
      return `https://drive.google.com/uc?export=view&id=${driveMatch[1]}`;
    }
    const openMatch = String(url).match(/drive\.google\.com\/open\?id=([^&]+)/);
    if (openMatch) {
      return `https://drive.google.com/uc?export=view&id=${openMatch[1]}`;
    }
    return url;
  }

  async function loadStore() {
    if (state.config && state.data) return state;
    const [configRes, dataRes] = await Promise.all([
      fetch(`data/config.json${CACHE_BUST()}`, { cache: 'no-store' }),
      fetch(`data/products.json${CACHE_BUST()}`, { cache: 'no-store' })
    ]);
    if (!configRes.ok || !dataRes.ok) {
      throw new Error('Could not load data/config.json or data/products.json.');
    }
    state.config = await configRes.json();
    state.data = await dataRes.json();
    return state;
  }

  function getCategoryName(catId) {
    const cat = state.data?.categories?.find(c => c.id === catId);
    return cat ? cat.name : catId;
  }

  function renderHeader(activePage = '') {
    const el = document.getElementById('site-header');
    if (!el) return;
    const navItems = [
      { id: 'home', label: 'Home', href: 'index.html' },
      { id: 'shop', label: 'Shop', href: 'shop.html' },
      { id: 'about', label: 'About', href: 'about.html' },
      { id: 'contact', label: 'Contact', href: 'contact.html' },
      { id: 'qr', label: 'QR Studio', href: 'qr.html' },
      { id: 'manage', label: 'Manage Prices', href: 'manage.html' },
    ];
    const linksHtml = navItems
      .map(item => `<a class="nav-link ${activePage === item.id ? 'active' : ''}" href="${item.href}">${item.label}</a>`)
      .join('');
    const waUrl = buildWhatsAppUrl('Hello FramX! I would like to inquire about photo frames.');

    el.className = 'site-header';
    el.innerHTML = `
      <div class="container nav-inner">
        <a href="index.html" class="brand" aria-label="FramX Home">
          ${LOGO_SVG}
          <div class="brand-text">
            <span class="brand-name">FRAM<span>X</span></span>
            <span class="brand-tag">${escapeHtml(state.config?.tagline || 'Make Your Walls Speak.')}</span>
          </div>
        </a>
        <nav class="nav-links" aria-label="Main navigation">${linksHtml}</nav>
        <div class="nav-actions">
          <a class="btn btn-whatsapp btn-sm btn-desktop" href="${waUrl}" target="_blank" rel="noopener">
            ${WA_ICON} WhatsApp
          </a>
          <button class="menu-toggle" id="menu-toggle" aria-label="Toggle menu" aria-expanded="false">
            ${MENU_ICON}
          </button>
        </div>
      </div>
      <div class="mobile-drawer" id="mobile-drawer">
        ${linksHtml}
        <a class="btn btn-whatsapp btn-block" style="margin-top:8px" href="${waUrl}" target="_blank" rel="noopener">
          ${WA_ICON} Chat on WhatsApp
        </a>
      </div>`;

    const toggle = document.getElementById('menu-toggle');
    const drawer = document.getElementById('mobile-drawer');
    if (toggle && drawer) {
      toggle.addEventListener('click', () => {
        const open = drawer.classList.toggle('open');
        toggle.setAttribute('aria-expanded', String(open));
      });
    }
  }

  function renderFooter() {
    const el = document.getElementById('site-footer');
    if (!el) return;
    const cfg = state.config || {};
    const waUrl = buildWhatsAppUrl('Hello FramX! I saw your website and want to order a frame.');
    const cats = (state.data?.categories || []).slice(0, 6);
    el.className = 'site-footer';
    el.innerHTML = `
      <div class="container">
        <div class="footer-grid">
          <div>
            <a href="index.html" class="brand" style="margin-bottom:14px">
              ${LOGO_SVG}
              <div class="brand-text">
                <span class="brand-name">FRAM<span>X</span></span>
                <span class="brand-tag">${escapeHtml(cfg.tagline || 'Make Your Walls Speak.')}</span>
              </div>
            </a>
            <p class="muted small" style="max-width:300px;margin-top:10px">
              ${escapeHtml(cfg.description || 'Premium Photo Frames, 3D Art, LED Frames & Wall Decor.')}
            </p>
          </div>
          <div class="footer-col">
            <h4>Explore</h4>
            <ul>
              <li><a href="index.html">Home</a></li>
              <li><a href="shop.html">Shop All Frames</a></li>
              <li><a href="about.html">About Us</a></li>
              <li><a href="contact.html">Contact & QR</a></li>
              <li><a href="qr.html">Printable QR Code</a></li>
            </ul>
          </div>
          <div class="footer-col">
            <h4>Categories</h4>
            <ul>
              ${cats.map(c => `<li><a href="shop.html?category=${encodeURIComponent(c.id)}">${escapeHtml(c.name)}</a></li>`).join('')}
            </ul>
          </div>
          <div class="footer-col">
            <h4>Order & Owner Tools</h4>
            <ul>
              <li><a href="${waUrl}" target="_blank" rel="noopener">WhatsApp: ${escapeHtml(cfg.whatsappDisplay || cfg.whatsappNumber)}</a></li>
              <li><a href="${escapeHtml(cfg.instagramUrl || 'https://instagram.com/theframX')}" target="_blank" rel="noopener">Instagram: ${escapeHtml(cfg.instagramHandle || '@theframX')}</a></li>
              <li class="muted small">${escapeHtml(cfg.workingHours || '')}</li>
              <li><a href="manage.html" style="color:var(--accent-bright)">Edit Prices / Products (JSON)</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} ${escapeHtml(cfg.brandName || 'FramX')}. All rights reserved.</span>
          <span>Offline + Online • Manual Confirmation via WhatsApp</span>
        </div>
      </div>`;

    // Floating WhatsApp button
    if (!document.getElementById('wa-float')) {
      const a = document.createElement('a');
      a.id = 'wa-float';
      a.className = 'wa-float';
      a.href = waUrl;
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = 'Order on WhatsApp';
      a.setAttribute('aria-label', 'Order on WhatsApp');
      a.innerHTML = `<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L.06 24l6.3-1.65a11.87 11.87 0 0 0 5.7 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.9 9.89Zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg>`;
      document.body.appendChild(a);
    }
  }

  function renderProductCard(product) {
    const stock = getStockMeta(product.stockStatus);
    const minPrice = getMinPrice(product);
    const multi = hasMultiplePrices(product);
    const firstSize = product.sizes?.[0] || { label: 'Standard', price: minPrice };
    const imgUrl = resolveImageUrl(product.images?.[0]);
    const catName = getCategoryName(product.category);
    const waMsg = buildWhatsAppOrderMessage({
      product,
      sizeLabel: firstSize.label,
      unitPrice: Number(firstSize.price ?? product.price),
      quantity: 1
    });
    const waUrl = buildWhatsAppUrl(waMsg);

    return `
      <article class="product-card">
        <a href="product.html?id=${encodeURIComponent(product.id)}" class="product-media" aria-label="${escapeHtml(product.name)}">
          <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(product.name)}" loading="lazy" />
          <div class="product-badges">
            <span class="badge badge-id">${escapeHtml(product.id)}</span>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px">
              ${product.newArrival ? '<span class="badge badge-new">NEW</span>' : ''}
              <span class="badge ${stock.cls}">${stock.label}</span>
            </div>
          </div>
        </a>
        <div class="product-body">
          <div class="product-meta">
            <span>${escapeHtml(catName)}</span>
          </div>
          <a href="product.html?id=${encodeURIComponent(product.id)}" class="product-title">${escapeHtml(product.name)}</a>
          <div class="product-sizes">
            ${(product.sizes || []).slice(0, 4).map(s => `<span class="size-chip">${escapeHtml(s.label)}</span>`).join('')}
          </div>
          <div class="product-footer">
            <div class="price-block">
              ${multi ? '<span class="price-from">Starting</span>' : '<span class="price-from">Price</span>'}
              <span class="price-value">${formatPrice(minPrice)}</span>
            </div>
            <div style="display:flex;gap:6px">
              <a href="product.html?id=${encodeURIComponent(product.id)}" class="btn btn-outline btn-sm">Details</a>
              ${stock.available
                ? `<a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" title="Order on WhatsApp" aria-label="Order ${escapeHtml(product.name)} on WhatsApp">${WA_ICON}</a>`
                : ''}
            </div>
          </div>
        </div>
      </article>`;
  }

  function showLoadError(containerId, err) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = `
      <div class="empty-state">
        <h3>Unable to load catalogue data</h3>
        <p class="muted small" style="margin-top:8px;max-width:520px;margin-inline:auto">
          FramX reads prices directly from <code>data/products.json</code> and <code>data/config.json</code>.
          When previewing locally, open this folder via a local server (for example VS Code Live Server or <code>python -m http.server</code>) or deploy on GitHub Pages.
        </p>
        <p class="mono small muted" style="margin-top:10px">${escapeHtml(err?.message || err)}</p>
      </div>`;
  }

  function showToast(msg) {
    let t = document.getElementById('framx-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'framx-toast';
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  async function init(activePage) {
    try {
      await loadStore();
      renderHeader(activePage);
      renderFooter();
      return state;
    } catch (err) {
      renderHeader(activePage);
      throw err;
    }
  }

  return {
    init,
    loadStore,
    escapeHtml,
    formatPrice,
    getStockMeta,
    getMinPrice,
    hasMultiplePrices,
    getCategoryName,
    resolveImageUrl,
    buildWhatsAppOrderMessage,
    buildWhatsAppUrl,
    renderProductCard,
    showLoadError,
    showToast,
    WA_ICON,
    LOGO_SVG,
    get state() { return state; }
  };
})();
