-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "GoogleAuth";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "CalendarLink" (
    "shop" TEXT NOT NULL PRIMARY KEY,
    "calendarId" TEXT NOT NULL,
    "calendarName" TEXT,
    "updatedAt" DATETIME NOT NULL
);

