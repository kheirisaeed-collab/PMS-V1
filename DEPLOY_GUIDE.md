# راهنمای کامل نصب و راه‌اندازی سامانه مدیریت جرقه روی سرور (بدون داکر)

این راهنما تمام پیش‌نیازها، ابزارها و مراحل قدم‌به‌قدم را برای استقرار مستقیم **سامانه مدیریت جرقه** روی سرور لینوکس (اوبونتو ۲۲.۰۴ / ۲۴.۰۴ یا دبیان ۱۲) **بدون نیاز به Docker** توضیح می‌دهد.

---

## ۱. حداقل مشخصات و پیش‌نیازهای سرور

| مورد | حداقل پیشنهادی |
|---|---|
| سیستم‌عامل | Ubuntu 22.04 LTS / 24.04 LTS یا Debian 12 |
| رم (RAM) | ۱ گیگابایت (پیشنهادی: ۲ گیگابایت) |
| پردازنده (CPU) | ۱ هسته |
| فضای دیسک | ۱۰ گیگابایت |
| نرم‌افزارهای مورد نیاز | Node.js نسخه 20 LTS، npm، PM2، Nginx و Certbot (برای HTTPS) |
| پورت‌های باز در فایروال | `22` (SSH)، `80` (HTTP)، `443` (HTTPS) |

> **نکته مهم درباره ذخیره‌سازی اطلاعات:**
> سامانه مدیریت جرقه بدون نیاز به نصب دیتابیس جداگانه یا داکر، تمام اطلاعات حساب‌های کاربری (با رمزهای هش‌شده ایمن)، کارکنان، وظایف، فاکتورها، پیگیری‌ها و تاریخچه تغییرات را به صورت خودکار و پایدار در پوشه `data/jaraqeh-store.json` (با مجوز محدود `600`) ذخیره می‌کند و پس از ری‌استارت سرور نیز حفظ می‌شود. علاوه بر آن، در صورت استفاده از ورود گوگل، همگام‌سازی ابری نیز فعال است.

---

## ۲. نصب پیش‌نیازها روی سرور اوبونتو

به سرور خود از طریق SSH متصل شوید و دستورات زیر را به ترتیب اجرا کنید:

### ۲.۱. به‌روزرسانی سیستم و نصب ابزارهای پایه
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git nginx ufw
```

### ۲.۲. نصب Node.js نسخه 20 LTS
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # باید v20.x.x یا بالاتر نمایش دهد
npm -v
```

### ۲.۳. نصب PM2 برای اجرای دائمی سامانه در پس‌زمینه
```bash
sudo npm install -g pm2
```

---

## ۳. انتقال فایل‌های پروژه به سرور

پوشه پروژه را ایجاد کرده و فایل‌های سامانه را در مسیر `/var/www/jaraqeh` قرار دهید (از طریق `git clone` یا ابزارهایی مثل `scp` / `FileZilla`):

```bash
sudo mkdir -p /var/www/jaraqeh
sudo chown -R $USER:$USER /var/www/jaraqeh
cd /var/www/jaraqeh

# اگر پروژه روی گیت قرار دارد:
# git clone <آدرس-مخزن-پروژه> .
```

---

## ۴. تنظیم فایل متغیرهای محیطی (`.env`)

فایل نمونه را کپی کرده و مقادیر اختصاصی سرور خود را وارد کنید:

```bash
cp .env.example .env
```

ابتدا یک کلید تصادفی امن برای امضای نشست‌های کاربری بسازید:

```bash
openssl rand -hex 32
```

سپس فایل `.env` را باز کنید (`nano .env`) و مقادیر را تنظیم نمایید:

```env
NODE_ENV="production"
PORT="3000"
APP_URL="https://jaraqeh.your-domain.ir"

# کلید تولیدشده با دستور openssl rand -hex 32 را اینجا قرار دهید
SESSION_SECRET="کلید_تصادفی_۶۴_کاراکتری_اینجا"

# رمز عبور حساب مدیر کل (نام کاربری: admin) — حداقل ۸ کاراکتر قوی
# اگر خالی بگذارید، در اولین ورود از دکمه «راه‌اندازی اولیه» در صفحه لاگین قابل تنظیم است
ADMIN_PASSCODE="یک_رمز_عبور_قوی_و_اختصاصی"

# مسیر ذخیره پایدار داده‌ها روی سرور
DATA_DIR="./data"

# توکن ربات تلگرام جهت اعلان‌ها (اختیاری)
TELEGRAM_BOT_TOKEN=""
```

مجوز فایل `.env` را محدود کنید تا فقط کاربر اجراکننده به آن دسترسی داشته باشد:

```bash
chmod 600 .env
```

---

## ۵. نصب وابستگی‌ها، ساخت پروژه و اجرا (روش سریع یک‌دستوری)

می‌توانید از اسکریپت آماده بدون داکر پروژه استفاده کنید:

```bash
bash scripts/deploy.sh
```

یا مراحل را به صورت دستی اجرا نمایید:

```bash
# ۱. نصب کتابخانه‌ها
npm install

# ۲. ساخت نسخه نهایی (تولید پوشه dist)
npm run build

# ۳. اجرا با PM2 در حالت Production
NODE_ENV=production pm2 start npm --name "jaraqeh" -- run start:prod

# ۴. ذخیره وضعیت PM2 برای اجرای خودکار پس از ری‌استارت سرور
pm2 save
pm2 startup
# دستوری که pm2 startup چاپ می‌کند را کپی و اجرا کنید.
```

### بررسی سلامت سرویس روی سرور
```bash
curl http://127.0.0.1:3000/api/health
```
خروجی باید شامل `"ok": true` و `"appName": "سامانه مدیریت جرقه"` باشد.

---

## ۶. جایگزین PM2: اجرا به عنوان سرویس سیستم‌عامل (`systemd`)

اگر ترجیح می‌دهید به جای PM2 از `systemd` خود لینوکس استفاده کنید، فایل زیر را بسازید:

```bash
sudo nano /etc/systemd/system/jaraqeh.service
```

محتوای فایل (مقدار `ubuntu` را با نام کاربری لینوکس خود جایگزین کنید):

```ini
[Unit]
Description=Jaraqeh Enterprise Management System
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/var/www/jaraqeh
EnvironmentFile=/var/www/jaraqeh/.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run start:prod
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

فعال‌سازی و اجرای سرویس:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now jaraqeh
sudo systemctl status jaraqeh
```

---

## ۷. تنظیم Nginx، اتصال دامنه و فعال‌سازی HTTPS (SSL رایگان)

### ۷.۱. ساخت کانفیگ Nginx
```bash
sudo nano /etc/nginx/sites-available/jaraqeh
```

محتوای زیر را قرار دهید (`jaraqeh.your-domain.ir` را با دامنه یا IP سرور جایگزین کنید):

```nginx
server {
    listen 80;
    server_name jaraqeh.your-domain.ir;

    client_max_body_size 25M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

فعال‌سازی سایت و ری‌لود Nginx:

```bash
sudo ln -s /etc/nginx/sites-available/jaraqeh /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

### ۷.۲. تنظیم فایروال (UFW)
```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

### ۷.۳. دریافت گواهی SSL رایگان (HTTPS) با Certbot
پس از تنظیم رکورد A دامنه به IP سرور:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d jaraqeh.your-domain.ir
```

---

## ۸. نخستین ورود و تعریف کاربران

1. آدرس `https://jaraqeh.your-domain.ir` را در مرورگر باز کنید.
2. با نام کاربری `admin` و رمز عبوری که در `ADMIN_PASSCODE` قرار داده‌اید وارد شوید (یا اگر `ADMIN_PASSCODE` را خالی گذاشته‌اید، از دکمه «راه‌اندازی اولیه» در صفحه ورود برای تعیین رمز عبور مدیر کل استفاده کنید).
3. پس از ورود، از منوی **پروژه‌ها، قراردادها و پرسنل ← تب کارکنان و کاربری‌ها** برای هر کارمند، نام کاربری، رمز عبور، نقش، سطح ارجاع و دسترسی‌های اختصاصی تعریف کنید.
4. *(اختیاری — برای ورود با گوگل)*: اگر مایلید دکمه «ورود با گوگل» روی دامنه جدید نیز فعال باشد، در کنسول Firebase به مسیر **Authentication → Settings → Authorized domains** بروید و دامنه سرور خود را اضافه کنید. ورود با نام کاربری و رمز عبور بدون این مرحله نیز کاملاً مستقل کار می‌کند.

---

## ۹. بکاپ‌گیری و به‌روزرسانی‌های بعدی

### بکاپ‌گیری منظم از داده‌ها
تمامی داده‌ها و حساب‌های کاربری در فایل `data/jaraqeh-store.json` نگهداری می‌شوند. برای بکاپ‌گیری خودکار روزانه (مثلاً ساعت ۳ بامداد):

```bash
mkdir -p /var/backups/jaraqeh
crontab -e
```
خط زیر را اضافه کنید:
```cron
0 3 * * * cp /var/www/jaraqeh/data/jaraqeh-store.json /var/backups/jaraqeh/jaraqeh-$(date +\%F).json
```

### به‌روزرسانی نسخه جدید پروژه
```bash
cd /var/www/jaraqeh
git pull
bash scripts/deploy.sh
```

---

## ۱۰. دستورات کاربردی مدیریت و عیب‌یابی

- مشاهده وضعیت سرویس: `pm2 status`
- مشاهده لاگ‌های زنده سرور: `pm2 logs jaraqeh --lines 100`
- ری‌استارت سرویس پس از ویرایش `.env`: `NODE_ENV=production pm2 restart jaraqeh --update-env`
- بررسی سلامت Nginx: `sudo nginx -t && sudo systemctl status nginx`
- بررسی اشغال بودن پورت ۳۰۰۰: `sudo ss -tulpn | grep 3000`

---

## ۱۱. بخش اختیاری: اجرای نسخه مرجع Django + PostgreSQL (بدون داکر)

در صورت تمایل به راه‌اندازی بک‌اند جداگانه با مدل‌های آماده `django_reference/models.py` روی سرور بدون داکر:

```bash
# ۱. نصب Python 3 و PostgreSQL 16
sudo apt install -y python3 python3-venv python3-pip postgresql postgresql-contrib libpq-dev

# ۲. ایجاد دیتابیس و کاربر PostgreSQL
sudo -u postgres psql -c "CREATE DATABASE jaraqeh_db;"
sudo -u postgres psql -c "CREATE USER jaraqeh_user WITH PASSWORD 'رمز_قوی_دیتابیس';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE jaraqeh_db TO jaraqeh_user;"

# ۳. ساخت محیط مجازی پایتون و نصب پیش‌نیازها
cd /var/www/jaraqeh/django_reference
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```
سپس مدل‌های فایل `django_reference/models.py` را در اپلیکیشن جنگوی خود قرار داده، دستورهای `python manage.py makemigrations` و `python manage.py migrate` را اجرا کنید و سرویس را با `gunicorn` پشت Nginx اجرا نمایید.
