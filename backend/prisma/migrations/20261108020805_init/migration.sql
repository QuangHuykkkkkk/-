/*
  Warnings:

  - You are about to drop the column `is_active` on the `users` table. All the data in the column will be lost.
  - You are about to drop the column `password` on the `users` table. All the data in the column will be lost.
  - You are about to drop the column `role` on the `users` table. All the data in the column will be lost.
  - You are about to alter the column `full_name` on the `users` table. The data in that column could be lost. The data in that column will be cast from `VarChar(191)` to `VarChar(100)`.
  - You are about to alter the column `phone` on the `users` table. The data in that column could be lost. The data in that column will be cast from `VarChar(191)` to `VarChar(20)`.
  - Added the required column `password_hash` to the `users` table without a default value. This is not possible if the table is not empty.
  - Added the required column `role_id` to the `users` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `users` DROP COLUMN `is_active`,
    DROP COLUMN `password`,
    DROP COLUMN `role`,
    ADD COLUMN `avatar_url` VARCHAR(500) NULL,
    ADD COLUMN `last_login_at` DATETIME(3) NULL,
    ADD COLUMN `locked_reason` VARCHAR(255) NULL,
    ADD COLUMN `password_hash` VARCHAR(255) NOT NULL,
    ADD COLUMN `role_id` INTEGER NOT NULL,
    ADD COLUMN `status` ENUM('ACTIVE', 'LOCKED') NOT NULL DEFAULT 'ACTIVE',
    MODIFY `full_name` VARCHAR(100) NOT NULL,
    MODIFY `phone` VARCHAR(20) NULL;

-- CreateTable
CREATE TABLE `roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` ENUM('ADMIN', 'STUDENT', 'EMPLOYER') NOT NULL,
    `name` VARCHAR(50) NOT NULL,
    `description` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `roles_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `locations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `level` ENUM('PROVINCE', 'WARD') NOT NULL,
    `parent_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `locations_code_key`(`code`),
    INDEX `locations_parent_id_idx`(`parent_id`),
    INDEX `locations_level_name_idx`(`level`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `industries` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `description` VARCHAR(500) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `industries_name_key`(`name`),
    UNIQUE INDEX `industries_slug_key`(`slug`),
    INDEX `industries_is_active_idx`(`is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `skills` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `skills_name_key`(`name`),
    UNIQUE INDEX `skills_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_profiles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `date_of_birth` DATE NULL,
    `gender` ENUM('MALE', 'FEMALE', 'OTHER') NULL,
    `school` VARCHAR(150) NULL,
    `major` VARCHAR(150) NULL,
    `student_code` VARCHAR(30) NULL,
    `year_of_study` TINYINT NULL,
    `address` VARCHAR(255) NULL,
    `bio` TEXT NULL,
    `cv_url` VARCHAR(500) NULL,
    `cv_file_name` VARCHAR(255) NULL,
    `cv_uploaded_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `student_profiles_user_id_key`(`user_id`),
    INDEX `student_profiles_school_idx`(`school`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_preferred_areas` (
    `student_profile_id` INTEGER NOT NULL,
    `location_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `student_preferred_areas_location_id_idx`(`location_id`),
    PRIMARY KEY (`student_profile_id`, `location_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_availabilities` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_profile_id` INTEGER NOT NULL,
    `day_of_week` ENUM('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY') NOT NULL,
    `start_time` CHAR(5) NOT NULL,
    `end_time` CHAR(5) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `student_availabilities_day_of_week_idx`(`day_of_week`),
    UNIQUE INDEX `student_availabilities_student_profile_id_day_of_week_start__key`(`student_profile_id`, `day_of_week`, `start_time`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_skills` (
    `student_profile_id` INTEGER NOT NULL,
    `skill_id` INTEGER NOT NULL,
    `level` ENUM('BEGINNER', 'INTERMEDIATE', 'ADVANCED') NOT NULL DEFAULT 'BEGINNER',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `student_skills_skill_id_idx`(`skill_id`),
    PRIMARY KEY (`student_profile_id`, `skill_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employer_profiles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `company_name` VARCHAR(200) NOT NULL,
    `employer_type` ENUM('COMPANY', 'STORE', 'INDIVIDUAL') NOT NULL DEFAULT 'COMPANY',
    `industry_id` INTEGER NULL,
    `tax_code` VARCHAR(20) NULL,
    `logo_url` VARCHAR(500) NULL,
    `website` VARCHAR(255) NULL,
    `description` TEXT NULL,
    `company_size` VARCHAR(50) NULL,
    `contact_name` VARCHAR(100) NULL,
    `contact_phone` VARCHAR(20) NULL,
    `contact_email` VARCHAR(191) NULL,
    `location_id` INTEGER NULL,
    `address` VARCHAR(255) NULL,
    `verification_status` ENUM('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'UNVERIFIED',
    `verified_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `employer_profiles_user_id_key`(`user_id`),
    UNIQUE INDEX `employer_profiles_tax_code_key`(`tax_code`),
    INDEX `employer_profiles_verification_status_idx`(`verification_status`),
    INDEX `employer_profiles_industry_id_idx`(`industry_id`),
    INDEX `employer_profiles_location_id_idx`(`location_id`),
    INDEX `employer_profiles_company_name_idx`(`company_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employer_verification_requests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employer_profile_id` INTEGER NOT NULL,
    `company_name` VARCHAR(200) NOT NULL,
    `employer_type` ENUM('COMPANY', 'STORE', 'INDIVIDUAL') NOT NULL,
    `tax_code` VARCHAR(20) NULL,
    `representative_name` VARCHAR(100) NULL,
    `contact_phone` VARCHAR(20) NULL,
    `contact_email` VARCHAR(191) NULL,
    `location_id` INTEGER NULL,
    `address` VARCHAR(255) NULL,
    `note` VARCHAR(500) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `rejection_reason` VARCHAR(500) NULL,
    `reviewed_by_id` INTEGER NULL,
    `reviewed_at` DATETIME(3) NULL,
    `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `employer_verification_requests_employer_profile_id_submitted_idx`(`employer_profile_id`, `submitted_at`),
    INDEX `employer_verification_requests_status_idx`(`status`),
    INDEX `employer_verification_requests_reviewed_by_id_idx`(`reviewed_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employer_verification_documents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `request_id` INTEGER NOT NULL,
    `document_type` ENUM('BUSINESS_LICENSE', 'IDENTITY_CARD', 'STORE_PHOTO', 'OTHER') NOT NULL,
    `file_url` VARCHAR(500) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NULL,
    `file_size` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `employer_verification_documents_request_id_idx`(`request_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job_posts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employer_profile_id` INTEGER NOT NULL,
    `industry_id` INTEGER NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NOT NULL,
    `requirements` TEXT NULL,
    `benefits` TEXT NULL,
    `work_arrangement` ENUM('ONSITE', 'REMOTE', 'HYBRID') NOT NULL DEFAULT 'ONSITE',
    `is_schedule_flexible` BOOLEAN NOT NULL DEFAULT false,
    `salary_type` ENUM('HOURLY', 'DAILY', 'MONTHLY', 'NEGOTIABLE') NOT NULL DEFAULT 'HOURLY',
    `salary_min` DECIMAL(12, 0) NULL,
    `salary_max` DECIMAL(12, 0) NULL,
    `vacancies` SMALLINT NOT NULL DEFAULT 1,
    `location_id` INTEGER NOT NULL,
    `address` VARCHAR(255) NULL,
    `deadline` DATETIME(3) NULL,
    `status` ENUM('DRAFT', 'PENDING', 'PUBLISHED', 'REJECTED', 'HIDDEN', 'CLOSED') NOT NULL DEFAULT 'PENDING',
    `rejection_reason` VARCHAR(500) NULL,
    `reviewed_by_id` INTEGER NULL,
    `reviewed_at` DATETIME(3) NULL,
    `published_at` DATETIME(3) NULL,
    `closed_at` DATETIME(3) NULL,
    `view_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `job_posts_status_deadline_idx`(`status`, `deadline`),
    INDEX `job_posts_status_published_at_idx`(`status`, `published_at`),
    INDEX `job_posts_employer_profile_id_status_idx`(`employer_profile_id`, `status`),
    INDEX `job_posts_industry_id_idx`(`industry_id`),
    INDEX `job_posts_location_id_idx`(`location_id`),
    INDEX `job_posts_salary_type_idx`(`salary_type`),
    INDEX `job_posts_title_idx`(`title`),
    INDEX `job_posts_reviewed_by_id_idx`(`reviewed_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job_post_skills` (
    `job_post_id` INTEGER NOT NULL,
    `skill_id` INTEGER NOT NULL,
    `is_required` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `job_post_skills_skill_id_idx`(`skill_id`),
    PRIMARY KEY (`job_post_id`, `skill_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job_post_schedules` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `job_post_id` INTEGER NOT NULL,
    `day_of_week` ENUM('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY') NOT NULL,
    `start_time` CHAR(5) NOT NULL,
    `end_time` CHAR(5) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `job_post_schedules_day_of_week_idx`(`day_of_week`),
    UNIQUE INDEX `job_post_schedules_job_post_id_day_of_week_start_time_key`(`job_post_id`, `day_of_week`, `start_time`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `saved_jobs` (
    `student_profile_id` INTEGER NOT NULL,
    `job_post_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `saved_jobs_job_post_id_idx`(`job_post_id`),
    PRIMARY KEY (`student_profile_id`, `job_post_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job_match_scores` (
    `student_profile_id` INTEGER NOT NULL,
    `job_post_id` INTEGER NOT NULL,
    `total_score` DECIMAL(5, 2) NOT NULL,
    `skill_score` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `location_score` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `schedule_score` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `calculated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `job_match_scores_student_profile_id_total_score_idx`(`student_profile_id`, `total_score`),
    INDEX `job_match_scores_job_post_id_idx`(`job_post_id`),
    PRIMARY KEY (`student_profile_id`, `job_post_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `applications` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `job_post_id` INTEGER NOT NULL,
    `student_profile_id` INTEGER NOT NULL,
    `cover_letter` TEXT NULL,
    `cv_url` VARCHAR(500) NULL,
    `status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN') NOT NULL DEFAULT 'SUBMITTED',
    `applied_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `applications_student_profile_id_status_idx`(`student_profile_id`, `status`),
    INDEX `applications_job_post_id_status_idx`(`job_post_id`, `status`),
    INDEX `applications_applied_at_idx`(`applied_at`),
    UNIQUE INDEX `applications_job_post_id_student_profile_id_key`(`job_post_id`, `student_profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `application_histories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `application_id` INTEGER NOT NULL,
    `from_status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN') NULL,
    `to_status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN') NOT NULL,
    `note` VARCHAR(500) NULL,
    `changed_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `application_histories_application_id_created_at_idx`(`application_id`, `created_at`),
    INDEX `application_histories_changed_by_id_idx`(`changed_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `interviews` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `application_id` INTEGER NOT NULL,
    `scheduled_at` DATETIME(3) NOT NULL,
    `duration_minutes` SMALLINT NOT NULL DEFAULT 30,
    `mode` ENUM('ONLINE', 'OFFLINE', 'PHONE') NOT NULL DEFAULT 'OFFLINE',
    `location` VARCHAR(255) NULL,
    `meeting_url` VARCHAR(500) NULL,
    `note` VARCHAR(1000) NULL,
    `status` ENUM('SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED', 'CANCELLED', 'COMPLETED') NOT NULL DEFAULT 'SCHEDULED',
    `confirmed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `interviews_application_id_idx`(`application_id`),
    INDEX `interviews_status_scheduled_at_idx`(`status`, `scheduled_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `interview_reschedule_requests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `interview_id` INTEGER NOT NULL,
    `proposed_at` DATETIME(3) NOT NULL,
    `reason` VARCHAR(1000) NULL,
    `status` ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `response_note` VARCHAR(1000) NULL,
    `responded_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `interview_reschedule_requests_interview_id_status_idx`(`interview_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job_offers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `application_id` INTEGER NOT NULL,
    `start_date` DATE NULL,
    `salary_type` ENUM('HOURLY', 'DAILY', 'MONTHLY', 'NEGOTIABLE') NULL,
    `offered_salary` DECIMAL(12, 0) NULL,
    `work_schedule` VARCHAR(500) NULL,
    `message` TEXT NULL,
    `expires_at` DATETIME(3) NULL,
    `status` ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'WITHDRAWN') NOT NULL DEFAULT 'PENDING',
    `response_note` VARCHAR(1000) NULL,
    `responded_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `job_offers_application_id_idx`(`application_id`),
    INDEX `job_offers_status_expires_at_idx`(`status`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `type` ENUM('NEW_APPLICATION', 'APPLICATION_STATUS_CHANGED', 'INTERVIEW_INVITATION', 'INTERVIEW_UPDATED', 'INTERVIEW_RESCHEDULE_REQUESTED', 'JOB_OFFER', 'OFFER_RESPONSE', 'JOB_POST_REVIEWED', 'EMPLOYER_VERIFICATION', 'REPORT_UPDATED', 'SYSTEM') NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `content` VARCHAR(1000) NULL,
    `link` VARCHAR(500) NULL,
    `is_read` BOOLEAN NOT NULL DEFAULT false,
    `read_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notifications_user_id_is_read_created_at_idx`(`user_id`, `is_read`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reports` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reporter_id` INTEGER NOT NULL,
    `target_type` ENUM('EMPLOYER', 'JOB_POST') NOT NULL,
    `job_post_id` INTEGER NULL,
    `employer_profile_id` INTEGER NULL,
    `reason` ENUM('SCAM', 'MISLEADING_INFORMATION', 'INAPPROPRIATE_CONTENT', 'DISCRIMINATION', 'SPAM', 'OTHER') NOT NULL,
    `description` TEXT NULL,
    `evidence_url` VARCHAR(500) NULL,
    `status` ENUM('PENDING', 'REVIEWING', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `handled_by_id` INTEGER NULL,
    `handled_at` DATETIME(3) NULL,
    `resolution_note` VARCHAR(1000) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `reports_status_created_at_idx`(`status`, `created_at`),
    INDEX `reports_target_type_idx`(`target_type`),
    INDEX `reports_job_post_id_idx`(`job_post_id`),
    INDEX `reports_employer_profile_id_idx`(`employer_profile_id`),
    INDEX `reports_reporter_id_idx`(`reporter_id`),
    INDEX `reports_handled_by_id_idx`(`handled_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `users_role_id_idx` ON `users`(`role_id`);

-- CreateIndex
CREATE INDEX `users_status_idx` ON `users`(`status`);

-- CreateIndex
CREATE INDEX `users_created_at_idx` ON `users`(`created_at`);

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `locations` ADD CONSTRAINT `locations_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_profiles` ADD CONSTRAINT `student_profiles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_preferred_areas` ADD CONSTRAINT `student_preferred_areas_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_preferred_areas` ADD CONSTRAINT `student_preferred_areas_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_availabilities` ADD CONSTRAINT `student_availabilities_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_skills` ADD CONSTRAINT `student_skills_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_skills` ADD CONSTRAINT `student_skills_skill_id_fkey` FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_profiles` ADD CONSTRAINT `employer_profiles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_profiles` ADD CONSTRAINT `employer_profiles_industry_id_fkey` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_profiles` ADD CONSTRAINT `employer_profiles_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_requests` ADD CONSTRAINT `employer_verification_requests_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_requests` ADD CONSTRAINT `employer_verification_requests_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_requests` ADD CONSTRAINT `employer_verification_requests_reviewed_by_id_fkey` FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_documents` ADD CONSTRAINT `employer_verification_documents_request_id_fkey` FOREIGN KEY (`request_id`) REFERENCES `employer_verification_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_industry_id_fkey` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_reviewed_by_id_fkey` FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_post_skills` ADD CONSTRAINT `job_post_skills_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_post_skills` ADD CONSTRAINT `job_post_skills_skill_id_fkey` FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_post_schedules` ADD CONSTRAINT `job_post_schedules_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saved_jobs` ADD CONSTRAINT `saved_jobs_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saved_jobs` ADD CONSTRAINT `saved_jobs_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_match_scores` ADD CONSTRAINT `job_match_scores_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_match_scores` ADD CONSTRAINT `job_match_scores_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `applications` ADD CONSTRAINT `applications_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `applications` ADD CONSTRAINT `applications_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `application_histories` ADD CONSTRAINT `application_histories_application_id_fkey` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `application_histories` ADD CONSTRAINT `application_histories_changed_by_id_fkey` FOREIGN KEY (`changed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `interviews` ADD CONSTRAINT `interviews_application_id_fkey` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `interview_reschedule_requests` ADD CONSTRAINT `interview_reschedule_requests_interview_id_fkey` FOREIGN KEY (`interview_id`) REFERENCES `interviews`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_offers` ADD CONSTRAINT `job_offers_application_id_fkey` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_reporter_id_fkey` FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_handled_by_id_fkey` FOREIGN KEY (`handled_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
