# مستندات درگاه پرداخت زیبال (Zibal IPG v1)

مرجع رسمی: https://help.zibal.ir/IPG/API/

> نکته مهم واحد پول: مبالغ در زیبال بر حسب **ریال** ارسال می‌شوند (`amount_rial = amount_toman * 10`). در دیتابیس گیم‌رک (`subscription_payment_orders.amount_toman`) مبالغ بر حسب **تومان** ذخیره می‌شوند.

## محیط تست (Sandbox)

- مقدار `merchant` برای تست بدون کلید واقعی: `"zibal"`
- آدرس‌های پایه در محیط عملیاتی و تست یکی هستند: `https://gateway.zibal.ir`

---

## جریان پرداخت (۳ مرحله)

### ۱. ایجاد درخواست پرداخت (`POST /v1/request`)

**آدرس:** `https://gateway.zibal.ir/v1/request`

**بدنه درخواست (JSON):**

| فیلد | نوع | اجباری | توضیح |
|---|---|---|---|
| `merchant` | string | بله | شناسه درگاه (در حالت تست: `"zibal"`) |
| `amount` | integer | بله | مبلغ پرداختی بر حسب **ریال** |
| `callbackUrl` | string | بله | آدرس بازگشت کاربر پس از پرداخت |
| `description` | string | خیر | توضیحات تراکنش |
| `orderId` | string | خیر | شناسه سفارش داخلی (مثلاً `order_id`) |
| `mobile` | string | خیر | شماره موبایل پرداخت‌کننده |

**نمونه پاسخ موفق:**

```json
{
  "trackId": 15966442233311,
  "result": 100,
  "message": "success"
}
```

> `trackId` معادل ستون `authority` در جدول `subscription_payment_orders` است.

---

### ۲. انتقال کاربر به صفحه پرداخت (`GET /start/{trackId}`)

**آدرس انتقال (Redirect):**

```text
https://gateway.zibal.ir/start/{trackId}
```

پس از اتمام یا لغو پرداخت، زیبال کاربر را به `callbackUrl` با پارامترهای Query زیر برمی‌گرداند:

| پارامتر | توضیح |
|---|---|
| `trackId` | شناسه تراکنش |
| `success` | `1` در صورت موفقیت، `0` در صورت ناموفق/لغو |
| `status` | کد وضعیت تراکنش |
| `orderId` | شناسه سفارش ارسال‌شده در مرحله ۱ |

---

### ۳. تأیید نهایی تراکنش (`POST /v1/verify`)

> فقط وقتی `success == 1` است باید از سمت سرور `verify` صدا زده شود تا تراکنش نهایی و تسویه‌شدنی باشد. در صورت عدم فراخوانی `verify`، مبلغ به حساب پرداخت‌کننده برگشت می‌خورد.

**آدرس:** `https://gateway.zibal.ir/v1/verify`

**بدنه درخواست (JSON):**

```json
{
  "merchant": "zibal",
  "trackId": 15966442233311
}
```

**نمونه پاسخ موفق:**

```json
{
  "paidAt": "2026-06-07T12:00:00.000Z",
  "amount": 12000000,
  "result": 100,
  "status": 1,
  "refNumber": 987654321,
  "description": "تمدید اشتراک حرفه‌ای (سه‌ماهه)",
  "cardNumber": "610433******1234",
  "orderId": "42",
  "message": "success"
}
```

> `refNumber` معادل ستون `ref_id` در جدول `subscription_payment_orders` و `reference_code` در جدول `subscription_payments` است.

---

## کدهای نتیجه (`result`)

| کد | معنی |
|---|---|
| `100` | موفق / با موفقیت انجام شد |
| `102` | `merchant` یافت نشد |
| `103` | `merchant` غیرفعال است |
| `104` | `merchant` نامعتبر است |
| `105` | مبلغ باید بیشتر از ۱٬۰۰۰ ریال باشد |
| `106` | `callbackUrl` نامعتبر است |
| `113` | مبلغ از سقف تراکنش بیشتر است |
| `201` | تراکنش قبلاً تأیید (`verify`) شده است |
| `202` | سفارش پرداخت نشده یا ناموفق بوده است |
| `203` | `trackId` نامعتبر است |

---

## نگاشت با ساختار فعلی گیم‌رک (`GameRack`)

| مفهوم در زیبال | معادل در پروژه گیم‌رک |
|---|---|
| `trackId` | `subscription_payment_orders.authority` |
| `refNumber` | `subscription_payment_orders.ref_id` و `subscription_payments.reference_code` |
| `amount` (ریال) | `subscription_payment_orders.amount_toman * 10` |
| `orderId` | `subscription_payment_orders.id` |
| `request` | `POST /api/store/billing/checkout` |
| `verify` | `POST /api/store/billing/verify` |

### متغیرهای محیطی پیشنهادی برای اتصال واقعی

```env
ZIBAL_MERCHANT=zibal
ZIBAL_CALLBACK_URL=https://gamerack.ir/store/admin/billing/pay
```
