# AssetBox: entity-relationship diagram

Written from `server/prisma/schema.prisma` and the two migrations in `server/prisma/migrations/`.
All timestamps are stored in UTC. The business timezone (PKT) is applied only when showing dates.

```mermaid
erDiagram
    Category ||--o{ Asset : "has"
    Asset ||--o{ Checkout : "is borrowed in"
    User ||--o{ Checkout : "borrows (Borrower)"
    User ||--o{ Checkout : "hands out (Processor)"
    Asset ||--o{ ConditionLog : "has history"
    Checkout |o--o{ ConditionLog : "may produce"
    User ||--o{ ConditionLog : "records"
    User ||--o{ Notification : "receives"

    User {
        Int id PK
        String name "max 100"
        String email UK "max 254, stored normalized"
        String passwordHash "bcrypt, max 100"
        Role role "default EMPLOYEE"
        String department "optional, max 100"
        Boolean isActive "default true"
        Boolean mustChangePassword "default false"
        DateTime passwordChangedAt "default now, tokens older than this are rejected"
        DateTime createdAt
        DateTime updatedAt
    }

    Category {
        Int id PK
        String name "max 100, unique ignoring case (raw index)"
        DateTime createdAt
        DateTime updatedAt
    }

    Asset {
        Int id PK
        String assetTag UK "AB-0001 format, max 50"
        String name "max 200"
        String serialNumber "optional, max 100, unique ignoring case among non-deleted (raw index)"
        Int categoryId FK
        Date purchaseDate "optional, date only"
        Decimal purchasePrice "optional, 10,2, never negative (CHECK)"
        AssetStatus status "default AVAILABLE"
        AssetCondition condition "default GOOD"
        Boolean isDeleted "soft delete, default false"
        DateTime createdAt
        DateTime updatedAt
    }

    Checkout {
        Int id PK
        Int assetId FK
        Int userId FK "the borrower"
        Int processedById FK "the admin who handed it out"
        DateTime checkoutDate "default now"
        DateTime dueDate "23:59:59 PKT, built by the server"
        DateTime returnedDate "null while open"
        String notes "optional, max 500"
        DateTime overdueNotifiedAt "optional, last overdue alert"
    }

    ConditionLog {
        Int id PK
        Int assetId FK
        Int checkoutId FK "optional, null for manual changes"
        AssetCondition condition
        String notes "optional, max 500"
        Int recordedById FK
        DateTime createdAt
    }

    Notification {
        Int id PK
        Int userId FK
        NotificationType type
        String message "plain text"
        Boolean isRead "default false"
        Int checkoutId "optional, NO foreign key on purpose"
        DateTime createdAt
    }
```

## Enums

| Enum | Values |
|---|---|
| `Role` | `ADMIN`, `EMPLOYEE` |
| `AssetStatus` | `AVAILABLE`, `CHECKED_OUT`, `UNDER_REPAIR`, `RETIRED` |
| `AssetCondition` | `GOOD`, `FAIR`, `DAMAGED`, `NEEDS_REPAIR` |
| `NotificationType` | `OVERDUE`, `OVERDUE_SUMMARY`, `SYSTEM` |

## Rules enforced by the database itself (raw SQL in the first migration)

| Name | Table | Rule |
|---|---|---|
| `one_open_checkout_per_asset` | `Checkout` | unique `assetId` where `returnedDate IS NULL`: an asset has at most one open checkout |
| `asset_serial_unique_active` | `Asset` | unique `lower(serialNumber)` where `isDeleted = false` and `serialNumber IS NOT NULL` |
| `category_name_lower_unique` | `Category` | unique `lower(name)` |
| `asset_price_nonnegative` | `Asset` | `CHECK (purchasePrice >= 0)` |

## Indexes created by Prisma

| Table | Columns |
|---|---|
| `Asset` | `categoryId`; `isDeleted, status` |
| `Checkout` | `assetId`; `userId`; `returnedDate, dueDate` |
| `ConditionLog` | `assetId, createdAt` |
| `Notification` | `userId, isRead, createdAt` |

## Notes

- **Foreign keys:** every foreign key is `ON DELETE NO ACTION`, so a row that is still referenced cannot be deleted. The first migration used `RESTRICT`. Prisma 6.19.3 does not map the `RESTRICT` error code to `P2003`, so the second migration (`fk_no_action`) switched to `NO ACTION`, which behaves the same and is reported as `P2003` (HTTP 409).
- **Nothing is hard-deleted:** assets use `isDeleted`, users use `isActive`.
- **Checkout status is not stored.** `active`, `overdue` and `returned` are derived from `dueDate` and `returnedDate` (see `CLAUDE.md` section 9).
- **Condition at check-out and at return** are not columns on `Checkout`. They are read from the checkout's `ConditionLog` rows (first row = at check-out, second = at return).
- **`Notification.checkoutId`** has no foreign key, so notifications stay readable even if a checkout row ever changes.
- **Two relations** between `User` and `Checkout` are named `Borrower` (`userId`) and `Processor` (`processedById`).
