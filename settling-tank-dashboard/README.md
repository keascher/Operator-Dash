# Settling Tank Operator Dashboard

A simple React/Vite app for tracking settling tank timing, transfer due time, pit prep time, tank quality, and next operator action.

## Run locally

```bash
npm install
npm run dev
```

## Deploy to Vercel

1. Upload this folder to a GitHub repository.
2. Go to Vercel and import the repository.
3. Use the default Vite settings.
4. Click Deploy.

## Important note

This version saves data in the browser using localStorage. That means each device has its own saved data. For shared live data across multiple operators/devices, connect the app to Google Sheets or another database in the next version.
