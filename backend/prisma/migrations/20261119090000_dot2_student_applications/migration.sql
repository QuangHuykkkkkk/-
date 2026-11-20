-- Đợt 2: hồ sơ sinh viên (CV, kinh nghiệm, ngành quan tâm, quyền riêng tư), ứng tuyển có bản chụp, rút đơn, nộp lại.

-- ---------------- Tệp: ảnh đại diện (công khai), CV (riêng tư) ----------------
ALTER TABLE `files` MODIFY `purpose` ENUM('LOGO', 'VERIFICATION_DOCUMENT', 'AVATAR', 'CV') NOT NULL;

-- ---------------- Hồ sơ sinh viên ----------------
-- Cột CV cũ (1 đường dẫn) thay bằng bảng student_cvs
ALTER TABLE `student_profiles` DROP COLUMN `cv_file_name`,
    DROP COLUMN `cv_uploaded_at`,
    DROP COLUMN `cv_url`,
    ADD COLUMN `availability_updated_at` DATETIME(3) NULL,
    ADD COLUMN `avatar_file_id` INTEGER NULL,
    ADD COLUMN `contact_email` VARCHAR(191) NULL,
    ADD COLUMN `contact_share_policy` ENUM('ON_APPLY', 'ON_INTERVIEW') NOT NULL DEFAULT 'ON_INTERVIEW',
    ADD COLUMN `online_profile_url` VARCHAR(500) NULL,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1;

-- Mức kỹ năng: ENUM 3 mức -> thang 1–5 (tuỳ chọn), giữ dữ liệu cũ
ALTER TABLE `student_skills` MODIFY `level` VARCHAR(20) NULL;
UPDATE `student_skills` SET `level` = CASE `level` WHEN 'BEGINNER' THEN '1' WHEN 'INTERMEDIATE' THEN '3' WHEN 'ADVANCED' THEN '5' ELSE NULL END;
ALTER TABLE `student_skills` MODIFY `level` TINYINT NULL;

-- CreateTable
CREATE TABLE `student_preferred_industries` (
    `student_profile_id` INTEGER NOT NULL,
    `industry_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `student_preferred_industries_industry_id_idx`(`industry_id`),
    PRIMARY KEY (`student_profile_id`, `industry_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_experiences` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_profile_id` INTEGER NOT NULL,
    `role` VARCHAR(100) NOT NULL,
    `organization` VARCHAR(150) NOT NULL,
    `start_month` CHAR(7) NOT NULL,
    `end_month` CHAR(7) NULL,
    `is_current` BOOLEAN NOT NULL DEFAULT false,
    `description` VARCHAR(1000) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `student_experiences_student_profile_id_idx`(`student_profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_cvs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_profile_id` INTEGER NOT NULL,
    `file_id` INTEGER NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `archived_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `student_cvs_student_profile_id_archived_at_idx`(`student_profile_id`, `archived_at`),
    INDEX `student_cvs_file_id_idx`(`file_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `saved_jobs_student_profile_id_created_at_idx` ON `saved_jobs`(`student_profile_id`, `created_at`);

-- ---------------- Đơn ứng tuyển ----------------
-- Bỏ ràng buộc "1 sinh viên chỉ ứng tuyển 1 lần / tin" (cho phép nộp lại sau khi rút / bị từ chối).
-- Khoá ngoại job_post_id đang dựa vào chỉ mục này nên phải gỡ ra rồi gắn lại.
ALTER TABLE `applications` DROP FOREIGN KEY `applications_job_post_id_fkey`;
DROP INDEX `applications_job_post_id_student_profile_id_key` ON `applications`;

ALTER TABLE `applications` DROP COLUMN `cv_url`,
    ADD COLUMN `active_slot` TINYINT NULL,
    ADD COLUMN `contact_share_policy` ENUM('ON_APPLY', 'ON_INTERVIEW') NOT NULL DEFAULT 'ON_INTERVIEW',
    ADD COLUMN `cv_id` INTEGER NULL,
    ADD COLUMN `idempotency_key` VARCHAR(64) NULL,
    ADD COLUMN `job_snapshot` JSON NULL,
    ADD COLUMN `match_detail` JSON NULL,
    ADD COLUMN `match_score` DECIMAL(5, 2) NULL,
    ADD COLUMN `profile_snapshot` JSON NULL,
    ADD COLUMN `rejection_reason` VARCHAR(500) NULL,
    ADD COLUMN `rejection_reason_shared` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `status_changed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `student_seen_at` DATETIME(3) NULL,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `withdraw_reason` VARCHAR(500) NULL,
    ADD COLUMN `withdrawn_at` DATETIME(3) NULL,
    MODIFY `status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'OFFER_DECLINED') NOT NULL DEFAULT 'SUBMITTED';

-- Đơn cũ (nếu có): bản chụp rỗng, đánh dấu đơn còn hiệu lực
UPDATE `applications` SET `profile_snapshot` = JSON_OBJECT(), `job_snapshot` = JSON_OBJECT(), `status_changed_at` = `updated_at`;
UPDATE `applications` SET `active_slot` = 1 WHERE `status` NOT IN ('REJECTED', 'WITHDRAWN', 'OFFER_DECLINED');
ALTER TABLE `applications` MODIFY `profile_snapshot` JSON NOT NULL, MODIFY `job_snapshot` JSON NOT NULL;

CREATE UNIQUE INDEX `applications_job_post_id_student_profile_id_active_slot_key` ON `applications`(`job_post_id`, `student_profile_id`, `active_slot`);
CREATE UNIQUE INDEX `applications_student_profile_id_idempotency_key_key` ON `applications`(`student_profile_id`, `idempotency_key`);
CREATE INDEX `applications_student_profile_id_status_changed_at_idx` ON `applications`(`student_profile_id`, `status_changed_at`);
CREATE INDEX `applications_cv_id_idx` ON `applications`(`cv_id`);

ALTER TABLE `application_histories` ADD COLUMN `actor_name` VARCHAR(200) NULL,
    ADD COLUMN `actor_role` VARCHAR(20) NOT NULL DEFAULT 'system',
    MODIFY `from_status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'OFFER_DECLINED') NULL,
    MODIFY `to_status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'OFFER_DECLINED') NOT NULL;

-- ---------------- Khoá ngoại ----------------
ALTER TABLE `applications` ADD CONSTRAINT `applications_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `applications` ADD CONSTRAINT `applications_cv_id_fkey` FOREIGN KEY (`cv_id`) REFERENCES `student_cvs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `student_profiles` ADD CONSTRAINT `student_profiles_avatar_file_id_fkey` FOREIGN KEY (`avatar_file_id`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `student_preferred_industries` ADD CONSTRAINT `student_preferred_industries_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `student_preferred_industries` ADD CONSTRAINT `student_preferred_industries_industry_id_fkey` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `student_experiences` ADD CONSTRAINT `student_experiences_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `student_cvs` ADD CONSTRAINT `student_cvs_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `student_cvs` ADD CONSTRAINT `student_cvs_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
