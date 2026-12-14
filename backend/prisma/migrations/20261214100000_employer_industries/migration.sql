-- Đơn vị chọn được nhiều ngành (cả ngành cha): employer_profiles.industry_id → bảng employer_industries

-- CreateTable
CREATE TABLE `employer_industries` (
    `employer_profile_id` INTEGER NOT NULL,
    `industry_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `employer_industries_industry_id_idx`(`industry_id`),
    PRIMARY KEY (`employer_profile_id`, `industry_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `employer_industries` ADD CONSTRAINT `employer_industries_employer_profile_id_fkey` FOREIGN KEY (`employer_profile_id`) REFERENCES `employer_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employer_industries` ADD CONSTRAINT `employer_industries_industry_id_fkey` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Chuyển ngành đang chọn sang bảng mới trước khi bỏ cột cũ
INSERT INTO `employer_industries` (`employer_profile_id`, `industry_id`)
SELECT `id`, `industry_id` FROM `employer_profiles` WHERE `industry_id` IS NOT NULL;

-- DropForeignKey
ALTER TABLE `employer_profiles` DROP FOREIGN KEY `employer_profiles_industry_id_fkey`;

-- DropIndex
DROP INDEX `employer_profiles_industry_id_idx` ON `employer_profiles`;

-- AlterTable
ALTER TABLE `employer_profiles` DROP COLUMN `industry_id`;
