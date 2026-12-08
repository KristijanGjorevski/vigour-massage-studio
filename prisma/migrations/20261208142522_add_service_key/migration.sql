-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Service" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "shopifyProductId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" REAL NOT NULL,
    "duration" INTEGER NOT NULL,
    "key" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Service" ("createdAt", "description", "duration", "id", "name", "price", "shop", "shopifyProductId") SELECT "createdAt", "description", "duration", "id", "name", "price", "shop", "shopifyProductId" FROM "Service";
DROP TABLE "Service";
ALTER TABLE "new_Service" RENAME TO "Service";
-- Give the six seeded treatments their metaobject handles (see app/content/defaults.server.ts)
UPDATE "Service" SET "key" = 'relax-full',   "sortOrder" = 1 WHERE "name" = 'Релакс масажа - Цело тело';
UPDATE "Service" SET "key" = 'sports-full',  "sortOrder" = 2 WHERE "name" = 'Спортска масажа - Цело тело';
UPDATE "Service" SET "key" = 'relax-back',   "sortOrder" = 3 WHERE "name" = 'Релакс масажа - Грб';
UPDATE "Service" SET "key" = 'sports-back',  "sortOrder" = 4 WHERE "name" = 'Спортска масажа - Грб';
UPDATE "Service" SET "key" = 'feet',         "sortOrder" = 5 WHERE "name" = 'Масажа на стапала (Рефлексологија)';
UPDATE "Service" SET "key" = 'premium-full', "sortOrder" = 6 WHERE "name" = 'Премиум масажа - Цело тело напред и назад';
CREATE INDEX "Service_shop_idx" ON "Service"("shop");
CREATE UNIQUE INDEX "Service_shop_key_key" ON "Service"("shop", "key");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
