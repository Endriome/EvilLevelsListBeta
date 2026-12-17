# Evil Levels List

## Deploy
1. Push this folder (`server.js`, `package.json`, `public/`) to a GitHub repo.
2. On Render: New > Web Service > pick the repo.
   - Build command: `npm install`
   - Start command: `npm start`
3. Open the site and **register the username `hcv` first**. That account becomes the List Owner.

## Keeping data
Everything is saved to `data/db.json`. Render's free tier wipes files on redeploy and when the service restarts, so to keep your list:
- Add a Persistent Disk (paid plan) mounted at `/var/data`, then set the environment variable `DATA_DIR=/var/data`.
