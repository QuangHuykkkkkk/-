-- Đổi tên bảng job_post_job_types → job_post_types (giữ nguyên dữ liệu)

-- DropForeignKey
ALTER TABLE `job_post_job_types` DROP FOREIGN KEY `job_post_job_types_job_post_id_fkey`;
ALTER TABLE `job_post_job_types` DROP FOREIGN KEY `job_post_job_types_job_type_id_fkey`;

-- RenameTable
RENAME TABLE `job_post_job_types` TO `job_post_types`;

-- RenameIndex
ALTER TABLE `job_post_types` RENAME INDEX `job_post_job_types_job_type_id_idx` TO `job_post_types_job_type_id_idx`;

-- AddForeignKey
ALTER TABLE `job_post_types` ADD CONSTRAINT `job_post_types_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `job_post_types` ADD CONSTRAINT `job_post_types_job_type_id_fkey` FOREIGN KEY (`job_type_id`) REFERENCES `job_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
