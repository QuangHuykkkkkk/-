-- Đợt 1: danh mục 3 cấp, tệp tải lên, xác minh NTD, tin tuyển dụng (bản sửa + kiểm duyệt)
-- DropForeignKey
ALTER TABLE `job_posts` DROP FOREIGN KEY `job_posts_reviewed_by_id_fkey`;

-- DropIndex
DROP INDEX `employer_verification_requests_status_idx` ON `employer_verification_requests`;

-- DropIndex
DROP INDEX `job_posts_salary_type_idx` ON `job_posts`;

-- DropIndex
DROP INDEX `job_posts_title_idx` ON `job_posts`;

-- DropIndex
DROP INDEX `job_posts_reviewed_by_id_idx` ON `job_posts`;

-- AlterTable
ALTER TABLE `locations` ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `lat` DECIMAL(9, 6) NULL,
    ADD COLUMN `lng` DECIMAL(9, 6) NULL,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1,
    MODIFY `level` ENUM('PROVINCE', 'DISTRICT', 'WARD') NOT NULL;

-- AlterTable
ALTER TABLE `industries` ADD COLUMN `parent_id` INTEGER NULL,
    ADD COLUMN `sort_order` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `skills` ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `employer_profiles` DROP COLUMN `logo_url`,
    ADD COLUMN `legal_name` VARCHAR(200) NULL,
    ADD COLUMN `logo_file_id` INTEGER NULL,
    ADD COLUMN `registered_address` VARCHAR(500) NULL,
    ADD COLUMN `registered_location_id` INTEGER NULL,
    ADD COLUMN `representative_title` VARCHAR(100) NULL,
    ADD COLUMN `verification_draft` JSON NULL,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1,
    MODIFY `verification_status` ENUM('UNVERIFIED', 'PENDING', 'NEEDS_MORE_INFO', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'UNVERIFIED';

-- AlterTable
-- Giữ lý do cũ: đổi tên rejection_reason -> decision_reason
ALTER TABLE `employer_verification_requests` RENAME COLUMN `rejection_reason` TO `decision_reason`;
ALTER TABLE `employer_verification_requests` MODIFY `decision_reason` VARCHAR(1000) NULL,
    ADD COLUMN `attempt` SMALLINT NOT NULL DEFAULT 1,
    ADD COLUMN `fix_guidance` VARCHAR(1000) NULL,
    ADD COLUMN `flagged_fields` JSON NULL,
    ADD COLUMN `id_number_last4` CHAR(4) NULL,
    ADD COLUMN `representative_title` VARCHAR(100) NULL,
    MODIFY `status` ENUM('PENDING', 'NEEDS_MORE_INFO', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING';

-- Giấy tờ cũ chỉ lưu URL, không gắn được với bảng files mới (file_id NOT NULL) -> xoá
DELETE FROM `employer_verification_documents`;

-- AlterTable
ALTER TABLE `employer_verification_documents` DROP COLUMN `document_type`,
    DROP COLUMN `file_name`,
    DROP COLUMN `file_size`,
    DROP COLUMN `file_url`,
    DROP COLUMN `mime_type`,
    ADD COLUMN `document_key` VARCHAR(50) NOT NULL,
    ADD COLUMN `file_id` INTEGER NOT NULL;

-- AlterTable
ALTER TABLE `job_posts` DROP COLUMN `is_schedule_flexible`,
    DROP COLUMN `rejection_reason`,
    DROP COLUMN `reviewed_at`,
    DROP COLUMN `reviewed_by_id`,
    DROP COLUMN `salary_type`,
    DROP COLUMN `work_arrangement`,
    ADD COLUMN `closed_reason` VARCHAR(500) NULL,
    ADD COLUMN `contact_email` VARCHAR(191) NULL,
    ADD COLUMN `contact_name` VARCHAR(100) NULL,
    ADD COLUMN `contact_phone` VARCHAR(20) NULL,
    ADD COLUMN `district_id` INTEGER NULL,
    ADD COLUMN `is_featured` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `job_type_id` INTEGER NULL,
    ADD COLUMN `province_id` INTEGER NULL,
    ADD COLUMN `salary_negotiable` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `salary_note` VARCHAR(200) NULL,
    ADD COLUMN `salary_unit` ENUM('HOUR', 'SHIFT', 'DAY', 'WEEK', 'MONTH', 'TASK') NOT NULL DEFAULT 'HOUR',
    ADD COLUMN `schedule_note` VARCHAR(300) NULL,
    ADD COLUMN `search_text` VARCHAR(600) NOT NULL DEFAULT '',
    ADD COLUMN `use_employer_address` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `working_copy` JSON NULL,
    MODIFY `industry_id` INTEGER NULL,
    MODIFY `title` VARCHAR(200) NOT NULL DEFAULT '',
    MODIFY `description` TEXT NULL,
    MODIFY `location_id` INTEGER NULL,
    MODIFY `deadline` DATE NULL,
    MODIFY `status` ENUM('DRAFT', 'PENDING', 'CHANGES_REQUESTED', 'PUBLISHED', 'PAUSED', 'REJECTED', 'HIDDEN', 'CLOSED') NOT NULL DEFAULT 'DRAFT';

-- CreateTable
CREATE TABLE `job_types` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `job_types_code_key`(`code`),
    UNIQUE INDEX `job_types_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification_document_types` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `verification_document_types_code_key`(`code`),
    UNIQUE INDEX `verification_document_types_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `report_reasons` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `severity` TINYINT NOT NULL DEFAULT 1,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `report_reasons_code_key`(`code`),
    UNIQUE INDEX `report_reasons_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `files` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `owner_id` INTEGER NOT NULL,
    `purpose` ENUM('LOGO', 'VERIFICATION_DOCUMENT') NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `storage_key` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `files_storage_key_key`(`storage_key`),
    INDEX `files_owner_id_purpose_idx`(`owner_id`, `purpose`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `file_view_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `file_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `ip` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `file_view_logs_file_id_created_at_idx`(`file_id`, `created_at`),
    INDEX `file_view_logs_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job_post_revisions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `job_post_id` INTEGER NOT NULL,
    `kind` ENUM('NEW', 'EDIT') NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED', 'WITHDRAWN') NOT NULL DEFAULT 'PENDING',
    `data` JSON NOT NULL,
    `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `decided_at` DATETIME(3) NULL,
    `decided_by_id` INTEGER NULL,

    INDEX `job_post_revisions_job_post_id_status_idx`(`job_post_id`, `status`),
    INDEX `job_post_revisions_status_kind_submitted_at_idx`(`status`, `kind`, `submitted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job_moderation_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `job_post_id` INTEGER NOT NULL,
    `action` VARCHAR(30) NOT NULL,
    `actor_id` INTEGER NULL,
    `actor_name` VARCHAR(200) NOT NULL,
    `reason` VARCHAR(1000) NULL,
    `sections` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `job_moderation_logs_job_post_id_created_at_idx`(`job_post_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `industries_parent_id_idx` ON `industries`(`parent_id`);

-- CreateIndex
CREATE INDEX `skills_is_active_idx` ON `skills`(`is_active`);

-- CreateIndex
CREATE INDEX `employer_verification_requests_status_submitted_at_idx` ON `employer_verification_requests`(`status`, `submitted_at`);

-- CreateIndex
CREATE INDEX `employer_verification_documents_file_id_idx` ON `employer_verification_documents`(`file_id`);

-- CreateIndex
CREATE UNIQUE INDEX `employer_verification_documents_request_id_document_key_key` ON `employer_verification_documents`(`request_id`, `document_key`);

-- CreateIndex
CREATE INDEX `job_posts_status_is_featured_idx` ON `job_posts`(`status`, `is_featured`);

-- CreateIndex
CREATE INDEX `job_posts_job_type_id_idx` ON `job_posts`(`job_type_id`);

-- CreateIndex
CREATE INDEX `job_posts_province_id_district_id_idx` ON `job_posts`(`province_id`, `district_id`);

-- CreateIndex
CREATE INDEX `job_posts_salary_unit_salary_min_idx` ON `job_posts`(`salary_unit`, `salary_min`);

-- CreateIndex
CREATE INDEX `job_posts_search_text_idx` ON `job_posts`(`search_text`);

-- AddForeignKey
ALTER TABLE `industries` ADD CONSTRAINT `industries_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `industries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `files` ADD CONSTRAINT `files_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `file_view_logs` ADD CONSTRAINT `file_view_logs_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `file_view_logs` ADD CONSTRAINT `file_view_logs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_profiles` ADD CONSTRAINT `employer_profiles_registered_location_id_fkey` FOREIGN KEY (`registered_location_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_profiles` ADD CONSTRAINT `employer_profiles_logo_file_id_fkey` FOREIGN KEY (`logo_file_id`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_documents` ADD CONSTRAINT `employer_verification_documents_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_job_type_id_fkey` FOREIGN KEY (`job_type_id`) REFERENCES `job_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_post_revisions` ADD CONSTRAINT `job_post_revisions_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_post_revisions` ADD CONSTRAINT `job_post_revisions_decided_by_id_fkey` FOREIGN KEY (`decided_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_moderation_logs` ADD CONSTRAINT `job_moderation_logs_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_moderation_logs` ADD CONSTRAINT `job_moderation_logs_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

