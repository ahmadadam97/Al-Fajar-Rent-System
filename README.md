# Al Fajar rent management (demo)

Management system for the Al Fajar apartments: 14 floors, 42 units. A is 4 bedroom (KES 100,000), B is 3 bedroom (KES 80,000), C is 2 bedroom (KES 60,000).

**Start:** double-click `start.bat`, or run `node server.js` and open http://localhost:4000. Needs Node.js, nothing else.

All tenants, payments and jobs are dummy data kept in the browser. "Reset demo data" in the sidebar restores them. M-Pesa and automatic WhatsApp sending are simulated. "Open in WhatsApp" opens the real app with the message ready.

Change the Paybill, office phone and your own number on the Settings page. Rents are in `KR.TYPES` in `public/js/core.js`; one unit's rent can be changed on the Building page.
