HOW UPDATES GO LIVE (since Dec 6, 2026)
The site deploys automatically from GitHub: github.com/michaellozadalongog/hawaii-deals-board (branch main).
Any change pushed to main is live on hawaiidealsboard.com in about a minute. No more dragging zip files into Netlify.

HAWAII DEALS BOARD: SETUP

To update the live site: drag this folder onto your Netlify site's Deploys page
(snazzy-entremet-928a82). Do this every time you edit index.html.

------------------------------------------------------------
1) TURN ON VIEW COUNTING (Google Analytics 4, free, ~10 min)
------------------------------------------------------------
a. Go to analytics.google.com > Admin > Create > Property. Name it "Hawaii Deals Board".
b. Choose Web, then enter your Netlify URL. Copy the Measurement ID (G-XXXXXXXXXX).
c. Open index.html, search for  const GA_ID=""  and paste it:  const GA_ID="G-XXXXXXXXXX";
d. Save and redeploy.
e. In GA4: Admin > Custom definitions > Create custom dimension.
   Make 3 of them, all with Scope = Event:
     Dimension name "Deal name"      Event parameter: deal_name
     Dimension name "Deal category"  Event parameter: deal_category
     Dimension name "Sponsored"      Event parameter: deal_sponsored
   They only collect data from the day you create them, so do this right away.

WHAT GETS COUNTED
  deal_impression = a deal card was at least half on screen for 1 second.
                    Counted once per visitor per deal per visit.
  deal_click      = someone tapped "See deal".
  deal_share      = someone tapped the copy button.

SEE A BUSINESS'S NUMBERS
  GA4 > Explore > Free form.
  Dimensions: add "Deal name" and "Event name". Metric: "Event count".
  Rows: Deal name. Columns: Event name. Set the date range to last month.
  You now have views (deal_impression) and clicks (deal_click) for every deal.
  Data shows up 24 to 48 hours after it happens.

BILLING
  Bill = views / 1,000 x rate.   Example: 8,400 views on Featured ($12) = $100.80
  Screenshot or export the Explore table and send it with the invoice.

------------------------------------------------------------
1b) WOD SOCIALS
------------------------------------------------------------
Search index.html for  const SOCIALS=  and paste West Oahu Digital's profile links.
They show up as buttons in the footer. Empty ones stay hidden.
If you move the site to a new web address, also search for
hawaiidealsboard.com and replace it (it's the link-preview image address).

------------------------------------------------------------
2) YOUR PRICES
------------------------------------------------------------
In index.html, search for  const RATES=  and change the numbers or names.
They update the pricing box and the signup form automatically.

------------------------------------------------------------
3) MAKE A PAID DEAL "FEATURED"
------------------------------------------------------------
Find the deal's line (starts with  {c:"Food",t:"...  ) and add  feat:1,  at the front:
   {feat:1,c:"Food",t:"Kono's kamaʻāina discount", ...
It moves to the top of every list and gets a "Sponsored" tag.

------------------------------------------------------------
4) FORMS (business signups + weekly deals drop)
------------------------------------------------------------
Netlify > Forms shows two forms:
  "business-listing" = businesses that want to advertise
  "deals-drop"       = people signing up for the weekly deals message
Set an email notification for both under Forms > Form notifications.
Export "deals-drop" as CSV any time to get your list.
Texting the list: your Twilio number needs A2P 10DLC registration first.
Until then, send the weekly drop by email only.

------------------------------------------------------------
5) AFFILIATE / REFERRAL LINKS
------------------------------------------------------------
Search index.html for "YOUR AFFILIATE" and paste your links between the quotes.

------------------------------------------------------------
6) ADD OR UPDATE DEALS (database since Dec 23, 2026)
------------------------------------------------------------
Deals live in a Postgres database on Netlify (tables: deals, categories, applied_changes), not in index.html.
Add a batch to the end of the list in deal-changes.json and push. The deploy puts it in the database, then builds the pages.

  {"id":"2026-12-24-daily",
   "add":[{"category":"Food","title":"Name of the deal","price":"20% off","details":"Plain sentences with the conditions.",
           "location":"Kapolei · Oʻahu","ends_on":"2027-01-31","source_url":"https://..."}],
   "update":[{"slug":"tamuras-energy-drink-specials","ends_on":"2027-01-15"}],
   "remove":["some-deal-slug"]}

- Every batch needs its own new "id". Each one is applied once. Never edit or delete old batches; add a new one.
- Optional: affiliate_url, promo_code, confirmed_on (dates like 2027-01-31), featured, local_fave, flip (true or false).
- "slug" is the end of the deal's web address. It stays the same even if you change the title.
- Find a deal:          node deals.mjs find zippys
- Test before pushing:  node deals.mjs check
- See what's live:      hawaiidealsboard.com/build-info.json ("source" should say "database")
- New table or column = a new file in netlify/database/migrations. Never edit one that already deployed.
- Older notes in this file say to add  feat:1, flip:1, aff: or ok:  to a deal line. Those are now
  featured, flip, affiliate_url and confirmed_on, set with "update" in deal-changes.json.


KAI DEALS CHAT (added Dec 8, 2026)
- Chat bubble "Ask Kai" on the home page. Code: bottom of index.html + netlify/functions/chat.mjs (served at /api/chat).
- Without an API key, Kai still works: it searches the deals on the page and shows the best matches (free).
- To turn on AI answers: create an API key at console.anthropic.com, then in Netlify go to
  Site configuration > Environment variables > Add a variable: ANTHROPIC_API_KEY = (your key). Then trigger a redeploy.
  Set a monthly spend limit in the Anthropic console.
- Optional: CHAT_MODEL variable to change the model (default claude-haiku-5-5).
- Limits per person: 8 questions a minute and 60 AI answers a day (change the daily one with a CHAT_MAX_PER_DAY
  variable). Past that, Kai still answers with the free deal search.
- Kai only recommends deals that are on the board (the page sends it the top 12 matches).

PRICE WATCH (added Dec 9, 2026)
- Page: /watch.html (button "Price Watch" on the home page).
- Shoppers enter an item, their target price and island. Max 3 active watches per shopper, each lasts 30 days.
- netlify/functions/watch.mjs = API at /api/watch. netlify/functions/watch-cron.mjs runs every 6 hours and
  starts netlify/functions/watch-check-background.mjs, which asks Claude (with web search) for current prices.
- Data is stored in Netlify Blobs (store "price-watch"). Uses the same ANTHROPIC_API_KEY as Kai.
- Cost cap: WATCH_MAX_ACTIVE env var (default 10 active watches site-wide). Each check is roughly 2-5 cents.
- Web search must be allowed for your Anthropic org (Claude Console > Settings > Privacy / Web search).

FLIP-WORTHY TAG (added Dec 23, 2026)
- Add  flip:1,  at the front of a deal line to tag it "⇄ Flip-worthy" (an item people could resell for more:
  BOGO shoes, 40–50% off goods, lucky bags). Shoppers can tap the "⇄ Flip-worthy" toggle to see only those.
- Don't tag food, hotel/kamaʻāina rates, memberships, flights or small (10–15%) discounts.

TIKTOK SHOP DEALS + PER-DEAL AFFILIATE LINKS (added Dec 23, 2026)
- Category "TikTok Shop" is ready. Its tile shows up once the first TikTok Shop deal is added.
- Any deal can carry its own affiliate link: add  aff:"https://..."  to the line. The "See deal" button then uses
  that link, the card shows "Partner link", and the commission note appears in the footer.
  Example:
  {c:"TikTok Shop",t:"Product name flash deal",p:"$12.99 (reg. $29.99)",d:"What it is. Ships to Hawaiʻi.",w:"Online · TikTok Shop",end:"2027-01-05",u:"https://www.tiktok.com/...",aff:"https://vt.tiktok.com/YOURLINK/"},
- Only add products that ship to Hawaiʻi, and set end for flash sales.

AMAZON ASSOCIATES LINKS (added Dec 23, 2026)
- Store ID: hawaiidealsb-20. Any amazon.com product link + ?tag=hawaiidealsb-20 is an affiliate link.
- Per product: add  aff:"https://amzn.to/XXXX"  (your SiteStripe link) to the deal line, category "Shopping" (or what fits),
  w:"Online · Amazon". Brand-wide: paste your tagged link into AFF "Amazon".
- The footer automatically shows "As an Amazon Associate, we earn from qualifying purchases." when an Amazon link is live.
- Amazon's rules: don't type Amazon prices on the card (they change and Amazon doesn't allow static prices).
  Use p:"Deal on Amazon" or "Lightning deal" instead. Don't put Amazon affiliate links in the weekly email/text drop.
- Check it ships to Hawaiʻi (many Prime items don't ship free here).

ONE PAGE PER DEAL (added Dec 23, 2026)
- Every deal now gets its own page, like hawaiidealsboard.com/deals/tsurutontan-kamaaina-lunch/
- It's automatic: keep adding deals (section 6). On each deploy Netlify runs build.mjs, which makes
  the deal pages, the /deals/ list, sitemap.xml and robots.txt.
- The page address comes from the deal's first title and never changes after that.
- Expired deals say "This deal has ended" and are hidden from Google.
- If a deal has a mistake the database won't accept, the deploy fails and the old site stays up. The error is in Netlify > Deploys.
- Don't drag the folder into Netlify anymore. Push to GitHub so the build runs.

USED SEARCH: FACEBOOK MARKETPLACE, CRAIGSLIST, EBAY (added Dec 25, 2026)
- Section "Find it used in Hawaii" on the home page. Shoppers type an item, pick an island and price, and open live results.
- Links only. Don't copy listings, photos or prices from these sites onto the board. Craigslist sues over it, and they sell fast.
- Popular searches: change the CHIPS list in index.html.
- To earn from eBay links: join partnernetwork.ebay.com, then paste your 10-digit campaign ID into  const EBAY_CAMPAIGN=""
- Google Analytics event: used_search_click (which site and island, not what they typed).

KAI FINDS ANYTHING (added Dec 25, 2026)
- Kai checks the board first. If a request is vague it asks one quick question with buttons to tap (at most two questions).
- Then it shows live search buttons: used = Facebook, Craigslist, eBay; new = Amazon (your tag), nearby stores, Price Watch;
  places and services = Google Maps. Kai can't see those listings, so it never says something is available there.
- It remembers the last 4 things a shopper looked for, saved only in their own browser ("Forget these" clears it).
- What Kai says and won't search for is in the "system" text in netlify/functions/chat.mjs.
- Google Analytics event: kai_find_click (which site, not what they typed).
