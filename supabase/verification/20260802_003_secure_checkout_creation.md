# Secure checkout creation contract

## API request shape

POST /api/orders

```json
{
  "requestId": "00000000-0000-0000-0000-000000000000",
  "customer": {
    "name": "Example Customer",
    "email": "customer@example.com",
    "phone": "0821234567",
    "deliveryMethod": "email"
  },
  "customerNote": "Optional note",
  "items": [
    {
      "bookId": "00000000-0000-0000-0000-000000000000",
      "quantity": 1
    }
  ]
}
```

## Success response

The route returns a JSON payload with:

- orderReference
- totalCents
- paymentStatus
- fulfilmentStatus
- createdAt

## Server-side pricing rule

The server uses the existing books table as the single source of truth for titles, authors, and prices. The API never accepts client-supplied price, line total, or order total values.

## Idempotency rule

The same requestId creates at most one order. Repeating the request with the same requestId returns the original order result without creating a duplicate order.

## Migration status

The SQL migration file exists in supabase/migrations/20260802_003_secure_checkout_creation.sql, but it has not yet been applied to any Supabase environment during this repository task.

## Required environment variables

- NEXT_PUBLIC_SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY

## Safe manual test procedure

1. Prepare placeholder UUIDs and a placeholder customer payload.
2. Submit the request to the local Next.js route with a JSON body.
3. Confirm the API returns a success response without exposing secrets.
4. Repeat the same request with the same requestId and confirm the response remains successful and idempotent.
