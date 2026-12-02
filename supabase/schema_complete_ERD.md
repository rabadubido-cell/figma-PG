# P&G Beauty — Entity Relationship Diagram

**Source of truth:** [`schema/idempotent/schema_complete.sql`](schema/idempotent/schema_complete.sql) — the canonical schema that is live on Supabase (project `lvtlehesxweckggyemnm`). Fresh installs use [`schema/split/schema_fresh.sql`](schema/split/schema_fresh.sql); existing databases use [`schema/split/schema_upgrade.sql`](schema/split/schema_upgrade.sql).
**Diagram formats:** Mermaid (paste into GitHub preview / mermaid.live) and DBML (import into dbdiagram.io).

---

## 1. Identifier Convention

Every table has a **surrogate primary key named after the entity it identifies** (`product_id`, `brand_id`, `variant_id`, …), and every foreign key column carries the **same name** as the primary key it references.

| Draft notation | Implemented in Postgres | Table |
|---|---|---|
| `BRANDS.brands_ID` | `brands.brand_id` | BRANDS |
| `CATEGORIES.categories_ID` | `categories.category_id` | CATEGORIES |
| `PRODUCTS.products_ID` | `products.product_id` | PRODUCTS |
| `PRODUCT_VARIANTS.product_variants_ID` | `product_variants.variant_id` | PRODUCT_VARIANTS |
| `PROFILES.profiles_ID` | `profiles.user_id` | PROFILES |
| `SUPPLIERS.suppliers_ID` | `suppliers.supplier_id` | SUPPLIERS |
| `PURCHASE_ORDERS.purchase_orders_ID` | `purchase_orders.purchase_order_id` | PURCHASE_ORDERS |
| `ORDERS.orders_ID` | `orders.order_id` | ORDERS |
| `SUPPORT_INQUIRIES.support_inquiries_ID` | `support_inquiries.inquiry_id` | SUPPORT_INQUIRIES |

`cart_items` uses a surrogate `cart_item_id` because its identity includes a nullable `variant_id` — uniqueness is enforced by the expression index `(user_id, product_id, coalesce(variant_id, nil))` so two variants of one product can share a cart.

---

## 2. Mermaid Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "auth identity"

    BRANDS ||--o{ PRODUCTS : brand_id
    CATEGORIES ||--o{ PRODUCTS : category_id
    PRODUCTS ||--o{ PRODUCT_VARIANTS : product_id
    PRODUCT_VARIANTS ||--|| INVENTORY : variant_id

    SUPPLIERS ||--o{ BRANDS : supplier_id
    SUPPLIERS ||--o{ PURCHASE_ORDERS : supplier_id
    PROFILES ||--o{ PURCHASE_ORDERS : created_by
    PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_ITEMS : purchase_order_id
    PRODUCTS ||--o{ PURCHASE_ORDER_ITEMS : product_id
    PRODUCT_VARIANTS ||--o{ PURCHASE_ORDER_ITEMS : variant_id

    PROFILES ||--o{ ORDERS : user_id
    ORDERS ||--o{ ORDER_ITEMS : order_id
    PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : variant_id
    ORDERS ||--o{ PAYMENTS : order_id
    ORDERS ||--o{ INVENTORY_MOVEMENTS : order_id
    PURCHASE_ORDERS ||--o{ INVENTORY_MOVEMENTS : purchase_order_id
    PRODUCT_VARIANTS ||--o{ INVENTORY_MOVEMENTS : variant_id
    PROFILES ||--o{ INVENTORY_MOVEMENTS : created_by

    CATEGORIES ||--o{ RECOMMENDATION_RULES : target_category_id
    PROFILES ||--o{ RECOMMENDATIONS : user_id
    PRODUCTS ||--o{ RECOMMENDATIONS : product_id
    RECOMMENDATIONS ||--o{ CUSTOMER_PRODUCT_INTERACTIONS : recommendation_id
    PROFILES ||--o{ CUSTOMER_PRODUCT_INTERACTIONS : user_id
    PRODUCTS ||--o{ CUSTOMER_PRODUCT_INTERACTIONS : product_id

    PROFILES ||--o{ USER_ACTIVITY_LOG : actor_id
    PROFILES ||--o{ CART_ITEMS : user_id
    PRODUCTS ||--o{ CART_ITEMS : product_id
    PRODUCT_VARIANTS ||--o{ CART_ITEMS : variant_id
    PROFILES ||--o{ WISHLIST_ITEMS : user_id
    PRODUCTS ||--o{ WISHLIST_ITEMS : product_id
    PROFILES ||--o{ USER_ADDRESSES : user_id
    PROFILES ||--o{ USER_PAYMENT_METHODS : user_id

    PROFILES ||--o{ SUPPORT_INQUIRIES : user_id
    SUPPORT_INQUIRIES ||--o{ SUPPORT_RESPONSES : inquiry_id

    PRODUCTS ||--o{ PRODUCT_REVIEWS : product_id
    PROFILES ||--o{ PRODUCT_REVIEWS : user_id

    AUTH_USERS {
        uuid id PK
    }

    PROFILES {
        uuid user_id PK "FK auth.users.id"
        text first_name
        text last_name
        text role "customer|beauty_staff|beauty_admin|super_admin"
        jsonb skin_profile
        text email
        text phone
        text document_number "government ID / document"
        date birthday
        text account_status "Active|Inactive"
        timestamptz last_seen_at
        timestamptz created_at
    }

    BRANDS {
        uuid brand_id PK
        text name UK
        text description
        uuid supplier_id FK "owning supplier (required)"
        timestamptz created_at
    }

    CATEGORIES {
        uuid category_id PK
        text name UK
        text description
        text image
        timestamptz created_at
    }

    PRODUCTS {
        uuid product_id PK
        uuid brand_id FK
        uuid category_id FK
        text name
        text description
        numeric price
        numeric original_price
        numeric sale_price "discounted price when on sale"
        text discount_type "percentage|fixed"
        numeric discount_value
        timestamptz discount_start
        timestamptz discount_end
        text image
        text[] images
        text[] tags
        numeric rating
        int reviews
        text badge
        text status "Active|Draft|Archived"
        timestamptz created_at
    }

    PRODUCT_VARIANTS {
        uuid variant_id PK
        uuid product_id FK
        text size
        numeric additional_price
        numeric supplier_price "hidden cost = listing / 1.30"
        text sku UK
        text[] images "up to 5 photos per variant"
        date expiry_date
    }

    INVENTORY {
        uuid inventory_id PK
        uuid variant_id FK "one stock row per variant"
        int stock_quantity
        int reorder_level
        timestamptz updated_at
    }

    SUPPLIERS {
        uuid supplier_id PK
        text name
        text contact_name
        text contact_email
        text phone
        text address
        text status "Active|Inactive|Archived"
        timestamptz created_at
    }

    PURCHASE_ORDERS {
        uuid purchase_order_id PK
        uuid created_by FK
        uuid supplier_id FK
        text status "Pending|Approved|Shipped|Received|Cancelled"
        numeric total_cost
        date expected_delivery
        text payment_terms
        text notes
        timestamptz created_at
        text po_no UK
    }

    PURCHASE_ORDER_ITEMS {
        uuid purchase_order_item_id PK
        uuid purchase_order_id FK
        uuid product_id FK
        uuid variant_id FK
        int quantity
        numeric unit_cost
    }

    ORDERS {
        uuid order_id PK
        uuid user_id FK
        numeric total_amount
        numeric subtotal
        numeric shipping_fee
        numeric tax
        text status "Pending|Processing|Shipped|Delivered|Cancelled"
        text payment_status "Unpaid|Paid|Refunded"
        text stripe_payment_intent_id
        text payment_method
        text shipping_name
        text shipping_email
        text shipping_phone
        text shipping_address
        text shipping_city
        text shipping_zip
        text shipping_country
        timestamptz created_at
        text order_no UK
    }

    ORDER_ITEMS {
        uuid order_item_id PK
        uuid order_id FK
        uuid variant_id FK
        int quantity
        numeric price_at_purchase
    }

    PAYMENTS {
        uuid payment_id PK
        uuid order_id FK
        text provider
        text provider_reference
        text status
        numeric amount
        timestamptz created_at
    }

    INVENTORY_MOVEMENTS {
        uuid movement_id PK
        uuid variant_id FK
        text movement_type "Stock In|Stock Out"
        int quantity
        int stock_after "stock level after this movement"
        text user_document "document number of the user who made the movement"
        text reference
        text notes
        uuid created_by FK
        timestamptz created_at
        text movement_no UK
        uuid order_id FK "set null"
        uuid purchase_order_id FK "set null"
    }

    RECOMMENDATION_RULES {
        uuid rule_id PK
        text rule_name
        text[] trigger_skin_type
        uuid target_category_id FK
        numeric weight_modifier
        boolean is_active
    }

    RECOMMENDATIONS {
        uuid recommendation_id PK
        uuid user_id FK
        uuid product_id FK
        numeric score
        text reason
        timestamptz created_at
    }

    CUSTOMER_PRODUCT_INTERACTIONS {
        uuid interaction_id PK
        uuid user_id FK
        uuid product_id FK
        uuid recommendation_id FK "set null"
        text interaction_type "view|recommendation_shown|recommendation_clicked|cart|wishlist|purchase"
        timestamptz created_at
    }

    USER_ACTIVITY_LOG {
        bigint activity_id PK
        uuid actor_id FK "set null"
        text action
        jsonb details
        timestamptz created_at
    }

    CART_ITEMS {
        uuid cart_item_id PK
        uuid user_id FK
        uuid product_id FK
        uuid variant_id FK
        int quantity
        timestamptz updated_at
    }

    WISHLIST_ITEMS {
        uuid user_id PK_FK
        uuid product_id PK_FK
        timestamptz created_at
    }

    USER_ADDRESSES {
        uuid address_id PK
        uuid user_id FK
        text label
        text full_name
        text line1
        text city
        text zip
        text phone
        boolean is_default
        timestamptz created_at
        timestamptz updated_at
    }

    USER_PAYMENT_METHODS {
        uuid payment_method_id PK
        uuid user_id FK
        text method_type "gcash|paymaya|credit|debit"
        text label
        text detail
        boolean is_default
        timestamptz created_at
    }

    SUPPORT_INQUIRIES {
        bigint inquiry_id PK
        uuid user_id FK "set null"
        text customer_name
        text email
        text subject
        text message
        text status "Open|Pending|Resolved"
        text channel
        text sentiment
        text support_reply
        text last_reply
        timestamptz created_at
    }

    SUPPORT_RESPONSES {
        bigint response_id PK
        bigint inquiry_id FK
        text customer_name
        text email
        text response
        timestamptz sent_at
    }

    PRODUCT_REVIEWS {
        uuid review_id PK
        uuid product_id FK
        uuid user_id FK
        smallint rating "1..5"
        text review "10..1200 chars"
        timestamptz created_at
    }

    STORE_SETTINGS {
        text setting_key PK
        text setting_value
        timestamptz updated_at
    }

    ROLE_PERMISSIONS {
        text role PK "value of profiles.role, not an FK"
        text module PK
        text action PK
        timestamptz created_at
    }
```

---

## 3. DBML Format

```dbml
// External, managed by Supabase Auth — not created by schema/idempotent/schema_complete.sql
Table auth_users {
  id uuid [pk]
}

Table profiles {
  user_id uuid [pk, ref: > auth_users.id, note: 'on delete cascade']
  first_name text [not null, default: '']
  last_name text [not null, default: '']
  role text [not null, default: 'customer', note: 'customer | beauty_staff | beauty_admin | super_admin']
  skin_profile jsonb [not null, default: '{}']
  email text
  phone text
  document_number text
  birthday date
  account_status text [not null, default: 'Active', note: 'Active | Inactive']
  last_seen_at timestamptz
  created_at timestamptz [not null, default: `now()`]
}

Table brands {
  brand_id uuid [pk]
  name text [unique, not null]
  description text
  supplier_id uuid [not null, ref: > suppliers.supplier_id, note: 'owning supplier - required']
  created_at timestamptz [not null, default: `now()`]
}

Table categories {
  category_id uuid [pk]
  name text [unique, not null]
  description text
  image text
  created_at timestamptz [not null, default: `now()`]
}

Table products {
  product_id uuid [pk]
  brand_id uuid [ref: > brands.brand_id]
  category_id uuid [ref: > categories.category_id]
  name text [not null]
  description text
  price numeric [not null]
  original_price numeric
  sale_price numeric
  discount_type text
  discount_value numeric
  discount_start timestamptz
  discount_end timestamptz
  image text
  images text[] [not null, default: '{}']
  tags text[] [not null, default: '{}']
  rating numeric [not null, default: 0]
  reviews integer [not null, default: 0]
  badge text
  status text [not null, default: 'Draft', note: 'Active | Draft | Archived']
  created_at timestamptz [not null, default: `now()`]
}

Table product_variants {
  variant_id uuid [pk]
  product_id uuid [not null, ref: > products.product_id]
  size text [not null]
  additional_price numeric [not null, default: 0.00]
  supplier_price numeric [not null, default: 0.00, note: 'hidden supplier cost - purchase order unit_cost']
  sku text [unique, not null]
  images text[] [not null, default: '{}', note: 'per-variant photos, max 5, public product-images URLs']
  expiry_date date [note: 'null = no expiry; expired/near-expiry (<= today+60d) hidden from customers']
}

Table inventory {
  inventory_id uuid [pk]
  variant_id uuid [not null, unique, ref: > product_variants.variant_id]
  stock_quantity integer [not null, default: 0]
  reorder_level integer [not null, default: 10]
  updated_at timestamptz [not null, default: `now()`]
}

Table suppliers {
  supplier_id uuid [pk]
  name text [not null]
  contact_name text [not null, default: '']
  contact_email text
  phone text
  address text
  status text [not null, default: 'Active', note: 'Active | Inactive | Archived']
  created_at timestamptz [not null, default: `now()`]
}

Table purchase_orders {
  purchase_order_id uuid [pk]
  created_by uuid [ref: > profiles.user_id]
  supplier_id uuid [ref: > suppliers.supplier_id]
  status text [not null, default: 'Pending', note: 'Pending | Approved | Shipped | Received | Cancelled']
  total_cost numeric [not null, default: 0]
  expected_delivery date
  payment_terms text [not null, default: '']
  notes text [not null, default: '']
  created_at timestamptz [not null, default: `now()`]
  po_no text [unique]
}

Table purchase_order_items {
  purchase_order_item_id uuid [pk]
  purchase_order_id uuid [not null, ref: > purchase_orders.purchase_order_id]
  product_id uuid [not null, ref: > products.product_id]
  variant_id uuid [ref: > product_variants.variant_id]
  quantity integer [not null]
  unit_cost numeric [not null]
}

Table orders {
  order_id uuid [pk]
  user_id uuid [not null, ref: > profiles.user_id]
  total_amount numeric [not null]
  subtotal numeric [not null, default: 0]
  shipping_fee numeric [not null, default: 0]
  tax numeric [not null, default: 0]
  status text [not null, default: 'Pending', note: 'Pending | Processing | Shipped | Delivered | Cancelled']
  payment_status text [not null, default: 'Unpaid', note: 'Unpaid | Paid | Refunded']
  stripe_payment_intent_id text
  payment_method text [not null, default: 'card']
  shipping_name text [not null, default: '']
  shipping_email text [not null, default: '']
  shipping_phone text
  shipping_address text [not null, default: '']
  shipping_city text [not null, default: '']
  shipping_zip text [not null, default: '']
  shipping_country text [not null, default: 'Philippines']
  created_at timestamptz [not null, default: `now()`]
  order_no text [unique]
}

Table order_items {
  order_item_id uuid [pk]
  order_id uuid [not null, ref: > orders.order_id]
  variant_id uuid [not null, ref: > product_variants.variant_id]
  quantity integer [not null]
  price_at_purchase numeric [not null]
}

Table payments {
  payment_id uuid [pk]
  order_id uuid [not null, ref: > orders.order_id]
  provider text [not null]
  provider_reference text
  status text [not null, default: 'Pending']
  amount numeric [not null]
  created_at timestamptz [not null, default: `now()`]
}

Table inventory_movements {
  movement_id uuid [pk]
  variant_id uuid [not null, ref: > product_variants.variant_id]
  movement_type text [not null, note: 'Stock In | Stock Out']
  quantity integer [not null]
  stock_after integer [not null, default: 0]
  user_document text
  reference text
  notes text
  created_by uuid [ref: > profiles.user_id]
  created_at timestamptz [not null, default: `now()`]
  movement_no text [unique]
  order_id uuid [ref: > orders.order_id, note: 'set null on delete']
  purchase_order_id uuid [ref: > purchase_orders.purchase_order_id, note: 'set null on delete']
}

Table recommendation_rules {
  rule_id uuid [pk]
  rule_name text [not null]
  trigger_skin_type text[] [not null, default: '{}']
  target_category_id uuid [ref: > categories.category_id]
  weight_modifier numeric [not null, default: 1.00]
  is_active boolean [not null, default: true]
}

Table recommendations {
  recommendation_id uuid [pk]
  user_id uuid [not null, ref: > profiles.user_id]
  product_id uuid [not null, ref: > products.product_id]
  score numeric [not null]
  reason text [not null]
  created_at timestamptz [not null, default: `now()`]
}

Table customer_product_interactions {
  interaction_id uuid [pk]
  user_id uuid [not null, ref: > profiles.user_id]
  product_id uuid [not null, ref: > products.product_id]
  recommendation_id uuid [ref: > recommendations.recommendation_id, note: 'set null on delete']
  interaction_type text [not null, note: 'view | recommendation_shown | recommendation_clicked | cart | wishlist | purchase']
  created_at timestamptz [not null, default: `now()`]
}

Table user_activity_log {
  activity_id bigint [pk]
  actor_id uuid [ref: > profiles.user_id, note: 'set null on delete']
  action text [not null]
  details jsonb [not null, default: '{}']
  created_at timestamptz [not null, default: `now()`]
}

Table cart_items {
  cart_item_id uuid [pk, default: `gen_random_uuid()`]
  user_id uuid [not null, ref: > profiles.user_id]
  product_id uuid [not null, ref: > products.product_id]
  variant_id uuid [ref: > product_variants.variant_id]
  quantity integer [not null]
  updated_at timestamptz [not null, default: `now()`]

  indexes {
    (user_id, product_id, `coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)`) [unique, name: 'cart_items_user_product_variant_key']
  }
}

Table wishlist_items {
  user_id uuid [pk, not null, ref: > profiles.user_id]
  product_id uuid [pk, not null, ref: > products.product_id]
  created_at timestamptz [not null, default: `now()`]
}

Table user_addresses {
  address_id uuid [pk]
  user_id uuid [not null, ref: > profiles.user_id]
  label text [not null, default: 'Home']
  full_name text [not null]
  line1 text [not null]
  city text [not null]
  zip text [not null]
  phone text [not null, default: '']
  is_default boolean [not null, default: false]
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [not null, default: `now()`]
}

Table user_payment_methods {
  payment_method_id uuid [pk]
  user_id uuid [not null, ref: > profiles.user_id]
  method_type text [not null, note: 'gcash | paymaya | credit | debit']
  label text [not null]
  detail text [not null, default: '']
  is_default boolean [not null, default: false]
  created_at timestamptz [not null, default: `now()`]
}

Table support_inquiries {
  inquiry_id bigint [pk]
  user_id uuid [ref: > profiles.user_id, note: 'set null on delete']
  customer_name text [not null, default: 'Customer']
  email text [not null]
  subject text [not null, default: 'Support Request']
  message text [not null]
  status text [not null, default: 'Open', note: 'Open | Pending | Resolved']
  channel text [not null, default: 'Chat']
  sentiment text [not null, default: 'Needs review']
  support_reply text [default: '']
  last_reply text [default: 'Just now']
  created_at timestamptz [not null, default: `now()`]
}

Table support_responses {
  response_id bigint [pk]
  inquiry_id bigint [not null, ref: > support_inquiries.inquiry_id]
  customer_name text [not null]
  email text [not null]
  response text [not null]
  sent_at timestamptz [not null, default: `now()`]
}

Table product_reviews {
  review_id uuid [pk]
  product_id uuid [not null, ref: > products.product_id]
  user_id uuid [not null, ref: > profiles.user_id]
  rating smallint [not null, note: '1..5']
  review text [not null, note: '10..1200 chars']
  created_at timestamptz [not null, default: `now()`]
}

Table role_permissions {
  role text [pk, note: 'beauty_staff | beauty_admin; super_admin bypasses, customer has no rows']
  module text [pk, note: 'dashboard | products | inventory | suppliers | purchases | customers | activity | sales | insights | recommendations | reports | support | users | settings']
  action text [pk, note: 'view | create | edit | manage | generate | export | respond | delete']
  created_at timestamptz [not null, default: `now()`]

  Note: 'RBAC grant matrix - single source of truth for has_permission()/get_my_permissions(). RLS enabled with NO policies (nobody reads it directly; only the security-definer functions do).'
}

Table store_settings {
  setting_key text [pk]
  setting_value text [not null]
  updated_at timestamptz [not null, default: `now()`]

  Note: 'System configuration key/value store. Populated by the Admin Settings page. Seeded with store_name, store_email, currency, timezone, low_stock_threshold.'
}
```

---

## 4. Reference List (Draft → Implemented)

| Draft reference | Implemented as |
|---|---|
| `BRANDS.brands_ID < PRODUCTS.brand_id` | `brands.brand_id → products.brand_id` (1:N) |
| `CATEGORIES.categories_ID < PRODUCTS.category_id` | `categories.category_id → products.category_id` (1:N) |
| `PRODUCTS.products_ID < PRODUCT_VARIANTS.product_id` | `products.product_id → product_variants.product_id` (1:N) |
| `PRODUCT_VARIANTS.product_variants_ID - INVENTORY.variant_id` | `product_variants.variant_id → inventory.variant_id` (1:1, unique) |
| `PRODUCT_VARIANTS.product_variants_ID < INVENTORY_MOVEMENTS.variant_id` | `product_variants.variant_id → inventory_movements.variant_id` (1:N) |
| `PROFILES.profiles_ID ?< INVENTORY_MOVEMENTS.created_by` | `profiles.user_id → inventory_movements.created_by` (1:N, nullable) |
| `ORDERS.orders_ID ?< INVENTORY_MOVEMENTS.order_id` | `orders.order_id → inventory_movements.order_id` (1:N, nullable, set null) |
| `PURCHASE_ORDERS.purchase_orders_ID ?< INVENTORY_MOVEMENTS.purchase_order_id` | `purchase_orders.purchase_order_id → inventory_movements.purchase_order_id` (1:N, nullable, set null) |
| `SUPPLIERS.suppliers_ID < PURCHASE_ORDERS.supplier_id` | `suppliers.supplier_id → purchase_orders.supplier_id` (1:N) |
| `PROFILES.profiles_ID < PURCHASE_ORDERS.created_by` | `profiles.user_id → purchase_orders.created_by` (1:N) |
| `PURCHASE_ORDERS.purchase_orders_ID < PURCHASE_ORDER_ITEMS.purchase_order_id` | `purchase_orders.purchase_order_id → purchase_order_items.purchase_order_id` (1:N) |
| `PRODUCT_VARIANTS.product_variants_ID < PURCHASE_ORDER_ITEMS.variant_id` | `product_variants.variant_id → purchase_order_items.variant_id` (1:N, nullable) |
| `PROFILES.profiles_ID < ORDERS.user_id` | `profiles.user_id → orders.user_id` (1:N) |
| `ORDERS.orders_ID < ORDER_ITEMS.order_id` | `orders.order_id → order_items.order_id` (1:N) |
| `PRODUCT_VARIANTS.product_variants_ID < ORDER_ITEMS.variant_id` | `product_variants.variant_id → order_items.variant_id` (1:N) |
| `ORDERS.orders_ID < PAYMENTS.order_id` | `orders.order_id → payments.order_id` (1:N) |
| `CATEGORIES.categories_ID < RECOMMENDATION_RULES.target_category_id` | `categories.category_id → recommendation_rules.target_category_id` (1:N) |
| `PROFILES.profiles_ID < CART_ITEMS.user_id` | `profiles.user_id → cart_items.user_id` (1:N) |
| `PRODUCT_VARIANTS.product_variants_ID < CART_ITEMS.variant_id` | `product_variants.variant_id → cart_items.variant_id` (1:N, nullable) |
| `PROFILES.profiles_ID < WISHLIST_ITEMS.user_id` | `profiles.user_id → wishlist_items.user_id` (1:N) |
| `PRODUCTS.products_ID < WISHLIST_ITEMS.product_id` | `products.product_id → wishlist_items.product_id` (1:N) |
| `PROFILES.profiles_ID ?< SUPPORT_INQUIRIES.user_id` | `profiles.user_id → support_inquiries.user_id` (1:N, nullable, set null) |
| `SUPPORT_INQUIRIES.support_inquiries_ID < SUPPORT_RESPONSES.inquiry_id` | `support_inquiries.inquiry_id → support_responses.inquiry_id` (1:N) |
| `PROFILES.profiles_ID < USER_ADDRESSES.user_id` | `profiles.user_id → user_addresses.user_id` (1:N) |
| `PROFILES.profiles_ID < USER_PAYMENT_METHODS.user_id` | `profiles.user_id → user_payment_methods.user_id` (1:N) |

**Additional relationships (beyond the draft):**
| Relationship | Purpose |
|---|---|
| `products.product_id → product_reviews.product_id` | customer reviews of a delivered product |
| `profiles.user_id → product_reviews.user_id` | one review per customer per product |
| `profiles.user_id → recommendations.user_id` | personalised "For You" list |
| `products.product_id → recommendations.product_id` | scored product |
| `profiles.user_id → customer_product_interactions.user_id` | behaviour tracking |
| `products.product_id → customer_product_interactions.product_id` | behaviour per product |
| `recommendations.recommendation_id → customer_product_interactions.recommendation_id` | ties interaction to recommendation |
| `profiles.user_id → user_activity_log.actor_id` | audit trail for Activity Log |

**Cardinality legend:**
| Symbol | Meaning |
|---|---|
| `||--o{` | one-to-many (parent → children) |
| `||--||` | one-to-one (`product_variants.variant_id` is unique in `inventory`) |
| `?` | nullable foreign key |

---

## 5. Business Flows

### Flow A: Customer Checkout

```
Customer browses catalog → Adds to cart → Proceeds to checkout
     ↓
Checkout: Shipping info → Payment method (Card or COD) → Place Order
     ↓
place_order() RPC:
  1. Validates stock per variant (server-side)
  2. Inserts order row into orders table
  3. Inserts order_items rows (variant-level line items)
  4. Decrements inventory.stock_quantity
  5. Inserts inventory_movement (Stock Out) linked to order_id
  6. Inserts payment row (status: Pending)
  7. Returns order with order_no
     ↓
Customer sees order confirmation → Order history in account page
```

**Database tables touched:** `orders`, `order_items`, `inventory`, `inventory_movements`, `payments`

### Flow B: Purchase Order (Admin)

```
Admin selects supplier → Chooses products/variants → Sets quantities
     ↓
create_purchase_order() RPC:
  1. Checks purchases/create permission via has_permission()
  2. Validates supplier is active
  3. Validates variant belongs to product, product's brand belongs to supplier
  4. Inserts purchase_order row (status: Pending, po_no auto-generated)
  5. Inserts purchase_order_items with unit_cost from supplier_price (hidden column)
  6. Computes total_cost from quantity × unit_cost
     ↓
PO appears in Purchases table → Admin clicks "Mark Received"
     ↓
receive_purchase_order() RPC:
  1. Checks purchases/manage permission
  2. Validates PO not already received
  3. For each item: increases inventory.stock_quantity
  4. Inserts inventory_movement (Stock In) linked to purchase_order_id
     ↓
Stock is now available for customer orders
```

**Database tables touched:** `purchase_orders`, `purchase_order_items`, `inventory`, `inventory_movements`

### Flow C: Customer Support Ticket

```
Customer opens support chat → Submits message
     ↓
support_inquiries row inserted (status: Open, channel: Chat)
     ↓
Admin opens Contact Us Report → Selects inquiry → Types reply → Send Reply
     ↓
send-support-reply Edge Function:
  1. Sends email via Brevo SMTP (requires BREVO_API_KEY env var)
  2. Inserts support_responses row (inquiry_id, response, sent_at)
  3. Updates support_inquiries: status=Resolved, support_reply=text, last_reply
     ↓
Customer receives email reply → Ticket shows Resolved in admin report
```

**Database tables touched:** `support_inquiries`, `support_responses`

**Edge Function:** `send-support-reply` (requires `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `SUPABASE_SERVICE_ROLE_KEY`)

### Flow D: Beauty Quiz & Recommendations

```
Customer takes beauty quiz (skin type, concerns, age range)
     ↓
profiles.skin_profile updated with quiz answers
     ↓
For You page: recommendProducts() scores products using:
  - Rating and reviews
  - Quiz/profile text match against product tags
  - Local purchase-history keywords
  - Active recommendation rules (recommendation_rules table)
  - Availability (stock > 0, not expired)
     ↓
Customer sees personalized product ranking with scores and reasons
```

**Database tables touched:** `profiles`, `recommendation_rules`, `products`, `customer_product_interactions`

### Flow E: Admin User Management

```
Super Admin opens Users and Roles → Invites user
     ↓
manage-user Edge Function:
  1. Verifies actor is super_admin via profiles
  2. auth.admin.inviteUserByEmail() creates auth identity
  3. Inserts/updates profiles row with role (beauty_admin, beauty_staff, super_admin)
  4. Inserts user_activity_log entry (action: user.invited)
     ↓
User receives invitation email → Signs in → Gets module permissions via get_my_permissions()
     ↓
UI sidebar filters modules based on role_permissions grants
```

**Database tables touched:** `profiles`, `user_activity_log`, `auth.users` (Supabase Auth)

**Edge Function:** `manage-user` (requires `SUPABASE_SERVICE_ROLE_KEY`)

### Flow F: Inventory Movement (Stock Adjustment)

```
Admin opens Inventory → Adjusts stock quantity
     ↓
record_inventory_movement() RPC:
  1. Checks inventory/manage permission
  2. Validates movement type (Stock In / Stock Out)
  3. Locks inventory row (FOR UPDATE) to prevent race conditions
  4. Calculates next stock level, rejects if negative
  5. Updates inventory.stock_quantity and updated_at
  6. Inserts inventory_movement row with user_document and reference
     ↓
Stock level updated, movement recorded in ledger
```

**Database tables touched:** `inventory`, `inventory_movements`

---

## 6. Roles & Permission Matrix

Four roles live in `profiles.role` (`customer | beauty_staff | beauty_admin | super_admin`). Grants are rows in `role_permissions(role, module, action)`; `has_permission(module, action)` reads that table (`super_admin` → always true, `customer` → always false, inactive accounts → false), and `get_my_permissions()` returns the caller's whole map for the UI.

| Module | super_admin | beauty_admin | beauty_staff | customer |
|---|---|---|---|---|
| dashboard | all | view | — | — |
| products | all | view, create, edit, delete | — | — |
| inventory | all | view, create, edit, manage | view, manage | — |
| suppliers | all | view, create, edit, delete | — | — |
| purchases | all | view, create, manage, delete | — | — |
| customers | all | view, manage | — | — |
| activity | all | view | view | — |
| sales | all | view, manage | — | — |
| insights | all | view | — | — |
| recommendations | all | view | — | — |
| reports | all | view, generate, export | — | — |
| support | all | view, respond | — | — |
| users | all (bypass) | — (hidden) | — (hidden) | — |
| settings | all (bypass) | — (hidden) | — (hidden) | — |

`super_admin` has no rows — it bypasses the lookup entirely. 32 seeded rows = 29 for `beauty_admin` + 3 for `beauty_staff`.

**Enforcement layers (all consult role_permissions):**
1. **UI** — `hasModulePermission()` prefers `user.permissions` from `get_my_permissions()`, falls back to static mirror
2. **Routes** — `RequirePermission` wrapper on admin pages
3. **Database** — every RLS policy re-evaluates `has_permission()`

---

## 7. Bootstrap Admin Accounts

Seeded by `supabase/admin_accounts.sql`:

| Email | Role | Status | Purpose |
|---|---|---|---|
| `beautyadmin@pgbeauty.test` | `beauty_admin` | Active | Full admin except Users & Settings |
| `beautystaff@pgbeauty.test` | `beauty_staff` | Active | Inventory + Activity Log only |
| `admin3@pgbeauty.test` | `super_admin` | Active | Remaining super admin — owns Users & Settings |

---

## 8. App-to-Schema Audit

**25 tables, 3 views, 17 RPCs, 2 Edge Functions** — all verified present in `schema/idempotent/schema_complete.sql`. No schema drift detected.

### Tables (26 total)

| # | Table | App usage |
|---|---|---|
| 1 | profiles | Auth context, customer admin, recommendations, dashboard counts |
| 2 | brands | Product CRUD, catalog reads |
| 3 | categories | Product CRUD, catalog reads, recommendation rules |
| 4 | products | Catalog, product CRUD, order items, reviews, interactions |
| 5 | product_variants | Catalog variants, inventory, order items, purchase items |
| 6 | inventory | Stock reads, low-stock alerts, stock mutations |
| 7 | suppliers | Supplier CRUD, purchase orders |
| 8 | purchase_orders | PO lifecycle, receive flow |
| 9 | purchase_order_items | PO line items |
| 10 | orders | Checkout, order history, transactions, sales |
| 11 | order_items | Order line items |
| 12 | payments | Written by place_order RPC |
| 13 | inventory_movements | Written by place_order, record_inventory_movement, receive_purchase_order |
| 14 | cart_items | Cart context |
| 15 | wishlist_items | Wishlist context |
| 16 | user_addresses | Customer account addresses |
| 17 | user_payment_methods | Customer account payment methods |
| 18 | recommendation_rules | Recommendation engine rules |
| 19 | recommendations | "For You" recommendations |
| 20 | customer_product_interactions | Behavior tracking, recommendations |
| 21 | user_activity_log | Staff actions via trigger, customer events via RPC |
| 22 | support_inquiries | Support tickets (chat + admin inbox) |
| 23 | support_responses | Support agent replies |
| 24 | product_reviews | Product reviews via submit_product_review RPC |
| 25 | role_permissions | Read only by has_permission() and get_my_permissions() |
| 26 | store_settings | Admin Settings persistence, Recommendations endpoint config |

### Views (3)

| # | View | App usage |
|---|---|---|
| 1 | product_sales | Admin sales summary, dashboard |
| 2 | sales_by_month | Admin dashboard sales trend |
| 3 | underperforming_products | Defined; not yet queried by frontend |

### RPCs (17)

| # | RPC | Caller |
|---|-----|--------|
| 1 | place_order | Customer checkout |
| 2 | record_inventory_movement | Admin inventory adjustment |
| 3 | create_purchase_order | Admin PO creation |
| 4 | receive_purchase_order | Admin PO receiving |
| 5 | submit_product_review | Customer product review |
| 6 | touch_user_activity | Auth context session tracking |
| 7 | get_staff_activity | Admin activity log |
| 8 | get_customer_activity | Admin customer activity |
| 9 | set_customer_account_status | Admin customer status toggle |
| 10 | get_customer_segment | Customer loyalty tier |
| 11 | expire_discounts | Dashboard sale window expiry |
| 12 | log_customer_activity | Beauty chat AI interaction |
| 13 | touch_customer_activity | Defined; not yet called |
| 14 | get_variant_supplier_costs | Admin PO catalog cost lookup |
| 15 | get_my_permissions | Auth context RBAC map |
| 16 | get_search_suggestions | Customer nav search dropdown |
| 17 | get_product_review_authors | Product detail reviewer names |

### Edge Functions (2)

| # | Function | Caller | Tables touched |
|---|----------|--------|----------------|
| 1 | manage-user | Admin user invite/role/status | profiles, user_activity_log, auth.users |
| 2 | send-support-reply | Admin support ticket reply | support_inquiries, support_responses |

### Storage (1)

| # | Bucket | App usage |
|---|--------|-----------|
| 1 | product-images | Product photos and per-variant photos |

---

## 9. Key Design Decisions

| Decision | Reasoning |
|---|---|
| Stock tracked per variant, not per product | Different sizes have different stock levels |
| Orders snapshot shipping details | Historical orders keep the address used at purchase time |
| `supplier_price` hidden column, 30% markup | Prevents cost faking; cost derived server-side |
| `role_permissions` has no FK to profiles | Logical match only; queried by security-definer functions |
| `super_admin` bypasses permission table | Automatically inherits all future grants |
| Ratings derived from reviews via trigger | Never stored twice; always consistent |
| `inventory_movements` is append-only ledger | Every stock change traced with reason and actor |
| RLS on all 26 tables | Database-level enforcement, not just UI guards |

---

**Conclusion:** `schema/idempotent/schema_complete.sql` is the accurate, complete source of truth for the Supabase database that the running app uses. All 26 tables, 3 views, 17 RPCs, and 2 Edge Functions are defined and verified.