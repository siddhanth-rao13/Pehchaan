function generateSite(data) {
  const safe = normalizeSiteData(data);
  const localLang = getHtmlLang(safe.language_detected);
  const content = buildContentModel(safe);
  const initialLang = content.local.business_name ? 'local' : 'en';
  const phoneHref = safe.contact ? `tel:${escapeAttribute(safe.contact)}` : '#';
  const whatsappHref = buildWhatsAppLink(safe.whatsapp || safe.contact);
  const mapHref = buildMapsLink(content.local.location || content.en.location, safe.maps_link);

  return `<!DOCTYPE html>
<html lang="${escapeAttribute(localLang)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(safe.business_name || 'Business Website')} | Pehchaan</title>
  <style>
    :root {
      --bg: #f5f1e8;
      --surface: #fffdf9;
      --surface-2: #f6efe2;
      --text: #1f2937;
      --muted: #667085;
      --line: rgba(15, 23, 42, 0.08);
      --brand: #b45309;
      --brand-dark: #8d3c06;
      --brand-soft: #fff2e2;
      --accent: #0f766e;
      --accent-soft: #e8faf7;
      --shadow: 0 14px 40px rgba(15, 23, 42, 0.08);
      --radius: 24px;
      --radius-sm: 18px;
      --max: 1160px;
    }

    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }

    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, #fff4e8 0, transparent 24%),
        radial-gradient(circle at top right, #ecfdf7 0, transparent 20%),
        linear-gradient(180deg, #faf6ef 0%, #f5f1e8 100%);
      line-height: 1.5;
    }

    a { color: inherit; text-decoration: none; }

    .container {
      width: min(var(--max), calc(100% - 32px));
      margin: 0 auto;
    }

    .site-header {
      position: sticky;
      top: 0;
      z-index: 40;
      background: rgba(245, 241, 232, 0.82);
      backdrop-filter: blur(16px);
      border-bottom: 1px solid var(--line);
    }

    .header-inner {
      min-height: 72px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .brand-meta {
      min-width: 0;
    }

    .brand-kicker {
      margin: 0;
      font-size: 0.78rem;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-weight: 800;
    }

    .brand-name {
      margin: 4px 0 0;
      font-size: 1.05rem;
      font-weight: 800;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .lang-toggle {
      display: inline-flex;
      gap: 4px;
      padding: 4px;
      background: var(--surface);
      border-radius: 999px;
      border: 1px solid var(--line);
      box-shadow: var(--shadow);
      flex-shrink: 0;
    }

    .lang-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--muted);
      font: inherit;
      font-size: 0.9rem;
      font-weight: 700;
      padding: 10px 14px;
      border-radius: 999px;
      cursor: pointer;
      transition: 0.2s ease;
    }

    .lang-btn.active {
      background: var(--text);
      color: #fff;
    }

    main {
      padding: 28px 0 100px;
    }

    .hero {
      padding: 8px 0 18px;
    }

    .hero-shell {
      display: grid;
      gap: 18px;
    }

    .hero-card {
      position: relative;
      overflow: hidden;
      border-radius: 32px;
      color: #fff;
      padding: 28px 22px;
      background:
        linear-gradient(135deg, rgba(180, 83, 9, 0.97), rgba(15, 118, 110, 0.92)),
        var(--brand);
      box-shadow: 0 20px 50px rgba(141, 60, 6, 0.18);
    }

    .hero-card::before,
    .hero-card::after {
      content: "";
      position: absolute;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.08);
      pointer-events: none;
    }

    .hero-card::before {
      width: 220px;
      height: 220px;
      top: -80px;
      right: -60px;
    }

    .hero-card::after {
      width: 160px;
      height: 160px;
      bottom: -70px;
      right: 24px;
    }

    .hero-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      font-size: 0.8rem;
      font-weight: 800;
      margin-bottom: 14px;
    }

    .hero-title {
      margin: 0;
      font-size: clamp(2rem, 8vw, 4rem);
      line-height: 0.95;
      letter-spacing: -0.04em;
      max-width: 11ch;
    }

    .hero-text {
      margin: 16px 0 0;
      max-width: 58ch;
      font-size: 1rem;
      color: rgba(255, 255, 255, 0.92);
    }

    .hero-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 22px;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 48px;
      padding: 0 18px;
      border-radius: 999px;
      font-size: 0.95rem;
      font-weight: 800;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }

    .btn:hover { transform: translateY(-1px); }

    .btn-primary {
      background: #fff;
      color: var(--brand-dark);
    }

    .btn-secondary {
      background: rgba(255, 255, 255, 0.14);
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.2);
    }

    .facts {
      display: grid;
      gap: 12px;
    }

    .fact-card,
    .section-card,
    .info-card,
    .product-card {
      background: var(--surface);
      border: 1px solid var(--line);
      box-shadow: var(--shadow);
    }

    .fact-card {
      border-radius: 20px;
      padding: 16px;
    }

    .fact-label,
    .section-kicker,
    .info-label {
      margin: 0 0 8px;
      font-size: 0.78rem;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-weight: 800;
    }

    .fact-value,
    .info-value {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
      word-break: break-word;
    }

    .section {
      padding: 18px 0;
    }

    .section-card {
      border-radius: var(--radius);
      padding: 22px 18px;
    }

    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-bottom: 18px;
    }

    .section-title {
      margin: 0;
      font-size: 1.3rem;
      font-weight: 800;
      letter-spacing: -0.03em;
    }

    .section-desc,
    .about-copy {
      margin: 0;
      color: var(--muted);
      font-size: 0.98rem;
    }

    .products-grid,
    .info-grid {
      display: grid;
      gap: 12px;
      grid-template-columns: 1fr;
    }

    .product-card {
      border-radius: 20px;
      padding: 16px;
      background: linear-gradient(180deg, #fff, #fff9f1);
    }

    .product-title {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
    }

    .info-card {
      border-radius: 20px;
      padding: 16px;
    }

    .contact-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 16px;
    }

    .btn-call {
      background: var(--text);
      color: #fff;
    }

    .btn-whatsapp {
      background: #25d366;
      color: #fff;
    }

    .map-link {
      display: inline-flex;
      margin-top: 12px;
      color: var(--accent);
      font-weight: 700;
    }

    .footer {
      padding-top: 8px;
      text-align: center;
      color: var(--muted);
      font-size: 0.9rem;
    }

    .floating-wa {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 45;
      width: 58px;
      height: 58px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #25d366;
      color: #fff;
      box-shadow: 0 18px 30px rgba(37, 211, 102, 0.28);
      font-size: 1.4rem;
    }

    .hidden { display: none !important; }

    @media (min-width: 720px) {
      .hero-card { padding: 40px 34px; }
      .facts { grid-template-columns: repeat(3, 1fr); }
      .products-grid { grid-template-columns: repeat(2, 1fr); }
      .info-grid { grid-template-columns: repeat(2, 1fr); }
      .section-card { padding: 28px; }
    }

    @media (min-width: 980px) {
      .hero-shell { grid-template-columns: 1.25fr 0.75fr; align-items: stretch; }
      .products-grid { grid-template-columns: repeat(3, 1fr); }
    }
  </style>
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <div class="brand-meta">
        <p class="brand-kicker" id="headerTag">Local Business Website</p>
        <p class="brand-name" id="headerName">${escapeHtml(content[initialLang].business_name || 'Business')}</p>
      </div>
      <div class="lang-toggle" aria-label="Language toggle">
        <button class="lang-btn ${initialLang === 'local' ? 'active' : ''}" data-lang="local" type="button">Local</button>
        <button class="lang-btn ${initialLang === 'en' ? 'active' : ''}" data-lang="en" type="button">English</button>
      </div>
    </div>
  </header>

  <main>
    <section class="hero">
      <div class="container hero-shell">
        <div class="hero-card">
          <div class="hero-badge" id="heroEyebrow">Trusted Local Business</div>
          <h1 class="hero-title" id="heroName"></h1>
          <p class="hero-text" id="heroDescription"></p>
          <div class="hero-actions">
            <a class="btn btn-primary" id="callCta" href="${phoneHref}">Call Now</a>
            <a class="btn btn-secondary" id="whatsappCta" href="${whatsappHref}" target="_blank" rel="noopener">WhatsApp</a>
          </div>
        </div>

        <div class="facts">
          <div class="fact-card">
            <p class="fact-label" id="hoursLabel">Working Hours</p>
            <p class="fact-value" id="hoursValue"></p>
          </div>
          <div class="fact-card">
            <p class="fact-label" id="locationLabel">Location</p>
            <p class="fact-value" id="locationValue"></p>
          </div>
          <div class="fact-card">
            <p class="fact-label" id="phoneLabel">Phone</p>
            <p class="fact-value" id="phoneValue"></p>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="products">
      <div class="container section-card">
        <div class="section-head">
          <div>
            <p class="section-kicker" id="productsKicker">What We Offer</p>
            <h2 class="section-title" id="productsTitle">Products & Services</h2>
          </div>
          <p class="section-desc" id="productsDesc">Explore what this business offers.</p>
        </div>
        <div class="products-grid" id="productsGrid"></div>
      </div>
    </section>

    <section class="section" id="about">
      <div class="container section-card">
        <div class="section-head">
          <div>
            <p class="section-kicker" id="aboutKicker">About</p>
            <h2 class="section-title" id="aboutTitle">About This Business</h2>
          </div>
        </div>
        <p class="about-copy" id="aboutCopy"></p>
      </div>
    </section>

    <section class="section" id="contact">
      <div class="container section-card">
        <div class="section-head">
          <div>
            <p class="section-kicker" id="contactKicker">Contact</p>
            <h2 class="section-title" id="contactTitle">Get in Touch</h2>
          </div>
        </div>
        <div class="info-grid">
          <div class="info-card">
            <p class="info-label" id="contactPhoneLabel">Phone Number</p>
            <p class="info-value"><a id="contactPhone" href="${phoneHref}">${escapeHtml(safe.contact || '-')}</a></p>
          </div>
          <div class="info-card">
            <p class="info-label" id="contactWhatsappLabel">WhatsApp</p>
            <p class="info-value"><a id="contactWhatsapp" href="${whatsappHref}" target="_blank" rel="noopener">${escapeHtml(safe.whatsapp || safe.contact || '-')}</a></p>
          </div>
        </div>
        <div class="contact-actions">
          <a class="btn btn-call" id="callNowBtn" href="${phoneHref}">Call Now</a>
          <a class="btn btn-whatsapp" id="whatsappBtn" href="${whatsappHref}" target="_blank" rel="noopener">WhatsApp</a>
        </div>
      </div>
    </section>

    <section class="section" id="location">
      <div class="container section-card">
        <div class="section-head">
          <div>
            <p class="section-kicker" id="locationKicker">Visit</p>
            <h2 class="section-title" id="locationTitle">Location</h2>
          </div>
        </div>
        <div class="info-grid">
          <div class="info-card">
            <p class="info-label" id="addressLabel">Address</p>
            <p class="info-value" id="addressValue"></p>
            <a class="map-link ${mapHref ? '' : 'hidden'}" id="mapLink" href="${mapHref || '#'}" target="_blank" rel="noopener">Open in Google Maps</a>
          </div>
          <div class="info-card">
            <p class="info-label" id="workingHoursLabel">Working Hours</p>
            <p class="info-value" id="workingHoursValue"></p>
          </div>
        </div>
      </div>
    </section>

    <footer class="footer container">
      <p id="footerText">Built for local business customers.</p>
    </footer>
  </main>

  <a class="floating-wa ${whatsappHref === '#' ? 'hidden' : ''}" id="floatingWhatsapp" href="${whatsappHref}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">💬</a>

  <script>
    const business = ${serializeForScript({ content, links: { phoneHref, whatsappHref, mapHref }, localLang, initialLang })};

    function renderProducts(items) {
      const grid = document.getElementById('productsGrid');
      const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];
      grid.innerHTML = safeItems.length
        ? safeItems.map((item) => '<article class="product-card"><h3 class="product-title">' + escapeHtml(item) + '</h3></article>').join('')
        : '<article class="product-card"><h3 class="product-title">Coming soon</h3></article>';
    }

    function renderLanguage(lang) {
      const data = business.content[lang] || business.content.local || business.content.en;
      const labels = data.labels;

      document.documentElement.lang = lang === 'en' ? 'en' : business.localLang;

      document.getElementById('headerTag').textContent = labels.headerTag;
      document.getElementById('headerName').textContent = data.business_name;
      document.getElementById('heroEyebrow').textContent = labels.heroEyebrow;
      document.getElementById('heroName').textContent = data.business_name;
      document.getElementById('heroDescription').textContent = data.description;

      document.getElementById('hoursLabel').textContent = labels.hoursLabel;
      document.getElementById('locationLabel').textContent = labels.locationLabel;
      document.getElementById('phoneLabel').textContent = labels.phoneLabel;
      document.getElementById('hoursValue').textContent = data.hours || '-';
      document.getElementById('locationValue').textContent = data.location || '-';
      document.getElementById('phoneValue').textContent = data.contact || '-';

      document.getElementById('productsKicker').textContent = labels.productsKicker;
      document.getElementById('productsTitle').textContent = labels.productsTitle;
      document.getElementById('productsDesc').textContent = labels.productsDesc;
      document.getElementById('aboutKicker').textContent = labels.aboutKicker;
      document.getElementById('aboutTitle').textContent = labels.aboutTitle;
      document.getElementById('aboutCopy').textContent = data.about;
      document.getElementById('contactKicker').textContent = labels.contactKicker;
      document.getElementById('contactTitle').textContent = labels.contactTitle;
      document.getElementById('contactPhoneLabel').textContent = labels.contactPhoneLabel;
      document.getElementById('contactWhatsappLabel').textContent = labels.contactWhatsappLabel;
      document.getElementById('locationKicker').textContent = labels.locationKicker;
      document.getElementById('locationTitle').textContent = labels.locationTitle;
      document.getElementById('addressLabel').textContent = labels.addressLabel;
      document.getElementById('workingHoursLabel').textContent = labels.workingHoursLabel;
      document.getElementById('footerText').textContent = labels.footerText;
      document.getElementById('addressValue').textContent = data.location || '-';
      document.getElementById('workingHoursValue').textContent = data.hours || '-';

      const callIds = ['callCta', 'callNowBtn'];
      callIds.forEach((id) => {
        const el = document.getElementById(id);
        el.textContent = labels.callNow;
        el.href = business.links.phoneHref;
      });

      const waIds = ['whatsappCta', 'whatsappBtn'];
      waIds.forEach((id) => {
        const el = document.getElementById(id);
        el.textContent = labels.whatsapp;
        el.href = business.links.whatsappHref;
      });

      const phoneEl = document.getElementById('contactPhone');
      phoneEl.textContent = data.contact || '-';
      phoneEl.href = business.links.phoneHref;

      const waEl = document.getElementById('contactWhatsapp');
      waEl.textContent = data.whatsapp || data.contact || '-';
      waEl.href = business.links.whatsappHref;

      const mapLink = document.getElementById('mapLink');
      mapLink.textContent = labels.mapLink;
      mapLink.href = business.links.mapHref || '#';
      mapLink.classList.toggle('hidden', !business.links.mapHref);

      renderProducts(data.products);

      document.querySelectorAll('.lang-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.lang === lang);
      });
    }

    function escapeHtml(value) {
      return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => renderLanguage(btn.dataset.lang));
    });

    renderLanguage(business.initialLang);
  </script>
</body>
</html>`;
}

function buildContentModel(data) {
  const local = normalizeLanguageContent(data.language.local, data);
  const english = normalizeLanguageContent(data.language.en, {
    ...data,
    business_name: data.business_name_en || data.business_name,
    category: data.category_en || data.category,
    tagline: data.tagline_en || data.tagline,
    description: data.description_en || data.description,
    about: data.about_en || data.description_en || data.description,
    location: data.location_en || data.location,
    hours: data.hours_en || data.hours,
    products: Array.isArray(data.products_en) && data.products_en.length ? data.products_en : data.products
  });

  return {
    local: {
      ...local,
      labels: getLabels('local', data.language_detected)
    },
    en: {
      ...english,
      labels: getLabels('en', data.language_detected)
    }
  };
}

function normalizeSiteData(data = {}) {
  const language = typeof data.language === 'object' && data.language ? data.language : {};
  return {
    business_name: asText(data.business_name),
    business_name_en: asText(data.business_name_en),
    category: asText(data.category),
    category_en: asText(data.category_en),
    tagline: asText(data.tagline),
    tagline_en: asText(data.tagline_en),
    description: asText(data.description),
    description_en: asText(data.description_en),
    about_en: asText(data.about_en),
    products: normalizeProducts(data.products),
    products_en: normalizeProducts(data.products_en),
    location: asText(data.location),
    location_en: asText(data.location_en),
    hours: asText(data.hours),
    hours_en: asText(data.hours_en),
    contact: asText(data.contact),
    whatsapp: asText(data.whatsapp),
    maps_link: asText(data.maps_link),
    language_detected: normalizeLanguageCode(data.language_detected),
    language: {
      en: normalizeLanguageContent(language.en, data),
      local: normalizeLanguageContent(language.local, data)
    }
  };
}

function normalizeLanguageContent(content = {}, fallback = {}) {
  return {
    business_name: asText(content.business_name) || asText(fallback.business_name),
    description: asText(content.description) || asText(fallback.tagline) || asText(fallback.description),
    about: asText(content.about) || asText(content.description) || asText(fallback.about) || asText(fallback.description),
    products: normalizeProducts(content.products).length ? normalizeProducts(content.products) : normalizeProducts(fallback.products),
    location: asText(content.location) || asText(fallback.location),
    hours: asText(content.hours) || asText(fallback.hours),
    contact: asText(content.contact) || asText(fallback.contact),
    whatsapp: asText(content.whatsapp) || asText(fallback.whatsapp) || asText(fallback.contact),
    maps_link: asText(content.maps_link) || asText(fallback.maps_link)
  };
}

function normalizeProducts(products) {
  return Array.isArray(products)
    ? products.map((item) => asText(item)).filter(Boolean).slice(0, 12)
    : [];
}

function asText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeLanguageCode(languageCode) {
  const value = asText(languageCode).toLowerCase();
  if (value.startsWith('te')) return 'te';
  if (value.startsWith('kn')) return 'kn';
  return 'hi';
}

function buildWhatsAppLink(number) {
  const cleaned = String(number || '').replace(/\D/g, '');
  return cleaned ? `https://wa.me/91${cleaned}` : '#';
}

function buildMapsLink(location, explicitLink) {
  if (explicitLink) return explicitLink;
  if (!location) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
}

function getHtmlLang(languageCode) {
  return normalizeLanguageCode(languageCode);
}

function getLabels(lang, localLang) {
  const language = normalizeLanguageCode(localLang);
  const localLabels = {
    hi: {
      headerTag: 'स्थानीय व्यवसाय वेबसाइट',
      heroEyebrow: 'विश्वसनीय स्थानीय व्यवसाय',
      callNow: 'अभी कॉल करें',
      whatsapp: 'व्हाट्सऐप',
      hoursLabel: 'समय',
      locationLabel: 'स्थान',
      phoneLabel: 'फ़ोन',
      productsKicker: 'हम क्या देते हैं',
      productsTitle: 'प्रोडक्ट्स और सर्विसेस',
      productsDesc: 'हमारी सेवाएँ और उत्पाद देखें।',
      aboutKicker: 'हमारे बारे में',
      aboutTitle: 'व्यवसाय के बारे में',
      contactKicker: 'संपर्क',
      contactTitle: 'संपर्क करें',
      contactPhoneLabel: 'फ़ोन नंबर',
      contactWhatsappLabel: 'व्हाट्सऐप',
      locationKicker: 'लोकेशन',
      locationTitle: 'हम कहाँ हैं',
      addressLabel: 'पता',
      workingHoursLabel: 'कार्य समय',
      mapLink: 'Google Maps में खोलें',
      footerText: 'स्थानीय ग्राहकों के लिए बनाया गया।'
    },
    te: {
      headerTag: 'స్థానిక వ్యాపార వెబ్‌సైట్',
      heroEyebrow: 'నమ్మకమైన స్థానిక వ్యాపారం',
      callNow: 'ఇప్పుడే కాల్ చేయండి',
      whatsapp: 'వాట్సాప్',
      hoursLabel: 'పని సమయం',
      locationLabel: 'ప్రాంతం',
      phoneLabel: 'ఫోన్',
      productsKicker: 'మేము ఏమి అందిస్తున్నాం',
      productsTitle: 'ఉత్పత్తులు మరియు సేవలు',
      productsDesc: 'ఈ వ్యాపారం అందించే సేవలు చూడండి.',
      aboutKicker: 'మా గురించి',
      aboutTitle: 'వ్యాపారం గురించి',
      contactKicker: 'సంప్రదించండి',
      contactTitle: 'మాతో మాట్లాడండి',
      contactPhoneLabel: 'ఫోన్ నంబర్',
      contactWhatsappLabel: 'వాట్సాప్',
      locationKicker: 'చేరుకోవడం',
      locationTitle: 'స్థానం',
      addressLabel: 'చిరునామా',
      workingHoursLabel: 'పని సమయం',
      mapLink: 'Google Maps లో చూడండి',
      footerText: 'స్థానిక కస్టమర్ల కోసం రూపొందించబడింది.'
    },
    kn: {
      headerTag: 'ಸ್ಥಳೀಯ ವ್ಯವಹಾರ ವೆಬ್‌ಸೈಟ್',
      heroEyebrow: 'ವಿಶ್ವಾಸಾರ್ಹ ಸ್ಥಳೀಯ ವ್ಯವಹಾರ',
      callNow: 'ಈಗ ಕರೆ ಮಾಡಿ',
      whatsapp: 'ವಾಟ್ಸ್ಆಪ್',
      hoursLabel: 'ಕೆಲಸದ ಸಮಯ',
      locationLabel: 'ಸ್ಥಳ',
      phoneLabel: 'ಫೋನ್',
      productsKicker: 'ನಾವು ಏನು ನೀಡುತ್ತೇವೆ',
      productsTitle: 'ಉತ್ಪನ್ನಗಳು ಮತ್ತು ಸೇವೆಗಳು',
      productsDesc: 'ಈ ವ್ಯವಹಾರ ನೀಡುವ ಸೇವೆಗಳನ್ನು ನೋಡಿ.',
      aboutKicker: 'ನಮ್ಮ ಬಗ್ಗೆ',
      aboutTitle: 'ವ್ಯವಹಾರದ ಬಗ್ಗೆ',
      contactKicker: 'ಸಂಪರ್ಕ',
      contactTitle: 'ಸಂಪರ್ಕಿಸಿ',
      contactPhoneLabel: 'ಫೋನ್ ಸಂಖ್ಯೆ',
      contactWhatsappLabel: 'ವಾಟ್ಸ್ಆಪ್',
      locationKicker: 'ಭೇಟಿ ನೀಡಿ',
      locationTitle: 'ಸ್ಥಳ',
      addressLabel: 'ವಿಳಾಸ',
      workingHoursLabel: 'ಕೆಲಸದ ಸಮಯ',
      mapLink: 'Google Maps ನಲ್ಲಿ ತೆರೆಯಿರಿ',
      footerText: 'ಸ್ಥಳೀಯ ಗ್ರಾಹಕರಿಗಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ.'
    }
  };

  const english = {
    headerTag: 'Local Business Website',
    heroEyebrow: 'Trusted Local Business',
    callNow: 'Call Now',
    whatsapp: 'WhatsApp',
    hoursLabel: 'Working Hours',
    locationLabel: 'Location',
    phoneLabel: 'Phone',
    productsKicker: 'What We Offer',
    productsTitle: 'Products & Services',
    productsDesc: 'Explore what this business offers.',
    aboutKicker: 'About',
    aboutTitle: 'About This Business',
    contactKicker: 'Contact',
    contactTitle: 'Get in Touch',
    contactPhoneLabel: 'Phone Number',
    contactWhatsappLabel: 'WhatsApp',
    locationKicker: 'Visit',
    locationTitle: 'Location',
    addressLabel: 'Address',
    workingHoursLabel: 'Working Hours',
    mapLink: 'Open in Google Maps',
    footerText: 'Built for local business customers.'
  };

  return lang === 'en' ? english : (localLabels[language] || localLabels.hi);
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

function serializeForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

module.exports = { generateSite };
