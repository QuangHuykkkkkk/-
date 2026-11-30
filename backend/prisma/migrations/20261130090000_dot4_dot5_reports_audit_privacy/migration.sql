-- Đợt 4 + 5: báo cáo vi phạm, lịch sử trạng thái tài khoản, nhật ký hoạt động (chỉ ghi thêm),
-- phiên đăng nhập theo thiết bị, quyền riêng tư và lượt xem hồ sơ sinh viên.

-- AlterTable
ALTER TABLE `refresh_tokens` ADD COLUMN `ip` VARCHAR(64) NULL,
    ADD COLUMN `session_id` CHAR(36) NULL,
    ADD COLUMN `session_started_at` DATETIME(3) NULL,
    ADD COLUMN `user_agent` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `files` MODIFY `purpose` ENUM('LOGO', 'VERIFICATION_DOCUMENT', 'AVATAR', 'CV', 'REPORT_EVIDENCE') NOT NULL;

-- AlterTable
ALTER TABLE `student_profiles` ADD COLUMN `is_discoverable` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `reports` ADD COLUMN `assigned_at` DATETIME(3) NULL,
    ADD COLUMN `open_key` VARCHAR(60) NULL,
    ADD COLUMN `reason_id` INTEGER NULL,
    ADD COLUMN `resolution` ENUM('NO_VIOLATION', 'WARNING', 'REQUEST_CHANGES', 'JOB_HIDDEN', 'ACCOUNT_LOCKED') NULL,
    ADD COLUMN `severity` TINYINT NOT NULL DEFAULT 1,
    ADD COLUMN `target_label` VARCHAR(300) NOT NULL DEFAULT '',
    MODIFY `reason` ENUM('SCAM', 'MISLEADING_INFORMATION', 'INAPPROPRIATE_CONTENT', 'DISCRIMINATION', 'SPAM', 'OTHER') NULL;

-- CreateTable
CREATE TABLE `report_evidences` (
    `report_id` INTEGER NOT NULL,
    `file_id` INTEGER NOT NULL,

    INDEX `report_evidences_file_id_idx`(`file_id`),
    PRIMARY KEY (`report_id`, `file_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `report_actions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `report_id` INTEGER NOT NULL,
    `action_type` VARCHAR(30) NOT NULL,
    `actor_id` INTEGER NULL,
    `actor_name` VARCHAR(200) NOT NULL,
    `note` VARCHAR(1000) NULL,
    `resolution` ENUM('NO_VIOLATION', 'WARNING', 'REQUEST_CHANGES', 'JOB_HIDDEN', 'ACCOUNT_LOCKED') NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `report_actions_report_id_created_at_idx`(`report_id`, `created_at`),
    INDEX `report_actions_actor_id_idx`(`actor_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `account_status_histories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `from_status` ENUM('UNVERIFIED', 'ACTIVE', 'LOCKED') NULL,
    `to_status` ENUM('UNVERIFIED', 'ACTIVE', 'LOCKED') NOT NULL,
    `reason` VARCHAR(1000) NULL,
    `public_message` VARCHAR(255) NULL,
    `actor_id` INTEGER NULL,
    `actor_name` VARCHAR(200) NULL,
    `report_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `account_status_histories_user_id_created_at_idx`(`user_id`, `created_at`),
    INDEX `account_status_histories_to_status_created_at_idx`(`to_status`, `created_at`),
    INDEX `account_status_histories_actor_id_idx`(`actor_id`),
    INDEX `account_status_histories_report_id_idx`(`report_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `occurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actor_id` INTEGER NULL,
    `actor_role` VARCHAR(20) NOT NULL DEFAULT 'system',
    `actor_name` VARCHAR(200) NULL,
    `action` VARCHAR(60) NOT NULL,
    `group_key` VARCHAR(30) NOT NULL,
    `entity_type` VARCHAR(30) NOT NULL,
    `entity_id` INTEGER NOT NULL,
    `entity_label` VARCHAR(300) NOT NULL DEFAULT '',
    `summary` VARCHAR(500) NOT NULL DEFAULT '',
    `changes` JSON NULL,
    `metadata` JSON NULL,
    `ip` VARCHAR(64) NULL,
    `user_agent` VARCHAR(255) NULL,

    INDEX `audit_logs_occurred_at_idx`(`occurred_at`),
    INDEX `audit_logs_actor_id_occurred_at_idx`(`actor_id`, `occurred_at`),
    INDEX `audit_logs_group_key_occurred_at_idx`(`group_key`, `occurred_at`),
    INDEX `audit_logs_entity_type_entity_id_idx`(`entity_type`, `entity_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `profile_views` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_profile_id` INTEGER NOT NULL,
    `employer_profile_id` INTEGER NOT NULL,
    `application_id` INTEGER NOT NULL,
    `kind` ENUM('PROFILE', 'CV') NOT NULL,
    `viewed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `profile_views_student_profile_id_viewed_at_idx`(`student_profile_id`, `viewed_at`),
    INDEX `profile_views_application_id_kind_viewed_at_idx`(`application_id`, `kind`, `viewed_at`),
    INDEX `profile_views_employer_profile_id_idx`(`employer_profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `refresh_tokens_session_id_idx` ON `refresh_tokens`(`session_id`);

-- CreateIndex
CREATE UNIQUE INDEX `reports_open_key_key` ON `reports`(`open_key`);

-- CreateIndex
CREATE INDEX `reports_status_severity_created_at_idx` ON `reports`(`status`, `severity`, `created_at`);

-- CreateIndex
CREATE INDEX `reports_reporter_id_created_at_idx` ON `reports`(`reporter_id`, `created_at`);

-- CreateIndex
CREATE INDEX `reports_reason_id_idx` ON `reports`(`reason_id`);

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_reason_id_fkey` FOREIGN KEY (`reason_id`) REFERENCES `report_reasons`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_evidences` ADD CONSTRAINT `report_evidences_report_id_fkey` FOREIGN KEY (`report_id`) REFERENCES `reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_evidences` ADD CONSTRAINT `report_evidences_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_actions` ADD CONSTRAINT `report_actions_report_id_fkey` FOREIGN KEY (`report_id`) REFERENCES `reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_actions` ADD CONSTRAINT `report_actions_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `account_status_histories` ADD CONSTRAINT `account_status_histories_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `account_status_histories` ADD CONSTRAINT `account_status_histories_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `account_status_histories` ADD CONSTRAINT `account_status_histories_report_id_fkey` FOREIGN KEY (`report_id`) REFERENCES `reports`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_views` ADD CONSTRAINT `profile_views_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_views` ADD CONSTRAINT `profile_views_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `profile_views` ADD CONSTRAINT `profile_views_application_id_fkey` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- ======================= DỮ LIỆU =======================

-- Danh mục lý do báo cáo: đổi các lý do cũ tương đương sang mã mới, các lý do không còn dùng → ngừng hoạt động (không xoá)
UPDATE `report_reasons` SET `code` = 'deposit_request', `name` = 'Yêu cầu đặt cọc hoặc chuyển tiền bất thường', `severity` = 3 WHERE `code` = 'thu_phi';
UPDATE `report_reasons` SET `code` = 'other_scam', `name` = 'Dấu hiệu lừa đảo khác', `severity` = 3 WHERE `code` = 'lua_dao';
UPDATE `report_reasons` SET `code` = 'inappropriate', `severity` = 1 WHERE `code` = 'noi_dung_khong_phu_hop';
UPDATE `report_reasons` SET `name` = 'Tin tuyển dụng spam hoặc trùng lặp' WHERE `code` = 'spam';
UPDATE `report_reasons` SET `is_active` = false WHERE `code` IN ('thong_tin_sai', 'phan_biet_doi_xu', 'khac');
INSERT IGNORE INTO `report_reasons` (`code`, `name`, `severity`, `updated_at`) VALUES
    ('deposit_request', 'Yêu cầu đặt cọc hoặc chuyển tiền bất thường', 3, CURRENT_TIMESTAMP(3)),
    ('id_retention', 'Có dấu hiệu giữ giấy tờ cá nhân trái quy định', 3, CURRENT_TIMESTAMP(3)),
    ('other_scam', 'Dấu hiệu lừa đảo khác', 3, CURRENT_TIMESTAMP(3)),
    ('fake_company', 'Thông tin doanh nghiệp không chính xác', 2, CURRENT_TIMESTAMP(3)),
    ('job_mismatch', 'Công việc thực tế khác đáng kể so với mô tả', 2, CURRENT_TIMESTAMP(3)),
    ('inappropriate', 'Nội dung không phù hợp', 1, CURRENT_TIMESTAMP(3)),
    ('spam', 'Tin tuyển dụng spam hoặc trùng lặp', 1, CURRENT_TIMESTAMP(3));

-- Báo cáo có sẵn (enum cũ): gắn lý do mới, chủ của tin, tên đối tượng, khoá chống trùng
UPDATE `reports` r
JOIN `report_reasons` rr ON rr.`code` = (CASE r.`reason`
    WHEN 'SCAM' THEN 'other_scam'
    WHEN 'MISLEADING_INFORMATION' THEN 'job_mismatch'
    WHEN 'SPAM' THEN 'spam'
    ELSE 'inappropriate' END) COLLATE utf8mb4_unicode_ci
SET r.`reason_id` = rr.`id`, r.`severity` = rr.`severity`;
UPDATE `reports` r JOIN `job_posts` j ON j.`id` = r.`job_post_id`
SET r.`employer_profile_id` = COALESCE(r.`employer_profile_id`, j.`employer_profile_id`), r.`target_label` = j.`title`;
UPDATE `reports` r JOIN `employer_profiles` e ON e.`id` = r.`employer_profile_id`
SET r.`target_label` = e.`company_name` WHERE r.`target_label` = '';
UPDATE `reports` SET `resolution` = 'NO_VIOLATION' WHERE `status` = 'REJECTED';
UPDATE `reports` r
JOIN (
    SELECT MIN(`id`) AS `id` FROM `reports`
    WHERE `status` IN ('PENDING', 'REVIEWING') AND COALESCE(`job_post_id`, `employer_profile_id`) IS NOT NULL
    GROUP BY `reporter_id`, `target_type`, IF(`target_type` = 'JOB_POST', `job_post_id`, `employer_profile_id`)
) f ON f.`id` = r.`id`
SET r.`open_key` = CONCAT(r.`reporter_id`, ':', r.`target_type`, ':', IF(r.`target_type` = 'JOB_POST', r.`job_post_id`, r.`employer_profile_id`));

-- Lịch sử trạng thái tài khoản: dựng lại từ dữ liệu đang có (xác thực email, tài khoản đang bị khoá)
INSERT INTO `account_status_histories` (`user_id`, `from_status`, `to_status`, `reason`, `created_at`)
SELECT `id`, 'UNVERIFIED', 'ACTIVE', 'Xác thực email bằng mã OTP', `email_verified_at` FROM `users` WHERE `email_verified_at` IS NOT NULL;
INSERT INTO `account_status_histories` (`user_id`, `from_status`, `to_status`, `reason`, `public_message`, `created_at`)
SELECT `id`, IF(`email_verified_at` IS NULL, 'UNVERIFIED', 'ACTIVE'), 'LOCKED', COALESCE(`locked_reason`, 'Khoá trước khi có lịch sử trạng thái'), `locked_reason`, `updated_at`
FROM `users` WHERE `status` = 'LOCKED';

-- Phiên đăng nhập đang có: gán mã phiên
UPDATE `refresh_tokens` SET `session_id` = UUID(), `session_started_at` = `created_at` WHERE `session_id` IS NULL;
