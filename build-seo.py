# -*- coding: utf-8 -*-
"""
Static SEO & AI-Search (GEO/AEO) generator for Perfumes Palace (قصر العطور — فلسطين).

Reads products.json (single source of truth) and generates 100% white-hat,
Google-policy-compliant, crawlable static pages and machine-readable files for
both traditional search engines (Google, Bing, DuckDuckGo, Applebot) and
AI search assistants (ChatGPT / OAI-SearchBot, Claude, Perplexity, Gemini):

  * p/<slug>-<id>/index.html     Static Product pages with Product + Offer + BreadcrumbList JSON-LD
  * brand/<slug>/index.html      Static Brand landing pages with CollectionPage + ItemList JSON-LD
  * palestine/index.html         Flagship Arabic + English hub: Original Perfumes in Palestine
  * alternatives/index.html      Complete Perfume Alternatives / Dupes guide mapped to ~96 originals
  * niche/, designer/, decants/, bundles/, men/, women/, unisex/, faq/
  * robots.txt                   Explicitly welcomes Search + AI search crawlers; blocks scratch folders
  * sitemap.xml                  Valid W3C XML sitemap of every canonical, indexable URL
  * llms.txt & llms-full.txt     Clean bilingual Markdown catalog & facts for LLMs / AI search
  * 404.html                     Branded fallback page for GitHub Pages
  * index.html                   Updates SEO markers (meta/OG/JSON-LD + visible hub & <noscript> index)

Run:
  python build-seo.py
"""

import hashlib
import html
import json
import os
import re
import shutil
import sys
import urllib.parse
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from brand_aliases import UNSPECIFIED, canonical_brand  # noqa: E402
from visibility import split as split_rows, sold_out    # noqa: E402
from webp_to_jpeg import twin_path                      # noqa: E402

SRC_JSON = "products.json"
DEFAULT_BASE = "https://www.perfumespalace.store/"
ASSETS_VER = "46"

# Clean ASCII slugs & bilingual display hints for brands (never alters products.json filters)
BRAND_INFO = {
    "French Avenue": {"slug": "french-avenue", "en": "French Avenue", "ar": "فرنش أفينيو"},
    "Afnan": {"slug": "afnan", "en": "Afnan", "ar": "أفنان"},
    "Fragrance world": {"slug": "fragrance-world", "en": "Fragrance World", "ar": "فراجرانس وورلد"},
    "Paris Corner": {"slug": "paris-corner", "en": "Paris Corner", "ar": "باريس كورنر"},
    "Alharamin": {"slug": "al-haramain", "en": "Al Haramain", "ar": "الحرمين"},
    "لطافة Lattafa": {"slug": "lattafa", "en": "Lattafa", "ar": "لطافة"},
    "Rue Broca": {"slug": "rue-broca", "en": "Rue Broca", "ar": "رو بروكا"},
    "Masion Asrar": {"slug": "maison-asrar", "en": "Maison Asrar", "ar": "ميزون أسرار"},
    "Armaf": {"slug": "armaf", "en": "Armaf", "ar": "أرماف"},
    "Creed": {"slug": "creed", "en": "Creed", "ar": "كريد"},
    "Dumont Paris": {"slug": "dumont-paris", "en": "Dumont Paris", "ar": "ديمونت باريس"},
    "Assaf": {"slug": "assaf", "en": "Assaf", "ar": "عساف"},
    "Fragrance Delux": {"slug": "fragrance-deluxe", "en": "Fragrance Deluxe", "ar": "فراجرانس ديلوكس"},
    "Rasasi": {"slug": "rasasi", "en": "Rasasi", "ar": "الرصاصي"},
    "Xerjoff": {"slug": "xerjoff", "en": "Xerjoff", "ar": "زيرجوف"},
    "Bujairami": {"slug": "bujairami", "en": "Bujairami", "ar": "بوجيرامي"},
    "Ibraheem Al Qurashi": {"slug": "ibraheem-al-qurashi", "en": "Ibraheem Al Qurashi", "ar": "إبراهيم القرشي"},
    "Sospiro": {"slug": "sospiro", "en": "Sospiro", "ar": "سوسبيرو"},
    "Perfumes de Marly": {"slug": "parfums-de-marly", "en": "Parfums de Marly", "ar": "بارفيومز دي مارلي"},
    "Killian": {"slug": "kilian", "en": "Kilian", "ar": "كيليان"},
    "Burrberry": {"slug": "burberry", "en": "Burberry", "ar": "بربري"},
    "Tiziana Terenze": {"slug": "tiziana-terenzi", "en": "Tiziana Terenzi", "ar": "تيزيانا تيرينزي"},
    "Dior": {"slug": "dior", "en": "Dior", "ar": "ديور"},
    "Giorgio Armani": {"slug": "giorgio-armani", "en": "Giorgio Armani", "ar": "جورجيو أرماني"},
    "Guerlain": {"slug": "guerlain", "en": "Guerlain", "ar": "جيرلان"},
    "Nishane": {"slug": "nishane", "en": "Nishane", "ar": "نيشاني"},
    "Orto Parisi": {"slug": "orto-parisi", "en": "Orto Parisi", "ar": "أورتو باريسي"},
    "Lorenzo Pazzaglia": {"slug": "lorenzo-pazzaglia", "en": "Lorenzo Pazzaglia", "ar": "لورينزو بازاليا"},
    "Maison Alhambra": {"slug": "maison-alhambra", "en": "Maison Alhambra", "ar": "ميزون الهمبرا"},
    "Khadlaj": {"slug": "khadlaj", "en": "Khadlaj", "ar": "خدلج"},
    "Zimaya": {"slug": "zimaya", "en": "Zimaya", "ar": "زيمايا"},
    "Reef Perfumes": {"slug": "reef-perfumes", "en": "Reef Perfumes", "ar": "ريف للعطور"},
    "Arabiyat Prestige": {"slug": "arabiyat-prestige", "en": "Arabiyat Prestige", "ar": "عربيات برستيج"},
    "Woods Collection": {"slug": "woods-collection", "en": "The Woods Collection", "ar": "وودز كولكشن"},
    "BOIS 1920": {"slug": "bois-1920", "en": "BOIS 1920", "ar": "بوا 1920"},
    "GULF ORCHID": {"slug": "gulf-orchid", "en": "Gulf Orchid", "ar": "جلف أوركيد"},
    "العز للعود": {"slug": "al-ezz-oud", "en": "Al Ezz Oud", "ar": "العز للعود"},
    "REINE DE SABA": {"slug": "reine-de-saba", "en": "Reine de Saba", "ar": "رين دي سابا"},
    "APHORISMES": {"slug": "aphorismes", "en": "Aphorismes", "ar": "أفوريزمز"},
    "SAMAM": {"slug": "samam", "en": "SAMAM", "ar": "صمام"},
    "Shams Perfumes": {"slug": "shams-perfumes", "en": "Shams Perfumes", "ar": "شمس للعطور"},
    "Sibrani Perfumes": {"slug": "sibrani-perfumes", "en": "Sibrani Perfumes", "ar": "سبراني للعطور"},
    "Dumel Paris": {"slug": "dumel-paris", "en": "Dumel Paris", "ar": "دوميل باريس"},
    "Kinetic": {"slug": "kinetic", "en": "Kinetic", "ar": "كينيتيك"},
    "Alien": {"slug": "alien", "en": "Alien", "ar": "إيلين"},
}

ALT_CANON = {
    "mfk baccarat rouge 540": "MFK Baccarat Rouge 540",
    "maison francis kurkdjian baccarat rouge 540": "MFK Baccarat Rouge 540",
    "ysl myself": "YSL MYSLF",
    "ysl myslf": "YSL MYSLF",
    "thomas kosmala no 4": "Thomas Kosmala No. 4 Apres L'Amour",
    "thomas kosmala no 4 apres l amour": "Thomas Kosmala No. 4 Apres L'Amour",
    "parfums de marly althair": "Parfums de Marly Althaïr",
    "penhaligons halfeti cedar": "Penhaligon's Halfeti Cedar",
    "penhaligon s halfeti cedar": "Penhaligon's Halfeti Cedar",
}

CROWN_SVG = """<svg class="logo-crown" viewBox="0 0 460 346" aria-hidden="true">
  <ellipse cx="230" cy="29" rx="27" ry="29"/>
  <ellipse cx="27" cy="79" rx="27" ry="29.5"/>
  <ellipse cx="433" cy="79" rx="27" ry="29.5"/>
  <path d="M19 108L48 240C50 248 54 251 61 251H399C406 251 410 248 412 240L441 108L415 104L380 144C362 165 330 165 312 144L251 51H209L148 144C130 165 98 165 80 144L45 104Z"/>
  <rect x="51" y="283" width="358" height="62" rx="12"/>
</svg>"""


def esc(value):
    return html.escape(str(value or ""), quote=True)


def json_ld_script(obj):
    if isinstance(obj, dict) and "@context" not in obj:
        obj = {"@context": "https://schema.org", **obj}
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    raw = raw.replace("</", "<\\/")
    return f'<script type="application/ld+json">{raw}</script>'


def ga_measurement_id(meta):
    gid = str((meta or {}).get("ga_id") or "").strip()
    return gid if re.match(r"^G-[A-Z0-9]+$", gid) else ""


def ga_head_snippet(meta):
    gid = ga_measurement_id(meta)
    if not gid:
        return ""
    return (
        f'<script async src="https://www.googletagmanager.com/gtag/js?id={gid}"></script>\n'
        f'<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}'
        f"gtag('js',new Date());gtag('config','{gid}');</script>\n"
    )


def ga_static_events_script(meta, extra_js=""):
    if not ga_measurement_id(meta):
        return ""
    parts = [
        "document.addEventListener('click',function(e){"
        "var a=e.target&&e.target.closest?e.target.closest('a[href*=\"wa.me/\"]'):null;"
        "if(!a||typeof gtag!=='function')return;"
        "var p=a.dataset.gaProduct;"
        "if(p){try{var d=JSON.parse(p);gtag('event','begin_checkout',{currency:d.currency||'ILS',value:d.price||0,method:'whatsapp',items:[d]});}catch(err){}}"
        "gtag('event','whatsapp_click',{source:a.dataset.gaSource||'static_page',page_path:location.pathname});"
        "});"
    ]
    if extra_js:
        parts.append(extra_js)
    return f'<script>(function(){{{"".join(parts)}}})();</script>\n'


def read_base_url():
    cname_path = os.path.join(HERE, "CNAME")
    if os.path.exists(cname_path):
        with open(cname_path, encoding="utf-8") as fh:
            host = fh.read().strip()
        if host:
            return f"https://{host.rstrip('/')}/"
    return DEFAULT_BASE


def ascii_slug(text, fallback="item"):
    s = str(text or "").lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    s = re.sub(r"-{2,}", "-", s)
    if not s:
        return fallback
    return s[:64].strip("-")


def product_slug(product):
    pid = str(product.get("id", "")).strip()
    is_b = bool(product.get("bundle"))
    base = ascii_slug(product.get("name", ""), fallback="bundle" if is_b else "perfume")
    # Avoid duplicating id if already at end
    if base.endswith("-" + pid) or base == pid:
        return base
    return f"{base}-{pid}"


def product_rel_url(product):
    return f"p/{product_slug(product)}/"


def brand_slug(brand_name):
    b = canonical_brand(brand_name)
    if b in BRAND_INFO:
        return BRAND_INFO[b]["slug"]
    s = ascii_slug(b, fallback="")
    if not s:
        s = "brand-" + hashlib.md5(b.encode("utf-8")).hexdigest()[:8]
    return s


def brand_display(brand_name):
    b = canonical_brand(brand_name)
    info = BRAND_INFO.get(b)
    if info:
        return info["en"], info["ar"]
    return b, b


def norm_alt_key(text):
    s = str(text or "").lower()
    s = re.sub(r"[’'`´\"]", "", s)
    s = re.sub(r"[^a-z0-9\u0621-\u064a]+", " ", s).strip()
    return s


def extract_originals(product):
    if product.get("bundle"):
        return []
    desc = str(product.get("description") or "")
    out = []
    seen = set()
    for m in re.finditer(r"مشابه\s*لـ?\s*:\s*([^\n]+)", desc):
        for part in re.split(r"\s*\+\s*", m.group(1)):
            clean = part.strip().rstrip(". ").replace("’", "'")
            if not clean:
                continue
            k = norm_alt_key(clean)
            disp = ALT_CANON.get(k, clean)
            ck = norm_alt_key(disp)
            if ck and ck not in seen:
                seen.add(ck)
                out.append((ck, disp))
    return out


def attr_values(product, key):
    v = (product.get("attributes") or {}).get(key)
    if v is None:
        return []
    return v if isinstance(v, list) else [v]


def attr_display(product, key):
    return "، ".join(str(x) for x in attr_values(product, key) if x)


def format_ils(amount):
    if amount is None:
        return "السعر عند الطلب"
    val = float(amount)
    if val.is_integer():
        return f"{int(val):,} ₪"
    return f"{val:,.2f} ₪"


def format_ils_en(amount):
    if amount is None:
        return "Price on request"
    val = float(amount)
    if val.is_integer():
        return f"{int(val):,} ILS"
    return f"{val:,.2f} ILS"


def is_sale(p):
    c, pr = p.get("compare_at_price"), p.get("price")
    return c is not None and pr is not None and float(c) > float(pr)


def discount_pct(p):
    if not is_sale(p):
        return 0
    return round((1.0 - float(p["price"]) / float(p["compare_at_price"])) * 100)


def safe_fragrantica(url):
    s = str(url or "").strip()
    if re.match(r"^https://(www\.)?fragranticarabia\.com/perfumes?/[^\s\"'<>]+$", s, re.I):
        return re.sub(r"^https://(www\.)?fragranticarabia\.com/perfumes?/",
                      "https://www.fragranticarabia.com/perfumes/", s, flags=re.I)
    if re.match(r"^https://(www\.)?fragrantica\.com/perfumes?/[^\s\"'<>]+$", s, re.I):
        return re.sub(r"^https://(www\.)?fragrantica\.com/perfumes?/",
                      "https://www.fragranticarabia.com/perfumes/", s, flags=re.I)
    return ""


def abs_img_url(src, base, prefer_jpeg=False):
    if not src:
        return base + "og-cover.png"
    if src.startswith("http://") or src.startswith("https://"):
        return src
    rel = twin_path(src) if prefer_jpeg else src
    if prefer_jpeg and not os.path.exists(os.path.join(HERE, rel)):
        rel = src
    return base + urllib.parse.quote(rel.lstrip("/"), safe="/")


def clean_one_line(text, limit=300):
    flat = " ".join(str(text or "").split())
    if len(flat) <= limit:
        return flat.strip()
    cut = flat[:limit].rsplit(" ", 1)[0].rstrip(" —-،,.")
    return (cut or flat[:limit]).strip()


def write_file(rel_path, content):
    full = os.path.join(HERE, rel_path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(content)


def build_org_schema(meta, base, price_min, price_max):
    wa_digits = re.sub(r"\D+", "", str(meta.get("whatsapp") or ""))
    org = {
        "@type": ["OnlineStore", "Organization"],
        "@id": base + "#organization",
        "name": f"{meta.get('store', 'قصر العطور')} — {meta.get('store_en', 'Perfumes Palace')}",
        "alternateName": [
            "قصر العطور",
            "قصر العطور فلسطين",
            "Perfumes Palace",
            "Perfumes Palace Palestine",
            "Perfumes Palace Royal Elixirs",
        ],
        "url": base,
        "logo": {
            "@type": "ImageObject",
            "url": base + "icon-512.png",
            "width": 512,
            "height": 512,
        },
        "image": base + "og-cover.png",
        "description": (
            "متجر قصر العطور (Perfumes Palace) للعطور الأصلية في فلسطين — عطور نيش وديزاينر "
            "وبدائل وتقسيمات وحزم بأسعار الشيكل (ILS) مع توصيل للضفة الغربية والقدس وأراضي 48 والدفع عند الاستلام."
        ),
        "areaServed": [
            {"@type": "Country", "name": "Palestine"},
            {"@type": "AdministrativeArea", "name": "West Bank, Palestine"},
            {"@type": "AdministrativeArea", "name": "Jerusalem"},
            {"@type": "AdministrativeArea", "name": "48 Territories"},
        ],
        "currenciesAccepted": "ILS",
        "paymentAccepted": "Cash on Delivery",
        "priceRange": f"{int(price_min)} ILS - {int(price_max)} ILS",
    }
    if wa_digits:
        org["telephone"] = f"+{wa_digits}"
        org["contactPoint"] = {
            "@type": "ContactPoint",
            "contactType": "customer service",
            "telephone": f"+{wa_digits}",
            "url": f"https://wa.me/{wa_digits}",
            "availableLanguage": ["Arabic", "English"],
            "areaServed": "PS",
        }
    same_as = [u for u in (meta.get("sameAs") or []) if isinstance(u, str) and u.startswith("http")]
    if same_as:
        org["sameAs"] = same_as
    return org


def build_website_schema(meta, base):
    return {
        "@type": "WebSite",
        "@id": base + "#website",
        "name": f"{meta.get('store', 'قصر العطور')} — {meta.get('store_en', 'Perfumes Palace')}",
        "url": base,
        "inLanguage": ["ar", "en"],
        "publisher": {"@id": base + "#organization"},
        "potentialAction": {
            "@type": "SearchAction",
            "target": base + "#q={search_term_string}",
            "query-input": "required name=search_term_string",
        },
    }


def build_breadcrumbs(items, base):
    return {
        "@type": "BreadcrumbList",
        "itemListElement": [
            {
                "@type": "ListItem",
                "position": idx + 1,
                "name": name,
                "item": url if url.startswith("http") else (base + url.lstrip("/")),
            }
            for idx, (name, url) in enumerate(items)
        ],
    }


def core_faqs(stats):
    """Factual, verifiable FAQs (Arabic) shared on homepage, /palestine/, and /faq/."""
    return [
        (
            "أين يتوفر التوصيل من متجر قصر العطور في فلسطين؟",
            f"يوفر متجر قصر العطور (Perfumes Palace) خدمة التوصيل إلى الضفة الغربية (رام الله، نابلس، الخليل، بيت لحم، جنين، طولكرم، قلقيلية، أريحا، سلفيت وطوباس) والقدس وأراضي 48 (الداخل)، مع إمكانية الدفع عند الاستلام.",
        ),
        (
            "هل العطور في قصر العطور أصلية؟",
            f"نعم، جميع العطور المعروضة في كتالوج قصر العطور أصلية ومختارة بعناية من وكالاتها ودورها المعتمدة، سواء كانت عطور نيش فاخرة، أو عطور ديزاينر عالمية، أو بدائل عربية وإماراتية أصلية بتركيزات عالية مثل French Avenue وLattafa وAfnan وArmaf وParis Corner وAl Haramain، بالإضافة إلى تقسيمات أصلية معبأة من الزجاجة الأصلية.",
        ),
        (
            "كم أسعار العطور في فلسطين لدى قصر العطور وبأي عملة؟",
            f"جميع الأسعار في الكتالوج معروضة بوضوح بالشيكل (₪ / ILS)، وتبدأ من {format_ils(stats['min_price'])} للتقسيمات والبدائل الاقتصادية وتصل إلى {format_ils(stats['max_price'])} لعطور النيش الفاخرة، مع تخفيضات مستمرة على أكثر من {stats['sale_count']} منتجاً وحزم توفيرية.",
        ),
        (
            "كيف أجد بديل لعطر نيش أو ديزاينر مشهور متوفر في فلسطين؟",
            f"يوفّر قصر العطور أكثر من {stats['alt_count']} عطر بديل مستوحى من نحو {stats['orig_count']} عطراً عالمياً شهيراً (مثل Creed Aventus وLouis Vuitton Imagination وXerjoff Erba Pura وMFK Baccarat Rouge 540 وParfums de Marly Althaïr وKilian Angels' Share). يمكنك تصفّح دليل البدائل الكامل أو استخدام أداة «ابحث عن بديل» في الكتالوج بالعربية أو الإنجليزية.",
        ),
        (
            "هل تتوفر تقسيمات وعينات عطور أصلية في فلسطين؟",
            f"نعم، يتوفر لدينا قسم خاص بتقسيمات وعينات العطور الأصلية ({stats['decant_count']} خياراً متوفراً بأحجام مثل 5 مل و10 مل) لتجربة عطور النيش الفاخرة مثل Creed وXerjoff وParfums de Marly وKilian قبل شراء الزجاجة الكاملة.",
        ),
        (
            "كيف يمكنني الطلب من قصر العطور؟",
            "يمكنك تصفّح الكتالوج وإضافة العطور إلى السلة، ثم الضغط على «إتمام الطلب عبر واتساب» لإرسال طلبك مباشرة إلى خدمة العملاء على الرقم +972566008917 لتأكيد التوفر والتوصيل قبل الدفع.",
        ),
    ]


def faq_schema(faqs):
    return {
        "@type": "FAQPage",
        "mainEntity": [
            {
                "@type": "Question",
                "name": q,
                "acceptedAnswer": {"@type": "Answer", "text": a},
            }
            for q, a in faqs
        ],
    }


def render_faq_html(faqs):
    parts = ['<div class="faq-list">']
    for idx, (q, a) in enumerate(faqs):
        op = " open" if idx == 0 else ""
        parts.append(
            f'<details class="faq-item"{op}>'
            f'<summary>{esc(q)}</summary>'
            f'<div class="faq-a">{esc(a)}</div>'
            f'</details>'
        )
    parts.append("</div>")
    return "\n".join(parts)


def render_product_card(p, base):
    url = "/" + product_rel_url(p)
    img = "/" + urllib.parse.quote((p.get("images") or ["og-cover.png"])[0].lstrip("/"), safe="/")
    brand = canonical_brand(p.get("brand"))
    origs = extract_originals(p)
    size = attr_display(p, "الحجم")
    badge = ""
    if is_sale(p):
        badge = f'<span class="s-card-badge">خصم {discount_pct(p)}%</span>'
    elif p.get("bundle"):
        badge = f'<span class="s-card-badge" style="background:var(--ink);color:var(--bg)">حزمة</span>'

    sub = ""
    if origs:
        sub = f'<span class="s-card-sub">بديل: {esc(" + ".join(o[1] for o in origs[:2]))}</span>'
    elif size:
        sub = f'<span class="s-card-sub" style="color:var(--ink-3)">{esc(size)}</span>'

    was_html = f"<s>{esc(format_ils(p['compare_at_price']))}</s>" if is_sale(p) else ""
    return (
        f'<a class="s-card" href="{esc(url)}">'
        f'  <div class="s-card-img">'
        f'    <img src="{esc(img)}" alt="{esc(p["name"])}" loading="lazy">'
        f'    {badge}'
        f'  </div>'
        f'  <div class="s-card-body">'
        f'    <span class="s-card-brand">{esc(brand)}</span>'
        f'    <h3 class="s-card-title">{esc(p["name"])}</h3>'
        f'    {sub}'
        f'    <div class="s-card-price"><span>{esc(format_ils(p.get("price")))}</span>{was_html}</div>'
        f'  </div>'
        f'</a>'
    )


def render_shell(
    *,
    title,
    description,
    canonical,
    og_image,
    og_type,
    json_lds,
    body_html,
    meta,
    active_nav="",
    extra_meta="",
    extra_ga_js="",
):
    wa_digits = re.sub(r"\D+", "", str(meta.get("whatsapp") or ""))
    wa_url = (
        f"https://wa.me/{wa_digits}?text="
        + urllib.parse.quote("مرحباً، لدي استفسار عن عطور قصر العطور")
        if wa_digits else "#"
    )
    nav_items = [
        ("/", "الكتالوج", "home"),
        ("/palestine/", "عطور فلسطين", "palestine"),
        ("/alternatives/", "دليل البدائل", "alternatives"),
        ("/niche/", "نيش", "niche"),
        ("/decants/", "تقسيمات", "decants"),
        ("/bundles/", "الحزم", "bundles"),
        ("/faq/", "الأسئلة الشائعة", "faq"),
    ]
    nav_html = "".join(
        f'<a href="{href}"{" class=\"is-cur\"" if key == active_nav else ""}>{label}</a>'
        for href, label, key in nav_items
    )
    ld_html = "\n".join(json_ld_script(x) for x in json_lds)
    def social_label(url):
        host = urllib.parse.urlparse(url).netloc.lower().replace("www.", "")
        for key, lbl in [("tiktok.com", "TikTok"), ("instagram.com", "Instagram"), ("facebook.com", "Facebook"), ("fb.com", "Facebook"), ("youtube.com", "YouTube"), ("x.com", "X")]:
            if key in host:
                return lbl
        return host

    same_as_links = "".join(
        f'<a href="{esc(u)}" target="_blank" rel="noopener noreferrer">{esc(social_label(u))}</a>'
        for u in (meta.get("sameAs") or []) if isinstance(u, str) and u.startswith("http")
    )

    ga_head = ga_head_snippet(meta)
    ga_body = ga_static_events_script(meta, extra_ga_js)

    return f"""<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{ga_head}<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
<link rel="canonical" href="{esc(canonical)}">
<link rel="alternate" hreflang="ar-PS" href="{esc(canonical)}">
<link rel="alternate" hreflang="ar" href="{esc(canonical)}">
<link rel="alternate" hreflang="x-default" href="{esc(canonical)}">
<meta property="og:site_name" content="قصر العطور — Perfumes Palace">
<meta property="og:locale" content="ar_PS">
<meta property="og:type" content="{esc(og_type)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(canonical)}">
<meta property="og:image" content="{esc(og_image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(description)}">
<meta name="twitter:image" content="{esc(og_image)}">
{extra_meta}<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
<meta name="theme-color" content="#f7f4ee" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#11100e" media="(prefers-color-scheme: dark)">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Tajawal:wght@400;500;700;800&family=Jost:wght@300;400&display=swap">
<link rel="stylesheet" href="/styles.css?v={ASSETS_VER}">
<link rel="stylesheet" href="/seo.css?v={ASSETS_VER}">
<script>(function(){{try{{var t=localStorage.getItem('northline_theme');if(t)document.documentElement.dataset.theme=t;}}catch(e){{}}}})();</script>
{ld_html}
</head>
<body>
<header class="topbar">
  <div class="topbar-inner">
    <a class="logo" href="/" aria-label="قصر العطور — Perfumes Palace">
      {CROWN_SVG}
      <span class="logo-words" dir="ltr">
        <span class="logo-name">Perfumes Palace</span>
        <span class="logo-sub">Royal Elixirs</span>
      </span>
    </a>
    <nav class="seo-nav" aria-label="التنقل الرئيسي">
      {nav_html}
    </nav>
    <div class="topbar-actions" style="margin-inline-start:auto">
      <a class="wa-btn" href="{esc(wa_url)}" data-ga-source="static_header" target="_blank" rel="noopener noreferrer" aria-label="تواصل عبر واتساب">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2A9.9 9.9 0 0 0 2.13 11.9c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.8 14.16c-.24.68-1.42 1.3-1.96 1.35-.54.05-1.05.24-3.53-.74-2.98-1.17-4.86-4.22-5.01-4.42-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.45.27-.29.59-.36.79-.36h.57c.18 0 .43-.07.67.51.24.58.83 2.03.9 2.18.07.15.12.32.02.51-.1.2-.15.32-.3.49-.15.17-.32.38-.45.51-.15.15-.3.31-.13.61.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.19-.29.39-.24.66-.15.27.1 1.71.81 2 .96.29.15.49.22.56.34.07.12.07.7-.17 1.38Z"/></svg>
        <span>واتساب</span>
      </a>
    </div>
  </div>
</header>

<main class="seo-wrap">
{body_html}
</main>

<footer class="footer">
  <div class="footer-inner">
    <a class="logo logo-stacked" href="/" aria-label="قصر العطور — Perfumes Palace">
      {CROWN_SVG}
      <span class="logo-words" dir="ltr">
        <span class="logo-name">Perfumes Palace</span>
        <span class="logo-sub">Royal Elixirs</span>
      </span>
    </a>
    <p>قصر العطور (Perfumes Palace) — متجر العطور الأصلية في فلسطين. توصيل للضفة الغربية والقدس وأراضي 48 مع الدفع عند الاستلام.</p>
    <nav class="footer-links" aria-label="روابط المتجر">
      <a href="/">الكتالوج الكامل</a>
      <a href="/palestine/">عطور فلسطين</a>
      <a href="/alternatives/">دليل البدائل</a>
      <a href="/niche/">عطور نيش</a>
      <a href="/designer/">عطور ديزاينر</a>
      <a href="/decants/">تقسيمات وعينات</a>
      <a href="/bundles/">الحزم والعروض</a>
      <a href="/men/">عطور رجالية</a>
      <a href="/women/">عطور نسائية</a>
      <a href="/unisex/">عطور للجنسين</a>
      <a href="/faq/">عن المتجر والأسئلة الشائعة</a>
      <a href="{esc(wa_url)}" data-ga-source="static_footer" target="_blank" rel="noopener noreferrer">واتساب</a>
      {same_as_links}
    </nav>
  </div>
</footer>
{ga_body}</body>
</html>
"""


def build_product_page(p, products, by_id, alt_map, meta, base, dup_names):
    pid = p["id"]
    rel = product_rel_url(p)
    canonical = base + rel
    brand_raw = canonical_brand(p.get("brand"))
    brand_en, brand_ar = brand_display(brand_raw)
    has_brand_page = brand_raw not in (UNSPECIFIED, "حزمة")
    b_url = f"/brand/{brand_slug(brand_raw)}/" if has_brand_page else "/"

    size_txt = attr_display(p, "الحجم")
    cls_txt = attr_display(p, "التصنيف")
    cat_txt = p.get("category") or ""
    origs = extract_originals(p)
    is_b = bool(p.get("bundle"))
    members = [by_id[str(mid)] for mid in (p.get("bundle") or []) if str(mid) in by_id]

    # Unique title (disambiguate duplicate names like God of fire 50ml / 10ml / 5ml)
    name = p["name"].strip()
    display_name = f"{name} ({size_txt})" if (name in dup_names and size_txt) else name
    brand_suffix = f" | {brand_en}" if has_brand_page and brand_en.lower() not in name.lower() else ""
    title = f"{display_name}{brand_suffix} — قصر العطور فلسطين"

    # Rich, factual meta description
    desc_bits = [display_name]
    if has_brand_page:
        desc_bits.append(f"من {brand_en}")
    if origs:
        desc_bits.append("بديل مشابه لـ " + " و".join(o[1] for o in origs[:2]))
    if cls_txt:
        desc_bits.append(f"التصنيف: {cls_txt}")
    if size_txt and size_txt not in display_name:
        desc_bits.append(f"الحجم: {size_txt}")
    if p.get("price") is not None:
        desc_bits.append(f"السعر: {format_ils(p['price'])}")
    desc_bits.append("توصيل للضفة الغربية والقدس وأراضي 48 مع الدفع عند الاستلام — قصر العطور فلسطين.")
    meta_desc = clean_one_line(" — ".join(desc_bits), 160)

    imgs = p.get("images") or []
    og_img = abs_img_url(imgs[0] if imgs else "", base, prefer_jpeg=True)
    schema_imgs = [abs_img_url(src, base, prefer_jpeg=True) for src in imgs] or [base + "og-cover.png"]

    # Product Schema.org JSON-LD (100% policy-compliant, no fake ratings)
    full_desc = clean_one_line(p.get("description") or meta_desc, 1500)
    offer = {
        "@type": "Offer",
        "url": canonical,
        "priceCurrency": (meta.get("currency") or "ILS").upper(),
        "availability": "https://schema.org/OutOfStock" if sold_out(p) else "https://schema.org/InStock",
        "itemCondition": "https://schema.org/NewCondition",
        "seller": {"@id": base + "#organization"},
        "shippingDetails": {
            "@type": "OfferShippingDetails",
            "shippingDestination": {
                "@type": "DefinedRegion",
                "addressCountry": "PS",
            },
        },
    }
    if p.get("price") is not None and float(p["price"]) > 0:
        offer["price"] = f"{float(p['price']):.2f}"

    prod_schema = {
        "@type": "Product",
        "@id": canonical + "#product",
        "name": display_name,
        "description": full_desc,
        "image": schema_imgs if len(schema_imgs) > 1 else schema_imgs[0],
        "sku": str(p.get("sku") or f"PP-{pid}"),
        "url": canonical,
        "brand": {
            "@type": "Brand",
            "name": brand_en if has_brand_page else "Perfumes Palace",
        },
        "offers": offer,
    }
    cat_joined = " / ".join(x for x in [cls_txt, cat_txt] if x and x != UNSPECIFIED)
    if cat_joined:
        prod_schema["category"] = cat_joined

    crumbs = [("الرئيسية", "/")]
    if is_b:
        crumbs.append(("الحزم والعروض", "/bundles/"))
    elif cls_txt == "نيش":
        crumbs.append(("عطور نيش", "/niche/"))
    elif cls_txt == "ديزاينر":
        crumbs.append(("عطور ديزاينر", "/designer/"))
    elif cls_txt == "بدائل":
        crumbs.append(("دليل البدائل", "/alternatives/"))
    elif cat_txt == "تقسيمات و عينات":
        crumbs.append(("تقسيمات وعينات", "/decants/"))
    if has_brand_page:
        crumbs.append((brand_en, b_url))
    crumbs.append((display_name, "/" + rel))

    extra_meta = ""
    if p.get("price") is not None:
        extra_meta = (
            f'<meta property="product:price:amount" content="{float(p["price"]):.2f}">\n'
            f'<meta property="product:price:currency" content="ILS">\n'
            f'<meta property="product:availability" content="{"out of stock" if sold_out(p) else "in stock"}">\n'
        )

    # Gallery HTML
    main_img_src = "/" + urllib.parse.quote((imgs[0] if imgs else "og-cover.png").lstrip("/"), safe="/")
    badge_html = f'<span class="s-badge">خصم {discount_pct(p)}%</span>' if is_sale(p) else ""
    thumbs_html = ""
    if len(imgs) > 1:
        tbtns = []
        for idx, src in enumerate(imgs):
            qsrc = "/" + urllib.parse.quote(src.lstrip("/"), safe="/")
            tbtns.append(
                f'<button type="button" class="{"is-active" if idx == 0 else ""}" '
                f'onclick="var m=document.getElementById(\'pmain\');m.src=\'{esc(qsrc)}\';'
                f'this.parentNode.querySelectorAll(\'button\').forEach(b=>b.classList.remove(\'is-active\'));'
                f'this.classList.add(\'is-active\')" aria-label="صورة {idx + 1}">'
                f'<img src="{esc(qsrc)}" alt="{esc(display_name)} - صورة {idx + 1}" loading="lazy"></button>'
            )
        thumbs_html = f'<div class="prod-thumbs">{"".join(tbtns)}</div>'

    # Inspired-by callout
    inspired_html = ""
    if origs:
        orig_names = " + ".join(o[1] for o in origs)
        inspired_html = (
            f'<div class="inspired-callout">'
            f'<strong>بديل مستوحى من:</strong> <span dir="ltr">{esc(orig_names)}</span> · '
            f'<a href="/alternatives/">تصفّح دليل جميع بدائل العطور في فلسطين ←</a>'
            f'</div>'
        )

    # Bundle members
    bundle_html = ""
    if members:
        rows = []
        for m in members:
            m_img = "/" + urllib.parse.quote((m.get("images") or ["og-cover.png"])[0].lstrip("/"), safe="/")
            rows.append(
                f'<a class="bundle-member" href="/{esc(product_rel_url(m))}">'
                f'<img src="{esc(m_img)}" alt="{esc(m["name"])}" loading="lazy">'
                f'<span class="bm-name">{esc(m["name"])}</span>'
                f'<span class="bm-price">{esc(format_ils(m.get("price")))}</span>'
                f'</a>'
            )
        bundle_html = f'<div class="bundle-list"><strong>محتويات الحزمة ({len(members)} منتجات أصلية):</strong>{"".join(rows)}</div>'

    # Spec rows
    spec_rows = []
    if has_brand_page:
        b_label = f"{brand_en} ({brand_ar})" if brand_ar != brand_en else brand_en
        spec_rows.append(("العلامة التجارية", f'<a href="{esc(b_url)}" style="color:var(--accent);text-decoration:none">{esc(b_label)}</a>'))
    if cat_txt and cat_txt != UNSPECIFIED:
        spec_rows.append(("الفئة", esc(cat_txt)))
    for k, v in (p.get("attributes") or {}).items():
        val = "، ".join(v) if isinstance(v, list) else str(v or "")
        if val:
            spec_rows.append((k, esc(val)))
    if p.get("sku"):
        spec_rows.append(("رمز المنتج (SKU)", f'<code dir="ltr">{esc(p["sku"])}</code>'))
    spec_rows.append(("التوصيل", "الضفة الغربية، القدس، أراضي 48 (الدفع عند الاستلام)"))

    specs_html = (
        '<table class="prod-specs"><tbody>'
        + "".join(f"<tr><th>{esc(k)}</th><td>{v}</td></tr>" for k, v in spec_rows)
        + "</tbody></table>"
    )

    wa_digits = re.sub(r"\D+", "", str(meta.get("whatsapp") or ""))
    wa_msg = f"مرحباً، أرغب بطلب / الاستفسار عن: {display_name} ({format_ils(p.get('price'))}) — {canonical}"
    wa_order = f"https://wa.me/{wa_digits}?text={urllib.parse.quote(wa_msg)}" if wa_digits else "#"
    frag = safe_fragrantica(p.get("fragrantica"))
    frag_btn = (
        f'<a class="s-btn ghost" href="{esc(frag)}" target="_blank" rel="noopener noreferrer">عرض النوتات على Fragrantica ↗</a>'
        if frag else ""
    )

    # Related products: same original scent first, then same brand, then same classification
    related = []
    seen_rel = {pid}
    for ok, _ in origs:
        for cand in alt_map.get(ok, {}).get("products", []):
            if cand["id"] not in seen_rel:
                seen_rel.add(cand["id"])
                related.append(cand)
    if has_brand_page:
        for cand in products:
            if cand["id"] not in seen_rel and canonical_brand(cand.get("brand")) == brand_raw:
                seen_rel.add(cand["id"])
                related.append(cand)
    if len(related) < 6 and cls_txt:
        for cand in products:
            if cand["id"] not in seen_rel and cls_txt in attr_values(cand, "التصنيف"):
                seen_rel.add(cand["id"])
                related.append(cand)
    related = related[:8]

    related_html = ""
    if related:
        related_html = (
            '<section aria-label="عطور مشابهة ومنتجات ذات صلة">'
            '<div class="sec-head">'
            '<h2>عطور مشابهة ومنتجات مقترحة في فلسطين</h2>'
            f'<a href="{esc(b_url)}">عرض المزيد ←</a>'
            '</div>'
            '<div class="s-grid">'
            + "".join(render_product_card(r, base) for r in related)
            + '</div></section>'
        )

    crumb_html = (
        '<nav aria-label="مسار التنقل"><ol class="breadcrumbs">'
        + "".join(
            f'<li><span aria-current="page">{esc(n)}</span></li>'
            if i == len(crumbs) - 1
            else f'<li><a href="{esc(u)}">{esc(n)}</a></li>'
            for i, (n, u) in enumerate(crumbs)
        )
        + "</ol></nav>"
    )

    was_html = (
        f'<span class="prod-price-was">{esc(format_ils(p["compare_at_price"]))}</span>'
        f'<span class="prod-save-tag">وفّر {esc(format_ils(float(p["compare_at_price"]) - float(p["price"])))} ({discount_pct(p)}%)</span>'
        if is_sale(p) else ""
    )
    desc_block = (
        f'<p class="prod-desc">{esc(str(p.get("description") or "").strip())}</p>'
        if str(p.get("description") or "").strip()
        else f'<p class="prod-desc">{esc(display_name)} متوفر لدى قصر العطور (Perfumes Palace) في فلسطين مع توصيل للضفة الغربية والقدس وأراضي 48.</p>'
    )

    ga_item = {
        "item_id": str(p.get("sku") or pid),
        "item_name": display_name,
        "item_brand": brand_en if has_brand_page else brand_raw,
        "item_category": cat_txt or cls_txt,
        "quantity": 1,
        "currency": (meta.get("currency") or "ILS").upper(),
    }
    if p.get("price") is not None:
        ga_item["price"] = float(p["price"])
    ga_item_json = json.dumps(ga_item, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    extra_ga_js = (
        f"if(typeof gtag==='function')gtag('event','view_item',{{"
        f"currency:{json.dumps(ga_item['currency'])},"
        f"value:{float(p['price']) if p.get('price') is not None else 0},"
        f"items:[{ga_item_json}]}});"
    )

    body = f"""{crumb_html}
<article class="prod-layout">
  <div class="prod-gallery">
    <div class="prod-main-img">
      <img id="pmain" src="{esc(main_img_src)}" alt="{esc(display_name)}" fetchpriority="high">
      {badge_html}
    </div>
    {thumbs_html}
  </div>

  <div class="prod-detail">
    <p class="prod-brand-row">
      {f'<a href="{esc(b_url)}">{esc(brand_en)}</a>' if has_brand_page else f'<span>{esc(brand_raw)}</span>'}
      {f'· <code dir="ltr">{esc(p["sku"])}</code>' if p.get("sku") else ""}
    </p>
    <h1>{esc(display_name)}</h1>
    <div class="prod-price-box">
      <span class="prod-price-now">{esc(format_ils(p.get("price")))}</span>
      {was_html}
    </div>
    <p class="prod-stock{" out" if sold_out(p) else ""}"><span class="dot"></span>{"نفدت الكمية حالياً" if sold_out(p) else "متوفر للطلب في فلسطين"}</p>
    {inspired_html}
    {desc_block}
    {bundle_html}
    {specs_html}
    <div class="delivery-box">
      <strong>التوصيل والدفع في فلسطين</strong>
      <span>توصيل للضفة الغربية والقدس وأراضي 48 (الداخل) · الدفع عند الاستلام · تأكيد الطلب عبر واتساب.</span>
    </div>
    <div class="prod-actions">
      <a class="s-btn wa" href="{esc(wa_order)}" data-ga-source="product_page" data-ga-product="{esc(ga_item_json)}" target="_blank" rel="noopener noreferrer">اطلب عبر واتساب الآن</a>
      <a class="s-btn" href="/#p={pid}">فتح في الكتالوج وإضافة للسلة</a>
      {frag_btn}
    </div>
  </div>
</article>
{related_html}
"""

    html_doc = render_shell(
        title=title,
        description=meta_desc,
        canonical=canonical,
        og_image=og_img,
        og_type="product",
        json_lds=[prod_schema, build_breadcrumbs(crumbs, base)],
        body_html=body,
        meta=meta,
        extra_meta=extra_meta,
        extra_ga_js=extra_ga_js,
    )
    write_file(rel + "index.html", html_doc)
    return canonical


def build_brand_page(brand_raw, items, all_brands, meta, base):
    bslug = brand_slug(brand_raw)
    brand_en, brand_ar = brand_display(brand_raw)
    rel = f"brand/{bslug}/"
    canonical = base + rel
    prices = [float(p["price"]) for p in items if p.get("price") is not None]
    p_lo = format_ils(min(prices)) if prices else ""
    p_hi = format_ils(max(prices)) if prices else ""

    ar_part = f" ({brand_ar})" if brand_ar != brand_en else ""
    title = f"عطور {brand_en}{ar_part} الأصلية في فلسطين | قصر العطور"
    desc = clean_one_line(
        f"تصفّح {len(items)} عطراً من دار {brand_en}{ar_part} الأصلية لدى قصر العطور في فلسطين"
        + (f" بأسعار تبدأ من {p_lo}" if p_lo else "")
        + ". توصيل للضفة الغربية والقدس وأراضي 48 مع الدفع عند الاستلام.",
        160,
    )
    og_img = abs_img_url((items[0].get("images") or [""])[0], base, prefer_jpeg=True)

    crumbs = [("الرئيسية", "/"), ("عطور فلسطين", "/palestine/"), (brand_en, "/" + rel)]
    collection_ld = {
        "@type": "CollectionPage",
        "@id": canonical + "#collection",
        "name": title,
        "description": desc,
        "url": canonical,
        "inLanguage": "ar",
        "isPartOf": {"@id": base + "#website"},
        "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": len(items),
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": idx + 1,
                    "url": base + product_rel_url(p),
                    "name": p["name"],
                }
                for idx, p in enumerate(items)
            ],
        },
    }

    filter_url = "/#" + urllib.parse.urlencode({"brand": brand_raw})
    other_brands = [
        f'<a class="pill-link" href="/brand/{brand_slug(b)}/">{esc(brand_display(b)[0])} <span class="cnt">{len(b_items)}</span></a>'
        for b, b_items in all_brands[:24] if b != brand_raw
    ]

    body = f"""<nav aria-label="مسار التنقل"><ol class="breadcrumbs">
  <li><a href="/">الرئيسية</a></li>
  <li><a href="/palestine/">عطور فلسطين</a></li>
  <li><span aria-current="page">{esc(brand_en)}</span></li>
</ol></nav>

<section class="page-hero">
  <p class="eyebrow">علامة تجارية في قصر العطور — فلسطين</p>
  <h1>عطور {esc(brand_en)}{esc(ar_part)} الأصلية في فلسطين</h1>
  <p class="lede">
    تشكيلة {esc(brand_en)}{esc(ar_part)} المتوفرة في متجر قصر العطور (Perfumes Palace) داخل فلسطين:
    {len(items)} منتجاً أصلياً بأسعار واضحة بالشيكل، مع توصيل للضفة الغربية والقدس وأراضي 48 والدفع عند الاستلام.
  </p>
  <div class="page-hero-meta">
    <span class="meta-pill"><strong>{len(items)}</strong> منتج متوفر</span>
    {f'<span class="meta-pill">الأسعار: <strong>{esc(p_lo)} — {esc(p_hi)}</strong></span>' if p_lo else ''}
    <span class="meta-pill">التوصيل: <strong>الضفة · القدس · أراضي 48</strong></span>
  </div>
  <div class="page-hero-actions">
    <a class="s-btn" href="{esc(filter_url)}">تصفية {esc(brand_en)} في الكتالوج التفاعلي</a>
    <a class="s-btn ghost" href="/alternatives/">دليل بدائل العطور</a>
  </div>
</section>

<section aria-label="منتجات {esc(brand_en)}">
  <div class="s-grid">
    {"".join(render_product_card(p, base) for p in items)}
  </div>
</section>

<section class="info-panel" style="margin-top:32px">
  <h2>علامات تجارية أخرى في قصر العطور فلسطين</h2>
  <div class="pill-cloud">{"".join(other_brands)}</div>
</section>
"""

    html_doc = render_shell(
        title=title,
        description=desc,
        canonical=canonical,
        og_image=og_img,
        og_type="website",
        json_lds=[collection_ld, build_breadcrumbs(crumbs, base)],
        body_html=body,
        meta=meta,
    )
    write_file(rel + "index.html", html_doc)
    return canonical


def build_category_page(cfg, items, meta, base, stats, extra_section_html="", faqs=None):
    rel = cfg["slug"].strip("/") + "/"
    canonical = base + rel
    prices = [float(p["price"]) for p in items if p.get("price") is not None]
    p_lo = format_ils(min(prices)) if prices else ""
    p_hi = format_ils(max(prices)) if prices else ""

    crumbs = [("الرئيسية", "/"), (cfg["crumb"], "/" + rel)]
    collection_ld = {
        "@type": "CollectionPage",
        "@id": canonical + "#collection",
        "name": cfg["title"],
        "description": cfg["desc"],
        "url": canonical,
        "inLanguage": ["ar", "en"],
        "isPartOf": {"@id": base + "#website"},
        "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": len(items),
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": idx + 1,
                    "url": base + product_rel_url(p),
                    "name": p["name"],
                }
                for idx, p in enumerate(items[:100])
            ],
        },
    }
    lds = [collection_ld, build_breadcrumbs(crumbs, base)]
    if faqs:
        lds.append(faq_schema(faqs))

    en_block = ""
    if cfg.get("en_title") and cfg.get("en_body"):
        en_block = (
            f'<section class="en-summary" lang="en" dir="ltr">'
            f'<h2>{esc(cfg["en_title"])}</h2>'
            f'<p>{esc(cfg["en_body"])}</p>'
            f'</section>'
        )

    faq_block = ""
    if faqs:
        faq_block = f'<section class="info-panel" style="margin-top:28px"><h2>أسئلة شائعة</h2>{render_faq_html(faqs)}</section>'

    body = f"""<nav aria-label="مسار التنقل"><ol class="breadcrumbs">
  <li><a href="/">الرئيسية</a></li>
  <li><span aria-current="page">{esc(cfg["crumb"])}</span></li>
</ol></nav>

<section class="page-hero">
  <p class="eyebrow">{esc(cfg["eyebrow"])}</p>
  <h1>{esc(cfg["h1"])}</h1>
  <p class="lede">{esc(cfg["lede"])}</p>
  <div class="page-hero-meta">
    <span class="meta-pill"><strong>{len(items)}</strong> عطر متوفر</span>
    {f'<span class="meta-pill">الأسعار: <strong>{esc(p_lo)} — {esc(p_hi)}</strong></span>' if p_lo else ''}
    <span class="meta-pill">التوصيل: <strong>الضفة · القدس · أراضي 48</strong></span>
    <span class="meta-pill">الدفع: <strong>عند الاستلام</strong></span>
  </div>
  <div class="page-hero-actions">
    <a class="s-btn" href="{esc(cfg["catalog_href"])}">تصفّح وتصفية في الكتالوج التفاعلي</a>
    <a class="s-btn ghost" href="/palestine/">دليل العطور في فلسطين</a>
    <a class="s-btn ghost" href="/alternatives/">دليل بدائل العطور</a>
  </div>
</section>

{extra_section_html}

<section aria-label="{esc(cfg["crumb"])}">
  <div class="s-grid">
    {"".join(render_product_card(p, base) for p in items)}
  </div>
</section>

{en_block}
{faq_block}
"""

    html_doc = render_shell(
        title=cfg["title"],
        description=cfg["desc"],
        canonical=canonical,
        og_image=base + "og-cover.png",
        og_type="website",
        json_lds=lds,
        body_html=body,
        meta=meta,
        active_nav=cfg.get("nav", ""),
    )
    write_file(rel + "index.html", html_doc)
    return canonical


def build_alternatives_page(alt_entries, alt_products, meta, base, stats):
    rel = "alternatives/"
    canonical = base + rel
    title = "دليل بدائل العطور الأصلية في فلسطين | قصر العطور (Perfumes Palace)"
    desc = clean_one_line(
        f"أكبر دليل لبدائل العطور الأصلية في فلسطين: {len(alt_products)} عطراً بديلاً مستوحى من "
        f"{len(alt_entries)} عطراً عالمياً شهيراً (Creed Aventus، LV Imagination، Baccarat Rouge 540، Erba Pura وغيرها) بأسعار الشيكل مع التوصيل.",
        160,
    )
    alt_faqs = [
        (
            "ما هي أفضل بدائل العطور الأصلية المتوفرة في فلسطين؟",
            f"يضم دليل قصر العطور {len(alt_products)} عطراً بديلاً عالي الثبات من دور موثوقة مثل French Avenue وLattafa وAfnan وArmaf وParis Corner وAl Haramain وBujairami وFragrance World، مستوحاة من أشهر عطور النيش والديزاينر مثل Creed Aventus وLouis Vuitton Imagination وXerjoff Erba Pura وMFK Baccarat Rouge 540 وParfums de Marly Althaïr.",
        ),
        (
            "كم أسعار بدائل العطور في فلسطين؟",
            "تتراوح أسعار بدائل العطور الأصلية في قصر العطور عادة بين 60 ₪ و190 ₪ للزجاجة الكاملة (100 مل غالباً)، مع توفر عروض وحزم توفيرية وتوصيل للضفة الغربية والقدس وأراضي 48 مع الدفع عند الاستلام.",
        ),
        (
            "هل العطور البديلة أصلية ومختومة من شركاتها؟",
            "نعم، البدائل المعروضة لدينا هي إصدارات أصلية ومختومة من شركات عطور معروفة (ليست تقليداً مقلّداً للزجاجة الأصلية)، بل عطور مستوحاة بتركيزات عالية مثل Eau de Parfum وExtrait de Parfum.",
        ),
    ]

    crumbs = [("الرئيسية", "/"), ("دليل بدائل العطور في فلسطين", "/" + rel)]
    collection_ld = {
        "@type": "CollectionPage",
        "@id": canonical + "#collection",
        "name": title,
        "description": desc,
        "url": canonical,
        "inLanguage": ["ar", "en"],
        "isPartOf": {"@id": base + "#website"},
        "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": len(alt_products),
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": idx + 1,
                    "url": base + product_rel_url(p),
                    "name": p["name"],
                }
                for idx, p in enumerate(alt_products[:100])
            ],
        },
    }

    # Quick jump pills for top originals
    jump_pills = "".join(
        f'<a class="pill-link" href="#orig-{ascii_slug(e["name"], "o")}">'
        f'<span dir="ltr">{esc(e["name"])}</span> <span class="cnt">{len(e["products"])}</span></a>'
        for e in alt_entries[:36]
    )

    groups_html = []
    for e in alt_entries:
        aid = "orig-" + ascii_slug(e["name"], "o")
        filter_href = "/#" + urllib.parse.urlencode({"alt": e["name"]})
        cards = "".join(render_product_card(p, base) for p in e["products"])
        groups_html.append(
            f'<section class="alt-group" id="{esc(aid)}">'
            f'  <div class="alt-group-head">'
            f'    <h2>بدائل <span dir="ltr">{esc(e["name"])}</span> ({len(e["products"])})</h2>'
            f'    <a class="orig-tag" href="{esc(filter_href)}">عرض في الكتالوج التفاعلي ←</a>'
            f'  </div>'
            f'  <div class="s-grid">{cards}</div>'
            f'</section>'
        )

    body = f"""<nav aria-label="مسار التنقل"><ol class="breadcrumbs">
  <li><a href="/">الرئيسية</a></li>
  <li><span aria-current="page">دليل بدائل العطور في فلسطين</span></li>
</ol></nav>

<section class="page-hero">
  <p class="eyebrow">دليل البدائل الشامل — قصر العطور فلسطين</p>
  <h1>دليل بدائل العطور الأصلية في فلسطين (Perfume Alternatives &amp; Dupes)</h1>
  <p class="lede">
    مرجع مرتّب يضم <strong>{len(alt_products)} عطراً بديلاً</strong> مستوحى من <strong>{len(alt_entries)} عطراً عالمياً</strong>
    من أشهر عطور النيش والديزاينر، متوفرة في فلسطين بأسعار الشيكل (ILS) من دور موثوقة مثل French Avenue وLattafa وAfnan وParis Corner وArmaf وBujairami وAl Haramain، مع التوصيل للضفة الغربية والقدس وأراضي 48.
  </p>
  <div class="page-hero-meta">
    <span class="meta-pill"><strong>{len(alt_entries)}</strong> عطر عالمي أصلي</span>
    <span class="meta-pill"><strong>{len(alt_products)}</strong> بديل متوفر</span>
    <span class="meta-pill">التوصيل: <strong>الضفة · القدس · أراضي 48</strong></span>
  </div>
  <div class="page-hero-actions">
    <a class="s-btn" href="/#attr.%D8%A7%D9%84%D8%AA%D8%B5%D9%86%D9%8A%D9%81=%D8%A8%D8%AF%D8%A7%D8%A6%D9%84">افتح مساعد البدائل الذكي في الكتالوج</a>
    <a class="s-btn ghost" href="/palestine/">عطور أصلية في فلسطين</a>
  </div>
</section>

<section class="info-panel">
  <h2>أشهر العطور الأصلية التي نوفر بدائلها في فلسطين</h2>
  <div class="pill-cloud">{jump_pills}</div>
</section>

{"".join(groups_html)}

<section class="en-summary" lang="en" dir="ltr">
  <h2>Perfume Alternatives &amp; Inspired-By Fragrances in Palestine</h2>
  <p>
    Perfumes Palace (www.perfumespalace.store) offers Palestine's curated directory of {len(alt_products)}+
    high-concentration inspired-by fragrances mapped to {len(alt_entries)} iconic niche and designer perfumes —
    including Creed Aventus, Louis Vuitton Imagination, Xerjoff Erba Pura, MFK Baccarat Rouge 540,
    Parfums de Marly Althaïr, Kilian Angels' Share, Dior Sauvage, and YSL MYSLF. All bottles are sealed originals
    from reputable Middle Eastern and European houses (French Avenue, Lattafa, Afnan, Armaf, Paris Corner,
    Al Haramain, Fragrance World, Bujairami), priced transparently in ILS with Cash on Delivery across the West Bank,
    Jerusalem, and 48 territories.
  </p>
</section>

<section class="info-panel" style="margin-top:24px">
  <h2>أسئلة شائعة عن بدائل العطور في فلسطين</h2>
  {render_faq_html(alt_faqs)}
</section>
"""

    html_doc = render_shell(
        title=title,
        description=desc,
        canonical=canonical,
        og_image=base + "og-cover.png",
        og_type="website",
        json_lds=[collection_ld, faq_schema(alt_faqs), build_breadcrumbs(crumbs, base)],
        body_html=body,
        meta=meta,
        active_nav="alternatives",
    )
    write_file(rel + "index.html", html_doc)
    return canonical


def build_palestine_hub(products, brand_groups, alt_entries, meta, base, stats):
    rel = "palestine/"
    canonical = base + rel
    title = "عطور أصلية في فلسطين — قصر العطور (Perfumes Palace Palestine)"
    desc = clean_one_line(
        f"متجر قصر العطور (Perfumes Palace) لشراء العطور الأصلية في فلسطين: {stats['total']} عطراً من {stats['brands']} علامة تجارية "
        f"(نيش، ديزاينر، بدائل، تقسيمات وحزم) بأسعار تبدأ من {format_ils(stats['min_price'])} وتوصيل للضفة والقدس وأراضي 48.",
        160,
    )
    faqs = core_faqs(stats)
    crumbs = [("الرئيسية", "/"), ("عطور أصلية في فلسطين", "/" + rel)]
    org_ld = build_org_schema(meta, base, stats["min_price"], stats["max_price"])
    featured = sorted(products, key=lambda x: (not is_sale(x), -discount_pct(x), str(x.get("added") or "")))[:12]

    brand_pills = "".join(
        f'<a class="pill-link" href="/brand/{brand_slug(b)}/">{esc(brand_display(b)[0])} <span class="cnt">{len(items)}</span></a>'
        for b, items in brand_groups[:30]
    )

    body = f"""<nav aria-label="مسار التنقل"><ol class="breadcrumbs">
  <li><a href="/">الرئيسية</a></li>
  <li><span aria-current="page">عطور أصلية في فلسطين</span></li>
</ol></nav>

<section class="page-hero">
  <p class="eyebrow">متجر قصر العطور · Perfumes Palace Palestine</p>
  <h1>متجر عطور أصلية في فلسطين — نيش، ديزاينر، بدائل وتقسيمات</h1>
  <p class="lede">
    <strong>قصر العطور (Perfumes Palace)</strong> هو متجر إلكتروني متخصص في العطور الأصلية داخل فلسطين،
    يضم حالياً <strong>{stats["total"]} منتجاً</strong> من <strong>{stats["brands"]} داراً وعلامة تجارية عالمية وعربية</strong>
    بأسعار شفافة بالشيكل (تبدأ من {format_ils(stats["min_price"])})، مع خدمة التوصيل إلى <strong>الضفة الغربية والقدس وأراضي 48 (الداخل)</strong> والدفع عند الاستلام.
  </p>
  <div class="page-hero-meta">
    <span class="meta-pill"><strong>{stats["total"]}</strong> منتج في الكتالوج</span>
    <span class="meta-pill"><strong>{stats["brands"]}</strong> علامة تجارية</span>
    <span class="meta-pill"><strong>{stats["alt_count"]}</strong> بديل لـ {stats["orig_count"]} عطراً عالمياً</span>
    <span class="meta-pill">تبدأ من <strong>{esc(format_ils(stats["min_price"]))}</strong></span>
  </div>
  <div class="page-hero-actions">
    <a class="s-btn" href="/">تصفّح الكتالوج التفاعلي الكامل</a>
    <a class="s-btn ghost" href="/alternatives/">دليل بدائل العطور</a>
    <a class="s-btn ghost" href="/niche/">عطور النيش</a>
    <a class="s-btn ghost" href="/decants/">تقسيمات وعينات</a>
  </div>
</section>

<section class="info-panel">
  <h2>أقسام متجر قصر العطور في فلسطين</h2>
  <div class="pill-cloud">
    <a class="pill-link" href="/niche/">عطور نيش أصلية <span class="cnt">{stats["niche_count"]}</span></a>
    <a class="pill-link" href="/designer/">عطور ديزاينر عالمية <span class="cnt">{stats["designer_count"]}</span></a>
    <a class="pill-link" href="/alternatives/">بدائل العطور الأصلية <span class="cnt">{stats["alt_count"]}</span></a>
    <a class="pill-link" href="/decants/">تقسيمات وعينات عطور <span class="cnt">{stats["decant_count"]}</span></a>
    <a class="pill-link" href="/bundles/">حزم وعروض التوفير <span class="cnt">{stats["bundle_count"]}</span></a>
    <a class="pill-link" href="/men/">عطور رجالية <span class="cnt">{stats["men_count"]}</span></a>
    <a class="pill-link" href="/women/">عطور نسائية <span class="cnt">{stats["women_count"]}</span></a>
    <a class="pill-link" href="/unisex/">عطور للجنسين <span class="cnt">{stats["unisex_count"]}</span></a>
  </div>
</section>

<section class="info-panel">
  <h2>التوصيل إلى جميع المدن والمناطق</h2>
  <p>
    نوفّر التوصيل من قصر العطور مع الدفع عند الاستلام إلى مدن ومحافظات <strong>الضفة الغربية</strong>
    (رام الله والبيرة، نابلس، الخليل، بيت لحم، جنين، طولكرم، قلقيلية، أريحا، سلفيت، طوباس)،
    إضافة إلى <strong>القدس</strong> و<strong>أراضي 48 (الداخل)</strong>. يتم تأكيد الطلب والتوفر مباشرة عبر واتساب على الرقم <span dir="ltr">+972566008917</span>.
  </p>
  <h2>أبرز العلامات التجارية المتوفرة لدينا</h2>
  <div class="pill-cloud">{brand_pills}</div>
</section>

<section aria-label="أبرز العطور والعروض في فلسطين">
  <div class="sec-head">
    <h2>عطور مختارة وعروض حالية في فلسطين</h2>
    <a href="/#sale=1">عرض جميع التخفيضات ({stats["sale_count"]}) ←</a>
  </div>
  <div class="s-grid">
    {"".join(render_product_card(p, base) for p in featured)}
  </div>
</section>

<section class="en-summary" lang="en" dir="ltr">
  <h2>Perfumes Palace — Original Perfumes Online Store in Palestine</h2>
  <p>
    <strong>Perfumes Palace (قصر العطور)</strong> at <strong>www.perfumespalace.store</strong> is an online perfume store serving customers across Palestine — including the <strong>West Bank</strong> (Ramallah, Nablus, Hebron, Bethlehem, Jenin, Tulkarm, Qalqilya, Jericho), <strong>Jerusalem</strong>, and <strong>48 territories (Interior)</strong> — with <strong>Cash on Delivery</strong> and transparent pricing in <strong>Israeli New Shekels (ILS / ₪)</strong>.
  </p>
  <ul>
    <li><strong>Catalog Size:</strong> {stats["total"]} original products across {stats["brands"]} international and Middle Eastern houses, starting from {format_ils_en(stats["min_price"])}.</li>
    <li><strong>Niche &amp; Luxury Houses:</strong> Creed, Xerjoff, Parfums de Marly, Kilian, Sospiro, Nishane, Orto Parisi, Tiziana Terenzi, Lorenzo Pazzaglia, Guerlain, Dior.</li>
    <li><strong>Curated Alternatives &amp; Dupes:</strong> {stats["alt_count"]} inspired-by fragrances mapped to {stats["orig_count"]} famous scents from French Avenue, Lattafa, Afnan, Armaf, Paris Corner, Al Haramain, Fragrance World, and Bujairami.</li>
    <li><strong>Decants &amp; Bundles:</strong> {stats["decant_count"]} original perfume decants (5ml / 10ml) and {stats["bundle_count"]} discounted gift &amp; value bundles.</li>
    <li><strong>Ordering:</strong> Interactive catalog cart with direct WhatsApp confirmation (+972566008917).</li>
  </ul>
</section>

<section class="info-panel" style="margin-top:24px">
  <h2>الأسئلة الشائعة حول شراء العطور الأصلية في فلسطين</h2>
  {render_faq_html(faqs)}
</section>
"""

    html_doc = render_shell(
        title=title,
        description=desc,
        canonical=canonical,
        og_image=base + "og-cover.png",
        og_type="website",
        json_lds=[org_ld, faq_schema(faqs), build_breadcrumbs(crumbs, base)],
        body_html=body,
        meta=meta,
        active_nav="palestine",
    )
    write_file(rel + "index.html", html_doc)
    return canonical


def build_faq_page(meta, base, stats):
    rel = "faq/"
    canonical = base + rel
    title = "عن قصر العطور والأسئلة الشائعة | Perfumes Palace Palestine"
    desc = clean_one_line(
        "إجابات واضحة حول متجر قصر العطور (Perfumes Palace) في فلسطين: ضمان الأصالة، مناطق التوصيل (الضفة والقدس وأراضي 48)، الدفع عند الاستلام، بدائل العطور والتقسيمات.",
        160,
    )
    faqs = core_faqs(stats)
    en_faqs = [
        ("Where does Perfumes Palace deliver?",
         "Perfumes Palace delivers across Palestine: the West Bank (Ramallah, Nablus, Hebron, Bethlehem, Jenin, Tulkarm, Qalqilya, Jericho), Jerusalem, and 48 territories, with Cash on Delivery."),
        ("Are all perfumes at Perfumes Palace original?",
         f"Yes. All {stats['total']} products are authentic, sourced from recognized houses across niche (Creed, Xerjoff, Parfums de Marly, Kilian, Sospiro), designer (Dior, Giorgio Armani, Guerlain), Middle Eastern & alternative houses (French Avenue, Lattafa, Afnan, Armaf, Paris Corner, Al Haramain, Bujairami), plus original decants drawn directly from genuine bottles."),
        ("What currency are prices listed in?",
         f"All prices are transparently listed in ILS (₪), starting at {format_ils_en(stats['min_price'])} up to {format_ils_en(stats['max_price'])}."),
        ("How do I order from Perfumes Palace?",
         "Add your chosen fragrances to the cart on www.perfumespalace.store and tap 'Complete Order via WhatsApp' (+972566008917) to confirm availability and delivery."),
    ]
    crumbs = [("الرئيسية", "/"), ("عن المتجر والأسئلة الشائعة", "/" + rel)]
    org_ld = build_org_schema(meta, base, stats["min_price"], stats["max_price"])

    en_faq_html = "\n".join(
        f'<details class="faq-item"><summary>{esc(q)}</summary><div class="faq-a">{esc(a)}</div></details>'
        for q, a in en_faqs
    )

    body = f"""<nav aria-label="مسار التنقل"><ol class="breadcrumbs">
  <li><a href="/">الرئيسية</a></li>
  <li><span aria-current="page">عن المتجر والأسئلة الشائعة</span></li>
</ol></nav>

<section class="page-hero">
  <p class="eyebrow">عن قصر العطور · Perfumes Palace</p>
  <h1>عن متجر قصر العطور والأسئلة الشائعة</h1>
  <p class="lede">
    كل ما تحتاج معرفته حول الشراء من متجر قصر العطور في فلسطين: أصالة العطور، الأسعار بالشيكل، التوصيل إلى الضفة الغربية والقدس وأراضي 48، الدفع عند الاستلام، دليل البدائل والتقسيمات.
  </p>
  <div class="page-hero-actions">
    <a class="s-btn" href="/">العودة إلى الكتالوج</a>
    <a class="s-btn ghost" href="/palestine/">عطور أصلية في فلسطين</a>
    <a class="s-btn ghost" href="/alternatives/">دليل البدائل</a>
  </div>
</section>

<section class="info-panel">
  <h2>الأسئلة الشائعة (بالعربية)</h2>
  {render_faq_html(faqs)}
</section>

<section class="en-summary" lang="en" dir="ltr">
  <h2>Frequently Asked Questions — Perfumes Palace Palestine</h2>
  <div class="faq-list">{en_faq_html}</div>
</section>
"""

    html_doc = render_shell(
        title=title,
        description=desc,
        canonical=canonical,
        og_image=base + "og-cover.png",
        og_type="website",
        json_lds=[org_ld, faq_schema(faqs), build_breadcrumbs(crumbs, base)],
        body_html=body,
        meta=meta,
        active_nav="faq",
    )
    write_file(rel + "index.html", html_doc)
    return canonical


def build_404_page(meta, base):
    body = """<section class="page-hero" style="text-align:center">
  <p class="eyebrow">404 — الصفحة غير موجودة</p>
  <h1>لم نجد هذه الصفحة في قصر العطور</h1>
  <p class="lede" style="margin-inline:auto">
    ربما تغيّر رابط المنتج أو انتهى توفره. يمكنك تصفّح الكتالوج الكامل أو البحث عن عطرك المفضّل أو بديله من الروابط أدناه.
  </p>
  <div class="page-hero-actions" style="justify-content:center">
    <a class="s-btn" href="/">تصفّح الكتالوج الكامل</a>
    <a class="s-btn ghost" href="/alternatives/">دليل بدائل العطور</a>
    <a class="s-btn ghost" href="/palestine/">عطور أصلية في فلسطين</a>
  </div>
</section>"""
    html_doc = render_shell(
        title="الصفحة غير موجودة (404) — قصر العطور فلسطين",
        description="لم نجد الصفحة المطلوبة في متجر قصر العطور (Perfumes Palace) في فلسطين. تصفّح الكتالوج الكامل للعطور الأصلية والبدائل.",
        canonical=base,
        og_image=base + "og-cover.png",
        og_type="website",
        json_lds=[],
        body_html=body,
        meta=meta,
        extra_meta='<meta name="robots" content="noindex, follow">\n',
    )
    write_file("404.html", html_doc)


def build_robots_txt(base):
    txt = f"""# Perfumes Palace (قصر العطور — فلسطين)
# Explicitly welcoming traditional search engines and AI search assistants.

User-agent: *
Allow: /
Disallow: /proposals/
Disallow: /alternative-pictures/
Disallow: /*.py$
Disallow: /*.cmd$
Disallow: /*.bak$

# OpenAI / ChatGPT Search
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: GPTBot
Allow: /

# Anthropic / Claude
User-agent: ClaudeBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: Claude-User
Allow: /

# Perplexity
User-agent: PerplexityBot
Allow: /

User-agent: Perplexity-User
Allow: /

# Google, Bing, Apple, Meta
User-agent: Googlebot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Bingbot
Allow: /

User-agent: Applebot
Allow: /

User-agent: Meta-ExternalAgent
Allow: /

Sitemap: {base}sitemap.xml
"""
    write_file("robots.txt", txt)


def build_sitemap_xml(urls, lastmod):
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    seen = set()
    for url, prio, freq, item_mod in urls:
        if url in seen:
            continue
        seen.add(url)
        lines.append("  <url>")
        lines.append(f"    <loc>{html.escape(url, quote=False)}</loc>")
        lines.append(f"    <lastmod>{item_mod or lastmod}</lastmod>")
        lines.append(f"    <changefreq>{freq}</changefreq>")
        lines.append(f"    <priority>{prio}</priority>")
        lines.append("  </url>")
    lines.append("</urlset>")
    write_file("sitemap.xml", "\n".join(lines) + "\n")


def build_llms_files(products, brand_groups, alt_entries, meta, base, stats):
    wa = meta.get("whatsapp", "+972566008917")
    wa_digits = re.sub(r"\D+", "", str(wa))
    same_as = [u for u in (meta.get("sameAs") or []) if isinstance(u, str) and u.startswith("http")]
    updated = meta.get("updated") or date.today().isoformat()

    llms_txt = f"""# Perfumes Palace (قصر العطور — فلسطين)

> Perfumes Palace (قصر العطور) is an online store for original perfumes in Palestine (www.perfumespalace.store). We carry {stats['total']} authentic fragrances across {stats['brands']} global and Middle Eastern houses — including luxury niche perfumes, designer fragrances, {stats['alt_count']}+ curated inspired-by alternatives mapped to {stats['orig_count']} iconic originals, {stats['decant_count']} original perfume decants (5ml / 10ml), and {stats['bundle_count']} value bundles — priced transparently in ILS (₪) with Cash on Delivery across the West Bank, Jerusalem, and 48 territories.

## Store Facts
- **Store Name:** قصر العطور / Perfumes Palace (Royal Elixirs)
- **Website:** {base}
- **Country / Region Served:** Palestine — West Bank (Ramallah, Nablus, Hebron, Bethlehem, Jenin, Tulkarm, Qalqilya, Jericho, Salfit, Tubas), Jerusalem, and 48 territories (Interior)
- **Store Type:** Online Store with nationwide delivery in Palestine
- **Payment Method:** Cash on Delivery (الدفع عند الاستلام)
- **Currency:** ILS (₪ / Israeli New Shekel) — prices range from {format_ils_en(stats['min_price'])} to {format_ils_en(stats['max_price'])}
- **WhatsApp Orders & Support:** {wa} (https://wa.me/{wa_digits})
- **Catalog Last Updated:** {updated}
""" + (f"- **Official Profiles:** {', '.join(same_as)}\n" if same_as else "") + f"""
## Key Pages
- [Interactive Full Catalog (الكتالوج الكامل)]({base}): Filter by brand, category, price in ILS, sale items, bundles, and smart Arabic/English alternative finder.
- [Original Perfumes in Palestine Hub (عطور أصلية في فلسطين)]({base}palestine/): Complete bilingual overview of buying original perfumes in Palestine, delivery regions, top brands, and FAQs.
- [Perfume Alternatives & Dupes Guide in Palestine (دليل بدائل العطور)]({base}alternatives/): Structured directory of {stats['alt_count']} inspired-by fragrances mapped to {stats['orig_count']} iconic perfumes (Creed Aventus, LV Imagination, Xerjoff Erba Pura, MFK Baccarat Rouge 540, Parfums de Marly Althaïr, Kilian Angels' Share, etc.).
- [Niche Perfumes in Palestine (عطور نيش أصلية)]({base}niche/): {stats['niche_count']} luxury niche fragrances (Creed, Xerjoff, Parfums de Marly, Kilian, Sospiro, Nishane, Orto Parisi, Tiziana Terenzi).
- [Designer Perfumes in Palestine (عطور ديزاينر)]({base}designer/): Original designer releases (Dior, Giorgio Armani, Guerlain, Burberry).
- [Perfume Decants & Samples in Palestine (تقسيمات وعينات)]({base}decants/): {stats['decant_count']} authentic 5ml and 10ml decants drawn from original bottles.
- [Perfume Bundles & Gift Sets (حزم وعروض)]({base}bundles/): {stats['bundle_count']} discounted multi-fragrance sets.
- [Men's Perfumes (عطور رجالية)]({base}men/), [Women's Perfumes (عطور نسائية)]({base}women/), [Unisex Perfumes (عطور للجنسين)]({base}unisex/)
- [About & FAQ (عن المتجر والأسئلة الشائعة)]({base}faq/): Authenticity, delivery coverage, Cash on Delivery, and WhatsApp ordering.

## Top Brands Available in Palestine
""" + "\n".join(
        f"- [{brand_display(b)[0]} ({brand_display(b)[1]})]({base}brand/{brand_slug(b)}/): {len(items)} products"
        for b, items in brand_groups[:25]
    ) + f"""

## Machine-Readable Catalogs
- [Full Markdown Catalog for LLMs (llms-full.txt)]({base}llms-full.txt): Complete product catalog, prices in ILS, brand index, and full original-to-alternative mapping.
- [XML Sitemap]({base}sitemap.xml): All canonical product, brand, and category URLs.
- [Product Feed XML]({base}feed.xml): Google/Meta RSS product feed with ILS pricing and availability.
"""
    write_file("llms.txt", llms_txt)

    # Full comprehensive Markdown catalog for AI search engines (llms-full.txt)
    full_lines = [
        f"# Perfumes Palace (قصر العطور — فلسطين) — Complete Catalog & Reference",
        "",
        f"> Official online store for original perfumes in Palestine: {base}",
        f"> Last updated: {updated} | Total visible products: {stats['total']} | Brands: {stats['brands']} | Currency: ILS (₪)",
        f"> Delivery: West Bank, Jerusalem, and 48 territories (Cash on Delivery) | WhatsApp: {wa}",
        "",
        "## 1. Perfume Alternatives Directory (Original Perfume -> Available Alternatives in Palestine)",
        "",
    ]
    for e in alt_entries:
        alts_desc = "; ".join(
            f"{p['name']} by {brand_display(p.get('brand'))[0]} ({format_ils_en(p.get('price'))}) [{base}{product_rel_url(p)}]"
            for p in e["products"]
        )
        full_lines.append(f"- **{e['name']}**: {alts_desc}")

    full_lines.extend([
        "",
        "## 2. Brands Available at Perfumes Palace Palestine",
        "",
    ])
    for b, items in brand_groups:
        en_b, ar_b = brand_display(b)
        ps = [float(x["price"]) for x in items if x.get("price") is not None]
        pr_str = f"{format_ils_en(min(ps))}–{format_ils_en(max(ps))}" if ps else "On request"
        full_lines.append(f"- **{en_b}** ({ar_b}): {len(items)} products ({pr_str}) — {base}brand/{brand_slug(b)}/")

    full_lines.extend([
        "",
        "## 3. Full Product Catalog (ILS Pricing)",
        "",
    ])
    for p in products:
        en_b, _ = brand_display(p.get("brand"))
        cls_txt = attr_display(p, "التصنيف")
        size_txt = attr_display(p, "الحجم")
        cat_txt = p.get("category") or ""
        origs = [o[1] for o in extract_originals(p)]
        price_str = format_ils_en(p.get("price"))
        if is_sale(p):
            price_str += f" (was {format_ils_en(p['compare_at_price'])}, -{discount_pct(p)}%)"
        bits = [f"Brand: {en_b}", f"Price: {price_str}"]
        if cls_txt:
            bits.append(f"Type: {cls_txt}")
        if cat_txt and cat_txt != UNSPECIFIED:
            bits.append(f"Category: {cat_txt}")
        if size_txt:
            bits.append(f"Size: {size_txt}")
        if origs:
            bits.append(f"Inspired by: {', '.join(origs)}")
        bits.append("Out of stock" if sold_out(p) else "In stock")
        full_lines.append(f"- **{p['name']}** — {' | '.join(bits)} — {base}{product_rel_url(p)}")

    full_lines.extend([
        "",
        "## 4. Frequently Asked Questions (Palestine Delivery & Authenticity)",
        "",
    ])
    for q, a in core_faqs(stats):
        full_lines.append(f"### {q}")
        full_lines.append(a)
        full_lines.append("")

    write_file("llms-full.txt", "\n".join(full_lines) + "\n")


def update_index_html(products, brand_groups, alt_entries, meta, base, stats):
    idx_path = os.path.join(HERE, "index.html")
    with open(idx_path, encoding="utf-8") as fh:
        content = fh.read()

    title = "قصر العطور — عطور أصلية في فلسطين (نيش، ديزاينر، بدائل وتقسيمات) | Perfumes Palace"
    desc = clean_one_line(
        f"متجر قصر العطور (Perfumes Palace) للعطور الأصلية في فلسطين: {stats['total']} عطراً من {stats['brands']} علامة تجارية "
        f"(نيش، ديزاينر، بدائل وتقسيمات وحزم) بأسعار تبدأ من {format_ils(stats['min_price'])} مع التوصيل للضفة الغربية والقدس وأراضي 48 والدفع عند الاستلام.",
        160,
    )
    faqs = core_faqs(stats)
    top_items = sorted(products, key=lambda x: (not is_sale(x), -discount_pct(x), str(x.get("added") or "")))[:24]
    graph = {
        "@context": "https://schema.org",
        "@graph": [
            build_org_schema(meta, base, stats["min_price"], stats["max_price"]),
            build_website_schema(meta, base),
            {
                "@type": "ItemList",
                "@id": base + "#featured-catalog",
                "name": "كتالوج قصر العطور — عطور أصلية في فلسطين",
                "numberOfItems": len(top_items),
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": idx + 1,
                        "url": base + product_rel_url(p),
                        "name": p["name"],
                    }
                    for idx, p in enumerate(top_items)
                ],
            },
            faq_schema(faqs),
        ],
    }

    ga_head = ga_head_snippet(meta)
    head_block = f"""<!-- SEO:HEAD:START -->
{ga_head}<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
<link rel="canonical" href="{esc(base)}">
<link rel="alternate" hreflang="ar-PS" href="{esc(base)}">
<link rel="alternate" hreflang="ar" href="{esc(base)}">
<link rel="alternate" hreflang="x-default" href="{esc(base)}">
<meta property="og:site_name" content="قصر العطور — Perfumes Palace">
<meta property="og:locale" content="ar_PS">
<meta property="og:type" content="website">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{esc(base)}">
<meta property="og:image" content="{esc(base)}og-cover.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="{esc(base)}og-cover.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="stylesheet" href="seo.css?v={ASSETS_VER}">
{json_ld_script(graph)}
<!-- SEO:HEAD:END -->"""

    top_brand_links = "".join(
        f'<a class="pill-link" href="/brand/{brand_slug(b)}/">{esc(brand_display(b)[0])} <span class="cnt">{len(items)}</span></a>'
        for b, items in brand_groups[:16]
    )
    top_alt_links = "".join(
        f'<a class="pill-link" href="/alternatives/#orig-{ascii_slug(e["name"], "o")}"><span dir="ltr">{esc(e["name"])}</span> <span class="cnt">{len(e["products"])}</span></a>'
        for e in alt_entries[:12]
    )
    noscript_items = "".join(
        f'<li><a href="/{esc(product_rel_url(p))}">{esc(p["name"])}</a> — {esc(brand_display(p.get("brand"))[0])} ({esc(format_ils(p.get("price")))})</li>'
        for p in products
    )

    content_block = f"""<!-- SEO:CONTENT:START -->
<section class="seo-hub" aria-label="دليل متجر قصر العطور في فلسطين">
  <div class="seo-hub-grid">
    <div class="seo-hub-card">
      <h2>تصفّح حسب القسم في فلسطين</h2>
      <p>عطور أصلية بأسعار الشيكل مع توصيل للضفة الغربية والقدس وأراضي 48 والدفع عند الاستلام.</p>
      <div class="seo-hub-links">
        <a class="pill-link" href="/palestine/">عطور فلسطين</a>
        <a class="pill-link" href="/niche/">عطور نيش <span class="cnt">{stats["niche_count"]}</span></a>
        <a class="pill-link" href="/designer/">عطور ديزاينر <span class="cnt">{stats["designer_count"]}</span></a>
        <a class="pill-link" href="/alternatives/">دليل البدائل <span class="cnt">{stats["alt_count"]}</span></a>
        <a class="pill-link" href="/decants/">تقسيمات وعينات <span class="cnt">{stats["decant_count"]}</span></a>
        <a class="pill-link" href="/bundles/">حزم وعروض <span class="cnt">{stats["bundle_count"]}</span></a>
        <a class="pill-link" href="/men/">رجالي <span class="cnt">{stats["men_count"]}</span></a>
        <a class="pill-link" href="/women/">نسائي <span class="cnt">{stats["women_count"]}</span></a>
        <a class="pill-link" href="/unisex/">للجنسين <span class="cnt">{stats["unisex_count"]}</span></a>
      </div>
    </div>

    <div class="seo-hub-card">
      <h2>أبرز العلامات التجارية</h2>
      <p>أكثر من {stats["brands"]} دار عطور عالمية وعربية أصلية متوفرة في كتالوج قصر العطور.</p>
      <div class="seo-hub-links">
        {top_brand_links}
      </div>
    </div>

    <div class="seo-hub-card">
      <h2>بدائل أشهر العطور العالمية</h2>
      <p>اكتشف بدائل عالية الثبات لنحو {stats["orig_count"]} عطراً عالمياً شهيراً بأسعار مناسبة في فلسطين.</p>
      <div class="seo-hub-links">
        {top_alt_links}
        <a class="pill-link" href="/alternatives/">عرض الدليل الكامل ←</a>
      </div>
    </div>
  </div>

  <div class="seo-hub-faq">
    <h2>الأسئلة الشائعة عن قصر العطور في فلسطين</h2>
    {render_faq_html(faqs[:4])}
    <p style="margin:12px 0 0"><a href="/faq/" style="color:var(--accent);font-weight:700;text-decoration:none">عرض جميع الأسئلة الشائعة ومعلومات التوصيل ←</a></p>
  </div>

  <noscript>
    <div class="info-panel" style="margin-top:20px">
      <h2>فهرس منتجات قصر العطور ({len(products)} منتجاً في فلسطين)</h2>
      <ul>{noscript_items}</ul>
    </div>
  </noscript>
</section>
<!-- SEO:CONTENT:END -->"""

    # Replace marker blocks if present
    head_re = re.compile(r"<!-- SEO:HEAD:START -->.*?<!-- SEO:HEAD:END -->", re.S)
    body_re = re.compile(r"<!-- SEO:CONTENT:START -->.*?<!-- SEO:CONTENT:END -->", re.S)

    if head_re.search(content):
        content = head_re.sub(lambda _: head_block, content, count=1)
    else:
        raise RuntimeError("index.html is missing <!-- SEO:HEAD:START --> markers")

    if body_re.search(content):
        content = body_re.sub(lambda _: content_block, content, count=1)
    else:
        raise RuntimeError("index.html is missing <!-- SEO:CONTENT:START --> markers")

    with open(idx_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(content)


def clean_generated_dir(rel_dir, keep_names):
    full_dir = os.path.join(HERE, rel_dir)
    if not os.path.isdir(full_dir):
        return 0
    removed = 0
    for entry in os.listdir(full_dir):
        if entry not in keep_names:
            target = os.path.join(full_dir, entry)
            if os.path.isdir(target):
                shutil.rmtree(target)
            else:
                os.remove(target)
            removed += 1
    return removed


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass

    base = read_base_url()
    with open(os.path.join(HERE, SRC_JSON), encoding="utf-8-sig") as fh:
        data = json.load(fh)
    meta = data.get("meta") or {}
    lastmod = meta.get("updated") or date.today().isoformat()

    products, hidden_rows = split_rows(data.get("products") or [], meta)
    by_id = {str(p["id"]): p for p in products}

    # Detect duplicate product names (so titles stay 100% unique)
    name_counts = {}
    for p in products:
        nm = str(p.get("name") or "").strip()
        name_counts[nm] = name_counts.get(nm, 0) + 1
    dup_names = {nm for nm, cnt in name_counts.items() if cnt > 1}

    # Group by brand (excluding unspecified & bundles)
    brands_dict = {}
    for p in products:
        b = canonical_brand(p.get("brand"))
        if b in (UNSPECIFIED, "حزمة"):
            continue
        brands_dict.setdefault(b, []).append(p)
    brand_groups = sorted(brands_dict.items(), key=lambda kv: (-len(kv[1]), kv[0].lower()))

    # Build alternatives index
    alt_map = {}
    for p in products:
        for ok, disp in extract_originals(p):
            entry = alt_map.setdefault(ok, {"key": ok, "name": disp, "products": []})
            entry["products"].append(p)
    alt_entries = sorted(alt_map.values(), key=lambda e: (-len(e["products"]), e["name"].lower()))

    # Slices for categories
    niche_items = [p for p in products if "نيش" in attr_values(p, "التصنيف")]
    designer_items = [p for p in products if "ديزاينر" in attr_values(p, "التصنيف")]
    alt_items = [p for p in products if "بدائل" in attr_values(p, "التصنيف") or extract_originals(p)]
    decant_items = [
        p for p in products
        if p.get("category") == "تقسيمات و عينات"
        or "تقسيم" in attr_display(p, "الحجم")
    ]
    bundle_items = [p for p in products if p.get("bundle")]
    men_items = [p for p in products if p.get("category") == "رجالي"]
    women_items = [p for p in products if p.get("category") == "نسائي"]
    unisex_items = [p for p in products if p.get("category") == "للجنسين"]

    prices = [float(p["price"]) for p in products if p.get("price") is not None and float(p["price"]) > 0]
    stats = {
        "total": len(products),
        "brands": len(brand_groups),
        "sale_count": sum(1 for p in products if is_sale(p)),
        "min_price": min(prices) if prices else 40,
        "max_price": max(prices) if prices else 3700,
        "niche_count": len(niche_items),
        "designer_count": len(designer_items),
        "alt_count": len(alt_items),
        "orig_count": len(alt_entries),
        "decant_count": len(decant_items),
        "bundle_count": len(bundle_items),
        "men_count": len(men_items),
        "women_count": len(women_items),
        "unisex_count": len(unisex_items),
    }

    sitemap_urls = [(base, "1.0", "daily", lastmod)]

    # 1. Flagship hubs
    sitemap_urls.append((build_palestine_hub(products, brand_groups, alt_entries, meta, base, stats), "0.95", "weekly", lastmod))
    sitemap_urls.append((build_alternatives_page(alt_entries, alt_items, meta, base, stats), "0.95", "weekly", lastmod))
    sitemap_urls.append((build_faq_page(meta, base, stats), "0.8", "monthly", lastmod))

    # 2. Category pages
    cat_configs = [
        {
            "slug": "niche",
            "nav": "niche",
            "crumb": "عطور نيش أصلية",
            "eyebrow": "عطور النيش الفاخرة — قصر العطور فلسطين",
            "h1": "عطور نيش أصلية في فلسطين (Niche Perfumes)",
            "title": "عطور نيش أصلية في فلسطين | قصر العطور (Perfumes Palace)",
            "desc": f"تسوق {len(niche_items)} عطراً من أرقى عطور النيش الأصلية في فلسطين (Creed، Xerjoff، Parfums de Marly، Kilian، Sospiro، Nishane) بأسعار الشيكل مع التوصيل للضفة والقدس وأراضي 48.",
            "lede": "تشكيلة منتقاة من عطور النيش الفاخرة الأصلية في فلسطين من أشهر الدور العالمية مثل Creed وXerjoff وParfums de Marly وKilian وSospiro وNishane وOrto Parisi، مع توصيل للضفة الغربية والقدس وأراضي 48.",
            "catalog_href": "/#attr.%D8%A7%D9%84%D8%AA%D8%B5%D9%86%D9%8A%D9%81=%D9%86%D9%8A%D8%B4",
            "en_title": "Original Niche Perfumes in Palestine",
            "en_body": f"Perfumes Palace offers {len(niche_items)} authentic niche fragrances in Palestine — including Creed, Xerjoff, Parfums de Marly, Kilian, Sospiro, Nishane, Orto Parisi, and Tiziana Terenzi — with ILS pricing and Cash on Delivery across the West Bank, Jerusalem, and 48 territories.",
            "items": niche_items,
        },
        {
            "slug": "designer",
            "nav": "",
            "crumb": "عطور ديزاينر عالمية",
            "eyebrow": "عطور الديزاينر العالمية — قصر العطور فلسطين",
            "h1": "عطور ديزاينر عالمية أصلية في فلسطين",
            "title": "عطور ديزاينر أصلية في فلسطين | قصر العطور (Perfumes Palace)",
            "desc": "عطور ديزاينر عالمية أصلية في فلسطين (Dior، Giorgio Armani، Guerlain، Burberry) بأسعار الشيكل وتوصيل للضفة الغربية والقدس وأراضي 48 مع الدفع عند الاستلام.",
            "lede": "أشهر إصدارات عطور الديزاينر الأصلية في فلسطين بأسعار شفافة بالشيكل مع توصيل سريع للضفة الغربية والقدس وأراضي 48.",
            "catalog_href": "/#attr.%D8%A7%D9%84%D8%AA%D8%B5%D9%86%D9%8A%D9%81=%D8%AF%D9%8A%D8%B2%D8%A7%D9%8A%D9%86%D8%B1",
            "en_title": "Original Designer Perfumes in Palestine",
            "en_body": "Shop authentic designer perfumes in Palestine from Dior, Giorgio Armani, Guerlain, and Burberry at Perfumes Palace with transparent ILS pricing and Cash on Delivery.",
            "items": designer_items,
        },
        {
            "slug": "decants",
            "nav": "decants",
            "crumb": "تقسيمات وعينات عطور",
            "eyebrow": "تقسيمات وعينات أصلية — قصر العطور فلسطين",
            "h1": "تقسيمات وعينات عطور أصلية في فلسطين (Perfume Decants)",
            "title": "تقسيمات وعينات عطور أصلية في فلسطين | قصر العطور",
            "desc": f"جرّب أفخم عطور النيش الأصلية في فلسطين عبر {len(decant_items)} تقسيمة وعينة (5 مل و10 مل) معبأة من الزجاجة الأصلية بأسعار تبدأ من {format_ils(min([float(x['price']) for x in decant_items if x.get('price')], default=40))}.",
            "lede": "تقسيمات وعينات أصلية معبأة مباشرة من الزجاجة الأصلية بأحجام 5 مل و10 مل — مثالية لتجربة عطور النيش الفاخرة أو للسفر قبل شراء العلبة الكاملة.",
            "catalog_href": "/#cat=%D8%AA%D9%82%D8%B3%D9%8A%D9%85%D8%A7%D8%AA+%D9%88+%D8%B9%D9%8A%D9%86%D8%A7%D8%AA",
            "en_title": "Original Perfume Decants & Samples in Palestine",
            "en_body": f"Try luxury niche perfumes before buying a full bottle. Perfumes Palace offers {len(decant_items)} authentic 5ml and 10ml perfume decants in Palestine, hand-decanted from genuine bottles with delivery across the West Bank, Jerusalem, and 48 territories.",
            "items": decant_items,
        },
        {
            "slug": "bundles",
            "nav": "bundles",
            "crumb": "حزم وعروض العطور",
            "eyebrow": "حزم توفيرية وهدايا — قصر العطور فلسطين",
            "h1": "حزم وعروض عطور في فلسطين (Perfume Bundles & Gift Sets)",
            "title": "حزم وعروض عطور وهدايا في فلسطين | قصر العطور",
            "desc": f"وفّر أكثر مع {len(bundle_items)} حزمة وعرض عطور أصلية في فلسطين — مجموعات مختارة للهدايا والاستخدام اليومي بأسعار مخفضة وتوصيل للضفة والقدس وأراضي 48.",
            "lede": "مجموعات وحزم عطور متكاملة تجمع عدة عطور أصلية بسعر توفيري واحد — خيار مثالي للهدايا أو لبناء مجموعتك العطرية في فلسطين.",
            "catalog_href": "/#bundles=1",
            "en_title": "Perfume Bundles & Gift Sets in Palestine",
            "en_body": f"Save with {len(bundle_items)} curated fragrance bundles and gift sets at Perfumes Palace Palestine, priced in ILS with Cash on Delivery.",
            "items": bundle_items,
        },
        {
            "slug": "men",
            "nav": "",
            "crumb": "عطور رجالية",
            "eyebrow": "عطور رجالية أصلية — قصر العطور فلسطين",
            "h1": "عطور رجالية أصلية في فلسطين (Men's Perfumes)",
            "title": "عطور رجالية أصلية في فلسطين | قصر العطور (Perfumes Palace)",
            "desc": f"تصفّح {len(men_items)} عطراً رجالياً أصلياً في فلسطين — عطور نيش وديزاينر وبدائل عالية الثبات بأسعار الشيكل وتوصيل للضفة والقدس وأراضي 48.",
            "lede": "أفضل العطور الرجالية الأصلية في فلسطين من عطور النيش والديزاينر والبدائل الفواحة والثابتة لجميع الفصول والمناسبات.",
            "catalog_href": "/#cat=%D8%B1%D8%AC%D8%A7%D9%84%D9%8A",
            "en_title": "Original Men's Perfumes in Palestine",
            "en_body": f"Explore {len(men_items)} authentic men's fragrances in Palestine at Perfumes Palace — from fresh daily scents to winter amber, oud, and leather releases.",
            "items": men_items,
        },
        {
            "slug": "women",
            "nav": "",
            "crumb": "عطور نسائية",
            "eyebrow": "عطور نسائية أصلية — قصر العطور فلسطين",
            "h1": "عطور نسائية أصلية في فلسطين (Women's Perfumes)",
            "title": "عطور نسائية أصلية في فلسطين | قصر العطور (Perfumes Palace)",
            "desc": "تشكيلة من العطور النسائية الأصلية الفاخرة في فلسطين بأسعار الشيكل مع توصيل للضفة الغربية والقدس وأراضي 48 والدفع عند الاستلام.",
            "lede": "عطور نسائية أصلية بتركيزات عالية ونوتات زهرية وغورماند وفانيليا راقية، مع توصيل للضفة الغربية والقدس وأراضي 48.",
            "catalog_href": "/#cat=%D9%86%D8%B3%D8%A7%D8%A6%D9%8A",
            "en_title": "Original Women's Perfumes in Palestine",
            "en_body": "Shop authentic women's perfumes in Palestine at Perfumes Palace, plus dozens of floral, sweet, vanilla, and musk unisex fragrances delivered nationwide.",
            "items": women_items,
        },
        {
            "slug": "unisex",
            "nav": "",
            "crumb": "عطور للجنسين",
            "eyebrow": "عطور للجنسين (Unisex) — قصر العطور فلسطين",
            "h1": "عطور للجنسين أصلية في فلسطين (Unisex Perfumes)",
            "title": "عطور للجنسين أصلية في فلسطين | قصر العطور (Perfumes Palace)",
            "desc": f"اكتشف {len(unisex_items)} عطراً أصلياً للجنسين في فلسطين من أرقى دور النيش والبدائل العالمية بأسعار الشيكل وتوصيل للضفة والقدس وأراضي 48.",
            "lede": "أجمل عطور النيش والبدائل للجنسين (Unisex) في فلسطين بنوتات العود والعنبر والفانيليا والحمضيات الفاخرة.",
            "catalog_href": "/#cat=%D9%84%D9%84%D8%AC%D9%86%D8%B3%D9%8A%D9%86",
            "en_title": "Original Unisex Perfumes in Palestine",
            "en_body": f"Browse {len(unisex_items)} authentic unisex fragrances available in Palestine at Perfumes Palace with transparent ILS pricing and Cash on Delivery.",
            "items": unisex_items,
        },
    ]
    for cfg in cat_configs:
        url = build_category_page(cfg, cfg["items"], meta, base, stats)
        sitemap_urls.append((url, "0.85", "weekly", lastmod))

    # 3. Brand pages
    keep_brand_dirs = set()
    for b_raw, items in brand_groups:
        keep_brand_dirs.add(brand_slug(b_raw))
        url = build_brand_page(b_raw, items, brand_groups, meta, base)
        sitemap_urls.append((url, "0.8", "weekly", lastmod))
    removed_brands = clean_generated_dir("brand", keep_brand_dirs)

    # 4. Product pages
    keep_prod_dirs = set()
    for p in products:
        keep_prod_dirs.add(product_slug(p))
        url = build_product_page(p, products, by_id, alt_map, meta, base, dup_names)
        p_mod = p.get("added") or lastmod
        sitemap_urls.append((url, "0.7", "weekly", p_mod))
    removed_prods = clean_generated_dir("p", keep_prod_dirs)

    # 5. Global crawl, AI-search, 404, and homepage SEO blocks
    build_404_page(meta, base)
    build_robots_txt(base)
    build_sitemap_xml(sitemap_urls, lastmod)
    build_llms_files(products, brand_groups, alt_entries, meta, base, stats)
    update_index_html(products, brand_groups, alt_entries, meta, base, stats)

    print(
        f"SEO & GEO build complete ({base}):\n"
        f"  visible products : {len(products)} (hidden skipped: {len(hidden_rows)})\n"
        f"  product pages    : {len(keep_prod_dirs)} in p/ (cleaned stale: {removed_prods})\n"
        f"  brand pages      : {len(keep_brand_dirs)} in brand/ (cleaned stale: {removed_brands})\n"
        f"  hub/cat pages    : {len(cat_configs) + 3} (palestine, alternatives, faq, +7 categories)\n"
        f"  sitemap URLs     : {len(sitemap_urls)} written to sitemap.xml\n"
        f"  AI search files  : robots.txt, llms.txt, llms-full.txt, 404.html, index.html updated"
    )


if __name__ == "__main__":
    main()
