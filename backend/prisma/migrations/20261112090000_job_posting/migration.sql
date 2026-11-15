-- AlterTable
ALTER TABLE `job_posts` ADD COLUMN `auto_approved` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `moderation_flags` JSON NULL,
    ADD COLUMN `risk_level` ENUM('LOW', 'MEDIUM', 'HIGH') NULL,
    ADD COLUMN `submitted_at` DATETIME(3) NULL,
    MODIFY `industry_id` INTEGER NULL,
    MODIFY `description` TEXT NULL,
    MODIFY `location_id` INTEGER NULL,
    MODIFY `status` ENUM('DRAFT', 'PENDING', 'PUBLISHED', 'PAUSED', 'REJECTED', 'HIDDEN', 'CLOSED') NOT NULL DEFAULT 'PENDING';

