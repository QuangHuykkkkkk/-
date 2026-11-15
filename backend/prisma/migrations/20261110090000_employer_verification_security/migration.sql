-- AlterTable
ALTER TABLE `employer_verification_documents` ADD COLUMN `deleted_at` DATETIME(3) NULL,
    ADD COLUMN `quality` JSON NULL,
    ADD COLUMN `sha256` VARCHAR(64) NULL,
    MODIFY `document_type` ENUM('BUSINESS_LICENSE', 'IDENTITY_CARD', 'IDENTITY_CARD_BACK', 'FACE_SELFIE', 'STORE_PHOTO', 'OTHER') NOT NULL;

-- AlterTable
ALTER TABLE `employer_verification_requests` ADD COLUMN `checks` JSON NULL,
    ADD COLUMN `consent_at` DATETIME(3) NULL,
    ADD COLUMN `face_match_score` DOUBLE NULL,
    ADD COLUMN `representative_dob` DATE NULL,
    ADD COLUMN `representative_id_hash` VARCHAR(64) NULL,
    ADD COLUMN `representative_id_last4` VARCHAR(4) NULL,
    ADD COLUMN `risk_level` ENUM('LOW', 'MEDIUM', 'HIGH') NULL,
    ADD COLUMN `tax_lookup_address` VARCHAR(500) NULL,
    ADD COLUMN `tax_lookup_name` VARCHAR(255) NULL,
    ADD COLUMN `tax_lookup_status` VARCHAR(100) NULL;

-- CreateTable
CREATE TABLE `verification_liveness_sessions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employer_profile_id` INTEGER NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `steps` JSON NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `verification_liveness_sessions_token_key`(`token`),
    INDEX `verification_liveness_sessions_employer_profile_id_created_a_idx`(`employer_profile_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `employer_verification_documents_sha256_idx` ON `employer_verification_documents`(`sha256`);

-- CreateIndex
CREATE INDEX `employer_verification_requests_representative_id_hash_idx` ON `employer_verification_requests`(`representative_id_hash`);

-- AddForeignKey
ALTER TABLE `verification_liveness_sessions` ADD CONSTRAINT `verification_liveness_sessions_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

