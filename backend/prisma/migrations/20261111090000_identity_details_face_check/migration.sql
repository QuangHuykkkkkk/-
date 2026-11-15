-- AlterTable
ALTER TABLE `employer_verification_requests` ADD COLUMN `id_expires_at` DATE NULL,
    ADD COLUMN `id_issued_at` DATE NULL,
    ADD COLUMN `id_issued_by` VARCHAR(150) NULL,
    ADD COLUMN `license_representative` VARCHAR(100) NULL,
    ADD COLUMN `representative_address` VARCHAR(255) NULL,
    ADD COLUMN `representative_gender` VARCHAR(10) NULL,
    ADD COLUMN `representative_hometown` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `verification_liveness_sessions` ADD COLUMN `face_checked_at` DATETIME(3) NULL,
    ADD COLUMN `face_result` JSON NULL;

