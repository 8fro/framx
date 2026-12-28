/* FramX Shared Storefront Engine
 * Clean Editorial White Theme — Single source of truth: data/config.json & data/products.json
 * Edit prices anytime in data/products.json (or via manage.html) and every page updates automatically.
 */

const FramX = (() => {
  const CACHE_BUST = () => `?v=${Date.now()}`;
  let state = { config: null, data: null };

  const LOGO_IMG = `<img src="assets/logo.jpg" alt="FramX Logo" class="brand-mark" />`;

  const WA_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L.06 24l6.3-1.65a11.87 11.87 0 0 0 5.7 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.9 9.89Zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg>`;

  const MENU_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 9h16M4 15h16"/></svg>`;
  const SEARCH_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="11" cy="11" r="7.5"/><path d="M20 20l-3.8-3.8"/></svg>`;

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
        return { label: 'Out of Stock', cls: 'stock-out', badgeCls: 'badge-stock-out', available: false };
      case 'made_to_order':
        return { label: 'Made to Order', cls: 'stock-order', badgeCls: 'badge-stock-order', available: true };
      default:
        return { label: 'In Stock', cls: 'stock-in', badgeCls: 'badge-stock-in', available: true };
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
    const driveMatch = String(url).match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (driveMatch) return `https://drive.google.com/uc?export=view&id=${driveMatch[1]}`;
    const openMatch = String(url).match(/drive\.google\.com\/open\?id=([^&]+)/);
    if (openMatch) return `https://drive.google.com/uc?export=view&id=${openMatch[1]}`;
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
      { id: 'shop', label: 'Catalog', href: 'shop.html' },
      { id: 'about', label: 'About', href: 'about.html' },
      { id: 'contact', label: 'Contact', href: 'contact.html' },
      { id: 'qr', label: 'QR', href: 'qr.html' },
    ];
    const linksHtml = navItems
      .map(item => `<a class="nav-link ${activePage === item.id ? 'active' : ''}" href="${item.href}">${item.label}</a>`)
      .join('');
    const waUrl = buildWhatsAppUrl('Hello FramX! I would like to inquire about photo frames.');

    el.className = 'site-header';
    el.innerHTML = `
      <div class="container nav-inner">
        <div class="nav-left">
          <button class="icon-btn menu-toggle" id="menu-toggle" aria-label="Toggle menu" aria-expanded="false">
            ${MENU_ICON}
          </button>
          ${linksHtml}
        </div>
        <a href="index.html" class="brand" aria-label="FramX Home">
          ${LOGO_IMG}
        </a>
        <div class="nav-right">
          <a href="shop.html" class="icon-btn" aria-label="Search catalog" title="Search catalog">${SEARCH_ICON}</a>
          <a href="manage.html" class="nav-link nav-desktop ${activePage === 'manage' ? 'active' : ''}">Manage</a>
          <a href="${waUrl}" target="_blank" rel="noopener" class="icon-btn" aria-label="Order on WhatsApp" title="WhatsApp">${WA_ICON}</a>
        </div>
      </div>
      <div class="mobile-drawer" id="mobile-drawer">
        ${linksHtml}
        <a class="nav-link ${activePage === 'manage' ? 'active' : ''}" href="manage.html">Manage Prices</a>
        <a class="btn btn-dark btn-block" style="margin-top:14px" href="${waUrl}" target="_blank" rel="noopener">
          ${WA_ICON} Order on WhatsApp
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
    el.className = 'site-footer';
    el.innerHTML = `
      <div class="container">
        <div class="footer-grid">
          <div>
            <a href="index.html" class="brand" style="margin-bottom:14px">
              ${LOGO_IMG}
              <span style="font-family:var(--font-display);font-size:1.15rem;letter-spacing:0.14em;text-transform:uppercase;color:#fff">FRAMX</span>
            </a>
            <p style="color:rgba(255,255,255,0.62);font-size:0.88rem;max-width:280px;margin-top:8px">
              ${escapeHtml(cfg.tagline || 'Make Your Walls Speak.')}
            </p>
          </div>
          <div class="footer-col">
            <h4>Quick Links</h4>
            <ul>
              <li><a href="index.html">Home</a></li>
              <li><a href="shop.html">Catalog</a></li>
              <li><a href="about.html">About Us</a></li>
              <li><a href="contact.html">Contact</a></li>
              <li><a href="qr.html">Printable QR Code</a></li>
            </ul>
          </div>
          <div class="footer-col">
            <h4>Follow & Order</h4>
            <ul>
              <li><a href="${escapeHtml(cfg.instagramUrl || 'https://instagram.com/theframX')}" target="_blank" rel="noopener">Instagram (${escapeHtml(cfg.instagramHandle || '@theframX')})</a></li>
              <li><a href="${waUrl}" target="_blank" rel="noopener">WhatsApp: ${escapeHtml(cfg.whatsappDisplay || cfg.whatsappNumber)}</a></li>
              <li style="color:rgba(255,255,255,0.5);font-size:0.82rem">${escapeHtml(cfg.workingHours || '')}</li>
            </ul>
          </div>
          <div class="footer-col">
            <h4>Owner Tools</h4>
            <ul>
              <li><a href="manage.html">Edit Prices (JSON)</a></li>
              <li><a href="qr.html">Download QR Poster</a></li>
              <li style="color:rgba(255,255,255,0.5);font-size:0.82rem">Manual delivery confirmation via WhatsApp.</li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} ${escapeHtml(cfg.brandName || 'FramX')}. All Rights Reserved.</span>
          <span>Offline + Online • WhatsApp Ordering</span>
        </div>
      </div>`;

    if (!document.getElementById('wa-float')) {
      const a = document.createElement('a');
      a.id = 'wa-float';
      a.className = 'wa-float';
      a.href = waUrl;
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = 'Order on WhatsApp';
      a.setAttribute('aria-label', 'Order on WhatsApp');
      a.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L.06 24l6.3-1.65a11.87 11.87 0 0 0 5.7 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.9 9.89Zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg>`;
      document.body.appendChild(a);
    }
  }

  /* Minimal clean product card (FrameVault-inspired: sharp 4:5 photo, uppercase title, clean price, optional pill button) */
  function renderProductCard(product, opts = {}) {
    const showButton = Boolean(opts.showButton);
    const showNew = Boolean(opts.showNew);
    const stock = getStockMeta(product.stockStatus);
    const minPrice = getMinPrice(product);
    const multi = hasMultiplePrices(product);
    const imgUrl = resolveImageUrl(product.images?.[0]);
    const detailHref = `product.html?id=${encodeURIComponent(product.id)}`;

    let cornerBadge = '';
    if (!stock.available) {
      cornerBadge = '<span class="badge-corner badge-corner-sold">Sold Out</span>';
    } else if (showNew && product.newArrival) {
      cornerBadge = '<span class="badge-corner">New</span>';
    }

    return `
      <article class="product-card">
        <a href="${detailHref}" class="product-media" aria-label="${escapeHtml(product.name)}">
          <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(product.name)}" loading="lazy" />
          ${cornerBadge}
        </a>
        <div class="product-body">
          <a href="${detailHref}" class="product-title">${escapeHtml(product.name)}</a>
          <div class="product-price-row">
            <span class="product-price-main">${multi ? 'From ' : ''}${formatPrice(minPrice)}</span>
            ${product.stockStatus === 'made_to_order' ? '<span style="font-size:0.74rem;color:var(--ink-muted)">Custom</span>' : ''}
          </div>
          ${showButton ? `<a href="${detailHref}" class="product-card-btn">${stock.available ? 'Order Now' : 'View Details'}</a>` : ''}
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
          Open this folder via a local server or GitHub Pages.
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
    LOGO_IMG,
    get state() { return state; }
  };
})();
