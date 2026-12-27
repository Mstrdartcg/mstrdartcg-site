# MstrDar TCG website: setup guide

**How it works:** Every 4 hours, GitHub (free) runs a small program. It uses eBay's official API to get your active listings: titles, photos, descriptions and prices. It then rebuilds your website, which shows each price 15% below eBay. Cloudflare hosts the site for free, and a spare copy stays on GitHub Pages.

**Cost:** hosting is $0. A `.com` domain is about $10–12 per year.

**Time:** about 1 hour total. Most of that is waiting for eBay and the domain to activate.

---

## Step 1: Get eBay API keys (free)

1. Go to **developer.ebay.com** and click **Register**. Sign in with your normal eBay account.
2. Approval usually takes up to 1 business day. You'll get an email.
3. After approval, go to **Hi [name] → Application Keysets**. Enter an app name, such as `mstrdartcg-site`, and click **Create a keyset** under **Production**. Don't use Sandbox.
4. eBay will ask about **Marketplace Account Deletion notifications**. Click through and choose the **exemption** ("I do not persist eBay user data"). The website only stores your own listings, not any buyer's data. The keyset won't activate until you answer this.
5. Copy these two values somewhere safe:
   - **App ID (Client ID)**
   - **Cert ID (Client Secret)**: treat this like a password.

## Step 2: Create a GitHub account and upload the site

1. Sign up at **github.com**. Pick your username carefully, because it shows up in your temporary web address.
2. Click **+ → New repository**.
   - Name: `mstrdartcg-site`
   - Visibility: **Public**. Free hosting requires a public repository. Your API keys stay hidden (see Step 3).
   - Click **Create repository**.
3. On the new repository page, click **uploading an existing file**.
4. Open the `mstrdartcg-site` folder on your computer. Drag **everything inside it** into the browser:
   - the `.github` folder
   - the `scripts` folder
   - the `site` folder
   - `SETUP-GUIDE.md`

   Then click **Commit changes**.
   > If the `.github` folder doesn't upload, do this instead: click **Add file → Create new file**. Type `.github/workflows/update-site.yml` as the name, paste in the contents of that file, and commit.

## Step 3: Add your eBay keys as secrets

In your repository, go to **Settings → Secrets and variables → Actions → New repository secret**. Add two secrets:

| Name | Value |
|---|---|
| `EBAY_CLIENT_ID` | your App ID |
| `EBAY_CLIENT_SECRET` | your Cert ID |

Secrets are encrypted. Nobody can see them, including visitors to your public repository.

## Step 4: Turn on the website

1. Go to **Settings → Pages**. Under **Source**, choose **GitHub Actions**.
2. Go to **Settings → Actions → General**. Under **Workflow permissions**, choose **Read and write permissions** and click **Save**.
3. Open the **Actions** tab. If asked, click **I understand… enable workflows**.
4. Click **Update listings and publish site**, then **Run workflow**.
5. After about 1–2 minutes you'll get a green check. Your site is live at:
   **`https://YOUR-GITHUB-USERNAME.github.io/mstrdartcg-site/`**

Your real eBay listings should appear in place of the sample cards. If the run shows a red ❌, click it and copy the error message so I can help.

## Step 5: Buy and connect a domain name

1. Buy a domain from **Cloudflare Registrar**, **Porkbun** or **Namecheap**. Examples: `mstrdartcg.com` or `mstrdartcg.shop`. Skip the add-ons they offer, such as hosting, email and "SSL". You don't need them.
2. In the registrar's **DNS settings**, delete any default "parking" records. Then add:

   | Type | Name / Host | Value |
   |---|---|---|
   | A | @ | 185.199.108.153 |
   | A | @ | 185.199.109.153 |
   | A | @ | 185.199.110.153 |
   | A | @ | 185.199.111.153 |
   | CNAME | www | YOUR-GITHUB-USERNAME.github.io |

   *(On Cloudflare, set each record to "DNS only", the grey cloud.)*
3. In GitHub, go to **Settings → Pages → Custom domain**. Enter `www.yourdomain.com` and click **Save**.
4. DNS can take from a few minutes to a few hours. Once the check passes, tick **Enforce HTTPS**.
5. Put the link in your Instagram bio. 🎉

## Changing things later

- **Discount, site name, tagline, contact method:** edit `site/config.js` on GitHub (click the file, then the ✏️ pencil, then **Commit**). The site updates in about a minute.
- **Refresh listings right away:** go to **Actions → Update listings and publish site → Run workflow**.

---

## ⚠️ Read before you launch

1. **Don't advertise the website on eBay.** eBay's policy forbids offering to sell outside eBay. That means no website link or "cheaper on my site" in eBay listings, eBay messages or packages from eBay orders. Promote the site through Instagram and other channels.
2. **Review eBay's API License Agreement.** It's on developer.ebay.com. Using eBay's data to run a cheaper competing storefront may conflict with its terms. Read it before you rely on this long-term.
3. **Avoid double-selling.** Each item is still listed on eBay. When something sells through the website, **end the eBay listing immediately**. When something sells on eBay, it disappears from the website at the next sync, which is at most 4 hours later.
4. **Payments, shipping and tax.** Right now the "Buy" button opens an Instagram DM, and you arrange payment yourself. PayPal "Goods & Services" invoices are a good choice because they protect both sides. On eBay sales, eBay collects sales tax for you. On direct sales it doesn't, so check your state's rules.
