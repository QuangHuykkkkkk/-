-- Một tin chọn được nhiều loại hình: job_posts.job_type_id → bảng job_post_job_types

-- CreateTable
CREATE TABLE `job_post_job_types` (
    `job_post_id` INTEGER NOT NULL,
    `job_type_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `job_post_job_types_job_type_id_idx`(`job_type_id`),
    PRIMARY KEY (`job_post_id`, `job_type_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `job_post_job_types` ADD CONSTRAINT `job_post_job_types_job_post_id_fkey` FOREIGN KEY (`job_post_id`) REFERENCES `job_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `job_post_job_types` ADD CONSTRAINT `job_post_job_types_job_type_id_fkey` FOREIGN KEY (`job_type_id`) REFERENCES `job_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Chuyển loại hình đang chọn sang bảng mới
INSERT INTO `job_post_job_types` (`job_post_id`, `job_type_id`)
SELECT `id`, `job_type_id` FROM `job_posts` WHERE `job_type_id` IS NOT NULL;

-- Nội dung tin dạng JSON (bản làm việc, bản chờ duyệt, nội dung tin lưu kèm đơn): jobTypeId → jobTypeIds
UPDATE `job_posts`
SET `working_copy` = JSON_REMOVE(
    JSON_SET(`working_copy`, '$.jobTypeIds',
        IF(JSON_TYPE(JSON_EXTRACT(`working_copy`, '$.jobTypeId')) = 'INTEGER', JSON_ARRAY(JSON_EXTRACT(`working_copy`, '$.jobTypeId')), JSON_ARRAY())),
    '$.jobTypeId')
WHERE `working_copy` IS NOT NULL AND JSON_TYPE(`working_copy`) = 'OBJECT' AND JSON_CONTAINS_PATH(`working_copy`, 'one', '$.jobTypeId');

UPDATE `job_post_revisions`
SET `data` = JSON_REMOVE(
    JSON_SET(`data`, '$.jobTypeIds',
        IF(JSON_TYPE(JSON_EXTRACT(`data`, '$.jobTypeId')) = 'INTEGER', JSON_ARRAY(JSON_EXTRACT(`data`, '$.jobTypeId')), JSON_ARRAY())),
    '$.jobTypeId')
WHERE JSON_TYPE(`data`) = 'OBJECT' AND JSON_CONTAINS_PATH(`data`, 'one', '$.jobTypeId');

UPDATE `applications`
SET `job_snapshot` = JSON_REMOVE(
    JSON_SET(`job_snapshot`,
        '$.jobTypeIds', IF(JSON_TYPE(JSON_EXTRACT(`job_snapshot`, '$.jobTypeId')) = 'INTEGER', JSON_ARRAY(JSON_EXTRACT(`job_snapshot`, '$.jobTypeId')), JSON_ARRAY()),
        '$.jobTypeNames', IF(JSON_TYPE(JSON_EXTRACT(`job_snapshot`, '$.jobTypeName')) = 'STRING', JSON_ARRAY(JSON_EXTRACT(`job_snapshot`, '$.jobTypeName')), JSON_ARRAY())),
    '$.jobTypeId', '$.jobTypeName')
WHERE JSON_TYPE(`job_snapshot`) = 'OBJECT' AND JSON_CONTAINS_PATH(`job_snapshot`, 'one', '$.jobTypeId');

-- DropForeignKey
ALTER TABLE `job_posts` DROP FOREIGN KEY `job_posts_job_type_id_fkey`;

-- DropIndex
DROP INDEX `job_posts_job_type_id_idx` ON `job_posts`;

-- AlterTable
ALTER TABLE `job_posts` DROP COLUMN `job_type_id`;
