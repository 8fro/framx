# FramX — Make Your Walls Speak.

A fast, zero-cost, mobile-friendly e-commerce catalogue website for **FramX** (Photo Frames, 3D Art, LED Frames & Wall Decor) with direct **WhatsApp Click-to-Chat ordering**, **JSON-based price management**, and a **built-in Printable QR Code Studio**.

## Pages Included
- `index.html` — Home (hero banner, categories, featured products, new arrivals, delivery policy, WhatsApp CTA)
- `shop.html` — Full catalogue with category filters, live search (by name or Product ID like `FX001`), availability filter, and sorting
- `product.html` — Product detail page with image gallery, click-to-zoom lightbox, dynamic size & price selector, quantity stepper, live WhatsApp order message preview, and related items
- `about.html` — About FramX, 4-step WhatsApp ordering process, and quality promise
- `contact.html` — WhatsApp, Instagram, location, working hours, and QR preview
- `qr.html` — **Printable QR Code Studio** (100% offline/local QR generator — export print-ready PNG posters for shop banners, stall displays, visiting cards, and packaging)
- `manage.html` — **Easy Price & Product Manager** (visual editor to change any price, size price, stock status, or WhatsApp number and download updated `products.json` / `config.json`)

---

## How to Change Prices Anytime (2 Easy Ways)

All prices live in a **single file**: `data/products.json`. Changing a price there automatically updates **Home, Shop, Product Details, and the pre-filled WhatsApp order message**.

### Option 1: Visual Editor (`manage.html`) — Recommended
1. Open `manage.html` in your browser.
2. Edit any product's **Base Price**, **Size Prices** (`A4`, `A3`, `12x18`, etc.), **Stock Status**, or add/delete products.
3. Click **↓ Download products.json**.
4. Open your GitHub repository → `data/products.json` → upload/replace the file → commit.
5. Wait ~1 minute — your live GitHub Pages site updates automatically!

### Option 2: Edit Directly on GitHub
1. Open `data/products.json` on GitHub and click the pencil icon (Edit).
2. Find the product (e.g. `"id": "FX001"`) and change the `"price"` values:
```json
{
  "id": "FX001",
  "name": "Virat Kohli Frame",
  "price": 399,
  "sizes": [
    { "label": "A4", "price": 399 },
    { "label": "A3", "price": 699 },
    { "label": "12x18", "price": 899 }
  ],
  "stockStatus": "in_stock"
}
```
3. Commit changes. Done!

---

## Live Website & QR Code
- **GitHub Repository:** `https://github.com/8fro/framx`
- **Live Storefront (GitHub Pages):** `https://8fro.github.io/framx/`
- **WhatsApp Orders:** `+91 80546 08268`
- **Instagram:** `@theframX`

## How to Update WhatsApp Number & Store Details
Edit `data/config.json` (or use the bottom section of `manage.html`):
- `whatsappNumber`: digits only with country code, e.g. `"918054608268"`
- `whatsappDisplay`: e.g. `"+91 80546 08268"`
- `websiteUrl`: your live GitHub Pages URL (`https://8fro.github.io/framx/`) — automatically used by the QR code!
- `instagramHandle`, `instagramUrl`, `workingHours`, `deliveryNote`

---

## Using Google Drive Images
You can paste standard Google Drive sharing links directly inside `images` in `data/products.json` (or in `manage.html`). Make sure the file sharing permission is set to **"Anyone with the link → Viewer"**. The site automatically converts:
- `https://drive.google.com/file/d/FILE_ID/view?...` → direct viewable image URL.

---

## Free Deployment on GitHub Pages
1. Create a free GitHub account and a new public repository (e.g. `framx`).
2. Upload all files & folders from this directory (`index.html`, `shop.html`, `product.html`, `about.html`, `contact.html`, `qr.html`, `manage.html`, `css/`, `js/`, `data/`, `assets/`).
3. Go to **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**, pick `main` and `/ (root)`, then click **Save**.
5. Copy your live URL (e.g. `https://yourusername.github.io/framx/`), put it in `data/config.json` → `websiteUrl`, and download your final print-ready QR code from `qr.html`.

## Local Preview
Because browsers block `fetch()` of JSON files on `file://`, preview locally using a quick HTTP server:
```powershell
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.
