# VIZORA

VIZORA is a static storefront for personalised acrylic decor. It is built with plain HTML, CSS, and JavaScript, with product images and a short hero video stored in the project.

## Pages

- `index.html` — homepage
- `shop.html` — product catalogue
- `product.html` — product details
- `about.html` — studio story
- `contact.html` — contact details
- `cart.html` — cart and checkout information

## Project files

- `css/` — shared styles
- `js/` — product data and storefront interactions
- `images/` — product photos, illustrations, and icons
- `videos/` — homepage hero video
- `reviews.json` — customer reviews data (starts empty)

## Checkout order records

Checkout verifies the customer's Gmail address using a one-time email code, collects delivery details and payment preference, then prepares the order in WhatsApp. Cloudflare Pages Functions save the verified order in D1. Follow [`CLOUDFLARE_ORDER_SETUP.md`](CLOUDFLARE_ORDER_SETUP.md) to configure free Resend delivery, apply the D1 migration, and set Cloudflare secrets.

## Preview locally

Run a local web server from this folder, for example with Python:

```powershell
python -m http.server 8000
```

Then open <http://localhost:8000> in a browser. Stop the server with `Ctrl+C` in the terminal.
