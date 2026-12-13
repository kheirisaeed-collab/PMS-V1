#!/usr/bin/env bash
# ==============================================================================
# اسکریپت نصب و به‌روزرسانی ساده سامانه مدیریت جرقه (بدون داکر)
# اجرا روی سرور اوبونتو/دبیان: bash scripts/deploy.sh
# ==============================================================================
set -euo pipefail

APP_NAME="jaraqeh"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

echo "==> بررسی پیش‌نیازها (Node.js و npm)..."
if ! command -v node >/dev/null 2>&1; then
  echo "خطا: Node.js نصب نیست. لطفاً ابتدا Node.js نسخه 20 یا بالاتر نصب کنید (مطابق DEPLOY_GUIDE.md)."
  exit 1
fi

NODE_MAJOR=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "خطا: نسخه Node.js فعلی ($(node -v)) قدیمی است. حداقل نسخه 20 LTS مورد نیاز است."
  exit 1
fi

if [ ! -f ".env" ]; then
  echo "==> فایل .env یافت نشد؛ در حال ایجاد از روی .env.example..."
  cp .env.example .env
  RAND_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=\"${RAND_SECRET}\"|" .env
  echo "توجه: فایل .env ایجاد شد و کلید SESSION_SECRET به صورت خودکار تولید گردید."
  echo "در صورت نیاز، مقادیر APP_URL، PORT و ADMIN_PASSCODE را در .env ویرایش کنید."
fi

mkdir -p data
chmod 700 data

echo "==> نصب وابستگی‌های پروژه..."
npm install

echo "==> ساخت نسخه نهایی فرانت‌اند (Production Build)..."
npm run build

if command -v pm2 >/dev/null 2>&1; then
  echo "==> راه‌اندازی یا بازراه‌اندازی سرویس در PM2..."
  if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
    NODE_ENV=production pm2 restart "$APP_NAME" --update-env
  else
    NODE_ENV=production pm2 start npm --name "$APP_NAME" -- run start:prod
  fi
  pm2 save
  echo "==> سامانه مدیریت جرقه با موفقیت روی PM2 فعال شد."
  pm2 status "$APP_NAME"
else
  echo "==> ساخت با موفقیت انجام شد. برای اجرای دائمی PM2 نصب کنید یا با دستور زیر اجرا نمایید:"
  echo "    npm run start:prod"
fi
