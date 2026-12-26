-- CreateEnum
CREATE TYPE "KhaataEntryKind" AS ENUM ('OPENING', 'CREDIT_SALE', 'MANUAL_DUE', 'PAYMENT', 'SALE_REVERSAL');

-- CreateTable
CREATE TABLE "khaata_accounts" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "khaata_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "khaata_entries" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "kind" "KhaataEntryKind" NOT NULL,
    "given" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "received" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "detail" TEXT NOT NULL,
    "note" TEXT,
    "invoice_id" UUID,
    "payment_id" UUID,
    "recorded_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "khaata_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "khaata_accounts_customer_id_key" ON "khaata_accounts"("customer_id");

-- CreateIndex
CREATE INDEX "khaata_accounts_org_id_idx" ON "khaata_accounts"("org_id");

-- CreateIndex
CREATE INDEX "khaata_entries_account_id_recorded_at_idx" ON "khaata_entries"("account_id", "recorded_at");

-- CreateIndex
CREATE INDEX "khaata_entries_org_id_customer_id_idx" ON "khaata_entries"("org_id", "customer_id");

-- CreateIndex
CREATE INDEX "khaata_entries_invoice_id_idx" ON "khaata_entries"("invoice_id");

-- CreateIndex
CREATE INDEX "khaata_entries_payment_id_idx" ON "khaata_entries"("payment_id");

-- AddForeignKey
ALTER TABLE "khaata_accounts" ADD CONSTRAINT "khaata_accounts_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khaata_accounts" ADD CONSTRAINT "khaata_accounts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khaata_entries" ADD CONSTRAINT "khaata_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "khaata_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khaata_entries" ADD CONSTRAINT "khaata_entries_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khaata_entries" ADD CONSTRAINT "khaata_entries_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khaata_entries" ADD CONSTRAINT "khaata_entries_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khaata_entries" ADD CONSTRAINT "khaata_entries_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
