-- Migration khởi tạo toàn bộ CSDL (gộp từ các migration cũ, 02/12/2026): 38 bảng.
-- Dữ liệu danh mục và demo nạp bằng: npm run prisma:seed

-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `full_name` VARCHAR(100) NULL,
    `phone` VARCHAR(20) NULL,
    `avatar_url` VARCHAR(500) NULL,
    `role` ENUM('ADMIN', 'STUDENT', 'EMPLOYER') NOT NULL,
    `status` ENUM('UNVERIFIED', 'ACTIVE', 'LOCKED') NOT NULL DEFAULT 'UNVERIFIED',
    `email_verified_at` DATETIME(3) NULL,
    `locked_reason` VARCHAR(255) NULL,
    `last_login_at` DATETIME(3) NULL,
    `notification_prefs` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    UNIQUE INDEX `users_phone_key`(`phone`),
    INDEX `users_role_idx`(`role`),
    INDEX `users_status_idx`(`status`),
    INDEX `users_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `purpose` ENUM('EMAIL_VERIFICATION', 'PASSWORD_RESET') NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `attempts` TINYINT NOT NULL DEFAULT 0,
    `locked_until` DATETIME(3) NULL,
    `last_sent_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `user_tokens_purpose_token_hash_idx`(`purpose`, `token_hash`),
    UNIQUE INDEX `user_tokens_user_id_purpose_key`(`user_id`, `purpose`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `session_id` CHAR(36) NULL,
    `session_started_at` DATETIME(3) NULL,
    `user_agent` VARCHAR(255) NULL,
    `ip` VARCHAR(64) NULL,
    `remember` BOOLEAN NOT NULL DEFAULT false,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refresh_tokens_token_hash_key`(`token_hash`),
    INDEX `refresh_tokens_user_id_idx`(`user_id`),
    INDEX `refresh_tokens_session_id_idx`(`session_id`),
    INDEX `refresh_tokens_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `locations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `level` ENUM('PROVINCE', 'WARD') NOT NULL,
    `parent_id` INTEGER NULL,
    `lat` DECIMAL(9, 6) NULL,
    `lng` DECIMAL(9, 6) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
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
    `parent_id` INTEGER NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `industries_name_key`(`name`),
    UNIQUE INDEX `industries_slug_key`(`slug`),
    INDEX `industries_is_active_idx`(`is_active`),
    INDEX `industries_parent_id_idx`(`parent_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `skills` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `skills_name_key`(`name`),
    UNIQUE INDEX `skills_slug_key`(`slug`),
    INDEX `skills_is_active_idx`(`is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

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
    `purpose` ENUM('LOGO', 'VERIFICATION_DOCUMENT', 'AVATAR', 'CV', 'REPORT_EVIDENCE') NOT NULL,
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
CREATE TABLE `student_profiles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `date_of_birth` DATE NULL,
    `school` VARCHAR(150) NULL,
    `major` VARCHAR(150) NULL,
    `address` VARCHAR(255) NULL,
    `bio` TEXT NULL,
    `avatar_file_id` INTEGER NULL,
    `contact_email` VARCHAR(191) NULL,
    `online_profile_url` VARCHAR(500) NULL,
    `contact_share_policy` ENUM('ON_APPLY', 'ON_INTERVIEW') NOT NULL DEFAULT 'ON_INTERVIEW',
    `is_discoverable` BOOLEAN NOT NULL DEFAULT true,
    `availability_updated_at` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `student_profiles_user_id_key`(`user_id`),
    INDEX `student_profiles_school_idx`(`school`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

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
    `level` TINYINT NULL,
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
    `logo_file_id` INTEGER NULL,
    `website` VARCHAR(255) NULL,
    `description` TEXT NULL,
    `contact_name` VARCHAR(100) NULL,
    `representative_title` VARCHAR(100) NULL,
    `contact_phone` VARCHAR(20) NULL,
    `contact_email` VARCHAR(191) NULL,
    `location_id` INTEGER NULL,
    `address` VARCHAR(255) NULL,
    `verification_draft` JSON NULL,
    `legal_name` VARCHAR(200) NULL,
    `tax_code` VARCHAR(20) NULL,
    `registered_location_id` INTEGER NULL,
    `registered_address` VARCHAR(500) NULL,
    `verification_status` ENUM('UNVERIFIED', 'PENDING', 'NEEDS_MORE_INFO', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'UNVERIFIED',
    `verified_at` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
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
    `attempt` SMALLINT NOT NULL DEFAULT 1,
    `company_name` VARCHAR(200) NOT NULL,
    `employer_type` ENUM('COMPANY', 'STORE', 'INDIVIDUAL') NOT NULL,
    `tax_code` VARCHAR(20) NULL,
    `representative_name` VARCHAR(100) NULL,
    `representative_title` VARCHAR(100) NULL,
    `id_number_last4` CHAR(4) NULL,
    `contact_phone` VARCHAR(20) NULL,
    `contact_email` VARCHAR(191) NULL,
    `location_id` INTEGER NULL,
    `address` VARCHAR(255) NULL,
    `note` VARCHAR(500) NULL,
    `ekyc` JSON NULL,
    `status` ENUM('PENDING', 'NEEDS_MORE_INFO', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `decision_reason` VARCHAR(1000) NULL,
    `fix_guidance` VARCHAR(1000) NULL,
    `flagged_fields` JSON NULL,
    `reviewed_by_id` INTEGER NULL,
    `reviewed_at` DATETIME(3) NULL,
    `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `employer_verification_requests_employer_profile_id_submitted_idx`(`employer_profile_id`, `submitted_at`),
    INDEX `employer_verification_requests_status_submitted_at_idx`(`status`, `submitted_at`),
    INDEX `employer_verification_requests_reviewed_by_id_idx`(`reviewed_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employer_verification_documents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `request_id` INTEGER NOT NULL,
    `document_key` VARCHAR(50) NOT NULL,
    `file_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `employer_verification_documents_file_id_idx`(`file_id`),
    UNIQUE INDEX `employer_verification_documents_request_id_document_key_key`(`request_id`, `document_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job_posts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employer_profile_id` INTEGER NOT NULL,
    `industry_id` INTEGER NULL,
    `job_type_id` INTEGER NULL,
    `title` VARCHAR(200) NOT NULL DEFAULT '',
    `description` TEXT NULL,
    `requirements` TEXT NULL,
    `benefits` TEXT NULL,
    `salary_negotiable` BOOLEAN NOT NULL DEFAULT false,
    `salary_unit` ENUM('HOUR', 'SHIFT', 'DAY', 'WEEK', 'MONTH', 'TASK') NOT NULL DEFAULT 'HOUR',
    `salary_min` DECIMAL(12, 0) NULL,
    `salary_max` DECIMAL(12, 0) NULL,
    `salary_note` VARCHAR(200) NULL,
    `vacancies` SMALLINT NOT NULL DEFAULT 1,
    `use_employer_address` BOOLEAN NOT NULL DEFAULT true,
    `location_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `address` VARCHAR(255) NULL,
    `schedule_note` VARCHAR(300) NULL,
    `deadline` DATE NULL,
    `contact_name` VARCHAR(100) NULL,
    `contact_phone` VARCHAR(20) NULL,
    `contact_email` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'PENDING', 'CHANGES_REQUESTED', 'PUBLISHED', 'PAUSED', 'REJECTED', 'HIDDEN', 'CLOSED') NOT NULL DEFAULT 'DRAFT',
    `working_copy` JSON NULL,
    `search_text` VARCHAR(600) NOT NULL DEFAULT '',
    `is_featured` BOOLEAN NOT NULL DEFAULT false,
    `published_at` DATETIME(3) NULL,
    `closed_at` DATETIME(3) NULL,
    `closed_reason` VARCHAR(500) NULL,
    `view_count` INTEGER NOT NULL DEFAULT 0,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `job_posts_status_deadline_idx`(`status`, `deadline`),
    INDEX `job_posts_status_published_at_idx`(`status`, `published_at`),
    INDEX `job_posts_status_is_featured_idx`(`status`, `is_featured`),
    INDEX `job_posts_employer_profile_id_status_idx`(`employer_profile_id`, `status`),
    INDEX `job_posts_industry_id_idx`(`industry_id`),
    INDEX `job_posts_job_type_id_idx`(`job_type_id`),
    INDEX `job_posts_location_id_idx`(`location_id`),
    INDEX `job_posts_province_id_idx`(`province_id`),
    INDEX `job_posts_salary_unit_salary_min_idx`(`salary_unit`, `salary_min`),
    INDEX `job_posts_search_text_idx`(`search_text`),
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
    INDEX `saved_jobs_student_profile_id_created_at_idx`(`student_profile_id`, `created_at`),
    PRIMARY KEY (`student_profile_id`, `job_post_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `applications` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `job_post_id` INTEGER NOT NULL,
    `student_profile_id` INTEGER NOT NULL,
    `active_slot` TINYINT NULL,
    `cover_letter` TEXT NULL,
    `cv_id` INTEGER NULL,
    `profile_snapshot` JSON NOT NULL,
    `job_snapshot` JSON NOT NULL,
    `contact_share_policy` ENUM('ON_APPLY', 'ON_INTERVIEW') NOT NULL DEFAULT 'ON_INTERVIEW',
    `match_score` DECIMAL(5, 2) NULL,
    `match_detail` JSON NULL,
    `idempotency_key` VARCHAR(64) NULL,
    `status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'OFFER_DECLINED') NOT NULL DEFAULT 'SUBMITTED',
    `status_changed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `student_seen_at` DATETIME(3) NULL,
    `withdrawn_at` DATETIME(3) NULL,
    `withdraw_reason` VARCHAR(500) NULL,
    `rejection_reason` VARCHAR(500) NULL,
    `rejection_reason_shared` BOOLEAN NOT NULL DEFAULT false,
    `employer_seen_at` DATETIME(3) NULL,
    `internal_note` TEXT NULL,
    `internal_note_updated_at` DATETIME(3) NULL,
    `hired_at` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `applied_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `applications_student_profile_id_status_idx`(`student_profile_id`, `status`),
    INDEX `applications_student_profile_id_status_changed_at_idx`(`student_profile_id`, `status_changed_at`),
    INDEX `applications_job_post_id_status_idx`(`job_post_id`, `status`),
    INDEX `applications_job_post_id_employer_seen_at_idx`(`job_post_id`, `employer_seen_at`),
    INDEX `applications_cv_id_idx`(`cv_id`),
    INDEX `applications_applied_at_idx`(`applied_at`),
    UNIQUE INDEX `applications_job_post_id_student_profile_id_active_slot_key`(`job_post_id`, `student_profile_id`, `active_slot`),
    UNIQUE INDEX `applications_student_profile_id_idempotency_key_key`(`student_profile_id`, `idempotency_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `application_histories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `application_id` INTEGER NOT NULL,
    `from_status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'OFFER_DECLINED') NULL,
    `to_status` ENUM('SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'OFFER_DECLINED') NOT NULL,
    `note` VARCHAR(500) NULL,
    `changed_by_id` INTEGER NULL,
    `actor_role` VARCHAR(20) NOT NULL DEFAULT 'system',
    `actor_name` VARCHAR(200) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `application_histories_application_id_created_at_idx`(`application_id`, `created_at`),
    INDEX `application_histories_changed_by_id_idx`(`changed_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `interviews` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `application_id` INTEGER NOT NULL,
    `round_no` SMALLINT NOT NULL DEFAULT 1,
    `scheduled_at` DATETIME(3) NOT NULL,
    `duration_minutes` SMALLINT NOT NULL DEFAULT 30,
    `mode` ENUM('ONLINE', 'OFFLINE', 'PHONE') NOT NULL DEFAULT 'OFFLINE',
    `location` VARCHAR(255) NULL,
    `meeting_url` VARCHAR(500) NULL,
    `note` VARCHAR(1000) NULL,
    `status` ENUM('SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED', 'CANCELLED', 'COMPLETED', 'NO_SHOW') NOT NULL DEFAULT 'SCHEDULED',
    `confirmed_at` DATETIME(3) NULL,
    `previous_scheduled_at` DATETIME(3) NULL,
    `previous_duration_minutes` SMALLINT NULL,
    `rescheduled_at` DATETIME(3) NULL,
    `cancel_reason` VARCHAR(500) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `result` ENUM('PASSED', 'FAILED', 'UNDECIDED') NULL,
    `result_note` VARCHAR(1000) NULL,
    `result_recorded_at` DATETIME(3) NULL,
    `created_by_id` INTEGER NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `interviews_application_id_idx`(`application_id`),
    INDEX `interviews_status_scheduled_at_idx`(`status`, `scheduled_at`),
    INDEX `interviews_scheduled_at_idx`(`scheduled_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `interview_reschedule_requests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `interview_id` INTEGER NOT NULL,
    `proposed_at` DATETIME(3) NOT NULL,
    `proposed_slots` JSON NULL,
    `reason` VARCHAR(1000) NULL,
    `accepted_slot_index` TINYINT NULL,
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
    `version_no` SMALLINT NOT NULL DEFAULT 1,
    `position_title` VARCHAR(200) NOT NULL DEFAULT '',
    `start_date` DATE NULL,
    `offered_salary` DECIMAL(12, 0) NULL,
    `salary_unit` ENUM('HOUR', 'SHIFT', 'DAY', 'WEEK', 'MONTH', 'TASK') NULL,
    `salary_note` VARCHAR(200) NULL,
    `work_location` VARCHAR(500) NULL,
    `work_schedule` VARCHAR(1000) NULL,
    `message` TEXT NULL,
    `conditions_note` TEXT NULL,
    `expires_at` DATETIME(3) NULL,
    `status` ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'WITHDRAWN', 'SUPERSEDED') NOT NULL DEFAULT 'PENDING',
    `response_note` VARCHAR(1000) NULL,
    `responded_at` DATETIME(3) NULL,
    `revoked_reason` VARCHAR(500) NULL,
    `revoked_at` DATETIME(3) NULL,
    `superseded_at` DATETIME(3) NULL,
    `created_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `job_offers_application_id_idx`(`application_id`),
    INDEX `job_offers_status_expires_at_idx`(`status`, `expires_at`),
    UNIQUE INDEX `job_offers_application_id_version_no_key`(`application_id`, `version_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `type` VARCHAR(60) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `content` VARCHAR(1000) NULL,
    `link` VARCHAR(500) NULL,
    `is_read` BOOLEAN NOT NULL DEFAULT false,
    `read_at` DATETIME(3) NULL,
    `dedupe_key` VARCHAR(100) NULL,
    `digest_pending` BOOLEAN NOT NULL DEFAULT false,
    `emailed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notifications_user_id_is_read_created_at_idx`(`user_id`, `is_read`, `created_at`),
    INDEX `notifications_user_id_type_idx`(`user_id`, `type`),
    INDEX `notifications_digest_pending_idx`(`digest_pending`),
    UNIQUE INDEX `notifications_user_id_dedupe_key_key`(`user_id`, `dedupe_key`),
    PRIMARY KEY (`id`)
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

-- CreateTable
CREATE TABLE `reports` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reporter_id` INTEGER NOT NULL,
    `target_type` ENUM('EMPLOYER', 'JOB_POST') NOT NULL,
    `job_post_id` INTEGER NULL,
    `employer_profile_id` INTEGER NULL,
    `target_label` VARCHAR(300) NOT NULL DEFAULT '',
    `reason_id` INTEGER NULL,
    `severity` TINYINT NOT NULL DEFAULT 1,
    `description` TEXT NULL,
    `status` ENUM('PENDING', 'REVIEWING', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `open_key` VARCHAR(60) NULL,
    `handled_by_id` INTEGER NULL,
    `assigned_at` DATETIME(3) NULL,
    `resolution` ENUM('NO_VIOLATION', 'WARNING', 'REQUEST_CHANGES', 'JOB_HIDDEN', 'ACCOUNT_LOCKED') NULL,
    `handled_at` DATETIME(3) NULL,
    `resolution_note` VARCHAR(1000) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `reports_open_key_key`(`open_key`),
    INDEX `reports_status_created_at_idx`(`status`, `created_at`),
    INDEX `reports_status_severity_created_at_idx`(`status`, `severity`, `created_at`),
    INDEX `reports_target_type_idx`(`target_type`),
    INDEX `reports_job_post_id_idx`(`job_post_id`),
    INDEX `reports_employer_profile_id_idx`(`employer_profile_id`),
    INDEX `reports_reporter_id_created_at_idx`(`reporter_id`, `created_at`),
    INDEX `reports_handled_by_id_idx`(`handled_by_id`),
    INDEX `reports_reason_id_idx`(`reason_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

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

-- AddForeignKey
ALTER TABLE `user_tokens` ADD CONSTRAINT `user_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `locations` ADD CONSTRAINT `locations_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `industries` ADD CONSTRAINT `industries_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `industries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `files` ADD CONSTRAINT `files_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_profiles` ADD CONSTRAINT `student_profiles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_profiles` ADD CONSTRAINT `student_profiles_avatar_file_id_fkey` FOREIGN KEY (`avatar_file_id`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_preferred_industries` ADD CONSTRAINT `student_preferred_industries_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_preferred_industries` ADD CONSTRAINT `student_preferred_industries_industry_id_fkey` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_experiences` ADD CONSTRAINT `student_experiences_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_cvs` ADD CONSTRAINT `student_cvs_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_cvs` ADD CONSTRAINT `student_cvs_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE `employer_profiles` ADD CONSTRAINT `employer_profiles_registered_location_id_fkey` FOREIGN KEY (`registered_location_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_profiles` ADD CONSTRAINT `employer_profiles_logo_file_id_fkey` FOREIGN KEY (`logo_file_id`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_requests` ADD CONSTRAINT `employer_verification_requests_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_requests` ADD CONSTRAINT `employer_verification_requests_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_requests` ADD CONSTRAINT `employer_verification_requests_reviewed_by_id_fkey` FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_documents` ADD CONSTRAINT `employer_verification_documents_request_id_fkey` FOREIGN KEY (`request_id`) REFERENCES `employer_verification_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_verification_documents` ADD CONSTRAINT `employer_verification_documents_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_industry_id_fkey` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_job_type_id_fkey` FOREIGN KEY (`job_type_id`) REFERENCES `job_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_posts` ADD CONSTRAINT `job_posts_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_post_revisions` ADD CONSTRAINT `job_post_revisions_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_post_revisions` ADD CONSTRAINT `job_post_revisions_decided_by_id_fkey` FOREIGN KEY (`decided_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_moderation_logs` ADD CONSTRAINT `job_moderation_logs_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_moderation_logs` ADD CONSTRAINT `job_moderation_logs_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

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
ALTER TABLE `applications` ADD CONSTRAINT `applications_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `applications` ADD CONSTRAINT `applications_student_profile_id_fkey` FOREIGN KEY (`student_profile_id`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `applications` ADD CONSTRAINT `applications_cv_id_fkey` FOREIGN KEY (`cv_id`) REFERENCES `student_cvs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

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
ALTER TABLE `idempotency_records` ADD CONSTRAINT `idempotency_records_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_reporter_id_fkey` FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_handled_by_id_fkey` FOREIGN KEY (`handled_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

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

