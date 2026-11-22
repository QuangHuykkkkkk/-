-- Đợt 3: khép kín quy trình tuyển dụng — xử lý ứng viên, phỏng vấn nhiều vòng, đề nghị có phiên bản,
-- thông báo theo loại (type chuỗi) + cài đặt email, chống bấm hai lần (Idempotency-Key).

-- AlterTable
ALTER TABLE `applications` ADD COLUMN `employer_seen_at` DATETIME(3) NULL,
    ADD COLUMN `hired_at` DATETIME(3) NULL,
    ADD COLUMN `internal_note` TEXT NULL,
    ADD COLUMN `internal_note_updated_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `interview_reschedule_requests` ADD COLUMN `accepted_slot_index` TINYINT NULL,
    ADD COLUMN `proposed_slots` JSON NULL;

-- AlterTable
ALTER TABLE `interviews` ADD COLUMN `cancel_reason` VARCHAR(500) NULL,
    ADD COLUMN `cancelled_at` DATETIME(3) NULL,
    ADD COLUMN `created_by_id` INTEGER NULL,
    ADD COLUMN `previous_duration_minutes` SMALLINT NULL,
    ADD COLUMN `previous_scheduled_at` DATETIME(3) NULL,
    ADD COLUMN `rescheduled_at` DATETIME(3) NULL,
    ADD COLUMN `result` ENUM('PASSED', 'FAILED', 'UNDECIDED') NULL,
    ADD COLUMN `result_note` VARCHAR(1000) NULL,
    ADD COLUMN `result_recorded_at` DATETIME(3) NULL,
    ADD COLUMN `round_no` SMALLINT NOT NULL DEFAULT 1,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1,
    MODIFY `status` ENUM('SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED', 'CANCELLED', 'COMPLETED', 'NO_SHOW') NOT NULL DEFAULT 'SCHEDULED';

-- AlterTable
ALTER TABLE `job_offers` ADD COLUMN `conditions_note` TEXT NULL,
    ADD COLUMN `created_by_id` INTEGER NULL,
    ADD COLUMN `position_title` VARCHAR(200) NOT NULL DEFAULT '',
    ADD COLUMN `revoked_at` DATETIME(3) NULL,
    ADD COLUMN `revoked_reason` VARCHAR(500) NULL,
    ADD COLUMN `salary_note` VARCHAR(200) NULL,
    ADD COLUMN `salary_unit` ENUM('HOUR', 'SHIFT', 'DAY', 'WEEK', 'MONTH', 'TASK') NULL,
    ADD COLUMN `superseded_at` DATETIME(3) NULL,
    ADD COLUMN `version_no` SMALLINT NOT NULL DEFAULT 1,
    ADD COLUMN `work_location` VARCHAR(500) NULL,
    MODIFY `work_schedule` VARCHAR(1000) NULL,
    MODIFY `status` ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'WITHDRAWN', 'SUPERSEDED') NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE `notifications` ADD COLUMN `dedupe_key` VARCHAR(100) NULL,
    ADD COLUMN `digest_pending` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `emailed_at` DATETIME(3) NULL,
    MODIFY `type` VARCHAR(60) NOT NULL;

-- CreateTable
CREATE TABLE `notification_preferences` (
    `user_id` INTEGER NOT NULL,
    `type` VARCHAR(60) NOT NULL,
    `email_enabled` BOOLEAN NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`user_id`, `type`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `idempotency_records` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `key` VARCHAR(64) NOT NULL,
    `scope` VARCHAR(100) NOT NULL,
    `status` SMALLINT NOT NULL DEFAULT 200,
    `response` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idempotency_records_created_at_idx`(`created_at`),
    UNIQUE INDEX `idempotency_records_user_id_key_key`(`user_id`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `applications_job_post_id_employer_seen_at_idx` ON `applications`(`job_post_id`, `employer_seen_at`);

-- CreateIndex
CREATE INDEX `interviews_scheduled_at_idx` ON `interviews`(`scheduled_at`);

-- Đánh số phiên bản cho các đề nghị cũ (mỗi đơn 1, 2, …) trước khi tạo ràng buộc duy nhất
UPDATE `job_offers` o JOIN (SELECT `id`, ROW_NUMBER() OVER (PARTITION BY `application_id` ORDER BY `created_at`, `id`) AS rn FROM `job_offers`) x ON x.`id` = o.`id` SET o.`version_no` = x.rn;
UPDATE `job_offers` o JOIN `applications` a ON a.`id` = o.`application_id` JOIN `job_posts` j ON j.`id` = a.`job_post_id` SET o.`position_title` = LEFT(j.`title`, 200) WHERE o.`position_title` = '';

-- Loại thông báo cũ (ENUM) → chuỗi theo nhóm
UPDATE `notifications` SET `type` = CASE `type`
  WHEN 'NEW_APPLICATION' THEN 'application.submitted'
  WHEN 'APPLICATION_STATUS_CHANGED' THEN 'application.withdrawn'
  WHEN 'INTERVIEW_INVITATION' THEN 'interview.scheduled'
  WHEN 'INTERVIEW_UPDATED' THEN 'interview.updated'
  WHEN 'INTERVIEW_RESCHEDULE_REQUESTED' THEN 'interview.reschedule_requested'
  WHEN 'JOB_OFFER' THEN 'offer.sent'
  WHEN 'OFFER_RESPONSE' THEN 'offer.accepted'
  WHEN 'JOB_POST_REVIEWED' THEN 'job.reviewed'
  WHEN 'EMPLOYER_VERIFICATION' THEN 'verification.updated'
  WHEN 'REPORT_UPDATED' THEN 'system.report'
  ELSE 'system' END;

-- CreateIndex
CREATE UNIQUE INDEX `job_offers_application_id_version_no_key` ON `job_offers`(`application_id`, `version_no`);

-- CreateIndex
CREATE INDEX `notifications_user_id_type_idx` ON `notifications`(`user_id`, `type`);

-- CreateIndex
CREATE INDEX `notifications_digest_pending_idx` ON `notifications`(`digest_pending`);

-- CreateIndex
CREATE UNIQUE INDEX `notifications_user_id_dedupe_key_key` ON `notifications`(`user_id`, `dedupe_key`);

-- AddForeignKey
ALTER TABLE `notification_preferences` ADD CONSTRAINT `notification_preferences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `idempotency_records` ADD CONSTRAINT `idempotency_records_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

