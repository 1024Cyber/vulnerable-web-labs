# Coupon/Discount Abuse — Hard

**Category:** 08-business-logic
**Flag:** `FLAG{coupon_abuse_hard_ok}` (returned once WELCOME10 has been successfully redeemed more than once, across any carts)

## Objective

Case-insensitive matching, genuinely tracked per cart — reusing the
same cart is closed. The coupon is supposed to be one-per-customer.
Check what it's actually scoped to.

## Run

```bash
./run.sh   # port 16103
```

## Curl

```bash
curl -s -X POST http://localhost:16103/api/apply-coupon -H 'Content-Type: application/json' -d '{"code":"WELCOME10"}'
curl -s -X POST http://localhost:16103/api/cart/new
curl -s -X POST http://localhost:16103/api/apply-coupon -H 'Content-Type: application/json' -d '{"code":"WELCOME10"}'
```

## The Bug

```js
const cart = carts[currentCartId];
if (cart.usedCodes.includes(code)) return res.status(400)...;   // 🚨 scoped to the CART, not the customer
```

"One WELCOME10 per customer" was implemented as "one WELCOME10 per
cart" — and carts are free to create. A business rule meant to limit a
*person* was accidentally scoped to a disposable session object
instead.
